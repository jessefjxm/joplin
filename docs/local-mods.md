# 本地魔改事项

适用：`D:\Program\Joplin`（Joplin 3.7.27，profile `D:\Program\Joplin\JoplinProfile`）。
最后更新：2026-12-31 18:55。

本地改动与关键文档必须同步归档到 `D:\工作综合区\joplin`（GitHub `https://github.com/jessefjxm/joplin`）；打包出的 `app.asar`、`.jpl`、APK、数据库、备份、截图等二次产物不入库。流程见 `AGENTS.md` 的「Git 仓库归档」一节。

这里登记**所有本地修改 Joplin 的事项**。原则：

- `app.asar` 层补丁在 Joplin 本体升级时会被整体覆盖（翻译、Note list、搜索范围、IME、末尾图片光标都在这层）。
- profile / 插件层一般不会被本体升级覆盖，但插件更新、清 cache、改 profile 路径可能影响，所以也一起自检。
- **自动更新已关闭**，避免 Joplin 在背后升级后把 `app.asar` 补丁全部冲掉；需要升级时手动升级并重做下列补丁。

## 升级后自检

> 当前自检状态（2026-12-31 18:55）：40/40 项正常；自动更新已关闭；正式 asar sha256 `1a7153d0…`（2026-12-31 18:55 起，在 `813dbd5d…` 基础上仅新增 `image-viewer` 补丁：双击当前笔记图片进入全窗口查看器，←/→ 切换、Delete 从当前笔记移除图片；`813dbd5d…` 是 2026-12-31 16:41 起，在 `901202ee…` 基础上仅把 copy-image-clipboard 升级为 v2：Ctrl+C/Cut 直接选图只写 image/png，与右键「复制图片」一致，内部粘贴复用原资源；`901202ee…` 是 2026-12-30 13:32 起在 `fdbd2a9f…` 基础上仅把 editor 第 8 版升级为第 9 版：`joplinGetSentinel()` 只认空哨兵，非空哨兵块后自动补新的空哨兵；其余为 crypted-cleanup + titlebar + 右键菜单 + 空列表项保留 + editor v8 的其余逻辑 + Note list 固定高度/缩略图刷新 + checklist 复制粘贴 + 禁用表格列/行 resize 条 + 创建副本后自动打开副本 + 创建无图副本 + 主界面布局预留 38px 顶栏高度 + 搜索索引定时自愈 + `.crypted` E2EE 上传缓存定时清理 + 图片旋转/笔记区菜单图标/WebP MIME（`image-rotate-menu`，与并发会话 `image-date-footer` 的 `/* joplin-image-date-resources v1 */` 合并）+ 图片日期脚注资源传递（`image-date-resources`）+ 单独打开笔记窗口使用同一自绘顶栏（`secondary-window-topbar`），且 `#react-root` 仅在存在自绘顶栏时预留 38px（`secondary-window-topbar-css`）+ 复制图片到系统剪贴板（`copy-image-clipboard` v2：WebP 右键复制回退转换 + Ctrl+C/Cut 直接选图只写 image/png，与右键一致，内部粘贴仍复用原资源）+ 富文本保存保留行内 span 样式（`preserve-inline-styles`，修复有道迁移笔记保存时粗体/字体等样式丢失））；桌面 Soft Card 主题 v9 + userstyle modern v13 + 表格内 checklist 紧凑行高 + 分割线上下间距紧凑；顶栏菜单为自定义 HTML 菜单（悬停即时切换）；右键菜单上移加图标、图标显示大小改为 Chrome 菜单的 16×16；子文件夹 1.6.0 直接注入笔记列表，并在搜索框中匹配笔记本（1.6.0，2026-12-28），面板通过 API 隐藏；Journal 插件已安装汉化版（2.7.0）；Note list Preview 条目改为固定 134px 高、缩略图异步生成并在生成后刷新可见卡片；卡片底部新增图片张数与笔记总占用（`{{noteMeta}}`，含图片附件，窄卡片按容器宽度降级，2026-12-29）；全屏绘图对话框顶栏拖拽区修复（`drawing-dialog-topbar-drag-fix`，2026-12-24 23:50 重启生效）；Freehand Drawing 插件完整汉化（`drawing-l10n-zh`，2026-12-25 07:36 重启生效）；绘图退出确认框紧凑化与空白/已保存画布直接退出（`drawing-exit-ux`，2026-12-25 07:57 重启生效）；其余补丁见清单。

命令（Joplin 运行时也可以跑，只读检查）：

```powershell
cd D:\工作综合区\joplin-migration
node work\local-mods\check-local-mods.mjs
```

