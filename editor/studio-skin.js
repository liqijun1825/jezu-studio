// This small blocking script sets the chrome before first paint. The user's
// page and all preview frames keep their own color schemes.
(() => {
  const key = 'jiezhu-appearance-v1';
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const modes = ['system', 'light', 'dark'];
  let mode = 'system';
  try { mode = localStorage.getItem(key) || mode; } catch { /* session only */ }
  function apply(value) {
    mode = modes.includes(value) ? value : 'system';
    const dark = mode === 'dark' || (mode === 'system' && media.matches);
    document.documentElement.dataset.skin = dark ? 'dark' : 'light';
    document.documentElement.dataset.appearance = mode;
    document.querySelectorAll('[data-theme-switch]').forEach(button => {
      const hint = dark ? '切换至浅色外观' : '切换至深色外观';
      button.title = hint;
      button.setAttribute('aria-label', hint);
    });
    window.dispatchEvent(new CustomEvent('jz-appearance-change', {detail: mode}));
  }
  apply(mode);
  media.addEventListener('change', () => apply(mode));
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue);
  });
  window.addEventListener('jz-appearance', event => {
    apply(event.detail);
    try { localStorage.setItem(key, mode); } catch { /* session only */ }
    for (const frame of document.querySelectorAll('iframe[title="界筑可视化编辑器"]')) {
      frame.contentWindow?.postMessage({type: 'JZ_APPEARANCE', mode}, location.origin);
    }
  });
  if (parent !== window) {
    window.addEventListener('message', event => {
      if (event.source === parent && event.origin === location.origin && event.data?.type === 'JZ_APPEARANCE') apply(event.data.mode);
    });
  }
  document.addEventListener('DOMContentLoaded', () => apply(mode));
  document.addEventListener('click', event => {
    if (event.target.closest?.('[data-theme-switch]')) {
      window.dispatchEvent(new CustomEvent('jz-appearance', {detail: document.documentElement.dataset.skin === 'dark' ? 'light' : 'dark'}));
    }
  });
})();
