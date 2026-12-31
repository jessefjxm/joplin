# 无损 WebP → 有损 WebP q85 全量转换（2026-12-31）

用户确认「之前用 q85」并要求全量执行。**已执行完成**：把 Joplin 里无损 WebP(VP8L)资源全量转成有损 WebP q85，
与 watcher 的 JPEG>85 → WebP q85 同一编码参数（`format=WEBP, method=4, quality=85`），不改分辨率、资源 ID、标题。

## 结果（2026-12-31 18:15–18:58，约 42 分钟，8 线程）

- 候选（VP8L）：**17,593 张，18.05 GB**
- 转换成功：**16,477 张**，18,441.54 MB → **2,790.18 MB**（比例 15.13%），**节省 15,651.37 MB（约 15.3 GB）**
- 跳过：**1,116 张（39.84 MB）**，全部是 `not_smaller_enough`（节省不足 5%，多数是小图/纯色图），保持无损未替换
- 错误：**0**；核对 `bad=0`（DB size/mime/ext、文件头、原件备份逐项校验通过）
- 老笔记卡片大小（换算后）：4.7 77.40 MB → 10.23 MB、4.6 72.99 → 9.97、4.4 113.45 → 14.99、4.2 84.42 → 12.78；
  4.8 本来就是有损 q85，仍 18.77 MB（第二遍有损无意义，未动）

## 执行方式与安全

- 编码后经本地 Joplin Data API (`PUT /resources/:id`) 替换（同 watcher），Joplin 自行更新 DB 并同步；**未直接改 `database.sqlite`、未改 `AutoCompress\state.json` 基线**。
- 替换前把原无损文件复制到 `originals_backup/<id>.webp`（16,477 个，约 18.0 GB，**回滚备份，暂未清理**）。
- 备份：`backup-before-lossy-q85-20261231.sqlite`、`settings-before-lossy-q85-20261231.json`（工作区根目录）。
- watcher 在全量转换期间临时停止（PID 13692，18:14 停），完成后 19:00:50 用计划任务重新启动（PID 161216）；
  重启后首轮扫描 `compressed=16 skipped=16477 errors=0`（16 张是同步期间新到的 PNG，正常压缩；16,477 张是已转完的 WebP，被跳过）。
- Joplin 同步：更新后 Joplin 自动重传。18:23 起首轮上传完成约 2,170/16,477 时，Joplin 在 19:02 被并发会话（安装 image-viewer 的 app.asar，1a7153d0…）关闭；19:10 已用干净环境重新启动并继续同步（API 200，`updateRemote: local has changes` 正常）。预计剩余上传仍需 2–4 小时（单资源小文件串行上传受延迟限制），期间不要重启 Joplin。
  同步完成后可核对 `log.txt` 与 SyncThrottle；`.crypted` 缓存由 app.asar `crypted-cleanup` 定时清理（>30 分钟且 flag=0）。
- 试点记录见 `../lossy-pilot-20261231/`；本次脚本：
  - `lossy_q85_full.py`（`--gather` 生成清单；`--limit N` 试跑；默认续跑全量）
  - `verify_lossy_q85.py`（只读核对；`bad=0`）
  - `manifest.json`、`progress.jsonl`（逐资源记录）、`summary.json`

## 回滚

停 Joplin 与 watcher → 用 `backup-before-lossy-q85-20261231.sqlite` + `settings-before-lossy-q85-20261231.json` 还原 profile（或至少还原被改的 `resources.size/mime/blob_updated_time/updated_time`）→
把 `originals_backup/*.webp` 覆盖回 `JoplinProfile\resources\` 对应 ID → 启动 Joplin/watcher。
若只恢复个别资源，用备份 DB 取该资源旧 `size/blob_updated_time/updated_time` 并覆盖对应文件。

## 画质说明

- q85 有损；试点 100% 裁剪对比见 `../lossy-pilot-20261231/compare-100pct.png`（文字、UI 仍清晰，平滑渐变有轻微差别）。
- 只处理无损 WebP；已经是有损 WebP 的 15,163 张未动。