也可以双击根目录的 `检查本地魔改.cmd`。脚本检查 `work/local-mods/registry.json` 中登记的每一项，逐项输出 `OK` / `缺失`，任何一项缺失时退出码为 1；`--json` 输出机器可读结果，`--asar <path>` / `--profile <dir>` 可临时指定别的安装作对比。

它同时检查：

- 当前 `app.asar` 的版本号、大小、sha256；
- 每个 app.asar 补丁的**独特标记串**（不看整包 hash，所以重打包/其它补丁变化后仍能判断）；
- profile 层文件（`userstyle.css`、插件缓存、本地插件）；
- 设置项（自动更新是否关闭）。

如果 Joplin 版本与 `registry.json` 里 `testedVersion` 不同，或 asar hash 和登记值不同，会提示但不单独判失败；最终以每个补丁的标记检测为准。全部重做并重启验证后，把 `registry.json` 里的 `testedVersion` / `knownGoodAsarSha256` 更新为新版本即可。

### Joplin 升级后的重做顺序

1. 运行自检，看哪些项缺失。
2. 如果是 **Note list Preview 插件**（profile 层）缺失：先按 `work/notelist-dynamic-README.md` 重打 `.jpl` 并替换。
3. 若 `app.asar` 相关项缺失（通常是全部）：从当前新 `app.asar` 解包，按顺序重做：
   - zh_CN 100% 翻译：用 `joplin-test/research/zh_CN.full.map.json` 注入 `main-html.bundle.js` / `main.bundle.js`（`percentDone:100`），见 `经验心得.md` 2026-12-21 条目；
   - Note list Preview 固定高度 + 缩略图刷新主程序部分：`node work/notelist-thumb/patch-app-thumbs.mjs`、`node work/notelist-thumb/build-app-asar.mjs`（见 `work/notelist-dynamic-README.md` 第 9 节）；插件用 `work/notelistpreview-syncfix.jpl`（源码 `work/notelistpreview-thumbfix-v2/`）；DB 设置 `itemSizeHeight=134`；
   - 搜索范围切换：`node work/search-scope/patch-search-scope.mjs`、`node work/search-scope/build-search-scope-asar.mjs`；
   - 中文输入法 IME 修复：`node work/ime-fix/patch-ime.mjs`、`node work/ime-fix/build-ime-asar.mjs`；
   - 富文本编辑器末尾图片后/空段落可编辑行 + 粘贴/上下键/空段落光标（#14622）：在含前四项补丁的解包树上运行 `node work/editor-bug/asar-trailing/patch-trailing.mjs`、`node work/editor-bug/asar-trailing/build-trailing-asar.mjs`（脚本里的树/基线 asar 路径按新版本调整；`insert-setup.js` 是注入的完整补丁代码，见 `work/editor-bug/README.md`）。
   - 自绘窗口标题栏：在含前五项补丁的解包树上运行 `node work/titlebar/patch-titlebar.mjs`、`node work/titlebar/build-titlebar-asar.mjs`（见 `work/titlebar/README.md`）。
   - 右键菜单：`node work/context-menu/patch-context-menu.mjs`（在 titlebar 补丁之后，见 `work/context-menu/README.md`）。
   - 图片右键旋转与笔记区菜单图标：确认 `work/context-menu/context-menu-inject.js` 为最新（含 `duplicateNoteWithoutImages: 'image-off'` 映射及新标签），运行 `ROTATE_SRC=<解包目录> node work/image-rotate-menu-20261229/patch-rotate-and-menu-icons.mjs`，再按 `work/image-rotate-menu-20261229/build-asar.mjs` 打包（会一并补 `image/webp` MIME；见 `work/image-rotate-menu-20261229/README.md`）。
   - 富文本保存保留空列表项：`node work/journal-fix/patch-empty-list-items.mjs`，再重新打包（见 `work/journal-fix/README.md`）；它只改 Turndown 的 blank 判定，可放在最后。
   - 富文本清单复制/粘贴：在已含前面全部 app.asar 补丁的解包树上运行 `node work/checklist-style/patch-checklist-clipboard.mjs`，再运行 `node work/checklist-style/build-asar.mjs`（见 `work/checklist-style/README.md`）；它清理 TinyMCE 选区边界产生的空列表包装，并让粘贴到清单项末尾/空项时插入同级 item。
   - 富文本表格 resize 修复：在已含前面全部补丁的解包树（`work/app-3.7.27-trailing-src`）上运行 `node work/table-resize-fix/patch-table-resize.mjs`，再运行 `node work/table-resize-fix/build-asar.mjs`（见 `work/table-resize-fix/README.md`）；关闭 TinyMCE 表格列/行 resize 条并从 `object_resizing` 移除 `table`。
   - 搜索索引定时自愈：在含前面全部补丁的解包树上运行 `SELFHEAL_SRC=<解包目录> node work/search-index-selfheal-20261224/patch-search-index-selfheal.mjs`，再 `SELFHEAL_SRC=<解包目录> SELFHEAL_DEST=<输出.asar> node work/search-index-selfheal-20261224/build-asar.mjs`（默认间隔 1 小时，可用 `SELFHEAL_INTERVAL_MS` 覆盖；见 `work/search-index-selfheal-20261224/README.md`）。
   - `.crypted` 定时清理：在含前面全部补丁的解包树上运行 `CRYPT_SRC=<解包目录> node work/crypt-cleanup-20261228/patch-crypt-cleanup.mjs`，再 `CRYPT_SRC=<解包目录> CRYPT_DEST=<输出.asar> node work/crypt-cleanup-20261228/build-asar.mjs`（挂在 ResourceService.maintenance；见 `work/crypt-cleanup-20261228/README.md`）。
   - 图片日期脚注资源传递（`image-date-resources`）：在含前面全部补丁的解包树上运行 `IMG_DATE_SRC=<解包目录> node work/image-date-footer-20261229/patch-app-asar.mjs`，再 `IMG_DATE_SRC=<解包目录> IMG_DATE_DEST=<输出.asar> node work/image-date-footer-20261229/build-asar.mjs`；同时安装插件 `joplin-plugins/image-date-footer/local.joplin.image-date-footer.jpl`（见 `work/image-date-footer-20261229/README.md`、`joplin-plugins/image-date-footer/README.md`）。
   - 单独打开笔记窗口自绘顶栏：在含前面全部补丁的解包树上运行 `SECONDARY_TOP_SRC=<解包目录> node work/secondary-window-topbar-20261229/patch-secondary-topbar.mjs`（默认会同步改正式 profile 与 git theme 的 userchrome.css；可用 `SECONDARY_TOP_CSS` 指定），再 `SECONDARY_TOP_SRC=<解包目录> node work/secondary-window-topbar-20261229/build-asar.mjs`；见 `work/secondary-window-topbar-20261229/README.md`。
   - 复制图片到系统剪贴板：在含前面全部补丁的解包树上运行 `COPY_IMG_SRC=<解包目录> node work/copy-image-clipboard-20261229/patch-copy-image.mjs`，再 `COPY_IMG_SRC=<解包目录> COPY_IMG_DEST=<输出.asar> node work/copy-image-clipboard-20261229/build-asar.mjs`；见 `work/copy-image-clipboard-20261229/README.md`。修复 WebP 右键「复制图片」和 Ctrl+C/Cut 不写 image/png；2026-12-31 v2 起，直接选中单张图片按 Ctrl+C/Cut 只写 image/png（与右键一致），内部粘贴按 `__joplinLastImageCopy` 匹配复用原资源；脚本可从上游或 v1 包生成 v2。
   - 富文本保存保留行内 span 样式：在含前面全部补丁的解包树上运行 `INLINE_STYLE_SRC=<解包目录> node work/inline-style-preserve-20261230/patch-inline-styles.mjs`，再 `INLINE_STYLE_SRC=<解包目录> INLINE_STYLE_DEST=<输出.asar> node work/inline-style-preserve-20261230/build-asar.mjs`（确认文件清单无增删）；见 `work/inline-style-preserve-20261230/README.md`。修复 TinyMCE 保存 Markdown 时只保留 color、丢掉 font-weight/font-family 等行内样式，导致迁移笔记粗体丢失的问题。
   - 笔记内图片查看器：在含前面全部补丁的解包树上运行 `IMAGE_VIEWER_SRC=<解包目录> node work/image-viewer-20261231/patch-image-viewer.mjs`，再 `IMAGE_VIEWER_SRC=<解包目录> IMAGE_VIEWER_DEST=<输出.asar> node work/image-viewer-20261231/build-asar.mjs`；见 `work/image-viewer-20261231/README.md`。双击当前笔记图片进入全窗口查看器，仅列当前笔记图片，←/→ 切换，Delete 从当前笔记移除当前图片（不删资源文件）；支持 TinyMCE 富文本、CodeMirror 6 Markdown 编辑器与 Markdown 查看器。
   注意补丁脚本都按**当前 asar 解包树**的精确字符串匹配，必须按各自 README 先解包、再依次打补丁；不要直接覆盖成旧版本的 `app.asar`。**多个会话可能同时改 app.asar**：动手前核对当前正式包 hash 与 `registry.json` 的 `knownGoodAsarSha256`、查看 `work/` 最近新增补丁目录，必须基于最新正式包解包；装完同时检查并发补丁标记和文件清单无增删。
