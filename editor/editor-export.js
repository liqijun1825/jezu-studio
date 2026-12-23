/**
 * 界筑编辑器页面构建、响应式样式导出、页面检查与 ZIP 打包模块。
 */
import { buildImported, importedFiles } from './html-import.js?v=27d210f6';
import { editionCss } from './studio-templates.js?v=27d210f6';
import { materialCss } from './materials.js?v=27d210f6';
import { analyzeRoutes, pageFilename, resolveInternalPage } from './project-validation.js?v=27d210f6';

export const escapeHtml = value =>
  String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const baseCss = `*{box-sizing:border-box}body{margin:0;font-family:Inter,"PingFang SC","Microsoft YaHei",sans-serif;color:#101a2b}.site-nav{min-height:68px;padding:0 6%;display:flex;gap:28px;align-items:center;border-bottom:1px solid #e7ebef}.site-nav .logo{font-weight:900;margin-right:auto}.site-nav a{text-decoration:none;color:#667184}.site-btn,.plain-button{display:inline-block;padding:12px 19px;border-radius:8px;background:#101f34;color:#fff;text-decoration:none;font-weight:700}.hero-section{padding:74px 8% 66px;background:linear-gradient(135deg,#f5fffc,#edf3ff);display:grid;grid-template-columns:1.25fr .75fr;gap:36px;align-items:center}.hero-kicker,.section-kicker{font-size:12px;color:#168b6f;font-weight:800;letter-spacing:.12em}.hero-title{font-size:48px;line-height:1.1;margin:0 0 18px}.hero-copy{font-size:16px;line-height:1.75;color:#667184}.hero-visual{min-height:250px;border-radius:22px;background:#10223a;padding:20px;box-shadow:18px 18px 0 #69e3c3}.visual-top{display:flex;gap:6px}.visual-top i{width:7px;height:7px;border-radius:50%;background:#6d7b90}.visual-line{height:12px;border-radius:6px;background:#253b58;margin-top:11px}.visual-line.short{width:48%;background:#63dbbc}.visual-card-row{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px}.visual-card{height:98px;border-radius:10px;background:#203b59}.section-block{padding:65px 8%}.section-title{text-align:center;font-size:32px}.feature-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.feature-card,.plain-card{padding:23px;border:1px solid #e1e6ec;border-radius:14px}.cta-section{padding:52px 8%;background:#11223a;color:#fff;text-align:center}.placeholder-image{height:320px;margin:20px;background:#eef2f5;display:grid;place-items:center;overflow:hidden}.placeholder-image img{width:100%;height:100%;object-fit:cover}.plain-heading,.plain-text,.plain-button,.plain-card,.plain-divider{margin:20px}.plain-text{font-size:16px;line-height:1.7}.plain-divider{height:1px;background:#d9dfe6}.plain-badge{display:inline-block;margin:20px;padding:7px 12px;border-radius:999px;background:#e7fbf6}.plain-icon{width:58px;height:58px;margin:20px;display:grid;place-items:center;border-radius:16px;background:#14243b;color:#69e3c3}.plain-quote{margin:20px;padding:24px;border-left:5px solid #27d6aa}.plain-input{display:block;width:calc(100% - 40px);height:46px;margin:20px}.plain-stats{margin:20px;padding:25px;background:#10223a;color:#fff;display:flex;justify-content:space-between}.plain-columns{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:20px}.plain-column{padding:22px;border:1px solid #dce3ea}.plain-footer{padding:34px 7%;background:#101f34;color:#fff;display:flex;justify-content:space-between}.plain-spacer{height:80px;margin:0 20px;border:1px dashed #b9c5d3}@media(max-width:700px){.site-nav a{display:none}.hero-section{grid-template-columns:1fr;padding:50px 7%}.hero-title{font-size:36px}.hero-visual{display:none}.feature-grid,.plain-columns{grid-template-columns:1fr}}`;

// The zip shares a single stylesheet. Individual previews and downloads only
// carry the optional collections referenced by that page.
export function pageStyles(pages) {
  const has = prefix => pages.some(page => !page.imported && page.html?.includes(prefix));
  return (has('jz-') ? materialCss : '') + baseCss + (has('jze-') ? editionCss : '');
}
export const exportCss = materialCss + baseCss + editionCss;

export const demoFormScript = "document.querySelectorAll('form').forEach(form=>form.addEventListener('submit',event=>{event.preventDefault();alert('演示表单不会发送数据，请接入真实表单服务')}));";

export function safeDisplay(value) {
  const raw = String(value || '');
  return /^[a-z][a-z-]{0,30}$/.test(raw) ? raw : '';
}

export function displayForNode(node) {
  const inline = safeDisplay(node?.style?.display);
  if (inline && inline !== 'none') return inline;
  if (node?.matches?.('.feature-grid,.plain-columns,.jz-grid,.jz-gallery,.hero-section')) return 'grid';
  if (node?.matches?.('.jz-row,.jz-stack,.plain-navbar,.plain-footer,.plain-stats')) return 'flex';
  if (node?.matches?.('.placeholder-image')) return 'grid';
  if (node?.matches?.('.site-btn,.plain-button')) return 'inline-block';
  return 'block';
}

