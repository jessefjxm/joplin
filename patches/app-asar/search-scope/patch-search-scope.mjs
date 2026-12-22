// Patch Joplin 3.7.27 desktop: the note search bar gets a scope toggle
// ("全局" / "当前笔记本（递归含子笔记本）").
//
// Design:
// - The SearchBar keeps its own persisted mode (localStorage "joplin.searchScope")
//   and remembers the notebook context while the Search view is open.
// - A scoped search stores the folder id in the search record's existing,
//   previously-unused `query_folder_id` field. The visible query string stays
//   exactly the user's text (no hidden filter syntax), so any:1, manual
//   notebook: filters and copy/save of the query keep working normally.
// - The renderer's search path passes that folder id down to
//   SearchEngine.search(), which filters the result rows by the notebook and
//   all of its descendants (recursive CTE over `folders`). This is an exact
//   ID-based scope, so duplicate notebook titles are not confused.
//
// Inputs (current installed 3.7.27 tree, note-list dynamic patch included):
//   work/app-3.7.27-search-src/main-html.bundle.js
//   work/app-3.7.27-search-src/style.min.css
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = 'D:/工作综合区/joplin-migration';
const srcDir = path.join(root, 'work/app-3.7.27-search-src');
const bundlePath = path.join(srcDir, 'main-html.bundle.js');
const cssPath = path.join(srcDir, 'style.min.css');
const reportPath = path.join(root, 'work/search-scope/patch-report.json');

let bundle = fs.readFileSync(bundlePath, 'utf8');
const applied = [];

function replaceOnce(name, oldText, newText) {
  const count = bundle.split(oldText).length - 1;
  if (count !== 1) throw new Error(`Replacement "${name}" matched ${count} times (expected 1)`);
  bundle = bundle.replace(oldText, newText);
  applied.push(name);
}

// 1) SearchBar state: persisted mode + the notebook context captured when the
//    user was browsing a notebook (kept while the Search view is open).
replaceOnce(
  'searchbar-state',
  'function ERc(e){let[t,n]=(0,vE.useState)(""),[r,i]=(0,vE.useState)(!1),a=(0,vE.useRef)(sZi.default.create());',
  'function ERc(e){let[t,n]=(0,vE.useState)(""),[r,i]=(0,vE.useState)(!1),a=(0,vE.useRef)(sZi.default.create()),[scopePref,setScopePref]=(0,vE.useState)(()=>{try{return window.localStorage.getItem("joplin.searchScope")==="folder"}catch(_){return!1}}),[originFolderId,setOriginFolderId]=(0,vE.useState)(""),[originFolderTitle,setOriginFolderTitle]=(0,vE.useState)("");'
);

// 2) The original SearchBar wrote its three trailing hooks inside a single
//    `return (useEffect(...), useEffect(...), useEffect(...), JSX)` comma
//    expression. Turn that into plain statements so the new toggle hook and
//    the final return are reachable (otherwise the component returns undefined).
replaceOnce(
  'searchbar-drop-early-return',
  'return(0,vE.useEffect)(()=>{e.notesParentType!=="Search"&&s(!1)},[e.notesParentType,s]),(0,vE.useEffect)(()=>{(e.notesParentType==="Search"||e.isFocused)&&',
  '(0,vE.useEffect)(()=>{e.notesParentType!=="Search"&&s(!1)},[e.notesParentType,s]),(0,vE.useEffect)(()=>{(e.notesParentType==="Search"||e.isFocused)&&'
);

// 3) Search effect: scoped mode sets the search record's query_folder_id; the
//    query itself (and title) stays exactly the user's text.
replaceOnce(
  'searchbar-search-effect',
  '(0,vE.useEffect)(()=>{function f(m,g,y){y({type:"SEARCH_UPDATE",search:{id:m,title:g,query_pattern:g,query_folder_id:null,type_:aZi.default.TYPE_SEARCH}}),y({type:"SEARCH_SELECT",id:m})}o(f,"search");let h=_Rc(f,500);return r&&h(a.current,t,e.dispatch),()=>{h.clear()}},[t,r]);',
  '(0,vE.useEffect)(()=>{function f(m,g,y){y({type:"SEARCH_UPDATE",search:{id:m,title:g,query_pattern:g,query_folder_id:(scopePref&&originFolderId)?originFolderId:null,type_:aZi.default.TYPE_SEARCH}}),y({type:"SEARCH_SELECT",id:m})}o(f,"search");let h=_Rc(f,500);return r&&h(a.current,t,e.dispatch),()=>{h.clear()}},[t,r,scopePref,originFolderId]);'
);

