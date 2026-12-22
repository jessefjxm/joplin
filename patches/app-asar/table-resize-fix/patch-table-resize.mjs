// Disable TinyMCE's hidden 7px table column/row resize bars in Joplin's Rich Text editor.
// Clicking near a table border otherwise triggers TinyMCE's TableResize handler, which
// converts the table to `width: 100%` + percentage column widths (and can re-wrap rows,
// changing the table height) even without dragging. Also remove `table` from
// object_resizing so border clicks don't start object resize handling.
//
// Idempotent. Target: work/app-3.7.27-trailing-src/main-html.bundle.js (shared tree).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const file = path.join(root, 'work/app-3.7.27-trailing-src/main-html.bundle.js');
const outDir = path.join(root, 'work/table-resize-fix');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

const anchor = 'plugins:"link joplinLists searchreplace codesample table"';
const injected = 'table_resize_bars:!1,object_resizing:"img,figure.image,video,iframe"';
const marker = 'table_resize_bars:!1,object_resizing:"img,figure.image,video,iframe"';

let text = fs.readFileSync(file, 'utf8');
if (text.includes(marker)) {
  console.log('table-resize patch already applied');
} else {
  const count = text.split(anchor).length - 1;
  if (count !== 1) throw new Error(`expected exactly one TinyMCE init anchor, found ${count}`);
  const backup = path.join(backupDir, 'main-html.bundle.before-table-resize.js');
  if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
  text = text.replace(anchor, anchor + ',' + injected);
  fs.writeFileSync(file, text, 'utf8');
  console.log('patched TinyMCE init: table_resize_bars=false, object_resizing=img,figure.image,video,iframe');
}
const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
console.log('bundle sha256:', sha, 'bytes:', fs.statSync(file).size);
