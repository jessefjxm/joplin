// Content script for the document-colors plugin panel.
//
// Joplin's rich-text editor (TinyMCE) renders its text-color palette in the
// parent window. We add a "本文档文字颜色" section above the preset colors,
// containing the inline text colors that are actually used in the current
// note. Clicking a swatch applies it to the current selection through
// TinyMCE's own "mceApplyTextcolor" command.
//
// This uses same-origin parent DOM access because Joplin has no plugin API
// for adding custom sections to the TinyMCE color swatch menu.

(function() {
	'use strict';

	if (window.__joplinDocumentColorsLoaded) return;
	window.__joplinDocumentColorsLoaded = true;

	let hostWindow;
	let hostDocument;
	try {
		hostWindow = window.parent;
		hostDocument = hostWindow.document;
	} catch (error) {
		console.warn('[doc-colors] Cannot access the parent document:', error);
		return;
	}
	if (!hostDocument) return;

	const STYLE_ID = 'joplin-doc-colors-style';
	const SECTION_CLASS = 'joplin-doc-colors';
	const MAX_COLORS = 20;
	const SKIPPED_COLOR_KEYWORDS = /^(inherit|initial|unset|revert|revert-layer|currentcolor|transparent)$/i;

	const STYLE_TEXT = `
		.tox .joplin-doc-colors {
			box-sizing: border-box;
			padding: 6px 11px 4px;
			border-bottom: 1px solid rgba(127, 127, 127, .18);
		}
		.tox .joplin-doc-colors__head {
			display: flex;
			align-items: baseline;
			gap: 6px;
			min-width: 0;
			margin: 0 0 2px;
			padding: 0;
			white-space: nowrap;
		}
		.tox .joplin-doc-colors__label {
			font-family: inherit;
			font-size: 11px;
			font-weight: 600;
			line-height: 16px;
			color: inherit;
			opacity: .72;
			user-select: none;
		}
		.tox .joplin-doc-colors__count {
			margin-left: auto;
			font-family: inherit;
			font-size: 10.5px;
			line-height: 16px;
			color: inherit;
			opacity: .5;
			user-select: none;
		}
		.tox .joplin-doc-colors__grid {
			display: flex;
			flex-wrap: wrap;
			gap: 0;
			margin: 0;
			padding: 0;
		}
		.tox .joplin-doc-colors .joplin-doc-colors__swatch {
			display: block;
			width: 30px;
			height: 30px;
			box-sizing: border-box;
			margin: 0;
			padding: 0;
			border: 0;
			border-radius: 0;
			-webkit-appearance: none;
			appearance: none;
			cursor: pointer;
			background-clip: padding-box;
			box-shadow: inset 0 0 0 1px rgba(127, 127, 127, .22);
			transition: transform .15s, box-shadow .15s;
		}
		.tox .joplin-doc-colors .joplin-doc-colors__swatch:hover {
			box-shadow: 0 0 0 1px rgba(127, 127, 127, .3) inset;
			transform: scale(.8);
		}
		.tox .joplin-doc-colors .joplin-doc-colors__swatch:active {
			transform: scale(.9);
		}
		.tox .joplin-doc-colors .joplin-doc-colors__swatch:focus-visible {
			outline: 2px solid #006ce7;
			outline-offset: -2px;
			box-shadow: inset 0 0 0 1px rgba(127, 127, 127, .3);
			transform: none;
		}
	`;

	let sectionIdCounter = 0;

	function injectStyle() {
		if (!hostDocument.head || hostDocument.getElementById(STYLE_ID)) return;
		const style = hostDocument.createElement('style');
		style.id = STYLE_ID;
		style.textContent = STYLE_TEXT;
		hostDocument.head.appendChild(style);
	}

	function getActiveEditor() {
		const tinymce = hostWindow.tinymce;
		if (!tinymce) return null;
		return tinymce.activeEditor || tinymce.focusedEditor || null;
	}

	function parseComputedColor(computed) {
		const match = /^rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)(?:[,\s/]+([0-9.]+))?\s*\)$/i.exec(computed);
		if (!match) return null;

		const r = Math.round(Number(match[1]));
		const g = Math.round(Number(match[2]));
		const b = Math.round(Number(match[3]));
		const a = match[4] === undefined ? 1 : Number(match[4]);
		if (![r, g, b].every(value => Number.isFinite(value) && value >= 0 && value <= 255)) return null;
		if (!Number.isFinite(a) || a <= 0) return null;

		const hex = `#${[r, g, b].map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
		if (a >= 1) return { value: hex, display: hex };

		const alpha = String(Math.round(a * 1000) / 1000);
		return {
			value: `rgba(${r}, ${g}, ${b}, ${alpha})`,
			display: `rgba(${r}, ${g}, ${b}, ${alpha})`,
		};
	}

	function normalizeColor(rawValue, probe) {
		const raw = String(rawValue || '').trim();
		if (!raw) return null;
		if (SKIPPED_COLOR_KEYWORDS.test(raw) || raw.toLowerCase().includes('var(')) return null;

		probe.style.color = '';
		probe.style.color = raw;
		if (!probe.style.color) return null;

		const computed = hostWindow.getComputedStyle(probe).color;
		return parseComputedColor(computed);
	}

	function collectDocumentColors(editor) {
		const body = editor && editor.getBody ? editor.getBody() : null;
		if (!body) return { total: 0, colors: [] };

		const probe = hostDocument.createElement('span');
		probe.setAttribute('aria-hidden', 'true');
		probe.style.cssText = 'position: absolute; left: -9999px; top: -9999px; visibility: hidden; pointer-events: none;';
		const container = hostDocument.body || hostDocument.documentElement;
		container.appendChild(probe);

		const counts = new Map();
		try {
			const elements = body.querySelectorAll('*');
			for (let i = 0; i < elements.length; i++) {
				const element = elements[i];
				const rawValues = [];
				if (element.style && element.style.color) rawValues.push(element.style.color);
				if (element.tagName === 'FONT' && element.getAttribute('color')) {
					rawValues.push(element.getAttribute('color'));
				}

				for (const rawValue of rawValues) {
					const normalized = normalizeColor(rawValue, probe);
					if (!normalized) continue;

					const existing = counts.get(normalized.value);
					if (existing) {
						existing.count++;
					} else {
						counts.set(normalized.value, {
							value: normalized.value,
							display: normalized.display,
							count: 1,
							firstSeen: i,
						});
					}
				}
			}
		} finally {
			probe.remove();
		}

		const allColors = Array.from(counts.values()).sort((a, b) => {
			if (b.count !== a.count) return b.count - a.count;
			return a.firstSeen - b.firstSeen;
		});

		return {
			total: allColors.length,
			colors: allColors.slice(0, MAX_COLORS),
		};
	}

	function applyColor(editor, colorValue) {
		if (!editor) return;
		try {
			editor.execCommand('mceApplyTextcolor', 'forecolor', colorValue);
		} catch (error) {
			console.warn('[doc-colors] Could not apply color:', error);
		}
	}

	function closePalette() {
		try {
			hostDocument.body.dispatchEvent(new MouseEvent('mousedown', {
				bubbles: true,
				cancelable: true,
				view: hostWindow,
			}));
		} catch (error) {
			console.warn('[doc-colors] Could not close palette:', error);
		}
	}

	function attachKeyboardHandling(grid, menu) {
		grid.addEventListener('keydown', event => {
			const button = event.target && event.target.closest
				? event.target.closest('.joplin-doc-colors__swatch')
				: null;
			if (!button) return;

			if (event.key === 'Enter' || event.key === ' ') {
				// Let the native button activate, but keep TinyMCE's menu key
				// handler from also treating this as a menu activation.
				event.stopPropagation();
				return;
			}

			if (event.key === 'Tab' && !event.shiftKey) {
				const firstNativeSwatch = menu.querySelector('.tox-swatches .tox-swatch');
				if (firstNativeSwatch) {
					event.preventDefault();
					event.stopPropagation();
					firstNativeSwatch.focus();
				}
				return;
			}

			if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;

			const buttons = Array.from(grid.querySelectorAll('.joplin-doc-colors__swatch'));
			const currentIndex = buttons.indexOf(button);
			if (currentIndex < 0) return;

			const step = (event.key === 'ArrowLeft' || event.key === 'ArrowUp') ? -1 : 1;
			let nextIndex = currentIndex + step;
			if (nextIndex < 0) nextIndex = buttons.length - 1;

			event.preventDefault();
			event.stopPropagation();

			if (nextIndex >= buttons.length) {
				const firstNativeSwatch = menu.querySelector('.tox-swatches .tox-swatch');
				if (firstNativeSwatch) firstNativeSwatch.focus();
				return;
			}
			buttons[nextIndex].focus();
		});
	}

	function createSection(editor, menu, result) {
		const section = hostDocument.createElement('div');
		section.className = SECTION_CLASS;
		section.setAttribute('data-joplin-doc-colors', '1');

		const totalSuffix = result.total > result.colors.length
			? `（当前笔记共 ${result.total} 种，显示使用最多的 ${result.colors.length} 种）`
			: '';
		section.title = `当前笔记正文中显式设置的文字颜色，按使用处数排序${totalSuffix}`;

		const head = hostDocument.createElement('div');
		head.className = 'joplin-doc-colors__head';

		const label = hostDocument.createElement('span');
		label.id = `joplin-doc-colors-label-${++sectionIdCounter}`;
		label.className = 'joplin-doc-colors__label';
		label.textContent = '本文档文字颜色';

		const count = hostDocument.createElement('span');
		count.className = 'joplin-doc-colors__count';
		count.textContent = result.total ? `${result.total} 种` : '暂无';
		count.title = result.total
			? `当前笔记共使用 ${result.total} 种显式文字颜色`
			: '当前笔记正文中还没有显式设置文字颜色';

		head.appendChild(label);
		head.appendChild(count);
		section.appendChild(head);

		if (result.colors.length) {
			const grid = hostDocument.createElement('div');
			grid.className = 'joplin-doc-colors__grid';
			grid.setAttribute('role', 'group');
			grid.setAttribute('aria-labelledby', label.id);

			for (const color of result.colors) {
				const button = hostDocument.createElement('button');
				button.type = 'button';
				button.className = 'joplin-doc-colors__swatch';
				button.style.backgroundColor = color.value;
				button.setAttribute('data-color', color.value);
				button.setAttribute('aria-label', `${color.display}，本文档使用 ${color.count} 处。点击应用为文字颜色`);
				button.title = `${color.display} · 使用 ${color.count} 处 · 点击应用为文字颜色`;

				// Keep the editor selection/focus when using the mouse, like
				// TinyMCE's own swatches (which are not buttons).
				button.addEventListener('mousedown', event => event.preventDefault());
				button.addEventListener('click', event => {
					event.preventDefault();
					event.stopPropagation();
					applyColor(editor, color.value);
					closePalette();
				});

				grid.appendChild(button);
			}

			attachKeyboardHandling(grid, menu);
			section.appendChild(grid);
		}

		return section;
	}

	function injectIntoMenu(menu) {
		if (!menu || menu.querySelector(`:scope > .${SECTION_CLASS}`)) return;
		const swatches = menu.querySelector(':scope > .tox-swatches') || menu.querySelector('.tox-swatches');
		if (!swatches) return;

		const editor = getActiveEditor();
		if (!editor) return;

		injectStyle();
		const result = collectDocumentColors(editor);
		const section = createSection(editor, menu, result);
		menu.insertBefore(section, swatches);
	}

	function processMenus(root) {
		if (!root || !root.querySelectorAll) return;
		const menus = root.querySelectorAll('.tox-swatches-menu');
		for (const menu of menus) {
			try {
				injectIntoMenu(menu);
			} catch (error) {
				console.warn('[doc-colors] Could not enhance the color palette:', error);
			}
		}
	}

	let observedAux = null;
	let auxObserver = null;

	function observeAux() {
		const aux = hostDocument.querySelector('.tox-tinymce-aux');
		if (aux !== observedAux) {
			if (auxObserver) {
				auxObserver.disconnect();
				auxObserver = null;
			}
			observedAux = aux;
			if (aux) {
				auxObserver = new MutationObserver(() => {
					processMenus(observedAux);
				});
				auxObserver.observe(aux, { childList: true, subtree: true });
			}
		}
		if (observedAux) processMenus(observedAux);
	}

	function start() {
		injectStyle();
		observeAux();
		processMenus(hostDocument);

		// The TinyMCE auxiliary container is normally a direct child of body,
		// but tracking it avoids re-querying the whole app for every mutation.
		if (hostDocument.body) {
			const bodyObserver = new MutationObserver(() => {
				observeAux();
			});
			bodyObserver.observe(hostDocument.body, { childList: true });
		}

		// Fallback for cases where the editor or its palette appears without a
		// body-level mutation (for example if the plugin panel loads late).
		setInterval(() => {
			observeAux();
			if (hostDocument.querySelector('.tox-swatches-menu')) processMenus(hostDocument);
		}, 1000);
	}

	start();
})();
