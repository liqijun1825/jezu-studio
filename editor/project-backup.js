import { clone, makeId, normalizeProject, safeText } from './project-store.js?v=c5126b79';

export const BACKUP_FORMAT = 'jiezhu-project-backup';
export const BACKUP_VERSION = 1;
const GROUP_LIMIT = 100;
const GROUPED_VERSION = 2;

export function createBackup(projects, createdAt = new Date().toISOString()) {
  const rows = (Array.isArray(projects) ? projects : [projects]).filter(Boolean);
  if (!rows.length) throw new Error('没有可备份的项目');
  const records = rows.map(project => normalizeProject(clone(project)));
  if (records.length <= GROUP_LIMIT) {
    return {format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt, projects: records};
  }
  const groups = [];
  for (let i = 0; i < records.length; i += GROUP_LIMIT) groups.push(records.slice(i, i + GROUP_LIMIT));
  return {format: BACKUP_FORMAT, version: GROUPED_VERSION, createdAt, groups};
}

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isSafeId = value => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(value);
const isOptionalString = value => value === undefined || typeof value === 'string';

function validateRawProject(raw, index) {
  const label = `第 ${index + 1} 个项目`;
  const fail = reason => { throw new Error(`${label}${reason}`); };
  if (!isRecord(raw)) throw new Error(`${label}格式无效`);
  if (!Array.isArray(raw.pages) || !raw.pages.length) throw new Error(`${label}没有有效页面`);
  if (!isSafeId(raw.id)) fail(' ID 无效');
  for (const key of ['name', 'cover', 'createdAt', 'updatedAt', 'status']) if (!isOptionalString(raw[key])) fail(` 字段 ${key} 类型无效`);
  if (raw.theme !== undefined && !isRecord(raw.theme)) fail('主题格式无效');
  const pageIds = new Set();
  raw.pages.forEach((page, pageIndex) => {
    if (!isRecord(page)) throw new Error(`${label}包含无效页面`);
    if (!isSafeId(page.id)) fail(`的第 ${pageIndex + 1} 个页面 ID 无效`);
    if (pageIds.has(page.id)) fail(`包含重复页面 ID：${page.id}`);
    pageIds.add(page.id);
    for (const key of ['name', 'path', 'title', 'description', 'cover', 'html', 'createdAt', 'updatedAt']) if (!isOptionalString(page[key])) fail(`的页面字段 ${key} 类型无效`);
    if (page.isHome !== undefined && typeof page.isHome !== 'boolean') fail('的页面 isHome 类型无效');
    if (page.responsive !== undefined) {
      if (!isRecord(page.responsive)) fail('的响应式数据格式无效');
      for (const breakpoint of ['tablet', 'mobile']) {
        const overrides = page.responsive[breakpoint];
        if (overrides === undefined) continue;
        if (!isRecord(overrides)) fail(`的 ${breakpoint} 覆盖格式无效`);
        for (const [nodeId, override] of Object.entries(overrides)) {
          if (!isSafeId(nodeId) || !isRecord(override)) fail('的响应式节点 ID 或覆盖格式无效');
          if (override.hidden !== undefined && typeof override.hidden !== 'boolean') fail('的响应式 hidden 类型无效');
          if (override.styles !== undefined) {
            if (!isRecord(override.styles)) fail('的响应式样式格式无效');
            for (const [property, value] of Object.entries(override.styles)) {
              if (!/^[A-Za-z][A-Za-z0-9]*$/.test(property) || !['string', 'number'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) fail('的响应式样式键或值无效');
            }
          }
        }
      }
    }
    const imported = page.imported;
    if (imported !== undefined && imported !== null) {
      if (!isRecord(imported) || imported.version !== 1 || typeof imported.html !== 'string' || typeof imported.includeScripts !== 'boolean') fail('的导入网页格式无效');
      if (!isOptionalString(imported.name) || !isOptionalString(imported.title)) fail('的导入网页标题类型无效');
      if (!Array.isArray(imported.scripts) || !Array.isArray(imported.handlers) || !Array.isArray(imported.warnings)) fail('的导入网页列表格式无效');
      if (imported.warnings.some(item => typeof item !== 'string')) fail('的导入提示格式无效');
      for (const script of imported.scripts) {
        if (!isRecord(script) || typeof script.code !== 'string' || typeof script.src !== 'string' || !isOptionalString(script.type)) fail('的导入脚本格式无效');
        for (const key of ['async', 'defer', 'head']) if (script[key] !== undefined && typeof script[key] !== 'boolean') fail('的导入脚本标记无效');
      }
      for (const handler of imported.handlers) if (!isRecord(handler) || typeof handler.id !== 'string' || typeof handler.name !== 'string' || typeof handler.code !== 'string') fail('的导入事件格式无效');
    }
  });
  if (!isSafeId(raw.currentPageId) || !pageIds.has(raw.currentPageId)) fail('当前页面 ID 无效');
  if (!Array.isArray(raw.assets)) fail('素材列表格式无效');
  for (const asset of raw.assets) {
    if (!isRecord(asset) || !isSafeId(asset.id) || typeof asset.src !== 'string') fail('素材 ID 或地址无效');
    if (!isOptionalString(asset.name) || !isOptionalString(asset.alt)) fail('素材名称或说明类型无效');
    for (const key of ['width', 'height']) if (asset[key] !== undefined && (typeof asset[key] !== 'number' || !Number.isFinite(asset[key]))) fail('素材尺寸无效');
  }
  if (!Array.isArray(raw.versions)) fail('版本列表格式无效');
  for (const version of raw.versions) {
    if (!isRecord(version) || !isSafeId(version.id) || !isRecord(version.project)) fail('版本 ID 或快照无效');
    if (!isOptionalString(version.note) || !isOptionalString(version.createdAt)) fail('版本备注或时间类型无效');
    // Restore uses the library's assets and history. Never traverse nested
    // histories, but do validate every page that could become the active one.
    const snapshot = version.project;
    validateRawProject({...snapshot, id:snapshot.id ?? raw.id, assets:[], versions:[], publishRecords:[]}, index);
  }
  if (!Array.isArray(raw.publishRecords)) fail('发布记录格式无效');
}

function detachCollision(project, usedIds) {
  if (!usedIds.has(project.id)) {
    usedIds.add(project.id);
    return project;
  }
  const previousCurrent = project.currentPageId;
  const pageIds = new Map();
  project.id = makeId('project');
  while (usedIds.has(project.id)) project.id = makeId('project');
  project.name = `${safeText(project.name, '恢复的项目')}（恢复）`;
  project.pages.forEach(page => {
    const previous = page.id;
    page.id = makeId('page');
    pageIds.set(previous, page.id);
  });
  project.currentPageId = pageIds.get(previousCurrent) || project.pages.find(page => page.isHome)?.id || project.pages[0].id;
  project.status = 'draft';
  project.publishRecords = [];
  usedIds.add(project.id);
  return project;
}

export function parseBackup(input, existingProjectIds = []) {
  let payload;
  try { payload = typeof input === 'string' ? JSON.parse(input) : clone(input); }
  catch { throw new Error('备份文件不是有效的 JSON'); }
  if (!payload || payload.format !== BACKUP_FORMAT) throw new Error('这不是界筑项目备份文件');
  let rows;
  if (payload.version === BACKUP_VERSION) {
    if (!Array.isArray(payload.projects) || !payload.projects.length) throw new Error('备份中没有项目');
    if (payload.projects.length > GROUP_LIMIT) throw new Error('单组备份最多包含 100 个项目');
    rows = payload.projects;
  } else if (payload.version === GROUPED_VERSION) {
    if (!Array.isArray(payload.groups) || !payload.groups.length ||
        payload.groups.some(group => !Array.isArray(group) || !group.length || group.length > GROUP_LIMIT)) {
      throw new Error('备份分组格式无效，每组应包含 1–100 个项目');
    }
    rows = payload.groups.flat();
  } else throw new Error('备份版本暂不支持，请使用新版界筑导入');
  const usedIds = new Set(existingProjectIds);
  return rows.map((raw, index) => {
    validateRawProject(raw, index);
    return detachCollision(normalizeProject(raw), usedIds);
  });
}

// A damaged library stays untouched. Only records passing the regular backup
// checks may enter a recovery file, even if adjacent records are unreadable.
export function salvageProjects(raw) {
  let rows;
  try { rows = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(rows)) return [];
  const ids = new Set();
  const result = [];
  for (const row of rows) {
    try {
      validateRawProject(row, result.length);
      result.push(detachCollision(normalizeProject(row), ids));
    } catch { /* The original download still includes this row. */ }
  }
  return result;
}
