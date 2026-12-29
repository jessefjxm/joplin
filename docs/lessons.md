# 经验心得 — 有道云笔记 → Joplin 与后续运维

2026-12-20 这次工作从数据迁移一直做到图片压缩、同步、插件和界面微调。以下是我认为下次再遇到类似项目时最值得复用（或最值得警惕）的部分。

## 1. 先信当前数据，再信旧备份和旧报告

- **旧备份可能漂移**：迁移前的 2026-07-12 备份里，若干篇笔记的正文并不完整；`CHECKPOINT.md` 记录了 56 篇源 Markdown 相对有道本地正文缺 token，其中有些缺得很严重。最后以**有道本地当前库**为准，正文再用本地 `file/<hex>/<noteId>` 和 `share/` 交叉补齐。
- **共享笔记不在 `file/`**：有道共享笔记的正文在 `ynote-data\share\<bucket>\<id>`，不是普通的 `file/` 路径。两篇在全量导入时漏掉的共享笔记就是这样找回的。
- **数量只是线索，不是证据**。最终靠“标题 + 父目录 + 正文对比 + 资源映射 + 内部链接”做对账，不能只看 Joplin 有多少篇。
- **标题可能有尾随空格、重复项、冒号/井号差异**；目录也有漂移。导入脚本必须保留精确标题，不能按清理后的标题去重或匹配。
- **`file:///C:\Users\jesse\...` 不等于有道资源**。这次 21 张旧 QQ/TIM 路径图片在本地和备份里都不存在，不能算作有道资源丢失；报告里单独列出，避免误判。

## 2. 迁移/导入的方法

- 先做 manifest（笔记、文件夹、资源、映射表）和有断点续传的导入状态；再分批导入。导入时把 Joplin 同步暂停，避免半成品先上传到服务器，也减少误触发。
- 每阶段留 `backup-before-*.sqlite` 和 `settings-before-*.json`。`sqlite3.Connection.backup` 比直接复制正在使用的 DB 安全。
- 导入后不要立刻清理临时文件；先逐项跑审计脚本，保留 `audit-all.json`、`compression-audit.json`、日志和异常清单。
- 账号级共享笔记（`parent = -2`）自动导入会漏；如果用户认为它们在范围内，单独处理，不要混进主目录树。
- 有道 `note://` 链接、`file://` 图片、思维导图 JSON、空正文、HTML `.note` 都是不同的问题类别，不要用一个“格式转换”假设覆盖全部。
- 文件名/路径里出现 `:`、`[`、`]`、中文标点很常见；不要用“标题清理后”的结果回写真实标题。
- **不要运行有道的 `youdaonote-pull` 工具做试探**。它是真实同步入口，之前误触过；如果必须研究，先在隔离环境/副本上做，且不要改原备份。

## 3. 富文本与代码块

- 有道的 `.note` 里有 JSON、XML、HTML 三种正文结构；图片引用和 HTML span 的颜色/下划线样式需要单独解析，不能只用纯文本提取。
- 代码块最初被导入为 `<pre><code>` 的 HTML，显示效果虽像代码但不是 Joplin 原生代码块；这次把 67 篇、103 块改成 Markdown 围栏。Joplin 不能复刻有道块旁边的逐行行号，但围栏本身的等宽/背景是对的。
- 表格、checkbox、链接、颜色/下划线应能保留就保留；无法渲染的样式要在报告里说明，不要让“导入成功”掩盖格式损失。
- 校验富文本不要只看肉眼或字符数；比较结构化节点/表格/链接目标更可靠。
- 2026-12-21 发现并清理了 2,532 篇笔记里的纯文本 `&lt;br&gt;`：`youdao_rich.py` 的 `render_text()` 先把换行替换成 `<br>`，再调用 `esc_text()` 转义，结果换行变成可见文本。以后若再跑富文本转换，应先转义普通文本、再插入真实换行标签，或转换后统一用 `cleanup-escaped-br.py` 修复；正文里 20～58 个连续 `&lt;br&gt;` 是同一原因造成的。
- Joplin 界面显示的「更新时间」是 `user_updated_time`，不是同步内部字段 `updated_time`。用 Data API 只 PUT `body` 时，Joplin 会把 `user_updated_time` 自动设为当前时间；批量改正文要么同时回传原来的 `user_updated_time`，要么事后用 `restore-note-times.py` 按有道源库 `note.modifyTime` 恢复。2026-12-21 已因此恢复 2,590 篇（`<br>` 清理 2,532 篇 + 更早格式修复 58 篇；另有 11 篇重叠）。

## 4. 图片压缩与清理（方案 B）

- 真正的危机不是图片大小本身，而是 **Joplin/导入把临时 JPG/PNG 写爆 C 盘**。这次把用户 TEMP 和 Joplin 的临时目录指到 D 盘，关 OCR，才有足够空间继续。
- 压缩方案最终定为：JPEG 估计质量 >85 → WebP q85；PNG → WebP 无损；不缩放；必须至少节省 5%；低质量 JPEG 和动画/多帧跳过。压缩前保留原图，先抽样给用户看质量，再全量。
- **远端资源路径只使用资源 ID，不带扩展名**（`.resource/<id>`），所以本地把 `.png`/`.jpg` 改成 `.webp` 不会在 WebDAV 上留下旧扩展名孤儿；但本地 profile 里会留下旧扩展名文件，要单独清理。
- 清理旧原件前一定要验证 **当前数据库引用的文件都还在**；不要把 `.crypted` 当成旧原件收走——它们是 Joplin E2EE 缓存。
- 回收站不是释放空间。31,320 个旧原件约 74.21 GB 送进回收站后，还要用户自己清空才真正释放。自动 watcher 也要检查回收站容量，回收站高时宁可跳过。
- 把原件的自动回收限制在 `JoplinProfile\resources` 里、由 watcher 明确列出的旧文件；绝不递归清整个目录。

## 5. 自动压缩 watcher

- 安装时对 35,594 个旧图片资源做基线，工作区里的新图片才处理；不要每次启动全量重压。
- watcher 只在 08:00–24:00 工作；启动时、每 10 分钟、以及 `log.txt` 出现 `Sync: finished` 时触发。它用 Joplin API 原地更新同一资源 ID，Joplin 再同步新版本。
- 测试 watcher 要真走一遍“新图片→压缩→同一资源 ID 更新→旧原件回收→删除测试资源”，不能只看代码。测试资源删除后要同步清理 `state.json`。
- watcher 依赖 Python + Pillow；这台机器用的是 DSH runtime 的 Python。不要假设任意系统 Python 都有 Pillow。

## 6. 同步、限速和磁盘

- Joplin 同步目标为 WebDAV target 6，2026-12-21 起经本机 20 Mbps 代理（原 4 Mbps）。腾讯云答案：轻量套餐 ≤20Mbps 时，出方向=购买带宽（下载 5 Mbps），入方向上限 20 Mbps；所以本机→云主机上传走的是入方向，5 Mbps 并不限制上传。
- 限速代理的旧实现每收到一小块就 `setTimeout(delay)`；Windows 定时器粒度约 15.6 ms，把标称 4/20 Mbps 实际压到 0.5–4 Mbps。现已改令牌桶（50 ms 突发）。以后改限速务必用本地排空接收端实测，不要只看 `rateMbps` 配置值。
- 同步期间跑 Joplin API 批量脚本（如 `cleanup-escaped-br.py --apply` 的 12 并发 PUT）或重型视频转码会让 Joplin 主进程/E2EE 加密明显变慢，甚至让 API 的 `/ping` 超时、同步看起来卡死；先查并发任务再判断网络。
- 电脑重启后如果同时出现两个 Joplin 主进程（都带 `--profile`、都没有 `--type=`），两个实例会抢同一个 SQLite，日志出现 `SQLITE_BUSY: database is locked: COMMIT`，同步和 RevisionService 会停住。只保留有窗口的那个，结束多余的进程树；若剩下的实例也不再定时同步，就只启动一个干净实例。
- 实测 Joplin 3.7.24 的同步上传是逐条串行的：资源平均约 1.1 MB，约 0.9 秒/个，上限大约 9–10 Mbps。代理模式（20 Mbps 限速）与关代理直连都测到约 9.4–9.8 Mbps；本机并行上行探测可达 22.5 Mbps，所以瓶颈在 Joplin 客户端，不在代理/云带宽。`sync.maxConcurrentConnections` 只影响下载队列，改不了上传循环；想跑满 20 Mbps 需要 Joplin 端并行上传（改代码/更新版本），不能靠调设置。
- 2026-12-21 已把桌面版更新到 Joplin 3.7.27（官方包 SHA256 `b05fc4b5…5f947`）：因为本机是 `D:\Program\Joplin` 便携/解包布局，用 7-Zip 从 `Joplin-Setup-3.7.27.exe` 的 `$PLUGINSDIR/app-64.7z` 解出 app 文件替换，不运行安装器；官方 3.7.27 的 `zh_CN` 仍是 80%，已用 `joplin-test/research/zh_CN.full.map.json` 重新注入 `main.bundle.js` / `main-html.bundle.js` 并置 `percentDone:100`，再用 asar 4.3.4 按原来的 4 个 `node_modules` 目录 unpack 规则打包。备份：`joplin-test/backup/joplin-3.7.24-installed-20261221`、`backup-before-update-3.7.27-20261221.sqlite`、`settings-before-update-3.7.27-20261221.json`；安装包已归档到 `joplin-test/downloads/Joplin-Setup-3.7.27.exe`。
- 若 Joplin 启动后日志停在插件启动、`/ping` 超时但进程还在：先检查是否有模态的“发现新版本”对话框（标题 Joplin，按钮含“下载/跳过该版本/取消”）。本次 3.7.27 更新弹窗曾阻塞启动与同步，已点“跳过该版本”；不要为了提速在同步期间点下载更新。
- 下载和上传都经过这个代理；状态在 `SyncThrottle\status.json`，日志在 proxy 里。检查同步时不要只看 Joplin 的 UI 图标。
- E2EE 的 `.crypted` 是资源/条目的加密缓存，`sync.target=6` 和 `net.proxy*` 用 `settings.json` 里的配置；不要把 `.crypted` 清掉来“省空间”。
- 任何重启都会让上传暂停；大迁移期间尽量批量改设置/插件，减少反复重启。
- 把 profile 从 C 移到 D 以后，C 上保留 Junction；这两个 Junction 是运行所需，不是垃圾。

## 7. Joplin 进程/API/插件的一些坑

### 7.1 启动和进程

- DSH 的 shell 环境里可能有 `ELECTRON_RUN_AS_NODE=1`，直接 `Start-Process Joplin.exe --profile ...` 会报 `bad option: --profile`。必须先 `$env:ELECTRON_RUN_AS_NODE=$null`。
- 用 `Joplin.exe --profile "D:\Program\Joplin\JoplinProfile"` 启动。`log-main-process.txt` 能看出是否触发了 `onSecondInstance`。
- 强杀 Joplin 后第一次启动偶尔会立刻触发第二实例消息并退出；等几秒重试，确认 `41184/ping` 200 再看日志。不要用循环不停启动。
- 要临时用 CDP 调试，可加 `--remote-debugging-port=9223`；验证完就不要再留这个端口。
- 不要在 Joplin 运行时直接改 `database.sqlite` / `settings.json`；先备份，停进程。DB 被占用时读也会偶尔报 `database is locked`，重试或用只读 URI。
- Joplin 剪藏 API token 在 `settings.json` 的 `api.token`；文档和对话里不要把 token 写出来。
- **不要从 DSH 会话直接启动需要长期运行的 Joplin / 限速代理**：它们会成为 DSH 进程树里的子进程，DSH 重启时一起被终止。2026-12-20 23:28 重启 DSH 后，Joplin 和 `SyncThrottle` 同时消失（watcher 是计划任务所以还活着），日志停在 `createRemote Resource` 中途、没有正常关闭记录。长期进程要用 Windows 启动项或任务计划拉起（本次用临时计划任务拉起后删掉任务）；每次怀疑同步停了，先查 Joplin 进程、`41184/ping`、代理 `8890` 端口和 `SyncThrottle/status.json` 的更新时间。

- **测试实例别把 `--user-data-dir` 写成空格分隔**：Joplin 3.7.27 的启动参数解析只认 `--user-data-dir=<path>`；写成 `--user-data-dir <path>` 会直接报 `Unknown flag: --user-data-dir`。本次另一个 `work/notelist-dynamic-test` 测试实例因此启动失败；看到 `Unknown flag` 先查完整命令行，确认是哪个 profile/instance，不要误判成正式 Joplin 或插件问题。
- **正式实例和测试实例要分开确认**：用 `Get-CimInstance Win32_Process -Filter "Name='Joplin.exe'"` 看完整命令行；`--type=` 开头的是渲染/GPU/utility 子进程，主进程只有 `--profile ...`。测试实例用独立 `--profile`、`--alt-instance-id` 和独立 `--remote-debugging-port`（本次 9334）；不要动正式 profile 或端口。关闭窗口可能只是最小化到托盘，结束测试要确认该 session 的全部 Joplin 进程都已退出。
- **从 DSH sandbox shell 启动 GUI 测试实例并不可靠**：本次清除 `ELECTRON_RUN_AS_NODE` 后直接 `Start-Process Joplin.exe` 仍立即退出、无日志；改在 Anode seat（独立桌面 session）里启动成功，再用 CDP 连 `9334` 验证。GUI 测试优先放 seat，并复核 `log-main-process.txt` 与 CDP 页面。
- **Joplin 可能在任务中途升级**：本次开始时 `joplin-test/asar-current` 是 3.7.24，期间用户把 Joplin 升到 3.7.27（`resources/app.asar` 10:55 更新）；旧解包不能代表当前运行代码。插件/UI 验证以 `Joplin.exe` 当前版本、隔离实例的实时 DOM 和日志为准；需要源码时从当前 `app.asar` 重新解包。
- **测试副本的程序目录不要含中文**：把 `Joplin.exe` 和 `resources` 复制到 `D:\工作综合区\...\joplin-test-app` 会启动即退（exit `-2147483645`、无日志）；同一份复制到 `D:\Program\joplin-test-app` 后正常启动。profile 路径可以含中文，程序/安装目录不行。
- **隔离实例的每个失败都要按错误码和参数排查，不要先怪“启动方式”**：本次“窗口不出现/秒退”依次查出来是 `--user-data-dir <path>` 空格写法（`Unknown flag`）、程序目录含中文、profile 里遗留 `lock`。换成纯 ASCII 程序路径、`--user-data-dir=<path>`、移走过期 lock 后，`ops_bash` 后台任务或 `Start-Process` 都能稳定托管测试实例；测试期间保留后台任务，结束 `job_kill` 后查全部 Joplin 进程是否退出。
- **隐藏窗口的 CDP 滚动测试会骗人**：测试实例窗口不可见时 `document.visibilityState === 'hidden'`，直接设 `#notes-list.scrollTop` 不会触发原生 scroll 事件，Joplin 的 `onScroll` 状态不更新（看起来像滚动失效）；自动验证时设完 `scrollTop` 要手动 `dispatchEvent(new Event('scroll',{bubbles:true}))`，或把测试实例放到可见桌面再测。

### 7.2 Note list (Preview) 插件

> 2026-12-22 15:04 后续：本节写的“动态高度”方案已停用（滚动条估算/异步测量导致位置跳变），现行方案为固定 134px 高度 + 缩略图缓存加载/异步生成/刷新，见第 11 节与 `work/notelist-dynamic-README.md` 第 9 节。本节保留为历史记录和量测方法。

这台 Joplin 的 `joplin.imaging` 对 JPEG 和 WebP 都返回 0×0，官方 Note list Preview 会写出 0 字节的 `.jpg`，列表显示裂图。另外还有两个容易忽略的细节：

- **插件渲染 ID 有前缀**：插件代码注册 `previewNotelist`，但在 Joplin 中真实 ID 是 `io.github.jackgruber.notelistpreview:previewNotelist`。设置里写错这个就会一直 fallback 到默认列表，日志会打 `Tried to load renderer ... but none ...`。
- **补丁用浏览器 Canvas 做缩略图**：在插件渲染页里读资源、用 `Image` 解码 WebP，再用 Canvas 输出 JPEG。这样绕过了 Joplin imaging 的 0×0 问题，JPEG/PNG/WebP 都能显示。PDF 缩略图在这个补丁里被去掉了。
- **`.jpl` 是 tar，修补时必须改 `TarInfo.size`**。第一次重打包没有更新 member.size，Joplin 解出的 JS 被截断，报 `Unexpected end of input`。正确流程是：改 `index.js`、更新 `m.size`、重新打包、`node --check`、移走 `cache/<plugin-id>` 让 Joplin 重新解压。
- 插件设置预写入 DB 的 `plugin-<id>.*` 可能在启动时留下 `SQLITE_CONSTRAINT ... UNIQUE` 日志（备份插件也有同类日志），多数情况下功能正常；不要在本机运行时直接补写，优先用设置 UI 或插件 API。
- **列表布局是三层叠出来的**：摘要 `-webkit-line-clamp: 3`；`.body` 用 `display: flow-root` 包住浮动缩略图（2026-12-21 起不再设 `min-height: 4.4em`）；`.lastLine` 清除浮动。缩略图本身被限制为 `max-height: 4.4em` 并去掉上下 margin。
- **动态高度（2026-12-21，2026-12-22 15:04 已停用，见第 11 节）**：Joplin 的插件渲染器 API 只接受固定 `itemSize.height`，所以“摘要不足 3 行时卡片缩短”必须同时补 `app.asar` 的 `main-html.bundle.js`（`NoteList2`）：Preview 渲染器下逐条量 `.note-list-item` 的自然高度，用前缀和高度表计算可见区间、上下 filler、键盘滚动定位和拖拽行号；同时在 `#notes-list` 设 `overflow-anchor: none`，否则高度表更新时 Chromium 的滚动锚定会把列表跳几行。`itemSizeHeight=106` 当时只作为未测量条目的初始估计（测试宽度 258px 时 1/2/3 行摘要分别约 68/87/106px）。
  - 修改脚本 `work/patch-notelist-dynamic.mjs`（对 3.7.27 的 minified bundle 做精确字符串替换，找不到匹配就报错），备份/回滚和更新后重建步骤见 `运维手册.md` 第 5 节；**Joplin 更新会覆盖 `app.asar` 里的这个补丁**。
  - 旧的固定高度调参结论：120px 会在日期下多一空行；小于 106px 会裁掉日期；竖图不限高会多占一行；限制高度但不去 margin 时，日期会比无图笔记低 6px。
  - 这些结论都是用 CDP 读 `getBoundingClientRect()` 和 `getComputedStyle()` 量出来的，不是凭截图猜的。UI 微调值得用这种办法。
