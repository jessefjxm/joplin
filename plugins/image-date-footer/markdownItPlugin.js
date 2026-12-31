// Image date footer — Markdown-It content script.
//
// Renders a compact metadata bar below images whose resource title contains a
// recognizable date/time, or (for photos with a date-less filename) whose JPEG
// EXIF block contains a capture time. The caption is exposed through CSS
// ::before/::after using data attributes, so it is display-only and is not
// serialized back into the note when the Rich Text editor saves.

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
	font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", "Menlo", "Microsoft YaHei", "Microsoft YaHei UI", "PingFang SC", monospace;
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
	font-family: "Segoe UI", "Microsoft YaHei", "Microsoft YaHei UI", "PingFang SC", sans-serif;
	font-size: 0.78em;
	opacity: 0.72;
	color: var(--joplin-color-faded, #94a3b8);
}
.joplin-image-date-frame[data-source=""]::after {
	display: none;
}
/* Until the screenshot-folder matcher finds a date, keep the image looking
   exactly like an ordinary image (the wrapper takes no box at all). */
.joplin-image-date-frame[data-pending="1"] {
	display: contents;
}
.joplin-image-date-frame[data-pending="1"]::before,
.joplin-image-date-frame[data-pending="1"]::after {
	display: none;
}
/* Two dates (resource/file time + filename/EXIF) may wrap on narrow notes. */
.joplin-image-date-frame[data-date-extra="1"]::before {
	white-space: normal;
}
/* Defensive fallback if the cleanup script has not run yet: never show the
   metadata bar when the wrapped image is gone. */
.joplin-image-date-frame:not(:has(> img)) {
	display: none !important;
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

const FALLBACK_MIN_TIME = new Date(2000, 0, 1).getTime();

function formatLocalTimestamp(ms) {
	const value = Number(ms);
	if (!Number.isFinite(value)) return null;
	const d = new Date(value);
	if (isNaN(d.getTime())) return null;
	return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function parseDisplayDateMs(value) {
	const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(value || '').trim());
	if (!match) return null;
	const ms = new Date(
		Number(match[1]),
		Number(match[2]) - 1,
		Number(match[3]),
		Number(match[4] || 0),
		Number(match[5] || 0),
		Number(match[6] || 0)
	).getTime();
	return Number.isFinite(ms) ? ms : null;
}

// Earliest resource/file time (excluding pre-2000 values). This is always
// displayed; filename/EXIF dates are shown alongside it when they differ.
// The screenshot folder date, when matched, is part of the file-time set so a
// screenshot normally shows one date instead of two nearly identical ones.
function getEarliestImageMeta(pluginOptions, info, screenshotMeta = null) {
	const item = info && info.item ? info.item : {};
	const candidates = [];
	const add = (value, source) => {
		const ms = Number(value);
		if (!Number.isFinite(ms) || ms < FALLBACK_MIN_TIME) return;
		const date = formatLocalTimestamp(ms);
		if (date) candidates.push({ ms, date, source });
	};
	add(item.user_created_time, '创建时间');
	add(item.created_time, '创建时间');
	add(item.user_updated_time, '修改时间');
	add(item.updated_time, '修改时间');

	if (screenshotMeta && screenshotMeta.date) {
		add(parseDisplayDateMs(screenshotMeta.date), screenshotMeta.source || '截图');
	}

	try {
		const filePath = resourceFilePath(pluginOptions, info);
		if (filePath) {
			const fs = nodeRequire('fs');
			if (fs && typeof fs.statSync === 'function') {
				const stat = fs.statSync(filePath);
				add(stat.birthtimeMs, '文件时间');
				add(stat.ctimeMs, '文件时间');
				add(stat.mtimeMs, '文件时间');
			}
		}
	} catch (error) {
		// ignore unreadable files
	}

	if (!candidates.length) return null;
	candidates.sort((a, b) => a.ms - b.ms);
	return { ms: candidates[0].ms, date: candidates[0].date, source: candidates[0].source };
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
		return { date, source: rest, type: 'filename' };
	}
	return null;
}

// ---------------------------------------------------------------------------
// EXIF fallback for photos whose resource title has no date (e.g. DSC_0001.jpg,
// IMG_1234.jpg or other renamed photos). Joplin's resource metadata has no
// EXIF fields, so the content script reads the JPEG/EXIF header directly from
// the profile resources directory (resourceBaseUrl is provided by Joplin).
// ---------------------------------------------------------------------------

function nodeRequire(name) {
	try {
		if (typeof require === 'function') return require(name);
	} catch (error) {
		// fall through to module.require
	}
	try {
		if (typeof module !== 'undefined' && module && typeof module.require === 'function') {
			return module.require(name);
		}
	} catch (error) {
		// not running in a Node module context
	}
	return null;
}

