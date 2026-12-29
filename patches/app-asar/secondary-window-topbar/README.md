# 单独打开笔记的窗口：自绘顶栏与空白行修复（2026-12-29）

## 现象

用「笔记 → 在新窗口打开」（Ctrl+Alt+N）或右键菜单单独打开笔记时：

1. 顶部仍是 Windows 原生标题栏（`Joplin - <笔记标题>`），没有主窗口的自绘顶栏（品牌 + 文件/编辑/视图… 菜单）；
2. 原生标题栏下方多出 38px 空白行。

## 根因

- 单独打开的笔记窗口不是新的主窗口，而是主渲染进程 `SecondaryWindow` 用 `window.open('about:blank')` 创建的子窗口（React portal 渲染到它的 document）。主进程 `setWindowOpenHandler` 只给它 `webPreferences`（preload 等），没有 `titleBarStyle:"hidden"` / `titleBarOverlay` / `autoHideMenuBar`，所以是原生标题栏+菜单栏。
- 自绘顶栏的注入代码（`/* >>> Joplin custom titlebar >>> */`）只写在主窗口的 `main-html.bundle.js` 里，子窗口的 about:blank 文档不会执行；子窗口只通过 `<script src="./utils/window/eventHandlerOverrides.js">` 加载了公共事件脚本。
- 但 `userchrome.css` 通过 `StyleSheetContainer`（portal 内的主题 CSS 加载器）也注入进了子窗口文档，其中 `#react-root { padding-top: 38px !important }` 对所有窗口生效；子窗口没有顶栏，于是 38px 变成空白行。

## 修复

1. `main.bundle.js`：
   - about:blank 子窗口的 `overrideBrowserWindowOptions` 加入主窗口同款 `titleBarStyle:"hidden"`、`titleBarOverlay:{color:"#F6F9FE",symbolColor:"#2F3B55",height:38}`、`autoHideMenuBar:!0`；
   - `did-create-window` 时为该 webContents 调用 `@electron/remote/main` 的 `enable()`（自绘顶栏需要 `remote.getCurrentWindow()`），并 `setAutoHideMenuBar(true)` / `setMenuBarVisibility(false)`；
   - 标记：`/* joplin-secondary-window-topbar v1 */`。
2. `utils/window/eventHandlerOverrides.js`：末尾追加与主窗口相同的自绘顶栏注入代码，包在 `if (window.opener) { ... }` 中（主窗口的 `window.opener` 为 null，仍由 `main-html.bundle.js` 原有注入负责，不会重复）；子窗口跳过 `Joplin云笔记` 标题覆盖，保留 portal 设置的 `Joplin - <笔记标题>` 任务栏标题。标记：`/* joplin-secondary-window-titlebar v1 */`。
3. `userchrome.css`（`JoplinProfile/userchrome.css` 与 git 归档 `theme/desktop/userchrome.css`）：`#react-root` 的 `padding-top:38px` 改为只在 `body:has(> #joplin-custom-topbar)` 时生效，没有顶栏的窗口不再多出空行。

## 验证（隔离实例，中文 zh-CN）

环境：独立程序副本 `D:/Program/Temp/joplin-notewin-test-20261229`（正式程序硬链接 + 新 asar）＋ 测试 profile（2026-12-21 快照，`sync.target=0`，端口 41187 不启用同步）＋ `--alt-instance-id notewin-test-20261229b` ＋ CDP 9353；没有操作正式数据。

修复前（旧的 `894a886c…` asar，旧 CSS）：
- 子窗口 `#react-root.secondary-window-root` 的 `padding-top=38px`，`#joplin-custom-topbar=false`；标题栏为原生边框。

