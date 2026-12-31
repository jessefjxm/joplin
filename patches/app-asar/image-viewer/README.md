# 笔记内图片查看器（2026-12-31）

## 结论：没有现成的

- Joplin 3.7.27 桌面端没有内置图片查看器/灯箱：当前 `main-html.bundle.js` 中没有 `ImageViewer`、`Lightbox`、`image-viewer` 等实现，图片双击只触发编辑器自身行为。
- 已安装的 6 个插件（Journal、Note list Preview、document-colors、folder-children、image-date-footer、open-containing-folder）都没有图片查看器；Joplin 插件 API 也没有拦截笔记内图片双击的入口。
- 因此做成 `app.asar` 本地补丁 **`image-viewer`**，不引入新插件包。

视觉参考本机 DSH 的 `ImageLightbox`（`@deepseek-ai/dsh-client-ui-primitives`，源码位置 `dsh-client-ui-sidebar-documentpreview` 旁的 primitives 包；样式为 `_backdrop_19zw2_2` 等）：`position: fixed` 覆盖整个窗口、深色遮罩 + 背景模糊、居中大图（最大 1600px、圆角、投影）、右上角 36px 圆形关闭按钮。本实现沿用这个骨架，并增加当前笔记的上一张/下一张、Delete 删除与底部工具条。

## 交互

- **双击图片进入查看器**：
  - 富文本（TinyMCE）编辑器内双击任意图片；
  - Markdown 编辑器内双击已渲染的图片（CodeMirror 6 行内图片）；
  - Markdown 查看器（阅读视图 iframe）内双击图片。
- 全窗口深色遮罩；顶部显示「当前笔记」和 `第几张 / 总数`；点击空白处、右上角 `×`、`Esc` 关闭。
- **左右切换**：`←` / `→` 键、左右两侧圆形箭头、底部「上一张 / 下一张」按钮；首尾循环。
- **Delete**：`Delete` 键或底部「删除当前图片」按钮，**只从当前笔记正文移除当前图片引用**，不删除 `resources/` 里的资源文件；删除后停留在当前序号（若删的是最后一张则回到前一张），删完自动关闭。不弹确认框。
- 重按/长按 `Delete` 的重复事件不会连续删除（重复事件被拦截但不触发删除）。
- 图片加载中显示「加载中…」，失败显示「图片加载失败」；可继续切换/删除。
- 焦点限制在查看器内（Tab 在工具条按钮间循环）；关闭后还原原焦点。
- 查看器打开期间若当前笔记被切换（列表、同步或其它窗口导致 `selectedNoteIds` 变化），查看器自动关闭，保证只展示当前笔记。
- 查看器内图片列表完全来自当前笔记：
  - TinyMCE：当前编辑器 `body` 内的全部 `<img>`；
  - Markdown 查看器：当前 iframe 的 `#rendered-md` 内的全部 `<img>`（随消息发给主进程）；
  - Markdown 编辑器：当前 CodeMirror 6 文档解析出的图片（跳过围栏代码块、行内代码和 HTML 注释）。
- 中文界面；查看器使用 Shadow DOM，CSS 不受 Joplin 主题和 `userchrome.css` 影响。

## 补丁点（`app.asar`）

标记：`/* joplin-image-viewer v1 */`。文件清单无增删（仍是 7,653 项）。

1. `main-html.bundle.js`
   - `initRedux`：暴露 `window.__joplinImageViewerStore`（用于读取当前选中的笔记、笔记切换时自动关闭）。
   - `app.ts` 所在模块：暴露 `window.__joplinImageViewerServices={Resource,Setting}`（Markdown 资源路径解析；未暴露 Note）。
   - TinyMCE `init` 回调：调用 `window.__joplinImageViewerAttachTinyMCE(editor)`，在编辑器 iframe 文档上以捕获阶段监听 `dblclick`，避免触发 TinyMCE 自身图片编辑行为。
   - CodeMirror 6 创建处：暴露 `window.__joplinImageViewerCm`，供 Markdown 编辑器/查看器删除时定位并修改文档。
   - 末尾追加 `viewer-helper.js`：查看器 UI、消息监听、Markdown 解析与删除、TinyMCE 删除。
