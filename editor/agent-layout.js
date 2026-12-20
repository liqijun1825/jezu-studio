export function setupEditorLayout() {
  const editor = document.querySelector('#editorView');
  const workspace = editor.querySelector('.workspace');
  const menu = editor.querySelector('#editorProjectMenu');
  const summary = menu.querySelector('summary');
  const narrow = matchMedia('(max-width: 1023px)');
  const backdrop = editor.querySelector('.editor-panel-backdrop');
  const toggles = {
    resources: editor.querySelector('#resourcesToggle'),
    inspector: editor.querySelector('#inspectorToggle')
  };
  const properties = toggles.inspector;
  const desktopPanels = {resources: true, inspector: true};

  // Keep a single set of controls in tab order at every breakpoint. The
  // embedded workbench already has a host toolbar and uses its compact row.
  if (!document.body.classList.contains('agent-unified')) {
    const view = editor.querySelector('.editor-viewbar');
    const devices = editor.querySelector('.device-switch');
    const modes = editor.querySelector('.editor-modebar');
    const header = editor.querySelector('.topbar');
    const navigation = editor.querySelector('.canvas-nav');
    const stage = workspace.querySelector('.stage-area');
    const compact = matchMedia('(max-width: 759px)');
    const placeControls = () => {
      const focus = devices.contains(document.activeElement) ? document.activeElement : null;
      if (compact.matches) {
        view.insertBefore(devices, modes);
        view.append(navigation);
      } else {
        header.insertBefore(devices, header.querySelector('.toolbar'));
        stage.insertBefore(navigation,stage.querySelector('#selectionTools'));
      }
      focus?.focus({preventScroll:true});
    };
    view.insertBefore(modes,view.querySelector('.editor-view-actions'));
    placeControls();
    compact.addEventListener('change', placeControls);
  }
  let drawer = null;
  let imported = false;
  let browsing = false;

  function syncPanels() {
    for (const [name, toggle] of Object.entries(toggles)) {
      const open = !browsing && (narrow.matches ? drawer === name : desktopPanels[name]);
      workspace.classList.toggle(name + '-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.disabled = browsing;
      editor.querySelector(name === 'resources' ? '#editorResources' : '#editorInspector').inert = !open;
    }
    backdrop.hidden = browsing || !narrow.matches || !drawer;
    workspace.querySelector('.stage-area').inert = !backdrop.hidden;
  }

  function closeDrawer(restoreFocus = true) {
    const toggle = toggles[drawer];
    drawer = null;
    syncPanels();
    if (restoreFocus) toggle?.focus();
  }

  for (const [name, toggle] of Object.entries(toggles)) {
    toggle.addEventListener('click', () => {
      if (narrow.matches) drawer = drawer === name ? null : name;
      else desktopPanels[name] = !desktopPanels[name];
      syncPanels();
      if (drawer === name) editor.querySelector('[data-close-panel="' + name + '"]').focus({preventScroll:true});
      if (name === 'resources' && imported && toggle.getAttribute('aria-expanded') === 'true') {
        editor.querySelector('[data-left-tab="pages"]').click();
      }
    });
  }
  editor.querySelectorAll('[data-close-panel]').forEach(button => {
    button.addEventListener('click', () => closeDrawer());
  });
  backdrop.addEventListener('click', () => closeDrawer());
  narrow.addEventListener('change', () => closeDrawer(false));

  menu.addEventListener('click', event => {
    if (event.target.closest('.project-menu-actions button')) menu.open = false;
  });
  document.addEventListener('pointerdown', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || document.querySelector('dialog[open]')) return;
    if (event.defaultPrevented || (event.target.matches?.('#blockSearch,#layerSearch') && event.target.value)) return;
    if (menu.open || drawer) event.preventDefault();
    if (menu.open) {
      menu.open = false;
      summary.focus();
    } else if (drawer) closeDrawer();
  });

  syncPanels();
  return {
    finishInsertion() {
      if (drawer === 'resources') closeDrawer();
    },
    setMode(mode) {
      browsing = mode === 'browse';
      if (browsing) drawer = null;
      syncPanels();
    },
    showPage(page) {
      const nextImported = Boolean(page.imported);
      if (nextImported !== imported) {
        imported = nextImported;
        desktopPanels.resources = !imported;
        editor.querySelector(imported ? '[data-left-tab="pages"]' : '[data-left-tab="blocks"]').click();
        closeDrawer(false);
      }
      toggles.resources.querySelector('.toggle-label').textContent = imported ? '页面' : '素材';
      editor.querySelector('#editorPageName').textContent = page.name;
    },
    showSelection(node) {
      properties.classList.toggle('has-selection', Boolean(node));
    },
    closeMenu() {
      menu.open = false;
    }
  };
}
