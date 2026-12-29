import fs from 'node:fs';
import path from 'node:path';

const src = process.env.IMG_DATE_SRC || 'D:/工作综合区/joplin-migration/work/image-date-footer-20261229/src';
const bundlePath = path.join(src, 'main-html.bundle.js');
let s = fs.readFileSync(bundlePath, 'utf8');
const marker = '/* joplin-image-date-resources v1 */';
if (s.includes(marker)) {
  console.log('already patched');
  process.exit(0);
}
const old = ',h={};return p.replaceResourceInternalToExternalLinks?d=await LMc.default.replaceResourceInternalToExternalLinks(d,{useAbsolutePaths:!0}):h=p.resourceInfos,';
const neu = `,h=p.resourceInfos||{};return ${marker}p.replaceResourceInternalToExternalLinks?d=await LMc.default.replaceResourceInternalToExternalLinks(d,{useAbsolutePaths:!0}):h=p.resourceInfos||{},`;
const count = s.split(old).length - 1;
if (count !== 1) throw new Error(`Expected 1 match, got ${count}`);
s = s.replace(old, neu);
fs.writeFileSync(bundlePath, s, 'utf8');
console.log('patched', bundlePath);