- **摘录被截成 `...` 的坑（2026-12-21）**：插件 `getBody()` 用空格分词；中文整段没有空格时会被当成一个超过 `bodyExcerpt` 的长词，原逻辑 `break` 后 `t` 为空，最后只补出 `...`。补丁改为长词时先按 `Array.from(word).slice(0, remaining)` 填满字符预算，再 `break` 并补 `...`；《初吻 La boum (1980)》这类无空格长段的摘要已能正常显示。
- **运行的是 `main-html.bundle.js`，不是 asar 里的 `gui/*.js` / `*.tsx`**：3.7.27 的 `app.asar` 里仍有 `gui/NoteList/NoteList2.tsx` 等源文件，可用来读逻辑；但 `index.html` 只加载 `./main-html.bundle.js`。改 `gui/NoteList/NoteList2.js` 或 `.tsx` 不会生效，必须改 bundle 并重打包。
- **patch minified bundle 的坑**：`NoteList` 组件里 `let t=..., [u,d,...]=..., {activeNoteId:g,...}=...` 是一条逗号连接的声明链。第一次在中间插入 `;(0,ek.useEffect)(...),` 后，后面的 `{activeNoteId:g...}` 被解析成块，运行时报 `g is not defined`。`node --check` 通过不代表运行时正确；补丁脚本每条替换都要断言唯一命中，并在隔离实例启动一次看 renderer 是否 fatal。
- **验证动态高度要真测**（动态高度已停用，但量测方法仍适用于验证固定高度与缩略图刷新）：在隔离 profile 里临时插入 1/2/3 行中文测试笔记（不要动正式 DB），用 CDP 量 `getBoundingClientRect()`；列表宽 258px 时高度约 68/87/106px。还要测滚到中间/底部、方向键、缩略图异步加载、拖宽列宽后的重排。“测试 2 行”要用真的短正文（54 个字的摘要按 258px 仍会排成 3 行）。完整重打包/回滚步骤见 `work/notelist-dynamic-README.md`。
- 用 View 菜单改成“Preview”时，Joplin 会把带插件前缀的 ID 写进 `settings.json` 的 `notes.listRendererId`。这个设置在文件里，不在 DB。

### 7.3 本地插件与 Journal

- 本地 `folder-children` / `open-containing-folder` 插件源码在 `joplin-plugins/`，安装到 profile 的 `plugins` 是 `.jpl` 副本；移动源码目录不会卸载插件。
- Journal 的 `NoteTemplate` 要用 `{{year}}` 等 Journal 自己的占位符。写 `YYYY年` 只会得到字面文件夹，不会变成动态年份。
- Journal 的“Open Today's Note”（2026-12-22 汉化后为「打开今日日记」）按钮已会在当前当天笔记带后缀时找到并打开；用测试外部验证过。新日期首次按模板创建还没有实际验证，第一次跨日使用时建议核对模板是否插入。
- Copy/Paste 插件只做右键命令，且命令依赖上下文传入的 note IDs；`Ctrl+C`/`Ctrl+V` 在 Joplin 中绑定为编辑器文本复制/粘贴，不能安全地直接改给笔记列表。用户最终选择删掉该插件，保留默认文本快捷键。

### 7.4 笔记本自定义图标（Twilight，2026-12-20）

- **先确认原生能力，再考虑插件**：Joplin 3.7.24 的笔记本图标是原生字段 `folders.icon`，不需要装插件。值是序列化 JSON 字符串：Emoji 用 `{type:1, emoji, name}`，自定义图片用 `{type:2, emoji:"", name:"", dataUrl}`（`type:3` 是 FontAwesome）。侧栏按 20×20 px 显示图片，所以源图用 64×64 透明 PNG 就够；通过官方 Data API `PUT /folders/:id` 只传 `icon` 即可（PUT 是合并字段，不是整条替换）。不要为此直接改 `database.sqlite`。
- **文件夹标题里的符号要照抄**：这次有全角 `[？]潜在待办事项`（`？` 是 U+FF1F）、`【】`、`「」`、`《》` 等；脚本必须用 32 位文件夹 ID 定位，并在写前 GET 回来核对 `title`。不要按“清理后的标题”或 ASCII 近似字符匹配。
- **列表要翻页、层级要实算**：`GET /folders?limit=100&page=N` 一次最多 100 个，338 个文件夹要循环到 `has_more=false`；只取第一页会把 338 当成 100。层级从 `parent_id` 递归计算（带 visited 防环），不要凭印象。按顶层算第 1 级，实际有 6 级（12/58/123/131/13/1），第 6 级只有 `略去部分` 这一个文件夹；“最多 5 级”的假设是错的。
- **用“(配色, 图形)”复用图片**：338 个文件夹只生成 218 枚 PNG。颜色按顶级分支固定（时间流紫、个人面板天蓝、人生体验玫红、游戏体验橙、五个指南青绿、冒险岛琥珀、主业深海蓝、模板灰蓝），同一语义复用同一图形（`【二创作品】`→`palette`、`【官方视频】`→`video`、`【官方动画】`→`clapperboard`、`【他人作品】`→`user-round`、各年份→`calendar` 等）。这样视觉统一，也减少同步体积；图标字段本身已占约 1.57M 字符，继续扩张前先估大小。
- **图片管线要固定版本、可复现**：使用 Lucide 1.94.0（ISC）；24 视口缩放到 38.4px、白色 2.4px 圆头描边，60×60 圆角（17）渐变底板；Chrome headless 把一批 SVG 渲染成 64px 雪碧图（透明背景需 `--default-background-color=00000000`），Pillow 裁剪并校验四角透明。Lucide 名字不一定存在（例如 `planet` 在 1.94.0 里 404，改用 `satellite`），要先检查再下载；Node 并发 fetch 比 PowerShell 串行下载快得多。
- **图标修改不需要重启 Joplin**：三轮共 338 个图标全部通过 API 在 Joplin 正常运行时写入，没有重启；每次写入后回读并比对 `dataUrl` 与本地 PNG 的字节。源码上 API 服务在渲染进程初始化，`Folder.save` 会 dispatch `FOLDER_UPDATE_ONE`。图标字段会进入 E2EE 同步；本次图标操作时上传仍在进行（迁移上传已于 2026-12-23 11:43 完成），不要在同步窗口随意重启 Joplin。
- **安全：token 会进日志**：`log-clipper.txt` 的请求行会把 API token 作为 query 参数明文写出（本次排查时实际看到过），`settings.json` 也含 token。脚本只从 settings 读 token、不打印、不写入任何产物；文档、对话、截图、工单都不要粘贴这两个文件的原文。
- **可回滚**：每个阶段生成 `applied-record*.json`（含 beforeIcon）和 `restore-*.mjs`。全量回滚顺序是：`restore-full-folder-icons.mjs --apply`（第 4-6 级 145 个）→ `restore-all-folder-icons.mjs --apply`（第 2-3 级新增 176 个）→ `set-folder-icons.mjs --clear`（第一轮 17 个；想回到 Emoji 用 `--apply`）。不要在没看记录的情况下直接重建 DB。
- **手动改与脚本改的差别**：Joplin UI 里选择图片走 `shim.imageToDataUrl(filePath, 256)`，会按 256px 重采样；脚本直接写 64px PNG。用户手动重选图标后字节/尺寸会变，若要保持全库一致，优先改 `manifest-full.json`/脚本再重建应用。Joplin 自身支持 Emoji/图片图标，手动单个修改不需要脚本；批量修改才走清单脚本。

### 7.5 富文本文字颜色面板与“文档颜色”插件（2026-12-21）

- **原生没有“当前文档使用的颜色”**：Joplin 3.7.27 的富文本编辑器是 TinyMCE；工具栏的 A 按钮是 `forecolor` split button。它只有预设色和按格式保存在 localStorage 的最近自定义色（`tinymce-custom-colors-forecolor`），不会按当前笔记列出颜色。要这个功能，只能做插件（或改 `app.asar`）。
- **用隐藏 panel 操作父窗口 DOM 最省事**：Joplin 插件 API 没有向 TinyMCE 颜色菜单添加自定义分区的钩子；沿用 `folder-children` 的模式：插件创建隐藏 panel（`joplin.views.panels.create` → `setHtml` → `addScript('./panel.js')` → `show(panel,false)`），`panel.js` 通过同源 `window.parent.document` 找到 `.tox-tinymce-aux` 里的 `.tox-swatches-menu`，在 `.tox-swatches` 前插入自己的分区。隐藏 iframe 也会加载脚本，实测可用。
- **DOM 结构和命令**：色板是 `.tox-swatches-menu > .tox-swatches > .tox-swatches__row > .tox-swatch`，每个色块有 `data-mce-color`。点 `.tox-split-button__chevron` 打开色板；应用颜色用 `tinymce.activeEditor.execCommand('mceApplyTextcolor', 'forecolor', color)`；关闭色板可在 `document.body` 上派发 `mousedown`。自建色块用 `<button>`，`mousedown` 时 `preventDefault()`，避免抢焦点丢选区；实测点击后颜色生效且选区保留。
- **取色和归一**：从 `tinymce.activeEditor.getBody()` 读每个元素的 `style.color`（另兼容 `<font color>`）；`tinymce.editors` 在本次 3.7.27 实例里是 undefined，不要依赖。用主窗口里的隐藏 probe + `getComputedStyle` 把 hex/rgb/命名色统一成 `#RRGGBB`；跳过 `var()`、`inherit`/`currentColor`/`transparent`、alpha=0。按“出现该内联色的元素数”计数，按次数降序，最多显示 20 种；头部显示总种数，空时显示“暂无”。
- **CSS 大坑**：TinyMCE 的全局 reset `.tox :not(svg):not(rect)` 会把 `width/height/box-shadow` 设成 auto/none；单独类名 `.joplin-doc-colors__swatch` 的尺寸会被压过，色块量出来 0×0。正确做法是提高优先级，例如 `.tox .joplin-doc-colors .joplin-doc-colors__swatch`。如果截图看起来“没注入”，先用 CDP 查元素 rect 和 computed style。
- **键盘可达**：原生色块是 `tabindex=-1` 的矩阵；打开色板后从第一个原生色块按 `Shift+Tab` 才能进入自建区。自建区处理方向键、`Tab` 回第一个原生色块、`Enter`/`Space` 应用。CDP 里只发 `keyDown`/`keyUp` 的 Enter 没触发按钮 click，需要补 `char`（或用真实键盘输入）。
- **验证要覆盖两种加载方式**：在 `doc-colors-test/profile`（数据来自 `backup-before-final-restart.sqlite`）里分别测了 `--dev-plugins` 目录加载和把 `.jpl` 放进 `plugins` 的加载；用 CDP 设置选区、真实 dispatch 鼠标事件点击、读取 `getContent()`；验证了颜色应用、次数刷新、25 色截断为 20、空状态、键盘 Enter。最终把 `.jpl` 复制到正式 profile；同步期间未立即重启，11:42 重启后日志出现 `Starting plugin: local.joplin.document-colors`。
- **限制**：只在桌面 Rich Text 生效；只统计内联文字颜色（不含高亮/背景色、CSS class 颜色）；最多 20 种；标签为中文；深色主题未单独验证。源码在 `joplin-plugins/document-colors/`，分发/验证副本在 `document-colors-plugin/`（含 `.jpl`、README、截图）。

### 7.6 搜索范围切换（全局 / 当前笔记本递归，2026-12-21）

- **实现走“搜索结果后过滤”，不走查询语法**：Joplin 3.7.27 的 `notebook:` 过滤按标题 LIKE 匹配（已有同名笔记本 28 组，会串），而且查询里的 `any:1` + `notebook:` 在 FTS 路径下会报 `unable to use function MATCH in the requested context` 并返回 0 条。现在把作用域笔记本 ID 放在搜索记录既有的 `query_folder_id` 字段，`SearchEngine.search()` 合并完 FTS/OCR/语义结果后用 `folders` 递归 CTE 按 `parent_id` 过滤；查询字符串保持用户原文，`any:1`、手动 `notebook:`、OCR 都不受影响。
- **SearchBar 的隐藏坑**：原始组件把 3 个 `useEffect` 和 JSX 包在 `return (useEffect(...), useEffect(...), useEffect(...), JSX)` 一个逗号表达式里。若直接把新 hook 插到 JSX 前，它会被放在 `return` 之后变成死代码，组件 return undefined，界面直接没有搜索框。必须先把 `return` 去掉、把效果改成普通语句，再在最后保留一个 `return`。改完在隔离实例用 React fiber 查 hook 数量/子节点即可定位。
- **隔离实例要同时验证作用域语义**：用独立临时程序目录（纯 ASCII）、独立 profile、独立 userdata 和 CDP 端口；用真实输入事件触发搜索，再读 Redux store 的 search record 和 `searchResults` 的 `parent_id`。验证了递归（结果来自深度 2–3 的子笔记本，根笔记本自身不在结果）、同名笔记本隔离、`any:1` 不越界、标签/回收站回退全局、跨重启记忆和浅/深主题。测试 profile 的备份插件弹窗只属于测试环境，与功能无关。
- **Electron 在受限沙箱里缺少 Mojo 命名管道会启动即退**（`FATAL platform_channel.cc ... 拒绝访问`）；测试实例需在非受限/独立环境启动，正式实例用启动 VBS 或临时计划任务拉起，别留在 DSH 进程树里。补丁和证据归档在 `work/search-scope/`。

### 7.7 富文本编辑器空行高度与光标（2026-12-21）

- **先量再改，不要先怪“默认字号”**：3.7.27 富文本正文是 15px / `line-height:24px`，正常；图1里那个“很矮的空行”其实是 20.25px 的段落间距（`.6em/1.35em` 边距），加上行内图片基线下降，视觉上会误以为是一行矮文字。
- **TinyMCE 里图片和文字同在一个 `<p>` 时，光标会被图片撑高**：点击/回车把光标放到一张 1920×1080 的图片前时，Chromium 把光标画成跟图片行盒一样高的竖线，贴在图片左边缘；如果图片边缘是深色，黑光标直接看不见。把**顶层段落的直接图片**设为 `display:block` 后，光标恢复成 17px 的普通光标，且新段落开头的光标可见。
- **两个症状一起用 CSS 收口**：`.mce-content-body.jop-tinymce > p { margin-top:0; margin-bottom:1.6em }` 让空行/段落间隙等于 `line-height`（24px）；`> p > img { display:block }` 去掉图片的高度和基线对行影响；body `padding-left:1px` 防止行首光标被 iframe 边缘裁掉。只改富文本 iframe，不改 Markdown 查看器。
- **要验证原生光标，用连续截图差分**：CDP `Page.captureScreenshot` 能截到闪烁光标；每 150ms 截一帧再 diff，修复前是 445px+ 的整列像素，修复后是 17px 高的竖线。别忘了截图也可能正好落在闪烁灭的阶段，单张图不能证明“没有光标”。
- **落在 profile 而不是 app.asar**：`JoplinProfile\userstyle.css` 在启动时由 `app/set up custom CSS` 读取；Joplin 更新不会覆盖，但修改后必须重启。隔离验证用独立 profile/userdata/CDP 9335，正式 profile 未做 DB/settings 改动，只加了 `userstyle.css`。
- **删除文字后空行是否保留取决于段落结构**：把图片设为块级后，删掉同一段落里的说明文字，TinyMCE 会留下 `<p><br>` 空行（段高 24 + 图片高），布局不再塌；如果图片和文字仍同段，按回车只会拆段，视觉空白仍是 margin，不要把 margin 当空行。记录和验证见 `work/editor-bug/README.md`。
- **最后一个内容是图片时“有时能点、有时不能”是另一个问题**：当最后一个 `<p>` 以图片/iframe 结尾时，图片后面没有可编辑行，点击下方空白会把光标放到“图片之后”这个没有行盒的位置，光标画不出来；如果恰好有尾随空段（刚按过回车）就能看见，重载后空段不在 Markdown 里又消失。2026-12-21 21:06 先装了 app.asar 补丁（#14622）：在 `init`/`SetContent`/`NodeChange` 后补一个 `p[data-joplin-trailing-sentinel]` 空段，在 `content()` 和 `execOnChangeEvent` 两条 `getContent()` 路径中空则剔除，用户输入后按普通段落保存，所以不会向笔记写入 `&nbsp;`。但用户随后发现粘贴图片后光标仍停在图片后的无行盒位置，上下键也会落到图片前后这种不可见位置。21:34 第 3 版补充：粘贴/恢复后把隐藏光标移入末尾空段；原生 keydown/keyup 捕获记录旧文本行，上下键落到不可见位置时改为最近的可见文本行或末尾空段，并滚动到可见。隔离实例验证了“文字 → 粘贴图片 → 上/下/上”的完整流程，以及空段输入/删除不产生 `&nbsp;`；用户 2026-12-21 21:49 确认第 3 版可用。22:01 第 4 版又补了空段落/空白段落的上下键停靠；2026-12-22 第 5 版再补清单空项（嵌套 `<li>`）的上下键停靠；14:14 第 6 版补图片异步加载后重新滚动末尾空行；20:25 第 7 版补末尾图片段落按向下键落到末尾空行；2026-12-23 22:44 第 8 版补 DOM 锚定跨图片导航与图片加载后的布局位移（见下文 7.7.1）；详见 `work/editor-bug/README.md`。

#### 7.7.1 八次迭代复盘（2026-12-21；第 3 版用户 21:49 确认，第 4/5/6/7/8 版待验收）

