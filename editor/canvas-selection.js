// Structural edits only touch the outermost selected elements. A nested selection
// travels inside its parent, with its own position and breakpoint styles intact.
export function selectionRoots(nodes, includeLocked = false) {
  const picked = new Set(nodes);
  return nodes.filter(node => {
    if (!includeLocked && node.dataset.locked === 'true') return false;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      if (picked.has(parent)) return false;
    }
    return true;
  }).sort((a, b) => a === b ? 0 : a.compareDocumentPosition(b) & 4 ? -1 : 1);
}

export function stripEditingState(node) {
  node.classList.remove('selected');
  node.removeAttribute('contenteditable');
  if (node.dataset.baseStyle !== undefined) {
    if (node.dataset.baseStyle) node.setAttribute('style', node.dataset.baseStyle);
    else node.removeAttribute('style');
    node.removeAttribute('data-base-style');
  }
}

const breakpoints = ['tablet', 'mobile'];
const subtree = node => [node, ...node.querySelectorAll('*')];

export function captureSelection(nodes, page) {
  return nodes.map(node => {
    const copy = node.cloneNode(true);
    const styles = new Map();
    for (const child of subtree(copy)) {
      stripEditingState(child);
      const key = child.dataset.id;
      if (!key) continue;
      for (const size of breakpoints) {
        const override = page.responsive?.[size]?.[key];
        if (!override) continue;
        if (!styles.has(key)) styles.set(key, {});
        styles.get(key)[size] = structuredClone(override);
      }
    }
    return {copy, styles};
  });
}

// Allocate IDs for the entire group before fixing references, including links
// between separately selected sections, labels and their form fields.
export function instantiateSelection(items, page, nextId) {
  const links = new Map();
  const copies = items.map(({copy, styles}) => {
    const root = copy.cloneNode(true);
    for (const child of subtree(root)) {
      if (child.id) {
        const unique = 'copy-' + nextId();
        links.set(child.id, unique);
        child.id = unique;
      }
      const old = child.dataset.id;
      if (!old) continue;
      const key = child.dataset.id = nextId();
      for (const [size, override] of Object.entries(styles.get(old) || {})) {
        page.responsive ||= {};
        page.responsive[size] ||= {};
        page.responsive[size][key] = structuredClone(override);
      }
    }
    return root;
  });
  if (links.size) {
    for (const root of copies) for (const el of subtree(root)) {
      const href = el.getAttribute('href');
      if (href?.startsWith('#') && links.has(href.slice(1))) el.setAttribute('href', '#' + links.get(href.slice(1)));
      for (const name of ['for', 'list', 'aria-controls', 'aria-labelledby', 'aria-describedby', 'headers']) {
        const value = el.getAttribute(name);
        if (value) el.setAttribute(name, value.split(/\s+/).map(token => links.get(token) || token).join(' '));
      }
    }
  }
  return copies;
}

export function removeSelection(nodes, page) {
  for (const node of nodes) {
    for (const child of subtree(node)) {
      if (!child.dataset.id) continue;
      for (const size of breakpoints) delete page.responsive?.[size]?.[child.dataset.id];
    }
    node.remove();
  }
}

export function translation(value) {
  // Browsers serialize "12px 0px" as "12px". Both forms must round-trip.
  const parts = String(value || '').match(/^(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?$/);
  return {x: Number(parts?.[1]) || 0, y: Number(parts?.[2]) || 0};
}

export function measureSelection(nodes, canvas, zoom) {
  const base = canvas.getBoundingClientRect();
  const width = canvas.clientWidth;
  const height = canvas.scrollHeight;
  return selectionRoots(nodes).map(node => {
    const rect = node.getBoundingClientRect();
    const left = (rect.left - base.left) / zoom;
    const top = (rect.top - base.top) / zoom;
    const right = (rect.right - base.left) / zoom;
    const bottom = (rect.bottom - base.top) / zoom;
    return {
      node, ...translation(node.style.translate), left, top, right, bottom,
      centerX: (left + right) / 2, centerY: (top + bottom) / 2,
      minX: Math.min(0, -left), maxX: Math.max(0, width - right),
      minY: Math.min(0, -top), maxY: Math.max(0, height - bottom)
    };
  }).filter(item => item.right > item.left && item.bottom > item.top);
}

export function movement(items, dx, dy) {
  // One shared constraint keeps the group together when it touches an edge.
  for (const item of items) {
    dx = Math.max(item.minX, Math.min(dx, item.maxX));
    dy = Math.max(item.minY, Math.min(dy, item.maxY));
  }
  return items.map(item => ({node: item.node, x: item.x + dx, y: item.y + dy}));
}

export function alignment(items, mode) {
  if (items.length < 2) return [];
  const horizontal = ['left', 'centerX', 'right', 'spaceX'].includes(mode);
  const start = horizontal ? 'left' : 'top';
  const end = horizontal ? 'right' : 'bottom';
  const center = horizontal ? 'centerX' : 'centerY';
  const distribute = mode === 'spaceX' || mode === 'spaceY';
  if (distribute && items.length < 3) return [];
  const order = distribute ? [...items].sort((a, b) => a[center] - b[center]) : items;
  const low = Math.min(...items.map(item => item[start]));
  const high = Math.max(...items.map(item => item[end]));
  const edge = mode === start ? low : mode === end ? high : (low + high) / 2;
  const interval = (order.at(-1)[center] - order[0][center]) / (order.length - 1);
  return order.map((item, i) => {
    const delta = distribute ? order[0][center] + interval * i - item[center] : edge - item[mode];
    return movement([item], horizontal ? delta : 0, horizontal ? 0 : delta)[0];
  });
}