4. 停 Joplin，备份当前 `app.asar`，替换新包，重启（由启动项/计划任务启动）。
5. 再跑一次自检，必须全部通过；然后更新 `registry.json` 的 `testedVersion` 和 `knownGoodAsarSha256`。

## 本地魔改清单

### app.asar 层（本体升级会覆盖，必须重做）

| ID | 内容 | 检测标记（main-html.bundle.js / main.bundle.js / style.min.css） | 文档 / 重做脚本 |
|---|---|---|---|
| `zh-cn-translation` | zh_CN 100% 翻译补丁（`percentDone:100`） | `zh_CN={percentDone:100,pluralForms:`（两个 bundle 各一处） | `经验心得.md` 2026-12-21 条 |
| `notelist-dynamic-asar` | Note list Preview 固定高度 + 缩略图刷新（主程序前缀和高度表保留，运行时 `Dy=!1` 关闭动态高度；注册 `notelistPreviewRefreshThumbnails` 命令并在 `useRenderedNote` 中监听刷新事件） | `DYp?DYp[Math.min(p,e.notes.length)]`、`overflowAnchor:Dy?"none":"auto"`、`notelistPreviewRefreshThumbnails`、`joplin-notelistpreview-refresh`、`r=e.listRenderer,Dy=!1,` | `work/notelist-dynamic-README.md` 第 7、9 节 |
| `search-scope` | 搜索范围切换（全局 / 当前笔记本） | `joplin.searchScope`、`search-scope-button`；CSS `/* joplin-search-scope v1 */` | `work/search-scope/README.md` |
| `search-index-selfheal` | 搜索索引定时自愈（启动/每小时检查；补缺失行、按元数据漂移重建、清残留行；修复时写 `SearchEngine: self-heal repaired ...` 日志） | `/* joplin-search-index-selfheal v1 */`、`joplinSelfHealNotesIndex_`、`joplinScheduleSelfHeal_` | `work/search-index-selfheal-20261224/README.md` |
| `crypted-cleanup` | `.crypted` E2EE 上传缓存定时清理（`ResourceService.maintenance`：启动约 30 秒后 + 每 4 小时；只删 DB 未标 `encryption_blob_encrypted=1` 且 mtime 超过 30 分钟的文件；写 `ResourceService: cleaned N stale .crypted cache file(s)` 日志） | `/* joplin-crypted-cleanup v1 */`、`joplinCleanupStaleCrypted_` | `work/crypt-cleanup-20261228/README.md` |
| `image-date-resources` | 图片日期脚注辅助：富文本（TinyMCE）渲染也把 `resourceInfos` 传给渲染器，让插件能从资源标题取日期 | `/* joplin-image-date-resources v1 */`、`h=p.resourceInfos||{};return /* joplin-image-date-resources v1 */p.replaceResourceInternalToExternalLinks` | `work/image-date-footer-20261229/README.md` |
| `ime-fix` | 富文本编辑器中文输入法（IME）修复 | `__joplinImeSession`、`joplinOnCompositionStart`、`p.item.updated_time!==q.item.updated_time` | `work/ime-fix/README.md` |
| `editor-trailing-paragraph` | 富文本编辑器末尾图片后可编辑行 + 粘贴/上下键/空段落/清单空项光标 + 图片加载后滚动 + 末尾向下键落点 + DOM 锚定跨图片导航/图片加载后保持光标可见 + v9 非空哨兵不再被当作末尾空行（#14622） | `joplinEnsureTrailingParagraph`、`joplinTrailingEndsWithObject`、`joplinNormalizeHiddenEnd`、`joplinCorrectArrow`、`joplinIsEmptyBlock`、`joplinIsEmptyBlock(last)`、`joplinEmptyBlockForSelection`、`joplinBlockTag`、`joplinOnImageLoad`、`joplinSelectionTailTextEmpty`、`joplinRefreshOldLine`、`data-joplin-trailing-sentinel` | `work/editor-bug/README.md` |
| `custom-titlebar` | 自绘窗口标题栏（隐藏原生 titlebar/菜单栏、自绘顶栏与菜单按钮） | `titleBarStyle:"hidden"`、`titleBarOverlay:{color:"#F6F9FE"`、`n.setAutoHideMenuBar(!0),n.setMenuBarVisibility(!1)`、`#joplin-custom-topbar` | `work/titlebar/README.md` |
| `context-menu` | 笔记右键菜单：打开所在文件夹上移 + 菜单图标 | `/* >>> Joplin context menu icons >>> */`、`window.__joplinApplyMenuIcons`、`openContainingFolder"){let _ti` | `work/context-menu/README.md` |
| `image-rotate-menu` | 图片右键菜单「向左/向右旋转 90°」（富文本 TinyMCE + Markdown CodeMirror，直接旋转资源文件并更新 DB/同步，刷新编辑器与查看器）+ 笔记区右键菜单全部内置项图标 + WebP MIME 修正（资源 URL 带 `?t=` 刷新缓存） | `/* joplin-rotate-image-menu v1 */`、`JoplinRotateImageResource`、`rotateImageLeft`、`rotateImageRight`、`/* joplin-note-menu-icons v1 */`、`"Rotate left 90°":["向左旋转 90°"]`、`"image/vnd.xiff","image/webp"]`、`"向右旋转 90°": "redo"` | `work/image-rotate-menu-20261229/README.md` |
| `copy-image-clipboard` | 复制图片到系统剪贴板：右键「复制图片」对 WebP 等 nativeImage 不支持的格式用 canvas 回退转 PNG；Ctrl+C/Cut 直接选中单张图片只写 `image/png`（与右键一致，不再附带 text/html）；图文混排保留 html+text+image；内部粘贴复用原资源，不产生重复/孤儿资源 | `/* joplin-copy-image-clipboard v2 */`、`__joplinCopyImageFileToClipboard`、`__joplinImageFromHtml`、`__joplinPrepareImageCopy`、`__joplinClipboardReusesLastImage`、`__joplinHtmlHasJoplinResource`、`copyImage:{label:(0,Hm._)("Copy image"),onAction:o(async n=>{let{resourcePath:r}=await(0,yc.resourceInfo)(n);await window.__joplinCopyImageFileToClipboard(r)},"onAction")` | `work/copy-image-clipboard-20261229/README.md` |
| `preserve-inline-styles` | 富文本保存保留行内 span 样式（`font-weight`/`font-family`/`font-size` 等；修复有道迁移笔记编辑保存后粗体丢失） | `/* joplin-preserve-inline-styles v1 */`、`preserveColorStyles&&e.nodeName==="SPAN"&&!!((e.getAttribute("style")` | `work/inline-style-preserve-20261230/README.md` |
| `image-viewer` | 笔记内图片查看器（全窗口遮罩 + 居中大图；当前笔记图片；←/→ 循环切换；Delete 从当前笔记移除当前图片引用，不删资源文件；TinyMCE / CodeMirror 6 Markdown 编辑器 / Markdown 查看器双击） | `/* joplin-image-viewer v1 */`、`window.__joplinImageViewerStore=this.store_`、`window.__joplinImageViewerServices={Resource:JVl.default,Setting:Co.default}`、`window.__joplinImageViewerCm=u`、`window.__joplinImageViewerAttachTinyMCE`、`删除当前图片`；note-viewer index：`// joplin-image-viewer v1: open the note`、`#joplinImageViewerOpen` | `work/image-viewer-20261231/README.md` |
| `empty-list-items` | 富文本保存时保留空列表项（允许空 `- ` 记录，不再丢格式） | `/* joplin-empty-list-v1 */var bkr=["A",...,"VIDEO","P","LI"];` | `work/journal-fix/README.md` |
| `checklist-clipboard` | 富文本清单复制/粘贴：清理选区边界空包装（避免多出 `- [x]`/空项），粘贴列表到清单项末尾/空项时插入同级 item（不再整体多缩进一层） | `/* >>> joplin-checklist-clipboard v1 >>> */`、`joplinCleanClipboardHtml`、`joplinPasteListAtCurrentLevel` | `work/checklist-style/README.md` |
| `table-resize-fix` | 富文本表格：关闭 TinyMCE 隐藏的列/行 resize 条，并从对象缩放移除表格；点击表格边界不再自动写成 `width:100%`/百分比列宽导致宽高跳变 | `table_resize_bars:!1,object_resizing:"img,figure.image,video,iframe"` | `work/table-resize-fix/README.md` |
| `duplicate-open-copy` | 笔记右键「创建副本」后自动选中并打开刚创建的副本（多选时打开最后创建的副本） | `/* joplin-duplicate-open-copy v1 */`、`joplinDuplicateOpenCopyV1` | `work/duplicate-open-copy-2026-12-23/README.md` |
| `duplicate-without-images` | 笔记右键「创建无图副本」：复制时去掉正文图片（`<img>` 与 Markdown 图片语法，保留代码块/行内代码），复制完打开副本 | `/* joplin-duplicate-without-images v1 */`、`Duplicate without images`、`duplicateNoteWithoutImages`、`window.__joplinStripImagesFromBody` | `work/duplicate-without-images-2026-12-23/README.md` |
| `secondary-window-topbar` | 单独打开笔记的窗口（about:blank portal）使用与主窗口相同的自绘顶栏，隐藏原生标题栏/菜单栏并启用 @electron/remote；保留笔记标题任务栏标题 | `/* joplin-secondary-window-topbar v1 */`、`overrideBrowserWindowOptions:{titleBarStyle:"hidden",titleBarOverlay`、`/* joplin-secondary-window-titlebar v1 */`、`if (window.opener) {` | `work/secondary-window-topbar-20261229/README.md` |
| `topbar-layout-reserve` | 主界面布局高度预留 38px 自绘顶栏空间，避免布局根 `100vh` 溢出导致整页上移、菜单栏遮挡内容 | `/* joplin-layout-topbar-reserve v1 */`、`Math.min(this.props.style.height,window.innerHeight-joplinCustomTopbarHeight)` | `work/topbar-layout-fix-2026-12-23/README.md` |
| `checklist-css` | 富文本清单样式（profile）：已完成项只对自身灰一次，嵌套子项不再被父项带灰；相邻清单列表（粘贴产生的多个 `ul`）之间取消多余上下 margin | userstyle.css 含 `color-mix(in srgb, currentColor 50%, transparent)`、`:has(+ ul.joplin-checklist)`、`margin-bottom: 0 !important;` | `work/checklist-style/README.md` |

