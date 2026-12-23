/**
 * 界筑（Jezu）可视化编辑器主运行时。
 * 模板、导出检查、存储健康与 Agent 通信已拆分至独立 ES 模块，本文件负责画布编排与交互绑定。
 */
import { setupDashboard } from './dashboard.js?v=4f0a2e04';
import { icon, loadStudioIcons } from './studio-icons.js?v=4f0a2e04';
import { createLayerTree } from './layer-tree.js?v=4f0a2e04';
import {
  selectionRoots, stripEditingState, captureSelection, instantiateSelection,
  removeSelection, translation, measureSelection, movement, alignment
} from './canvas-selection.js?v=4f0a2e04';
import { prepareTemplate, editionCss } from './studio-templates.js?v=4f0a2e04';
import { setupEditorLayout } from './agent-layout.js?v=4f0a2e04';
import { STORAGE_KEY, LocalProjectRepository, createProject, createPage, clone, makeId, safeText, slugify } from './project-store.js?v=4f0a2e04';
import { importWebsite, ImportedEditor } from './html-import.js?v=4f0a2e04';
import { createBackup, parseBackup } from './project-backup.js?v=4f0a2e04';
import { setElementLayer } from './layering.js?v=4f0a2e04';
import { GRID_SELECTOR, gridColumns, renderGridControls, resolveGrid } from './grid-editor.js?v=4f0a2e04';
import { materialCatalog, createMaterial, normalizeEditable, materialCss } from './materials.js?v=4f0a2e04';
import { canonicalPath, pageFilename } from './project-validation.js?v=4f0a2e04';
import { sanitizeProjectContent } from './html-sanitize.js?v=4f0a2e04';
import { SafeCanvasBrowser, isEditorModeShortcut, commitModeChange } from './editor-mode.js?v=4f0a2e04';
import {
  starterTemplate,
  templateFactories,
  createBlockFactories,
  createModuleFactories,
  matchModule,
  resolveTemplateHtml
} from './editor-templates.js?v=4f0a2e04';
import {
  escapeHtml,
  safeDisplay,
  displayForNode,
  buildPageHtml,
  collectProjectIssues,
  zipBundle,
  buildProjectZipFiles,
  downloadContent
} from './editor-export.js?v=4f0a2e04';
import { setupStorageUI } from './editor-storage-ui.js?v=4f0a2e04';
import { setupAgentBridge } from './editor-agent-bridge.js?v=4f0a2e04';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));

const repo = new LocalProjectRepository();
const canvas = $('#canvas');
const shell = $('#canvasShell');
const agentEmbedded = new URLSearchParams(location.search).get('agent') === '1' && window.parent !== window;
const agentUnified = agentEmbedded && new URLSearchParams(location.search).get('embedded') === '1';
if (agentUnified) {
  document.body.classList.add('agent-unified');
  const dashboardView = $('#dashboardView');
  if (dashboardView) {
    dashboardView.setAttribute('aria-hidden', 'true');
    dashboardView.inert = true;
    const hiddenHeading = dashboardView.querySelector('h1#dashboardTitle');
    if (hiddenHeading) {
      const placeholder = document.createElement('div');
      placeholder.id = 'dashboardTitle';
      placeholder.textContent = hiddenHeading.textContent;
      hiddenHeading.replaceWith(placeholder);
    }
  }
  const viewContext = $('.editor-view-context');
  const viewActions = $('.editor-view-actions');
  const modeSwitch = $('.editor-mode-switch');
  const historyControls = $('.history-controls');
  const projectMenu = $('#editorProjectMenu');
  if (viewContext && modeSwitch) viewContext.append(modeSwitch);
  if (viewContext && historyControls) viewContext.append(historyControls);
  if (viewActions && projectMenu) viewActions.append(projectMenu);
}

let project;
let savedAt;
let dirty = false;
let device = 'desktop';
let selected;
let selection = [];
let history = [];
let historyIndex = -1;
let zoom = 1;
let timer;
let draftTimer;
let gesture;
let lastCommitKey = '';
let lastCommitAt = 0;
let editorMode = 'edit';
let editScroll = { x: 0, y: 0 };
let flushingPage = false;
let inspectorTab = 'basic';
let draggedLayer = '';
let draggedBlock = null;
let clipboardItems = [];
let selectionPage;
let sendEditorContext = () => {};

const pendingEditorFields = new Set();
// Native change-only fields must also commit when a shortcut, not a click, switches mode.
document.addEventListener('input', event => {
  const control = event.target;
  if (control.matches?.('input:not([type="file"]),textarea,select') && control.closest('#editorView') && !canvas.contains(control)) {
    pendingEditorFields.add(control);
  }
}, true);
document.addEventListener('change', event => pendingEditorFields.delete(event.target), true);

const id = () => makeId('node');
const page = () => project.pages.find(p => p.id === project.currentPageId) || project.pages[0];
const text = escapeHtml;
const domToken = value => String(value || '').trim().replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 60);
const classTokens = value => String(value || '').split(/\s+/).map(domToken).filter(Boolean).join(' ');

function note(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(note.t);
  note.t = setTimeout(() => toast.classList.remove('show'), 2600);
}

const blocks = createBlockFactories(id);
const modules = createModuleFactories(id);
materialCatalog.forEach(item => {
  blocks[item.key] = () => createMaterial(item.key, id);
});

const extraGroups = document.createElement('div');
extraGroups.className = 'material-groups';
extraGroups.innerHTML = ['内容', '表单', '布局', '模块'].map(category =>
  `<section class="block-group"><div class="group-title"><span>${category}素材</span></div><div class="block-grid">` +
  materialCatalog.filter(item => item.category === category).map(item =>
    `<button class="block-card" type="button" draggable="true" data-type="${item.key}" title="添加${item.name}"><b>${item.icon}</b><span>${item.name}</span></button>`
  ).join('') +
  `</div></section>`
).join('');
$('#basicBlocks').closest('.block-group').after(extraGroups);

const materialStyle = document.createElement('style');
materialStyle.textContent = materialCss + editionCss;
document.head.append(materialStyle);

// ── 画布序列化与历史管理 ──────────────────────────────────────────

function saveCanvas() {
  if (!project || page().imported) return;
  normalizeEditable(canvas, id);
  const copy = canvas.cloneNode(true);
  copy.querySelectorAll('*').forEach(stripEditingState);
  page().html = copy.innerHTML;
}

function applyResponsive() {
  if (device === 'desktop') return;
  canvas.querySelectorAll('[data-id]').forEach(node => {
    const tablet = page().responsive?.tablet?.[node.dataset.id] || {};
    const mobile = device === 'mobile' ? page().responsive?.mobile?.[node.dataset.id] || {} : {};
    const data = { ...tablet, ...mobile, styles: { ...(tablet.styles || {}), ...(mobile.styles || {}) } };
    node.dataset.baseStyle = node.getAttribute('style') || '';
    Object.entries(data.styles || {}).forEach(([key, value]) => { node.style[key] = value; });
    if (data.hidden === true) node.style.display = 'none';
    else if (data.hidden === false) node.style.display = safeDisplay(data.display) || displayForNode(node);
  });
}

function render(keepId, browseFragment = '') {
  editorLayout.showPage(page());
  sendEditorContext();
  document.body.classList.toggle('import-mode', Boolean(page().imported));
  canvas.hidden = Boolean(page().imported) || editorMode === 'browse';
  if (page().imported) {
    closeInspector();
    importedEditor.show(device);
  } else {
    importedEditor.hide();
    const previous = selectionPage === page().id ? selection.map(node => node.dataset.id) : [];
    const ids = keepId ? (Array.isArray(keepId) ? keepId : [keepId]) : previous;
    canvas.innerHTML = page().html || '';
    normalizeEditable(canvas, id);
    applyResponsive();
    const byId = new Map(Array.from(canvas.querySelectorAll('.web-node'), node => [node.dataset.id, node]));
    setSelection(ids.map(key => byId.get(key)).filter(Boolean));
  }
  renderPanels();
  syncEditorMode(true, browseFragment);
}

function historySnapshot() {
  // Exclude assets and previous snapshots before cloning large multimedia projects.
  return clone({...project, assets: [], versions: []});
}

function commit(coalesceKey = '') {
  saveCanvas();
  const current = historySnapshot();
  const before = history[historyIndex];
  if (before && JSON.stringify(before.pages) === JSON.stringify(current.pages) && before.name === current.name) return;
  const now = Date.now();
  const coalesce = coalesceKey && coalesceKey === lastCommitKey && now - lastCommitAt < 900 && historyIndex >= 0;
  if (coalesce) {
    history[historyIndex] = current;
  } else {
    history = history.slice(0, historyIndex + 1);
    history.push(current);
    if (history.length > 60) history.shift();
    historyIndex = history.length - 1;
  }
  lastCommitKey = coalesceKey;
  lastCommitAt = now;
  $('#undoBtn').disabled = editorMode !== 'edit' || historyIndex < 1;
  $('#redoBtn').disabled = true;
  dirty = true;
  layers.update();
  if (selected) placeTools();
  if (!$('#projectConflict').hidden) return;
  $('#saveState').innerHTML = '<i></i> 正在保存…';
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => {
    try {
      repo.saveDraft(project, savedAt);
    } catch (error) {
      if (error.code === 'PROJECT_CONFLICT') return showConflict(error.removed);
      storageUI.setQuotaAlert(true);
      note('本机存储空间不足，请及时导出备份或清理存储空间');
    }
  }, 280);
  clearTimeout(timer);
  timer = setTimeout(save, 650);
}

function save() {
  try {
    flushCurrentPage();
    clearTimeout(timer);
    clearTimeout(draftTimer);
    const previous = savedAt;
    project = repo.save(project, previous);
    savedAt = project.updatedAt;
    dirty = false;
    $('#projectConflict').hidden = true;
    try { repo.clearDraft(project.id, previous); } catch { /* successful commit takes priority */ }
    storageUI.setQuotaAlert(false);
    $('#saveState').innerHTML = '<i></i> 已保存 · 刚刚';
    sendEditorContext();
    return true;
  } catch (error) {
    if (error.code === 'PROJECT_CONFLICT') {
      showConflict(error.removed);
      return false;
    }
    dirty = true;
    storageUI.setQuotaAlert(true);
    try {
      repo.saveDraft(project, savedAt);
      $('#saveState').textContent = '保存失败 · 已保留草稿';
    } catch {
      $('#saveState').textContent = '保存失败 · 请导出备份';
      note('存储空间不足，当前内容仍在画布中，请勿刷新');
    }
    return false;
  }
}

