// Image date footer — Markdown-It content script.
//
// Renders a compact metadata bar below images whose resource title contains a
// recognizable date/time. The caption is exposed through CSS ::before/::after
// using data attributes, so it is display-only and is not serialized back into
// the note when the Rich Text editor saves.

const CSS = `
.joplin-image-date-frame {
	display: grid;
	grid-template-columns: 1fr auto;
	width: fit-content;
	max-width: 100%;
	margin: 0.85em 0;
	padding: 0;
	background: var(--joplin-background-color3, #f8fafc);
	border: 1px solid var(--joplin-divider-color, #dde3ec);
	border-radius: 10px;
	overflow: hidden;
	vertical-align: top;
	line-height: 1.45;
	box-shadow: none;
}
.joplin-image-date-frame > img {
	display: block;
	grid-column: 1 / -1;
	width: auto;
	max-width: 100%;
	height: auto;
	margin: 0 !important;
	border-radius: 0 !important;
	box-shadow: none !important;
	background: transparent;
}
.joplin-image-date-frame::before,
.joplin-image-date-frame::after {
	display: block;
	padding: 9px 14px;
	border-top: 1px solid var(--joplin-divider-color, #dde3ec);
	font-style: normal;
	font-weight: 400;
	white-space: nowrap;
	line-height: 1.35;
}
.joplin-image-date-frame::before {
	content: attr(data-date);
	grid-column: 1;
	grid-row: 2;
	justify-self: start;
	font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", "Menlo", monospace;
	font-size: 0.82em;
	font-variant-numeric: tabular-nums;
	letter-spacing: 0.01em;
	color: var(--joplin-color-faded, #475569);
}
.joplin-image-date-frame::after {
	content: attr(data-source);
	grid-column: 2;
	grid-row: 2;
	justify-self: end;
	max-width: 46vw;
	overflow: hidden;
	text-overflow: ellipsis;
	font-family: "Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif;
	font-size: 0.78em;
	opacity: 0.72;
	color: var(--joplin-color-faded, #94a3b8);
}
.joplin-image-date-frame[data-source=""]::after {
	display: none;
}
@media print {
	.joplin-image-date-frame { break-inside: avoid; }
}
`.trim();

function pad2(n) {
	return String(n).padStart(2, '0');
}

function isValidDate(y, m, d) {
	if (m < 1 || m > 12 || d < 1 || d > 31) return false;
	const dt = new Date(Date.UTC(y, m - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const IMAGE_EXT_RE = /\.(?:png|jpe?g|webp|gif|bmp|jfif|svg|avif|tiff?)$/i;
const GENERIC_SOURCE_RE = /^(?:截图|截屏|屏幕截图|Screenshot|Screen Shot|image|clipboard|untitle|untitled|localfile|stickpicture|webclipper|img|dsc|photo|pic|screenshot_?)$/i;

// Parse a resource title like:
//   截图 2021-10-02 00-30-58.webp
//   RimWorldWin64 2021-10-04 23-58-25.webp
//   IMG_20230407_154044.webp
//   Screenshot_20190318-124215.webp
//   2023-10-06 10 11 38.webp
// Returns { date, source } or null. `date` is display-ready; `source` is the
// cleaned remainder of the filename (empty for generic names).
function parseImageMeta(title) {
	if (!title) return null;
	let s = String(title).trim();
	const extMatch = s.match(IMAGE_EXT_RE);
	if (extMatch) s = s.slice(0, s.length - extMatch[0].length);
	// Youdao backup titles often have a WEBRESOURCE<32 hex> prefix.
	s = s.replace(/^WEBRESOURCE[0-9a-fA-F]{32}/, '').replace(/^WEBRESOURCE/i, '');
	s = s.trim();

	const patterns = [
		// 2021-10-02 00-30-58 / 2021-10-02 00:30:58 / 2023-10-06 10 11 38
		{ re: /(?<![A-Za-z0-9])(20\d{2})[-_./](\d{1,2})[-_./](\d{1,2})[ T_]+(\d{1,2})[-_:. ](\d{2})(?:[-_:. ](\d{2}))?(?![A-Za-z0-9])/, time: true },
		// IMG_20230407_154044 / Screenshot_20190318-124215
		{ re: /(?<![A-Za-z0-9])(20\d{2})(\d{2})(\d{2})[-_ ]?(\d{2})(\d{2})(\d{2})(?![A-Za-z0-9])/, time: true },
		// 2021-10-02
		{ re: /(?<![A-Za-z0-9])(20\d{2})[-_./](\d{1,2})[-_./](\d{1,2})(?![A-Za-z0-9])/, time: false },
		// 20211002
		{ re: /(?<![A-Za-z0-9])(20\d{2})(\d{2})(\d{2})(?![A-Za-z0-9])/, time: false },
	];

	for (const p of patterns) {
		const m = p.re.exec(s);
		if (!m) continue;
		const y = Number(m[1]);
		const mo = Number(m[2]);
		const d = Number(m[3]);
		if (!isValidDate(y, mo, d)) continue;
		let date = `${y}-${pad2(mo)}-${pad2(d)}`;
		if (p.time) {
			const hh = Number(m[4]);
			const mm = Number(m[5]);
			const ss = m[6] !== undefined ? Number(m[6]) : null;
			if (hh > 23 || mm > 59 || (ss !== null && ss > 59)) continue;
			date += ` ${pad2(hh)}:${pad2(mm)}` + (ss !== null ? `:${pad2(ss)}` : '');
		}
		let rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length))
			.replace(/[_\-./·|]+/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
		if (GENERIC_SOURCE_RE.test(rest)) rest = '';
		return { date, source: rest };
	}
	return null;
}

function escapeAttr(value) {
	return String(value)
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}



module.exports = {
	default: function() {
		return {
			plugin: function(markdownIt, pluginOptions) {
				const defaultRender = markdownIt.renderer.rules.image;
				markdownIt.renderer.rules.image = function(tokens, idx, options, env, self) {
					const html = defaultRender
						? defaultRender.call(this, tokens, idx, options, env, self)
						: self.renderToken(tokens, idx, options);
					try {
						if (!pluginOptions || !pluginOptions.resources) return html;
						const token = tokens[idx];
						const src = token.attrGet ? token.attrGet('src') : '';
						let resourceId = '';
						const dataIdMatch = /data-resource-id="([0-9a-f]{32})"/.exec(html);
						if (dataIdMatch) {
							resourceId = dataIdMatch[1];
						} else {
							const srcMatch = /^:\/([0-9a-f]{32})/.exec(src || '');
							if (srcMatch) {
								resourceId = srcMatch[1];
							} else {
								// Rich Text mode rewrites :/id links to file URLs before
								// rendering, e.g. file:///.../resources/<id>.webp
								const fileMatch = /\/resources\/([0-9a-f]{32})(?:\.[a-z0-9]+)?(?:\?|#|$)/i.exec(src || '');
								if (fileMatch) resourceId = fileMatch[1];
							}
						}
						if (!resourceId) return html;
						const info = pluginOptions.resources[resourceId];
						const title = info && info.item ? info.item.title : '';
						const meta = parseImageMeta(title);
						if (!meta) return html;
						return `<span class="joplin-image-date-frame" data-date="${escapeAttr(meta.date)}" data-source="${escapeAttr(meta.source)}">${html}</span>`;
					} catch (error) {
						return html;
					}
				};
			},
			assets: function() {
				return [{ inline: true, mime: 'text/css', text: CSS }];
			},
		};
	},
};

module.exports._parseImageMeta = parseImageMeta;
