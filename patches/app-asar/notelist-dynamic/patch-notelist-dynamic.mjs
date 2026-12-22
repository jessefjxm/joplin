// Patch Joplin 3.7.27's renderer bundle + Note list (Preview) plugin so the
// preview renderer can use per-note measured heights instead of a fixed 106px.
//
// The Joplin plugin API has no dynamic-height hook: the note list renderer
// only accepts a single `itemSize.height`.  This patch teaches the desktop
// note list to measure the rendered item height for the preview renderer and
// to use a prefix-sum height map in its virtual list.
//
// Inputs (plain files, extracted from app.asar / .jpl):
//   work/joplin-3.7.27-src/main-html.bundle.js
//   work/notelistpreview-portrait2/index.js
// Outputs:
//   work/joplin-3.7.27-src/main-html.bundle.dynamic.js
//   work/notelistpreview-dynamic/index.js
//   work/notelistpreview-dynamic/... (full plugin tree for packing)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const bundlePath = path.join(root, 'work/joplin-3.7.27-src/main-html.bundle.js');
const pluginSrcDir = path.join(root, 'work/notelistpreview-portrait2');
const pluginOutDir = path.join(root, 'work/notelistpreview-dynamic');
const bundleOutPath = path.join(root, 'work/joplin-3.7.27-src/main-html.bundle.dynamic.js');

let bundle = fs.readFileSync(bundlePath, 'utf8');

const replacements = [];
function replaceOnce(name, oldText, newText) {
  const count = bundle.split(oldText).length - 1;
  if (count !== 1) {
    throw new Error(`Replacement "${name}" matched ${count} times (expected 1)`);
  }
  bundle = bundle.replace(oldText, newText);
  replacements.push(name);
}

// 1) useVisibleRange: accept an optional prefix-sum height array.
replaceOnce(
  'useVisibleRange',
  'var Y6=St(),pDc=o((e,t,n,r,i)=>{let a=(0,Y6.useMemo)(()=>t/r.height,[t,r.height]),s=(0,Y6.useMemo)(()=>a+n.height/r.height,[a,n.height,r.height]),l=(0,Y6.useMemo)(()=>Math.floor(a),[a]),c=(0,Y6.useMemo)(()=>Math.floor(s),[s]),u=(0,Y6.useMemo)(()=>c-l+1,[c,l]),d=(0,Y6.useMemo)(()=>u*e,[u,e]),p=(0,Y6.useMemo)(()=>e*l,[e,l]),f=(0,Y6.useMemo)(()=>{let m=(c+1)*e-1;return m>=i&&(m=i-1),m},[c,e,i]),h=(0,Y6.useMemo)(()=>Math.ceil(i/e),[i,e]);return[p,f,l,c,h,d]},"useVisibleRange");',
  'var Y6=St(),pDc=o((e,t,n,r,i,Dp)=>{let Dq=!!(Dp&&Dp.length===i+1),a=(0,Y6.useMemo)(()=>{if(Dq){if(!i)return 0;let lo=0,hi=i-1;while(lo<hi){let m=(lo+hi)>>1;Dp[m+1]<=t?lo=m+1:hi=m}return lo}return t/r.height},[t,r.height,i,Dp,Dq]),s=(0,Y6.useMemo)(()=>{if(Dq){if(!i)return -1;let lo=0,hi=i-1,target=t+n.height;while(lo<=hi){let m=(lo+hi)>>1;Dp[m]<target?lo=m+1:hi=m-1}return hi}return a+n.height/r.height},[a,n.height,r.height,i,Dp,Dq]),l=(0,Y6.useMemo)(()=>Math.floor(a),[a]),c=(0,Y6.useMemo)(()=>Dq?(s<0?-1:Math.min(i-1,s)):Math.floor(s),[s,Dq,i]),u=(0,Y6.useMemo)(()=>c-l+1,[c,l]),d=(0,Y6.useMemo)(()=>u*e,[u,e]),p=(0,Y6.useMemo)(()=>e*l,[e,l]),f=(0,Y6.useMemo)(()=>{let m=(c+1)*e-1;return m>=i&&(m=i-1),m},[c,e,i]),h=(0,Y6.useMemo)(()=>Math.ceil(i/e),[i,e]);return[p,f,l,c,h,d]},"useVisibleRange");'
);

