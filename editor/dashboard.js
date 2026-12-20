import {studioCatalog, prepareTemplate, previewEdition} from './studio-templates.js?v=c5126b79';
import {icon} from './studio-icons.js?v=c5126b79';
import {createBackup, salvageProjects} from './project-backup.js?v=c5126b79';
import {escapeHtml, pageStyles, responsiveCss, downloadContent} from './editor-export.js?v=c5126b79';
import {sanitizeNormalPageHtml} from './html-sanitize.js?v=c5126b79';
import {buildImported} from './html-import.js?v=c5126b79';
import {STORAGE_KEY} from './project-store.js?v=c5126b79';
import {formatBytes, estimateProjectStats} from './storage-health.js?v=c5126b79';
import {BROWSE_CSP} from './editor-mode.js?v=c5126b79';

const $ = selector => document.querySelector(selector);
const choices = [
  {id: 'blank', name: '空白页面', issue: '从零开始'},
  ...studioCatalog,
  {id: 'ai', name: '一句话搭建', issue: '内置规则'}
];

function choiceImage(item) {
  return `<span class="edition-cover" data-cover="${item.id}" aria-hidden="true"></span>`;
}

function showLibraryRecovery(warning, repo, retry) {
  warning.replaceChildren();
  const detail = document.createElement('p');
  detail.textContent = '无法读取项目库，已暂停写入。请先保留原始数据，或恢复浏览器存储权限后重试。';
  warning.append(detail);
  const action = (text, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', onClick);
    warning.append(button);
  };
  let raw;
  try { raw = repo.storage.getItem(STORAGE_KEY); } catch { /* permission unavailable */ }
  if (typeof raw === 'string') {
    const date = new Date().toISOString().slice(0,10);
    action('下载项目库原始数据', () => downloadContent(raw, '界筑-项目库原始数据-' + date + '.txt', 'text/plain;charset=utf-8'));
    const valid = salvageProjects(raw);
    if (valid.length) detail.textContent = '项目库有异常，已暂停写入。可先下载原始数据，再将通过校验的项目备份到本机。';
    if (valid.length) action('备份 ' + valid.length + ' 个可读项目', () => {
      downloadContent(JSON.stringify(createBackup(valid)), '界筑-可读项目-' + date + '.jiezhu.json', 'application/json');
    });
  }
  action('重新读取', retry);
  warning.hidden = false;
}

