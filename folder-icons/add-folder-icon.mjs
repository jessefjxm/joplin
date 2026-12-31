// Add one newly created Joplin folder to the Twilight icon manifest and (optionally) apply its icon.
// Reuses an existing png/auto/<palette>--<lucide>.png if present.
// Usage: node add-folder-icon.mjs --id <folderId> --palette orange --lucide pickaxe [--apply] [--date 20261231]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, arr) => a.startsWith('--') ? [a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true] : null).filter(Boolean));
const ID = args.id, PALETTE = args.palette, LUCIDE = args.lucide, APPLY = !!args.apply;
const DATE = args.date || new Date().toISOString().slice(0, 10).replace(/-/g, '');
if (!ID || !PALETTE || !LUCIDE) { console.error('usage: --id <id> --palette <p> --lucide <l> [--apply] [--date YYYYMMDD]'); process.exit(1); }

const ROOT = 'D:/工作综合区/joplin-migration/joplin-folder-icons';
const PROFILE = 'D:/Program/Joplin/JoplinProfile';
const settings = JSON.parse(fs.readFileSync(`${PROFILE}/settings.json`, 'utf8'));
const token = settings['api.token'];
const base = 'http://127.0.0.1:41184';
async function api(method, apiPath, body) {
  const sep = apiPath.includes('?') ? '&' : '?';
  const opts = { method, headers: {} };
  if (body !== undefined) { opts.headers['content-type'] = 'application/json; charset=utf-8'; opts.body = JSON.stringify(body); }
  const res = await fetch(`${base}${apiPath}${sep}token=${encodeURIComponent(token)}`, opts);
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${apiPath} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
  try { return text ? JSON.parse(text) : null; } catch { return text; }
}
const all = [];
for (let page = 1; ; page++) {
  const d = await api('GET', `/folders?fields=id,title,parent_id,icon&limit=100&page=${page}`);
  all.push(...d.items);
  if (!d.has_more) break;
}
const byId = new Map(all.map(f => [f.id, f]));
const f = byId.get(ID);
if (!f) throw new Error(`Folder not found: ${ID}`);
const parts = []; let cur = f; const seen = new Set();
while (cur && !seen.has(cur.id)) { seen.add(cur.id); parts.unshift(cur.title); cur = byId.get(cur.parent_id); }
const pathStr = parts.join(' / ');
const depth = parts.length;

const manifestPath = path.join(ROOT, 'manifest-full.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (manifest.assignments.some(a => a.id === ID)) {
  if (!APPLY) { console.log(`already in manifest: ${ID} ${pathStr}`); process.exit(0); }
} else {
  const palette = PALETTE, lucide = LUCIDE, iconKey = `${palette}--${lucide}`;
  if (!manifest.palettes[palette]) throw new Error(`Unknown palette ${palette}`);
  const iconFile = `png/auto/${iconKey}.png`;
  const pngPath = path.join(ROOT, iconFile);
  if (!fs.existsSync(pngPath)) throw new Error(`Missing icon PNG ${iconFile}; build it first`);
  const buf = fs.readFileSync(pngPath);
  const pngSha256 = crypto.createHash('sha256').update(buf).digest('hex');
  let image = manifest.images.find(i => i.key === iconKey);
  if (!image) {
    image = { key: iconKey, palette, lucide, pngRel: iconFile, svgRel: `svg/auto/${iconKey}.svg`, pngBytes: buf.length, pngSha256 };
    manifest.images.push(image);
  }
  manifest.assignments.push({ id: ID, title: f.title, path: pathStr, depth, palette, lucide, iconKey, iconFile, status: `new-${DATE}`, apply: true, pngSha256 });
  manifest.generatedAt = new Date().toISOString();
  manifest.counts = {
    assignments: manifest.assignments.length,
    newToApply: manifest.assignments.filter(x => String(x.status).startsWith('new-20')).length,
    existingRetained: manifest.assignments.filter(x => !String(x.status).startsWith('new-20')).length,
    uniqueImages: manifest.images.length,
    byDepth: manifest.assignments.reduce((m, x) => { m[x.depth] = (m[x.depth] || 0) + 1; return m; }, {}),
  };
  if (APPLY) {
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`manifest updated: ${pathStr} -> ${iconKey} (depth ${depth})`, JSON.stringify(manifest.counts));
  } else {
    console.log(`DRY RUN: would map ${pathStr} (depth ${depth}) -> ${iconKey}`);
    process.exit(0);
  }
}

if (APPLY) {
  const a = manifest.assignments.find(x => x.id === ID);
  const before = f.icon || '';
  const dataUrl = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, a.iconFile)).toString('base64')}`;
  await api('PUT', `/folders/${ID}`, { icon: JSON.stringify({ type: 2, emoji: '', name: '', dataUrl }) });
  const after = await api('GET', `/folders/${ID}?fields=title,icon`);
  const icon = after.icon ? JSON.parse(after.icon) : null;
  if (!(after.title === a.title && icon?.type === 2 && icon?.emoji === '' && icon?.name === '' && icon?.dataUrl === dataUrl))
    throw new Error('verify failed after PUT');
  const recordPath = path.join(ROOT, `applied-record-new-${DATE}.json`);
  let record = fs.existsSync(recordPath) ? JSON.parse(fs.readFileSync(recordPath, 'utf8')) : { appliedAt: '', appliedCount: 0, rollback: 'Clear icon fields on the ids listed below.', items: [] };
  record.items = record.items.filter(x => x.id !== ID);
  record.items.push({ id: ID, title: a.title, path: a.path, depth: a.depth, iconKey: a.iconKey, iconFile: a.iconFile, beforeIcon: before });
  record.appliedAt = new Date().toISOString();
  record.appliedCount = record.items.length;
  fs.writeFileSync(recordPath, JSON.stringify(record, null, 2), 'utf8');
  console.log(`applied and verified: ${pathStr} -> ${a.iconKey}`);
}
