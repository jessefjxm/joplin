# PC 端「创建无图副本」

2026-12-23。在笔记列表右键菜单的「创建副本」下面新增「创建无图副本」（英文 `Duplicate without images`），复制时去掉正文里的图片，方便复制模板。不改数据库结构、同步配置和 profile 设置。

## 行为

- 右键选中一篇或多篇笔记 →「创建无图副本」：副本沿用普通副本的标题规则（`%s - 副本` + 唯一标题）、父子关系、标签、待办/收藏等字段；复制完自动选中并打开最后创建的副本（与「创建副本」一致）。
- 副本正文中移除：
  - HTML `<img ...>` 标签（大小写不敏感，含 `width` 等属性和自闭合）；
  - Markdown 图片语法 `![alt](url)`（包括 `:/资源ID`、本地路径、`data:` 等）；
  - 引用式 Markdown 图片 `![alt][ref]`（引用定义行保留，未使用无影响）。
- 保留：正文其余内容、标题、备注链接 `[文字](:/笔记ID)`、普通资源附件链接 `[文件](:/资源ID)`（不是 `<img>`/图片语法）、表格、清单、标签。
- 不清除代码示例：``` / ~~~ 围栏代码块和行内反引号 `` `...` `` 内的 `![...](...)`、`<img>` 原样保留。
- 原地原文不变；副本不复制资源文件本身（`Note.duplicate` 默认不复制资源）；新正文不再引用图片资源。
- 菜单项可用性与「创建副本」一致（跟随 `duplicateNote` 的 `!noteIsReadOnlyShare` 条件），沿用复制图标。

## 名称

- 中文菜单：**创建无图副本**
- 英文 key：`Duplicate without images`（无中文环境时回退显示英文）
- 中文翻译已加入 `main-html.bundle.js` 内嵌 `zh_CN` 表：`"Duplicate without images":["创建无图副本"]`

## 实现

改共享解包树 `work/app-3.7.27-trailing-src`，两处：

1. `utils/window/eventHandlerOverrides.js` 末尾追加 `/* joplin-strip-images-from-body v1 */` 脚本，暴露：
   - `window.__joplinStripImagesFromBody(body)`：按行扫描，跳过围栏代码块；同一行内跳过反引号代码段；其余片段删除 `<img ...>`、`![...](...)`、`![...][...]`；保留原有换行符（CRLF/LF）。
2. `main-html.bundle.js`：
   - `zh_CN` 表增加 `Duplicate without images` → `创建无图副本`；
   - `NoteListUtils` 上下文菜单在 `duplicateNote` 项后插入新菜单项 `id: duplicateNoteWithoutImages`，点击时对每个选中笔记调用 `Note.duplicate(noteId, { uniqueTitle, changes: { body: 去掉图片后的正文 } })`，然后 `dispatch` `NOTE_SELECT` + `NOTE_SORT` 打开最后副本；
   - 右键菜单图标映射中把 `duplicateNoteWithoutImages` 映射到 `image-off` 图标（图片符号带斜杠，与「创建副本」的 `copy` 区分；图标数据 2026-12-23 23:25 加入，见 `work/duplicate-icon-2026-12-23/README.md`）。

脚本/文件：

- `patch-duplicate-without-images.mjs`：幂等应用上述两处改动；备份在 `backup/`（`main-html.bundle.js.before-duplicate-without-images`、`eventHandlerOverrides.js.before-strip-images`）。
- `strip-images-helper.js`：注入 `eventHandlerOverrides.js` 的完整去图片脚本。
- `build-asar.mjs`：从共享树重打包 `app-3.7.27-duplicate-without-images.asar`，并校验与当时正式包的文件列表一致（7,653 条，无增删）。
- `build-report.json`：产物 sha256 / 大小。

## 验证

### 去图片函数（Node 沙箱）

输入同时包含 `![](:/id)`、`![alt](:/id2 "t")`、`<img src=":/id3" width="120" />`、行内代码 `` `![code](:/keep)` ``、围栏代码块里的 `![in fence](:/keep2)` 和 `<img src=":/keep3">`、笔记链接、本地路径图片 `![](/tmp/local.png)`、CRLF 换行：输出保留了行内代码、围栏代码、笔记链接和 CRLF，其余图片语法与 `<img>` 全部移除。

### 隔离测试实例（2026-12-23 22:53）

独立程序副本 + 独立 profile（`sync.target=0`，不连正式数据）+ `--alt-instance-id` + CDP 9345：

- 用插件数据 API 创建测试笔记「无图副本测试」，正文含上述多种图片写法、行内代码和笔记链接。
- 在笔记列表项上派发 `contextmenu` 事件并截获菜单：菜单中「创建副本」后紧跟「创建无图副本」，`enabled: true`，id 为 `duplicateNoteWithoutImages`。
- 调用菜单项 `click()`：新副本 id `fcd271b8…`，标题 `无图副本测试 - 副本`，列表置顶，`selectedNoteIds` 指向副本，编辑器标题输入为副本标题。
- 通过插件 API 读取副本正文：`<img ...>`、`![](:/id)`、`![alt](:/id)`、`![](/tmp/local.png)` 均已移除；行内代码 `` `![inline code](:/x)` `` 与笔记链接保留；原笔记正文逐字未变。

### 正式安装

- 安装前正式 `app.asar` 备份：`backup/app.asar-before-duplicate-without-images-20261223.asar`（sha256 `87d78c08…`，含 editor 第 8 版与 `duplicate-open-copy`）。
- 新包 `app-3.7.27-duplicate-without-images.asar` sha256：`87d1949401ea2c524c567c06d8f0d618e3df7e1fd3b6d6664f8aa934a7112ab3`（229,424,219 字节）。
- 2026-12-23 22:53 已安装到正式 `D:\Program\Joplin\resources\app.asar`；Joplin 重启后 `41184/ping` 返回 200，插件启动正常；`check-local-mods` **24/24** 通过。
- 同时备份数据库和设置：`backup/database-before-duplicate-without-images-20261223.sqlite`、`backup/settings-before-duplicate-without-images-20261223.json`。
- `work/local-mods/registry.json` 新增 `duplicate-without-images` 项，`knownGoodAsarSha256` 更新为 `87d19494…`。

## 限制

- 只覆盖桌面端笔记列表右键菜单；手机端没有该入口。
- 只识别 `<img>` 与 Markdown 图片语法。`[文件](:/资源ID)` 这类「图片作为普通附件链接」、Markdown 引用式图片定义行、HTML `<pre>`/`<code>` 内的 `<img>` 不做特殊处理（后两者在纯 Markdown 笔记中少见）。
- 去图后原来的图片位置会留下空行/空段落，不自动合并空行，避免误删用户模板中的空行。
- 多选时与「创建副本」一样打开最后创建的副本（本次重点验证单篇；循环逻辑相同）。
- Joplin 本体更新会覆盖 `app.asar`；升级后按 `patch-duplicate-without-images.mjs` → `build-asar.mjs` 重做，并确认 `eventHandlerOverrides.js` 的 helper 仍在。
- 回滚：停 Joplin，把 `backup/app.asar-before-duplicate-without-images-20261223.asar` 覆盖回 `D:\Program\Joplin\resources\app.asar`，重启并确认 `41184/ping` 返回 200（会同时撤掉本功能，其他补丁保留）。
