# 图片右键旋转 90° + 笔记区右键菜单图标（2026-12-29）

## 结论：没有现成插件，采用本地 `app.asar` 补丁

- Joplin 官方论坛（[Desktop image editor inside Joplin?](https://discourse.joplinapp.org/t/desktop-image-editor-inside-joplin/48255)）说明桌面端没有内置图片编辑器，现有回答只建议用外部编辑器，或用 Freehand Drawing 绘图插件把图片贴到画布上再旋转；没有可用的“右键图片 → 左转/右转 90°”插件。
- 常见插件 API 只能追加 `EditorContextMenu` 文本项，不能给原生菜单加图标、也不能稳定地原地更新资源文件，因此直接做本地 `app.asar` 补丁（沿用现有右键菜单图标机制）。

## 功能

### 1. 图片右键菜单：向左旋转 90° / 向右旋转 90°

- 生效范围：**富文本编辑器（TinyMCE）**和**Markdown 编辑器（CodeMirror）**的图片右键菜单；共享 `NoteEditor/utils/contextMenu.ts` 的 `menuItems`，所以两种编辑器都出现。
- 菜单位置：「复制图片」之后、「复制链接地址」之前；仅对带资源 ID 的图片（`ContextMenuItemType.Image && resourceId`）显示。
- 行为：
  - 直接读取 `profile/resources/<id>.<ext>`，用 Chromium 的 `createImageBitmap` + `<canvas>` 旋转 90°，写回**同一个资源文件**（保持原格式和扩展名：`image/png`、`image/jpeg`（含 `image/jpg`）、`image/webp`）。
  - 调用 `Resource.updateResourceBlobContent(id, tempFile)` 更新 DB 的 `size`、`updated_time`、`blob_updated_time`，所以 WebDAV/E2EE 同步会把它当作新 blob 上传；随后删除临时文件。
  - 通过 `ResourceEditWatcher.instance().eventEmitter_.emit('resourceChange', {id})` 触发界面刷新：
    - 富文本（TinyMCE）由 `useFormNote` 重取 `resourceInfos` 后重新渲染图片 URL；PNG/JPEG/WebP 的 URL 带 `?t=updated_time`，因此不会命中旧缓存。
    - Markdown 编辑器（CodeMirror）由 `CodeMirror.tsx` 监听 `ResourceChange` 并调用 `onResourceChanged()` 刷新图片。
- **WebP MIME 修正**：Joplin 3.7.27 的 `isImageMimeType` 列表缺少 `image/webp`，导致 WebP 资源 URL 不带 `?t=updated_time`，旋转后界面仍显示缓存旧图（本库 3.5 万+ 图片绝大多数是 WebP）。补丁把 `image/webp` 加进该列表（`"image/vnd.xiff","image/webp"]`），URL 刷新和按图片渲染的行为都恢复正常。
- 不支持的类型（`image/svg+xml`、`image/gif`、`image/bmp` 等）点击时会弹出中文提示「无法旋转图片：此图片类型不支持旋转。」，不修改文件。
- 不支持/注意事项：
  - 旋转会重新编码图片：JPEG/WebP 使用质量 0.92（每次旋转会有损重编码）；PNG 无损；EXIF 元数据不会保留；GIF 动图/动画 WebP 不支持（目前按静态首帧处理会被拦下的是 GIF，WebP 动图会被当作静态图重编码，属已知边界）。
  - 只改本地资源文件与 DB 元数据；要等正常同步把新 blob 传到其他设备。
  - 旋转作用于资源本身，所有引用该资源的笔记都会看到旋转后的图；没有单独“撤销”按钮（只能反向再转，或从同步历史/备份恢复资源）。

### 2. 笔记区右键菜单图标

- 在以下三个菜单弹出位置调用现有 `window.__joplinApplyMenuIcons(menu)`：
  - TinyMCE `showContextMenu`（富文本菜单：图片菜单、文本菜单、链接菜单、插件菜单）。
  - CodeMirror `showResourceContextMenu`（Markdown 图片/附件菜单）。
  - CodeMirror `onContextMenu` 文本菜单。
- `work/context-menu/context-menu-inject.js` 的 `byLabel` 为所有内置菜单项补充中英文标签映射（打开……/另存为……/另存为 SVG、PNG/在文件夹中展示文件/识别手写内容/查看 OCR 文本/创建无障碍文档/复制路径到剪贴板/复制图片/向左·向右旋转 90°/剪切/复制/粘贴/粘贴为文本/粘贴为 Markdown/编辑/添加到字典/忽略），并补回原有 `duplicateNoteWithoutImages: 'image-off'` 映射（原共享 inject 文件缺这一行，bundle 里原有；本次在共享源里补齐，防止重打时“创建无图副本”丢图标）。
- 新增 9 枚图标（32×32 PNG，Font Awesome 5 Solid 24px 字体渲染，颜色 `#4B5C7A`，运行时缩到 16×16）：`redo`、`save`、`file-image`、`clipboard`、`cut`、`paste`、`universal-access`、`robot`、`book`；源文件在 `icons/`，已同步到 `work/context-menu/icons/`。

## 改动文件与标记

- `src/`（从安装前正式 `app.asar` 解包并用补丁脚本修改后的树；当前已安装包的等价源）
- 补丁脚本：`patch-rotate-and-menu-icons.mjs`（在已含 titlebar/context-menu 等前面全部补丁的当前版本解包树上运行；幂等）
- 打包脚本：`build-asar.mjs`（与正式包相同的 unpackDir，校验文件列表 7,653 条无增删）；`build-report.json` 记录产物。
- `update-inject.mjs`：把新图标数据和标签映射写入共享 `work/context-menu/context-menu-inject.js`（一次性工具，保留备查）。
- 注入源码：`work/context-menu/context-menu-inject.js`（已更新）、`work/context-menu/README.md`（补充说明）
- bundle 标记：
  - `/* joplin-rotate-image-menu v1 */`、`JoplinRotateImageResource`、`rotateImageLeft`、`rotateImageRight`
  - `/* joplin-note-menu-icons v1 */`（三处 popup 前）
  - zh_CN 表：`"Rotate left 90°":["向左旋转 90°"]`、`"Rotate right 90°":["向右旋转 90°"]`、`"This image type does not support rotation.":["此图片类型不支持旋转。"]`、`"Could not rotate image:":["无法旋转图片："]`
  - WebP 修正：`"image/vnd.xiff","image/webp"]`
  - 图标数据/映射更新后的 `/* >>> Joplin context menu icons >>> */` 块

## 验证（隔离实例，中文 zh-CN）

测试环境：ASCII 路径程序副本 `D:/Program/Temp/joplin-rotate-test-20261229`（硬链接正式程序文件 + 新 asar）＋独立测试 profile `test-profile`（新库，`sync.target=0`，`api.port=41185`，locale `zh_CN`）；测试数据：新建笔记「旋转图片测试」内含 80×40 四色 PNG/WebP/JPEG 图片和一段文字。证据文件：`verify-*.json`、`test-resources.json`。

1. **TinyMCE 图片右键菜单**（`verify-mce-menu.json`、早前探测输出）：菜单项顺序为 打开……/另存为……/在文件夹中展示文件/识别手写内容/查看 OCR 文本/创建无障碍文档/复制路径到剪贴板/复制图片/**向左旋转 90°/向右旋转 90°**/粘贴/粘贴为文本；所有 normal 项 `hasIcon=true`。
2. **TinyMCE 文本右键菜单**：粘贴、粘贴为文本均带图标（无选区时剪切/复制按 Joplin 原逻辑不启用；CodeMirror 文本菜单已验证剪切/复制带图标）。
3. **CodeMirror 图片/文本菜单**（`verify-cm-menus.json`）：图片菜单含全部图片项 + 两个旋转项 + 剪切/复制/粘贴/粘贴为 Markdown，所有 normal 项 `hasIcon=true`；文本菜单 4 项均带图标。
4. **旋转直接验证**：
   - 向右旋转 PNG：80×40 → 40×80，像素方位正确（左上蓝、右上红、左下黄、右下绿）；DB `size/updated_time/blob_updated_time` 更新；TinyMCE `<img>` 的 `?t=` 更新且 `naturalWidth×naturalHeight` 变为 40×80。
   - 向左旋转 WebP：80×40 → 40×80，仍为 WEBP；`image/webp` 修正后 URL `?t=` 更新，TinyMCE 与 CodeMirror 编辑器内图片均刷新到新尺寸。
   - 向右旋转 JPEG：80×40 → 40×80，仍为 JPEG；方向正确。
   - CodeMirror 菜单点击「向右旋转 90°」后，图片 URL 的 `?r=`/内容刷新，显示尺寸同步变化（`verify-rotate-cm.json`：40×80 → 80×40，磁盘 PNG 80×40）。
5. **笔记卡片区回归**（`verify-notelist.json`）：原有中间卡片右键菜单 11 个可点击项（含「创建无图副本」）全部有图标，无图标缺失；「创建无图副本」图标映射已恢复。
6. **正式安装后**：`check-local-mods.mjs` 32/32 通过（与并发 `image-date-footer` 合入后再加 2 项，最终 34/34 全通过）；Joplin 启动后 `41184/ping` 200，10:25:50、10:31:24 同步完成 `Operations completed` 为空；正式 asar 最终 sha256 `894a886c…`。

## 正式安装与回滚

- 安装前（2026-12-29 10:22，已用 Ctrl+Q 正常退出）备份在 `backup/`：
  - `app.asar-before-rotate-menu-20261229.asar`（sha256 `018249be…`，原正式包）
  - `database-before-rotate-menu-20261229.sqlite`、`settings-before-rotate-menu-20261229.json`
- 安装包：`app-3.7.27-rotate-menu.asar`，合并版 sha256 `894a886cfa96db7032bc84b8671ef697c2c0223495cd8f61a00e1f79cc4e5594`，229,440,606 字节；已覆盖 `D:/Program/Joplin/resources/app.asar` 并重启（`--profile D:/Program/Joplin/JoplinProfile`）。
- **并发合并说明**：安装期间另一会话（`work/image-date-footer-20261229`）也在改同一份 `app.asar`，其 10:18 构建的 `90ef2a82…` 曾把本补丁覆盖掉。现已在 `src` 上同时打入对方的 `/* joplin-image-date-resources v1 */` 补丁后重新打包（`894a886c…` 同时含两方标记），并把本补丁也打进了对方的 `work/image-date-footer-20261229/src`，双方后续从该源树重打包都会保留两者。合并前的对方包备份为 `backup/app.asar-before-rotate-menu-merge-20261229.asar`（`90ef2a82…`，仅含对方补丁）。
- 回滚：停 Joplin（Ctrl+Q），把 `backup/app.asar-before-rotate-menu-20261229.asar` 复制回 `D:/Program/Joplin/resources/app.asar`，重启（会同时回到原始 2026-12-28 包；如果只想回退本功能但保留 `image-date-footer`，用 `backup/app.asar-before-rotate-menu-merge-20261229.asar`）。
- 升级 Joplin 后重做：先跑前面全部补丁（见 `本地魔改事项.md`），确认 `work/context-menu/context-menu-inject.js` 为最新（含 `duplicateNoteWithoutImages` 映射和全部新标签），在解包树运行：
  ```powershell
  $env:ROTATE_SRC = '<当前版本解包目录>'
  node work/image-rotate-menu-20261229/patch-rotate-and-menu-icons.mjs
  node work/image-rotate-menu-20261229/build-asar.mjs   # 先设 ROTATE_DEST 或按输出替换正式包
  ```
  （本脚本的字符串锚点来自 3.7.27 的经过前面补丁的 `main-html.bundle.js`，升级后需重新核对锚点。）

## 清理记录（2026-12-29 10:31 已执行）

已送回收站：
- `work/image-rotate-menu-20261229/src/`（305 MB 解包树）、`test-profile/`（5.7 MB）、`test-fixtures/`、`app-3.7.27-rotate-menu.asar.unpacked/`（构建临时解包目录）、截图 `screen-*.png`、探测/CDP/关闭生产用的临时脚本、`check-tmp.json`、`probe*.js`、文本转储等。
- `D:/Program/Temp/joplin-rotate-test-20261229/`（测试程序副本，硬链接，目录表观 785 MB；其中 270 个文件直接回收，剩余 20 个被运行中的正式 Joplin 占用的文件在其退出后回收；`resources/app.asar` 一度被 DSH 主进程的残留读句柄（pid 29908, handle 1916）占用，用 NtQuerySystemInformation/DuplicateHandle 定位并关闭该句柄后回收，未强杀 DSH/正式 Joplin）。
- `D:/Program/Temp/joplin-rotate-userdata-20261229/`（1.9 MB）。

任务目录由约 1.3 GB 降到约 889 MB，只保留：`README.md`、补丁/打包/注入更新脚本、`build-report.json`、`icons/`（9 枚新图标源图）、`verify-*.js/json` 与 `test-resources.json`（验证证据）、`app-3.7.27-rotate-menu.asar`（合并版安装包，229 MB）、`backup/`（原包 219 MB、合并前对方包 219 MB、DB 212 MB、settings、注入与 bundle 备份，约 670 MB）。`src/` 可按 `backup/app.asar-before-rotate-menu-20261229.asar` 重新解包并重跑补丁脚本重建；保留 `backup/` 供回滚。