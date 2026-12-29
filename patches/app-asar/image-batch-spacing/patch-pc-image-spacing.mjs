// PC (Joplin 3.7.27) batch image insertion spacing.
// - Markdown editor: context-aware blank line before/after the inserted image
//   block, exactly one blank line between images.
// - Rich text (TinyMCE): `&nbsp;` paragraphs around and between images so there
//   is a real, clickable blank line between images.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const file = path.join(root, 'work/app-3.7.27-trailing-src/main-html.bundle.js');
const backupDir = path.join(root, 'work/mobile-ux-2026-12-23/backup');
fs.mkdirSync(backupDir, { recursive: true });

let text = fs.readFileSync(file, 'utf8');
const marker = 'joplinImageBatchSpacingV1';

if (text.includes(marker)) {
  console.log('image spacing patch already applied');
} else {
  const backup = path.join(backupDir, 'main-html.bundle.before-image-spacing.js');
  if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);

  const startNeedle = 'async function hIi(e,t=null,n=null){';
  const endNeedle = 'o(hIi,"commandAttachFileToBody");';
  const start = text.indexOf(startNeedle);
  const end = text.indexOf(endNeedle);
  if (start < 0 || end < 0 || end < start) throw new Error('commandAttachFileToBody anchors not found');
  if (text.indexOf(startNeedle, start + 1) >= 0) throw new Error('commandAttachFileToBody matched more than once');

  const replacement = [
    'async function hIi(e,t=null,n=null){',
    'var r;',
    'if(n=Object.assign({createFileURL:!1,position:0,markupLanguage:Rmn.MarkupLanguage.Markdown},n),!t&&(t=await(0,dIi.default)().showOpenDialog({properties:["openFile","createDirectory","multiSelections"]}),!t||!t.length))return null;',
    'let i=(0,pIi.getCollatorLocale)(),a=(0,pIi.getCollator)(i);',
    't=t.sort((l,c)=>a.compare(l,c));',
    'let s=(r=n.position)!==null&&r!==void 0?r:0;',
    'let joplinImageBatchSpacingV1=l=>/\\.(?:jpe?g|png|gif|webp|bmp|svg|heic|heif)$/i.test(l);',
    'let joplinAllImages=t.length>0&&!n.createFileURL&&t.every(joplinImageBatchSpacingV1);',
    'if(joplinAllImages){',
    'let joplinOpts=(prefix,suffix)=>({createFileURL:n.createFileURL,resizeLargeImages:Z$.default.value("imageResizing"),markupLanguage:n.markupLanguage,resourcePrefix:prefix,resourceSuffix:suffix});',
    'try{',
    'if(!e){',
    'let parts=[];',
    'for(let l=0;l<t.length;l++){',
    'J$.info(`Attaching ${t[l]}`);',
    'let d=await Dj.default.attachFileToNoteBody("",t[l],0,joplinOpts("",""));',
    'if(!d)return J$.info("File attachment was cancelled"),null;',
    'parts.push(d);',
    '}',
    'let sep=n.richTextImageSpacing?"\\n\\n&nbsp;\\n\\n":"\\n\\n";',
    'let out=parts.join(sep);',
    'return n.richTextImageSpacing?`&nbsp;\\n\\n${out}\\n\\n&nbsp;`:out;',
    '}',
    'let joplinBody=e,joplinPos=s;',
    'let joplinBefore=joplinBody.substring(0,joplinPos),joplinAfter=joplinBody.substring(joplinPos);',
    'let joplinPrefix=!joplinBefore?"":joplinBefore.endsWith("\\n\\n")?"":joplinBefore.endsWith("\\n")?"\\n":"\\n\\n";',
    'let joplinSuffix=!joplinAfter?"\\n\\n":joplinAfter.startsWith("\\n\\n")?"":joplinAfter.startsWith("\\n")?"\\n":"\\n\\n";',
    'for(let l=0;l<t.length;l++){',
    'let u=joplinBody.length;',
    'J$.info(`Attaching ${t[l]}`);',
    'let d=await Dj.default.attachFileToNoteBody(joplinBody,t[l],joplinPos,joplinOpts(l===0?joplinPrefix:"\\n\\n",l===t.length-1?joplinSuffix:""));',
    'if(!d)return J$.info("File attachment was cancelled"),null;',
    'joplinPos+=d.length-u;joplinBody=d;',
    '}',
    'return joplinBody;',
    '}catch(d){J$.error(d),(0,dIi.default)().showErrorMessageBox(d.message);return e}',
    '}',
    'let joplinAttachOne=async(l)=>{let c=t[l],u=e.length;try{J$.info(`Attaching ${c}`);let d=await Dj.default.attachFileToNoteBody(e,c,s,{createFileURL:n.createFileURL,resizeLargeImages:Z$.default.value("imageResizing"),markupLanguage:n.markupLanguage,resourcePrefix:l>0?" ":""});if(!d)return J$.info("File attachment was cancelled"),null;s+=d.length-u,e=d,J$.info("File was attached.")}catch(d){J$.error(d),(0,dIi.default)().showErrorMessageBox(d.message)}return e};',
    'for(let l=0;l<t.length;l++){let joplinResult=await joplinAttachOne(l);if(joplinResult===null)return null;e=joplinResult}',
    'return e}',
  ].join('');

  text = text.slice(0, start) + replacement + text.slice(end + endNeedle.length);

  const tinyNeedle = 'let D=(0,Ds.useCallback)(async(Y=null,ke=null)=>{let Se=await(0,rU.commandAttachFileToBody)("",Y,ke);';
  const tinyReplacement = 'let D=(0,Ds.useCallback)(async(Y=null,ke=null)=>{let Se=await(0,rU.commandAttachFileToBody)("",Y,Object.assign({},ke,{richTextImageSpacing:!0}));';
  const tinyCount = text.split(tinyNeedle).length - 1;
  if (tinyCount !== 1) throw new Error(`TinyMCE attach callback matched ${tinyCount} times`);
  text = text.replace(tinyNeedle, tinyReplacement);

  fs.writeFileSync(file, text, 'utf8');
  console.log('patched image spacing in', file);
}

const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
console.log('bundle sha256:', sha, 'bytes:', fs.statSync(file).size);
