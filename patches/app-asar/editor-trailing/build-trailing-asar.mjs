// Build the app.asar that contains the trailing-editable-paragraph fix on top
// of the currently installed package (zh_CN + Note list + search scope + IME).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');

const root = 'D:/工作综合区/joplin-migration';
const src = process.argv[2]
  ? path.resolve(root, process.argv[2])
  : path.join(root, 'work/app-3.7.27-trailing-src');
const dest = process.argv[3]
  ? path.resolve(root, process.argv[3])
  : path.join(root, 'work/app-3.7.27-trailing.asar');
const reportPath = process.argv[4]
  ? path.resolve(root, process.argv[4])
  : path.join(root, 'work/editor-bug/asar-trailing/build-report.json');
const baseline = path.join(root, 'work/app-3.7.27-ime.asar');

console.log('packing...', src, '->', dest);
await asar.createPackageWithOptions(src, dest, {
  unpackDir: '{node_modules/keytar,node_modules/onnxruntime-node,node_modules/sqlite-vec-windows-x64,node_modules/sqlite3}',
});

const newList = asar.listPackage(dest);
const oldList = asar.listPackage(baseline);
console.log('files old/new', oldList.length, newList.length);
const oldSet = new Set(oldList), newSet = new Set(newList);
const added = [...newSet].filter(f => !oldSet.has(f)).slice(0, 20);
const removed = [...oldSet].filter(f => !newSet.has(f)).slice(0, 20);
console.log('added', added, 'removed', removed);
let unpacked = 0, total = 0;
const h = asar.getRawHeader(dest).header;
(function walk(node) {
  for (const v of Object.values(node.files || {})) {
    if (v.files) walk(v);
    else { total++; if (v.unpacked) unpacked++; }
  }
})(h);
console.log('entries', total, 'unpacked', unpacked);
const sha = crypto.createHash('sha256').update(fs.readFileSync(dest)).digest('hex');
console.log('sha256', sha, 'bytes', fs.statSync(dest).size);
fs.writeFileSync(reportPath, JSON.stringify({
  builtAt: new Date().toISOString(), dest, sha256: sha, bytes: fs.statSync(dest).size, total, unpacked,
  added, removed,
}, null, 2) + '\n');

if (added.length || removed.length) {
  console.error('Unexpected file list difference vs baseline!');
  process.exit(5);
}
