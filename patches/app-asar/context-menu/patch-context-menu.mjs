// Patch Joplin's note-list context menu: move the open-containing-folder
// plugin item before Tags with a separator, and attach native menu icons.
import fs from 'node:fs';
import path from 'node:path';
const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src');
const backup = path.join(root, 'work/context-menu/backup');
fs.mkdirSync(backup, { recursive: true });
const htmlPath = path.join(src, 'main-html.bundle.js');
const backupPath = path.join(backup, 'main-html.bundle.js.before-context-menu');
if (!fs.existsSync(backupPath)) fs.copyFileSync(htmlPath, backupPath);
let html = fs.readFileSync(htmlPath, 'utf8');
const oldLoop = 'for(let p of d){let f=p.view.location;f!==DYi.MenuItemLocation.Context&&f!==DYi.MenuItemLocation.NoteListContextMenu||r.isEnabled(p.view.commandName)&&u.append(new yh(i.commandToStatefulMenuItem(p.view.commandName,t)))}return u}};Dje.default=Fxn';
const newLoop = 'for(let p of d){let f=p.view.location;if(f!==DYi.MenuItemLocation.Context&&f!==DYi.MenuItemLocation.NoteListContextMenu)continue;if(!r.isEnabled(p.view.commandName))continue;let _mi=new yh(i.commandToStatefulMenuItem(p.view.commandName,t));if(p.view.commandName==="openContainingFolder"){let _ti=u.items.findIndex(_x=>_x&&_x.id==="setTags");if(_ti>=0){u.insert(_ti,_mi);u.insert(_ti+1,new yh({type:"separator"}));}else u.append(_mi);}else u.append(_mi);}return window.__joplinApplyMenuIcons?window.__joplinApplyMenuIcons(u):u}};Dje.default=Fxn';
if (html.includes(newLoop)) console.log('context menu loop already patched');
else {
  if (html.split(oldLoop).length !== 2) throw new Error('context-menu loop needle count ' + (html.split(oldLoop).length - 1));
  html = html.replace(oldLoop, newLoop);
  console.log('patched context menu loop');
}
const marker = '/* >>> Joplin context menu icons >>> */';
const endMarker = '/* <<< Joplin context menu icons <<< */';
const inject = fs.readFileSync(path.join(root, 'work/context-menu/context-menu-inject.js'), 'utf8');
const sourceMap = '//# sourceMappingURL=main-html.bundle.js.map';
const block = '\n' + marker + '\n' + inject + '\n' + endMarker + '\n';
const startAt = html.indexOf(marker);
const endAt = startAt >= 0 ? html.indexOf(endMarker, startAt) : -1;
if (startAt >= 0 && endAt >= 0) {
  html = html.slice(0, startAt) + block.trimStart() + html.slice(endAt + endMarker.length);
  console.log('replaced context-menu injection');
} else {
  const idx = html.lastIndexOf(sourceMap);
  html = idx >= 0 ? html.slice(0, idx) + block + html.slice(idx) : html + block;
  console.log('injected context-menu icons');
}
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('done');
