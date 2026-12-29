// Fix image copying to the system clipboard:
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
// Marker: joplin-copy-image-clipboard v1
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
const marker = '/* joplin-copy-image-clipboard v1 */';
if (s.includes(marker)) {
  console.log('already patched');
  process.exit(0);
}
const backupFile = path.join(backupDir, 'main-html.bundle.before-copy-image.js');
if (!fs.existsSync(backupFile)) fs.copyFileSync(file, backupFile);

function replaceOnce(name, oldText, newText) {
  const count = s.split(oldText).length - 1;
  if (count !== 1) throw new Error(`${name}: expected 1 match, got ${count}`);
  s = s.replace(oldText, newText);
}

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

// 6) Helpers appended at the end of the renderer bundle.
const helper = `
/* joplin-copy-image-clipboard v1 */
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
	window.__joplinImageFromHtml=async function(html){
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
			return await joplinImageFileToNativeImage(filePath);
		}catch(e){ return null; }
	};
	window.__joplinHtmlHasJoplinResource=function(html){
		return !!(html && /\\/resources\\/[0-9a-f]{32}(?:\\.[a-z0-9]+)?(?:[?"'\\s)<>]|$)/i.test(html));
	};
})();
`;
s += helper;

fs.writeFileSync(file, s, 'utf8');
const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
console.log('patched', file, 'sha256', sha, 'bytes', fs.statSync(file).size);
