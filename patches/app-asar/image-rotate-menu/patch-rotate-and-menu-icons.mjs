// Patch Joplin's note-area context menus:
//  - add "Rotate left 90°" / "Rotate right 90°" for image resources
//  - apply native menu icons to the note-area (TinyMCE / CodeMirror) context menus
// Run on an app.asar extraction tree (ROTATE_SRC or work/image-rotate-menu-20261229/src).
import fs from 'node:fs';
import path from 'node:path';
const root = 'D:/工作综合区/joplin-migration';
const taskDir = path.join(root, 'work/image-rotate-menu-20261229');
const src = process.env.ROTATE_SRC || path.join(taskDir, 'src');
const backup = path.join(taskDir, 'backup');
fs.mkdirSync(backup, { recursive: true });
const htmlPath = path.join(src, 'main-html.bundle.js');
const backupPath = path.join(backup, 'main-html.bundle.js.before-rotate-and-menu-icons');
if (!fs.existsSync(backupPath)) fs.copyFileSync(htmlPath, backupPath);
let html = fs.readFileSync(htmlPath, 'utf8');

const applyOnce = (needle, replacement, label) => {
  if (html.includes(replacement) && replacement !== needle) {
    console.log(label + ': already patched');
    return;
  }
  const n = html.split(needle).length - 1;
  if (n !== 1) throw new Error(`${label}: expected needle once, got ${n}`);
  html = html.replace(needle, () => replacement);
  console.log(label + ': patched');
};
const ensureSnippet = (needle, label) => {
  const n = html.split(needle).length - 1;
  if (n !== 1) throw new Error(`${label}: expected needle once, got ${n}`);
};

// 0) Treat WebP as an image MIME so resource URLs get the ?t=<updated_time>
// cache-buster (needed for the rotated WebP image to refresh in the editor/viewer).
applyOnce(
  '"image/vnd.xiff"]',
  '"image/vnd.xiff","image/webp"]',
  'webp image mime',
);

// 1) zh_CN translations for the new menu labels / errors
const zhAnchor = '"Recognize handwritten image":["识别手写内容"],';
const zhExtra = '"Rotate left 90°":["向左旋转 90°"],"Rotate right 90°":["向右旋转 90°"],"This image type does not support rotation.":["此图片类型不支持旋转。"],"Could not rotate image:":["无法旋转图片："],';
if (html.includes('"Rotate left 90°":["向左旋转 90°"]')) {
  console.log('zh_CN entries: already present');
} else {
  const i = html.indexOf(zhAnchor);
  if (i < 0) throw new Error('zh_CN anchor not found');
  html = html.slice(0, i + zhAnchor.length) + zhExtra + html.slice(i + zhAnchor.length);
  console.log('zh_CN entries: added');
}

// 2) Replace the context menu icons injection block with the updated source
const marker = '/* >>> Joplin context menu icons >>> */';
const endMarker = '/* <<< Joplin context menu icons <<< */';
const inject = fs.readFileSync(path.join(root, 'work/context-menu/context-menu-inject.js'), 'utf8');
const block = marker + '\n' + inject + '\n' + endMarker;
const startAt = html.indexOf(marker);
const endAt = startAt >= 0 ? html.indexOf(endMarker, startAt) : -1;
if (startAt >= 0 && endAt >= 0) {
  html = html.slice(0, startAt) + block + html.slice(endAt + endMarker.length);
  console.log('context-menu icon injection: replaced with updated block');
} else {
  const sourceMap = '//# sourceMappingURL=main-html.bundle.js.map';
  const idx = html.lastIndexOf(sourceMap);
  if (idx < 0) throw new Error('sourceMappingURL not found');
  html = html.slice(0, idx) + block + '\n' + html.slice(idx);
  console.log('context-menu icon injection: inserted');
}

