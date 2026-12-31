// Fix image copying to the system clipboard:
//  v1 (2026-12-29):
//  - Right-click "Copy image" used nativeImage.createFromPath, which returns
//    an empty image for WebP (most Joplin resources), so the clipboard never
//    received an image. Fall back to creating a PNG NativeImage through the
//    renderer canvas (createImageBitmap + canvas).
//  - Ctrl+C / Cut only wrote text/html + text/plain; other apps could not
//    paste an image. Add the image/png representation when the copied HTML
//    contains exactly one local image, while keeping HTML/text so Joplin's
//    own paste can reuse the existing resource (see shouldPasteResources).
//  - Make shouldPasteResources prefer HTML when it already references a
//    Joplin resource, so internal paste does not duplicate the resource.
//  v2 (2026-12-31):
//  - Copying a selection that is just one Joplin image (no text/link/table)
//    now writes ONLY image/png, exactly like right-click "Copy image". Apps
//    that preferred the clipboard's text/html formats over the image (so
//    Ctrl+C looked "not recognized") now paste the image. The source
//    resource id/path is remembered in the renderer; pasting that same
//    image back into Joplin reuses the original resource reference instead
//    of creating a duplicate.
// Marker: joplin-copy-image-clipboard v2
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const outDir = path.join(root, 'work/copy-image-clipboard-20261229');
const sourceRoot = process.env.COPY_IMG_SRC || path.join(outDir, 'src');
const file = path.join(sourceRoot, 'main-html.bundle.js');
const backupDir = path.join(outDir, 'backup');
fs.mkdirSync(backupDir, { recursive: true });

let s = fs.readFileSync(file, 'utf8');
const v1Marker = '/* joplin-copy-image-clipboard v1 */';
const v2Marker = '/* joplin-copy-image-clipboard v2 */';
if (s.includes(v2Marker)) {
  console.log('already patched (v2)');
  process.exit(0);
}
const backupFile = path.join(backupDir, 'main-html.bundle.before-copy-image.js');
if (!fs.existsSync(backupFile)) fs.copyFileSync(file, backupFile);

function replaceOnce(name, oldText, newText) {
  const count = s.split(oldText).length - 1;
  if (count !== 1) throw new Error(`${name}: expected 1 match, got ${count}`);
  s = s.replace(oldText, newText);
}

// ---- v1 transforms (only when starting from the unpatched upstream bundle) ----
if (!s.includes(v1Marker)) {
  // 1) Async copyHtmlToClipboard: add image/png when exactly one local image is copied.
  replaceOnce(
    'copyHtmlToClipboard',
    'function zjl(e){Rjl.clipboard.write($Ai(e))}o(zjl,"copyHtmlToClipboard")',
    'async function zjl(e){let t=$Ai(e),i=null;try{i=await window.__joplinImageFromHtml(t.html)}catch(n){}i&&!i.isEmpty()?Rjl.clipboard.write(Object.assign({},t,{image:i})):Rjl.clipboard.write(t)}o(zjl,"copyHtmlToClipboard")'
  );

  // 2) Await the async clipboard write in TinyMCE copy/cut.
  replaceOnce(
    'onCopy',
    'async function et(at){let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt)),at.preventDefault())}o(et,"onCopy");',
    'async function et(at){let Wt=a.selection.getContent();if(Wt){at.preventDefault();await (0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt))}}o(et,"onCopy");'
  );
  replaceOnce(
    'onCut',
    'async function pt(at){at.preventDefault();let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt)),a.insertContent(""),Y())}o(pt,"onCut");',
    'async function pt(at){at.preventDefault();let Wt=a.selection.getContent();if(Wt){await (0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt));a.insertContent(""),Y()}}o(pt,"onCut");'
  );

  // 3) Right-click Copy image: support WebP and other formats nativeImage cannot decode.
  replaceOnce(
    'copyImage menu action',
    'copyImage:{label:(0,Hm._)("Copy image"),onAction:o(async n=>{let{resourcePath:r}=await(0,yc.resourceInfo)(n),i=(0,K2.default)().createImageFromPath(r);kne.clipboard.writeImage(i)},"onAction")',
    'copyImage:{label:(0,Hm._)("Copy image"),onAction:o(async n=>{let{resourcePath:r}=await(0,yc.resourceInfo)(n);await window.__joplinCopyImageFileToClipboard(r)},"onAction")'
  );

  // 4) Internal paste: if HTML already references a Joplin resource, use HTML
  // instead of turning the extra image/png format into a duplicate resource.
  replaceOnce(
    'shouldPasteResources',
    'if(Kbe.debug("Input data:",r),e)return Kbe.info("Not pasting resources only because the clipboard contains plain text"),!1;',
    'if(Kbe.debug("Input data:",r),window.__joplinHtmlHasJoplinResource&&window.__joplinHtmlHasJoplinResource(t))return Kbe.info("Not pasting resources because HTML already references a Joplin resource"),!1;if(e)return Kbe.info("Not pasting resources only because the clipboard contains plain text"),!1;'
  );

  // 5) Do not materialise a new resource when the clipboard is Joplin's own
  // image copy (HTML still references the original resource). Without this the
  // added image/png format would create an orphan duplicate on every paste.
  replaceOnce(
    'getResourcesFromPasteEvent',
    'async function U6l(e){let t=[],n=KMe.clipboard.availableFormats();',
    'async function U6l(e){if(window.__joplinHtmlHasJoplinResource&&window.__joplinHtmlHasJoplinResource(KMe.clipboard.readHTML()))return[];let t=[],n=KMe.clipboard.availableFormats();'
  );
}

