# Android Soft Card v2：Joplin云笔记（原生笔记卡片与内嵌子文件夹）

> 后续版本：`../modern-card-ui-android-2026-12-22-v3/`（紧凑卡片 118dp 行高、一屏 5 条、紧凑侧栏、底部按钮默认收起）。本目录为 v2 基线和回退包。

2026-12-22。基于官方 Joplin Android **3.7.15** 源码重新构建；替换 `assets/index.android.bundle`、把应用显示名 `app_name` 改为 `Joplin云笔记`、新增“从官方版导入配置档案”的本地迁移入口，并完成长列表固定行高、缩略图缓存和滚动稳定性优化；不改包名、版本号、原生代码和权限。

- APK：`joplin-3.7.15-softcard-v2.apk`
- 应用显示名：`Joplin云笔记`（桌面/应用信息显示名；包名仍是 `net.cozic.joplin`，启动器图标仍是原 Joplin 图标）
- 版本：`3.7.15`（versionCode `2097824`）
- 大小：186,499,277 字节
- SHA-256：`58DF4683166C1F734DAF32578C643BD431C9BFEED76EC766D7D52E24ED4DDFE1`
- 签名：沿用第一版 Soft Card 的 `CN=Joplin Modern Card, O=Local, C=CN`；证书 SHA-256 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`；v2 + v3 验证通过。
- 与第一版 Soft Card 同签名，可直接覆盖安装上一版自定义 APK；官方 APK 因签名不同需要先卸载。
- 源码：`work/joplin-android-3.7.15/`；累计源码补丁：`source-patch-v2.diff`（相对上游 tag `v3.7.15`，20 个文件）。

![应用信息显示名](screenshots/app-label-joplin-yun.png)

![从官方版导入配置档案入口](screenshots/import-profile.png)

## 本次改造

### 1. 原生笔记列表直接显示预览卡片

改的是 Android 原生 `NoteItem`，不是额外插件或面板。每条笔记现在显示：

- 标题（最多 2 行）；
- 正文摘要（最多 3 行；由本地数据库截取正文后做 Markdown/HTML 纯文本清理）；
- 蓝色日期/时间胶囊；
- 第一张可用图片的方形缩略图（84dp；优先使用本地持久化缩略图缓存，见第 5 节）；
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

### 4. 从官方版导入配置档案

图形界面：**配置 → 导入/导出 → 从官方版导入配置档案**。它读取官方版“导出配置档案”生成的 `JoplinProfileExport` 文件夹（其中包含 `joplin.sqlite` 和 `resources`），复制后作为新的配置档案导入并自动切换：

- 不改动当前正在使用的配置档案，出错时可以直接回到原档案；
- 数据库整库复制，笔记 ID、文件夹、标签、资源记录、同步配置和同步状态都随档案保留；
- 资源文件逐个复制，并显示已复制的资源数量；
- 导入完成后自动重启并切换；
- 不需要重新从云端下载基础笔记和图片，但会先在本地完整复制一次配置档案（大库仍需要受存储速度限制的本地复制时间）。

官方版的“导出配置档案”没有包含插件文件和插件数据目录，因此插件需要在定制版里重新安装；默认只按官方版的默认配置档案 `joplin.sqlite` 导入，若官方版建过多个配置档案需要先确认。**不要用 JEX 做整体替换**：本版本的 JEX 导入会重新分配 ID，后续对同一同步目标可能产生重复项或重新上传。

### 5. 长列表固定行高、缩略图缓存与滚动稳定

按 PC 版 `work/notelist-dynamic-README.md` 第 9 节同一问题域，补上 Android 列表的布局和缩略图管线：

- **固定列表行高**：`NoteListLayout.ts` 定义卡片 158dp、列表项 168dp。`NoteItem` 固定卡片高度、3 行摘要槽和日期槽，标题本身不再强制占两行；加载摘要或缩略图时，行高和上下位置不变化。
- **固定位置缩略图**：缩略图固定 84×84dp；缺失时先显示同尺寸占位块，再替换为缩略图，不产生横向/纵向跳动。卡片内不再为了占位额外套一层视图，避免每行增加无谓的渲染节点。
- **持久化缩略图缓存**：只取笔记首张可用图片，生成 168px 方形 JPEG（质量 0.7，约数 KB 一张），存到应用 cache 的 `note-list-thumbnails/<resourceId>-<updatedTime>.jpg`。生成一次后跨重启复用；生成任务串行、之间有 50ms 让步；只为仍挂载且仍在等待的行保留任务，滚过的行不会长期占着队列。
- **生成后刷新可见行**：每个等待中的卡片订阅自己的缩略图缓存键；后台生成完成后失效对应预览缓存并通知订阅者重新读取，无需重启列表。生成失败回退原图；超过 8MB、加密、SVG 或尚未下载的资源仍不生成缩略图。
- **滚动条映射**：`FlatList` 使用固定 168dp 行高；文件夹头部的高度通过 `onLayout` 实测（初始 8dp 顶部间距也包括在头部高度里），`getItemLayout` 的偏移按“实测头部高度 + 索引 × 168dp”计算；列表 contentContainer 不再单独加顶部 padding。这样有/无子文件夹头部时，偏移都与真实内容位置一致。
- **保持默认窗口参数**：开发中试过缩小 `windowSize`/`maxToRenderPerBatch`，但在模拟器合成数据上看不到可重复的帧收益，因此最终保留 `FlatList` 默认窗口和批次参数。

长列表合成测试在加载缩略图前后的对照（上：占位；下：生成完成）：

![长列表缩略图加载中](screenshots/longlist-thumbnail-pending.png)

![长列表缩略图生成完成](screenshots/longlist-thumbnail-loaded.png)

## 与 PC 版的差异

这些是 Android 平台或本次基于官方 APK 的 JS bundle + 资源标签替换路线下没有照搬的项，不是遗漏：

- **桌面标题栏、窗口控制、自绘标题栏菜单、菜单悬停切换**：Android 是系统状态栏 + `ScreenHeader`，没有桌面窗口标题栏和鼠标悬停菜单。
- **PC 右键菜单的排序、原生图标和“打开所在文件夹”**：Android 没有右键；长按菜单仍是原生底部菜单，`open-containing-folder` 仍只适合桌面。
- **PC `Note list (Preview)` 插件的完整模板/设置/渲染器**：手机端不使用插件 renderer；这里实现的是固定的原生卡片布局。PC 的 `firstLine`/`noteLine`/`lastLine`、布局 2、插件设置项没有对应实现。
- **PC `folder-children` 插件在桌面笔记列表里注入的额外当前文件夹标题栏**：Android 的 `ScreenHeader` 已显示当前文件夹；模块里只内嵌子文件夹卡片。
- **应用显示名已经改为 `Joplin云笔记`，但启动器图标仍是官方 Joplin 图标**；桌面窗口按钮不存在。
- **Android 系统底部导航栏**：深色主题下系统导航栏仍可能是浅色（由 Android 系统控制），本次未改；见 [深色笔记列表](screenshots/dark-note-list.png) 底部。

### 实测效果有妥协、但保留的项

- **单屏可读条数下降、短笔记留白**：为了接近 PC 并稳住滚动条，列表项固定 168dp、卡片固定 158dp；保留 3 行摘要、日期胶囊和 84dp 缩略图。标题只有 1 行或摘要不足 3 行的笔记会在卡片下方/摘要槽里留下空白，卡片密度低于旧标题列表。若以后更在乎密度，可再提供“2 行摘要 / 无缩略图”的紧凑版。
- **缩略图只处理首图和有限格式**：缩略图取首张可用图片，生成 168px JPEG 缓存；超过 8MB、未下载、加密或 SVG 的图片不生成缩略图，生成失败时回退原图。缩略图存在应用 cache 里，系统清除 cache 后会重新生成。当前只在 18 个图片资源（16 个生成成功）的合成测试集上验证，不代表正式库 35,000+ 个唯一图片的规模。
- **固定高度以默认系统字体缩放为准**：卡片/摘要槽按默认字号设计；系统“大字号/无障碍字体缩放”、横屏和平板宽度没有单独测试，放大字体后固定高度可能裁切文字。这是当前版本的主要未验风险。
- **摘要不是完整渲染**：只做纯文本清理，不渲染表格、代码块高亮、链接样式或图片替代文字。
- **子文件夹卡片不设桌面插件那种“最多显示 5 行”的滚动上限**：当前会把当前文件夹的全部直接子文件夹铺在列表头部；子文件夹很多时，首屏会更长。
- **搜索高亮只作用于标题**：摘要中的搜索词不会高亮。

## 验证

环境：Android 14 模拟器（AVD `JoplinTest`，API 34，x86_64，1080×2340），独立测试 profile；未安装到实体手机，未在自定义 APK 上做一次完整同步恢复流程。

已实测：

- 新 APK 安装成功，启动无 JS 致命错误；
- Android 系统“应用信息”页显示 **Joplin云笔记**，包名仍为 `net.cozic.joplin`；
- 在官方 Joplin 上直接安装报签名不匹配；卸载后恢复测试数据，再在上一版自定义 APK 上直接覆盖安装新 APK 成功，17 篇笔记在更新前后保持不变；
- 在应用内实际执行“导出配置档案”，确认导出目录结构为 `JoplinProfileExport/joplin.sqlite`（以及 `resources/`）；
- 在应用内实际执行“从官方版导入配置档案”：复制 17 篇笔记、130 个资源文件，`pragma integrity_check` 返回 `ok`；导入后的新配置档案为当前配置档案，笔记数仍为 17，`sync.target`、`sync.6.path`、`sync.6.username`、`sync.lastLocalSyncInfo`、`sync.lastRemoteSyncInfo` 与来源档案一致；
- 导入完成自动重启、正常启动，界面仍显示卡片和子文件夹；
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

长列表与缩略图缓存专项（Android 14 模拟器，`-gpu swiftshader_indirect`，1080×2340，440 dpi）：

- 测试 profile：2000 条合成笔记 + 3 个直接子文件夹；18 个图片资源（16 个 ≤8MB 能生成缩略图，2 个超过 8MB 按设计跳过）；标题/摘要/待办混合，部分笔记重复引用图片。
- **行高固定**：长按/点击区域的 `uiautomator` 边界显示每条列表项起点相差 462px，即 168dp；卡片可点击区域高 429px（约 156dp，含内边距），3 行摘要、日期胶囊和缩略图加载前后位置不变。旧版是变量行高。
- **冷缓存**：清空/移走缩略图 cache 后启动最终签名 APK；约 1.3 秒截图可见图片卡片显示 84dp 灰色占位块，约 7 秒后缩略图全部替换；文件夹头、笔记行位置一致，cache 生成 16 个文件；最终包显示名 `Joplin云笔记` 也复核通过。
- **带子文件夹头部滚动**（开发构建，同一行高和头部实现）：`getItemLayout` 使用实测头部高度（3 个子文件夹卡片约 600px）；20 次快速滑动无空白卡片、无顶部偏移。
- **到底稳定**（开发构建，同一行高和头部实现）：2000 条列表滚动到末尾后连续两次、间隔 4 秒检查，可见最后 4 条为 1997–2000，无跳回/空白；内容顶部不再额外加 padding。
- **A/B 帧时间/内存**（同一测试 profile、同一套 10 次上滑，等待 app 启动稳定后测试；测试 JS bundle 与最终 APK 相同，仅最终包多改显示名资源）：2 次成对测量中，旧版（性能改动前）PSS 243.6–244.8 MB、jank 0.38–0.58%、50 分位 19–26 ms；新版 PSS 219.5–220.9 MB、jank 0.38–0.57%、50 分位 21–22 ms。**结论：本轮合成数据上没有观察到可重复的帧时间/卡顿率提升；内存 PSS 下降约 24 MB；行高/滚动条稳定性、占位和缓存是已确认的收益。** 模拟器使用软件 GPU，帧时间波动较大；没有用 35,000+ 个唯一图片或实体手机复测。

附加截图：[子文件夹空列表](screenshots/folder-cards-empty-notes.png)、[选择模式](screenshots/selection-mode.png)、[待办卡片](screenshots/todo-card.png)、[打开笔记](screenshots/note-open.png)、[暗色侧栏](screenshots/dark-sidebar.png)。

## 与当前 Joplin 的冲突、更新和数据关系

- 包名仍是 `net.cozic.joplin`，只是显示名改为 `Joplin云笔记`；Android 不会把它当成第二个应用，安装后仍只有一个 Joplin。
- **当前装的是官方 Joplin**：官方签名与定制版签名不同。直接在官方版上安装会失败，错误为 `INSTALL_FAILED_UPDATE_INCOMPATIBLE: Existing package net.cozic.joplin signatures do not match`（本轮已在模拟器复现）。**不能直接覆盖，但现在有本地迁移办法**：先在官方版“导出配置档案”，卸载官方版，再安装本 APK，用“从官方版导入配置档案”导入；不需要重新从云端同步基础数据。不要跳过导出直接卸载。
- **当前装的是上一版 Soft Card 自定义 APK**：本 APK 与它同签名、同包名，直接覆盖安装即可，数据库、资源、设置和插件文件都继承。本轮在模拟器上实测：更新前 17 篇笔记，更新后仍为 17 篇，启动正常。
- **想官方版和定制版同时存在**：需要把定制版改成独立 applicationId（例如 `net.cozic.joplin.softcard`），那会成为两套数据、两个应用，不能自动继承当前数据；本 APK 没有改包名。
- 应用显示名改动不改变包名和签名，因此不会改变上面任何一条更新/数据规则。

## 安装与卸载

### 从官方版切换（保留本地数据，不重新同步）

1. 先确保官方版已经同步，或至少确认手机上现有数据完整；建议再同步一次并保留云端备份。
2. 在官方版进入 **配置 → 导入/导出 → 导出配置档案**，选择一个可用目录（例如在 Download 下新建一个文件夹），等待出现 “Profile has been exported!”。Android 14 不允许直接选 Download 根目录，请选一个子目录；导出后目录内会有 `JoplinProfileExport`。
3. 确认导出完成后再卸载官方 Joplin；卸载会清空官方版的内部数据，但不会删除刚才导出到外部的 `JoplinProfileExport`。
4. 安装本 APK，进入 **配置 → 导入/导出 → 从官方版导入配置档案**，选择 `JoplinProfileExport` 文件夹；等待资源复制完成，应用会自动重启并切换到新配置档案。
5. 检查笔记、图片、同步配置；如有插件，需要重新安装插件的 `.jpl` 包。导出目录建议保留到确认无误后再清理。
6. **不要直接用 JEX 作为替换迁移**：当前 JEX 导入会重新分配 IDs，后续对同一同步目标可能造成重复项或重新上传。
7. **PC 的 `JoplinProfile` 不能直接当手机档案**：桌面版的同步凭据、加密密码部分保存在 `settings.json`/系统密钥链而非数据库，且 PC 档案有 PC 自己的 `clientId` 和同步状态。想用 PC 数据需要先转换；2026-12-22 已提供 `../pc-to-phone-2026-12-22/`：`prepare_phone_profile.py` 生成手机可导入的 `JoplinProfileExport`，`push_profile_direct.py` + 同签名 debuggable 助手 APK 可直接通过 adb 写入（无需双倍空间）。完整 PC 库已在模拟器验证可打开；详情与限制见该目录 README。

### 官方版和上一版自定义版

1. 如果手机上装的是官方版：按上面的“从官方版切换”步骤导出与导入。直接覆盖安装会因签名不同失败。
2. 如果手机上装的是上一版 Soft Card 自定义 APK：本 APK 同签名，可直接覆盖安装，本地数据和配置档案保留。
3. 本版不再需要手机端的 `local.joplin.mobile-note-previews` 和 `local.joplin.folder-children` 插件；如果之前装过，建议卸载以免出现额外的拼图面板/面板入口。Journal 等其他插件不受影响。
4. 回退：保留官方 APK 和上一版 Soft Card APK；回退前先同步/导出。

## 构建

源码依赖与产物构建步骤沿用 `../modern-card-ui-2026-12-21/android/README.md`。本次实际执行：

```powershell
# 在 work\joplin-android-3.7.15 中
node .yarn\releases\yarn-4.16.0.cjs workspace @joplin/app-mobile tsc
node .yarn\releases\yarn-4.16.0.cjs eslint --quiet packages/app-mobile/components/NoteItem.tsx packages/app-mobile/components/NoteList.tsx packages/app-mobile/components/NoteListLayout.ts packages/app-mobile/components/NoteListPreview.ts packages/app-mobile/components/FolderCards.tsx packages/app-mobile/components/screens/ConfigScreen/ConfigScreen.tsx packages/app-mobile/components/screens/ConfigScreen/NoteExportSection/ImportProfileButton.tsx packages/app-mobile/components/screens/ConfigScreen/NoteExportSection/utils/importProfile.ts

