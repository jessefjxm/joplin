// Fix separately opened note windows: hide native titlebar, enable the custom
// topbar (same as main window), and only reserve 38px when the topbar exists.
// Run on an extracted app.asar tree (SRC env or ./src). Idempotent.
import fs from 'node:fs';
import path from 'node:path';
const taskDir = 'D:/工作综合区/joplin-migration/work/secondary-window-topbar-20261229';
const root = 'D:/工作综合区/joplin-migration';
const src = process.env.SECONDARY_TOP_SRC || path.join(taskDir, 'src');
const backup = path.join(taskDir, 'backup');
fs.mkdirSync(backup, { recursive: true });

const backupOnce = (rel) => {
  const b = path.join(backup, rel.replace(/[\\/]/g, '__') + '.before-secondary-topbar');
  if (!fs.existsSync(b)) fs.copyFileSync(path.join(src, rel), b);
};

// ---- 1. main.bundle.js: secondary window chrome + remote enable ----
backupOnce('main.bundle.js');
let main = fs.readFileSync(path.join(src, 'main.bundle.js'), 'utf8');
const oldOpen = 'overrideBrowserWindowOptions:{webPreferences:{nodeIntegration:!1,preload:I3.resolve(__dirname,"./utils/window/secondaryWindowPreload.js")}}}';
const newOpen = 'overrideBrowserWindowOptions:{titleBarStyle:"hidden",titleBarOverlay:{color:"#F6F9FE",symbolColor:"#2F3B55",height:38},autoHideMenuBar:!0,webPreferences:{nodeIntegration:!1,preload:I3.resolve(__dirname,"./utils/window/secondaryWindowPreload.js")}}}';
if (main.includes(newOpen)) console.log('window open options: already patched');
else {
  const n = main.split(oldOpen).length - 1;
  if (n !== 1) throw new Error('window open options needle count ' + n);
  main = main.replace(oldOpen, () => newOpen);
  console.log('window open options: patched');
}
const oldCreated = 'd.on("did-create-window",p=>{c(p.webContents)})';
const newCreated = 'd.on("did-create-window",p=>{c(p.webContents);/* joplin-secondary-window-topbar v1 */try{p.setAutoHideMenuBar(!0),p.setMenuBarVisibility(!1),Q("./node_modules/@electron/remote/main/index.js").enable(p.webContents)}catch(e){}})';
if (main.includes(newCreated)) console.log('did-create-window: already patched');
else {
  const n = main.split(oldCreated).length - 1;
  if (n !== 1) throw new Error('did-create-window needle count ' + n);
  main = main.replace(oldCreated, () => newCreated);
  console.log('did-create-window: patched');
}
fs.writeFileSync(path.join(src, 'main.bundle.js'), main, 'utf8');

// ---- 2. utils/window/eventHandlerOverrides.js: inject custom topbar into secondary windows ----
backupOnce('utils/window/eventHandlerOverrides.js');
const overridesPath = path.join(src, 'utils/window/eventHandlerOverrides.js');
let overrides = fs.readFileSync(overridesPath, 'utf8');
const marker = '/* joplin-secondary-window-titlebar v1 */';
if (overrides.includes(marker)) console.log('secondary titlebar: already patched');
else {
  const injectSrc = fs.readFileSync(path.join(root, 'work/titlebar/titlebar-inject.js'), 'utf8');
  // Secondary note windows keep the note title in the taskbar (portal sets
  // "Joplin - <note title>"); the main window keeps the brand title.
  const adapted = injectSrc
    .replace('if (document.title !== APP_TITLE) document.title = APP_TITLE; if (win.getTitle() !== APP_TITLE) win.setTitle(APP_TITLE);', '/* secondary window: keep note title */');
  if (adapted === injectSrc) throw new Error('titlebar title-sync needle not found');
  overrides += '\n\n' + marker + '\n/* Secondary note windows (window.open about:blank portals) are separate\n   documents; inject the same custom topbar there. The main window gets it\n   from the main-html bundle instead, so only run when opened as a child. */\nif (window.opener) {\n' + adapted + '\n}\n';
  fs.writeFileSync(overridesPath, overrides, 'utf8');
  console.log('secondary titlebar: patched');
}

// ---- 3. userchrome.css: reserve 38px only when custom topbar exists ----
const cssFiles = (process.env.SECONDARY_TOP_CSS || 'D:/Program/Joplin/JoplinProfile/userchrome.css,D:/工作综合区/joplin/theme/desktop/userchrome.css').split(',');
const oldCss = `#react-root {
  height: 100vh !important;
  padding-top: 38px !important;
  box-sizing: border-box !important;
  overflow: clip !important;
}`;
const newCss = `#react-root {
  height: 100vh !important;
  box-sizing: border-box !important;
  overflow: clip !important;
}

/* Reserve the custom top bar height only in windows that actually have it
   (main window and secondary note windows; not iframes/other documents). */
body:has(> #joplin-custom-topbar) #react-root {
  padding-top: 38px !important;
}`;
for (const file of cssFiles) {
  const b = path.join(backup, path.basename(path.dirname(file)) + '__' + path.basename(file) + '.before-secondary-topbar');
  if (!fs.existsSync(b)) fs.copyFileSync(file, b);
  let css = fs.readFileSync(file, 'utf8');
  if (css.includes('body:has(> #joplin-custom-topbar) #react-root')) console.log('css already patched:', file);
  else {
    if (css.split(oldCss).length - 1 !== 1) throw new Error('css needle count != 1 in ' + file);
    css = css.replace(oldCss, () => newCss);
    fs.writeFileSync(file, css, 'utf8');
    console.log('css patched:', file);
  }
}
console.log('done');
