# 搜索索引定时自愈（2026-12-24）

针对 2026-12-24 发现的“搜索索引缺 2,984 篇笔记”问题，给桌面端 `app.asar` 增加内置的定时扫描/修复，避免再次静默漏索引。它不是外部计划任务，也不依赖同步：补丁修改的是 Joplin 渲染进程里的 `SearchEngine`。

## 行为

- 在 `SearchEngine.syncTables_()` 末尾增加一次幂等自愈检查；该检查最多每小时跑一次（首次在启动后 `scheduleSyncTables` 的 10 秒延迟后运行，此后启动/同步/编辑触发的 `syncTables_` 如果距离上次不足 1 小时就跳过）。
- 另加一个 1 小时定时器（`joplinScheduleSelfHeal_`）：即使 Joplin 长时间没有同步、编辑等触发事件，也会唤醒 `scheduleSyncTables()`，保证检查周期性发生。`destroy()` 时清理定时器。
- 每次检查做三件事：
  1. **补缺失行**：活跃、可索引（`deleted_time=0`、`is_conflict=0`、`encryption_applied=0`、`is_locked=0`）但不在 `notes_normalized` 的笔记，按当前笔记内容重新归一化并插入。
  2. **修元数据漂移**：在 `notes_normalized` 中但 `user_created_time` / `user_updated_time` / `is_todo` / `todo_completed` / `todo_due` / `parent_id` / `latitude` / `longitude` / `altitude` / `source_url` 与 `notes` 不一致的笔记，删旧行并按当前内容重建。
  3. **删残留行**：`notes_normalized` 中对应笔记已不在活跃可索引集合（比如已删除/冲突/加密/锁定）的行，从 `notes_normalized` 删除，FTS 触发器会同步清理。
- 修复时写一条 info 日志：`SearchEngine: self-heal repaired N note(s) (missing M, metadata drift D) and removed O stale row(s)`；没有需要修的内容时不写日志，避免噪音。
- 不新增数据库表/列，不改 `item_changes`，不改同步/E2EE，不改搜索范围逻辑。

### 能覆盖和不能覆盖的

- **能覆盖**：某篇笔记从未进索引（本次的 2,984 篇）、索引里残留了已删除/不可索引笔记、索引行元数据（如时间/父笔记本等）和 `notes` 不一致。
- **不能覆盖**：只改了 `notes.title` 或 `notes.body` 却保持所有元数据（尤其 `updated_time`/`user_updated_time`）不变的外部直接 SQL 修改。Joplin 正常保存笔记会产生 `item_changes` 并由原增量流程更新；直接 SQL 修正文（例如本工作区的日记表格/空行/标题修复脚本）仍建议之后手动重建索引。自检只能通过重新归一化全部 1.2 万篇笔记发现这种漂移，日常每小时做成本过高，因此没有纳入。

## 实现

只改 `main-html.bundle.js` 里的 `SearchEngine` 类（标记 `/* joplin-search-index-selfheal v1 */`）：

- `joplinScheduleSelfHeal_()`：1 小时 `setTimeout`，到点调用 `scheduleSyncTables()`；`destroy()` 中清理。
- `joplinSelfHealNotesIndex_()`：按 1 小时间隔做上述三条检查；重索引用现有的 `normalizeNote_()` 和与 `doInitialNoteIndexing_()` 相同的 13 字段 `notes_normalized` 插入，复用 `AEe.default.modelSelectAll` 与 `AEe.default.escapeIdsForSql`，每批 100 篇走 `transactionExecBatch`。
- `syncTables_()` 开头挂定时器，末尾在 `Updated FTS table` 日志前 `await` 自愈检查；异常会被捕获并写 `SearchEngine: self-heal error:`，不会阻塞本次 FTS 更新结束。

补丁脚本：`work/search-index-selfheal-20261224/patch-search-index-selfheal.mjs`  
打包脚本：`work/search-index-selfheal-20261224/build-asar.mjs`

## 产物与正式安装