// ---- v1 -> v2 transforms ----
// 6) copyHtmlToClipboard: a image-only selection writes image/png only; a
// selection mixing an image with text/links keeps the v1 html+text+image copy.
replaceOnce(
  'copyHtmlToClipboard v2',
  'async function zjl(e){let t=$Ai(e),i=null;try{i=await window.__joplinImageFromHtml(t.html)}catch(n){}i&&!i.isEmpty()?Rjl.clipboard.write(Object.assign({},t,{image:i})):Rjl.clipboard.write(t)}o(zjl,"copyHtmlToClipboard")',
  'async function zjl(e){let t=$Ai(e),i=null,j=null;try{j=await window.__joplinPrepareImageCopy(t.html)}catch(n){}i=j&&j.image;i&&!i.isEmpty()?j.imageOnly?(window.__joplinLastImageCopy={resourceId:j.resourceId,path:j.path,dataUrl:i.toDataURL()},Rjl.clipboard.writeImage(i)):Rjl.clipboard.write(Object.assign({},t,{image:i})):Rjl.clipboard.write(t)}o(zjl,"copyHtmlToClipboard")'
);

// 7) Paste: when the clipboard holds only the Joplin image we just copied,
// reuse the original resource id instead of creating a duplicate resource.
replaceOnce(
  'getResourcesFromPasteEvent v2',
  'async function U6l(e){if(window.__joplinHtmlHasJoplinResource&&window.__joplinHtmlHasJoplinResource(KMe.clipboard.readHTML()))return[];let t=[],n=KMe.clipboard.availableFormats();',
  'async function U6l(e){if(window.__joplinHtmlHasJoplinResource&&window.__joplinHtmlHasJoplinResource(KMe.clipboard.readHTML()))return[];if(window.__joplinClipboardReusesLastImage){let jid=window.__joplinClipboardReusesLastImage();if(jid){e&&e.preventDefault();return["![](:/"+jid+")"]}}let t=[],n=KMe.clipboard.availableFormats();'
);

