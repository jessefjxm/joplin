# Android Soft Card v3：紧凑列表与可折叠侧栏底部

2026-12-22 晚。基于 v2 源码继续修改 `NoteItem`、`NoteListLayout`、`side-menu-content` 与 `zh_CN` 文案，重新打包 `assets/index.android.bundle`。不改数据库、同步、E2EE、包名、权限和签名。

- APK：`joplin-3.7.15-softcard-v3.apk`
- 大小：186,478,797 字节
- SHA-256：`714F451CE4E81D8F8FDB2D98900AAB7F4FE048C4DDEA2B6F31A65C6BFE4D72F6`
- 版本：`3.7.15`（versionCode `2097824`），包名 `net.cozic.joplin`，应用显示名仍为 `Joplin云笔记`
- 签名：沿用 `CN=Joplin Modern Card, O=Local, C=CN`，证书 SHA-256 `2c118b2c6d77ee10b907e9dbbb7a2651d8395640170db59d7bc99fa51f7e45dd`；v2/v3 验证通过
- 可覆盖安装 v2 自定义 APK 并继承数据；与官方版签名仍不兼容
- 累计源码补丁：`source-patch-v3.diff`（用当前源码树对上游 v3.7.15 逐文件比对生成，21 个文件；包含 v2 与本轮改动，也包含源码树里此前已有的本地改动，例如 `Note.ts` 的共享/发布逻辑和 `ConfigScreen.tsx` 去掉“Open Sync Wizard”入口；这些改动在 v2 的 APK 源码构建时就已存在）
- 构建基 APK：`../modern-card-ui-android-2026-12-22/joplin-3.7.15-softcard-v2.apk`（复用其已改好的应用显示名资源，只替换 JS bundle 后重新签名）

## 本轮改动

### 1. 笔记卡片更紧凑，一屏 5 条

`NoteListLayout.ts` 与 `NoteItem.tsx`：

| 项目 | v2 | v3 |
| --- | --- | --- |
| 列表项固定高度 | 168dp | **118dp** |
| 卡片高度 | 158dp | **112dp** |
| 标题槽 | 2 行（42dp） | **1 行（20dp）** |
| 摘要 | 3 行，行高 19（57dp） | **3 行，行高 17（51dp）** |
| 日期胶囊高度 | 21dp | **18dp** |
| 缩略图 | 84dp | **64dp** |
| 卡片上下内边距 | 24dp | **16dp** |
| 卡片外边距 | 左右 12dp / 底部 10dp | **左右 10dp / 底部 6dp** |
| 卡片圆角 / 边框 | 16dp / 1dp | **12dp / 1dp** |

日期胶囊仍单独一行，但去掉了多余的垂直内边距；标题、摘要、日期与卡片底边之间不再保留 v2 的固定 2 行标题槽和宽松内边距。卡片仍为固定高度，`getItemLayout` 和滚动条映射保持稳定。摘要字体 13→12.5sp、日期 11→10.5sp，标题 15.5→15sp。

实测（Android 14 模拟器，1080×2340，440dpi）：
- 列表项起点间距 324–325px ≈ 118dp（脚本从截图边缘实测；v2 为 462px = 168dp）。
- “All notes”页（无子文件夹头）显示 **5 条完整卡片 + 第 6 条部分露出**。
- 带 3 个子文件夹卡片的目录页显示 4 条完整笔记 + 第 5 条部分露出；v2 在同样 3 个子文件夹卡片下只能显示 2 条完整笔记 + 第 3 条部分露出（见下方 v2 截图）。

![v2 列表（带子文件夹头）](screenshots/before-v2-folder-and-notes.png)

![v3 笔记列表：5 条完整卡片](screenshots/light-note-list-5cards.png)

### 2. 文件夹侧栏更紧凑

`side-menu-content.tsx`：

- 文件夹/顶部按钮/底部按钮行高 42dp → **34dp**，行间距 2dp → 1dp；
- 侧栏图标 22sp → 18sp，文件夹图标列宽 27dp → 22dp，图片图标高度 20dp → 17dp，图标与文字间距 10dp → 6dp；
- 文字 16sp → 14sp，每级缩进 10dp → 9dp，左右外边距 8dp → 6dp，按钮圆角 12dp → 8dp；
- 分隔线上下留白 15dp → 5dp，侧栏顶部留白 8dp → 4dp；
- 同步报告文字 14sp → 11.5sp。

标题、文件夹、子文件夹与底部按钮现在与图 2 的 PC 版密度接近；名字较长的文件夹仍单行截断。

### 3. 侧栏底部按钮默认收起

