// Preserve inline span styles when the Rich Text (TinyMCE) editor saves a
// Markdown note through HtmlToMd/Turndown.
//
// Upstream Joplin 3.7.27's turndown "foregroundColor" rule only re-emits the
// CSS `color` property for <span style="..."> (when preserveColorStyles is
// on, which the save path always sets). Any other inline style - notably the
// font-weight:bold / font-family:ynote_face spans produced by the Youdao
// migration - is silently dropped on the next save.
//
// This local patch re-emits the span's complete style attribute instead.
// Marker: joplin-preserve-inline-styles v1
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/inline-style-preserve-20261230');
const sourceRoot = process.env.INLINE_STYLE_SRC || path.join(outDir, 'src');
const file = path.join(sourceRoot, 'main-html.bundle.js');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const marker = '/* joplin-preserve-inline-styles v1 */';
let s = fs.readFileSync(file, 'utf8');
if (s.includes(marker)) {
  console.log('already patched');
  process.exit(0);
}

const oldRule = 'yu.foregroundColor={filter:o(function(e,t){return t.preserveColorStyles&&e.nodeName==="SPAN"&&$3t(e,"color")},"filter"),replacement:o(function(e,t,n){return`<span style="color: ${J3t($3t(t,"color"))};">${e}</span>`},"replacement")};';
const newRule = `${marker}yu.foregroundColor={filter:o(function(e,t){return t.preserveColorStyles&&e.nodeName==="SPAN"&&!!((e.getAttribute("style")||"").trim())},"filter"),replacement:o(function(e,t,n){return\`<span style="\${J3t((t.getAttribute("style")||"").trim())}">\${e}</span>\`},"replacement")};`;

const count = s.split(oldRule).length - 1;
if (count !== 1) throw new Error(`foregroundColor rule: expected 1 match, got ${count}`);
const backupFile = path.join(backupDir, 'main-html.bundle.before-inline-style-preserve.js');
if (!fs.existsSync(backupFile)) fs.copyFileSync(file, backupFile);
s = s.replace(oldRule, newRule);
fs.writeFileSync(file, s, 'utf8');
console.log('patched: preserve full inline span styles');
