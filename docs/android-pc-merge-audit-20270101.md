# PC 端近期本地改动 → Android 可合入项盘点（2027-01-01）

范围：PC 端 Joplin 3.7.27 的本地魔改（`work/local-mods/registry.json` 41 项，重点看 2026-12-29 至 2027-01-01 新增/更新的部分），逐项对照 Android 自研 Soft Card（当前手机 v43，最新候选 v44）的现有实现。Android 是重写过的原生 RN 列表 + 原生模块 + 自带 ProseMirror/js-draw 编辑器，**PC 的 `app.asar` 补丁、TinyMCE 代码、CSS 主题和桌面插件都不能直接“合代码”**，只能对齐行为后在 Android 侧重新实现；因此按“已有 / 已合入 / 可重写移植 / 不适用”分类。

本盘点依据：PC `本地魔改事项.md`、`registry.json`、各 `work/*/README.md`、git 提交记录；Android 源码 `work/joplin-android-3.7.15`（`NoteItem.tsx`、`NoteListPreview.ts`、`NoteListLayout.ts`、`NoteEditor/ImageEditor`、`NoteBodyViewer`、`SearchScreen` 等）与 `AGENTS.md` 的版本记录。未逐项做 Android 真机实测，移植工作量是代码/架构层面的判断。

## 一句话结论

- **本轮已经合入 1 项**：日记卡片右下角「图片张数 + 笔记总占用」→ **Android v44**（中文模拟器实测通过，见 `modern-card-ui-android-2026-12-23-v44/README.md`）。
- **不适合直接合入、但值得排下一批的**（都要用 RN/原生重写）：笔记内图片全窗口查看器（双击进入、左右切换、移除引用）、图片一键旋转 90°、图片日期脚注（仅阅读模式）、搜索时匹配笔记本。优先级建议从前到后；复制图片到剪贴板在手机端价值低，可选。
- **Android 早已有等价实现的**：插图即转 WebP q85（v43）、富文本 span 粗体（v42，仅 font-weight/font-style）、搜索范围（v5）、批量插图空行（v5）、清单表格（v16）、跳转上下按钮（v7）、退出/停笔立即同步与排队（v14）、创建副本/无图副本并打开（v22）、全量中文（v10）、原生列表固定行高 + 异步缩略图缓存（v2/v3）。
- **纯桌面/架构专属，Android 不适用**：自绘标题栏、窗口布局/顶栏、右键菜单图标与「打开所在文件夹」、Soft Card CSS 主题、Note list Preview 插件本体、TinyMCE 的 IME/末尾光标/表格 resize/清单剪贴板/空列表项/html span 保存、PC 的搜索索引自愈与 `.crypted` 定时清理、自动更新开关、Freehand Drawing 桌面汉化/退出 UX。

## 逐项对照

### A. 已合入（本轮）

| PC 改动 | PC 行为 | Android v44 落地 |
|---|---|---|
| `notelist-card-meta`（2026-12-29，12-30 改双图标） | Note list Preview 插件 `{{noteMeta}}` + Soft Card CSS：卡片底部右侧显示图片图标+`N 张`、软盘图标+总大小；总大小=正文 UTF-8 字节+正文引用的图片文件大小；>195px / 150–195px / ≤150px 三档降级 | 在原生 `NoteItem` 实现：`Note.listPreview()` 增取全量正文与 UTF-8 字节数；`Resource.previewSizesByIds()` 批量取资源，`fs.stat` 读实际文件大小、缺失回退 `resources.size`；`NoteListPreview` 缓存 stats；底部日期胶囊行右侧放 Ionicons 双图标；按底部行 `onLayout` 宽度沿用同三档阈值；卡片高度不变。9 篇模拟器测试数据逐项与独立核算一致，density 560/680 验证了两档降级。手机无 hover，不带 PC 的「正文 X + 图片 Y」title 拆分。 |

### B. Android 已有等价/对应实现（无需重复合入）

