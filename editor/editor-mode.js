// Browsing is an isolated, script-disabled snapshot, never the live editing DOM.
// Native control state (including details.open) therefore cannot become an edit.
export const BROWSE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; form-action 'none'; base-uri 'none'";

export function isEditorModeShortcut(event) {
  return Boolean((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey &&
    !event.isComposing && !event.repeat && String(event.key).toLowerCase() === 'm');
}

export function classifyBrowseLink(value, {protocol = globalThis.location?.protocol} = {}) {
  const href = String(value ?? '').trim();
  if (!href || /[\u0000-\u001f\u007f-\u009f\\]/.test(href)) return {kind: 'blocked'};
  if (href.startsWith('#')) return {kind: 'fragment', href};
  // A scheme disguised with whitespace must not be interpreted as a local route.
  const compact = href.replace(/\s/g, '');
  const scheme = /^[a-z][a-z\d+.-]*:/i;
  if (scheme.test(compact) && !scheme.test(href)) return {kind: 'blocked'};
  if (scheme.test(href) || href.startsWith('//')) {
    try {
      const url = new URL(href, (protocol === 'http:' ? 'http:' : 'https:') + '//browse.invalid/');
      if (!['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) || url.username || url.password) return {kind: 'blocked'};
      return {kind: 'external', href: url.href};
    } catch { return {kind: 'blocked'}; }
  }
  return {kind: 'page', href};
}

/** Do not leave edit mode until every pending field is flushed AND saved. */
export function commitModeChange({flush, save, apply, failed}) {
  try {
    flush();
    if (save() !== true) { failed?.(); return false; }
    apply();
    return true;
  } catch (error) {
    failed?.(error);
    return false;
  }
}

export function buildBrowseDocument(html) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  doc.querySelectorAll('script,base,meta[http-equiv],iframe,object,embed,[data-jz-editor-ui]').forEach(node => node.remove());
  for (const node of doc.querySelectorAll('*')) {
    for (const attr of [...node.attributes]) {
      if (/^on/i.test(attr.name) || ['srcdoc', 'autofocus', 'contenteditable', 'action', 'formaction', 'formtarget', 'ping'].includes(attr.name)) node.removeAttribute(attr.name);
    }
    if (node.matches('a,area') || node.namespaceURI === 'http://www.w3.org/1998/Math/MathML') {
      const href = node.getAttribute('href') ?? node.getAttribute('xlink:href');
      if (href === null) continue;
      const link = classifyBrowseLink(href);
      node.removeAttribute('xlink:href');
      if (link.kind === 'blocked') node.removeAttribute('href');
      else node.setAttribute('href', href);
      // Navigation is mediated by the parent, never allowed to target the editor.
      node.removeAttribute('target');
      if (link.kind === 'external') { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
    }
  }
  const csp = doc.createElement('meta');
  csp.httpEquiv = 'Content-Security-Policy';
  csp.content = BROWSE_CSP;
  doc.head.prepend(csp);
  if (!doc.querySelector('meta[name="viewport"]')) {
    const viewport = doc.createElement('meta');
    viewport.name = 'viewport'; viewport.content = 'width=device-width,initial-scale=1';
    doc.head.append(viewport);
  }
  return '<!doctype html>\n' + doc.documentElement.outerHTML;
}

export class SafeCanvasBrowser {
  constructor({shell, note = () => {}, shortcut = () => {}, navigate = () => false, ready = () => {}, position = () => {}, openExternal}) {
    this.note = note; this.shortcut = shortcut; this.navigate = navigate;
    this.ready = ready; this.position = position;
    this.openExternal = openExternal || (href => window.open(href, '_blank', 'noopener,noreferrer'));
    this.frame = document.createElement('iframe');
    this.frame.id = 'browseCanvas';
    this.frame.title = '浏览模式画布（脚本禁用，表单不发送）';
    this.frame.setAttribute('sandbox', 'allow-same-origin');
    this.frame.setAttribute('referrerpolicy', 'no-referrer');
    this.frame.hidden = true; this.frame.inert = true;
    this.frame.addEventListener('load', () => this.bind());
    shell.append(this.frame);
  }

  show(html, device = 'desktop', {fragment = '', scroll = {x: 0, y: 0}} = {}) {
    this.visible = true; this.boundDocument = null;
    this.initial = {fragment, scroll};
    this.frame.hidden = false; this.frame.inert = true;
    this.frame.setAttribute('aria-busy', 'true');
    this.frame.style.width = device === 'mobile' ? '390px' : device === 'tablet' ? '760px' : '1100px';
    this.frame.srcdoc = buildBrowseDocument(html);
  }

  hide() {
    this.visible = false; this.boundDocument = null;
    this.frame.hidden = true; this.frame.inert = true;
    this.frame.removeAttribute('aria-busy');
    // Dispose transient form values rather than retaining them in a hidden frame.
    if (this.frame.hasAttribute('srcdoc')) this.frame.removeAttribute('srcdoc');
  }

  bind() {
    if (!this.visible) return;
    const doc = this.frame.contentDocument;
    if (!doc || !/^about:srcdoc(?:#|$)/.test(doc.URL) || this.boundDocument === doc) return;
    this.boundDocument = doc;
    this.frame.inert = false; this.frame.removeAttribute('aria-busy');
    const follow = event => {
      let link = event.target.closest?.('a,area');
      if (!link) {
        const candidate = event.target.closest?.('[href],[xlink\\:href]');
        if (candidate?.namespaceURI === 'http://www.w3.org/1998/Math/MathML') link = candidate;
      }
      if (!link || event.button > 1) return;
      event.preventDefault();
      // Re-check at activation time, including SVG links altered by animation.
      const target = classifyBrowseLink(link.getAttribute('href') ?? link.getAttribute('xlink:href'));
      if (target.kind === 'fragment') this.scrollToFragment(target.href);
      else if (target.kind === 'external') {
        try { this.openExternal(target.href); } catch { this.note('浏览器阻止了新窗口，请在导出后访问该链接'); }
      } else if (target.kind !== 'page' || !this.navigate(target.href)) this.note('未找到安全的目标页面；可导出后检查链接');
    };
    doc.addEventListener('click', follow, true);
    doc.addEventListener('auxclick', follow, true);
    // Native inputs/details still work. Neither Enter nor a submit button sends data.
    doc.addEventListener('submit', event => { event.preventDefault(); this.note('浏览模式不发送表单，也不保存试填内容'); }, true);
    doc.addEventListener('keydown', event => {
      if (isEditorModeShortcut(event)) { event.preventDefault(); this.shortcut('mode'); }
      else if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 's') { event.preventDefault(); this.shortcut('save'); }
    }, true);
    const reportPosition = () => {
      const root = doc.scrollingElement || doc.documentElement;
      const range = root.scrollHeight - root.clientHeight;
      this.position(Math.round(range > 0 ? root.scrollTop / range * 100 : 0));
    };
    doc.defaultView.addEventListener('scroll', reportPosition, {passive: true});
    const {fragment, scroll} = this.initial;
    if (fragment) this.scrollToFragment(fragment);
    else doc.defaultView.scrollTo(scroll.x || 0, scroll.y || 0);
    reportPosition();
    this.ready();
  }

  scrollToFragment(href) {
    const doc = this.boundDocument;
    if (!doc || !href.startsWith('#')) return false;
    let name;
    try { name = decodeURIComponent(href.slice(1)); } catch { name = href.slice(1); }
    const target = name ? doc.getElementById(name) || [...doc.querySelectorAll('a[name]')].find(node => node.name === name) : null;
    if (name && !target && name.toLowerCase() !== 'top') { this.note('此页没有对应的锚点：' + name); return false; }
    // A real same-document fragment navigation enables :target and hash behavior.
    // Never use link.href: srcdoc resolves relative URLs against the editor URL.
    try { doc.defaultView.location.hash = href; } catch { /* Scroll fallback below. */ }
    if (target) target.scrollIntoView({block: 'start'});
    else doc.defaultView.scrollTo(0, 0);
    return true;
  }

  scrollTo(edge) {
    const doc = this.boundDocument;
    if (doc) doc.defaultView.scrollTo({top: edge === 'bottom' ? doc.documentElement.scrollHeight : 0, behavior: 'smooth'});
  }
}
