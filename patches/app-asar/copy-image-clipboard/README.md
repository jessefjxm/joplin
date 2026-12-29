# 复制图片到系统剪贴板修复（2026-12-29 晚）

## 现象

在富文本编辑器里选中图片复制后：
- 笔记内部（Joplin）可以粘贴；
- 剪贴板里没有实际图片（`clipboard.readImage()` 为空 / 系统剪贴板只有 HTML），其他程序无法粘贴为图片。
- 右键菜单「复制图片」对 WebP 资源也写不出图片。

## 根因（实测）

1. **Ctrl+C / Cut**：`TinyMCE.tsx` 的 `onCopy/onCut` 走 `copyHtmlToClipboard`，只写 `text/html` + `text/plain`，不写 image 格式。内部粘贴靠 HTML 里的 `file:///.../resources/<id>.webp` 重新映射资源，所以 Joplin 内能粘贴；其他程序只拿到 HTML，无法粘贴图片。
2. **右键「复制图片」**：`contextMenu.ts` 的 `copyImage` 用 `bridge().createImageFromPath()` / Electron `nativeImage.createFromPath()` 读资源。对 WebP 返回空图（`isEmpty()===true`，`size=0×0`），`clipboard.writeImage(空图)` 不会产生图片格式。Joplin 里绝大多数图片资源是 WebP，所以这个菜单基本失效。
3. 如果只给 Ctrl+C 增加 `image/png` 而不管内部粘贴：`getResourcesFromPasteEvent` 会把剪贴板图片当新文件挂载，产生重复资源（已实测：HTML+image、空文本时会多一个新 PNG 资源；文本非空时仍可能多出孤儿资源）。需要让粘贴检测识别 HTML 已引用 Joplin 资源时跳过图片资源挂载。

## 修复（app.asar 本地补丁 `copy-image-clipboard`）

补丁脚本：`work/copy-image-clipboard-20261229/patch-copy-image.mjs`（标记 `/* joplin-copy-image-clipboard v1 */`）；打包脚本：`build-asar.mjs`。

- 追加全局辅助函数（app 渲染进程）：
  - `__joplinImageFileToNativeImage(path)`：先用 `nativeImage.createFromPath`；空图时读文件字节，用 `createImageBitmap` + canvas 转 PNG，再用 `nativeImage.createFromDataURL`。
  - `__joplinCopyImageFileToClipboard(path)`：右键「复制图片」调用；成功写完 image/png。
  - `__joplinImageFromHtml(html)`：复制 HTML 里恰好一张本地 `file:` 图片时，将其转成 NativeImage；`__joplinHtmlHasJoplinResource(html)` 检测 `/resources/<32hex>.<ext>` 引用。
- `copyHtmlToClipboard` 改为 async：在原有 `{text, html}` 之外，如果 HTML 恰好包含一张本地图片，追加 `image`（Electron `clipboard.write({text, html, image})`），同时保留 HTML/text。
- `TinyMCE.tsx` 的 `onCopy` / `onCut` 改为 `await copyHtmlToClipboard(...)`（先同步 `preventDefault`），确保 Ctrl+C / Cut 也写入 image/png。
- `contextMenu.ts` 的 `copyImage` 改为调用 `__joplinCopyImageFileToClipboard(resourcePath)`，WebP 走 canvas 回退。
- `getResourcesFromPasteEvent`：若当前剪贴板 HTML 已引用 Joplin 资源，直接返回 `[]`，不让 `image/png` 再生成新资源；`shouldPasteResources` 也同步优先 HTML。
- 补丁后 `app.asar`：`3da80464a94833b7fe75af08e7bc3d4345e8d7e6e8a1b07b5881e6ff082328a6`（基线 `3fdafd9e…`；文件清单无增删）。
- 正式 Joplin 已安装并重启，日志/剪贴板实测见下；`check-local-mods` **38/38**。

## 验证（隔离 profile + 当前正式 profile 检查）

- 隔离实例选中 WebP 图片按 Ctrl+C：剪贴板格式 `text/plain, text/html, image/png`，`clipboard.readImage()` 非空，尺寸 1920×1080（另一张 1200×750）。
- 直接调用 `__joplinCopyImageFileToClipboard(WebP路径)`：返回 `true`，剪贴板格式 `image/png`，`1200×750`，PNG 725,870 bytes。
- 带 image/png 的剪贴板在 Joplin 里 Ctrl+V：图片数 2→3，资源总数 35608→35608 不变，粘贴出的引用仍是原资源 ID `754d9cf0…`（不重复创建资源）。
- 对照：未加 `getResourcesFromPasteEvent` 跳过逻辑前，粘贴一次会多出 1 个 PNG 资源（35607→35608），已作为根因验证记录。
- 正式 profile：`check-local-mods` 检查到补丁标记；当前正式 asar 为 `3da80464…`；剪贴板测试后已恢复用户原剪贴板图片（660×192）。

## 边界

- 只对“恰好一张本地图片”的复制追加 image/png；复制多张图片或纯文本时保持原样（多张图片粘贴到外部程序仍只拿到 HTML/text，需要时可另做多图处理）。
- 右键「复制图片」对 WebP/PNG/JPEG 走统一路径；SVG 等 `createImageBitmap` 不支持的格式仍可能失败（原有能力范围）。
- 本次没有改插件源码，也没有改数据库/同步；只改了 app.asar。

## 回滚与清理

- 回滚：停 Joplin，把 `backup/app.asar-before-copy-image.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启。
- 保留：`README.md`、`patch-copy-image.mjs`、`build-asar.mjs`、`build-report.json`、`backup/app.asar-before-copy-image.asar`（回滚用）。
- 已回收：隔离 profile/userdata/tmp、解包源码目录（`src`、`src-verify`）、候选 asar 及其 `.asar.unpacked`、测试日志/剪贴板备份图；测试 app 副本已逐文件回收，仅剩 `test-app/resources/app.asar`（218.83 MB）被某进程占用而暂时无法回收（其余文件/目录已清理，未强杀占用进程）；正式 profile 和用户数据未改。
- 已同步 git 仓库（见文档 `docs/copy-image-clipboard-20261229.md`）。
