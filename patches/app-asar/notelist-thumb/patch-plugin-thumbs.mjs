// Patch the async Note list Preview plugin:
//  - fix thumbnail cache loading on Node 24 (Dirent.parentPath instead of Dirent.path)
//  - only resolve/queue the first image resource of a note; return pending placeholder state
//  - generate thumbnails with createImageBitmap (low memory) + fallback to Image
//  - notify the main window through a runtime Joplin command after a batch of thumbnails
//  - reserve the thumbnail box + 3-line body height so the card height never changes
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/notelistpreview-dynamic-async');
const outDir = path.join(root, 'work/notelistpreview-thumbfix-v2');
let s = fs.readFileSync(path.join(srcDir, 'index.js'), 'utf8');

const applied = [];
function replaceOnce(name, oldText, newText) {
  const count = s.split(oldText).length - 1;
  if (count !== 1) throw new Error(`[${name}] matched ${count} times (expected 1)`);
  s = s.replace(oldText, newText);
  applied.push(name);
}
function replaceAll(name, oldText, newText, expected) {
  const count = s.split(oldText).length - 1;
  if (count !== expected) throw new Error(`[${name}] matched ${count} times (expected ${expected})`);
  s = s.split(oldText).join(newText);
  applied.push(name);
}

// 1) await cache loading during onStart
replaceOnce('onStart-await-cache',
  'this.loadThumbnailCache(),yield this.genItemTemplate()',
  'yield this.loadThumbnailCache(),yield this.genItemTemplate()');

// 2) cache loader: Node 24 removed Dirent.path (use parentPath)
replaceOnce('loadThumbnailCache',
  'try{r=yield m.readdirSync(this.thumbnailCacheDir,{recursive:!0,withFileTypes:!0})}catch(e){this.log.error(e.message)}for(const e of r)if(e.isFile()&&".cache"!=l.extname(e.name)){const r=l.join(e.path,e.name),n=e.name.split(".")[0];let s=null;try{s=JSON.parse(m.readFileSync(r+".cache")),s.path=r,this.thumbnailCache[n]=s,t++}catch(t){this.log.error("Func: loadThumbnailCache "+e.name),this.log.error(t.message)}}',
  'try{r=yield m.readdirSync(this.thumbnailCacheDir,{recursive:!0,withFileTypes:!0})}catch(e){this.log.error(e.message)}if(!r)return;for(const e of r)if(e.isFile()&&".cache"!=l.extname(e.name)){const d=e.parentPath||e.path;if(!d)continue;const r=l.join(d,e.name),n=e.name.split(".")[0];let s=null;try{s=JSON.parse(m.readFileSync(r+".cache")),s.path=r,this.thumbnailCache[n]=s,t++}catch(t){this.log.error("Func: loadThumbnailCache "+e.name),this.log.error(t.message)}}');

// 3) getResourcePreview: resolve only the first usable image resource and report pending state.
replaceOnce('getResourcePreview',
  'getResourcePreview(e,t){return n(this,void 0,void 0,(function*(){this.log.verbose("Func: getResourcePreview"+e);const r=yield this.getResourceOrder(t),n=yield s.default.data.get(["notes",e,"resources"],{fields:"id, title, mime, filename, updated_time"});if(0==r.length)return"";for(const t of r)for(const r of n.items){if(t!=r.id)continue;this.log.verbose("Use resource "+r.id+" for note "+e);let n=yield this.getThumbnailFromCache(r);if(""!=n)return n;if(r.mime.includes("image/"))this.queueThumbnail(r)}return""}))}',
  'getResourcePreview(e,t){return n(this,void 0,void 0,(function*(){this.log.verbose("Func: getResourcePreview"+e);const r=yield this.getResourceOrder(t),n=yield s.default.data.get(["notes",e,"resources"],{fields:"id, title, mime, filename, updated_time"});if(0==r.length)return{path:"",pending:!1};this._thumbFailed=this._thumbFailed||{};let hasImage=!1,nextRetry=null;for(const t of r){let q=null;for(const it of n.items)if(it.id==t){q=it;break}if(!q||!q.mime||!q.mime.includes("image/"))continue;hasImage=!0;this.log.verbose("Use resource "+q.id+" for note "+e);const c=yield this.getThumbnailFromCache(q);if(""!=c)return{path:c,pending:!1};const fk=q.id+"|"+q.updated_time,ff=this._thumbFailed[fk];if(ff&&ff.count>=3)continue;if(ff&&Date.now()-ff.at<ff.cooldown){const w=ff.cooldown-(Date.now()-ff.at);nextRetry=nextRetry===null?w:Math.min(nextRetry,w);continue}this.queueThumbnail(q);return{path:"",pending:!0}}if(nextRetry!==null)this.scheduleThumbRefresh(nextRetry);return{path:"",pending:hasImage}}))}');

