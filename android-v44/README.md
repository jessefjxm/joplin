# Joplin 云笔记 Android v44（日记卡片右下角：图片张数 + 笔记总占用）

2027-01-01。基于 v43 的源码与 APK（保留其全部改动和原生 WebP 压缩模块）；本次只改 JS/TS 与 `zh_CN` 文案，**只重打 `assets/index.android.bundle`，没有重编 `classes5.dex`**。包名、版本号（3.7.15）、签名不变。

- APK：`joplin-3.7.15-softcard-v44.apk`
- 大小：186,847,495 字节
- SHA-256：`D3E938F74A7C906921642E3056D37754BC35363209BBEB4D7A0058066C3DC564`
- 状态：**中文模拟器 `emulator-5554` 已验证；实体手机尚未安装**（按实机安装频次规则，等用户确认可用后再用 `work/android-install-locked.ps1 -AllowPhysical` 同签名覆盖安装）。
- 模拟器：2027-01-01 20:30:55 通过 `work/android-install-locked.ps1` 同签名覆盖安装（原 v43 `lastUpdateTime=2027-01-01 19:00:37`），`lastUpdateTime=2027-01-01 20:30:55`，`firstInstallTime=2026-12-24 09:47:34` 未变；设备端 `base.apk` SHA-256 与本地 APK 一致（`work/android-notelist-meta-v44/evidence/apk-hash.txt`）。

## 目标

对齐 PC 端 `notelist-card-meta`（PC 2026-12-29 起、12-30 双图标版）：笔记卡片底部左侧仍为日期胶囊，右侧显示：

```text
[图片图标] 46 张   [软盘/保存图标] 42.6 MB
```

- **图片张数**：只统计正文里实际嵌入的图片引用——Markdown `![...](:/id)` 与 HTML `<img src=":/id">`，按资源 ID 去重（与 PC `getImageIds()` 的正则一致）；`[附件](:/id)`、非图片附件、仅存在于 `note_resources` 但正文没有图片语法的记录不计入。
- **笔记大小**：**笔记正文 UTF-8 字节数 + 正文引用的图片附件文件大小**，格式与 PC `formatNoteSize()` 一致：
  - `< 1024` → `N B`
  - `< 1 MB` → 小于 10 KB 保留 1 位小数，否则四舍五入为整数 KB
  - `≥ 1 MB` → 1 位小数 MB
- 无图片引用时只显示软盘图标 + 大小（不显示「0 张」）。
- 手机没有 hover，PC 的 `title` 拆分（正文 X + 图片 Y）不显示；屏幕阅读器仍能读到可见的「N 张」和大小文字。
- 文案：张数走 `_('%d images', count)`，`packages/lib/locales/zh_CN.json` 增加 `"%d images": ["%d 张"]`；大小单位 `B/KB/MB` 是通用符号。中文模拟器实测显示「9 张」「1019 KB」。

### 窄屏降级（对齐 PC 三档）

对卡片底部这一行做 `onLayout` 实测宽度（即文字列宽度；有缩略图时比卡片窄约 74dp），按 PC 的相同阈值切换：

| 底部行宽度 | 有图片 | 无图片 |
|---|---|---|
| > 195dp | 张数 + 大小 | 仅大小 |
| 150–195dp | 仅张数 | 仅大小 |
| ≤ 150dp | 不显示元数据（保留日期胶囊） | 仅大小（文字列更宽，通常仍 > 195dp） |

图标用应用已有的 Ionicons：`ionicon image-outline`、`ionicon save-outline`；字号 10.5sp、图标 11sp、`theme.colorFaded`，选中态用 `theme.urlColor`，与日期胶囊/摘要的视觉层级协调。**卡片高度不变**（仍是 112dp 卡片 + 6dp 间距，`NoteListLayout.ts` 无需改动），不破坏 `FlatList.getItemLayout` 和滚动条。

## 实现

改动 6 个文件，完整 diff 见 `source-changes.diff`：

1. `packages/lib/models/Note.ts` — `listPreview(noteId)` 的 SQL 多返回两列：`body AS body_full` 与 `length(CAST(COALESCE(body, '') AS BLOB)) AS body_bytes`（SQLite 的 BLOB 长度即 UTF-8 字节数）。原有 `body_excerpt`（前 8000 字）与 `extracted_resource_ids` 保留，缩略图取图逻辑不变。
2. `packages/lib/models/Resource.ts` — 新增 `Resource.previewSizesByIds(ids)`：一次 `SELECT id, size, file_extension, mime FROM resources WHERE id IN (...)` 批量取大小/扩展名，避免每张图一次 `Resource.load()` 的 N+1 查询。
3. `packages/app-mobile/components/NoteListPreview.ts`
   - 新增 `NoteListStats { imageCount, bodyBytes, imageBytes, totalBytes }`，`NoteListPreview` 多一个 `stats` 字段。
   - 新增导出 `extractNoteImageIds(body)`（PC 同款正则、Set 去重）、`formatNoteSize(size)`。
   - `loadNoteStats(row)`：解析全量正文里的图片 ID；批量取资源记录后，**优先 `fsDriver().stat(Resource.fullPath(resource))` 读真实文件大小**（与 PC 的 `resources/<id>.<ext>` `statSync` 一致）；文件缺失/stat 抛错时退回 `resources.size`；DB 里也没有的 ID 计 0。只有图片语法引用才计入 `imageBytes`。
   - `stats` 与摘要、缩略图一起缓存在原有 `previewCache`（key 为 `noteId:user_updated_time||updated_time`，LRU 4096）；换一条笔记/笔记更新时间变化会重算。
   - 任何大小统计异常都只记 `logger.warn` 并按 0 处理，**不会阻塞摘要/缩略图显示**。
