// 人物相册 panel content script (runs in the plugin webview).
(function () {
	'use strict';
	if (window.__joplinPeopleLoaded) return;
	window.__joplinPeopleLoaded = true;

	const scriptEl = document.getElementById('people-data');
	if (!scriptEl) return;
	let DATA;
	try { DATA = JSON.parse(scriptEl.textContent); } catch (e) { document.getElementById('app').textContent = '人物数据解析失败：' + e; return; }
	const PEOPLE = DATA.people || [];
	const ENTRIES = DATA.entries || [];
	if (!PEOPLE.length) { document.getElementById('app').textContent = '还没有人物数据'; return; }

	const app = document.getElementById('app');
	const byId = {};
	PEOPLE.forEach(p => { byId[p.id] = p; });

	const state = {
		sel: PEOPLE[0].id,
		view: 'wall',          // B Picasa wall = default
		year: 'all',
		tlPhoto: false,
		modalKey: null,
		names: {},
		pending: {},
		descs: {},
	};
	PEOPLE.forEach(p => { state.names[p.id] = p.name || ('人物 ' + p.id); state.pending[p.id] = !!p.pending; state.descs[p.id] = p.description || ''; });
	try {
		const saved = localStorage.getItem('joplinPeopleSelected');
		if (saved && byId[saved]) state.sel = saved;
	} catch (e) {}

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
	function faceBox(e) {
		return '<div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div>';
	}
	function photoHTML(e) {
		return '<div class="pp-photo"><img src="' + e.thumb + '" alt=""><div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div><span class="pp-idx">第 ' + e.index + ' 张</span></div>';
	}
	function showToast(msg) {
		const t = document.getElementById('ppToast');
		if (!t) return;
		t.textContent = msg;
		t.classList.add('show');
		clearTimeout(showToast._t);
		showToast._t = setTimeout(() => t.classList.remove('show'), 2000);
	}

	let saveTimers = {};
	function scheduleSave(pid) {
		clearTimeout(saveTimers[pid]);
		saveTimers[pid] = setTimeout(() => doSave(pid), 550);
	}
	function doSave(pid) {
		const s = document.getElementById('ppSaveState');
		if (s) s.textContent = '保存中…';
		post({ type: 'savePerson', id: pid, name: state.names[pid], description: state.descs[pid] }).then(res => {
			if (res && res.ok) {
				if (res.person) { state.names[pid] = res.person.name; state.pending[pid] = !!res.person.pending; }
				if (s) s.textContent = '已保存';
			} else {
				if (s) s.textContent = '保存失败';
			}
		}).catch(() => { if (s) s.textContent = '保存失败'; });
	}

	function peopleHTML() {
		return PEOPLE.map(p => {
			const name = state.names[p.id] || p.name;
			const pending = state.pending[p.id] ? '<span class="pp-pending">待命名</span>' : '';
			return '<button class="pp-person ' + (p.id === state.sel ? 'active' : '') + '" data-person="' + p.id + '" title="' + esc(name) + '">'
				+ '<img src="' + p.cover + '" alt="">'
				+ '<div style="min-width:0"><div class="pp-pname">' + esc(name) + pending + '</div>'
				+ '<div class="pp-pmeta">' + p.count + ' 张 · ' + p.diaryCount + ' 篇日记</div></div></button>';
		}).join('');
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
			+ '<div class="pp-stats">' + p.count + ' 张照片 · ' + p.diaryCount + ' 篇日记 · ' + years.join(' / ') + ' · 列表示例 ' + totalShown + ' 张</div>'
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
		const p = byId[state.sel] || PEOPLE[0];
		const view = state.view === 'timeline' ? 'timeline' : 'wall';
		app.innerHTML =
			'<div class="pp-head"><div class="pp-head-title">👤 人物 <span class="pp-sub">插件 · 本地索引，不复制原图</span></div>'
			+ '<div class="pp-head-actions"><div class="pp-seg"><button data-view="wall" class="' + (view === 'wall' ? 'on' : '') + '">照片墙</button><button data-view="timeline" class="' + (view === 'timeline' ? 'on' : '') + '">时间线</button></div></div></div>'
			+ '<div class="pp-body"><aside class="pp-people"><div class="pp-people-title">人物列表 <span>' + PEOPLE.length + ' 人</span></div>' + peopleHTML() + '</aside>'
			+ '<main class="pp-main">' + headerHTML(p) + toolbarHTML(p) + (view === 'wall' ? wallHTML(p) : timelineHTML(p)) + '</main></div>'
			+ modalHTML()
			+ '<div class="pp-toast" id="ppToast"></div>';
	}

	app.addEventListener('click', function (ev) {
		const t = ev.target.closest('[data-view],[data-person],[data-year],[data-entry],[data-tl-toggle],[data-close],[data-nav],[data-open-note],[data-modal-backdrop]');
		if (!t) return;
		if (t.hasAttribute('data-modal-backdrop') && ev.target === t) { state.modalKey = null; render(); return; }
		if (t.dataset.view !== undefined) { state.view = t.dataset.view; state.modalKey = null; render(); return; }
		if (t.dataset.person !== undefined) {
			if (t.dataset.person === state.sel) return;
			state.sel = t.dataset.person; state.year = 'all'; state.modalKey = null;
			try { localStorage.setItem('joplinPeopleSelected', state.sel); } catch (e) {}
			render(); return;
		}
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
	});

	app.addEventListener('input', function (ev) {
		const d = ev.target.closest('[data-desc]');
		if (d) {
			const pid = d.dataset.desc;
			state.descs[pid] = d.value;
			const md = app.querySelector('.pp-modal-desc');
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
	});

	app.addEventListener('change', function (ev) {
		const nm = ev.target.closest('[data-name]');
		if (nm) {
			const pid = nm.dataset.name;
			state.names[pid] = nm.value.trim() || ('人物 ' + pid);
			state.pending[pid] = state.names[pid] === ('人物 ' + pid);
			doSave(pid);
			render();
		}
	});

	document.addEventListener('keydown', function (ev) {
		if (!state.modalKey) return;
		if (ev.key === 'Escape') { state.modalKey = null; render(); }
		if (ev.key === 'ArrowLeft') { const e = entryByKey(state.modalKey); if (!e) return; const list = entriesFor(e.person, 'all'); const i = list.findIndex(x => entryKey(x) === state.modalKey); state.modalKey = entryKey(list[(i - 1 + list.length) % list.length]); render(); }
		if (ev.key === 'ArrowRight') { const e = entryByKey(state.modalKey); if (!e) return; const list = entriesFor(e.person, 'all'); const i = list.findIndex(x => entryKey(x) === state.modalKey); state.modalKey = entryKey(list[(i + 1) % list.length]); render(); }
	});

	render();
	try { post({ type: 'panelReady' }); } catch (e) {}
})();
