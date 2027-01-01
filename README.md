# Joplin 本地魔改与部署仓

这是 `jessefjxm` 的 Joplin Windows 本地魔改 / 部署补丁仓，**不是 `joplin/joplin` 的源码 fork**。

当前基线：Joplin **3.7.27**（Windows），正式 profile 为 `D:\Program\Joplin\JoplinProfile`。
本仓记录本地补丁、插件、主题和自检脚本，便于以后手动拉取 Joplin 更新后重做；不存放用户数据、完整安装包或其它二次构建产物。

## 当前状态（2027-01-01）

- 当前正式 app.asar 补丁组合 SHA-256：`931a5cb194c24c3cdf7858787ea4335e48ab84ca1f1703cd8581b33d8c9ce595`（Joplin 3.7.27；包含 `image-rotate-menu`、`image-date-resources`、`secondary-window-topbar`、`copy-image-clipboard`、`preserve-inline-styles`、`image-viewer` 等全部本地补丁）
- 自动更新关闭（`autoUpdateEnabled=false`、`featureFlag.autoUpdaterServiceEnabled=false`）
- 本地自检：**41/41 通过**（`tools/check-local-mods.mjs` + `tools/registry.json`；路径按本机 profile 配置，可用 `--asar` / `--profile` 覆盖）
- 插图即转 WebP q85：PC `insert-webp`（`createResourceFromPath` 内、Resource.save/同步前用 Image+OffscreenCanvas 转有损 WebP q85，单帧 JPEG/PNG、省≥5% 才替换；正式 asar `931a5cb1…`、自检 41/41）；文档 `patches/app-asar/insert-webp/README.md`；正式安装/回滚见工作区 `work/pc-webp-v1/README.md`
- 桌面主题：Soft Card v9 + `userstyle` modern（`theme/desktop/`；含嵌套清单完成态、相邻清单行距、表格内 checklist 紧凑行高、分割线上下间距紧凑、绘图对话框顶栏修复等）
- 插件：folder-children **1.6.0**（子文件夹卡片注入笔记列表 + 搜索框文件夹匹配）、open-containing-folder 1.0.0、document-colors、image-date-footer **1.4.0**（图片日期/来源脚注条，标题无日期时用 JPEG EXIF 或截图文件夹 dHash 匹配；资源/文件最早时间始终显示，与文件名/EXIF 不一致时双日期以“类型 时间戳”成对、按时间排序；中文类型/来源名使用微软雅黑；删除图片自动清理空脚注；图片前换行输入的文字保持独立段落）、Note list Preview 固定 134px 高度 + 缩略图缓存/生成后刷新；Freehand Drawing 插件汉化与退出确认框紧凑化、Journal 2.7.0 汉化版
- 富文本：编辑器末尾图片/空段落光标 v9（末尾哨兵只认空块，非空哨兵块后自动补新空行）、空列表项保留、清单复制/粘贴修复、表格 resize 跳变修复、图片批量插入空行、笔记内 `↑`/`↓` 跳转、搜索索引定时自愈、`.crypted` 缓存定时清理、创建副本后自动打开、创建无图副本、顶栏布局预留、图片右键旋转 90° / 笔记区右键菜单图标（`image-rotate-menu`）、复制图片到系统剪贴板（`copy-image-clipboard`：WebP 右键复制回退转换 + Ctrl+C/Cut 写 `image/png`，内部粘贴仍复用原资源）、富文本保存保留行内 span 样式（`preserve-inline-styles`：修复迁移笔记保存时 `font-weight`/`font-family` 等样式丢失）、笔记内图片查看器（`image-viewer`：双击当前笔记图片进入全窗口查看器，←/→ 切换、Delete 移除当前图片，支持 TinyMCE 与 CodeMirror 6 Markdown 编辑器/查看器）
- 标题栏菜单为自定义 HTML 菜单：菜单悬停即时切换，子菜单/勾选项/快捷键显示保留
- Android Soft Card：实体手机当前 **v45**（`android-v45/`；图片一键旋转 90°、阅读模式图片日期脚注、搜索匹配笔记本，并在 v44 卡片元数据之上构建；2027-01-01 中文模拟器验证通过，2027-01-01 22:52:08 已同签名覆盖安装到 HUAWEI HBN-AL00，设备端 base.apk SHA-256 `7a5a33fb…f6b29105` 与本地一致、首轮同步完成）。v44（`android-v44/`，卡片右下角图片张数 + 总占用）与 v43（`android-v43/`，插图即转 WebP q85）为历史版本。历史 v2–v4 仍在 `android-v2/`–`android-v4/`，v5–v45 中间版本与 APK 只在本地工作区保留

