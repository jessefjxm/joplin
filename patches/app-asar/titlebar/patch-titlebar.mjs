// Patch main.bundle.js / main-html.bundle.js for the custom title bar.
// Idempotent. Source tree: work/app-3.7.27-trailing-src (current installed app.asar).
import fs from 'node:fs';
import path from 'node:path';
const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src');
const backup = path.join(root, 'work/titlebar/backup');
fs.mkdirSync(backup, { recursive: true });
for (const f of ['main.bundle.js', 'main-html.bundle.js']) {
  const b = path.join(backup, f + '.before-titlebar');
  const s = path.join(src, f);
  if (!fs.existsSync(b)) fs.copyFileSync(s, b);
}
const mainPath = path.join(src, 'main.bundle.js');
let main = fs.readFileSync(mainPath, 'utf8');
const oldWin = 'minHeight:100,backgroundColor:by.nativeTheme.shouldUseDarkColors?"#333":"#fff",webPreferences:';
const newWin = 'minHeight:100,titleBarStyle:"hidden",titleBarOverlay:{color:"#F6F9FE",symbolColor:"#2F3B55",height:38},autoHideMenuBar:!0,backgroundColor:by.nativeTheme.shouldUseDarkColors?"#333":"#fff",webPreferences:';
if (main.includes(newWin)) console.log('main window options already patched');
else {
  if (main.split(oldWin).length !== 2) throw new Error('main window options needle count ' + (main.split(oldWin).length - 1));
  main = main.replace(oldWin, newWin);
  fs.writeFileSync(mainPath, main, 'utf8');
  console.log('patched main window options');
}
const htmlPath = path.join(src, 'main-html.bundle.js');
let html = fs.readFileSync(htmlPath, 'utf8');
const oldMenu = 'n.setAutoHideMenuBar(!t),n.setMenuBarVisibility(t)';
const newMenu = 'n.setAutoHideMenuBar(!0),n.setMenuBarVisibility(!1)';
if (html.includes(newMenu)) console.log('menu visibility already patched');
else {
  if (html.split(oldMenu).length !== 2) throw new Error('menu needle count ' + (html.split(oldMenu).length - 1));
  html = html.replace(oldMenu, newMenu);
  console.log('patched menu visibility');
}
const marker = '/* >>> Joplin custom titlebar >>> */';
const endMarker = '/* <<< Joplin custom titlebar <<< */';
const inject = fs.readFileSync(path.join(root, 'work/titlebar/titlebar-inject.js'), 'utf8');
const sourceMap = '//# sourceMappingURL=main-html.bundle.js.map';
const block = '\n' + marker + '\n' + inject + '\n' + endMarker + '\n';
const startAt = html.indexOf(marker);
const endAt = startAt >= 0 ? html.indexOf(endMarker, startAt) : -1;
if (startAt >= 0 && endAt >= 0) {
  html = html.slice(0, startAt) + block.trimStart() + html.slice(endAt + endMarker.length);
  console.log('replaced renderer titlebar block');
} else {
  const idx = html.lastIndexOf(sourceMap);
  html = idx >= 0 ? html.slice(0, idx) + block + html.slice(idx) : html + block;
  console.log('injected renderer titlebar');
}
fs.writeFileSync(htmlPath, html, 'utf8');
console.log('done');
