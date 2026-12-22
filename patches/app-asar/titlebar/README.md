# 自绘窗口标题栏（2026-12-22）

目的：替换 Joplin 原生 Electron 标题栏和原生菜单栏，使窗口顶部与 Soft Card 主题一致。

实现：
- `work/app-3.7.27-trailing-src` 为当前 app.asar 的解包源码（已含 2026-12-22 editor 第 5 版，即清单空项/空段落光标修复）。
- `patch-titlebar.mjs`：
  - `main.bundle.js` 主窗口选项加入 `titleBarStyle:"hidden"`、`titleBarOverlay:{color:"#F6F9FE",symbolColor:"#2F3B55",height:38}`、`autoHideMenuBar:!0`。
  - `main-html.bundle.js` 的 `applyMenuBarVisibility` 固定隐藏原生菜单栏；注入 `titlebar-inject.js`。
- `titlebar-inject.js`：在渲染层创建 `#joplin-custom-topbar`，从 Electron application menu 读取「文件/编辑/视图/跳转/笔记本/笔记/工具/帮助」按钮，并为每个菜单加 Font Awesome 图标；点击时从 Joplin application menu 读取结构并渲染自定义 HTML 下拉菜单（`#jt-menu-layer`，不再使用原生 Menu.popup）；菜单打开后鼠标移到其他顶栏菜单会立即切换，支持子菜单、勾选项、快捷键显示与禁用项；这样不会触发 Windows 原生菜单连续切换的退出问题；保留系统 `titleBarOverlay` 最小化/最大化/关闭按钮；支持双击顶栏最大化、顶栏拖动（`-webkit-app-region: drag`），并同步 overlay 配色；把应用显示名设为 `Joplin云笔记`（连同窗口标题）。
- 外观变量与容器规则在 `work/modern-card-ui/desktop/userchrome.css` 的 `#joplin-custom-topbar` 段；主题版本 v8。
- 构建：`node work/titlebar/patch-titlebar.mjs`，然后 `node work/titlebar/build-titlebar-asar.mjs`。产物 `work/app-3.7.27-titlebar.asar`（sha256 `0e6ed9a97d2c426b58c0369f5883751267bea1db777b80b3def008c25e99a6ea`）。
- 安装时已停 Joplin，旧 asar 备份在 `work/titlebar/backup/app.asar-before-titlebar-20261222.asar`；旧 main 源文件备份在 `work/titlebar/backup/*.before-titlebar`。

回滚：停 Joplin，把 `work/titlebar/backup/app.asar-before-titlebar-20261222.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启；同时可把主题回退到 v8/v7 版。

注意：顶部菜单仍由 Joplin 原生菜单对象提供；只是改为按钮弹出。Joplin 更新会覆盖 app.asar 补丁，需要重跑。