- 默认只显示底部一条 30dp 的折叠条（向上箭头）；点击展开“新建笔记本 / 标签 / 设置 / 同步”，再点向下箭头收起。
- 展开状态只在本次应用会话内保留，重启后恢复为默认收起。
- 同步报告/移动网络提示在收起时仍显示在折叠条下方，不丢失同步反馈。
- 同步进行中，收起状态下看不到“取消”按钮，需要先展开底部按钮；这是与 PC 图 4 对齐的取舍。

![侧栏默认收起](screenshots/light-sidebar-collapsed.png)

![侧栏展开](screenshots/light-sidebar-expanded.png)

### 4. 移除“切换配置档案”侧栏按钮

“配置档案（profile）”是 Joplin 的独立数据集：每个档案有自己的数据库、资源、设置、同步目标和同步状态；切换档案会重启并进入另一套数据。原侧栏按钮仅在档案数 > 1 时显示，打开的是档案切换页。

手机端本来就有入口：**配置 → 工具（Tools）→ 管理配置档案（Manage profiles）**，所以本轮把侧栏里的“切换配置档案”移除，不再占用底部空间；导入功能创建的第二个档案仍可从这里查看、切换或删除。

![配置 → 工具 → 管理配置档案](screenshots/light-config-tools.png)

## 验证

环境：Android 14 模拟器 AVD `JoplinTest`（1080×2340，440dpi），测试 profile 为 2000 条合成笔记 + 子文件夹 + 图片；“长列表测试 2000”目录下有 3 个子文件夹。

已执行：
- `node .yarn/releases/yarn-4.16.0.cjs workspace @joplin/app-mobile tsc` 通过；
- `eslint --quiet` 检查 `NoteItem.tsx`、`NoteListLayout.ts`、`side-menu-content.tsx` 通过；
- `build-apk.ps1 -BaseApk ...softcard-v2.apk` 打包成功，`apksigner verify` v2/v3 通过、证书 SHA-256 一致；
- `adb -s emulator-5554 install -r` 覆盖安装成功，启动无 JS 致命错误；
- 列表页显示 5 条完整卡片（见上）；打开笔记 0003 正常；
- 侧栏默认收起、点击展开、再次收起，展开后“配置”可打开配置页；
- 配置 → 工具页确认存在 `MANAGE PROFILES`（中文为“管理配置档案”）按钮；
- 中文新标签 `Show bottom actions` / `Hide bottom actions` 已在 bundle 中（`显示底部操作` / `收起底部操作`，unicode 转义形式）。

未验证/限制：
- 未安装到实体手机；用户手机上的真实字体、状态栏高度、E2EE 警告条会影响首次可见数量（按实测 118dp 行高推算，1080×2340 机器即使多一条约 44dp 的警告条，5 条仍可完整显示，但未在真机复测）。
- 未在系统大字号/无障碍字体缩放下测试；卡片仍为固定高度，字体放大可能裁切。
- 标题只显示 1 行；无摘要或摘要不足 3 行的笔记仍会在固定 3 行摘要槽内留下空白（例如测试笔记 0001 是纯标题待办，卡片内部留白明显）；这是保持固定行高的代价。
- 侧栏 34dp 行高低于常规 48dp 触控目标，属于按用户要求向 PC 密度靠拢的取舍。
- 子文件夹卡片（笔记列表头部的 FolderCards）本轮未改；搜索页复用 NoteItem，因此也自动使用紧凑卡片。
- 未重新跑 v2 的 A/B 帧时间、内存与滚到底稳定性测试；本轮只验证了视觉密度、交互和签名。
- 未在 35,000+ 唯一图片、完整正式库或开启同步的实体手机上验证。

## 构建记录

源码树：`work/joplin-android-3.7.15/`（经 `D:\joplin-android-build` Junction 使用）。

```powershell
# 在 work\joplin-android-3.7.15
node .yarn\releases\yarn-4.16.0.cjs workspace @joplin/app-mobile tsc

# 在 modern-card-ui-android-2026-12-22-v3
.\build-apk.ps1 -SourceDir D:\joplin-android-build `
  -BaseApk D:\工作综合区\joplin-migration\modern-card-ui-android-2026-12-22\joplin-3.7.15-softcard-v2.apk `
  -OutputApk .\joplin-3.7.15-softcard-v3.apk
```

本轮改动的源文件：
- `packages/app-mobile/components/NoteItem.tsx`
- `packages/app-mobile/components/NoteListLayout.ts`
- `packages/app-mobile/components/side-menu-content.tsx`
- `packages/lib/locales/zh_CN.json`（新增两个底部操作的无障碍文案）

## 数据关系与回退

- 与 v2 同包名、同签名，直接覆盖安装即可；数据、配置档案、同步配置保留。
- 回退：保留 v2 APK，直接覆盖安装 v2 即可（同一签名）。
- 没有改数据库 schema、`settings.json`、同步、E2EE 或资源文件。
