# 富文本保存保留行内 span 样式（避免迁移笔记粗体丢失）

2026-12-30。

## 现象

在有道云迁移来的笔记里，大量标签/标题靠行内 HTML 样式显示，例如：

```html
<span style="font-weight:bold;color:#494848;font-family:ynote_face">开发者</span>
```

Joplin 3.7.27 的新富文本编辑器（TinyMCE）使用 Markdown 存储时，会先把笔记渲染成 HTML 编辑，保存时再经 `HtmlToMd`/Turndown 转回 Markdown。上游的 `foregroundColor` 规则只在 `preserveColorStyles` 打开时保留 `color` 一个属性，其它样式（`font-weight:bold`、`font-family`、`font-size`、`background-color`、`font-style` 等）在保存时全部被丢掉。

结果是：笔记刚打开时看着有粗体/字号/字体（因为原始 Markdown 里的行内 HTML 被渲染），一旦编辑、重开保存或触发同步回写，标签就只剩颜色（`#494848`），粗体全部消失。实测保存前后：

- 保存前：`<span style="font-weight:bold;color:#494848;font-family:ynote_face">开发者</span>`
- 保存后（未修复）：`<span style="color: #494848;">开发者</span>`

“创建无图副本”本身只复制正文、不去样式；但副本打开后只要在富文本编辑器里发生一次保存，就会触发上面的转换，因此看起来像副本“过一段时间自己丢了样式”。全库统计（2026-12-30）：活跃笔记中 11,218 篇含 `<span style=...>`，10,911 篇含 `font-weight:bold`，1,771 篇含 `font-family:ynote_face`，这是会持续影响大量旧笔记的问题。

## 修复（app.asar 本地补丁 `preserve-inline-styles`）

修改 `main-html.bundle.js` 中 Turndown 的 `foregroundColor` 规则：

- 过滤条件从“span 且存在 color”改为“span 且存在非空 style”；
- 输出时不再只拼 `color`，而是把 span 的完整 `style` 属性原样（经 HTML 转义）写回。

这样 `font-weight`、`font-family`、`font-size`、`font-style`、`background-color`、`text-decoration` 等所有行内样式在富文本保存后都保留。只重写这一条规则，不改变其它 Markdown 转换（`<strong>` 仍转 `**`、`<ins>` 仍转 `<ins>` 等）。

- 补丁脚本：`patch-inline-styles.mjs`（标记 `/* joplin-preserve-inline-styles v1 */`，幂等）
- 打包脚本：`build-asar.mjs`（从当前正式 `app.asar` 解包的目录打包，校验文件清单无增删）
- 安装后产物：`app-3.7.27-inline-style-preserve.asar`
  - 基线 `app.asar`：`3da80464a94833b7fe75af08e7bc3d4345e8d7e6e8a1b07b5881e6ff082328a6`（备份在 `backup/app.asar-before-inline-style-preserve-20261230.asar`）
  - 新包 sha256：`fdbd2a9ffe1a941fdb41bb2412645860e2aacae4636ebc2c0f6b72aabe7706ee`，229,460,286 字节，条目 7,653 → 7,653（无增删）

## 验证

- 隔离程序副本（硬链接正式程序 + 候选 `app.asar`）+ 隔离 profile（`style-loss-20261230/profile`，只有两篇测试笔记）+ CDP 9348；不影响正式 profile。
- 用与正式数据同形状的 TMac 测试笔记（`font-weight:bold;color:#494848;font-family:ynote_face`）在 TinyMCE 里真实键入字符并等待保存：
  - 保存后的正文仍为 `<span style="font-weight: bold; color: #494848; font-family: ynote_face;">开发者</span>`，`font-weight`/`font-family` 均保留；
  - 旧版未修复实例同样操作后只剩 `<span style="color: #494848;">开发者</span>`（复现）。
- Argus 风格测试笔记（`**<span style="color: #494848;">开发者</span>**`）仍然保存为 `**<span style="color: #494848;">…</span>**`，Markdown 粗体语义和颜色都保留，没有回归。
- 正式安装后运行 `node work/local-mods/check-local-mods.mjs` 自检全部通过。

## 安装与回滚

- 安装：停 Joplin（或至少保证不写入），把 `app-3.7.27-inline-style-preserve.asar` 复制到 `D:\Program\Joplin\resources\app.asar`，重启 Joplin。
- 回滚：停 Joplin，把 `backup/app.asar-before-inline-style-preserve-20261230.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启。
- 回滚不会恢复已经被旧版本丢掉的样式；如果某篇笔记已丢样式，可从 Joplin 笔记历史/`revisions` 或旧 profile 备份找回（本次没有批量改数据库）。

## 说明与边界

- 只改保存路径（`htmlToMarkdown` 使用 `preserveColorStyles: true`）。粘贴富文本 HTML 走 `processPastedHtml`，仍遵循设置 `editor.pastePreserveColors`（默认关闭）；如希望粘贴也保留样式，可在设置→编辑器里打开“粘贴时保留颜色”。本补丁让该开关打开时能保留全部 span 样式，而不仅是颜色。
- 保留的是 span 自身的原始 `style` 字符串；TinyMCE 会把 `font-weight:bold` 规范成 `font-weight: bold`、属性顺序规范化，属于预期。
- Joplin 升级会覆盖 `app.asar`，需重新按补丁脚本重打；`work/local-mods/registry.json` 已登记标记串。
