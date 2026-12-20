/**
 * 界筑本地项目仓库。编辑器只通过这个模块读写数据，未来可将
 * LocalProjectRepository 替换为同样接口的 API 仓库而不改 UI 层。
 */
export const STORAGE_KEY = 'jiezhu-projects-v2';
export const ACTIVE_KEY = 'jiezhu-active-project-v2';
export const DRAFT_KEY = 'jiezhu-unsaved-draft-v2';
export const isDraftKey = key => key === DRAFT_KEY || key?.startsWith(DRAFT_KEY + ':');

function nextTimestamp(previous) {
  const last = Date.parse(previous);
  return new Date(Number.isFinite(last) ? Math.max(Date.now(), last + 1) : Date.now()).toISOString();
}

function assertVersion(current, expected) {
  if (expected === undefined || current?.updatedAt === expected) return;
  const reason = current ? '已在其他标签页更新' : '已在其他标签页删除';
  throw Object.assign(new Error('原项目' + reason + '，已暂停自动保存。'), {code:'PROJECT_CONFLICT', removed:!current});
}

export const DEFAULT_THEME = Object.freeze({
  primary: '#27d6aa', secondary: '#4169e1', background: '#ffffff',
  text: '#101a2b', font: 'Inter, PingFang SC, Microsoft YaHei, sans-serif',
  radius: 12, contentWidth: 1100
});

export const makeId = (prefix = 'jz') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export const clone = value => JSON.parse(JSON.stringify(value));
export const safeText = (value, fallback = '') => String(value ?? fallback).replace(/[<>]/g, '').trim();
export const slugify = (value, fallback = 'page') => {
  const slug = safeText(value, fallback).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || fallback;
};

export function createPage(overrides = {}) {
  const name = safeText(overrides.name, '首页') || '首页';
  return {
    id: overrides.id || makeId('page'), name, path: overrides.path || '/',
    title: safeText(overrides.title, name), description: safeText(overrides.description, ''),
    cover: overrides.cover || '', html: overrides.html || '', responsive: overrides.responsive || { tablet: {}, mobile: {} },
    imported: overrides.imported && overrides.imported.version === 1 ? clone(overrides.imported) : null,
    isHome: Boolean(overrides.isHome), createdAt: overrides.createdAt || new Date().toISOString(), updatedAt: overrides.updatedAt || new Date().toISOString()
  };
}

export function createProject(overrides = {}) {
  const now = new Date().toISOString();
  const page = createPage({ name: '首页', path: '/', isHome: true, html: overrides.html || '' });
  return {
    id: overrides.id || makeId('project'), name: safeText(overrides.name, '未命名项目') || '未命名项目',
    cover: overrides.cover || '', createdAt: overrides.createdAt || now, updatedAt: overrides.updatedAt || now,
    status: overrides.status || 'draft', theme: { ...DEFAULT_THEME, ...(overrides.theme || {}) },
    pages: Array.isArray(overrides.pages) && overrides.pages.length ? overrides.pages.map(createPage) : [page],
    currentPageId: overrides.currentPageId || page.id, assets: Array.isArray(overrides.assets) ? overrides.assets : [],
    versions: Array.isArray(overrides.versions) ? overrides.versions.slice(0, 12) : [], publishRecords: Array.isArray(overrides.publishRecords) ? overrides.publishRecords : []
  };
}

export function normalizeProject(raw) {
  const project = createProject(raw || {});
  const home = project.pages.find(page => page.isHome) || project.pages[0];
  project.pages.forEach(page => { page.isHome = page.id === home.id; });
  if (!project.pages.some(page => page.id === project.currentPageId)) project.currentPageId = home.id;
  return project;
}