// 4) drain queue: refresh the rendered list after generation; exponential retry on failures.
replaceOnce('drainThumbnails',
  'async drainThumbnails(){if(this._thumbRunning)return;this._thumbRunning=!0;try{for(;this._thumbQueue&&this._thumbQueue.length;){const e=this._thumbQueue.shift();if(!e)continue;const t=e.r.id+"|"+e.r.updated_time;delete this._thumbQueued[t];if(Date.now()-e.t>10000)continue;try{const t=await this.genResourcePreviewImage(e.r);t&&await this.storeThumbnailInCache(e.r,t)}catch(e){this.log.error("thumbnail queue",String(e&&e.message||e))}await new Promise(e=>setTimeout(e,60))}}finally{this._thumbRunning=!1,this._thumbQueue&&this._thumbQueue.length&&this.drainThumbnails()}}',
  'async drainThumbnails(){if(this._thumbRunning)return;this._thumbRunning=!0;try{for(;this._thumbQueue&&this._thumbQueue.length;){const e=this._thumbQueue.shift();if(!e)continue;const t=e.r.id+"|"+e.r.updated_time;delete this._thumbQueued[t];if(Date.now()-e.t>10000)continue;try{const p=await this.genResourcePreviewImage(e.r);if(p){await this.storeThumbnailInCache(e.r,p);if(this._thumbFailed)delete this._thumbFailed[t];this.scheduleThumbRefresh(0)}else this.markThumbFailure(e.r)}catch(x){this.log.error("thumbnail queue",String(x&&x.message||x));this.markThumbFailure(e.r)}await new Promise(e=>setTimeout(e,80))}}finally{this._thumbRunning=!1,this._thumbQueue&&this._thumbQueue.length&&this.drainThumbnails()}}scheduleThumbRefresh(e){if(this._thumbRefreshTimer)return;const d=Math.max(250,e);this._thumbRefreshTimer=setTimeout(()=>{this._thumbRefreshTimer=null;try{s.default.commands.execute("notelistPreviewRefreshThumbnails").catch(()=>{})}catch(x){}},d)}markThumbFailure(e){this._thumbFailed=this._thumbFailed||{};const t=e.id+"|"+e.updated_time,f=this._thumbFailed[t]||{count:0};f.count++,f.at=Date.now(),f.cooldown=Math.min(60000,3000*Math.pow(2,f.count-1)),this._thumbFailed[t]=f;this._retryTimers=this._retryTimers||{};if(!this._retryTimers[t])this._retryTimers[t]=setTimeout(()=>{delete this._retryTimers[t];this.scheduleThumbRefresh(0)},f.cooldown)}');

// 5) thumbnail generation: createImageBitmap + Blob (no huge data URLs) and explicit cleanup.
const oldGenStart = 'async genResourcePreviewImage(e){this.log.verbose("Func: genResourcePreviewImage "+e.id);try{const f=await s.default.data.get(["resources",e.id,"file"]);const b=Buffer.isBuffer(f.body)?f.body:Buffer.from(f.body);const img=new Image();img.src="data:"+(e.mime||"image/jpeg")+";base64,"+b.toString("base64");await img.decode();const target=Math.max(1,Math.round(this.settings.thumbnailSize*2*(this.settings.joplinZoome/100)));const canvas=document.createElement("canvas");const ctx=canvas.getContext("2d");const w=img.naturalWidth||img.width;const h=img.naturalHeight||img.height;if(this.settings.thumbnailSquare){const sz=Math.min(w,h);canvas.width=target;canvas.height=target;ctx.fillStyle="#ffffff";ctx.fillRect(0,0,target,target);ctx.drawImage(img,(w-sz)/2,(h-sz)/2,sz,sz,0,0,target,target);}else{canvas.width=target;canvas.height=Math.max(1,Math.round(h*target/w));ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);}const out=canvas.toDataURL("image/jpeg",0.9);const p=(await this.getThumbnailPath(e.id))+".jpg";m.writeFileSync(p,Buffer.from(out.split(",")[1],"base64"));return p;}catch(t){this.log.error("Func: genResourcePreviewImage "+e.id);this.log.error(t&&t.message?t.message:String(t));return "";}}';
const newGen = 'async genResourcePreviewImage(e){this.log.verbose("Func: genResourcePreviewImage "+e.id);let bmp=null,img=null,url=null;try{const f=await s.default.data.get(["resources",e.id,"file"]);const b=Buffer.isBuffer(f.body)?f.body:Buffer.from(f.body);const type=f.contentType||e.mime||"image/webp";const target=Math.max(1,Math.round(this.settings.thumbnailSize*2*(this.settings.joplinZoome/100)));let w=0,h=0;if(typeof createImageBitmap==="function"){bmp=await createImageBitmap(new Blob([b],{type:type}));w=bmp.width,h=bmp.height}else{url=URL.createObjectURL(new Blob([b],{type:type}));img=new Image();img.src=url;await img.decode();w=img.naturalWidth||img.width,h=img.naturalHeight||img.height}const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d"),src=bmp||img;if(this.settings.thumbnailSquare){const sz=Math.min(w,h);canvas.width=target,canvas.height=target,ctx.fillStyle="#ffffff",ctx.fillRect(0,0,target,target),ctx.drawImage(src,(w-sz)/2,(h-sz)/2,sz,sz,0,0,target,target)}else{canvas.width=target,canvas.height=Math.max(1,Math.round(h*target/w)),ctx.fillStyle="#ffffff",ctx.fillRect(0,0,canvas.width,canvas.height),ctx.drawImage(src,0,0,canvas.width,canvas.height)}const out=canvas.toDataURL("image/jpeg",0.9);const p=(await this.getThumbnailPath(e.id))+".jpg";m.writeFileSync(p,Buffer.from(out.split(",")[1],"base64"));canvas.width=1,canvas.height=1;return p}catch(t){this.log.error("Func: genResourcePreviewImage "+e.id);this.log.error(t&&t.message?t.message:String(t));return""}finally{try{bmp&&bmp.close&&bmp.close(),img&&(img.src=""),url&&URL.revokeObjectURL(url)}catch(x){}}}';
replaceOnce('genResourcePreviewImage', oldGenStart, newGen);