// 4) Capture the notebook context, add the toggle handler, and render the
//    scope button before the search input.
replaceOnce(
  'searchbar-before-return',
  '(0,vE.useEffect)(()=>{e.globalQuery!==void 0&&n(f=>e.globalQuery!==f?(e.globalQuery.length>0&&i(!0),e.globalQuery):f)},[e.globalQuery]),p1n.createElement(xRc,{className:"search-bar"},p1n.createElement(Wre,{inputRef:e.inputRef,value:t,onChange:l,onFocus:c,onBlur:u,onKeyDown:d,onSearchButtonClick:p,searchStarted:r,"aria-controls":"notes-list"}))}',
  '(0,vE.useEffect)(()=>{e.globalQuery!==void 0&&n(f=>e.globalQuery!==f?(e.globalQuery.length>0&&i(!0),e.globalQuery):f)},[e.globalQuery]),(0,vE.useEffect)(()=>{if(e.notesParentType==="Folder"){setOriginFolderId(e.scopeFolderId||""),setOriginFolderTitle(e.scopeFolderTitle||"")}else if(e.notesParentType!=="Search"){setOriginFolderId(""),setOriginFolderTitle("")}},[e.notesParentType,e.scopeFolderId,e.scopeFolderTitle]);let scActive=scopePref&&!!originFolderId,scToggle=(0,vE.useCallback)(()=>{if(!originFolderId)return;setScopePref(q=>{let w=!q;try{window.localStorage.setItem("joplin.searchScope",w?"folder":"global")}catch(_){}return w});e.inputRef&&e.inputRef.current&&(0,Xvt.focus)("SearchBar::scopeButton",e.inputRef.current)},[originFolderId,e.inputRef]);return p1n.createElement(xRc,{className:"search-bar"},p1n.createElement("button",{type:"button",className:"search-scope-button"+(scActive?" active":""),disabled:!originFolderId,"aria-label":scActive?"搜索范围：当前笔记本":"搜索范围：全局",title:!originFolderId?"请先在左侧选择一个笔记本，才能按当前笔记本搜索":scActive?"搜索范围：当前笔记本「"+(originFolderTitle||"未命名")+"」及其子笔记本。点击切换为全局搜索":"搜索范围：全局搜索。点击切换为当前笔记本「"+(originFolderTitle||"未命名")+"」及其子笔记本",onClick:scToggle},p1n.createElement("span",{className:"icon "+(scActive?"fas fa-folder-open":"fas fa-globe")}),p1n.createElement("span",{className:"search-scope-label"},scActive?"当前笔记本":"全局")),p1n.createElement(Wre,{inputRef:e.inputRef,value:t,onChange:l,onFocus:c,onBlur:u,onKeyDown:d,onSearchButtonClick:p,searchStarted:r,"aria-controls":"notes-list"}))}'
);

// 5) mapState: also expose the currently selected notebook (only while the
//    window is actually on a notebook) to the SearchBar.
replaceOnce(
  'searchbar-mapstate',
  'TRc=o((e,t)=>{let n=f1n.stateUtils.windowStateById(e,t.windowId),r="";if(n.notesParentType==="Search"&&n.selectedSearchId){let i=e.searches.find(a=>a.id===n.selectedSearchId);i&&i.query_pattern&&(r=i.query_pattern)}return{notesParentType:n.notesParentType,selectedNoteId:f1n.stateUtils.selectedNoteId(n),isFocused:e.focusedField==="globalSearch",globalQuery:r}},"mapStateToProps")',
  'TRc=o((e,t)=>{let n=f1n.stateUtils.windowStateById(e,t.windowId),r="";if(n.notesParentType==="Search"&&n.selectedSearchId){let i=e.searches.find(a=>a.id===n.selectedSearchId);i&&i.query_pattern&&(r=i.query_pattern)}let sf="",st="";if(n.notesParentType==="Folder"&&n.selectedFolderId&&n.selectedFolderId!=="de1e7ede1e7ede1e7ede1e7ede1e7ede"){let f=(e.folders||[]).find(v=>v.id===n.selectedFolderId);f&&(sf=f.id,st=f.title||"")}return{notesParentType:n.notesParentType,selectedNoteId:f1n.stateUtils.selectedNoteId(n),isFocused:e.focusedField==="globalSearch",globalQuery:r,scopeFolderId:sf,scopeFolderTitle:st}},"mapStateToProps")'
);

