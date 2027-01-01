# 手机端四项问题排查与 v42 修复（2026-12-25）

用户反馈：

1. 编辑完退出后没有自动触发同步？间隔太长了吗？
2. 周记里的粗体样式没有正常显示。
3. 插入图片界面有时突然卡住，可上下拖动但无法选图，约一分钟后才恢复。
4. 插入图片后有时突然卡住，可在日记里上下拖动但点按钮无反应，约一分钟后一次性弹出一堆 UI 响应（插入附件、查看图片等）。

当前手机：HUAWEI HBN-AL00，Android 12，`zh-Hans-CN`，已装 v42（2026-12-25 20:20:44；base.apk SHA-256 `22028a1d…` 与交付 APK 一致）。
工作区源树：`work/joplin-android-3.7.15`（构建脚本已直接使用该工作区路径；原 D 盘 Junction 已于 2027-01-01 删除）。全程持有 Android 锁（`session-e1682ef7-...`），完成后释放。

## 排查结论

### 1) 退出后没有立即同步

- `reg.syncAsYouTypeInterval()` 为 15 秒；每次 `NOTE_UPDATE_ONE` 会重置这个计时器。
- 若保存时已有同步在跑，`root.tsx` 的中间件走 `waitForSyncFinishedThenSync(15s, ...)`：等当前同步结束（手机实测约 35 秒）后**再**等 15 秒才开始下一轮，最坏约 50 秒后才上传；等待期间没有 pending 提示（`syncPending` 未在 UI 使用），看起来像「没有自动触发」。
- 这是设计上的延迟，不是丢同步；但用户在退出编辑后确实会等很久。修复为「离开编辑/离开笔记页/进入后台时立即 flush 待同步编辑」，打字过程中的 15 秒防抖保留。

### 2) 周记粗体不显示

- 周记（`[7]每周总结` 目录）用 `<span style="font-weight: bold;">本周回顾</span>` 等内联样式表示粗体。
- 手机富文本编辑器（ProseMirror，`packages/editor/ProseMirror/schema.ts`）原先只有 `strong`/`b` 的解析规则，没有内联 `font-weight` 规则，因此富文本中显示为普通文字。
- 未改动的块经 `originalMarkupPlugin` 保留原始 Markdown，所以源文里不一定丢；**改过的块**重新序列化时会丢掉 span 样式。只读检查发现 `2026.12.14~12.20 终于减压了` 的「手机使用统计」「运动状况统计」两处 span 已丢失（这两节恰好是之前手机插入过图片的位置），其余 5 个标题和多篇周记完好。
- 修复：schema 解析 `font-weight: bold|bolder|>=600` 为 `strong`，`font-style: italic|oblique` 为 `emphasis`，并支持 `<i>`。编辑保存会规范为 `**本周回顾**`，显示/跨端都保留粗体。

### 3) + 4) 选图/插图后卡一分钟

- 两项症状的共同根因：**同步期间 JS 线程被阻塞**。手机同步每轮约 35 秒（服务器返回约 9 秒），差额主要是 21.26 MB 的 WebDAV PROPFIND 响应（56,070 条）在 Hermes 上被同步处理：
  - `WebDavApi.xmlToJson` 用 `xml2js.parseString` 同步解析完整 XML；
  - `FileApiDriverWebDav.statsFromResources_` 同步遍历 5.6 万条；
  - `basicDelta` 同步遍历 5.6 万条远端 stat、检查 1.2 万条本地 ID。
- JS 线程被占住时，原生滚动（Android 主线程）和 WebView 滚动仍可用，但按钮/触摸回调要等 JS 线程空出来才执行，所以出现「能滚动、点按钮没反应，随后一次性弹出一堆响应」。图片选择器打开/插入后 15 秒触发的同步会赶上用户正在操作的时间窗口；60 秒周期轮询让这种卡顿随机出现。
- `work/sync-opt-2026-12-23/README.md` 之前已记录过「21 MB XML 下载/解析期间会占住 JS 线程，搜索索引被连带拖慢」的同类现象，并列出「客户端快速 XML 解析」为未实施的选项。
- 修复：把同步列表处理改成**分块 + 让出事件循环**：
  - `WebDavApi.xmlToJson` 改用 `xml2js.Parser`，64 KB 一块调用 `saxParser.write`，块间 `setTimeout(0)` 让出，再 `saxParser.close()`；
  - WebDAV 列表映射每 1000 条让出；
  - `basicDelta` 主循环与删除检查每 2000 条让出。
- 选图器与原生 `JoplinMediaStore` 未改动（v40 原生逻辑保持）；插入图片后的富文本等待/落盘逻辑也未改。

## 改动清单

源码：

