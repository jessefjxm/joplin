// PC: after "Duplicate" (创建副本), open the newly created copy instead of
// staying on the original note. Idempotent. Run on the current unpacked
// app.asar tree, then rebuild and replace resources/app.asar.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/app-3.7.27-trailing-src');
const outDir = path.join(root, 'work/duplicate-open-copy-2026-12-23');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const file = path.join(srcDir, 'main-html.bundle.js');
let s = fs.readFileSync(file, 'utf8');

const marker = '/* joplin-duplicate-open-copy v1 */';
if (s.includes(marker)) {
  console.log('already applied');
  process.exit(0);
}

const oldExecute = 'execute:o(async(e,t=null)=>{t===null&&(t=e.state.selectedNoteIds);for(let n=0;n<t.length;n++){let r=await BCi.default.load(t[n]);await BCi.default.duplicate(t[n],{uniqueTitle:(0,QCi._)("%s - Copy",r.title)})}},"execute")';
const newExecute = `execute:o(async(e,t=null)=>{${marker}t===null&&(t=e.state.selectedNoteIds);let joplinDuplicateOpenCopyV1=null;for(let n=0;n<t.length;n++){let r=await BCi.default.load(t[n]);joplinDuplicateOpenCopyV1=await BCi.default.duplicate(t[n],{uniqueTitle:(0,QCi._)("%s - Copy",r.title)})}joplinDuplicateOpenCopyV1&&(e.dispatch({type:"NOTE_SELECT",id:joplinDuplicateOpenCopyV1.id}),e.dispatch({type:"NOTE_SORT"}))},"execute")`;

const occurrences = s.split(oldExecute).length - 1;
if (occurrences !== 1) throw new Error(`expected 1 duplicateNote execute, found ${occurrences}`);

const backup = path.join(backupDir, 'main-html.bundle.js.before-duplicate-open-copy');
if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);

s = s.replace(oldExecute, newExecute);
fs.writeFileSync(file, s, 'utf8');
console.log('patched duplicateNote: open the duplicated copy after creation');