// 2) useScroll: optional prefix-sum height array for max scroll and focus scrolling.
replaceOnce(
  'useScroll',
  'var Ije=St(),fDc=o((e,t,n,r,i)=>{let[a,s]=(0,Ije.useState)(0),l=(0,Ije.useRef)(0),c=(0,Ije.useMemo)(()=>Math.max(0,n.height*t-r.height),[n.height,t,r.height]),u=(0,Ije.useCallback)(p=>{let h=a/n.height*e,g=(a+r.height-n.height)/n.height*e,y=Math.min(t-1,Math.floor(h)+1),b=Math.max(0,Math.floor(g));if(p>=y&&p<=b)return;let w=Math.floor(p/e),k=0;p<y?k=n.height*w:k=n.height*(w+1)-r.height,k<0&&(k=0),k>c&&(k=c),s(k),i.current.scrollTop=k,l.current=Date.now()},[e,t,n.height,a,r.height,c,i]),d=(0,Ije.useCallback)(p=>{Date.now()-l.current<10||s(p.currentTarget.scrollTop)},[]);return{scrollTop:a,onScroll:d,makeItemIndexVisible:u}},"useScroll");',
  'var Ije=St(),fDc=o((e,t,n,r,i,Dp)=>{let[a,s]=(0,Ije.useState)(0),l=(0,Ije.useRef)(0),Dq=!!(Dp&&Dp.length===t+1),c=(0,Ije.useMemo)(()=>Math.max(0,(Dq?Dp[t]:n.height*t)-r.height),[n.height,t,r.height,Dp,Dq]),u=(0,Ije.useCallback)(p=>{if(Dq){if(!t)return;let q=Math.max(0,Math.min(a,Dp[t]-1)),lo=0,hi=t-1;while(lo<hi){let m=(lo+hi)>>1;Dp[m+1]<=q?lo=m+1:hi=m}let y=lo;lo=0;hi=t-1;let target=a+r.height;while(lo<=hi){let m=(lo+hi)>>1;Dp[m]<target?lo=m+1:hi=m-1}let b=hi;if(p>=y&&p<=b)return;let k=p<y?Dp[p]:Dp[p+1]-r.height;k<0&&(k=0),k>c&&(k=c),s(k),i.current.scrollTop=k,l.current=Date.now();return}let h=a/n.height*e,g=(a+r.height-n.height)/n.height*e,y=Math.min(t-1,Math.floor(h)+1),b=Math.max(0,Math.floor(g));if(p>=y&&p<=b)return;let w=Math.floor(p/e),k=0;p<y?k=n.height*w:k=n.height*(w+1)-r.height,k<0&&(k=0),k>c&&(k=c),s(k),i.current.scrollTop=k,l.current=Date.now()},[e,t,n.height,a,r.height,c,i,Dp,Dq]),d=(0,Ije.useCallback)(p=>{Date.now()-l.current<10||s(p.currentTarget.scrollTop)},[]);return{scrollTop:a,onScroll:d,makeItemIndexVisible:u}},"useScroll");'
);

// 3) useItemElement: let the preview item use natural CSS height.
replaceOnce(
  'useItemElement-height',
  'c===oPc.ItemFlow.LeftToRight&&(f.style.width=`${a.width}px`),f.style.height=`${a.height}px`,f.innerHTML=n;',
  'c===oPc.ItemFlow.LeftToRight&&(f.style.width=`${a.width}px`),f.style.height=a.dynamicHeight?"auto":`${a.height}px`,f.innerHTML=n;'
);

// 4) NoteListItem wrapper: natural height in dynamic mode.
replaceOnce(
  'NoteListItem-wrapper-height',
  'style:{height:e.itemSize.height},onContextMenu:e.onContextMenu',
  'style:{height:e.itemSize.dynamicHeight?"auto":e.itemSize.height},onContextMenu:e.onContextMenu'
);

