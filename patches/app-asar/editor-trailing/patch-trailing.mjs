// Rich Text Editor trailing-paragraph fix for Joplin 3.7.27 app.asar.
//
// Problem: when the last block ends with an image/PDF/other replaced object,
// clicking below it cannot place a visible caret: the caret position after the
// object has no line box, so it is either invisible or stuck on the image.
// (Joplin issue #14622 / TinyMCE behavior.)
//
// Fix:
//  - After content loads (SetContent) and on NodeChange, if the last content is
//    an IMG/IFRAME/OBJECT/VIDEO/AUDIO/EMBED/SVG/HR, append an empty paragraph
//    marked data-joplin-trailing-sentinel="1" with a bogus <br>. It is a real
//    editable line, so clicking below the image shows the caret and typing
//    works.
//  - When converting the editor content to Markdown (both the onChange path and
//    the imperative content() path), strip that trailing paragraph only when it
//    is still empty. If the user typed there, it is kept and saved as normal
//    text. No extra &nbsp; trailing paragraph is written to the note.
//
// Non-idempotent: patch a fresh copy of work/app-3.7.27-ime-src.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
// Optional target tree (defaults to the historical editor tree path). The
// current official tree is titlebar-patched, so fresh reapply should pass a
// freshly unpacked IME-base tree.
const targetTree = process.argv[2]
  ? path.resolve(root, process.argv[2])
  : path.join(root, 'work/app-3.7.27-trailing-src');
const file = path.join(targetTree, 'main-html.bundle.js');
const expectedSha = '8cbe645b3894e1e7d066e703cb502c4cb9ac62fd281602f5cee792077203118a';
const outDir = path.join(root, 'work/editor-bug/asar-trailing');
const baseline = path.join(outDir, 'baseline/main-html.bundle.baseline.js');

if (!fs.existsSync(file)) {
  console.error('Target bundle not found:', file);
  process.exit(2);
}

const original = fs.readFileSync(file, 'utf8');
const beforeSha = crypto.createHash('sha256').update(original).digest('hex');
if (beforeSha !== expectedSha) {
  console.error('Unexpected bundle sha256:', beforeSha, 'expected:', expectedSha);
  process.exit(3);
}
fs.mkdirSync(path.dirname(baseline), { recursive: true });
if (!fs.existsSync(baseline)) fs.copyFileSync(file, baseline);

const stripExpr = String.raw`.replace(/\n?<p data-joplin-trailing-sentinel="1">(?:&nbsp;|\s|<br[^>]*>)*<\/p>\s*$/,"")`;
const insertSetup = fs.readFileSync(path.join(outDir, 'insert-setup.js'), 'utf8').replace(/\s+$/, '');

const edits = [
  {
    name: 'TinyMCE setup: trailing editable paragraph + caret handling',
    find: String.raw`De.on("init",()=>{d(!0)});let ct=o(()=>{let Je=De.dom.doc.querySelectorAll("code.inline-code");for(let bt of Je)bt.setAttribute("spellcheck","false")},"preprocessContent");De.on("SetContent",()=>{ct()})`,
    replace: insertSetup,
  },
  {
    name: 'content(): strip empty trailing sentinel before HTML->Markdown',
    find: String.raw`content:o(async()=>b.current?X.current(e.contentMarkupLanguage,b.current.getContent(),e.contentOriginalCss):"","content"),`,
    replace: String.raw`content:o(async()=>b.current?X.current(e.contentMarkupLanguage,b.current.getContent()${stripExpr},e.contentOriginalCss):"","content"),`,
  },
  {
    name: 'execOnChangeEvent: strip empty trailing sentinel before HTML->Markdown',
    find: String.raw`let ke=await X.current(Y.contentMarkupLanguage,Y.editor.getContent(),Y.contentOriginalCss);`,
    replace: String.raw`let ke=await X.current(Y.contentMarkupLanguage,Y.editor.getContent()${stripExpr},Y.contentOriginalCss);`,
  },
];

let updated = original;
const results = [];
for (const edit of edits) {
  const count = updated.split(edit.find).length - 1;
  if (count !== 1) {
    console.error(`Anchor match count for "${edit.name}" is ${count}, expected 1. Aborting.`);
    process.exit(4);
  }
  updated = updated.replace(edit.find, edit.replace);
  results.push({ name: edit.name, replaced: 1 });
}

const markers = [
  'joplinEnsureTrailingParagraph',
  'joplinTrailingEndsWithObject',
  'data-joplin-trailing-sentinel',
  '__joplinImeSession',
  'joplinOnCompositionStart',
  'p.item.updated_time!==q.item.updated_time',
];
for (const marker of markers) {
  const count = updated.split(marker).length - 1;
  if (count < 1) {
    console.error('Marker missing after patch:', marker);
    process.exit(5);
  }
}

fs.writeFileSync(file, updated, 'utf8');
const afterSha = crypto.createHash('sha256').update(updated).digest('hex');
const report = {
  patchedAt: new Date().toISOString(),
  file,
  expectedBaseSha256: expectedSha,
  before: { bytes: Buffer.byteLength(original), sha256: beforeSha },
  after: { bytes: Buffer.byteLength(updated), sha256: afterSha },
  deltaBytes: Buffer.byteLength(updated) - Buffer.byteLength(original),
  edits: results,
  markers: Object.fromEntries(markers.map(marker => [marker, updated.split(marker).length - 1])),
};
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'patch-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
