import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/inline-style-preserve-20261230');
const src = path.join(outDir, 'src');
const dest = process.env.INLINE_STYLE_DEST || path.join(outDir, 'app-3.7.27-inline-style-preserve.asar');
const baseline = path.join(outDir, 'backup/app.asar-before-inline-style-preserve-20261230.asar');
const reportPath = path.join(outDir, 'build-report.json');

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
const report = { builtAt: new Date().toISOString(), dest, sha256: sha, bytes: fs.statSync(dest).size, added, removed, filesOld: oldList.length, filesNew: newList.length };
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) { console.error('file list changed'); process.exit(5); }