# 在 modern-card-ui-android-2026-12-22 中
.\build-apk.ps1 -SourceDir D:\joplin-android-build -OutputApk .\joplin-3.7.15-softcard-v2.apk
```

首次准备依赖时给 `build-apk.ps1` 加 `-Prepare`（依赖已安装时只需要上面的 tsc + 打包）。`build-apk.ps1` 和 `tools/patch-apk.py` 已复制到本目录；`build-apk.ps1` 的签名口令仍引用本机 `work\modern-card-ui\signing\`，不随交付目录分发。

应用显示名改的是 Android 资源 `res/values/strings.xml` 里的 `app_name`。源码树已经同步修改；因为 `build-apk.ps1` 只替换 JS bundle，最终这个 APK 还用官方 apktool 3.0.3（`work\tools\apktool_3.0.3.jar`，SHA-256 `dbf930b076c6b9be08d57c449cacefc3bdd6b71ebd59b3066fc0e1f5b14f9423`）做了一次资源重打包：

```powershell
java -jar work\tools\apktool_3.0.3.jar d -f -s -o work\apktool-joplin-v2 .\joplin-3.7.15-softcard-v2.apk
# 修改 work\apktool-joplin-v2\res\values\strings.xml 中 app_name 为 Joplin云笔记
java -jar work\tools\apktool_3.0.3.jar b work\apktool-joplin-v2 -o work\joplin-renamed-unsigned.apk
# 然后 zipalign -p 4，再用 build-apk.ps1 同一把 keystore 执行 apksigner sign（v2/v3）
```

`source-patch-v2.diff` 已用 `git apply --check` 在上游 v3.7.15 文件集上验证通过；补丁包含上一版桌面/Android Soft Card 的 12 个文件改动、`packages/lib/models/Note.ts` 的 `listPreview` 截取方法、新增的 `NoteListPreview.ts` / `FolderCards.tsx` / `NoteListLayout.ts`，长列表固定行高与缩略图缓存改动，以及 `ConfigScreen.tsx`、`ImportProfileButton.tsx`、`importProfile.ts`、`res/values/strings.xml` 的配置档案导入和 `Joplin云笔记` 显示名。

## PC 数据直拷（2026-12-22）

相邻的 `../pc-to-phone-2026-12-22/` 提供了不经过 JEX 的 PC → 手机迁移工具：

- `prepare_phone_profile.py`：把 PC `JoplinProfile` 转成手机可导入的 `JoplinProfileExport`（`joplin.sqlite` + `resources`），已处理 PC `settings.json`/密钥链/插件设置/`clientId`/`sync.target` 差异，并跳过 `.crypted` 缓存。
- `push_profile_direct.py`：配合同签名 debuggable 助手 APK，通过 adb `run-as` 把数据库和资源直接写入新的应用内配置档案；不需要先把 40GB 放进手机外部存储，旧配置档案不动，完成后可换回正常 APK。
- 完整 PC 数据库（11,992 篇笔记 / 35,760 个资源记录）已在 Android 14 模拟器验证可被本 APK 打开；实体手机、完整 39.85GB 传输和手机端开启同步后的增量同步未实测。详见该目录 `README.md`。
