# 绘图工具（Freehand Drawing）无法退出 / 保存无反应修复（2026-12-24）

## 问题

Joplin 内置的 Freehand Drawing（`io.github.personalizedrefrigerator.js-draw`）全屏绘图对话框中：

- 点击左上角“退出”没有反应；
- 点击“保存”没有反应；
- 顶部工具栏（退出、撤销/重做、保存、画笔等）整体只在下边缘约 10px 内可点，按钮中心点不响应；
- 画布区域仍可正常绘制。

截图：`drawing-topbar-crop.png`（用户原截图裁出的顶部工具栏）。

## 根因

不是 js-draw 插件自身的保存/退出逻辑问题，而是自绘窗口标题栏 `#joplin-custom-topbar` 的拖拽区域：

- `userchrome.css` 中 `#joplin-custom-topbar` 为 `position: fixed; top: 0; height: 38px; z-index: 9999; -webkit-app-region: drag;`；
- Freehand Drawing 全屏时，iframe 覆盖整个视口（`dialogFullscreen.css`：`position:absolute; top:0; left:0; width:100vw; height:100vh`），其顶部工具栏从 y=0 开始；工具栏按钮高 48px、按钮中心约 y=24，正好落在 38px 拖拽带里；
- 即使 `dialog` 位于 top layer 覆盖了顶栏，Chromium/Electron 仍会按 `-webkit-app-region: drag` 的矩形做非客户区命中测试，点击因此被当作“拖动窗口”吞掉，不会传给绘图按钮；
- 退出按钮的实际可点范围 y=0..48，只有 38..48 的底部 10px 能触发，所以用户点击正常位置完全无反应。

## 证据（隔离实例 + 真实鼠标事件）

测试环境：当前正式 `app.asar`（sha256 `13f94004…`，27/27 自检全过），从既有测试 profile 复制出的独立 profile
`work/drawing-tool-fix-20261224/test-profile`，独立 `--alt-instance-id drawing-tool-test` 与 `--remote-debugging-port=9225`，在 Anode 隐藏桌面会话中用真实鼠标点击（seat_click）而不是 CDP 合成点击。

修复前：

1. 通过 Joplin 菜单“编辑 → Insert Drawing”打开绘图对话框。
2. CDP 读取 iframe 内“退出”按钮 DOM：
   - 按钮盒 `x=0, y=0, width=74.33, height=48`（iframe 坐标）；
   - 顶栏拖拽区覆盖 iframe `y=0..38`。
3. 真实点击按钮中心（屏幕 `233,130`）：无任何反应。
4. 真实点击同一个按钮的底部（屏幕 `233,145`，在拖拽带之外）：立即出现 “Discard unsaved changes?” 关闭屏幕，说明 js-draw 退出逻辑本身正常。

修复后（在测试 profile 的 userchrome.css 追加下述规则并重启测试实例）：

- 绘图对话框打开时 `getComputedStyle(#joplin-custom-topbar).webkitAppRegion = "no-drag"`，`pointerEvents = "none"`；
- 真实点击“退出”按钮中心：打开关闭屏幕（“Discard unsaved changes?”）；
- 点击“Resume editing”，用真实鼠标在画布上拖出一笔，再真实点击“保存”：出现 “All changes saved! Click below to exit.”，并在测试库中生成资源：
  `88a0f8bbafd84ebdbbb6eb54cc9d6a0e.svg`（`image/svg+xml`，470 bytes，title `Freehand Drawing.svg`，updated_time 1798127336069）；
- 真实点击“Close”后对话框关闭，顶栏 `webkitAppRegion` 恢复为 `"drag"`，笔记正文中可见刚插入的绘图（测试 profile 的笔记，不影响正式库）。
- 测试截图：`test-topbar-crop.png`（修复前顶部工具栏）、`production-after-restart.png`（正式实例重启后）。

## 修复

`userchrome.css` 末尾追加：

```css
/* Fullscreen plugin dialogs (e.g. Freehand Drawing) cover the custom top bar.
   The top bar's 38px drag region is still hit-tested while covered, so it
   swallows mouse clicks on the dialog's own top toolbar (Exit / Save / tools).
   Disable the drag region and pointer events while a plugin dialog is open. */
body:has(.user-webview-dialog) #joplin-custom-topbar {
  -webkit-app-region: no-drag !important;
  pointer-events: none !important;
}
```

- 已在正式 `D:\Program\Joplin\JoplinProfile\userchrome.css` 应用；
- 同步到源文件 `modern-card-ui-2026-12-21/desktop/userchrome.css`（重装主题不会丢）；
- 备份：`work/drawing-tool-fix-20261224/backup/userchrome.before-drawing-fix-20261224.css`（正式 profile）和 `userchrome.source.before-drawing-fix-20261224.css`（源文件）；
- 这是一项纯 profile CSS 修改，不改 `app.asar`、数据库、同步或 E2EE；`userchrome.css` 只在 Joplin 启动时加载，改完必须重启 Joplin；
- 只要任意插件 webview 对话框（`.user-webview-dialog`）打开，顶栏的拖拽区和指针事件就关闭；对话框关闭后自动恢复，不需要刷新页面；
- 已登记到 `work/local-mods/registry.json`：`drawing-dialog-topbar-drag-fix`，自检项 28/28。

## 正式实例处理

- 2026-12-24 23:50:25 等上一轮同步结束后，用 Ctrl+Q 正常退出生产 Joplin（PID 31584）；
- 应用 CSS 后于 23:50:33 重新启动，进程 PID 87460，窗口标题 `Joplin云笔记`，`GET http://127.0.0.1:41184/ping` 返回 `JoplinClipperServer`；
- 重启后桌面截图 `production-after-restart.png` 显示顶栏、菜单、笔记列表和编辑器正常。

## 回滚

停 Joplin，将 `work/drawing-tool-fix-20261224/backup/userchrome.before-drawing-fix-20261224.css` 复制回
`D:\Program\Joplin\JoplinProfile\userchrome.css`，重启 Joplin。该备份是追加本条规则前的完整 profile `userchrome.css`（2026-12-23 23:20 版本），只会撤掉本次新增的规则。

## 验证/后续

- 以后若修改 `#joplin-custom-topbar` 的高度、拖拽区域或对话框层级，保留本条规则；
- 重装 Soft Card 主题用 `modern-card-ui-2026-12-21/desktop/apply.ps1`，源文件已含该规则；
- 自检：`node work/local-mods/check-local-mods.mjs`（当前 28/28）。