- `work/joplin-android-3.7.15/packages/editor/ProseMirror/schema.ts`
- `work/joplin-android-3.7.15/packages/editor/ProseMirror/schema.test.ts`（新增）
- `work/joplin-android-3.7.15/packages/lib/WebDavApi.ts`
- `work/joplin-android-3.7.15/packages/lib/WebDavApi.test.ts`
- `work/joplin-android-3.7.15/packages/lib/file-api.ts`
- `work/joplin-android-3.7.15/packages/lib/file-api-driver-webdav.js`（上游就是 JS-only 文件）
- `work/joplin-android-3.7.15/packages/lib/registry.ts`
- `work/joplin-android-3.7.15/packages/lib/registry.test.ts`
- `work/joplin-android-3.7.15/packages/app-mobile/components/screens/Note/Note.tsx`
- `work/joplin-android-3.7.15/packages/app-mobile/root.tsx`

行为细节：

- `registry.hasPendingEditSync()`：是否有待执行的编辑同步（15 秒计时器或等当前同步结束的排队）。
- `registry.flushPendingEditSync()`：若有待同步编辑，立即以 `partialSyncSteps` 触发；如果当前正在同步，则排队为「当前同步结束后立即执行」；`immediateSyncRequested_` 防止已排队的 15 秒等候者把立即同步又覆盖回 15 秒。
- `Note.tsx`：新增 `flushEditSyncAfterEditorExit_()`，在①`toggleVisiblePanes` 从编辑切回阅读、②`componentWillUnmount` 退出笔记页时调用；等待 800 ms 让 100 ms 编辑器防抖 + 500 ms 保存队列落盘，再等 `NOTE_UPDATE_ONE` 中间件挂上待同步计时器（最多 2 秒），然后 `reg.flushPendingEditSync()`。再次进入编辑会取消尚未执行的退出 flush。
- `root.tsx`：`AppState` 进入 `background` 时调用 `reg.flushPendingEditSync()`。

数据修复：

- 通过本机 Joplin Data API（不直接改运行中的 SQLite）把 `2026.12.14~12.20 终于减压了`（id `18b843f6a83e4c3b910ee8a27a9f1fd4`）的「手机使用统计」「运动状况统计」恢复为 `<span style="font-weight: bold;">...</span>`，与同篇其它标题一致。
- 修复前正文：`backup/weekly-bold-before.json`；修复后正文：`backup/weekly-bold-after-body.txt`。
- PC 同步日志：2026-12-25 07:56:51 `updateRemote: local has changes: Note: ... 18b843f6...`，已上传。
- 只读全库扫描 `[7]每周总结` 下所有笔记，只有这一篇出现无粗体标题；已修复。其余日记里的同类 span 未做批量改写。

## 验证

### 单元/类型检查

- `@joplin/editor`：`jest ProseMirror` 11 suites / 54 tests 全过（含新增 schema.test.ts 12 个用例）。
- `@joplin/lib`：`jest registry.test.js WebDavApi.test.js file-api.test.js file-api-driver-webdav.test.js` 全过（含新增分块解析不阻塞事件循环用例、registry 立即同步用例）。
- `@joplin/lib`、`@joplin/editor`、`@joplin/app-mobile` 的 `tsc` 通过（构建时也跑了全 workspace tsc）。
- 合成 14.5 MB / 56,000 条 WebDAV XML 的 Node 基准（V8；脚本 `xml-parse-bench.mjs`）：
  - 同步 `parseString`：总 622 ms，事件循环最大延迟 0 ms（整段阻塞）。
  - 分块 `WebDavApi.xmlToJson`：总 3247 ms，事件循环最大延迟 14 ms，interval 触发 205 次。
  - 说明：V8 很快，手机 Hermes 上同步耗时会放大很多；分块后单块更小，且每块间可处理 UI 事件。PC 基准只用于证明「不再整段阻塞」，不等同于手机耗时。
- 编译器输出确认：`build/index.android.js` 含 `font-weight` 的新 parseDOM、`saxParser.write(...substring...)`、`statsFromResources_` 让出、`Flushing pending edit sync`、`immediateSyncRequested_`、`flushPendingEditSync`、`Could not flush sync after leaving the editor` 等。

### 构建

- 基于 v41 APK（保留 v40 原生 MediaStore `classes5.dex` 与 interop 补丁、v41 的 `Note.listPreview` 回退查询）替换 JS bundle 并重新签名。
- v42 APK：`modern-card-ui-android-2026-12-23-v42/joplin-3.7.15-softcard-v42.apk`
- SHA-256：`22028A1D807010FB238117B0D55DEC526B69534F72E080569334CB0921FC10A6`
- v42 build-apk.ps1 默认 BaseApk 已指向 v41 APK，避免误用官方 APK 丢原生模块。

### 中文模拟器（AVD `JoplinTest`，Android 14，`zh-CN`，`emulator-5554`）

