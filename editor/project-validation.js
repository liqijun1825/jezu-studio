import { slugify } from './project-store.js?v=97778a21';

export function canonicalPath(value = '/') {
  const raw = String(value || '/').trim().split(/[?#]/)[0].replaceAll('\\', '/');
  const withRoot = raw.startsWith('/') ? raw : `/${raw}`;
  const compact = withRoot.replace(/\/{2,}/g, '/').replace(/\/$/, '');
  return compact || '/';
}

export function pageFilename(page) {
  if (page?.isHome || canonicalPath(page?.path) === '/') return 'index.html';
  return `${slugify(canonicalPath(page?.path).slice(1), 'page')}.html`;
}

export function analyzeRoutes(pages = []) {
  const issues = [];
  const paths = new Map();
  const files = new Map();
  const homes = pages.filter(page => page?.isHome);
  if (homes.length !== 1) issues.push({ type: 'home', text: `网站需要且只能有一个首页，当前为 ${homes.length} 个` });
  for (const page of pages) {
    const path = canonicalPath(page?.path);
    const filename = pageFilename(page);
    if (paths.has(path)) issues.push({ type: 'path', pageId: page?.id, text: `页面路径与“${paths.get(path)}”重复：${path}` });
    else paths.set(path, page?.name || '未命名页面');
    if (files.has(filename)) issues.push({ type: 'filename', pageId: page?.id, text: `导出文件名与“${files.get(filename)}”冲突：${filename}` });
    else files.set(filename, page?.name || '未命名页面');
  }
  return issues;
}

export function resolveInternalPage(pages = [], href = '') {
  const value = String(href || '').trim();
  if (!value || value.startsWith('#') || /^(?:[a-z]+:|\/\/)/i.test(value)) return null;
  const [path, hash = ''] = value.split('#', 2);
  const target = pages.find(page => canonicalPath(page.path) === canonicalPath(path));
  return target ? `${pageFilename(target)}${hash ? `#${hash}` : ''}` : null;
}