function undo(index) {
  if (editorMode !== 'edit') return;
  const offset = index - historyIndex;
  flushCurrentPage();
  index = historyIndex + offset;
  if (index < 0 || index >= history.length) return;
  const { assets, versions } = project;
  project = { ...clone(history[index]), assets, versions };
  historyIndex = index;
  lastCommitKey = '';
  render();
  $('#undoBtn').disabled = index < 1;
  $('#redoBtn').disabled = index >= history.length - 1;
  save();
}

function flushCurrentPage() {
  if (!project || $('#editorView').hidden || flushingPage) return;
  flushingPage = true;
  try {
    const controls = [...pendingEditorFields];
    document.activeElement?.blur?.();
    for (const control of controls) {
      if (!pendingEditorFields.delete(control) || !control.isConnected || control.disabled) continue;
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (gesture) {
      gesture = null;
      commit();
    }
    if (page().imported) importedEditor.flush();
    else saveCanvas();
  } finally {
    flushingPage = false;
  }
}

// ── 选中、自由布局与属性检查器 ────────────────────────────────────

const selectionBounds = new ResizeObserver(() => placeTools());
function setSelection(nodes) {
  selection.forEach(node => node.classList.remove('selected'));
  selection = [...new Set(nodes)];
  selectionPage = page()?.id;
  selected = selection.at(-1);
  selectionBounds.disconnect();
  canvas.classList.toggle('has-multiple', selection.length > 1);
  if (selected) {
    selectionBounds.observe(shell);
    selectionBounds.observe(canvas);
  }
  selection.forEach(node => {
    node.classList.add('selected');
    selectionBounds.observe(node);
  });
  editorLayout.showSelection(selected);
  $('#inspector').hidden = !selected;
  $('#emptyInspector').hidden = Boolean(selected);
  if (selected) syncInspector();
  placeTools();
  renderLayers(true);
}

function closeInspector() {
  setSelection([]);
}

function select(node, append = false) {
  if (!node) return;
  if (!append) return setSelection([node]);
  setSelection(selection.includes(node) ? selection.filter(item => item !== node) : [...selection, node]);
}

function placeTools() {
  const tools = $('#selectionTools');
  const targets = editorMode === 'edit' && selected?.isConnected ? selectionRoots(selection) : [];
  const rects = targets.map(node => node.getBoundingClientRect()).filter(rect => rect.width && rect.height);
  tools.hidden = !rects.length;
  if (tools.hidden) return;
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  const b = $('.stage-area').getBoundingClientRect();
  tools.classList.toggle('multiple', selection.length > 1);
  tools.dataset.count = selection.length + ' 个元素';
  $('#resizeHandle').hidden = selection.length > 1;
  tools.style.left = left - b.left + 'px';
  tools.style.top = top - b.top + 'px';
  tools.style.width = Math.max(...rects.map(rect => rect.right)) - left + 'px';
  tools.style.height = Math.max(...rects.map(rect => rect.bottom)) - top + 'px';
}

function applyPositions(positions) {
  for (const {node, x, y} of positions) {
    const value = `${Math.round(x * 100) / 100}px ${Math.round(y * 100) / 100}px`;
    setStyle(node, 'translate', value);
  }
  placeTools();
}

function nudgeSelection(dx, dy) {
  const measured = measureSelection(selection, canvas, zoom);
  if (!measured.length) return;
  applyPositions(movement(measured, dx, dy));
  commit('move-' + device + '-' + measured.map(item => item.node.dataset.id).join(','));
  syncInspector();
}

const selectionLayout = $('#selectionLayout');
selectionLayout.innerHTML = '<div class="field-title"><span>对齐与分布</span><small>按选区边界</small></div><div>' + [
  ['left', '左对齐', 'AlignStartVertical'], ['centerX', '水平居中', 'AlignCenterVertical'],
  ['right', '右对齐', 'AlignEndVertical'], ['spaceX', '水平等距分布中心点', 'AlignHorizontalDistributeCenter'],
  ['top', '顶部对齐', 'AlignStartHorizontal'], ['centerY', '垂直居中', 'AlignCenterHorizontal'],
  ['bottom', '底部对齐', 'AlignEndHorizontal'], ['spaceY', '垂直等距分布中心点', 'AlignVerticalDistributeCenter']
].map(([mode, label, symbol]) => `<button type="button" data-arrange="${mode}" aria-label="${label}" title="${label}">${icon(symbol, 16)}</button>`).join('') + '</div>';
selectionLayout.addEventListener('click', event => {
  const action = event.target.closest('[data-arrange]');
  if (!action) return;
  const positions = alignment(measureSelection(selection, canvas, zoom), action.dataset.arrange);
  if (!positions.length) return;
  applyPositions(positions);
  commit();
  syncInspector();
  note('已' + action.title);
});

function override(node) {
  if (device === 'desktop') return null;
  page().responsive ||= { tablet: {}, mobile: {} };
  page().responsive[device] ||= {};
  return page().responsive[device][node.dataset.id] ||= { styles: {} };
}

function setStyle(node, key, value) {
  if (node.dataset.locked === 'true') return;
  if (/NaN|Infinity/.test(String(value))) return;
  if (device === 'desktop') {
    node.style[key] = value;
    if (key === 'gridTemplateColumns' && node.matches(GRID_SELECTOR)) {
      page().responsive ||= { tablet: {}, mobile: {} };
      for (const [breakpoint, columns] of [['tablet', 2], ['mobile', 1]]) {
        page().responsive[breakpoint] ||= {};
        const data = page().responsive[breakpoint][node.dataset.id] ||= { styles: {} };
        data.styles ||= {};
        data.styles.gridTemplateColumns ||= gridColumns(columns);
      }
    }
  } else {
    const data = override(node);
    data.styles ||= {};
    data.styles[key] = value;
    node.style[key] = value;
  }
}

const gridProperties = document.createElement('section');
gridProperties.className = 'grid-properties';
gridProperties.hidden = true;
$('.selection-name').after(gridProperties);

const materialProperties = document.createElement('div');
materialProperties.className = 'material-properties';
materialProperties.hidden = true;
gridProperties.after(materialProperties);

function applyInspectorTab() {
  const groups = [
    ['basic', [$('#contentField'), $('#linkField'), $('#imageField'), $('#alignControl')?.closest('.field'), gridProperties, materialProperties, $('#moveUpBtn')?.closest('.layer-actions')]],
    ['style', [$('#colorInput')?.closest('.split-fields'), $('#fontSizeInput')?.closest('.field'), $('#fontWeightControl')?.closest('.field'), $('#lineHeightInput')?.closest('.field'), $('#paddingInput')?.closest('.field'), $('#radiusInput')?.closest('.field')]],
    ['layout', [$('.layout-editor')]],
    ['responsive', [$('.responsive-editor')]],
    ['advanced', [$('.advanced-editor')]]
  ];
  for (const [name, nodes] of groups) {
    for (const node of nodes) {
      if (!node) continue;
      node.hidden = name !== inspectorTab || node.dataset.contextHidden === 'true';
    }
  }
}

function setInspectorTab(name) {
  inspectorTab = name;
  $$('[data-inspector-tab]').forEach(button => {
    const active = button.dataset.inspectorTab === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  });
  applyInspectorTab();
}

function syncMaterialProperties(node) {
  renderGridControls(gridProperties, node, {
    device,
    setStyle,
    commit,
    select,
    normalize: normalizeEditable,
    nextId: id,
    duplicate: node => duplicateNodes([node]),
    remove: node => removeSelection([node], page()),
    reset: grid => {
      const overrides = page().responsive?.[device]?.[grid.dataset.id];
      if (overrides) {
        for (const key of ['gridTemplateColumns', 'gap', 'columnGap', 'rowGap']) delete overrides.styles[key];
      }
      render();
    }
  });
  gridProperties.dataset.contextHidden = String(!resolveGrid(node));
  const control = node.matches('progress,input,textarea,select,label') ? node : node.querySelector('progress,input,textarea,select');
  materialProperties.dataset.contextHidden = String(!control);
  materialProperties.replaceChildren();

  const addField = (labelText, value, onChange, type = 'text') => {
    const wrap = document.createElement('label');
    wrap.className = 'field';
    const caption = document.createElement('span');
    caption.textContent = labelText;
    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    input.disabled = node.dataset.locked === 'true';
    if (type !== 'textarea') input.type = type;
    input.value = value;
    input.addEventListener('input', () => { onChange(input.value); commit(); });
    wrap.append(caption, input);
    materialProperties.append(wrap);
  };

  if (control?.tagName === 'PROGRESS') {
    addField('完成百分比（0–100）', control.value, value => {
      control.max = 100;
      control.value = Math.max(0, Math.min(100, Number(value) || 0));
      control.setAttribute('value', control.value);
      control.textContent = control.value + '%';
    }, 'number');
  }
  const target = control?.tagName === 'LABEL' ? control.querySelector('input,textarea,select') : control;
  const label = target?.closest('label');
  if (label) {
    addField(
      '字段名称',
      Array.from(label.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(),
      value => {
        Array.from(label.childNodes).filter(n => n.nodeType === 3).forEach(n => n.remove());
        label.prepend(document.createTextNode(value));
      }
    );
  }
  if (target?.tagName === 'SELECT') {
    addField(
      '选项（每行一项）',
      Array.from(target.options).map(option => option.text).join('\n'),
      value => {
        target.replaceChildren(...value.split('\n').filter(Boolean).slice(0, 50).map(item => {
          const option = document.createElement('option');
          option.textContent = item;
          return option;
        }));
      },
      'textarea'
    );
  } else if (target?.matches('textarea,input:not([type=checkbox]):not([type=date])')) {
    addField('输入提示', target.placeholder || '', value => { target.placeholder = value; });
  }
}

function syncInspector() {
  const node = selected;
  const style = getComputedStyle(node);
  const rect = node.getBoundingClientRect();
  const move = translation(node.style.translate);
  const multiple = selection.length > 1;
  const unlocked = selection.filter(item => item.dataset.locked !== 'true');
  const movable = multiple ? measureSelection(selection, canvas, zoom).length : unlocked.length;
  $('#inspector').classList.toggle('multi-selection', multiple);
  selectionLayout.hidden = !multiple;
  for (const button of selectionLayout.querySelectorAll('button')) {
    button.disabled = movable < (button.dataset.arrange.startsWith('space') ? 3 : 2);
  }
  for (const button of $$('#deleteBtn,#moveUpBtn,#moveDownBtn,#frontBtn,#backBtn,#hideBtn,#resetLayoutBtn')) {
    button.disabled = !unlocked.length;
  }
  $('#hideOnDevice').disabled = !unlocked.length;
  $('#resetResponsiveBtn').disabled = !unlocked.length || device === 'desktop';
  const type = node.dataset.type || 'section';

  $('#selectionName').textContent = multiple ? `已选择 ${selection.length} 个元素${unlocked.length < selection.length ? ' · 含锁定' : ''}` : (node.dataset.label || type);
  $('#contentField').dataset.contextHidden = String(multiple || ['section', 'image', 'divider', 'spacer'].includes(type) || Array.from(node.children).some(c => c.tagName !== 'BR'));
  $('#linkField').dataset.contextHidden = String(multiple || node.tagName !== 'A');
  $('#imageField').dataset.contextHidden = String(multiple || type !== 'image');
  $('#contentInput').value = type === 'input' ? node.placeholder : node.textContent.trim();
  $('#linkInput').value = node.getAttribute('href') || '';

  const pickColor = (value, fallback) => {
    if (!value || value === 'transparent') return fallback;
    if (value.startsWith('#')) return value.slice(1);
    const matches = value.match(/[\d.]+/g);
    if (!matches || matches.length < 3 || (matches.length >= 4 && Number(matches[3]) === 0)) return fallback;
    return matches.slice(0, 3).map(n => Math.max(0, Math.min(255, Math.round(+n))).toString(16).padStart(2, '0')).join('');
  };
  $('#colorInput').value = '#' + pickColor(style.color, '162033');
  $('#colorText').value = $('#colorInput').value;
  $('#bgInput').value = '#' + pickColor(style.backgroundColor, 'ffffff');
  $('#bgText').value = $('#bgInput').value;

  const fontSize = parseInt(style.fontSize) || 16;
  [
    ['fontSizeInput', 'fontSizeOut', fontSize, 'px'],
    ['paddingInput', 'paddingOut', parseInt(style.padding) || 0, 'px'],
    ['radiusInput', 'radiusOut', parseInt(style.borderRadius) || 0, 'px']
  ].forEach(([inputId, outId, val, unit]) => {
    $('#' + inputId).value = val;
    $('#' + outId).value = val + unit;
  });

  const inlineLh = parseFloat(node.style.lineHeight);
  const computedLh = parseFloat(style.lineHeight);
  const rawLh = Number.isFinite(inlineLh) && !/px$/i.test(node.style.lineHeight)
    ? inlineLh
    : Number.isFinite(computedLh) ? computedLh / fontSize : 1.5;
  const lh = Math.max(1, Math.min(2.4, Math.round(rawLh * 10) / 10));
  $('#lineHeightInput').value = lh;
  $('#lineHeightOut').value = String(lh);

  const alignMap = { start: 'left', end: 'right' };
  const activeAlign = alignMap[style.textAlign] || style.textAlign || 'left';
  $$('#alignControl button').forEach(btn => {
    const active = btn.dataset.value === activeAlign;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  const weight = parseInt(style.fontWeight) || 400;
  const weightBucket = weight <= 500 ? '400' : weight <= 700 ? '600' : '800';
  $$('#fontWeightControl button').forEach(btn => {
    const active = btn.dataset.value === weightBucket;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  $('#positionXInput').value = Math.round(move.x);
  $('#positionYInput').value = Math.round(move.y);
  $('#elementWidthInput').value = Math.round(rect.width / zoom);
  $('#elementHeightInput').value = Math.round(rect.height / zoom);
  $('#elementLabelInput').value = node.dataset.label || '';
  $('#elementIdInput').value = node.id || '';
  $('#customClassInput').value = Array.from(node.classList).filter(x => x !== 'web-node' && x !== 'selected').join(' ');

  const isLocked = !unlocked.length;
  const isHidden = unlocked.length > 0 && unlocked.every(item => item.style.visibility === 'hidden');
  $('#lockBtn').textContent = isLocked ? '解锁' : '锁定';
  $('#lockBtn').setAttribute('aria-pressed', String(isLocked));
  $('#hideBtn').textContent = isHidden ? '显示' : '隐藏';
  $('#hideBtn').setAttribute('aria-pressed', String(isHidden));

  const responsive = device === 'desktop' ? {} : page().responsive?.[device]?.[node.dataset.id] || {};
  const hidden = selection.filter(item => device === 'desktop' ? item.style.display === 'none' : page().responsive?.[device]?.[item.dataset.id]?.hidden);
  $('#hideOnDevice').checked = hidden.length === selection.length;
  $('#hideOnDevice').indeterminate = hidden.length > 0 && hidden.length < selection.length;
  $('#responsiveState').textContent = device === 'desktop'
    ? '桌面基础样式'
    : `${device === 'tablet' ? '平板' : '手机'}端覆盖 ${Object.keys(responsive.styles || {}).length} 项`;

  if (multiple) {
    gridProperties.dataset.contextHidden = 'true';
    materialProperties.dataset.contextHidden = 'true';
  } else syncMaterialProperties(node);
  if (type === 'image') {
    const img = node.querySelector('img');
    $('#imageAltInput').value = img?.alt || '';
    const imgH = Math.max(120, Math.min(720, parseInt(style.height) || 320));
    const imgW = Math.max(20, Math.min(100, Math.round(rect.width / (node.parentElement?.clientWidth || canvas.clientWidth) * 100)));
    const focus = Math.max(0, Math.min(100, Math.round(Number(node.dataset.focus ?? 50))));
    $('#imageHeightInput').value = imgH;
    $('#imageHeightOut').value = imgH + 'px';
    $('#imageWidthInput').value = imgW;
    $('#imageWidthOut').value = imgW + '%';
    $('#imageFocusInput').value = focus;
    $('#imageFocusOut').value = focus + '%';
    const ratio = (node.style.aspectRatio || '').replace(/\s+/g, '');
    $('#imageRatioInput').value = ['1/1', '4/3', '16/9', '3/2'].includes(ratio) ? ratio : 'free';
    const fit = img?.style.objectFit || 'cover';
    $$('#imageFitControl button').forEach(btn => {
      const active = btn.dataset.value === fit;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    const hpos = node.dataset.hpos || (img?.style.objectPosition || 'center').split(/\s+/)[0] || 'center';
    $$('#imagePositionControl button').forEach(btn => {
      const active = btn.dataset.value === hpos;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }
  applyInspectorTab();
}

// ── 元素添加、设备切换与仪表盘 ────────────────────────────────────

function addBlock(kind) {
  const create = blocks[kind] || modules[kind];
  if (!create) return;
  if (device !== 'desktop') setDevice('desktop');
  canvas.insertAdjacentHTML('beforeend', create());
  normalizeEditable(canvas, id);
  const node = canvas.lastElementChild;
  commit();
  select(node);
  editorLayout.finishInsertion();
  node.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
  note('模块已添加，可继续拖动和编辑');
}

function addBlockAtPoint(kind, clientY) {
  const create = blocks[kind] || modules[kind];
  if (!create) return;
  if (device !== 'desktop') setDevice('desktop');
  const template = document.createElement('template');
  template.innerHTML = create().trim();
  const node = template.content.firstElementChild;
  if (!node) return;
  const before = Array.from(canvas.children).find(item => {
    const rect = item.getBoundingClientRect();
    return clientY < rect.top + rect.height / 2;
  });
  canvas.insertBefore(node, before || null);
  normalizeEditable(canvas, id);
  commit();
  select(node);
  node.scrollIntoView({ behavior: 'smooth', block: 'center' });
  note('模块已插入到指定位置');
}

function syncDeviceButtons() {
  $$('button[data-device]').forEach(button => {
    const active = button.dataset.device === device;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function setDevice(next) {
  if (device === next) return;
  flushCurrentPage();
  device = next;
  syncDeviceButtons();
  canvas.dataset.device = next;
  render();
  note(
    page().imported
      ? '已切换预览尺寸 · 导入页样式沿用原网页响应式规则'
      : next === 'desktop' ? '桌面基础样式' : next === 'tablet' ? '平板端覆盖样式' : '手机端覆盖样式'
  );
}

function renderDashboard() {
  dashboard?.render();
}

function openProject(projectId) {
  const switching = project && !$('#editorView').hidden && project.id !== projectId;
  clearTimeout(timer);
  clearTimeout(draftTimer);
  if (switching) {
    flushCurrentPage();
    clearTimeout(timer);
    clearTimeout(draftTimer);
    if (!save()) {
      note('当前项目保存失败，已停止切换，请先导出备份');
      return false;
    }
  }
  const next = repo.get(projectId);
  if (!next) {
    note('项目不存在');
    return false;
  }
  return installProject(next);
}

function installProject(next) {
  clearTimeout(timer);
  clearTimeout(draftTimer);
  project = next;
  savedAt = next.updatedAt;
  const draft = repo.loadDraft(next.id, savedAt);
  dirty = Boolean(draft && new Date(draft.savedAt) > new Date(project.updatedAt));
  if (dirty) project = draft.project;
  $('#projectConflict').hidden = true;
  sanitizeProjectContent(project, { resetImportedScripts: false });
  repo.setActive(project.id);
  storageUI.setQuotaAlert(false);
  $('#dashboardView').hidden = true;
  dashboard?.suspend();
  $('#editorView').hidden = false;
  $('#projectName').value = project.name;
  device = 'desktop';
  canvas.dataset.device = device;
  syncDeviceButtons();
  render();
  history = [historySnapshot()];
  historyIndex = 0;
  lastCommitKey = '';
  $('#undoBtn').disabled = true;
  $('#redoBtn').disabled = true;
  $('#saveState').innerHTML = dirty ? '<i></i> 已恢复草稿' : '<i></i> 已打开';
  if (!agentEmbedded && !page().imported) {
    try { if (!localStorage.getItem('jiezhu-onboarding-v1')) $('#onboardingDialog').showModal(); }
    catch { /* Optional help is also available in the project menu. */ }
  }
  return true;
}

function showConflict(removed) {
  clearTimeout(timer);
  clearTimeout(draftTimer);
  storageUI.setQuotaAlert(false);
  $('#saveState').textContent = '自动保存已暂停';
  $('#projectConflictText').textContent = removed
    ? '其他标签页已删除原项目，当前画布仍可保存为副本。'
    : '其他标签页已更新项目。已暂停自动保存，请选择要保留的版本。';
  $('#projectReload').hidden = removed;
  $('#projectConflict').hidden = false;
}

window.addEventListener('storage', event => {
  if (!project || $('#editorView').hidden || (event.key !== STORAGE_KEY && event.key !== null)) return;
  try {
    const current = repo.readRows().find(item => item.id === project.id);
    if (current?.updatedAt !== savedAt) showConflict(!current);
  } catch { /* writes still require a readable store */ }
});

$('#projectReload').addEventListener('click', () => {
  flushCurrentPage();
  if (dirty && !confirm('放弃本窗口未保存的修改并载入最新版本？可先下载备份。')) return;
  const next = repo.get(project.id);
  if (next) installProject(next);
  else note('原项目无法读取，请另存为副本或下载备份。');
});
$('#projectBackup').addEventListener('click', () => {
  flushCurrentPage();
  downloadBackup(project, slugify(project.name, '界筑项目'));
});
$('#projectFork').addEventListener('click', () => {
  flushCurrentPage();
  const originalId = project.id;
  const now = new Date().toISOString();
  try {
    const next = repo.save({...project, id:makeId('project'), name:project.name.slice(0, 32) + ' · 本页副本',
      createdAt:now, updatedAt:now, status:'draft', publishRecords:[]});
    installProject(next);
    if (agentEmbedded) window.parent.postMessage({type:'JZ_FORK', originalId, projectId:next.id}, location.origin);
    note('本页已另存为副本，原项目保持不变。');
  } catch { note('无法保存副本，请下载备份后检查本机存储空间。'); }
});

function renderPanels() {
  renderPages();
  renderAssets();
  $('#moduleList').innerHTML = Object.entries({
    features: '功能介绍',
    team: '团队介绍',
    pricing: '价格方案',
    faq: '常见问题',
    contact: '联系方式'
  }).map(([key, label]) => `<button class="module-button" data-module="${key}"><span>${label}</span><b>＋</b></button>`).join('');
}

function renderPages() {
  $('#pageList').innerHTML = project.pages.map(p =>
    `<div class="page-row ${p.id === project.currentPageId ? 'active' : ''}">` +
      `<button data-page="${text(p.id)}" aria-label="打开${text(p.name)}">${p.isHome ? '⌂' : '□'}</button>` +
      `<strong data-page="${text(p.id)}">${text(p.name)}</strong>` +
      `<button data-rename-page="${text(p.id)}" aria-label="重命名${text(p.name)}">✎</button>` +
      `<button data-copy-page="${text(p.id)}" aria-label="复制${text(p.name)}">⧉</button>` +
      (project.pages.length > 1 ? `<button data-delete-page="${text(p.id)}" aria-label="删除${text(p.name)}">⌫</button>` : '') +
    `</div>`
  ).join('');
  $('#pageTitleInput').value = page().title || '';
  $('#pagePathInput').value = page().path || '/';
  $('#pagePathInput').disabled = page().isHome;
  $('#pageDescriptionInput').value = page().description || '';
}

function renderLayers(reveal = false) {
  layers.render(page()?.imported ? null : page()?.id, selection, reveal);
}

function renderAssets() {
  $('#assetList').innerHTML = project.assets.length
    ? project.assets.map(a =>
        `<div class="asset-row"><img src="${text(a.src)}" alt="${text(a.alt || a.name)}"><span>${text(a.name)}</span><button data-asset="${text(a.id)}">使用</button></div>`
      ).join('')
    : '<p class="panel-empty">上传图片后会显示在这里。</p>';
}

function makeProject(mode, name, promptText) {
  const html = resolveTemplateHtml(mode, promptText, id, { ...modules, timeline: blocks.timeline });
  project = createProject({ name, html });
  project.pages[0].html = html;
  project.pages[0].description = `${name}项目展示网站`;
  project = repo.save(project);
  $('#createProjectDialog').close();
  openProject(project.id);
}

// ── 检查、版本与导出 ──────────────────────────────────────────────

function build(p = page(), runScripts = false, forBundle = false) {
  return buildPageHtml(project, p, runScripts, forBundle);
}

function collectIssues() {
  flushCurrentPage();
  return collectProjectIssues(project);
}

function validate() {
  const issues = collectIssues();
  const errors = issues.filter(x => x.severity === 'error').length;
  $('#issueSummary').textContent = issues.length ? `发现 ${errors} 项需处理、${issues.length - errors} 项建议。` : '检查通过：未发现常见发布问题。';
  $('#issueList').innerHTML = issues.length
    ? issues.map((x, index) =>
        `<div class="issue-row ${x.severity}"><b>${x.severity === 'error' ? '需处理' : '建议'}</b><span>${text(x.p.name)} · ${text(x.text)}</span>${x.id && !x.p.imported ? `<button data-issue="${index}">定位</button>` : ''}</div>`
      ).join('')
    : '<div class="issue-row"><b>完成</b><span>路径、标题、链接、表单和图片说明均已检查。</span></div>';
  $('#issueList').dataset.items = JSON.stringify(issues.map(x => ({ p: x.p.id, id: x.id || '' })));
  $('#issueDialog').showModal();
  return { issues, errors };
}

function renderVersions() {
  const list = $('#versionList');
  const versions = project.versions || [];
  list.innerHTML = versions.length
    ? versions.map(v =>
        `<article class="version-row"><div><strong>${text(v.note || '手动保存')}</strong><small>${new Date(v.createdAt).toLocaleString('zh-CN')}</small></div><button data-restore-version="${text(v.id)}">恢复</button><button data-delete-version="${text(v.id)}">删除</button></article>`
      ).join('')
    : '<p class="panel-empty">还没有保存版本。建议在导出、发布和大幅修改前保存。</p>';
}

function saveVersion() {
  flushCurrentPage();
  const snapshot = clone({ ...project, assets: [], versions: [] });
  project.versions ||= [];
  project.versions.unshift({
    id: makeId('version'),
    createdAt: new Date().toISOString(),
    note: safeText($('#versionNoteInput').value, '手动保存') || '手动保存',
    project: snapshot
  });
  project.versions = project.versions.slice(0, 12);
  $('#versionNoteInput').value = '';
  commit();
  const saved = save();
  renderVersions();
  note(saved ? '版本已保存，可随时恢复' : '版本仅保留在内存，保存失败，请立即备份');
}

function downloadBackup(projects, name) {
  try {
    downloadContent(JSON.stringify(createBackup(projects)), name + '.jiezhu.json', 'application/json');
    note('项目备份已下载，请妥善保存');
  } catch (error) {
    note(error.message || '项目备份生成失败');
  }
}

function encodeAdaptiveImage(surface) {
  let src = surface.toDataURL('image/webp', 0.84);
  if (!src.startsWith('data:image/webp')) src = surface.toDataURL('image/jpeg', 0.82);
  if (src.length > 340_000) {
    const lighter = src.startsWith('data:image/webp')
      ? surface.toDataURL('image/webp', 0.68)
      : surface.toDataURL('image/jpeg', 0.68);
    if (lighter.length < src.length) src = lighter;
  }
  return src;
}

async function loadImage(file, target) {
  if (target?.dataset.locked === 'true') return note('元素已锁定，请先解锁再替换图片');
  if (!file || file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    return note('请上传 8MB 以内的 JPG、PNG、WebP 或 GIF 图片');
  }
  const owner = project;
  const ownerPage = page().id;
  try {
    note('正在处理图片…');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = data;
    });
    const surface = document.createElement('canvas');
    const scale = Math.min(1, 1440 / img.width, 1440 / img.height);
    surface.width = Math.max(1, Math.round(img.width * scale));
    surface.height = Math.max(1, Math.round(img.height * scale));
    surface.getContext('2d').drawImage(img, 0, 0, surface.width, surface.height);
    const src = encodeAdaptiveImage(surface);
    if (owner.id !== project.id || ownerPage !== page().id) return note('页面已切换，请在目标页面重新上传');
    let asset = project.assets.find(a => a.src === src);
    if (!asset) {
      asset = { id: makeId('asset'), name: file.name, src, alt: file.name, width: surface.width, height: surface.height };
      project.assets.unshift(asset);
    }
    if (target?.dataset.type === 'image' && target.isConnected) {
      const picture = document.createElement('img');
      picture.src = src;
      picture.alt = file.name;
      target.replaceChildren(picture);
      select(target);
    }
    commit();
    save();
    renderAssets();
    note('图片已压缩优化并加入素材库，可重复使用');
  } catch {
    note('图片处理失败，请检查文件是否损坏或格式是否支持');
  }
}

// ── 模式切换与子控制器初始化 ──────────────────────────────────────

const editorLayout = setupEditorLayout();

const importedEditor = new ImportedEditor({
  shell,
  right: $('.right-panel'),
  getData: () => page().imported,
  selectionChange: node => { if (editorMode === 'edit') editorLayout.showSelection(node); },
  change: data => { page().imported = data; commit(); },
  note,
  shortcut: (key, shift) => (key === 'mode' ? toggleEditorMode() : key === 's' ? save() : undo(historyIndex + (key === 'y' || shift ? 1 : -1)))
});

const canvasBrowser = new SafeCanvasBrowser({
  shell,
  note,
  navigate: navigateBrowsePage,
  shortcut: key => (key === 'mode' ? toggleEditorMode() : save()),
  ready: () => {
    if (editorMode === 'browse') {
      $('#editorModeStatus').textContent = '浏览模式 · 锚点 / 折叠 / 原生输入可用；脚本禁用，表单不发送，试填不保存';
    }
  },
  position: value => { $('#pagePosition').textContent = value + '%'; }
});

const storageUI = setupStorageUI({
  repo,
  getProject: () => project,
  isEditorOpen: () => !$('#editorView').hidden,
  saveCurrent: () => save(),
  renderDashboard,
  renderAssets,
  renderVersions,
  backupAll: () => {
    const projects = repo.list();
    if (!projects.length) return note('还没有可备份的项目');
    downloadBackup(projects, '界筑-全部项目-' + new Date().toISOString().slice(0, 10));
  },
  backupCurrent: () => {
    if (project) downloadBackup(project, slugify(project.name, '界筑项目'));
  },
  note
});

function syncEditorMode(refreshBrowse = false, fragment = '') {
  const browsing = editorMode === 'browse';
  $('#editorView').dataset.editorMode = editorMode;
  document.body.classList.toggle('browse-mode', browsing);
  $$('button[data-editor-mode]').forEach(button => {
    const active = button.dataset.editorMode === editorMode;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
    button.tabIndex = active ? 0 : -1;
  });
  editorLayout.setMode(editorMode);
  importedEditor.setMode(editorMode);
  canvas.hidden = browsing || Boolean(page().imported);
  canvas.inert = browsing;
  for (const btnId of ['clearBtn', 'zoomOutBtn', 'zoomInBtn']) $('#' + btnId).disabled = browsing;
  $('#undoBtn').disabled = browsing || historyIndex < 1;
  $('#redoBtn').disabled = browsing || historyIndex >= history.length - 1;
  $('#selectionTools').inert = browsing;
  if (browsing) {
    $('#selectionTools').hidden = true;
    if (refreshBrowse) {
      $('#editorModeStatus').textContent = '浏览模式 · 正在载入安全的静态页面…';
      canvasBrowser.show(build(page(), false), device, { fragment });
    }
  } else {
    canvasBrowser.hide();
    $('#editorModeStatus').textContent = '编辑模式 · 点击选择元素，双击编辑文字';
    placeTools();
  }
}

function setEditorMode(next) {
  if (!project || $('#editorView').hidden || !['edit', 'browse'].includes(next) || next === editorMode) return false;
  const previous = editorMode;
  return commitModeChange({
    flush: flushCurrentPage,
    save,
    apply: () => {
      if (next === 'browse') editScroll = { x: shell.scrollLeft, y: shell.scrollTop };
      try {
        editorMode = next;
        syncEditorMode(true);
      } catch (error) {
        editorMode = previous;
        syncEditorMode();
        throw error;
      }
      if (next === 'edit') {
        shell.scrollTo(editScroll.x, editScroll.y);
        editorLayout.showSelection(page().imported ? importedEditor.node : selected);
      } else {
        shell.scrollTo(0, 0);
      }
    },
    failed: () => { note('保存失败，未切换鼠标模式；当前修改仍在原画布，请重试或先导出备份'); }
  });
}

function toggleEditorMode() {
  return setEditorMode(editorMode === 'edit' ? 'browse' : 'edit');
}

function navigateBrowsePage(href) {
  if (editorMode !== 'browse') return false;
  const [pathAndQuery, ...hashParts] = href.split('#');
  const routePath = pathAndQuery.split('?')[0];
  const fragment = hashParts.length ? '#' + hashParts.join('#') : '';
  const current = page();
  let route;
  try {
    route = decodeURIComponent(new URL(routePath || pageFilename(current), 'https://project.invalid/' + pageFilename(current)).pathname);
  } catch {
    return false;
  }
  const target = !routePath
    ? current
    : project.pages.find(item => {
        const candidates = [item.path, '/' + pageFilename(item)];
        if (item.imported?.name) candidates.push('/' + item.imported.name);
        return candidates.some(candidate => canonicalPath(candidate) === canonicalPath(route));
      });
  if (!target) return false;
  if (target.id === current.id) {
    if (fragment) canvasBrowser.scrollToFragment(fragment);
    return true;
  }
  if (!save()) {
    note('保存失败，已停止页面跳转；当前内容仍保留');
    return true;
  }
  project.currentPageId = target.id;
  editScroll = { x: 0, y: 0 };
  render(undefined, fragment);
  return true;
}

// ── 工作台、左侧面板与图层事件 ────────────────────────────────────

$('#dashboardView').addEventListener('click', event => {
  const openBtn = event.target.closest('[data-open]');
  const copyBtn = event.target.closest('[data-copy]');
  const renameBtn = event.target.closest('[data-rename]');
  const deleteBtn = event.target.closest('[data-delete]');
  if (openBtn) openProject(openBtn.dataset.open);
  if (copyBtn) {
    try {
      repo.duplicate(copyBtn.dataset.copy);
      renderDashboard();
    } catch {
      note('复制失败，请检查本机存储空间');
    }
  }
  if (renameBtn) {
    const target = repo.get(renameBtn.dataset.rename);
    if (target) dashboard?.rename(target);
  }
  if (deleteBtn) {
    const target = repo.get(deleteBtn.dataset.delete);
    if (!target) return renderDashboard();
    $('#confirmTitle').textContent = '删除项目';
    $('#confirmText').textContent = `“${target.name}”及其全部页面将从本机删除。`;
    const dialog = $('#confirmDialog');
    dialog.returnValue = '';
    dialog.showModal();
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'confirm') {
        try {
          repo.remove(deleteBtn.dataset.delete, target.updatedAt);
          repo.clearDraft(deleteBtn.dataset.delete);
          renderDashboard();
        } catch (error) { note(error.code === 'PROJECT_CONFLICT' ? '项目在确认期间发生变化，请核对后重试。' : '删除失败，请检查浏览器存储权限'); }
      }
    }, { once: true });
  }
});

$('#backToDashboardBtn').addEventListener('click', () => {
  if (!save()) return note('当前项目保存失败，请先导出备份');
  $('#editorView').hidden = true;
  $('#dashboardView').hidden = false;
  renderDashboard();
  sendEditorContext();
});
$('#projectName').addEventListener('input', event => {
  project.name = safeText(event.target.value, '未命名项目') || '未命名项目';
  commit('project-name');
});

const layerList = $('#layerList');
const layers = createLayerTree({
  canvas, list: layerList, search: $('#layerSearch'),
  choose(node, append) {
    select(node, append);
    node.scrollIntoView({block:'center', inline:'nearest'});
  }
});
layerList.addEventListener('dragstart', event => {
  const row = event.target.closest('[data-layer]');
  if (!row) return;
  const node = canvas.querySelector('[data-id="' + CSS.escape(row.dataset.layer) + '"]');
  if (!node || node.dataset.locked === 'true') {
    event.preventDefault();
    note('锁定元素不能拖动排序');
    return;
  }
  draggedLayer = row.dataset.layer;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', draggedLayer);
});
// With adjacent rows the insertion line on one edge would leave the order
// unchanged. Use the whole neighbor as a target, and show the actual edge.
function layerDropTarget(event) {
  const row = event.target.closest('[data-layer]');
  if (!row || !draggedLayer || row.dataset.layer === draggedLayer) return;
  const byId = key => canvas.querySelector('[data-id="' + CSS.escape(key) + '"]');
  const node = byId(draggedLayer);
  const target = byId(row.dataset.layer);
  if (!node || !target || node.dataset.locked === 'true') return;
  const sameParent = node.parentElement === target.parentElement;
  const bounds = row.getBoundingClientRect();
  const before = target.nextElementSibling === node ||
    (target.previousElementSibling !== node && event.clientY < bounds.top + bounds.height / 2);
  return {row, node, target, sameParent, before};
}
function clearLayerDrop() {
  layerList.querySelector('[data-insert]')?.removeAttribute('data-insert');
}
layerList.addEventListener('dragover', event => {
  const drop = layerDropTarget(event);
  clearLayerDrop();
  if (!drop) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = drop.sameParent ? 'move' : 'none';
  if (drop.sameParent) drop.row.dataset.insert = drop.before ? 'before' : 'after';
});
layerList.addEventListener('dragleave', event => {
  if (!layerList.contains(event.relatedTarget)) clearLayerDrop();
});
layerList.addEventListener('drop', event => {
  const drop = layerDropTarget(event);
  clearLayerDrop();
  draggedLayer = '';
  if (!drop) return;
  event.preventDefault();
  if (!drop.sameParent) return note('目前支持同一容器内的图层排序');
  if (drop.before) drop.target.before(drop.node);
  else drop.target.after(drop.node);
  commit();
  select(drop.node);
  note('图层顺序已更新');
});
layerList.addEventListener('dragend', () => { draggedLayer = ''; clearLayerDrop(); });

const resourceTabs = $$('[data-left-tab]');
function selectResourceTab(btn) {
  resourceTabs.forEach(item => {
    const active = item === btn;
    item.classList.toggle('active', active);
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
  });
  $$('[data-left-panel]').forEach(panel => { panel.hidden = panel.dataset.leftPanel !== btn.dataset.leftTab; });
  if (btn.dataset.leftTab === 'layers') renderLayers(true);
}
resourceTabs.forEach((btn, index) => {
  const panel = $('[data-left-panel="' + btn.dataset.leftTab + '"]');
  btn.id = 'tab-' + btn.dataset.leftTab;
  panel.id = 'panel-' + btn.dataset.leftTab;
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', btn.id);
  btn.setAttribute('aria-controls', panel.id);
  btn.addEventListener('click', () => selectResourceTab(btn));
  btn.addEventListener('keydown', event => {
    const length = resourceTabs.length;
    const dest = { ArrowRight: (index + 1) % length, ArrowLeft: (index + length - 1) % length, Home: 0, End: length - 1 }[event.key];
    if (dest === undefined || document.body.classList.contains('import-mode')) return;
    event.preventDefault();
    resourceTabs[dest].click();
    resourceTabs[dest].focus();
  });
});
selectResourceTab(resourceTabs[0]);
$('#moduleList').addEventListener('click', event => {
  const btn = event.target.closest('[data-module]');
  if (btn) addBlock(btn.dataset.module);
});
$('#addPageBtn').addEventListener('click', () => {
  const nameInput = prompt('页面名称', `页面 ${project.pages.length + 1}`);
  if (!nameInput) return;
  const name = safeText(nameInput, '新页面');
  const nextPage = createPage({ name, path: `/${slugify(name)}`, title: name });
  flushCurrentPage();
  project.pages.push(nextPage);
  project.currentPageId = nextPage.id;
  render();
  commit();
});
$('.left-panel').addEventListener('click', event => {
  const pg = event.target.closest('[data-page]');
  const rn = event.target.closest('[data-rename-page]');
  const cp = event.target.closest('[data-copy-page]');
  const del = event.target.closest('[data-delete-page]');
  const asset = event.target.closest('[data-asset]');
  if (pg) {
    flushCurrentPage();
    project.currentPageId = pg.dataset.page;
    render();
  }
  if (rn) {
    const target = project.pages.find(x => x.id === rn.dataset.renamePage);
    const nextName = target && prompt('页面名称', target.name);
    if (nextName) {
      target.name = safeText(nextName, '未命名页面');
      target.title = target.name;
      commit();
      renderPages();
    }
  }
  if (cp) {
    flushCurrentPage();
    const src = project.pages.find(x => x.id === cp.dataset.copyPage);
    const copy = clone(src);
    copy.id = makeId('page');
    copy.name += '（副本）';
    copy.path = `/${slugify(copy.path.replace(/^\//, '') + '-copy')}`;
    copy.isHome = false;
    project.pages.push(copy);
    project.currentPageId = copy.id;
    render();
    commit();
  }
  if (del && project.pages.length > 1 && confirm('删除此页面？相关链接可能需要重新设置，可撤销。')) {
    flushCurrentPage();
    project.pages = project.pages.filter(x => x.id !== del.dataset.deletePage);
    if (!project.pages.some(x => x.isHome)) {
      project.pages[0].isHome = true;
      project.pages[0].path = '/';
    }
    if (!project.pages.some(x => x.id === project.currentPageId)) project.currentPageId = project.pages[0].id;
    render();
    commit();
  }
  if (asset) {
    const item = project.assets.find(x => x.id === asset.dataset.asset);
    if (selected?.dataset.type === 'image') {
      selected.innerHTML = `<img src="${text(item.src)}" alt="${text(item.alt || item.name)}">`;
      commit();
    } else {
      note('请先选中一个图片元素');
    }
  }
});
$('#assetUpload').addEventListener('change', event => {
  Array.from(event.target.files).forEach(file => loadImage(file, selected?.dataset.type === 'image' ? selected : null));
  event.target.value = '';
});
$('#pageTitleInput').addEventListener('input', event => { page().title = safeText(event.target.value); commit('page-title'); });
$('#pageDescriptionInput').addEventListener('input', event => { page().description = safeText(event.target.value); commit('page-description'); });
$('#pagePathInput').addEventListener('change', event => {
  if (page().isHome) return;
  page().path = canonicalPath(event.target.value);
  event.target.value = page().path;
  commit();
  renderPages();
});

// ── 画布交互与拖拽手势 ────────────────────────────────────────────

canvas.addEventListener('click', event => {
  if (editorMode !== 'edit') return;
  if (event.target.closest('a,button,input,select,textarea,summary,label')) event.preventDefault();
  const node = event.target.closest('.web-node');
  if (node) select(node, event.shiftKey || event.ctrlKey || event.metaKey);
  else closeInspector();
});
canvas.addEventListener('dblclick', event => {
  if (editorMode !== 'edit') return;
  const node = event.target.closest('[data-type="text"],[data-type="heading"],[data-type="button"]');
  if (node && node.dataset.locked !== 'true') {
    node.contentEditable = 'true';
    node.focus();
  }
});
canvas.addEventListener('focusout', event => {
  if (event.target.contentEditable === 'true') {
    event.target.contentEditable = 'false';
    commit();
  }
});

function beginGesture(event, mode) {
  if (gesture || event.button !== 0 || editorMode !== 'edit' || !selected) return;
  const items = measureSelection(selection, canvas, zoom);
  if (!items.length) return;
  event.preventDefault();
  const rect = selected.getBoundingClientRect();
  gesture = {
    mode, items, pointer: event.pointerId, n: selected,
    x: event.clientX, y: event.clientY,
    w: rect.width / zoom, h: rect.height / zoom
  };
  event.currentTarget.setPointerCapture?.(event.pointerId);
}
$('#moveHandle').addEventListener('pointerdown', event => beginGesture(event, 'move'));
$('#resizeHandle').addEventListener('pointerdown', event => beginGesture(event, 'resize'));
document.addEventListener('pointermove', event => {
  if (!gesture || gesture.pointer !== event.pointerId) return;
  const dx = (event.clientX - gesture.x) / zoom;
  const dy = (event.clientY - gesture.y) / zoom;
  if (gesture.mode === 'move') {
    const step = event.altKey ? 1 : 8;
    applyPositions(movement(gesture.items, Math.round(dx / step) * step, Math.round(dy / step) * step));
  } else {
    setStyle(gesture.n, 'width', Math.max(24, Math.round(gesture.w + dx)) + 'px');
    setStyle(gesture.n, 'height', Math.max(16, Math.round(gesture.h + dy)) + 'px');
    placeTools();
  }
});
function finishGesture(event) {
  if (!gesture || gesture.pointer !== event.pointerId) return;
  gesture = null;
  commit();
  if (selected) syncInspector();
  note('布局已更新');
}
document.addEventListener('pointerup', finishGesture);
document.addEventListener('pointercancel', finishGesture);

$$('.block-card').forEach(btn => {
  btn.addEventListener('click', () => addBlock(btn.dataset.type));
  btn.addEventListener('dragstart', event => {
    draggedBlock = btn.dataset.type;
    event.dataTransfer.setData('text/plain', draggedBlock);
  });
});
canvas.addEventListener('dragover', event => {
  event.preventDefault();
  canvas.classList.add('drag-active');
});
canvas.addEventListener('dragleave', () => canvas.classList.remove('drag-active'));
canvas.addEventListener('drop', event => {
  event.preventDefault();
  canvas.classList.remove('drag-active');
  const file = Array.from(event.dataTransfer.files).find(f => f.type.startsWith('image/'));
  if (file) return loadImage(file, event.target.closest('[data-type="image"]'));
  if (draggedBlock) {
    addBlockAtPoint(draggedBlock, event.clientY);
    draggedBlock = null;
  }
});
function filterMaterials() {
  const search = $('#blockSearch').value.trim().toLowerCase().split(/\s+/);
  const root = $('[data-left-panel="blocks"]');
  root.querySelector('.ai-box').hidden = !!search[0];
  let matches = 0;
  root.querySelectorAll('.block-group').forEach(group => {
    const label = group.querySelector('.group-title span').textContent;
    let count = 0;
    group.querySelectorAll('.block-card,.template-card').forEach(btn => {
      const keywords = [label, btn.dataset.type, btn.dataset.template, btn.textContent, btn.title].join(' ').toLowerCase();
      btn.hidden = !search.every(word => keywords.includes(word));
      if (!btn.hidden) count++;
    });
    group.hidden = !count;
    matches += count;
  });
  $('#blockNotFound').hidden = !!matches;
}
$('#blockSearch').addEventListener('input', filterMaterials);
$('#resetBlockSearch').addEventListener('click', () => {
  $('#blockSearch').value = '';
  filterMaterials();
  $('#blockSearch').focus();
});
$$('.template-card').forEach(btn => {
  btn.addEventListener('click', async () => {
    const pageId = page().id;
    try { await prepareTemplate(btn.dataset.template); }
    catch (error) { note(error.message); return; }
    if ($('#editorView').hidden || pageId !== page().id || page().imported || !confirm('替换当前页面？替换后可以撤销。')) return;
    const factory = templateFactories[btn.dataset.template] || starterTemplate;
    canvas.innerHTML = factory(id);
    normalizeEditable(canvas, id);
    commit();
    render();
  });
});

// ── 属性检查器控件事件 ────────────────────────────────────────────

function updateSelected(key, value) {
  selection.forEach(node => setStyle(node, key, value));
  commit();
  if (selected) syncInspector();
}

$('#inspector').addEventListener('submit', event => event.preventDefault());
$$('[data-inspector-tab]').forEach(btn => {
  btn.type = 'button';
  btn.setAttribute('role', 'tab');
  btn.addEventListener('click', () => setInspectorTab(btn.dataset.inspectorTab));
  btn.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const buttons = $$('[data-inspector-tab]');
    const index = buttons.indexOf(btn);
    const next = event.key === 'Home'
      ? buttons[0]
      : event.key === 'End'
        ? buttons.at(-1)
        : buttons[(index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
    next.focus();
    next.click();
  });
});

$('#contentInput').addEventListener('input', event => {
  if (selected && selected.dataset.locked !== 'true' && !Array.from(selected.children).some(c => c.tagName !== 'BR')) {
    if (selected.dataset.type === 'input') selected.placeholder = event.target.value;
    else selected.textContent = event.target.value;
    commit();
  }
});
$('#linkInput').addEventListener('input', event => {
  if (selected && selected.dataset.locked !== 'true') {
    selected.href = /^(https?:|mailto:|tel:|#|\/)/i.test(event.target.value) ? event.target.value : '#';
    commit();
  }
});
$$('#alignControl button').forEach(btn => btn.addEventListener('click', () => updateSelected('textAlign', btn.dataset.value)));
$$('#fontWeightControl button').forEach(btn => btn.addEventListener('click', () => updateSelected('fontWeight', btn.dataset.value)));

[
  ['fontSizeInput', 'fontSizeOut', 'fontSize', 'px'],
  ['lineHeightInput', 'lineHeightOut', 'lineHeight', ''],
  ['paddingInput', 'paddingOut', 'padding', 'px'],
  ['radiusInput', 'radiusOut', 'borderRadius', 'px']
].forEach(([inputId, outId, prop, unit]) => {
  $('#' + inputId).addEventListener('input', event => {
    $('#' + outId).value = event.target.value + unit;
    updateSelected(prop, event.target.value + unit);
  });
});

function bindColorControl(pickerSel, textSel, prop) {
  $(pickerSel).addEventListener('input', () => {
    $(textSel).value = $(pickerSel).value;
    updateSelected(prop, $(pickerSel).value);
  });
  $(textSel).addEventListener('change', () => {
    if (/^#[0-9a-f]{6}$/i.test($(textSel).value)) {
      $(pickerSel).value = $(textSel).value;
      updateSelected(prop, $(textSel).value);
    }
  });
}
bindColorControl('#colorInput', '#colorText', 'color');
bindColorControl('#bgInput', '#bgText', 'backgroundColor');

[['positionXInput', 'x'], ['positionYInput', 'y']].forEach(([inputId, axis]) => {
  $('#' + inputId).addEventListener('input', event => {
    if (!selected) return;
    if (event.target.value === '' || !Number.isFinite(event.target.valueAsNumber)) return;
    const origin = translation(selected.style.translate);
    const delta = event.target.valueAsNumber - origin[axis];
    nudgeSelection(axis === 'x' ? delta : 0, axis === 'y' ? delta : 0);
  });
});
$('#elementWidthInput').addEventListener('input', event => updateSelected('width', Math.max(24, +event.target.value) + 'px'));
$('#elementHeightInput').addEventListener('input', event => updateSelected('height', Math.max(16, +event.target.value) + 'px'));
$('#resetLayoutBtn').addEventListener('click', () => {
  if (!selected) return;
  for (const node of selection) {
    for (const key of ['width', 'height', 'translate', 'maxWidth']) setStyle(node, key, '');
  }
  commit();
  syncInspector();
});
$('#hideOnDevice').addEventListener('change', event => {
  for (const node of selection) {
    if (node.dataset.locked === 'true') continue;
    if (device === 'desktop') {
      node.style.display = event.target.checked ? 'none' : '';
    } else {
      const data = override(node);
      if (event.target.checked && !data.hidden) {
        data.display = safeDisplay(getComputedStyle(node).display) || displayForNode(node);
      }
      data.hidden = event.target.checked;
      node.style.display = data.hidden ? 'none' : safeDisplay(data.display) || displayForNode(node);
    }
  }
  commit();
  if (selected) syncInspector();
  placeTools();
});
$('#resetResponsiveBtn').addEventListener('click', () => {
  if (device === 'desktop') return note('桌面端是基础样式');
  for (const node of selection) {
    if (node.dataset.locked !== 'true') delete page().responsive?.[device]?.[node.dataset.id];
  }
  render();
  commit();
});
$('#optimizeMobileBtn').addEventListener('click', () => {
  if (device !== 'mobile') setDevice('mobile');
  canvas.querySelectorAll('.feature-grid,.plain-columns,.jz-grid,.jz-gallery').forEach(node => setStyle(node, 'gridTemplateColumns', '1fr'));
  commit();
  note('已优化为手机单列布局');
});
$('#elementLabelInput').addEventListener('change', event => {
  if (selected && selected.dataset.locked !== 'true') {
    selected.dataset.label = event.target.value.trim().slice(0, 40);
    commit();
    renderLayers();
  }
});
$('#elementIdInput').addEventListener('change', event => {
  if (!selected) return;
  if (selected.dataset.locked === 'true') {
    event.target.value = selected.id || '';
    return note('元素已锁定，请先解锁');
  }
  selected.id = domToken(event.target.value);
  event.target.value = selected.id;
  commit();
});
$('#customClassInput').addEventListener('change', event => {
  if (!selected) return;
  if (selected.dataset.locked === 'true') {
    event.target.value = Array.from(selected.classList).filter(x => x !== 'web-node' && x !== 'selected').join(' ');
    return note('元素已锁定，请先解锁');
  }
  const value = classTokens(event.target.value);
  selected.className = `web-node${selected.classList.contains('selected') ? ' selected' : ''}${value ? ' ' + value : ''}`;
  event.target.value = value;
  commit();
});
$('#lockBtn').addEventListener('click', () => {
  if (!selected) return;
  const lock = selection.some(node => node.dataset.locked !== 'true');
  for (const node of selection) {
    if (lock) node.dataset.locked = 'true';
    else delete node.dataset.locked;
  }
  commit();
  syncInspector();
  placeTools();
});
$('#hideBtn').addEventListener('click', () => {
  if (!selected) return;
  const hide = selection.some(node => node.dataset.locked !== 'true' && node.style.visibility !== 'hidden');
  for (const node of selection) setStyle(node, 'visibility', hide ? 'hidden' : '');
  commit();
  syncInspector();
  placeTools();
});
for (const [selector, front] of [['#frontBtn', true], ['#backBtn', false]]) {
  $(selector).addEventListener('click', () => {
    if (!selected) return;
    const targets = selectionRoots(selection);
    for (const node of front ? targets : targets.reverse()) {
      setElementLayer(node, front, (key, value) => setStyle(node, key, value));
    }
    commit();
    syncInspector();
    note(front ? '已置于当前容器顶层' : '已置于当前容器底层');
  });
}

$('#imageUpload').addEventListener('change', event => {
  loadImage(event.target.files[0], selected);
  event.target.value = '';
});
$('#imageAltInput').addEventListener('input', event => {
  const img = selected?.querySelector('img');
  if (img && selected?.dataset.locked !== 'true') { img.alt = event.target.value; commit(); }
});
$('#imageWidthInput').addEventListener('input', event => {
  $('#imageWidthOut').value = event.target.value + '%';
  updateSelected('width', event.target.value + '%');
});
$('#imageHeightInput').addEventListener('input', event => {
  $('#imageHeightOut').value = event.target.value + 'px';
  updateSelected('height', event.target.value + 'px');
});
$('#imageFocusInput').addEventListener('input', event => {
  const img = selected?.querySelector('img');
  if (img && selected?.dataset.locked !== 'true') {
    $('#imageFocusOut').value = event.target.value + '%';
    img.style.objectPosition = `${selected.dataset.hpos || 'center'} ${event.target.value}%`;
    selected.dataset.focus = event.target.value;
    commit();
  }
});
$('#imageRatioInput').addEventListener('change', event => {
  updateSelected('aspectRatio', event.target.value === 'free' ? 'auto' : event.target.value);
  if (event.target.value !== 'free') updateSelected('height', 'auto');
});
$$('#imageFitControl button').forEach(btn => {
  btn.addEventListener('click', () => {
    const img = selected?.querySelector('img');
    if (img && selected?.dataset.locked !== 'true') {
      img.style.objectFit = btn.dataset.value;
      commit();
      syncInspector();
    }
  });
});
$$('#imagePositionControl button').forEach(btn => {
  btn.addEventListener('click', () => {
    const img = selected?.querySelector('img');
    if (img && selected?.dataset.locked !== 'true') {
      selected.dataset.hpos = btn.dataset.value;
      img.style.objectPosition = `${btn.dataset.value} ${selected.dataset.focus ?? 50}%`;
      commit();
      syncInspector();
    }
  });
});
$('#resetImageBtn').addEventListener('click', () => {
  updateSelected('width', 'calc(100% - 40px)');
  updateSelected('height', '320px');
});
function removeNodes() {
  const targets = selectionRoots(selection);
  if (!targets.length) return;
  removeSelection(targets, page());
  setSelection(selection.filter(node => node.isConnected));
  commit();
}

function moveSiblings(up) {
  const roots = selectionRoots(selection);
  const fixed = new Set(roots);
  for (const node of up ? roots : roots.reverse()) {
    const adjacent = up ? node.previousElementSibling : node.nextElementSibling;
    if (!adjacent || fixed.has(adjacent)) continue;
    if (up) adjacent.before(node);
    else adjacent.after(node);
  }
  commit();
  placeTools();
}

function insertCopies(items, originals) {
  if (!items.length) return;
  const copies = instantiateSelection(items, page(), id);
  // Insert adjacent duplicates as a group per parent, in original document order.
  if (originals) {
    const groups = new Map();
    originals.forEach((node, i) => {
      const parent = node.parentElement;
      if (!groups.has(parent)) groups.set(parent, {copies: []});
      const group = groups.get(parent);
      group.after = node;
      group.copies.push(copies[i]);
    });
    for (const group of groups.values()) group.after.after(...group.copies);
  } else {
    const anchor = selectionRoots(selection, true).at(-1);
    if (anchor) anchor.after(...copies);
    else canvas.append(...copies);
  }
  commit();
  render(copies.map(node => node.dataset.id));
  selected?.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

function duplicateNodes(nodes) {
  const roots = selectionRoots(nodes, true);
  insertCopies(captureSelection(roots, page()), roots);
}
$('#deleteBtn').addEventListener('click', removeNodes);
$('#moveUpBtn').addEventListener('click', () => moveSiblings(true));
$('#moveDownBtn').addEventListener('click', () => moveSiblings(false));
$('#duplicateBtn').addEventListener('click', () => duplicateNodes(selection));
$('#clearBtn').addEventListener('click', () => {
  if (confirm('清空当前页面？此操作可以撤销。')) {
    canvas.innerHTML = '';
    page().responsive = {tablet: {}, mobile: {}};
    closeInspector();
    commit();
  }
});

// ── 顶部工具栏、弹窗、模式切换与快捷键 ────────────────────────────

$('#saveVersionBtn').addEventListener('click', saveVersion);
$('#versionList').addEventListener('click', event => {
  const restore = event.target.closest('[data-restore-version]');
  const remove = event.target.closest('[data-delete-version]');
  if (restore) {
    flushCurrentPage();
    const version = project.versions.find(v => v.id === restore.dataset.restoreVersion);
    if (!version || !confirm(`恢复“${version.note || '此版本'}”？当前内容会先自动保存为一个版本。`)) return;
    const { versions, assets } = project;
    const current = clone({ ...project, assets: [], versions: [] });
    versions.unshift({ id: makeId('version'), createdAt: new Date().toISOString(), note: '恢复前自动保存', project: current });
    project = { ...clone(version.project), id: project.id, name: project.name, assets, versions: versions.slice(0, 12) };
    sanitizeProjectContent(project);
    render();
    history = [historySnapshot()];
    historyIndex = 0;
    const saved = save();
    renderVersions();
    note(saved ? '已恢复所选版本' : '版本已在内存恢复，但保存失败，请立即备份');
  }
  if (remove && confirm('删除这个本地版本？此操作不会删除当前项目。')) {
    project.versions = project.versions.filter(v => v.id !== remove.dataset.deleteVersion);
    save();
    renderVersions();
  }
});

$('#publishBtn').addEventListener('click', () => {
  save();
  renderVersions();
  $('#versionDialog').showModal();
});
$('#saveProjectBtn').addEventListener('click', () => {
  flushCurrentPage();
  clearTimeout(timer);
  clearTimeout(draftTimer);
  if (save()) note('项目已保存');
});
$$('button[data-device]').forEach(btn => btn.addEventListener('click', () => setDevice(btn.dataset.device)));
$('#undoBtn').addEventListener('click', () => undo(historyIndex - 1));
$('#redoBtn').addEventListener('click', () => undo(historyIndex + 1));
$('#zoomOutBtn').addEventListener('click', () => {
  zoom = Math.max(0.7, zoom - 0.1);
  canvas.style.zoom = zoom;
  $('#zoomLabel').textContent = Math.round(zoom * 100) + '%';
  placeTools();
});
$('#zoomInBtn').addEventListener('click', () => {
  zoom = Math.min(1.2, zoom + 0.1);
  canvas.style.zoom = zoom;
  $('#zoomLabel').textContent = Math.round(zoom * 100) + '%';
  placeTools();
});
$('#scrollTopBtn').addEventListener('click', () => (editorMode === 'browse' ? canvasBrowser.scrollTo('top') : shell.scrollTo({ top: 0, behavior: 'smooth' })));
$('#scrollBottomBtn').addEventListener('click', () => (editorMode === 'browse' ? canvasBrowser.scrollTo('bottom') : shell.scrollTo({ top: shell.scrollHeight, behavior: 'smooth' })));
function sizePreview(width) {
  $$('.preview-sizes button').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.width === width)));
  $('#previewFrame').style.width = width === 'mobile' ? '390px' : width === 'tablet' ? '760px' : '100%';
}
$$('.preview-sizes button').forEach(btn => btn.addEventListener('click', () => sizePreview(btn.dataset.width)));
$('#previewDialog').addEventListener('close', () => $('#previewFrame').removeAttribute('srcdoc'));
$('#editorHelpBtn').addEventListener('click', () => $('#onboardingDialog').showModal());
$('#previewBtn').addEventListener('click', () => {
  flushCurrentPage();
  sizePreview(device);
  $('#previewFrame').srcdoc = build();
  $('#previewDialog').showModal();
});
$$('.dialog-close').forEach(btn => btn.addEventListener('click', () => btn.closest('dialog')?.close()));
$('#openNewBtn').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([build()], { type: 'text/html' }));
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (opened) opened.opener = null;
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
});
$('#checkBtn').addEventListener('click', validate);
$('#issueList').addEventListener('click', event => {
  const idx = event.target.dataset.issue;
  if (idx === undefined) return;
  const item = JSON.parse($('#issueList').dataset.items)[idx];
  $('#issueDialog').close();
  project.currentPageId = item.p;
  render();
  const node = canvas.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
  if (node) select(node);
});
$('#exportBtn').addEventListener('click', () => {
  const blocking = collectIssues().filter(x => x.severity === 'error');
  if (blocking.length) {
    validate();
    return note(`请先处理 ${blocking.length} 项导出问题`);
  }
  save();
  $('#exportDialog').showModal();
});
$('#downloadHtmlBtn').addEventListener('click', () => downloadContent(build(page(), true), slugify(project.name, 'website') + '.html'));
$('#downloadZipBtn').addEventListener('click', () => {
  const blocking = collectIssues().filter(x => x.severity === 'error');
  if (blocking.length) {
    $('#exportDialog').close();
    validate();
    return note(`ZIP 未生成：请先处理 ${blocking.length} 项问题`);
  }
  flushCurrentPage();
  save();
  const files = buildProjectZipFiles(project);
  const safeName = (project.name || 'website').split(/[\\/:*?"<>|]/).join('-');
  downloadContent(zipBundle(files), safeName + '.zip');
  $('#exportDialog').close();
  note('ZIP 前端项目包已下载，共 ' + project.pages.length + ' 个页面');
});
$('#onboardingDialog').addEventListener('close', () => {
  try {
    if ($('#skipOnboarding').checked) localStorage.setItem('jiezhu-onboarding-v1', '1');
    else localStorage.removeItem('jiezhu-onboarding-v1');
  } catch { /* Do not interrupt editing for an optional preference. */ }
});

shell.addEventListener('scroll', () => {
  placeTools();
  const range = shell.scrollHeight - shell.clientHeight;
  $('#pagePosition').textContent = Math.round(range > 0 ? shell.scrollTop / range * 100 : 0) + '%';
}, { passive: true });
window.addEventListener('resize', placeTools);
$('#generateBtn').addEventListener('click', () => {
  const promptText = $('#aiPrompt').value.trim();
  if (!promptText) return note('先描述想要的模块，例如：团队介绍');
  addBlock(matchModule(promptText));
  $('#aiPrompt').value = '';
});
$('#generateBtn kbd').textContent = /Mac|iP(hone|ad)/i.test(navigator.platform) ? '⌘ ↵' : 'Ctrl ↵';
$('#aiPrompt').addEventListener('keydown', event => {
  if (!event.isComposing && event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    $('#generateBtn').click();
  }
});

$$('button[data-editor-mode]').forEach(button => button.addEventListener('click', () => setEditorMode(button.dataset.editorMode)));
$('.editor-mode-switch').addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const buttons = $$('button[data-editor-mode]');
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + buttons.length) % buttons.length;
  buttons.forEach((btn, i) => { btn.tabIndex = i === next ? 0 : -1; });
  buttons[next].focus();
});

document.addEventListener('keydown', event => {
  if (!project || $('#editorView').hidden || document.querySelector('dialog[open]') || !isEditorModeShortcut(event)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  toggleEditorMode();
}, true);

document.addEventListener('keydown', event => {
  if (!project || $('#editorView').hidden || event.isComposing || document.querySelector('dialog[open]')) return;
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault();
    if (save()) note('项目已保存');
    return;
  }
  if (editorMode !== 'edit') return;
  if (event.defaultPrevented) return;
  const inInput = event.target.closest('input,textarea,select,[contenteditable="true"]');
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y') && !inInput) {
    event.preventDefault();
    undo(historyIndex + (event.shiftKey || key === 'y' ? 1 : -1));
    return;
  }
  if (inInput || event.target.closest('[role="tablist"], .project-menu')) return;
  if (page().imported || event.altKey) return;
  const command = event.ctrlKey || event.metaKey;
  if (!command && key === 'escape' && selected) {
    event.preventDefault();
    closeInspector();
    return;
  }
  if (selected && !command && event.key.startsWith('Arrow')) {
    event.preventDefault();
    const step = event.shiftKey ? 10 : 1;
    nudgeSelection(event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0,
      event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0);
    return;
  }
  if (command && !event.shiftKey) {
    if (key === 'c' && selected) {
      event.preventDefault();
      clipboardItems = captureSelection(selectionRoots(selection, true), page());
      note(`已复制 ${clipboardItems.length} 个元素`);
    } else if (key === 'v' && clipboardItems.length) {
      event.preventDefault();
      insertCopies(clipboardItems);
    } else if (key === 'd' && selected) {
      event.preventDefault();
      duplicateNodes(selection);
    }
    return;
  }
  if (!command && (event.key === 'Delete' || event.key === 'Backspace') && selected) {
    event.preventDefault();
    removeNodes();
  }
});

function keepRecoveryDraft(event) {
  if (!project || $('#editorView').hidden) return;
  try {
    flushCurrentPage();
    if (!dirty) return;
    if (!$('#projectConflict').hidden || repo.get(project.id)?.updatedAt !== savedAt) throw new Error('项目已在其他标签页更改');
    repo.saveDraft(project, savedAt);
  } catch {
    if (event.type === 'beforeunload') {
      event.preventDefault();
      event.returnValue = '';
    }
  }
}
window.addEventListener('beforeunload', keepRecoveryDraft);
window.addEventListener('pagehide', keepRecoveryDraft);

// ── HTML 导入与项目备份弹窗 ───────────────────────────────────────

const importDialog = document.createElement('dialog');
importDialog.className = 'import-dialog';
importDialog.id = 'importDialog';
importDialog.innerHTML =
  '<h2>导入网站文件</h2><p>选择一个 HTML，可同时选择 CSS、JS、图片和字体文件。也支持内嵌 CSS/JS 的单文件 HTML。导入会创建新项目，不覆盖已有项目。</p>' +
  '<label class="field"><span>项目名称（可选）</span><input id="importProjectName" maxlength="40" placeholder="使用 HTML 标题"></label>' +
  '<label class="field"><span>选择 HTML 及配套文件（共 4MB 以内）</span><input id="importFiles" type="file" multiple accept=".html,.htm,.css,.js,.png,.jpg,.jpeg,.gif,.webp,.svg,.woff,.woff2,.ttf"></label>' +
  '<p>编辑和预览始终停用 JavaScript，也不加载外网资源。为安全起见，原始 JavaScript 默认不导出；仅在确认文件可信后手动开启。</p>' +
  '<p id="importError" class="import-error" role="status"></p>' +
  '<div class="import-actions"><button type="button" id="cancelImport">取消</button><button type="button" class="primary-btn" id="confirmImport">导入并编辑</button></div>';
document.body.append(importDialog);

for (const host of [$('.dashboard-actions'), $('#editorProjectActions')]) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ghost-btn import-action';
  btn.textContent = '导入 HTML';
  btn.addEventListener('click', () => {
    if (project && !$('#editorView').hidden && !save()) return note('当前项目未保存，请先导出备份');
    $('#importError').textContent = '';
    importDialog.showModal();
  });
  host.prepend(btn);
}
$('#cancelImport').addEventListener('click', () => importDialog.close());
$('#confirmImport').addEventListener('click', async () => {
  const button = $('#confirmImport');
  button.disabled = true;
  button.textContent = '正在解析…';
  $('#importError').textContent = '';
  try {
    const imported = await importWebsite([...$('#importFiles').files]);
    const next = createProject({ name: $('#importProjectName').value.trim() || imported.title });
    next.pages[0].imported = imported;
    next.pages[0].title = imported.title;
    if (project && !$('#editorView').hidden && !save()) {
      throw new Error('当前项目保存失败，已停止导入，请先备份');
    }
    const saved = repo.save(next);
    openProject(saved.id);
    if (project?.id !== saved.id || $('#editorView').hidden) {
      throw new Error('项目已创建，但当前页未能切换，请先保存当前修改后在工作台打开');
    }
    importDialog.close();
    $('#importFiles').value = '';
    note('导入成功，点击网页元素即可编辑');
  } catch (error) {
    $('#importError').textContent = error.message || '导入失败，请检查文件或本地存储空间';
  } finally {
    button.disabled = false;
    button.textContent = '导入并编辑';
  }
});

const backupInput = document.createElement('input');
backupInput.type = 'file';
backupInput.accept = '.json,.jiezhu.json,application/json';
backupInput.hidden = true;
backupInput.setAttribute('aria-label', '选择界筑项目备份');
document.body.append(backupInput);

const importBackupBtn = document.createElement('button');
importBackupBtn.type = 'button';
importBackupBtn.className = 'ghost-btn backup-action';
importBackupBtn.textContent = '恢复备份';
importBackupBtn.addEventListener('click', () => backupInput.click());
$('.dashboard-actions').prepend(importBackupBtn);

const backupAllBtn = document.createElement('button');
backupAllBtn.type = 'button';
backupAllBtn.className = 'ghost-btn backup-action';
backupAllBtn.textContent = '备份全部';
backupAllBtn.addEventListener('click', () => {
  const projects = repo.list();
  if (!projects.length) return note('还没有可备份的项目');
  downloadBackup(projects, '界筑-全部项目-' + new Date().toISOString().slice(0, 10));
});
$('.dashboard-actions').prepend(backupAllBtn);

const backupCurrentBtn = document.createElement('button');
backupCurrentBtn.type = 'button';
backupCurrentBtn.className = 'ghost-btn backup-action';
backupCurrentBtn.textContent = '项目备份';
backupCurrentBtn.addEventListener('click', () => {
  if (project) {
    save();
    downloadBackup(project, slugify(project.name, '界筑项目'));
  }
});
$('#editorProjectActions').prepend(backupCurrentBtn);

backupInput.addEventListener('change', async () => {
  const file = backupInput.files[0];
  if (!file) return;
  try {
    if (file.size > 20 * 1024 * 1024) throw new Error('备份文件不能超过 20MB');
    const projects = parseBackup(await file.text(), repo.list().map(item => item.id));
    projects.forEach(item => sanitizeProjectContent(item));
    repo.saveMany(projects);
    renderDashboard();
    note(`已恢复 ${projects.length} 个项目${projects.some(item => item.name.endsWith('（恢复）')) ? '，重复项目已另存' : ''}`);
  } catch (error) {
    note(error.message || '备份恢复失败，请检查文件是否完整');
  } finally {
    backupInput.value = '';
  }
});

// ── 启动与 Agent 桥接 ─────────────────────────────────────────────

loadStudioIcons();
const dashboard = agentUnified ? null : setupDashboard({
  repo, makeProject, note, refreshMeter: storageUI.renderDashboardMeter,
  openImport(files) {
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    $('#importFiles').files = transfer.files;
    $('#importError').textContent = '';
    importDialog.showModal();
  }
});
try {repo.migrateLegacy(() => templateFactories.research(id));} catch { /* The library displays a recovery message. */ }
$('#dashboardView').hidden = agentUnified;
renderDashboard();

async function createTemplateProject(mode, name) {
  await prepareTemplate(mode);
  const html = resolveTemplateHtml(mode, '', id, modules);
  const next = createProject({ name: safeText(name, '可视化页面') || '可视化页面', html });
  next.pages[0].html = html;
  next.pages[0].description = `${next.name}展示页面`;
  const saved = repo.save(next);
  openProject(saved.id);
  note(mode === 'blank' ? '空白可视化画布已就绪，点击左侧「素材」添加组件' : '模板画布已载入，点击画布元素即可自由编辑');
  return saved;
}

if (agentEmbedded) {
  const bridge = setupAgentBridge({
    repo,
    getProject: () => project,
    getPage: page,
    isEditorOpen: () => !$('#editorView').hidden,
    openProject,
    createTemplateProject,
    flushCurrentPage,
    save,
    render,
    commit,
    buildCurrentHtml: () => build(),
    note
  });
  sendEditorContext = bridge.sendEditorContext;
}