## 目录

- `patches/app-asar/`：对 Joplin release `app.asar` 的补丁脚本、注入源码和各自 README（应用顺序见 `patches/app-asar/README.md`）
  - `zh-cn/`：中文翻译映射
  - `notelist-dynamic/`：Note list 摘要修复与运行时刷新基础
  - `notelist-thumb/`：Note list 固定高度 + 缩略图刷新（app.asar 部分）
  - `search-scope/`：搜索范围（全局 / 当前笔记本）
  - `ime-fix/`：中文输入法 IME 修复
  - `editor-trailing/`：富文本末尾图片/空段落光标修复（当前 v9）
  - `titlebar/`：自绘标题栏、菜单图标、菜单悬停切换、应用名 `Joplin云笔记`
  - `context-menu/`：笔记列表右键菜单顺序调整与图标（含 2026-12-29 更新的笔记区菜单图标映射与 9 枚新图标源）
  - `image-rotate-menu/`：图片右键菜单「向左/向右旋转 90°」+ 笔记区右键菜单图标 + WebP MIME 修复
  - `empty-list-items/`：富文本保存保留空列表项
  - `checklist-clipboard/`：富文本清单复制/粘贴修复
  - `table-resize-fix/`：关闭 TinyMCE 表格列/行 resize 条，修复点击表格边界自动改写宽高（含 compact checklist / hr CSS 源块）
  - `image-batch-spacing/`：批量插入图片空行
  - `note-jump-buttons/`：笔记内顶部/底部悬浮跳转按钮 + TinyMCE 英文文案汉化
  - `sync-idle-queue/`：编辑后 15 秒再同步、同步中排队
  - `duplicate-open-copy/`：创建副本后自动选中并打开副本
  - `duplicate-without-images/`：创建无图副本
  - `topbar-layout-fix/`：主界面布局高度预留 38px 自绘顶栏空间（配套主题 `overflow: clip`）
  - `search-index-selfheal/`：搜索索引定时自愈（缺行/漂移/残留）
  - `crypt-cleanup/`：`.crypted` E2EE 上传缓存定时清理
  - `image-date-resources/`：富文本渲染向插件传递 `resourceInfos`，供图片日期脚注读取资源标题
  - `copy-image-clipboard/`：复制图片到系统剪贴板（WebP 右键复制回退转换；Ctrl+C/Cut 附带 `image/png`；内部粘贴复用原资源）
  - `preserve-inline-styles/`：富文本保存保留行内 span 样式（`font-weight`/`font-family`/`font-size` 等；修复有道迁移笔记保存时粗体丢失）
  - `image-viewer/`：笔记内图片查看器（全窗口遮罩、当前笔记图片画廊、←/→ 循环切换、Delete 从当前笔记移除当前图片引用）
  - `insert-webp/`：PC 插图即转 WebP q85（`shim.createResourceFromPath` 内、保存/上传之前；单帧 JPEG/PNG、省≥5% 才替换，alpha/EXIF 保留，跳过 WebP/GIF/APNG/异常时保留原件）
- `plugins/`：本地插件源码与构建脚本；`.jpl` 构建产物不进仓库
  - `folder-children/`（1.6.0）、`open-containing-folder/`、`document-colors/`、`image-date-footer/`
  - `notelistpreview/`：Note list Preview 固定高度/缩略图刷新版源码
  - `journal-localized/`、`notelistpreview-localized/`：中文版构建脚本 + `upstream/` 原始插件源（`localized/` 由 `build.py` 生成，不入库）
  - `js-draw-localized/`：Freehand Drawing 插件汉化、退出确认框紧凑化、顶栏拖拽区修复说明与补丁脚本
