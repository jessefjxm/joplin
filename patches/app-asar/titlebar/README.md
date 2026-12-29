# 自绘窗口标题栏（2026-12-22）

目的：替换 Joplin 原生 Electron 标题栏和原生菜单栏，使窗口顶部与 Soft Card 主题一致。

实现：
- `work/app-3.7.27-trailing-src` 为当前 app.asar 的解包源码（已含 2026-12-22 20:25 editor 第 7 版，即空段落/清单空项光标 + 图片加载后末尾空行滚动 + 末尾图片段落向下键落点修复；含 empty-list-items 与 checklist 复制粘贴补丁）。
- `patch-titlebar.mjs`：
  - `main.bundle.js` 主窗口选项加入 `titleBarStyle:"hidden"`、`titleBarOverlay:{color:"#F6F9FE",symbolColor:"#2F3B55",height:38}`、`autoHideMenuBar:!0`。
  - `main-html.bundle.js` 的 `applyMenuBarVisibility` 固定隐藏原生菜单栏；注入 `titlebar-inject.js`。
- `titlebar-inject.js`：在渲染层创建 `#joplin-custom-topbar`，从 Electron application menu 读取「文件/编辑/视图/跳转/笔记本/笔记/工具/帮助」按钮，并为每个菜单加 Font Awesome 图标；点击时从 Joplin application menu 读取结构并渲染自定义 HTML 下拉菜单（`#jt-menu-layer`，不再使用原生 Menu.popup）；菜单打开后鼠标移到其他顶栏菜单会立即切换，支持子菜单、勾选项、快捷键显示与禁用项；这样不会触发 Windows 原生菜单连续切换的退出问题；保留系统 `titleBarOverlay` 最小化/最大化/关闭按钮；支持双击顶栏最大化、顶栏拖动（`-webkit-app-region: drag`），并同步 overlay 配色；把应用显示名设为 `Joplin云笔记`（连同窗口标题）。
- 外观变量与容器规则在 `work/modern-card-ui/desktop/userchrome.css` 的 `#joplin-custom-topbar` 段；主题版本 v8。
- 构建：`node work/titlebar/patch-titlebar.mjs`，然后 `node work/titlebar/build-titlebar-asar.mjs`。产物 `work/app-3.7.27-titlebar.asar`（2026-12-22 14:16 用当前含 editor 第 6 版的共享树重建，sha256 `a4dc5a33d3cc14d204e451ddf321b13ba9b287843bbdc71f38e4689c8daaa198`；同内容也可由 `work/journal-fix/build-asar.mjs` 打包）。2026-12-22 15:04 已在同一共享树上叠加 Note list 缩略图/固定高度补丁，20:25 又叠加 editor 第 7 版与 checklist 复制/粘贴；当前正式 asar 为 `work/checklist-style/app-3.7.27-checklist-clipboard.asar`（sha256 `d7a696bd3480195b4c0bce21c2a6b0332b95d9a923183eb2ec42e9813c1d569a`）；上面的 titlebar asar 仅作旧基线。
- 安装时已停 Joplin，旧 asar 备份在 `work/titlebar/backup/app.asar-before-titlebar-20261222.asar`；旧 main 源文件备份在 `work/titlebar/backup/*.before-titlebar`。

回滚：停 Joplin，把 `work/titlebar/backup/app.asar-before-titlebar-20261222.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启；同时可把主题回退到 v8/v7 版。

注意：顶部菜单仍由 Joplin 原生菜单对象提供；只是改为按钮弹出。Joplin 更新会覆盖 app.asar 补丁，需要重跑。

## 全屏插件对话框点击被顶栏拖拽区拦截（2026-12-24 修复）

`#joplin-custom-topbar` 的 38px `-webkit-app-region: drag` 在 js-draw/Freehand Drawing 全屏对话框覆盖顶栏后仍参与命中测试，导致绘图工具栏（退出、保存、画笔等）中心区域点击被吞掉。`userchrome.css` 末尾已加规则：

```css
body:has(.user-webview-dialog) #joplin-custom-topbar {
  -webkit-app-region: no-drag !important;
  pointer-events: none !important;
}
```

对话框关闭后规则自动失效，顶栏恢复拖动/点击。详见 `work/drawing-tool-fix-20261224/README.md`；改顶栏高度、拖拽区或对话框层级时要保留这条规则。

## 单独打开笔记窗口（2026-12-29）

单独打开的笔记窗口是 `window.open('about:blank')` 的 secondary window，原先没有走这套顶栏，而且 `userchrome.css` 的 `#react-root { padding-top: 38px }` 仍会生效，表现为原生标题栏 + 多出一行空白。修复见 `work/secondary-window-topbar-20261229/README.md`：主进程给 about:blank 窗口加同样的 `titleBarStyle:"hidden"`/`titleBarOverlay`/`autoHideMenuBar` 并启用 `@electron/remote`；`utils/window/eventHandlerOverrides.js` 在 `window.opener` 存在时追加注入同一份 `titlebar-inject.js`；CSS 改为 `body:has(> #joplin-custom-topbar) #react-root { padding-top: 38px !important }`（没有顶栏的窗口不再留空行）。
