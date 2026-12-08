/**
 * 界筑本地存储容量分析与安全清理工具（纯只读计量 + 可控空间回收）。
 * 不依赖 DOM，可在浏览器与 Node 单元测试中直接运行。
 */
import { STORAGE_KEY, DRAFT_KEY } from './project-store.js?v=97778a21';

export const WORKBENCH_KEY = 'jiezhu-agent-sessions-v1';
export const STORAGE_BUDGET_BYTES = 5 * 1024 * 1024; // 常见浏览器单源 localStorage 约 5 MB 预算
export const STORAGE_WARN_RATIO = 0.65;
export const STORAGE_CRITICAL_RATIO = 0.85;

const encoder = new TextEncoder();

export function byteSize(value) {
  if (typeof value === 'string') return encoder.encode(value).byteLength;
  try {
    return encoder.encode(JSON.stringify(value)).byteLength;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes) {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${safe} B`;
  if (safe < 1024 * 1024) return `${Math.max(1, Math.round(safe / 1024))} KB`;
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
}

export function findUnusedAssetIds(project) {
  const assets = Array.isArray(project?.assets) ? project.assets : [];
  if (!assets.length) return [];
  const corpus = (project.pages || []).map(p => {
    const parts = [p.html || ''];
    if (p.imported) {
      parts.push(p.imported.html || '');
      if (Array.isArray(p.imported.styles)) parts.push(p.imported.styles.join('\n'));
    }
    return parts.join('\n');
  }).join('\n');
  return assets
    .filter(asset => typeof asset?.src === 'string' && asset.src && !corpus.includes(asset.src))
    .map(asset => asset.id);
}

export function estimateProjectStats(project) {
  const pagesBytes = byteSize(project?.pages || []);
  const assetsBytes = byteSize(project?.assets || []);
  const versionsBytes = byteSize(project?.versions || []);
  const totalBytes = byteSize(project || {});
  const unusedAssetIds = findUnusedAssetIds(project);
  const unusedAssetsBytes = (project?.assets || [])
    .filter(a => unusedAssetIds.includes(a.id))
    .reduce((sum, a) => sum + byteSize(a), 0);
  return {
    id: project?.id || '',
    name: project?.name || '未命名项目',
    pageCount: project?.pages?.length || 0,
    versionCount: project?.versions?.length || 0,
    assetCount: project?.assets?.length || 0,
    unusedAssetCount: unusedAssetIds.length,
    unusedAssetsBytes,
    pagesBytes,
    assetsBytes,
    versionsBytes,
    totalBytes
  };
}

export function pruneUnusedAssets(project) {
  const unusedIds = new Set(findUnusedAssetIds(project));
  if (!unusedIds.size) return { removed: 0, reclaimedBytes: 0 };
  const before = byteSize(project.assets || []);
  project.assets = (project.assets || []).filter(asset => !unusedIds.has(asset.id));
  const after = byteSize(project.assets);
  return { removed: unusedIds.size, reclaimedBytes: Math.max(0, before - after) };
}

export function trimProjectVersions(project, keepCount = 3) {
  const keep = Math.max(0, Math.floor(keepCount));
  const versions = Array.isArray(project?.versions) ? project.versions : [];
  if (versions.length <= keep) return { removed: 0, reclaimedBytes: 0 };
  const before = byteSize(versions);
  const removed = versions.length - keep;
  project.versions = versions.slice(0, keep);
  const after = byteSize(project.versions);
  return { removed, reclaimedBytes: Math.max(0, before - after) };
}

export function measureStorageHealth(storage = globalThis.localStorage, projects = []) {
  let projectsBytes = 0;
  let draftBytes = 0;
  let workbenchBytes = 0;
  let otherBytes = 0;
  let hasDraft = false;

  if (storage && typeof storage.length === 'number' && typeof storage.key === 'function') {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key) continue;
      const val = storage.getItem(key) || '';
      const bytes = byteSize(key) + byteSize(val);
      if (key === STORAGE_KEY) projectsBytes += bytes;
      else if (key === DRAFT_KEY) { draftBytes += bytes; hasDraft = true; }
      else if (key === WORKBENCH_KEY) workbenchBytes += bytes;
      else otherBytes += bytes;
    }
  } else {
    projectsBytes = byteSize(projects);
  }

  const totalBytes = projectsBytes + draftBytes + workbenchBytes + otherBytes;
  const ratio = Math.min(1, totalBytes / STORAGE_BUDGET_BYTES);
  const level = ratio >= STORAGE_CRITICAL_RATIO ? 'critical' : ratio >= STORAGE_WARN_RATIO ? 'warn' : 'ok';
  const breakdown = (projects || []).map(estimateProjectStats).sort((a, b) => b.totalBytes - a.totalBytes);
  const totalUnusedAssets = breakdown.reduce((sum, item) => sum + item.unusedAssetCount, 0);
  const totalUnusedAssetsBytes = breakdown.reduce((sum, item) => sum + item.unusedAssetsBytes, 0);
  const trimmableVersions = breakdown.reduce((sum, item) => sum + Math.max(0, item.versionCount - 3), 0);

  return {
    totalBytes,
    budgetBytes: STORAGE_BUDGET_BYTES,
    ratio,
    percent: Math.min(100, Math.round(ratio * 100)),
    level,
    projectsBytes,
    draftBytes,
    hasDraft,
    workbenchBytes,
    otherBytes,
    breakdown,
    totalUnusedAssets,
    totalUnusedAssetsBytes,
    trimmableVersions
  };
}
