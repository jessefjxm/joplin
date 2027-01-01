# Note list (Preview) 动态高度 + 中文摘录修复（Joplin 3.7.27）

> 适用：`D:\Program\Joplin`（profile `D:\Program\Joplin\JoplinProfile`）。
> 当前正式状态（2026-12-23 11:40）：第 9 节（固定 134px 高度 + 缩略图缓存/异步生成/刷新） + 第 10 节（同步/资源晚到时的缩略图自动刷新，插件 `work/notelistpreview-syncfix.jpl`）。第 1–8 节是早期动态高度/异步队列的历史记录，其中的“动态高度”和“异步队列后等滚动刷新”已被第 9 节取代；`itemSizeHeight` 当前为 `134`，不再是 `106`。

## 1. 为什么不能只改插件

Joplin 的插件渲染器 API（`views.noteList.registerRenderer`）只接受一个全局固定的
`itemSize.height`，`NoteList2` 的虚拟列表用 `index * itemSize.height` 算 filler、可见区间、
键盘定位和拖拽行号。备注列表预览插件的条目高度若要“按摘要实际行数收缩”，必须同时修改
Joplin 本体的 `main-html.bundle.js`；只改 CSS 会让高度表和实际 DOM 不一致，滚动定位错乱。

另外两个关键点：

- `app.asar` 里虽然有 `gui/NoteList/NoteList2.tsx` 等源码，但运行时只加载 `main-html.bundle.js`；
  改 `.tsx` / `gui/*.js` 不生效，必须改 bundle 再重打包。
- 插件 `getBody()` 原来按空格分词；中文整段没有空格时整段是一个“词”，首个词就超过
  `bodyExcerpt=100` 时旧逻辑直接 `break`，只返回 `...`。已改为长词先按字符补满预算再截断。

## 2. 产物与备份

| 用途 | 路径 |
|---|---|
| 已安装 `app.asar`（sha256 `15240436…b9d18`） | `D:\Program\Joplin\resources\app.asar` |
| 改造前 `app.asar` 备份 | `joplin-test\backup\app-3.7.27-before-notelist-dynamic-20261221.asar` |
| 最新插件包（动态高度 + 摘要修复；sha256 `f33d5a67…5f70b9`） | `work\notelistpreview-dynamic.jpl`；归档 `D:\Program\Joplin\AutoCompress\plugins\notelistpreview-dynamic-excerpt-20261221.jpl` |
| 仅动态高度的旧归档 | `D:\Program\Joplin\AutoCompress\plugins\notelistpreview-dynamic-20261221.jpl` |
| 回滚用的固定 106px 插件 | `D:\Program\Joplin\AutoCompress\plugins\notelistpreview-portrait2.jpl` |
| 补丁脚本（bundle + 插件 CSS + 摘要） | `work\patch-notelist-dynamic.mjs` |
| 构建 app.asar 的脚本 | `work\build-joplin-dynamic-asar.mjs` |
| 已解包/已打补丁的 3.7.27 源码树 | `work\app-3.7.27-src`、`work\joplin-3.7.27-src` |
| 改动前的 DB / settings 备份 | `backup-before-notelist-dynamic-20261221.sqlite`、`settings-before-notelist-dynamic-20261221.json` |

## 3. 修改内容摘要

`work/patch-notelist-dynamic.mjs` 输出 `work/joplin-3.7.27-src/main-html.bundle.dynamic.js`，精确替换：

1. `useVisibleRange` / `useScroll`：支持传入前缀和高度表 `Dp`；动态模式按每条实际高度计算
   可见区间、总高度和 `makeItemIndexVisible` 定位。
2. `useItemElement` / `NoteListItem`：Preview 渲染器下解除固定的 106px 高度，改用自然 CSS 高度。
3. `NoteList`：仅当 renderer id 为 `io.github.jackgruber.notelistpreview:previewNotelist` 且
   `flow === TopToBottom` 时启用：
   - 用 `ResizeObserver` 观察可见 `.note-list-item` 的自然后高（含缩略图异步加载、窗口/列宽变化）；
   - 用 `DYh`（按 note id 存高度）+ 前缀和 `DYp` 做虚拟列表；
   - 上下 filler、键盘定位、拖拽行号都用高度表；
   - 给 `#notes-list` 加 `overflow-anchor: none`，避免 Chromium 滚动锚定在高度表更新时跳行。
