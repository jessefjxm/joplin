# 顶部菜单栏遮住内容（整页上移 38px）修复

2026-12-23 23:21。`app.asar` + `userchrome.css` 本地补丁；不改数据库、同步和 profile 设置（除 `userchrome.css`）。

## 现象

自绘顶栏（`#joplin-custom-topbar`，固定 38px）正常显示，但应用内容整体向上偏移 38px：左侧边栏第一行、笔记列表顶部（文件夹卡片/搜索栏）、编辑器标题和工具栏顶部都被顶栏盖住。用户反馈 12-23 23:10 创建副本后又出现；12-21/22 也出现过类似“点击卡片后顶部 UI 被顶掉”。

## 根因

- 自绘顶栏方案给外层 `#react-root` 加了 `padding-top: 38px`，并已把 `.profile-default` 限制为 `calc(100vh - 38px)`，正常情况下内容起点是 y=38。
- 但 Joplin `MainScreen` 的布局根高度来自 `rowHeight()`：
  ```js
  rowHeight() { return this.props ? this.props.style.height - (this.messageBoxVisible() ? this.messageBoxHeight() : 0) : 0; }
  ```
  主窗口初始 `props.style.height` 是窗口高度（如 832）；`loadLayout` / 插件（如 folder-children 修改布局后触发的 `onResize`）会让布局根 `.rli-root` 保持 `height: 832px`，而 `.profile-default` 的可视高度只有 `100vh - 38 = 794px`。
- 结果：`.rli-root` 及其内部固定在 832px 的容器比可见区域高 38px，`#react-root` 的 `scrollHeight` 变成 832+38=870、`clientHeight` 832，存在 38px 的可滚动余量。`overflow: hidden` 只能阻止用户滚轮滚动，挡不住 `focus()` / `scrollIntoView()` / 布局更新带来的程序化滚动；一旦根容器 `scrollTop` 变成 38，`.profile-default` 就被顶到 y=0，内容整体上移 38px，被固定顶栏遮住。这与用户截图的 38px 偏移一致。

## 修复

1. `main-html.bundle.js`：`MainScreen.rowHeight()` 改为始终为自绘顶栏预留 38px：
   ```js
   /* joplin-layout-topbar-reserve v1 */
   rowHeight() {
     let joplinCustomTopbarHeight = 38;
     return this.props
       ? Math.min(this.props.style.height, window.innerHeight - joplinCustomTopbarHeight)
         - (this.messageBoxVisible() ? this.messageBoxHeight() : 0)
       : 0;
   }
   ```
   - 既覆盖初始 `props.style.height = window.innerHeight`（832）的情况，也覆盖窗口缩放、插件 `onResize`、顶部通知 banner（再减 50px）等情况；布局根高度最多是顶栏下方区域高度。
2. `userchrome.css`（profile 层，源文件同步修改）：
   - `#react-root` 的 `overflow: hidden !important` → `overflow: clip !important`；
   - `html, body` 的 `overflow: hidden !important` → `overflow: clip !important`；
   - 保留 `#react-root { height:100vh; padding-top:38px; box-sizing:border-box }` 和 `.profile-default { height:calc(100vh - 38px) !important }`。
   - `overflow: clip` 让这些容器不再是可滚动容器（`scrollTop` 恒为 0），即使以后出现小的高度偏差也不会整页上移被顶栏遮住；这是兜底，主修复是上面的布局高度预留。

## 文件与脚本

- `patch-topbar-layout.mjs`：修改共享树 `work/app-3.7.27-trailing-src/main-html.bundle.js` 的 `rowHeight()`，并把 `modern-card-ui-2026-12-21/desktop/userchrome.css` 与正式 `D:/Program/Joplin/JoplinProfile/userchrome.css` 的 overflow 改为 `clip`；备份在 `backup/`。
- `build-asar.mjs`：从共享树重打包 `app-3.7.27-topbar-layout-fix.asar`，文件列表 7,653（无增删）。
- `build-report.json`：产物 sha256 `93a42afd1326a89ec71047f0e12e277d84bdba56473dae54b02ee882a86cf2f7`，229,424,342 字节。

## 验证（隔离测试实例，精确复刻正式 profile）

用正式数据库的一致快照 + 正式 `settings.json`（`sync.target=0`、关闭 clipper、去掉 sync 配置）+ 正式 `plugins`/`cache`/`userchrome.css`/`userstyle.css` + 同一份 `app.asar` 启动独立实例（CDP 9346）：

- 修复前：`#react-root` `scrollHeight=870` / `clientHeight=832`，`.rli-root` 高 832、`.profile-default` 高 794、顶栏 38 —— 正是 38px 上移余量；手动把布局根高度改为 794 后 `scrollHeight=832`、内容不再溢出，证明根因。
- 修复后（新 asar + 新 userchrome）：
  - 启动完成后 `#react-root` `scrollHeight=832`、`clientHeight=832`、`scrollTop=0`；`.profile-default` 顶部 y=38；`.rli-root` 高 794、底部 832；`overflow: clip` 生效（`CSS.supports('overflow','clip')` 为 true）。
  - 触发「创建无图副本」生成并打开新副本后，`scrollTop` 仍为 0、`.rli-root` 仍为 794、`.profile-default` 顶部仍为 38、笔记项位置正常。
  - 等待插件（folder-children / Note list preview / backup 等）载入完成后局面保持稳定，没有被插件 `onResize` 重新顶高。

## 正式安装

- 安装前正式 asar 备份：`backup/app.asar-before-topbar-layout-fix-20261223.asar`（sha256 `87d19494…`，含 editor v8 + 创建副本/无图副本等）。
- 2026-12-23 23:21 安装新包 `app-3.7.27-topbar-layout-fix.asar` 到 `D:\Program\Joplin\resources\app.asar`；`userchrome.css` 已更新为 clip；Joplin 重启后 `41184/ping` 返回 200，同步于 23:21:53 正常完成；`check-local-mods` **26/26**。
- 备份：`backup/database-before-topbar-layout-fix-20261223.sqlite`、`backup/settings-before-topbar-layout-fix-20261223.json`、`backup/profile-userchrome.css.before-layout-topbar-reserve`。
- `work/local-mods/registry.json` 新增 `topbar-layout-reserve`（app.asar 标记）和 `topbar-scroll-clip`（profile CSS 检查），`knownGoodAsarSha256` 更新为 `93a42afd…`。

## 回滚

停 Joplin，把 `backup/app.asar-before-topbar-layout-fix-20261223.asar` 复制回 `D:\Program\Joplin\resources\app.asar`；把 `backup/profile-userchrome.css.before-layout-topbar-reserve` 复制回 `JoplinProfile\userchrome.css`，重启。Joplin 更新会覆盖 app.asar 的 JS 修复，按 `patch-topbar-layout.mjs` 重做（userchrome 是 profile 层，一般不被覆盖）。

## 备注

- 根因里 `props.style.height` 初始为窗口高度、且 `#react-root` 有 38px padding 是自绘顶栏方案固有的风险；本次在 `rowHeight` 源头预留空间，并对根容器使用 `overflow: clip`，不要改回 `overflow: hidden`。
- 若以后修改顶栏高度（当前 38px），需同步修改 `rowHeight()` 里的 `joplinCustomTopbarHeight`、CSS 的 `padding-top`、`.profile-default` 的 `calc` 三处。