2. `gui/note-viewer/index.html`
   - 增加内联脚本：在 Markdown 查看器内捕获图片 `dblclick`，用 `#joplinImageViewerOpen` 消息把当前查看器图片列表和序号发给宿主窗口。消息名以 `#` 开头，宿主 `useMessageHandler` 会忽略它，不会误走 `openItem`。

删除实现：
- TinyMCE：`editor.undoManager.transact(() => img.remove())`，随后 `nodeChanged()` + `fire('joplinChange')`，沿用 Joplin 原有 1 秒防抖保存。
- Markdown：用 CodeMirror 6 `view.dispatch({changes:{from,to,insert:''}, userEvent:'delete'})` 删除图片 Markdown/HTML 片段，沿用编辑器 onChange 保存。

## 验证（隔离实例）

环境：`D:/Program/Temp/joplin-viewer-test-20261231`（硬链接测试程序副本，只替换 `resources/app.asar`）＋ `work/image-viewer-20261231/test-profile`（测试库，`sync.target=0`），CDP 端口 9345，窗口 1536×832；测试笔记 4 张图片，同目录另一篇笔记 1 张图片。测试图片从正式 profile 只读复制到测试 profile。

- 候选 asar sha256 `1a7153d0d6bf1178d137281799405992eafeb284345b8e54566c23f3811809e2`，7,653 条目，相对正式包 `added: []`、`removed: []`；`check-local-mods --asar` 的 `image-viewer` 项通过；正式安装后同一包在正式 profile 上 40/40 通过。
- **富文本**：双击第 1 张图打开，`当前笔记 1 / 4`，图片实际加载（247×250）；按两次 `→` 到 `3 / 4`，按 `←` 到 `2 / 4`。
- **富文本 Delete**：在 `2 / 4` 按 Delete 后变 `2 / 3`（原第 2 张被移除，序号停在原位置并显示原第 3 张）；2 秒后 SQLite `notes.body` 已不含该资源 ID，资源文件仍在。
- **重复 Delete**：同一帧连续发普通 Delete 与 `repeat:true` 的 Delete，只移除 1 张（`1 / 4` → `1 / 3`），验证长按不会连删。
- **工具条/关闭**：点击「下一张 / 上一张 / 删除当前图片 / ×」分别得到 `2/3`、`1/3`、`1/2`、查看器节点移除；点击图片外空白区域也会关闭。Esc 关闭。
- **仅当前笔记**：打开查看器后切换 `selectedNoteIds` 到另一篇笔记，查看器自动关闭；另一篇笔记的图片从未进入计数（当前笔记 4 张时计数是 4，不是 5）。
- **Markdown 编辑器（分栏）**：双击 CodeMirror 图片打开 `1 / 4`；事件已同步 `preventDefault`；Delete 后 `1 / 3`，CodeMirror 文档与 SQLite 正文都不再含首张图片 ID。
- **Markdown 查看器（仅查看）**：CodeMirror 6 仍挂载，供删除定位；双击 iframe 图片打开 `1 / 4`，Delete 后 `1 / 3`，正文更新；删除最后一张后查看器自动关闭。
- **Markdown 查看器（分栏）**：双击 iframe 图片打开 `1 / 2`；Delete 后 `1 / 1`；再删最后一张查看器关闭。
- 截图（隔离实例，富文本打开第 2 张 1075×666 图）：`screenshot-final.png`。

最终正式包（2026-12-31 19:05 安装）：`1a7153d0d6bf1178d137281799405992eafeb284345b8e54566c23f3811809e2`（与隔离验证的候选 asar 相同），`D:\Program\Joplin\resources\app.asar`；替换前正式包 `813dbd5d…` 已备份为 `backup/app.asar-before-image-viewer.asar`。正式 profile 自检 40/40，API ping 返回 200，日志显示插件 onStart 全部完成、同步在 19:05:28 继续。安装时另一会话的 lossy-q85 后台上传同步仍在运行，且 Joplin 处于托盘隐藏状态（WM_CLOSE 只隐藏窗口、不退出进程），等待 45 秒后强制结束并替换；重启后同步恢复，安装本身未改数据库或资源。详细见 `install-report.txt`。

