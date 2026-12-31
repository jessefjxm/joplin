/* joplin-image-viewer v1 */
(function () {
	'use strict';
	if (window.__joplinImageViewerInstalled) return;
	window.__joplinImageViewerInstalled = true;

	var state = {
		open: false,
		host: null,
		shadow: null,
		items: [],
		index: 0,
		source: null,
		noteId: null,
		returnFocus: null,
		loadToken: 0,
		toastTimer: null,
	};
	var els = {};
	var storeUnsubscribe = null;

	function store() {
		return window.__joplinImageViewerStore || null;
	}

	function services() {
		return window.__joplinImageViewerServices || null;
	}

	function currentWindowState() {
		var s = store();
		if (!s) return null;
		try {
			var state_ = s.getState();
			var windowId = state_.windowId || 'default';
			if (windowId === 'default') return state_;
			return (state_.backgroundWindows && state_.backgroundWindows[windowId]) || state_;
		} catch (error) {
			return null;
		}
	}

	function currentNoteId() {
		var ws = currentWindowState();
		if (!ws) return null;
		var ids = ws.selectedNoteIds || [];
		return ids.length === 1 ? ids[0] : null;
	}

	function ensureStoreSubscription() {
		if (storeUnsubscribe || !store()) return;
		try {
			storeUnsubscribe = store().subscribe(function () {
				if (!state.open || !state.noteId) return;
				var now = currentNoteId();
				if (now && now !== state.noteId) closeViewer();
			});
		} catch (error) {
			// Keep the viewer usable even if the store is unavailable.
		}
	}

	function fileUrl(filePath) {
		var value = String(filePath || '').replace(/\\/g, '/');
		return 'file:///' + encodeURI(value).replace(/#/g, '%23').replace(/\?/g, '%3F');
	}

	async function resourceFileUrl(resourceId) {
		var api = services();
		if (!api || !resourceId || !api.Resource || !api.Setting) return '';
		var item = null;
		try { item = await api.Resource.load(resourceId); } catch (error) {}
		if (!item) return '';
		var profileDir = '';
		try { profileDir = api.Setting.value('profileDir') || ''; } catch (error) {}
		if (!profileDir) return '';
		var extension = item.file_extension || 'bin';
		var url = fileUrl(String(profileDir).replace(/\/+$/, '') + '/resources/' + resourceId + '.' + extension);
		if (item.updated_time) url += '?t=' + item.updated_time;
		return url;
	}

	function resourceIdOf(value) {
		var text = String(value || '');
		var match = text.match(/(?::\/|\/resources\/)([0-9a-f]{32})(?:[.?#/]|$)/i);
		if (!match) match = text.match(/^([0-9a-f]{32})$/i);
		return match ? match[1].toLowerCase() : '';
	}

	function isRemoteOrDataUrl(value) {
		return /^(?:https?:|data:|blob:|file:)/i.test(String(value || ''));
	}

	function collectTinyMce(editor) {
		var result = [];
		var body = editor && editor.getBody ? editor.getBody() : null;
		if (!body) return result;
		Array.prototype.forEach.call(body.querySelectorAll('img'), function (img) {
			var src = img.currentSrc || img.src || img.getAttribute('src') || '';
			if (!src) return;
			result.push({
				kind: 'tinymce',
				el: img,
				src: src,
				alt: img.getAttribute('alt') || img.getAttribute('title') || '',
				rid: img.getAttribute('data-resource-id') || resourceIdOf(src),
				target: img.getAttribute('src') || src,
			});
		});
		return result;
	}

	function maskCode(text) {
		var chars = String(text || '').split('');
		function mask(from, to) {
			for (var i = from; i < to; i++) {
				if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
			}
		}
		var fence = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\1[ \t]*(?=\n|$)|$)/gm;
		var match;
		while ((match = fence.exec(text))) mask(match.index, match.index + match[0].length);
		var afterFence = chars.join('');
		var inlineCode = /`+[^`\n]*`+/g;
		while ((match = inlineCode.exec(afterFence))) mask(match.index, match.index + match[0].length);
		var afterCode = chars.join('');
		var comment = /<!--[\s\S]*?-->/g;
		while ((match = comment.exec(afterCode))) mask(match.index, match.index + match[0].length);
		return chars.join('');
	}

	function collectMarkdownImages(text) {
		var source = String(text || '');
		var masked = maskCode(source);
		var result = [];
		var pattern = /!\[([^\]]*)\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)|<img\b[^>]*>/gi;
		var match;
		while ((match = pattern.exec(masked))) {
			var raw = source.slice(match.index, match.index + match[0].length);
			var target = '';
			var alt = '';
			if (raw.charAt(0) === '<') {
				var srcMatch = raw.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
				if (!srcMatch) continue;
				target = srcMatch[1] !== undefined ? srcMatch[1] : (srcMatch[2] !== undefined ? srcMatch[2] : srcMatch[3]);
				var altMatch = raw.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
				alt = altMatch ? (altMatch[1] !== undefined ? altMatch[1] : (altMatch[2] !== undefined ? altMatch[2] : altMatch[3])) : '';
			} else {
				alt = match[1] || '';
				target = (match[2] || '').replace(/^<|>$/g, '');
			}
			target = target.replace(/&amp;/g, '&');
			result.push({
				from: match.index,
				to: match.index + match[0].length,
				target: target,
				rid: resourceIdOf(target),
				alt: alt,
			});
		}
		return result;
	}

	function getCm() {
		var cm = window.__joplinImageViewerCm;
		return cm && cm.editor && cm.editor.state ? cm : null;
	}

	function cmText(cm) {
		try { return cm.editor.state.doc.toString(); } catch (error) { return ''; }
	}

	async function hydrateMarkdownItems(parsed) {
		return Promise.all(parsed.map(async function (item) {
			var src = item.src || '';
			if (!src && item.rid) src = await resourceFileUrl(item.rid);
			if (!src) src = item.target || '';
			if (src && (/^:\//.test(src) || /^joplin-content:/i.test(src) || /^note-viewer:/i.test(src))) {
				src = (await resourceFileUrl(item.rid)) || src;
			}
			return {
				kind: 'markdown',
				src: src,
				alt: item.alt || '',
				rid: item.rid || resourceIdOf(src),
				target: item.target || src,
				from: item.from,
				to: item.to,
			};
		}));
	}

	async function normalizeViewerItem(item) {
		var src = item.src || '';
		if (!src && item.rid) src = await resourceFileUrl(item.rid);
		if (item.rid && (!src || /^joplin-content:/i.test(src) || /^note-viewer:/i.test(src))) {
			src = (await resourceFileUrl(item.rid)) || src;
		}
		return {
			kind: 'markdown',
			src: src,
			alt: item.alt || '',
			rid: item.rid || resourceIdOf(src),
			target: item.target || src,
		};
	}

	function createOverlay() {
		var host = document.createElement('div');
		host.id = 'joplin-image-viewer-host';
		host.style.cssText = 'position:fixed;inset:0;z-index:2147483000;';
		var shadow = host.attachShadow({ mode: 'open' });
		shadow.innerHTML = `
<style>
:host { all: initial; }
.jiv-root, .jiv-root * { box-sizing: border-box; }
.jiv-root { position: fixed; inset: 0; color: #f5f7fb; font-family: "Microsoft YaHei", "Segoe UI", system-ui, sans-serif; font-size: 14px; line-height: 1.4; -webkit-font-smoothing: antialiased; }
.jiv-mask { position: absolute; inset: 0; background: rgba(11, 13, 17, 0.94); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); }
.jiv-stage { position: relative; z-index: 1; display: flex; flex-direction: column; width: 100%; height: 100%; padding: 14px 20px 12px; }
.jiv-top { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 40px; flex: 0 0 auto; }
.jiv-meta { display: flex; align-items: center; gap: 10px; font-size: 13px; color: rgba(255,255,255,0.72); }
.jiv-scope { padding: 4px 10px; border-radius: 999px; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); color: #fff; }
.jiv-counter { color: rgba(255,255,255,0.88); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
.jiv-close { display: grid; place-items: center; width: 36px; height: 36px; padding: 0; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.08); color: #fff; cursor: pointer; transition: background 0.15s ease, transform 0.15s ease; }
.jiv-close:hover { background: rgba(255,255,255,0.18); }
.jiv-close:active { transform: scale(0.94); }
.jiv-body { position: relative; flex: 1 1 auto; min-height: 0; display: flex; align-items: center; justify-content: center; gap: 16px; padding: 6px 0 8px; }
.jiv-image-wrap { position: relative; flex: 1 1 auto; min-width: 0; min-height: 0; height: 100%; display: flex; align-items: center; justify-content: center; }
.jiv-image { display: block; max-width: min(100%, 1600px); max-height: 100%; width: auto; height: auto; object-fit: contain; border-radius: 10px; background: #0c0e12; box-shadow: 0 24px 80px rgba(0,0,0,0.55); user-select: none; -webkit-user-drag: none; }
.jiv-image[hidden] { display: none; }
.jiv-side { flex: 0 0 auto; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border-radius: 999px; border: 1px solid rgba(255,255,255,0.16); background: rgba(255,255,255,0.06); color: #fff; cursor: pointer; transition: background 0.15s ease, transform 0.15s ease; }
.jiv-side:hover { background: rgba(255,255,255,0.15); }
.jiv-side:active { transform: scale(0.96); }
.jiv-loading, .jiv-error { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 10px; color: rgba(255,255,255,0.7); font-size: 13px; pointer-events: none; }
.jiv-loading[hidden], .jiv-error[hidden] { display: none; }
.jiv-error { color: #ffb4b4; pointer-events: auto; }
.jiv-spinner { width: 18px; height: 18px; border: 2px solid rgba(255,255,255,0.22); border-top-color: #fff; border-radius: 50%; animation: jiv-spin 0.8s linear infinite; }
@keyframes jiv-spin { to { transform: rotate(360deg); } }
.jiv-bottom { flex: 0 0 auto; display: flex; flex-direction: column; align-items: center; gap: 8px; padding-top: 2px; }
.jiv-tools { display: flex; align-items: center; gap: 6px; padding: 5px; border: 1px solid rgba(255,255,255,0.12); border-radius: 999px; background: rgba(20,23,29,0.72); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); box-shadow: 0 10px 30px rgba(0,0,0,0.3); }
.jiv-tool { appearance: none; border: 0; background: transparent; color: #f2f4f8; font: inherit; font-size: 13px; padding: 7px 13px; border-radius: 999px; cursor: pointer; transition: background 0.15s ease; white-space: nowrap; }
.jiv-tool:hover { background: rgba(255,255,255,0.12); }
.jiv-tool:active { background: rgba(255,255,255,0.18); }
.jiv-tool.jiv-danger { color: #ffb3b3; }
.jiv-tool.jiv-danger:hover { background: rgba(255,100,100,0.16); }
.jiv-sep { width: 1px; height: 16px; background: rgba(255,255,255,0.14); margin: 0 2px; }
.jiv-hint { font-size: 12px; color: rgba(255,255,255,0.46); text-align: center; }
.jiv-toast { position: absolute; left: 50%; bottom: 96px; transform: translate(-50%, 6px); max-width: calc(100% - 48px); padding: 8px 14px; border-radius: 999px; background: rgba(20,23,29,0.94); border: 1px solid rgba(255,255,255,0.16); color: #fff; font-size: 13px; opacity: 0; pointer-events: none; transition: opacity 0.18s ease, transform 0.18s ease; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jiv-toast.jiv-show { opacity: 1; transform: translate(-50%, 0); }
.jiv-root button:focus-visible { outline: 2px solid #8ab4ff; outline-offset: 3px; }
@media (max-width: 700px) {
	.jiv-side { display: none; }
	.jiv-hint { display: none; }
	.jiv-stage { padding: 10px 12px; }
	.jiv-tools { gap: 2px; }
	.jiv-tool { padding: 7px 10px; }
}
@media (prefers-reduced-motion: reduce) {
	.jiv-root * { animation: none !important; transition: none !important; }
}
</style>
<div class="jiv-root" role="dialog" aria-modal="true" aria-label="图片查看器">
	<div class="jiv-mask" aria-hidden="true"></div>
	<div class="jiv-stage">
		<div class="jiv-top">
			<div class="jiv-meta"><span class="jiv-scope">当前笔记</span><span class="jiv-counter" aria-live="polite">1 / 1</span></div>
			<button class="jiv-close" type="button" aria-label="关闭图片查看器" title="关闭（Esc）">
				<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
			</button>
		</div>
		<div class="jiv-body">
			<button class="jiv-side jiv-prev" type="button" aria-label="上一张图片" title="上一张（←）">
				<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
			</button>
			<div class="jiv-image-wrap">
				<img class="jiv-image" alt="" draggable="false" hidden>
				<div class="jiv-loading"><span class="jiv-spinner" aria-hidden="true"></span><span>加载中…</span></div>
				<div class="jiv-error" role="alert" hidden></div>
			</div>
			<button class="jiv-side jiv-next" type="button" aria-label="下一张图片" title="下一张（→）">
				<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
			</button>
		</div>
		<div class="jiv-bottom">
			<div class="jiv-tools">
				<button class="jiv-tool" data-action="prev" type="button">上一张</button>
				<button class="jiv-tool" data-action="next" type="button">下一张</button>
				<span class="jiv-sep" aria-hidden="true"></span>
				<button class="jiv-tool jiv-danger" data-action="delete" type="button">删除当前图片</button>
			</div>
			<div class="jiv-hint">← → 切换 · Delete 删除（仅从当前笔记移除） · Esc 关闭</div>
		</div>
		<div class="jiv-toast" role="status" aria-live="polite"></div>
	</div>
</div>`;
		document.body.appendChild(host);
		state.host = host;
		state.shadow = shadow;
		els = {
			root: shadow.querySelector('.jiv-root'),
			close: shadow.querySelector('.jiv-close'),
			image: shadow.querySelector('.jiv-image'),
			loading: shadow.querySelector('.jiv-loading'),
			error: shadow.querySelector('.jiv-error'),
			counter: shadow.querySelector('.jiv-counter'),
			prev: shadow.querySelector('.jiv-prev'),
			next: shadow.querySelector('.jiv-next'),
			tools: shadow.querySelector('.jiv-tools'),
			toast: shadow.querySelector('.jiv-toast'),
		};
		els.close.addEventListener('click', closeViewer);
		els.prev.addEventListener('click', function () { navigate(-1); });
		els.next.addEventListener('click', function () { navigate(1); });
		shadow.querySelector('[data-action="prev"]').addEventListener('click', function () { navigate(-1); });
		shadow.querySelector('[data-action="next"]').addEventListener('click', function () { navigate(1); });
		shadow.querySelector('[data-action="delete"]').addEventListener('click', function () { void deleteCurrent(); });
		['.jiv-mask', '.jiv-stage', '.jiv-top', '.jiv-body', '.jiv-image-wrap'].forEach(function (selector) {
			var el = shadow.querySelector(selector);
			el.addEventListener('click', function (event) {
				if (event.target === el) closeViewer();
			});
		});
		host.addEventListener('wheel', function (event) { event.preventDefault(); }, { passive: false });
	}

	function renderViewer() {
		if (!state.open || !els.image) return;
		var item = state.items[state.index];
		if (!item) {
			closeViewer();
			return;
		}
		els.counter.textContent = (state.index + 1) + ' / ' + state.items.length;
		els.image.hidden = true;
		els.loading.hidden = false;
		els.error.hidden = true;
		els.error.textContent = '';
		var token = ++state.loadToken;
		els.image.onload = function () {
			if (token !== state.loadToken) return;
			els.loading.hidden = true;
			els.image.hidden = false;
			els.error.hidden = true;
		};
		els.image.onerror = function () {
			if (token !== state.loadToken) return;
			els.loading.hidden = true;
			els.image.hidden = true;
			els.error.hidden = false;
			els.error.textContent = '图片加载失败';
		};
		els.image.alt = item.alt || '图片';
		if (item.src) {
			els.image.src = item.src;
		} else {
			els.loading.hidden = true;
			els.image.hidden = true;
			els.error.hidden = false;
			els.error.textContent = '图片不可用';
		}
		if (state.items.length > 1) {
			[state.index - 1, state.index + 1].forEach(function (targetIndex) {
				var wrapped = (targetIndex + state.items.length) % state.items.length;
				var neighbor = state.items[wrapped];
				if (neighbor && neighbor.src) {
					try { var preload = new Image(); preload.src = neighbor.src; } catch (error) {}
				}
			});
		}
	}

	function navigate(delta) {
		if (!state.open || !state.items.length) return;
		var count = state.items.length;
		state.index = (state.index + delta + count) % count;
		renderViewer();
	}

	function showToast(message) {
		if (!els.toast) return;
		if (state.toastTimer) clearTimeout(state.toastTimer);
		els.toast.textContent = message;
		els.toast.classList.add('jiv-show');
		state.toastTimer = setTimeout(function () {
			state.toastTimer = null;
			if (els.toast) els.toast.classList.remove('jiv-show');
		}, 1800);
	}

	function openGallery(items, index, source) {
		if (!items || !items.length) return;
		if (!state.open) {
			state.returnFocus = document.activeElement;
			createOverlay();
		}
		state.source = source || { kind: 'unknown' };
		state.items = items;
		state.index = Math.max(0, Math.min(typeof index === 'number' ? index : 0, items.length - 1));
		state.noteId = currentNoteId();
		ensureStoreSubscription();
		state.open = true;
		renderViewer();
		requestAnimationFrame(function () {
			if (els.close) {
				try { els.close.focus(); } catch (error) {}
			}
		});
	}

	function closeViewer() {
		if (!state.open && !state.host) return;
		state.open = false;
		state.loadToken++;
		if (state.toastTimer) {
			clearTimeout(state.toastTimer);
			state.toastTimer = null;
		}
		if (state.host) state.host.remove();
		state.host = null;
		state.shadow = null;
		state.items = [];
		state.index = 0;
		state.source = null;
		els = {};
		var returnFocus = state.returnFocus;
		state.returnFocus = null;
		if (returnFocus && typeof returnFocus.focus === 'function' && document.contains(returnFocus)) {
			try { returnFocus.focus(); } catch (error) {}
		}
	}

	function findMarkdownTarget(item) {
		var cm = getCm();
		if (!cm) return null;
		var parsed = collectMarkdownImages(cmText(cm));
		var matches = [];
		if (item.rid) {
			matches = parsed.filter(function (entry) { return entry.rid === item.rid; });
		} else if (item.target) {
			matches = parsed.filter(function (entry) { return entry.target === item.target; });
		}
		var same = state.items.filter(function (entry) {
			if (item.rid) return entry.rid === item.rid;
			return entry.target === item.target;
		});
		var rank = same.indexOf(item);
		if (rank < 0) rank = 0;
		if (matches[rank]) return matches[rank];
		var candidate = parsed[state.index];
		if (candidate && (!item.rid || candidate.rid === item.rid)) return candidate;
		return null;
	}

	async function deleteCurrent() {
		if (!state.open) return;
		var item = state.items[state.index];
		if (!item) return;
		if (state.source && state.source.kind === 'tinymce') {
			var editor = state.source.editor;
			var img = item.el;
			if (!img || !img.isConnected) {
				var freshForLookup = collectTinyMce(editor);
				var found = freshForLookup[state.index] || freshForLookup.filter(function (entry) { return entry.rid === item.rid; })[0];
				img = found && found.el;
			}
			if (!img) {
				showToast('未找到当前图片');
				return;
			}
			try {
				editor.undoManager.transact(function () {
					if (img.parentNode) img.parentNode.removeChild(img);
				});
				editor.nodeChanged();
				editor.fire('joplinChange');
			} catch (error) {
				console.error('[image-viewer] TinyMCE delete failed', error);
				showToast('删除失败');
				return;
			}
			var fresh = collectTinyMce(editor);
			if (!fresh.length) {
				closeViewer();
				return;
			}
			state.items = fresh;
			if (state.index >= fresh.length) state.index = fresh.length - 1;
			renderViewer();
			showToast('已从当前笔记移除图片');
			return;
		}
		if (state.source && state.source.kind === 'markdown') {
			var cm = getCm();
			if (!cm) {
				showToast('当前编辑模式下无法删除图片');
				return;
			}
			var target = findMarkdownTarget(item);
			if (!target) {
				showToast('无法在笔记正文中定位这张图片');
				return;
			}
			try {
				var view = cm.editor;
				view.dispatch(view.state.update({
					changes: { from: target.from, to: target.to, insert: '' },
					selection: { anchor: target.from },
					userEvent: 'delete',
				}));
			} catch (error) {
				console.error('[image-viewer] Markdown delete failed', error);
				showToast('删除失败');
				return;
			}
			state.items.splice(state.index, 1);
			if (!state.items.length) {
				closeViewer();
				return;
			}
			if (state.index >= state.items.length) state.index = state.items.length - 1;
			renderViewer();
			showToast('已从当前笔记移除图片');
		}
	}

	function focusables() {
		if (!state.shadow) return [];
		return Array.prototype.slice.call(state.shadow.querySelectorAll('button:not([disabled])')).filter(function (el) {
			return el.getClientRects().length > 0;
		});
	}

	function handleKeyDown(event) {
		if (!state.open) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			closeViewer();
			return;
		}
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			if (event.altKey || event.ctrlKey || event.metaKey) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			navigate(event.key === 'ArrowLeft' ? -1 : 1);
			return;
		}
		if (event.key === 'Delete') {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			if (!event.repeat) void deleteCurrent();
			return;
		}
		if (event.key === 'Tab') {
			var list = focusables();
			if (!list.length) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			var active = state.shadow.activeElement;
			var activeIndex = list.indexOf(active);
			var nextIndex;
			if (event.shiftKey) nextIndex = activeIndex <= 0 ? list.length - 1 : activeIndex - 1;
			else nextIndex = activeIndex < 0 || activeIndex === list.length - 1 ? 0 : activeIndex + 1;
			try { list[nextIndex].focus(); } catch (error) {}
		}
	}

	async function openMarkdownEditor(img, event) {
		var cm = getCm();
		if (!cm) return false;
		var text = cmText(cm);
		var parsed = collectMarkdownImages(text);
		if (!parsed.length) return false;
		var index = -1;
		var widget = img.closest ? img.closest('[data-source-from]') : null;
		if (widget) {
			var sourceFrom = Number(widget.getAttribute('data-source-from'));
			if (isFinite(sourceFrom)) {
				var lineEnd = text.indexOf('\n', sourceFrom);
				if (lineEnd < 0) lineEnd = text.length;
				index = parsed.findIndex(function (entry) { return entry.from >= sourceFrom && entry.from <= lineEnd; });
				if (index < 0) index = parsed.findIndex(function (entry) { return entry.from <= sourceFrom && entry.to >= sourceFrom; });
			}
		}
		if (index < 0) {
			var rid = resourceIdOf(img.getAttribute('data-resource-id') || img.src);
			if (rid) index = parsed.findIndex(function (entry) { return entry.rid === rid; });
		}
		if (index < 0) return false;
		// Suppress the editor's own double-click action before any async work.
		if (event) {
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
		}
		var items = await hydrateMarkdownItems(parsed);
		openGallery(items, index, { kind: 'markdown', origin: 'editor' });
		return true;
	}

	async function openMarkdownViewer(payload) {
		var images = payload && payload.images ? payload.images : [];
		var index = payload && typeof payload.index === 'number' ? payload.index : 0;
		if (!images.length) return;
		var items = await Promise.all(images.map(normalizeViewerItem));
		openGallery(items, index, { kind: 'markdown', origin: 'viewer' });
	}

	window.__joplinImageViewerAttachTinyMCE = function (editor) {
		if (!editor || editor.__joplinImageViewerAttached) return;
		editor.__joplinImageViewerAttached = true;
		var doc = editor.getDoc && editor.getDoc();
		if (!doc) return;
		doc.addEventListener('dblclick', function (event) {
			if (state.open) return;
			var target = event.target;
			var img = target && target.closest ? target.closest('img') : null;
			if (!img || !editor.getBody || !editor.getBody().contains(img)) return;
			var items = collectTinyMce(editor);
			var index = items.findIndex(function (entry) { return entry.el === img; });
			if (index < 0) return;
			event.preventDefault();
			event.stopPropagation();
			event.stopImmediatePropagation();
			openGallery(items, index, { kind: 'tinymce', editor: editor });
		}, true);
	};

	window.addEventListener('keydown', handleKeyDown, true);

	document.addEventListener('dblclick', function (event) {
		if (state.open) return;
		var target = event.target;
		var img = target && target.closest ? target.closest('img') : null;
		if (!img || !img.closest || !img.closest('.cm-editor')) return;
		void openMarkdownEditor(img, event).catch(function (error) {
			console.error('[image-viewer] open from Markdown editor failed', error);
		});
	}, true);

	window.addEventListener('message', function (event) {
		var data = event.data;
		if (!data || data.target !== 'main' || data.name !== '#joplinImageViewerOpen') return;
		var payload = data.args && data.args[0];
		if (!payload || !payload.images || !payload.images.length) return;
		void openMarkdownViewer(payload).catch(function (error) {
			console.error('[image-viewer] open from Markdown viewer failed', error);
		});
	}, true);
})();
