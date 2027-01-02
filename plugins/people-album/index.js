// Joplin plugin: 人物相册 (local.joplin.people)
// A dockable "人物" panel: people list + Picasa-style photo wall (default) / timeline toggle.
// Reads a local index + small thumbnail cache from the plugin data directory. Original
// photos remain Joplin resources (never copied); names/descriptions are stored in the
// plugin data's people.json.

const PANEL_ID = 'people';
const COMMAND_NAME = 'togglePeoplePanel';
const PANEL_TITLE = '人物';

let panel;
let panelVisible = false;
let panelReady = false;
let dataDir = '';
let fs = null;
let pathMod = null;

const PANEL_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: #f3f5f9; color: #1c2430; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif; font-size: 13px; line-height: 1.5; }
button, input, textarea { font: inherit; }
button { cursor: pointer; }
img { display: block; }
#app { height: 100vh; display: flex; flex-direction: column; min-width: 0; }
.pp-head { flex: 0 0 auto; display: flex; align-items: center; gap: 10px; padding: 9px 12px 8px; background: #fff; border-bottom: 1px solid #e3e7ee; }
.pp-head-title { font-size: 15px; font-weight: 700; letter-spacing: .2px; display: flex; align-items: center; gap: 6px; }
.pp-head-title .pp-sub { font-weight: 400; font-size: 11px; color: #667085; margin-left: 3px; }
.pp-head-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.pp-seg { display: flex; border: 1px solid #e3e7ee; border-radius: 8px; overflow: hidden; background: #f8fafc; }
.pp-seg button { border: none; background: transparent; padding: 5px 10px; font-size: 12px; color: #475467; }
.pp-seg button.on { background: #2563eb; color: #fff; font-weight: 600; box-shadow: 0 2px 8px rgba(37,99,235,.25); }
.pp-body { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 168px minmax(0, 1fr); }
.pp-people { background: #fff; border-right: 1px solid #e3e7ee; overflow-y: auto; padding: 10px 8px 12px; }
.pp-people-title { display: flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 700; color: #667085; letter-spacing: .3px; padding: 0 5px 6px; }
.pp-people-title span { font-weight: 400; opacity: .8; }
.pp-person { display: flex; align-items: center; gap: 8px; width: 100%; border: 1px solid transparent; background: transparent; border-radius: 10px; padding: 6px 6px; margin-bottom: 3px; text-align: left; color: #344054; }
.pp-person:hover { background: #f8fafc; }
.pp-person.active { background: #f1f6ff; border-color: #bfd4ff; }
.pp-person img { width: 38px; height: 38px; border-radius: 10px; object-fit: cover; flex: 0 0 38px; background: #e5e7eb; }
.pp-person .pp-pname { font-size: 12.5px; font-weight: 600; color: #1c2430; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp-person .pp-pmeta { font-size: 10.5px; color: #667085; white-space: nowrap; }
.pp-person .pp-pending { display: inline-block; font-size: 9.5px; font-weight: 500; color: #b45309; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 999px; padding: 0 4px; margin-left: 3px; vertical-align: 1px; }
.pp-main { min-width: 0; overflow-y: auto; padding: 12px 14px 26px; }
.pp-person-head { display: flex; gap: 11px; align-items: flex-start; }
.pp-avatar { width: 58px; height: 58px; border-radius: 14px; object-fit: cover; flex: 0 0 58px; border: 2px solid #fff; box-shadow: 0 0 0 1px #e3e7ee; }
.pp-info { flex: 1 1 auto; min-width: 0; }
.pp-name-row { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.pp-name-input { border: 1px solid transparent; background: transparent; border-radius: 6px; padding: 1px 4px; margin-left: -4px; font-size: 18px; font-weight: 700; color: #1c2430; width: 200px; max-width: 100%; outline: none; }
.pp-name-input:hover { background: #fff; border-color: #e3e7ee; }
.pp-name-input:focus { background: #fff; border-color: #93c5fd; box-shadow: 0 0 0 3px rgba(37,99,235,.08); }
.pp-badge-pending { font-size: 10.5px; background: #fff7ed; color: #b45309; border: 1px solid #fed7aa; border-radius: 999px; padding: 0 7px; }
.pp-stats { font-size: 11.5px; color: #667085; margin-top: 2px; }
.pp-desc-label { display: block; font-size: 11px; font-weight: 600; color: #475467; margin: 9px 0 4px; }
.pp-desc-input { width: 100%; border: 1px solid #e3e7ee; border-radius: 8px; padding: 6px 8px; font-size: 12.5px; line-height: 1.5; color: #344054; background: #fcfcfd; resize: vertical; min-height: 48px; outline: none; }
.pp-desc-input:focus { background: #fff; border-color: #93c5fd; box-shadow: 0 0 0 3px rgba(37,99,235,.08); }
.pp-save-state { font-size: 10.5px; color: #667085; margin-left: 5px; }
.pp-toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 10px 0 9px; padding-top: 9px; border-top: 1px solid #e9edf3; }
.pp-chip { border: 1px solid #e3e7ee; background: #fff; border-radius: 999px; padding: 3px 10px; font-size: 11.5px; color: #475467; }
.pp-chip.on { background: #e8efff; border-color: #bfd4ff; color: #1d4ed8; font-weight: 600; }
.pp-toolbar .pp-hint { margin-left: auto; font-size: 10.5px; color: #98a2b3; }
.pp-wall { columns: 206px; column-gap: 11px; }
.pp-card { break-inside: avoid; margin-bottom: 11px; background: #fff; border: 1px solid #e3e7ee; border-radius: 11px; overflow: hidden; position: relative; cursor: pointer; box-shadow: 0 4px 12px rgba(20,30,50,.04); }
.pp-card:hover { border-color: #93c5fd; box-shadow: 0 8px 22px rgba(37,99,235,.12); }
.pp-photo { position: relative; overflow: hidden; background: #e5e7eb; }
.pp-photo img { width: 100%; height: auto; }
.pp-face-box { position: absolute; border: 2.5px solid #ff3b30; border-radius: 50%; box-shadow: 0 0 0 1.5px rgba(255,255,255,.88), 0 0 12px rgba(255,59,48,.65); pointer-events: none; }
.pp-idx { position: absolute; left: 5px; bottom: 5px; background: rgba(0,0,0,.62); color: #fff; border-radius: 5px; padding: 1px 6px; font-size: 10.5px; }
.pp-cap { display: flex; justify-content: space-between; gap: 6px; padding: 5px 8px; font-size: 11px; color: #667085; }
.pp-hover { position: absolute; left: 0; right: 0; bottom: 0; padding: 30px 9px 9px; background: linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,.78) 38%, rgba(0,0,0,.9) 100%); color: #fff; opacity: 0; transition: opacity .15s; pointer-events: none; }
.pp-card:hover .pp-hover { opacity: 1; }
.pp-hover b { display: block; font-size: 12px; line-height: 1.4; }
.pp-hover p { margin: 3px 0 0; font-size: 11px; line-height: 1.45; opacity: .92; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.pp-empty { color: #667085; padding: 30px 6px; text-align: center; }
.pp-year { font-size: 12.5px; font-weight: 700; color: #344054; margin: 11px 0 7px; display: flex; align-items: baseline; gap: 7px; }
.pp-year span { font-weight: 400; font-size: 10.5px; color: #98a2b3; }
.pp-tl { display: flex; align-items: flex-start; gap: 10px; border: 1px solid #e3e7ee; border-radius: 10px; padding: 8px; margin-bottom: 7px; background: #fff; cursor: pointer; }
.pp-tl:hover { border-color: #bfd4ff; box-shadow: 0 4px 14px rgba(37,99,235,.08); }
.pp-tl-thumb { flex: 0 0 62px; width: 62px; }
.pp-tl-thumb img.pp-crop { width: 62px; height: 62px; object-fit: cover; border-radius: 9px; border: 1px solid #e3e7ee; background: #111; }
.pp-tl-thumb .pp-photo { border-radius: 8px; }
.pp-tl-main { flex: 1 1 auto; min-width: 0; }
.pp-tl-top { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 10.5px; color: #667085; }
.pp-idx2 { background: #fff1f0; color: #b42318; border-radius: 5px; padding: 0 5px; font-weight: 600; }
.pp-tl-title { font-size: 12.5px; font-weight: 600; color: #1849a9; margin: 2px 0 1px; }
.pp-excerpt { margin: 0; font-size: 11.5px; line-height: 1.5; color: #475467; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.pp-link { border: none; background: none; padding: 0; color: #2563eb; font-size: 11px; margin-top: 2px; }
.pp-modal { position: fixed; inset: 0; z-index: 50; background: rgba(10,15,25,.64); display: flex; align-items: center; justify-content: center; padding: 14px; backdrop-filter: blur(2px); }
.pp-modal[hidden] { display: none; }
.pp-modal-card { background: #fff; border-radius: 13px; width: 100%; max-width: 620px; max-height: 94vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
.pp-modal-img-wrap { background: #0b1020; padding: 9px; display: flex; justify-content: center; align-items: center; flex: 1 1 auto; min-height: 120px; overflow: hidden; }
.pp-modal-photo { position: relative; max-width: 100%; display: inline-block; line-height: 0; }
.pp-modal-photo img { max-width: 100%; max-height: 50vh; width: auto; height: auto; border-radius: 6px; }
.pp-modal-bar { display: flex; align-items: center; justify-content: center; gap: 9px; padding: 6px 10px; background: #0b1020; color: #cbd5e1; font-size: 11px; }
.pp-modal-bar button { border: 1px solid #334155; background: #151b2b; color: #dbe4f0; border-radius: 7px; padding: 3px 9px; font-size: 11px; }
.pp-modal-info { padding: 11px 15px 13px; overflow-y: auto; }
.pp-modal-close { float: right; border: none; background: #f2f4f7; border-radius: 50%; width: 26px; height: 26px; color: #475467; font-size: 13px; line-height: 1; }
.pp-modal-title { font-size: 14px; font-weight: 700; color: #1849a9; margin: 4px 0 3px; line-height: 1.4; }
.pp-modal-meta { font-size: 11px; color: #667085; }
.pp-modal-quote { border-left: 3px solid #cbd5e1; margin: 8px 0; padding: 1px 0 1px 9px; font-size: 12.5px; line-height: 1.6; color: #475467; white-space: pre-wrap; }
.pp-modal-desc { background: #f8fafc; border: 1px solid #e3e7ee; border-radius: 8px; padding: 7px 9px; margin: 8px 0; font-size: 11.5px; color: #475467; white-space: pre-wrap; }
.pp-modal-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 9px; }
.pp-btn { border: 1px solid #e3e7ee; background: #fff; border-radius: 8px; padding: 5px 10px; font-size: 12px; color: #344054; }
.pp-btn:hover { background: #f8fafc; }
.pp-btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
.pp-btn.primary:hover { background: #1d4ed8; }
.pp-toast { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%) translateY(12px); background: #101828; color: #fff; padding: 7px 13px; border-radius: 9px; font-size: 12px; opacity: 0; transition: all .2s; pointer-events: none; z-index: 80; }
.pp-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
.pp-error { margin: 22px; padding: 16px; background: #fff; border: 1px solid #fed7aa; border-radius: 12px; color: #7c2d12; font-size: 12.5px; line-height: 1.7; }
@media (max-width: 540px) {
  .pp-body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .pp-people { border-right: none; border-bottom: 1px solid #e3e7ee; display: flex; gap: 5px; overflow-x: auto; overflow-y: hidden; padding: 7px 8px; }
  .pp-people-title { display: none; }
  .pp-person { width: auto; flex: 0 0 auto; margin: 0; padding: 4px 7px; }
  .pp-person img { width: 30px; height: 30px; flex-basis: 30px; }
  .pp-person .pp-pmeta { display: none; }
  .pp-main { padding: 10px 11px 22px; }
}
`;

function nodeRequire(name) {
	try {
		if (typeof joplin !== 'undefined' && joplin && typeof joplin.require === 'function') return joplin.require(name);
	} catch (e) {}
	try {
		if (typeof joplin !== 'undefined' && joplin && joplin.plugins && typeof joplin.plugins.require === 'function') return joplin.plugins.require(name);
	} catch (e) {}
	try {
		if (typeof require === 'function') return require(name);
	} catch (e) {}
	try {
		if (typeof module !== 'undefined' && module && typeof module.require === 'function') return module.require(name);
	} catch (e) {}
	return null;
}

function readData() {
	if (!fs || !pathMod || !dataDir) return null;
	const file = pathMod.join(dataDir, 'people.json');
	if (!fs.existsSync(file)) return null;
	return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function dataUrl(relPath) {
	if (!relPath || !fs || !pathMod) return '';
	const p = pathMod.join(dataDir, relPath);
	if (!fs.existsSync(p)) return '';
	return 'data:image/jpeg;base64,' + fs.readFileSync(p).toString('base64');
}

function buildPayload(raw) {
	const payload = {
		generatedAt: raw.generatedAt || '',
		folders: Array.isArray(raw.folders) ? raw.folders : [],
		relations: Array.isArray(raw.relations) ? raw.relations : [],
		// Only lightweight paths go into the initial HTML. Images are fetched on demand
		// through the getImages message so the HTML stays far below Joplin's setHtml limit
		// even as more diaries/faces are added.
		people: (raw.people || []).map(p => ({ ...p })),
		entries: (raw.entries || []).map(e => ({ ...e })),
	};
	return payload;
}

async function getImages(paths) {
	const out = {};
	for (const rel of (Array.isArray(paths) ? paths : []).slice(0, 80)) {
		if (typeof rel !== 'string' || !rel || rel.includes('..') || pathMod.isAbsolute(rel)) continue;
		try { out[rel] = dataUrl(rel); } catch (e) {}
	}
	return { ok: true, images: out };
}

async function fetchTags() {
	try {
		const res = await joplin.data.get(['tags'], { fields: ['id', 'title'], limit: 100 });
		const items = Array.isArray(res) ? res : ((res && res.items) || []);
		return items.filter(t => t && t.id && t.title).map(t => ({ id: t.id, title: t.title }));
	} catch (e) {
		console.warn('[people] fetchTags failed:', e);
		return [];
	}
}

function buildHtml(payload) {
	const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
	return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>' + PANEL_CSS + '</style></head><body>'
		+ '<div id="app"></div>'
		+ '<script id="people-data" type="application/json">' + json + '</script>'
		+ '</body></html>';
}

function errorHtml(message) {
	return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><style>' + PANEL_CSS + '</style></head><body><div class="pp-error"><b>人物相册：还没有数据</b><br>' + message + '<br><br>请运行 <code>work/people-plugin/build_data.py</code>，并把生成的 <code>data</code> 目录内容复制到本插件的数据目录（<code>plugin-data/local.joplin.people</code>），然后重启 Joplin。</div></body></html>';
}

async function refreshPanel() {
	if (!panel) return;
	let raw = null;
	try { raw = readData(); } catch (e) { console.warn('[people] read data failed:', e); }
	if (!raw) {
		await joplin.views.panels.setHtml(panel, errorHtml('未找到 people.json。'));
		return;
	}
	const payload = buildPayload(raw);
	payload.tags = await fetchTags();
	await joplin.views.panels.setHtml(panel, buildHtml(payload));
}

function writeRaw(raw) {
	fs.writeFileSync(pathMod.join(dataDir, 'people.json'), JSON.stringify(raw, null, 1), 'utf8');
}

async function savePerson(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const p = (raw.people || []).find(x => x.id === message.id);
		if (!p) return { ok: false, error: 'person not found' };
		let nameChanged = false;
		if (typeof message.name === 'string') {
			const name = message.name.trim().slice(0, 60);
			if (name && name !== p.name) {
				p.name = name;
				nameChanged = true;
				if (message.name.trim() !== ('人物 ' + p.id)) p.pending = false;
			}
		}
		if (typeof message.description === 'string') p.description = message.description.slice(0, 4000);
		if (typeof message.hidden === 'boolean') p.hidden = !!message.hidden;
		if (typeof message.folder === 'string') {
			const folders = Array.isArray(raw.folders) ? raw.folders : [];
			p.folder = message.folder && folders.some(f => f.id === message.folder) ? message.folder : '';
		}
		if (message.coverEntry !== undefined && message.coverEntry !== null) {
			// Avatar can be the target face crop of one of this person's own entries.
			// The panel sends the entry index only (keeps the HTML payload well below the
			// setHtml size ceiling; no extra file-path fields are serialized for every entry).
			const idx = Number(message.coverEntry);
			const entry = (raw.entries || []).find(e => e.person === p.id && Number(e.index) === idx);
			if (entry && entry.crop && fs.existsSync(pathMod.join(dataDir, entry.crop))) p.cover = entry.crop;
		}
		if (typeof message.cover === 'string' && message.cover) {
			// Explicit path (used to restore a built-in cover, or by future picker variants).
			const allowed = /^covers\/[A-Z]+\.jpg$/.test(message.cover) || (raw.entries || []).some(e => e.person === p.id && e.crop === message.cover);
			if (allowed && fs.existsSync(pathMod.join(dataDir, message.cover))) p.cover = message.cover;
		}
		p.updatedAt = new Date().toISOString();
		writeRaw(raw);
		return { ok: true, person: { id: p.id, name: p.name, pending: p.pending, description: p.description, folder: p.folder || '', hidden: !!p.hidden } };
	} catch (e) {
		console.warn('[people] savePerson failed:', e);
		return { ok: false, error: String(e) };
	}
}

async function mergePerson(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const sourceId = message.sourceId, targetId = message.targetId;
		if (!sourceId || !targetId || sourceId === targetId) return { ok: false, error: '不能合并到同一个人' };
		const people = raw.people || [];
		const source = people.find(p => p.id === sourceId);
		const target = people.find(p => p.id === targetId);
		if (!source || !target) return { ok: false, error: '人物不存在' };
		// Keep a local rollback copy before destructive merge.
		try {
			const stamp = new Date().toISOString().replace(/[:.]/g, '-');
			fs.writeFileSync(pathMod.join(dataDir, 'people.json.bak-merge-' + stamp), JSON.stringify(raw, null, 1), 'utf8');
		} catch (e) { console.warn('[people] merge backup failed:', e); }
		const entries = raw.entries || [];
		const targetEntries = entries.filter(e => e.person === targetId);
		const sourceEntries = entries.filter(e => e.person === sourceId);
		// The same photo can belong to several face clusters (in our data G was a
		// strict subset of C: 4 duplicated resources). Merge as a union of photos,
		// keeping the target's existing entry for duplicates and dropping exact
		// duplicate source entries; never inflate the photo count.
		const entryKeyOf = e => e.resId || e.thumb || ((e.noteId || '') + '#' + e.index);
		const seen = new Set(targetEntries.map(entryKeyOf));
		const dropped = new Set();
		for (const e of sourceEntries) {
			const k = entryKeyOf(e);
			if (seen.has(k)) { dropped.add(e); continue; }
			seen.add(k);
			e.person = targetId;
			targetEntries.push(e);
		}
		raw.entries = entries.filter(e => e.person !== sourceId && !dropped.has(e));
		targetEntries.sort((a, b) => String(a.year).localeCompare(String(b.year)) || (a.index - b.index));
		targetEntries.forEach((e, i) => { e.index = i + 1; });
		target.count = targetEntries.length;
		target.diaryCount = new Set(targetEntries.map(e => e.noteId)).size;
		target.years = Array.from(new Set(targetEntries.map(e => String(e.year)))).sort();
		if (!target.folder && source.folder) target.folder = source.folder;
		const sd = String(source.description || '').trim(), td = String(target.description || '').trim();
		if (sd) target.description = td && !td.includes(sd) ? (td + '\n' + sd) : (td || sd);
		target.pending = !!(target.pending && source.pending);
		target.hidden = !!(target.hidden && source.hidden);
		target.mergedFrom = (Array.isArray(target.mergedFrom) ? target.mergedFrom : []).concat([{ id: source.id, name: source.name, at: new Date().toISOString() }]);
		target.updatedAt = new Date().toISOString();
		raw.people = people.filter(p => p.id !== sourceId);
		writeRaw(raw);
		return { ok: true, targetId: target.id, removedId: sourceId, count: target.count };
	} catch (e) {
		console.warn('[people] mergePerson failed:', e);
		return { ok: false, error: String(e) };
	}
}

function nextFreePersonId(raw) {
	const used = new Set((raw.people || []).map(p => p.id));
	for (const p of (raw.people || [])) for (const m of (p.mergedFrom || [])) if (m && m.id) used.add(m.id);
	for (let n = 0; n < 1000; n++) {
		let s = '', k = n + 1;
		while (k > 0) { const r = (k - 1) % 26; s = String.fromCharCode(65 + r) + s; k = Math.floor((k - 1) / 26); }
		if (!used.has(s)) return s;
	}
	return 'P' + Date.now();
}

// Move selected face entries from one person to another existing person, or to a
// newly created person. Each person keeps at most one entry per resource; a target
// that already has the same resource keeps its existing entry (the moved duplicate is
// dropped, reported in skipped). Renumbers indexes by timestamp for both sides.
async function transferEntries(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const beforeText = JSON.stringify(raw, null, 1);
		const source = (raw.people || []).find(p => p.id === message.sourceId);
		if (!source) return { ok: false, error: '源人物不存在' };
		const resIds = Array.from(new Set((Array.isArray(message.resIds) ? message.resIds : []).filter(x => typeof x === 'string')));
		if (!resIds.length) return { ok: false, error: '没有选中照片' };
		const selSet = new Set(resIds);
		const entries = raw.entries || [];
		const selected = entries.filter(e => e.person === source.id && selSet.has(e.resId));
		if (!selected.length) return { ok: false, error: '选中的照片不在这个人物里' };
		let target = null, created = false, skipped = [];
		if (message.targetId) {
			if (message.targetId === source.id) return { ok: false, error: '不能转移给同一个人' };
			target = (raw.people || []).find(p => p.id === message.targetId);
			if (!target) return { ok: false, error: '目标人物不存在' };
			const have = new Set(entries.filter(e => e.person === target.id).map(e => e.resId));
			for (const e of selected) {
				if (have.has(e.resId)) { e.__drop = true; skipped.push(e.resId); }
				else { e.person = target.id; have.add(e.resId); }
			}
		} else {
			const newId = nextFreePersonId(raw);
			const rawName = String(message.newName == null ? '' : message.newName).trim().slice(0, 30);
			const name = rawName || ('人物 ' + newId);
			target = { id: newId, name, pending: rawName ? (rawName === ('人物 ' + newId)) : true, description: '', folder: source.folder || '', hidden: false, count: 0, diaryCount: 0, years: [], cover: (selected[0].crop || selected[0].thumb || ''), autoCluster: false, splitFrom: source.id };
			for (const e of selected) e.person = newId;
			(raw.people || []).push(target);
			created = true;
		}
		if (skipped.length) raw.entries = entries.filter(e => !e.__drop);
		for (const e of (raw.entries || [])) delete e.__drop;
		const renumber = (pid) => {
			const arr = (raw.entries || []).filter(e => e.person === pid).sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0) || ((Number(a.index) || 0) - (Number(b.index) || 0)));
			arr.forEach((e, i) => { e.index = i + 1; });
			const p = (raw.people || []).find(x => x.id === pid);
			if (p) { p.count = arr.length; p.diaryCount = new Set(arr.map(e => e.noteId)).size; p.years = Array.from(new Set(arr.map(e => String(e.year)))).sort(); }
			return arr;
		};
		const sourceArr = renumber(source.id);
		if (target.id !== source.id) renumber(target.id);
		let sourceRemoved = false;
		if (sourceArr.length === 0) {
			sourceRemoved = true;
			raw.people = (raw.people || []).filter(p => p.id !== source.id);
		}
		try {
			const stamp = new Date().toISOString().replace(/[:.]/g, '-');
			fs.writeFileSync(pathMod.join(dataDir, 'people.json.bak-transfer-' + stamp), beforeText, 'utf8');
		} catch (e) { console.warn('[people] transfer backup failed:', e); }
		writeRaw(raw);
		return { ok: true, sourceId: source.id, targetId: target.id, targetIsNew: created, target: created ? target : null, moved: selected.length - skipped.length, skipped, sourceRemoved, sourceCount: sourceRemoved ? 0 : ((raw.people || []).find(p => p.id === source.id) || source).count, targetCount: target.count, peopleCount: (raw.people || []).length };
	} catch (e) {
		console.warn('[people] transferEntries failed:', e);
		return { ok: false, error: String(e) };
	}
}

// Social relations: one record per unordered pair.
// For a record {aId,bId,labelA,labelB}:
//   labelA = what bId is to aId (aId calls bId this; e.g. aId=me, bId=dad -> "爸爸")
//   labelB = what aId is to bId (bId calls aId this; e.g. "儿子"/"女儿")
// The panel always sends aId=current person, bId=other person, labelForA / labelForB
// from the current page's point of view; when the existing pair is stored reversed,
// labels are written to the matching fields while keeping the original orientation.
async function saveRelation(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const aId = message.aId, bId = message.bId;
		if (!aId || !bId || aId === bId) return { ok: false, error: '请选择另一个人' };
		const people = raw.people || [];
		if (!people.some(p => p.id === aId) || !people.some(p => p.id === bId)) return { ok: false, error: '人物不存在' };
		const labelA = String(message.labelForA || '').trim().slice(0, 30);
		const labelB = String(message.labelForB || '').trim().slice(0, 30);
		if (!labelA && !labelB) return { ok: false, error: '请填写关系（如：爸爸、妈妈、朋友）' };
		const beforeText = JSON.stringify(raw, null, 1);
		const rels = Array.isArray(raw.relations) ? raw.relations : (raw.relations = []);
		let rel = (message.id && rels.find(r => r.id === message.id)) || rels.find(r => (r.aId === aId && r.bId === bId) || (r.aId === bId && r.bId === aId));
		let updated = false;
		const now = new Date().toISOString();
		if (rel) {
			updated = true;
			if (rel.aId === aId) { rel.labelA = labelA; rel.labelB = labelB; }
			else { rel.labelA = labelB; rel.labelB = labelA; }
			rel.updatedAt = now;
		} else {
			rel = { id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), aId, bId, labelA, labelB, createdAt: now };
			rels.push(rel);
		}
		try { fs.writeFileSync(pathMod.join(dataDir, 'people.json.bak-relations'), beforeText, 'utf8'); } catch (e) { console.warn('[people] relation backup failed:', e); }
		writeRaw(raw);
		return { ok: true, relation: rel, updated };
	} catch (e) {
		console.warn('[people] saveRelation failed:', e);
		return { ok: false, error: String(e) };
	}
}

async function deleteRelation(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const rels = Array.isArray(raw.relations) ? raw.relations : [];
		if (!rels.some(r => r.id === message.id)) return { ok: false, error: '关系不存在' };
		const beforeText = JSON.stringify(raw, null, 1);
		raw.relations = rels.filter(r => r.id !== message.id);
		try { fs.writeFileSync(pathMod.join(dataDir, 'people.json.bak-relations'), beforeText, 'utf8'); } catch (e) {}
		writeRaw(raw);
		return { ok: true, id: message.id };
	} catch (e) {
		console.warn('[people] deleteRelation failed:', e);
		return { ok: false, error: String(e) };
	}
}

async function addFolder(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const name = String(message.name || '').trim().slice(0, 30);
		if (!name) return { ok: false, error: '请输入文件夹名称' };
		const folders = Array.isArray(raw.folders) ? raw.folders : [];
		if (folders.some(f => String(f.name).toLowerCase() === name.toLowerCase())) return { ok: false, error: '已有同名文件夹' };
		const folder = { id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, createdAt: new Date().toISOString() };
		folders.push(folder);
		raw.folders = folders;
		let person = null;
		if (message.assignTo) {
			person = (raw.people || []).find(x => x.id === message.assignTo) || null;
			if (person) { person.folder = folder.id; person.updatedAt = new Date().toISOString(); }
		}
		writeRaw(raw);
		return { ok: true, folder, person: person ? { id: person.id, folder: person.folder } : null };
	} catch (e) {
		console.warn('[people] addFolder failed:', e);
		return { ok: false, error: String(e) };
	}
}

async function renameFolder(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const folders = Array.isArray(raw.folders) ? raw.folders : [];
		const folder = folders.find(f => f.id === message.id);
		if (!folder) return { ok: false, error: '文件夹不存在' };
		const name = String(message.name || '').trim().slice(0, 30);
		if (!name) return { ok: false, error: '请输入文件夹名称' };
		if (folders.some(f => f.id !== folder.id && String(f.name).toLowerCase() === name.toLowerCase())) return { ok: false, error: '已有同名文件夹' };
		folder.name = name;
		writeRaw(raw);
		return { ok: true, folder };
	} catch (e) {
		console.warn('[people] renameFolder failed:', e);
		return { ok: false, error: String(e) };
	}
}

async function deleteFolder(message) {
	try {
		const raw = readData();
		if (!raw) return { ok: false, error: 'no data' };
		const folders = Array.isArray(raw.folders) ? raw.folders : [];
		if (!folders.some(f => f.id === message.id)) return { ok: false, error: '文件夹不存在' };
		raw.folders = folders.filter(f => f.id !== message.id);
		for (const p of (raw.people || [])) {
			if (p.folder === message.id) { p.folder = ''; p.updatedAt = new Date().toISOString(); }
		}
		writeRaw(raw);
		return { ok: true };
	} catch (e) {
		console.warn('[people] deleteFolder failed:', e);
		return { ok: false, error: String(e) };
	}
}

joplin.plugins.register({
	onStart: async function() {
		try {
			fs = nodeRequire('fs');
			pathMod = nodeRequire('path');
			dataDir = await joplin.plugins.dataDir();
			console.log('[people] dataDir', dataDir);
		} catch (e) {
			console.warn('[people] init paths failed:', e);
		}
		try {
			panel = await joplin.views.panels.create(PANEL_ID);
			await joplin.views.panels.onMessage(panel, async message => {
				if (!message || typeof message !== 'object') return null;
				if (message.type === 'savePerson') return await savePerson(message);
				if (message.type === 'getImages') return await getImages(message.paths);
				if (message.type === 'addFolder') return await addFolder(message);
				if (message.type === 'renameFolder') return await renameFolder(message);
				if (message.type === 'deleteFolder') return await deleteFolder(message);
				if (message.type === 'openTag' && message.tagId) {
					try {
						await joplin.commands.execute('openTag', message.tagId);
						return { ok: true };
					} catch (e) {
						console.warn('[people] openTag failed:', e);
						return { ok: false, error: String(e) };
					}
				}
				if (message.type === 'mergePerson') return await mergePerson(message);
				if (message.type === 'transferEntries') return await transferEntries(message);
				if (message.type === 'saveRelation') return await saveRelation(message);
				if (message.type === 'deleteRelation') return await deleteRelation(message);
				if (message.type === 'openNote' && message.noteId) {
					try {
						await joplin.commands.execute('openNote', message.noteId);
						return { ok: true };
					} catch (e) {
						console.warn('[people] openNote failed:', e);
						return { ok: false, error: String(e) };
					}
				}
				if (message.type === 'panelReady') {
					panelReady = true;
					try { await joplin.views.panels.show(panel, false); panelVisible = false; } catch (e) {}
					return { ok: true };
				}
				return null;
			});
			await refreshPanel();
			await joplin.views.panels.addScript(panel, './panel.js');
			// The webview is kept hidden: panel.js injects the 「人物」 list into the
			// far-left sidebar and renders the people page as a Shadow-DOM overlay.
			await joplin.views.panels.show(panel, false);
			panelVisible = false;
			// The hidden panel's document can still be loading its base UserWebviewIndex.html
			// when setHtml runs during startup. Re-apply once shortly after so a startup race
			// never leaves the sidebar injection blank. panel.js has its own loaded guard.
			// Keep the panel hidden; re-apply HTML/script once shortly after startup. In v1.4
			// this proved sufficient for the hidden webview to receive the bundle.
			for (const delay of [900, 2500, 6000, 12000, 20000]) {
				setTimeout(async () => {
					if (panelReady) return;
					try {
						await refreshPanel();
						await joplin.views.panels.addScript(panel, './panel.js');
					} catch (e) { console.warn('[people] delayed panel re-apply failed:', e); }
				}, delay);
			}
		} catch (e) {
			console.warn('[people] panel init failed:', e);
		}

		try {
			await joplin.commands.register({
				name: COMMAND_NAME,
				label: '人物相册',
				iconName: 'fas fa-users',
				execute: async () => {
					if (!panel) return;
					try { await joplin.views.panels.postMessage(panel, { type: 'togglePeoplePage' }); }
					catch (e) { console.warn('[people] togglePeoplePage failed:', e); }
				},
			});
			await joplin.views.menuItems.create('peopleMenuItem', COMMAND_NAME);
			try {
				await joplin.views.toolbarButtons.create('peopleToolbarBtn', COMMAND_NAME, 'noteToolbar');
			} catch (e) { console.warn('[people] toolbar button failed:', e); }
		} catch (e) {
			console.warn('[people] command/menu registration failed:', e);
		}
	},
});