| PC 改动 | Android 现状 |
|---|---|
| `insert-webp`（2027-01-01，插图即转 q85） | **v43** 已做同类：`createResourceFromPicker` 保存前调用原生 `JoplinMediaStore.compressImageToWebp`（Bitmap WEBP_LOSSY q85；单帧 JPEG/PNG；不缩放；alpha/EXIF 转正；省≥5% 才替换）；规则与 PC watcher/PC insert-webp 对齐。PC 本轮把 watcher 基线改为全 q85、旧库批量转码与手机 USB 直传属于数据运维，不是 Android 代码缺口。 |
| `preserve-inline-styles`（2026-12-30） | **v42** 已让 Android 的 ProseMirror 识别 `font-weight`/`font-style` 内联样式，周记粗体测试通过。注意 Android 是解析保存路径，不是 PC 的 Turndown 补丁；`font-family`/`font-size` 等其他行内样式未在 Android 逐项验证，若要完全对齐需另测。 |
| `notelist-dynamic-asar` / `notelistpreview-plugin`（固定高度、异步缩略图、刷新） | Android 不用桌面插件渲染列表；**v2/v3** 起原生 `NoteItem` 固定行高（`NOTE_CARD_HEIGHT`=112dp、列表项 118dp）、首图 64dp、异步 168px JPEG 缓存/占位/完成后刷新、`getItemLayout` 固定步长、`Note.listPreview` 长正文取图回退（v41）。行为对应，但实现完全不同。 |
| `search-scope`（全局/当前笔记本） | Android **v5** 起搜索页已有全局/当前文件夹（递归）范围切换，偏好存 `searchScope`（`SearchScreen/index.tsx`）；与 PC 的 `localStorage` 实现无关。 |
| `image-batch-spacing`（批量插图空行） | Android **v5** 已对齐：图片前后与图片之间恰好一行空行，Markdown 与 Rich Text 都处理。 |
| `checklist-clipboard` / 表格 checklist（含 `table-compact-css` 的表格内清单） | Android **v16** 已修表格内 `ul.joplin-checklist`/`li.checked` 的解析、保存回写与阅读模式 CSS 复选框；PC 的 TinyMCE 剪贴板清洗代码本身不适用。行距紧凑未在手机逐像素对齐，不是功能缺口。 |
| `note-jump-buttons`（笔记内 ↑/↓ 悬浮按钮） | Android **v7/v9** 已有编辑/阅读模式上下按钮（横排、避让安全区）。 |
| `sync-idle-queue`（编辑后 15 秒再同步、同步中排队） | Android **v14** 起 15 秒防抖 + 同步中排队；**v42** 增加离开编辑/切后台立即 flush。 |
| `duplicate-open-copy`、`duplicate-without-images` | Android **v22** 笔记页「…」已有「创建副本」「创建无图副本」，创建后自动打开副本，去图规则含保留代码块；中文 AVD 实测通过。 |
| `zh-cn-translation`（zh_CN 100%） | Android **v10** 已全量补齐 zh_CN（1863 条）；本轮 v44 新增 `%d images` → `%d 张`，JSON 校验后共 1866 个键。 |
| `empty-list-items`（空 `- ` 列表项保留） | PC 是 TinyMCE/Turndown 专属；Android 走 ProseMirror，不共享此补丁。是否同样保留空列表项未在本次范围验证，不能直接说“已有”。 |
| `soft-card-theme`（桌面 CSS） | 仅 PC；Android 的 Soft Card 是自研 APK 的原生样式，不读 `userchrome.css`/`userstyle.css`。 |

### C. 可重写到 Android（有价值，但不能直接合，需另开版本）

按建议优先级排序：

1. **笔记内图片全窗口查看器（`image-viewer`，2026-12-31）** — 值得做，优先级最高。
   - PC：双击当前笔记图片进入全窗口遮罩查看器，只列当前笔记图片，←/→ 循环切换，Delete 只移除当前图片引用、不删 `resources/` 文件；支持查看器/富文本/CodeMirror 三处。
   - Android 现状：阅读模式是 `NoteBodyViewer` WebView + `rendererBundle`；长按图片有原生菜单（打开/编辑/分享，见 `useOnResourceLongPress.ts`），**没有** PC 同款全窗口图库、左右切换、从正文移除引用。`ImageEditor` 是 js-draw 标注/编辑，不是图库。
   - 为何要重写：PC 是在 Electron 上注入 Shadow DOM 查看器与 TinyMCE/CodeMirror 事件；Android 要在 RN 侧做原生 Modal（FlatList 横向分页/手势），通过 WebView 的 `onMessage`/注入 JS 收集当前笔记图片并响应双击，移除引用需改正文并保存/同步。
   - 工作量判断：中～大（新增原生 UI + WebView 协议 + 改正文的保存路径），风险点是 WebView 双击与缩放的冲突、图片 ID 解析与删除引用的格式保持。可在中文模拟器完整验收。