修复后（`3fdafd9e…` asar + 新 CSS）：
- 通过主窗口菜单「笔记 → 在新窗口打开」打开子窗口（目标 `about:blank`，标题 `Joplin - 文档颜色功能测试`）；
- 子窗口存在 `#joplin-custom-topbar`（fixed、高 38px、背景 `rgb(246,249,254)`、8 个菜单按钮，点开「文件」渲染 13 个菜单项）；
- `#react-root.padTop=38px`，顶栏占据 y=0–38，无额外空白行（`verify-secondary-window.png`）；
- `win.getBounds()` 与 `win.getContentBounds()` 相同（800×600），`isMenuBarVisible()=false`，`isMenuBarAutoHide()=true`，说明原生标题栏/菜单栏已隐藏；
- 主窗口 `#joplin-custom-topbar` 仍在，`padTop=38px`，未受影响；子窗口任务栏标题保持 `Joplin - <笔记标题>`。

## 正式安装与结果

- 安装前正式 asar 备份：`backup/app.asar-before-secondary-topbar-20261229.asar`（sha256 `894a886c…`）。
- 安装后正式 asar：sha256 `3fdafd9e5095e836003a0a2f0862485f3312651d4b14ee6e59ed3969ebff6064`，文件清单与基线一致（无增删，7,653 条）。
- 停正式 Joplin → 替换 `D:\Program\Joplin\resources\app.asar` → 重启（`--profile D:\\Program\\Joplin\\JoplinProfile`）；`http://127.0.0.1:41184/ping` 返回 200；`node work/local-mods/check-local-mods.mjs` **37/37 通过**（新增 `secondary-window-topbar`、`secondary-window-topbar-css` 两项）。

## 回滚

1. 停 Joplin（若窗口只是隐藏到托盘，确认进程已退出）；
2. 把 `backup/app.asar-before-secondary-topbar-20261229.asar` 复制回 `D:\Program\Joplin\resources\app.asar`；
3. 把 `JoplinProfile/userchrome.css`（及 git `theme/desktop/userchrome.css`）中的
   `body:has(> #joplin-custom-topbar) #react-root { padding-top: 38px !important; }`
   改回原 `#react-root { ... padding-top: 38px !important; ... }`（即 `backup/JoplinProfile__userchrome.css.before-secondary-topbar` / `backup/desktop__userchrome.css.before-secondary-topbar`）；
4. 重启 Joplin；`check-local-mods` 中两项会显示缺失（属预期）。

## 文件

- `patch-secondary-topbar.mjs`：幂等补丁脚本（`SECONDARY_TOP_SRC` 指定解包树；`SECONDARY_TOP_CSS` 指定 CSS 文件列表，默认正式 profile + git theme）。
- `build-asar.mjs`：打包并核对文件清单/记录 sha256（`SECONDARY_TOP_SRC` / `SECONDARY_TOP_DEST`）。
- `build-report.json`：产物 sha256 与清单核对结果。
- `backup/`：安装前 asar、补丁前 bundle/overrides/CSS 备份。
- `verify-secondary-window.png`：修复后子窗口截图（自定义顶栏 + 无空白行）。
- 归档：git 仓库 `patches/app-asar/secondary-window-topbar/`、`tools/registry.json`、`docs/local-mods.md`、`theme/desktop/userchrome.css`。

## 清理

- 已送回收站：测试 profile（`test-profile/`，143 MB）、解包源树（`src/`，306 MB）、打包产生的 `app-3.7.27-secondary-window-topbar.asar.unpacked/`（67 MB）、测试 userdata（`joplin-notewin-test-userdata*-20261229`）、测试脚本（`cdp.mjs`/`shot.mjs`/`clone-app.mjs`/`launch-test.ps1`/`test-pid.txt`）以及测试程序副本中未锁定的文件（222 个文件）。
- 暂留（被进程占用，重启对应进程后可删除）：
  - `D:/Program/Temp/joplin-notewin-test-20261229/` 剩余约 20 个硬链接/文件（`Joplin.exe`、locale pak、原生模块等与正在运行的正式 Joplin 共享文件对象；`resources/app.asar` 被 DSH 主进程 PID 29908 持有读句柄）；
  - 本目录的构建产物 `app-3.7.27-secondary-window-topbar.asar`（219 MB，同样被 DSH 主进程 PID 29908 持有句柄）。
- 本目录保留：`README.md`、两个脚本、`build-report.json`、`verify-secondary-window.png`、`backup/`（回滚备份）。
