// Screenshot date matcher for the image-date-footer plugin.
//
// Clipboard screenshots arrive in Joplin with a hash-like resource title and no
// EXIF. The local screenshot tool also saves the same image (as JPEG) into
// D:\Picutres\电脑截图 with a timestamp filename. This script hashes both sides
// with a small perceptual hash (dHash) using browser canvas APIs, then fills in
// data-date on the pending wrapper. It writes the successful mappings to
// <profile>/screenshot-dates.json so the Markdown viewer (which has no Node
// access) can also show the same date via the Markdown-It content script.
(function() {
	'use strict';

	var PENDING_SELECTOR = '.joplin-image-date-frame[data-pending="1"]';
	var SCREENSHOT_DIR = 'D:\\Picutres\\电脑截图';
	var MATCH_RETRY_MS = 30000;

	function parentWindow() {
		try {
			if (window.parent && window.parent !== window) return window.parent;
		} catch (error) {
			// ignore
		}
		return window;
	}

	var win = parentWindow();

	function nodeRequire(name) {
		try {
			if (win.require) return win.require(name);
		} catch (error) {
			// ignore
		}
		try {
			if (typeof require === 'function') return require(name);
		} catch (error) {
			// ignore
		}
		return null;
	}

	var fs = nodeRequire('fs');
	var pathModule = nodeRequire('path');
	let canUseParentDom = false;
	try {
		canUseParentDom = !!(win.document && win.createImageBitmap);
	} catch (error) {
		canUseParentDom = false;
	}
	if (!fs || !pathModule || !canUseParentDom) return;

	function pad2(value) {
		return value < 10 ? '0' + value : String(value);
	}

	function parseScreenshotDate(name) {
		let match = /^(\d{4})-(\d{2})-(\d{2})[ _-](\d{2})-(\d{2})-(\d{2})(?:\.|$)/.exec(name);
		if (!match) match = /^(\d{4})(\d{2})(\d{2})[ _-]?(\d{2})(\d{2})(\d{2})(?:\.|$)/.exec(name);
		if (!match) return null;
		return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}:${match[6]}`;
	}

	function mimeFromPath(filePath) {
		const lower = String(filePath).toLowerCase();
		if (lower.endsWith('.webp')) return 'image/webp';
		if (lower.endsWith('.png')) return 'image/png';
		if (lower.endsWith('.gif')) return 'image/gif';
		if (lower.endsWith('.bmp')) return 'image/bmp';
		return 'image/jpeg';
	}

	async function hashFile(filePath) {
		const bytes = fs.readFileSync(filePath);
		const bitmap = await win.createImageBitmap(new win.Blob([bytes], { type: mimeFromPath(filePath) }));
		const canvas = win.document.createElement('canvas');
		canvas.width = 9;
		canvas.height = 8;
		const ctx = canvas.getContext('2d');
		if (!ctx) throw new Error('No 2d canvas context');
		ctx.drawImage(bitmap, 0, 0, 9, 8);
		const data = ctx.getImageData(0, 0, 9, 8).data;
		const lum = (index) => 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
		let bits = 0n;
		for (let y = 0; y < 8; y++) {
			for (let x = 0; x < 8; x++) {
				const offset = (y * 9 + x) * 4;
				bits = (bits << 1n) | (lum(offset) > lum(offset + 4) ? 1n : 0n);
			}
		}
		return { hash: bits, width: bitmap.width, height: bitmap.height };
	}

	function hammingDistance(a, b) {
		let value = a ^ b;
		let count = 0;
		while (value) {
			count += Number(value & 1n);
			value >>= 1n;
		}
		return count;
	}

	// ---- screenshot folder index ----
	let screenshotList = [];
	let screenshotCache = new Map();
	let screenshotDirMtime = -1;

	async function loadScreenshots() {
		let dirStat;
		try {
			dirStat = fs.statSync(SCREENSHOT_DIR);
		} catch (error) {
			return;
		}
		if (dirStat.mtimeMs === screenshotDirMtime && screenshotList.length) return;
		screenshotDirMtime = dirStat.mtimeMs;
		let names;
		try {
			names = fs.readdirSync(SCREENSHOT_DIR);
		} catch (error) {
			return;
		}
		const nextList = [];
		for (const name of names) {
			if (!/\.(?:jpe?g|png|webp)$/i.test(name)) continue;
			const date = parseScreenshotDate(name);
			if (!date) continue;
			const fullPath = pathModule.join(SCREENSHOT_DIR, name);
			let stat;
			try {
				stat = fs.statSync(fullPath);
			} catch (error) {
				continue;
			}
			const key = `${name}\u0000${stat.mtimeMs}\u0000${stat.size}`;
			let entry = screenshotCache.get(key);
			if (!entry) {
				try {
					const meta = await hashFile(fullPath);
					entry = {
						name,
						date,
						source: '截图',
						mtimeMs: stat.mtimeMs,
						size: stat.size,
						hash: meta.hash,
						width: meta.width,
						height: meta.height,
					};
					screenshotCache.set(key, entry);
				} catch (error) {
					continue;
				}
			}
			nextList.push(entry);
		}
		screenshotList = nextList;
	}

	// ---- Joplin resource hash cache ----
	const resourceHashCache = new Map();

	async function hashResource(filePath) {
		let stat;
		try {
			stat = fs.statSync(filePath);
		} catch (error) {
			return null;
		}
		const key = `${filePath}\u0000${stat.mtimeMs}\u0000${stat.size}`;
		if (resourceHashCache.has(key)) return resourceHashCache.get(key);
		let meta = null;
		try {
			meta = await hashFile(filePath);
		} catch (error) {
			meta = null;
		}
		resourceHashCache.set(key, meta);
		return meta;
	}

	async function matchResource(filePath) {
		await loadScreenshots();
		const meta = await hashResource(filePath);
		if (!meta) return null;
		let best = null;
		for (const entry of screenshotList) {
			if (entry.width !== meta.width || entry.height !== meta.height) continue;
			const distance = hammingDistance(entry.hash, meta.hash);
			if (distance > 2) continue;
			if (!best || distance < best.distance || (distance === best.distance && entry.mtimeMs > best.entry.mtimeMs)) {
				best = { distance, entry };
			}
		}
		return best ? best.entry : null;
	}

	// ---- mapping file shared with the Markdown-It content script ----
	function mappingFilePath(resourcePath) {
		const profileDir = pathModule.dirname(pathModule.dirname(resourcePath));
		return pathModule.join(profileDir, 'screenshot-dates.json');
	}

	function readMappingFile(filePath) {
		try {
			const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
			if (parsed && parsed.entries && typeof parsed.entries === 'object') return parsed.entries;
		} catch (error) {
			// not created yet
		}
		return {};
	}

	function persistMapping(resourcePath, resourceId, entry) {
		try {
			const filePath = mappingFilePath(resourcePath);
			const entries = readMappingFile(filePath);
			const previous = entries[resourceId];
			if (previous && previous.date === entry.date && previous.source === entry.source) return;
			entries[resourceId] = { date: entry.date, source: entry.source || '截图', file: entry.name };
			const body = JSON.stringify({ version: 1, updatedAt: Date.now(), entries }, null, 2) + '\n';
			const tempPath = `${filePath}.tmp`;
			try {
				fs.writeFileSync(tempPath, body, 'utf8');
				fs.renameSync(tempPath, filePath);
			} catch (error) {
				fs.writeFileSync(filePath, body, 'utf8');
			}
		} catch (error) {
			// persistence is best-effort; the footer is already updated in the editor
		}
	}

	function timeTypeLabel(source) {
		const value = String(source || '').trim();
		if (!value) return '时间';
		return /时间$/.test(value) ? value : `${value}时间`;
	}

	function unwrap(wrapper) {
		const parent = wrapper.parentNode;
		if (!parent) return;
		while (wrapper.firstChild) parent.insertBefore(wrapper.firstChild, wrapper);
		parent.removeChild(wrapper);
	}

	let scanning = false;

	async function scan() {
		if (scanning) return;
		const wrappers = Array.from(document.querySelectorAll(PENDING_SELECTOR));
		if (!wrappers.length) return;
		scanning = true;
		try {
			for (const wrapper of wrappers) {
				if (!wrapper.isConnected) continue;
				const resourcePath = wrapper.getAttribute('data-resource-path');
				const resourceId = wrapper.getAttribute('data-resource-id');
				if (!resourcePath || !resourceId) continue;
				let entry = null;
				try {
					entry = await matchResource(resourcePath);
				} catch (error) {
					entry = null;
				}
				if (entry) {
					wrapper.setAttribute('data-date', `${timeTypeLabel(entry.source || '截图')} ${entry.date}`);
					wrapper.setAttribute('data-source', '');
					wrapper.setAttribute('data-date-extra', '1');
					wrapper.removeAttribute('data-pending');
					wrapper.removeAttribute('data-pending-since');
					wrapper.removeAttribute('data-resource-path');
					persistMapping(resourcePath, resourceId, entry);
				} else {
					const since = Number(wrapper.getAttribute('data-pending-since') || 0);
					if (!since) {
						wrapper.setAttribute('data-pending-since', String(Date.now()));
					} else if (Date.now() - since > MATCH_RETRY_MS) {
						const fallbackDate = wrapper.getAttribute('data-fallback-date');
						if (fallbackDate) {
							wrapper.setAttribute('data-date', `${timeTypeLabel(wrapper.getAttribute('data-fallback-source'))} ${fallbackDate}`);
							wrapper.setAttribute('data-source', '');
							wrapper.setAttribute('data-date-extra', '1');
							wrapper.removeAttribute('data-pending');
							wrapper.removeAttribute('data-pending-since');
							wrapper.removeAttribute('data-resource-path');
							wrapper.removeAttribute('data-fallback-date');
							wrapper.removeAttribute('data-fallback-source');
						} else {
							unwrap(wrapper);
						}
					}
				}
			}
		} finally {
			scanning = false;
		}
	}

	function init() {
		scan();
		let scheduled = false;
		const schedule = () => {
			if (scheduled) return;
			scheduled = true;
			setTimeout(() => {
				scheduled = false;
				scan();
			}, 120);
		};
		try {
			const observer = new MutationObserver(schedule);
			observer.observe(document.body, { childList: true, subtree: true });
		} catch (error) {
			// fall back to the interval below
		}
		setInterval(schedule, 2500);
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}
})();
