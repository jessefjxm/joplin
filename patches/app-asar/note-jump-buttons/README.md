# PC 端笔记内“跳到顶部/跳到底部”按钮 + TinyMCE 工具栏溢出提示汉化

2026-12-23。通过 `app.asar` 本地补丁实现；不改数据库、同步和 profile 设置。

## 改动

1. 笔记面板（标题 + 正文区域 `.note-editor-wrapper`）右下角悬浮两个小圆按钮 `↑` / `↓`，提示文字为“跳到顶部/跳到底部”：
   - 富文本编辑器（TinyMCE）：滚动其 `iframe.tox-edit-area__iframe` 的文档；
   - Markdown 编辑器（CodeMirror）：滚动 `.cm-scroller`；
   - Markdown 查看器（`.viewer iframe.noteTextViewer`）：向查看器 iframe 发送 `setPercentScroll` 消息（0/1），兼容其独立滚动容器 `#joplin-container-content`；
   - 用 `MutationObserver` 在笔记面板创建/切换时自动挂载，多次切换不会重复添加。
2. 富文本工具栏溢出按钮（`...`）的英文提示 `Reveal or hide additional toolbar items` 补进 TinyMCE `zh_CN` 语言包，显示为“展开或收起更多工具栏按钮”。

实现文件：

- `utils/window/eventHandlerOverrides.js` 末尾追加 `joplin-note-jump-buttons v1` 脚本（app.asar 内路径 `utils\window\eventHandlerOverrides.js`）；
- `vendor/lib/tinymce/langs/zh_CN.js` 增加翻译键（app.asar 内路径 `vendor\lib\tinymce\langs\zh_CN.js`）。

脚本：

- `patch-pc-jump.mjs`：幂等地写入上面两处改动；备份位于 `backup/`；
- `build-asar.mjs`：重打包并校验文件列表无增删；
- `test-asar-entry.mjs`：排查 asar 条目路径用（Windows 打包的条目需用反斜杠）；
- 本次构建产物：`app-3.7.27-jump-buttons.asar`。

## 当前安装状态

- 正式 `app.asar` SHA-256：`4521137af9ef80574b5c675029b6c9ab4a90daa4e439ca4431ccde7da1dba1fc`
- 大小：229,409,313 字节；条目 7,653（与上一版一致）
- 修改前备份：`backup/app.asar-before-jump-20261223.asar`（SHA-256 `989ebb8d…`）
- `work/local-mods/registry.json` 新增 `note-jump-buttons`，`check-local-mods` 21/21 通过
- 已安装并重启正式 Joplin，剪藏 API `ping` 返回 `JoplinClipperServer`

## 验证

- 隔离测试实例（独立 profile / alt-instance-id / CDP）：
  - Rich Text 笔记：按钮出现，点 ↓ 后 TinyMCE iframe 文档 `scrollTop` 由 0 变为 1100（到底），点 ↑ 回到 0；
  - Markdown 编辑器：点 ↓ 后 `.cm-scroller.scrollTop` 由 0 变为 1106，点 ↑ 回到 0；
  - Markdown 查看器：单独显示 viewer 时，点 ↓ 后 iframe 内 `#joplin-container-content.scrollTop` 由 0 变为 1536（到底），点 ↑ 回到 0；
  - 工具栏溢出按钮的 `aria-label` 实测显示“展开或收起更多工具栏按钮”。
- 正式 `check-local-mods` 21/21。

## 限制

- 按钮只覆盖笔记正文区域，不改变标题栏；不会滚到插件/外部编辑器内部。
- 查看器滚动依赖其 iframe 内部消息协议；Joplin 升级后若查看器协议改变需同步调整。
- Joplin 自动更新已关闭；若将来升级本体，先按 `本地魔改事项.md` 重做本补丁（脚本见上）。

## 回滚

停 Joplin，将 `backup/app.asar-before-jump-20261223.asar` 覆盖到 `D:\Program\Joplin\resources\app.asar`，重启即可；同时可从 registry 删除 `note-jump-buttons`。

## 补充（2026-12-23 20:55）：桌面语言包补全

- 桌面 GUI 的 zh_CN 表（main-html.bundle.js 内嵌）审计：1854/1854 键，无缺失；PC 搜索框 placeholder 为“搜索……”，与左侧“全局”按钮同为 26px 高度；原搜索框高度问题实际在手机端（已随 v10 修复）。
- 单独补全 `locales/zh_CN.json` 的 83 个缺失键（CLI/主进程用），以及 `Search notes, notebooks...` 与 `Use own sort order`。
- 重打包并安装：`app.asar` SHA-256 更新为 `4521137af9ef80574b5c675029b6c9ab4a90daa4e439ca4431ccde7da1dba1fc`；修改前备份 `backup/app.asar-before-i18n-20261223.asar`；registry 21/21。


