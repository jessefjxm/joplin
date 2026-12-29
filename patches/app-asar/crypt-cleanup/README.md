# `.crypted` E2EE 上传缓存定时清理（2026-12-28）

## 问题

Joplin 3.7.27 开启 E2EE 后，上传每个资源时会先在 `JoplinProfile/resources/`
生成 `<id>.crypted`（JED 格式，约明文的 4/3 大小），上传完成后**不会删除**
（上游 issue #9093；新版本才修复）。100 多天前的首次全量上传累计留下
36,357 个文件、50.23 GB，而真实资源只有 37.58 GB（WebP 32.02 + JPG 5.52
+ 其他 0.05）。2026-12-28 手动清理后资源目录回到 37.58 GB。

`resources.encryption_blob_encrypted = 1` 表示该资源的 blob 仍以加密形式存在、
需要保留 `.crypted`；本库 36,331 个资源全部为 0，所以这些 `.crypted` 都是可
删除的缓存。Joplin 下次上传对应资源时会按需重新加密生成。

## 实现（app.asar 本地补丁 `crypted-cleanup`）

- 标记：`/* joplin-crypted-cleanup v1 */`，方法 `joplinCleanupStaleCrypted_`。
- 挂载点：`ResourceService.maintenance()` 尾部。Joplin 的
  `ResourceService.runInBackground()` 会在启动约 30 秒后调用一次 maintenance，
  之后每 4 小时调用一次，因此无需另起计划任务，对所有启动方式（启动目录 VBS、
  手动 `Start-Process`）都生效。
- 删除条件（全部满足）：
  1. 文件在 `Resource.baseDirectoryPath()`（`resources/`）下，文件名以 `.crypted`
     结尾且不是目录；
  2. 去掉 `.crypted` 后的 id **不在** `SELECT id FROM resources WHERE
     encryption_blob_encrypted = 1` 结果中（无 DB 行的孤儿也算可删）；
  3. 文件 mtime 早于 now - 30 分钟（避免删掉正在上传、刚生成的临时文件；
     mtime 缺失时保守跳过）。
- 每次删除逐文件 `fsDriver().remove()`，失败只跳过该文件；成功时记日志：
  `ResourceService: cleaned N stale .crypted cache file(s), X bytes`。
- 不修改 DB、不改同步/E2EE 设置、不动明文资源。

### 为什么挂在 maintenance 而不是外部计划任务

- 外部计划任务只能在 Joplin 停止时安全清理，而正式 Joplin 通常常驻；
- maintenance 由 Joplin 自己调度，且 30 分钟 mtime 门槛避免与正在进行的上传
  竞争；启动 30 秒后，最近一次同步的 `.crypted` 早已超过 30 分钟。
- 每次 maintenance 会 `readDirStats` 扫一遍 resources 目录（约 3.6 万文件，
  仅在存在 `.crypted` 时才进入删除循环；4 小时一次，开销可接受）。

## 构建与安装（当前版本 Joplin 3.7.27）

```powershell
# 1) 从当前 app.asar 解包（解包目录用纯 ASCII 路径更稳）
#    @electron/asar 位于 D:\工作综合区\_tmp\asartool
# 2) 打补丁并打包
$env:CRYPT_SRC = '<解包目录>'
node work/crypt-cleanup-20261228/patch-crypt-cleanup.mjs
$env:CRYPT_DEST = 'work/crypt-cleanup-20261228/app-3.7.27-crypted-cleanup.asar'
node work/crypt-cleanup-20261228/build-asar.mjs
```

`build-asar.mjs` 固定使用与正式包一致的
`unpackDir: {node_modules/keytar,node_modules/onnxruntime-node,node_modules/sqlite-vec-windows-x64,node_modules/sqlite3}`，
并核对打包前后文件清单无增删。

安装：停 Joplin → 备份现有 `resources/app.asar` → 复制新 asar 覆盖 →
清除 `ELECTRON_RUN_AS_NODE` 后启动 → 等约 30–40 秒看 maintenance 日志。
**升级 Joplin 后**：按 `本地魔改事项.md` 重新对当前版本解包并打补丁（搜索字符串
基于 3.7.27 的 minified bundle，新版本需重新确认 `ResourceService.maintenance`
和标识符 `UV`/`$tt` 是否仍在同一作用域）。

## 验证

隔离 profile（`doc-colors-test/profile` 副本，131 MB DB，已把 `sync.target`
设为 0、`clipperServer.autoStart=false`；复制 4 个合成缓存文件）：

| 用例 | 结果 |
|---|---|
| 旧文件（2 天前），DB 行 `encryption_blob_encrypted=0` | 已删除 |
| 旧孤儿文件（无 DB 行） | 已删除 |
| 旧文件，DB 行 `encryption_blob_encrypted=1` | 保留 |
| 新文件（mtime 当前），DB 行 `encryption_blob_encrypted=0` | 保留 |

隔离实例启动约 40 秒后日志：
`ResourceService: cleaned 2 stale .crypted cache file(s), 34 bytes`；
目录里只剩 `fresh` 和 `flag=1` 两个文件。

正式环境验证：安装新 asar 后，在正式 profile 放入一个 3 天前的自建孤儿
`ffffffffffffffffffffffffffffffff.crypted`，重启 30+ 秒后：
- 日志 `ResourceService: cleaned 1 stale .crypted cache file(s), 21 bytes`
- 该文件已不存在；其余 `resources` 仍为 36,331 个明文资源、0 个 `.crypted`
- 插件启动正常、Backup 仍为 disabled、同步 `Operations completed` 为空

正式 asar：
- 安装前：`13f94004f66fc4f835d2818af54a977d7a584fced3a760ae3f1d5aa73ca37c50`
- 安装后：`018249beee54222666093b437035f069397357280778dd43f447934b4ae9d660`

`node work/local-mods/check-local-mods.mjs`：31/31 通过（新增 `crypted-cleanup`）。

## 文件

- `patch-crypt-cleanup.mjs`：向解包树 `main-html.bundle.js` 注入方法并替换 `maintenance()`
- `build-asar.mjs`：重新打包 + 清单核对（`CRYPT_SRC` / `CRYPT_DEST` 可覆盖）
- `patch-report.json` / `build-report.json`：构建记录
- `backup/app.asar-before-crypted-cleanup-20261228.asar`：安装前 app.asar 回滚备份
- `app-3.7.27-crypted-cleanup.asar`：可重新安装的构建产物
- `test-evidence.txt`：隔离测试与正式验证的日志摘录

## 回滚

停 Joplin，把 `backup/app.asar-before-crypted-cleanup-20261228.asar` 复制回
`D:\Program\Joplin\resources\app.asar`，重启。回滚只会去掉自动清理，不会恢复
已删的 `.crypted`（它们只是缓存，Joplin 会在上传时重新生成）。

## 清理

测试用的临时解包树、测试程序副本、隔离 profile、userdata 已在交付前移入回收站；
`work/crypt-cleanup-20261228/` 只保留脚本、报告、备份和验证证据。
