# 2026-12-23 晚：同步提速、编辑后 15 秒同步、手机同步间隔调整

## 根因

- WebDAV 远端 56,070 个文件；DUFS 对 PROPFIND 返回 21,256,286 字节 XML。
- Caddy 之前没有压缩，21 MB 走服务器 5 Mbps 出方向导致每次列表约 49 秒；PC 单轮同步 57–117 秒，手机 79 秒。
- 60 秒同步间隔小于单轮耗时，所以两端实际在连续同步。21 MB XML 下载/解析期间还会占住 JS 线程，搜索索引更新（本来只需几十毫秒）被连带拖到 39–70 秒，看起来像搜索索引卡顿/手机卡死。

## 服务器端（已做）

- 在服务器 Caddy 的 WebDAV `handle` 内加入 `encode zstd gzip`，其余路由、TLS、DSH Remote 不变。
- 备份：`C:\DSHRemote\backup\Caddyfile.before-compress-20261223`；执行脚本：`C:\DSHRemote\backup\enable-caddy-compress.ps1`。
- 验证（本地 `propfind-test.mjs`，只输出统计，不输出凭据）：
  - 改动前：status 207，无 Content-Encoding，21,256,286 bytes，49.3 秒。
  - 改动后：status 207，`Content-Encoding: gzip`，解压后仍 21,256,286 bytes，**9.1 秒**。
- PC 单轮同步从 57–117 秒降到 **17–18 秒**（重启后首轮 45 秒，之后稳定）；手机单轮从 79 秒降到约 **35 秒**。
- DSH Remote：Caddy reload 后 `/health` 正常，Host 插件 `online=true`。
- 回滚：把备份 Caddyfile 覆盖回 `C:\DSHRemote\caddy\Caddyfile`，然后 `caddy reload --config C:\DSHRemote\caddy\Caddyfile --adapter caddyfile --force`。

## 同步调度（已做）

- 规则：**停止编辑 15 秒后触发同步**（编辑/删除笔记、文件夹等操作都会重新计时）。
  - PC 原来的 `syncAsYouTypeInterval` 已是 15 秒；手机从 1 秒统一为 15 秒。
  - 若触发时正在同步，现在会等当前同步结束后再调度这次增量同步，不再直接丢掉（之前会等到下一轮 60 秒定时）。
- 周期轮询仍为 60 秒，用于接收另一端改动；服务器压缩后单轮只要 18–35 秒，不再连续跑。
- 手机原来同步间隔是 300 秒（5 分钟，且设置里没有 1 分钟选项），这是“5 分钟才出现”的另一半原因。
  - 增加“1 分钟”选项；
  - 首次启动时把旧的 300 秒一次性迁移为 60 秒（标记 `sync.intervalMigratedTo60`，之后用户仍可自己改成 5 分钟）。
  - 实体手机 v14 已应用（21:44:59 启动一轮、21:45:33 完成，约 35 秒；启动时立即同步仍保留）。

## 搜索索引

- 没有改索引算法/数据库结构。
- PC 日志里 39.3 秒和 70.3 秒的 `Updated FTS table` 都发生在同步下载/解析 21 MB 列表期间；压缩后正常更新为 **31–54 ms**，只有重启后首轮出现 7.5 秒。
- 因此不需要重建索引；根因是同步传输，不是检索算法。若后续再出现长耗时，再针对索引表单独分析。

## Joplin Server 迁移评估（2026-12-23 22:10，结论：暂缓，继续 WebDAV）

评估了把同步目标从 WebDAV/DUFS 换成 Joplin Server（target 9）的收益与代价，结论是**现在不换，先继续 WebDAV 优化**。

- 收益：Joplin Server 有服务端增量接口，不再每轮列 56,070 个文件；理论上同步可降到秒级。
- 代价：
  - 服务器是 Windows Server 2022，目前未装 Docker；需要 WSL2/Linux 或 Linux VM 跑 Docker Engine + PostgreSQL。
  - 服务器 C 盘 99.66 GB 中仅剩 **18.71 GB**；迁移期间要同时保留旧 DUFS（约 40 GB）和新 Joplin Server（约 40 GB），空间不够，需先扩盘/加盘或改用对象存储。
  - 不能把 DUFS 数据目录直接变成 Joplin Server 数据仓库；要由客户端重新上传整库：PC 端约 10 小时（40 GB，20 Mbps 入口，Joplin 串行上传约 9–10 Mbps）。
  - 手机如果新建配置档案重新下载，40 GB 经服务器 5 Mbps 出方向最坏约 18 小时；若在原档案切换目标，则要全量对账，且有重复/冲突风险。
  - 单个用户目前 WebDAV 一键 gzip 后已从分钟级降到 PC 17–18 秒、手机 35 秒，暂不值得承担两天迁移和额外磁盘。