- `theme/`：Soft Card 桌面主题（当前 `userchrome.css`、`userstyle.modern.css`、变体、安装脚本）；截图、Android 构建产物不进入仓库
- `tools/`：本地魔改自检脚本和登记表（`check-local-mods.mjs`、`registry.json`）
- `docs/`：各项补丁和插件的详细说明（部分与对应 README 同步副本；`docs/local-mods.md` 为本地魔改台账、`docs/lessons.md` 为经验心得）
- `android-v2/`～`android-v4/`：历史 Android Soft Card 源码补丁与构建说明
- `android-v43/`：Android Soft Card v43 说明、插图即转 WebP q85 原生源码/JS、构建脚本与真机安装记录（当前手机版本；v42 归档在 `android-v42/`）
- `android-v44/`：Android Soft Card v44 说明、卡片元数据源码 diff、构建脚本与中文模拟器验证记录（历史候选，已被 v45 取代）；PC→Android 可合入项盘点见 `docs/android-pc-merge-audit-20270101.md`
- `android-v45/`：Android Soft Card v45 说明、图片旋转/日期脚注/搜索匹配笔记本源码 diff、构建脚本、新原生 `ImageRotator`/`MediaStoreModule` 源码与中文模拟器/真机安装验证记录（当前手机版本）
- `pc-to-phone-2026-12-22/`：PC profile 转手机可导入档案、adb 直写工具和限制说明

## 应用 app.asar 补丁

完整顺序与每个补丁的说明见 [`patches/app-asar/README.md`](patches/app-asar/README.md)。通用流程：

1. 下载对应上游 release，解包 `resources/app.asar` 到工作树。
2. 按 `patches/app-asar/README.md` 的顺序依次应用补丁并重打包（脚本按原始工作区路径编写，使用前按本机路径调整 `root`/`src` 常量；多会话并发时务必基于当前正式包解包并核对全部标记）。
3. 停 Joplin，备份当前 `app.asar`，替换 `resources/app.asar`，重启。
4. 运行 `node tools/check-local-mods.mjs`（或原工作区自检命令），确认标记全部存在。

**注意**：`app.asar` 本身约 229MB，超过 GitHub 单文件限制，且包含上游代码；因此不纳入 Git。安装前的 asar 备份保留在本机工作区。

## 插件

- `plugins/folder-children/`：`local.joplin.folder-children` 1.6.0（桌面子文件夹卡片直接注入笔记列表；1.6.0 增加搜索框文件夹匹配；手机端沿用 1.1.0 验证分支）
- `plugins/open-containing-folder/`：`local.joplin.open-containing-folder` 1.0.0（打开所在文件夹；右键菜单位置由 app.asar 的 context-menu 补丁调整）
- `plugins/document-colors/`：本地文档颜色面板
- `plugins/image-date-footer/`：`local.joplin.image-date-footer` 1.4.0 图片日期/来源脚注条（优先从资源标题解析日期；标题无日期时读 JPEG EXIF 拍摄时间兜底，右侧显示 `EXIF`；剪贴板哈希标题截图在 `screenshotDate.js` 中与 `D:\Picutres\电脑截图` 做 dHash 匹配并写 `screenshot-dates.json`，右侧显示「截图」；资源/文件最早时间始终显示（排除 2000 年前），与文件名/EXIF 不一致时两个日期以“类型 时间戳”成对、按时间从早到晚排列；只读 CSS 显示，不写回正文；删除图片时由 `tinyMceCleanup.js` 自动移除空 wrapper，图片前换行输入的文字自动移回独立段落，CSS `:not(:has(> img))` 兜底；详见 `docs/plugins/image-date-footer.md`）
- `plugins/notelistpreview/`：Note list Preview 固定高度 + 缩略图缓存/异步生成/生成后刷新版源码；按 README/构建脚本在本地生成 `.jpl`
- `plugins/journal-localized/`、`plugins/notelistpreview-localized/`：中文版构建（`build.py` 从 `upstream/` 生成 `localized/` 与 `.jpl`，生成物不入库）
- `plugins/js-draw-localized/`：Freehand Drawing（js-draw）汉化补丁脚本与退出确认框/顶栏拖拽修复说明

本仓库只保存插件源码、manifest 和构建脚本；`.jpl` 安装包请在本地按各插件 README / 构建脚本生成，不纳入 Git。文中的截图路径均指本地保留的 `screenshots/`。

## 主题

`theme/desktop/` 是当前 Soft Card 桌面主题（`userchrome.css`、`userstyle.modern.css`、变体、`apply.ps1` / `rollback.ps1`）。当前 `userchrome v9`、`userstyle modern` 的最新段包含自绘标题栏样式、普通/清单列表缩进、嵌套清单完成态和相邻清单行距修复、表格内 checklist 紧凑行高、分割线上下间距紧凑、绘图对话框顶栏修复等。截图和构建产物只保存在本地工作区。

