# 图片日期脚注：图片前换行输入文字被吸进 wrapper（2026-12-29 晚）

## 现象与原因

- 在富文本（TinyMCE）里把光标放到图片前、按 Enter 换行后输入文字，文字会出现在日期脚注的圆角框内，成为脚注样式的一部分。
- 原因：图片外面是 inline `<span class="joplin-image-date-frame">`；TinyMCE 在光标位于 wrapper 内时按 Enter，会先插入一个空段落，但光标仍在 wrapper 开头；随后输入的文字进入 span，DOM 变成 `<p><span>俯瞰<img></span></p>`。保存时 span 被去掉，正文变成 `俯瞰![](:/资源ID)`（文字和图片同一段）；重新渲染时文字在 wrapper 外，但编辑器里看起来仍在框内。

## 修复（插件 v1.1.2）

- `tinyMceCleanup.js` 增加 `moveWrapperContent`：
  - 发现 wrapper 里有 IMG 之外的文本/节点时，按 IMG 前/后分组移出；
  - IMG 之前的内容优先放进紧邻的空 `<p>`，否则在块前新建 `<p>`；IMG 之后的内容新建 `<p>` 放在块后；
  - 若光标原本在 wrapper 内，移动后把 iframe DOM selection 与 TinyMCE selection 一起恢复到新段落末尾；
  - IME composition 期间暂停移动，`compositionend` 后再清理，避免打断中文输入法；
  - 原有“删除图片后移除空 wrapper”和 CSS `:not(:has(> img))` 兜底继续保留。
- 版本 `1.1.1` → `1.1.2`，重新打包并安装正式 profile；旧 1.1.1 插件备份在 `backup/`。没有改 app.asar。

## 验证（隔离 profile，Joplin 3.7.27）

- 光标设在 wrapper 开头，执行换行后输入“俯瞰”：
  - DOM 变为 `<p>俯瞰</p><p><span class="joplin-image-date-frame"><img ...></span></p>`；
  - wrapper 的 `textContent` 为空，图片脚注只属于图片；
- 继续输入“继续”：文字仍在独立段落（`<p>俯瞰继续</p>`），不会回到 wrapper；
- 再删除图片：`wrappers=0`、`imgs=0`，空脚注清理仍正常；
- 正式 profile 已安装 1.1.2，日志确认插件启动，cache manifest 版本为 1.1.2；`check-local-mods` 37/37。
- 测试 profile/app 副本/解包临时目录已回收；保留本 README、准备脚本（如有）和旧插件备份。

## 说明

- 正式笔记《刺客信条：奥德赛》里用户已经输入的 `俯瞰![](:/资源ID)` 是旧 bug 保存下来的同段形式；新插件重新渲染后日期条只包图片，文字不会再被样式框住。本次没有擅自改用户正文；如需要可以再把这一行拆成独立段落。
- 回滚：停 Joplin → 用 `backup/local.joplin.image-date-footer-1.1.1.jpl` 替换 `JoplinProfile\plugins\local.joplin.image-date-footer.jpl` → 移走 cache → 重启（回滚后此问题会复现）。