2. **图片一键旋转 90°（`image-rotate-menu`，2026-12-29）** — 值得做，中等工作量。
   - PC：图片右键菜单「向左旋转 90° / 向右旋转 90°」，直接旋转资源文件并更新 `size/updated_time/blob_updated_time`，刷新编辑器和查看器；支持 PNG/JPEG/WebP（SVG/GIF/BMP 提示不支持）。
   - Android 现状：没有一键旋转入口；长按图片菜单只有打开/编辑/分享；`ImageEditor`（js-draw）面向手绘标注，不等价。没有找到对资源二进制做 90° 旋转的代码。
   - 移植路径：复用已有 `JoplinMediaStore` 原生模块加 `rotateImage` 方法（Bitmap + Matrix，JPEG EXIF 处理要小心，先转正再旋转），更新资源文件的 mtime/size；RN 侧在 `useOnResourceLongPress` 菜单加「向左旋转 90°」「向右旋转 90°」并补 zh_CN；旋转后触发编辑器/缩略图刷新。注意与 v43 WebP 压缩的资源元数据维护、E2EE/sync 字段一致。
   - 工作量判断：中（需要重编 `classes5.dex`，这会使下一次构建不再能沿用 v43 的旧 dex，必须同时注入新 dex）。

3. **图片日期脚注（`image-date-footer` v1.4.0 + `image-date-resources`，2026-12-29～30）** — 能做但范围要收窄，中等偏大。
   - PC：图片下方只读元数据条；日期来自资源标题、JPEG EXIF、截图文件夹 dHash 匹配；资源/文件最早时间兜底；显示「类型 时间戳」并按时间排序；微软雅黑；删除图片自动清理。依赖 Markdown-It 插件 + TinyMCE 清理。
   - Android 现状：没有。无法直接把 `.jpl` 装上去：`markdownItPlugin.js`/`screenshotDate.js` 使用 `nodeRequire('fs')`/`require('path')` 读写本地文件与 `screenshot-dates.json`，并依赖桌面 `resourceInfos` 传入与 TinyMCE 的 DOM 清理；Android 没有 Node fs，编辑器也是 ProseMirror。
   - 移植路径：只做**阅读模式**的“图片下方日期/来源条”最可行——在 `rendererBundle` 的图片渲染/CSS 处用预先算好的资源元数据（标题、EXIF、dHash 截图匹配、文件时间）加装饰；dHash 匹配需要手机能读 `D:\Picutres\电脑截图`（手机上不存在）→ 只能同步/内置 PC 生成的 `screenshot-dates.json` 映射，属额外数据管道；EXIF 需在 RN 侧或原生解码。编辑模式（ProseMirror）的脚注如果要显示，需要另做装饰层。
   - 工作量判断：中～大；如果只想要「标题里已有日期的图片在阅读模式显示脚注」则明显更小。建议先确认手机端是否需要该功能再立项。

4. **搜索时匹配笔记本（folder-children 1.6.0，2026-12-28 稍早）** — 小而独立，可选。
   - PC：搜索框输入时，在笔记搜索结果上方列出标题匹配的笔记本（最多 30、带上级路径），点击跳转并清空搜索。
   - Android 现状：文件夹卡片（v2 头部内嵌子文件夹）和搜索范围切换（v5）已有；搜索页没有“匹配的笔记本”列表，手机构建也未升级 folder-children 1.6.0 的这段逻辑。
   - 移植：在 `SearchScreen` 用现有 Redux `folders` 做标题匹配并渲染可点击卡片即可，不依赖插件框架；小～中工作量，可独立做。

5. **复制图片到系统剪贴板（`copy-image-clipboard` v2，2026-12-29/31）** — 低优先级，可选。
   - PC：右键复制 WebP→PNG 回退；Ctrl+C 只写 `image/png`；内部粘贴复用原资源。
   - Android：长按菜单已提供「分享」，分享到聊天/其他 App 已覆盖多数使用场景；把图片写入 Android 剪贴板需要原生 `ClipboardManager`/content URI + FileProvider，且跨 App 粘贴兼容性因系统而异。桌面 Ctrl+C/Cut 的键位逻辑不适用。除非用户明确需要，暂不建议投入。