4. 插件 `webview` 渲染的 `itemCss`：去掉 `.body` 的 `min-height: 4.4em`（保留 3 行 clamp 和缩略图约束）。
5. 插件 `getBody()`：长词按字符预算截断，修复中文无空格长段只显示 `...`。

`itemSizeHeight=106` 仍保留在 DB 中，作为未测量条目的初始估计。

## 4. 重新应用（Joplin 本体更新后必做）

> Joplin 更新会替换 `app.asar`，翻译补丁（zh_CN）和本补丁都会丢失。先重新应用翻译补丁，
> 或直接基于当前已装好的 `app.asar` 文件做本补丁；两者都改 `main-html.bundle.js`。

1. 停 Joplin，备份当前 `D:\Program\Joplin\resources\app.asar`。
2. 在当前 `app.asar` 解出新的 bundle，覆盖补丁输入：
   ```bash
   cd /d/工作综合区/_tmp/asartool
   node -e "const a=require('@electron/asar');const fs=require('fs');fs.writeFileSync('D:/工作综合区/joplin-migration/work/joplin-3.7.27-src/main-html.bundle.js', a.extractFile('D:/Program/Joplin/resources/app.asar','main-html.bundle.js'))"
   ```
3. 运行补丁脚本并检查：
   ```bash
   cd /d/工作综合区/joplin-migration
   node work/patch-notelist-dynamic.mjs   # 任一 old string 找不到会直接报错，不会静默跳过
   node --check work/joplin-3.7.27-src/main-html.bundle.dynamic.js
   ```
   脚本的插件输入是 `work/notelistpreview-portrait2/index.js`（此前已打过 Canvas/CSS 补丁的基线）。
   如果插件版本也更新了，先用官方新版重新做之前的插件补丁，再跑本脚本。
4. 重打包：
   - 把 `work/app-3.7.27-src` 整棵树更新为当前 `app.asar` 的解包结果（`asar.extractAll` 会把
     `app.asar.unpacked` 的 4 个目录内容一起解出来），然后把
     `work/joplin-3.7.27-src/main-html.bundle.dynamic.js` 覆盖到该树的 `main-html.bundle.js`；
   - 运行 `work/build-joplin-dynamic-asar.mjs`（当前硬编码 `work/app-3.7.27-src` 和各输出路径，
     换目录时改脚本顶部常量）；
   - 打包参数必须保留原来的 4 个 unpack 目录：
     `node_modules/{keytar,onnxruntime-node,sqlite-vec-windows-x64,sqlite3}`；
     3.7.27 原包共 6354 个文件、其中 50 个 unpacked，打包后核对这两个数字。
   - `app.asar.unpacked` 本身不变，可继续使用原目录；只替换 `app.asar` 即可。
5. 安装插件：
   ```powershell
   # 停 Joplin 后
   Copy-Item 'work\notelistpreview-dynamic.jpl' 'D:\Program\Joplin\JoplinProfile\plugins\io.github.jackgruber.notelistpreview.jpl' -Force
   # 移走旧插件缓存（不要直接永久删除；可移到工作区备份目录）
   Move-Item 'D:\Program\Joplin\JoplinProfile\cache\io.github.jackgruber.notelistpreview' 'work\backup-notelist-cache-...'
   ```
6. 用启动目录的 `JoplinAutoStart.vbs` 或 VBS 的 `WScript.Shell.Run` 拉起正式实例
   （不要从 DSH 作业里长期托管正式实例）；确认 `http://127.0.0.1:41184/ping` 返回 200，
   日志出现 `Starting plugin: io.github.jackgruber.notelistpreview` 且无 `Fatal error`。

## 5. 验证