`theme/android/` 保存 Android 主题源码补丁和构建脚本（历史基线）；生成的 APK 不入库（体积原因）。当前 Android v42 的说明与源码补丁见 `android-v42/`。

## 为什么不 fork 上游

- 本仓主体是 **release 级别 app.asar 补丁 + 插件 + 个人部署配置**，不是上游源码提交。
- 上游 Joplin 是大型 TypeScript monorepo；fork 的合并成本和重打补丁成本都高于在独立部署仓维护。
- 如需向上游提交源码级改动，请另建一个独立 fork，与这个部署仓分开。

## 不存放的内容

- Joplin profile、`database.sqlite`、笔记资源、`.crypted` 文件
- 完整 `app.asar`、`app.asar.unpacked`、安装包缓存、APK、`.jpl` 插件包、`.idsig`
- 截图（保存在本地 `screenshots/`，不入库）
- 构建日志、临时解包树、测试 profile/userdata、测试数据与备份（`.gitignore` 已排除 `*.asar`、`*.sqlite`、`*.apk`、`*.jpl`、`*.log`、`backup/`、`screenshots/`、`node_modules/` 等）
- WebDAV/API 凭据、E2EE 密钥、插件日志
- 个人快捷方式、本地备份、AutoCompress 状态
- PC→手机转换生成的 `pc-to-phone-export/` 数据（约 40GB）和手机 push 状态

## 升级流程（手动）

1. 拉取上游 release，解包到临时工作树。
2. 按 `patches/app-asar/README.md` 依次重做补丁；重新构建。
3. 更新插件、主题；运行自检；验证后在本仓更新版本/hash、提交。
4. 自动更新保持关闭，由人工执行。

## Android

### Android Soft Card v42（2026-12-25，当前手机版本）

- `android-v42/`：周记粗体（ProseMirror 识别 `font-weight`/`font-style` 内联样式）+ 退出编辑器立即同步 + WebDAV 同步大列表分块解析/让出 JS 线程；修正此前 v2–v4 的基础文档仍保留在 `android-v2/`～`android-v4/`。
- 本仓库不存放 APK 或截图；v42 APK `joplin-3.7.15-softcard-v42.apk`（SHA-256 `22028A1D...`，186,827,015 字节）保存在本地工作区 `modern-card-ui-android-2026-12-23-v42/`。
- 详细说明见 [`android-v42/README.md`](android-v42/README.md) 与 [`android-v42/mobile-fixes-2026-12-25.md`](android-v42/mobile-fixes-2026-12-25.md)。

### Android Soft Card v2 / v3 / v4（历史）

- `android-v2/`：原生笔记列表卡片（摘要/日期/首图缩略图/待办）与内嵌子文件夹卡片；应用显示名 `Joplin云笔记`（包名仍为 `net.cozic.joplin`）；基于官方 Joplin Android 3.7.15，替换 JS bundle 与 `app_name` 资源，签名沿用；新增“从官方版导入配置档案”。APK `joplin-3.7.15-softcard-v2.apk`（SHA-256 `58DF4683...`）保存在本地工作区，不入库。
- `android-v3/`：紧凑密度（列表项 118dp、卡片 112dp、1 行标题 + 3 行摘要 + 18dp 日期胶囊 + 64dp 缩略图；侧栏行高 34dp，底部操作默认收起，移除侧栏“切换配置档案”入口）。APK `joplin-3.7.15-softcard-v3.apk`（SHA-256 `714F451C...`）不入库。
- `android-v4/`：在 v3 基础上只调整侧栏留白（顶部 20dp→4dp、底部 16dp→4dp）。APK `joplin-3.7.15-softcard-v4.apk`（SHA-256 `E2120DD4...`）不入库。
- 各版本签名证书 SHA-256 均为 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`（`CN=Joplin Modern Card, O=Local, C=CN`）。
- PC → Android 直接迁移工具在 [`pc-to-phone-2026-12-22/`](pc-to-phone-2026-12-22/README.md)：先转换 PC profile，再通过手机内导入或同签名 debuggable 助手 APK + adb 直写新配置档案；默认不复制 `.crypted`，WebDAV/E2EE 密码默认需重新输入，也可用可选的 `configure_phone_sync.py` 从 Windows 凭据管理器补入。
- 旧版方案仍保留在本地 `android/`（官方 APK + 手机端 `.jpl`）与 `modern-card-ui-2026-12-21/android/`；不在本仓库存放构建产物。
