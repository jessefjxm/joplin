# 图片日期脚注：删除图片后空脚注残留修复（2026-12-29 晚）

## 现象与原因

- 在富文本（TinyMCE）里删除一张图片后，图片本身消失，但底部的日期/来源条还在。
- 原因是：日期/来源文字虽然由 CSS `::before` / `::after` 生成，但外面包的 `<span class="joplin-image-date-frame" data-date data-source>` 是真实 DOM；TinyMCE 删除 `<img>` 后留下了空的 wrapper，伪元素仍然按 data 属性显示。
- 不是笔记正文被写入了日期（DB 里没有 `joplin-image-date-frame`），是编辑器里的空壳；修复前只在当前编辑会话里残留，直到重新渲染/切换。

## 修复（插件 v1.1.1）

- 新增 `tinyMceCleanup.js`，通过 MarkdownIt 内容脚本 `assets()` 以 `application/javascript` 资源挂载；TinyMCE 的 `loadDocumentAssets` 会把它加载进编辑区 iframe。
- 脚本用 `MutationObserver` 监听编辑区：只要 `.joplin-image-date-frame` 的直接子元素里没有 `IMG`，就移除整个空 wrapper；初始化时也清理一次。
- 同时加 CSS 兜底：
  ```css
  .joplin-image-date-frame:not(:has(> img)) { display: none !important; }
  ```
  即使清理脚本尚未运行，空壳也不会显示日期条。
- `manifest.json` 版本 `1.1.0` → `1.1.1`；`build.py` 打包文件加入 `tinyMceCleanup.js`。
- 本次没有改 app.asar；仅替换正式 profile 的插件并重启（旧版本 1.1.0 备份在 `backup/`）。
- 正式 profile 日志确认插件启动；cache 中 manifest 为 `1.1.1`，`tinyMceCleanup.js` 已存在；`check-local-mods` 37/37。

## 验证（隔离 profile，Joplin 3.7.27）

- 测试笔记 2 张图：初始化时 2 个 `.joplin-image-date-frame`、2 个 `<img>`，TinyMCE head 已加载 `tinyMceCleanup.js`。
- 选中第一张图执行删除后：`imgs=1`、`wrappers=1`，残留的日期条消失，第二张图的脚注仍在。
- 再触发一次真实编辑保存（追加文字）后读取 DB 正文：只剩 1 个 `![](:/资源ID)`，不含 `joplin-image-date-frame`、不含被删图片的日期；删除图片后留下的普通空段落是 TinyMCE 的正常编辑结果。
- 测试 profile/app 副本已回收；仅保留本 README、准备脚本和旧插件备份。

## 回滚

停 Joplin → 把 `backup/local.joplin.image-date-footer-1.1.0.jpl` 复制回 `JoplinProfile\plugins\local.joplin.image-date-footer.jpl` → 移走 `JoplinProfile\cache\local.joplin.image-date-footer` → 重启。回滚后删除图片又会留下空日期条（但 DB 正文不含它）。

## 文件

- `prepare_test_profile.py`：隔离 profile 准备脚本。
- `backup/local.joplin.image-date-footer-1.1.0.jpl`：回滚用旧包。
- 插件源码：`joplin-plugins/image-date-footer/`（`tinyMceCleanup.js`、`markdownItPlugin.js`、`build.py`、`manifest.json`）。
