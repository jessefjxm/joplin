// Add icons for folders created after the 338-folder baseline (2026-12-29).
// Usage:
//   node new-folder-icons-20261229.mjs --build   # generate svg/png + update manifest-full.json
//   node new-folder-icons-20261229.mjs --apply   # PUT icons via Data API + verify + record
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = 'D:/工作综合区/joplin-migration/joplin-folder-icons';
const PROFILE = 'D:/Program/Joplin/JoplinProfile';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BUILD = process.argv.includes('--build');
const APPLY = process.argv.includes('--apply');
const RESTORE = process.argv.includes('--restore');
if (!BUILD && !APPLY && !RESTORE) { console.log('pass --build and/or --apply and/or --restore'); process.exit(0); }

const NEW = [
  { id: 'e512b1dca6e94b27b727e03924508d45', title: '冲突同步', depth: 1, palette: 'slate', lucide: 'git-merge' },
  { id: '1f5628a749b340cfbb00b07eb5d17fdf', title: '【哈利·波特】', depth: 4, palette: 'rose', lucide: 'wand-sparkles' },
  { id: '8d137f7b84224965ab5d475a10832c54', title: '[1.4] 世外桃源', depth: 4, palette: 'orange', lucide: 'tree-pine' },
];
for (const a of NEW) {
  a.iconKey = `${a.palette}--${a.lucide}`;
  a.iconFile = `png/auto/${a.iconKey}.png`;
}

