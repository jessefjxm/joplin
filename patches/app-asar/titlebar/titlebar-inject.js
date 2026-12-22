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
    const menuCss = `
      #jt-menu-layer {
        position: fixed;
        inset: 0;
        z-index: 10050;
        pointer-events: none;
        font-family: var(--mc-font, "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif);
        font-size: 13px;
      }
      #jt-menu-layer .jt-menu-panel {
        position: absolute;
        pointer-events: auto;
        box-sizing: border-box;
        min-width: 208px;
        max-width: min(460px, calc(100vw - 16px));
        max-height: calc(100vh - 54px);
        overflow-y: auto;
        overflow-x: hidden;
        padding: 5px;
        border: 1px solid var(--mc-border, #dfe4ec);
        border-radius: 10px;
        background: var(--mc-surface, #ffffff);
        color: var(--mc-text, #1d2433);
        box-shadow: 0 12px 32px rgba(16, 24, 40, 0.18), 0 2px 6px rgba(16, 24, 40, 0.08);
        scrollbar-width: thin;
        scrollbar-color: rgba(128, 128, 128, 0.35) transparent;
        user-select: none;
      }
      #jt-menu-layer .jt-menu-panel::-webkit-scrollbar {
        width: 8px;
      }
      #jt-menu-layer .jt-menu-panel::-webkit-scrollbar-thumb {
        background: rgba(128, 128, 128, 0.35);
        border-radius: 6px;
      }
      #jt-menu-layer .jt-menu-item {
        display: flex;
        align-items: center;
        width: 100%;
        gap: 8px;
        min-height: 30px;
        padding: 5px 9px;
        box-sizing: border-box;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: inherit;
        font: inherit;
        line-height: 18px;
        text-align: left;
        white-space: nowrap;
        cursor: default;
      }
      #jt-menu-layer .jt-menu-item:hover:not(:disabled),
      #jt-menu-layer .jt-menu-item.jt-open {
        background: var(--mc-accent-soft, #eaf2ff);
        color: var(--mc-accent-strong, #1765d8);
      }
      #jt-menu-layer .jt-menu-item:focus-visible {
        outline: 2px solid var(--mc-accent, #1d7afc);
        outline-offset: -2px;
      }
      #jt-menu-layer .jt-menu-item:disabled {
        opacity: 0.45;
      }
      #jt-menu-layer .jt-menu-check {
        flex: 0 0 16px;
        width: 16px;
        text-align: center;
        font-size: 12px;
      }
      #jt-menu-layer .jt-menu-label {
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #jt-menu-layer .jt-menu-accel {
        flex: 0 0 auto;
        margin-left: 16px;
        color: var(--mc-text-subtle, #8a95a6);
        font-size: 11.5px;
      }
      #jt-menu-layer .jt-menu-arrow {
        flex: 0 0 auto;
        margin-left: 4px;
        color: var(--mc-text-subtle, #8a95a6);
        font-size: 14px;
        line-height: 1;
      }
      #jt-menu-layer .jt-menu-sep {
        height: 1px;
        margin: 4px 7px;
        background: var(--mc-border, #e4e9f1);
      }
      #joplin-custom-topbar .jt-menu-btn.jt-open {
        background: var(--mc-topbar-active, rgba(29, 122, 252, 0.14));
      }
    `;

    const ensureMenuCss = () => {
      if (document.getElementById('jt-menu-styles')) return;
      const style = document.createElement('style');
      style.id = 'jt-menu-styles';
      style.textContent = menuCss;
      document.head.appendChild(style);
    };

    const bar = document.createElement('div');
    bar.id = 'joplin-custom-topbar';
    bar.innerHTML = '<div class="jt-brand"><span class="jt-logo" aria-hidden="true">J</span><span>Joplin云笔记</span></div><nav class="jt-nav" aria-label="应用菜单"></nav><div class="jt-drag"></div>';
    document.body.prepend(bar);

    const nav = bar.querySelector('.jt-nav');
    let menuSignature = '';
    let menuLayer = null;
    let openMenuLabel = null;
    let openPanels = [];
    let openTopTarget = null;

    const findMenu = (label) => {
      let menu;
      try { menu = remote.Menu.getApplicationMenu(); } catch (e) { return null; }
      if (!menu) return null;
      return menu.items.find((i) => i.visible !== false && cleanLabel(i.label || '') === label) || null;
    };

    const ensureMenuLayer = () => {
      if (menuLayer && document.body.contains(menuLayer)) return menuLayer;
      menuLayer = document.createElement('div');
      menuLayer.id = 'jt-menu-layer';
      document.body.appendChild(menuLayer);
      return menuLayer;
    };

    const removePanelsAbove = (level) => {
      for (const panel of [...openPanels]) {
        if (Number(panel.dataset.jtLevel || '0') > level) {
          if (panel._jtParentItem) panel._jtParentItem.classList.remove('jt-open');
          panel.remove();
          openPanels = openPanels.filter(p => p !== panel);
        }
      }
    };

    const closeMenus = () => {
      if (menuLayer) menuLayer.textContent = '';
      openPanels = [];
      openMenuLabel = null;
      openTopTarget = null;
      for (const b of nav.querySelectorAll('.jt-menu-btn')) {
        b.classList.remove('jt-open');
        b.setAttribute('aria-expanded', 'false');
      }
    };

    const formatAccel = (item) => {
      const a = item && item.accelerator ? String(item.accelerator) : '';
      return a.replace(/CommandOrControl|CmdOrCtrl/g, 'Ctrl');
    };

    const invokeMenuItem = (item) => {
      if (!item || item.enabled === false) return;
      const role = item.role ? String(item.role).toLowerCase() : '';
      try {
        if (role === 'copy') win.webContents.copy();
        else if (role === 'cut') win.webContents.cut();
        else if (role === 'paste') win.webContents.paste();
        else if (role === 'selectall') win.webContents.selectAll();
        else if (role === 'togglefullscreen') win.setFullScreen(!win.isFullScreen());
        else if (role === 'help') {}
        else if (typeof item.click === 'function') item.click();
      } catch (e) {
        console.error('[custom-titlebar] menu action failed', e);
      }
    };

    const positionRootPanel = (panel, btn) => {
      const br = btn.getBoundingClientRect();
      panel.style.visibility = 'hidden';
      panel.style.left = '0px';
      panel.style.top = '0px';
      const pr = panel.getBoundingClientRect();
      let left = Math.round(br.left);
      let top = Math.round(br.bottom + 4);
      if (left + pr.width > window.innerWidth - 8) left = Math.max(8, Math.round(window.innerWidth - pr.width - 8));
      if (top + pr.height > window.innerHeight - 8) top = Math.max(8, Math.round(window.innerHeight - pr.height - 8));
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
      panel.style.visibility = 'visible';
    };

    const positionSubPanel = (panel, itemEl) => {
      const ir = itemEl.getBoundingClientRect();
      panel.style.visibility = 'hidden';
      panel.style.left = '0px';
      panel.style.top = '0px';
      const pr = panel.getBoundingClientRect();
      let left = Math.round(ir.right - 2);
      if (left + pr.width > window.innerWidth - 8) left = Math.round(ir.left - pr.width + 2);
      left = Math.max(8, Math.min(left, Math.max(8, window.innerWidth - pr.width - 8)));
      let top = Math.round(ir.top);
      if (top + pr.height > window.innerHeight - 8) top = Math.max(8, Math.round(window.innerHeight - pr.height - 8));
      top = Math.max(8, top);
      panel.style.left = left + 'px';
      panel.style.top = top + 'px';
      panel.style.visibility = 'visible';
    };

    const openSubmenu = (parentPanel, itemEl, item, level) => {
      removePanelsAbove(level - 1);
      const layer = ensureMenuLayer();
      const panel = buildMenuPanel(item.submenu, level);
      panel.dataset.jtLevel = String(level);
      panel._jtParentItem = itemEl;
      layer.appendChild(panel);
      openPanels.push(panel);
      positionSubPanel(panel, itemEl);
      itemEl.classList.add('jt-open');
      return panel;
    };

    const buildMenuPanel = (submenu, level) => {
      const panel = document.createElement('div');
      panel.className = 'jt-menu-panel';
      panel.setAttribute('role', 'menu');
      panel.dataset.jtLevel = String(level);
      const items = (submenu && submenu.items) ? submenu.items : [];
      for (const item of items) {
        if (!item || item.visible === false) continue;
        if (item.type === 'separator') {
          const sep = document.createElement('div');
          sep.className = 'jt-menu-sep';
          sep.setAttribute('role', 'separator');
          panel.appendChild(sep);
          continue;
        }
        const label = cleanLabel(item.label || '');
        if (!label && !item.submenu) continue;
        const itemEl = document.createElement('button');
        itemEl.type = 'button';
        itemEl.className = 'jt-menu-item';
        const isCheck = item.type === 'checkbox' || item.type === 'radio';
        if (isCheck) itemEl.setAttribute('role', item.type === 'radio' ? 'menuitemradio' : 'menuitemcheckbox');
        else itemEl.setAttribute('role', 'menuitem');
        if (item.enabled === false) {
          itemEl.disabled = true;
          itemEl.setAttribute('aria-disabled', 'true');
        }
        if (isCheck) {
          itemEl.setAttribute('aria-checked', item.checked ? 'true' : 'false');
          const check = document.createElement('span');
          check.className = 'jt-menu-check';
          check.setAttribute('aria-hidden', 'true');
          check.textContent = item.checked ? (item.type === 'radio' ? '●' : '✓') : '';
          itemEl.appendChild(check);
        }
        const labelEl = document.createElement('span');
        labelEl.className = 'jt-menu-label';
        labelEl.textContent = label;
        itemEl.appendChild(labelEl);
        const accel = formatAccel(item);
        if (accel) {
          const accelEl = document.createElement('span');
          accelEl.className = 'jt-menu-accel';
          accelEl.textContent = accel;
          itemEl.appendChild(accelEl);
        }
        if (item.submenu) {
          const arrow = document.createElement('span');
          arrow.className = 'jt-menu-arrow';
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '›';
          itemEl.appendChild(arrow);
        }
        itemEl.addEventListener('mousedown', (ev) => ev.preventDefault());
        itemEl.addEventListener('mouseenter', () => {
          removePanelsAbove(level);
          if (item.submenu && item.enabled !== false) openSubmenu(panel, itemEl, item, level + 1);
        });
        itemEl.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (item.enabled === false) return;
          if (item.submenu) {
            removePanelsAbove(level);
            openSubmenu(panel, itemEl, item, level + 1);
            return;
          }
          closeMenus();
          invokeMenuItem(item);
        });
        panel.appendChild(itemEl);
      }
      return panel;
    };

    const openMenuFor = (label, btn) => {
      if (openMenuLabel === label) {
        closeMenus();
        return;
      }
      const target = findMenu(label);
      if (!target || !target.submenu) return;
      ensureMenuCss();
      closeMenus();
      const layer = ensureMenuLayer();
      openMenuLabel = label;
      openTopTarget = target;
      btn.classList.add('jt-open');
      btn.setAttribute('aria-expanded', 'true');
      const panel = buildMenuPanel(target.submenu, 0);
      layer.appendChild(panel);
      openPanels = [panel];
      positionRootPanel(panel, btn);
    };

    document.addEventListener('mousedown', (ev) => {
      if (!openMenuLabel) return;
      const t = ev.target;
      if (t && t.closest && (t.closest('#jt-menu-layer') || t.closest('#joplin-custom-topbar .jt-menu-btn'))) return;
      closeMenus();
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && openMenuLabel) {
        ev.preventDefault();
        closeMenus();
      }
    }, true);
    window.addEventListener('blur', closeMenus);
    window.addEventListener('resize', closeMenus);

    const refreshMenus = () => {
      let menu;
      try { menu = remote.Menu.getApplicationMenu(); } catch (e) { return; }
      if (!menu) return;
      const items = menu.items.filter((i) => i.visible !== false);
      const labels = items.map((i) => cleanLabel(i.label || '')).join('|');
      if (labels === menuSignature) return;
      menuSignature = labels;
      closeMenus();
      nav.textContent = '';
      items.forEach((item) => {
        if (!item.submenu) return;
        const label = cleanLabel(item.label || '');
        if (!label) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'jt-menu-btn';
        btn.dataset.menuLabel = label;
        btn.setAttribute('aria-expanded', 'false');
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
        btn.addEventListener('mouseenter', () => {
          if (openMenuLabel && openMenuLabel !== label) openMenuFor(label, btn);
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
