/**
 * 界筑本地项目仓库。编辑器只通过这个模块读写数据，未来可将
 * LocalProjectRepository 替换为同样接口的 API 仓库而不改 UI 层。
 */
export const STORAGE_KEY = 'jiezhu-projects-v2';
export const ACTIVE_KEY = 'jiezhu-active-project-v2';
export const DRAFT_KEY = 'jiezhu-unsaved-draft-v2';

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
  constructor(storage = globalThis.localStorage) { this.storage = storage; }
  readRows() {
    try {
      const rows = JSON.parse(this.storage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(rows)) throw new Error('项目仓库不是数组');
      if (rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) throw new Error('项目记录不是对象');
      return rows.map(normalizeProject);
    } catch {
      throw new Error('本地项目数据损坏或不可读，已停止写入以保护原数据');
    }
  }
  list() { try { return this.readRows().sort((a,b) => new Date(b.updatedAt) - new Date(a.updatedAt)); } catch { return []; } }
  get(id) { return this.list().find(project => project.id === id) || null; }
  save(project) {
    const normalized = normalizeProject(project); normalized.updatedAt = new Date().toISOString();
    const rows = this.readRows(); const index = rows.findIndex(row => row.id === normalized.id);
    if (index === -1) rows.unshift(normalized); else rows[index] = normalized;
    this.storage.setItem(STORAGE_KEY, JSON.stringify(rows)); this.setActive(normalized.id); return clone(normalized);
  }
  saveMany(projects) {
    if (!Array.isArray(projects) || !projects.length) throw new Error('没有可保存的项目');
    const imported = projects.map(normalizeProject), rows = this.readRows();
    imported.forEach(project => { const index = rows.findIndex(row => row.id === project.id); if (index === -1) rows.unshift(project); else rows[index] = project; });
    this.storage.setItem(STORAGE_KEY, JSON.stringify(rows)); this.setActive(imported[0].id); return clone(imported);
  }
  remove(id) { const rows = this.readRows().filter(project => project.id !== id); this.storage.setItem(STORAGE_KEY, JSON.stringify(rows)); if (this.activeId() === id) this.storage.removeItem(ACTIVE_KEY); }
  duplicate(id) { const source = this.get(id); if (!source) throw new Error('项目不存在'); const copy = clone(source); copy.id = makeId('project'); copy.name = `${source.name}（副本）`; copy.createdAt = new Date().toISOString(); copy.updatedAt = copy.createdAt; copy.status = 'draft'; copy.publishRecords = []; copy.pages.forEach(page => { page.id = makeId('page'); page.createdAt = copy.createdAt; page.updatedAt = copy.createdAt; }); copy.currentPageId = copy.pages.find(page => page.isHome)?.id || copy.pages[0].id; return this.save(copy); }
  activeId() { return this.storage.getItem(ACTIVE_KEY); }
  setActive(id) { if (id) this.storage.setItem(ACTIVE_KEY, id); }
  saveDraft(project) { this.storage.setItem(DRAFT_KEY, JSON.stringify({ project, savedAt: new Date().toISOString() })); }
  loadDraft(id) { try { const draft = JSON.parse(this.storage.getItem(DRAFT_KEY) || 'null'); return draft?.project?.id === id ? draft : null; } catch { return null; } }
  clearDraft(id) { const draft = this.loadDraft(id); if (draft) this.storage.removeItem(DRAFT_KEY); }
  migrateLegacy(starterHtml) {
    const legacy = this.storage.getItem('jiezhu-project'); if (!legacy || this.list().length) return null;
    try { const data = JSON.parse(legacy); const project = createProject({ name: data.name || '我的网站项目', html: data.html || starterHtml }); project.pages[0].html = data.html || starterHtml; this.save(project); return project; } catch { return null; }
  }
}
