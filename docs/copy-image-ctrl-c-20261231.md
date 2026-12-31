# 复制图片到系统剪贴板修复（2026-12-29 晚；2026-12-31 升级 v2）

## v2（2026-12-31）：Ctrl+C 直接选中图片时只写 image/png，和右键「复制图片」一致

### 现象（用户反馈）

- 在富文本编辑器里右键图片 → 「复制图片」，其他应用能把它当图片粘贴。
- 在富文本编辑器里直接点击选中图片按 Ctrl+C，其他应用不按图片识别（虽然剪贴板里其实有 image/png）。

### 根因

v1 的 Ctrl+C 写的是 `{text, html, image}` 三种格式：text 是 `![](file:///…)` 的 Markdown，html 是 `<img src="file:///…">`，image 是 PNG。部分目标应用会优先读取 text/html，于是粘贴成文字/HTML 而不是图片；右键「复制图片」只写 image/png，所以它能识别。

### 修复（app.asar 本地补丁 `copy-image-clipboard` v2）

补丁脚本：`work/copy-image-clipboard-20261229/patch-copy-image.mjs`（标记 `/* joplin-copy-image-clipboard v2 */`）；打包脚本：`build-asar.mjs`。脚本可从上游未打补丁的包或已打 v1 的包生成 v2。

- `copyHtmlToClipboard`：复制内容清理后**只有一张本地图片、没有文字/链接/表格等其它内容**时，调用 `clipboard.writeImage(image)` **只写 image/png**（不再写 text/html）；同时把 `{resourceId, path, dataUrl}` 记到 `window.__joplinLastImageCopy`。混有文字/链接的选区仍按 v1 写 `{text, html, image}`。
- `getResourcesFromPasteEvent`：当剪贴板只有 image 格式、且图片 `toDataURL()` 与最近复制的图片一致、原资源文件仍存在时，直接返回 `![](:/<原资源 id>)`，在 Joplin 内粘贴复用原资源，不新建重复资源；否则走原逻辑（新建资源）。
- helper 新增 `__joplinPrepareImageCopy(html)`（返回 `{image, resourceId, path, imageOnly}`）和 `__joplinClipboardReusesLastImage()`；保留 `__joplinImageFromHtml` 兼容。
- 正式 `app.asar` sha256 `813dbd5d07293994dc7a0abdb883fd49cac0c1056795725b49c1785e3acc8884`（基线 `901202ee…`，7,653 文件条目无增删）；已安装并重启，`check-local-mods` **39/39**。

### 验证（2026-12-31，隔离 test-app + test profile，正式 profile 只检查）

- 点击选中 705×520 WebP 图片按 Ctrl+C：Electron `clipboard.availableFormats()` 只有 `image/png`；Windows 剪贴板格式 `PNG, Format17, Bitmap, System.Drawing.Bitmap, DeviceIndependentBitmap`，与右键「复制图片」完全一致（v1 还带 `HTML Format, UnicodeText, System.Text`）。
- 紧接着在 Joplin 富文本里 Ctrl+V：插入的第二张图仍是原资源 ID `322e2de468a24924a442d2878808801d`；`resources` 目录 8→8，无新增资源（未生成重复资源）。
- `__joplinPrepareImageCopy` 分类验证：`<img>` 与 `<p><img></p>` → `imageOnly:true`；`<p>hello <img> world</p>` → `imageOnly:false`（走 v1 混合格式）。
- 正式 profile 重启后：`41184/ping` 返回 `JoplinClipperServer`，插件 onStart 正常，同步恢复；测试用剪贴板已还原为用户原图（1920×1080）。
- 未能验证项：没有对具体某个第三方应用做自动化粘贴回归（不是所有应用都对混合格式表现一致）；本次让 Ctrl+C 的剪贴板格式集合与已确认可用的右键「复制图片」完全一致。

### 边界

- 只对“恰好一张本地图片且选区无文字/链接/表格等其它内容”的复制/剪切改为 image-only；复制多张图或图文混排保持原有 text/html/image 行为。
- 右键「复制图片」对 WebP/PNG/JPEG 走统一路径；SVG 等 `createImageBitmap` 不支持的格式仍可能失败。
- 在 Joplin 内粘贴时依赖 `window.__joplinLastImageCopy`（同一窗口、同一会话）；跨窗口粘贴会走原逻辑新建资源。

### 回滚与清理

