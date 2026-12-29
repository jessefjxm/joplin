# 图片日期脚注（image-date-footer）

Joplin 本地插件，ID：`local.joplin.image-date-footer`。实现方案 A「底部元数据条」：在笔记中的图片下方显示一条很窄的元数据栏，左侧是解析出的日期时间，右侧是截图中除日期外的来源文件名（没有来源时自动隐藏）。

## 显示效果

- 图片本身不变，不修改资源文件，也不修改笔记正文。
- 从**资源标题**解析日期（支持 `2021-10-04 23-58-25`、`2021-10-04 23:58:25`、`2023-10-06 10 11 38`、`IMG_20230407_154044`、`Screenshot_20190318-124215`、纯日期等）。
- 无日期特征的标题（如 `image.webp`、`截图.webp`）保持原样，不加脚注条。
- 使用 CSS `::before/::after` + `data-date` / `data-source` 显示文字，因此在富文本编辑器里保存时不会把脚注写回 Markdown 正文（已在隔离 profile 中验证）。
- 深色/浅色主题通过 `--joplin-*` CSS 变量自适应。

## 文件

- `manifest.json` / `index.js`：插件入口，注册 `markdownItPlugin` 内容脚本。
- `markdownItPlugin.js`：解析资源标题、包装图片输出、内联 CSS。
- `build.py`：打包成 `local.joplin.image-date-footer.jpl`。
- `local.joplin.image-date-footer.jpl`：已构建的安装包。

## 构建与安装

```bash
python build.py
copy local.joplin.image-date-footer.jpl D:\Program\Joplin\JoplinProfile\plugins\
```

重启 Joplin 即可。若修改了内容脚本且插件缓存未更新，删除
`JoplinProfile\cache\local.joplin.image-date-footer\` 后重启。

## 依赖的 app.asar 辅助补丁

富文本编辑器（TinyMCE）渲染前会把 `:/id` 换成 `file:///.../resources/<id>.<ext>`，并且原先不走 `resources` 资源信息；本插件还需要 `app.asar` 中一项很小的补丁
`/* joplin-image-date-resources v1 */`（`useMarkupToHtml` 始终把 `resourceInfos` 传给渲染器），否则富文本模式下拿不到资源标题。补丁脚本见
`work/image-date-footer-20261229/patch-app-asar.mjs`。当前正式 asar 已合并该补丁（也合并了并发的图片右键旋转补丁）。

## 限制

- 只影响桌面端笔记显示（Markdown 查看器 + 富文本编辑器），不改变手机端、Joplin 导出的 Markdown 文本或图片文件本身。
- 只从资源标题解析日期。**没有日期的图片**（`image.webp`、`截图.webp` 等）不会显示；照片的 EXIF 拍摄时间目前没有接入（迁移后的多数 WebP 已无 EXIF；若需要可另做一次性标题/EXIF 补全）。
- 有日期的照片（如 `IMG_20230407_154044`、`Screenshot_...`）同样会自动显示脚注，因此也可以用于照片。

## 验证记录

隔离 profile 测试（Joplin 3.7.27）：

- 4 张测试图：3 张有日期标题生成脚注条，无日期图保持原样。
- 在富文本编辑器中追加文字并保存后，Markdown 正文仍是 `![](:/资源ID)`，日期/来源没有被写进正文。
- 截图：`work/image-date-footer-20261229/test-richtext-caption.png`。
