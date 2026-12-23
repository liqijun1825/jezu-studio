import { icon } from './studio-icons.js?v=27d210f6';
import { escapeHtml } from './editor-export.js?v=27d210f6';

const types = new Map(Object.entries({
  text: 'Type', heading: 'Heading', button: 'MousePointerClick', image: 'Image',
  input: 'TextCursorInput', divider: 'Minus', link: 'Link', spacer: 'UnfoldVertical'
}));

export function createLayerTree({canvas, list, search, choose}) {
  const panel = list.closest('[data-left-panel]');
  const multi = panel.querySelector('#multiSelectBtn');
  function setMulti(active) {
    multi.setAttribute('aria-pressed', String(active));
    multi.textContent = active ? '完成' : '多选';
  }
  multi.addEventListener('click', () => setMulti(multi.getAttribute('aria-pressed') !== 'true'));
  const folded = new Set();
  let currentPage;
  let nodes = new Map();
  let visible = [];
  let focusedKey;
  let picked = [];
  let active;
  let pending;

  function focus(key) {
    if (!nodes.has(key)) return;
    const button = list.querySelector('[data-select-layer="' + CSS.escape(key) + '"]');
    if (!button) return;
    const old = list.querySelector('[tabindex="0"]');
    if (old) old.tabIndex = -1;
    focusedKey = key;
    button.tabIndex = 0;
    button.focus({preventScroll: true});
    button.scrollIntoView({block: 'nearest'});
  }

  function render(page, selection, reveal = false) {
    cancelAnimationFrame(pending);
    if (page !== currentPage) {
      folded.clear();
      setMulti(false);
      search.value = '';
      focusedKey = undefined;
      currentPage = page;
    }
    if (panel.hidden) return;
    picked = selection;
    active = picked.at(-1);
    const selected = new Set(picked);
    const hadFocus = list.contains(document.activeElement);
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const roots = [];
    nodes = new Map();
    if (page) for (const element of canvas.querySelectorAll('.web-node')) {
      const {id, type, label} = element.dataset;
      const parent = nodes.get(element.parentElement.closest('.web-node')?.dataset.id);
      const content = element.childElementCount ? '' : element.textContent.trim().replace(/\s+/g, ' ').slice(0, 96);
      const name = label || content || '元素';
      const match = [name, content, element.id, type].join(' ').toLowerCase();
      const item = {id, element, parent, children: [], name, content, type, matched: terms.every(word => match.includes(word))};
      nodes.set(id, item);
      (parent ? parent.children : roots).push(item);
      if ((item.matched && terms.length) || (reveal && active === element)) {
        for (let p = parent; p; p = p.parent) {
          if (item.matched) p.matched = true;
          if (reveal && active === element) folded.delete(p.id);
        }
      }
    }
    visible = [];
    const rows = [];
    function addRows(items, depth) {
      const matched = items.filter(item => item.matched);
      matched.forEach((item, i) => {
        const {id, element, children, name, content, type} = item;
        const branch = children.some(child => child.matched);
        const open = branch && (!!terms.length || !folded.has(id));
        const locked = element.dataset.locked === 'true';
        const hidden = element.style.display === 'none' || element.style.visibility === 'hidden';
        const chosen = selected.has(element);
        const key = escapeHtml(id);
        const extra = content && content !== name ? content : '';
        const title = escapeHtml([name, extra, locked && '已锁定', hidden && '已隐藏'].filter(Boolean).join(' · '));
        visible.push(item);
        rows.push(
          `<div role="none" class="layer-row${chosen ? ' active' : ''}" data-layer="${key}" draggable="${!locked}" style="--depth:${Math.min(depth, 6)}">` +
          (branch && !terms.length
            ? `<span aria-hidden="true" title="${open ? '折叠' : '展开'}" data-fold-layer="${key}">${icon(open ? 'ChevronDown' : 'ChevronRight', 13)}</span>`
            : '<span class="layer-indent"></span>') +
          `<button type="button" role="treeitem" data-select-layer="${key}" tabindex="-1" title="${title}" aria-label="${title}" aria-selected="${chosen}" aria-level="${depth+1}" aria-posinset="${i+1}" aria-setsize="${matched.length}"${branch ? ` aria-expanded="${open}"` : ''}>` +
          icon(types.get(type) || (branch ? 'Layers' : 'Square'), 14) +
          `<strong>${escapeHtml(name)}${extra ? ` <small>${escapeHtml(extra)}</small>` : ''}</strong>` +
          (locked ? icon('Lock', 13) : '') + (hidden ? icon('EyeOff', 13) : '') + '</button></div>'
        );
        if (open) addRows(children, depth + 1);
      });
    }
    addRows(roots, 0);
    list.innerHTML = rows.join('') || `<p class="panel-empty">${terms.length ? '没有匹配的图层' : '当前页面还没有图层。'}</p>`;
    const target = reveal ? active?.dataset.id : focusedKey;
    const index = Math.max(0, visible.findIndex(item => item.id === target));
    const button = list.querySelectorAll('[data-select-layer]')[index];
    if (!button) return;
    focusedKey = button.dataset.selectLayer;
    button.tabIndex = 0;
    if (hadFocus) focus(focusedKey);
    else if (reveal && target === focusedKey) button.scrollIntoView({block: 'nearest'});
  }

  function toggle(id) {
    if (folded.has(id)) folded.delete(id);
    else folded.add(id);
    focusedKey = id;
    render(currentPage, picked);
    focus(id);
  }

  search.addEventListener('input', () => render(currentPage, picked));
  search.addEventListener('keydown', event => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && search.value) {
      event.preventDefault();
      search.value = '';
      render(currentPage, picked, true);
    } else if (['ArrowDown', 'Enter'].includes(event.key) && visible.length) {
      event.preventDefault();
      focus(visible[0].id);
    }
  });
  list.addEventListener('click', event => {
    const fold = event.target.closest('[data-fold-layer]');
    if (fold) return toggle(fold.dataset.foldLayer);
    const row = event.target.closest('[data-layer]');
    const item = nodes.get(row?.dataset.layer);
    if (!item) return;
    focusedKey = item.id;
    choose(item.element, event.shiftKey || event.ctrlKey || event.metaKey || multi.getAttribute('aria-pressed') === 'true');
    focus(item.id);
  });
  list.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.target.dataset.selectLayer;
    const index = visible.findIndex(item => item.id === key);
    if (index < 0) return;
    const item = visible[index];
    const open = event.target.getAttribute('aria-expanded') === 'true';
    switch (event.key) {
      case 'Home': focus(visible[0].id); break;
      case 'End': focus(visible.at(-1).id); break;
      case 'ArrowUp': focus(visible[index - 1]?.id); break;
      case 'ArrowDown': focus(visible[index + 1]?.id); break;
      case 'ArrowRight':
        if (open) focus(visible[index + 1]?.id);
        else if (item.children.length && !search.value.trim()) toggle(key);
        break;
      case 'ArrowLeft':
        if (open && !search.value.trim()) toggle(key);
        else focus(item.parent?.id);
        break;
      case ' ': case 'Enter':
        choose(item.element, event.shiftKey || event.key === ' ' || multi.getAttribute('aria-pressed') === 'true');
        focus(key);
        break;
      default: return;
    }
    event.preventDefault();
  });
  return {
    render,
    update() {
      if (panel.hidden) return;
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => render(currentPage, picked));
    }
  };
}
