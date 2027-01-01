# Android 端 Soft Card 现代卡片主题

> 这是 2026-12-21 的第一版 Android Soft Card（只做视觉、笔记列表仍只有标题）。2026-12-22 的 v2 已在 `../../modern-card-ui-android-2026-12-22/` 实现原生笔记卡片（摘要/缩略图/日期/待办）与内嵌子文件夹卡片；本目录保留第一版构建与 A 方案插件历史。

## 交付物

- `joplin-3.7.15-softcard.apk`：可直接安装的自定义 Joplin（仅界面样式改动）。
  - 包名：`net.cozic.joplin`；版本：`3.7.15`（versionCode `2097824`，与官方一致）。
  - 大小：186,261,406 字节。
  - SHA-256：`4449A01E30C48697CBA55463579D0CD555039C73A0DD9E90BB05955E4B8F8030`。
  - 签名：本机专用签名 `CN=Joplin Modern Card, O=Local, C=CN`，APK Signature Scheme v2 + v3；证书 SHA-256 指纹 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`。
  - 基于官方 `D:\Program\Joplin\Joplin-Android-3.7.15.apk`，**只替换了 `assets/index.android.bundle`**（重新编译的 Hermes 字节码），保留全部原生代码、资源和权限；没有预埋插件。
- `source-patch.diff`：相对 Joplin 上游 tag `v3.7.15` 的 12 个源文件改动（统一 diff，约 17 KB）。
- `build-apk.ps1`：在本机已准备好依赖的源码树上重新生成 bundle、替换 APK、对齐、签名并验证（说明见下）。
- `tools/patch-apk.py`：把新的 `index.android.bundle` 写入官方 APK 的辅助脚本。
- `screenshots/`：Android 14（x86_64）模拟器实测截图，浅色与深色，含列表、笔记、侧栏、编辑器、设置和弹出的新增菜单。

> 签名的 keystore 与口令**不随交付目录分发**，保留在本机 `work\modern-card-ui\signing\`（keystore 是 `modern-card.p12`，口令文件同目录）。请自行备份 keystore 与口令；之后要用同一把钥匙才能覆盖安装新版本，丢失后只能卸载重装。

## 已改动的界面

只做视觉改造，不改数据库字段、同步/E2EE、插件接口或导航逻辑：

- 主题色板（`global-style.ts`）：浅色背景 `#F4F6FA`、卡片 `#FFFFFF`、主文字 `#1D2433`、强调色 `#1D7AFC`；深色背景 `#0F141C`、卡片 `#171E29`、主文字 `#EAF0F7`、强调色 `#5DA0FF`。默认 Light/Dark 主题生效；其他内置主题保留原色。
- 顶栏（`ScreenHeader`）：卡片色表面、1px 细分隔线、取消阴影、标题字重/字号调整。
- 笔记列表（`NoteList` / `NoteItem`）：灰底上白色圆角卡片、细边框、轻阴影、选中柔蓝底、卡片间距、FAB 底部留白（最后一条不会被 FAB 挡住）；逻辑仍只显示标题。
- 侧栏（`side-menu-content`）：白色/深色抽屉、圆角选中态、行距和文字层级；保留文件夹图标。
- 笔记页面（`Note`）：白色/深色表面、标题层次、更大的标题字，查看器和 Markdown/富文本编辑器背景跟随主题。
- 设置（`ConfigScreen` 样式、`SettingsToggle`）：圆角选中态、字体层次、开关使用主题强调色（原为 Android 原生青色）。
- 对话框与菜单（`DialogManager`、`BottomDrawer`、`BottomDrawerMenu`）：表面色、16px 圆角、圆角菜单项、分隔线。
- `root.tsx`：PaperProvider 颜色与圆角、状态栏浅/深图标和背景色跟随主题。状态栏在浅色模式下改为深色图标（原应用固定白色图标，白底会看不见）。
- 注意：Android 底部系统导航栏在部分 Android 14 设备上仍由系统控制颜色；这不属于 Joplin 的界面层，本次没有改动。

没有新增原生列表摘要/缩略图（B 方案）；原生列表仍是标题列表，只是变为卡片视觉。

## 安装到实体手机（请先自行备份）

自定义 APK 的签名与原版不同，Android 不允许覆盖安装，也不能接收 Google Play 的官方更新：

1. 在手机 Joplin 中先完成同步，确认所有笔记/资源已上传；同时确保记得 E2EE 主密钥密码（同步恢复时需要）。重要数据建议另外做一次 JEX 导出备份。
2. 关闭 Joplin；卸载手机上的官方 Joplin（**会清空 App 本地数据**，已同步的云端数据不受影响）。
3. 把 `joplin-3.7.15-softcard.apk` 传到手机，允许“安装未知应用”后安装。
4. 启动后按原来的同步目标（WebDAV / Joplin Cloud 等）配置同步并输入 E2EE 密码，等待数据恢复。
5. 如使用本地插件：在设置中启用插件支持后重新安装 `.jpl`（插件支持代码未改动；本次没有在自定义 APK 上重新走一遍插件安装流程）。
6. 建议保留官方 APK `D:\Program\Joplin\Joplin-Android-3.7.15.apk` 作为回退；若要回退，同样先同步/备份，再卸载自定义 APK，装回官方版。

