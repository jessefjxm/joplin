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
	const RELATIONS = Array.isArray(DATA.relations) ? DATA.relations : [];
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
		tlAsc: false,          // timeline: false = 逆序（新→旧，默认）, true = 正序（旧→新）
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
		popup: null,             // floating menu: { kind: 'person'|'merge'|'folder', id, anchor:{left,top,right,bottom,width,height} }
		confirmFolderDelete: null,
		avatarPickerFor: null,
		selectMode: false,
		selected: new Set(),
		transfer: null,           // { sourceId, resIds:[...], error, busy }
		relationModal: null,      // { subjectId, targetId, labelCurrent, labelOther, error }
		relConfirmDelete: null,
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
	// Auto-clustered "新扫脸" is collapsed by default (user can expand; their choice persists).
	if (!Object.prototype.hasOwnProperty.call(state.collapsedFolders, 'auto-newfaces')) state.collapsedFolders['auto-newfaces'] = true;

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
.pp-avatar-btn { position: relative; flex: 0 0 64px; width: 64px; height: 64px; padding: 0; margin: 0; border: none; background: transparent; cursor: pointer; border-radius: 16px; }
.pp-avatar-btn .pp-avatar { width: 64px; height: 64px; border-radius: 16px; display: block; object-fit: cover; }
.pp-avatar-btn:hover .pp-avatar { box-shadow: 0 0 0 2px #93c5fd, 0 4px 14px rgba(37,99,235,.18); }
.pp-avatar-btn:focus, .pp-avatar-btn:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
.pp-avatar-edit { position: absolute; right: -4px; bottom: -4px; width: 20px; height: 20px; border-radius: 50%; background: #2563eb; color: #fff; font-size: 11px; line-height: 20px; text-align: center; border: 2px solid #f3f5f9; box-sizing: content-box; }
.pp-avatar-modal { z-index: 60; }
.pp-avatar-card { background: #fff; border-radius: 13px; width: min(760px, 94%); max-height: 88vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
.pp-avatar-head { padding: 12px 16px; border-bottom: 1px solid #e3e7ee; display: flex; align-items: baseline; gap: 8px; font-size: 15px; }
.pp-avatar-head span { font-size: 11.5px; color: #667085; }
.pp-avatar-head .pp-modal-close { float: none; margin-left: auto; flex: 0 0 26px; }
.pp-avatar-grid { padding: 14px 16px 18px; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 10px; }
.pp-avatar-choice { border: 2px solid #e3e7ee; background: #fff; border-radius: 10px; padding: 4px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; color: #475467; }
.pp-avatar-choice:hover { border-color: #93c5fd; background: #f8fbff; }
.pp-avatar-choice.on { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.12); }
.pp-avatar-choice:focus, .pp-avatar-choice:focus-visible { outline: 2px solid #2563eb; outline-offset: 1px; }
.pp-avatar-choice img { width: 100%; aspect-ratio: 1 / 1; object-fit: cover; border-radius: 7px; background: #111; }
.pp-avatar-choice span { white-space: nowrap; font-size: 10.5px; }
.pp-tool-sep { display: inline-block; width: 1px; height: 18px; background: #e3e7ee; margin: 0 3px; flex: 0 0 auto; }
.pp-tool-label { font-size: 11.5px; color: #667085; margin: 0 1px 0 3px; flex: 0 0 auto; }
.pp-tool-seg { flex: 0 0 auto; }
.pp-tool-seg button { cursor: pointer; padding: 4px 9px; font-size: 12px; }
.pp-tool-seg button:focus-visible { outline: 2px solid #1d4ed8; outline-offset: -2px; }
.pp-card { position: relative; }
.pp-tl { position: relative; }
.pp-select-tick { display: none; position: absolute; top: 8px; right: 8px; width: 24px; height: 24px; align-items: center; justify-content: center; border-radius: 50%; border: 2px solid #94a3b8; background: rgba(255,255,255,.94); color: transparent; font-size: 14px; font-weight: 700; line-height: 1; z-index: 5; box-shadow: 0 1px 5px rgba(0,0,0,.22); pointer-events: none; }
.pp-card.selectable, .pp-tl.selectable { cursor: pointer; }
.pp-card.selectable .pp-select-tick, .pp-tl.selectable .pp-select-tick { display: flex; }
.pp-card.selectable:hover .pp-select-tick, .pp-tl.selectable:hover .pp-select-tick { border-color: #2563eb; }
.pp-card.selected { outline: 3px solid #2563eb; outline-offset: 2px; box-shadow: 0 0 0 6px rgba(37,99,235,.14); }
.pp-tl.selected { outline: 3px solid #2563eb; outline-offset: 2px; background: #f3f7ff; }
.pp-card.selected .pp-select-tick, .pp-tl.selected .pp-select-tick { background: #2563eb; border-color: #2563eb; color: #fff; }
.pp-select-bar { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 75; display: flex; align-items: center; gap: 7px; padding: 8px 12px 8px 16px; border-radius: 999px; background: #1f2937; color: #fff; font-size: 12.5px; box-shadow: 0 12px 32px rgba(0,0,0,.30); white-space: nowrap; }
.pp-select-bar b { color: #93c5fd; }
.pp-select-bar button { border: none; border-radius: 999px; padding: 5px 10px; font-size: 12px; color: #fff; background: #374151; cursor: pointer; }
.pp-select-bar button:hover { background: #4b5563; }
.pp-select-bar button.primary { background: #2563eb; font-weight: 600; }
.pp-select-bar button.primary:hover { background: #1d4ed8; }
.pp-select-bar button:disabled { opacity: .4; cursor: default; }
.pp-select-bar button:focus-visible, .pp-transfer-person:focus-visible, .pp-transfer-new button:focus-visible { outline: 2px solid #93c5fd; outline-offset: 2px; }
.pp-transfer-modal { z-index: 65; }
.pp-transfer-card { width: min(560px, 94%); max-height: 88vh; background: #fff; border-radius: 13px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
.pp-transfer-new { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid #e9edf3; background: #f8fafc; }
.pp-transfer-new input { flex: 1 1 auto; min-width: 0; border: 1px solid #cbd5e1; border-radius: 7px; padding: 6px 9px; font-size: 12.5px; color: #1f2937; background: #fff; }
.pp-transfer-new input:focus { outline: 2px solid #93c5fd; border-color: #60a5fa; }
.pp-transfer-new button { flex: 0 0 auto; }
.pp-show-hidden-btn { display: block; width: fit-content; margin: 0 14px 6px; border: 1px solid #dbe2ec; background: #f8fafc; border-radius: 999px; padding: 2px 9px; font-size: 11px; color: #475467; cursor: pointer; }
.pp-show-hidden-btn:hover { border-color: #93c5fd; color: #1d4ed8; }
.pp-show-hidden-btn.on { background: #e8f0ff; border-color: #bfd4ff; color: #1d4ed8; }
.pp-transfer-list { padding: 6px 10px 10px; overflow-y: auto; display: flex; flex-direction: column; gap: 1px; }
.pp-transfer-person { display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: transparent; border-radius: 8px; padding: 5px 7px; text-align: left; font-size: 12.5px; color: #1f2937; cursor: pointer; }
.pp-transfer-person:hover { background: #f2f5fa; }
.pp-transfer-person img { width: 30px; height: 30px; border-radius: 8px; object-fit: cover; flex: 0 0 30px; background: #e5e7eb; }
.pp-transfer-person .nm { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.pp-transfer-person .cn { flex: 0 0 auto; font-size: 10.5px; color: #98a2b3; }
.pp-transfer-error { padding: 0 14px 8px; font-size: 11.5px; color: #b42318; }
.pp-transfer-foot { padding: 0 14px 12px; display: flex; justify-content: flex-end; }
.pp-net-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 2px 0 8px; }
.pp-net-stage { position: relative; width: 100%; height: 520px; min-height: 420px; border: 1px solid #e3e7ee; border-radius: 14px; background: radial-gradient(circle at 50% 48%, #ffffff 0%, #f7f9fd 55%, #eef3fa 100%); overflow: hidden; margin-bottom: 12px; }
.pp-net-lines { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.pp-net-line { stroke: #93c5fd; stroke-width: 1.6; vector-effect: non-scaling-stroke; }
.pp-net-node { position: absolute; transform: translate(-50%,-50%); display: flex; flex-direction: column; align-items: center; gap: 3px; width: 100px; border: none; background: transparent; padding: 0; cursor: pointer; color: #1f2937; font-size: 11.5px; text-align: center; }
.pp-net-node img { width: 44px; height: 44px; border-radius: 50%; object-fit: cover; border: 2px solid #fff; box-shadow: 0 2px 8px rgba(15,23,42,.18); background: #e5e7eb; }
.pp-net-node .nm { max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; background: rgba(255,255,255,.9); padding: 1px 4px; border-radius: 4px; }
.pp-net-node .rel { font-size: 10px; color: #1d4ed8; background: #e8f0ff; border: 1px solid #bfd4ff; border-radius: 999px; padding: 0 6px; white-space: nowrap; max-width: 98px; overflow: hidden; text-overflow: ellipsis; }
.pp-net-center { width: 124px; z-index: 2; }
.pp-net-center img { width: 72px; height: 72px; border: 3px solid #2563eb; box-shadow: 0 0 0 5px rgba(37,99,235,.15), 0 4px 14px rgba(0,0,0,.2); }
.pp-net-center .nm { font-size: 14px; font-weight: 700; }
.pp-net-node:hover .nm { color: #1d4ed8; }
.pp-net-node:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; border-radius: 8px; }
.pp-net-empty { padding: 28px 16px; text-align: center; color: #667085; font-size: 12.5px; border: 1px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; margin-bottom: 12px; }
.pp-rel-section-head { display: flex; align-items: center; justify-content: space-between; margin: 12px 0 6px; font-size: 13px; font-weight: 600; }
.pp-rel-list { display: flex; flex-direction: column; gap: 6px; }
.pp-rel-row { display: flex; align-items: center; gap: 9px; padding: 7px 9px; border: 1px solid #e3e7ee; border-radius: 10px; background: #fff; }
.pp-rel-row > img { width: 34px; height: 34px; border-radius: 9px; object-fit: cover; flex: 0 0 34px; background: #e5e7eb; }
.pp-rel-who { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.pp-rel-name { border: none; background: transparent; padding: 0; text-align: left; font-size: 12.5px; font-weight: 600; color: #1f2937; cursor: pointer; }
.pp-rel-name:hover { color: #1d4ed8; text-decoration: underline; }
.pp-rel-label { font-size: 11.5px; color: #475467; }
.pp-rel-actions { display: flex; gap: 4px; flex: 0 0 auto; }
.pp-rel-actions button { border: 1px solid #dbe2ec; background: #fff; color: #475467; border-radius: 6px; padding: 2px 7px; font-size: 11px; cursor: pointer; }
.pp-rel-actions button:hover { border-color: #93c5fd; color: #1d4ed8; }
.pp-rel-actions button.danger { color: #b42318; }
.pp-rel-form { display: flex; flex-direction: column; gap: 10px; padding: 14px; }
.pp-rel-row-inline { display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #475467; }
.pp-rel-row-inline .lbl { flex: 0 0 auto; min-width: 116px; }
.pp-rel-row-inline input { flex: 1 1 auto; min-width: 0; border: 1px solid #cbd5e1; border-radius: 7px; padding: 6px 8px; font-size: 12.5px; color: #1f2937; }
.pp-rel-hint { font-size: 11px; color: #667085; line-height: 1.5; padding: 0 14px 4px; }
.pp-rel-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 0 14px 14px; }
.pp-rel-pair { display: flex; align-items: center; gap: 7px; padding: 10px 14px 2px; font-size: 12px; color: #475467; }
.pp-rel-pair img { width: 28px; height: 28px; border-radius: 8px; object-fit: cover; }
.pp-rel-pair b { color: #1f2937; }
.pp-rel-error { padding: 0 14px 8px; color: #b42318; font-size: 11.5px; }
`;

	const ICON_TAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.3"/></svg>';
	const ICON_PEOPLE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.1 3.6-7 8-7s8 2.9 8 7z"/></svg>';
	const ICON_FOLDER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
	const ICON_NOTEBOOK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M6 4.5A1.5 1.5 0 0 1 7.5 3H19v17H7.5A1.5 1.5 0 0 0 6 21.5z"/><path d="M6 18.5A1.5 1.5 0 0 1 7.5 17H19"/></svg>';
	const ICON_COLLAPSEALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8.5 11.5L12 15l3.5-3.5"/></svg>';

	const SIDEBAR_CSS = `
:host { all: initial; display: block; width: 100%; font-family: Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
.jps { display: block; width: 100%; box-sizing: border-box; padding: 0 0 4px; max-height: 72vh; overflow-y: auto; background: var(--mc-surface-muted, #f3f6fb); border-top: 1px solid color-mix(in srgb, var(--mc-border, #dfe5ef) 72%, transparent); box-shadow: 0 -8px 16px -14px rgba(15,23,42,.28); }
.jps *, .jps *::before, .jps *::after { box-sizing: border-box; }
.jps-header { display: flex; align-items: center; gap: 8px; width: 100%; height: 30px; margin: 0; padding: 0 10px 0 12px; border: none; background: transparent; color: var(--mc-text-subtle, #667085); font: 13px Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; text-align: left; cursor: pointer; user-select: none; border-radius: var(--mc-radius-sm, 8px); outline: none; }
.jps-header:hover { background: var(--mc-surface-hover, #eef2f8); color: var(--mc-text, #344054); }
.jps-header:focus, .jps-header:focus-visible { background: var(--mc-accent-soft, #e8f0ff); outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; border-radius: var(--mc-radius-sm, 8px); color: var(--mc-text, #1c2430); }
.jps-header.active { background: var(--mc-accent-soft, #e8f0ff); outline: 2px solid var(--mc-accent, #2563eb); outline-offset: -2px; border-radius: var(--mc-radius-sm, 8px); color: var(--mc-accent-strong, #1849a9); }
/* Keep the three section titles pinned while the person list scrolls (the notebook
   header is already pinned outside .jps). Sections use display:contents so the two
   header bars are direct participants in the .jps scroll container and can stick. */
.jps-sec { display: contents; }
.jps-sec-tags > .jps-header { position: sticky; top: 0; z-index: 7; background: var(--mc-surface-muted, #f3f6fb); box-shadow: 0 1px 0 color-mix(in srgb, var(--mc-border, #dfe5ef) 65%, transparent); }
.jps-sec-people > .jps-headrow { position: sticky; top: 30px; z-index: 7; background: var(--mc-surface-muted, #f3f6fb); box-shadow: 0 2px 4px -2px rgba(15,23,42,.12); }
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

	const POPUP_CSS = `
:host { all: initial; display: block; }
.jpm { width: 214px; max-width: calc(100vw - 16px); max-height: 76vh; overflow-y: auto; box-sizing: border-box; background: #fff; border: 1px solid #dbe2ec; border-radius: 10px; box-shadow: 0 10px 28px rgba(15,23,42,.20); padding: 7px; font-family: Roboto, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; font-size: 12px; color: #344054; }
.jpm * { box-sizing: border-box; }
.jpm-label { font-size: 10.5px; color: #667085; padding: 1px 3px 2px; }
.jpm-opts { display: flex; flex-wrap: wrap; gap: 3px; margin-bottom: 3px; }
.jpm-opt { border: 1px solid #e3e7ee; background: #f8fafc; border-radius: 999px; padding: 2px 8px; font-size: 11px; color: #475467; cursor: pointer; }
.jpm-opt.on { background: #e8f0ff; border-color: #bfd4ff; color: #1d4ed8; font-weight: 600; }
.jpm-opt:hover { border-color: #93c5fd; }
.jpm-action { width: 100%; border: none; background: transparent; text-align: left; padding: 5px 6px; border-radius: 6px; font-size: 12px; color: #344054; cursor: pointer; }
.jpm-action:hover { background: #f2f5fa; }
.jpm-action.danger { color: #b42318; }
.jpm-action.muted { color: #667085; }
.jpm-action.accent { color: #1d4ed8; }
.jpm-opt:focus, .jpm-opt:focus-visible, .jpm-action:focus, .jpm-action:focus-visible, .jpm-person:focus, .jpm-person:focus-visible { outline: 2px solid #2563eb; outline-offset: -1px; }
.jpm-sep { height: 1px; background: #e9edf3; margin: 4px 2px; }
.jpm-title { font-size: 12px; font-weight: 600; padding: 1px 3px 0; color: #1c2430; }
.jpm-sub { font-size: 10.5px; color: #667085; padding: 1px 3px 4px; line-height: 1.45; }
.jpm-people { display: flex; flex-direction: column; gap: 2px; margin: 2px 0 4px; max-height: 44vh; overflow-y: auto; }
.jpm-person { display: flex; align-items: center; gap: 7px; width: 100%; border: none; background: transparent; text-align: left; padding: 4px 5px; border-radius: 6px; cursor: pointer; color: #344054; font-size: 12px; }
.jpm-person:hover { background: #f2f5fa; }
.jpm-person img { width: 26px; height: 26px; border-radius: 7px; object-fit: cover; flex: 0 0 26px; background: #e5e7eb; }
.jpm-person .nm { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.jpm-person .cn { font-size: 10.5px; color: #98a2b3; flex: 0 0 auto; }
.jpm-error { font-size: 10.5px; color: #b42318; padding: 3px; }
.jpm-search { width: 100%; box-sizing: border-box; border: 1px solid #cbd5e1; border-radius: 7px; padding: 5px 7px; font-size: 12px; margin: 3px 0 4px; color: #1f2937; background: #fff; }
.jpm-search:focus { outline: 2px solid #93c5fd; border-color: #60a5fa; }
.jpm-toggle { display: block; width: 100%; text-align: left; border: none; background: transparent; padding: 3px 6px; border-radius: 5px; color: #667085; font-size: 11px; cursor: pointer; margin-bottom: 2px; }
.jpm-toggle:hover { background: #f2f5fa; color: #1d4ed8; }
.jpm-toggle.on { color: #1d4ed8; }
.jpm-empty { font-size: 11.5px; color: #98a2b3; padding: 8px 5px; text-align: center; }
`;

	let pageHost = null, pageRoot = null, pageApp = null;
	let sidebarHost = null, sidebarRoot = null;
	let notebookHost = null, notebookRoot = null;
	let menuHost = null, menuRoot = null;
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
	// Image assets are paths in DATA; the actual JPEG bytes are fetched lazily from the
	// plugin main process (postMessage getImages) and cached client-side. This keeps the
	// initial setHtml small enough when the dataset grows to more diaries/people.
	const ASSET_PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
	const assetCache = new Map();
	const assetInflight = new Map();
	function imgTag(path, cls, alt, extra) {
		return '<img ' + (cls ? 'class="' + cls + '" ' : '') + 'data-asset="' + esc(path) + '" src="' + ASSET_PLACEHOLDER + '" alt="' + esc(alt || '') + '"' + (extra ? ' ' + extra : '') + '>';
	}
	function applyAssetCache() {
		for (const r of [pageRoot, sidebarRoot, menuRoot]) {
			if (!r) continue;
			for (const el of r.querySelectorAll('img[data-asset]')) {
				const src = assetCache.get(el.dataset.asset);
				if (src && el.getAttribute('src') !== src) el.src = src;
			}
		}
	}
	async function hydrateAssets(root) {
		if (!root) return;
		const imgs = Array.from(root.querySelectorAll('img[data-asset]'));
		for (const el of imgs) { const s = assetCache.get(el.dataset.asset); if (s) el.src = s; }
		const missing = Array.from(new Set(imgs.map(el => el.dataset.asset).filter(p => p && !assetCache.has(p) && !assetInflight.has(p))));
		for (let i = 0; i < missing.length; i += 32) {
			const batch = missing.slice(i, i + 32);
			const pending = post({ type: 'getImages', paths: batch }).then(res => {
				const map = (res && res.images) || {};
				for (const p of batch) assetCache.set(p, map[p] || ASSET_PLACEHOLDER);
			}).catch(() => { for (const p of batch) assetCache.set(p, ASSET_PLACEHOLDER); });
			for (const p of batch) assetInflight.set(p, pending);
			await pending;
		}
		applyAssetCache();
	}
	function entryKey(e) { return e.person + ':' + e.index; }
	function entryByKey(key) { return ENTRIES.find(e => entryKey(e) === key); }
	function entriesFor(person, year) {
		return ENTRIES.filter(e => e.person === person && (year === 'all' || e.year === year))
			.slice().sort((a, b) => (b.year.localeCompare(a.year)) || (a.index - b.index));
	}
	function entryTimestamp(e) {
		if (typeof e.timestamp === 'number' && isFinite(e.timestamp)) return e.timestamp;
		const m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})/.exec(String(e.date || ''));
		if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
		const y = Number(e.year);
		return isFinite(y) ? Date.UTC(y, 0, 1) : 0;
	}
	function timelineEntries(person, year) {
		const asc = !!state.tlAsc;
		return ENTRIES.filter(e => e.person === person && (year === 'all' || e.year === year))
			.slice().sort((a, b) => {
				const dt = entryTimestamp(a) - entryTimestamp(b) || (a.index - b.index);
				return asc ? dt : -dt;
			});
	}
	const REL_PRESETS = [
		{ label: '爸爸', reverse: '子女' }, { label: '妈妈', reverse: '子女' },
		{ label: '儿子', reverse: '父母' }, { label: '女儿', reverse: '父母' },
		{ label: '丈夫', reverse: '妻子' }, { label: '妻子', reverse: '丈夫' },
		{ label: '哥哥', reverse: '兄弟姐妹' }, { label: '姐姐', reverse: '兄弟姐妹' },
		{ label: '弟弟', reverse: '兄弟姐妹' }, { label: '妹妹', reverse: '兄弟姐妹' },
		{ label: '男朋友', reverse: '女朋友' }, { label: '女朋友', reverse: '男朋友' },
		{ label: '朋友', reverse: '朋友' }, { label: '同学', reverse: '同学' },
		{ label: '同事', reverse: '同事' }, { label: '老师', reverse: '学生' },
		{ label: '学生', reverse: '老师' }, { label: '亲戚', reverse: '亲戚' },
		{ label: '邻居', reverse: '邻居' }, { label: '其他', reverse: '' }
	];
	const REL_REVERSE = {};
	REL_PRESETS.forEach(x => { REL_REVERSE[x.label] = x.reverse; });
	function relationsFor(pid) {
		return RELATIONS.filter(r => r.aId === pid || r.bId === pid).map(r => ({
			relation: r,
			otherId: r.aId === pid ? r.bId : r.aId,
			myLabel: r.aId === pid ? (r.labelA || '') : (r.labelB || ''),
			otherLabel: r.aId === pid ? (r.labelB || '') : (r.labelA || ''),
		}));
	}
	function yearsFor(person) {
		return Array.from(new Set(ENTRIES.filter(e => e.person === person).map(e => String(e.year)))).sort();
	}
	function photoHTML(e) {
		return '<div class="pp-photo">' + imgTag(e.thumb) + '<div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div><span class="pp-idx">第 ' + e.index + ' 张</span></div>';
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
		state.selectMode = false; state.selected = new Set(); state.transfer = null; state.avatarPickerFor = null; state.relationModal = null; state.relConfirmDelete = null;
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
		state.pageOpen = false; state.modalKey = null; state.selectMode = false; state.selected = new Set(); state.transfer = null; state.avatarPickerFor = null; state.relationModal = null; state.relConfirmDelete = null;
		if (pageHost) pageHost.style.display = 'none';
		renderSidebar();
	}

	function headerHTML(p) {
		const years = yearsFor(p.id);
		const totalShown = entriesFor(p.id, 'all').length;
		return '<div class="pp-person-head">'
			+ '<button type="button" class="pp-avatar-btn" data-avatar-picker="' + p.id + '" title="更换头像：从 TA 的照片里选一张脸" aria-label="更换 ' + esc(state.names[p.id]) + ' 的头像">'
			+ imgTag(p.cover, 'pp-avatar') + '<span class="pp-avatar-edit">✎</span></button>'
			+ '<div class="pp-info"><div class="pp-name-row">'
			+ '<input class="pp-name-input" data-name="' + p.id + '" value="' + esc(state.names[p.id]) + '" placeholder="给 ' + esc(p.name) + '起个名字" title="直接改名">'
			+ (state.pending[p.id] ? '<span class="pp-badge-pending">待命名</span>' : '')
			+ '<span class="pp-save-state" id="ppSaveState"></span></div>'
			+ '<div class="pp-stats">' + p.count + ' 张照片 · ' + p.diaryCount + ' 篇日记 · ' + years.join(' / ') + ' · 列表显示 ' + totalShown + ' 张 · ' + relationsFor(p.id).length + ' 条关系</div>'
			+ '<label class="pp-desc-label">我对 TA 的描述 <span style="font-weight:400;color:#98a2b3">（只存一份；边打边自动保存）</span></label>'
			+ '<textarea class="pp-desc-input" data-desc="' + p.id + '" rows="2" placeholder="写你对此人的描述、关系、备注……">' + esc(state.descs[p.id] || '') + '</textarea>'
			+ '</div></div>';
	}
	function toolbarHTML(p) {
		const years = yearsFor(p.id);
		let html = '<div class="pp-toolbar"><button class="pp-chip ' + (state.year === 'all' ? 'on' : '') + '" data-year="all">全部</button>';
		years.forEach(y => { html += '<button class="pp-chip ' + (state.year === y ? 'on' : '') + '" data-year="' + y + '">' + y + '</button>'; });
		if (state.view === 'timeline') {
			html += '<span class="pp-tool-sep"></span><span class="pp-tool-label">时间</span>'
				+ '<div class="pp-seg pp-tool-seg" role="group" aria-label="时间线排序">'
				+ '<button type="button" class="' + (state.tlAsc ? 'on' : '') + '" data-tl-order="asc" aria-pressed="' + state.tlAsc + '" title="按日记日期从早到晚">正序 ↑</button>'
				+ '<button type="button" class="' + (!state.tlAsc ? 'on' : '') + '" data-tl-order="desc" aria-pressed="' + (!state.tlAsc) + '" title="按日记日期从新到旧">逆序 ↓</button></div>'
				+ '<span class="pp-tool-label">显示</span>'
				+ '<div class="pp-seg pp-tool-seg" role="group" aria-label="时间线显示方式">'
				+ '<button type="button" class="' + (!state.tlPhoto ? 'on' : '') + '" data-tl-mode="crop" aria-pressed="' + (!state.tlPhoto) + '" title="只显示裁出的目标脸">只看目标脸</button>'
				+ '<button type="button" class="' + (state.tlPhoto ? 'on' : '') + '" data-tl-mode="photo" aria-pressed="' + state.tlPhoto + '" title="显示整张原图并框出目标脸">原图 + 框</button></div>';
		}
		if (!state.selectMode) html += '<button type="button" class="pp-chip pp-select-enter" data-select-enter title="选中多张照片，把这些脸转移给另一个人或新人物">选择照片 / 转移归属…</button>';
		html += '<span class="pp-hint">' + (state.selectMode ? '点照片选中/取消 · 可跨年份选 · 底部「转移到…」' : (state.view === 'wall' ? '悬停看日记摘录 · 点击放大' : '按日记日期排序 · 点一行放大看原图')) + '</span></div>';
		return html;
	}
	function wallHTML(p) {
		const list = entriesFor(p.id, state.year);
		if (!list.length) return '<div class="pp-empty">这一年没有照片</div>';
		return '<div class="pp-wall">' + list.map(e => {
			const key = entryKey(e);
			const cls = 'pp-card' + (state.selectMode ? ' selectable' : '') + (state.selected.has(key) ? ' selected' : '');
			return '<div class="' + cls + '" data-entry="' + key + '">' + photoHTML(e) + '<span class="pp-select-tick">✓</span>'
			+ '<div class="pp-cap"><span>' + esc(e.date) + '</span><span>第 ' + e.index + ' 张</span></div>'
			+ '<div class="pp-hover"><b>' + esc(e.noteTitle) + '</b><p>' + esc(e.excerpt) + '</p></div></div>';
		}).join('') + '</div>';
	}
	function timelineHTML(p) {
		const list = timelineEntries(p.id, state.year);
		if (!list.length) return '<div class="pp-empty">这一年没有照片</div>';
		const groups = {};
		list.forEach(e => { (groups[e.year] = groups[e.year] || []).push(e); });
		let html = '';
		Object.keys(groups).sort((a, b) => state.tlAsc ? a.localeCompare(b) : b.localeCompare(a)).forEach(y => {
			html += '<div class="pp-year">' + y + ' 年 <span>' + groups[y].length + ' 张</span></div>';
			groups[y].forEach(e => {
				const key = entryKey(e);
				const cls = 'pp-tl' + (state.selectMode ? ' selectable' : '') + (state.selected.has(key) ? ' selected' : '');
				html += '<div class="' + cls + '" data-entry="' + key + '"><span class="pp-select-tick">✓</span>'
					+ '<div class="pp-tl-thumb">' + (state.tlPhoto ? photoHTML(e) : imgTag(e.crop, 'pp-crop')) + '</div>'
					+ '<div class="pp-tl-main"><div class="pp-tl-top"><span class="pp-idx2">第 ' + e.index + ' 张</span><span>' + esc(e.date) + '</span></div>'
					+ '<div class="pp-tl-title">' + esc(e.noteTitle) + '</div>'
					+ '<p class="pp-excerpt">' + esc(e.excerpt) + '</p>'
					+ '<button class="pp-link" data-entry="' + key + '">看原图 / 日记上下文 →</button></div></div>';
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
			+ '<div class="pp-modal-img-wrap"><div class="pp-modal-photo">' + imgTag(e.thumb) + '<div class="pp-face-box" style="left:' + e.face.x + '%;top:' + e.face.y + '%;width:' + e.face.w + '%;height:' + e.face.h + '%"></div></div></div>'
			+ '<div class="pp-modal-bar"><button data-nav="' + entryKey(prev) + '">← 上一张</button><span>' + (idx + 1) + ' / ' + list.length + '</span><button data-nav="' + entryKey(next) + '">下一张 →</button></div>'
			+ '<div class="pp-modal-info"><button class="pp-modal-close" data-close title="关闭">✕</button>'
			+ '<div class="pp-modal-meta">人物 ' + esc(state.names[p.id]) + ' · 第 ' + e.index + ' 张</div>'
			+ '<div class="pp-modal-title">' + esc(e.noteTitle) + '</div>'
			+ '<div class="pp-modal-meta">' + esc(e.date) + ' · 这篇日记里的第 ' + e.index + ' 张</div>'
			+ '<blockquote class="pp-modal-quote">' + esc(e.excerpt) + '</blockquote>'
			+ '<div class="pp-modal-desc"><b>我对 ' + esc(state.names[p.id]) + ' 的描述：</b><br>' + esc(state.descs[p.id] || '（还没写）') + '</div>'
			+ '<div class="pp-modal-actions"><button class="pp-btn primary" data-open-note="' + e.noteId + '">打开原日记</button><button class="pp-btn" data-use-avatar="' + entryKey(e) + '">用这张脸做头像</button><button class="pp-btn" data-transfer-entry="' + entryKey(e) + '">转移归属…</button><button class="pp-btn" data-close>关闭</button></div>'
			+ '</div></div></div>';
	}
	function avatarPickerHTML() {
		if (!state.avatarPickerFor) return '';
		const p = byId[state.avatarPickerFor]; if (!p) return '';
		const list = entriesFor(p.id, 'all');
		const current = p.cover || '';
		return '<div class="pp-modal pp-avatar-modal" data-avatar-backdrop><div class="pp-avatar-card">'
			+ '<div class="pp-avatar-head"><b>更换 ' + esc(state.names[p.id]) + ' 的头像</b><span>从 TA 的照片里点选一张脸</span><button class="pp-modal-close" data-close-avatar title="关闭">✕</button></div>'
			+ '<div class="pp-avatar-grid">' + list.map(e => '<button type="button" class="pp-avatar-choice ' + (current === e.crop ? 'on' : '') + '" data-set-avatar="' + entryKey(e) + '" title="第 ' + e.index + ' 张 · ' + esc(e.date) + '">' + imgTag(e.crop) + '<span>第 ' + e.index + ' 张</span></button>').join('') + '</div>'
			+ '</div></div>';
	}
	function transferModalHTML() {
		if (!state.transfer) return '';
		const tr = state.transfer; const source = byId[tr.sourceId]; if (!source) return '';
		const others = PEOPLE.filter(x => x.id !== source.id);
		const hiddenCount = others.filter(x => x.hidden).length;
		const showHidden = !!tr.showHidden;
		return '<div class="pp-modal pp-transfer-modal" data-transfer-backdrop><div class="pp-transfer-card">'
			+ '<div class="pp-avatar-head"><b>把 ' + tr.resIds.length + ' 张照片转给谁？</b><span>从「' + esc(state.names[source.id]) + '」中移出这些脸</span><button class="pp-modal-close" data-close-transfer title="关闭">✕</button></div>'
			+ '<div class="pp-transfer-new"><input data-transfer-name maxlength="30" placeholder="新人物名字（如：女儿/妈妈；留空之后改）" value=""><button type="button" class="pp-btn primary" data-transfer-new>＋ 新建人物并转移</button></div>'
			+ (hiddenCount ? '<button type="button" class="pp-show-hidden-btn' + (showHidden ? ' on' : '') + '" data-transfer-toggle-hidden>' + (showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + hiddenCount + '）</button>' : '')
			+ '<div class="pp-transfer-list">' + others.map(x => '<button type="button" class="pp-transfer-person" data-transfer-target="' + x.id + '" data-person-hidden="' + (x.hidden ? '1' : '0') + '"' + (x.hidden && !showHidden ? ' style="display:none"' : '') + '>' + imgTag(x.cover) + '<span class="nm">' + esc(state.names[x.id]) + '</span><span class="cn">' + x.count + ' 张' + (x.hidden ? ' · 已屏蔽' : '') + '</span></button>').join('') + '</div>'
			+ (tr.error ? '<div class="pp-transfer-error">' + esc(tr.error) + '</div>' : '')
			+ '<div class="pp-transfer-foot"><button type="button" class="pp-btn" data-close-transfer>取消</button></div>'
			+ '</div></div>';
	}
	function selectionBarHTML() {
		if (!state.selectMode || state.transfer) return '';
		const n = state.selected.size;
		return '<div class="pp-select-bar"><span>已选 <b class="pp-sel-count">' + n + '</b> 张</span>'
			+ '<button type="button" data-select-all>全选当前</button>'
			+ '<button type="button" data-select-clear>清空</button>'
			+ '<button type="button" class="primary" data-select-transfer' + (n ? '' : ' disabled') + '>转移到…</button>'
			+ '<button type="button" data-select-cancel>取消</button></div>';
	}
	function relationModalHTML() {
		const rm = state.relationModal; if (!rm) return '';
		const subject = byId[rm.subjectId]; if (!subject) return '';
		const subjName = state.names[subject.id] || subject.name;
		if (!rm.targetId) {
			const others = PEOPLE.filter(x => x.id !== subject.id);
			const hiddenCount = others.filter(x => x.hidden).length;
			const showHidden = !!rm.showHidden;
			return '<div class="pp-modal pp-transfer-modal" data-rel-backdrop><div class="pp-transfer-card">'
				+ '<div class="pp-avatar-head"><b>给「' + esc(subjName) + '」添加社会关系</b><span>先选择对方是谁</span><button class="pp-modal-close" data-close-rel title="关闭">✕</button></div>'
				+ '<div class="pp-transfer-new"><input data-rel-search placeholder="筛选人物姓名…" value=""></div>'
				+ (hiddenCount ? '<button type="button" class="pp-show-hidden-btn' + (showHidden ? ' on' : '') + '" data-rel-toggle-hidden>' + (showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + hiddenCount + '）</button>' : '')
				+ '<div class="pp-transfer-list">' + others.map(x => {
					const nm = state.names[x.id] || x.name;
					return '<button type="button" class="pp-transfer-person pp-rel-person" data-rel-target="' + x.id + '" data-person-hidden="' + (x.hidden ? '1' : '0') + '" data-search="' + esc((nm + ' ' + x.id).toLowerCase()) + '"' + (x.hidden && !showHidden ? ' style="display:none"' : '') + '>' + imgTag(x.cover) + '<span class="nm">' + esc(nm) + '</span><span class="cn">' + x.count + ' 张' + (x.hidden ? ' · 已屏蔽' : '') + '</span></button>';
				}).join('') + '</div>'
				+ '<div class="pp-transfer-foot"><button type="button" class="pp-btn" data-close-rel>取消</button></div>'
				+ '</div></div>';
		}
		const target = byId[rm.targetId]; if (!target) return '';
		const targetName = state.names[target.id] || target.name;
		return '<div class="pp-modal pp-transfer-modal" data-rel-backdrop><div class="pp-transfer-card">'
			+ '<div class="pp-avatar-head"><b>' + esc(subjName) + ' ↔ ' + esc(targetName) + '</b><span>填写双方的称呼</span><button class="pp-modal-close" data-close-rel title="关闭">✕</button></div>'
			+ '<div class="pp-rel-pair">' + imgTag(subject.cover) + '<b>' + esc(subjName) + '</b><span>↔</span>' + imgTag(target.cover) + '<b>' + esc(targetName) + '</b></div>'
			+ '<div class="pp-rel-form">'
			+ '<div class="pp-rel-row-inline"><span class="lbl">' + esc(targetName) + ' 是 TA 的</span><input data-rel-current list="pp-rel-presets" maxlength="30" value="' + esc(rm.labelCurrent || '') + '" placeholder="如：爸爸、妈妈、朋友" autocomplete="off"></div>'
			+ '<div class="pp-rel-row-inline"><span class="lbl">TA 是 ' + esc(targetName) + ' 的</span><input data-rel-other list="pp-rel-presets" maxlength="30" value="' + esc(rm.labelOther || '') + '" placeholder="如：儿子、女儿、朋友（可留空）" autocomplete="off" data-auto="' + (rm.labelAuto ? '1' : '0') + '"></div>'
			+ '<datalist id="pp-rel-presets">' + REL_PRESETS.map(x => '<option value="' + esc(x.label) + '"></option>').join('') + '</datalist>'
			+ '<div class="pp-rel-hint">第一行 = 「' + esc(targetName) + ' 是 ' + esc(subjName) + ' 的谁」；第二行 = 「' + esc(subjName) + ' 是 ' + esc(targetName) + ' 的谁」。填第一行预设词会自动带出第二行，可以改。</div>'
			+ '</div>'
			+ (rm.error ? '<div class="pp-rel-error">' + esc(rm.error) + '</div>' : '')
			+ '<div class="pp-rel-foot"><button type="button" class="pp-btn" data-rel-back>← 返回重选</button><button type="button" class="pp-btn" data-close-rel>取消</button><button type="button" class="pp-btn primary" data-rel-save>保存关系</button></div>'
			+ '</div></div>';
	}
	function networkHTML(p) {
		const rels = relationsFor(p.id);
		const neighbors = [];
		const seen = new Set();
		for (const r of rels) { if (!seen.has(r.otherId) && byId[r.otherId]) { seen.add(r.otherId); neighbors.push(r); } }
		let html = '<div class="pp-net-tools"><span class="pp-hint">以「' + esc(state.names[p.id]) + '」为中心 · ' + rels.length + ' 条关系 · 保存在本地，不改原日记</span><button type="button" class="pp-chip pp-select-enter" data-rel-add>＋ 添加关系</button></div>';
		if (!neighbors.length) {
			html += '<div class="pp-net-empty">还没有关系。点「＋ 添加关系」，把 TA 的家人、朋友、同学等连接起来。<br>每条关系都会保存双方各自的称呼，例如「王旻 是 王弘宇 的 爸爸」「王弘宇 是 王旻 的 子女」。</div>';
		} else {
			const n = neighbors.length;
			const pos = [];
			if (n <= 12) {
				for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / n; pos.push({ x: 50 + 38 * Math.cos(a), y: 50 + 35 * Math.sin(a) }); }
			} else {
				const outer = Math.min(n, 16), inner = n - outer;
				for (let i = 0; i < outer; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / outer; pos.push({ x: 50 + 41 * Math.cos(a), y: 50 + 39 * Math.sin(a) }); }
				for (let i = 0; i < inner; i++) { const a = -Math.PI / 2 + (i + 0.5) * 2 * Math.PI / inner; pos.push({ x: 50 + 23 * Math.cos(a), y: 50 + 22 * Math.sin(a) }); }
			}
			let lines = '', nodes = '';
			neighbors.forEach((r, i) => {
				const posi = pos[i]; const other = byId[r.otherId];
				lines += '<line class="pp-net-line" x1="50" y1="50" x2="' + posi.x.toFixed(2) + '" y2="' + posi.y.toFixed(2) + '"></line>';
				nodes += '<button type="button" class="pp-net-node" data-net-person="' + r.otherId + '" style="left:' + posi.x.toFixed(2) + '%;top:' + posi.y.toFixed(2) + '%" title="打开 ' + esc(state.names[r.otherId]) + '">' + imgTag(other.cover) + '<span class="nm">' + esc(state.names[r.otherId]) + '</span>' + (r.myLabel ? '<span class="rel">' + esc(r.myLabel) + '</span>' : '') + '</button>';
			});
			html += '<div class="pp-net-stage"><svg class="pp-net-lines" viewBox="0 0 100 100" preserveAspectRatio="none">' + lines + '</svg>'
				+ '<div class="pp-net-node pp-net-center" style="left:50%;top:50%">' + imgTag(p.cover) + '<span class="nm">' + esc(state.names[p.id]) + '</span></div>' + nodes + '</div>';
		}
		html += '<div class="pp-rel-section-head"><span>与「' + esc(state.names[p.id]) + '」的关系（' + rels.length + '）</span><button type="button" class="pp-chip" data-rel-add>＋ 添加关系</button></div>';
		if (rels.length) {
			html += '<div class="pp-rel-list">' + rels.map(r => {
				const other = byId[r.otherId] || { cover: '', name: r.otherId };
				return '<div class="pp-rel-row">' + imgTag(other.cover)
					+ '<div class="pp-rel-who"><button type="button" class="pp-rel-name" data-net-person="' + r.otherId + '">' + esc(state.names[r.otherId] || other.name) + '</button>'
					+ '<span class="pp-rel-label">' + esc(r.myLabel || '（未填我的称呼）') + ' · TA 是对方的 ' + esc(r.otherLabel || '—') + '</span></div>'
					+ '<div class="pp-rel-actions"><button type="button" data-rel-edit="' + r.otherId + '">编辑</button><button type="button" class="danger" data-rel-delete="' + r.relation.id + '">' + (state.relConfirmDelete === r.relation.id ? '确认移除？' : '移除') + '</button></div></div>';
			}).join('') + '</div>';
		}
		return html;
	}
	function render() {
		if (!pageApp) return;
		const p = byId[state.sel] || PEOPLE[0];
		const view = state.view === 'timeline' ? 'timeline' : (state.view === 'network' ? 'network' : 'wall');
		const subTitle = view === 'network' ? '关系网络 · 本地配置，不写回日记' : ((view === 'wall' ? '照片墙' : '时间线') + ' · 本地索引，不复制原图');
		pageApp.innerHTML =
			'<div class="pp-head"><div class="pp-head-title">👤 人物 <span class="pp-sub">' + subTitle + '</span></div>'
			+ '<div class="pp-head-actions"><div class="pp-seg"><button data-view="wall" class="' + (view === 'wall' ? 'on' : '') + '">照片墙</button><button data-view="timeline" class="' + (view === 'timeline' ? 'on' : '') + '">时间线</button><button data-view="network" class="' + (view === 'network' ? 'on' : '') + '">关系网络</button></div>'
			+ '<button class="pp-chip pp-back" data-close-page title="关闭人物页，回到笔记">返回笔记</button></div></div>'
			+ '<div class="pp-body"><main class="pp-main">' + headerHTML(p) + (view === 'network' ? '' : toolbarHTML(p)) + (view === 'network' ? networkHTML(p) : (view === 'wall' ? wallHTML(p) : timelineHTML(p))) + '</main></div>'
			+ modalHTML()
			+ avatarPickerHTML()
			+ transferModalHTML()
			+ relationModalHTML()
			+ selectionBarHTML()
			+ '<div class="pp-toast" id="ppToast"></div>';
		hydrateAssets(pageRoot);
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
		return '<div class="jps-row-wrap"><div class="jps-row ' + (active ? 'active' : '') + '" data-sidebar-person="' + p.id + '" role="treeitem" tabindex="0" title="' + esc(name) + ' 的照片">'
			+ imgTag(p.cover)
			+ '<span class="jps-name">' + esc(name) + pending + '</span>'
			+ '<span class="jps-num">' + p.count + '</span>'
			+ '<button type="button" class="jps-more" data-person-menu="' + p.id + '" title="移动到文件夹 / 关联 / 屏蔽" aria-label="管理 ' + esc(name) + '">⋯</button>'
			+ '</div></div>';
	}

	function folderGroupHTML(fid, title, members, isReal) {
		const key = fid || '__unfiled';
		const collapsed = !!state.collapsedFolders[key];
		let html = '<div class="jps-folder"><div class="jps-folder-head">'
			+ '<button type="button" class="jps-folder-toggle" data-folder-toggle="' + esc(key) + '" aria-expanded="' + (!collapsed) + '"><span class="jps-chev2">' + (collapsed ? '▸' : '▾') + '</span>' + ICON_FOLDER + '<span class="jps-folder-name">' + esc(title) + '</span><span class="jps-num">' + members.length + '</span></button>'
			+ (isReal ? '<button type="button" class="jps-more" data-folder-menu="' + fid + '" title="重命名 / 删除文件夹" aria-label="管理文件夹 ' + esc(title) + '">⋯</button>' : '')
			+ '</div>';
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
			html += '<div class="jps-list">' + hid.map(p => '<div class="jps-row jps-hidden-row">' + imgTag(p.cover) + '<span class="jps-name">' + esc(state.names[p.id]) + '</span><button type="button" class="jps-restore" data-restore-person="' + p.id + '">恢复</button></div>').join('') + '</div>';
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
		const tagsOpen = state.tagsExpanded && state.tags.length > 0;
		const prevJps = sidebarRoot.querySelector('.jps');
		const prevScroll = prevJps ? prevJps.scrollTop : 0;
		let html = '<style>' + SIDEBAR_CSS + '</style><div class="jps">';
		// 标签：与人物一起固定在侧栏底部
		html += '<section class="jps-sec jps-sec-tags"><button type="button" class="jps-header" data-sidebar-toggle="tags" aria-expanded="' + tagsOpen + '"><span class="jps-ic">' + ICON_TAG + '</span><span class="jps-title">标签</span><span class="jps-count">' + state.tags.length + '</span><span class="jps-chev">' + (tagsOpen ? '▾' : '▸') + '</span></button>';
		if (tagsOpen) {
			html += '<div class="jps-list jps-tag-list">' + (state.tags.length ? state.tags.map(t => '<button type="button" class="jps-tag-row" data-tag-id="' + esc(t.id) + '" title="查看标签：' + esc(t.title) + '">' + ICON_TAG + '<span>' + esc(t.title) + '</span></button>').join('') : '<div class="jps-empty-folder">暂无标签</div>') + '</div>';
		}
		html += '</section>';
		// 人物：分组文件夹 + 屏蔽管理
		html += '<section class="jps-sec jps-sec-people"><div class="jps-headrow"><button type="button" class="jps-header" data-sidebar-toggle="people" aria-expanded="' + (!state.sidebarCollapsed) + '"><span class="jps-ic">' + ICON_PEOPLE + '</span><span class="jps-title">人物</span><span class="jps-count">' + visCount + '</span><span class="jps-chev">' + (state.sidebarCollapsed ? '▸' : '▾') + '</span></button><button type="button" class="jps-add" data-sidebar-action="newFolder" title="新建文件夹" aria-label="新建人物文件夹">＋</button></div>';
		if (!state.sidebarCollapsed) {
			html += folderInputHTML() + peopleTreeHTML();
		}
		html += '</section></div>';
		sidebarRoot.innerHTML = html;
		if (prevScroll) {
			const jps = sidebarRoot.querySelector('.jps');
			if (jps) jps.scrollTop = prevScroll;
		}
		hydrateAssets(sidebarRoot);
		if (state.input) {
			const inp = sidebarRoot.querySelector('[data-folder-input]');
			if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
		}
	}

	function assignPerson(pid, fid) {
		const p = byId[pid]; if (!p) return;
		const prev = p.folder || '';
		p.folder = fid || '';
		closePopup();
		renderSidebar();
		post({ type: 'savePerson', id: pid, folder: p.folder }).then(res => {
			if (!res || !res.ok) { p.folder = prev; renderSidebar(); }
		}).catch(() => { p.folder = prev; renderSidebar(); });
	}
	function setPersonHidden(pid, hidden) {
		const p = byId[pid]; if (!p) return;
		p.hidden = !!hidden;
		closePopup();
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
		if (state.confirmFolderDelete !== fid) { state.confirmFolderDelete = fid; renderPopup(); return; }
		state.confirmFolderDelete = null;
		closePopup();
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
		const dataKeys = ['sidebarPerson', 'sidebarToggle', 'sidebarAction', 'personMenu', 'folderMenu', 'restorePerson', 'inputOk', 'inputCancel', 'folderToggle', 'hiddenToggle', 'tagId'];
		for (const el of path) {
			if (el && el.dataset && dataKeys.some(k => el.dataset[k] !== undefined)) { t = el; break; }
		}
		if (!t) return;
		const d = t.dataset;
		if (d.personMenu !== undefined) {
			const same = state.popup && state.popup.kind === 'person' && state.popup.id === d.personMenu;
			if (same) closePopup(); else openPopup('person', d.personMenu, t);
			return;
		}
		if (d.folderMenu !== undefined) {
			const same = state.popup && state.popup.kind === 'folder' && state.popup.id === d.folderMenu;
			if (same) closePopup(); else openPopup('folder', d.folderMenu, t);
			return;
		}
		if (d.restorePerson !== undefined) { setPersonHidden(d.restorePerson, false); return; }
		if (d.inputOk !== undefined) { submitFolderInput(); return; }
		if (d.inputCancel !== undefined) { state.input = null; renderSidebar(); return; }
		if (d.sidebarAction === 'newFolder') { closePopup(); state.sidebarCollapsed = false; state.input = { kind: 'addFolder', assignTo: null, value: '', error: '' }; renderSidebar(); return; }
		if (d.sidebarToggle === 'tags') { state.tagsExpanded = !state.tagsExpanded; try { localStorage.setItem('joplinPeopleTagsExpanded', state.tagsExpanded ? '1' : '0'); } catch (e) {} renderSidebar(); return; }
		if (d.sidebarToggle === 'people') { closePopup(); state.sidebarCollapsed = !state.sidebarCollapsed; try { localStorage.setItem('joplinPeopleSidebarCollapsed', state.sidebarCollapsed ? '1' : '0'); } catch (e) {} state.input = null; renderSidebar(); return; }
		if (d.folderToggle !== undefined) { state.collapsedFolders[d.folderToggle] = !state.collapsedFolders[d.folderToggle]; persistCollapsedFolders(); renderSidebar(); return; }
		if (d.hiddenToggle !== undefined) { state.hiddenExpanded = !state.hiddenExpanded; try { localStorage.setItem('joplinPeopleHiddenExpanded', state.hiddenExpanded ? '1' : '0'); } catch (e) {} renderSidebar(); return; }
		if (d.tagId !== undefined) { post({ type: 'openTag', tagId: d.tagId }); closePage(); return; }
		if (d.sidebarPerson !== undefined) { closePopup(); openPage(d.sidebarPerson); return; }
	}

	// ---------- floating popover menus (do not push the sidebar list) ----------
	function ensureMenuHost() {
		if (menuHost && menuHost.isConnected && menuRoot) return;
		menuHost = hostDoc.createElement('div');
		menuHost.id = 'joplin-people-popup-host';
		menuHost.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;display:none;';
		hostDoc.body.appendChild(menuHost);
		menuRoot = menuHost.attachShadow({ mode: 'open' });
		menuHost.addEventListener('click', onPopupClick);
		menuRoot.addEventListener('input', onPopupInput);
	}
	function closePopup() {
		state.popup = null; state.confirmFolderDelete = null;
		if (menuHost) menuHost.style.display = 'none';
	}
	function openPopup(kind, id, anchorEl) {
		const r = anchorEl.getBoundingClientRect();
		state.popup = { kind, id, anchor: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } };
		state.confirmFolderDelete = null;
		ensureMenuHost();
		renderPopup();
	}
	function renderPopup() {
		if (!menuRoot) return;
		const popup = state.popup;
		if (!popup) { if (menuHost) menuHost.style.display = 'none'; return; }
		let inner = '';
		if (popup.kind === 'person') {
			const p = byId[popup.id]; if (!p) { closePopup(); return; }
			const fid = p.folder || '';
			const opts = [{ id: '', name: '未分组' }].concat(state.folders.map(f => ({ id: f.id, name: f.name })));
			inner = '<div class="jpm-label">移到文件夹</div><div class="jpm-opts">'
				+ opts.map(o => '<button type="button" class="jpm-opt ' + (fid === o.id ? 'on' : '') + '" data-assign="' + p.id + '" data-folder="' + esc(o.id) + '">' + esc(o.name) + '</button>').join('')
				+ '</div><button type="button" class="jpm-action" data-new-folder-for="' + p.id + '">＋ 新建文件夹并移入…</button>'
				+ '<div class="jpm-sep"></div>'
				+ '<button type="button" class="jpm-action accent" data-merge-person="' + p.id + '">关联到另一人物（同一人）…</button>'
				+ '<button type="button" class="jpm-action danger" data-hide-person="' + p.id + '">屏蔽此人（收进“已屏蔽”）</button>'
				+ '<button type="button" class="jpm-action muted" data-popup-close>取消</button>';
		} else if (popup.kind === 'merge') {
			const src = byId[popup.id]; if (!src) { closePopup(); return; }
			const others = PEOPLE.filter(x => x.id !== src.id);
			const hiddenCount = others.filter(x => x.hidden).length;
			const showHidden = !!popup.showHidden;
			const query = popup.query || '';
			inner = '<div class="jpm-title">把“' + esc(state.names[src.id]) + '”关联为同一人</div>'
				+ '<div class="jpm-sub">选择要合并到的另一个人物：照片合并到对方，这一行移除；原数据会留一份本地备份。</div>'
				+ '<input type="search" class="jpm-search" data-merge-search maxlength="30" placeholder="搜索人物姓名…" value="' + esc(query) + '" autocomplete="off">'
				+ (hiddenCount ? '<button type="button" class="jpm-toggle' + (showHidden ? ' on' : '') + '" data-merge-toggle-hidden>' + (showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + hiddenCount + '）</button>' : '')
				+ '<div class="jpm-people">' + others.map(x => '<button type="button" class="jpm-person" data-merge-into="' + x.id + '" data-person-hidden="' + (x.hidden ? '1' : '0') + '" data-search="' + esc((state.names[x.id] + ' ' + x.id).toLowerCase()) + '"' + (x.hidden && !showHidden ? ' style="display:none"' : '') + '>' + imgTag(x.cover) + '<span class="nm">' + esc(state.names[x.id]) + '</span><span class="cn">' + x.count + ' 张</span></button>').join('') + '</div>'
				+ '<div class="jpm-empty" hidden>没有匹配的人物</div>'
				+ (popup.error ? '<div class="jpm-error">' + esc(popup.error) + '</div>' : '')
				+ '<button type="button" class="jpm-action muted" data-popup-back="' + src.id + '">← 返回</button>'
				+ '<button type="button" class="jpm-action muted" data-popup-close>取消</button>';
		} else if (popup.kind === 'folder') {
			const f = folderById(popup.id); if (!f) { closePopup(); return; }
			inner = '<div class="jpm-title">' + esc(f.name) + '</div>'
				+ '<button type="button" class="jpm-action" data-rename-folder="' + f.id + '">重命名文件夹…</button>'
				+ '<button type="button" class="jpm-action danger" data-delete-folder="' + f.id + '">' + (state.confirmFolderDelete === f.id ? '确认删除？人物会回到未分组' : '删除文件夹（人物回到未分组）') + '</button>'
				+ '<button type="button" class="jpm-action muted" data-popup-close>取消</button>';
		}
		menuRoot.innerHTML = '<style>' + POPUP_CSS + '</style><div class="jpm">' + inner + '</div>';
		menuHost.style.display = 'block';
		hydrateAssets(menuRoot);
		if (popup.kind === 'merge') {
			filterMergeRows();
			if (!popup._focused) {
				popup._focused = true;
				const inp = menuRoot.querySelector('[data-merge-search]');
				if (inp) { try { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
			}
		}
		const jpm = menuRoot.querySelector('.jpm');
		const r = jpm.getBoundingClientRect();
		const vw = hostDoc.documentElement.clientWidth || hostWin.innerWidth;
		const vh = hostDoc.documentElement.clientHeight || hostWin.innerHeight;
		let left = Math.min(popup.anchor.left, vw - r.width - 8);
		if (left < 8) left = 8;
		let top = popup.anchor.bottom + 3;
		if (top + r.height > vh - 8) top = popup.anchor.top - r.height - 3;
		if (top < 8) top = 8;
		menuHost.style.left = left + 'px';
		menuHost.style.top = top + 'px';
	}
	function filterMergeRows() {
		const popup = state.popup; if (!popup || popup.kind !== 'merge' || !menuRoot) return;
		const q = String(popup.query || '').trim().toLowerCase();
		let shown = 0;
		for (const btn of menuRoot.querySelectorAll('.jpm-person')) {
			const hid = btn.dataset.personHidden === '1';
			const match = !q || (btn.dataset.search || '').includes(q);
			const vis = match && (!hid || !!popup.showHidden);
			btn.style.display = vis ? '' : 'none';
			if (vis) shown++;
		}
		const empty = menuRoot.querySelector('.jpm-empty');
		if (empty) empty.hidden = shown > 0;
	}
	function onPopupInput(ev) {
		const popup = state.popup;
		if (!popup || popup.kind !== 'merge') return;
		if (ev.target && ev.target.matches && ev.target.matches('[data-merge-search]')) {
			popup.query = ev.target.value;
			filterMergeRows();
		}
	}
	function onPopupClick(ev) {
		const path = ev.composedPath ? ev.composedPath() : [];
		const keys = ['assign', 'newFolderFor', 'hidePerson', 'mergeInto', 'mergePerson', 'mergeToggleHidden', 'popupBack', 'popupClose', 'renameFolder', 'deleteFolder'];
		let t = null;
		for (const el of path) { if (el && el.dataset && keys.some(k => el.dataset[k] !== undefined)) { t = el; break; } }
		if (!t) return;
		const d = t.dataset;
		const popup = state.popup;
		if (d.popupClose !== undefined) { closePopup(); return; }
		if (d.popupBack !== undefined) { state.popup = { kind: 'person', id: d.popupBack, anchor: popup.anchor }; state.confirmFolderDelete = null; renderPopup(); return; }
		if (d.assign !== undefined) { assignPerson(d.assign, d.folder || ''); return; }
		if (d.newFolderFor !== undefined) { closePopup(); state.input = { kind: 'addFolder', assignTo: d.newFolderFor, value: '', error: '' }; renderSidebar(); return; }
		if (d.hidePerson !== undefined) { closePopup(); setPersonHidden(d.hidePerson, true); return; }
		if (d.mergePerson !== undefined) { state.popup = { kind: 'merge', id: d.mergePerson, anchor: popup.anchor, query: '', showHidden: false, error: '' }; renderPopup(); return; }
		if (d.mergeToggleHidden !== undefined) {
			popup.showHidden = !popup.showHidden;
			const n = menuRoot.querySelectorAll('.jpm-person[data-person-hidden="1"]').length;
			t.textContent = (popup.showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + n + '）';
			t.classList.toggle('on', popup.showHidden);
			filterMergeRows();
			return;
		}
		if (d.mergeInto !== undefined) { mergePeople(popup.id, d.mergeInto); return; }
		if (d.renameFolder !== undefined) { const f = folderById(d.renameFolder); closePopup(); state.input = { kind: 'renameFolder', folderId: d.renameFolder, value: f ? f.name : '', error: '' }; renderSidebar(); return; }
		if (d.deleteFolder !== undefined) { deleteFolder(d.deleteFolder); return; }
	}

	function mergePeople(sourceId, targetId) {
		const src = byId[sourceId], tgt = byId[targetId];
		if (!src || !tgt || sourceId === targetId) return;
		post({ type: 'mergePerson', sourceId, targetId }).then(res => {
			if (!res || !res.ok) {
				if (state.popup && state.popup.kind === 'merge') { state.popup.error = (res && res.error) || '合并失败'; renderPopup(); }
				return;
			}
			const tgtEntries = ENTRIES.filter(e => e.person === targetId);
			const srcEntries = ENTRIES.filter(e => e.person === sourceId);
			// Union photos by resource id: source clusters often contain photos already
			// in the target cluster (in this dataset all 4 of G were inside C).
			const entryKeyOf = e => e.resId || e.thumb || ((e.noteId || '') + '#' + e.index);
			const seen = new Set(tgtEntries.map(entryKeyOf));
			const dropped = new Set();
			for (const e of srcEntries) {
				const k = entryKeyOf(e);
				if (seen.has(k)) { dropped.add(e); continue; }
				seen.add(k);
				e.person = targetId;
				tgtEntries.push(e);
			}
			for (let i = ENTRIES.length - 1; i >= 0; i--) { if (dropped.has(ENTRIES[i])) ENTRIES.splice(i, 1); }
			tgtEntries.sort((a, b) => String(a.year).localeCompare(String(b.year)) || (a.index - b.index));
			tgtEntries.forEach((e, i) => { e.person = targetId; e.index = i + 1; });
			tgt.count = tgtEntries.length;
			tgt.diaryCount = new Set(tgtEntries.map(e => e.noteId)).size;
			tgt.years = Array.from(new Set(tgtEntries.map(e => String(e.year)))).sort();
			if (!tgt.folder && src.folder) tgt.folder = src.folder;
			const sd = String(state.descs[sourceId] || '').trim(), td = String(state.descs[targetId] || '').trim();
			if (sd) state.descs[targetId] = td && !td.includes(sd) ? (td + '\n' + sd) : (td || sd);
			state.pending[targetId] = !!(state.pending[targetId] && state.pending[sourceId]);
			tgt.hidden = !!(tgt.hidden && src.hidden);
			tgt.pending = state.pending[targetId];
			tgt.description = state.descs[targetId];
			if (state.sel === sourceId) { state.sel = targetId; try { localStorage.setItem('joplinPeopleSelected', state.sel); } catch (e) {} }
			if (state.avatarPickerFor === sourceId) state.avatarPickerFor = targetId;
			const pi = PEOPLE.findIndex(p => p.id === sourceId); if (pi >= 0) PEOPLE.splice(pi, 1);
			delete byId[sourceId]; delete state.names[sourceId]; delete state.pending[sourceId]; delete state.descs[sourceId];
			state.modalKey = null;
			closePopup(); renderSidebar();
			if (state.pageOpen) render();
		}).catch(() => {
			if (state.popup && state.popup.kind === 'merge') { state.popup.error = '合并失败，请重试'; renderPopup(); }
		});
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
		const t = ev.target.closest('[data-view],[data-year],[data-entry],[data-tl-order],[data-tl-mode],[data-close],[data-nav],[data-open-note],[data-modal-backdrop],[data-close-page],[data-avatar-picker],[data-avatar-backdrop],[data-close-avatar],[data-set-avatar],[data-use-avatar],[data-select-enter],[data-select-all],[data-select-clear],[data-select-transfer],[data-select-cancel],[data-transfer-entry],[data-transfer-backdrop],[data-close-transfer],[data-transfer-target],[data-transfer-new],[data-net-person],[data-rel-add],[data-rel-target],[data-rel-back],[data-rel-save],[data-close-rel],[data-rel-backdrop],[data-rel-edit],[data-rel-delete],[data-transfer-toggle-hidden],[data-rel-toggle-hidden]');
		if (!t) return;
		if (t.hasAttribute('data-transfer-backdrop') && ev.target === t) { closeTransfer(); return; }
		if (t.hasAttribute('data-rel-backdrop') && ev.target === t) { state.relationModal = null; state.relConfirmDelete = null; render(); return; }
		if (t.hasAttribute('data-modal-backdrop') && ev.target === t) { state.modalKey = null; render(); return; }
		if (t.hasAttribute('data-avatar-backdrop') && ev.target === t) { state.avatarPickerFor = null; render(); return; }
		if (t.dataset.transferToggleHidden !== undefined) {
			const tr = state.transfer; if (tr) {
				tr.showHidden = !tr.showHidden;
				for (const b of pageApp.querySelectorAll('[data-transfer-target]')) b.style.display = (b.dataset.personHidden === '1' && !tr.showHidden) ? 'none' : '';
				t.textContent = (tr.showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + pageApp.querySelectorAll('[data-transfer-target][data-person-hidden="1"]').length + '）';
				t.classList.toggle('on', tr.showHidden);
			}
			return;
		}
		if (t.dataset.relToggleHidden !== undefined) {
			const rm = state.relationModal; if (rm) {
				rm.showHidden = !rm.showHidden;
				applyRelTargetFilter();
				t.textContent = (rm.showHidden ? '隐藏已屏蔽' : '显示已屏蔽') + '（' + pageApp.querySelectorAll('.pp-rel-person[data-person-hidden="1"]').length + '）';
				t.classList.toggle('on', rm.showHidden);
			}
			return;
		}
		if (t.dataset.closeRel !== undefined) { state.relationModal = null; state.relConfirmDelete = null; render(); return; }
		if (t.dataset.relAdd !== undefined) { openRelationModal(null); return; }
		if (t.dataset.relTarget !== undefined) { openRelationModal(t.dataset.relTarget); return; }
		if (t.dataset.relEdit !== undefined) { openRelationModal(t.dataset.relEdit); return; }
		if (t.dataset.relBack !== undefined) { if (state.relationModal) { state.relationModal.targetId = null; state.relationModal.labelCurrent = ''; state.relationModal.labelOther = ''; state.relationModal.labelAuto = true; state.relationModal.error = ''; render(); } return; }
		if (t.dataset.relSave !== undefined) { saveRelationFromModal(); return; }
		if (t.dataset.relDelete !== undefined) { deleteRelationById(t.dataset.relDelete); return; }
		if (t.dataset.netPerson !== undefined) { openPage(t.dataset.netPerson); return; }
		if (t.dataset.transferEntry !== undefined) { openTransferForEntry(t.dataset.transferEntry); return; }
		if (t.dataset.closeTransfer !== undefined) { closeTransfer(); return; }
		if (t.dataset.transferTarget !== undefined) { submitTransfer(t.dataset.transferTarget, ''); return; }
		if (t.dataset.transferNew !== undefined) { const inp = pageApp.querySelector('[data-transfer-name]'); submitTransfer(null, inp ? inp.value : ''); return; }
		if (t.dataset.selectEnter !== undefined) { startSelectMode(); return; }
		if (t.dataset.selectAll !== undefined) { const p = byId[state.sel] || PEOPLE[0]; const list = state.view === 'timeline' ? timelineEntries(p.id, state.year) : entriesFor(p.id, state.year); state.selected = new Set(list.map(entryKey)); rerenderKeepScroll(); return; }
		if (t.dataset.selectClear !== undefined) { state.selected = new Set(); rerenderKeepScroll(); return; }
		if (t.dataset.selectCancel !== undefined) { exitSelectMode(); return; }
		if (t.dataset.selectTransfer !== undefined) { openTransferForSelection(); return; }
		if (t.dataset.avatarPicker !== undefined) { state.avatarPickerFor = t.dataset.avatarPicker; state.modalKey = null; render(); return; }
		if (t.dataset.closeAvatar !== undefined) { state.avatarPickerFor = null; render(); return; }
		if (t.dataset.setAvatar !== undefined) { setAvatarFromEntry(t.dataset.setAvatar); return; }
		if (t.dataset.useAvatar !== undefined) { setAvatarFromEntry(t.dataset.useAvatar); return; }
		if (t.dataset.closePage !== undefined) { closePage(); return; }
		if (t.dataset.view !== undefined) { state.selectMode = false; state.selected = new Set(); state.transfer = null; state.relationModal = null; state.relConfirmDelete = null; state.view = t.dataset.view; state.modalKey = null; render(); return; }
		if (t.dataset.year !== undefined) { state.year = t.dataset.year; state.modalKey = null; render(); return; }
		if (t.dataset.tlOrder !== undefined) { state.tlAsc = t.dataset.tlOrder === 'asc'; state.modalKey = null; render(); return; }
		if (t.dataset.tlMode !== undefined) { state.tlPhoto = t.dataset.tlMode === 'photo'; state.modalKey = null; render(); return; }
		if (t.dataset.entry !== undefined) {
			if (state.selectMode) { toggleSelectEntry(t.closest('.pp-card,.pp-tl')); return; }
			state.modalKey = t.dataset.entry; render(); return;
		}
		if (t.dataset.nav !== undefined) { state.modalKey = t.dataset.nav; render(); return; }
		if (t.dataset.close !== undefined) { state.modalKey = null; render(); return; }
		if (t.dataset.openNote !== undefined) {
			const noteId = t.dataset.openNote;
			showToast('正在打开原日记…');
			post({ type: 'openNote', noteId }).then(res => {
				if (res && res.ok) {
					// The people page is an overlay above Joplin's note editor. Close it after
					// the note has been selected, otherwise the opened note stays hidden behind it.
					closePage();
				} else {
					showToast('打开原日记失败：' + ((res && res.error) || '未知错误'));
				}
			}).catch(() => showToast('打开原日记失败，请重试'));
			return;
		}
	}
	function setAvatarFromEntry(key) {
		const e = entryByKey(key); if (!e) return;
		const p = byId[e.person]; if (!p) return;
		const prev = p.cover;
		p.cover = e.crop;
		state.avatarPickerFor = null;
		state.modalKey = null;
		render();
		renderSidebar();
		showToast('正在保存头像…');
		post({ type: 'savePerson', id: p.id, coverEntry: e.index }).then(res => {
			if (res && res.ok) showToast('头像已更换');
			else { p.cover = prev; render(); renderSidebar(); showToast('头像保存失败'); }
		}).catch(() => { p.cover = prev; render(); renderSidebar(); showToast('头像保存失败'); });
	}
	function rerenderKeepScroll() {
		const b = pageApp && pageApp.querySelector('.pp-body');
		const st = b ? b.scrollTop : 0;
		render();
		if (st) { const b2 = pageApp.querySelector('.pp-body'); if (b2) b2.scrollTop = st; }
	}
	function updateSelectionBar() {
		const bar = pageApp && pageApp.querySelector('.pp-select-bar'); if (!bar) return;
		const n = state.selected.size;
		const c = bar.querySelector('.pp-sel-count'); if (c) c.textContent = n;
		const b = bar.querySelector('[data-select-transfer]'); if (b) b.disabled = n === 0;
	}
	function toggleSelectEntry(card) {
		if (!card || !card.dataset || !card.dataset.entry) return;
		const key = card.dataset.entry;
		if (state.selected.has(key)) state.selected.delete(key); else state.selected.add(key);
		card.classList.toggle('selected', state.selected.has(key));
		updateSelectionBar();
	}
	function startSelectMode() {
		state.modalKey = null; state.avatarPickerFor = null; state.transfer = null;
		state.selectMode = true; state.selected = new Set(); render();
	}
	function exitSelectMode() {
		state.selectMode = false; state.selected = new Set(); state.transfer = null; render();
	}
	function openTransferForSelection() {
		const list = ENTRIES.filter(e => e.person === state.sel && state.selected.has(entryKey(e)));
		if (!list.length) return;
		state.transfer = { sourceId: state.sel, resIds: Array.from(new Set(list.map(e => e.resId))), error: '', showHidden: false };
		render();
	}
	function openTransferForEntry(key) {
		const e = entryByKey(key); if (!e) return;
		state.selectMode = false; state.selected = new Set(); state.modalKey = null;
		state.transfer = { sourceId: e.person, resIds: [e.resId], error: '', showHidden: false };
		render();
	}
	function closeTransfer() {
		if (state.transfer && state.transfer.busy) return;
		state.transfer = null; render();
	}
	function submitTransfer(targetId, newName) {
		const tr = state.transfer; if (!tr || tr.busy) return;
		tr.error = ''; tr.busy = true;
		post({ type: 'transferEntries', sourceId: tr.sourceId, resIds: tr.resIds, targetId: targetId || undefined, newName: newName || undefined }).then(res => {
			if (!res || !res.ok) { tr.busy = false; tr.error = (res && res.error) || '转移失败'; render(); return; }
			applyLocalTransfer(res, tr);
		}).catch(() => { tr.busy = false; tr.error = '转移失败，请重试'; render(); });
	}
	function applyLocalTransfer(res, tr) {
		const source = byId[tr.sourceId]; if (!source) { state.transfer = null; render(); return; }
		let target = byId[res.targetId] || null;
		if (!target && res.target) {
			target = res.target; PEOPLE.push(target); byId[target.id] = target;
			state.names[target.id] = target.name || ('人物 ' + target.id); state.pending[target.id] = !!target.pending; state.descs[target.id] = target.description || '';
		}
		if (!target) { state.transfer = null; state.selectMode = false; render(); return; }
		const resSet = new Set(tr.resIds);
		const selected = ENTRIES.filter(e => e.person === source.id && resSet.has(e.resId));
		const dropped = new Set();
		for (const e of selected) {
			if (target.id === e.person) continue;
			if (ENTRIES.some(x => x !== e && x.person === target.id && x.resId === e.resId)) dropped.add(e);
			else e.person = target.id;
		}
		if (dropped.size) { for (let i = ENTRIES.length - 1; i >= 0; i--) if (dropped.has(ENTRIES[i])) ENTRIES.splice(i, 1); }
		const renumber = (pid) => {
			const arr = ENTRIES.filter(e => e.person === pid).sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0) || ((Number(a.index) || 0) - (Number(b.index) || 0)));
			arr.forEach((e, i) => { e.index = i + 1; });
			const p = byId[pid]; if (p) { p.count = arr.length; p.diaryCount = new Set(arr.map(e => e.noteId)).size; p.years = Array.from(new Set(arr.map(e => String(e.year)))).sort(); }
			return arr;
		};
		const sourceArr = renumber(source.id);
		if (source.id !== target.id) renumber(target.id);
		if (!target.cover) target.cover = (selected[0] && (selected[0].crop || selected[0].thumb)) || '';
		let sourceRemoved = false;
		if (sourceArr.length === 0) {
			sourceRemoved = true;
			const pi = PEOPLE.findIndex(p => p.id === source.id); if (pi >= 0) PEOPLE.splice(pi, 1);
			delete byId[source.id]; delete state.names[source.id]; delete state.pending[source.id]; delete state.descs[source.id];
			if (state.sel === source.id) { state.sel = target.id; try { localStorage.setItem('joplinPeopleSelected', state.sel); } catch (e) {} }
		}
		state.selectMode = false; state.selected = new Set(); state.transfer = null; state.modalKey = null; state.avatarPickerFor = null;
		renderSidebar();
		if (state.pageOpen) rerenderKeepScroll();
		const moved = res.moved != null ? res.moved : (selected.length - dropped.size);
		let msg = '已把 ' + moved + ' 张转给「' + (state.names[target.id] || target.name) + '」';
		if (res.skipped && res.skipped.length) msg += '（' + res.skipped.length + ' 张目标已有，已去重）';
		if (sourceRemoved) msg += '；原人物已无照片，已移除';
		showToast(msg);
	}
	function applyRelTargetFilter() {
		const rm = state.relationModal; if (!rm || !pageApp) return;
		const inp = pageApp.querySelector('[data-rel-search]');
		const q = inp ? inp.value.trim().toLowerCase() : '';
		for (const b of pageApp.querySelectorAll('.pp-rel-person')) {
			const hid = b.dataset.personHidden === '1';
			b.style.display = ((!hid || rm.showHidden) && (!q || (b.dataset.search || '').includes(q))) ? '' : 'none';
		}
	}
	function openRelationModal(otherId) {
		const sid = state.sel; if (!byId[sid]) return;
		if (!otherId) {
			state.relationModal = { subjectId: sid, targetId: null, labelCurrent: '', labelOther: '', labelAuto: true, error: '', showHidden: false };
			render(); return;
		}
		if (!byId[otherId] || otherId === sid) return;
		const existing = RELATIONS.find(r => (r.aId === sid && r.bId === otherId) || (r.aId === otherId && r.bId === sid));
		let lc = '', lo = '';
		if (existing) { if (existing.aId === sid) { lc = existing.labelA || ''; lo = existing.labelB || ''; } else { lc = existing.labelB || ''; lo = existing.labelA || ''; } }
		state.relationModal = { subjectId: sid, targetId: otherId, labelCurrent: lc, labelOther: lo, labelAuto: false, error: '', showHidden: false };
		render();
	}
	function saveRelationFromModal() {
		const rm = state.relationModal; if (!rm || !rm.targetId || rm.saving) return;
		const a = pageApp.querySelector('[data-rel-current]');
		const b = pageApp.querySelector('[data-rel-other]');
		const lc = a ? a.value.trim() : '';
		const lo = b ? b.value.trim() : '';
		const auto = b && b.dataset.auto === '1';
		rm.labelCurrent = lc; rm.labelOther = lo; rm.labelAuto = !!auto;
		if (!lc && !lo) { rm.error = '请填写关系（如：爸爸、妈妈、朋友）'; render(); return; }
		rm.error = ''; rm.saving = true;
		post({ type: 'saveRelation', aId: rm.subjectId, bId: rm.targetId, labelForA: lc, labelForB: lo }).then(res => {
			rm.saving = false;
			if (!res || !res.ok) { rm.error = (res && res.error) || '保存失败'; render(); return; }
			const rel = res.relation; const idx = RELATIONS.findIndex(r => r.id === rel.id);
			if (idx >= 0) RELATIONS[idx] = rel; else RELATIONS.push(rel);
			const updated = !!res.updated;
			state.relationModal = null; state.relConfirmDelete = null;
			render();
			showToast(updated ? '关系已更新' : '已添加关系');
		}).catch(() => { rm.saving = false; rm.error = '保存失败，请重试'; render(); });
	}
	function deleteRelationById(id) {
		if (state.relConfirmDelete !== id) { state.relConfirmDelete = id; render(); return; }
		state.relConfirmDelete = null;
		post({ type: 'deleteRelation', id }).then(res => {
			if (!res || !res.ok) { showToast((res && res.error) || '移除失败'); render(); return; }
			const i = RELATIONS.findIndex(r => r.id === id); if (i >= 0) RELATIONS.splice(i, 1);
			render(); showToast('已移除关系');
		}).catch(() => { render(); showToast('移除失败，请重试'); });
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
		const rs = ev.target.closest('[data-rel-search]');
		if (rs) {
			applyRelTargetFilter();
			return;
		}
		const rc = ev.target.closest('[data-rel-current]');
		if (rc) {
			const rev = REL_REVERSE[rc.value.trim()];
			const ro = pageApp.querySelector('[data-rel-other]');
			if (rev !== undefined && ro && (ro.dataset.auto === '1' || !ro.value.trim())) { ro.value = rev; ro.dataset.auto = '1'; }
			return;
		}
		const ro = ev.target.closest('[data-rel-other]');
		if (ro) { ro.dataset.auto = '0'; return; }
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
		const path = ev.composedPath ? ev.composedPath() : [];
		if (state.popup && !(menuHost && path.includes(menuHost))) {
			const inSidebarHost = sidebarHost && path.includes(sidebarHost);
			const isPopupTrigger = path.some(el => el && el.dataset && (el.dataset.personMenu !== undefined || el.dataset.folderMenu !== undefined));
			if (!inSidebarHost || !isPopupTrigger) closePopup();
		}
		if (!state.pageOpen) return;
		if (sidebarHost && path.includes(sidebarHost)) return;
		const inSidebar = path.some(el => el && el.classList && (el.classList.contains('rli-sideBar') || el.classList.contains('folder-and-tag-list')));
		if (inSidebar) closePage();
	}, true);

	hostDoc.addEventListener('keydown', function(ev) {
		if (ev.key === 'Escape') {
			if (state.popup) closePopup();
			else if (state.relationModal) { state.relationModal = null; state.relConfirmDelete = null; render(); }
			else if (state.transfer) closeTransfer();
			else if (state.avatarPickerFor) { state.avatarPickerFor = null; render(); }
			else if (state.selectMode) exitSelectMode();
			else if (state.modalKey) { state.modalKey = null; render(); }
			else if (state.pageOpen) closePage();
			return;
		}
		if (!state.pageOpen || !state.modalKey || state.avatarPickerFor || state.transfer || state.relationModal) return;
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
