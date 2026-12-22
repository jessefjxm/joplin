# Joplin 本地魔改与部署仓

这是 `jessefjxm` 的 Joplin Windows 本地魔改 / 部署补丁仓，**不是 `joplin/joplin` 的源码 fork**。

当前基线：Joplin **3.7.27**（Windows），正式 profile 为 `D:\Program\Joplin\JoplinProfile`。
本仓记录本地补丁、插件、主题和自检脚本，便于以后手动拉取 Joplin 更新后重做；不存放用户数据。

当前已验证：

- 当前 app.asar 补丁组合哈希：`7cf54892a0f994e22ffd4699fdd9b2e9c02b4b490e8d04d61ef6686c34a6da23`
- 自动更新关闭（`autoUpdateEnabled=false`、`featureFlag.autoUpdaterServiceEnabled=false`）
- 本地自检：18/18 通过（见 `tools/`，路径按本机 profile 配置）
- 桌面主题：Soft Card v9 + userstyle modern v13（`theme/desktop/`；v13 修正嵌套清单完成态和相邻清单列表行距）
- 插件：folder-children 1.5.4（子文件夹卡片直接注入笔记列表；独立面板通过 API 隐藏，避免中间列出现空位）、open-containing-folder 1.0.0、document-colors、Note list Preview 固定 134px 高度 + 缩略图缓存/生成后刷新
- 富文本：编辑器末尾图片/空段落光标 v7、空列表项保留、清单复制/粘贴修复、表格 resize 跳变修复
- 标题栏菜单改为自定义 HTML 菜单：菜单悬停即时切换，子菜单/勾选项/快捷键显示保留，不再调用原生 `Menu.popup`

## 目录

- `patches/app-asar/`：对 Joplin release `app.asar` 的补丁脚本与注入源码
  - `zh-cn/`：中文翻译映射
  - `notelist-dynamic/`：Note list 摘要修复与运行时刷新基础
  - `notelist-thumb/`：Note list 固定高度 + 缩略图刷新（app.asar 部分）
  - `search-scope/`：搜索范围（全局 / 当前笔记本）
  - `ime-fix/`：中文输入法 IME 修复
  - `editor-trailing/`：富文本末尾图片/空段落光标修复
  - `titlebar/`：自绘标题栏、菜单图标、菜单悬停切换、应用名 `Joplin云笔记`
  - `context-menu/`：笔记右键菜单顺序调整与图标
  - `empty-list-items/`：富文本保存保留空列表项
  - `checklist-clipboard/`：富文本清单复制/粘贴修复
  - `table-resize-fix/`：关闭 TinyMCE 表格列/行 resize 条，修复点击表格边界自动改写宽高
- `plugins/`：本地插件源码与构建脚本；`.jpl` 构建产物不进仓库
- `theme/`：Soft Card 桌面主题（变体、安装脚本）；截图、Android 构建产物不进入仓库
- `tools/`：本地魔改自检脚本和登记表
- `docs/`：各项补丁和插件的详细说明
- `pc-to-phone-2026-12-22/`：PC profile 转手机可导入档案、adb 直写工具和限制说明

## 应用 app.asar 补丁

补丁脚本按原始工作区的解包树编写，使用前请根据本机路径调整脚本中的 `root` / `src` 等常量。通用顺序：

1. 下载对应上游 release，解包 `resources/app.asar` 到工作树。
2. 依次应用：
   - zh_CN 翻译（`zh_CN.full.map.json`，见 `patches/app-asar/zh-cn/README.md` 与原工作区 `本地魔改事项.md`）
   - `notelist-dynamic/patch-notelist-dynamic.mjs`
   - `notelist-thumb/patch-app-thumbs.mjs` → `build-app-asar.mjs`
   - `search-scope/patch-search-scope.mjs` → `build-search-scope-asar.mjs`
   - `ime-fix/patch-ime.mjs` → `build-ime-asar.mjs`
   - `editor-trailing/patch-trailing.mjs` → `build-trailing-asar.mjs`
   - `titlebar/patch-titlebar.mjs` → `build-titlebar-asar.mjs`
   - `context-menu/patch-context-menu.mjs`（必须在 titlebar 补丁之后，同一解包树）
   - `empty-list-items/patch-empty-list-items.mjs` → `build-asar.mjs`
   - `checklist-clipboard/patch-checklist-clipboard.mjs` → `build-asar.mjs`
   - `table-resize-fix/patch-table-resize.mjs` → `build-asar.mjs`
3. 停 Joplin，备份当前 `app.asar`，替换 `resources/app.asar`，重启。
4. 运行 `node tools/check-local-mods.mjs`（或原工作区自检命令），确认标记全部存在。

**注意**：`app.asar` 本身约 229MB，超过 GitHub 单文件限制，且包含上游代码；因此不纳入 Git。安装前的 asar 备份保留在本机工作区。

## 插件

- `plugins/folder-children/`：`local.joplin.folder-children` 1.5.4（桌面子文件夹卡片直接注入笔记列表、位于当前文件夹标题下方；手机端沿用 1.1.0 验证分支）
- `plugins/open-containing-folder/`：`local.joplin.open-containing-folder` 1.0.0（打开所在文件夹；右键菜单位置由 app.asar 的 context-menu 补丁调整）
- `plugins/document-colors/`：本地文档颜色面板
- `plugins/notelistpreview/`：Note list Preview 固定高度 + 缩略图缓存/异步生成/生成后刷新版源码；按 README/构建脚本在本地生成 `.jpl`
- `plugins/journal-localized/`、`plugins/notelistpreview-localized/`：中文版构建

