// 人物相册 panel content script (runs in the hidden plugin webview).
// It injects a 「人物」 section into Joplin's far-left sidebar and, when a person is
// selected there, opens a Shadow-DOM page over the note list + editor area
// (photo wall by default, switchable to timeline). No Joplin resource is copied.
(function () {
	'use strict';
	if (window.__joplinPeopleLoaded) return;
	window.__joplinPeopleLoaded = true;

	const scriptEl = document.getElementById('people-data');
	if (!scriptEl) return;
	let DATA;
	try { DATA = JSON.parse(scriptEl.textContent); } catch (e) { return; }
	const PEOPLE = DATA.people || [];
	const ENTRIES = DATA.entries || [];
	if (!PEOPLE.length) return;

	const hostWin = window.parent;
	const hostDoc = hostWin.document;
	const BASE_CSS = (function() {
		const sts = Array.from(document.querySelectorAll('style'));
		const own = sts.find(s => s.textContent.includes('.pp-head'));
		return own ? own.textContent : '';
	})();
	const byId = {};
	PEOPLE.forEach(p => { byId[p.id] = p; });

	const state = {
		sel: PEOPLE[0].id,
		view: 'wall',          // B Picasa wall = default
		year: 'all',
		tlPhoto: false,
		modalKey: null,
		pageOpen: false,
		sidebarCollapsed: false,
		notebookCollapsed: false,
		names: {},
		pending: {},
		descs: {},
		folders: Array.isArray(DATA.folders) ? DATA.folders.map(f => ({ ...f })) : [],
		tags: Array.isArray(DATA.tags) ? DATA.tags : [],
		tagsExpanded: false,
		hiddenExpanded: false,
		menuFor: null,
		folderMenuFor: null,
		confirmFolderDelete: null,
		input: null,             // { kind: 'addFolder'|'renameFolder', assignTo?, folderId?, value, error }
		collapsedFolders: {},
	};
	PEOPLE.forEach(p => {
		p.folder = p.folder || ''; p.hidden = !!p.hidden;
		state.names[p.id] = p.name || ('人物 ' + p.id); state.pending[p.id] = !!p.pending; state.descs[p.id] = p.description || '';
	});
	try {
		const saved = localStorage.getItem('joplinPeopleSelected');
		if (saved && byId[saved]) state.sel = saved;
		state.sidebarCollapsed = localStorage.getItem('joplinPeopleSidebarCollapsed') === '1';
		state.notebookCollapsed = localStorage.getItem('joplinPeopleNotebookCollapsed') === '1';
		state.tagsExpanded = localStorage.getItem('joplinPeopleTagsExpanded') === '1';
		state.hiddenExpanded = localStorage.getItem('joplinPeopleHiddenExpanded') === '1';
		const cf = JSON.parse(localStorage.getItem('joplinPeopleCollapsedFolders') || '{}');
		if (cf && typeof cf === 'object') state.collapsedFolders = cf;
	} catch (e) {}

	const PAGE_EXTRA = `
#app { height: 100% !important; width: 100%; }
.pp-head { padding: 11px 18px; }
.pp-body { display: block !important; overflow-y: auto !important; }
.pp-main { overflow: visible !important; padding: 16px 24px 40px; }
.pp-wall { columns: 238px; column-gap: 14px; }
.pp-card { margin-bottom: 14px; }
.pp-avatar { width: 64px; height: 64px; flex-basis: 64px; }
.pp-name-input { font-size: 21px; width: 280px; }
.pp-desc-input { min-height: 54px; }
.pp-modal-photo img { max-height: 70vh; }
.pp-head .pp-back { margin-left: 2px; }
`;

	const ICON_TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.3"/></svg>';
	const ICON_PEOPLE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.1 3.6-7 8-7s8 2.9 8 7z"/></svg>';
	const ICON_FOLDER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
	const ICON_NOTEBOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3H19v17H7.5A1.5 1.5 0 0 0 6 21.5z"/><path d="M6 18.5A1.5 1.5 0 0 1 7.5 17H19"/></svg>';
	const ICON_COLLAPSEALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 11.5L12 15l3.5-3.5"/></svg>';

	const SIDEBAR_CSS = `
:host { all: initial; display: block; width: 100%; font-family: Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
.jps { display: block; width: 100%; box-sizing: border-box; padding: 2px 0 4px; max-height: 72vh; overflow-y: auto; background: var(--mc-surface-muted, #f3f6fb); border-top: 1px solid color-mix(in srgb, var(--mc-border, #dfe5ef) 72%, transparent); box-shadow: 0 -8px 16px -14px rgba(15,23,42,.28); }
.jps *, .jps *::before, .jps *::after { box-sizing: border-box; }
.jps-header { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; margin: 1px 0; padding: 0 10px 0 12px; border: none; background: transparent; color: var(--mc-text-subtle, #667085); font: 13px Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; text-align: left; cursor: pointer; user-select: none; border-radius: var(--mc-radius-sm, 8px); outline: none; }
.jps-header:hover { background: var(--mc-surface-hover, #eef2f8); color: var(--mc-text, #344054); }
.jps-header:focus, .jps-header:focus-visible { background: var(--mc-accent-soft, #e8f0ff); outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; border-radius: var(--mc-radius-sm, 8px); color: var(--mc-text, #1c2430); }
.jps-header.active { background: var(--mc-accent-soft, #e8f0ff); outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; border-radius: var(--mc-radius-sm, 8px); color: var(--mc-accent-strong, #1849a9); }
.jps-headrow { display: flex; align-items: center; gap: 1px; padding-right: 8px; }
.jps-headrow .jps-header { flex: 1 1 auto; width: auto; }
.jps-ic { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; flex: 0 0 16px; color: currentColor; }
.jps-ic svg { width: 16px; height: 16px; display: block; }
.jps-title { flex: 1 1 auto; }
.jps-count { font-size: 10px; opacity: .7; margin-right: 2px; }
.jps-chev { font-size: 10px; opacity: .8; width: 10px; text-align: center; }
.jps-add { flex: 0 0 24px; width: 24px; height: 24px; border: none; background: transparent; color: var(--mc-text-subtle, #8a95a6); border-radius: 6px; font-size: 17px; line-height: 1; cursor: pointer; padding: 0; }
.jps-add:hover { background: var(--mc-surface-hover, #e8edf5); color: var(--mc-text, #344054); }
.jps-add:focus, .jps-add:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; }
.jps-list { display: flex; flex-direction: column; gap: 1px; padding: 1px 7px 4px 11px; }
.jps-row-wrap { position: relative; }
.jps-row { display: flex; align-items: center; gap: 7px; padding: 3px 3px 3px 7px; border-radius: var(--mc-radius-sm, 7px); cursor: pointer; color: var(--mc-text, #344054); user-select: none; outline: none; }
.jps-row:hover { background: var(--mc-surface-hover, #eef2f8); }
.jps-row:focus, .jps-row:focus-visible { background: var(--mc-accent-soft, #e8f0ff); outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; border-radius: var(--mc-radius-sm, 7px); }
.jps-row.active { background: var(--mc-accent-soft, #e8f0ff); color: var(--mc-accent-strong, #1849a9); }
.jps-row.active .jps-name { font-weight: 600; }
.jps-row img { width: 24px; height: 24px; border-radius: 7px; object-fit: cover; flex: 0 0 24px; background: #e5e7eb; }
.jps-name { font-size: 12.5px; flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jps-name small { font-size: 9.5px; color: #b45309; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 999px; padding: 0 4px; margin-left: 3px; font-weight: 400; }
.jps-num { font-size: 10.5px; color: var(--mc-text-subtle, #98a2b3); flex: 0 0 auto; }
.jps-more { flex: 0 0 20px; width: 20px; height: 20px; padding: 0; border: none; background: transparent; color: #98a2b3; border-radius: 5px; font-size: 14px; line-height: 1; cursor: pointer; opacity: .55; }
.jps-row:hover .jps-more, .jps-more:focus, .jps-more.on { opacity: 1; }
.jps-more:hover { background: #e5eaf2; color: #475467; }
.jps-more:focus, .jps-more:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: 0; }
.jps-menu { display: flex; flex-direction: column; gap: 2px; margin: 2px 3px 5px 10px; padding: 6px; background: #fff; border: 1px solid var(--mc-border, #e3e7ee); border-radius: 8px; box-shadow: 0 4px 14px rgba(15,23,42,.08); }
.jps-menu-label { font-size: 10.5px; color: #667085; padding: 0 2px 1px; }
.jps-menu-opts { display: flex; flex-wrap: wrap; gap: 3px; margin-bottom: 2px; }
.jps-opt { border: 1px solid #e3e7ee; background: #f8fafc; border-radius: 999px; padding: 2px 8px; font-size: 11px; color: #475467; cursor: pointer; }
.jps-opt.on { background: #e8f0ff; border-color: #bfd4ff; color: #1d4ed8; font-weight: 600; }
.jps-opt:focus, .jps-opt:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.jps-menu-action { border: none; background: transparent; text-align: left; padding: 4px 5px; border-radius: 5px; font-size: 11.5px; color: #344054; cursor: pointer; }
.jps-menu-action:hover { background: #f2f5fa; }
.jps-menu-action.danger { color: #b42318; }
.jps-menu-action.muted { color: #667085; }
.jps-menu-action:focus, .jps-menu-action:focus-visible { outline: 2px solid #2563eb; outline-offset: -1px; }
.jps-folder { margin: 1px 0 2px; }
.jps-folder-head { display: flex; align-items: center; gap: 1px; padding: 0 8px 0 10px; }
.jps-folder-toggle { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 5px; height: 26px; padding: 0 4px; border: none; background: transparent; color: var(--mc-text, #475467); font-size: 12px; text-align: left; border-radius: 6px; cursor: pointer; outline: none; }
.jps-folder-toggle:hover { background: var(--mc-surface-hover, #eef2f8); }
.jps-folder-toggle:focus, .jps-folder-toggle:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; }
.jps-folder-toggle svg { width: 14px; height: 14px; flex: 0 0 14px; opacity: .8; }
.jps-chev2 { width: 9px; font-size: 9px; opacity: .7; flex: 0 0 9px; }
.jps-folder-name { flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jps-folder .jps-list { padding: 0 7px 3px 25px; }
.jps-empty-folder { font-size: 11px; color: #98a2b3; padding: 3px 6px 5px; }
.jps-inputbox { margin: 3px 8px 6px; padding: 6px; background: #fff; border: 1px solid var(--mc-border, #e3e7ee); border-radius: 8px; display: flex; flex-direction: column; gap: 4px; }
.jps-input { width: 100%; border: 1px solid #d0d5dd; border-radius: 6px; padding: 4px 6px; font-size: 12px; outline: none; color: #1c2430; background: #fff; }
.jps-input:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,.12); }
.jps-input-actions { display: flex; gap: 4px; justify-content: flex-end; }
.jps-mini { border: 1px solid #e3e7ee; background: #fff; border-radius: 6px; padding: 2px 8px; font-size: 11px; color: #344054; cursor: pointer; }
.jps-mini.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.jps-error { font-size: 10.5px; color: #b42318; }
.jps-tag-row { display: flex; align-items: center; gap: 6px; width: 100%; border: none; background: transparent; text-align: left; padding: 4px 8px; border-radius: 6px; font-size: 12px; color: var(--mc-text, #475467); cursor: pointer; outline: none; }
.jps-tag-row:hover { background: var(--mc-surface-hover, #eef2f8); }
.jps-tag-row:focus, .jps-tag-row:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; background: var(--mc-accent-soft, #e8f0ff); }
.jps-tag-row svg { width: 13px; height: 13px; flex: 0 0 13px; opacity: .7; }
.jps-tag-row span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jps-hidden { margin-top: 3px; border-top: 1px dashed color-mix(in srgb, var(--mc-border, #dfe5ee) 80%, transparent); padding-top: 2px; }
.jps-hidden-toggle { display: flex; align-items: center; gap: 5px; width: 100%; height: 26px; border: none; background: transparent; color: var(--mc-text-subtle, #667085); font-size: 11.5px; text-align: left; padding: 0 12px 0 14px; border-radius: 6px; cursor: pointer; outline: none; }
.jps-hidden-toggle:hover { background: var(--mc-surface-hover, #eef2f8); }
.jps-hidden-toggle:focus, .jps-hidden-toggle:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; }
.jps-hidden-toggle .jps-num { margin-left: auto; }
.jps-hidden-row { cursor: default; opacity: .85; }
.jps-hidden-row:hover { background: transparent; }
.jps-restore { flex: 0 0 auto; border: 1px solid #bfd4ff; background: #f4f8ff; color: #1d4ed8; border-radius: 999px; padding: 1px 7px; font-size: 10.5px; cursor: pointer; }
.jps-restore:hover { background: #e8f0ff; }
.jps-restore:focus, .jps-restore:focus-visible { outline: 2px solid var(--mc-accent, #2563eb); outline-offset: 1px; }
`;

	let pageHost = null, pageRoot = null, pageApp = null;
	let sidebarHost = null, sidebarRoot = null;
	let notebookHost = null, notebookRoot = null;
	let tagCollapseAttempted = false;

	function esc(s) {
		return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
	}
	function post(message) {
		try {
			if (window.webviewApi && typeof window.webviewApi.postMessage === 'function') return Promise.resolve(window.webviewApi.postMessage(message));
		} catch (e) {}
		return Promise.resolve(null);
	}
	function entryKey(e) { return e.person + ':' + e.index; }
	function entryByKey(key) { return ENTRIES.find(e => entryKey(e) === key); }
	function entriesFor(person, year) {
		return ENTRIES.filter(e => e.person === person && (year === 'all' || e.year === year))
			.slice().sort((a, b) => (b.year.localeCompare(a.year)) || (a.index - b.index));
	}
	function yearsFor(person) {
		return Array.from(new Set(ENTRIES.filter(e => e.person === person).map(e => String(e.year)))).sort();
	}
	function photoHTML(e) {
		return '<div class="pp-photo"><img src="' + e.thumb + '" alt=""><div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div><span class="pp-idx">第 ' + e.index + ' 张</span></div>';
	}
	function showToast(msg) {
		const t = pageApp && pageApp.querySelector('#ppToast');
		if (!t) return;
		t.textContent = msg;
		t.classList.add('show');
		clearTimeout(showToast._t);
		showToast._t = setTimeout(() => t.classList.remove('show'), 2000);
	}

	// ---------- page (shadow DOM overlay) ----------
	function ensurePageHost() {
		if (pageHost && pageHost.isConnected && pageApp) return;
		pageHost = hostDoc.createElement('div');
		pageHost.id = 'joplin-people-page-host';
		pageHost.style.cssText = 'position:fixed;z-index:120;display:none;background:#f3f5f9;box-shadow:-6px 0 22px rgba(15,23,42,.08);';
		hostDoc.body.appendChild(pageHost);
		pageRoot = pageHost.attachShadow({ mode: 'open' });
		pageRoot.innerHTML = '<style>' + BASE_CSS + '\n' + PAGE_EXTRA + '</style><div id="app"></div>';
		pageApp = pageRoot.querySelector('#app');
		pageApp.addEventListener('click', onPageClick);
		pageApp.addEventListener('input', onPageInput);
		pageApp.addEventListener('change', onPageChange);
		if (!ensurePageHost._resizeBound) {
			ensurePageHost._resizeBound = true;
			hostWin.addEventListener('resize', function() { if (state.pageOpen) positionPage(); });
		}
	}
	function positionPage() {
		if (!pageHost) return;
		const sb = hostDoc.querySelector('.resizableLayoutItem.rli-sideBar') || hostDoc.querySelector('.rli-sideBar');
		let left = 249, top = 38;
		if (sb) {
			const r = sb.getBoundingClientRect();
			left = Math.round(r.right); top = Math.round(r.top);
		}
		const vw = hostDoc.documentElement.clientWidth || hostWin.innerWidth;
		const vh = hostDoc.documentElement.clientHeight || hostWin.innerHeight;
		pageHost.style.left = left + 'px';
		pageHost.style.top = top + 'px';
		pageHost.style.width = Math.max(320, vw - left) + 'px';
		pageHost.style.height = Math.max(200, vh - top) + 'px';
	}
	function openPage(pid) {
		if (pid && byId[pid]) {
			state.sel = pid; state.year = 'all'; state.modalKey = null;
			try { localStorage.setItem('joplinPeopleSelected', state.sel); } catch (e) {}
		}
		if (!byId[state.sel] || byId[state.sel].hidden) {
			const first = PEOPLE.find(p => !p.hidden);
			if (first) state.sel = first.id;
		}
		ensurePageHost();
		state.pageOpen = true;
		positionPage();
		pageHost.style.display = 'block';
		render();
		renderSidebar();
	}
	function closePage() {
		state.pageOpen = false; state.modalKey = null;
		if (pageHost) pageHost.style.display = 'none';
		renderSidebar();
	}

	function headerHTML(p) {
		const years = yearsFor(p.id);
		const totalShown = entriesFor(p.id, 'all').length;
		return '<div class="pp-person-head">'
			+ '<img class="pp-avatar" src="' + p.cover + '" alt="">'
			+ '<div class="pp-info"><div class="pp-name-row">'
			+ '<input class="pp-name-input" data-name="' + p.id + '" value="' + esc(state.names[p.id]) + '" placeholder="给 ' + esc(p.name) + '起个名字" title="直接改名">'
			+ (state.pending[p.id] ? '<span class="pp-badge-pending">待命名</span>' : '')
			+ '<span class="pp-save-state" id="ppSaveState"></span></div>'
			+ '<div class="pp-stats">' + p.count + ' 张照片 · ' + p.diaryCount + ' 篇日记 · ' + years.join(' / ') + ' · 列表显示 ' + totalShown + ' 张</div>'
			+ '<label class="pp-desc-label">我对 TA 的描述 <span style="font-weight:400;color:#98a2b3">（只存一份；边打边自动保存）</span></label>'
			+ '<textarea class="pp-desc-input" data-desc="' + p.id + '" rows="2" placeholder="写你对此人的描述、关系、备注……">' + esc(state.descs[p.id] || '') + '</textarea>'
			+ '</div></div>';
	}
	function toolbarHTML(p) {
		const years = yearsFor(p.id);
		let html = '<div class="pp-toolbar"><button class="pp-chip ' + (state.year === 'all' ? 'on' : '') + '" data-year="all">全部</button>';
		years.forEach(y => { html += '<button class="pp-chip ' + (state.year === y ? 'on' : '') + '" data-year="' + y + '">' + y + '</button>'; });
		if (state.view === 'timeline') {
			html += '<button class="pp-chip ' + (state.tlPhoto ? 'on' : '') + '" data-tl-toggle title="切换：只看目标脸 / 原图+框">' + (state.tlPhoto ? '原图 + 框' : '只看目标脸') + '</button>';
		}
		html += '<span class="pp-hint">' + (state.view === 'wall' ? '悬停看日记摘录 · 点击放大' : '点一行放大看原图') + '</span></div>';
		return html;
	}
	function wallHTML(p) {
		const list = entriesFor(p.id, state.year);
		if (!list.length) return '<div class="pp-empty">这一年没有照片</div>';
		return '<div class="pp-wall">' + list.map(e =>
			'<div class="pp-card" data-entry="' + entryKey(e) + '">' + photoHTML(e)
			+ '<div class="pp-cap"><span>' + esc(e.date) + '</span><span>第 ' + e.index + ' 张</span></div>'
			+ '<div class="pp-hover"><b>' + esc(e.noteTitle) + '</b><p>' + esc(e.excerpt) + '</p></div></div>'
		).join('') + '</div>';
	}
	function timelineHTML(p) {
		const list = entriesFor(p.id, state.year);
		if (!list.length) return '<div class="pp-empty">这一年没有照片</div>';
		const groups = {};
		list.forEach(e => { (groups[e.year] = groups[e.year] || []).push(e); });
		let html = '';
		Object.keys(groups).sort((a, b) => b.localeCompare(a)).forEach(y => {
			html += '<div class="pp-year">' + y + ' 年 <span>' + groups[y].length + ' 张</span></div>';
			groups[y].forEach(e => {
				html += '<div class="pp-tl" data-entry="' + entryKey(e) + '">'
					+ '<div class="pp-tl-thumb">' + (state.tlPhoto ? photoHTML(e) : '<img class="pp-crop" src="' + e.crop + '" alt="">') + '</div>'
					+ '<div class="pp-tl-main"><div class="pp-tl-top"><span class="pp-idx2">第 ' + e.index + ' 张</span><span>' + esc(e.date) + '</span></div>'
					+ '<div class="pp-tl-title">' + esc(e.noteTitle) + '</div>'
					+ '<p class="pp-excerpt">' + esc(e.excerpt) + '</p>'
					+ '<button class="pp-link" data-entry="' + entryKey(e) + '">看原图 / 日记上下文 →</button></div></div>';
			});
		});
		return html;
	}
	function modalHTML() {
		if (!state.modalKey) return '';
		const e = entryByKey(state.modalKey);
		if (!e) return '';
		const p = byId[e.person];
		const list = entriesFor(e.person, 'all');
		const idx = list.findIndex(x => entryKey(x) === state.modalKey);
		const prev = list[(idx - 1 + list.length) % list.length];
		const next = list[(idx + 1) % list.length];
		return '<div class="pp-modal" data-modal-backdrop><div class="pp-modal-card">'
			+ '<div class="pp-modal-img-wrap"><div class="pp-modal-photo"><img src="' + e.thumb + '" alt=""><div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div></div></div>'
			+ '<div class="pp-modal-bar"><button data-nav="' + entryKey(prev) + '">← 上一张</button><span>' + (idx + 1) + ' / ' + list.length + '</span><button data-nav="' + entryKey(next) + '">下一张 →</button></div>'
			+ '<div class="pp-modal-info"><button class="pp-modal-close" data-close title="关闭">✕</button>'
			+ '<div class="pp-modal-meta">人物 ' + p.id + ' · 第 ' + e.index + ' 张（拼图编号）</div>'
			+ '<div class="pp-modal-title">' + esc(e.noteTitle) + '</div>'
			+ '<div class="pp-modal-meta">' + esc(e.date) + ' · 这篇日记里的第 ' + e.index + ' 张</div>'
			+ '<blockquote class="pp-modal-quote">' + esc(e.excerpt) + '</blockquote>'
			+ '<div class="pp-modal-desc"><b>我对 ' + esc(state.names[p.id]) + ' 的描述：</b><br>' + esc(state.descs[p.id] || '（还没写）') + '</div>'
			+ '<div class="pp-modal-actions"><button class="pp-btn primary" data-open-note="' + e.noteId + '">打开原日记</button><button class="pp-btn" data-close>关闭</button></div>'
			+ '</div></div></div>';
	}
	function render() {
		if (!pageApp) return;
		const p = byId[state.sel] || PEOPLE[0];
		const view = state.view === 'timeline' ? 'timeline' : 'wall';
		pageApp.innerHTML =
			'<div class="pp-head"><div class="pp-head-title">👤 人物 <span class="pp-sub">' + (view === 'wall' ? '照片墙' : '时间线') + ' · 本地索引，不复制原图</span></div>'
			+ '<div class="pp-head-actions"><div class="pp-seg"><button data-view="wall" class="' + (view === 'wall' ? 'on' : '') + '">照片墙</button><button data-view="timeline" class="' + (view === 'timeline' ? 'on' : '') + '">时间线</button></div>'
			+ '<button class="pp-chip pp-back" data-close-page title="关闭人物页，回到笔记">返回笔记</button></div></div>'
			+ '<div class="pp-body"><main class="pp-main">' + headerHTML(p) + toolbarHTML(p) + (view === 'wall' ? wallHTML(p) : timelineHTML(p)) + '</main></div>'
			+ modalHTML()
			+ '<div class="pp-toast" id="ppToast"></div>';
	}

	// ---------- far-left sidebar: pinned 「标签」「人物」 footer ----------
	function persistCollapsedFolders() {
		try { localStorage.setItem('joplinPeopleCollapsedFolders', JSON.stringify(state.collapsedFolders)); } catch (e) {}
	}
	function ensureSidebar() {
		if (!hostDoc.body) return;
		const folder = hostDoc.querySelector('.folder-and-tag-list');
		if (!folder) return;
		// v1.4.0 layout: fixed custom 笔记本 header (outside the virtualized scroller),
		// scrollable native notebook tree, fixed 标签/人物 footer. The native notebook
		// header and tag header remain in the tree only as invisible 30px sizing rows,
		// overlapped by the custom header / footer so the virtualizer height stays stable
		// (no flicker) and there is no empty band above the footer.
		if (!hostDoc.getElementById('joplin-people-sidebar-layout')) {
			const layoutStyle = hostDoc.createElement('style');
			layoutStyle.id = 'joplin-people-sidebar-layout';
			layoutStyle.textContent = '.folder-and-tag-list{display:flex !important;flex-direction:column !important;min-height:0 !important;overflow:hidden !important;}'
				+ '.folder-and-tag-list > #joplin-people-notebook-host{flex:0 0 auto !important;height:30px !important;width:100% !important;position:relative !important;z-index:29 !important;}'
				+ '.folder-and-tag-list > .item-list.items{position:static !important;flex:1 1 0 !important;min-height:0 !important;height:auto !important;width:100% !important;margin-top:-30px !important;padding-top:0 !important;}'
				+ '#joplin-people-sidebar-host{flex:0 0 auto !important;margin-top:-30px !important;position:relative !important;z-index:30 !important;}'
				// Hide native header rows visually but keep their 30px height in the virtual list.
				+ '.sidebar-list-items-wrapper > .sidebar-header-container[data-folder-id=""],.sidebar-list-items-wrapper > .sidebar-header-container:not([data-folder-id]),.sidebar-list-items-wrapper [data-tag-id],.sidebar-list-items-wrapper [data-type="5"]{visibility:hidden !important;pointer-events:none !important;}'
				// Native top-right buttons are replaced by buttons inside our fixed header.
				+ '.folder-and-tag-list .sidebar-header-button{display:none !important;}'
				// When our 笔记本 group is collapsed, hide the whole native tree; footer stays at bottom.
				+ '.jpc-notebooks-collapsed .folder-and-tag-list > .item-list.items{display:none !important;}'
				+ '.jpc-notebooks-collapsed .folder-and-tag-list > #joplin-people-sidebar-host{margin-top:auto !important;}';
			(hostDoc.head || hostDoc.documentElement).appendChild(layoutStyle);
		}
		if (!notebookHost || !notebookHost.isConnected || notebookHost.parentElement !== folder) {
			if (notebookHost && notebookHost.parentNode) notebookHost.parentNode.removeChild(notebookHost);
			notebookHost = hostDoc.createElement('div');
			notebookHost.id = 'joplin-people-notebook-host';
			notebookHost.style.cssText = 'display:block;width:100%;flex:0 0 auto;height:30px;';
			folder.insertBefore(notebookHost, folder.firstChild);
			notebookRoot = notebookHost.attachShadow({ mode: 'open' });
			notebookHost.addEventListener('click', onNotebookClick);
			renderNotebookHeader();
		}
		if (!sidebarHost || !sidebarHost.isConnected || sidebarHost.parentElement !== folder) {
			if (sidebarHost && sidebarHost.parentNode) sidebarHost.parentNode.removeChild(sidebarHost);
			sidebarHost = hostDoc.createElement('div');
			sidebarHost.id = 'joplin-people-sidebar-host';
			sidebarHost.style.cssText = 'display:block;width:100%;flex:0 0 auto;';
			folder.appendChild(sidebarHost);
			sidebarRoot = sidebarHost.attachShadow({ mode: 'open' });
			sidebarHost.addEventListener('click', onSidebarClick);
			// Listen inside the shadow root: events retarget to the host on the outside, which
			// would hide ev.target (needed to read the folder input / row keyboard events).
			sidebarRoot.addEventListener('input', onSidebarInput);
			sidebarRoot.addEventListener('keydown', onSidebarKeyDown);
			renderSidebar();
		}
		applyNotebookCollapsed();
	}

	function applyNotebookCollapsed() {
		hostDoc.documentElement.classList.toggle('jpc-notebooks-collapsed', !!state.notebookCollapsed);
	}

	function renderNotebookHeader() {
		if (!notebookRoot) return;
		const NB_CSS = '\n.jpnb{display:block;width:100%;height:30px;background:var(--mc-surface-muted,#edf1f7);}'
			+ '.jpnb .jps-headrow{padding:0 4px 0 0;gap:0;height:30px;}'
			+ '.jpnb .jps-header{margin:0;height:30px;}'
			+ '.jpnb .jps-add{width:26px;flex-basis:26px;height:24px;display:inline-flex;align-items:center;justify-content:center;}'
			+ '.jpnb .jps-add svg{width:15px;height:15px;display:block;}';
		notebookRoot.innerHTML = '<style>' + SIDEBAR_CSS + NB_CSS + '</style>'
			+ '<div class="jpnb"><div class="jps-headrow">'
			+ '<button type="button" class="jps-header" data-nb-toggle aria-expanded="' + (!state.notebookCollapsed) + '">'
			+ '<span class="jps-ic">' + ICON_NOTEBOOK + '</span><span class="jps-title">笔记本</span><span class="jps-chev">' + (state.notebookCollapsed ? '▸' : '▾') + '</span></button>'
			+ '<button type="button" class="jps-add" data-nb-all title="折叠 / 展开所有笔记本" aria-label="折叠或展开所有笔记本">' + ICON_COLLAPSEALL + '</button>'
			+ '<button type="button" class="jps-add" data-nb-new title="新建笔记本" aria-label="新建笔记本">＋</button>'
			+ '</div></div>';
	}

	function onNotebookClick(ev) {
		const path = ev.composedPath ? ev.composedPath() : [];
		let t = null;
		for (const el of path) { if (el && el.dataset && (el.dataset.nbToggle !== undefined || el.dataset.nbAll !== undefined || el.dataset.nbNew !== undefined)) { t = el; break; } }
		if (!t) return;
		if (t.dataset.nbToggle !== undefined) {
			state.notebookCollapsed = !state.notebookCollapsed;
			try { localStorage.setItem('joplinPeopleNotebookCollapsed', state.notebookCollapsed ? '1' : '0'); } catch (e) {}
			applyNotebookCollapsed();
			renderNotebookHeader();
			return;
		}
		if (t.dataset.nbAll !== undefined) {
			const b = hostDoc.querySelector('.folder-and-tag-list .sidebar-header-button.-collapseall');
			if (b) b.click();
			return;
		}
		if (t.dataset.nbNew !== undefined) {
			const b = hostDoc.querySelector('.folder-and-tag-list .sidebar-header-button.-newfolder');
			if (b) b.click();
			return;
		}
	}

	// The native sidebar still wants to render its own 标签 header (default expanded,
	// with 9 tag rows). Keep it collapsed via its own HeaderItem React callback so the
	// hidden row costs only 30px (covered by the footer overlap) instead of 300px.
	function candidateSidebarItems() {
		const seeds = [hostDoc.querySelector('.folder-and-tag-list .item-list.items'), hostDoc.querySelector('.folder-and-tag-list')];
		const lists = [];
		for (const seed of seeds) {
			if (!seed) continue;
			const fk = Object.keys(seed).find(k => k.startsWith('__reactFiber'));
			if (!fk) continue;
			let f = seed[fk];
			for (const root of [f, f && f.alternate]) {
				let cur = root;
				for (let i = 0; i < 18 && cur; i++, cur = cur.return) {
					const p = cur.memoizedProps;
					if (p && typeof p === 'object' && Array.isArray(p.items) && typeof p.itemRenderer === 'function') { lists.push(p.items); break; }
				}
			}
		}
		return lists;
	}
	function ensureNativeTagsCollapsed() {
		if (tagCollapseAttempted) return;
		const lists = candidateSidebarItems();
		if (!lists.length) return;
		for (const items of lists) {
			if (items.some(it => it && it.kind === 'tag')) {
				const header = items.find(it => it && it.kind === 'header' && it.id === 'tagHeader');
				if (header && typeof header.onClick === 'function') {
					tagCollapseAttempted = true;
					try { header.onClick(header.id); } catch (e) {}
				}
				return;
			}
		}
		// All candidate lists are already collapsed (or empty).
		tagCollapseAttempted = true;
	}

	function folderById(fid) { return state.folders.find(f => f.id === fid) || null; }

	function personRowHTML(p) {
		const name = state.names[p.id] || p.name;
		const pending = state.pending[p.id] ? '<small>待命名</small>' : '';
		const active = state.pageOpen && p.id === state.sel;
		let html = '<div class="jps-row-wrap"><div class="jps-row ' + (active ? 'active' : '') + '" data-sidebar-person="' + p.id + '" role="treeitem" tabindex="0" title="' + esc(name) + ' 的照片">'
			+ '<img src="' + p.cover + '" alt="">'
			+ '<span class="jps-name">' + esc(name) + pending + '</span>'
			+ '<span class="jps-num">' + p.count + '</span>'
			+ '<button type="button" class="jps-more ' + (state.menuFor === p.id ? 'on' : '') + '" data-person-menu="' + p.id + '" title="移动到文件夹 / 屏蔽" aria-label="管理 ' + esc(name) + '">⋯</button>'
			+ '</div>';
		if (state.menuFor === p.id) {
			const fid = p.folder || '';
			const opts = [{ id: '', name: '未分组' }].concat(state.folders.map(f => ({ id: f.id, name: f.name })));
			html += '<div class="jps-menu"><div class="jps-menu-label">移到文件夹</div><div class="jps-menu-opts">'
				+ opts.map(o => '<button type="button" class="jps-opt ' + (fid === o.id ? 'on' : '') + '" data-assign="' + p.id + '" data-folder="' + esc(o.id) + '">' + esc(o.name) + '</button>').join('')
				+ '</div><button type="button" class="jps-menu-action" data-new-folder-for="' + p.id + '">＋ 新建文件夹并移入…</button>'
				+ '<button type="button" class="jps-menu-action danger" data-hide-person="' + p.id + '">屏蔽此人（收进“已屏蔽”）</button>'
				+ '<button type="button" class="jps-menu-action muted" data-menu-close>取消</button></div>';
		}
		return html + '</div>';
	}

	function folderGroupHTML(fid, title, members, isReal) {
		const key = fid || '__unfiled';
		const collapsed = !!state.collapsedFolders[key];
		const menuOpen = isReal && state.folderMenuFor === fid;
		let html = '<div class="jps-folder"><div class="jps-folder-head">'
			+ '<button type="button" class="jps-folder-toggle" data-folder-toggle="' + esc(key) + '" aria-expanded="' + (!collapsed) + '"><span class="jps-chev2">' + (collapsed ? '▸' : '▾') + '</span>' + ICON_FOLDER + '<span class="jps-folder-name">' + esc(title) + '</span><span class="jps-num">' + members.length + '</span></button>'
			+ (isReal ? '<button type="button" class="jps-more ' + (menuOpen ? 'on' : '') + '" data-folder-menu="' + fid + '" title="重命名 / 删除文件夹" aria-label="管理文件夹 ' + esc(title) + '">⋯</button>' : '')
			+ '</div>';
		if (menuOpen) {
			html += '<div class="jps-menu">'
				+ '<button type="button" class="jps-menu-action" data-rename-folder="' + fid + '">重命名文件夹…</button>'
				+ '<button type="button" class="jps-menu-action danger" data-delete-folder="' + fid + '">' + (state.confirmFolderDelete === fid ? '确认删除？人物会回到未分组' : '删除文件夹（人物回到未分组）') + '</button>'
				+ '<button type="button" class="jps-menu-action muted" data-folder-menu-close>取消</button></div>';
		}
		if (!collapsed) {
			html += '<div class="jps-list">' + (members.length ? members.map(personRowHTML).join('') : '<div class="jps-empty-folder">空文件夹 · 点人物行的 ⋯ 可移进来</div>') + '</div>';
		}
		return html + '</div>';
	}

	function hiddenPeopleHTML() {
		const hid = PEOPLE.filter(p => p.hidden);
		if (!hid.length) return '';
		let html = '<div class="jps-hidden"><button type="button" class="jps-hidden-toggle" data-hidden-toggle aria-expanded="' + state.hiddenExpanded + '"><span class="jps-chev2">' + (state.hiddenExpanded ? '▾' : '▸') + '</span><span>已屏蔽</span><span class="jps-num">' + hid.length + '</span></button>';
		if (state.hiddenExpanded) {
			html += '<div class="jps-list">' + hid.map(p => '<div class="jps-row jps-hidden-row"><img src="' + p.cover + '" alt=""><span class="jps-name">' + esc(state.names[p.id]) + '</span><button type="button" class="jps-restore" data-restore-person="' + p.id + '">恢复</button></div>').join('') + '</div>';
		}
		return html + '</div>';
	}

	function peopleTreeHTML() {
		const vis = PEOPLE.filter(p => !p.hidden);
		let html = '';
		if (!state.folders.length) {
			html += '<div class="jps-list">' + vis.map(personRowHTML).join('') + '</div>';
		} else {
			for (const f of state.folders) {
				const members = vis.filter(p => (p.folder || '') === f.id);
				html += folderGroupHTML(f.id, f.name, members, true);
			}
			const unfiled = vis.filter(p => !p.folder || !state.folders.some(f => f.id === p.folder));
			if (unfiled.length) html += folderGroupHTML('', '未分组', unfiled, false);
		}
		html += hiddenPeopleHTML();
		return html;
	}

	function folderInputHTML() {
		if (!state.input) return '';
		const isAdd = state.input.kind === 'addFolder';
		return '<div class="jps-inputbox"><input class="jps-input" data-folder-input maxlength="30" placeholder="' + (isAdd ? '文件夹名称（如：同学）' : '新文件夹名称') + '" value="' + esc(state.input.value || '') + '">'
			+ '<div class="jps-input-actions"><button type="button" class="jps-mini" data-input-cancel>取消</button><button type="button" class="jps-mini primary" data-input-ok>' + (isAdd ? '创建' : '保存') + '</button></div>'
			+ (state.input.error ? '<div class="jps-error">' + esc(state.input.error) + '</div>' : '') + '</div>';
	}

	function renderSidebar() {
		if (!sidebarRoot) return;
		const visCount = PEOPLE.filter(p => !p.hidden).length;
		const anyActive = state.pageOpen && byId[state.sel] && !byId[state.sel].hidden;
		let html = '<style>' + SIDEBAR_CSS + '</style><div class="jps">';
		// 标签：与人物一起固定在侧栏底部
		html += '<section class="jps-sec jps-sec-tags"><button type="button" class="jps-header" data-sidebar-toggle="tags" aria-expanded="' + state.tagsExpanded + '"><span class="jps-ic">' + ICON_TAG + '</span><span class="jps-title">标签</span><span class="jps-count">' + state.tags.length + '</span><span class="jps-chev">' + (state.tagsExpanded ? '▾' : '▸') + '</span></button>';
		if (state.tagsExpanded) {
			html += '<div class="jps-list jps-tag-list">' + (state.tags.length ? state.tags.map(t => '<button type="button" class="jps-tag-row" data-tag-id="' + esc(t.id) + '" title="查看标签：' + esc(t.title) + '">' + ICON_TAG + '<span>' + esc(t.title) + '</span></button>').join('') : '<div class="jps-empty-folder">暂无标签</div>') + '</div>';
		}
		html += '</section>';
		// 人物：分组文件夹 + 屏蔽管理
		html += '<section class="jps-sec jps-sec-people"><div class="jps-headrow"><button type="button" class="jps-header ' + (anyActive ? 'active' : '') + '" data-sidebar-toggle="people" aria-expanded="' + (!state.sidebarCollapsed) + '"><span class="jps-ic">' + ICON_PEOPLE + '</span><span class="jps-title">人物</span><span class="jps-count">' + visCount + '</span><span class="jps-chev">' + (state.sidebarCollapsed ? '▸' : '▾') + '</span></button><button type="button" class="jps-add" data-sidebar-action="newFolder" title="新建文件夹" aria-label="新建人物文件夹">＋</button></div>';
		if (!state.sidebarCollapsed) {
			html += folderInputHTML() + peopleTreeHTML();
		}
		html += '</section></div>';
		sidebarRoot.innerHTML = html;
		if (state.input) {
			const inp = sidebarRoot.querySelector('[data-folder-input]');
			if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
		}
	}

	function assignPerson(pid, fid) {
		const p = byId[pid]; if (!p) return;
		const prev = p.folder || '';
		p.folder = fid || '';
		state.menuFor = null; state.confirmFolderDelete = null;
		renderSidebar();
		post({ type: 'savePerson', id: pid, folder: p.folder }).then(res => {
			if (!res || !res.ok) { p.folder = prev; renderSidebar(); }
		}).catch(() => { p.folder = prev; renderSidebar(); });
	}
	function setPersonHidden(pid, hidden) {
		const p = byId[pid]; if (!p) return;
		p.hidden = !!hidden;
		state.menuFor = null; state.confirmFolderDelete = null;
		if (hidden && state.pageOpen && state.sel === pid) closePage(); else renderSidebar();
		post({ type: 'savePerson', id: pid, hidden: !!hidden }).then(res => {
			if (!res || !res.ok) { p.hidden = !hidden; renderSidebar(); }
		}).catch(() => { p.hidden = !hidden; renderSidebar(); });
	}
	function submitFolderInput() {
		if (!state.input) return;
		const mode = state.input;
		const name = String(mode.value || '').trim();
		if (!name) { mode.error = '请输入文件夹名称'; renderSidebar(); return; }
		mode.error = '';
		const payload = mode.kind === 'addFolder' ? { type: 'addFolder', name, assignTo: mode.assignTo || undefined } : { type: 'renameFolder', id: mode.folderId, name };
		post(payload).then(res => {
			if (!res || !res.ok) { if (state.input === mode) { mode.error = (res && res.error) || '保存失败'; renderSidebar(); } return; }
			if (mode.kind === 'addFolder') {
				if (!state.folders.some(f => f.id === res.folder.id)) state.folders.push(res.folder);
				state.collapsedFolders[res.folder.id] = false;
				if (res.person) { const p = byId[res.person.id]; if (p) p.folder = res.person.folder; }
			} else {
				const f = folderById(mode.folderId); if (f) f.name = res.folder.name;
			}
			if (state.input === mode) state.input = null;
			renderSidebar();
		}).catch(() => { if (state.input === mode) { mode.error = '保存失败'; renderSidebar(); } });
	}
	function deleteFolder(fid) {
		if (state.confirmFolderDelete !== fid) { state.confirmFolderDelete = fid; renderSidebar(); return; }
		state.confirmFolderDelete = null; state.folderMenuFor = null;
		post({ type: 'deleteFolder', id: fid }).then(res => {
			if (!res || !res.ok) return;
			state.folders = state.folders.filter(f => f.id !== fid);
			for (const p of PEOPLE) { if (p.folder === fid) p.folder = ''; }
			delete state.collapsedFolders[fid];
			if (state.input && state.input.folderId === fid) state.input = null;
			renderSidebar();
		});
	}

	function onSidebarClick(ev) {
		const path = ev.composedPath ? ev.composedPath() : [];
		let t = null;
		const dataKeys = ['sidebarPerson', 'sidebarToggle', 'sidebarAction', 'personMenu', 'menuClose', 'folderMenu', 'folderMenuClose', 'newFolderFor', 'assign', 'hidePerson', 'restorePerson', 'renameFolder', 'deleteFolder', 'inputOk', 'inputCancel', 'folderToggle', 'hiddenToggle', 'tagId'];
		for (const el of path) {
			if (el && el.dataset && dataKeys.some(k => el.dataset[k] !== undefined)) { t = el; break; }
		}
		if (!t) return;
		const d = t.dataset;
		if (d.personMenu !== undefined) { state.menuFor = state.menuFor === d.personMenu ? null : d.personMenu; state.folderMenuFor = null; state.input = null; state.confirmFolderDelete = null; renderSidebar(); return; }
		if (d.folderMenu !== undefined) { state.folderMenuFor = state.folderMenuFor === d.folderMenu ? null : d.folderMenu; state.menuFor = null; state.input = null; state.confirmFolderDelete = null; renderSidebar(); return; }
		if (d.menuClose !== undefined || d.folderMenuClose !== undefined) { state.menuFor = null; state.folderMenuFor = null; state.confirmFolderDelete = null; renderSidebar(); return; }
		if (d.newFolderFor !== undefined) { state.menuFor = null; state.folderMenuFor = null; state.input = { kind: 'addFolder', assignTo: d.newFolderFor, value: '', error: '' }; renderSidebar(); return; }
		if (d.assign !== undefined) { assignPerson(d.assign, d.folder || ''); return; }
		if (d.hidePerson !== undefined) { setPersonHidden(d.hidePerson, true); return; }
		if (d.restorePerson !== undefined) { setPersonHidden(d.restorePerson, false); return; }
		if (d.renameFolder !== undefined) { const f = folderById(d.renameFolder); state.folderMenuFor = null; state.confirmFolderDelete = null; state.input = { kind: 'renameFolder', folderId: d.renameFolder, value: f ? f.name : '', error: '' }; renderSidebar(); return; }
		if (d.deleteFolder !== undefined) { deleteFolder(d.deleteFolder); return; }
		if (d.inputOk !== undefined) { submitFolderInput(); return; }
		if (d.inputCancel !== undefined) { state.input = null; renderSidebar(); return; }
		if (d.sidebarAction === 'newFolder') { state.menuFor = null; state.folderMenuFor = null; state.confirmFolderDelete = null; state.sidebarCollapsed = false; state.input = { kind: 'addFolder', assignTo: null, value: '', error: '' }; renderSidebar(); return; }
		if (d.sidebarToggle === 'tags') { state.tagsExpanded = !state.tagsExpanded; try { localStorage.setItem('joplinPeopleTagsExpanded', state.tagsExpanded ? '1' : '0'); } catch (e) {} renderSidebar(); return; }
		if (d.sidebarToggle === 'people') { state.sidebarCollapsed = !state.sidebarCollapsed; try { localStorage.setItem('joplinPeopleSidebarCollapsed', state.sidebarCollapsed ? '1' : '0'); } catch (e) {} state.input = null; state.menuFor = null; state.folderMenuFor = null; renderSidebar(); return; }
		if (d.folderToggle !== undefined) { state.collapsedFolders[d.folderToggle] = !state.collapsedFolders[d.folderToggle]; persistCollapsedFolders(); renderSidebar(); return; }
		if (d.hiddenToggle !== undefined) { state.hiddenExpanded = !state.hiddenExpanded; try { localStorage.setItem('joplinPeopleHiddenExpanded', state.hiddenExpanded ? '1' : '0'); } catch (e) {} renderSidebar(); return; }
		if (d.tagId !== undefined) { post({ type: 'openTag', tagId: d.tagId }); closePage(); return; }
		if (d.sidebarPerson !== undefined) { state.menuFor = null; openPage(d.sidebarPerson); return; }
	}

	function onSidebarInput(ev) {
		if (!state.input) return;
		const inp = ev.target && ev.target.closest ? ev.target.closest('[data-folder-input]') : null;
		if (inp) { state.input.value = inp.value; state.input.error = ''; }
	}
	function onSidebarKeyDown(ev) {
		if (ev.target && ev.target.matches && ev.target.matches('[data-folder-input]')) {
			if (ev.key === 'Enter') { ev.preventDefault(); submitFolderInput(); }
			else if (ev.key === 'Escape') { ev.preventDefault(); state.input = null; renderSidebar(); }
			return;
		}
		const row = ev.target && ev.target.closest ? ev.target.closest('[data-sidebar-person]') : null;
		if (row && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); openPage(row.dataset.sidebarPerson); }
	}

	// ---------- events (page) ----------
	function onPageClick(ev) {
		const t = ev.target.closest('[data-view],[data-year],[data-entry],[data-tl-toggle],[data-close],[data-nav],[data-open-note],[data-modal-backdrop],[data-close-page]');
		if (!t) return;
		if (t.hasAttribute('data-modal-backdrop') && ev.target === t) { state.modalKey = null; render(); return; }
		if (t.dataset.closePage !== undefined) { closePage(); return; }
		if (t.dataset.view !== undefined) { state.view = t.dataset.view; state.modalKey = null; render(); return; }
		if (t.dataset.year !== undefined) { state.year = t.dataset.year; state.modalKey = null; render(); return; }
		if (t.dataset.tlToggle !== undefined) { state.tlPhoto = !state.tlPhoto; render(); return; }
		if (t.dataset.entry !== undefined) { state.modalKey = t.dataset.entry; render(); return; }
		if (t.dataset.nav !== undefined) { state.modalKey = t.dataset.nav; render(); return; }
		if (t.dataset.close !== undefined) { state.modalKey = null; render(); return; }
		if (t.dataset.openNote !== undefined) {
			post({ type: 'openNote', noteId: t.dataset.openNote });
			showToast('正在打开原日记…');
			return;
		}
	}
	let saveTimers = {};
	function scheduleSave(pid) {
		clearTimeout(saveTimers[pid]);
		saveTimers[pid] = setTimeout(() => doSave(pid), 550);
	}
	function doSave(pid) {
		const s = pageApp && pageApp.querySelector('#ppSaveState');
		if (s) s.textContent = '保存中…';
		post({ type: 'savePerson', id: pid, name: state.names[pid], description: state.descs[pid] }).then(res => {
			if (res && res.ok) {
				if (res.person) { state.names[pid] = res.person.name; state.pending[pid] = !!res.person.pending; }
				if (s) s.textContent = '已保存';
				renderSidebar();
			} else {
				if (s) s.textContent = '保存失败';
			}
		}).catch(() => { if (s) s.textContent = '保存失败'; });
	}
	function onPageInput(ev) {
		const d = ev.target.closest('[data-desc]');
		if (d) {
			const pid = d.dataset.desc;
			state.descs[pid] = d.value;
			const md = pageApp.querySelector('.pp-modal-desc');
			if (md && state.modalKey && entryByKey(state.modalKey).person === pid) {
				md.innerHTML = '<b>我对 ' + esc(state.names[pid]) + ' 的描述：</b><br>' + esc(d.value || '（还没写）');
			}
			scheduleSave(pid);
			return;
		}
		const nm = ev.target.closest('[data-name]');
		if (nm) {
			const pid = nm.dataset.name;
			state.names[pid] = nm.value;
			state.pending[pid] = !nm.value.trim() || nm.value.trim() === ('人物 ' + pid);
			scheduleSave(pid);
		}
	}
	function onPageChange(ev) {
		const nm = ev.target.closest('[data-name]');
		if (nm) {
			const pid = nm.dataset.name;
			state.names[pid] = nm.value.trim() || ('人物 ' + pid);
			state.pending[pid] = state.names[pid] === ('人物 ' + pid);
			doSave(pid);
			render();
			renderSidebar();
		}
	}

	// clicking any other sidebar item closes the People page and returns to notes
	hostDoc.addEventListener('click', function(ev) {
		if (!state.pageOpen) return;
		const path = ev.composedPath ? ev.composedPath() : [];
		if (sidebarHost && path.includes(sidebarHost)) return;
		const inSidebar = path.some(el => el && el.classList && (el.classList.contains('rli-sideBar') || el.classList.contains('folder-and-tag-list')));
		if (inSidebar) closePage();
	}, true);

	hostDoc.addEventListener('keydown', function(ev) {
		if (ev.key === 'Escape') {
			if (state.modalKey) { state.modalKey = null; render(); }
			else if (state.pageOpen) closePage();
			return;
		}
		if (!state.pageOpen || !state.modalKey) return;
		const e = entryByKey(state.modalKey); if (!e) return;
		const list = entriesFor(e.person, 'all');
		const i = list.findIndex(x => entryKey(x) === state.modalKey);
		if (ev.key === 'ArrowLeft') { state.modalKey = entryKey(list[(i - 1 + list.length) % list.length]); render(); }
		if (ev.key === 'ArrowRight') { state.modalKey = entryKey(list[(i + 1) % list.length]); render(); }
	});

	if (window.webviewApi && typeof window.webviewApi.onMessage === 'function') {
		window.webviewApi.onMessage(function(event) {
			const message = event && typeof event === 'object' && Object.prototype.hasOwnProperty.call(event, 'message') ? event.message : event;
			if (message && message.type === 'togglePeoplePage') {
				if (state.pageOpen) closePage(); else openPage();
			}
		});
	}

	// keep sidebar injection alive across React re-renders
	function tick() {
		try {
			ensureSidebar();
			ensureNativeTagsCollapsed();
			if (state.pageOpen) {
				if (!pageHost || !pageHost.isConnected) { ensurePageHost(); render(); }
				positionPage();
			}
		} catch (e) {}
	}
	setInterval(tick, 600);
	tick();
	try { post({ type: 'panelReady' }); } catch (e) {}
})();
