# Android Soft Card v2：原生笔记卡片与内嵌子文件夹

2026-12-22。基于官方 Joplin Android **3.7.15** 源码重新构建，仍只替换 `assets/index.android.bundle`，不改包名、版本号、原生代码、资源和权限。

- APK：`joplin-3.7.15-softcard-v2.apk`
- 版本：`3.7.15`（versionCode `2097824`）
- 大小：186,343,326 字节
- SHA-256：`46A930D9C14CDB0D108FDC42C0A5124F25D2A28CF2D0BEBC02849D1D0BA4442F`
- 签名：沿用第一版 Soft Card 的 `CN=Joplin Modern Card, O=Local, C=CN`；证书 SHA-256 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`；v2 + v3 验证通过。
- 与第一版 Soft Card 同签名，可直接覆盖安装上一版自定义 APK；官方 APK 因签名不同需要先卸载。
- 源码：`work/joplin-android-3.7.15/`；累计源码补丁：`source-patch-v2.diff`（相对上游 tag `v3.7.15`，15 个文件）。

## 本次改造

### 1. 原生笔记列表直接显示预览卡片

改的是 Android 原生 `NoteItem`，不是额外插件或面板。每条笔记现在显示：

- 标题（最多 2 行）；
- 正文摘要（最多 3 行；由本地数据库截取正文后做 Markdown/HTML 纯文本清理）；
- 蓝色日期/时间胶囊；
- 第一张可用图片的方形缩略图（84dp；不是桌面插件那种异步缩略图缓存）；
- 待办复选框与完成态；
- 选中状态：柔和蓝底、蓝色边框、日期胶囊改用卡片表面色；
- 搜索高亮标题仍然保留。

摘要和缩略图只对当前列表可见行懒加载，结果按“笔记 id + 更新时间”缓存；修改笔记时间后会重新读取。搜索页复用同一个 `NoteItem`，所以搜索结果也有卡片摘要；但搜索页不显示子文件夹卡片。

![浅色笔记列表](screenshots/light-note-list.png)

![深色笔记列表](screenshots/dark-note-list.png)

### 2. 子文件夹卡片内嵌在原生列表顶部

`NoteList` 继续使用原生 `FlatList`，把当前文件夹的直接子文件夹作为 `ListHeaderComponent`：

- 卡片显示黄色文件夹图标、文件夹标题、文件夹更新时间；
- 当前目录下的排布顺序与桌面插件一致，按标题 `zh-CN` 排序；
- 点击卡片导航到子文件夹；
- 标签、智能筛选、搜索页和笔记多选模式下不显示子文件夹卡片；
- 当前文件夹本身显示在 Android `ScreenHeader` 标题中，因此不再重复加桌面插件那条文件夹标题栏；
- 文件夹有子文件夹但没有直接笔记时，仍显示子文件夹卡片，并在下面显示空列表提示。

![浅色：子文件夹 + 笔记](screenshots/light-folder-and-notes.png)

![深色：子文件夹 + 笔记](screenshots/dark-folder-and-notes.png)

### 3. Soft Card 视觉

继续使用上一版已经写入原生主题的 Soft Card 色板与圆角（浅色 `#F4F6FA / #FFFFFF / #1D7AFC`，深色 `#0F141C / #171E29 / #5DA0FF`），本次把卡片圆角、边框、阴影、日期胶囊、选中态和文件夹卡片统一到同一套视觉。没有改数据库字段、同步、E2EE、包名或权限。

## 与 PC 版的差异

这些是 Android 平台或本次“只替换 JS bundle”构建路线下没有照搬的项，不是遗漏：

- **桌面标题栏、窗口控制、自绘标题栏菜单、菜单悬停切换**：Android 是系统状态栏 + `ScreenHeader`，没有桌面窗口标题栏和鼠标悬停菜单。
- **PC 右键菜单的排序、原生图标和“打开所在文件夹”**：Android 没有右键；长按菜单仍是原生底部菜单，`open-containing-folder` 仍只适合桌面。
- **PC `Note list (Preview)` 插件的完整模板/设置/渲染器**：手机端不使用插件 renderer；这里实现的是固定的原生卡片布局。PC 的 `firstLine`/`noteLine`/`lastLine`、布局 2、插件设置项没有对应实现。
- **PC `folder-children` 插件在桌面笔记列表里注入的额外当前文件夹标题栏**：Android 的 `ScreenHeader` 已显示当前文件夹；模块里只内嵌子文件夹卡片。
- **桌面标题栏里的应用显示名、桌面图标、窗口按钮**：Android 应用名/启动器图标没有重编资源，仍是官方 Joplin；本次只替换 JS bundle。
- **Android 系统底部导航栏**：深色主题下系统导航栏仍可能是浅色（由 Android 系统控制），本次未改；见 [深色笔记列表](screenshots/dark-note-list.png) 底部。

