# 打开所在文件夹（Joplin 插件）

在 Joplin 的笔记列表右键菜单中增加 **打开所在文件夹**：右键任意笔记后，直接切换到它所属的笔记本并选中该笔记。

## 安装

1. 打开 Joplin 桌面版。
2. 进入 **工具 → 选项 → 插件**。
3. 点插件页面右上角的齿轮，选择 **从文件安装**。
4. 选择本目录中的 `local.joplin.open-containing-folder-1.0.0.jpl`。
5. 重启 Joplin。

## 使用

在 **全部笔记**（或任意笔记本视图）里右键一篇笔记，选择 **打开所在文件夹**。Joplin 会展开/定位到它所属的笔记本，并打开该笔记。

## 兼容性

- 适用于 Joplin 桌面版 3.7.x；依赖内置的 `openNote` 命令。
- 插件存放在 Joplin 的 profile 中；Joplin 应用更新不会覆盖它。
- Joplin 3.8.4 起会内置类似功能；届时可以同时保留或停用本插件。
- **手机端（Joplin Android 3.7.15 实测）不支持**：手机端没有 `noteListContextMenu` 右键菜单，插件安装后显示 Incompatible；手机笔记三点菜单自带 **Reveal in notebook**，功能相同，能正常回到笔记所属笔记本。手机端请用系统自带功能，不要安装本插件。详见 `android/plugin-mobile-compat-2026-12-21/README.md`。
