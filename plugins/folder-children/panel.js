// Content script for the folder-children plugin panel.
//
// index.js renders the folder-card panel below Joplin's native note list. This
// script:
//
//  * handles clicks on the folder cards in the panel;
//  * reads a hidden context element from the panel HTML and maintains a
//    current-folder header (with a back-to-parent button) inside Joplin's
//    native note list, directly below its search box and above its notes list;
//  * reports the native search box's state to the plugin so both the header
//    and the folder list can hide while search results are shown.
//
// Joplin has no plugin API to insert UI between the note list's search bar and
// its notes list, so the header is injected into the same-origin parent DOM.
// The plugin panel iframe stays loaded even when Joplin hides it, which lets
// the injected header still be shown for leaf folders.

(function() {
	if (window.__folderChildrenPanelBound) return;
	window.__folderChildrenPanelBound = true;

	const frameDoc = document;
	const owner = `${Date.now()}-${Math.random()}`;
	let parentDoc = null;
	try {
		parentDoc = window.parent.document;
	} catch (error) {
		parentDoc = null;
	}

	const FOLDER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
		+ '<path fill="currentColor" d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4.1c.66 0 1.29.26 1.76.73l1.1 1.1c.18.18.43.28.69.28H18.5A2.5 2.5 0 0 1 21 9.61v7.89A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z"/>'
		+ '<path fill="rgba(255,255,255,.25)" d="M3 11h18v2H3z"/>'
		+ '</svg>';
	const BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'
		+ '<path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'
		+ '</svg>';

	const HEADER_STYLE = `
		#fc-folder-header {
			display: flex;
			align-items: center;
			gap: 8px;
			width: 100%;
			min-height: 34px;
			box-sizing: border-box;
			padding: 6px 12px;
			flex: 0 0 auto;
			border-top: 1px solid rgba(128, 128, 128, .18);
			border-bottom: 1px solid rgba(128, 128, 128, .18);
			background: transparent;
			color: inherit;
			font-family: inherit;
			font-size: 13px;
			font-weight: 600;
			line-height: 18px;
			user-select: none;
		}
		#fc-folder-header .fc-folder-back {
			display: flex;
			align-items: center;
			justify-content: center;
			flex: 0 0 22px;
			width: 22px;
			height: 22px;
			margin: 0;
			padding: 0;
			border: 0;
			border-radius: 4px;
			background: transparent;
			color: inherit;
			font: inherit;
			opacity: .8;
			cursor: pointer;
		}
		#fc-folder-header .fc-folder-back:hover:not(:disabled) {
			background: rgba(128, 128, 128, .14);
			opacity: 1;
		}
		#fc-folder-header .fc-folder-back:disabled {
			opacity: .3;
			cursor: default;
		}
		#fc-folder-header .fc-folder-back:focus-visible {
			outline: 2px solid #4c8df6;
			outline-offset: -2px;
		}
		#fc-folder-header .fc-folder-back svg {
			display: block;
			width: 18px;
			height: 18px;
		}
		#fc-folder-header .fc-folder-icon {
			display: block;
			flex: 0 0 18px;
			width: 18px;
			height: 18px;
			color: #f1b541;
		}
		#fc-folder-header .fc-folder-icon svg {
			display: block;
			width: 100%;
			height: 100%;
		}
		#fc-folder-header .fc-folder-title {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	`;

	// Inline folder list injected into Joplin's native note list. The separate
	// plugin panel stays hidden on desktop; keep this CSS independent from the
	// panel iframe's html/body/#root rules.
	const INLINE_STYLE = `
		#fc-inline-folders {
			flex: 0 0 auto;
			width: 100%;
			min-height: 0;
			box-sizing: border-box;
			font-family: inherit;
		}
		#fc-inline-folders.fc-light {
			--text: #303134;
			--muted: #7a7f87;
			--card: #ffffff;
			--card-border: #e2e5ea;
			--hover: #f9fafb;
			--card-hover-border: #cbd0d8;
			--folder: #f1b541;
			color-scheme: light;
		}
		#fc-inline-folders.fc-dark {
			--text: #e8eaed;
			--muted: #9aa0a6;
			--card: #2a2b2e;
			--card-border: #3c4043;
			--hover: #34353a;
			--card-hover-border: #56606c;
			--folder: #f1b541;
			color-scheme: dark;
		}
		#fc-inline-folders .folder-list {
			display: flex;
			flex-direction: column;
			gap: 3px;
			padding: 4px 8px 6px;
			box-sizing: border-box;
			overflow-y: auto;
			overflow-x: hidden;
			scrollbar-width: thin;
		}
		#fc-inline-folders .folder-list::-webkit-scrollbar {
			width: 6px;
		}
		#fc-inline-folders .folder-list::-webkit-scrollbar-thumb {
			background: rgba(128, 128, 128, .35);
			border-radius: 3px;
		}
		#fc-inline-folders .folder-row {
			flex: 0 0 auto;
			width: 100%;
			box-sizing: border-box;
			display: flex;
			align-items: center;
			gap: 9px;
			margin: 0;
			padding: 4px 9px;
			border: 1px solid var(--card-border);
			border-radius: 8px;
			background: var(--card);
			color: var(--text);
			font: inherit;
			text-align: left;
			cursor: pointer;
			transition: background-color .12s ease, border-color .12s ease;
		}
		#fc-inline-folders .folder-row:hover {
			background: var(--hover);
			border-color: var(--card-hover-border);
		}
		#fc-inline-folders .folder-row:focus-visible {
			outline: 2px solid #4c8df6;
			outline-offset: -2px;
		}
		#fc-inline-folders .folder-row:disabled {
			opacity: .65;
			cursor: default;
		}
		#fc-inline-folders .folder-icon {
			width: 22px;
			height: 22px;
			flex: 0 0 22px;
			color: var(--folder);
		}
		#fc-inline-folders .folder-icon svg {
			display: block;
			width: 100%;
			height: 100%;
		}
		#fc-inline-folders .folder-text {
			flex: 1 1 auto;
			min-width: 0;
			display: flex;
			flex-direction: column;
		}
		#fc-inline-folders .folder-name {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: 13px;
			font-weight: 600;
			line-height: 17px;
		}
		#fc-inline-folders .folder-date {
			display: block;
			margin-top: 1px;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: 10.5px;
			line-height: 12px;
			color: var(--muted);
		}
	`;

	// Folder matches shown above the note list while the search box contains
	// text. Reuse the inline folder-card look so both parts of the plugin stay
	// visually consistent.
	const FOLDER_SEARCH_STYLE = INLINE_STYLE.replace(/#fc-inline-folders/g, '#fc-folder-search') + `
		#fc-folder-search {
			flex: 0 0 auto;
			width: 100%;
			box-sizing: border-box;
			border-top: 1px solid rgba(128, 128, 128, .14);
			border-bottom: 1px solid rgba(128, 128, 128, .18);
		}
		#fc-folder-search .fc-folder-search-title {
			flex: 0 0 auto;
			padding: 6px 14px 2px;
			font-size: 11px;
			font-weight: 600;
			line-height: 16px;
			color: var(--muted);
			user-select: none;
		}
		#fc-folder-search .folder-list {
			max-height: 190px;
			overflow-y: auto;
		}
		#fc-folder-search .folder-row {
			padding: 3px 9px;
		}
		#fc-folder-search .folder-name mark {
			background: rgba(76, 141, 246, .22);
			color: inherit;
			border-radius: 2px;
			padding: 0 1px;
		}
	`;

	function getApi() {
		return window.webviewApi;
	}

	function postToPlugin(message) {
		const api = getApi();
		if (!api || typeof api.postMessage !== 'function') return Promise.resolve();
		return Promise.resolve(api.postMessage(message));
	}

	// Kick the webview bridge as soon as the script loads; this also gives the
	// parent a chance to mark the panel content script as ready.
	try {
		postToPlugin({ type: 'panelBoot' }).catch(() => {});
	} catch (error) {}



	function handleFolderClick(event) {
		const target = event.target;
		if (!target || typeof target.closest !== 'function') return;

		const row = target.closest('[data-folder-id]');
		if (!row) return;

		const folderId = row.getAttribute('data-folder-id');
		if (!folderId) return;

		const api = getApi();
		if (!api || typeof api.postMessage !== 'function') return;

		event.preventDefault();
		row.disabled = true;

		// The plugin opens the folder and refreshes the panel and header.
		Promise.resolve(api.postMessage({ type: 'openFolder', folderId })).then(result => { if (!result || !result.ok) row.disabled = false; }).catch(() => {
			row.disabled = false;
		});
	}

	frameDoc.addEventListener('click', handleFolderClick, true);

	function readSearchActive() {
		if (!parentDoc) return null;
		try {
			const input = parentDoc.querySelector('.rli-noteList .search-bar input[type="search"]');
			if (!input) return false;
			return String(input.value || '').trim().length > 0;
		} catch (error) {
			return null;
		}
	}

	function readContext() {
		const element = frameDoc.getElementById('fc-context');
		if (!element) return null;
		return {
			show: element.getAttribute('data-show') === '1',
			title: element.getAttribute('data-folder-title') || '',
			parentId: element.getAttribute('data-parent-id') || '',
			platform: element.getAttribute('data-platform') || 'desktop',
			maxRows: element.getAttribute('data-max-rows') || '',
			panelKey: element.getAttribute('data-panel-key') || '',
		};
	}

	// Desktop panel auto-height.
	//
	// Joplin has no public plugin API to resize a panel placed in the main
	// layout. The panel's parent DOM is same-origin, so we walk from a layout
	// element to the ResizableLayout React fiber and call its existing
	// `onResize({ layout })` callback (the same path a user drag uses). That
	// updates Joplin's own layout state, so the note list gets the remaining
	// height with correct virtual-list measurements, and the height is
	// persisted in `ui.layout`.
	const DEFAULT_MAX_ROWS = 5;

	function normalizeMaxRows(value) {
		const n = Number(value);
		if (!Number.isFinite(n) || n < 1) return DEFAULT_MAX_ROWS;
		return Math.min(20, Math.round(n));
	}

	function findLayoutFiber(el) {
		if (!el) return null;
		const fiberKey = Object.keys(el).find(key => key.indexOf('__reactFiber$') === 0);
		if (!fiberKey) return null;
		let fiber = el[fiberKey];
		let guard = 0;
		while (fiber && guard < 200) {
			const props = fiber.memoizedProps;
			if (props && props.layout && props.layout.key === 'root' && typeof props.onResize === 'function') {
				return fiber;
			}
			fiber = fiber.return;
			guard++;
		}
		return null;
	}

	function findLayoutItem(item, key, parent) {
		if (!item) return null;
		if (item.key === key) return { item, parent: parent || null };
		if (Array.isArray(item.children)) {
			for (const child of item.children) {
				const found = findLayoutItem(child, key, item);
				if (found) return found;
			}
		}
		return null;
	}

	function measurePanelHeight(maxRows) {
		const list = frameDoc.querySelector('.folder-list');
		if (!list) return 0;
		const rows = Array.from(list.querySelectorAll('.folder-row')).filter(row => !row.classList.contains('folder-parent-row'));
		if (!rows.length) return 0;
		const view = frameDoc.defaultView;
		const style = view ? view.getComputedStyle(list) : null;
		const paddingTop = style ? parseFloat(style.paddingTop) || 0 : 0;
		const paddingBottom = style ? parseFloat(style.paddingBottom) || 0 : 0;
		const gap = style ? parseFloat(style.rowGap) || 0 : 0;
		const visibleCount = Math.max(1, Math.min(rows.length, normalizeMaxRows(maxRows)));
		let height = paddingTop + paddingBottom;
		let counted = 0;
		for (let i = 0; i < visibleCount; i++) {
			const rowHeight = rows[i].getBoundingClientRect().height;
			if (rowHeight > 0) {
				height += rowHeight;
				counted++;
			}
		}
		height += gap * Math.max(0, counted - 1);
		return Math.ceil(height);
	}

	function syncPanelHeight(context) {
		if (!parentDoc || !context || context.platform !== 'desktop') return;
		const height = measurePanelHeight(context.maxRows);
		if (!height || !context.panelKey) return;

		const noteListEl = parentDoc.querySelector('.rli-noteList');
		const fiber = findLayoutFiber(noteListEl);
		if (!fiber) return;
		const layout = fiber.memoizedProps.layout;
		const found = findLayoutItem(layout, context.panelKey, null);
		if (!found || !found.parent || !Array.isArray(found.parent.children)) return;

		// Only take over the layout when the plugin panel shares a column with
		// the note list (the intended layout). Otherwise leave the user's
		// layout untouched.
		const noteListSibling = found.parent.children.find(child => child && child.key === 'noteList');
		if (!noteListSibling || noteListSibling.visible === false) return;

		const currentOrder = found.parent.children.indexOf(found.item);
		const noteIndex = found.parent.children.indexOf(noteListSibling);
		const orderApplied = currentOrder >= 0 && noteIndex >= 0 && currentOrder < noteIndex;
		const alreadyApplied = found.item.height === height
			&& !Object.prototype.hasOwnProperty.call(noteListSibling, 'height')
			&& orderApplied;
		if (alreadyApplied) return;

		let newLayout = null;
		try {
			newLayout = JSON.parse(JSON.stringify(layout));
		} catch (error) {
			return;
		}
		const nextFound = findLayoutItem(newLayout, context.panelKey, null);
		if (!nextFound || !nextFound.item || !nextFound.parent) return;
		nextFound.item.height = height;
		// Put the subfolder panel above the note list in the same middle column.
		// The user asked to show folders first, then files; Joplin's layout state
		// is the source of truth, so reorder the children before onResize().
		const children = nextFound.parent.children;
		const panelIndex = children.indexOf(nextFound.item);
		const firstNoteIndex = children.findIndex(child => child && child.key === 'noteList');
		if (panelIndex >= 0 && firstNoteIndex >= 0 && panelIndex > firstNoteIndex) {
			const panelChild = children.splice(panelIndex, 1)[0];
			const insertAt = children.findIndex(child => child && child.key === 'noteList');
			children.splice(insertAt >= 0 ? insertAt : children.length, 0, panelChild);
		}
		for (const child of nextFound.parent.children) {
			if (child && child.key === 'noteList') delete child.height;
		}
		try {
			fiber.memoizedProps.onResize({ layout: newLayout });
		} catch (error) {
			// If the internal layout shape changes in a future Joplin version,
			// keep the plugin usable with Joplin's own panel height.
		}
	}

	function ensureHeaderStyle() {
		if (!parentDoc || !parentDoc.head) return;
		if (parentDoc.getElementById('fc-folder-header-style')) return;
		const style = parentDoc.createElement('style');
		style.id = 'fc-folder-header-style';
		style.textContent = HEADER_STYLE;
		parentDoc.head.appendChild(style);
	}

	function createHeader() {
		const header = parentDoc.createElement('div');
		header.id = 'fc-folder-header';
		header.dataset.fcOwner = owner;

		const back = parentDoc.createElement('button');
		back.type = 'button';
		back.className = 'fc-folder-back';
		back.setAttribute('data-fc-back', '1');
		back.setAttribute('aria-label', '返回上级文件夹');
		back.innerHTML = BACK_ICON;
		back.addEventListener('click', event => {
			if (back.disabled) return;
			const parentId = back.getAttribute('data-parent-id') || '';
			if (!parentId) return;
			event.preventDefault();
			event.stopPropagation();
			back.disabled = true;
			postToPlugin({ type: 'openFolder', folderId: parentId }).then(result => { if (!result || !result.ok) back.disabled = false; }).catch(() => {
				back.disabled = false;
			});
		});

		const icon = parentDoc.createElement('span');
		icon.className = 'fc-folder-icon';
		icon.innerHTML = FOLDER_ICON;

		const title = parentDoc.createElement('span');
		title.className = 'fc-folder-title';

		header.appendChild(back);
		header.appendChild(icon);
		header.appendChild(title);
		return header;
	}

	function updateHeader(context, searchActive) {
		if (!parentDoc) return;

		const shouldShow = !!(context && context.show && context.title && !searchActive);
		let header = parentDoc.getElementById('fc-folder-header');

		if (!shouldShow) {
			if (header) header.remove();
			return;
		}

		ensureHeaderStyle();

		// If the parent iframe was reloaded, remove the stale header (whose
		// back button belongs to the old document) and create a fresh one.
		if (header && header.dataset.fcOwner !== owner) {
			header.remove();
			header = null;
		}
		if (!header) header = createHeader();
		const notesList = parentDoc.querySelector('.rli-noteList #notes-list') || parentDoc.querySelector('#notes-list');
		if (!notesList || !notesList.parentElement) {
			header.remove();
			return;
		}
		// Keep the header immediately above our inline folder list (when
		// present), and otherwise above the native notes list.
		const inlineFolders = parentDoc.getElementById('fc-inline-folders');
		const anchor = inlineFolders && inlineFolders.parentElement === notesList.parentElement
			? inlineFolders
			: notesList;
		if (header.parentElement !== notesList.parentElement || header.nextElementSibling !== anchor) {
			notesList.parentElement.insertBefore(header, anchor);
		}

		const title = header.querySelector('.fc-folder-title');
		if (title && title.textContent !== context.title) {
			title.textContent = context.title;
			title.title = context.title;
		}

		const back = header.querySelector('.fc-folder-back');
		if (back) {
			const parentId = context.parentId || '';
			if (back.getAttribute('data-parent-id') !== parentId) {
				back.setAttribute('data-parent-id', parentId);
			}
			back.disabled = !parentId;
			back.title = parentId ? '返回上级文件夹' : '已在最上一级';
			back.setAttribute('aria-label', parentId ? '返回上级文件夹' : '已在最上一级');
		}
	}

	function ensureInlineStyle() {
		if (!parentDoc || !parentDoc.head) return;
		let style = parentDoc.getElementById('fc-inline-folders-style');
		if (!style) {
			style = parentDoc.createElement('style');
			style.id = 'fc-inline-folders-style';
			parentDoc.head.appendChild(style);
		}
		if (style.textContent !== INLINE_STYLE) style.textContent = INLINE_STYLE;
	}



	function readFolderListSource() {
		const source = frameDoc.querySelector('.folder-list');
		if (!source) return null;
		const rows = source.querySelectorAll('.folder-row[data-folder-id]');
		if (!rows.length) return null;
		const root = frameDoc.getElementById('root');
		return {
			mode: root && root.classList.contains('fc-dark') ? 'fc-dark' : 'fc-light',
			markup: source.innerHTML,
		};
	}

	function measureInlineFolderList(list, maxRows) {
		if (!parentDoc) return;
		const rows = Array.from(list.querySelectorAll('.folder-row')).filter(row => !row.classList.contains('folder-parent-row'));
		if (!rows.length) {
			list.style.maxHeight = '';
			return;
		}
		list.style.maxHeight = 'none';
		const view = parentDoc.defaultView;
		const style = view ? view.getComputedStyle(list) : null;
		const paddingTop = style ? parseFloat(style.paddingTop) || 0 : 0;
		const paddingBottom = style ? parseFloat(style.paddingBottom) || 0 : 0;
		const gap = style ? parseFloat(style.rowGap) || 0 : 0;
		const visibleCount = Math.max(1, Math.min(rows.length, normalizeMaxRows(maxRows)));
		let height = paddingTop + paddingBottom;
		for (let i = 0; i < visibleCount; i++) {
			height += rows[i].getBoundingClientRect().height;
		}
		height += gap * Math.max(0, visibleCount - 1);
		list.style.maxHeight = Math.ceil(height) + 'px';
	}

	function createInlineContainer() {
		const container = parentDoc.createElement('div');
		container.id = 'fc-inline-folders';
		container.dataset.fcOwner = owner;
		const list = parentDoc.createElement('div');
		list.className = 'folder-list';
		container.appendChild(list);
		container.addEventListener('click', handleFolderClick, true);
		return container;
	}

	function updateInlineFolders(context, searchActive) {
		if (!parentDoc) return;
		const shouldShow = !!(context && context.show && context.title && !searchActive);
		const notesList = parentDoc.querySelector('.rli-noteList #notes-list') || parentDoc.querySelector('#notes-list');
		let inline = parentDoc.getElementById('fc-inline-folders');
		const source = shouldShow ? readFolderListSource() : null;
		if (!source || !notesList || !notesList.parentElement) {
			if (inline) inline.remove();
			return;
		}

		ensureInlineStyle();
		if (!inline || inline.dataset.fcOwner !== owner) {
			if (inline) inline.remove();
			inline = createInlineContainer();
		}
		const parent = notesList.parentElement;
		if (inline.parentElement !== parent) parent.insertBefore(inline, notesList);
		else if (inline.nextElementSibling !== notesList && notesList.parentElement === parent) {
			parent.insertBefore(inline, notesList);
		}
		inline.className = source.mode;

		const list = inline.querySelector('.folder-list');
		if (!list) return;
		const signature = source.mode + '|' + (context.maxRows || '') + '|' + source.markup;
		if (list.dataset.fcSignature !== signature) {
			list.innerHTML = source.markup;
			list.dataset.fcSignature = signature;
			measureInlineFolderList(list, context.maxRows);
		}
	}

	function readSearchQuery() {
		if (!parentDoc) return '';
		try {
			const input = parentDoc.querySelector('.rli-noteList .search-bar input[type="search"]');
			if (!input) return '';
			return String(input.value || '').trim();
		} catch (error) {
			return '';
		}
	}

	function ensureFolderSearchStyle() {
		if (!parentDoc || !parentDoc.head) return;
		let style = parentDoc.getElementById('fc-folder-search-style');
		if (!style) {
			style = parentDoc.createElement('style');
			style.id = 'fc-folder-search-style';
			parentDoc.head.appendChild(style);
		}
		if (style.textContent !== FOLDER_SEARCH_STYLE) style.textContent = FOLDER_SEARCH_STYLE;
	}

	// The hidden plugin panel's theme can be stale while searching (the folder
	// panel is hidden and its iframe is updated with a neutral context), so
	// derive the card theme from Joplin's actual surface behind the note list.
	function readThemeMode(notesList) {
		try {
			const view = parentDoc.defaultView;
			let el = notesList || parentDoc.body;
			while (el) {
				const bg = view.getComputedStyle(el).backgroundColor;
				const match = bg.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/);
				if (match && (match[4] === undefined || Number(match[4]) > 0.1)) {
					const luminance = 0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3]);
					return luminance < 128 ? 'fc-dark' : 'fc-light';
				}
				el = el.parentElement;
			}
		} catch (error) {
			// Fall through to the default light card styling.
		}
		return 'fc-light';
	}

	function createFolderSearchContainer() {
		const container = parentDoc.createElement('div');
		container.id = 'fc-folder-search';
		container.dataset.fcOwner = owner;

		const title = parentDoc.createElement('div');
		title.className = 'fc-folder-search-title';
		title.textContent = '匹配的笔记本';
		container.appendChild(title);

		const list = parentDoc.createElement('div');
		list.className = 'folder-list';
		container.appendChild(list);

		container.addEventListener('click', handleFolderClick, true);
		return container;
	}

	function appendHighlightedTitle(target, text, query) {
		const tokens = String(query || '').split(/\s+/).map(token => token.trim()).filter(Boolean);
		if (!tokens.length) {
			target.textContent = text;
			return;
		}
		const escaped = tokens
			.map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
			.sort((a, b) => b.length - a.length);
		const regex = new RegExp('(' + escaped.join('|') + ')', 'gi');
		let lastIndex = 0;
		let match = regex.exec(text);
		while (match) {
			if (match.index > lastIndex) {
				target.appendChild(parentDoc.createTextNode(text.slice(lastIndex, match.index)));
			}
			const mark = parentDoc.createElement('mark');
			mark.textContent = match[0];
			target.appendChild(mark);
			lastIndex = match.index + match[0].length;
			if (match[0].length === 0) regex.lastIndex++;
			match = regex.exec(text);
		}
		if (lastIndex < text.length) {
			target.appendChild(parentDoc.createTextNode(text.slice(lastIndex)));
		}
	}

	function renderFolderSearchResults(query, results) {
		if (!parentDoc) return;
		const notesList = parentDoc.querySelector('.rli-noteList #notes-list') || parentDoc.querySelector('#notes-list');
		if (!notesList || !notesList.parentElement) return;

		ensureFolderSearchStyle();
		let container = parentDoc.getElementById('fc-folder-search');
		if (!container || container.dataset.fcOwner !== owner) {
			if (container) container.remove();
			container = createFolderSearchContainer();
		}
		const parent = notesList.parentElement;
		if (container.parentElement !== parent || container.nextElementSibling !== notesList) {
			parent.insertBefore(container, notesList);
		}
		container.className = readThemeMode(notesList);

		const list = container.querySelector('.folder-list');
		if (!list) return;
		list.textContent = '';

		for (const result of results) {
			const row = parentDoc.createElement('button');
			row.type = 'button';
			row.className = 'folder-row';
			row.setAttribute('data-folder-id', result.id);
			row.title = result.path ? `${result.title} — ${result.path}` : result.title;

			const icon = parentDoc.createElement('span');
			icon.className = 'folder-icon';
			icon.innerHTML = FOLDER_ICON;

			const text = parentDoc.createElement('span');
			text.className = 'folder-text';

			const name = parentDoc.createElement('span');
			name.className = 'folder-name';
			appendHighlightedTitle(name, result.title, query);
			text.appendChild(name);

			if (result.path) {
				const path = parentDoc.createElement('span');
				path.className = 'folder-date';
				path.textContent = result.path;
				text.appendChild(path);
			}

			row.appendChild(icon);
			row.appendChild(text);
			list.appendChild(row);
		}
	}

	function removeFolderSearchContainer() {
		if (!parentDoc) return;
		const container = parentDoc.getElementById('fc-folder-search');
		if (container) container.remove();
	}

	let requestedSearchQuery = null;
	let lastFolderSearchResults = null;
	let folderSearchSeq = 0;

	function hideFolderSearch() {
		removeFolderSearchContainer();
		requestedSearchQuery = null;
		lastFolderSearchResults = null;
		folderSearchSeq++;
	}

	function updateFolderSearch(query) {
		if (!parentDoc) return;
		if (!query) {
			hideFolderSearch();
			return;
		}
		if (query === requestedSearchQuery) {
			// Keep the injected block present if React re-rendered the adjacent
			// note list and removed our sibling node.
			if (lastFolderSearchResults && lastFolderSearchResults.length && !parentDoc.getElementById('fc-folder-search')) {
				renderFolderSearchResults(query, lastFolderSearchResults);
			}
			return;
		}
		requestedSearchQuery = query;
		const seq = ++folderSearchSeq;
		lastFolderSearchResults = null;
		removeFolderSearchContainer();
		postToPlugin({ type: 'searchFolders', query }).then(response => {
			if (seq !== folderSearchSeq) return;
			if (!response || !response.ok) {
				requestedSearchQuery = null;
				return;
			}
			const results = Array.isArray(response.results) ? response.results : [];
			lastFolderSearchResults = results;
			if (!readSearchActive()) {
				hideFolderSearch();
				return;
			}
			if (!results.length) {
				removeFolderSearchContainer();
				return;
			}
			renderFolderSearchResults(query, results);
		}).catch(() => {
			if (seq === folderSearchSeq) requestedSearchQuery = null;
		});
	}

	let lastSearchActive = null;
	let readyPosted = false;
	function sync() {
		const initialContext = readContext();
		// On mobile the panel is a modal WebView, not an iframe inside Joplin's
		// note list. There is no parent DOM to inject into, and the mobile panel
		// has its own header rendered by index.js.
		if (initialContext && initialContext.platform === 'mobile') return;
		if (initialContext && !readyPosted) {
			readyPosted = true;
			postToPlugin({ type: 'panelReady' }).catch(() => {
				readyPosted = false;
			});
		}
		const searchActive = readSearchActive();

		if (searchActive !== null && searchActive !== lastSearchActive) {
			lastSearchActive = searchActive;
			postToPlugin({ type: 'viewState', searchActive }).catch(() => {
				lastSearchActive = null;
			});
		}

		const context = readContext();
		if (context) {
			updateHeader(context, searchActive === true);
			if (context.platform === 'desktop') {
				updateInlineFolders(context, searchActive === true);
				if (searchActive === true) updateFolderSearch(readSearchQuery());
				else hideFolderSearch();
			}
		}
	}

	sync();
	setInterval(sync, 200);
})();
