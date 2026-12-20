export function nextLayerValue(values, toFront) {
  const numbers = values.map(Number).filter(Number.isFinite);
  const edge = numbers.length ? (toFront ? Math.max(...numbers) : Math.min(...numbers)) : 0;
  return Math.max(-999999, Math.min(999999, edge + (toFront ? 1 : -1)));
}

export function setElementLayer(node, toFront, apply = (key, value) => { node.style[key] = value; }) {
  if (!node?.parentElement) return 0;
  const view = node.ownerDocument?.defaultView;
  const siblings = Array.from(node.parentElement.children)
    .filter(item => item !== node && !item.hasAttribute('data-jz-editor-ui'));
  const values = siblings.map(item => {
    const value = view?.getComputedStyle(item).zIndex ?? item.style?.zIndex;
    return value === 'auto' || value === '' ? 0 : Number(value);
  });
  const next = nextLayerValue(values, toFront);
  if ((view?.getComputedStyle(node).position || node.style.position || 'static') === 'static') {
    apply('position', 'relative');
  }
  apply('zIndex', String(next));
  return next;
}