// 5) useDragAndDrop: accept the prefix-sum array and map pointer position to a row.
replaceOnce(
  'useDragAndDrop-signature',
  'MDc=o((e,t,n,r,i,a,s,l,c,u,d,p,f)=>{',
  'MDc=o((e,t,n,r,i,a,s,l,c,u,d,p,f,Dp)=>{'
);
replaceOnce(
  'useDragAndDrop-callback',
  'b=(0,Bre.useCallback)(_=>{let x=r.current.getBoundingClientRect(),T=(_.clientY-x.top+i)/a.height;if(d===NDc.ItemFlow.TopToBottom)return Math.abs(Math.round(T));{let D=Math.floor(T),E=(_.clientX-x.left)/a.width,P=Math.round(E);return D*p+P}},[r,a,i,d,p]),',
  'b=(0,Bre.useCallback)(_=>{let x=r.current.getBoundingClientRect(),T=(_.clientY-x.top+i)/a.height;if(d===NDc.ItemFlow.TopToBottom){if(Dp&&Dp.length){let yy=Math.max(0,_.clientY-x.top+i),lo=0,hi=Dp.length-1;while(lo<hi){let m=(lo+hi)>>1;Dp[m+1]<=yy?lo=m+1:hi=m}let row=Math.max(0,Math.min(lo,Dp.length-2));return yy-Dp[row]>(Dp[row+1]-Dp[row])/2?row+1:row}return Math.abs(Math.round(T))}{let D=Math.floor(T),E=(_.clientX-x.left)/a.width,P=Math.round(E);return D*p+P}},[r,a,i,d,p,Dp]),'
);

// 6) NoteList: dynamic mode, measured heights, prefix sums, dynamic fillers.
replaceOnce(
  'NoteList-hooks',
  'oRc=o(e=>{let t=(0,ek.useRef)(null),n=(0,ek.useRef)({}),r=e.listRenderer,i=(0,ek.useMemo)(()=>({width:r.itemSize.width?r.itemSize.width:e.size.width,height:r.itemSize.height}),[r.itemSize,e.size.width]),a=(0,ek.useMemo)(()=>r.flow===i1n.ItemFlow.TopToBottom?1:Math.max(1,Math.floor(e.size.width/i.width)),[r.flow,e.size.width,i.width]),{scrollTop:s,onScroll:l,makeItemIndexVisible:c}=(0,fJi.default)(a,e.notes.length,i,e.size,t),[u,d,p,f,h,m]=(0,pJi.default)(a,s,e.size,i,e.notes.length),',
  'oRc=o(e=>{let t=(0,ek.useRef)(null),n=(0,ek.useRef)({}),r=e.listRenderer,Dy=r.id==="io.github.jackgruber.notelistpreview:previewNotelist"&&r.flow===i1n.ItemFlow.TopToBottom,i=(0,ek.useMemo)(()=>({width:r.itemSize.width?r.itemSize.width:e.size.width,height:r.itemSize.height,dynamicHeight:Dy}),[r.itemSize,e.size.width,r.id,r.flow]),a=(0,ek.useMemo)(()=>r.flow===i1n.ItemFlow.TopToBottom?1:Math.max(1,Math.floor(e.size.width/i.width)),[r.flow,e.size.width,i.width]),[DYh,DYs]=(0,ek.useState)({}),DYp=(0,ek.useMemo)(()=>{if(!Dy)return null;let q=new Array(e.notes.length+1);q[0]=0;for(let j=0;j<e.notes.length;j++){let hh=DYh[e.notes[j].id];q[j+1]=q[j]+(hh>0?hh:i.height)}return q},[Dy,e.notes,DYh,i.height]),{scrollTop:s,onScroll:l,makeItemIndexVisible:c}=(0,fJi.default)(a,e.notes.length,i,e.size,t,DYp),[u,d,p,f,h,m]=(0,pJi.default)(a,s,e.size,i,e.notes.length,DYp),DYm=(0,ek.useCallback)(()=>{if(!Dy)return;let q=null;for(let j=u;j<=d;j++){let note=e.notes[j];if(!note)continue;let ref=n.current[note.id];if(!ref)continue;let el=ref.querySelector(".note-list-item");if(!el)continue;let hh=el.getBoundingClientRect().height;if(!(hh>0))continue;let old=DYh[note.id];if(old===void 0?Math.abs(i.height-hh)>0.5:Math.abs(old-hh)>0.5)q=q||{},q[note.id]=hh}if(q)DYs(prev=>Object.assign({},prev,q))},[Dy,u,d,e.notes,DYh,i.height]);(0,ek.useEffect)(()=>{if(!Dy)return;DYm();let ro=typeof ResizeObserver!="undefined"?new ResizeObserver(()=>DYm()):null;if(ro)for(let j=u;j<=d;j++){let note=e.notes[j],ref=note&&n.current[note.id];if(ref)ro.observe(ref)}return()=>{if(ro)ro.disconnect()}},[Dy,u,d,e.notes,DYm]);let '
);
replaceOnce(
  'NoteList-item-style',
  'k=(0,ek.useMemo)(()=>({width:"auto",height:i.height}),[i.height]),',
  'k=(0,ek.useMemo)(()=>({width:"auto",height:Dy?"auto":i.height}),[i.height,Dy]),'
);
replaceOnce(
  'NoteList-overflow-anchor',
  '_=(0,ek.useMemo)(()=>({width:e.size.width,height:e.size.height}),[e.size]),',
  '_=(0,ek.useMemo)(()=>({width:e.size.width,height:e.size.height,overflowAnchor:Dy?"none":"auto"}),[e.size,Dy]),'
);
replaceOnce(
  'NoteList-drag-call',
  'r.flow,a,e.selectedFolderInTrash),{focusVisible:$',
  'r.flow,a,e.selectedFolderInTrash,DYp),{focusVisible:$'
);
replaceOnce(
  'NoteList-fillers',
  'Z=p*i.height,ye=(h-f-1)*i.height,oe=',
  'Z=DYp?DYp[Math.min(p,e.notes.length)]:p*i.height,ye=DYp?DYp[e.notes.length]-DYp[Math.max(0,Math.min(f+1,e.notes.length))]:(h-f-1)*i.height,oe='
);

