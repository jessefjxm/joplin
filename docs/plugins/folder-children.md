# 子文件夹列表（Joplin 本地插件）

当前笔记本的直接子文件夹列表，点击卡片进入子文件夹。插件同时支持桌面端和手机端（Joplin 3.7.x）。

## 版本

- 当前版本：`1.3.0`（2026-12-22 桌面子文件夹面板移到笔记列表上方；1.2.0 的自动高度逻辑保留）
- 插件 ID：`local.joplin.folder-children`
- 安装包：`local.joplin.folder-children-1.2.0.jpl`
- 清单声明：`platforms: ["desktop", "mobile"]`，`app_min_version: 3.7.0`，`app_min_version_mobile: 3.7.0`

## 桌面端行为

1. 当前文件夹的直接子文件夹面板（插件面板，位于笔记列表上方）；
2. 中间列里的新建按钮、搜索框、当前文件夹标题/返回按钮；
3. 笔记列表（Joplin 原生）。
   子文件夹面板高度行为：
   - 面板高度随子文件夹数量自动收缩到内容高度，不再固定占笔记列表的一半；
   - 最多同时显示 N 个子文件夹（默认 5，可在 Joplin 设置 → 子文件夹列表 → 最多显示的子文件夹数量修改，范围 1–20），超出部分在面板内滚动；
   - 子文件夹较少时，笔记列表自动占用剩余高度，面板底部不留空白。

实现方式：

- 中间列布局中的插件面板显示子文件夹卡片；
- `panel.js` 读取面板 HTML 里的隐藏上下文，把当前文件夹标题和「返回上级」注入原生笔记列表（位于搜索框和笔记列表之间）；
- `panel.js` 按实际渲染出的卡片行高计算面板应有的高度（最多 N 行，含列表内边距和行间距），再通过 Joplin `ResizableLayout` 的 React fiber 找到现有布局回调 `onResize({ layout })`，更新插件面板布局项的 `height` 并去掉笔记列表布局项的固定高度；这和 Joplin 拖动分隔条走的是同一条布局更新路径，因此笔记列表虚拟滚动拿到的尺寸也同步正确。Joplin 没有公开的插件面板高度 API，这是一处依赖桌面端布局组件内部结构的兼容处理；找不到对应布局时会跳过，不影响卡片点击和标题注入；
- 计算后的面板高度会由 Joplin 正常保存到 `ui.layout`，下次启动先按保存值显示，随后按当前子文件夹数量重新校正；
- 点击卡片执行 Joplin 的 `openFolder`；
- 搜索、标签、全部笔记等非文件夹视图会隐藏标题和子文件夹面板（依赖 `notesParent` 和搜索框状态）。

桌面端布局键仍是 `plugin-view-local.joplin.folder-children-children`，升级不会改变原有布局配置。插件设置键为 `maxVisibleFolders`（Joplin 内部带插件前缀）。

## 手机端行为（1.1.0 新增，1.2.0 未改动）

Joplin 手机端没有桌面端那种可嵌入中间列的布局，也不支持 `openFolder` 命令，因此改用移动端插件 API 的方式：

- 当前文件夹有子文件夹时，顶部栏出现**拼图图标**（Joplin 的 “Plugin panels” 按钮）；
- 点击拼图图标，弹出插件面板：
  - 顶部显示当前文件夹名称；
  - 有上级时显示「返回上级」；
  - 下面是直接子文件夹卡片（带修改日期）；
- 点击子文件夹卡片：
  - 使用手机端可用的 `openItem` 命令（`:/<folderId>`）打开对应笔记本；
  - 随后自动关闭面板，回到笔记列表；
- 进入叶子文件夹（无子文件夹）后，拼图图标消失；
- 进入标签、全部笔记等非文件夹视图后隐藏面板，图标消失；
- 手机端面板的 WebView 布局与桌面端不同，使用独立样式覆盖（`#joplin-plugin-content` 内边距为 0，面板高度铺满）。

### 手机端限制

- 手机端无法把子文件夹列表嵌在笔记列表下方，只能通过顶部拼图图标打开面板；这是 Joplin 移动端插件面板的既定交互。
- Joplin 手机端插件 API 不暴露当前页面路由，搜索页不会更新 `notesParent`。因此从有子文件夹的笔记本进入搜索页时，拼图图标仍可能出现；点击它可以直接跳到某个子文件夹。标签/全部笔记等会更新 `notesParent` 的视图不受此影响。
- 只要插件面板处于打开状态，Joplin 手机端的顶栏（包括搜索、配置、笔记详情等页面）都会显示拼图图标；这是移动端 `views.panels` 的全局行为。
- `open-containing-folder` 仍只适用于桌面端，手机端不要安装。

## 安装（Android）