- **同一个“没有光标”可以分属三层**：第一次是 CSS（段落间距 20.25px、行内图片把行盒撑到 553px），第二次是 DOM 结构（最后一个是图片时图片后没有可编辑行），第三次是选区（补了空段后，粘贴和上下键的选区仍停在图片后的元素边界）。每修好一层都要重新走完整操作序列，布局正确不等于选区到了，选区到了也不等于能滚动到可见。
- **有选区不等于有行盒**：TinyMCE 的折叠选区可以停在 `P` 的子节点偏移或嵌套 `<span>` 末尾；这时 `Range.getClientRects()`/`getBoundingClientRect()` 是 0×0，原生光标画不出来，但选区真实存在，所以会出现“按上能到上面、按下又消失，仿佛最后一行不存在”。要移动选区，不是再加 CSS 或空段。
- **空段落的 P-offset 也测不到矩形**：`p[data-joplin-trailing-sentinel]` 的选区同样返回 0×0，但原生光标实际可见；所以不能只用 `getBoundingClientRect()` 判断光标是否存在。验证用连续截图差分（150ms 一帧），确认 17px 闪烁光标；并特殊识别 sentinel。
- **只追加空段的那版（第 2 版）失败的原因**：只追加空段、没有把粘贴后的隐藏选区移进去。最终版在 `SetContent`/`NodeChange` 后把“末尾以对象结尾的块末尾且当前无可见光标”的选区移入 sentinel 并滚动到可见；判断用“选区到块末尾的克隆片段是否为空”，因此嵌套 `<span>` 也能处理，不能只比 `startContainer === P`。
- **上下键要修正的是默认落点**：TinyMCE 默认上下键会在文本行和图片前后的元素边界之间移动。最终用原生 `keydown` 捕获记录旧可见行，`keyup` 时如果结果仍是隐藏位置（或 sentinel），按方向在可见文本行中选最近一行（或 sentinel），保持 x，滚动到可见后用 `caretRangeFromPoint` 落点；从 sentinel 向上专门落到上一文本行末尾。普通文本里的上下键、Shift/Ctrl/Alt、IME 组合输入均不介入。
- **先滚动再 `caretRangeFromPoint`**：目标行在视口外时，直接对负坐标调用会返回 null，表现成“按上不移动”。先把 iframe 的 `scrollTop` 调到目标行附近，再按新坐标落点；测试中从末尾空段按上时 scrollTop 779→284→0。
- **`editor.getDoc()` 在 setup 阶段可能不存在**：直接在其中 `addEventListener` 会让 TinyMCE 初始化失败，编辑器整个不出现，控制台只有 `TypeError: Cannot read properties of undefined (reading 'addEventListener')`。把原生监听绑定放到 `init`（或在 `SetContent` 懒绑定）；改 app.asar 内 TinyMCE 初始化代码后，先重载隔离实例并检查控制台异常。这个问题本轮实际踩到过一次。
- **保存闭环要单独回归**：空 sentinel 不能进 Markdown。最终版在 `content()` 和 `execOnChangeEvent` 两条 `getContent()` 路径中空则正则剔除；用真实按键在空段输入 `T`，DB 为 `...\n\nT`，删除后回到原 body 且无 `&nbsp;`；纯文本笔记不追加 sentinel。界面修复后还要检查 DB 未发生多余改动。
- **注入、验证、登记**：补丁代码独立为 `work/editor-bug/asar-trailing/insert-setup.js`，`patch-trailing.mjs` 读取它并做三处精确替换；先 `node --check`、隔离实例验证，再替换正式包。每次安装前备份当前 asar（`before-trailing`、`before-arrow`），并更新 `registry.json` 的 hash/标记（当前 asar `27d05b4f…`，标记 `joplinNormalizeHiddenEnd`、`joplinCorrectArrow`、`joplinIsEmptyBlock`、`joplinEmptyBlockForSelection`、`joplinBlockTag`、`joplinOnImageLoad`、`joplinSelectionTailTextEmpty`、`joplinRefreshOldLine`）与自检。多个会话可能共用正式 profile 并再次重启 Joplin，验收要看**当前加载的 asar hash 和实际行为**，不要只看 PID/启动时间。
- **第 4 次（22:01）：候选导航行漏掉空段落/空白段落**：用户笔记是“首行文字 + 5 张图片”，图片间有仅含空格或 `&nbsp;` 的空段落；手动点击首张图片右侧回车造新行后，上下键仍在第一行与最底部之间跳，回不到第二行。根因是 `joplinCollectLines` 只收“trim() 非空文本节点”和 sentinel，**空段落/仅空白段落不进入候选行**；同时 `joplinLineRectForSelection`/`joplinSelectionHasVisibleCaret` 把空段落选区当成隐藏，旧 `joplinTrailingEndsWithObject` 还会把末尾 `&nbsp;`/空格当透明、跨过它们向前找图片而多补一个 sentinel。修复：把 body 直接子级里“无对象且 `textContent.trim()===''`”的块（`<p><br>`、`<p>&nbsp;</p>`、`<p>  </p>`）作为可停靠行，选中空段落时用块矩形并把光标放到有效文本节点/P 位置；`joplinTrailingEndsWithObject` 只在 body 顶层检查最后一个有内容的块，遇到末尾空/空白段落就停，不再跨过去补哨兵。验证：以 `<p>&nbsp;</p>`/`<p><br></p>` 结尾不再补 sentinel，图片结尾仍补；图片之间新建的空行可被 Down 到达、Up 返回；空行光标帧差仍是 17px；输入/删除后 DB 仍无 `&nbsp;`。这一版 22:01 已安装，待用户验收。
- **第 5 次（2026-12-22）：清单里的空 `<li>` 不是 body 直接子级**：用户新建一个未勾选的 check 后，上下键进不去，只能鼠标点。`joplinEmptyBlockForSelection`/`joplinCollectLines` 当时只扫描 body 的直接子级里的空段落，`<ul class="joplin-checklist"><li><br data-mce-bogus="1"></li></ul>` 这种嵌套空项被漏掉。只把它纳入候选后上下键仍跳过它：因为 `joplinUpdateOldLine()` 在 keydown 后触发的 NodeChange 里把“旧行”更新成了刚落到的空 `<li>`，keyup 修正又向下一行走；所以还必须让 `joplinUpdateOldLine` 在 `joplinPendingArrow` 期间不工作。最终用 `joplinBlockTag`/空叶块判定扫描所有块级后代（无对象、无块级子代、文本 trim 为空），并在 `joplinPendingArrow` 期间冻结旧行。验证：在“短期工作”清单首项后按真实回车创建空 `<li>`，Up 回首项，Down 回空项，再 Down 到下一项，Up 回空项；隔离实例 v5 构建中空项光标帧差 17px（x=547,y=212..228）；图片结尾/空段落回归仍通过；正式 `c0a81d10…` 的标题栏包在隔离实例测试通过。
- **第 6 次（2026-12-22 14:14）：图片异步加载把末尾空行顶出视野**：用户从剪贴板粘贴大图后按向下键“没有反应，焦点不在底部”。隔离实例复现：粘贴后光标已经在 `p[data-joplin-trailing-sentinel]`，但图片插入时高度为 0，`joplinNormalizeHiddenEnd` 当时把 sentinel 滚入视野；图片加载完成后 sentinel 被推到 1866px（视口 652px），页面 `scrollTop` 仍是 0；此时光标仍在 sentinel，向下键走 `oldLine.sentinel` 的早退分支也不滚动，用户看到的就是“按了没反应”。修复：监听编辑器文档的图片 `load` 事件（capture），当加载的图片位于末尾块且当前选区仍在 sentinel 时，调用 `joplinEnsureLineVisible` 再滚一次；并在 `oldLine.sentinel` 的向下键分支也执行 `joplinEnsureLineVisible`。验证：同一测试图片异步加载后无按键即自动滚到底（scrollTop 0→1412、sentinel 顶 1866→454）；焦点在普通文本时图片加载不会抢滚动；清单空项（真实回车）与图片结尾 sentinel 上下键回归通过；正式 `a4dc5a33…` 包通过。
- **第 7 次（2026-12-22 20:25）：末尾图片段落按向下键停在隐藏边界**：用户反馈在末尾图片笔记的最后一行按向下键无法跳到下面。隔离实例复现两类落点失败：光标从最后文字按向下键后，如果原生移动落到图片段落末端的隐藏边界，或起点本身在图片前/后的边界，`joplinCorrectArrow` 可能因 `joplinOldLine` 为空、或坐标已随原生滚动失效而找不到目标，选区停在 `P offset=1`（图片前）这类没有行盒的位置，页面不滚动，用户看到“按了没反应”。修复：在 ArrowDown keydown 时记录选区是否位于 sentinel 前的末尾块且选区之后已无文字（`joplinSelectionTailTextEmpty`，覆盖最后文字行、图片边界和图片对象选择）；keyup 时若仍满足，就把光标放到 sentinel 并滚动到可见，绕过 oldLine 目标选择。验证：末尾文字按 Down 在 scrollTop 0/100/200/700 都到 sentinel（修复前 0/100/200 停在 P offset=1）；图片前/后的段末边界和图片选择都能到 sentinel；从上一段按 Down 仍先到最后的文字行、不被抢到 sentinel；sentinel 的 Up/Down 循环正常；当前正式包 `d7a696bd…` 与测试包同 hash；自检 16/16。期间用户给原笔记补了后续小节，当前笔记（末尾不是图片）从原最后文字按 Down 也能正常进入下一节 H1。
- **第 8 次（2026-12-23 22:44）：DOM 锚定跨图片导航 + 图片加载后的布局位移**：用户新建笔记「鹈鹕镇的圣诞节到来」后，向下键间歇无反应；从倒数第二行文字按向下键，光标没有越过图片出现在最后一行，而是消失；几秒后或打几个字又正常。隔离实例复现两类原因：(1) v7 的 `joplinCorrectArrow` 依赖 keydown 时 oldLine 的视口坐标，原生按键滚动后坐标准会失效；起点在隐藏边界或原生没移动时，修正直接返回/选错行，scrollTop 0/200 会跳到 sentinel、1600+ 停在原地，真实鼠标点击可见行则正常。(2) 图片加载后的布局位移：把末尾段图片 `src` 去掉（高度 24px），按向下键后光标到 text2；恢复 src 触发真实 load（高度 534px）后，修复前光标 y=991、视口 716，scrollTop 保持 988，光标完全在视野外；修复后光标被滚回 y=358。这解释了“过几秒/再输入又恢复”：图片加载把下方行顶出视口，打字触发浏览器滚回光标。修复：oldLine 保存 DOM range/块元素/滚动偏移并用当前 DOM 重算；添加 arrowStart，在原生未移动时也强制找相邻行；ArrowDown 前补 sentinel；图片 load 时补 sentinel，并把末尾块内被顶出视口的光标行滚回可见。验证：向下矩阵 35/35、向上/移位 8/8、真实鼠标点击 9/9、空段落/清单/Shift、删除 sentinel 后立即 Down、真实 load 布局位移前后对比全部通过；正式 asar 当时为 `a6f3e921…` 与测试包同 hash；随后 22:48 合并安装 `duplicate-open-copy` 后正式 asar `87d78c08…`、自检 23/23；22:53 再安装 `duplicate-without-images` 后正式 asar `87d19494…`、自检 24/24；23:21 修复顶栏遮挡后正式 asar `27d05b4f…`、自检 26/26（编辑器项通过）。教训：光标可见性不仅取决于选区，还取决于异步图片加载后的布局；这类“过几秒又好了”的间歇 bug，要主动模拟布局变化，而不是只看静态 DOM。
- **验收与剩余边界**：用户 2026-12-21 21:49 确认第 3 版“可以了”，补上了此前真实 Ctrl+V 未端到端验证的缺口；第 4 版（22:01 空行导航）、第 5 版（2026-12-22 10:42 清单空项）、第 6 版（14:14 图片加载后滚动）、第 7 版（12-22 20:25 末尾图片段落向下键）和第 8 版（12-23 22:44 DOM 锚定/图片加载位移）待用户验收。正文中间图片边缘的鼠标点击和左右键尚未单独归一化；上下键修正只在默认落点为隐藏位置、sentinel 或空段落时介入，正常文本行内的默认导航不改，依赖 Chromium/TinyMCE 的 selection 行为，升级后必须重测。不要把“末尾空段修复”当成所有图片边界问题的完整替代。

### 7.8 富文本中文输入法（IME）与本地魔改自检（2026-12-21）

