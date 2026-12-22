// Patch app.asar main-html bundle for note list thumbnail refresh + fixed-height layout.
// Source tree: work/app-3.7.27-trailing-src (current installed app.asar source).
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src');
const bundlePath = path.join(src, 'main-html.bundle.js');
const backupDir = path.join(root, 'work/notelist-thumb/backup');
fs.mkdirSync(backupDir, { recursive: true });
const backupPath = path.join(backupDir, 'main-html.bundle.js.before-notelist-thumbfix');
if (!fs.existsSync(backupPath)) fs.copyFileSync(bundlePath, backupPath);

let s = fs.readFileSync(bundlePath, 'utf8');
const applied = [];
function replaceOnce(name, oldText, newText) {
  const count = s.split(oldText).length - 1;
  if (count !== 1) throw new Error(`[${name}] matched ${count} times (expected 1)`);
  s = s.replace(oldText, newText);
  applied.push(name);
}

if (s.includes('notelistPreviewRefreshThumbnails')) {
  console.log('already patched; nothing to do');
  process.exit(0);
}

// 1) fixed item height for the preview renderer: disable runtime height measurement.
replaceOnce('disable-dynamic-height',
  'r=e.listRenderer,Dy=r.id==="io.github.jackgruber.notelistpreview:previewNotelist"&&r.flow===i1n.ItemFlow.TopToBottom,',
  'r=e.listRenderer,Dy=!1,');

// 2) register a runtime command in NoteList that tells visible items to re-run onRenderNote.
replaceOnce('register-refresh-command',
  'unregisterRuntime(r1n.focusElementNoteList.declaration.name)}),[b]);',
  'unregisterRuntime(r1n.focusElementNoteList.declaration.name)}),[b]);(0,ek.useEffect)(()=>{let cs=o1n.default.instance(),rt=()=>{window.dispatchEvent(new Event("joplin-notelistpreview-refresh"))};cs.registerDeclaration({name:"notelistPreviewRefreshThumbnails",label:()=>"Refresh note list thumbnails"}),cs.registerRuntime("notelistPreviewRefreshThumbnails",{execute:rt});return()=>{cs.unregisterRuntime("notelistPreviewRefreshThumbnails"),cs.unregisterDeclaration("notelistPreviewRefreshThumbnails")}},[]);');

// 3) useRenderedNote: subscribe to the refresh event and include the tick in its cache hash.
replaceOnce('rendered-note-tick-state',
  'Cje.default=(e,t,n,r,i,a,s,l)=>{let[c,u]=(0,EPc.useState)(null),d=l&&l.length?l.map(p=>p.name):[];',
  'Cje.default=(e,t,n,r,i,a,s,l)=>{let[c,u]=(0,EPc.useState)(null),[JpT,JpST]=(0,EPc.useState)(0),d=l&&l.length?l.map(p=>p.name):[];(0,EPc.useEffect)(()=>{let _h=()=>JpST(v=>v+1);return window.addEventListener("joplin-notelistpreview-refresh",_h),()=>window.removeEventListener("joplin-notelistpreview-refresh",_h)},[]);');
replaceOnce('rendered-note-hash',
  'let g=LPc([i.id,e.updated_time,t,n,r,a,e.encryption_applied,JSON.stringify(l),h.map(k=>k.title).sort().join(","),m?m.title:""]);',
  'let g=LPc([i.id,e.updated_time,t,n,r,a,e.encryption_applied,JSON.stringify(l),h.map(k=>k.title).sort().join(","),m?m.title:"",JpT]);');
replaceOnce('rendered-note-deps',
  '},[e,t,n,r,i,c,l]),c}});',
  '},[e,t,n,r,i,c,l,JpT]),c}});');

fs.writeFileSync(bundlePath, s, 'utf8');
console.log(JSON.stringify({ ok: true, applied, bytes: s.length }, null, 2));
