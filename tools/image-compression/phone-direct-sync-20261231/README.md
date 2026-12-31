# 手机 USB 直传 q85 压缩资源（2026-12-31 20:11–20:16）

背景：PC 在 2026-12-31 18:15–19:22 把 16,493 张历史无损 WebP 转成 q85 有损（2.79 GB），PC→WebDAV 上传仍在后台慢慢进行。
用户把华为 HBN-AL00（Android 12 / HarmonyOS 4.2，Joplin v42 正常版，`versionName=3.7.15`，非 debuggable）接入电脑，
要求沿用之前「直接文件传输」方式，不等云端同步。

## 结果

- 手机原装正常 v42（`joplin-3.7.15-softcard-v42.apk`，base.apk SHA-256 `22028A1D…`，lastUpdateTime 2026-12-25 20:20:44），`run-as` 不可用。
- 生成同签名 **debuggable v42 助手**（仅 AndroidManifest `android:debuggable=true`，由 `pc-to-phone-2026-12-22/build_debuggable_helper.ps1` 基于 v42 正常包制作，签名仍为 `CN=Joplin Modern Card`）并 `adb install -r` 覆盖；数据保留，lastUpdateTime=2026-12-31 20:11:34。
- 停手机 Joplin（force-stop），拉取手机 DB `databases/joplin-pcd842ae.sqlite` 到 `phone-db-backup-20261231.sqlite`（178,892,800 B，sha `d9470be1…`）。
- 对比 PC 已完成转换的 16,493 个资源（`work/lossy-q85-20261231/progress.jsonl` 的 status=done）：
  - 手机已有 16,308 个旧版本（大小全部等于旧无损版本）；另 **185 个**是手机 2026-12-29 之后未同步到的新资源（不在手机 DB 中）。
  - 手机 DB 用 `prepare_phone_db.py` 更新为 `phone-db-updated-20261231.sqlite`：
    - 16,308 个资源行更新 `title/mime/filename/file_extension/size/updated_time/user_updated_time/blob_updated_time/encryption_*/is_shared/share_id/master_key_id/user_data`（取自 PC 行；OCR 字段保留手机原值）；
    - 185 个新资源行整行插入 + 插入 `sync_items`；
    - 16,493 个资源的 `sync_items.sync_time` 与 `remote_item_updated_time` 都设为资源新的 `updated_time`（=PC 值），因此手机既不会把这次替换当成待上传本地改动，也不会因远端后续更新而重新下载同样的 blob。
  - `push_to_phone.py` 把 16,493 个 `.webp` 按 16 批 tar（每批约 182 MB，共 2,792.2 MB）经 `adb push` → `/data/local/tmp` → `run-as tar -xf` 解到 `files/resources-pcd842ae`；最后 push DB（sha256 一致 `a33b54eb…`）。
  - 校验：3 个固定样本 + 50 个随机样本的 sha256 与 PC 一致；手机资源目录文件数 37,534 → 37,719（+185）；DB sha 与本地一致；完整性 `PRAGMA integrity_check=ok`；手机 `/data/local/tmp` 的 q85 临时 tar 已清掉。
- 最后 `adb install -r` 换回正常 v42（lastUpdateTime 2026-12-31 20:16:37），核对 `pm path` 的 base.apk SHA-256 = `22028A1D807010FB238117B0D55DEC526B69534F72E080569334CB0921FC10A6`，`run-as` 恢复为 package not debuggable；启动应用（pid 正常，`am start -n net.cozic.joplin/.MainActivity`）。
- 说明：手机 DB 里笔记停留在 2026-12-29 版本（这之前手机未同步），12-29 之后的笔记/资源会在手机正常同步时从 WebDAV 补齐；压缩后的 16,493 个资源手机本地已是最新版，不会被重下。

## 文件

- `joplin-3.7.15-softcard-v42-debuggable.apk`：v42 同签名 debuggable 助手（SHA-256 `23FE79F758C0FBB7E11F1F17EF2B480022A7049AC17CBD98CD4C92D6391BA2E8`），留作以后同版本直传用。
- `phone-db-backup-20261231.sqlite`：改动前手机 DB 备份（回滚用）。
- `phone-db-updated-20261231.sqlite`：推送到手机的 DB（sha256 前 16 位 `a33b54eb3a2a13a5`，与手机内一致）。
- `prepare_phone_db.py`、`push_to_phone.py`：可复现脚本；`push-state.json`、`push.log`。
- 回滚：手机装助手 → force-stop → 推回 `phone-db-backup-20261231.sqlite` → 资源文件从 PC `work/lossy-q85-20261231/originals_backup/`（无损原件）恢复 → 换回正常 v42。注意旧文件已在手机端被覆盖。

## 注意

- 真机安装 2 次（助手 + 恢复 v42），均为同签名 `adb install -r`，未卸载、未清数据；安装/写入期间持有 Android 锁（`phone direct sync q85 compressed images`），完成后释放。
- 手机端下次同步会把「12-29 之后的新笔记」拉下来；如果那时 PC 还没上传完，会逐步补齐。