- **现象很容易误判成“同步把字改回去”**：中文输入法组合输入会先显示拼音再替换成中文；同步/粘贴图片/索引一跑，正文偶尔留下拼音前缀或和中文重复（如 `ni你好`、`yu d遇到`），DB 里还短暂出现过 `这是zhe哲哥di j` 这种中间态。日志里的同步与 `TinyMCE: onPaste` 时间高度交错，所以第一反应是同步问题。
- **实际根因在 TinyMCE 的整篇重载**：`TinyMCE.tsx` 的 `loadContent` 在 `props.content` / `props.resourceInfos` / `resourcesStatus` 变化时调用 `editor.setContent()`；而 `resourceInfosEqual` 用对象引用比较，同步/解密/粘贴图片会清空 `attachedResources` 缓存并重建对象，即使内容没变也被判成“变了”。组合输入尚未上屏时整篇替换编辑器 DOM，输入法就把拼音提交成普通文字。上游 [issue #13276](https://github.com/laurent22/joplin/issues/13276) 同类，[PR #14848](https://github.com/laurent22/joplin/pull/14848) 的字段比较方案没有合进 3.7.27。**关闭同步不能根治**（上游报告关同步后仍可复现），延迟同步只能降低概率。
- **排查路径**：核对真实设置 `editor.codeView=false`（是 TinyMCE 富文本而不是 Markdown 编辑器）；在日志里对齐 `TinyMCE: onPaste` / `Synchronizer` / FTS 的时间；只读查 DB 找拼音残留和附件数；在 `main-html.bundle.js` 搜 `resourceInfosEqual` 与 `setContent`；对照上游 issue/PR。日志里的 `useFormNote: Sync has finished and note has never been changed - reloading it` 只是通用日志文案，本次故障不是它触发的，不能只凭这句话归因。
- **修复内容**：① IME 会话保护：`compositionstart` 时在 editor 上置 `__joplinImeSession=true`，`execOnChangeEvent` 把变更回传给宿主后（且 `!editor.composing`）清除；`loadContent` 的两处 `setContent` 在 `composing || __joplinImeSession` 时跳过，但 `noteId` 变化（切笔记）不被拦截。② `resourceInfosEqual` 改为与 `useFormNote.resourceInfosChanged` 一致的字段比较（`updated_time` / `encryption_applied` / `is_shared` / `localState.fetch_status`，增删资源仍算变化）。不动 DB、同步、E2EE 和插件。
- **验证与边界**：在独立测试程序副本、独立 profile/userdata、端口 9336、关闭同步的实例中，用 TinyMCE 自身事件（`editor.fire('compositionstart')` + DOM 写入临时拼音 + `editor.fire('compositionend')`）模拟组合输入；CDP 的 `Input.imeSetComposition` 在最小化 Electron 窗口里到不了 TinyMCE iframe。已验证 `editor.composing` 和 `__joplinImeSession` 都置位：基线包在组合中被宿主内容覆盖（`START_CONTENTzhe` → `HOST_DURING_IME`），补丁包保持组合文本、提交后正常回传、普通外部更新仍生效；`resourceInfosEqual` 13 个单测全过（同元数据不同对象：旧 false、新 true；字段变化/增删资源仍 false）。**没有在正式实例上用真实微软拼音等做端到端验证**，只验证了 event guard 和逻辑；残留真实输入法风险由用户后续验证。产物见 `work/ime-fix/`（`patch-report.json`、`test-results/`）。
- **隔离测试的坑**：测试程序目录不要和别的会话共用（本次复制到 `D:\Program\Temp\joplin-ime-test-app`）；force-kill 后 profile 的 `lock` 会残留，下一次启动被 `ProfileLocker` 直接拒绝（日志/行为类似 `onSecondInstance`/IPC 错误），需确认进程退出后把 `lock` 移到备份目录再启动；正式实例 force-kill 后也一样先移走 `JoplinProfile\lock`。`--alt-instance-id` 和不同 profile 不能完全隔离 stale lock 造成的 IPC 误发，独立程序副本 + 独立 userdata 更稳。
- **重启和改设置的纪律**：Joplin 开启了托盘图标时 `CloseMainWindow` 只是隐藏窗口，不退出；后台注入 Ctrl+Q 也不稳定。本次在确认同步空闲、无活动编辑后，按「备份 → 停 Joplin → 移锁/编辑 → 临时计划任务运行启动 VBS → 校验 API 200、插件启动、日志」完成两次重启（安装 IME 补丁、关闭自动更新）。`settings.json` 只在 Joplin 停止时改：用脚本读 JSON、只改目标键、按 tab 缩进写回，不在工具输出里回显整份文件（**读整份 settings 会暴露 API token，本次已发生过一次，后续只读白名单字段**）。自动更新要同时设 `autoUpdateEnabled=false` 和 `featureFlag.autoUpdaterServiceEnabled=false`：后者对应的新版自动更新服务不看前者；关闭后菜单里手动“检查更新…”仍可用。备份：`work/local-mods/backup/settings-before-disable-auto-update-20261221-205734.json`。
- **本地魔改要登记 + 自检**：app.asar 补丁升级即丢，profile 层的 `userstyle.css` 和插件一般在但可能被插件更新/清 cache 覆盖。登记表 `work/local-mods/registry.json`，运行 `node work/local-mods/check-local-mods.mjs`（或双击根目录 `检查本地魔改.cmd`）即可逐项检测 app.asar 标记、profile 文件、设置项；缺失时退出码 1 并打印重做方式，`--json` 机器可读，`--asar`/`--profile` 可对旧包做负面测试。app.asar 检测用**独特标记串**而不是整包 hash（当前：IME `__joplinImeSession`/`joplinOnCompositionStart`/`p.item.updated_time!==q.item.updated_time`；搜索范围 `joplin.searchScope` + CSS `/* joplin-search-scope v1 */`；Note list 动态 `DYp?DYp[Math.min(p,e.notes.length)]`；翻译 `zh_CN={percentDone:100,pluralForms:` 需在两个 bundle 各出现；末尾图片光标 `joplinEnsureTrailingParagraph`/`joplinNormalizeHiddenEnd`/`joplinCorrectArrow`/`joplinIsEmptyBlock`/`joplinEmptyBlockForSelection`/`joplinBlockTag`/`joplinOnImageLoad`/`joplinSelectionTailTextEmpty`/`joplinRefreshOldLine`/`data-joplin-trailing-sentinel`）。profile 的 Note list 插件检查看 cache（刚清 cache 要先启动 Joplin 再跑）。当时 12/12 通过（2026-12-22 10:45 复核，当时 asar sha256 `c0a81d10…`；后续新增 `empty-list-items` / `journal-zh` 与普通列表 CSS 后为 14/14、asar `bdc12225…`，详见 7.9；2026-12-22 14:14 editor 第 6 版后为 14/14、asar `a4dc5a33…`；2026-12-22 20:25 editor 第 7 版后为 16/16、asar `d7a696bd…`；2026-12-23 22:48 editor 第 8 版 + `duplicate-open-copy` 后为 23/23、asar `87d78c08…`；2026-12-23 22:53 加 `duplicate-without-images` 后为 24/24、asar `87d19494…`；2026-12-23 23:21 修复顶栏遮挡后为 26/26、asar `27d05b4f…`）；升级后按 `本地魔改事项.md` 的顺序重做，再更新 registry 的 `testedVersion` / `knownGoodAsarSha256`。新增魔改时：补丁留独特标记串 → registry 追加 mod（layer + contains/notContains/exists/key + doc/reapply）→ 跑自检。
- **清理**：含个人桌面的测试截图已送回收站；测试实例全部停止，9336 端口释放；没修改正式 DB。文档已同步到 `本地魔改事项.md`、`运维手册.md`、`AGENTS.md`、`README.md`、`TODO.md`。

### 7.9 Journal 汉化、空列表项序列化与普通列表缩进（2026-12-22）

- **先核对“实际装的是什么”，再怀疑功能坏了**：汉化版 Journal 2.7.0 早已在 `joplin-plugins/journal-localized/`（`build.py` 生成 `com.leenzhu.journal-2.7.0-zh.jpl`），但正式 profile 的 `plugins/com.leenzhu.journal.jpl` 还是上游英文（sha256 `39b14e3c…`），“没有汉化”只是没安装。复制汉化包并重启后，日志出现 `PluginService: Extracting plugin: com.leenzhu.journal`，缓存里的命令标签变成 `打开今日日记`，不再含 `Open Today's Note`。**hover hint 来自插件 `commands.register` 的 label，不是 Joplin 另存的一份工具栏文案**；检查 cache 内容或 manifest 比看界面更直接。Joplin 按 `.jpl` 的 size + mtime 判断是否重新解压（`loadExtractionStates`），所以替换 `.jpl` 后不必手工清 cache；若版本/大小相同只是内容被改，才需要移走 `cache/<id>` 再启动。
- **“日记丢格式”要沿着保存链路定位，不要先怪模板/插件/同步**：TinyMCE 的 `getContent()` 里 `<ul><li></li></ul>` 仍然存在；DB 里变 Markdown 时空列表项消失，根因是 `@joplin/turndown` 的 `Rules.forNode` 先把所有 `isBlank` 节点交给 `blankRule`，而空 `<li>` 没有文本、没有 void 元素、没有 `meaningfulWhenBlank` 后代，连包含它的 `<ul>` 一起当空白节点丢掉。markdown-it 把 `- ` 渲染成 `<li></li>`（实测），所以模板里的空 `- ` 在 Markdown 模式一直正常，只有经过富文本编辑保存才丢。**这不是 Journal 插件、模板、同步的问题，也不是 Markdown 本身的限制。**
- **在归属模块修复，不要用模板 `&nbsp;` 绕过**：给 Turndown 的 `meaningfulWhenBlankElements` 数组增加 `'LI'`（正式包 `main-html.bundle.js` 的 `bkr` 数组加 `"LI"`），空 `<li>` 会走 `listItem` 规则输出 `- `，`<ul>` 也因 `hasMeaningfulWhenBlank` 不再被整体丢弃。隔离测试覆盖：空 `<li>`、`<li><br></li>`、连续多项、混合项、嵌套项、空 checklist、纯文本；两轮“富文本修改→保存”后空项都保留。改成模板写 `&nbsp;` 或 `- [ ]` 会改变用户可见格式，属于绕过根因。
- **数据修复只动确认受损的笔记**：审计 `日记/2026年` 357 篇，只有 3 篇（`2026.12.20`、`2026.12.21`、`2026.12.22`）带 Rich Text 序列化痕迹（`<span style="font-weight: bold;">`、`* * *`、`☐`）且缺空列表项；只给这 3 篇补回 5 个空 `- `（表格后的独立项、`今日不足`、`今日思考`、`知乎概要`、`开销`），保留 12.20 原有的 `&nbsp;`。**用户截图有先后顺序，DB 才是当前事实**：截图里 12.22 仍有空点，但查库时已经丢失，不能凭截图判断是否要改。修复前备份 DB/settings/asar/插件，脚本先对备份 dry-run 核对长度，停 Joplin 执行，重启后确认同步日志出现三篇 `updateRemote`。
- **富文本保存链路会留下可识别的格式痕迹**：TinyMCE `getContent()` → `HtmlToMd`（`@joplin/lib/HtmlToMd`）→ resource 链接处理；会被写成 `* * *`、`<span style="font-weight: bold;">`、`☐`、`&nbsp;` 等 HTML 风格 Markdown。看到这些痕迹说明笔记被富文本编辑过；纯 Markdown 编辑器不会经过 HTML→MD，也不会丢空 `- `。这条痕迹也是区分“旧模板原样”与“富文本序列化后”的关键。
- **列表缩进不要只修 checklist**：v8 只把 `ul.joplin-checklist` 的 `margin-left` 归零，普通 `ul/ol` 仍同时受 Joplin 默认 `margin-left:1.7em` 和主题 `padding-left:1.45em` 影响，圆点/编号因此比标题多缩进约 2 个汉字。v11 统一为 `margin-left:0; padding-left:1.3em`，嵌套 `li > ul/ol` 为 `margin-left:2em`；原生 marker 会落在 padding box 左侧，所以这两条就足够让圆点与标题左边线对齐，**不需要 `list-style-position:inside`**（那会让换行不再悬挂对齐）。checklist 的 v8/v10 规则保持不变。验证用 DOM 量距（`getBoundingClientRect` / `getComputedStyle`：标题左 30px、ul 左 30px、一级文字 49.5px、二级文字 99px）+ 截图裁切复查；当前只改富文本编辑器，Markdown 查看器的 `#rendered-md` / `.exported-note` 是另一套样式，需要时再单独处理。
- **隔离测试实例的可复用做法**：复制 `work/editor-bug/test-env/profile`（或用 `work/journal-fix/test-profile`），独立 userdata、`--alt-instance-id`、`--remote-debugging-port=9336`，即可与正式实例并存；注意测试笔记 `deleted_time=0` 且位于可见文件夹。Electron 在受限沙箱里会报 `FATAL mojo platform_channel ... 拒绝访问`，本次在完整访问权限下启动正常（与 7.6/7.8 的独立程序副本思路一致）。用 CDP 直接读 `tinymce.activeEditor.getContent()`、`getBody()`、元素 rect；测试完按命令行确认只剩正式 Joplin 主进程。
- **登记、自检与文档**：新增 app.asar 魔改 `empty-list-items`（标记 `/* joplin-empty-list-v1 */var bkr=...`）和 profile 魔改 `journal-zh`（检查 cache 含中文命令 label、不含 `Open Today's Note`），并把 `soft-card-theme` 自检补上 `.mce-content-body.jop-tinymce li > ul`；当前总自检 26/26（含另一会话的 `duplicate-open-copy` 和 `duplicate-without-images`：创建副本/无图副本后自动打开副本；以及 `topbar-layout-reserve`/`topbar-scroll-clip` 顶栏遮挡修复），正式 asar sha256 `27d05b4f…`（含 editor 第 8 版、Note list 固定高度/缩略图刷新、checklist 复制/粘贴、`duplicate-open-copy`、`duplicate-without-images` 与 `topbar-layout-reserve`；空列表项补丁仍在包内）。细节文档放在 `work/journal-fix/README.md`、`modern-card-ui-2026-12-21/desktop/README.md` 的 v11 节。Joplin 升级会覆盖 app.asar 补丁，升级后先跑自检再按 `本地魔改事项.md` 重做；插件更新/清 cache 后要重新确认汉化缓存。
- **别把“修好”当“全修好”**：空列表项修复只覆盖桌面渲染进程，Android 自定义 APK 的 `index.android.bundle` 未重编；普通列表缩进只覆盖富文本编辑器，Markdown 查看器/导出仍是其原有样式。报告完成时明确这些边界，比让用户下次自己踩到更好。

## 8. 操作纪律

- 先备份，再改；先小样本，再全量；先验证，再报告完成。
- 界面问题按用户的完整操作链验收（输入→粘贴→上下键→切换笔记/重载），并用截图/帧差验证光标这类瞬态状态；布局正确、DOM 存在都不等于用户能用。
- 任何“删除”都按全局规则走回收站；不绕过规则用脚本删。
- 用户偏好中文、具体可验证的结果；界面问题要按实际像素/行为验证。本项目的数次日期对齐、空行、竖图行数问题都是通过“截图 → 量 DOM → 改一个参数 → 再看图”解决的。
- 把运行环境和文档工作区分开：这次把 5.4 GB 工作文件集中到 `joplin-migration`，但 Joplin/代理/watcher 仍在 `D:\Program\Joplin`。以后不要为了让工作区“自包含”而搬动在线运行文件。
- 旧报告里的数字是历史，不要当当前值。用户会继续编辑笔记；报告前先查 DB/API。

## 9. 如果重来一次

1. 更早把 `TEMP`/OCR 临时文件迁到 D 盘，避免 C 盘陷入危机。
2. 导入和图片压缩期间尽量一次规划好所有设置和插件，减少 Joplin 重启次数；这次多次重启导致同步反复暂停。
3. 更早把 Note list Preview 的缩略图问题定位为 `joplin.imaging` 返回 0×0，而不是插件版本问题；做个最小探测（`getSize`）比反复换设置快。
4. 对用户要求“第 X 行”的布局，先量清每一层高度和 margin，再动 `itemSizeHeight`；不要只改一个变量。
5. 把“任务完成”和“仍在运行的后台状态”分开报告：迁移完成、同步上传未完成、watcher 运行中，这三件事要一直区分。
6. 做 Joplin UI 插件前先确认原生能力与**当前运行版本**，并准备隔离 profile（最好放 Anode seat）+ CDP 验证流程；这样可以在不重启正式同步实例的前提下完成测试，也能避免任务中途升级导致的旧 asar 误判。

## 10. 核对“图片是否已存入笔记”与清理（2026-12-20 游戏记录）

- **不要用 `note_resources` 判断资源有没有被引用**：迁移库里 47,070 条 `note_resources` 有 30,492 条的 `note_id` 找不到对应笔记；只看这个表会漏掉 18,482 个正文实际引用的图片资源。可靠办法是扫描 `notes.body` 里的 `:/<32hex>` 链接。本次 35,594 个图片资源中：35,025 个被活跃笔记正文引用、19 个只在回收站笔记里、550 个没有任何正文引用。
- **“资源存在”不等于“已存入笔记”**：有 17 张源图的 WebP 资源与源 PNG 逐像素一致，但没有任何笔记（包括回收站笔记）引用，属于孤儿资源；不能算已保存。这类资源可能在 `note_resources` 里只有 `note_id=''` 的行。运行中的 Joplin 不要直接删资源；用户最终选择把对应的 17 张源 PNG 从 `游戏记录` 移到 `D:\Picutres\`，Joplin 资源库里的 WebP 未动。
- **压缩后不能直接比字节/hash**：PNG 被无损 WebP 替代时，解码后的像素应完全一致；高质量 JPEG 会被重编码为 WebP q85（历史 Tuya/有道压缩副本的资源名还会带 `-tuya`，字节/像素都可能不同）。可靠的分级是：PNG 逐像素比对；JPEG 复现压缩策略（质量估计、至少节省 5%、`exif_transpose` 与 ICC 一致）后比较压缩产物字节；最后用 512px/梯度/全分辨率差异排除“相邻一帧”的假阳性。
- **相似帧是最大陷阱**：游戏截屏常在 1 秒内连拍多张，32×32/64×64 特征相关系数 0.98–0.999 的候选很多。本次 1,952 个“强匹配”最后有 42 个并非同一张（41 个 PNG 解码后像素不同，1 个只差标注），必须做像素级或压缩产物级确认，不能只靠缩略图。
- **省 token 的核对法**：在本地算指纹和矩阵，不把图片逐张喂给模型；先按尺寸、MIME、文件大小过滤，再用题名/笔记上下文核对少量边界项。本次剩余 21,200 个资源经尺寸过滤只剩 841 个候选。Windows 沙箱下 `ProcessPoolExecutor` 可能因命名管道被拒，独立进程分片同样能并行。
- **回收要留证据**：先导出待处理清单和总大小（本次 1,893 张 / 3.72 GB），确认回收站容量，再用 `[Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile(path,'OnlyErrorDialogs','SendToRecycleBin')` 逐张移入，执行后核对“已存残留 0、未存 474 张全在”。不要清空回收站；清单、日志和报告留在 `work/game-image-audit/`。
- 本次结果（2026-12-20）：源 2,367 张图片；确认在活跃笔记中 1,893 张；孤儿资源 17 张；未找到同图 457 张（其中 42 张笔记里只有相邻帧/带标注版本）。报告在 `work/game-image-audit/报告.md`，逐张结果 `audit-all.csv`，清单 `缺失清单.txt`。

## 11. Note list 缩略图“时有时无”与滚动条错位（2026-12-22）

- Node 24/Electron 42 的 `fs.readdirSync(..., {recursive:true, withFileTypes:true})` 返回的 Dirent 不再有 `.path`（改用 `.parentPath`）。插件的 `loadThumbnailCache` 用 `path.join(e.path, e.name)` 会抛异常；它又在 `onStart` 中没有被 await，异常被吞掉，启动后内存缓存 0 条：旧缩略图全部当作不存在、反复重新生成。修复用 `e.parentPath || e.path` 并在 `onStart` 里 await。验证：重启后 14:21 以后 904 个旧缩略图的 `.cache` 访问数为 0；修复后同一目录 193 张缓存首图首屏即显示。
- 异步生成后必须通知列表重绘：插件运行在独立的 `plugin_index.html` 窗口，不能直接操作主窗口 DOM；在 app.asar 中注册运行时命令 `notelistPreviewRefreshThumbnails`，主窗口 NoteList 派发 `joplin-notelistpreview-refresh`，`useRenderedNote` 监听并把 tick 加入 `viewHash` 与 effect deps。只读缓存 + 后台队列不再依赖“滚动/切目录后才偶尔刷新”。
- 动态高度列表“拖到底显示 6.30 再弹回中间”来自高度表错误：未测量条目按 `itemSizeHeight=106` 估算，主题下真实卡片高 133.23；且异步 HTML 还没写入时 ResizeObserver 会量到约 6px 的空项，总高度瞬间缩小触发 scrollTop 钳制。改成固定 `itemSizeHeight=134`（结合 CSS：缩略图固定 70×4.4em 盒、正文 min-height 4.5em、占位块同尺寸），并把 app.asar 中 `Dy=!1` 关闭动态高度后，357 篇日记 `scrollHeight=47850=357×134+12`，拖到底固定显示 `2026.1.1` 且不回退。
- 大量 12MP WebP 用 `data:` URL + `Image.decode()` 在插件窗口会间歇报 `The source image cannot be decoded.`（同一文件 PIL/Chrome 均可解码）；改用 `createImageBitmap(new Blob([bytes]))` + 显式 `close()`，失败按 3s/6s/12s… 退避（当时最多 3 次后跳过；该永久跳过已于 2026-12-23 移除，改为持续重试，见第 15 节），实测原先失败的 `ef6cc466…` 约 0.75s 生成并刷新显示。
- 验证方法：独立 profile + 纯 ASCII 程序目录副本 + CDP 端口 9337；正式实例用 `WScript.Shell.AppActivate('Joplin云笔记')` + `SendKeys('^q')` 优雅退出（先确认同步已结束）。详细记录见 `work/notelist-dynamic-README.md` 第 9 节。

## 12. Android 手机长列表：固定行高、缩略图缓存与测量纪律（2026-12-22）

- **问题域相同，实现不能直接照搬桌面**：PC 的 Note list Preview 是 DOM + 插件模板，靠 `ResizeObserver`/`scrollHeight` 处理动态高度；Android 是 React Native `FlatList` + 原生 `Image`。这次没有把 PC 的滚动测量补丁搬过来，而是重新落地 Android 侧四个不变量：行高、头部偏移、缩略图占位、缓存生成后的刷新。以后遇到“列表跳动”的问题，先找该平台真正的不变量，再决定修哪一层。
- **先固定“列表项高度”，再决定内部哪里需要固定**：列表项 168dp（卡片 158dp + 10dp 间距），`getItemLayout` 返回同一高度；卡片 3 行摘要槽、日期和 84dp 缩略图盒固定。但标题是同步数据，最终不再强制占两行；先前为了“每一块都固定”给标题设固定高度、给日期和缩略图各加一层包装 View，结果是单行标题多出一条空白、每行多两个节点。**固定行高是为了加载摘要/图片时不改变列表高度，不是让卡片内部每一块都为固定而固定。**
- **`ListHeaderComponent` 的高度必须实测并计入 `getItemLayout`**：文件夹卡片在列表头部，`getItemLayout` 的 offset 用“实测头部高度 + 索引 × 168dp”，头部通过 `onLayout` 更新；列表 content 顶部不再单独加 padding，而是统一放进一个始终渲染的 header View（内部 8dp）。没有子文件夹时，offset 也必须和 8dp 顶部间距一致。不要用手估；让头部自己报告高度，再用 UI 行距验证。
- **缩略图要分两层缓存**：内存里的 Preview 数据（摘要 + 缩略图 URI + pending）和磁盘上的缩略图文件是两回事。文件缓存放应用 cache，文件名带 `resourceId-updatedTime`，这样资源更新后旧文件不会继续命中；Preview 缓存负责文案/加载状态，生成完成后要让它失效并通知当前仍挂载的订阅者重新读取。跳过 >8MB、加密、SVG、尚未下载的图片，失败回退原图；这是避免 OOM 和长时间无响应，不是“漏了缩略图”。
- **队列必须知道哪些行还在等**：缩略图串行生成并去重，避免多行同时跑图片解码；但只检查“还有没有 pending 缓存”不够。如果任务排到队时对应行已经滚出并卸载，应跳过生成并**同时删除该 key 的 pending Preview 缓存**；否则用户以后再滚回来时，loading 状态会一直被当成 pending，不再重新入队，卡片永远停在占位块。生成完成时清缓存并通知订阅者；同一资源在会话内缓存“文件已存在”的结果，避免每一行都做一次 `fs.exists`。
- **合成数据能验证布局，不能证明真实大库的帧率**：本轮用 2000 条 + 3 个子文件夹 + 18 个图片资源（16 个生成成功，2 个超过 8MB 按设计跳过）验证了 168dp 行距（440dpi 下起点间距 462px）、冷缓存占位→生成、末尾稳定和头部滚动。18 个图片被反复引用，旧版 Fresco 也会把这些重复小图留在缓存里，所以最终 JS 测试构建的 2 次配对 A/B 中旧版/新版 jank 都在 0.38–0.58% 左右，50 分位约 19–26ms vs 21–22ms，**帧时间没有可重复提升**；倒是 PSS 从 243.6–244.8MB 降到 219.5–220.9MB。要从缩略图缓存得到帧率结论，必须用真实大库或至少大量唯一大图，不能拿合成库代替。
- **单次 `gfxinfo` 不能当性能结论**：模拟器软件 GPU 加上宿主负载，同一套滑动操作在不同时间能出现约 0.4% 到 4–5% 的 jank 波动。性能改动必须用同一数据、同一手势、同一测量方式做配对 A/B（启动后等待稳定、`dumpsys gfxinfo reset`、每次用相同次数和时长的上滑），并且分别报告 50/90/95/99 分位、jank 和 PSS；不要只挑一次“好看”的矩阵。`Janky frames (legacy)` 是另一套口径，别看混。也正因为没有可重复收益，`windowSize` 等缩小窗口的调参最终撤回默认值，没有把内存数字当作帧率收益。
- **UI 自动化要先防误触、再防误读**：快速上滑时把起点放在卡片右边距（本次 x=1065，卡片右边 x=1044）可以避免某次手势被当成点击、意外打开笔记。`uiautomator dump` 会包含侧栏等离屏节点，同名文件夹/笔记可能重复出现；判断行高时要用可点击节点、可见 bounds，并用相邻行起点差（462px）而不是单张标题的绝对 y。冷缓存验证用“移走/清空缩略图 cache → 截图占位 → 等待生成 → 截图”的前后对照，不靠猜加载时间；用 `mv` 而不是直接删除，也符合不留不可恢复文件的操作纪律。
- **共享 AVD 是可变状态，别看页面标题就当自己的测试数据**：本次测试中途，AVD 的当前配置档案变成了另一个 PC 导入测试档案，一次 2000 条到底验证实际显示了另一个库；发现后没有把它算作本轮结果。做最终验证前先查当前 `databases/joplin-*.sqlite`/profile、必要时先启动一个隔离 AVD；如果界面标题/笔记不对，立即停止并重新建基线。最终交付文档也按实际证据把“开发构建上的到底测试”和“最终签名包的冷缓存/标签/行距检查”分开写。
- **打包脚本成功不等于类型检查通过，最终资源改名也别偷懒**：`build-apk.ps1` 的打包步骤可以在 `tsc` 失败（本次出现过 TS6133 未使用 import）时仍产出 APK；交付前必须单独跑 `tsc` 和 ESLint。最终 `app_name` 还要用 apktool 资源重打包，重签名后 APK hash 会变化；要重验显示名、冷缓存和 SHA256SUMS，并重新生成 `source-patch-v2.diff`（最终 20 个文件，`git apply --check` 通过，新增文件模式数量正确）。生成补丁时不要只看“命令退出 0”，要看 diff 文件数和 new-file 标记，避免上游文件集不完整时把修改文件误判为新增。
- **结论按证据分层**：可以确认的是行高稳定、缩略图占位与生成后刷新、缓存文件复用、内存下降；不能确认的是帧时间提升、实体手机表现、35,000+ 唯一图片规模、大字号/横屏和原生滚动条拖动比例。最终实现和无障碍/样式的边界见 `modern-card-ui-android-2026-12-22/README.md` 第 5 节和“验证”；PC 同题背景见 `work/notelist-dynamic-README.md` 第 9 节。

## 13. Android 列表继续收紧：一屏 5 条与侧栏留白（2026-12-22 晚—23 日）

- **“一屏 5 条”先换算成 dp 预算，再改样式**：1080×2340@440dpi、状态栏/挖孔安全区 136px 的模拟器上，列表可视区约为 y=286–2208px，即 699dp；v2 的列表项 168dp 只能放 4 条多，要稳定放 5 条，列表项必须压到约 130dp 以下。v3 最终定为卡片 112dp、行距 6dp、列表项 118dp：`16(上下内边距) + 20(1 行标题) + 2 + 51(3 行摘要×17) + 3 + 18(日期胶囊) + 2(边框) + 6(底部间距)`。**先算目标高度，再决定每一块留多少；不要只把 padding 改小一点碰运气。**
- **“底部多了空行”是固定高度预算里被浪费的槽，不是渲染器漏了**：v2 的卡片高 158dp，但标题强制占 2 行槽（42dp）、上下内边距 24dp、日期/缩略图又有额外 margin，单行标题和 2 行摘要的笔记就会在卡片内部留下明显空白。把标题槽改成 1 行（20dp）、摘要行高 19→17、日期 21→18、内边距 24→16、缩略图 84→64 后，常见 3 行摘要正好填满。**还要接受一个边界**：固定高度下，没有摘要或摘要不足 3 行的笔记（测试数据里的纯标题待办 0001）仍会有空白；这是保留 `getItemLayout`/滚动条稳定的代价，不是未完成的 bug。若要彻底消失，只能改成动态高度并重新验证滚动条。
- **“显示几条”要区分有没有子文件夹头**：同一份 2000 条测试数据，All notes（无头）v3 显示 5 条完整 + 第 6 条部分；带 3 个子文件夹卡片的目录页 v3 是 4 条完整 + 第 5 条部分，v2 同页是 2 条完整 + 第 3 条部分。验收时两种页面都要数，且只数完整可见卡片；别拿有头页面去证明“一屏 5 条”。
- **“看起来空”必须落到具体节点和具体 style**：用户圈出的侧栏顶部 20dp 来自 `menu.paddingTop: 4` + ScrollView 顶部 spacer `bottom_top_hack` 的 `theme.marginTop`（16dp）；底部 16dp 来自 `renderBottomPanel` 的 `paddingBottom: theme.marginBottom`。两处互不相干，只改一个另一个仍在。v4 各改成 4dp 后，`uiautomator` 实测“All notes”文字顶边 211→167px、底部折叠按钮下沿 2163→2196px（内容底 2208px），与计算一致。**先按元素查 bounds/来源，再动手；不要用“感觉像多了 10dp”去报值。**
- **模拟器截图不能只看图片预览尺寸**：预览图 413×944、872×1890 都经过缩放，直接按预览像素算 dp 会把行距算错。要用原始 1080×2340 截图的像素除以 density（2.75），或直接读 `uiautomator` 的节点 bounds；本次模拟器的状态栏/挖孔安全区是 136px≈49dp，不是默认假设的 24dp，顶部留白的计算必须把这 136px 单独算进去，否则会把系统状态栏误当成侧栏空白。
- **紧凑和触控目标要明确取舍**：侧栏行高 42→34dp、图标 22→18sp、文字 16→14sp，低于 Android 常规 48dp 触控目标；这是按“像 PC 一样紧凑”的要求做的取舍，已写进交付 README。侧栏底部默认收起为 30dp 折叠条，展开状态只在当前应用会话内保留；同步报告在收起时仍显示，不牺牲同步反馈；同步中的“取消”按钮需要先展开，这一点也在文档里明确。
- **同义入口只留一处**：用户的“切换配置档案”按钮只在 `profileConfig.profiles.length > 1` 时出现；他手机上出现是因为“从官方版导入配置档案”创建了第二个档案。该功能本来就在 **配置 → 工具 → 管理配置档案**，侧栏按钮属于重复入口，v3 直接移除。以后看到“这个按钮是干嘛的”，先找是否已有设置入口，再决定收进设置还是保留在主导航。
- **版本化交付比改旧包更安全**：v3 和 v4 各自独立目录；v4 用 v3 APK 作基包，只替换 `assets/index.android.bundle`，保留已改好的 `app_name` 资源，并复用同一签名。这样用户已下载的 v3 不会被覆盖、v3/v4 都能作回退包；每版都有 `SHA256SUMS.txt`、累计 `source-patch-vN.diff` 和 README。
- **累计补丁要按“当前源码树 vs 上游”重算，不要机械叠加旧补丁**：生成 v3/v4 累计 diff 时发现，当前源码树里还有 v2 补丁未包含的此前本地改动（`Note.ts` 的共享/发布逻辑、`ConfigScreen.tsx` 去掉“Open Sync Wizard”入口）；它们从 v2 构建时就已存在。v2 补丁能对上游 `git apply --check` 通过，只说明补丁自身可应用，不代表它就是源码树的全部改动。交付文档要写明累计补丁包含这些既有改动，避免把“源码现状”说成“本轮改动”。
- **本轮没验证什么也要写下来**：v3/v4 出包时都只在 Android 14 模拟器（1080×2340，440dpi）验证，当时未装实体手机；未测系统大字号/无障碍缩放、横屏/平板、深色主题 v4 截图，也没有重跑 v2 的 A/B 帧时间、内存和滚到底测试。v4 只改侧栏顶部/底部两个数值，不能把 v3 的卡片密度结论直接扩写成“所有设备都能一屏 5 条”。2026-12-23 07:57 v4 已在 HUAWEI HBN-AL00 上覆盖升级（安装/数据/同步见第 14 节），但实体机仍未复测精确留白像素。细节与截图见 `modern-card-ui-android-2026-12-22-v3/README.md`、`modern-card-ui-android-2026-12-22-v4/README.md`。

## 14. PC → Android 直拷与 ADB 实机经验（2026-12-22/23）

- **ADB 看不到手机，先查 Windows 的 ADB 接口 GUID，而不是先换线或重装手机助手**：这台 Huawei 在设备管理器里显示 ADB Interface 状态正常，但 `adb devices -l` 只有模拟器。根因是 WinUSB ADB 接口的 `Device Parameters` 下没有注册 Google ADB 设备接口 GUID `{f72fe0d4-cbcb-407d-8814-9ed673d0dd6b}`，adb 枚举时静默跳过。`fix_adb_interface_guid.ps1` 把 GUID 追加到 `DeviceInterfaceGUIDs` 并 `pnputil /restart-device` 后，手机才出现（先 `unauthorized`，在手机上点“允许 USB 调试”后才变成 `device`）。脚本支持 `-CheckOnly`、改动可逆；不要为了这个现象重装华为手机助手。
- **多设备连接时，每条 adb 命令都显式 `-s <serial>`**：模拟器 `emulator-5554` 和真机同时在线时，`adb devices -l` 会列出多行；脚本用错设备可能把数据写进模拟器或装到错误目标。序列号以当次 `adb devices -l` 为准，文档用 `<serial>` 占位。真机还有 `unauthorized` / `device` / `offline` / 完全不列出几种状态；未列出先查驱动、线材和授权，`unauthorized` 就让用户在手机上点允许。
- **二进制数据不要走 `adb shell` 的 stdin 或文本通道**：Windows 上 `adb shell` 的 stdin 是文本模式，二进制里的 `0x1A` 会截断（本次实测 1 MiB 数据只写入 26 字节）。读二进制用 `adb exec-out`，传文件用 `adb push`；不要用 `adb shell cat` 处理大二进制。修改应用私有库时，先 `am force-stop`，用 `adb exec-out run-as <pkg> cat <db>` 拉出（核对字节数和 sha256），改完 `adb push` 到 `/data/local/tmp` 再 `run-as cp/mv`，最后再校验 sha256 并启动应用。
- **Huawei Android 12 的 toybox 没有 `nc` 和 `sqlite3`**：本次手机 `nc` / `sqlite3` 都不存在（`which` 失败，exit 127），所以不能依赖 `adb forward + nc` 的直连通道，也不能在手机上用 sqlite3 CLI 改库。迁移脚本的 `stage` 降级路径（`adb push` 到 `/data/local/tmp` → `run-as tar/cp`）是实际跑通的路径；数据库则拉回 PC 用 Python `sqlite3` 修改再推回。以后接新机型，先用 `run-as <pkg> sh -c 'which nc; which sqlite3'` 验证工具是否存在，别假设 mini Linux 工具齐全。
- **`run-as` 只对 debuggable 包有效，而且助手必须同签名**：同签名的 debuggable 助手 APK 才能 `run-as net.cozic.joplin`；正常 APK 下会直接报 `package not debuggable`。升级/换助手用 `adb install -r`，同签名可保留数据；官方版签名不同，不能覆盖。助手要基于目标正常 APK 重建；本次助手是 v2，而手机已升级到 v4，若以后还要改 v4 的私有库，应先从 v4 正常包重建助手，不要把 v2 助手直接装回 v4 手机（会退回旧界面）。迁移完恢复正常 APK 后，`run-as` 不可用是预期行为，不要当成问题。
- **华为的安装确认是多段的，最后还可能要求锁屏密码**：升级到 v4 时，`adb install -r` 先后出现“风险提示 / 继续安装”、华为应用市场的“安全提示 / 已了解 / 继续安装”，最后停在“请输入锁屏密码继续安装”。这一步只能由用户本人在手机上输入锁屏密码，不能用自动化、不能索要或代填；`adb install` 会一直阻塞等待，看到 `Success` 才算成功。之前安装助手/正常 v2 时不一定出现最后一步，所以这不能当固定流程；屏幕未解锁或弹出密码时，停下让用户处理。用 `uiautomator dump` 读元素文本和 bounds 来定位“继续安装”，不要写死坐标（屏幕像素会变，华为界面也会变）。本轮用户完成锁屏确认后，安装返回 `Success`。
- **同版本号不等于同一个 APK，验收看哈希**：v2/v3/v4 都是 `versionName=3.7.15`（v4 的 versionCode 是 2097824），只看 `dumpsys package` 的版本号分不出升级是否成功。用 `pm path net.cozic.joplin` 取安装后的 base.apk，和本地 APK 的 SHA-256 比；本轮 v4 安装后 base.apk hash = `E2120DD4…`，与 `joplin-3.7.15-softcard-v4.apk` 一致，`lastUpdateTime` 为 2026-12-23 07:57:14。还应看 `dumpsys package | grep DEBUGGABLE` 为空、`run-as` 报 not debuggable；启动后 UI 里原有笔记仍在，logcat 继续出现同步 `updateLocal` 和缩略图处理日志，说明数据/同步都保留。
- **手机端同步设置里有三个容易漏的项**：默认 `sync.resourceDownloadMode=auto` 只在打开笔记时下载附件，要“所有图片都在手机本地”必须设 `always`；`net.ignoreTlsErrors` 要跟随 PC 的自签名 HTTPS 设置（只复制这一项，不能把 PC 的本地限速代理 `net.proxy*` 带过去）；`encryption.masterPassword` 必须与 PC 一致（手机没有系统密钥链时存在 DB 的 `settings` 中）。本次手机第一次同步就因缺 `net.ignoreTlsErrors` 报 `Network request failed`，补上后才成功；日志中的 `Loaded master keys: 1` 和 `Synchronisation finished` 是比“界面看起来正常”更直接的证据。
- **`adb start-server` 等长驻进程不要塞进会等管道的后台任务**：本次曾把一个“重启 adb server”的命令放到后台任务，它一直保持运行，数小时后被运行时报告失败，但 adb 服务和手机连接实际可用。判断设备状态直接跑 `adb devices -l` 并看输出，不要把后台任务的“运行中/失败”当成 adb 设备是否可用的证据；正常使用时用普通命令启动 server 即可，也不要因为安装确认框等待时间很长就反复重跑 `adb install`。
- **数据和更新的边界**：导出的 39.85GB 是当时的快照；手机同步后补上 PC 后续新增的 27 个资源（35,760 → 35,787），说明直接复制 + 同步能衔接后续修改，但也说明“导出完成后数量会继续变”。这类迁移不要用旧快照数字当最终校验；不要把 `.crypted` 缓存拷进初次导入；不要在助手/正常 APK 切换时卸载；正常 APK 升级用同签名覆盖，数据与同步配置都会保留。本轮 v2→v4 升级后没有重做账号/同步配置，同步照常继续。详细命令和迁移步骤见 `pc-to-phone-2026-12-22/README.md`，日常手机运维见 `运维手册.md` 第 11 节。

## 15. 同步时序、缩略图晚到与同步间隔（2026-12-23）

- **同步不是原子事务：笔记正文先到，图片资源后到**：11:22:10 桌面同步到日记正文并触发卡片重绘；3 个图片资源记录到 11:24:14 才本地建立，文件到 11:26:02–07 才落盘。正文重绘时资源查询为空，旧插件直接返回“没有图片”，之后没有再次触发渲染；手动切换卡片重新调用 `onRenderNote` 才生成缩略图（缓存时间 11:25:13）。修法是在插件里对正文实际引用的图片（Markdown `![](:/id)` 或 `<img src=":/id">`）发现本地资源还查不到时，每 10 秒轮询刷新可见卡片；普通 `:/noteId` 内部笔记链接不能被当成“缺失图片”，否则只有笔记链接的卡片会永久每 10 秒触发列表重绘。用测试 profile 357 篇真实笔记验证正则：有图 350 篇、纯笔记链接 7 篇、误报 0（脚本 `work/notelist-thumb-test/check-imgs.mjs`）。
- **失败重试不能“本次会话永久放弃”**：原逻辑图片文件未落盘时失败 3 次就永久跳过，文件后来下载好也不会再生成；现在改为 3/6/12/24/30 秒退避封顶且卡片可见期间持续重试。`scheduleThumbRefresh` 也改成“更早的截止时间优先”，避免已有长退避定时器压住更短的轮询。排查类似“异步生成后不刷新”的问题，要同时检查：失败状态是否被永久记住、重试由谁触发、定时器是否会被吞掉。
- **缓存版本键用远端时间**：以本地 `updated_time` 为键时，同步下载完成会改写它（本次 11:21:13 → 11:26:07），刚生成的缩略图立刻被判过期；改用 `user_updated_time`（缺失时回退 `updated_time`），失败键仍用本地 `updated_time`（下载完成本地时间变化会自然重置重试计数）。
- **测试必须跨过旧逻辑的失败阈值并确认命中的是首图**：隔离 profile 中把首条可见卡片的 3 张图片文件及缩略图缓存移出（用移动而非删除），启动后看到占位块、日志出现同一资源 4 次以上 `ENOENT`（旧逻辑第 3 次后已永久跳过），再放回 `.webp`；不点击、不切换，约 12 秒后卡片自动变为缩略图。第一次测试误移了并非实际首图的 `f870…`，卡片仍显示第二张图的缓存（插件在首图失败/退避时会继续找下一张图），说明测试前必须按真实资源顺序确认命中的图片，否则验证不成立。
- **改同步间隔的安全路径与语义**：不要在 Joplin 运行中改 `settings.json`。先确认无同步进行（看 `log.txt` 最近的 `Sync: finished`），停 Joplin，备份 `settings.json`，把 `sync.interval` 从 300 改成 60，再通过干净环境启动。Joplin 的定时器是 `setInterval(1000 * sync.interval)`（源码 `setupRecurrentSync`），不是每次同步结束后重新计时；当时（服务器未 gzip 前）同步本身耗时约 40–60 秒，定时器在同步进行中或主进程忙时还可能顺延，所以实际两次启动的间隔会略大于 60 秒，不能期待整分钟墙钟对齐（实测 13:37:14 本轮结束，13:38:18 下一次启动）。2026-12-23 21:15 后 gzip 把 PC 单轮降到 17–18 秒、手机约 35 秒，调度又改为编辑后 15 秒并支持排队，见第 17 节。备份为 `settings-before-sync-interval-60-20261223.json`，验证看日志里的 `Running background sync on timer`/`Sync: starting` 而不是只看设置值。
- **判断“有没有上传”要看日志操作计数，不要沿用旧文档或旧印象**：最后一次远端上传在 11:43:33；此后多轮同步 `Operations completed` 为空、`Total notes/resources` 稳定在 11,992 / 35,841、`SyncThrottle/status.json` 的 `active=0`。我曾依据过期文档说“还有大批量上传、上传仍在进行”，被用户当场纠正。操作完成后要立即更新 `AGENTS.md`、`README.md`、`运维手册.md`、`TODO.md` 的当前状态和计数，历史报告只保留明确标注的历史基线；也要全文搜索并清掉被新行为推翻的旧描述（这次清理了 `上传未完成`、`sync.interval=300`、`最多 3 次后跳过` 等）。
- **后台会话的启动/退出坑**：从 DSH shell 调 `wscript` 启动 Joplin 会继承 `ELECTRON_RUN_AS_NODE=1` 而静默失败（没有日志）；用临时 Windows 计划任务以干净环境启动有效（2026-12-23 的 `DSH-JoplinRestart-Temp` 用完即删）。后台会话里 `WScript.Shell.AppActivate` + `SendKeys('^q')` 不一定退出成功（第一次成功、后来两次失败），确认没有同步在跑且接受兜底时再 `Stop-Process`；强停后第一次启动可能触发 `onSecondInstance` 立即退出，等几秒重试。启动后验证 `log.txt` 插件 `onStart` 完成和 `41184/ping` 200。
- **修复插件后要重建 `.jpl`、清理旧 cache 并核对实际加载的哈希**：`work/notelist-thumb/patch-plugin-thumbs.mjs` 输出 dir 改到 `work/notelistpreview-thumbfix-v2`；用 `tar -cf`（不是 zip）打包为 `work/notelistpreview-syncfix.jpl`，替换 profile 的 `.jpl` 时把 `profile/cache/io.github.jackgruber.notelistpreview` 移走备份，重启后对比缓存 `index.js` 的 sha256（`d9ca3d6b…`）和插件 onStart 日志，确认加载的是新代码。详细修复记录见 `work/notelist-dynamic-README.md` 第 10 节。

## 16. 日记增强、跨端 checklist 格式与反向覆盖（2026-12-22/23）

- **预览/编辑器的“清单”不是一种格式，而是两种**：桌面 TinyMCE 存在数据库里的表格清单是原始 HTML `<ul class="joplin-checklist"><li class="checked">`；手机 ProseMirror 只把 Markdown 任务列表渲染器生成的 `ul[data-is-checklist]` + `li.md-checkbox` + `<input type=checkbox>` 识别成 checklist。两者外观相同，但解析/保存规则不同——只修桌面或只修数据，下一次手机保存就会反向覆盖。跨端数据修复一定要同时看**每个端的读取器和写回器**。
- **“显示修好了”不等于“保存修好了”，验证必须落到数据库正文**：这次先修了 ProseMirror 的 parseDOM，模拟器里已经能看到复选框，但保存后正文仍是 `ul.task-list data-is-checklist`，`joplin-checklist` 照样丢。原因是 `postprocessEditorOutput` 对 toplevel 表格做序列化时传入的是 `<table>` 本身，`container.querySelectorAll('table')` 搜不到根节点；改成 `list.closest('table')` 后才通过。真实验收是：在模拟器改勾选 → 等自动保存 → `force-stop` → 拉出 `joplin.sqlite` → 断言正文含 `joplin-checklist`/`checked` 且 `task-list` 为 0，而不是只看截图。
- **编辑器 bundle 的构建链有“编译后 JS”这一层**：改 `packages/editor` 或 `app-mobile` 的 `.ts` 后，只跑 Metro 不够。正确顺序是 `yarn workspace @joplin/editor tsc`、`yarn workspace @joplin/app-mobile tsc`，再运行 `yarn workspace @joplin/app-mobile buildInjectedJs`；gulp 打包的是已编译的 `.js`，注入脚本在 `packages/app-mobile/lib/rnInjectedJs/`。本次曾出现 TS 已改、`rendererBundle.bundle.js` 里却找不到新 CSS，排查后发现就是少了 app-mobile tsc；另外 Metro 仍会把内容脚本原样打进 APK，空跑 `build-apk.ps1` 不会替你重新编译 TS。
- **阅读模式和编辑模式是两条渲染链**：手机编辑模式使用 ProseMirror（修好解析后可勾选、保存保留），阅读模式走 renderer WebView；原始 HTML checklist 在阅读模式用 Font Awesome 字形绘制，而手机 WebView 没带该字体，于是显示成方框/缺字。给手机 renderer 的 pageSetup 追加纯 CSS 复选框（只作用于 `table ul.joplin-checklist`），既避开字体依赖也不影响桌面 TinyMCE。修复跨端显示问题时，分别验证编辑、阅读、保存三条路径，不要把三者当成同一渲染器。
- **被同步覆盖时，优先找 revision + 合并，不要整篇回滚**：12.23 在 20:57 被旧手机覆盖，但 20:43:03 的 revision 保存了完整的正确表格；同时用户在覆盖后又加了 9 张照片。恢复脚本 `restore-1223-mobile-overwrite.py` 只把当前正文里的表格块替换成 revision 里的表格，保留当前照片和段落（12.17–12.22 同样只替换今日成果表，保留手机新增照片/开销）。12.22 还需要从正确表格恢复 7 个 `checked`。先查 `revisions`（第一条 revision 的 `body_diff` 是完整插入，后续是 diff 串），再决定“整篇恢复”还是“按块合并”；`user_updated_time` 保持不动，只改 `updated_time` 触发同步，避免日记列表跳序。
- **读 revision 的 diff 要按 Joplin 的 JSON 格式拼**：`body_diff` 是 `[{diffs:[[tag,text],...]}]`，tag 1=插入、-1=删除、0=保留；重建早期版本时只拼非删除片段。对比时要把 HTML 标签剥掉再比文本，不然会误报“手机新增/删除了内容”；但也必须单独对比表格文本，确认手机没有改清单项本身。
- **恢复数据后必须升级/锁定会覆盖它的客户端**：只恢复 PC 数据不改手机，手机下次保存还会再覆盖（12.17–12.23 连续中招）。本次先把手机从 v14 升到 v15（编辑器解析/回写修复），再用 v16 追加阅读模式 CSS；真机安装时间必须核 `lastUpdateTime`，同版本号 `3.7.15` 不代表同一个 APK（应核对 SHA-256/安装时间）。旧手机版本仍保留旧解析器，回滚 APK 等于恢复旧 bug，文档要写明“不建议回滚到 v14/v15”。
- **模拟器测试可以用 root 直接换测试库，但真机不要**：Android 14 模拟器的 adbd 已是 root，测试时 `force-stop` → `exec-out cat` 拉 `/data/data/.../databases/joplin.sqlite` → Python 插入 `ul.joplin-checklist` 测试笔记 → `push` + `chown/chmod` 推回；测试结束后恢复注入前备份，避免污染共享 AVD。真机没有 `run-as`（正常包）时不能照搬；实体机只做同签名 `adb install -r`。同时连接模拟器/真机，每条 adb 命令都必须 `-s <serial>`。
- **并发构建要有版本/目录边界，2026-12-23 起还必须先拿 Android 锁**：本次 Android 源码树同时被其他会话用来构建 v12–v14，`modern-card-ui-android-2026-12-23-v15/v16` 是追加在最新源码上的独立目录；只靠“打包前先确认没有 Metro”不够——23:39 前后两个会话同时改共享源码、构建并覆盖同一个 `v19` 目录，另一个会话的 v18 还把本会话未完成的菜单改动打进 APK（图标名 `image-not-supported` 在 MDI 字体不存在，菜单显示 `?`）。现在必须先用 `pwsh work/android-lock.ps1 acquire -Purpose "..."` 取得租约（owner 取 `DSH_SESSION_ID`，同会话续租、跨会话互斥），修改源码/tsc/Metro/打包/`adb install` 都在同一次租约内完成，最后 `release`；构建脚本已自动取锁，安装用 `work/android-install-locked.ps1`。锁文件 `work/android-build.lock`，细节见 `work/android-lock-README.md` 与 `AGENTS.md` 第 3 节。不要复用/覆盖另一个会话创建的版本目录；版本取最大编号 +1，完成后 `status` 确认 FREE。
- **日记数据的维护口径**：模板和 301 篇旧日记的今日成果已统一为 `joplin-checklist`；12.23 恢复后当前 3944 篇日记中带 checklist 的 302 篇。12.17–12.23 这 7 篇的“正确表格来源、备份、脚本”分别见 `work/diary-checklists/README.md` 和 `work/mobile-checklist-fix/README.md`；`work/table-resize-fix/` 和 `work/diary-headings/` 记录了表格紧凑 CSS、分割线间距和三个目标标题 H3 化的经过。后续如果再做批量改写，沿用 dry-run、备份、只替换目标块、验证 diff 和保持排序的流程。

## 17. WebDAV 全量清单、服务器压缩与移动端细节（2026-12-23）

- **先分层量时间，再决定优化方向**：此次“同步慢/卡死”最初看起来像搜索索引或手机性能问题；实际按层测下来：WebDAV 远端 56,070 个文件、目录列表 XML 21.26 MB，Caddy 压缩前读取列表要 **49.3 秒**，PC 单轮同步 57–117 秒、手机 79 秒。服务器 Caddy 只给 WebDAV handle 加 `encode zstd gzip` 后，列表 9.1 秒、PC 单轮 17–18 秒、手机约 35 秒。**优化前必须把“服务器生成清单 / 网络传输 / 客户端解析 / 索引更新”分别量出来，否则容易把根因归错层。**
- **WebDAV 是“目录清单全量、内容传输增量”**：WebDAV target 6 每轮都会 `PROPFIND Depth: 1` 列出全部 56,070 条元数据，再由 Joplin 与本地同步时间/ETag 比较；真正下载/上传的只有变化条目。56,070 条里约 35,841 个资源、11,993 篇笔记、338 个文件夹、7,893 个修订，但真正内容只有改动的那几个文件。单设备写入也不能直接改成“只上传不下载”，因为手机仍要读 PC 的改动、PC 也要读手机的改动；没有服务端增量接口就只能完整列目录。这不是“检索算法”问题。
- **同步间隔不是越短越好**：`sync.interval=60` 小于单轮耗时（原本 60–117 秒），定时器一直追着上一轮跑，所以按钮永远在转。先把服务器列表从 49 秒压到 9 秒，才谈间隔和调度；否则调大间隔只会让新日记更慢、调小间隔只会更连续。之后才加入 `编辑停止 15 秒后同步`（编辑/删除触发，PC 原本 15 秒、手机从 1 秒统一为 15 秒），以及“正在同步时排队到当前同步结束后再调度本次增量同步”，不再把编辑期间的同步请求丢掉。
- **手机端同步间隔容易被忽略**：手机导入 PC profile 时带着旧值 `sync.interval=300`，而 Joplin 设置里原本没有“1 分钟”选项；PC 改成 60 秒后手机仍要 5 分钟轮询，这是“五分钟后才出现”的另一半原因。解决不是只改 PC：在移动端新增 `60` 选项，并用一次性迁移把旧的 300 改成 60，同时记 `sync.intervalMigratedTo60`，避免用户以后手动改回 5 分钟又被重置。2026-12-23 21:43 前手机是 300，之后才是 60。
- **“启动后很久才开始同步”要分开验证**：手机启动任务在初始化结束后会直接 `scheduleSync(0)`，不是等周期定时器；实测 v14 启动后很快出现 BasicDelta 报告。启动慢如果发生，先查应用初始化、资源/DB 索引、锁屏/后台限制和是否有上一轮同步未结束，不要直接归因于同步间隔或服务端。后来检查手机时还遇到屏幕锁定时 `adb install` 停在安装成功页、需要用户解锁/确认；安装是否成功不能只看 adb 是否阻塞，要核 `lastUpdateTime` 和安装器界面。
- **搜索索引是被“背锅”的一层**：PC 日志里 39.3 秒、70.3 秒的 `Updated FTS table` 都发生在同步下载/解析 21 MB 列表期间；服务器 gzip 后正常更新为 **31–54 毫秒**，仅重启后首轮出现 7.5 秒。没有改索引算法，也没有重建索引；如果直接重建或删历史修订，既解决不了问题，还会丢掉 12.23 恢复表格时用过的 revision。**先确认慢操作的时间窗口是否与同步重叠，再怀疑 FTS/搜索算法。**
- **Joplin Server 换目标的成本主要是磁盘和时间，不是配置**：它能消除全量清单，但服务器是 Windows Server 2022、当时未装 Docker，C 盘 99.66 GB 只有 18.71 GB 空闲；需要 Linux/WSL2 + Docker + PostgreSQL、额外约 40 GB 空间，并且 PC 首次重新上传约 40 GB≈9–10 小时、手机新档案下载最坏≈18 小时。迁移期间旧 DUFS 还要保留，峰值需要两份数据。2026-12-23 22:10 评估后决定**暂缓迁移、继续 WebDAV 优化**，结论和以后切换的动作顺序写在 `work/sync-opt-2026-12-23/README.md`；`AGENTS.md`、`运维手册.md`、`TODO.md` 都同步记录，避免下次又把“以后可换”当成“现在要换”。
- **服务器改动要最小、可验证、可回滚**：Caddy 配置只改 WebDAV handle 的 `encode`，改前备份、改后 `caddy validate` + reload；reload 会断开现有 WebSocket，必须立刻验证 `/health` 和 DSH Remote Host 的 `online=true`。另外试过把 gzip 改成 level 1，实测 9.4–9.6 秒，比默认略慢，已恢复；不产生收益的“优化”不要留在生产配置里，备份和试验结果记录即可。直接 DUFS 回环约 5.5 秒，也说明服务器/客户端解析仍有边界，不能只看端到端数字就下结论。
- **中文本地化要审计“键清单”和“源码直接字符串”两层**：手机端 `zh_CN` 补了 178 个缺失键、179 个空译文、13 个只在源码 `_()` 出现的键、以及搜索框占位符，最后 1,863 条、缺失/空译文 0；PC 用的是 `main-html.bundle.js` 内嵌 `zh_CN`（1,854/1,854），`locales/zh_CN.json` 是另一份主进程/CLI 表（另补 83 个键）。TinyMCE 的 `Reveal or hide additional toolbar items` 是语言包漏项，不是 Joplin 主表。剩下的 40 个“不含中文”大多是品牌/技术名/格式占位（AI、Base URL、WebDAV URL、%s），要按语义判断，不能把 `Anthropic`、`Markdown` 硬译。验证不能只看 bundle 里有没有译文：2026-12-24 起模拟器系统语言一律设为 `zh-CN`（`AVD JoplinTest` 已设置，启动后用 `pwsh work/android-emulator-zh.ps1 -CheckOnly` 检查），所有界面、菜单、截图和验收都必须在中文环境完成；英文模拟器截图不算验收证据。新增用户可见文案（含 Android 和桌面）要补齐 `zh_CN` 并在中文模拟器实测，不能出现未翻译英文或缺字形占位。
- **搜索框高度要分平台测量**：移动端 `react-native-paper` Searchbar 默认输入区最小高度 56dp，左侧范围按钮只有 38dp；改成自定义 `View + TextInput`（38dp 行、34dp 输入框、上下 padding/margin 0）后与按钮一致。PC 搜索框/左侧按钮实测同为 26px，不需要改。用户说“搜索框太高”时要先确认是 PC 还是手机，不能只凭截图缩放后的像素。
- **图片“最新在前展示”与“按时间插入”是两个语义**：用户喜欢按日记时间顺序写，图片选择器可以继续按最新在前展示，但选中列表必须按 `mtime` 从早到晚排序，选择序号也随之对应最终插入顺序。用 sample2（最早）/sample3/sample1（最新）验证了插入顺序 sample2→sample3→sample1；只改展示排序会继续导致日记导入反向。系统相册回退路径仍按系统返回顺序，不在这层重排。
- **自绘顶栏要预留布局高度，而且“禁止滚动”要用 `overflow: clip`**：2026-12-23 23:10 用户再次截图反馈“顶部菜单栏上移遮住内容”。根因不是窗口错位，而是主界面布局根 `.rli-root` 用 `window.innerHeight` 计算高度（832），而 `.profile-default` 被 CSS 限制为 `100vh - 38px`（794）；插件（folder-children 的 `onResize`）让布局根保持 832，`#react-root` 因此多出 38px 可滚动余量。`overflow: hidden` 挡不住 `focus()`/`scrollIntoView()` 的程序化滚动，一旦根容器滚了 38px，内容整体上移被固定顶栏遮住。修复分两层：`MainScreen.rowHeight()` 改为 `Math.min(this.props.style.height, window.innerHeight - 38)`（再减通知条高度），并把 `#react-root` / `html, body` 改为 `overflow: clip`。验证时必须用**正式 profile 的插件/CSS 快照**（之前只用无插件的测试 profile 没复现）；改顶栏高度要同步改 `rowHeight()`、`#react-root` 的 padding 和 `.profile-default` 的 calc 三处。经验：布局问题要量 `scrollHeight/clientHeight` 和布局根实际高度，不要只看截图猜是窗口还是 CSS。
- **记录状态要跟代码/证据走，不能跟旧文档走**：这次多次出现过期描述（上传未完成、`sync.interval=300`、v4 当前版、同步耗时 40–60 秒），每次结论变化都同步更新 `AGENTS.md`、`运维手册.md`、`TODO.md` 和专题 README；交付时区分“已验证”“仅代码/构建验证”“待用户验证”，不要把“gzip 了”说成“所有同步已秒级”，也不要把“评估后暂缓”写成“已决定永不迁移”。

## 18. 搜索索引确实缺了 2,984 篇（2026-12-24）

- **现象看似“当前笔记本”坏了，根因是全局搜索索引不全**：用户反馈「当前」搜 `2026.12.13` 找不到日记。先确认当前笔记本= `2026年`（`b7c565...`），范围按钮=「当前笔记本」、`joplin.searchScope=folder`，但同一查询走全局 API `/search` 也是 0 条。真正原因是 `notes_normalized` / `notes_fts` 只有 **9,014** 篇，活跃笔记 **11,998** 篇，缺 **2,984** 篇（`2026年` 日记 358 篇只索引了 11 篇）。这些缺失笔记全部创建于 2026-12-20 14:30–14:31 的大批量导入尾巴，且没有 `item_changes` 行；14:29:33 开始的 `SearchEngine: Updating FTS table...` 在 14:51 前没有完成日志，15:00 重启后只补了有变更记录的笔记。搜索范围的 `parent_id` 过滤是在 SearchEngine 结果之后做的，结果本身为空时它无能为力。
- **为什么索引不会自动补**：Joplin 全文索引是 `notes_normalized` + `notes_fts` 的派生缓存，增量路径 `SearchEngine.syncTables_()` 只消费 `item_changes` 里 `id > searchEngine.lastProcessedChangeId` 的记录；`notes_normalized` 上的 FTS 触发器只监听归一化表，不监听 `notes`。全量 `doInitialNoteIndexing_()` 只在 `searchEngine.initialIndexingDone=false` 时执行一次然后置 1。12-20 那次导入的 10,232 篇里，2,984 篇没有 `item_changes` 行，所以启动/同步/编辑的每次增量都跳过它们；索引本身没有“发现缺行”的自检。`Note.save()` 发起 `item_changes` 写入时没有 `await`，大批量导入叠关闭进程时变更记录可能没落盘；日志只能确定“FTS 更新被关闭打断 + 这 2,984 篇没有变更记录”，不能确定是异步队列里哪一步丢的。搜索索引是每台设备本地的，同步也不会重建它。
- **为什么中文能搜到一部分、日期搜不到**：`2026.12.13` 这类 ASCII/数字查询走 FTS；中文关键词（如 `周日`、`干点啥呢`）走非拉丁搜索路径，当时仍能通过 LIKE 命中这些未入 FTS 的笔记。所以表现像“只有日期/英文搜不到”。排查搜索问题时要先看清索引表覆盖，不能只看搜索框或范围按钮。
- **修复不要重打 app.asar**：这次没改代码。停 Joplin → 备份数据库和 settings → 把 DB 设置 `searchEngine.initialIndexingDone` 置 `0` → 重启；Joplin 自己的 `SearchEngine.syncTables()` 会在启动后 10 秒执行 `doInitialNoteIndexing_()`，清空 `notes_normalized` 并全量重建。日志 `Updating FTS table...` → 25.6 秒后结束，`notes_normalized` 与 `notes_fts` 均变为 11,998，缺失 0。之后 `2026.12.13` 在全局 API 返回 1 条；CDP 在正式 profile 上选中 `2026年` 与父笔记本 `[1]日记`、保持「当前笔记本」均能搜到该篇（验证后已恢复原 UI 状态并正常重启，调试端口关闭）。细节和脚本见 `work/search-index-rebuild-20261224/README.md`。
- **以后批量导入/直接 SQL 改正文后必须复查索引**：这次缺失的笔记没有 `item_changes`，说明存在绕过常规变更记录的路径；任何直接写 `notes` 的脚本（批量导入、正文修复）都可能让 `notes_normalized` 缺行或内容陈旧。用 README 里的 SQL 检查 `missing` 是否为 0，否则用 Joplin「修复搜索索引」或同样方式重建。备份文件：`backup-before-search-index-rebuild-20261224.sqlite`、`settings-before-search-index-rebuild-20261224.json`。

## 19. 搜索索引定时自愈补丁（2026-12-24）

- **先确认 Joplin 没有内置兜底**：`SearchEngine` 只在 `searchEngine.initialIndexingDone=false` 时做一次全量扫描，之后完全依赖 `item_changes` 增量，没有周期性完整性检查；因此上次 2,984 篇缺失只能手工重建。要“内置定时扫描/修复”只能自己补一块（或外部计划任务，但那需要停机/改库，不适合日常）。本次选择在 `app.asar` 的 `SearchEngine` 里加本地补丁 `search-index-selfheal`。
- **补丁设计**：`syncTables_()` 末尾做幂等自愈检查；启动后第一次 `syncTables`（约启动后 10 秒）一定跑，之后用内存时间戳节流到**每小时一次**（同步每 76 秒就会触发 `syncTables`，不节流会过于频繁：三条查询在 1.2 万篇上实测约 missing 64ms + drift 130–800ms + orphan 100ms）。另加 1 小时 `setTimeout` 兜底，即使长时间没有同步/编辑也会唤醒 `scheduleSyncTables()`；`destroy()` 清理定时器。检查三项：(1) 活跃可索引但缺 `notes_normalized` 行 → 按 13 字段批量重建；(2) 行存在但 `user_created_time/user_updated_time/is_todo/todo_completed/todo_due/parent_id/lat/long/alt/source_url` 元数据漂移 → 删旧行重建；(3) `notes_normalized` 中不再属于活跃可索引集合的残留行 → 删除（FTS 触发器跟随清理）。修复时才写 `SearchEngine: self-heal repaired N note(s) (missing M, metadata drift D) and removed O stale row(s)`，无修复不写日志；不改 schema、不改 `item_changes`、不改同步/E2EE。
- **测试方式**：正式安装前用 **15 秒短间隔** 测试包（只改 interval，其他同正式包）+ 隔离程序副本和测试 profile（正式 DB 快照、`sync.target=0`、关闭 clipper 和 OCR）。启动前删 5 篇的 `notes_normalized`（含 2026.12.13 日记）、插 1 行孤儿、改 1 篇 `user_updated_time` 制造漂移；启动 10 秒后日志 `self-heal repaired 6 note(s) (missing 5, metadata drift 1) and removed 1 stale row(s)`，测试库恢复 11,998/11,998、缺失 0。再在运行中直接 SQL 删 1 行（不触发任何 Joplin 写操作），定时器在 25 秒内补回并写 `self-heal repaired 1 note(s)...`。正式包（间隔 1 小时）安装后 `check-local-mods` 27/27、正式库 11,998/11,998、缺失 0、API 搜 `2026.12.13` 正常。完整记录见 `work/search-index-selfheal-20261224/README.md`。
- **边界**：只覆盖“缺行 / 元数据漂移 / 残留行”，不覆盖只改 `title`/`body` 却保持所有时间字段不变的外部直接 SQL 修改（全量重归一化成本约 25 秒，不适合每小时做）；这类操作仍按第 18 节手工重建。普通 Joplin 编辑保存会写 `item_changes`，不依赖该兜底。
- **实现踩坑**：插入 `syncTables_()` 的调用不能写成 `try{...}catch(e){...},logger...`（`try/catch` 语句后接逗号是 SyntaxError）；要写成 `try{...}catch(e){...}logger...`。改完 bundle 先 `node --check`，再 `asar.createPackageWithOptions`（`unpackDir` 保持原样）并用 `asar.listPackage` 对比文件清单（7653 → 7653，无增删），`app.asar.unpacked` 50 个文件哈希一致；正式安装只替换 `app.asar`，替换前备份 `backup/app.asar-before-search-index-selfheal-20261224.asar`（27d05b4f…），正式 asar `13f94004…`。

## 20. Android 复制菜单、图标与跨会话/模拟器验收教训（2026-12-23/24）

- **Android 菜单功能要跟桌面补齐，但先问清范围**：Android 原来只有列表多选后的 `Duplicate`，不会自动打开副本，也没有「创建无图副本」。2026-12-23/24 在笔记页右上角「…」菜单新增「创建副本」「创建无图副本」：`Note.duplicate(id, { uniqueTitle: _('%s - Copy', title), changes? })` → `NavService.go('Note', { noteId })`；复制前先 `saveActionQueue(noteId).processAllNow()`，并把去图 helper 与桌面保持一致（去掉 `<img>`、Markdown 内联/引用式图片，保留围栏代码块和行内代码）。验收要落到 SQLite：本次从 5 篇起，创建无图副本后 6 篇、新副本图片 0；创建副本后 7 篇、新副本图片 2、原笔记始终 2 个图片。实现与证据见 `work/mobile-duplicate-2026-12-23/README.md`。
- **Android `material` 前缀是 Material Design Icons（MDI），不是 MaterialIcons**：`material image-not-supported` 在 MDI 字体里没有字形，菜单会显示 `?`；改成 `material image-off` 后，`uiautomator` 中实际 glyph 为 `0xf082b`，才是图片带斜杠。新增图标/文案不能只确认“图标字典里有键”：要在真实构建里检查 UIView 字形或截图，并确认 `content-copy` 与 `image-off` 视觉可区分。中文标题规则 `%s - Copy` 会变成 `- 副本`。
- **多个会话共用 Android 源码树，必须用锁串行化**：2026-12-23 晚两个会话并行时，另一个会话的 v18 把本会话尚未验收的菜单改动打进 APK（图标 bug 一起带进去），随后两人同时往 v19 目录构建、互相覆盖 APK。后来加了 `work/android-lock.ps1`（owner 取 `DSH_SESSION_ID`，同会话可重入、跨会话互斥；TTL 到期且无活动构建进程才可接管），构建脚本自动取锁，安装统一走 `work/android-install-locked.ps1`。锁还要能拦住“没有锁但 Metro/Hermes/apksigner/tsc/adb install 正在跑”的情况；版本目录必须在锁内取最大编号 +1，绝不覆盖别的会话目录。细节见 `work/android-lock-README.md` 与 `AGENTS.md` 第 3 节。
- **不要抢别的会话正在用的设备**：本会话曾用 `-read-only` 启动的 `emulator-5554` 被另一个会话接管使用；发现后改用独立端口 `-port 5580 -read-only` 的第二个只读实例做验证，没有 kill 对方设备。只读实例的修改不落盘，适合临时验证；要保存语言/安装结果则用可写 AVD。每条 adb 命令都要显式 `-s <serial>`，避免默认设备歧义。
- **模拟器统一中文（2026-12-24 起强制）**：设置 `persist.sys.locale=zh-CN` 和 `system_locales=zh-CN`，重启后确认；`ro.product.locale` 仍是 `en-US` 不代表失败，要看 persist/system_locales 和实际 UI。AVD `JoplinTest` 已持久化设为中文并通过重启验证；启动后用 `work/android-emulator-zh.ps1 -CheckOnly`，非中文则运行 `work/android-emulator-zh.ps1` 设置并重启。只读实例的语言修改会丢失，下次启动要重新设。测试、截图、权限弹窗、断言和报告全部使用中文；英文模拟器截图不能作为验收证据。系统权限弹窗（照片/位置）也要实际点开确认中文后再继续。
- **不要只看 bundle 里的译文就宣称汉化通过**：必须在中文系统下实际打开菜单/对话框。本次用 v22 在中文 AVD 上逐项确认「欢迎！」「全部笔记」「返回」「操作」「创建副本」「创建无图副本」「以富文本形式编辑」，再点击操作并在 SQLite 校验；图片选择器也检查了「关闭 / 选择图片 / 插入 / 按天 / 列表 / 小图 / 系统相册 / 使用系统相册选择 / 重新扫描」。新用户可见文案要在 Android 与桌面端同时补 `zh_CN`，缺译/缺字形 `?` 视为未完成。
- **实机安装次数是人力瓶颈**：每次真机安装都要用户在手机上人工确认，不能自动化，也不应反复触发。默认在中文模拟器完成全部可验证逻辑；只有模拟器无法覆盖的相机、系统相册、厂商文件枚举/权限、真实同步等才安排真机，并把同一批验证点合并成一个 APK，一次安装。等待用户确认时不要重复启动安装或切换版本。`work/android-install-locked.ps1` 对非 emulator 序列号默认拒绝，必须显式 `-AllowPhysical`；细节见 `AGENTS.md` 第 3 节「Android 实机安装频次控制」。
- **效率复盘**：本次额外耗时主要来自三件事：没有先统一环境/锁就并行验证；为了图标细节反复构建、切换模拟器；没有实机时仍沿用依赖真机的验证路径。以后顺序是：确认锁与中文环境 → 在一个干净的模拟器上完整验收 → 合并证据 → 再决定是否必须真机（必须时只装一次）。不要用“先装真机再说”或“另一个会话也在跑就抢跑”来提速。
- **记录与证据**：功能代码、补丁脚本、构建产物和 SQLite 证据归档在 `work/mobile-duplicate-2026-12-23/`；操作规则写入 `AGENTS.md` 第 3 节、`运维手册.md` 第 11 节和 `work/android-lock-README.md`。文档中的“当前版本/当前安装”必须对应实测哈希与时间；历史英文截图和旧版本结果只能作排查参考，不能继续当验收结论。

## 21. Android 图片选择器：MediaStore、SAF 与长笔记预览（2026-12-24/25）

- **最终结论**：图片选择器最后采用**原生 MediaStore**（v40），长笔记预览用 `note_resources` 回退（v41）。当时手机最终版本 v41（2026-12-25 已升级 v42，见第 22 节），图片选择/插入由用户在真机确认「又能找到图，也不会卡半天，插入正常」；12.23 日记预览图在真机列表确认出现。
- **漏图根因不是权限，也不是 JS 过滤**：手机 MediaStore 里同一个 DCIM 目录被存成两种大小写：`DCIM/CAMERA` 3128 张、`DCIM/Camera` 15 张（12-24 查询）。应用用 `File.listFiles` / `RNFS.readDir` 时，华为 FUSE 每次只返回其中一种大小写对应的子集，重启手机后可见子集还会切换：重启前 3520 张、今天可见但旧日记缺；重启后 407 张、旧日记出现但今天消失。系统相册/文档选择器走 MediaStore 或系统 provider，能看到全部。**不要把 `adb shell ls` 的结果当作应用能枚举的结果**。
- **权限的真实入口与价值**：这台 Android 12/鸿蒙的入口叫「媒体和文件」，选项只有「仅媒体/禁止」，不是 Android 13 的「照片和视频」，也没有「所有文件」。曾把权限切到禁止再允许，系统弹「是否允许访问媒体」，appops `READ_MEDIA_IMAGES` 为 allow，重启后仍缺 7 张；所以权限重授权是必要排查，但不是漏图根因。v16 误用官方 base 导致 `READ_MEDIA_IMAGES` 丢失是另一个真实回归，v17 起恢复，不能把它当成 2 vs 9 的最终解释。
- **SAF 的教训**：用 `@joplin/react-native-saf-x` 的 `openDocumentTree` 授权 DCIM 后，`listFiles` 能列出资源，但返回的树/文档 URI 不能可靠用于图片显示和附件插入：缩略图黑框，插入报错；重启后授权/图片再次丢失。SAF 是「用户选中的目录/文件」接口，不适合当作系统相册扫描器。最终全部移除，只保留文档扫描等确实需要 SAF 的入口。
- **MediaStore 方案的关键**：原生 `getImages()` 查 `MediaStore.Images.Media.EXTERNAL_CONTENT_URI`，返回 `content://media/external/images/media/<id>`；列表和缩略图直接用 content URI；**选中后必须先用 ContentResolver 复制到应用缓存（`copyToCache`），再以 file:// 路径插入**，不要把 content URI 直接交给附件逻辑。过滤 SVG/ICO，只保留 jpg/jpeg/png/webp/gif/bmp。手机可查询到 3547 张；系统 MediaStore 的 4956 张里还有约 100 张 SVG/ICO 和 1308 张应用沙盒私有图，后者不属于相册语义。 
- **长日记无预览图是另一个 owner**：12.23 日记正文约 201 KB，图片在正文后部，前 8000 字没有 `:/资源ID`，且 `notes.extracted_resource_ids` 为空。手机 `Note.listPreview` 只返回 `substr(body,1,8000)` 和该空字段，导致没有资源 ID、不生成缩略图。全库有 5535 篇同型笔记。修复是在 `Note.listPreview()` 里对空 `extracted_resource_ids` 用 `note_resources` 回退 `GROUP_CONCAT(resource_id)`；SQL 在正式库只读验证、手机 v41 上 12.23 预览图出现且列表不卡。
- **RN 0.81 新架构下注入原生模块**：官方 3.7.15 APK 不重新 Gradle 编译。实际路径是 apktool patch `MainApplication$reactNativeHost$1.getPackages()`，新增 `MediaStorePackage`，把类打在额外的 `classes5.dex` 中。RN 0.81 新架构默认 `useTurboModuleInterop=false`，旧式 `ReactPackage.createNativeModules` 不注册；只有把 `ReactNativeFeatureFlagsCxxAccessor.useTurboModuleInterop()` 的 smali 改为返回 `true`，原生模块才在 `NativeModules` 中出现。不能改为在 `MainApplication.onCreate` 调 `ReactNativeFeatureFlags.override`：在 `loadReactNative` 前调会因 SoLoader 未初始化崩溃，在之后调会报 `Feature flags cannot be overridden more than once`（RN 自己已 override）。`BaseReactPackage` 单独也不能替代 interop。验证以 logcat 的 `JoplinMediaStore: getImages called` / `copyToCache` 和插入后的 `Got file: file://...` 为准，不能只看界面有图。
- **构建细节**：apktool 在含中文路径的工作区里编译 `res` 会失败（aapt2 打开目录报错）；把解码树复制到纯 ASCII 临时目录 `D:\Program\Temp\...` 再 build；完成后把 classes5.dex 注入、替换 `assets/index.android.bundle`、zipalign、用原自定义签名签 v2/v3。最终基座保留官方 native 与显示名/权限；新 JS-only 增量版本（如 v41）从上一版已签名 APK 替换 bundle，再从同一签名重签，避免丢掉原生模块。
- **验收纪律**：这次先后错判「系统固有过滤」「权限状态」「SAF 可以补全」，直到用户坚持“其他应用不丢图”才回到 MediaStore。遇到与用户一手证据冲突时先停，做单变量验证（`content query _data`、`readDir entries` 日志、重启对照、系统 picker），不要叠补丁。厂商系统行为必须在真机验证；模拟器只能验证通用逻辑（本次模拟器验证了 MediaStore 查询、缓存复制和插入，但只有 1 张合成图）。实机安装合并验证点、避免反复装包；本次最终装到 v41，所有安装都经锁和 `-AllowPhysical`，用户确认才成功。验证记录和命令见 `work/image-picker-debug/README.md`、`work/android-mediastore-native/README.md`、v40/v41 README。
- **剩余边界**：v40 之后没有再重启手机复测；MediaStore 查询不依赖目录大小写，理论上不复发，但重启场景未实测。v30 的「同步先到正文/图片、资源晚到后 5 秒重试缩略图」只有单元测试和之前的真机空白复现，仍需下一次真实同步事件做端到端观察。文档中的当前版本必须区分历史 v16 与当前版（v41 之后为 v42）；不要继续引用旧文档里“v16 当前手机版”的表述。

## 22. Android v42：周记粗体、退出同步与同步列表阻塞（2026-12-25）

- **同步 21MB WebDAV 列表会占住手机 JS 线程**：`xml2js.parseString` 同步解析 56,070 条响应，再同步映射、`basicDelta` 遍历；Hermes 上长时间不返回，原生滚动仍可用但触摸/按钮回调排队，表现为「能上下拖动，但不能点，约一分钟后一次性响应」。选图器/插图后 15 秒触发的编辑同步会正好撞上这个窗口。修复不是在选择器里加 loading，而是把同步列表处理改成可让出事件循环：`WebDavApi.xmlToJson` 用 `xml2js.Parser` 按 64KB 分块 `saxParser.write` + `setTimeout(0)`，列表映射每 1000 条、`basicDelta` 循环每 2000 条 `await` 让出。V8 基准（14.5MB/56k 合成 XML）：同步解析最大阻塞 622ms，分块后最大事件循环延迟 14ms；手机收益更大。以后改同步解析/大列表循环要保持让出，不要回退成整段同步。
- **ProseMirror 不认内联样式**：周记用 `<span style="font-weight: bold;">本周回顾</span>` 表示粗体，而 ProseMirror schema 起初只解析 `<strong>/<b>`，所以富文本编辑器中显示普通字重；未修改块靠 originalMarkup 保留原始 Markdown，修改过的块重新序列化就会永久丢掉样式（12.14~12.20 周记的「手机使用统计」「运动状况统计」就是如此）。修复是给 `strong`/`emphasis` 增加 `font-weight`/`font-style` 的 `style` parseDOM，`<i>` 也支持；保存后会规范成 `**粗体**`。数据丢失的两处用 Data API 恢复，没有直接改运行中的 SQLite。全库只读扫描周记目录确认只有这一篇丢标题粗体；以后做内联样式处理要先区分「只显示」和「重新保存」，后者才会写回。
- **编辑后同步的延迟是叠加的**：15 秒防抖 + 如果正在同步还要等当前同步结束（手机约 35 秒）再等 15 秒，所以「退出后自动同步」可以等近 50 秒，而且 UI 没有 pending 提示。修复是在离开编辑（切阅读/退出笔记页）和 App 进后台时，等保存队列落盘后调用 `registry.flushPendingEditSync()`，把待同步的编辑提前；正常打字防抖保留，`immediateSyncRequested_` 防止已排队的 15 秒等候者把立即同步覆盖回去。验证时既要测「同步空闲」，也要测「正在同步时退出」。
- **验收边界与安装**：v42 在中文模拟器上验证了 span 粗体显示、富文本修改后保存为 `**粗体**`、未改块保留原 span、选图/插图仍走原生 MediaStore；实体手机 2026-12-25 20:20:44 安装并核对 base.apk SHA-256，首轮真实同步 20:22:10 完成无错误。四项交互的用户体感仍需按 `work/mobile-fixes-2026-12-25/README.md` 清单确认；不要把「首轮同步成功」当成「卡顿已由用户验收」。

## 23. 临时测试副本遗留与清理机制（2026-12-28）

- **事故**：2026-12-21 做 Note list 动态高度补丁时，把 Joplin 3.7.27 整程序复制到 `D:\Program\joplin-test-app`，并留下 `work\joplin-test-app-built`（完整副本）、`work\joplin-test-app-leftover`（残缺副本）、`D:\Program\Temp\dsh-NnZecj` 等测试目录。当时写了 `work/recycle-test-dirs.ps1` 准备回收，但从未执行成功，之后也没人复查，一周后用户才发现；这些目录合计约 3.4 GB，正式程序完全不依赖。
- **为什么删不掉**：资源管理器报「文件夹正在使用」。用 Restart Manager（`RmRegisterResources` / `RmGetList`）逐个文件注册，定位到持有 `D:\Program\joplin-test-app\resources\app.asar` 的是 DSH 主进程本身（读句柄 access `0x00120089`，很可能是读取 app.asar 时残留的句柄）；再用 `NtQuerySystemInformation(SystemExtendedHandleInformation)` 枚举远端句柄并用 `DuplicateHandle(..., DUPLICATE_CLOSE_SOURCE)` 关闭该句柄后，回收站删除立即成功。注意：先确认占用者不是正式运行实例，不要直接强杀 DSH 或 Joplin，也不要用永久删除绕过。
- **机制**：`AGENTS.md` 第 3 节已新增「临时文件清理（强制，2026-12-28 起）」——每个任务结束前清点并回收临时程序副本、临时 profile、解包目录、重复 asar/日志；交付时列出清理路径和释放空间；确需暂留必须写明用途、引用脚本和清理条件。本次回收：`D:\Program\joplin-test-app`（488 MB）、`work\joplin-test-app-leftover`（488 MB）、`work\joplin-test-app-built`（879 MB）、`D:\Program\Temp\dsh-NnZecj`（1.6 GB），共约 3.4 GB，均送回收站；保留正式 `D:\Program\Joplin`、被脚本引用的 `work\joplin-test-app`（1.1 GB）和所有补丁/回滚备份。
- **可复用检查**：按名字找残留可用 `es.exe -n 50 "joplin-test"`、`es.exe "*.asar"`；判断是否被引用用 `Select-String` 查 `work` 下的脚本/README；报「正在使用」时先用 Restart Manager 找 PID，再按句柄名关闭确认属于残留测试目录的句柄。

## 24. 图片日期脚注与并发 app.asar 合并（2026-12-29）

- **为什么“插件写了但富文本不生效”**：Joplin `MarkdownItPlugin` 内容脚本在 Markdown 查看器路径能用，但在富文本（TinyMCE）路径，`markupRenderOptions` 会设置 `replaceResourceInternalToExternalLinks: true`，`useMarkupToHtml` 先用 `Note.replaceResourceInternalToExternalLinks` 把 `:/id` 改写成 `file:///.../resources/<id>.<ext>`，并把传给渲染器的 `resources` 置为空 `{}`（只有非替换分支才赋 `p.resourceInfos`）。结果插件既拿不到 `:/id`，也拿不到资源标题，自然不会包装图片。修复是在 app.asar 里打一行补丁：`useMarkupToHtml` 无论是否替换链接都传 `h = p.resourceInfos || {}`；插件同时支持 `data-resource-id`、`:/id`、`/resources/<id>.<ext>` 三种资源 ID 来源。**以后写 MarkdownItPlugin 要按实际编辑器路径测（同时测 TinyMCE），不要只按 Markdown 渲染器推逻辑。**
- **只显示、不写回：脚注文字用 CSS 伪元素**：图片外层包 `<span class="joplin-image-date-frame" data-date="..." data-source="...">`，日期/来源文字放在 `::before` / `::after` 的 `content: attr(...)` 中；CSS grid 让图片和底部细条同宽，`data-source=""` 时隐藏右侧。伪元素不进入 DOM，因此富文本保存时不会被枚举进 Markdown（实测追加文字并保存后，DB 正文仍是 `![](:/id)`，日期/来源没有写入正文）。如果把可见的 `<figcaption>` 文本直接塞进 TinyMCE 内容，保存后会变成 Markdown 里的普通文字，下次渲染就重复；所以显示层优先用伪元素/数据属性，并务必做一次「编辑→保存→读 DB 正文」验证。
- **Joplin 迁移后的日期元数据边界**：`attachedResources` 的 `ResourceEntity` 没有 EXIF 字段，迁移期自动压缩又把多数 WebP 的 EXIF 剥掉了。只读检查：36,345 个图片资源里约 8,616 个标题能解析出日期；无日期标题的 3,751 张 JPG 中 924 张仍有 EXIF，WebP 为 0 张。不要拿资源的 `created_time/updated_time` 当拍摄时间（那是导入/同步时间）。初版只按资源标题解析；2026-12-29 傍晚已加 JPEG EXIF 兜底（第 25 节）：标题无日期时读 `DateTimeOriginal`/`DateTimeDigitized`/`DateTime`，仍无日期才保持原样。`image.webp` / `截图.webp` 等无日期且无 EXIF 的通用图不显示空条；右侧来源对 `截图`、`Screenshot`、`IMG` 等通用词隐藏（EXIF 兜底显示 `EXIF`）。
- **并发会话共用 app.asar 的事故与修复**：本次构建期间，另一会话把 `image-rotate-menu` 补丁装成了正式包 `f82132c8…`；我基于早先的解包（`018249be…`）构建并安装 `90ef2a82…`，一度覆盖了对方补丁。发现 `work/local-mods/registry.json` 的 `knownGoodAsarSha256` 与 `AGENTS.md` 已变成 `f82132c8…` 后，立即从对方的 `work/image-rotate-menu-20261229/app-3.7.27-rotate-menu.asar` 解包、重打本补丁，生成 `894a886c…`；核对 `/* joplin-image-date-resources v1 */` 与 `joplin-rotate-image-menu` 两个标记都在、7,653 条文件无增删后，才作为最终正式包；`registry.json`/`AGENTS.md` 更新到 34/34。**教训：动 app.asar 前先看当前 hash、`registry.json` 和 `work/` 最近新增目录；解包必须用当前正式包，而不是当天早先缓存的源树；装完检查并发补丁标记；不要用旧备份覆盖新包。**
- **隔离验证与范围边界**：在隔离 profile（从已有测试 profile 复制，配 3 张有日期 + 1 张无日期资源）和一次性 app 副本上验证；用 CDP 检查 TinyMCE iframe DOM（`joplin-image-date-frame` 数量 3/4、`getComputedStyle(el,'::before').content` 为日期、`::after` 为来源），截图 `test-richtext-caption.png`。插件内容脚本改动后必须清 `profile/cache/<plugin-id>/` 再重启，否则 Joplin 继续用旧 cache。**本次实测范围是富文本显示 + 编辑保存；Markdown 查看器、手机端、导出 HTML/PDF 未单独验证，不能把结论扩写成全链路覆盖。**
- **清理与锁**：测试 profile、测试 app 副本、解包源树、中间 asar、旧截图/日志已送回收站；两个中间 asar（`90ef2a82…` 文件本身）被 DSH 主进程 PID 29908 的残留句柄占用，用 Restart Manager 确认后暂留，待 DSH 重启后再回收；不要为删测试文件强杀 DSH/Joplin。详细记录见 `work/image-date-footer-20261229/README.md` 与 `joplin-plugins/image-date-footer/README.md`。

## 25. 图片日期脚注：EXIF 拍摄时间兜底（2026-12-29 傍晚）

- **资源实体没有 EXIF，但插件内容脚本能直接读文件**：`ResourceEntity` 只有 title/mime/file_extension/size 等，没有拍摄时间；不过 `MarkdownItPlugin` 内容脚本在 Electron 渲染器里可按 Node 模块加载，`require('fs')` 可用，`pluginOptions.resourceBaseUrl` 为 `joplin-content://note-viewer/<resourceDir>/`，剥离前缀并解码即可拼出 `resources/<id>.<ext>`。这样无需再改 app.asar，也不用先批量改资源标题；只在标题无日期时读 JPEG 前 1 MiB（APP1 Exif），结果按 `资源 ID + updated_time + size + 扩展名` 缓存在内存。
- **优先级与来源标记**：资源标题日期 > EXIF `DateTimeOriginal` > `DateTimeDigitized` > `DateTime`（IFD0）；标题有日期时不拿 EXIF 覆盖，避免与截图/文件名的既有语义冲突；两套都没有就不显示空条。EXIF 兜底右侧显示 `EXIF`，与文件名来源区分。只支持 JPEG；当前库 WebP 在迁移压缩时已剥掉 EXIF（只读检查 0 张），PNG/GIF/HEIC 不解析。
- **解析验证**：自写最小 TIFF/EXIF 解析器（大小端、IFD0/ExifIFD、ASCII 值内联/偏移），与 Pillow 在随机 200 个 JPG 上对照（66 有日期/134 无，0 不一致）；隔离 profile 5 张图验证 3 张有脚注（含无日期标题的 EXIF `2023-09-07 16:27:52` / `EXIF`），2 张无日期无 EXIF 保持原样；编辑保存后 DB 正文仍是 5 个图片引用、没有日期文字。只读统计：无日期标题 JPG 3,751 张，其中 924 张有 EXIF。
- **范围与回滚**：本次仍只实测富文本显示 + 保存；Markdown 查看器、手机端、导出未单独验证。旧 1.0.0 插件备份在 `work/image-date-exif-20261229/backup/`，回滚时替换 `.jpl` + 移走 cache 后重启即可。详细记录见 `work/image-date-exif-20261229/README.md`。

## 26. 截图时间恢复的边界与补插顺序（2026-12-29）

- **`截图.webp` 老图为什么没有时间**：《霍格沃茨之遗》8 张、《纪元2205》7 张老图资源标题是通用名，WebP 只有 `VP8L` 图像块，没有 EXIF/XMP/`tIME`；Joplin 的 `created_time`/`updated_time` 和文件 mtime/ctime 都是迁移导入/AutoCompress 时间（2026-12-20）；2026-07-12 有道备份里的原始 PNG 同样没有 EXIF/文本时间块，mtime 是导出时间（2026-07-12）。**因此不能用资源创建时间冒充拍摄时间；没有可靠日期就不显示。** 用户记忆中的“当年相近时间”无法从这些文件本身得到精确时间；如需回填，只能找原始截图文件（文件名/Windows 创建时间）或明确标为近似日期。
- **按时间补插图片要保住原说明**：补插前先把现有图片序列按资源标题时间排序校验（本次《刺客信条：奥德赛》63 张严格递增），再按文件名时间把缺失图片放进对应空档，插在“前一张图片之后、下一段原说明文字之前”；新图用裸 `![](:/id)`，不替用户编写说明。插入后去掉新图片行应与旧正文完全一致，这样原有说明文字不会被拆散或错配。本次 24 张补插后 63→87，`E:\图片` 与 `D:\Picutres` 同名 24 张 SHA-256 完全一致，AutoCompress 全部转 WebP，原有说明保留校验通过。详见 `work/ac-odyssey-insert-20261229/README.md` 与 `work/screenshot-time-audit-20261229/README.md`。
- **原图来源核对比猜时间可靠**：用 dHash 在 `E:\图片\游戏记录`、`D:\Picutres\游戏记录` 的 1,227 张候选图中搜索这 15 张老图的来源，0 个匹配；这些目录只剩新的日期命名截图。以后遇到“旧图没时间”，先查资源元数据/原备份元数据/原始截图文件三处，找不到就明确说不可恢复，不要用导入时间或笔记日期假装 EXIF 拍摄时间。
## 25. 图片旋转、笔记区菜单图标、并发构建与 Git 归档（2026-12-29）

- **两种编辑器的右键菜单共用同一份 `menuItems`**：TinyMCE（`gui/NoteEditor/NoteBody/TinyMCE/utils/useContextMenu.ts`）和 CodeMirror（`.../CodeMirror/utils/useContextMenu.ts`）都从 `gui/NoteEditor/utils/contextMenu.ts` 的 `menuItems(dispatch)` 取图片/附件项，所以在 `contextMenu.ts` 的 `copyImage` 后新增 `rotateImageLeft` / `rotateImageRight` 一次，两种编辑器的图片右键菜单都会出现。图标则在三处 `menu.popup` 前统一调用 `window.__joplinApplyMenuIcons(menu)`（TinyMCE `showContextMenu`、CodeMirror `showResourceContextMenu`、CodeMirror 文本 `onContextMenu`）；只改 TinyMCE 会漏掉 Markdown 编辑器。
- **旋转图片不要另建资源/改正文链接**：图片 `src` 里的 `:/id` 是资源 ID，直接改原资源文件对全库所有引用生效，也避免产生新资源要同步。实现用 `Resource.updateResourceBlobContent(id, tempPath)`（内部会 `requireIsReady`、写 `size/updated_time/blob_updated_time` 并覆盖 `Resource.fullPath`），这是 `ResourceEditWatcher` 外部编辑保存同款的权威更新路径；不要自己只写文件或只改 DB。临时文件放在 `Setting.value('tempDir')` 并在 `finally` 删除。
- **`isImageMimeType` 缺 `image/webp` 导致旋转后界面不刷新**：Joplin 3.7.27 的图片 MIME 列表（`image/cgm` … `image/vnd.xiff`）没有 `image/webp`，因此 `Note.replaceResourceInternalToExternalLinks` 不给 WebP URL 加 `?t=updated_time`；旋转后 TinyMCE / 查看器 URL 不变，Chromium 命中旧缓存继续显示旧图（本库 3.5 万张图片绝大多数是 WebP）。修法是把 `"image/webp"` 加入该列表；PNG/JPEG 本来就有 `?t=`，CodeMirror 另用 `?r=` 计数刷新不受影响。**以后加图片资源相关功能，先验证 URL 是否带 cache-buster，不要只看磁盘文件变了。**
- **图片旋转实现细节**：`createImageBitmap(new Blob([buf], {type:mime}), {imageOrientation:'from-image'})` 处理 EXIF；`<canvas>` 转 `translate + rotate(±90°) + drawImage`，输出保持原 MIME（PNG/JPEG/WebP，JPEG/WebP 质量 0.92；JPEG 先铺白底）。只支持这三种栅格格式（SVG/GIF/BMP 提示“此图片类型不支持旋转”）；会重新编码、丢失 EXIF，动图/动画 WebP 不保留，属于已知边界。旋转更新成功后通过 `ResourceEditWatcher.instance().eventEmitter_.emit('resourceChange', {id})` 触发 `useFormNote` / `CodeMirror` 刷新，经验证 TinyMCE 的 `?t=` 和 DOM 尺寸、CodeMirror 的 `?r=` 与显示尺寸都随之更新。
- **菜单图标源图的做法可复现**：Font Awesome 5 Solid TTF 位于解包树 `vendor/lib/@fortawesome/fontawesome-free/webfonts/fa-solid-900.ttf`；用 Pillow `ImageFont.truetype(font, 24)` 渲染对应码点，画在 32×32 透明 PNG 上、颜色 `#4B5C7A`、按 glyph bbox 居中并 `dy+1`，与既有图标逐像素一致；运行时 `nativeImage.createFromDataURL(...).resize({width:16,height:16})`。中英文菜单标签都要映射（zh_CN 表里中文如“打开……/另存为……/在文件夹中展示文件/向左旋转 90°/向右旋转 90°”）；建议按 `byLabel` 同时放英文和中文，不能只写英文。**共享 `work/context-menu/context-menu-inject.js` 曾缺 `duplicateNoteWithoutImages: 'image-off'`（只在已安装的 bundle 注入块里），重打时导致“创建无图副本”丢图标；今后修改共享注入源后，必须对比正式包原有注入块并跑卡片区菜单回归。**
- **隔离测试菜单的办法**：Electron 原生菜单不适合直接点。可在 CDP 中把 `window.__joplinApplyMenuIcons` 包一层：调用原函数后读取 `menu.items`（label/type/icon.isEmpty()/toPNG）并存 `window.__lastMenu`，把 `menu.popup` 覆盖成空函数避免弹原生菜单。TinyMCE 可用合成的 `contextmenu`（`isTrusted=false`，它内部会直接 `showContextMenu`）；CodeMirror 走 `webContents` 的 `context-menu` 事件，用 `webContents.sendInputEvent({type:'mouseDown'/'mouseUp', button:'right', x, y})` 触发，再在捕获的 MenuItem 上 `await item.click()`。CDP `Input.dispatchMouseEvent` 在本机测试窗口不生效（有窗口/焦点因素），不要仅凭它未触发就判定代码没执行。
- **测试实例启动细节**：`--alt-instance-id` 必须用空格分隔（`=value` 会被 renderer 的 `processStartFlags` 判 Unknown flag 并退出）；但设了 `altInstanceId` 后 ClipperServer 被禁用（`setEnabled(!Setting.value('altInstanceId'))`），测试 profile 的 41185 API 不会启动。需要 Data API 造测试数据时，可不带 `--alt-instance-id` 启动独立测试 profile（或停库后直接造数据），并保持独立 `--user-data-dir=` 与 CDP 端口；测试程序目录用纯 ASCII 路径。测试 profile 的 lock 是 10 秒时间窗（`FileLocker`），强杀后立刻重启会被判第二实例而退出，等过 10 秒再启动。
- **优雅退出正式 Joplin**：本机没有公开调试端口，`AppActivate`/`SetForegroundWindow` 经常被 Windows 前台锁挡住；实测先用 `keybd_event(VK_MENU)` 轻点 Alt，再 `SwitchToThisWindow(hwnd, true)`，确认 `GetForegroundWindow()==hwnd` 后用 `WScript.Shell.SendKeys('^q')` 可触发正常 `quitWithSyncCheck`；若当时同步在跑（日志 `syncPending:true`），Joplin 会先完成同步再退出，等日志出现退出即可。绝不要把 Ctrl+Q 发给未确认前台窗口，可能误关其他应用。之前确认 `Operations completed` 为空再停；重启用清除 `ELECTRON_RUN_AS_NODE` 后的 `Start-Process`。
- **测试副本的清理与句柄**：`cp -al` 硬链接测试程序副本能省空间，但 Windows 上运行中的正式 Joplin 会占用硬链接的 DLL/PAK/asar，导致回收失败；停正式 Joplin 后逐文件送回收站即可。`resources/app.asar` 还可能被 DSH 主进程的残留读句柄占用（Restart Manager `RmGetList` 查 PID，Python 用 `NtQuerySystemInformation(SystemExtendedHandleInformation)` 枚举句柄、`DuplicateHandle(..., DUPLICATE_CLOSE_SOURCE)` 关闭目标句柄）；确认不是正式实例后再关句柄，绝不要强杀 DSH 或正式 Joplin，也不要永久删除。
- **并发改 `app.asar` 的正规姿势**：本次与另一会话（`image-date-footer`）互相覆盖过一次正式 asar。规则：动手前看当前 `resources/app.asar` 的 sha256、`work/local-mods/registry.json` 的 `knownGoodAsarSha256`、`work/` 最近新增的补丁目录；解包必须用**当前**正式 asar，不能拿几小时前的解包树；装完检查两方标记都在、`asar.listPackage` 文件清单无增删、再跑自检。合并时可在自己的解包树上打对方补丁（或反之）后重打包；把本补丁也打进对方还在用的源树，防止对方下次重打包再覆盖。最终正式包里同时保留 `/* joplin-rotate-image-menu v1 */` 和 `/* joplin-image-date-resources v1 */`，hash `894a886c…`，自检 34/34。
- **Git 归档迟早必须做，不能只留在 `work/`**：本工作区不是 git 仓库；`D:\工作综合区\joplin` 是部署/魔改归档仓（`https://github.com/jessefjxm/joplin`），原则是“改动/关键文档入库，打包出的二次产物不入库”。本次结束时发现仓库停在一周前的 `2a17021`、README/registry 还是 18/18 和旧 hash，之后所有改动（包括本次功能）都没提交。已把本次及之前落下的本地改动、README、图标源、插件源码/构建脚本、主题 CSS、`本地魔改事项.md`、Android v42 说明/补丁等同步进仓并推送（`a437346`，106 文件）。**以后每个任务结束前必须归档并 push，不要等用户提醒**；不要提交 `*.asar`、`*.sqlite`、`*.apk`、`*.jpl`、`*.idsig`、`*.log`、`backup/`、`screenshots/`、`node_modules/`、生成目录（如插件 `localized/`）、测试 profile/userdata、凭据/token。提交前用 `git diff --cached --name-only` 自查禁用后缀。
- **Git 凭据与杂项**：本机 `git` 没有配置 credential helper，HTTPS push 会报 `could not read Username`；本机 SSH key 已验证可用（`ssh -T git@github.com` 返回 `Hi jessefjxm!`），所以把 `origin` 的 push URL 设为 SSH（fetch 仍 HTTPS），不要尝试读取或硬编码 token。此前失败的 git 凭据提示被重定向成仓库里一个 35 字节的 `CON` 文件（内容 `Username for 'https://github.com': `）；Windows 保留名 `CON` 无法直接回收，先 `os.rename(r'\\?\...\CON', ...)` 改名再送回收站。提交/推送后要 `git status --short` 确认干净、`git ls-remote origin refs/heads/main` 与本地提交一致。