- 插件缓存 `/cache/io.github.jackgruber.notelistpreview/index.js` 中不再含 `min-height: 4.4em`，
  且含 `let a=this.settings.bodyExcerpt-t.length`。
- 列表宽 258px 时，1 / 2 / 3 行摘要的条目高度约 68 / 87 / 106px；缩略图加载后高度会重新测量。
- `#notes-list` 的 `overflow-anchor` 为 `none`；滚到中间/底部、方向键上下、拖宽列宽后都应正常。
- 中文无空格长段（如《初吻 La boum (1980)》）应显示前约 100 字 + `...`，不再是单独的 `...`。
- 隔离验证方法见 `经验心得.md` 7.1/7.2（独立 profile、纯 ASCII 程序目录、CDP 测 `getBoundingClientRect()`）。

## 7. 2026-12-22 缩略图性能修复（长列表卡顿排查 + 异步生成）

- 最终正式版：`work/notelistpreview-dynamic-async.jpl`（源码 `work/notelistpreview-dynamic-async/`）。`onRenderNote` 只返回已有缓存缩略图，不再等待图片解码；缺失缩略图进入后台串行队列（单任务、每次让出 60ms、最多排队 24 个、超过 10 秒的请求丢弃；切换文件夹时清空上一目录的待处理队列）。
- 验证：正式 profile 切到 `2026年` 356 篇文件夹后，主渲染进程 CPU 增量约 0.03–0.25 CPU 秒 / 3 秒；后台缩略图数量持续增长（观测期间 1070→1088+），无插件错误日志；滚动或重新渲染后，已生成缩略图的卡片正常显示图片。
- 用户允许延迟/异步生成。当前 Joplin 插件 API 没有刷新 Note list 的命令，所以刚生成的缩略图可能要等该条目下一次重绘（切回文件夹、继续滚动或选中变化）才显示；缓存已经在后台写入。
- 中间止血版 `work/notelistpreview-dynamic-cacheonly.jpl`（只读缓存、不生成）保留作回滚/历史。原插件备份：`work/backup-notelistpreview-plugin-before-thumbfix-20261222.jpl`；缓存备份在 `work/backup-notelistpreview-cache-before-async-20261222`。
- 根因证据：切换含图文件夹时插件日志曾刷出 200+ 条 `genResourcePreviewImage ... The source image cannot be decoded.`；主题 CSS 开关无法消除瓶颈，缓存优先后 CPU 立即回落。后续若要求“生成后立即显示”，应在 app.asar 的 NoteList 侧增加刷新入口或给插件 API 增加 redraw，而不是重新同步等待大图解码。

## 8. 回滚

停 Joplin 后：

1. `joplin-test\backup\app-3.7.27-before-notelist-dynamic-20261221.asar` 还原到
   `D:\Program\Joplin\resources\app.asar`（若已升级 Joplin，改用对应版本的备份，或重新应用翻译补丁）。
2. 把 `notelistpreview-portrait2.jpl` 复制成 profile 的
   `io.github.jackgruber.notelistpreview.jpl`。
3. 移走 `JoplinProfile\cache\io.github.jackgruber.notelistpreview`。
4. 重启 Joplin，确认 API 200、插件与同步正常。

## 9. 2026-12-22 15:04 缩略图稳定显示 + 固定高度 + 生成后刷新

版本：`work/notelistpreview-thumbfix.jpl`（源码 `work/notelistpreview-thumbfix/`，补丁脚本 `work/notelist-thumb/patch-plugin-thumbs.mjs`）；app.asar `work/notelist-thumb/app-3.7.27-notelist-thumbfix.asar`（sha256 `7117faf0…`，补丁脚本 `work/notelist-thumb/patch-app-thumbs.mjs`，共享源码树 `work/app-3.7.27-trailing-src` 已更新）。

### 症状与根因

