// Show the direct sub-folders of the currently selected notebook below
// Joplin's native note list, and show a small "current folder" header (with a
// back-to-parent button) inside the native note list below its search bar.
//
// The folder panel is rendered server-side with setHtml() on each state change.
// The content script reads a hidden context element from that HTML and:
//   * renders the injected current-folder header in the parent note list;
//   * forwards its back button to the plugin;
//   * reports the native search box's state so search results can hide both
//     the header and the folder list.
// This intentionally uses the same-origin parent DOM because Joplin does not
// provide a plugin hook between its note-list search bar and the notes list.

const PANEL_VIEW_ID = 'children';
const POLL_MS = 500;
const FOLDER_CACHE_MS = 4000;
const MAX_FOLDER_PAGES = 50;

// Desktop: the panel's height is driven by panel.js from the rendered rows.
// These constants mirror the panel's styling and the layout item key that
// Joplin derives from the plugin + panel IDs.
const PLUGIN_VIEW_KEY = 'plugin-view-local.joplin.folder-children-children';
const SETTINGS_SECTION = 'folderChildren';
const MAX_VISIBLE_FOLDERS_SETTING = 'maxVisibleFolders';
const DEFAULT_MAX_VISIBLE_FOLDERS = 5;
const MIN_VISIBLE_FOLDERS = 1;
const MAX_VISIBLE_FOLDERS_LIMIT = 20;
// Values from @joplin/lib/models/settings/types (SettingItemType).
const SettingItemType = { Int: 1 };

let panel;
let panelVisible = null;
let panelReady = false;
let folderCache = [];
let folderCacheTime = 0;
let folderRequest = null;
let refreshBusy = false;
let refreshAgain = false;
let lastHtml = '';
let searchActive = false;
let platform = 'desktop';
let isMobile = false;
let maxVisibleFolders = DEFAULT_MAX_VISIBLE_FOLDERS;

const FOLDER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4.1c.66 0 1.29.26 1.76.73l1.1 1.1c.18.18.43.28.69.28H18.5A2.5 2.5 0 0 1 21 9.61v7.89A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5z"/><path fill="rgba(255,255,255,.25)" d="M3 11h18v2H3z"/></svg>';
const BACK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const PANEL_STYLE = `
	html, body {
		margin: 0;
		padding: 0;
		height: 100%;
		overflow: hidden;
		background: transparent;
	}
	#root {
		height: 100vh;
		width: 100%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
	}
	#root.fc-light {
		--bg: #f5f6f8;
		--text: #303134;
		--muted: #7a7f87;
		--card: #ffffff;
		--card-border: #e2e5ea;
		--hover: #f9fafb;
		--card-hover-border: #cbd0d8;
		--separator: #dfe2e7;
		--folder: #f1b541;
		background: var(--bg);
		color: var(--text);
		color-scheme: light;
	}
	#root.fc-dark {
		--bg: #202124;
		--text: #e8eaed;
		--muted: #9aa0a6;
		--card: #2a2b2e;
		--card-border: #3c4043;
		--hover: #34353a;
		--card-hover-border: #56606c;
		--separator: #3c4043;
		--folder: #f1b541;
		background: var(--bg);
		color: var(--text);
		color-scheme: dark;
	}
	.folder-icon svg {
		display: block;
		width: 100%;
		height: 100%;
	}
	.folder-list {
		flex: 1 1 auto;
		min-height: 0;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 4px 7px 5px;
		box-sizing: border-box;
		scrollbar-width: thin;
	}
	.folder-list::-webkit-scrollbar {
		width: 6px;
	}
	.folder-list::-webkit-scrollbar-thumb {
		background: rgba(128, 128, 128, .35);
		border-radius: 3px;
	}
	.folder-row {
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
	.folder-row:hover {
		background: var(--hover);
		border-color: var(--card-hover-border);
	}
	.folder-row:focus-visible {
		outline: 2px solid #4c8df6;
		outline-offset: -2px;
	}
	.folder-row:disabled {
		opacity: .65;
		cursor: default;
	}
	.folder-icon {
		width: 22px;
		height: 22px;
		flex: 0 0 22px;
		color: var(--folder);
	}
	.folder-text {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.folder-name {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 13px;
		font-weight: 600;
		line-height: 17px;
	}
	.folder-date {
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

const MOBILE_STYLE = `
  html, body {
    height: 100%;
  }
  #joplin-plugin-content {
    height: 100%;
    padding: 0 !important;
    box-sizing: border-box;
  }
  #root.fc-mobile {
    height: 100%;
  }
  .fc-mobile-header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px 8px;
    border-bottom: 1px solid var(--separator);
    font-weight: 600;
  }
  .fc-mobile-header .folder-icon {
    width: 20px;
    height: 20px;
    flex: 0 0 20px;
  }
  .fc-mobile-title {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 15px;
    line-height: 20px;
  }
  .folder-back-icon {
    width: 22px;
    height: 22px;
    flex: 0 0 22px;
    display: block;
    color: inherit;
  }
  .folder-back-icon svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .folder-parent-row .folder-name {
    font-weight: 500;
  }
  .fc-mobile .folder-row {
    padding: 9px 10px;
  }
  .fc-mobile .folder-name {
    font-size: 14px;
    line-height: 19px;
  }
  .fc-mobile .folder-date {
    font-size: 11.5px;
    line-height: 14px;
  }