未验证/边界：

- 只支持内置 TinyMCE、CodeMirror 6 Markdown 编辑器和 Markdown 查看器；CodeMirror 5（`editor.legacyMarkdown`）、纯文本编辑器、插件编辑器内不提供查看器。
- Markdown 源解析支持 `![alt](url "title")`、`<img src="...">` 和本地 `:/<资源ID>`；不支持引用式图片（`![alt][ref]`）与图片语法之外的复杂 HTML。资源在正文中的重复引用按出现次序匹配。
- 外部图片和 `data:` 图片能显示/在 TinyMCE 中可删除；Markdown 中相对路径图片在非当前视口的画廊里可能无法解析。查看器不放大超过原始尺寸的图片。
- 未在实体主窗口上做鼠标双击验收（隔离实例通过 CDP 向图片元素派发真实 `dblclick` 事件并验证 `preventDefault`；正式安装后只做启动/API/自检检查）。未验证单独打开笔记的 secondary window、多窗口同时打开、触屏手势。
- 删除不弹确认框，也不删除图片资源文件；如果删除错了，请在编辑器内 Ctrl+Z 撤销（TinyMCE 与 CodeMirror 6 都走各自撤销栈）。
- 查看器是程序窗口内全屏，不调用 Electron 的 OS 全屏；不提供缩放/旋转。

## 安装与回滚

安装前提：正式 Joplin 已停止、已备份正式 `app.asar`，并确认没有并发会话在改 `app.asar`（2026-12-31 安装时正式基线 sha256 `813dbd5d07293994dc7a0abdb883fd49cac0c1056795725b49c1785e3acc8884`）。

```powershell
# 1) 正式 Joplin 静默退出后
Copy-Item 'D:\Program\Joplin\resources\app.asar' `
  'D:\工作综合区\joplin-migration\work\image-viewer-20261231\backup\app.asar-before-image-viewer.asar'
Copy-Item 'D:\工作综合区\joplin-migration\work\image-viewer-20261231\app-3.7.27-image-viewer-v1.asar' `
  'D:\Program\Joplin\resources\app.asar' -Force
Start-Process 'D:\Program\Joplin\Joplin.exe' -ArgumentList '--profile','D:\Program\Joplin\JoplinProfile'
node work\local-mods\check-local-mods.mjs
```

回滚：停 Joplin，把 `backup/app.asar-before-image-viewer.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启。

后续升级/重打：

```powershell
# 解包当前正式 app.asar 到临时目录后
$env:IMAGE_VIEWER_SRC='<解包目录>'
node work\image-viewer-20261231\patch-image-viewer.mjs
node work\image-viewer-20261231\build-asar.mjs
```

`patch-image-viewer.mjs` 会在 `main-html.bundle.js` 的精确字符串处打补丁并追加 `viewer-helper.js`；`build-asar.mjs` 生成候选包并核对条目无增删。两个脚本都默认使用本目录的路径，可通过 `IMAGE_VIEWER_SRC` / `IMAGE_VIEWER_DEST` / `IMAGE_VIEWER_BASELINE` 覆盖。

## 清理

已回收（送回收站）：测试程序副本 `D:/Program/Temp/joplin-viewer-test-20261231`（约 800 MB 表观体积；DSH 主进程残留的只读句柄用 `DuplicateHandle` 定位并关闭后回收）、测试 profile（约 134 MB）、测试运行目录、解包树 `src/`（约 306 MB）与早期 `asar/`、重复的候选 `app-3.7.27-image-viewer-v1.asar`（约 219 MB）及其 `.unpacked` 目录、临时启动/安装/句柄脚本和 DSH 参考源码目录。保留（约 220 MB，主要为回滚备份）：本 README、`patch-image-viewer.mjs`、`viewer-helper.js`、`note-viewer-snippet.html`、`build-asar.mjs`、`build-report.json`、`install-report.txt`、`backup/app.asar-before-image-viewer.asar`（219 MB 回滚备份）、`screenshot-final.png`。
