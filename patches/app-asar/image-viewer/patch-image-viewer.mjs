// Joplin desktop full-window image viewer local mod.
// Marker: joplin-image-viewer v1
// Patches:
//  - main-html.bundle.js: expose store/Resource/Setting, TinyMCE init hook,
//    CodeMirror 6 control hook, and append the self-contained viewer helper.
//  - gui/note-viewer/index.html: report double-clicked note images to the host.
import fs from 'node:fs';
import path from 'node:path';

const outDir = 'D:/工作综合区/joplin-migration/work/image-viewer-20261231';
const sourceRoot = process.env.IMAGE_VIEWER_SRC || path.join(outDir, 'asar');
const helperFile = path.join(outDir, 'viewer-helper.js');
const viewerFragmentFile = path.join(outDir, 'note-viewer-snippet.html');
const MAIN_MARKER = '/* joplin-image-viewer v1 */';
const VIEWER_MARKER = 'joplin-image-viewer v1: open the note';

const mainFile = path.join(sourceRoot, 'main-html.bundle.js');
const viewerFile = path.join(sourceRoot, 'gui/note-viewer/index.html');
let main = fs.readFileSync(mainFile, 'utf8');
let viewer = fs.readFileSync(viewerFile, 'utf8');

if (main.includes(MAIN_MARKER)) {
  console.log('main-html already patched');
} else {
  function replaceOnce(name, oldText, newText) {
    const count = main.split(oldText).length - 1;
    if (count !== 1) throw new Error(`${name}: expected 1 match, got ${count}`);
    main = main.replace(oldText, newText);
  }

  // 1) Expose only the minimal read/update services the viewer needs.
  replaceOnce(
    'initRedux store global',
    '(0,ldt.setStore)(this.store_),this.store_.dispatch({type:"PROFILE_CONFIG_SET"',
    '(0,ldt.setStore)(this.store_),window.__joplinImageViewerStore=this.store_,this.store_.dispatch({type:"PROFILE_CONFIG_SET"'
  );

  // 1b) Expose the resource/settings services from the App subclass module.
  replaceOnce(
    'app services global',
    'Co.default.value("env")==="dev"&&n("app/add debug variables",()=>{window.joplin={',
    'window.__joplinImageViewerServices={Resource:JVl.default,Setting:Co.default},Co.default.value("env")==="dev"&&n("app/add debug variables",()=>{window.joplin={'
  );

  // 2) Attach the viewer's capture-phase double-click handler to the TinyMCE document.
  replaceOnce(
    'TinyMCE init',
    'De.on("init",()=>{d(!0);joplinBindDoc();joplinEnsureTrailingParagraph();joplinNormalizeHiddenEnd();joplinUpdateOldLine()});',
    'De.on("init",()=>{d(!0);joplinBindDoc();joplinEnsureTrailingParagraph();joplinNormalizeHiddenEnd();joplinUpdateOldLine();window.__joplinImageViewerAttachTinyMCE&&window.__joplinImageViewerAttachTinyMCE(De)});'
  );

  // 3) Expose the CodeMirror 6 control so Markdown viewer/editor images can be deleted.
  replaceOnce(
    'CodeMirror 6 control',
    'u.select(d,d),i(u),()=>{u.remove()}',
    'u.select(d,d),i(u),window.__joplinImageViewerCm=u,()=>{u.remove()}'
  );

  // 4) Append the viewer helper at the end of the renderer bundle.
  const helper = fs.readFileSync(helperFile, 'utf8');
  main = main.replace(/\s*$/, '\n') + helper + '\n';
  fs.writeFileSync(mainFile, main);
  console.log('patched main-html.bundle.js');
}

if (viewer.includes(VIEWER_MARKER)) {
  console.log('note-viewer already patched');
} else {
  const fragment = fs.readFileSync(viewerFragmentFile, 'utf8');
  const closeIndex = viewer.lastIndexOf('</body>');
  if (closeIndex < 0) throw new Error('note-viewer </body> not found');
  viewer = viewer.slice(0, closeIndex) + fragment + viewer.slice(closeIndex);
  fs.writeFileSync(viewerFile, viewer);
  console.log('patched gui/note-viewer/index.html');
}