const manifestPath = path.join(ROOT, 'manifest-full.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const palettes = manifest.palettes;

// --- Live folder check (titles + paths) --------------------------------------
const settings = JSON.parse(fs.readFileSync(`${PROFILE}/settings.json`, 'utf8'));
const token = settings['api.token'];
const base = 'http://127.0.0.1:41184';
async function api(method, apiPath, body) {
  const sep = apiPath.includes('?') ? '&' : '?';
  const url = `${base}${apiPath}${sep}token=${encodeURIComponent(token)}`;
  const opts = { method, headers: {} };
  if (body !== undefined) { opts.headers['content-type'] = 'application/json; charset=utf-8'; opts.body = JSON.stringify(body); }
  const res = await fetch(url, opts);
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${apiPath} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
  try { return text ? JSON.parse(text) : null; } catch { return text; }
}
const allFolders = [];
for (let page = 1; ; page++) {
  const data = await api('GET', `/folders?fields=id,title,parent_id,icon&limit=100&page=${page}`);
  allFolders.push(...data.items);
  if (!data.has_more) break;
}
const byId = new Map(allFolders.map(f => [f.id, f]));
function livePath(f) {
  const parts = []; let cur = f; const seen = new Set();
  while (cur && !seen.has(cur.id)) { seen.add(cur.id); parts.unshift(cur.title); cur = byId.get(cur.parent_id); }
  return parts.join(' / ');
}
for (const a of NEW) {
  const f = byId.get(a.id);
  if (!f) throw new Error(`Folder missing: ${a.id} ${a.title}`);
  if (f.title !== a.title) throw new Error(`Title mismatch ${a.id}: expected "${a.title}", got "${f.title}"`);
  a.path = livePath(f);
  const existing = manifest.assignments.find(x => x.id === a.id);
  if (existing && BUILD) throw new Error(`Already in manifest: ${a.id}`);
}

if (BUILD) {
  function readLucide(name) {
    const raw = fs.readFileSync(path.join(ROOT, 'lucide', `${name}.svg`), 'utf8');
    const m = raw.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
    if (!m) throw new Error(`Could not parse ${name}.svg`);
    return m[1].trim();
  }
  function makeSvg(palette, lucide, gid) {
    const [c1, c2] = palettes[palette];
    const inner = readLucide(lucide);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="${gid}" x1="1" y1="1" x2="63" y2="63" gradientUnits="userSpaceOnUse">
      <stop stop-color="${c1}"/>
      <stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#${gid})"/>
  <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="16.25" fill="none" stroke="#FFFFFF" stroke-opacity="0.2" stroke-width="1.5"/>
  <g transform="translate(12.8 12.8) scale(1.6)" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
${inner}
  </g>
</svg>`;
  }
  fs.mkdirSync(path.join(ROOT, 'svg', 'auto'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'png', 'auto'), { recursive: true });
  for (const a of NEW) {
    const gid = `bg-${a.iconKey}`.replace(/[^A-Za-z0-9_-]/g, '-');
    fs.writeFileSync(path.join(ROOT, `svg/auto/${a.iconKey}.svg`), makeSvg(a.palette, a.lucide, gid), 'utf8');
  }
  // PNGs are rendered beforehand by work/folder-icons-new-20261229/render/render.mjs (resvg).
  for (const a of NEW) {
    if (!fs.existsSync(path.join(ROOT, a.iconFile))) throw new Error(`Missing rendered PNG ${a.iconFile}; run render.mjs first`);
  }
  for (const a of NEW) {
    const buf = fs.readFileSync(path.join(ROOT, a.iconFile));
    a.pngBytes = buf.length;
    a.pngSha256 = crypto.createHash('sha256').update(buf).digest('hex');
    manifest.images.push({ key: a.iconKey, palette: a.palette, lucide: a.lucide, pngRel: `svg/auto/${a.iconKey}.svg`.replace('svg', 'png'), svgRel: `svg/auto/${a.iconKey}.svg`, pngBytes: a.pngBytes, pngSha256: a.pngSha256 });
    manifest.assignments.push({ id: a.id, title: a.title, path: a.path, depth: a.depth, palette: a.palette, lucide: a.lucide, iconKey: a.iconKey, iconFile: a.iconFile, status: 'new-20261229', apply: true, pngSha256: a.pngSha256 });
  }
  manifest.generatedAt = new Date().toISOString();
  manifest.counts = {
    assignments: manifest.assignments.length,
    newToApply: manifest.assignments.filter(x => x.status === 'new-20261229').length,
    existingRetained: manifest.assignments.filter(x => x.status !== 'new-20261229').length,
    uniqueImages: manifest.images.length,
    byDepth: manifest.assignments.reduce((m, x) => { m[x.depth] = (m[x.depth] || 0) + 1; return m; }, {}),
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`manifest updated: ${manifest.counts.assignments} assignments, ${manifest.counts.uniqueImages} images, byDepth=${JSON.stringify(manifest.counts.byDepth)}`);
}

if (APPLY) {
  const plan = [];
  for (const a of NEW) {
    const f = await api('GET', `/folders/${a.id}?fields=id,title,icon`);
    if (f.title !== a.title) throw new Error(`Title mismatch ${a.id}`);
    const png = fs.readFileSync(path.join(ROOT, a.iconFile));
    const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
    plan.push({ ...a, beforeIcon: f.icon || '', serializedIcon: JSON.stringify({ type: 2, emoji: '', name: '', dataUrl }) });
  }
  for (const p of plan) await api('PUT', `/folders/${p.id}`, { icon: p.serializedIcon });
  const bad = [];
  for (const p of plan) {
    const f = await api('GET', `/folders/${p.id}?fields=title,icon`);
    const icon = f.icon ? JSON.parse(f.icon) : null;
    const expected = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, p.iconFile)).toString('base64')}`;
    if (!(f.title === p.title && icon?.type === 2 && icon?.emoji === '' && icon?.name === '' && icon?.dataUrl === expected)) bad.push(p.id);
  }
  if (bad.length) { console.error('verify failed:', bad); process.exitCode = 1; }
  const recordPath = path.join(ROOT, 'applied-record-new-20261229.json');
  fs.writeFileSync(recordPath, JSON.stringify({
    appliedAt: new Date().toISOString(),
    appliedCount: plan.length,
    rollback: 'Clear icon fields on the ids listed below (all were empty before this pass).',
    items: plan.map(p => ({ id: p.id, title: p.title, path: p.path, depth: p.depth, iconKey: p.iconKey, iconFile: p.iconFile, beforeIcon: p.beforeIcon })),
  }, null, 2), 'utf8');
  console.log(`applied ${plan.length}, verified ${plan.length - bad.length}/${plan.length}`);
}

if (RESTORE) {
  // Clear this round's icons (rollback). Refuses if an id no longer holds the expected icon.
  const cleared = [];
  for (const a of NEW) {
    const f = await api('GET', `/folders/${a.id}?fields=id,title,icon`);
    if (f.title !== a.title) throw new Error(`Title mismatch ${a.id}: ${f.title}`);
    const expected = `data:image/png;base64,${fs.readFileSync(path.join(ROOT, a.iconFile)).toString('base64')}`;
    const cur = f.icon ? JSON.parse(f.icon) : null;
    if (cur?.dataUrl !== expected) { console.log(`skip ${a.id} ${a.title}: icon is not this round's icon`); continue; }
    await api('PUT', `/folders/${a.id}`, { icon: '' });
    const after = await api('GET', `/folders/${a.id}?fields=icon`);
    if (after.icon) throw new Error(`Restore failed for ${a.id}`);
    cleared.push(a.id);
  }
  console.log(`cleared ${cleared.length}/${NEW.length} icons`);
}