function resourceDirFromBase(base) {
	let s = String(base || '');
	if (!s) return '';
	s = s.replace(/^joplin-content:\/\/note-viewer\//, '');
	s = s.replace(/^file:\/\/\//, '').replace(/^file:\/\//, '');
	s = s.replace(/\/+$/, '');
	if (/^\/[A-Za-z]:\//.test(s)) s = s.slice(1);
	try {
		s = decodeURIComponent(s);
	} catch (error) {
		// keep the undecoded path if it contains a literal '%'
	}
	return s;
}

function resourceFilePath(pluginOptions, info) {
	const item = info && info.item;
	if (!item || !item.id) return null;
	const base = resourceDirFromBase(pluginOptions && pluginOptions.resourceBaseUrl);
	if (!base) return null;
	const fs = nodeRequire('fs');
	if (!fs || typeof fs.existsSync !== 'function') return null;

	const extensions = [];
	if (item.file_extension) {
		extensions.push(String(item.file_extension).replace(/^\./, ''));
	} else {
		const titleExt = /\.([A-Za-z0-9]+)$/.exec(item.title || '');
		if (titleExt) extensions.push(titleExt[1]);
	}
	if (!extensions.length) extensions.push('jpg', 'jpeg');

	for (const ext of extensions) {
		const filePath = `${base}/${item.id}.${ext}`;
		try {
			if (fs.existsSync(filePath)) return filePath;
		} catch (error) {
			// try the next extension
		}
	}
	return null;
}

function normalizeExifDate(value) {
	if (!value) return null;
	const match = /^\s*(\d{4})[:\-/](\d{2})[:\-/](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(String(value));
	if (!match) return null;
	const y = Number(match[1]);
	const mo = Number(match[2]);
	const d = Number(match[3]);
	const hh = Number(match[4]);
	const mm = Number(match[5]);
	const ss = Number(match[6]);
	if (!isValidDate(y, mo, d)) return null;
	if (hh > 23 || mm > 59 || ss > 59) return null;
	return `${y}-${pad2(mo)}-${pad2(d)} ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
}

function parseExifDateBuffer(buf) {
	if (!buf || buf.length < 12) return null;
	if (buf[0] !== 0xff || buf[1] !== 0xd8) return null; // JPEG SOI

	let offset = 2;
	while (offset + 4 <= buf.length) {
		if (buf[offset] !== 0xff) {
			offset += 1;
			continue;
		}
		const marker = buf[offset + 1];
		if (marker === 0xff) {
			offset += 1;
			continue;
		}
		if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
			offset += 2;
			continue;
		}
		if (marker === 0xda) break; // start of image scan
		const length = (buf[offset + 2] << 8) | buf[offset + 3];
		if (length < 2) break;
		const segStart = offset + 4;
		const segEnd = offset + 2 + length;
		if (segEnd > buf.length) break;
		if (marker === 0xe1 && segEnd - segStart >= 6 &&
			buf[segStart] === 0x45 && buf[segStart + 1] === 0x78 &&
			buf[segStart + 2] === 0x69 && buf[segStart + 3] === 0x66 &&
			buf[segStart + 4] === 0x00 && buf[segStart + 5] === 0x00) {
			const date = parseTiffExifDate(buf, segStart + 6, segEnd);
			if (date) return date;
		}
		offset = segEnd;
	}
	return null;
}

function parseTiffExifDate(buf, tiffStart, end) {
	if (tiffStart + 8 > end) return null;
	const byteOrder0 = buf[tiffStart];
	const byteOrder1 = buf[tiffStart + 1];
	let littleEndian;
	if (byteOrder0 === 0x49 && byteOrder1 === 0x49) littleEndian = true;
	else if (byteOrder0 === 0x4d && byteOrder1 === 0x4d) littleEndian = false;
	else return null;

	const readU16 = (pos) => {
		if (pos < 0 || pos + 2 > end) return -1;
		return littleEndian
			? (buf[pos] | (buf[pos + 1] << 8))
			: ((buf[pos] << 8) | buf[pos + 1]);
	};
	const readU32 = (pos) => {
		if (pos < 0 || pos + 4 > end) return -1;
		return littleEndian
			? ((buf[pos] | (buf[pos + 1] << 8) | (buf[pos + 2] << 16) | (buf[pos + 3] << 24)) >>> 0)
			: (((buf[pos] << 24) | (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3]) >>> 0);
	};
	const readAscii = (valuePos, count) => {
		if (count <= 0 || count > 256) return '';
		const start = count <= 4 ? valuePos : tiffStart + readU32(valuePos);
		if (start < 0 || start + count > end) return '';
		let value = '';
		for (let i = 0; i < count; i++) {
			const ch = buf[start + i];
			if (ch === 0) break;
			value += String.fromCharCode(ch);
		}
		return value;
	};
	const readIfd = (relativeOffset) => {
		const result = {};
		if (!relativeOffset) return result;
		const ifdPos = tiffStart + relativeOffset;
		if (ifdPos < 0 || ifdPos + 2 > end) return result;
		const count = readU16(ifdPos);
		if (count <= 0 || count > 512) return result;
		for (let i = 0; i < count; i++) {
			const entry = ifdPos + 2 + i * 12;
			if (entry + 12 > end) break;
			const tag = readU16(entry);
			const type = readU16(entry + 2);
			const valueCount = readU32(entry + 4);
			if (tag < 0 || type < 0 || valueCount < 0) continue;
			if ((tag === 0x0132 || tag === 0x9003 || tag === 0x9004) && type === 2) {
				const value = readAscii(entry + 8, valueCount);
				if (value) result[tag] = value;
			} else if (tag === 0x8769 && type === 4 && valueCount >= 1) {
				result.exifIfd = readU32(entry + 8);
			}
		}
		return result;
	};

	if (readU16(tiffStart + 2) !== 42) return null;
	const ifd0 = readIfd(readU32(tiffStart + 4));
	const exifIfd = ifd0.exifIfd ? readIfd(ifd0.exifIfd) : {};
	const candidates = [
		exifIfd[0x9003], // DateTimeOriginal
		exifIfd[0x9004], // DateTimeDigitized
		ifd0[0x9003],
		ifd0[0x9004],
		ifd0[0x0132], // DateTime (modify time) as last fallback
	];
	for (const candidate of candidates) {
		const date = normalizeExifDate(candidate);
		if (date) return date;
	}
	return null;
}

// Screenshot dates learned by the TinyMCE helper are cached in
// <profile>/screenshot-dates.json. Reading this small file lets the Markdown
// viewer (which has no Node access to the screenshot folder) show the same
// date once the image has been matched in the Rich Text editor.
const SCREENSHOT_MAP_CACHE = { filePath: '', mtimeMs: -1, entries: {} };

function screenshotMappingFilePath(pluginOptions) {
	const base = resourceDirFromBase(pluginOptions && pluginOptions.resourceBaseUrl);
	if (!base) return null;
	const profileDir = base.replace(/[\\/]+resources[\\/]*$/i, '');
	if (!profileDir || profileDir === base) return null;
	return `${profileDir}/screenshot-dates.json`;
}

function getScreenshotMeta(pluginOptions, info) {
	const item = info && info.item;
	if (!item || !item.id) return null;
	try {
		const filePath = screenshotMappingFilePath(pluginOptions);
		if (!filePath) return null;
		const fs = nodeRequire('fs');
		if (!fs || typeof fs.statSync !== 'function') return null;
		let stat;
		try {
			stat = fs.statSync(filePath);
		} catch (error) {
			return null;
		}
		if (SCREENSHOT_MAP_CACHE.filePath !== filePath || SCREENSHOT_MAP_CACHE.mtimeMs !== stat.mtimeMs) {
			let entries = {};
			try {
				const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
				if (parsed && parsed.entries && typeof parsed.entries === 'object') entries = parsed.entries;
			} catch (error) {
				entries = {};
			}
			SCREENSHOT_MAP_CACHE.filePath = filePath;
			SCREENSHOT_MAP_CACHE.mtimeMs = stat.mtimeMs;
			SCREENSHOT_MAP_CACHE.entries = entries;
		}
		const entry = SCREENSHOT_MAP_CACHE.entries[item.id];
		if (!entry || !entry.date) return null;
		return { date: String(entry.date), source: String(entry.source || '截图'), type: 'screenshot' };
	} catch (error) {
		return null;
	}
}

function readExifDateFromFile(filePath) {
	try {
		const fs = nodeRequire('fs');
		if (!fs || typeof fs.openSync !== 'function') return null;
		const fd = fs.openSync(filePath, 'r');
		try {
			const stat = fs.fstatSync(fd);
			const size = Math.min(Number(stat.size) || 0, 1024 * 1024);
			if (size < 4) return null;
			const buffer = Buffer.alloc(size);
			const bytesRead = fs.readSync(fd, buffer, 0, size, 0);
			return parseExifDateBuffer(buffer.subarray(0, bytesRead));
		} finally {
			fs.closeSync(fd);
		}
	} catch (error) {
		return null;
	}
}

const EXIF_CACHE = new Map();

function getExifMeta(pluginOptions, info) {
	const item = info && info.item;
	if (!item || !item.id) return null;
	const key = `${item.id}:${item.updated_time || ''}:${item.size || ''}:${item.file_extension || ''}`;
	if (EXIF_CACHE.has(key)) return EXIF_CACHE.get(key);
	let meta = null;
	try {
		const filePath = resourceFilePath(pluginOptions, info);
		if (filePath) {
			const date = readExifDateFromFile(filePath);
			if (date) meta = { date, source: 'EXIF', type: 'exif' };
		}
	} catch (error) {
		meta = null;
	}
	EXIF_CACHE.set(key, meta);
	return meta;
}

function timeTypeLabel(meta) {
	if (!meta) return '时间';
	if (meta.type === 'filename') return '文件名时间';
	if (meta.type === 'exif') return 'EXIF时间';
	if (meta.type === 'screenshot') return '截图时间';
	const source = String(meta.source || '').trim();
	if (!source) return '时间';
	return /时间$/.test(source) ? source : `${source}时间`;
}

// Every displayed date is a self-contained "type + timestamp" pair. A source
// filename remainder (e.g. RimWorldWin64) is kept after the timestamp so the
// time-type label itself always ends with "时间".
function formatMetaTime(meta) {
	if (!meta || !meta.date) return '';
	let text = `${timeTypeLabel(meta)} ${meta.date}`;
	if (meta.type === 'filename' && meta.source) text += `（${meta.source}）`;
	return text;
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
						let preferred = parseImageMeta(title);
						if (!preferred) {
							// Filename has no date: fall back to the photo's internal
							// EXIF capture time (DateTimeOriginal / DateTimeDigitized).
							preferred = getExifMeta(pluginOptions, info);
						}
						let screenshotMeta = null;
						if (!preferred) {
							screenshotMeta = getScreenshotMeta(pluginOptions, info);
							if (screenshotMeta) preferred = screenshotMeta;
						}

						// Clipboard screenshots get a hash-like resource title and no
						// EXIF. Leave a pending wrapper so screenshotDate.js can match
						// them against the timestamped files in the screenshot folder.
						const hashTitle = /^[0-9a-f]{32}\.[a-z0-9]+$/i.test(String(title || ''));
						if (!preferred && hashTitle) {
							const filePath = resourceFilePath(pluginOptions, info);
							if (filePath) {
								const fallback = getEarliestImageMeta(pluginOptions, info, null);
								const fallbackAttrs = fallback
									? ` data-fallback-date="${escapeAttr(fallback.date)}" data-fallback-source="${escapeAttr(fallback.source)}"`
									: '';
								return `<span class="joplin-image-date-frame" data-pending="1" data-resource-id="${escapeAttr(resourceId)}" data-resource-path="${escapeAttr(filePath)}"${fallbackAttrs}>${html}</span>`;
							}
						}

						const earliest = getEarliestImageMeta(pluginOptions, info, screenshotMeta);
						const renderText = (text) => {
							// Every time type (including single-date ones) is shown
							// as "type + timestamp" together; the far-right source
							// column is intentionally empty.
							return `<span class="joplin-image-date-frame" data-date="${escapeAttr(text)}" data-source="" data-date-extra="1">${html}</span>`;
						};
						if (!preferred && earliest) {
							return renderText(formatMetaTime(earliest));
						}
						if (preferred && !earliest) {
							return renderText(formatMetaTime(preferred));
						}
						if (preferred && earliest) {
							const preferredMs = parseDisplayDateMs(preferred.date);
							if (preferredMs !== null && preferredMs === earliest.ms) {
								return renderText(formatMetaTime(preferred));
							}
							const pairs = [
								{ ms: earliest.ms, text: formatMetaTime(earliest) },
								{
									ms: preferredMs === null ? Number.POSITIVE_INFINITY : preferredMs,
									text: formatMetaTime(preferred),
								},
							].sort((a, b) => a.ms - b.ms);
							return renderText(pairs.map((pair) => pair.text).join(' · '));
						}
						return html;
					} catch (error) {
						return html;
					}
				};
			},
			assets: function() {
				return [
					{ inline: true, mime: 'text/css', text: CSS },
					{ name: 'tinyMceCleanup.js', mime: 'application/javascript' },
					{ name: 'screenshotDate.js', mime: 'application/javascript' },
				];
			},
		};
	},
};

module.exports._parseImageMeta = parseImageMeta;
module.exports._parseExifDateBuffer = parseExifDateBuffer;
module.exports._readExifDateFromFile = readExifDateFromFile;
module.exports._getEarliestImageMeta = getEarliestImageMeta;