1. **缓存加载为 0 条**：Node 24（Electron 42）移除了 `Dirent.path`（改用 `Dirent.parentPath`）。插件的 `loadThumbnailCache` 用 `path.join(e.path, e.name)` 时对所有文件抛 `TypeError`；该调用在 `onStart` 中没有 `await`，异常被吞掉，内存缓存为空。结果：旧缓存缩略图完全不用，每次启动都重新把可见卡片当作“无缩略图”，无法解码时反复失败。实测：启动后 14:21 以后没有任何旧缓存文件的 `.cache` 被更新（904 个旧缩略图 0 个被访问）。
2. **生成后不刷新**：`useRenderedNote` 的 `viewHash` 不包含插件缓存状态，`onRenderNote` 只返回已有缓存；后台生成的新缩略图没有触发重新渲染，所以卡片要等滚动/切换目录/选中变化才显示 → “有的可以，有的不行”。原 `getResourcePreview` 还会为同一笔记把所有未缓存图片都排进队列，白费大量解码。
3. **动态高度 + 高度估算不一致导致滚动条失真和跳动**：未测量条目使用 `itemSizeHeight=106`，而主题下真实卡片高度是 133.23px；滚动过程中逐步测量会不断改变总高度。另外 `ResizeObserver`/测量会在条目 HTML 尚未异步渲染完成时读到空 DOM（约 6px），总高度瞬间缩小 → `scrollTop` 被浏览器钳制，再把列表拉回中间（拖到底看不到 1.1，只看到 6.30，滚动条回退）。
4. **缩略图解码内存压力**：大量 4096×3072/4160×3120 WebP 用 `data:` URL + `Image.decode()` 串行解码，解码位图与 data URL 会短时间累积在插件渲染进程里，部分请求报 `The source image cannot be decoded.`（同一文件在独立 Chrome/PIL 中均可解码）。

### 修复

- 插件 `loadThumbnailCache` 改用 `e.parentPath || e.path`，失败时安全跳过；`onStart` 改为 `await this.loadThumbnailCache()`。
- 只解析每篇笔记的**第一张可用图片资源**；未缓存时返回 `{path:"", pending:true}`，模板渲染一个与真实缩略图等大的占位块（`thumbnailPending`），不再把整篇笔记所有图片都排队。
- 缩略图改用 `createImageBitmap(new Blob([bytes]))`（低内存、无巨长 data URL；失败回退 Blob URL + `Image`），生成后 `close()`/清理；每张让出 80ms。
- 每批生成完成后，通过 app.asar 注册的运行时命令 `notelistPreviewRefreshThumbnails` 通知 NoteList；NoteList 在 `window` 上派发 `joplin-notelistpreview-refresh`；`useRenderedNote` 监听并递增本地 tick，tick 进入 `viewHash` 与 effect deps，使可见条目重新调用 `onRenderNote` 并显示新缩略图（同 HTML 不重建 DOM）。
- 固定高度：app.asar 中 `Dy=!1` 关闭动态测量；插件 DB 设置 `itemSizeHeight=134`；插件 CSS 固定缩略图盒 `width=thumbnailSize(70), height=4.4em(≈55px), object-fit:cover`，正文 `min-height:4.5em`（约 3 行），`.thumbnail-placeholder` 同尺寸。所有卡片（含无图/短摘要）统一占 134px 槽位，总高度 = 字数×134+12（`.notes` 底边距），滚动条从首次绘制起就与真实总高度一致。
  - 取舍：1–2 行摘要的卡片不再自动变矮，统一与 3 行卡片同高（134px）。这是为滚动条真实比例和滚动位置稳定做的取舍；如果将来要恢复“短摘要短卡片”，必须先把全部条目高度在首屏前算准（不能边滚动边测量），否则会重现滚动条回退/到底弹回中间的问题。
- 失败重试：每张图片失败按 3s/6s/12s… 退避（最多 60s），累计 3 次后该资源在本次会话中跳过，并自动触发一次刷新；正常生成后清除失败记录。

### 验证（2026-12-22 15:00–15:04，隔离 profile + 正式 profile）