// 6) onRenderNoteCall: consume {path,pending} and expose thumbnailPending to the template.
replaceOnce('onRenderNoteCall-resolve',
  'let c=null;n||"no"==this.settings.thumbnail||(c=yield this.getResourcePreview(e.note.id,e.note.body));',
  'let c=null,cq=!1;if(!(n||"no"==this.settings.thumbnail)){const tp=yield this.getResourcePreview(e.note.id,e.note.body);c=tp.path,cq=tp.pending}');
replaceOnce('onRenderNoteCall-return',
  'completed:r,thumbnail:c})}))}',
  'completed:r,thumbnail:c,thumbnailPending:cq})}))}');

// 7) templates: reserve a same-size placeholder box while the thumbnail is being generated.
replaceAll('template-placeholder',
  '{{/thumbnail}}',
  '{{/thumbnail}}{{#thumbnailPending}}<span class="thumbnail thumbnail-placeholder"></span>{{/thumbnailPending}}',
  2);

// 8) CSS: reserve 3-line body height and a fixed thumbnail box (no layout shift when the image arrives).
const oldCss = '> .content .body {\\n        display: flow-root;\\n      }\\n\\n      > .content .thumbnail {\\n        display: flex;\\n        max-width: ${this.settings.thumbnailSize}px;\\n        max-height: ${this.settings.thumbnailSize}px;\\n        ${s}\\n        ${o}\\n        border-radius: 5px;\\n      }\\n\\n      > .content .thumbnail {\\n        max-height: 4.4em;\\n        margin-top: 0px;\\n        margin-bottom: 0px;\\n      }';
const newCss = '> .content .body {\\n        display: flow-root;\\n        min-height: 4.5em;\\n      }\\n\\n      > .content .thumbnail {\\n        display: block;\\n        width: ${this.settings.thumbnailSize}px;\\n        height: 4.4em;\\n        max-width: ${this.settings.thumbnailSize}px;\\n        max-height: 4.4em;\\n        object-fit: cover;\\n        ${s}\\n        ${o}\\n        border-radius: 5px;\\n      }\\n\\n      > .content .thumbnail {\\n        margin-top: 0px;\\n        margin-bottom: 0px;\\n      }\\n\\n      > .content .thumbnail-placeholder {\\n        background: var(--joplin-background-color-hover3, rgba(0, 0, 0, 0.06));\\n      }';
replaceOnce('itemCss', oldCss, newCss);

// 9) cache thumbnails against user_updated_time (stable when local sync metadata is updated)
replaceOnce('resource-fields-user-updated',
  '{fields:"id, title, mime, filename, updated_time"}',
  '{fields:"id, title, mime, filename, updated_time, user_updated_time"}');
replaceOnce('cache-version-user-updated',
  'return t&&t.updated_time==e.updated_time?',
  'return t&&t.updated_time==(e.user_updated_time||e.updated_time)?');
