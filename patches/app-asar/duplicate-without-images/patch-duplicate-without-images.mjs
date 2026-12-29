// PC: add "Duplicate without images" / 创建无图副本 to the note list context
// menu. It duplicates the selected note(s) with the same title rules and tags,
// but removes <img> tags and Markdown image syntax from the copy's body, then
// selects and opens the last copy. Idempotent.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/app-3.7.27-trailing-src');
const outDir = path.join(root, 'work/duplicate-without-images-2026-12-23');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const marker = '/* joplin-duplicate-without-images v1 */';
const helperMarker = '/* joplin-strip-images-from-body v1 */';

// 1. Renderer helper that strips images but leaves fenced/inline code alone.
const helperFile = path.join(srcDir, 'utils/window/eventHandlerOverrides.js');
let helperText = fs.readFileSync(helperFile, 'utf8');
if (!helperText.includes(helperMarker)) {
  const helperBackup = path.join(backupDir, 'eventHandlerOverrides.js.before-strip-images');
  if (!fs.existsSync(helperBackup)) fs.copyFileSync(helperFile, helperBackup);
  const helper = fs.readFileSync(path.join(outDir, 'strip-images-helper.js'), 'utf8');
  helperText = helperText.replace(/\s*$/, '\n\n') + helper.replace(/\s*$/, '\n');
  fs.writeFileSync(helperFile, helperText, 'utf8');
  console.log('patched eventHandlerOverrides.js: strip-images helper');
}

// 2. Bundle: zh_CN label, context menu item, icon mapping.
const file = path.join(srcDir, 'main-html.bundle.js');
let s = fs.readFileSync(file, 'utf8');
if (s.includes(marker)) {
  console.log('already applied');
  process.exit(0);
}

const backup = path.join(backupDir, 'main-html.bundle.js.before-duplicate-without-images');
if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);

const replaceOnce = (text, from, to, what) => {
  const count = text.split(from).length - 1;
  if (count !== 1) throw new Error(`${what}: expected 1 occurrence, found ${count}`);
  return text.replace(from, to);
};

s = replaceOnce(
  s,
  '"Duplicate":["创建副本"]',
  '"Duplicate":["创建副本"],"Duplicate without images":["创建无图副本"]',
  'zh_CN label',
);

const oldMenu = 'u.append(new yh(i.commandToStatefulMenuItem("moveToFolder",t))),u.append(new yh(i.commandToStatefulMenuItem("duplicateNote",t))),u.append(new yh(i.commandToStatefulMenuItem("deleteNote",t)))';
const newMenu = `u.append(new yh(i.commandToStatefulMenuItem("moveToFolder",t))),u.append(new yh(i.commandToStatefulMenuItem("duplicateNote",t))),${marker}u.append(new yh({id:"duplicateNoteWithoutImages",label:(0,Nbe._)("Duplicate without images"),enabled:i.service.isEnabled("duplicateNote",i.service.currentWhenClauseContext()),click:o(async()=>{let joplinNewNoImageNote=null;for(let joplinIndex=0;joplinIndex<t.length;joplinIndex++){let joplinSourceNote=await Pje.default.load(t[joplinIndex]);let joplinBody=window.__joplinStripImagesFromBody(joplinSourceNote.body||"");joplinNewNoImageNote=await Pje.default.duplicate(t[joplinIndex],{uniqueTitle:(0,Nbe._)("%s - Copy",joplinSourceNote.title),changes:{body:joplinBody}})}joplinNewNoImageNote&&(n.dispatch({type:"NOTE_SELECT",id:joplinNewNoImageNote.id}),n.dispatch({type:"NOTE_SORT"}))},"click")})),u.append(new yh(i.commandToStatefulMenuItem("deleteNote",t)))`;
s = replaceOnce(s, oldMenu, newMenu, 'note list menu');

s = replaceOnce(
  s,
  "    duplicateNote: 'copy',\n",
  "    duplicateNote: 'copy',\n    duplicateNoteWithoutImages: 'image-off',\n",
  'context menu icon mapping',
);

fs.writeFileSync(file, s, 'utf8');
console.log('patched: duplicate without images');