- 隔离实例（357 篇日记）：打开目录即显示 193 张缓存缩略图；所有可见条目 `getBoundingClientRect().height = 134`；`scrollHeight = 47850 = 357×134+12`，`clientHeight=605`，拖到底 `scrollTop=47245=max`，显示 `2026.1.1 周四 新年快乐！`（及 1.2–1.5），等待 3 秒后 `scrollTop` 不变、标题不变。
- 删除 `ef6cc466...`（此前日志中 decode 失败的 4096×3072 WebP）的缓存后重启测试：打开其所在笔记先出现 `thumbnail-placeholder`，约 0.75 秒内替换为 `img.thumbnail`，高度仍 134，`scrollTop` 不变。
- 正式 profile（357 篇日记）：`scrollHeight=47850`；滚到底显示 `2026.1.1`，`scrollTop=47053=max`（clientHeight 797）保持不变；未缓存卡片先显示占位块，3 秒内全部变成图片；插件日志无 decode 错误；自检 14/14 通过。
- 旧插件缓存备份：`work/notelist-thumb/backup/io.github.jackgruber.notelistpreview.before-thumbfix.jpl`；旧 asar 备份 `work/notelist-thumb/backup/app.asar-before-notelist-thumbfix-20261222.asar`；DB 备份 `work/notelist-thumb/backup/backup-before-notelist-thumbfix-20261222.sqlite`；插件 cache 备份 `work/notelist-thumb/backup/cache-io.github.jackgruber.notelistpreview-before-thumbfix-20261222/`。

### 重做 / 回滚

重做见 `work/notelist-thumb/patch-plugin-thumbs.mjs`、`patch-app-thumbs.mjs`、`build-app-asar.mjs`；回滚：停 Joplin，把旧 asar 和旧 `.jpl` 复制回去，删除（送回收站）profile 插件 cache，DB 设置 `itemSizeHeight` 改回 `106`，重启。

## 10. 2026-12-23 11:40 同步/资源晚到时的缩略图自动刷新

版本：`work/notelistpreview-syncfix.jpl`（sha256 `301F5837…`，源码 `work/notelistpreview-thumbfix-v2/`，补丁脚本仍是 `work/notelist-thumb/patch-plugin-thumbs.mjs`，输出目录改为 `work/notelistpreview-thumbfix-v2/`）；app.asar 无改动（沿用 `work/notelist-thumb/app-3.7.27-notelist-thumbfix.asar` 的运行时命令）。

### 症状与根因（2026-12-23 11:21–11:26 实测日志）

- 用户在手机端上传图片，桌面在 11:22:10 同步到日记 2026.12.22 的正文，卡片随即重绘；但 3 个图片资源元数据到 11:24:14 才建立、文件到 11:26:02–07 才落盘。卡片重绘时 `getResourcePreview` 拿不到资源记录（`hasImage=false`），不排队、不占位，也没有后续触发；缩略图直到手动切换卡片再次调用 `onRenderNote` 才生成（缓存文件时间 11:25:13，与切换动作吻合）。
- 另一个死路：若资源已存在但图片文件尚未下载，旧逻辑失败 3 次后把该资源在本次会话内永久跳过（`count>=3`），文件到位也不会再生成；`scheduleThumbRefresh` 的 early return 也会让较长的退避定时器压住更短的轮询。
- 缓存以本地 `updated_time` 作版本：同步完成下载时 Joplin 会更新本地 `updated_time`（如 11:21:13→11:26:07），已有缩略图会被误判过期重新生成。

### 修复（仅插件）

- 笔记正文里按图片语法（Markdown `![](:/id)` 与 `<img src=":/id">`）解析图片引用；当这些引用在 `notes/:id/resources` 里还查不到时，记 `hasMissing` 并每 10 秒调度一次可见卡片刷新（只对真正缺失的图片引用轮询，普通的 `:/noteId` 内部笔记链接不触发轮询；已用测试 profile 357 篇笔记校验，7 篇仅含笔记链接的笔记无误报）。
- 删除 `count>=3` 永久跳过；失败退避 3/6/12/24/30 秒封顶，卡片可见期间持续重试，资源文件到位后自动生成缩略图。
- `scheduleThumbRefresh` 改为“更早的截止时间优先”，短轮询不会被已有长定时器压住。
- 缩略图缓存版本改用 `user_updated_time`（缺失时回退 `updated_time`），资源查询 fields 增加 `user_updated_time`，避免本地同步元数据更新导致缓存失效；失败键仍用本地 `updated_time`，下载完成导致本地时间变化时会自然重置重试计数。
- 插件 init 注册 `joplin.workspace.onResourceChange` 与 `onSyncComplete`（若 API 存在），事件做 1 秒尾部防抖后触发刷新，覆盖仅资源变化/同步结束的场景；包装 try/catch，仅 verbose 记录失败。