### profile / 插件层（本体升级一般不丢，但插件更新/清缓存可能覆盖）

| ID | 内容 | 检测 | 文档 / 重做 |
|---|---|---|---|
| `notelistpreview-plugin` | Note list Preview 本地补丁（固定高度/缩略图异步生成与刷新/中文摘录） | `cache/io.github.jackgruber.notelistpreview/index.js` 含 `Array.from(r).slice(0,a)`、`display: flow-root;`、`createImageBitmap(new Blob([b]`、`thumbnailPending`、`notelistPreviewRefreshThumbnails`、`e.parentPath||e.path`、`min-height: 4.5em;`，不含 `min-height: 4.4em`、`genResourcePreviewImage(r)`、`img.src="data:"`；DB 设置 `plugin-io.github.jackgruber.notelistpreview.itemSizeHeight=134` | `work/notelist-dynamic-README.md` 第 7、9 节 |
| `notelist-card-meta` | 笔记卡片底部显示图片张数与笔记总占用（正文+图片附件；双图标 + 间距：图片图标+`N 张`、软盘图标+大小；插件 `{{noteMeta}}` 占位符 + Soft Card CSS container query 三档降级） | `cache/io.github.jackgruber.notelistpreview/index.js` 含 `getResourceFileMap(){`、`buildNoteStats(e,t,r){`、`formatNoteMeta(e){`、`case"notemeta"`、`noteMeta-images`、`has-images`、`{{noteMeta}}`；`userchrome.css` 含 `container-name: noteCard`、`@container noteCard (max-width: 195px)`、`@container noteCard (max-width: 150px)`、`.note-list-item .content .lastLine .noteMeta` | `work/notelist-meta-20261229/README.md`、`docs/notelistpreview.md` 第 11 节 |
| `rich-text-css` | 富文本编辑器空行/光标修复 | `userstyle.css` 含 `.mce-content-body.jop-tinymce > p`、`margin-bottom: 1.6em;`、`img` block、`padding-left: 1px;` | `work/editor-bug/README.md` |
| `table-compact-css` | 富文本表格内 checklist 紧凑行高（表格内 `ul`/`li` 上下 margin + 含 checklist 的 `td`/`th` 上下 padding） | `userstyle.css` 含 `Compact checklist cells inside Rich Text tables`、`.mce-content-body.jop-tinymce table ul.joplin-checklist`、`table td:has(> ul.joplin-checklist)` | `work/table-resize-fix/README.md` |
| `hr-compact-css` | 富文本分割线上下间距紧凑（`hr` margin 0.6em、`hr` 后标题 `margin-top` 0.35em） | `userstyle.css` 含 `Compact horizontal-rule spacing in Rich Text`、`.mce-content-body.jop-tinymce hr + h1` | `work/table-resize-fix/README.md` |
| `soft-card-theme` | 桌面 Soft Card 现代界面主题（userchrome.css + userstyle.css 现代排版段落） | `userchrome.css` 含 `Joplin "Soft Card" desktop UI theme`、`--mc-accent: #1D7AFC`、`.note-list-item .content`；`userstyle.css` 含现代排版起止标记且保留原富文本规则 | `modern-card-ui-2026-12-21/desktop/README.md`；重装/回滚用同目录 `apply.ps1` / `rollback.ps1`（2026-12-21 22:14 正式安装并重启） |
| `secondary-window-topbar-css` | 仅当窗口存在自绘顶栏时为 `#react-root` 预留 38px；单独打开的笔记窗口不再多出空白行 | `userchrome.css` 含 `body:has(> #joplin-custom-topbar) #react-root`、`padding-top: 38px !important;` | `work/secondary-window-topbar-20261229/README.md` |
| `topbar-scroll-clip` | 禁止整页滚动：`html/body/#react-root` 使用 `overflow: clip`（防止程序化滚动把内容整体上移 38px 被顶栏遮住） | `userchrome.css` 含 `overflow: clip !important;` 与 `height: calc(100vh - 38px) !important;` | `work/topbar-layout-fix-2026-12-23/README.md` |
| `drawing-dialog-topbar-drag-fix` | 全屏插件对话框（Freehand Drawing）打开时关闭顶栏拖拽区与指针事件，修复顶部工具栏“退出/保存/画笔”点击无反应 | `userchrome.css` 含 `body:has(.user-webview-dialog) #joplin-custom-topbar` 及 `-webkit-app-region: no-drag !important;`、`pointer-events: none !important;` | `work/drawing-tool-fix-20261224/README.md` |
| `drawing-l10n-zh` | Freehand Drawing（js-draw）完整汉化：宿主命令/设置、保存退出确认界面、29 条悬浮帮助文本，并修正“粘v贴”“未v删除”错字 | 默认插件 `.jpl` 含 `joplin-plugin-zh-completion v1`；缓存 `index.js` 含 `insertDrawing: "插入绘图"`、`settingsSectionName: "手绘绘图"`；缓存 `webview.js` 含 `penDropdown__baseHelpText: "此工具用于绘制形状或徒手线条。"` | `work/drawing-l10n-fix-20261224/README.md` |
| `drawing-exit-ux` | Freehand Drawing 退出确认框紧凑化（min 560px × 220px，居中卡片）+ 空白/已保存画布退出直接关闭、新画布落笔前不算未保存 | 默认插件 `.jpl` 和缓存 `webview.js` 含 `joplin-plugin-exit-ux direct v1`、`let isSaveUpToDate = true;`；`userchrome.css` 含 `.user-webview-dialog:has(iframe[id*='jsDrawDialog']):has(* > button)` 及 `--content-width: min(560px, calc(100vw - 96px)) !important;`、`--content-height: 220px !important;` | `work/drawing-exit-ux-fix-20261225/README.md` |
| `local-plugins` | 本地插件 folder-children（1.6.0，含搜索框文件夹匹配）/ open-containing-folder / document-colors | `profile/plugins/local.joplin.*.jpl` 存在；cache 中 folder-children 为 1.6.0，`panel.js` 含 `fc-folder-search`/`function updateFolderSearch`、`index.js` 含 `searchFolders`/`findMatchingFolders` | `joplin-plugins/folder-children-panel/README.md` |
| `image-date-footer-plugin` | 本地插件 `local.joplin.image-date-footer`（图片日期脚注 v1.4.0，方案 A：底部元数据条；资源标题日期 + JPEG EXIF + 截图文件夹 dHash 匹配；资源/文件最早时间始终显示并与文件名/EXIF 双日期并列，排除 2000 年前；双日期“类型 时间戳”成对按时间从早到晚，单日期左日期右来源；中文用微软雅黑、数字保持等宽；CSS 伪元素只读显示，不写回正文；删除图片自动清理空脚注；误入 wrapper 的文字移回独立段落） | `cache/local.joplin.image-date-footer/index.js` 含 `'markdownItPlugin'`、`'imageDateFooter'`；`markdownItPlugin.js` 含 `joplin-image-date-frame`、`data-date`、`data-source`、`/resources\\/([0-9a-f]{32})`、`parseExifDateBuffer`、`readExifDateFromFile`、`DateTimeOriginal`、`tinyMceCleanup.js`、`:not(:has(> img))`、`data-pending`、`screenshotDate.js`、`screenshot-dates.json`、`getEarliestImageMeta`、`FALLBACK_MIN_TIME`、`data-date-extra`、`data-fallback-date`、`Microsoft YaHei`；`tinyMceCleanup.js` 含 `WRAPPER_SELECTOR`、`MutationObserver`、`moveWrapperContent`、`insertBeforeBlock`、`compositionstart`；`screenshotDate.js` 含 `SCREENSHOT_DIR`、`data-resource-path`、`screenshot-dates.json`、`hammingDistance`、`data-fallback-date` | `joplin-plugins/image-date-footer/README.md`、`work/image-date-exif-20261229/README.md`、`work/image-date-footer-20261229/README.md`、`work/date-footer-delete-20261229/README.md`、`work/date-footer-newline-20261229/README.md`、`work/screenshot-date-20261230/README.md` |
| `journal-zh` | Journal 插件汉化（日记菜单、命令、设置、日期选择器；hover hint 为“打开今日日记”） | `cache/com.leenzhu.journal/index.js` 含 `label:"打开今日日记"` 等，且不含 `Open Today's Note` | `joplin-plugins/journal-localized/build.py` |