export function responsiveCss(p) {
  let doc;
  const exportedDisplay = key => {
    doc ??= new DOMParser().parseFromString('<body>' + p.html + '</body>', 'text/html');
    const node = doc.querySelector('[data-id="' + CSS.escape(key) + '"]');
    return node ? displayForNode(node) : 'block';
  };
  const rule = d => Object.entries(p.responsive?.[d] || {}).map(([key, o]) => {
    const styles = Object.entries(o.styles || {})
      .map(([k, v]) => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) + ':' + v + '!important')
      .join(';');
    const inherited = d === 'mobile' ? safeDisplay(p.responsive?.tablet?.[key]?.display) : '';
    const restore = o.hidden === false ? safeDisplay(o.display) || inherited || exportedDisplay(key) : '';
    const visibility = o.hidden === true ? ';display:none!important' : o.hidden === false ? ';display:' + restore + '!important' : '';
    return '[data-jz-id="' + key + '"]{' + styles + visibility + '}';
  }).join('');
  const tablet = rule('tablet'), mobile = rule('mobile');
  return (tablet ? '@media(max-width:900px){' + tablet + '}' : '') + (mobile ? '@media(max-width:560px){' + mobile + '}' : '');
}

export function clearExport(project, p, forBundle = false) {
  const box = document.createElement('div');
  box.innerHTML = p.html;
  box.querySelectorAll('script,style').forEach(n => n.remove());
  box.querySelectorAll('*').forEach(n => {
    // Native editor labels may duplicate visible headings. Keep the stable
    // responsive hook but don't send layer names or edit state to the model.
    if (n.dataset?.id) n.setAttribute('data-jz-id', n.dataset.id);
    if (n.classList.contains('web-node')) {
      for (const attr of ['data-id','data-label','data-type','data-locked']) n.removeAttribute(attr);
    }
    n.classList.remove('web-node', 'selected');
    if (!n.classList.length) n.removeAttribute('class');
    n.removeAttribute('contenteditable');
    n.removeAttribute('data-base-style');
    Array.from(n.attributes).forEach(a => {
      if (a.name.startsWith('on') || /^(javascript|vbscript):/i.test(a.value.replace(/\s/g, ''))) {
        n.removeAttribute(a.name);
      }
    });
  });
  if (forBundle) {
    box.querySelectorAll('a[href]').forEach(link => {
      const target = resolveInternalPage(project.pages, link.getAttribute('href'));
      if (target) link.setAttribute('href', target);
    });
  }
  // Newly composed pages have top-level sections. Keep any existing main
  // landmark and leave standalone site navigation and footers outside it.
  if (!box.querySelector('main,[role="main"]')) {
    const children = Array.from(box.childNodes);
    const isContent = node => node.nodeType === 3 ? Boolean(node.textContent.trim()) :
      node.nodeType === 1 && !node.matches('nav,header,footer');
    const start = children.findIndex(isContent);
    if (start >= 0) {
      const main = document.createElement('main');
      children[start].before(main);
      main.append(...children.slice(start, children.findLastIndex(isContent) + 1));
    }
  }
  return box.innerHTML;
}

export function buildPageHtml(project, p, runScripts = false, forBundle = false) {
  if (p.imported) return buildImported(p.imported, runScripts);
  const formScript = runScripts
    ? (forBundle ? '<script src="script.js" defer></script>' : '<script>' + demoFormScript + '</script>')
    : '';
  return '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="' +
    escapeHtml(p.description || project.name) + '"><meta name="theme-color" content="' +
    escapeHtml(project.theme?.primary || '#27d6aa') + '"><title>' +
    escapeHtml(p.title || project.name) + '</title><style>' +
    pageStyles([p]) + responsiveCss(p) + '</style></head><body>' +
    clearExport(project, p, forBundle) + formScript + '</body></html>';
}