前提：已安装官方 Joplin Android v3.7.15，且启用了插件支持。

> 1.2.0 只调整桌面端面板高度，移动端分支与 1.1.0 相同；但 1.2.0 没有在 Android 上重新实测。想沿用已验证版本可使用 `android/folder-children-1.1.0/local.joplin.folder-children-1.1.0.jpl`。

1. 把 `local.joplin.folder-children-1.1.0.jpl` 放到手机存储（例如 Download）。
2. 打开 Joplin → 左侧菜单 → **Configuration／配置** → **Plugins／插件**。
3. 展开 **Advanced settings／高级设置** → 点 **Install from file／从文件安装**。
4. 选择 `local.joplin.folder-children-1.1.0.jpl`。
5. 如果手机上装过旧的 `子文件夹列表 1.0.0`：同一插件 ID，会覆盖旧文件；安装后**彻底关闭并重新打开 Joplin**（从最近任务划掉或强制停止）才会加载新版本。也可以在安装前先卸载旧版，再安装新版并重启。
6. 旧的「打开所在文件夹」手机版无法使用，建议在插件列表里卸载。
7. 打开一个有子文件夹的笔记本，顶部应出现拼图图标；点击后应看到「当前文件夹 → 子文件夹」列表。

## 已验证

- **Android 端**：官方 Joplin Android **3.7.15**，Android 14 模拟器（API 34，AVD `JoplinTest`，x86_64）。
  - 从文件安装 `local.joplin.folder-children-1.1.0.jpl` 成功，插件列表显示「子文件夹列表 v1.1.0」；
  - 测试目录：`Parent` → `Child A` → `Grandchild`，`Parent` → `Child B`；
  - 在 `Parent` 顶部出现拼图图标，面板显示 `Child A`、`Child B`；
  - 点击 `Child A` 后面板关闭并进入 `Child A`，顶部仍显示拼图图标（因为有 `Grandchild`）；
  - 在 `Child A` 的面板显示「返回上级」和 `Grandchild`，点「返回上级」回到 `Parent`；
  - 进入 `Grandchild`（叶子）后拼图图标消失；回到 `Parent` 或 `Child A` 后恢复；
  - 进入标签页后拼图图标消失；
  - 强制停止并重启 Joplin 后插件仍生效；
  - 用同一 `.jpl` 覆盖安装后再重启，新版本元数据加载成功、功能正常。
- **桌面端**：Joplin **3.7.27**（app.asar sha256 `12734997…3cf5`）隔离 profile 加载 1.2.0 安装包（测试 profile `work/folder-children-ui/profile`，不是只测开发目录）：
  - 当前文件夹有 6 个子文件夹：面板高 221px（5 行），列表 `clientHeight=221`、`scrollHeight=264`，可滚动；笔记列表同时扩展到 496px；
  - 当前文件夹有 3 个子文件夹：面板自动缩到 135px（3 行），无滚动条，笔记列表 582px，无空白；
  - 进入叶子文件夹：面板隐藏，笔记列表占满 717px；返回有子文件夹的文件夹后恢复；
  - 搜索时标题和面板隐藏，清空搜索后恢复；
  - 通过插件 API 把 `maxVisibleFolders` 从 5 改成 3：面板立即变为 135px、可滚动，`#fc-context` 的 `data-max-rows` 同步为 3；
  - 计算后的高度写入测试 profile 的 `ui.layout`（插件项 `height: 221` / `135`，`noteList` 无 `height`），重启后按保存高度显示并重新校正。
- **1.1.0 桌面端验证保留**：继承原有布局配置时标题注入和卡片点击正常；点击卡片后标题更新为子文件夹名称。
- 以上测试没有修改正式桌面 profile 的插件、数据库或设置；1.2.0 安装到正式 profile 前的备份与重启操作按 `运维手册.md` 执行。

验证截图见 `android/folder-children-1.1.0/screenshots/`。

## 本地开发

源码目录：本目录。

- `manifest.json`：插件清单（包含桌面/移动端声明）。
- `index.js`：插件主体；根据 `joplin.versionInfo().platform` 区分桌面/移动端，桌面端保留原有注入逻辑并注册 `maxVisibleFolders` 设置，移动端生成独立面板和导航逻辑。
- `panel.js`：面板内容脚本；桌面端负责注入标题/返回按钮、搜索状态同步和面板自动高度（通过 `ResizableLayout` fiber 的布局回调），移动端只处理卡片点击。
- `build.py`：按 `manifest.json` 的版本号构建 `local.joplin.folder-children-<version>.jpl`。

重建：

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\folder-children-panel
python build.py
```

安装到桌面端时仍需按工作区说明先读 `运维手册.md`，避免在同步窗口内重启正式 Joplin。手机端从插件页「从文件安装」即可，不需要也不能直接推送 APK。
