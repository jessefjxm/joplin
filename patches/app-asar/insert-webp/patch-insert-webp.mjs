// PC (Joplin desktop 3.7.27) local mod: convert freshly inserted JPEG/PNG
// resources to lossy WebP q85 inside shim.createResourceFromPath(), before
// Resource.save() and therefore before sync can upload the original.
//
// Input: a tree extracted from the installed app.asar (main-html.bundle.js).
// Acceptance rule mirrors the PC AutoCompress watcher: only JPEG/PNG
// (non-animated), no resizing, alpha kept by the canvas, accept only when the
// WebP is at least 5% smaller. Any failure leaves the original untouched.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const outDir = path.resolve('D:/工作综合区/joplin-migration/work/pc-webp-v1');
const srcDir = process.env.PC_WEBP_SRC || path.join(outDir, 'src');
const bundlePath = path.join(srcDir, 'main-html.bundle.js');
let bundle = fs.readFileSync(bundlePath, 'utf8');
const marker = '/* joplin-insert-webp v1 */';
const applied = [];

function replaceOnce(name, oldText, newText) {
  const count = bundle.split(oldText).length - 1;
  if (count !== 1) throw new Error(`Replacement "${name}" matched ${count} times (expected 1)`);
  bundle = bundle.replace(oldText, newText);
  applied.push(name);
}

if (!bundle.includes(marker)) {
  const anchor = 'si.default.createResourceFromPath=async function(u,d=null,p=null){';
  if (bundle.split(anchor).length - 1 !== 1) throw new Error('createResourceFromPath anchor not found exactly once');

  const helper = marker + `
si.default.joplinConvertInsertedImageToWebp_=async function(filePath,resource){
  let joplinWebpFs=Qe("fs");
  try{
    if(!resource||!["image/jpeg","image/jpg","image/png"].includes(resource.mime))return null;
    let joplinWebpBuf=await joplinWebpFs.promises.readFile(filePath);
    let joplinWebpJpeg=joplinWebpBuf.length>3&&joplinWebpBuf[0]===255&&joplinWebpBuf[1]===216&&joplinWebpBuf[2]===255;
    let joplinWebpPng=joplinWebpBuf.length>8&&joplinWebpBuf[0]===137&&joplinWebpBuf[1]===80&&joplinWebpBuf[2]===78&&joplinWebpBuf[3]===71&&joplinWebpBuf[4]===13&&joplinWebpBuf[5]===10&&joplinWebpBuf[6]===26&&joplinWebpBuf[7]===10;
    if(!joplinWebpJpeg&&!joplinWebpPng)return null;
    if(joplinWebpPng){
      let joplinWebpIdat=joplinWebpBuf.indexOf(Buffer.from("IDAT"));
      if(joplinWebpIdat<0)return null;
      let joplinWebpActl=joplinWebpBuf.indexOf(Buffer.from("acTL"));
      if(joplinWebpActl>=0&&joplinWebpActl<joplinWebpIdat){console.log("[joplin-insert-webp] skipped animated PNG "+filePath);return null;}
    }
    let joplinWebpOrigSize=joplinWebpBuf.length;
    joplinWebpBuf=null;
    let joplinWebpImg=new Image();
    joplinWebpImg.src=VMs.pathToFileURL(filePath).href;
    await new Promise((resolve,reject)=>{
      joplinWebpImg.onload=()=>resolve();
      joplinWebpImg.onerror=()=>reject(new Error("Image failed to load"));
      joplinWebpImg.onabort=()=>reject(new Error("Image load aborted"));
    });
    if(!joplinWebpImg.complete||joplinWebpImg.naturalWidth===0||joplinWebpImg.naturalHeight===0)return null;
    let joplinWebpW=joplinWebpImg.naturalWidth,joplinWebpH=joplinWebpImg.naturalHeight;
    if(joplinWebpW*joplinWebpH>100000000)return null;
    let joplinWebpCanvas=new OffscreenCanvas(joplinWebpW,joplinWebpH);
    joplinWebpCanvas.getContext("2d").drawImage(joplinWebpImg,0,0,joplinWebpW,joplinWebpH);
    let joplinWebpBlob=await joplinWebpCanvas.convertToBlob({type:"image/webp",quality:0.85});
    if(!joplinWebpBlob||!joplinWebpBlob.size)return null;
    if(joplinWebpBlob.size>=joplinWebpOrigSize*0.95){
      console.log("[joplin-insert-webp] skipped not-smaller-enough orig="+joplinWebpOrigSize+" new="+joplinWebpBlob.size+" "+filePath);
      return null;
    }
    let joplinWebpNext=Object.assign({},resource,{mime:"image/webp",file_extension:"webp"});
    if(resource.title){let joplinWebpStem=resource.title.replace(/\\.[^./\\\\]+$/,"");joplinWebpNext.title=(joplinWebpStem||resource.id)+".webp";}
    let joplinWebpOut=s5.default.fullPath(joplinWebpNext);
    if(joplinWebpOut===filePath)return null;
    let joplinWebpBytes=Buffer.from(await joplinWebpBlob.arrayBuffer());
    await joplinWebpFs.promises.writeFile(joplinWebpOut,joplinWebpBytes);
    resource.mime="image/webp";
    resource.file_extension="webp";
    if(joplinWebpNext.title)resource.title=joplinWebpNext.title;
    try{await joplinWebpFs.promises.unlink(filePath);}catch(joplinWebpUnlinkErr){console.warn("[joplin-insert-webp] original not removed: "+filePath,joplinWebpUnlinkErr);}
    console.log("[joplin-insert-webp] converted "+joplinWebpOrigSize+" -> "+joplinWebpBlob.size+" bytes ("+joplinWebpW+"x"+joplinWebpH+") "+joplinWebpOut);
    return joplinWebpOut;
  }catch(joplinWebpErr){
    console.warn("[joplin-insert-webp] skipped after error; keeping original "+filePath,joplinWebpErr);
    return null;
  }
};
`;
  replaceOnce('helper-before-createResourceFromPath', anchor, helper + anchor);

  const oldHook = 'else await vC.default.copy(u,y,{overwrite:!0});if("title"in d&&(m.title=d.title),!await si.default.fsDriver().waitTillExists(y))';
  const newHook = 'else await vC.default.copy(u,y,{overwrite:!0});let joplinWebpResult=await si.default.joplinConvertInsertedImageToWebp_(y,m);if(joplinWebpResult)y=joplinWebpResult;if("title"in d&&(m.title=d.title),!await si.default.fsDriver().waitTillExists(y))';
  replaceOnce('hook-after-image-written', oldHook, newHook);

  const backupDir = path.join(outDir, 'backup');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupBundle = path.join(backupDir, 'main-html.bundle.js.before-insert-webp');
  if (!fs.existsSync(backupBundle)) fs.writeFileSync(backupBundle, fs.readFileSync(bundlePath));
  fs.writeFileSync(bundlePath, bundle, 'utf8');
  console.log('patched', bundlePath, 'bytes', Buffer.byteLength(bundle));
} else {
  console.log('already patched:', bundlePath);
}

const report = {
  patchedAt: new Date().toISOString(),
  srcDir,
  bundlePath,
  applied,
  marker,
  bundleSha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  bundleBytes: Buffer.byteLength(bundle),
};
fs.writeFileSync(path.join(outDir, 'patch-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log('applied:', applied.join(', ') || '(none)');
