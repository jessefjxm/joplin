// Preserve empty Markdown list items when the Rich Text editor serializes HTML
// back to Markdown.
//
// Root cause: @joplin/turndown treats a blank node as disposable before running
// the listItem rule (`Rules.forNode`). An empty `<li></li>` (what Markdown `- `
// renders to) has no text, no void elements and no "meaningfulWhenBlank"
// descendants, so the whole `<ul>` / `<li>` is dropped. Adding LI to
// meaningfulWhenBlankElements lets the listItem rule run and emit `- `.
//
// Source tree: work/app-3.7.27-trailing-src (current installed app.asar).
// Idempotent. Backs up the original bundle on first run.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src/main-html.bundle.js');
const backupDir = path.join(root, 'work/journal-fix/backup');
fs.mkdirSync(backupDir, { recursive: true });

const oldNeedle = 'var bkr=["A","TABLE","THEAD","TBODY","TFOOT","TH","TD","IFRAME","SCRIPT","AUDIO","VIDEO","P"];';
const newNeedle = '/* joplin-empty-list-v1 */var bkr=["A","TABLE","THEAD","TBODY","TFOOT","TH","TD","IFRAME","SCRIPT","AUDIO","VIDEO","P","LI"];';

let text = fs.readFileSync(src, 'utf8');
if (text.includes(newNeedle)) {
  console.log('empty-list Turndown patch already applied');
} else {
  const count = text.split(oldNeedle).length - 1;
  if (count !== 1) throw new Error(`expected exactly one Turndown blank-array needle, found ${count}`);
  const original = path.join(backupDir, 'main-html.bundle.js.before-empty-list');
  if (!fs.existsSync(original)) fs.copyFileSync(src, original);
  text = text.replace(oldNeedle, newNeedle);
  fs.writeFileSync(src, text, 'utf8');
  console.log('patched: empty `<li>` is now meaningfulWhenBlank (preserves `- `)');
}
