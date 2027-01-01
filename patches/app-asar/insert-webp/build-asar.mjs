// Repack the patched Joplin desktop tree and verify the file list matches the
// installed baseline exactly (same unpack rules as the live app.asar).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const outDir = 'D:/工作综合区/joplin-migration/work/pc-webp-v1';
const src = process.env.PC_WEBP_SRC || path.join(outDir, 'src');
const dest = process.env.PC_WEBP_DEST || path.join(outDir, 'app-3.7.27-insert-webp.asar');
const baselineListSource = 'D:/Program/Joplin/resources/app.asar';
console.log('packing...', src, '->', dest);
await asar.createPackageWithOptions(src, dest, {
  unpackDir: '{node_modules/keytar,node_modules/onnxruntime-node,node_modules/sqlite-vec-windows-x64,node_modules/sqlite3}',
});
const oldList = asar.listPackage(baselineListSource);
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
fs.writeFileSync(path.join(outDir, 'build-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) {
  console.error('file list changed');
  process.exit(5);
}