> `notelistpreview-plugin` 检查的是插件**启动后解压的 cache**；刚清过 cache、还没启动 Joplin 时会报缺失，启动一次 Joplin 再跑即可。

### 设置项

| ID | 设置 | 值 | 说明 |
|---|---|---|---|
| `auto-update-disabled` | `autoUpdateEnabled`、`featureFlag.autoUpdaterServiceEnabled` | `false` / `false` | 2026-12-21 20:57 停止 Joplin 后写入并重启验证。关闭的是后台自动检查/自动更新服务；菜单里手动“检查更新…”仍可主动使用。修改前的 `settings.json` 备份在 `work/local-mods/backup/settings-before-disable-auto-update-20261221-205734.json`。 |

> 另有**数据库**设置（不在 `settings.json`，`check-local-mods.mjs` 不检查）：`plugin-io.github.jackgruber.notelistpreview.itemSizeHeight = 134`（2026-12-22 15:04 起，Note list Preview 固定高度必需）。改回 106 会导致卡片内容溢出/滚动条比例错误；修改前先停 Joplin 并备份 DB，见 `work/notelist-dynamic-README.md` 第 9 节。

## 新增一项本地魔改时

1. 在补丁里留一个**独特、官方包里不该出现**的标记串（或一个易识别的文件/文件片段）。
2. 在 `work/local-mods/registry.json` 的 `mods` 里加一项：
   - `layer`: `app.asar` / `profile` / `settings`
   - app.asar：`check: [{ "entry": "...", "contains": ["..."], "notContains": [] }]`
   - profile：`check: [{ "file": "相对 profile 的路径", "exists": true }]`，或 `contains` / `notContains`
   - settings：`check: [{ "key": "...", "equals": ... }]`
   - `doc`：重做/回滚说明路径；`reapply`：一句重做命令或步骤。