function setupCreation(makeProject) {
  const dialog = $('#createProjectDialog');
  const form = $('#createProjectForm');
  const frame = $('#sampleFrame');
  const hint = $('#sampleHint');
  const submit = $('#createProjectSubmit');
  const name = $('#newProjectName');
  const errorBox = $('#createError');
  let selected = 'blank';
  let previewNumber = 0;
  let submitting = false;

  $('#studioExamples').innerHTML = studioCatalog.map(item =>
    `<button type="button" data-start="${item.id}">${choiceImage(item)}
      <span class="example-name">${item.name}${icon('ArrowUpRight', 15)}</span>
    </button>`).join('');
  $('#createOptions').innerHTML = choices.map(item =>
    `<button type="button" data-create-mode="${item.id}" class="create-option">
      ${choiceImage(item)}<span><strong>${item.name}</strong><small>${item.issue}</small></span>
    </button>`).join('');

  function sizeFrame() {
    const panel = $('#templatePreview');
    if (panel.hidden || frame.hidden || !panel.clientWidth) return;
    const width = panel.dataset.size === 'mobile' ? 390 : 1024;
    const scale = Math.min(1, panel.clientWidth / width);
    frame.style.width = width + 'px';
    frame.style.height = Math.ceil(panel.clientHeight / scale) + 'px';
    frame.style.transform = `translateX(-50%) scale(${scale})`;
  }
  new ResizeObserver(sizeFrame).observe($('#templatePreview'));

  function setSampleMode(mode) {
    $('#templatePreview').dataset.size = mode;
    for (const btn of document.querySelectorAll('[data-sample]')) btn.setAttribute('aria-pressed', String(mode === btn.dataset.sample));
    sizeFrame();
  }
  $('#sampleModes').addEventListener('click', event => {
    const btn = event.target.closest('button');
    if (btn) setSampleMode(btn.dataset.sample);
  });

  async function choose(key) {
    const item = choices.find(item => item.id === key);
    if (!item || submitting) return;
    selected = key;
    const sequence = ++previewNumber;
    for (const btn of document.querySelectorAll('[data-create-mode]')) {
      const active = btn.dataset.createMode === key;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const module = key === 'ai';
    const sample = key !== 'blank' && !module;
    $('#createAiField').hidden = !module;
    $('#sampleTitle').textContent = item.name;
    $('#sampleModes').hidden = !sample;
    name.placeholder = key === 'blank' ? '例如：星海产品官网' : '例如：我的' + item.name;
    frame.hidden = true;
    hint.hidden = false;
    errorBox.hidden = true;
    hint.innerHTML = sample ? '正在载入预览…' : module
      ? icon('Sparkles', 36) + '<strong>根据关键词匹配模块</strong>支持团队、价格、常见问题、联系方式和时间线。其他描述会创建功能介绍模块。'
      : icon('FilePlus2', 36) + '<strong>从一张白纸开始</strong>创建后，拖入文字、图片或模块，自由组合页面。';
    if (!sample) return;
    try {
      const html = await previewEdition(key);
      if (sequence !== previewNumber) return;
      frame.srcdoc = html;
      frame.hidden = false;
      hint.hidden = true;
      sizeFrame();
    } catch (error) {
      if (sequence === previewNumber) hint.textContent = error.message;
    }
  }

  function open(mode) {
    form.reset();
    setSampleMode('desktop');
    void choose(mode);
    dialog.showModal();
    name.focus();
  }
  $('#newProjectBtn').addEventListener('click', () => open('blank'));
  $('#newProjectEmptyBtn').addEventListener('click', () => open('blank'));
  $('#emptyCreateBtn').addEventListener('click', () => open('blank'));
  $('#showTemplatesBtn').addEventListener('click', () => open('startup'));
  $('#describeProjectBtn').addEventListener('click', () => open('ai'));
  $('#studioExamples').addEventListener('click', event => {
    const btn = event.target.closest('[data-start]');
    if (btn) open(btn.dataset.start);
  });
  $('#createOptions').addEventListener('click', event => {
    const btn = event.target.closest('[data-create-mode]');
    if (btn) void choose(btn.dataset.createMode);
  });
  dialog.addEventListener('close', () => {
    previewNumber++;
    frame.removeAttribute('srcdoc');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    if (!name.value.trim()) {name.focus(); return;}
    submitting = true;
    submit.disabled = true;
    submit.textContent = '正在创建…';
    errorBox.hidden = true;
    const sequence = previewNumber;
    try {
      await prepareTemplate(selected);
      if (dialog.open && sequence === previewNumber) makeProject(selected, name.value.trim(), $('#createAiPrompt').value);
    } catch (error) {
      errorBox.textContent = error.message?.startsWith('模板') ? error.message : '无法创建项目，请检查本机存储空间。';
      errorBox.hidden = false;
    } finally {
      submitting = false;
      submit.disabled = false;
      submit.textContent = '创建并开始编辑';
    }
  });
}

// An inert first-page snapshot. The native page is scrubbed before we serialize
// it. Imported pages also retain their no-script policy. Neither may go online.
function thumbnailDocument(page) {
  if (page.imported) return buildImported(page.imported, false);
  const doc = new DOMParser().parseFromString(sanitizeNormalPageHtml(page.html), 'text/html');
  doc.body.querySelectorAll('[data-id]').forEach(node => {node.dataset.jzId = node.dataset.id;});
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${BROWSE_CSP}"><style>${pageStyles([page])}${responsiveCss(page)}html{overflow:hidden}</style></head><body>${doc.body.innerHTML}</body></html>`;
}

function card({project, bytes}) {
  const id = escapeHtml(project.id), name = escapeHtml(project.name);
  const date = new Date(project.updatedAt);
  const time = Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : '未知时间';
  return `<article class="project-card">
    <button type="button" class="project-cover" data-open="${id}" aria-label="打开项目：${name}">
      <span class="cover-placeholder">${icon('PanelsTopLeft', 34)}</span>
    </button>
    <div class="project-card-body">
      <h3><button type="button" data-open="${id}" title="${name}">${name}</button></h3>
      <div class="project-meta"><span>${time} 编辑</span><span>${project.pages.length} 页 · ${project.versions.length} 个版本 · ${formatBytes(bytes)}</span></div>
    </div>
    <div class="project-actions">
      <button type="button" data-open="${id}">打开${icon('ArrowUpRight',14)}</button>
      <button type="button" data-copy="${id}" title="复制项目" aria-label="复制项目：${name}">${icon('Copy',15)}</button>
      <button type="button" data-rename="${id}" title="重命名项目" aria-label="重命名项目：${name}">${icon('Pencil',15)}</button>
      <button type="button" data-delete="${id}" title="删除项目" aria-label="删除项目：${name}">${icon('Trash2',15)}</button>
    </div>
  </article>`;
}

export function setupDashboard({repo, makeProject, note, refreshMeter, openImport}) {
  const home = $('#dashboardView'), search = $('#projectSearch'), sort = $('#projectSort');
  const grid = $('#recentProjects'), list = $('#projectList'), more = $('#showMoreProjects');
  let rows = [], limit = 12;
  const resize = new ResizeObserver(entries => {
    for (const {target, contentRect} of entries) target.style.setProperty('--cover-scale', String(contentRect.width / 1024));
  });
  const visible = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!target.isConnected || !isIntersecting || target.querySelector('iframe')) continue;
      const project = rows.find(row => row.project.id === target.dataset.open)?.project;
      const page = project?.pages.find(item => item.isHome) || project?.pages[0];
      if (!page || !(page.imported?.html || page.html)?.trim()) continue;
      try {
        const frame = document.createElement('iframe');
        frame.setAttribute('sandbox', '');
        frame.title = '项目封面';
        frame.inert = true;
        frame.tabIndex = -1;
        frame.setAttribute('aria-hidden', 'true');
        frame.referrerPolicy = 'no-referrer';
        frame.srcdoc = thumbnailDocument(page);
        target.append(frame);
        resize.observe(target);
      } catch { /* A broken snapshot must not block opening or backing up a project. */ }
    }
  }, {rootMargin: '120px'});

  setupCreation(makeProject);
  function setLayout(mode) {
    list.dataset.layout = mode === 'list' ? 'list' : 'grid';
    for (const btn of home.querySelectorAll('button[data-layout]')) {
      btn.setAttribute('aria-pressed', String(list.dataset.layout === btn.dataset.layout));
    }
  }
  try {
    setLayout(localStorage.getItem('jiezhu-project-layout'));
    const order = localStorage.getItem('jiezhu-project-sort');
    if (['created', 'updated', 'name', 'size'].includes(order)) sort.value = order;
  } catch { /* defaults */ }

  function releaseCovers() {
    resize.disconnect();
    visible.disconnect();
    grid.replaceChildren();
  }
  function filter() {
    releaseCovers();
    const terms = search.value.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const matches = rows.filter(row => terms.every(word => row.index.includes(word)));
    matches.sort((a, b) => {
      if (sort.value === 'size') return b.bytes - a.bytes;
      if (sort.value === 'name') return a.project.name.localeCompare(b.project.name, 'zh-CN', {numeric:true});
      const field = sort.value === 'created' ? 'createdAt' : 'updatedAt';
      return (Date.parse(b.project[field]) || 0) - (Date.parse(a.project[field]) || 0);
    });
    grid.innerHTML = matches.slice(0, limit).map(card).join('');
    for (const cover of grid.querySelectorAll('.project-cover')) visible.observe(cover);
    $('#projectCount').textContent = terms.length ? '找到 ' + matches.length + ' 个' : String(rows.length);
    $('#emptyProjects').hidden = Boolean(rows.length) || !$('#libraryWarning').hidden;
    $('#noProjectsFound').hidden = !rows.length || Boolean(matches.length);
    more.hidden = matches.length <= limit;
    more.textContent = '显示更多项目（还有 ' + Math.max(matches.length - limit,0) + ' 个）';
  }
  function render() {
    const warning = $('#libraryWarning');
    warning.hidden = true;
    warning.replaceChildren();
    try {
      rows = repo.readRows().map(project => ({
        project, bytes: estimateProjectStats(project).totalBytes,
        index: [project.name, ...project.pages.flatMap(page => [page.title,page.name,page.path])].join(' ').toLocaleLowerCase()
      }));
    } catch {
      rows = [];
      showLibraryRecovery(warning, repo, render);
    }
    const libraryFirst = Boolean(rows.length) || !warning.hidden;
    home.classList.toggle('has-projects', libraryFirst);
    const library = home.querySelector('.project-library');
    const gallery = home.querySelector('.studio-gallery');
    if (libraryFirst && gallery.previousElementSibling !== library) gallery.before(library);
    if (!libraryFirst && library.previousElementSibling !== gallery) gallery.after(library);
    $('#libraryTitle').hidden = !libraryFirst;
    $('#projectControls').hidden = !rows.length;
    if (!rows.length) search.value = '';
    filter();
    refreshMeter();
  }
  const reset = () => {limit = 12; filter();};
  more.addEventListener('click', () => {limit += 12;filter();});
  search.addEventListener('input', reset);
  sort.addEventListener('change', () => {
    reset();
    try {localStorage.setItem('jiezhu-project-sort', sort.value);} catch { /* session only */ }
  });
  home.querySelector('.library-layout').addEventListener('click', event => {
    const btn = event.target.closest('button[data-layout]');
    if (!btn) return;
    setLayout(btn.dataset.layout);
    try {localStorage.setItem('jiezhu-project-layout', list.dataset.layout);} catch { /* session only */ }
  });
  $('#clearProjectSearch').addEventListener('click', () => {search.value = ''; reset(); search.focus();});
  document.addEventListener('keydown', event => {
    if (home.hidden || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.key === '/' && rows.length && !event.target.closest('input,textarea,select')) {
      event.preventDefault(); search.focus(); search.select();
    }
  });
  window.addEventListener('storage', event => {
    if (!home.hidden && (event.key === STORAGE_KEY || event.key === null)) render();
  });
  const overlay = $('#htmlDrop');
  window.addEventListener('dragover', event => {
    if (home.hidden || !event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    if (!document.querySelector('dialog[open]')) overlay.hidden = false;
  });
  window.addEventListener('dragleave', event => {if (!event.relatedTarget) overlay.hidden = true;});
  window.addEventListener('drop', event => {
    overlay.hidden = true;
    if (home.hidden || !event.dataTransfer.files.length || event.target.closest?.('input[type=file]')) return;
    event.preventDefault();
    if (!document.querySelector('dialog[open]')) openImport(event.dataTransfer.files);
  });
  const renameDialog = $('#renameProjectDialog'), field = $('#renameProjectName');
  let editingId = null, editingVersion;
  $('#renameProjectForm').addEventListener('submit', event => {
    event.preventDefault();
    if (!editingId || !field.value.trim()) return field.focus();
    const current = repo.get(editingId);
    if (current) {
      try {repo.save({...current, name: field.value.trim()}, editingVersion);}
      catch (error) {
        renameDialog.close();
        note(error.code === 'PROJECT_CONFLICT' ? '项目内容已更改，请确认后重新命名。' : '重命名未保存，请检查本机存储空间');
        render();
        return;
      }
    } else note('原项目已删除或不可读，未重命名。');
    renameDialog.close();
    render();
  });
  return {
    render,
    suspend() {releaseCovers(); rows = [];},
    rename(project) {
      editingId = project.id;
      editingVersion = project.updatedAt;
      field.value = project.name;
      renameDialog.showModal();
      field.select();
    }
  };
}