export function collectProjectIssues(project) {
  const issues = analyzeRoutes(project.pages).map(item => ({
    p: project.pages.find(p => p.id === item.pageId) || project.pages[0],
    severity: 'error',
    text: item.text
  }));
  project.pages.forEach(p => {
    const doc = new DOMParser().parseFromString(p.imported?.html || `<body>${p.html}</body>`, 'text/html');
    const pick = n => n.dataset?.id || '';
    if (!p.title.trim()) issues.push({ p, severity: 'error', text: '页面标题为空' });
    if (!p.description.trim()) issues.push({ p, severity: 'hint', text: '建议填写页面描述，用于搜索摘要和分享' });
    const h1 = doc.querySelectorAll('h1');
    if (h1.length !== 1) issues.push({ p, severity: h1.length ? 'hint' : 'error', text: `页面应有且只有一个 H1，当前为 ${h1.length} 个` });
    const seen = new Set();
    doc.querySelectorAll('[id]').forEach(n => {
      if (seen.has(n.id)) issues.push({ p, id: pick(n), severity: 'error', text: `存在重复元素 ID：${n.id}` });
      seen.add(n.id);
    });
    doc.querySelectorAll('a').forEach(n => {
      const href = (n.getAttribute('href') || '').trim();
      if (!href || href === '#') {
        issues.push({ p, id: pick(n), severity: 'error', text: '存在空链接，请设置跳转地址' });
      } else if (href.startsWith('#')) {
        let target = href.slice(1);
        try { target = decodeURIComponent(target); } catch {}
        if (target && target.toLowerCase() !== 'top' && !doc.getElementById(target)) {
          issues.push({ p, id: pick(n), severity: 'error', text: '页内锚点没有对应元素：' + href });
        }
      } else if (href.startsWith('/') && !href.startsWith('//') && !resolveInternalPage(project.pages, href)) {
        issues.push({ p, id: pick(n), severity: 'error', text: `内部链接没有对应页面：${href}` });
      }
    });
    doc.querySelectorAll('img').forEach(n => {
      if (!n.alt.trim()) issues.push({ p, id: pick(n), severity: 'error', text: '图片缺少替代文本' });
    });
    doc.querySelectorAll('input,textarea,select').forEach(n => {
      const labelled = n.closest('label') || n.getAttribute('aria-label') || (n.id && doc.querySelector(`label[for="${CSS.escape(n.id)}"]`));
      if (!labelled) issues.push({ p, id: pick(n), severity: 'error', text: '表单字段缺少可访问名称' });
    });
    const placeholder = Array.from(doc.querySelectorAll('body *'))
      .find(n => /待填写|请填写|hello@example\.com|400-000-0000/.test(n.childElementCount ? '' : n.textContent));
    if (placeholder) {
      issues.push({ p, id: pick(placeholder.closest('[data-id]') || placeholder), severity: 'hint', text: '页面仍包含待替换的占位内容' });
    }
  });
  return issues;
}

export function zipBundle(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const u16 = n => new Uint8Array([n & 255, (n >>> 8) & 255]);
  const u32 = n => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]);
  const crc = bytes => {
    let c = 0xffffffff;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  Object.entries(files).forEach(([filename, content]) => {
    const name = enc.encode(filename);
    const data = enc.encode(content);
    const sum = crc(data);
    const local = new Blob([
      u32(0x04034b50), u16(20), u16(0x800), u16(0), u16(0), u16(0),
      u32(sum), u32(data.length), u32(data.length), u16(name.length), u16(0),
      name, data
    ]);
    parts.push(local);
    central.push(new Blob([
      u32(0x02014b50), u16(20), u16(20), u16(0x800), u16(0), u16(0), u16(0),
      u32(sum), u32(data.length), u32(data.length), u16(name.length),
      u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name
    ]));
    offset += local.size;
  });
  const size = central.reduce((n, item) => n + item.size, 0);
  return new Blob(
    [...parts, ...central, u32(0x06054b50), u16(0), u16(0), u16(central.length), u16(central.length), u32(size), u32(offset), u16(0)],
    { type: 'application/zip' }
  );
}

function addImportedBundle(project, files, p) {
  const bundle = importedFiles(p.imported);
  const filename = pageFilename(p);
  const prefix = filename.replace(/\.html$/, '');
  const renamed = {};
  for (const name of Object.keys(bundle)) {
    if (/^(?:styles|script)-\d+\.(?:css|js)$/.test(name)) renamed[name] = prefix + '-' + name;
  }
  const doc = new DOMParser().parseFromString(bundle['index.html'], 'text/html');
  doc.querySelectorAll('link[href],script[src]').forEach(node => {
    const attr = node.tagName === 'LINK' ? 'href' : 'src';
    const name = node.getAttribute(attr);
    if (renamed[name]) node.setAttribute(attr, renamed[name]);
  });
  doc.querySelectorAll('a[href]').forEach(link => {
    const target = resolveInternalPage(project.pages, link.getAttribute('href'));
    if (target) link.setAttribute('href', target);
  });
  files[filename] = '<!doctype html>\n' + doc.documentElement.outerHTML;
  for (const [from, to] of Object.entries(renamed)) files[to] = bundle[from];
}

export function buildProjectZipFiles(project) {
  const files = {
    'styles.css': pageStyles(project.pages),
    'script.js': demoFormScript,
    'README.md': '# ' + project.name + '\n\n这是由界筑导出的静态前端项目。多页面请通过静态 HTTP 服务或托管平台访问。表单默认不会发送或保存数据。'
  };
  for (const p of project.pages) {
    if (p.imported) {
      addImportedBundle(project, files, p);
    } else {
      const resp = responsiveCss(p);
      files[pageFilename(p)] = buildPageHtml(project, p, true, true)
        .replace('<style>' + pageStyles([p]) + resp + '</style>', '<link rel="stylesheet" href="styles.css"><style>' + resp + '</style>');
    }
  }
  return files;
}

export function downloadContent(content, name, type = 'text/html') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1200);
}
