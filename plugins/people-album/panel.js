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
		names: {},
		pending: {},
		descs: {},
	};
	PEOPLE.forEach(p => { state.names[p.id] = p.name || ('人物 ' + p.id); state.pending[p.id] = !!p.pending; state.descs[p.id] = p.description || ''; });
	try {
		const saved = localStorage.getItem('joplinPeopleSelected');
		if (saved && byId[saved]) state.sel = saved;
		state.sidebarCollapsed = localStorage.getItem('joplinPeopleSidebarCollapsed') === '1';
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

	const SIDEBAR_CSS = `
:host { all: initial; display: block; width: 100%; font-family: Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
.jps { display: block; width: 100%; padding-bottom: 4px; }
.jps-header { display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 10px 0 12px; color: #8a95a6; font-size: 13px; cursor: pointer; user-select: none; box-sizing: border-box; }
.jps-header:hover { color: #5b6678; }
.jps-ic { width: 16px; text-align: center; font-size: 13px; }
.jps-title { flex: 1 1 auto; }
.jps-count { font-size: 10px; opacity: .7; margin-right: 4px; }
.jps-chev { font-size: 10px; opacity: .8; }
.jps-list { display: flex; flex-direction: column; gap: 1px; padding: 1px 8px 4px 14px; }
.jps-row { display: flex; align-items: center; gap: 7px; padding: 3px 6px; border-radius: 7px; cursor: pointer; color: #344054; user-select: none; }
.jps-row:hover { background: #f2f5fa; }
.jps-row.active { background: #e8f0ff; color: #1849a9; }
.jps-row img { width: 24px; height: 24px; border-radius: 7px; object-fit: cover; flex: 0 0 24px; background: #e5e7eb; }
.jps-name { font-size: 12.5px; flex: 1 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jps-name small { font-size: 9.5px; color: #b45309; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 999px; padding: 0 4px; margin-left: 3px; }
.jps-num { font-size: 10.5px; color: #98a2b3; }
`;

	let pageHost = null, pageRoot = null, pageApp = null;
	let sidebarHost = null, sidebarRoot = null;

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

	// ---------- far-left sidebar: 人物 section ----------
	function ensureSidebar() {
		if (!hostDoc.body) return;
		const wrapper = hostDoc.querySelector('.sidebar-list-items-wrapper') || hostDoc.querySelector('.folder-and-tag-list .item-list.items');
		if (!wrapper) return;
		if (sidebarHost && sidebarHost.isConnected && sidebarHost.parentElement === wrapper) return;
		sidebarHost = hostDoc.createElement('div');
		sidebarHost.id = 'joplin-people-sidebar-host';
		sidebarHost.style.cssText = 'display:block;width:100%';
		wrapper.appendChild(sidebarHost);
		sidebarRoot = sidebarHost.attachShadow({ mode: 'open' });
		sidebarHost.addEventListener('click', onSidebarClick);
		renderSidebar();
	}
	function renderSidebar() {
		if (!sidebarRoot) return;
		const rows = state.sidebarCollapsed ? '' : ('<div class="jps-list" role="group">' + PEOPLE.map(p => {
			const name = state.names[p.id] || p.name;
			const pending = state.pending[p.id] ? '<small>待命名</small>' : '';
			return '<div class="jps-row ' + (state.pageOpen && p.id === state.sel ? 'active' : '') + '" data-sidebar-person="' + p.id + '" role="treeitem" title="' + esc(name) + ' 的照片">'
				+ '<img src="' + p.cover + '" alt="">'
				+ '<span class="jps-name">' + esc(name) + pending + '</span>'
				+ '<span class="jps-num">' + p.count + '</span></div>';
		}).join('') + '</div>');
		sidebarRoot.innerHTML = '<style>' + SIDEBAR_CSS + '</style>'
			+ '<div class="jps"><div class="jps-header" data-sidebar-toggle role="treeitem" aria-expanded="' + (!state.sidebarCollapsed) + '"><span class="jps-ic">👤</span><span class="jps-title">人物</span><span class="jps-count">' + PEOPLE.length + '</span><span class="jps-chev">' + (state.sidebarCollapsed ? '▸' : '▾') + '</span></div>'
			+ rows + '</div>';
	}
	function onSidebarClick(ev) {
		const path = ev.composedPath ? ev.composedPath() : [];
		let t = null;
		for (const el of path) { if (el && el.dataset && (el.dataset.sidebarPerson !== undefined || el.dataset.sidebarToggle !== undefined)) { t = el; break; } }
		if (!t) return;
		if (t.dataset.sidebarToggle !== undefined) {
			state.sidebarCollapsed = !state.sidebarCollapsed;
			try { localStorage.setItem('joplinPeopleSidebarCollapsed', state.sidebarCollapsed ? '1' : '0'); } catch (e) {}
			renderSidebar();
			return;
		}
		const pid = t.dataset.sidebarPerson;
		if (pid) openPage(pid);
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
