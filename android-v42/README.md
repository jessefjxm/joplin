# Joplin 云笔记 Android v42（周记粗体 + 退出编辑器立即同步 + 同步解析不再卡 JS 线程）

2026-12-25。基于 v41 的 JS-only 增量（共用 v41 的 `classes5.dex` 原生 MediaStore 模块与签名）；未改包名、版本号、签名。

- APK：`joplin-3.7.15-softcard-v42.apk`
- 大小：186,827,015 字节
- SHA-256：`22028A1D807010FB238117B0D55DEC526B69534F72E080569334CB0921FC10A6`
- 中文模拟器 `emulator-5554`：2026-12-25 08:02:32 已安装并启动验证
- 实体手机 HUAWEI HBN-AL00：**2026-12-25 20:20:44 已安装**（base.apk SHA-256 与 v42 一致；首轮同步 20:22:10 完成、无错误；用户四项交互验收待确认；详见 `work/mobile-fixes-2026-12-25/README.md`）

## 用户反馈与修复

1. **编辑完退出后没有自动触发同步 / 间隔太长**
   - 原因：保存后会等待 `syncAsYouTypeInterval` = 15 秒；若当时有同步在跑，还要等它结束（手机一轮约 35 秒）再等 15 秒，最多约 50 秒才开始上传；等待期间界面没有 pending 提示。
   - 修复：`registry` 新增 `hasPendingEditSync()` 与 `flushPendingEditSync()`；在笔记页离开编辑（切到阅读或离开笔记页）后，等保存队列落盘并发现有待同步的编辑时立即触发；App 进入后台时也会把待同步的编辑同步提前。正常连续打字仍保留 15 秒防抖，Wi-Fi 限制/未认证仍按原逻辑处理。
2. **周记里的粗体样式没有正常显示**
   - 原因：周记的粗体由 `<span style="font-weight: bold;">本周回顾</span>` 这类内联样式表示，而手机富文本编辑器（ProseMirror）原先只识别 `<strong>`/`<b>`，不识别 `font-weight`；未改动块靠 originalMarkup 保留原始 Markdown，改动过的块会把样式永久丢掉（12.14~12.20 周记的「手机使用统计」「运动状况统计」已受影响）。
   - 修复：ProseMirror schema 把 `font-weight: bold|bolder|600..900` 解析为 strong，把 `font-style: italic|oblique` 解析为 emphasis，`<i>` 也作为 emphasis，并在保存时输出标准 Markdown 粗体/斜体。
   - 数据修复：已通过 Joplin Data API 把 12.14~12.20 周记里丢失的两个标题恢复为粗体 `<span>`；电脑端 07:56:51 已上传。
3. **插入图片界面偶尔卡住约一分钟**、4. **插入图片后偶尔卡住、一分钟后才弹出一堆响应**
   - 两者共用同一原因：手机 JS 线程在同步列表处理期间被阻塞。WebDAV PROPFIND 响应约 21.26 MB（56,070 条），原先用 `xml2js` 同步解析全部 XML，再同步映射 56k 条并跑 `basicDelta` 循环，Hermes 上会长时间占住 JS 线程；此时原生滚动还能用，但触摸/按钮回调全部排队，所以表现为「能滚动、不能操作，之后一次性响应」。编辑后 15 秒的局部同步、插图后 15 秒的同步都会在用户操作图片选择器/日记时触发。
   - 修复：`WebDavApi.xmlToJson` 改用 `xml2js.Parser`，按 64 KB 分块写入并每块后让出事件循环；WebDAV 列表映射每 1000 条、`basicDelta` 主循环与删除检查每 2000 条让出一次。选择器本身未改动，MediaStore 原生路径保留。
   - 电脑端对照基准（14.5 MB / 56k 合成响应）：同步解析阻塞 622 ms；分块后最大事件循环延迟 14 ms（总耗时 3.2 s）。手机端同步从服务器 9 秒到整轮约 35 秒，主要差额就是可让出的 JS 处理。
5. 顺带修复：周记粗体在富文本编辑器里会被重写成 `**文本**`（显示和保存均保留粗体），未修改的块继续保留原始 HTML。

## 改动文件

- `packages/editor/ProseMirror/schema.ts`（新增 `font-weight`/`font-style` 解析）、新增 `schema.test.ts`
- `packages/lib/WebDavApi.ts`（分块解析）、`WebDavApi.test.ts`（新增大文档不阻塞事件循环用例）
- `packages/lib/file-api.ts`（`basicDelta` 让出事件循环）
- `packages/lib/file-api-driver-webdav.js`（列表映射让出事件循环）
- `packages/lib/registry.ts`（`hasPendingEditSync`、`flushPendingEditSync`、立即同步标记）、`registry.test.ts`（立即同步用例）
- `packages/app-mobile/components/screens/Note/Note.tsx`（离开编辑/退出笔记页时 flush 保存与同步）
- `packages/app-mobile/root.tsx`（App 进入后台时 flush 待同步编辑）
- 对应编译产物（`*.js`）与 Metro/Hermes bundle；完整补丁见 `source-changes.diff`（`root.tsx` 与新增测试文件不含在该 diff 中，详见工作区 README）。

## 验证

- `@joplin/editor`：ProseMirror 全量 11 个 suite / 54 个用例通过（含新增 12 个 schema 用例）。
- `@joplin/lib`：`WebDavApi`、`file-api`、`file-api-driver-webdav`、`registry` 共 57 个用例通过；`@joplin/lib`、`@joplin/editor`、`@joplin/app-mobile` 的 `tsc` 通过。
- 中文模拟器（Android 14、`zh-CN`）：v42 启动正常；含 `<span style="font-weight: bold;">本周回顾</span>` 的测试笔记切到「以富文本形式编辑」后两段标题显示为粗体；在富文本里修改「本周回顾」后保存，SQLite 正文为 `**本周回顾OK**`，未改动的「本周成果」保留原始 `<span>`；图片选择器正常列出并插入测试图片，日志出现 `JoplinMediaStore: getImages called` / `copyToCache ...`，无 FATAL/RN 错误。
- 实体手机（HUAWEI HBN-AL00，Android 12）：2026-12-25 20:20:44 同签名覆盖安装成功，`pm path` 取出的 base.apk SHA-256 为 `22028a1d…`；20:20 启动应用并触发首轮同步（拉取 38 条远端变更），20:22:10 `Synchronisation finished`、`Operations completed` 为空、无错误，日志无 FATAL。四次用户交互（周记粗体显示、退出即同步、选图/插图不卡顿）待用户确认；见 `work/mobile-fixes-2026-12-25/README.md` 清单。

## 回滚

- 源码回滚：按 `source-changes.diff` 反向修改，或使用 `work/mobile-fixes-2026-12-25/backup/` 下改动前备份。
- APK 回滚：v41 `modern-card-ui-android-2026-12-23-v41/joplin-3.7.15-softcard-v41.apk`（SHA-256 `0EB233AF...`），同签名可直接覆盖。回滚后周记粗体显示、退出立即同步与解析卡顿问题会恢复。
- 周记数据回滚：`work/mobile-fixes-2026-12-25/backup/weekly-bold-before.json` 保存了修复前的正文；如需回滚可用 Data API 写回（只影响 12.14~12.20 周记的两个标题）。