- 补丁前正式 `app.asar` 备份：`backup/app.asar-before-search-index-selfheal-20261224.asar`（sha256 `27d05b4f…`，即 2026-12-23 23:21 版；同时备份了 DB/settings；DB/settings 本次安装没有改）。
- 最终包：`work/search-index-selfheal-20261224/app-3.7.27-selfheal.asar`，sha256 `13f94004f66fc4f835d2818af54a977d7a584fced3a760ae3f1d5aa73ca37c50`，229,428,560 字节，`filesOld=7653 / filesNew=7653`，无增删条目；`app.asar.unpacked` 与正式目录 50 个文件逐字节一致。
- 2026-12-24 09:51 正式安装到 `D:\Program\Joplin\resources\app.asar`，通过启动目录的 `JoplinAutoStart.vbs`（临时计划任务）正常启动；`/ping` 返回 200；`check-local-mods` 27/27；正式 DB：`notes_normalized`/`notes_fts` 均 11,998，活跃缺失 0、残留行 0；API 搜 `2026.12.13` 仍命中「2026.12.13 周日 干点啥呢」。正式实例未开远程调试端口。
- 本地魔改登记：`work/local-mods/registry.json` 的 `search-index-selfheal`；`check-local-mods` 检查上述标记。
- 重做（Joplin 升级后）：从当前 `app.asar` 解包到独立目录，运行 `SELFHEAL_SRC=<dir> node work/search-index-selfheal-20261224/patch-search-index-selfheal.mjs`，再 `SELFHEAL_SRC=<dir> SELFHEAL_DEST=<out.asar> node work/search-index-selfheal-20261224/build-asar.mjs`；替换前备份。

## 验证

### 隔离测试（短间隔包 15 秒）

测试包：`app-3.7.27-selfheal-test.asar`，sha256 `f326ce8c478b3729ec88e08786d37af1c879106848915dc188b45fd50f695416`，仅把间隔从 3600000 改成 15000，其他与正式包一致。测试程序副本 `D:\Program\Temp\joplin-selfheal-test-app-20261224`、测试 profile `D:\Program\Temp\joplin-selfheal-test-profile-20261224`（DB 为正式库快照，`sync.target=0`、`clipperServer.autoStart=false`、无正式资源目录，未连接任何同步目标）。

1. 启动前在测试库模拟：
   - 从 `notes_normalized` 删 5 篇：`f755d6d11b2f44faae728a73aa931bb3`（2026.12.13 日记）、`79e9adb00f6945cc85824be7fc535755`、`495508016a91428b81b61956166dbf23`、`00089d4d9eb642608fa27bae27c9bbb4`、`000f2521744a4ead8d930c56602fa441`；
   - 插入 1 行孤儿索引 `00000000000000000000000000000000`；
   - 把 1 篇已有笔记 `6ae9a2bfaf944c70915d41ffb23d0558` 的 `notes.user_updated_time` 加 1（制造元数据漂移）。
2. 启动测试实例，10 秒后启动同步的 `syncTables_` 触发自愈，日志：
   ```
   2026-12-24 09:48:02: SearchEngine: self-heal repaired 6 note(s) (missing 5, metadata drift 1) and removed 1 stale row(s)
   ```
   之后测试库：`notes_normalized=11998`、`notes_fts=11998`，缺失 0、孤儿 0、漂移 0，`f755...` 重新在索引中。（证据：`test-selfheal-log-lines.txt`）
3. 保持测试实例运行，直接用 SQLite 删除 `notes_normalized` 中的 `174914df59ab4017b7b0ffc0d8cdc55a`，不触发任何 Joplin 写操作；等待定时器后，日志：
   ```
   2026-12-24 09:50:30: SearchEngine: self-heal repaired 1 note(s) (missing 1, metadata drift 0) and removed 0 stale row(s)
   ```
   该行被自动补回，`notes_normalized`/`notes_fts` 回到 11,998。（25 秒内完成；测试包定时器 15 秒 + `scheduleSyncTables` 10 秒延迟）
4. 测试实例已停止；正式实例另外验证（见上）。

### 正式实例

- 启动日志无 `self-heal error`；因为没有缺失，正式启动后的首次自愈不会打印修复行。启动后 `Updated FTS table` 增量插入 0、删除 0。
- 安装/自检/索引查询结果见「产物与正式安装」。

## 回滚

停 Joplin，把 `backup/app.asar-before-search-index-selfheal-20261224.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启并确认 `/ping` 200、`check-local-mods` 通过（回滚后新 mod 会报缺失，属预期；需要同时移除/注意 registry 中该项）。本补丁不改 DB，因此回滚不需要恢复数据库。
