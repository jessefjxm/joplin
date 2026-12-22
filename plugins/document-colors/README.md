# 文档颜色（local.joplin.document-colors）

在 Joplin 富文本编辑器的 **文字颜色** 面板顶部增加「本文档文字颜色」区块，列出当前笔记正文中实际用到的文字颜色，点击即可把该颜色应用到当前选区。

本目录是插件源码；完整说明、截图和已构建的安装包也在工作区根目录的 `document-colors-plugin/`。修改源码后可在本目录运行 `python build.py` 重新生成 `.jpl`。2026-12-21 11:42 正式 Joplin 重启后日志已确认该插件加载（`Starting plugin: local.joplin.document-colors`）。

- 仅适用于**桌面端**富文本编辑器（TinyMCE）；Markdown 编辑器没有文字颜色面板。手机端（Joplin Android 3.7.15 实测）不可用：手机富文本编辑器是 ProseMirror，没有文字颜色面板/入口，插件依赖的 `.tox` DOM 不存在；手机端不要安装，详见 `android/plugin-mobile-compat-2026-12-21/README.md`。
- 只统计正文中的内联文字颜色（`#hex`、`rgb()`、`<font color>`），最多显示使用最多的 20 种。
- 标签为中文；不改 Joplin 核心文件和数据库。

安装：将 `document-colors-plugin/local.joplin.document-colors.jpl` 通过 Joplin 的插件管理安装，或复制到 profile 的 `plugins` 目录后重启。

完整行为、验证记录和限制见 `document-colors-plugin/README.md`。