- 回滚：停 Joplin，把 `work/copy-image-ctrl-c-20261231/backup/app.asar-before-copy-image-v2.asar`（sha256 `901202ee…`）复制回 `D:\Program\Joplin\resources\app.asar`，重启。
- 保留：`work/copy-image-ctrl-c-20261231/` 下的 `README.md`、`build-report.json`、`backup/`（v2 前正式 asar 与 bundle，回滚用）；已安装的 v2 asar 在正式目录。`work/copy-image-ctrl-c-20261231/test-app`、测试 profile/userdata、解包树、候选 asar、剪贴板备份与测试脚本已全部送回收站；旧的 `work/copy-image-clipboard-20261229/test-app` 一并回收。

## v1（2026-12-29 晚）：WebP 右键复制 + Ctrl+C 附带 image/png

### 现象

在富文本编辑器里选中图片复制后：
- 笔记内部（Joplin）可以粘贴；
- 剪贴板里没有实际图片（`clipboard.readImage()` 为空 / 系统剪贴板只有 HTML），其他程序无法粘贴为图片。
- 右键菜单「复制图片」对 WebP 资源也写不出图片。

### 根因（实测）

1. **Ctrl+C / Cut**：`TinyMCE.tsx` 的 `onCopy/onCut` 走 `copyHtmlToClipboard`，只写 `text/html` + `text/plain`，不写 image 格式。内部粘贴靠 HTML 里的 `file:///.../resources/<id>.webp` 重新映射资源，所以 Joplin 内能粘贴；其他程序只拿到 HTML，无法粘贴图片。
2. **右键「复制图片」**：`contextMenu.ts` 的 `copyImage` 用 `bridge().createImageFromPath()` / Electron `nativeImage.createFromPath()` 读资源。对 WebP 返回空图（`isEmpty()===true`，`size=0×0`），`clipboard.writeImage(空图)` 不会产生图片格式。Joplin 里绝大多数图片资源是 WebP，所以这个菜单基本失效。
3. 如果只给 Ctrl+C 增加 `image/png` 而不管内部粘贴：`getResourcesFromPasteEvent` 会把剪贴板图片当新文件挂载，产生重复资源（已实测：HTML+image、空文本时会多一个新 PNG 资源；文本非空时仍可能多出孤儿资源）。需要让粘贴检测识别 HTML 已引用 Joplin 资源时跳过图片资源挂载。

### 修复（v1）

- 追加全局辅助函数：
  - `__joplinImageFileToNativeImage(path)`：先用 `nativeImage.createFromPath`；空图时读文件字节，用 `createImageBitmap` + canvas 转 PNG，再用 `nativeImage.createFromDataURL`。
  - `__joplinCopyImageFileToClipboard(path)`：右键「复制图片」调用；成功写完 image/png。
  - `__joplinImageFromHtml(html)`：复制 HTML 里恰好一张本地 `file:` 图片时，将其转成 NativeImage；`__joplinHtmlHasJoplinResource(html)` 检测 `/resources/<32hex>.<ext>` 引用。
- `copyHtmlToClipboard` 改为 async：在原有 `{text, html}` 之外，如果 HTML 恰好包含一张本地图片，追加 `image`。
- `TinyMCE.tsx` 的 `onCopy` / `onCut` 改为 `await copyHtmlToClipboard(...)`（先同步 `preventDefault`）。
- `contextMenu.ts` 的 `copyImage` 改为调用 `__joplinCopyImageFileToClipboard(resourcePath)`，WebP 走 canvas 回退。
- `getResourcesFromPasteEvent`：若当前剪贴板 HTML 已引用 Joplin 资源，直接返回 `[]`；`shouldPasteResources` 也同步优先 HTML。
- v1 补丁后 `app.asar`：`3da80464a94833b7fe75af08e7bc3d4345e8d7e6e8a1b07b5881e6ff082328a6`（基线 `3fdafd9e…`）。

### v1 验证

- 隔离实例选中 WebP 图片按 Ctrl+C：剪贴板格式 `text/plain, text/html, image/png`，`clipboard.readImage()` 非空，尺寸 1920×1080（另一张 1200×750）。
- 直接调用 `__joplinCopyImageFileToClipboard(WebP路径)`：返回 `true`，剪贴板格式 `image/png`，`1200×750`。
- 带 image/png 的剪贴板在 Joplin 里 Ctrl+V：资源总数不变，粘贴出的引用仍是原资源 ID，不重复创建资源。