`;

function escapeHtml(value) {
	return String(value === undefined || value === null ? '' : value).replace(/[&<>"']/g, ch => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&#39;',
	}[ch]));
}

function formatDate(timestamp) {
	if (!timestamp) return '';
	const date = new Date(timestamp);
	if (Number.isNaN(date.getTime())) return '';
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}.${month}.${day}`;
}

function parseNotesParent(raw) {
	if (!raw) return null;
	if (raw && typeof raw === 'object') return raw;
	try {
		return JSON.parse(String(raw));
	} catch (error) {
		return null;
	}
}

function isDarkTheme(themeId) {
	const id = Number(themeId);
	return Number.isFinite(id) && ![1, 3].includes(id);
}

async function fetchAllFolders(force = false) {
	const now = Date.now();
	if (!force && folderCache.length && now - folderCacheTime < FOLDER_CACHE_MS) {
		return folderCache;
	}
	if (folderRequest) return folderRequest;

	folderRequest = (async () => {
		const all = [];
		for (let page = 1; page <= MAX_FOLDER_PAGES; page++) {
			const result = await joplin.data.get(['folders'], {
				fields: ['id', 'title', 'parent_id', 'user_updated_time', 'deleted_time'],
				limit: 100,
				page,
			});
			const items = result && Array.isArray(result.items) ? result.items : [];
			all.push(...items);
			if (!result || !result.has_more) break;
		}
		folderCache = all;
		folderCacheTime = Date.now();
		return all;
	})();

	try {
		return await folderRequest;
	} finally {
		folderRequest = null;
	}
}

const MAX_FOLDER_SEARCH_RESULTS = 30;

