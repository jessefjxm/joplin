// Build app.asar with the rotate-image menu + note-area menu icons patch.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as asar from 'file:///D:/工作综合区/_tmp/asartool/node_modules/@electron/asar/lib/asar.js';
const root = 'D:/工作综合区/joplin-migration';
const taskDir = path.join(root, 'work/image-rotate-menu-20261229');
const src = process.env.ROTATE_SRC || path.join(taskDir, 'src');
const dest = process.env.ROTATE_DEST || path.join(taskDir, 'app-3.7.27-rotate-menu.asar');
const baseline = 'D:/Program/Joplin/resources/app.asar';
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
  src, dest,
  sha256: sha,
  bytes: fs.statSync(dest).size,
  added, removed,
  filesOld: oldList.length,
  filesNew: newList.length,
};
fs.writeFileSync(path.join(taskDir, 'build-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) { console.error('file list changed'); process.exit(5); }
