// Build app.asar with the checklist clipboard patch on top of the current tree.
// Usage: node work/checklist-style/build-asar.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src');
const dest = path.join(root, 'work/checklist-style/app-3.7.27-checklist-clipboard.asar');
const baseline = 'D:/Program/Joplin/resources/app.asar';
const reportPath = path.join(root, 'work/checklist-style/build-report.json');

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
const report = {
  builtAt: new Date().toISOString(),
  dest,
  sha256: sha,
  bytes: fs.statSync(dest).size,
  added,
  removed,
  filesOld: oldList.length,
  filesNew: newList.length,
};
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) {
  console.error('file list changed');
  process.exit(5);
}