6. **人物相册（`local.joplin.people` v1.2.0，2027-01-01）** — 不是可合入项，属于新 App 功能。
   - 现状：`manifest`/README 明确是桌面端本地插件，读取本机人脸索引/缩略图缓存，用桌面自定义面板渲染照片墙/时间线；Android 上没有办法直接安装，且人脸索引、缩略图缓存与面板架构都是桌面插件 API/布局。
   - 若要手机端也有“人物照片墙”，应在 Android 原生做单独页面并同步/内置索引与缩略图，工作量大，与“近期 PC 改动合入”不是同一类。

### D. 纯桌面 / 架构专属，Android 不适用

| PC 改动 | 原因 |
|---|---|
| `custom-titlebar`、`secondary-window-topbar`、`topbar-layout-reserve`、`topbar-scroll-clip`、`soft-card-theme`、`secondary-window-topbar-css` | Electron 窗口/菜单栏/自绘顶栏/桌面 CSS；Android 是原生 RN，无这些层。 |
| `context-menu`、`image-rotate-menu` 的菜单图标部分、`open-containing-folder` 插件 | 桌面右键菜单专属；Android v22 用笔记页「…」菜单实现副本类操作，长按菜单已有自己的项。 |
| TinyMCE/桌面编辑器专属：`ime-fix`、`editor-trailing-paragraph` v9、`checklist-clipboard`、`table-resize-fix`、`table-compact-css`、`hr-compact-css`、`empty-list-items`、`preserve-inline-styles`（PC 端）、`copy-image-clipboard` 的编辑器事件部分 | Android 富文本编辑器是 ProseMirror（另有 js-draw 图片编辑器），没有 TinyMCE DOM、Turndown、CodeMirror 6；桌面补丁代码不能移植。是否在 Android 有同类 bug 需个别实测，不能由 PC 修复直接推断。 |
| `search-index-selfheal`、`crypted-cleanup` | 依赖 PC 主进程的 `SearchEngine.syncTables_()` / `ResourceService.maintenance()` 与桌面 SQLite/缓存布局；Android 没有这些模块/维护钩子。它们解决的是 PC 端数据层问题，Android 不适用。 |
| `auto-update-disabled`、`drawing-dialog-topbar-drag-fix`、`drawing-l10n-zh`、`drawing-exit-ux` | PC 设置与桌面 Electron 插件（Freehand Drawing）的汉化/窗口行为；Android 自带 js-draw 编辑器与本地化路径，不共享这些脚本。 |
| `zh-cn-translation` 的 asar 注入脚本、`notelist-dynamic-asar`、`notelist-thumb`、`image-date-resources` 等 `app.asar` 包裹层 | PC 专有的 app.asar 注入实现；Android 只需（且已经）按相同行为在自己的源码实现。 |
| 数据/运维类：无损 WebP 二次转 q85、watcher 规则改全 q85、16,493 张手机 USB 直传、图片/文件夹图标数据、人脸识别试点、健康/照片审计、PC 备份清理 | 不是应用 UI/功能代码；资源数据已由 PC/手机同步或直传处理，无需再“合入 APK”。 |

### E. 顺手记录（非本轮重点）

- `folder-children` 1.6.0 的“搜索框匹配笔记本”见 C-4；其余 1.6.0 的桌面内嵌布局 Android 不套用（Android 继续用已验的 v2 头部文件夹卡片 / folder-children 1.1.0 面板）。
- `image-viewer` 的“删除当前图片”是**只移除正文引用、不删资源文件**；Android 若实现必须保持同样语义（并考虑撤销/同步）。
- PC 的 `notelist-card-meta` 的 `title` 拆分与 hover 在手机不可用，v44 不模仿；如果以后 iPad/横屏需要，可在可点击的元数据上加无障碍说明或长按提示，目前不做。

## 建议

1. 先把 **v44（卡片元数据）** 在中文模拟器已通过的基础上交付；待用户确认后只做一次实体手机同签名覆盖安装并核对哈希。
2. 下一批若继续合 PC 改动：优先评估 **图片全窗口查看器** 与 **图片一键旋转 90°**（两者都能在中文模拟器完整验收，不依赖真机）；**图片日期脚注**先确认手机是否需要（并接受仅阅读模式/需同步截图日期映射的边界）；**搜索匹配笔记本**是低成本独立项。
3. 不建议把时间花在：在 Android 上复刻桌面顶栏/主题/右键菜单/TinyMCE 补丁，或强装 Note list Preview / 人物相册等桌面插件。
