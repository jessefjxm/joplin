import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const require = createRequire('D:/工作综合区/_tmp/asartool/package.json');
const asar = require('@electron/asar');
const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/search-index-selfheal-20261224');
const src = process.env.SELFHEAL_SRC || path.join(outDir, 'src');
const dest = process.env.SELFHEAL_DEST || path.join(outDir, 'app-3.7.27-selfheal.asar');
const baseline = process.env.SELFHEAL_BASELINE || path.join(outDir, 'backup/app.asar-before-search-index-selfheal-20261224.asar');
const reportPath = process.env.SELFHEAL_REPORT || path.join(outDir, 'build-report.json');
const baselineListSource = process.env.SELFHEAL_LIST_BASELINE || 'D:/Program/Joplin/resources/app.asar';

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
  listBaseline: baselineListSource,
  unpackedDir: dest + '.unpacked',
};
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (added.length || removed.length) {
  console.error('file list changed');
  process.exit(5);
}
