import { buildImported, safeUrl } from './html-import.js?v=97778a21';

const ACTIVE_CONTENT = 'script,iframe,object,embed,base,link,meta,style,svg,math,template,noscript,form';
const URL_ATTRIBUTES = new Set(['href', 'src', 'xlink:href', 'poster']);
const SAFE_ID = /^[A-Za-z][A-Za-z0-9_-]{0,79}$/;

function cleanAttributes(node) {
  for (const attr of [...node.attributes]) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || ['srcdoc', 'action', 'formaction', 'srcset', 'contenteditable'].includes(name)) {
      node.removeAttribute(attr.name);
    } else if (URL_ATTRIBUTES.has(name) && !safeUrl(attr.value)) {
      node.removeAttribute(attr.name);
    }
  }
  for (const name of ['id', 'data-id']) {
    if (node.hasAttribute(name) && !SAFE_ID.test(node.getAttribute(name))) node.removeAttribute(name);
  }
  if (node.hasAttribute('style')) {
    const style = node.style;
    for (const property of [...style]) {
      const value = style.getPropertyValue(property);
      if (/url\s*\(|expression\s*\(|@import|behavior\s*:|-moz-binding/i.test(value)) style.removeProperty(property);
    }
    if (!node.getAttribute('style')?.trim()) node.removeAttribute('style');
  }
  if (node.tagName === 'A' && node.target === '_blank') node.rel = 'noopener noreferrer';
  node.classList?.remove('selected');
  node.removeAttribute('data-base-style');
}

/** Clean ordinary editor HTML before it is rendered in the privileged editor document. */
export function sanitizeNormalPageHtml(value) {
  const doc = new DOMParser().parseFromString('<body>' + String(value || '') + '</body>', 'text/html');
  doc.querySelectorAll(ACTIVE_CONTENT).forEach(node => {
    if (node.tagName === 'FORM') node.replaceWith(...node.childNodes);
    else node.remove();
  });
  doc.body.querySelectorAll('*').forEach(cleanAttributes);
  return doc.body.innerHTML;
}

/**
 * Imported pages already have a separate iframe editor. Restore them in the same
 * no-script state as a fresh HTML import, regardless of flags in the backup.
 */
export function sanitizeImportedBackup(value, resetScripts = true) {
  const data = JSON.parse(JSON.stringify(value));
  data.includeScripts = resetScripts ? false : Boolean(data.includeScripts);
  data.html = buildImported({ ...data, includeScripts: false }, false);
  const doc = new DOMParser().parseFromString(data.html, 'text/html');
  doc.querySelectorAll('iframe,object,embed,svg,math,template,noscript').forEach(node => node.remove());
  doc.querySelectorAll('*').forEach(node => {
    cleanAttributes(node);
    node.removeAttribute('action');
    node.removeAttribute('formaction');
  });
  data.html = '<!doctype html>' + doc.documentElement.outerHTML;
  return data;
}

function sanitizeResponsive(value) {
  const result = { tablet: {}, mobile: {} };
  for (const breakpoint of ['tablet', 'mobile']) {
    for (const [nodeId, override] of Object.entries(value?.[breakpoint] || {})) {
      if (!SAFE_ID.test(nodeId) || !override || typeof override !== 'object') continue;
      const clean = { styles: {} };
      for (const [property, styleValue] of Object.entries(override.styles || {})) {
        if (!/^[A-Za-z][A-Za-z0-9]*$/.test(property) || !['string', 'number'].includes(typeof styleValue)) continue;
        const text = String(styleValue);
        if (/[;{}<>]|url\s*\(|expression\s*\(|@import/i.test(text)) continue;
        clean.styles[property] = styleValue;
      }
      if (override.hidden === true || override.hidden === false) clean.hidden = override.hidden;
      if (/^[a-z][a-z-]{0,30}$/.test(String(override.display || ''))) clean.display = override.display;
      result[breakpoint][nodeId] = clean;
    }
  }
  return result;
}

export function sanitizeProjectContent(project, { resetImportedScripts = true } = {}) {
  for (const page of project.pages || []) {
    page.responsive = sanitizeResponsive(page.responsive);
    if (page.imported) page.imported = sanitizeImportedBackup(page.imported, resetImportedScripts);
    else page.html = sanitizeNormalPageHtml(page.html);
  }
  return project;
}