本仓库只保存插件源码、manifest 和构建脚本；`.jpl` 安装包请在本地按各插件 README / 构建脚本生成，不纳入 Git。文中的截图路径均指本地保留的 `screenshots/`。

## 主题

`theme/desktop/` 是当前 Soft Card 桌面主题（`userchrome.css`、`userstyle.modern.css`、变体、`apply.ps1` / `rollback.ps1`）。当前 userchrome v9、userstyle modern v13；包含自绘标题栏样式、普通/清单列表缩进、嵌套清单完成态和相邻清单行距修复、表格内 checklist 紧凑行高、note-list 边缘修复等。截图和构建产物只保存在本地工作区。

`theme/android/` 保存 Android 主题源码补丁和构建脚本；生成的 186MB APK 不入库（体积原因）。

## 为什么不 fork 上游

- 本仓主体是 **release 级别 app.asar 补丁 + 插件 + 个人部署配置**，不是上游源码提交。
- 上游 Joplin 是大型 TypeScript monorepo；fork 的合并成本和重打补丁成本都高于在独立部署仓维护。
- 如需向上游提交源码级改动，请另建一个独立 fork，与这个部署仓分开。

## 不存放的内容

- Joplin profile、`database.sqlite`、笔记资源、`.crypted` 文件
- 完整 `app.asar`、`app.asar.unpacked`、安装包缓存、APK、`.jpl` 插件包、`.idsig`
- 截图（保存在本地 `screenshots/`，不入库）
- WebDAV/API 凭据、E2EE 密钥、插件日志
- 个人快捷方式、本地备份、AutoCompress 状态
- PC→手机转换生成的 `pc-to-phone-export/` 数据（约 40GB）和手机 push 状态

## 升级流程（手动）

1. 拉取上游 release，解包到临时工作树。
2. 依次重做 `patches/app-asar/` 补丁；重新构建。
3. 更新插件、主题；运行自检；验证后在本仓更新版本/hash、打 tag。
4. 自动更新保持关闭，由人工执行。

## Android v2

- Android Soft Card v2（2026-12-22）：`android-v2/`。原生笔记列表卡片（摘要/日期/首图缩略图/待办）与内嵌子文件夹卡片；应用显示名 `Joplin云笔记`（包名仍为 `net.cozic.joplin`）；基于官方 Joplin Android 3.7.15，替换 JS bundle 与 `app_name` 资源，签名与上一版 Soft Card 相同；新增“从官方版导入配置档案”，可把官方版导出的 `JoplinProfileExport` 导入为新配置档案，保留笔记 ID、资源、同步配置和同步状态，不必重新联网同步基础数据。
- 本仓库不存放 APK 或截图；APK `joplin-3.7.15-softcard-v2.apk`（SHA-256 `58DF4683...`）保存在工作区 `modern-card-ui-android-2026-12-22/`。与上一版自定义 Soft Card 同签名，可直接更新并继承数据；覆盖官方 Joplin 会因签名不匹配失败，需要先在官方版“导出配置档案”，再卸载、安装并导入；插件文件不随官方导出，PC 的 `JoplinProfile` 不能直接当手机档案使用。安装和限制说明见 [`android-v2/README.md`](android-v2/README.md)。
- 长列表已固定行高（列表项 168dp、卡片 158dp）并加入持久化缩略图缓存/占位/完成后刷新；2000 条合成列表的冷缓存、到底、滚动稳定性与 A/B 结果见 `android-v2/README.md` 第 5 节和“验证”。
- PC → Android 直接迁移工具在 [`pc-to-phone-2026-12-22/`](pc-to-phone-2026-12-22/README.md)：先转换 PC profile，再通过手机内导入或同签名 debuggable 助手 APK + adb 直写新配置档案；默认不复制 `.crypted`，WebDAV/E2EE 密码默认需重新输入，也可用可选的 `configure_phone_sync.py` 从 Windows 凭据管理器补入。已在 HUAWEI HBN-AL00（Android 12）实机完成 11,992 篇 / 35,760 个资源（39.85 GB、约 35 分钟）的导入并恢复 WebDAV + E2EE 同步（首次同步后 35,787 个资源）；没有 `nc` 时脚本自动使用 `stage` 传输。

## Android v3

- Android Soft Card v3（2026-12-22 晚）：`android-v3/`。在 v2 上收紧密度：列表项 118dp（卡片 112dp，1 行标题 + 3 行摘要 + 18dp 日期胶囊 + 64dp 缩略图），All notes 一屏 5 条完整卡片；侧栏行高 34dp，底部操作默认收起，移除侧栏“切换配置档案”入口。
- 本仓库不存放 APK 或截图；APK `joplin-3.7.15-softcard-v3.apk`（SHA-256 `714F451C...`）保存在工作区 `modern-card-ui-android-2026-12-22-v3/`。与 v2 同签名，可覆盖安装并继承数据；累计源码补丁 `source-patch-v3.diff` 为 21 个文件。限制和构建记录见 [`android-v3/README.md`](android-v3/README.md)。

## Android v4

- Android Soft Card v4（2026-12-23 00:00）：`android-v4/`。在 v3 基础上只调整侧栏留白：顶部 20dp→4dp、底部 16dp→4dp；其余布局、功能、数据、签名与 v3 相同。
- 本仓库不存放 APK 或截图；APK `joplin-3.7.15-softcard-v4.apk`（SHA-256 `E2120DD4...`）保存在工作区 `modern-card-ui-android-2026-12-22-v4/`。累计源码补丁 `source-patch-v4.diff` 为 21 个文件；详细数值与构建记录见 [`android-v4/README.md`](android-v4/README.md)。