replaceOnce('store-version-user-updated',
  'this.thumbnailCache[e.id]={path:t,updated_time:e.updated_time,lastAccess:Date.now(),accessCount:1}',
  'this.thumbnailCache[e.id]={path:t,updated_time:e.user_updated_time||e.updated_time,lastAccess:Date.now(),accessCount:1}');

// 10) keep checking for resources that arrive after the note update (sync creates note first, resources later);
//     never permanently give up on a failed thumbnail while the card is visible.
replaceOnce('preview-track-missing',
  'let hasImage=!1,nextRetry=null;for(const t of r){let q=null;for(const it of n.items)if(it.id==t){q=it;break}if(!q||!q.mime||!q.mime.includes("image/"))continue;hasImage=!0;',
  'let hasImage=!1,nextRetry=null,hasMissing=!1;const imgs=new Set();for(const m of String(t).matchAll(/!\\[[^\\]]*\\]\\(:\\/([\\da-z]{32})|<img\\b[^>]*?src=["\']?:\\/([\\da-z]{32})/gi))imgs.add(m[1]||m[2]);for(const t of r){let q=null;for(const it of n.items)if(it.id==t){q=it;break}if(!q){imgs.has(t)&&(hasMissing=!0);continue}if(!q.mime||!q.mime.includes("image/"))continue;hasImage=!0;');
replaceOnce('preview-no-permanent-skip',
  'if(ff&&ff.count>=3)continue;',
  '');
replaceOnce('preview-poll-missing',
  'if(nextRetry!==null)this.scheduleThumbRefresh(nextRetry);return{path:"",pending:hasImage}',
  'if(nextRetry!==null)this.scheduleThumbRefresh(nextRetry);else if(!hasImage&&hasMissing)this.scheduleThumbRefresh(1e4);return{path:"",pending:hasImage}');

// 11) an earlier refresh deadline must win over an existing long backoff timer
replaceOnce('refresh-deadline',
  'scheduleThumbRefresh(e){if(this._thumbRefreshTimer)return;const d=Math.max(250,e);this._thumbRefreshTimer=setTimeout(()=>{this._thumbRefreshTimer=null;try{s.default.commands.execute("notelistPreviewRefreshThumbnails").catch(()=>{})}catch(x){}},d)}',
  'scheduleThumbRefresh(e){const d=Math.max(250,e),a=Date.now()+d;if(this._thumbRefreshTimer&&this._thumbRefreshAt&&this._thumbRefreshAt<=a)return;this._thumbRefreshTimer&&(clearTimeout(this._thumbRefreshTimer),this._thumbRefreshTimer=null);this._thumbRefreshAt=a;this._thumbRefreshTimer=setTimeout(()=>{this._thumbRefreshTimer=null,this._thumbRefreshAt=0;try{s.default.commands.execute("notelistPreviewRefreshThumbnails").catch(()=>{})}catch(x){}},d)}');

// 12) cap failure backoff at 30s so late-downloaded image files show up promptly
replaceOnce('failure-cooldown-cap',
  'f.cooldown=Math.min(60000,3000*Math.pow(2,f.count-1))',
  'f.cooldown=Math.min(30000,3000*Math.pow(2,f.count-1))');

// 13) refresh after sync/resource changes (trailing debounce to coalesce bulk sync storms)
replaceOnce('register-workspace-events',
  'yield this.registerCommands()}))}',
  'yield this.registerCommands(),this.registerWorkspaceEvents()}))}registerWorkspaceEvents(){try{const w=s.default.workspace;if(!w)return;let t=null;const h=()=>{t&&clearTimeout(t),t=setTimeout(()=>{t=null,this.scheduleThumbRefresh(0)},1e3)};w.onResourceChange&&w.onResourceChange(h),w.onSyncComplete&&w.onSyncComplete(h)}catch(e){this.log.verbose("registerWorkspaceEvents "+String(e&&e.message||e))}}');

// write tree
fs.mkdirSync(path.join(outDir, 'locales'), { recursive: true });
for (const name of ['index.js.LICENSE.txt', 'manifest.json', 'webview.css']) {
  fs.copyFileSync(path.join(srcDir, name), path.join(outDir, name));
}
for (const name of fs.readdirSync(path.join(srcDir, 'locales'))) {
  fs.copyFileSync(path.join(srcDir, 'locales', name), path.join(outDir, 'locales', name));
}
fs.writeFileSync(path.join(outDir, 'index.js'), s);
const sha = crypto.createHash('sha256').update(s).digest('hex');
console.log(JSON.stringify({ outDir, sha256: sha, bytes: s.length, applied }, null, 2));