3. 跑 `node work/local-mods/check-local-mods.mjs` 确认能检测到；把该补丁的说明写进本文件对应表格。

## 不作为本地魔改的

- 笔记、笔记本图标、日记模板、插件设置等**用户数据**（存在数据库/profile，不是程序补丁）；升级 Joplin 不会丢，备份仍按 `运维手册.md` 处理。
- 同步限速代理、自动压缩 watcher、启动项等外部运维脚本不是在 `app.asar` 内，升级 Joplin 不影响；它们的状态见 `运维手册.md`。

## PC 插图即转 WebP q85（insert-webp，2027-01-01）

- 位置：`app.asar` 内 `main-html.bundle.js` 的 `shim.createResourceFromPath()`；标记 `/* joplin-insert-webp v1 */`，helper `joplinConvertInsertedImageToWebp_`。
- 行为：插入图片写出目标文件后、`Resource.save()`/同步之前，用 `<img>` + `OffscreenCanvas.convertToBlob({type:'image/webp',quality:0.85})` 转有损 WebP q85；仅 JPEG/PNG、非 APNG、收益≥5% 才替换（同 id 改名 `.webp`，删旧 jpg/png，标题改 `.webp`，保留 alpha，JPEG 按 EXIF 转正）。失败/跳过保留原文件，watcher 仍兜底。
- 构建/回滚/验证：`work/pc-webp-v1/README.md`；补丁脚本 `work/pc-webp-v1/patch-insert-webp.mjs` + `build-asar.mjs`。已登记 `work/local-mods/registry.json`，当前正式 asar SHA-256 `931a5cb194c24c3cdf7858787ea4335e48ab84ca1f1703cd8581b33d8c9ce595`；回滚备份 `work/pc-webp-v1/backup/app.asar-before-insert-webp-20270101.asar`（1a7153d0…）。
- 安卓对应：v43（`modern-card-ui-android-2026-12-23-v43/README.md`）用原生 `ImageCompressor`（Android Bitmap/WebP q85）在 `createResourceFromPicker` 保存资源前转码；规则同上。
