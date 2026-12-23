// Only fixed UI icon names belong here; project content is never used as SVG.
export const icon = (name, size = 17) => `<svg class="ui-icon" aria-hidden="true" focusable="false" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="controls.svg?v=4f0a2e04#${name}"></use></svg>`;

const materialIcons = {
  heading: 'Type', text: 'Text', button: 'MousePointerClick', image: 'Image', card: 'Square',
  divider: 'Minus', badge: 'Tag', icon: 'Star', quote: 'Quote', input: 'TextCursorInput',
  link: 'Link', stats: 'ChartColumn', columns: 'Columns2', container: 'SquareDashed', grid: 'LayoutGrid',
  navbar: 'PanelTop', footer: 'PanelBottom', spacer: 'UnfoldVertical', breadcrumbs: 'ChevronRight',
  checklist: 'ListChecks', sectiontitle: 'Heading', articlecard: 'FileText', downloadcard: 'FileDown',
  schedule: 'Clock', comparison: 'Columns3', resources: 'Link2', splitintro: 'PanelsTopLeft',
  metricgrid: 'Grid2X2', profile: 'UserRound', announcement: 'Megaphone', list: 'List', steps: 'ListOrdered',
  notice: 'Info', table: 'Table', progress: 'ChartColumn', details: 'ChevronDown', code: 'SquareCode',
  textarea: 'AlignLeft', select: 'ChevronDown', checkbox: 'SquareCheck', email: 'Mail', date: 'CalendarDays',
  row: 'Columns2', stack: 'Rows2', fourgrid: 'Columns4', timeline: 'History', testimonial: 'MessageSquareText',
  partners: 'Users', gallery: 'Images', cta: 'Zap', tags: 'Tag', contactcard: 'Mail'
};

export function loadStudioIcons() {
  document.querySelectorAll('[data-icon]').forEach(el => {el.innerHTML = icon(el.dataset.icon);});
  document.querySelectorAll('.block-card').forEach(button => {
    button.querySelector('b').innerHTML = icon(materialIcons[button.dataset.type] || 'Box', 20);
  });
  document.querySelectorAll('.template-card').forEach(button => {
    const thumb = button.querySelector('.thumb');
    thumb.className = 'edition-cover';
    thumb.dataset.cover = button.dataset.template;
    thumb.setAttribute('aria-hidden', 'true');
  });
  const controls = {
    '#undoBtn': 'Undo2', '#redoBtn': 'Redo2', '#zoomOutBtn': 'Minus', '#zoomInBtn': 'Plus',
    '#editorProjectMenu summary': 'Ellipsis', '#scrollTopBtn': 'ArrowUp', '#scrollBottomBtn': 'ArrowDown',
    '#deleteBtn': 'Trash2', '#moveHandle': 'Move', '.search-wrap span': 'Search', '.ai-title .spark': 'Sparkles', '#editModeBtn span': 'MousePointer2',
    '#browseModeBtn span': 'MousePointerClick'
  };
  for (const [selector, name] of Object.entries(controls)) {
    const el = document.querySelector(selector);
    if (el) el.innerHTML = icon(name, 15);
  }
  document.querySelectorAll('.dialog-close.floating,.editor-panel-close').forEach(el => {el.innerHTML = icon('X');});
  document.querySelectorAll('.dashboard-actions button.ghost-btn, #previewBtn, #exportBtn').forEach(btn => {
    const label = btn.textContent.trim();
    const names = {'备份全部':'Download', '恢复备份':'RefreshCw', '导入 HTML':'Upload', '预览':'Eye', '导出':'Download'};
    if (!names[label]) return;
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.innerHTML = icon(names[label], 16) + '<span>' + label + '</span>';
  });
}
