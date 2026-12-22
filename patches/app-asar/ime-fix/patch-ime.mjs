// IME fix for Joplin 3.7.27 app.asar (main-html.bundle.js).
//
// Two changes:
//  1. TinyMCE: do not call editor.setContent() during an IME composition
//     session (compositionstart .. onChange propagated after compositionend).
//     Without this, a resource/content prop update mid-composition makes
//     TinyMCE replace the whole document, committing the pinyin placeholder
//     as plain text and/or cancelling the candidate window.
//  2. TinyMCE: compare ResourceInfos by the same metadata fields as
//     useFormNote.resourceInfosChanged() instead of object identity. Cache
//     clearing (resource download/decrypt/save, note switch) re-creates the
//     objects, so identity comparison produced false "changed" results and
//     triggered unnecessary full-content reloads (Joplin issue #13276).
//
// The script is not idempotent; re-extract the tree before re-running.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const file = path.join(root, 'work/app-3.7.27-ime-src/main-html.bundle.js');

if (!fs.existsSync(file)) {
  console.error('Target bundle not found:', file);
  process.exit(2);
}

const baselinePath = path.join(root, 'work/ime-fix/baseline/main-html.bundle.baseline.js');
if (!fs.existsSync(baselinePath)) {
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
  fs.copyFileSync(file, baselinePath);
}

const original = fs.readFileSync(file, 'utf8');
const edits = [
  {
    name: 'resourceInfosEqual: metadata comparison',
    find: 'function F(Y,ke){if(Y&&!ke||!Y&&ke)return!1;if(!Y&&!ke)return!0;let Se=Object.keys(Y),Ce=Object.keys(ke);if(Se.length!==Ce.length)return!1;for(let Ge of Se)if(Y[Ge]!==ke[Ge])return!1;return!0}o(F,"resourceInfosEqual");',
    replace: 'function F(Y,ke){if(Y&&!ke||!Y&&ke)return!1;if(!Y&&!ke)return!0;let Se=Object.keys(Y),Ce=Object.keys(ke);if(Se.length!==Ce.length)return!1;for(let Ge of Se){let p=Y[Ge],q=ke[Ge];if(!q||p.item.updated_time!==q.item.updated_time||p.item.encryption_applied!==q.item.encryption_applied||p.item.is_shared!==q.item.is_shared||p.localState.fetch_status!==q.localState.fetch_status)return!1}return!0}o(F,"resourceInfosEqual");',
  },
  {
    name: 'resources-not-ready: do not clear editor during IME session',
    find: 'if((0,rU.resourcesStatus)(e.resourceInfos)!=="ready")return a.setContent(""),()=>{};',
    replace: 'if((0,rU.resourcesStatus)(e.resourceInfos)!=="ready"){if(!a.composing&&!a.__joplinImeSession)a.setContent("");return()=>{}};',
  },
  {
    name: 'loadContent: skip full reload during IME session',
    find: 'if(Ce&&($.current=Date.now()),Ce||Ge||!Se){let et=await e.markupToHtml(',
    replace: 'if(Ce&&($.current=Date.now()),Ce||(!a.composing&&!a.__joplinImeSession&&(Ge||!Se))){let et=await e.markupToHtml(',
  },
  {
    name: 'TinyMCE: track composition start',
    find: '(0,Ds.useEffect)(()=>{if(!a)return()=>{};function Y(){let at=Q2c++;',
    replace: '(0,Ds.useEffect)(()=>{if(!a)return()=>{};let joplinOnCompositionStart=o(()=>{a.__joplinImeSession=!0},"joplinOnCompositionStart");function Y(){let at=Q2c++;',
  },
  {
    name: 'TinyMCE: register compositionstart listener',
    find: 'a.on("TableModified",Ce),()=>{try{a.off(ac.TinyMceEditorEvents.KeyUp,Me)',
    replace: 'a.on("TableModified",Ce),a.on("compositionstart",joplinOnCompositionStart),()=>{try{a.off(ac.TinyMceEditorEvents.KeyUp,Me)',
  },
  {
    name: 'TinyMCE: unregister compositionstart listener',
    find: 'a.off("TableModified",Ce)}catch(at){console.warn("Error removing events",at)}}}',
    replace: 'a.off("TableModified",Ce),a.off("compositionstart",joplinOnCompositionStart)}catch(at){console.warn("Error removing events",at)}}}',
  },
  {
    name: 'execOnChangeEvent: clear IME session once change is propagated',
    find: 'function re(){let Y=H.current;if(!Y||(H.current=null,Y.editorNoteReloadTimeRequest!==Q.current))return;M();let ke=await X.current(Y.contentMarkupLanguage,Y.editor.getContent(),Y.contentOriginalCss);y.current.content=ke,y.current.resourceInfos=await(0,vto.default)(ke),Y.editorNoteReloadTimeRequest===Q.current&&(U.current({changeId:Y.changeId,content:ke}),_(Y.editor))}o(re,"execOnChangeEvent")',
    replace: 'function re(){let Y=H.current;if(!Y)return;if(H.current=null,Y.editorNoteReloadTimeRequest!==Q.current){a&&!a.composing&&(a.__joplinImeSession=!1);return}M();let ke=await X.current(Y.contentMarkupLanguage,Y.editor.getContent(),Y.contentOriginalCss);if(y.current.content=ke,y.current.resourceInfos=await(0,vto.default)(ke),Y.editorNoteReloadTimeRequest===Q.current){U.current({changeId:Y.changeId,content:ke});a&&!a.composing&&(a.__joplinImeSession=!1);_(Y.editor)}else a&&!a.composing&&(a.__joplinImeSession=!1)}o(re,"execOnChangeEvent")',
  },
];

let updated = original;
const results = [];
for (const edit of edits) {
  const count = updated.split(edit.find).length - 1;
  if (count !== 1) {
    console.error(`Anchor match count for "${edit.name}" is ${count}, expected 1. Aborting.`);
    process.exit(3);
  }
  updated = updated.replace(edit.find, edit.replace);
  results.push({ name: edit.name, replaced: 1 });
}

// Sanity: our new markers must be present exactly once each.
for (const marker of ['__joplinImeSession', 'joplinOnCompositionStart', 'p.item.updated_time!==q.item.updated_time']) {
  const count = updated.split(marker).length - 1;
  if (count < 1) {
    console.error('Marker missing after patch:', marker);
    process.exit(4);
  }
}

fs.writeFileSync(file, updated, 'utf8');
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const report = {
  patchedAt: new Date().toISOString(),
  file,
  edits: results,
  before: { bytes: Buffer.byteLength(original), sha256: sha256(original) },
  after: { bytes: Buffer.byteLength(updated), sha256: sha256(updated) },
  deltaBytes: Buffer.byteLength(updated) - Buffer.byteLength(original),
};
fs.writeFileSync(path.join(root, 'work/ime-fix/patch-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
