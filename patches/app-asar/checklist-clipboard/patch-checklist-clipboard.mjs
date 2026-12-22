// Fix rich-text checklist copy/paste:
// 1) Strip TinyMCE partial-selection boundary artifacts from copied HTML
//    (empty wrapper <li> around a nested list; empty leading/trailing items).
//    Without this, copying from the end of the previous checked item produces
//    a literal "- [x]" checklist item on paste.
// 2) When pasting a list while the caret is at the end of / inside an empty
//    checklist item, insert the pasted items as siblings in the same list
//    instead of nesting the whole list one level deeper.
//
// Source tree: work/app-3.7.27-trailing-src (current installed app.asar tree).
// Idempotent. Backs up main-html.bundle.js on first run.
import fs from 'node:fs';
import path from 'node:path';

const root = 'D:/工作综合区/joplin-migration';
const src = path.join(root, 'work/app-3.7.27-trailing-src/main-html.bundle.js');
const backupDir = path.join(root, 'work/checklist-style/backup');
fs.mkdirSync(backupDir, { recursive: true });

const START = '/* >>> joplin-checklist-clipboard v1 >>> */';
const END = '/* <<< joplin-checklist-clipboard v1 <<< */';

const helpers = `${START}
function joplinChecklistHasContent(e){if(!e||e.nodeType!==1)return!1;if((e.textContent||"").replace(/\\u200B/g,"").trim())return!0;return!!e.querySelector("img,video,audio,iframe,object,embed,svg,canvas,table,pre,hr,input")}
function joplinCleanClipboardHtml(html){if(!html||!/<(?:ul|ol)[\\s>]/i.test(html))return html;let div=document.createElement("div");div.innerHTML=html;let walker=document.createTreeWalker(div,NodeFilter.SHOW_COMMENT),comments=[];while(walker.nextNode())comments.push(walker.currentNode);for(let c of comments)if(/^\\s*x-tinymce\\/html\\s*$/i.test(c.nodeValue||""))c.remove();let lists=[...div.querySelectorAll("ul,ol")];for(let list of lists){while(list.firstElementChild&&list.firstElementChild.nodeName==="LI"&&!joplinChecklistHasContent(list.firstElementChild)&&list.firstElementChild.querySelector("ul,ol"))list.firstElementChild.remove();while(list.firstElementChild&&list.firstElementChild.nodeName==="LI"&&!joplinChecklistHasContent(list.firstElementChild))list.firstElementChild.remove();while(list.lastElementChild&&list.lastElementChild.nodeName==="LI"&&!joplinChecklistHasContent(list.lastElementChild))list.lastElementChild.remove();if(!list.querySelector("li"))list.remove()}return div.innerHTML}
function joplinPasteListAtCurrentLevel(ed,html){if(!html||!/^\\s*<(?:ul|ol)[\\s>]/i.test(html))return!1;let doc=ed.getDoc(),tpl=doc.createElement("template");tpl.innerHTML=html;let nodes=[...tpl.content.childNodes].filter(n=>n.nodeType===1||(n.nodeType===3&&n.nodeValue.trim()));if(nodes.length!==1||nodes[0].nodeType!==1||!/^(?:UL|OL)$/i.test(nodes[0].nodeName))return!1;let list=nodes[0],rng=ed.selection.getRng();if(!rng||!rng.startContainer||!rng.collapsed)return!1;let startNode=rng.startContainer.nodeType===1?rng.startContainer:rng.startContainer.parentNode,li=startNode&&ed.dom.getParent(startNode,"li");if(!li)return!1;let parentList=li.parentNode;if(!parentList||!/^(?:UL|OL)$/i.test(parentList.nodeName))return!1;if(parentList.classList.contains("joplin-checklist")!==list.classList.contains("joplin-checklist"))return!1;let ownText=(li.textContent||"").replace(/\\u200B/g,"").trim();if(ownText){let probe=doc.createRange();probe.setStart(rng.endContainer,rng.endOffset);probe.setEnd(li,li.childNodes.length);let after=probe.cloneContents();let afterText=(after.textContent||"").replace(/\\u200B/g,"").trim();let afterMedia=!!after.querySelector&&!!after.querySelector("img,video,audio,iframe,object,embed,svg,canvas,table,pre,hr,input");if(afterText||afterMedia)return!1}let items=[...list.children].filter(n=>n.nodeName==="LI");if(!items.length)return!1;let isEmpty=!joplinChecklistHasContent(li);ed.undoManager.transact(()=>{let ref=isEmpty?li:li.nextSibling;for(let item of items)parentList.insertBefore(item,ref||null);if(isEmpty)li.remove();let last=items[items.length-1],target=null;let walk=e=>{for(let i=e.childNodes.length-1;i>=0;i--){let n=e.childNodes[i];if(n.nodeType===3){if(n.nodeValue){target=n;return!0}}else if(n.nodeType===1&&!/^(?:UL|OL)$/i.test(n.nodeName)){if(walk(n))return!0}}return!1};if(walk(last)&&target)ed.selection.setCursorLocation(target,target.nodeValue.length);else ed.selection.setCursorLocation(last,last.childNodes.length)});ed.nodeChanged();ed.fire("joplinChange");return!0}
${END}`;

let text = fs.readFileSync(src, 'utf8');
if (text.includes(START)) {
  console.log('checklist clipboard patch already applied');
} else {
  const original = path.join(backupDir, 'main-html.bundle.js.before-checklist-clipboard');
  if (!fs.existsSync(original)) fs.copyFileSync(src, original);

  if (!text.startsWith('"use strict";(()=>{')) {
    throw new Error('unexpected bundle preamble');
  }
  text = '"use strict";(()=>{' + helpers + text.slice('"use strict";(()=>{'.length);

  const copyOld = 'let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(Wt),at.preventDefault())';
  const copyNew = 'let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt)),at.preventDefault())';
  const cutOld = 'let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(Wt),a.insertContent(""),Y())';
  const cutNew = 'let Wt=a.selection.getContent();Wt&&((0,hEn.copyHtmlToClipboard)(joplinCleanClipboardHtml(Wt)),a.insertContent(""),Y())';
  const pasteOld = 'nU.info("onPaste: pasting as HTML");let Ft=await(0,rU.processPastedHtml)(At,X.current,g.current);a.insertContent(Ft)';
  const pasteNew = 'nU.info("onPaste: pasting as HTML");let Ft=await(0,rU.processPastedHtml)(joplinCleanClipboardHtml(At),X.current,g.current);joplinPasteListAtCurrentLevel(a,Ft)||a.insertContent(Ft)';

  for (const [name, oldNeedle, newNeedle] of [['copy', copyOld, copyNew], ['cut', cutOld, cutNew], ['paste', pasteOld, pasteNew]]) {
    const count = text.split(oldNeedle).length - 1;
    if (count !== 1) throw new Error(`expected exactly one ${name} needle, found ${count}`);
    text = text.replace(oldNeedle, newNeedle);
  }
  fs.writeFileSync(src, text, 'utf8');
  console.log('patched checklist copy/paste in', src);
}