export class LocalProjectRepository {
  constructor(storage) {
    try { this.storage = storage ?? globalThis.localStorage; }
    catch { this.storage = null; }
  }
  readRows() {
    try {
      const rows = JSON.parse(this.storage.getItem(STORAGE_KEY) ?? '[]');
      if (!Array.isArray(rows)) throw new Error('项目仓库不是数组');
      const ids = new Set();
      for (const row of rows) {
        if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id)) throw new Error('项目标识缺失或重复');
        ids.add(row.id);
        if (!Array.isArray(row.pages) || !row.pages.length ||
            row.pages.some(page => !page || typeof page !== 'object' || Array.isArray(page) ||
              (page.html !== undefined && typeof page.html !== 'string'))) throw new Error('页面数据不完整');
      }
      return rows.map(normalizeProject);
    } catch {
      throw new Error('本地项目数据损坏或不可读，已停止写入以保护原数据');
    }
  }
  list() { try { return this.readRows().sort((a,b) => new Date(b.updatedAt) - new Date(a.updatedAt)); } catch { return []; } }
  get(id) { return this.list().find(project => project.id === id) || null; }
  save(project, expected) {
    const normalized = normalizeProject(project);
    const rows = this.readRows();
    const index = rows.findIndex(row => row.id === normalized.id);
    assertVersion(rows[index], expected);
    normalized.updatedAt = rows[index]?.updatedAt ?? normalized.updatedAt;
    // A read by the workbench can trigger a flush. Do not invalidate other
    // open tabs or reorder the library when no content actually changed.
    const changed = index === -1 || JSON.stringify(rows[index]) !== JSON.stringify(normalized);
    if (changed) normalized.updatedAt = nextTimestamp(rows[index]?.updatedAt);
    if (index === -1) rows.unshift(normalized);
    else rows[index] = normalized;
    this.storage.setItem(STORAGE_KEY, JSON.stringify(rows));
    this.setActive(normalized.id);
    return clone(normalized);
  }
  saveMany(projects) {
    if (!Array.isArray(projects) || !projects.length) throw new Error('没有可保存的项目');
    const imported = projects.map(normalizeProject), rows = this.readRows();
    const existing = new Map(rows.map((row, index) => [row.id, index]));
    const incoming = new Map();
    for (const project of imported) {
      const index = existing.get(project.id);
      if (index !== undefined) {
        project.updatedAt = nextTimestamp(rows[index].updatedAt);
        rows[index] = project;
      } else incoming.set(project.id, project);
    }
    rows.unshift(...Array.from(incoming.values()).reverse());
    this.storage.setItem(STORAGE_KEY, JSON.stringify(rows));
    this.setActive(imported[0].id);
    return clone(imported);
  }
  remove(id, expected) {
    const rows = this.readRows();
    assertVersion(rows.find(project => project.id === id), expected);
    this.storage.setItem(STORAGE_KEY, JSON.stringify(rows.filter(project => project.id !== id)));
    try { if (this.activeId() === id) this.storage.removeItem(ACTIVE_KEY); } catch { /* optional hint */ }
  }
  duplicate(id) { const source = this.get(id); if (!source) throw new Error('项目不存在'); const copy = clone(source); copy.id = makeId('project'); copy.name = `${source.name}（副本）`; copy.createdAt = new Date().toISOString(); copy.updatedAt = copy.createdAt; copy.status = 'draft'; copy.publishRecords = []; copy.pages.forEach(page => { page.id = makeId('page'); page.createdAt = copy.createdAt; page.updatedAt = copy.createdAt; }); copy.currentPageId = copy.pages.find(page => page.isHome)?.id || copy.pages[0].id; return this.save(copy); }
  activeId() { return this.storage.getItem(ACTIVE_KEY); }
  setActive(id) {
    // The project may already be committed at quota. The last-open hint is optional.
    try { if (id && id !== this.activeId()) this.storage.setItem(ACTIVE_KEY, id); } catch { /* keep the saved project */ }
  }
  draftEntry(key) {
    try { return JSON.parse(this.storage.getItem(key) || 'null'); } catch { return null; }
  }
  saveDraft(project, expected) {
    if (expected !== undefined) assertVersion(this.readRows().find(row => row.id === project.id), expected);
    // Keep the original key readable by earlier versions. Additional projects
    // get independent recovery slots so that a second tab cannot evict them.
    const specific = DRAFT_KEY + ':' + project.id;
    const shared = this.storage.getItem(DRAFT_KEY);
    const owned = !shared || this.draftEntry(DRAFT_KEY)?.project?.id === project.id;
    const key = owned && !this.storage.getItem(specific) ? DRAFT_KEY : specific;
    this.storage.setItem(key, JSON.stringify({project, savedAt:nextTimestamp(expected), baseUpdatedAt:expected}));
  }
  loadDraft(id, expected) {
    const entries = [this.draftEntry(DRAFT_KEY + ':' + id), this.draftEntry(DRAFT_KEY)];
    return entries.filter(draft => draft?.project?.id === id && (!expected || !draft.baseUpdatedAt || draft.baseUpdatedAt === expected))
      .sort((a,b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))[0] || null;
  }
  clearDraft(id, expected) {
    for (const key of [DRAFT_KEY, DRAFT_KEY + ':' + id]) {
      const draft = this.draftEntry(key);
      if (draft?.project?.id === id && (!expected || !draft.baseUpdatedAt || expected === draft.baseUpdatedAt)) this.storage.removeItem(key);
    }
  }
  clearAllDrafts() {
    const keys = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (isDraftKey(key)) keys.push(key);
    }
    for (const key of keys) this.storage.removeItem(key);
  }
  migrateLegacy(starterHtml) {
    const legacy = this.storage.getItem('jiezhu-project'); if (!legacy || this.list().length) return null;
    try {
      const data = JSON.parse(legacy);
      const html = data.html || (typeof starterHtml === 'function' ? starterHtml() : starterHtml);
      return this.save(createProject({ name: data.name || '我的网站项目', html }));
    } catch { return null; }
  }
}