### 验证

- 隔离实例 `work/notelist-thumb-test/profile`（357 篇日记，`--alt-instance-id notelist-thumb-test`，CDP 9337，使用 `D:\joplin-test-app-thumbfix`；该测试程序副本已于 2027-01-01 送回收站，需复测时按 `运维手册.md` 重新复制隔离程序）：把首条可见卡片 `2026.9.14 周一 又得上班` 的 3 张图片文件与缩略图缓存移出后启动，卡片显示占位块；插件日志记录同一资源连续 4+ 次 `ENOENT`（11:33:59、11:34:02、11:34:09、11:34:21、11:34:45，旧逻辑第 3 次后就会永久放弃）；11:34:49.98 放回 3 个 `.webp` 文件，不点击/不切换，11:35:02 卡片自动变为 `img.thumbnail`（f839…jpg，约 12 秒）；随后 977…jpg 也在 11:35:05 生成。
- 正式 profile：11:40:38 日志 `Starting plugin: io.github.jackgruber.notelistpreview`、11:40:39 onStart 完成；缓存 `cache/io.github.jackgruber.notelistpreview/index.js` sha256 `d9ca3d6b…` 与补丁源一致；41184 ping 200，同步已恢复。
- 备份：旧插件包 `work/notelist-thumb/backup/io.github.jackgruber.notelistpreview.before-syncfix-20261223.jpl`（sha256 `97ABD917…`，即 2026-12-22 thumbfix 版）；旧插件 cache `work/notelist-thumb/backup/cache-io.github.jackgruber.notelistpreview-before-syncfix-20261223/`、v1 缓存 `...-v1-20261223/`。
- 正则校验：`work/notelist-thumb-test/check-imgs.mjs` 对测试 profile 前 400 篇笔记（实际 357 篇）扫描，`withImages=350`、`withNoteLinksOnly=7`、`falsePositive=0`。
- 本轮经验与教训汇总：`经验心得.md` 第 15 节（同步时序、测试阈值、同步间隔语义、文档状态清理与后台启动坑）。

### 重做 / 回滚

- 重做：运行 `node work/notelist-thumb/patch-plugin-thumbs.mjs` 生成 `work/notelistpreview-thumbfix-v2/`；在源目录执行 `tar -cf ..\notelistpreview-syncfix.jpl index.js manifest.json webview.css index.js.LICENSE.txt locales`（不要用 zip）；停 Joplin，备份并替换 `JoplinProfile\plugins\io.github.jackgruber.notelistpreview.jpl`，移走 `JoplinProfile\cache\io.github.jackgruber.notelistpreview`（送回收站/移走），重启。
- 回滚：停 Joplin，把 `before-syncfix-20261223.jpl` 复制回插件文件，移走插件 cache，重启；app.asar 无需回滚。
- 注意：安装时曾先用临时计划任务启动（清除 DSH 继承的 `ELECTRON_RUN_AS_NODE` 才能启动成功）；临时任务 `DSH-JoplinRestart-Temp` 已删除。

## 11. 2026-12-29 卡片底部元数据：图片张数 + 笔记总占用（含图片附件）

版本：`work/notelist-meta-20261229/notelistpreview-meta.jpl`（v3 双图标版，源码 `work/notelist-meta-20261229/plugin/`，补丁脚本 `work/notelist-meta-20261229/patch-plugin-meta.mjs`，基于 `work/notelistpreview-thumbfix-v2/`；cache `index.js` sha256 `EEF141DB422243A14642A65F8A14547E55B8D0BC7572219B4280641D1E5F633A`）。

