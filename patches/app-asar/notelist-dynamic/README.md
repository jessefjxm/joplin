# Note list (Preview) 动态高度 + 中文摘录修复（Joplin 3.7.27）

> 适用：`D:\Program\Joplin`（profile `D:\Program\Joplin\JoplinProfile`）。
> 状态：2026-12-21 已安装到正式 Joplin，并重启验证。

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
