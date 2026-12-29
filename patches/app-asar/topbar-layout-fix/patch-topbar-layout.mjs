// PC: stop the app layout from reserving the full window height underneath the
// 38px custom top bar. The layout root height is calculated from
// window.innerHeight in MainScreen.rowHeight(); clamp it to the area below the
// top bar so the layout cannot overflow #react-root and scroll 38px upward
// (which hides the top of the app under the fixed menu bar).
// Also switch the root/body scroll containers from overflow:hidden to
// overflow:clip so programmatic focus/scrollIntoView cannot scroll them.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/app-3.7.27-trailing-src');
const outDir = path.join(root, 'work/topbar-layout-fix-2026-12-23');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const bundle = path.join(srcDir, 'main-html.bundle.js');
let s = fs.readFileSync(bundle, 'utf8');
const marker = '/* joplin-layout-topbar-reserve v1 */';
if (!s.includes(marker)) {
  const oldRowHeight = 'rowHeight(){return this.props?this.props.style.height-(this.messageBoxVisible()?this.messageBoxHeight():0):0}';
  const newRowHeight = `${marker}rowHeight(){let joplinCustomTopbarHeight=38;return this.props?Math.min(this.props.style.height,window.innerHeight-joplinCustomTopbarHeight)-(this.messageBoxVisible()?this.messageBoxHeight():0):0}`;
  const count = s.split(oldRowHeight).length - 1;
  if (count !== 1) throw new Error(`rowHeight expected 1 occurrence, found ${count}`);
  const bundleBackup = path.join(backupDir, 'main-html.bundle.js.before-layout-topbar-reserve');
  if (!fs.existsSync(bundleBackup)) fs.copyFileSync(bundle, bundleBackup);
  s = s.replace(oldRowHeight, newRowHeight);
  fs.writeFileSync(bundle, s, 'utf8');
  console.log('patched main-html.bundle.js: rowHeight reserves 38px top bar');
} else {
  console.log('bundle already patched');
}

const cssTargets = [
  path.join(root, 'modern-card-ui-2026-12-21/desktop/userchrome.css'),
  'D:/Program/Joplin/JoplinProfile/userchrome.css',
];
const oldReactRoot = '#react-root {\n  height: 100vh !important;\n  padding-top: 38px !important;\n  box-sizing: border-box !important;\n  overflow: hidden !important;\n}';
const newReactRoot = '#react-root {\n  height: 100vh !important;\n  padding-top: 38px !important;\n  box-sizing: border-box !important;\n  overflow: clip !important;\n}';
const oldHtmlBody = 'html,\nbody {\n  height: 100% !important;\n  overflow: hidden !important;\n}';
const newHtmlBody = 'html,\nbody {\n  height: 100% !important;\n  overflow: clip !important;\n}';
for (const cssPath of cssTargets) {
  let css = fs.readFileSync(cssPath, 'utf8');
  let changed = false;
  if (css.includes(oldReactRoot)) {
    css = css.replace(oldReactRoot, newReactRoot);
    changed = true;
  } else if (css.includes('overflow: clip !important;')) {
    // Already patched by a previous run.
  } else if (css.includes('#react-root {') && css.includes('overflow: hidden !important;')) {
    // Apply more locally when whitespace/comments differ.
    const idx = css.indexOf('#react-root {', css.lastIndexOf('#joplin-custom-topbar'));
    if (idx >= 0) {
      const end = css.indexOf('}', idx);
      const block = css.slice(idx, end + 1);
      const replaced = block.replace(/overflow:\s*hidden\s*!important;/, 'overflow: clip !important;');
      if (replaced !== block) {
        css = css.slice(0, idx) + replaced + css.slice(end + 1);
        changed = true;
      }
    }
  }
  if (css.includes(oldHtmlBody)) {
    css = css.replace(oldHtmlBody, newHtmlBody);
    changed = true;
  } else if (css.includes('html,\nbody {') && !css.includes('overflow: clip')) {
    const idx = css.indexOf('html,\nbody {');
    const end = css.indexOf('}', idx);
    const block = css.slice(idx, end + 1);
    const replaced = block.replace(/overflow:\s*hidden\s*!important;/, 'overflow: clip !important;');
    if (replaced !== block) {
      css = css.slice(0, idx) + replaced + css.slice(end + 1);
      changed = true;
    }
  }
  if (changed) {
    const name = path.basename(cssPath);
    const backupPath = path.join(backupDir, (cssPath.includes('JoplinProfile') ? 'profile-' : 'source-') + name + '.before-layout-topbar-reserve');
    fs.writeFileSync(backupPath, fs.readFileSync(cssPath));
    fs.writeFileSync(cssPath, css, 'utf8');
    console.log('patched css:', cssPath);
  } else {
    console.log('css already patched or unchanged:', cssPath);
  }
}