// 8) Helpers appended at the end of the renderer bundle.
const helper = `
/* joplin-copy-image-clipboard v2 */
(function(){
	function joplinReq(name){
		try{ if(window.require) return window.require(name); }catch(e){}
		try{ return require(name); }catch(e){}
		return null;
	}
	async function joplinImageFileToNativeImage(filePath){
		const electron=joplinReq('electron');
		if(!electron) return null;
		let image=electron.nativeImage.createFromPath(filePath);
		if(image && !image.isEmpty()) return image;
		const fs=joplinReq('fs');
		if(!fs) return null;
		const bytes=fs.readFileSync(filePath);
		const lower=String(filePath).toLowerCase();
		const mime=lower.endsWith('.webp')?'image/webp':lower.endsWith('.png')?'image/png':(lower.endsWith('.jpg')||lower.endsWith('.jpeg'))?'image/jpeg':(lower.endsWith('.gif')?'image/gif':'application/octet-stream');
		const bitmap=await createImageBitmap(new Blob([bytes],{type:mime}));
		const canvas=document.createElement('canvas');
		canvas.width=bitmap.width;
		canvas.height=bitmap.height;
		canvas.getContext('2d').drawImage(bitmap,0,0);
		const out=electron.nativeImage.createFromDataURL(canvas.toDataURL('image/png'));
		return out && !out.isEmpty()?out:null;
	}
	window.__joplinImageFileToNativeImage=joplinImageFileToNativeImage;
	window.__joplinCopyImageFileToClipboard=async function(filePath){
		const electron=joplinReq('electron');
		const image=await joplinImageFileToNativeImage(filePath);
		if(electron && image){ electron.clipboard.writeImage(image); return true; }
		return false;
	};
	window.__joplinPrepareImageCopy=async function(html){
		try{
			const container=document.createElement('div');
			container.innerHTML=html;
			const images=container.querySelectorAll('img');
			if(images.length!==1) return null;
			const src=images[0].getAttribute('src')||'';
			if(!/^file:/i.test(src)) return null;
			const urlModule=joplinReq('url');
			const url=new URL(src);
			url.search='';
			url.hash='';
			let filePath='';
			try{ filePath=urlModule.fileURLToPath(url); }catch(e){
				filePath=decodeURIComponent(url.pathname);
				if(/^\\/[A-Za-z]:\\//.test(filePath)) filePath=filePath.slice(1);
			}
			const image=await joplinImageFileToNativeImage(filePath);
			if(!image) return null;
			const normalized=String(filePath).replace(/\\\\/g,'/');
			const m=normalized.match(/\\/resources\\/([0-9a-f]{32})\\.[a-z0-9]+$/i) || String(src).match(/\\/resources\\/([0-9a-f]{32})\\.[a-z0-9]+/i);
			const text=(container.textContent||'').split(String.fromCharCode(8203)).join('').replace(/\\u00a0/g,' ').trim();
			const imageOnly=!text && !container.querySelector('a,table,ul,ol,li,pre,blockquote');
			return {image:image, resourceId:m?m[1]:null, path:filePath, imageOnly:imageOnly};
		}catch(e){ return null; }
	};
	window.__joplinImageFromHtml=async function(html){
		const r=await window.__joplinPrepareImageCopy(html);
		return r?r.image:null;
	};
	window.__joplinHtmlHasJoplinResource=function(html){
		return !!(html && /\\/resources\\/[0-9a-f]{32}(?:\\.[a-z0-9]+)?(?:[?"'\\s)<>]|$)/i.test(html));
	};
	window.__joplinClipboardReusesLastImage=function(){
		try{
			const last=window.__joplinLastImageCopy;
			if(!last || !last.resourceId || !last.path) return null;
			const electron=joplinReq('electron');
			const fs=joplinReq('fs');
			if(!electron || !fs || !fs.existsSync(last.path)) return null;
			const formats=electron.clipboard.availableFormats()||[];
			if(!formats.length) return null;
			for(let i=0;i<formats.length;i++){ if(String(formats[i]).toLowerCase().indexOf('image/')!==0) return null; }
			const img=electron.clipboard.readImage();
			if(!img || img.isEmpty() || img.toDataURL()!==last.dataUrl) return null;
			return last.resourceId;
		}catch(e){ return null; }
	};
})();
`;

if (s.includes(v1Marker)) {
  const start = s.indexOf(v1Marker);
  const endMarker = '\n})();';
  const end = s.indexOf(endMarker, start);
  if (end < 0) throw new Error('v1 helper end not found');
  s = s.slice(0, start) + helper.slice(1) + s.slice(end + endMarker.length);
} else {
  s += helper;
}

fs.writeFileSync(file, s, 'utf8');
const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
console.log('patched', file, 'sha256', sha, 'bytes', fs.statSync(file).size);