4. `packages/app-mobile/components/NoteItem.tsx`
   - 原日期胶囊单独一行改为 `bottomRow`：左侧日期胶囊（`flexShrink: 0`），右侧 `noteMeta`（`marginLeft: 'auto'`），仍然在文字列内、缩略图左侧。
   - `bottomRowWidth` 由 `onLayout` 实测，按上表三档渲染；使用已有 `Icon` 组件绘制双图标。
5. `packages/app-mobile/components/NoteListPreview.test.ts` — 测试从 3 个增至 12 个，覆盖：图片 ID 去重/忽略非图片链接、仅统计全量正文（8000 字之后的图片也计入）、文件 stat 大小优先、stat 缺失回退 DB size、文件存在但 0 字节不回退、`body_bytes` 累加、相同更新时间命中缓存/新更新时间重算、大小格式 6 组边界。`yarn workspace @joplin/app-mobile jest components/NoteListPreview.test.ts --runInBand`：**12/12 通过**。
6. `packages/lib/locales/zh_CN.json` — 新增 `%d images` → `%d 张`。

编译：`yarn workspace @joplin/lib tsc`、`yarn workspace @joplin/app-mobile tsc` 均退出 0。`Note.ts` / `Resource.ts` 的 `.js` 与 `NoteListPreview.js` / `NoteItem.js` 等由 `tsc` 重新生成，Metro/Hermes 重新打包。

## 模拟器验证（Android 14，AVD `JoplinTest`，`zh-CN`，1080×2340 / 440dpi）

测试 profile 为人工构造的模拟器数据（v43 留下的 9 篇测试笔记/16 个资源），**不涉及实体手机**。安装后启动，pid 存活，无 `AndroidRuntime:E` / `ReactNativeJS:E`；打开首篇再返回列表正常。

### 显示值与独立核算对照

从模拟器 `sqlite3 .backup` 拉出 DB 快照，主机 Python 独立按「正文 UTF-8 字节 + 正文图片语法引用去重后的真实资源文件大小」重算，**与屏幕上的 uiautomator 文本逐一一致**：

| 卡片（测试数据） | 屏幕显示 | 独立核算（正文 B + 图片 B = 总 B） |
|---|---|---|
| `01photorgba_1200x900.webp`（含 9 图） | `9 张`　`1019 KB` | 640 + 1,042,508 = 1,043,148 → 1019 KB |
| `粗体样式测试` | `1 张`　`504 KB` | 184 + 515,454 = 515,638 → 504 KB |
| `1. Welcome to Joplin! - 副本 (1)` | `5 张`　`1.9 MB` | 3,509 + 1,999,866 = 2,003,375 → 1.9 MB |
| `1. Welcome to Joplin! - 副本`（无图） | `3.2 KB`（无图片图标） | 3,248 → 3.2 KB |
| `1. Welcome to Joplin!` | `2 张`　`446 KB` | 3,326 + 453,504 = 456,830 → 446 KB |
| `2. Importing and exporting notes`（无图） | `1.4 KB` | 1,474 → 1.4 KB |
| `4. Tips`（滚动后） | `1 张`　`12 KB` | 3,677 + 8,894 = 12,571 → 12 KB |

另核对：DB `resources.size` 与实际文件大小 16/16 一致（`sizeMismatch=0`）；带图但图片字节为 0 的笔记 0 篇。即本测试数据下文件 stat 与 DB fallback 数值同源、无异常。

布局：所有卡片仍为同一固定高度（`NOTE_CARD_HEIGHT` 未变）；有图卡片的元数据右缘止于缩略图左侧（x≈814px），日期胶囊右缘 x=303px，无重叠/无换行；无图卡片没有缩略图，元数据右对齐到整行右缘（x≈1017px）。

### 窄屏降级实测

用 `adb shell wm density` 临时改变密度（不改 AVD 配置，测完已 `wm density reset` 回 440）：

