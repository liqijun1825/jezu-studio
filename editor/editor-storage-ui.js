/**
 * 界筑编辑器本地存储容量指示条、配额恢复横幅与「存储管理」弹窗。
 */
import { escapeHtml } from './editor-export.js?v=97778a21';
import {
  formatBytes,
  measureStorageHealth,
  pruneUnusedAssets,
  trimProjectVersions
} from './storage-health.js?v=97778a21';
import { DRAFT_KEY } from './project-store.js?v=97778a21';

export function setupStorageUI({
  repo,
  getProject,
  isEditorOpen,
  saveCurrent,
  renderDashboard,
  renderAssets,
  renderVersions,
  backupAll,
  backupCurrent,
  note
}) {
  const meterEl = document.querySelector('#storageMeter');
  const alertBanner = document.querySelector('#storageAlertBanner');
  const dialog = document.querySelector('#storageDialog');
  const summaryEl = document.querySelector('#storageSummary');
  const breakdownEl = document.querySelector('#storageBreakdown');
  const barEl = document.querySelector('#storageDialogBar');

  function getHealth() {
    return measureStorageHealth(localStorage, repo.list());
  }

  function renderDashboardMeter() {
    if (!meterEl) return;
    const health = getHealth();
    meterEl.dataset.level = health.level;
    const statusText = health.level === 'critical'
      ? '空间紧张，建议立即备份并清理'
      : health.level === 'warn'
        ? '占用偏高，建议定期备份'
        : '本机存储充裕';
    meterEl.innerHTML =
      `<div class="storage-meter-top">` +
        `<span><strong>本地存储</strong> · 已用 ${formatBytes(health.totalBytes)} / 约 ${formatBytes(health.budgetBytes)}（${health.percent}%）</span>` +
        `<span class="storage-meter-tag">${statusText}</span>` +
      `</div>` +
      `<div class="storage-track" role="progressbar" aria-label="本机存储占用" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${health.percent}">` +
        `<i style="width:${Math.max(health.totalBytes ? 2 : 0, health.percent)}%"></i>` +
      `</div>` +
      `<div class="storage-meter-meta">` +
        `<span>界筑项目 ${formatBytes(health.projectsBytes)}${health.workbenchBytes ? ` · Agent 工作台 ${formatBytes(health.workbenchBytes)}` : ''}${health.draftBytes ? ` · 暂存草稿 ${formatBytes(health.draftBytes)}` : ''}</span>` +
        `<button type="button" class="text-btn storage-manage-trigger">管理空间与清理</button>` +
      `</div>`;
    meterEl.querySelector('.storage-manage-trigger')?.addEventListener('click', openStorageDialog);
  }

  function setQuotaAlert(visible) {
    if (!alertBanner) return;
    alertBanner.hidden = !visible;
  }

  function renderStorageDialog() {
    if (!dialog || !summaryEl || !breakdownEl || !barEl) return;
    const health = getHealth();
    barEl.dataset.level = health.level;
    barEl.innerHTML = `<i style="width:${Math.max(health.totalBytes ? 2 : 0, health.percent)}%"></i>`;
    summaryEl.innerHTML =
      `当前浏览器同源存储已使用 <strong>${formatBytes(health.totalBytes)}</strong>（约占常见 5 MB 限额的 <strong>${health.percent}%</strong>）。` +
      `其中界筑项目 <strong>${formatBytes(health.projectsBytes)}</strong>` +
      (health.workbenchBytes ? `，Agent 工作台记录 <strong>${formatBytes(health.workbenchBytes)}</strong>` : '') +
      (health.draftBytes ? `，暂存草稿 <strong>${formatBytes(health.draftBytes)}</strong>` : '') + '。';

    const pruneBtn = document.querySelector('#storagePruneAssetsBtn');
    const trimBtn = document.querySelector('#storageTrimVersionsBtn');
    const draftBtn = document.querySelector('#storageClearDraftBtn');
    if (pruneBtn) {
      pruneBtn.disabled = health.totalUnusedAssets === 0;
      pruneBtn.textContent = health.totalUnusedAssets
        ? `清理未引用素材（${health.totalUnusedAssets} 项 · 约 ${formatBytes(health.totalUnusedAssetsBytes)}）`
        : '暂无未引用图片素材';
    }
    if (trimBtn) {
      trimBtn.disabled = health.trimmableVersions === 0;
      trimBtn.textContent = health.trimmableVersions
        ? `精简旧版本（可释放 ${health.trimmableVersions} 个历史快照）`
        : '所有项目均不超过 3 个版本';
    }
    if (draftBtn) {
      draftBtn.disabled = !health.hasDraft;
      draftBtn.textContent = health.hasDraft
        ? `清理暂存恢复草稿（${formatBytes(health.draftBytes)}）`
        : '当前无暂存草稿';
    }

    breakdownEl.innerHTML = health.breakdown.length
      ? health.breakdown.map(item =>
          `<div class="storage-row">` +
            `<div><strong>${escapeHtml(item.name)}</strong>` +
            `<small>${item.pageCount} 页（${formatBytes(item.pagesBytes)}）· ${item.assetCount} 素材（${formatBytes(item.assetsBytes)}）· ${item.versionCount} 版本（${formatBytes(item.versionsBytes)}）${item.unusedAssetCount ? ` · 含 ${item.unusedAssetCount} 个未引用素材` : ''}</small></div>` +
            `<span class="storage-size">${formatBytes(item.totalBytes)}</span>` +
          `</div>`
        ).join('')
      : '<p class="panel-empty">本机暂无界筑项目数据。</p>';
  }

  function openStorageDialog() {
    renderStorageDialog();
    dialog?.showModal();
  }

  function runCleanup(kind) {
    try {
      const current = getProject();
      const rows = repo.list();
      let removed = 0;
      let reclaimed = 0;

      if (kind === 'draft') {
        if (!localStorage.getItem(DRAFT_KEY)) return note('当前没有可清理的暂存草稿');
        const before = localStorage.getItem(DRAFT_KEY).length;
        localStorage.removeItem(DRAFT_KEY);
        renderStorageDialog();
        renderDashboardMeter();
        return note(`已清理暂存草稿，释放约 ${formatBytes(before)}`);
      }

      const modified = [];
      for (const item of rows) {
        const target = current && item.id === current.id ? current : item;
        const result = kind === 'assets' ? pruneUnusedAssets(target) : trimProjectVersions(target, 3);
        if (result.removed > 0) {
          removed += result.removed;
          reclaimed += result.reclaimedBytes;
          modified.push(target);
        }
      }
      if (!removed) return note(kind === 'assets' ? '没有发现未引用的图片素材' : '所有项目版本数均不超过 3 个');
      repo.saveMany(modified);
      if (current && isEditorOpen()) {
        saveCurrent();
        renderAssets();
        renderVersions();
      }
      setQuotaAlert(false);
      renderDashboard();
      renderStorageDialog();
      note(
        kind === 'assets'
          ? `已清理 ${removed} 项未引用素材，释放约 ${formatBytes(reclaimed)}`
          : `已精简 ${removed} 个旧版本快照，释放约 ${formatBytes(reclaimed)}`
      );
    } catch (error) {
      note(error?.message || '清理失败，请先备份项目后再重试');
    }
  }

  document.querySelector('#storageBackupAllBtn')?.addEventListener('click', backupAll);
  document.querySelector('#storagePruneAssetsBtn')?.addEventListener('click', () => runCleanup('assets'));
  document.querySelector('#storageTrimVersionsBtn')?.addEventListener('click', () => {
    if (confirm('仅保留每个项目最近的 3 个历史版本？当前编辑中的页面内容不会受影响。')) runCleanup('versions');
  });
  document.querySelector('#storageClearDraftBtn')?.addEventListener('click', () => runCleanup('draft'));
  document.querySelector('#storageAlertBackupBtn')?.addEventListener('click', backupCurrent);
  document.querySelector('#storageAlertManageBtn')?.addEventListener('click', openStorageDialog);
  document.querySelector('#storageMenuBtn')?.addEventListener('click', () => {
    const menu = document.querySelector('#editorProjectMenu');
    if (menu) menu.open = false;
    openStorageDialog();
  });

  return {
    renderDashboardMeter,
    openStorageDialog,
    setQuotaAlert,
    getHealth
  };
}