// 3) Rotate-image helper + menu items inside the contextMenu module
const helperMarker = '/* joplin-rotate-image-menu v1 */';
if (html.includes(helperMarker)) {
  console.log('rotate helper: already present');
} else {
  const anchor = 'function JDi(e){let t=o(()=>';
  const helper = helperMarker + `async function JoplinRotateImageResource(t,n){
let r=await WMe.default.load(t);
if(!r)throw new Error("Resource not found");
let i=String(r.mime||"").toLowerCase();
i=i==="image/jpg"?"image/jpeg":i;
if(["image/png","image/jpeg","image/webp"].indexOf(i)<0)throw new Error((0,Hm._)("This image type does not support rotation."));
await WMe.default.requireIsReady(r);
let a=WMe.default.fullPath(r),s=await XDi.readFile(a),l=await createImageBitmap(new Blob([s],{type:i}),{imageOrientation:"from-image"});
try{
let c=document.createElement("canvas");
c.width=l.height,c.height=l.width;
let u=c.getContext("2d");
if(!u)throw new Error("Could not create canvas context");
if(i==="image/jpeg"){u.fillStyle="#ffffff",u.fillRect(0,0,c.width,c.height)}
u.translate(c.width/2,c.height/2),u.rotate(n*Math.PI/180),u.drawImage(l,-l.width/2,-l.height/2);
let d=await new Promise((f,p)=>{c.toBlob(g=>g?f(g):p(new Error("Could not encode rotated image")),i,i==="image/png"?void 0:.92)});
let y=\`\${yft.default.value("tempDir")}/joplin-rotate-\${r.id}-\${Date.now()}.\${r.file_extension||"img"}\`;
try{
await XDi.writeFile(y,Buffer.from(await d.arrayBuffer()));
await WMe.default.updateResourceBlobContent(r.id,y)
}finally{
try{await XDi.remove(y)}catch(f){}
}
}finally{
l&&l.close&&l.close()
}
try{
let c=WDi.default.instance();
c&&c.eventEmitter_&&typeof c.eventEmitter_.emit=="function"&&c.eventEmitter_.emit("resourceChange",{id:r.id})
}catch(c){}
}o(JoplinRotateImageResource,"joplinRotateImageResource");
`;
  applyOnce(anchor, helper + anchor, 'rotate helper');
}

const rotAnchor = 'isActive:o((n,r)=>!r.textToCopy&&n===yc.ContextMenuItemType.Image,"isActive")},copyLinkUrl:';
const rotItems = `isActive:o((n,r)=>!r.textToCopy&&n===yc.ContextMenuItemType.Image,"isActive")},rotateImageLeft:{label:(0,Hm._)("Rotate left 90°"),onAction:o(async n=>{try{await JoplinRotateImageResource(n.resourceId,-90)}catch(r){console.error(r),await K2.default.showErrorMessageBox(\`\${(0,Hm._)("Could not rotate image:")}\\n\\n\${r&&r.message?r.message:r}\`)}},"onAction"),isActive:o((n,r)=>!r.textToCopy&&n===yc.ContextMenuItemType.Image&&!!r.resourceId,"isActive")},rotateImageRight:{label:(0,Hm._)("Rotate right 90°"),onAction:o(async n=>{try{await JoplinRotateImageResource(n.resourceId,90)}catch(r){console.error(r),await K2.default.showErrorMessageBox(\`\${(0,Hm._)("Could not rotate image:")}\\n\\n\${r&&r.message?r.message:r}\`)}},"onAction"),isActive:o((n,r)=>!r.textToCopy&&n===yc.ContextMenuItemType.Image&&!!r.resourceId,"isActive")},copyLinkUrl:`;
applyOnce(rotAnchor, rotItems, 'rotate menu items');

// 4) Apply icons to the note-area (editor) context menus before popup
applyOnce(
  'for(let T of k)w.append(T);w.popup({window:l})',
  'for(let T of k)w.append(T);/* joplin-note-menu-icons v1 */window.__joplinApplyMenuIcons&&window.__joplinApplyMenuIcons(w);w.popup({window:l})',
  'TinyMCE menu icons',
);
applyOnce(
  'for(let P of E)w.append(P)}w.popup({window:r})',
  'for(let P of E)w.append(P)}/* joplin-note-menu-icons v1 */window.__joplinApplyMenuIcons&&window.__joplinApplyMenuIcons(w);w.popup({window:r})',
  'CodeMirror resource menu icons',
);
applyOnce(
  'u_u.pluginContextMenuItems(e.plugins,e_u.MenuItemLocation.EditorContextMenu).forEach(T=>{k.append(new lB(T))}),k.popup({window:r})',
  'u_u.pluginContextMenuItems(e.plugins,e_u.MenuItemLocation.EditorContextMenu).forEach(T=>{k.append(new lB(T))}),/* joplin-note-menu-icons v1 */window.__joplinApplyMenuIcons&&window.__joplinApplyMenuIcons(k),k.popup({window:r})',
  'CodeMirror text menu icons',
);

// Sanity markers
for (const m of [helperMarker, 'rotateImageLeft', 'rotateImageRight', 'joplin-note-menu-icons v1', '"Rotate left 90°":["向左旋转 90°"]', 'window.__joplinApplyMenuIcons']) {
  if (!html.includes(m)) throw new Error('missing marker after patch: ' + m);
}
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('done, bundle bytes:', Buffer.byteLength(html));