- 语言检查通过；2026-12-25 08:02:32 安装 v42。
- 启动正常（`emu-v42-list.png`）；测试笔记「粗体样式测试」内容为 `<span style="font-weight: bold;">本周回顾</span>` + 普通段落 + `<span style="font-weight: bold;">本周成果</span>` + 列表。
- 菜单点「以富文本形式编辑」后，「本周回顾」「本周成果」显示为粗体，普通段落不变（`emu-v42-richtext-bold.png`）。
- 在富文本里把「本周回顾」行改为「本周回顾OK」后退出编辑：SQLite 正文为 `**本周回顾OK**`，未改动块仍是原始 `<span style="font-weight: bold;">本周成果</span>`（`emu-v42-note-body.txt`）。
- 富文本工具栏点图片 → 选择器列出 1 张图 → 选中并插入成功；日志 `JoplinMediaStore: getImages called`、`copyToCache content://... -> .../test_mediastore.png`；插入后正文出现 `![test_mediastore.png](:/...)` 且粗体仍保留（`emu-v42-after-insert.png`、`emu-v42-logcat-evidence.txt`）；无 FATAL / RN 错误。
- 模拟器测试用的临时笔记/DB 备份：`backup/emulator-joplin-before.sqlite`（改动前），测试笔记 id `7b0f1e2d3c4a5b6c7d8e9f0011223344`；仅为模拟器人工测试数据。

### 实体手机（2026-12-25 20:20:44 已装 v42；四项交互待用户确认）

- 安装：`pwsh work/android-install-locked.ps1 -Serial 2NP0224613024021 -Apk "modern-card-ui-android-2026-12-23-v42/joplin-3.7.15-softcard-v42.apk" -AllowPhysical` 成功；`lastUpdateTime=2026-12-25 20:20:44`；`pm path` 取出的 base.apk SHA-256 为 `22028a1d807010fb238117b0d55dec526b69534f72e080569334cb0921fc10a6`，与 v42 APK 一致。手机仍为正常非 debuggable 包，未卸载、数据保留。
- 启动与首轮同步：安装后启动 Joplin（20:20:5x），20:21:00 日志出现 `SearchEngine/syncTables`；20:21:29 `BasicDelta: Report: {"timestamp":1798162683000,"older":56192,"newer":38,"equal":1}`；随后拉取 38 条远端变更；20:22:10.355 `Synchronisation finished`、`Operations completed` 为空；20:22:10/11/12 的 `checkDisabledSyncItemsNotification: No errors`。logcat 无 FATAL/RN error。说明：这 38 条含 PC 端 07:56 上传的周记粗体数据修复。
- 为何必须真机：真实 WebDAV 21MB 列表同步（模拟器无正式同步目标）与真机选图/插图的使用体验只能在手机上验证。
- 已准备验证清单：①周记 `2026.12.14~12.20` 的 5 个保留 span 标题 + 2 个已恢复标题在手机富文本编辑器中均显示粗体；②编辑任意日记并退出编辑/返回列表后，同步图标在数秒内开始旋转（不再等 15 秒以上；若正在同步则结束后立即接上）；③打开图片选择器并停留，期间不出现「能滚动不能点」的长卡顿；④插入若干图片并退出到日记编辑，期间按钮/工具栏点击即时响应，不再一分钟后一次性弹出；⑤可选：编辑周记并保存后正文中的标题变为 `**...**`，重开仍为粗体。
- 手机端验证清单（用户确认用）：

## 未解决 / 限制

- 物理手机已安装 v42 且首轮真实同步完成（无错误），但四项用户交互效果（周记粗体显示、退出即同步、选图/插图卡顿）尚未由用户确认；真机上「卡一分钟」是否完全消失，需用户按清单操作并可留 logcat 观察。本会话已证明同步列表的 JS 处理不再整段阻塞（代码/基准/单测），模拟器已验粗体与图片插入。
- 正常连续打字时仍为 15 秒防抖（有意保留）；若正在同步且用户没有退出编辑，那一次排队同步仍可能等当前同步结束后 15 秒才开始（本次只加速「退出编辑/离开笔记页/进后台」）。
- 富文本中 `<u>`、删除线等其它内联样式仍不支持（不在本次报告范围）；周记的粗体已覆盖。
- 周记里已经丢失的两处粗体已手工恢复；其它历史笔记若也曾在手机富文本中被改过且丢了内联样式，本次未做全库扫描/恢复（只读扫描了周记目录的标题）。
- 手机同步一轮总耗时可能因分块略增（每块让出），换来交互不卡；若后续同步间隔 60 秒内跑不完，可再评估把 `XML_PARSE_CHUNK_SIZE` 调大或改用专用解析器。

## 现场记录

- 备份：`backup/`（schema.ts、WebDavApi.ts、Note.tsx、registry.ts、file-api.ts、file-api-driver-webdav.js 改动前版本；周记正文；模拟器 DB）。
- 补丁：`source-changes.diff`（不含 root.tsx 与新增测试文件的改动）。
- 截图与证据：`emu-v42-*.png`、`emu-v42-note-body.txt`、`emu-v42-logcat-evidence.txt`、`xml-parse-bench.mjs`。
- v42 交付目录：`modern-card-ui-android-2026-12-23-v42/`。