fs.writeFileSync(bundleOutPath, bundle);
console.log('bundle written', bundleOutPath);

// 7) Plugin: remove the fixed 3-line minimum so natural height reflects the
// actual preview line count. Keep the 3-line clamp and thumbnail constraints.
const pluginIndexPath = path.join(pluginSrcDir, 'index.js');
let pluginIndex = fs.readFileSync(pluginIndexPath, 'utf8');
const oldBodyCss = '> .content .body {\\n        display: flow-root;\\n        min-height: 4.4em;\\n      }';
const newBodyCss = '> .content .body {\\n        display: flow-root;\\n      }';
const cssCount = pluginIndex.split(oldBodyCss).length - 1;
if (cssCount !== 1) throw new Error(`Plugin body CSS matched ${cssCount} times (expected 1)`);
pluginIndex = pluginIndex.replace(oldBodyCss, newBodyCss);

// 7b) Plugin: fix the excerpt word loop so CJK paragraphs without spaces
// (a single "word" longer than bodyExcerpt) fill the remaining budget instead
// of producing an empty string + "...". Keep token boundaries when they fit.
const oldExcerptLoop = 'for(const r of e.split(" ")){if(t.length+r.length>this.settings.bodyExcerpt)break;t=t+r+" "}return t.length<e.length&&(t+="..."),t';
const newExcerptLoop = 'for(const r of e.split(" ")){if(!r)continue;if(t.length+r.length>this.settings.bodyExcerpt){let a=this.settings.bodyExcerpt-t.length;a>0&&(t+=Array.from(r).slice(0,a).join(""));break}t=t+r+" "}return t.length<e.length&&(t+="..."),t';
const excerptCount = pluginIndex.split(oldExcerptLoop).length - 1;
if (excerptCount !== 1) throw new Error(`Plugin excerpt loop matched ${excerptCount} times (expected 1)`);
pluginIndex = pluginIndex.replace(oldExcerptLoop, newExcerptLoop);
console.log('plugin index patched', pluginIndex.length);

if (fs.existsSync(pluginOutDir)) fs.rmSync(pluginOutDir, { recursive: true, force: true });
console.log('plugin out dir cleared');
fs.mkdirSync(path.join(pluginOutDir, 'locales'), { recursive: true });
for (const name of ['index.js.LICENSE.txt', 'manifest.json', 'webview.css']) {
  fs.copyFileSync(path.join(pluginSrcDir, name), path.join(pluginOutDir, name));
}
for (const name of fs.readdirSync(path.join(pluginSrcDir, 'locales'))) {
  fs.copyFileSync(path.join(pluginSrcDir, 'locales', name), path.join(pluginOutDir, 'locales', name));
}
console.log('plugin src copied');
fs.writeFileSync(path.join(pluginOutDir, 'index.js'), pluginIndex);
console.log('plugin index written');

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const report = {
  generated_at: new Date().toISOString(),
  bundle_input_sha256: sha256(bundlePath),
  bundle_output_sha256: sha256(bundleOutPath),
  plugin_input_sha256: sha256(pluginIndexPath),
  plugin_output_sha256: sha256(path.join(pluginOutDir, 'index.js')),
  replacements,
};
fs.writeFileSync(path.join(root, 'work/notelist-dynamic-patch-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
