// Give "创建无图副本" its own context-menu icon ("image-off": Font Awesome
// image glyph with a diagonal slash) instead of sharing the plain copy icon.
// Adds the icon to the context-menu inject source and the current bundle,
// then points duplicateNoteWithoutImages at it. Idempotent.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/duplicate-without-images-2026-12-23');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const iconPath = path.join(root, 'work/context-menu/icons/image-off.png');
const iconDataUrl = 'data:image/png;base64,' + fs.readFileSync(iconPath).toString('base64');
const copyLineRe = /\n  "copy": "data:image\/png;base64,[^"]+",\n/;

const ensureIconData = (filePath, backupName) => {
  let text = fs.readFileSync(filePath, 'utf8');
  if (text.includes('"image-off":')) {
    console.log('icon already present:', filePath);
    return;
  }
  const match = text.match(copyLineRe);
  if (!match) throw new Error('copy icon entry not found in ' + filePath);
  const backup = path.join(backupDir, backupName);
  if (!fs.existsSync(backup)) fs.copyFileSync(filePath, backup);
  const entry = `\n  "image-off": "${iconDataUrl}",\n`;
  text = text.replace(copyLineRe, match[0] + entry);
  fs.writeFileSync(filePath, text, 'utf8');
  console.log('added image-off icon:', filePath);
};

ensureIconData(
  path.join(root, 'work/context-menu/context-menu-inject.js'),
  'context-menu-inject.js.before-image-off',
);

const bundle = path.join(root, 'work/app-3.7.27-trailing-src/main-html.bundle.js');
ensureIconData(bundle, 'main-html.bundle.js.before-image-off');

let s = fs.readFileSync(bundle, 'utf8');
const oldMap = "duplicateNoteWithoutImages: 'copy',";
const newMap = "duplicateNoteWithoutImages: 'image-off',";
if (s.includes(newMap)) {
  console.log('mapping already image-off');
} else if (s.includes(oldMap)) {
  s = s.replace(oldMap, newMap);
  fs.writeFileSync(bundle, s, 'utf8');
  console.log('mapped duplicateNoteWithoutImages to image-off');
} else {
  throw new Error('duplicateNoteWithoutImages mapping not found');
}
