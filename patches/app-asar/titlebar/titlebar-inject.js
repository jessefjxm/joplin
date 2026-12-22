/* Joplin local mod: custom window title bar (main window only).
   Paired with app.asar main-window options titleBarStyle:"hidden" +
   titleBarOverlay, and with the Soft Card userchrome #joplin-custom-topbar CSS. */
;(() => {
  'use strict';
  if (window.__joplinCustomTitlebarInstalled) return;
  window.__joplinCustomTitlebarInstalled = true;

  const boot = () => {
    if (!document.body || document.getElementById('joplin-custom-topbar')) return;
    let remote;
    try {
      const req = typeof require === 'function' ? require : window.require;
      remote = req('@electron/remote');
    } catch (e) {
      console.error('[custom-titlebar] @electron/remote unavailable', e);
      return;
    }
    const win = remote.getCurrentWindow();
    const APP_TITLE = 'Joplin云笔记';
    const syncWindowTitle = () => { try { if (document.title !== APP_TITLE) document.title = APP_TITLE; if (win.getTitle() !== APP_TITLE) win.setTitle(APP_TITLE); } catch (e) {} };
    syncWindowTitle();
    try { win.setAutoHideMenuBar(true); win.setMenuBarVisibility(false); } catch (e) {}

    const cleanLabel = (s) => (s || '').replace(/\(&[^)]*\)/g, '').replace(/&/g, '').trim();
    const menuIcons = {
      '文件': 'fa-folder-open',
      '编辑': 'fa-pen',
      '视图': 'fa-eye',
      '跳转': 'fa-compass',
      '笔记本': 'fa-book',
      '笔记': 'fa-sticky-note',
      '工具': 'fa-wrench',
      '帮助': 'fa-question-circle',
    };
    const bar = document.createElement('div');
    bar.id = 'joplin-custom-topbar';
    bar.innerHTML = '<div class="jt-brand"><span class="jt-logo" aria-hidden="true">J</span><span>Joplin云笔记</span></div><nav class="jt-nav" aria-label="应用菜单"></nav><div class="jt-drag"></div>';
    document.body.prepend(bar);

    const nav = bar.querySelector('.jt-nav');
    let menuSignature = '';
    let activeMenuLabel = null;
    let activeMenu = null;
    let menuSession = 0;
    let menuWatcher = null;

    const findMenu = (label) => {
      let menu;
      try { menu = remote.Menu.getApplicationMenu(); } catch (e) { return null; }
      if (!menu) return null;
      return menu.items.find((i) => i.visible !== false && cleanLabel(i.label || '') === label) || null;
    };

    const openMenuFor = (label, btn) => {
      const target = findMenu(label);
      if (!target || !target.submenu) return;
      const session = ++menuSession;
      activeMenuLabel = label;
      activeMenu = target.submenu;
      // Do not call closePopup() on the previous native menu here. On Windows,
      // closing and immediately reopening menus from renderer code can make the
      // stale native menu execute an item (observed: Joplin Quit). Opening the
      // new submenu replaces the old one safely and keeps the app alive.
      const r = btn.getBoundingClientRect();
      target.submenu.popup({
        window: win,
        x: Math.round(r.left),
        y: Math.round(r.bottom),
        callback: () => {
          if (menuSession !== session) return;
          activeMenuLabel = null;
          activeMenu = null;
          if (menuWatcher) { clearInterval(menuWatcher); menuWatcher = null; }
        },
      });
      if (!menuWatcher) {
        menuWatcher = setInterval(() => {
          if (!activeMenuLabel) return;
          let cursor;
          try { cursor = remote.screen.getCursorScreenPoint(); } catch (e) { return; }
          let contentBounds;
          try { contentBounds = win.getContentBounds(); } catch (e) { return; }
          const x = cursor.x - contentBounds.x;
          const y = cursor.y - contentBounds.y;
          let hovered = null;
          for (const b of nav.querySelectorAll('.jt-menu-btn')) {
            const br = b.getBoundingClientRect();
            if (x >= br.left && x <= br.right && y >= br.top && y <= br.bottom) { hovered = b; break; }
          }
          if (!hovered) return;
          const hoveredLabel = hovered.dataset.menuLabel;
          if (!hoveredLabel || hoveredLabel === activeMenuLabel) return;
          openMenuFor(hoveredLabel, hovered);
        }, 70);
      }
    };

    const refreshMenus = () => {
      let menu;
      try { menu = remote.Menu.getApplicationMenu(); } catch (e) { return; }
      if (!menu) return;
      const items = menu.items.filter((i) => i.visible !== false);
      const labels = items.map((i) => cleanLabel(i.label || '')).join('|');
      if (labels === menuSignature) return;
      menuSignature = labels;
      if (activeMenu) { try { activeMenu.closePopup(win); } catch (e) {} activeMenu = null; activeMenuLabel = null; }
      nav.textContent = '';
      items.forEach((item) => {
        if (!item.submenu) return;
        const label = cleanLabel(item.label || '');
        if (!label) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jt-menu-btn';
        btn.dataset.menuLabel = label;
        const icon = document.createElement('i');
        icon.className = 'jt-ico fas ' + (menuIcons[label] || 'fa-circle');
        icon.setAttribute('aria-hidden', 'true');
        btn.appendChild(icon);
        const text = document.createElement('span');
        text.textContent = label;
        btn.appendChild(text);
        btn.setAttribute('aria-label', label + '菜单');
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          openMenuFor(label, btn);
        });
        nav.appendChild(btn);
      });
    };

    refreshMenus();
    let tries = 0;
    const initialRefresh = setInterval(() => {
      refreshMenus();
      if (++tries > 20) clearInterval(initialRefresh);
    }, 250);
    window.addEventListener('focus', refreshMenus);

    bar.addEventListener('dblclick', (ev) => {
      if (ev.target.closest('button')) return;
      if (win.isMaximized()) win.unmaximize(); else win.maximize();
    });

    const toHex = (color) => {
      const m = String(color).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return '#F6F9FE';
      const p = (v) => Number(v).toString(16).padStart(2, '0');
      return '#' + p(m[1]) + p(m[2]) + p(m[3]);
    };
    const syncOverlay = () => {
      try {
        const cs = getComputedStyle(bar);
        win.setTitleBarOverlay({
          color: toHex(cs.backgroundColor),
          symbolColor: toHex(cs.color),
          height: 38,
        });
      } catch (e) {}
    };
    syncOverlay();
    syncWindowTitle();
    setInterval(syncWindowTitle, 1000);
    setTimeout(syncOverlay, 350);
    setTimeout(syncOverlay, 1600);
    setInterval(syncOverlay, 3000);
    window.addEventListener('focus', syncOverlay);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