### 实测效果有妥协、但保留的项

- **单屏可读条数下降**：为了接近 PC，保留 3 行摘要、日期胶囊和 84dp 缩略图，带缩略图的卡片明显比旧标题列表高（见两张笔记列表截图）。若以后更在乎密度，可再提供“2 行摘要 / 无缩略图”的紧凑版。
- **缩略图不是缓存缩略图**：直接让 React Native `Image` 加载原图的 `file://` 路径并裁成 84dp 方形；超过 8MB、未下载、加密或 SVG 的图片不显示缩略图。大目录连续滚动可能比桌面版更容易占用内存。
- **摘要不是完整渲染**：只做纯文本清理，不渲染表格、代码块高亮、链接样式或图片替代文字。
- **子文件夹卡片不设桌面插件那种“最多显示 5 行”的滚动上限**：当前会把当前文件夹的全部直接子文件夹铺在列表头部；子文件夹很多时，首屏会更长。
- **搜索高亮只作用于标题**：摘要中的搜索词不会高亮。

## 验证

环境：Android 14 模拟器（AVD `JoplinTest`，API 34，x86_64，1080×2340），独立测试 profile；未安装到实体手机，未在自定义 APK 上做一次完整同步恢复流程。

已实测：

- 新 APK 安装成功，启动无 JS 致命错误；
- 浅色/深色主题切换；
- 文件夹“【归档材料】”内嵌子文件夹卡片，卡片点击进入子文件夹；
- 文件夹“项目心得”无直接笔记但有子文件夹，卡片下方显示空列表提示；
- 有图片的笔记显示 3 行摘要、日期胶囊与缩略图；
- “All notes”视图正常显示卡片，且不显示子文件夹卡片；
- 长按进入多选，选中卡片蓝色边框，子文件夹卡片在选中模式隐藏；
- 待办卡片显示复选框；
- 点击笔记卡片打开笔记；
- 返回列表、暗色模式切换后卡片/缩略图继续正常；
- APK `apksigner` v2/v3、`zipalign` 通过。

附加截图：[子文件夹空列表](screenshots/folder-cards-empty-notes.png)、[选择模式](screenshots/selection-mode.png)、[待办卡片](screenshots/todo-card.png)、[打开笔记](screenshots/note-open.png)、[暗色侧栏](screenshots/dark-sidebar.png)。

## 安装与卸载

1. 先同步/导出备份；定制 APK 的签名与原版不同，不能覆盖安装官方 Joplin。
2. 如果手机上装的是官方版：卸载官方 Joplin（会清空本地数据，云端数据需重新同步），再安装本 APK。
3. 如果手机上装的是上一版 Soft Card 自定义 APK：本 APK 同签名，可直接覆盖安装。
4. 本版不再需要手机端的 `local.joplin.mobile-note-previews` 和 `local.joplin.folder-children` 插件；如果之前装过，建议卸载以免出现额外的拼图面板/面板入口。Journal 等其他插件不受影响。
5. 回退：保留官方 APK 和上一版 Soft Card APK；回退前先同步/导出。

## 构建

源码依赖与产物构建步骤沿用 `../modern-card-ui-2026-12-21/android/README.md`。本次实际执行：

```powershell
# 在 work\joplin-android-3.7.15 中
node .yarn\releases\yarn-4.16.0.cjs workspace @joplin/app-mobile tsc
node .yarn\releases\yarn-4.16.0.cjs eslint --quiet packages/app-mobile/components/NoteItem.tsx packages/app-mobile/components/NoteList.tsx packages/app-mobile/components/NoteListPreview.ts packages/app-mobile/components/FolderCards.tsx

# 在 modern-card-ui-android-2026-12-22 中
.\build-apk.ps1 -SourceDir D:\joplin-android-build -OutputApk .\joplin-3.7.15-softcard-v2.apk
```

首次准备依赖时给 `build-apk.ps1` 加 `-Prepare`（依赖已安装时只需要上面的 tsc + 打包）。`build-apk.ps1` 和 `tools/patch-apk.py` 已复制到本目录；`build-apk.ps1` 的签名口令仍引用本机 `work\modern-card-ui\signing\`，不随交付目录分发。

`source-patch-v2.diff` 已用 `git apply --check` 在上游 v3.7.15 文件集上验证通过；补丁包含上一版桌面/Android Soft Card 的 12 个文件改动、`packages/lib/models/Note.ts` 的 `listPreview` 截取方法，以及新增的 `NoteListPreview.ts`、`FolderCards.tsx`。