- 插件新增 `{{noteMeta}}` 占位符与 `getImageIds` / `getResourceFileMap` / `buildNoteStats` / `getNoteStats` / `formatNoteMeta`：正文唯一图片引用数 + 笔记大小 = **正文 UTF-8 字节 + 正文引用的图片附件文件大小**（B/KB/MB）；无图只显示正文大小；`title` 给出拆分（正文 X + 图片 Y）。输出 `.noteMeta.has-images > .noteMeta-images（svg.noteMeta-icon 图片图标 + `N 张`） + .noteMeta-size（svg.noteMeta-icon 软盘图标 + 大小）`；两个图标均为继承 currentColor 的内联单色 SVG，组间 8px、图标与文字 3px 间距。`{{noteMeta}}` 通过 `onRenderNoteCall` 提前计算并以增强后的 ctx 传入 firstLine/noteLine/lastLine 的占位符替换。
- 大小来源不依赖 `note_resources`（实测 2026 日记 2293 个正文图片引用，`note_resources` 只有 124 条）：主路径读 profile `resources/<id>.<ext>` 的 `statSync().size`；目录映射首次 `readdir`（36551 文件 15ms）并缓存；文件缺失时退回资源记录 `size`（无记录按 0）。`_noteStatsCache` 按 note id + user_updated_time 缓存；`onResourceChange` / `onSyncComplete` 防抖后清 stats 缓存与文件映射。缩略图路径复用原有 `notes/:id/resources` 查询（顺带 `size` 字段）、无资源引用时跳过查询，不增加额外 IPC 查询。
- DB 设置 `plugin-io.github.jackgruber.notelistpreview.lastLine` 改为 `{{updatedTime}} {{noteMeta}}`；插件设置说明的占位符列表加入 `{{noteMeta}}`。
- `userchrome.css`（及平面版 `variants/userchrome.flat-v9.css`）：`.note-list-item .content` 设为 `container-type: inline-size; container-name: noteCard`；`.lastLine` 改 flex，日期胶囊 `flex:0 0 auto`，`.noteMeta` 右对齐、可收缩 ellipsis。容器查询降级：`>195px` 完整；`150–195px` 有图时只留图片图标 +「N 张」、无图仍留软盘图标 + 大小；`≤150px` 隐藏整个 meta。
- 重负载性能（364 篇 2026 日记文件夹、2293 张占位图片、预热缩略图缓存、CDP 实测；脚本 `work/notelist-meta-20261229/run-bench.mjs`，结果 `bench-baseline.json` / `bench-meta-total*.json`）：刷新事件 1.6s 内 97/97 帧、平均 16.7ms、最大 16.8–17.0ms、无 >50ms 帧（基线 16.8–17.1ms / 0 帧）；6 张可见卡片插件 `onRenderNoteCall` 总耗时 0.165–0.224s（基线 0.146–0.297s）；卡片高度全部 134px、`scrollHeight=48788=364×134+12`、`.lastLine` 无横向溢出。
- 总大小核算：测试 profile 首卡 `46 张图 · 17 KB`（正文 14688 B + 占位图 2944 B = 17632 B），正式真实文件为 44,694,694 B → 应显示 `46 张图 · 42.6 MB`。
- 验证：Chrome 无头 `layout-test.html` 七档卡片宽度 × 三组 meta 无横向溢出；隔离 Joplin 实例（复制正式 DB、`sync.target=0`、CDP 9361–9363）验证 meta、总大小、窄宽度降级和刷新/切换性能；正式实例重启后 ping 200、插件 onStart 完成、cache hash 一致。
- 回滚：停 Joplin，恢复 `work/notelist-meta-20261229/backup/io.github.jackgruber.notelistpreview.before-meta-total.jpl` 与 `backup/cache-before-meta-total`，DB lastLine 改回 `{{updatedTime}}`，`userchrome.css` 回退到不含 `.noteMeta` 的版本，重启。

详细记录：`work/notelist-meta-20261229/README.md`。
