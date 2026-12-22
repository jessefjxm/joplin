# 搜索范围切换（Joplin 桌面端，2026-12-21）

> 适用：`D:\Program\Joplin`（profile `D:\Program\Joplin\JoplinProfile`），Joplin 3.7.27。
> 状态：**2026-12-21 19:35 已安装到正式 Joplin 并重启**；新实例 API 200，插件正常启动，界面中已显示新按钮。

## 1. 功能

- 搜索框左侧新增一个范围按钮，显示当前范围：`全局` 或 `当前笔记本`。
- **全局**：和原生搜索一致，搜索所有笔记本。
- **当前笔记本**：只搜索当前选中的笔记本，以及它的所有子笔记本（递归）。结果仍由 Joplin 原生搜索、排序、高亮和结果列表渲染。
- 作用域按**笔记本 ID** 精确匹配，不按标题，所以同名笔记本不会串（测试数据里有 28 组同名笔记本）。
- 搜索框里的文字保持用户原文：**不会**自动插入 `notebook:` 之类的过滤语法。`any:1`、手动写的 `notebook:`、复制/保存搜索文本都不受污染。
- 搜索已激活时切换范围，会按原来 500ms 防抖重新执行当前搜索。
- 范围选择保存在 `localStorage` 的 `joplin.searchScope`（`folder` / `global`），默认 `global`。
- 当前不在笔记本视图（标签、智能筛选、回收站）时，按钮禁用并回退为全局搜索；回收站不能作为作用域。
- 仅桌面端；手机端没有改动。

## 2. 实现方式

只改 `app.asar` 里的两个文件：

1. `main-html.bundle.js`
   - SearchBar 增加 3 个状态（保存范围偏好、当前笔记本 ID/标题）、一个切换回调和一个按钮；搜索记录在既有但原先未使用的 `query_folder_id` 字段中保存作用域笔记本 ID。
   - `query_pattern` / `title` 仍是用户的查询原文。
   - GUI 读取搜索结果时，把 `p.query_folder_id` 传给 `SearchEngineUtils.notesForQuery` 的 options；后者再把 `folderId` 传给 `SearchEngine.search`。
   - `SearchEngine.search` 在合并完 FTS、OCR、语义等所有结果后，用递归 CTE 取出笔记本及其所有后代的 ID，仅保留 `parent_id` 在其中的结果。
   - 搜索框原先把 3 个 hook 写在 `return (useEffect(...), useEffect(...), useEffect(...), JSX)` 逗号表达式里；补丁先把它们改成普通语句，再追加范围相关 hook 和最终 `return`，否则组件会 return undefined。
2. `style.min.css`
   - 追加范围按钮样式；用 Joplin 的 `--joplin-background-color3`、`--joplin-selected-color`、`--joplin-color`、`--joplin-border-color4` 等主题变量，浅色/深色主题都已看截图。
   - `.search-bar > .search-input` 改为可收缩，按钮固定 `min-width: 86px`，避免 `全局` / `当前笔记本` 切换时输入框跳动。

### 为什么不用查询语法里的 `notebook:` 过滤

Joplin 3.7.27 的 `notebook:` 查询按**标题 LIKE** 匹配（以及递归子笔记本），无法区分同名笔记本；另外在实际代码里 `any:1` 和 `notebook:` 组合在 FTS 搜索路径下会生成 `unable to use function MATCH in the requested context`，直接返回 0 条。把作用域做成搜索结果后的精确 `parent_id` 过滤，可以同时避开这两个问题，并保留 OCR 结果、`any:1` 语义和用户查询文本原貌。

## 3. 产物与备份

| 用途 | 路径 |
|---|---|
| 已安装 `app.asar`（sha256 `8afeb094…30fb`） | `D:\Program\Joplin\resources\app.asar` |
| 生成好的新 `app.asar` | `work/app-3.7.27-search.asar` |
| 补丁脚本 | `work/search-scope/patch-search-scope.mjs` |
| 重打包脚本 | `work/search-scope/build-search-scope-asar.mjs` |
| 当前已解包并打补丁的源码树 | `work/app-3.7.27-search-src/`（文件数 6354，unpacked 50） |
| 补丁前 `app.asar` 备份（含 note-list 动态高度/翻译补丁） | `work/search-scope/backup/app-3.7.27-before-search-scope-20261221.asar`（sha256 `15240436…b9d18`） |
| 安装时 `app.asar` 备份 | `work/search-scope/backup/app-3.7.27-before-search-scope-install-20261221-193442.asar` |
| 安装时 DB / settings 备份（停 Joplin 后复制） | `work/search-scope/backup/database.sqlite-before-search-scope-install-20261221-193442`、`settings.json-before-search-scope-install-20261221-193442` |
| 补丁与构建报告 | `work/search-scope/patch-report.json`、`work/search-scope/build-report.json` |
| 源码基线备份（补丁前） | `work/search-scope/baseline/main-html.bundle.baseline.js`、`style.baseline.css` |

`build-search-scope-asar.mjs` 会检查新包的 6354 个条目 / 50 个 unpacked，核对相对安装前 asar 没有增删文件（只应改 `main-html.bundle.js` 和 `style.min.css`）。

## 4. 验证

在隔离实例上验证（独立的临时程序目录、独立 profile（来自 `doc-colors-test/profile` 的副本）、独立 `--user-data-dir`、CDP 端口 9334；同步配置为无同步）。测试结束后已关闭测试实例和 9334 端口。

通过 CDP 驱动真实渲染进程，结果证据：

