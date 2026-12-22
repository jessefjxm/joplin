// Incrementally replace the editor setup injection inside a tree that already
// contains the previous editor patch. Used for the current titlebar-patched
// tree; a fresh upgrade should still use patch-trailing.mjs from the IME base.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/editor-bug/asar-trailing');
const targetTree = process.argv[2]
  ? path.resolve(root, process.argv[2])
  : path.join(root, 'work/app-3.7.27-trailing-src');
const file = path.join(targetTree, 'main-html.bundle.js');
const oldBlockFile = process.argv[3] || 'insert-setup-v4.js';
const oldCode = fs.readFileSync(path.join(outDir, oldBlockFile), 'utf8').replace(/\s+$/, '');
const newCode = fs.readFileSync(path.join(outDir, 'insert-setup.js'), 'utf8').replace(/\s+$/, '');

if (!fs.existsSync(file)) throw new Error('bundle not found: ' + file);
const before = fs.readFileSync(file, 'utf8');
if (before.includes(newCode)) {
  console.log('editor v5 block already present');
  process.exit(0);
}
const oldCount = before.split(oldCode).length - 1;
if (oldCount !== 1) throw new Error('expected old editor block (' + oldBlockFile + ') once, found ' + oldCount);
if (!before.includes('Joplin custom titlebar')) throw new Error('titlebar marker missing; refusing to patch');
const patched = before.replace(oldCode, newCode);
if (!patched.includes('Joplin custom titlebar') || !patched.includes('joplinBlockTag')) {
  throw new Error('post-patch verification failed');
}
fs.writeFileSync(file, patched, 'utf8');
const after = fs.readFileSync(file, 'utf8');
console.log(JSON.stringify({
  tree: targetTree,
  file,
  beforeLength: before.length,
  afterLength: after.length,
  oldBlockOccurrences: oldCount,
  newBlockPresent: after.includes(newCode),
  titlebarPresent: after.includes('Joplin custom titlebar'),
}, null, 2));