function normalizeFolderSearchText(value) {
	return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function folderPathString(folders, folderId) {
	const byId = new Map(folders.map(folder => [folder.id, folder]));
	const titles = [];
	let current = folderId ? byId.get(folderId) : null;
	let guard = 0;
	while (current && guard < 100) {
		titles.unshift(current.title || '未命名文件夹');
		current = current.parent_id ? byId.get(current.parent_id) : null;
		guard++;
	}
	return titles.join(' / ');
}

// Match folders by title for the note-list search box. Unlike Joplin's note
// search, which only searches notes, this gives the user a way to jump to a
// notebook by typing its name. The search is global and ignores the note
// search scope, because its main purpose is navigation to any notebook.
function findMatchingFolders(folders, rawQuery) {
	const query = String(rawQuery || '').trim();
	if (!query) return [];
	const queryNorm = normalizeFolderSearchText(query);
	const tokens = queryNorm.split(/\s+/).filter(Boolean);
	if (!tokens.length) return [];

	const activeFolders = folders.filter(folder => !folder.deleted_time);
	const matched = activeFolders.filter(folder => {
		const title = normalizeFolderSearchText(folder.title);
		return tokens.every(token => title.includes(token));
	});
	const rank = folder => {
		const title = normalizeFolderSearchText(folder.title);
		if (title === queryNorm) return 0;
		if (title.startsWith(queryNorm)) return 1;
		return 2;
	};
	matched.sort((a, b) => rank(a) - rank(b)
		|| String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN')
		|| String(a.id).localeCompare(String(b.id)));

	return matched.slice(0, MAX_FOLDER_SEARCH_RESULTS).map(folder => ({
		id: folder.id,
		title: folder.title || '未命名文件夹',
		path: folderPathString(folders, folder.parent_id),
	}));
}

function clampMaxVisibleFolders(value) {
	const n = Number(value);
	if (!Number.isFinite(n)) return DEFAULT_MAX_VISIBLE_FOLDERS;
	return Math.min(MAX_VISIBLE_FOLDERS_LIMIT, Math.max(MIN_VISIBLE_FOLDERS, Math.round(n)));
}

async function registerSettings() {
	try {
		await joplin.settings.registerSection(SETTINGS_SECTION, {
			label: '子文件夹列表',
			iconName: 'fas fa-folder',
			description: '桌面端笔记列表下方子文件夹面板的显示设置。',
		});
		await joplin.settings.registerSettings({
			[MAX_VISIBLE_FOLDERS_SETTING]: {
				value: DEFAULT_MAX_VISIBLE_FOLDERS,
				type: SettingItemType.Int,
				section: SETTINGS_SECTION,
				public: true,
				minimum: MIN_VISIBLE_FOLDERS,
				maximum: MAX_VISIBLE_FOLDERS_LIMIT,
				step: 1,
				label: '最多显示的子文件夹数量',
				description: '面板最多同时显示几个子文件夹，超出的在面板内滚动查看；子文件夹较少时面板自动收缩，不留空白。',
			},
		});
	} catch (error) {
		console.warn('[folder-children] registerSettings failed:', error);
	}
}

async function readMaxVisibleFolders() {
	try {
		const value = await joplin.settings.value(MAX_VISIBLE_FOLDERS_SETTING);
		return clampMaxVisibleFolders(value);
	} catch (error) {
		console.warn('[folder-children] maxVisibleFolders read failed:', error);
		return maxVisibleFolders;
	}
}

function buildPanelHtml(payload) {
	const rows = (payload.folders || []).map(folder => {
		const date = formatDate(folder.updatedTime);
		return `<button type="button" class="folder-row" data-folder-id="${escapeHtml(folder.id)}" title="${escapeHtml(folder.title)}">`
			+ `<span class="folder-icon">${FOLDER_SVG}</span>`
			+ `<span class="folder-text">`
			+ `<span class="folder-name">${escapeHtml(folder.title || '未命名文件夹')}</span>`
			+ (date ? `<span class="folder-date">${escapeHtml(date)}</span>` : '')
			+ `</span></button>`;
	}).join('');

	// The content script in panel.js reads this hidden context element and
	// keeps the injected header in Joplin's native note list in sync. Keeping
	// it in the HTML (rather than a plugin->webview message) means it still
	// works when the folder panel itself is hidden (leaf folders / search).
	const mobile = isMobile;
	const mobileHeader = mobile
		? `<div class="fc-mobile-header">`
			+ `<span class="folder-icon">${FOLDER_SVG}</span>`
			+ `<span class="fc-mobile-title">${escapeHtml(payload.folderTitle || '未命名文件夹')}</span>`
			+ `</div>`
		: '';
	const parentRow = mobile && payload.parentFolderId
		? `<button type="button" class="folder-row folder-parent-row" data-folder-id="${escapeHtml(payload.parentFolderId)}" title="返回上级文件夹">`
			+ `<span class="folder-back-icon">${BACK_SVG}</span>`
			+ `<span class="folder-text"><span class="folder-name">返回上级</span></span>`
			+ `</button>`
		: '';
	const context = `<div id="fc-context" data-platform="${mobile ? 'mobile' : 'desktop'}" data-show="${payload.headerVisible ? '1' : '0'}" data-folder-title="${escapeHtml(payload.folderTitle || '')}" data-parent-id="${escapeHtml(payload.parentFolderId || '')}" data-max-rows="${clampMaxVisibleFolders(payload.maxVisibleFolders)}" data-panel-key="${escapeHtml(PLUGIN_VIEW_KEY)}"></div>`;

	return `<style>${PANEL_STYLE}${mobile ? MOBILE_STYLE : ''}</style>`
		+ `<div id="root" class="${isDarkTheme(payload.themeId) ? 'fc-dark' : 'fc-light'}${mobile ? ' fc-mobile' : ''}">`
		+ mobileHeader
		+ `<div class="folder-list">${parentRow}${rows}</div>`
		+ `</div>`
		+ context;
}

async function updatePanelHtml(html, force = false) {
	if (!force && html === lastHtml) return;
	// Joplin's panel webview can skip an update when the HTML string is
	// unchanged. While the panel has not confirmed panelReady, make each retry
	// a different string so the iframe is forced to render it.
	if (force) html += '\n<!-- fc-retry ' + Date.now() + ' -->';
	await joplin.views.panels.setHtml(panel, html);
	lastHtml = html;
}

async function hidePanelAndClearHeader() {
	await setPanelVisible(false);
	await updatePanelHtml(buildPanelHtml({
		headerVisible: false,
		folderTitle: '',
		parentFolderId: '',
		folders: [],
		themeId: 0,
	}));
}

async function setPanelVisible(visible) {
	if (panelVisible === visible) return;
	await joplin.views.panels.show(panel, visible);
	panelVisible = visible;
	if (visible) {
		// Retrigger the refresh loop as soon as the panel becomes visible.
		setTimeout(() => scheduleRefresh(), 600);
	}
}

async function refreshState(forceFolders = false) {
	if (!panel) return;
	if (refreshBusy) {
		refreshAgain = true;
		return;
	}
	refreshBusy = true;
	try {
		let values;
		try {
			values = await joplin.settings.globalValues(['notesParent', 'activeFolderId', 'theme']);
		} catch (error) {
			console.warn('[folder-children] settings read failed:', error);
			await hidePanelAndClearHeader();
			return;
		}
		values = Array.isArray(values) ? values : [];
		const notesParent = parseNotesParent(values[0]) || { type: 'Folder', selectedItemId: values[1] };
		const activeFolderId = values[1];
		const themeId = values[2];
		maxVisibleFolders = await readMaxVisibleFolders();

		// `notesParent` doesn't record the transient global-search view, so the
		// panel's content script also reports the search box's non-empty state.
		if (notesParent.type !== 'Folder' || searchActive) {
			await hidePanelAndClearHeader();
			return;
		}

		const folderId = notesParent.selectedItemId || activeFolderId;
		if (!folderId) {
			await hidePanelAndClearHeader();
			return;
		}

		let folders;
		try {
			folders = await fetchAllFolders(forceFolders);
		} catch (error) {
			console.warn('[folder-children] folder read failed:', error);
			await hidePanelAndClearHeader();
			return;
		}

		const currentFolder = folders.find(folder => folder.id === folderId);
		const children = folders
			.filter(folder => folder.parent_id === folderId)
			// The data API returns folders in id order. Match the order shown in
			// Joplin's notebook sidebar (locale-aware title order).
			.sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh-CN'));
		const payload = {
			headerVisible: !!(currentFolder && currentFolder.title),
			folderTitle: currentFolder ? (currentFolder.title || '') : '',
			parentFolderId: currentFolder ? (currentFolder.parent_id || '') : '',
			folders: children.map(folder => ({
				id: folder.id,
				title: folder.title || '',
				updatedTime: folder.user_updated_time || 0,
			})),
			themeId,
			maxVisibleFolders,
		};
		// Desktop uses the injected inline folder list inside the native note
		// list (below the current-folder header). Keep the panel visible until
		// panel.js has booted and confirmed panelReady; then hide it through
		// Joplin's panel API so ResizableLayout releases its space. Mobile keeps
		// the plugin panel modal.
		const wantVisible = isMobile ? children.length > 0 : !panelReady;
		// Hide first when the folder list should disappear, then update the
		// hidden iframe's context so a leaf folder keeps its injected header.
		if (!wantVisible) await setPanelVisible(false);
		// Before panel.js has confirmed that it received the payload, keep
		// re-sending the HTML: the first messages can be lost while the panel
		// iframe is still mounting (which left the iframe blank until the next
		// folder change). Once panelReady is true, normal de-duping applies.
		await updatePanelHtml(buildPanelHtml(payload), !panelReady);
		if (wantVisible) await setPanelVisible(true);
	} finally {
		refreshBusy = false;
		if (refreshAgain) {
			refreshAgain = false;
			setTimeout(() => refreshState().catch(error => console.warn('[folder-children] refresh failed:', error)), 0);
		}
	}
}

async function openFolderOnPlatform(folderId) {
	if (!folderId) return;
	if (isMobile) {
		// Joplin Mobile has no `openFolder` command. `openItem` accepts an
		// internal 32-character item link and navigates to Notes/{folderId}.
		await joplin.commands.execute('openItem', `:/${folderId}`);
		// Panels on mobile are displayed in a tabbed modal. Dismiss it after
		// navigating so the newly opened notebook and its notes are visible.
		try {
			await joplin.commands.execute('dismissPluginPanels');
		} catch (error) {
			console.warn('[folder-children] dismissPluginPanels failed:', error);
		}
	} else {
		await joplin.commands.execute('openFolder', folderId);
	}
	// Give the app one tick to update `notesParent`, then refresh.
	setTimeout(() => scheduleRefresh(true), 80);
}

function scheduleRefresh(forceFolders = false) {
	refreshState(forceFolders).catch(error => console.warn('[folder-children] refresh failed:', error));
}

joplin.plugins.register({
	onStart: async function() {
		try {
			const versionInfo = await joplin.versionInfo();
			platform = versionInfo && versionInfo.platform === 'mobile' ? 'mobile' : 'desktop';
		} catch (error) {
			console.warn('[folder-children] versionInfo failed:', error);
		}
		isMobile = platform === 'mobile';

		await registerSettings();
		maxVisibleFolders = await readMaxVisibleFolders();

		panel = await joplin.views.panels.create(PANEL_VIEW_ID);

		await joplin.views.panels.onMessage(panel, async message => {
			if (!message || typeof message !== 'object') return null;
			if (message.type === 'openFolder' && message.folderId) {
				try {
					await openFolderOnPlatform(message.folderId);
					return { ok: true };
				} catch (error) {
					console.warn('[folder-children] openFolder failed:', error);
					return { ok: false, error: String(error) };
				}
			}
			if (message.type === 'viewState') {
				const nextSearchActive = !!message.searchActive;
				if (nextSearchActive !== searchActive) {
					searchActive = nextSearchActive;
					scheduleRefresh();
				}
				return { ok: true };
			}
			if (message.type === 'searchFolders') {
				try {
					const folders = await fetchAllFolders();
					return { ok: true, results: findMatchingFolders(folders, message.query) };
				} catch (error) {
					console.warn('[folder-children] searchFolders failed:', error);
					return { ok: false, error: String(error), results: [] };
				}
			}
			if (message.type === 'panelReady') {
				panelReady = true;
				if (!isMobile && panelVisible) {
					await joplin.views.panels.show(panel, false);
					panelVisible = false;
				}
				return { ok: true };
			}
			if (message.type === 'refresh') {
				scheduleRefresh(true);
				return { ok: true };
			}
			return null;
		});

		// The content script reads the hidden #fc-context element from the
		// panel HTML and injects the current-folder header (and its back button)
		// into the parent note list. The panel HTML is replaced with setHtml()
		// as the selected notebook changes; the listener is attached to the
		// document, so it survives those replacements.
		await joplin.views.panels.setHtml(panel, '');
		await joplin.views.panels.addScript(panel, './panel.js');
		panelVisible = false;
		await joplin.views.panels.show(panel, false);

		await refreshState(true);
		if (!isMobile) {
			// Some Joplin startup orders render the panel view before its script
			// is attached, leaving the iframe without panel.js. Retry a
			// hide/show remount until panel.js confirms it has booted. Once
			// panelReady is true, panel.js hides the panel and injects the
			// inline folder cards into the native note list.
			let remountAttempts = 0;
			const ensurePanelScriptLoaded = async () => {
				if (panelReady) return;
				if (remountAttempts >= 8) return;
				remountAttempts++;
				try {
					await joplin.views.panels.show(panel, false);
					await new Promise(resolve => setTimeout(resolve, 150));
					// Re-push the content script before remounting. In some
					// startup orders the initial addScript() is consumed before
					// the panel's webview is ready and the script never runs.
					await joplin.views.panels.addScript(panel, './panel.js');
					await joplin.views.panels.show(panel, true);
					lastHtml = '';
					scheduleRefresh();
				} catch (error) {
					console.warn('[folder-children] panel remount failed:', error);
				}
				if (!panelReady) setTimeout(ensurePanelScriptLoaded, 1000);
			};
			setTimeout(ensurePanelScriptLoaded, 800);
		}
		setInterval(() => {
			refreshState().catch(error => console.warn('[folder-children] poll failed:', error));
		}, POLL_MS);

		try {
			if (typeof joplin.settings.onChange === 'function') {
				Promise.resolve(joplin.settings.onChange(change => {
					if (change && Array.isArray(change.keys) && change.keys.includes(MAX_VISIBLE_FOLDERS_SETTING)) {
						scheduleRefresh();
					}
				})).catch(error => console.warn('[folder-children] settings listener failed:', error));
			}
		} catch (error) {
			console.warn('[folder-children] settings listener failed:', error);
		}

		try {
			await joplin.workspace.onNoteSelectionChange(() => scheduleRefresh());
			await joplin.workspace.onNoteChange(() => scheduleRefresh());
		} catch (error) {
			console.warn('[folder-children] workspace listener failed:', error);
		}
	},
});