- **全局 → 当前笔记本**：在 `钛易` 笔记本搜 `http`，全局 366 条；切到当前笔记本后 8 条，`query_pattern` 仍是 `http`、`query_folder_id` 为当前笔记本 ID。8 条结果的 `parent_id` 全部是该笔记本；全局结果里出现了另一个同名 `钛易` 笔记本 `da2679…`，当前笔记本结果没有它。（`work/search-scope/final-folder-http-results.json`）
- **递归**：在 `【3】记录：游戏体验`（124 个子笔记本）搜 `game`，当前笔记本范围 22 条；结果分布在 6 个后代笔记本（深度 2–3），根笔记本自身不在结果 parent 列表中，说明子笔记本递归生效。（`work/search-scope/final2-game-results.json`）
- **`any:1`**：同一笔记本搜 `any:1 game http`，当前笔记本 73 条、全局 356 条；73 条全部落在当前笔记本子树内，没有泄漏。（`work/search-scope/final2-any-results.json`）
- **切换不会污染查询**：搜索中点击切换，`query_pattern` 始终是用户文本；只有 `query_folder_id` 在变。
- **无笔记本上下文**：标签 / 回收站视图下按钮禁用、文本显示 `全局`、搜索请求 `query_folder_id` 为 null。（回收站测试通过派发 `FOLDER_SELECT` 到回收站 ID 验证）
- **跨重启保留**：将 localStorage 设为 `folder` 重启测试实例后，选中笔记本时按钮仍为 `当前笔记本`。
- **浅色 / 深色主题**：两种主题下按钮文字、图标均可读；深色截图 `final-ui-dark-crop.png`，浅色截图 `final-ui2-crop.png`。
- **正式实例**：替换 `app.asar` 后由 `JoplinAutoStart.vbs` 重启，API 返回 200，日志出现全部插件启动记录；桌面截图中搜索框左侧已显示 `全局` 按钮（因包含个人笔记截图，没有留在工作区）。正式 profile 未用 CDP 再跑结果断言，但使用的就是上面已测的同一份 asar。

### 测试脚本 / 证据文件

- `work/search-scope/launch-test.ps1`：临时隔离实例启动参数（仅测试用；正式实例不要用它）。
- `work/cdp-test.mjs`、`work/search-scope/cdp-debug.mjs`：CDP eval / 截图 / 控制台错误捕获。
- `work/search-scope/store-state.js`、`store-results.js`：读取测试实例 Redux 状态里的 search record 和结果。
- `work/search-scope/final-ui2.png`、`final-ui2-crop.png`、`final-ui-dark.png`、`final-ui-dark-crop.png`：界面验证截图。
- `work/search-scope/final2-game-results.json`、`final2-any-results.json`、`final-folder-http-results.json` 等：结果集证据（含笔记 ID / parent_id）。

## 5. 重新应用（Joplin 本体更新后）

Joplin 更新会替换 `app.asar`，本补丁和之前的 zh_CN 翻译、Note list 动态高度补丁都会丢。顺序：

1. 先按 `work/notelist-dynamic-README.md` / `运维手册.md` 第 5 节重新应用翻译和 Note list 动态高度补丁。
2. 停 Joplin，备份当前 `D:\Program\Joplin\resources\app.asar`。
3. 从当前已打好前述补丁的 `app.asar` 解出完整源码树到 `work/app-3.7.27-search-src`（干净目录；已有同名目录先移走/回收）：
   ```bash
   cd /d/工作综合区/_tmp/asartool
   node -e "const a=require('@electron/asar'); a.extractAll('D:/Program/Joplin/resources/app.asar','D:/工作综合区/joplin-migration/work/app-3.7.27-search-src')"
   ```
4. 应用搜索范围补丁并检查语法：
   ```bash
   cd /d/工作综合区/joplin-migration
   node --check work/search-scope/patch-search-scope.mjs
   node work/search-scope/patch-search-scope.mjs
   node --check work/app-3.7.27-search-src/main-html.bundle.js
   ```
   任一旧字符串匹配不到会报错退出；不要跳过。脚本不是幂等的，重跑前先从干净解包恢复。
5. 打包并核对：
   ```bash
   node work/search-scope/build-search-scope-asar.mjs
   ```
   预期 6354 条目 / 50 unpacked、无增删条目；产物 `work/app-3.7.27-search.asar`。
6. 停 Joplin，备份并替换 `D:\Program\Joplin\resources\app.asar`；用启动目录的 `JoplinAutoStart.vbs`（或临时计划任务调用）重启，确认 API 200、插件启动日志正常。
   注意：从 DSH 会话直接启动的长期 Joplin 会挂在 DSH 进程树下；临时计划任务/启动项是已踩过的可靠方式。

如果 Joplin 版本升级后 `main-html.bundle.js` 的字符串变了，补丁脚本会明确失败；需要按新版本重新定位 SearchBar / `notesForQuery` / `SearchEngine.search` 的对应片段。

## 6. 回滚

停 Joplin 后，把 `work/search-scope/backup/app-3.7.27-before-search-scope-20261221.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，再通过启动项/计划任务重启即可。这个备份已包含安装前的 zh_CN 翻译和 Note list 动态高度补丁。回滚不需要改数据库；`localStorage` 里的 `joplin.searchScope` 留着也不会影响没有该补丁的界面。

## 7. 已知限制

- 只做了桌面端；手机端的原生搜索页没有接入这个范围切换。
- 按钮占 `min-width: 86px`，在很窄的笔记列表列宽下会挤窄搜索输入框；可以拖宽笔记列表。
- 作用域只在 UI 搜索结果列表中生效；数据 API `/search`、AI 搜索等绕过 GUI 的入口仍是全局搜索。
- 在标签/智能筛选/回收站视图下无法使用当前笔记本范围，自动回退为全局。
- 当前是本地 `app.asar` 补丁，Joplin 更新会覆盖；需要重新应用。
