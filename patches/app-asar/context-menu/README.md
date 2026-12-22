# 右键菜单：打开所在文件夹上移 + 图标（2026-12-22）

- 修改 Joplin `NoteListUtils.makeContextMenu`：
  - 将插件命令 `openContainingFolder` 从菜单末尾移到「标签」之前，并单独加分割线。
  - 菜单构建完成后调用 `window.__joplinApplyMenuIcons`，按命令 id / 菜单标签给菜单项设置 nativeImage 图标（Font Awesome 5 字形生成 32×32 PNG 源图，运行时 resize 到 16×16，与 Chrome 原生菜单图标大小一致）。
- 覆盖项：在新窗口打开、外部编辑器、打开所在文件夹、标签、切换笔记/待办、移动、复制、删除、复制链接、导出、保密状态等。
- 补丁：`patch-context-menu.mjs`；注入源码：`context-menu-inject.js`；图标源：`icons/`。
- 构建前需先运行 titlebar patch；两者都写入同一个解包树。母集脚本 `node work/titlebar/build-titlebar-asar.mjs` 会打包当前源码树。
- 备份：`work/context-menu/backup/main-html.bundle.js.before-context-menu`。
- 重做顺序：解包基础 app.asar → 既有补丁（翻译 / Note list / 搜索范围 / IME / trailing / titlebar）→ `node work/context-menu/patch-context-menu.mjs` → 打包。