不需要 root，不需要额外权限。应用内其他屏幕默认继承共享主题色；相机/扫描等专用界面未单独调整。

## 验证记录

- 源码依赖安装、本地包构建与 TypeScript 类型检查通过；生成的 Android release JS bundle 经 Hermes 编译为与官方一致的字节码魔数 `c6 1f bc 03`。
- 生成的自定义 APK 用 `apksigner verify` 验证通过（v2/v3）；`zipalign -c 4` 验证通过。
- Android 14 模拟器（AVD `JoplinTest`，1080×2340，x86_64，read-only）上：卸载官方版、安装自定义 APK，首次启动进入欢迎笔记列表；无 React Native 致命错误。
- 实测并截图：浅色/深色主列表、打开笔记、Markdown 编辑器、侧栏、设置首页、外观设置（浅/深主题自动随系统切换）、地理位置权限对话框、FAB 新增笔记菜单。浅色与深色主题切换通过系统夜间模式验证。
- 说明：列表/笔记/编辑器/侧栏/FAB 截图来自同一主题代码的倒数第二轮构建；之后只追加了 `SettingsToggle` 开关强调色修复，最终 APK 重新安装后复测了启动、主列表和外观设置（蓝色开关见 `android-dark-settings.png`）。
- 未覆盖所有 Joplin 屏幕，也未在实体手机上安装；未修改正式手机数据。
- 自定义 APK 在模拟器上使用全新 profile（欢迎笔记）；没有在模拟器上登录同步，因此同步恢复流程是文档步骤、未在该 APK 上做端到端验证。

## 源码与构建

- 源码基线：`work/joplin-android-3.7.15/`（上游 v3.7.15 仓库快照）。改动文件即 diff 中列出的 12 个文件；生成的 `*.js` 是 TypeScript 编译产物，不属于补丁。
- 原始构建步骤（本次实际使用）：

  ```powershell
  # 依赖安装使用 Yarn 4；根仓库 postinstall 在中文路径上会因 Yarn shim 路径乱码失败，
  # 所以安装后我改用 ASCII junction + 直接 node .yarn\releases\yarn-4.16.0.cjs ...
  # 1) 构建 app-mobile 依赖与 app-mobile 资源/packageInfo
  node .yarn\releases\yarn-4.16.0.cjs workspaces foreach -R --topological-dev --from @joplin/app-mobile --jobs 2 run build
  # 2) 生成 app-mobile 与全部 workspace 的 .js（Metro 需要这些 .js，例如 dropbox-login.js、lib/locale.js）
  node .yarn\releases\yarn-4.16.0.cjs workspace @joplin/app-mobile tsc
  node .yarn\releases\yarn-4.16.0.cjs workspaces foreach --worktree --parallel --interlaced --jobs 2 run tsc
  # 3) Metro + Hermes + 替换 APK + 对齐 + 签名
  .\build-apk.ps1 -SourceDir D:\工作综合区\joplin-migration\work\joplin-android-3.7.15
  ```

- `build-apk.ps1 -Prepare` 可以重新执行第 1、2 步；默认只做第 3 步。当前 `build-apk.ps1` 默认直接指向工作区源码 `D:\工作综合区\joplin-migration\work\joplin-android-3.7.15`（2027-01-01 起 D 盘根目录的 `D:\joplin-android-build` Junction 已删除）。
- 本机 Android SDK 在 `D:\Program\Android\Sdk`（platforms/android-36、build-tools/36.0.0），JDK 17 在 `C:\Program Files\Java\jdk-17`。
- 在干净的上游源码上应用补丁：在源码根运行 `git apply source-patch.diff`（补丁按上游 tag `v3.7.15` 生成），然后安装依赖并执行上面的构建流程。

## 截图索引

- `screenshots/android-light-main.png` / `screenshots/android-dark-main.png`：主笔记列表。
- `screenshots/android-light-note.png` / `screenshots/android-dark-note.png`：笔记查看。
- `screenshots/android-dark-editor.png`：Markdown 编辑器。
- `screenshots/android-light-menu.png` / `screenshots/android-dark-menu.png`：侧栏。
- `screenshots/android-light-settings.png`：设置首页。
- `screenshots/android-dark-settings.png`：外观设置（主题开关）；浅色自动主题验证时为蓝色开关。
- `screenshots/android-dark-fab-menu.png`：新增笔记/附件菜单。