- 以后若再切换的动作顺序：
  1. 先扩盘/加盘（至少能同时放旧 DUFS 约 40 GB + 新 Joplin Server 约 40 GB），安装 Linux/WSL2 + Docker Engine/Compose + PostgreSQL 16；
  2. 跑官方 `docker-compose.server.yml` 的 `server` profile，配置 `APP_BASE_URL=https://117.72.199.138/joplin`、`DB_CLIENT=pg`、`STORAGE_DRIVER=Type=Filesystem`；
  3. Caddy 增加 `/joplin*` 路由到 127.0.0.1:22300，带 `header_up X-Real-IP {remote_host}`，不能影响 DSH Remote 的 `/api/v1/*`；改默认 admin 密码并建普通同步用户；
  4. 先用测试配置档案验证能登录、上传/下载；
  5. 备份 PC profile，PC 改为 Joplin Server target 9，保留 E2EE 主密码，等整库约 40 GB 首次上传完成（约 9–10 小时）；
  6. 手机建议新建配置档案下载（旧档案保留；约 40 GB、5 Mbps 出方向最坏约 18 小时）；或在原档案切换但接受全量对账和冲突风险；
  7. 两台设备验证笔记/资源数量、图片、日记模板；确认后再停旧 WebDAV，旧 DUFS 数据保留一段时间，并更新 `运维手册`/`AGENTS`/registry 的同步目标与哈希记录。
- 相关官方要求：Joplin Server 生产环境使用 Docker + PostgreSQL，`APP_BASE_URL` 可带子路径，附件可用 `STORAGE_DRIVER=Type=Filesystem`。

## WebDAV 剩余优化空间（2026-12-23 22:20 实测）

- 服务器端已经做到：
  - DUFS 直接返回 21.26 MB XML：本机回环约 **5.5 秒**（无压缩）。
  - 经 Caddy gzip 给客户端：约 **9.1–9.6 秒**。
  - 试过把 gzip 改为 level 1（希望减少 CPU）：约 **9.4–9.6 秒**，没有收益，已恢复原来的 `encode zstd gzip`；备份 `C:\DSHRemote\backup\Caddyfile.before-gzip1-20261223` 仅保留作试验记录。
- 客户端侧：PC 一轮 17–18 秒，其中服务器约 9 秒，其余是 21 MB XML 的下载/解析/比较；手机约 35 秒，解析和 React Native JS 开销更明显。
- 当前可选项：
  1. **PROPFIND 响应缓存代理**：在 DUFS 前加缓存（写入时失效），可把未变化周期的服务器 9 秒降到接近 1 秒，PC/手机或可降到约 10/27 秒；但要多维护一个缓存代理服务，并保证 PUT/DELETE 后失效，暂未实施。
  2. **客户端快速 XML 解析**：针对 WebDAV `multistatus` 做专用解析器，手机收益最大；属代码改动，暂未实施。
  3. **清理历史修订**：当前远端约 7,893 个修订文件（占 56,070 条的 14%）；清掉只能略减清单，且会丢历史版本（12.23 曾用修订恢复手机覆盖的表格），不建议。
- 结论：保持当前服务器 gzip + 编辑后 15 秒排队同步 + 60 秒轮询（手机同）的 WebDAV 方案；不再增加复杂服务。除非以后觉得 PC/手机的同步图标出现得过于频繁，再考虑调大轮询间隔或做缓存代理。

## 交付物与哈希

- PC `app.asar`：`4521137af9ef80574b5c675029b6c9ab4a90daa4e439ca4431ccde7da1dba1fc`；备份 `work/sync-opt-2026-12-23/backup/app.asar-before-sync-idle-20261223.asar`；local-mods 22/22。
- 手机 APK（最终）：`modern-card-ui-android-2026-12-23-v14/joplin-3.7.15-softcard-v14.apk`；SHA-256 `D2CDCC13…`；安装时间 2026-12-23 21:43:09。
- 手机 v12/v13 是中间构建，最终以 v14 为准。
