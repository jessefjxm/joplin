import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const outDir = 'D:/工作综合区/joplin-migration/work/image-viewer-20261231';
const src = process.env.IMAGE_VIEWER_SRC || path.join(outDir, 'asar');
const dest = process.env.IMAGE_VIEWER_DEST || path.join(outDir, 'app-3.7.27-image-viewer-v1.asar');
const baseline = process.env.IMAGE_VIEWER_BASELINE || 'D:/Program/Joplin/resources/app.asar';

console.log('packing...', src, '->', dest);
await asar.createPackageWithOptions(src, dest, {
  unpackDir: '{node_modules/keytar,node_modules/onnxruntime-node,node_modules/sqlite-vec-windows-x64,node_modules/sqlite3}',
});
const oldList = asar.listPackage(baseline);
const newList = asar.listPackage(dest);
const oldSet = new Set(oldList), newSet = new Set(newList);
const added = [...newSet].filter(f => !oldSet.has(f));
const removed = [...oldSet].filter(f => !newSet.has(f));
const sha = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
const report = { dest, sha256: sha, size: fs.statSync(dest).size, entryCount: newList.length, added, removed, baselineSha256: crypto.createHash('sha256').update(fs.readFileSync(baseline)).digest('hex') };
fs.writeFileSync(path.join(outDir, 'build-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) process.exitCode = 2;