- `wm density 560`（约 309dp 宽）：有图卡片只显示「N 张」，无图卡片仍显示大小（如 `3.2 KB`）。
- `wm density 680`（约 254dp 宽）：有图卡片文字列 ≤150dp，整个元数据隐藏，只剩日期胶囊；无图卡片没有缩略图、文字列仍 >195dp，继续显示大小。
- 恢复 440 后全部字段恢复（`9 张 | 1019 KB | ...`）。

### 证据文件（`work/android-notelist-meta-v44/evidence/`）

- `v44-home.png` / `v44-home.xml`：默认密度首屏及控件文本/bounds。
- `v44-narrow-560.png` / `.xml`、`v44-narrow-680.png` / `.xml`：两档窄屏降级。
- `v44-home-restored.png` / `.xml`：density 重置后的恢复态。
- `v44-scrolled.png` / `.xml`：滚动后的 `4. Tips · 1 张 · 12 KB`。
- `v44-after-nav.xml`：打开首篇再返回后的列表。
- `joplin-v44-emulator.sqlite`、`resource-stats.txt`、`expected-stats.json`：DB 快照、资源文件 stat 列表、独立核算结果。
- `emulator-install.txt`、`apk-hash.txt`、`emulator-package.txt`：安装记录、设备端 hash、lastUpdateTime。
- 构建/编译日志：`work/android-notelist-meta-v44/build-v44.log`、`tsc.log`；核算脚本 `work/android-notelist-meta-v44/verify_stats.py`。

## 已知限制

- 统计的是**正文引用的图片**的本地文件大小（未下载/文件缺失时用资源记录 `size` 兜底），非图片附件不计；与 PC 版规则一致。
- `previewCache` 仍以笔记的 `updated_time` 为 key。若只有资源文件被另一端替换/压缩而笔记本身未更新，卡片大小可能保持旧值，直到该笔记刷新或应用重启；PC 插件在 `onResourceChange`/`onSyncComplete` 时会主动清 stats 缓存，Android 本版未接资源变更事件。日常在两端「插入即转 q85」之后新图都在保存前压缩，影响面小。
- 手机没有 hover，看不到「正文 X + 图片 Y」的拆分；窄屏三档会按上表隐藏部分或全部信息。
- `Note.listPreview()` 现在每次会多取整篇正文（为了统计 8000 字之后的图片与正文总字节数），只对当前挂载/缓存的卡片执行；模拟器 9 篇测试数据未见异常，尚未在实体手机的 11,991 篇/35,841 资源正式库上做大列表性能测量（图片批量查询、stat 均为挂载卡片的按需异步执行，不阻塞首屏其他卡片渲染）。
- 未做真机安装；真机上卡片密度、字体渲染与实体机宽度的三档阈值仍需实际观察。

## 构建 / 安装 / 回滚

- 构建：`pwsh -NoProfile -File modern-card-ui-android-2026-12-23-v44/build-apk.ps1`。默认 `BaseApk=v43 APK`、`Dex=work/android-webp-compress-v43/build-native/dexout/classes.dex`（与 v43 同一个原生 dex，没有原生改动），输出到本目录；自动取/续 Android 锁、同 keystore 签名（`CN=Joplin Modern Card, O=Local, C=CN`）。
- 模拟器安装（已验证）：`pwsh work/android-install-locked.ps1 -Serial emulator-5554 -Apk modern-card-ui-android-2026-12-23-v44\joplin-3.7.15-softcard-v44.apk`。
- 真机安装（**待用户确认后**才执行一次）：`pwsh work/android-install-locked.ps1 -Serial 2NP0224613024021 -Apk ...v44\joplin-3.7.15-softcard-v44.apk -AllowPhysical`；然后核对设备端 `base.apk` SHA-256 为 `D3E938F7…3DC564`、`lastUpdateTime` 更新、`firstInstallTime` 不变。
- APK 回滚：同签名覆盖安装 v43 `modern-card-ui-android-2026-12-23-v43/joplin-3.7.15-softcard-v43.apk`（SHA-256 `B487E177…0AA66C`）；v43 的资产与原生模块仍在本工作区。
- 源码回滚：`work/android-notelist-meta-v44/backup/` 保存 6 个改动文件的改动前副本（文件名把 `/` 换成 `__`）；恢复后重跑 `yarn workspace @joplin/lib tsc`、`yarn workspace @joplin/app-mobile tsc` 并重新构建。`packages/lib/locales/zh_CN.json` 可单独删掉新增的 `"%d images"` 条目。
- 清理：v44 `build/` 中间目录（48 个文件，430.7 MB：`index.android.js`、Hermes bundle、未签名/未对齐 APK、assets、hermes 日志）已送回收站；模拟器 `/sdcard` 上的临时 XML/DB 快照已删，AVD 已关闭，Android 锁已释放。保留本目录 APK/.idsig/README/diff/tools 与 `work/android-notelist-meta-v44/`（约 3 MB：证据、备份、日志、核算脚本）。