// 6) SearchEngineUtils.notesForQuery: thread the folder scope into search().
replaceOnce(
  'notesForQuery-pass-folder',
  'let s=await i.search(t,{searchType:a,appendWildCards:r.appendWildCards}),',
  'let s=await i.search(t,{searchType:a,appendWildCards:r.appendWildCards,folderId:r.folderId}),'
);

// 7) SearchEngine.search: after all result sources are merged, keep only notes
//    whose parent folder is the scoped notebook or one of its descendants.
replaceOnce(
  'search-filter-by-folder',
  'return l.length||(l=await this.searchFromItemIds(t)),this.canSemanticSearch_(t,a)&&n.searchType===dy.Auto&&s!==dy.Semantic&&(l=l.concat(await this.semanticSearch(t,a)),l=a8a(l)),l}',
  'l.length||(l=await this.searchFromItemIds(t)),this.canSemanticSearch_(t,a)&&n.searchType===dy.Auto&&s!==dy.Semantic&&(l=l.concat(await this.semanticSearch(t,a)),l=a8a(l));if(n.folderId){let f=await this.db().selectAll(`WITH RECURSIVE scope_folders(id) AS (SELECT id FROM folders WHERE id = ? UNION ALL SELECT folders.id FROM folders JOIN scope_folders ON folders.parent_id = scope_folders.id) SELECT id FROM scope_folders`,[n.folderId]),v=new Set(f.map(r=>r.id));l=l.filter(r=>r.parent_id&&v.has(r.parent_id))}return l}'
);

// 8) The GUI search-results loader: pass the search record's folder scope.
replaceOnce(
  'search-list-pass-folder',
  'let p=F2.default.byId(t.searches,a),f=await mAl.default.notesForQuery(p.query_pattern,!0,{appendWildCards:!0});',
  'let p=F2.default.byId(t.searches,a),f=await mAl.default.notesForQuery(p.query_pattern,!0,{appendWildCards:!0,folderId:p.query_folder_id});'
);

fs.writeFileSync(bundlePath, bundle);

// 9) Styles for the scope button + flexible search input.
let css = fs.readFileSync(cssPath, 'utf8');
const cssMarker = '/* joplin-search-scope v1 */';
if (!css.includes(cssMarker)) {
  css += `\n${cssMarker}\n` + [
    '.search-bar { align-items: center; gap: 4px; }',
    '.search-bar > .search-input { flex: 1 1 auto; min-width: 0; width: auto; }',
    '.search-scope-button { box-sizing: border-box; flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 86px; height: 26px; padding: 0 6px; border: 1px solid var(--joplin-divider-color); border-radius: 3px; background-color: var(--joplin-background-color3); color: var(--joplin-color3); font-family: inherit; font-size: 11px; line-height: 1; white-space: nowrap; cursor: pointer; }',
    '.search-scope-button:hover:not(:disabled) { background-color: var(--joplin-background-color-hover3); color: var(--joplin-color); }',
    '.search-scope-button.active { color: var(--joplin-color); border-color: var(--joplin-border-color4); background-color: var(--joplin-selected-color); }',
    '.search-scope-button.active:hover:not(:disabled) { background-color: var(--joplin-selected-color); color: var(--joplin-color); }',
    '.search-scope-button:focus-visible { outline: 2px solid var(--joplin-focus-outline-color); outline-offset: 1px; }',
    '.search-scope-button:disabled { opacity: 0.55; cursor: default; }',
    '.search-scope-button .icon { font-size: 11px; }',
  ].join('\n') + '\n';
  fs.writeFileSync(cssPath, css);
}
applied.push('style-css');

const report = {
  patchedAt: new Date().toISOString(),
  sourceAsarSha256: crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'work/search-scope/backup/app-3.7.27-before-search-scope-20261221.asar'))).digest('hex'),
  bundleSha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  cssSha256: crypto.createHash('sha256').update(css).digest('hex'),
  applied,
};
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log('patched', bundlePath, 'bundle bytes', Buffer.byteLength(bundle));
console.log('css', cssPath, 'bytes', Buffer.byteLength(css));
console.log('applied:', applied.join(', '));
