# PC → Android 定制版 Joplin 直接迁移（研究 + 工具）

2026-12-22。目标：不再走 JEX，也不重新从云端同步，直接从 PC 的 Joplin profile 把数据带到定制的 Android APK。

## 结论

**可以从 PC 直接复制，但要先做一层转换；不能把 `D:\Program\Joplin\JoplinProfile` 原样拷进手机。**

- 定制版 v2 已经具备“整库导入”入口（`配置 → 导入/导出 → 从官方版导入配置档案`），它读的是 `joplin.sqlite` + `resources/`，不是 JEX。
- PC profile 里真正需要迁的是 `database.sqlite`（约 160 MiB）和 `resources/` 里被数据库引用的 35,760 个普通资源文件（约 39.85 GB）。
- PC 的 `settings.json`、Windows 密钥链、`clientId`、PC 专用同步状态和插件设置不能原样带入；脚本已处理这些差异。
- 已用完整 PC 数据库在 Android 14 模拟器上验证：手机版 v2 能直接打开转换后的库，显示 11,992 篇笔记、338 个文件夹、35,760 个资源记录，笔记列表正常。
- 另外做了一个**同签名的 debuggable 助手 APK**，配合 `push_profile_direct.py` 可通过 USB/adb 把数据库和资源直接写入应用私有目录，手机端不需要先放一份 40GB 的 `JoplinProfileExport`（不需要双倍空间）；迁移完可换回正常 APK，数据保留。

**不推荐 JEX 的原因**：JEX 会把 35,760 个资源及全部笔记序列化成一个归档，再在手机端重新导入并重新分配 ID；对大库既慢又难看到进度，而且之后对同一同步目标可能产生重复/重新上传。直接复制 SQLite + 资源保留了原 ID、文件夹图标、标签关系、搜索索引和同步元数据。

## 实机迁移结果（2026-12-23 00:10）

已在用户提供的 **HUAWEI HBN-AL00（Pura 70 Pro，Android 12 / HarmonyOS 4.2.0.246）** 上完成整库迁移：

- 用户确认后先卸载官方 Joplin 3.7.15（卸载前 APK 与官方 3.7.15 一致；约 7.5 GB 官方数据随卸载删除），安装同签名 debuggable 助手。
- 采用先文本后图片：先 `--db-only` 写入数据库（11,992 篇笔记、338 个文件夹、35,760 个资源记录，文本立即可用），再 `--resources-only` 分 179 批传完全部 35,760 个普通资源文件（39.85 GB）。手机无 `nc`，脚本自动走 `stage` 传输；约 35 分钟，USB 写入约 19–26 MB/s。
- 迁移后按用户要求恢复 PC 同款 WebDAV + E2EE 同步：`configure_phone_sync.py` 从当前 Windows 凭据管理器读取密码，写入 `sync.target=6`、WebDAV 密码、E2EE 主密码、`net.ignoreTlsErrors=1`（PC 为自签名 HTTPS）、`sync.resourceDownloadMode=always` 和 `keychain.supported=0`。手机日志确认 `Loaded master keys: 1`、E2EE 主密钥加载成功。
- 首次同步完成（00:04），补齐了快照之后 PC 端的笔记更新与 27 个新资源；最终手机为 11,992 篇 / 35,787 个资源，资源目录含 35,787 个明文文件 + 27 个 `.crypted` 缓存。PC 端同期同为 35,787 个资源。
- 已换回正常 v2 APK（`versionName=3.7.15`，非 debuggable，`run-as` 不再可用），当前配置档案 `pcd842ae`，数据保留；正常 APK 上再次验证了增量同步。
- 该机注意事项：Huawei toybox 没有 `nc`；安装助手/正常 APK 时华为均弹出“风险提示 → 继续安装”，需要点确认。USB 侧还需修复 Windows 的 ADB Interface GUID（见 `fix_adb_interface_guid.ps1`）。

## 当前数据事实（2026-12-22 21:14 左右，脚本运行时以实时数据为准）

| 项目 | 数值 |
|---|---:|
| PC `database.sqlite` | 167,845,888 字节（约 160 MiB） |
| 笔记 / 文件夹 / 资源记录 | 11,992 / 338 / 35,760 |
| `resources/` 中被引用的普通文件 | 35,760 个，39.85 GB |
| `resources/*.crypted`（E2EE 同步缓存） | 35,786 个，53.27 GB，**不复制** |
| PC 数据库版本 | 54（与 Android 3.7.15 相同） |

> 文档里的旧基线是 11,975 篇 / 35,599 个资源；脚本实际运行时读到的是上面的实时值。不要把旧数字当校验目标。
>
> 如果手机以后开启 **E2EE 同步**，Joplin 会像桌面端一样同时保留解密后的资源和 `.crypted` 缓存，最终占用可能接近 90 GB；只本地使用（`sync.target=0`）时约 40 GB + 数据库。128 GB 手机要特别注意这一步。

## 为什么不能直接把 PC 的 `JoplinProfile` 拷进手机

1. **设置存储位置不同**：PC 的很多 UI/同步设置保存在 profile 根目录的 `settings.json`；手机版把这些设置保存在数据库 `settings` 表里（手机端没有可用的系统密钥链，安全设置也落在库中）。
2. **凭据不在数据库里**：PC 的 `sync.6.password` 和 `encryption.masterPassword` 在 Windows 密钥链中，`prepare_phone_profile.py` 不会把它们写入导出库；手机导入后可以手动重新输入 WebDAV 密码和 E2EE 主密码，也可以迁移完成后使用下面的可选 `configure_phone_sync.py`。路径和用户名会保留。
3. **`clientId` 不能共用**：直接共用会让手机和 PC 在同步协议里像同一个客户端；脚本生成新的 `clientId`。
4. **同步状态是 PC 的**：转换后把 `sync.target` 设为 `0`（禁用），避免导入后立刻联网。等 PC 端同步完成并核对后，再在手机设置里选 WebDAV 并填密码。
5. **`.crypted` 是同步缓存**：不是用户数据；不复制，手机需要时自行重建。
6. **PC 插件设置**：`Note list Preview`、备份插件、文档颜色等是桌面插件；只保留跨端的 Journal 插件设置。插件文件不随导出，需要时在手机重装 `.jpl`。

## 方法 A：手机内导入（不需要 USB 调试；空间换简单）

适合：手机能安装定制版 v2，并且至少有约 **80 GB** 可用空间（外部暂存 40 GB + 应用内新档案 40 GB）。

1. 在 PC 上生成手机可导入的 `JoplinProfileExport`：

   ```powershell
   cd D:\工作综合区\joplin-migration
   python .\pc-to-phone-2026-12-22\prepare_phone_profile.py
   ```

   默认输出到 `pc-to-phone-export\JoplinProfileExport\`；也可以 `--out E:\某个目录`。脚本执行：
   - 用 SQLite backup API 生成一致性数据库快照（Joplin 正在运行也可以）；
   - 把 PC `settings.json` 中适合同步的界面/同步参数写入副本数据库；
   - 生成新 `clientId`、设置 `sync.target=0`、清理 PC 密钥链/代理/插件设置；
   - 只复制数据库引用到的普通资源文件，跳过 `.crypted`；
   - 支持中断后重跑（按大小 + mtime 跳过已复制文件）。

   其他参数：`--db-only`（只生成数据库，测试兼容性）、`--sample N`（只复制前 N 个资源）、`--force`（覆盖已有输出）。

   > 最好等 Joplin 同步/自动压缩空闲时运行。数据库是快照；如果 40 GB 资源复制期间 watcher 恰好改写了个别图片，重跑脚本会按 mtime 增量补齐。脚本结束会检查数据库引用的资源是否全部存在。

2. 把整个 `JoplinProfileExport` 目录传到手机。推荐使用 adb（35,000+ 个小文件不要用资源管理器慢慢拖）：

   ```powershell
   adb push .\pc-to-phone-export\JoplinProfileExport /sdcard/Download/
   ```

   也可以在手机上通过 USB/MTP 复制到 Download；但文件多，MTP 容易慢或中断。

3. 解锁定制版 v2 的前提：
   - 手机当前若装的是**上一版自定义 APK**：同签名，可保留数据并直接使用本 APK / 导入。
   - 手机当前若装的是**官方 Joplin**：官方签名与定制版不同，不能覆盖安装。请先同步/导出手机里需要保留的内容，再卸载官方版、安装 `modern-card-ui-android-2026-12-22/joplin-3.7.15-softcard-v2.apk`。卸载会清空官方版内部数据。
4. 打开定制版：**配置 → 导入/导出 → 从官方版导入配置档案**，选择 `/sdcard/Download/JoplinProfileExport`（或它所在的上一级目录）。应用会新建一个配置档案，逐文件复制资源并显示“已复制 N 个资源文件”，完成后自动重启并切换。
5. 检查笔记/图片；如果只需要本地数据，保持同步禁用即可。要恢复同步：进入同步设置，目标选 WebDAV（路径、用户名已保留），补填 WebDAV 密码和 E2EE 主密码；等 PC 端上传结束后再操作更稳妥。插件如需使用，重新安装 `.jpl`（Journal 的设置已保留，其他 PC 插件设置已清理）。
6. 确认无误后再清理外部 `JoplinProfileExport` 和旧配置档案。

## 方法 B：PC 直接写入应用私有目录（推荐；需要 USB 调试，不需要双倍空间）

适合：手机已装/愿意装定制版，能在手机上打开 USB 调试；不想先往手机里塞一份 40 GB 的导出目录。

额外文件：`joplin-3.7.15-softcard-v2-debuggable.apk`。它与正常 v2 **同签名、同包名、同版本**，只多了 `android:debuggable=true`。这是为了让 PC 通过 `adb shell run-as` 临时访问应用私有目录。迁移完成后用 `--restore-normal` 换回正常 APK，数据不受影响。

步骤：

1. PC 上先按方法 A 第 1 步生成 `pc-to-phone-export\JoplinProfileExport`。
2. 手机上确保目标包可安装：
   - 当前是自定义 v2：直接覆盖安装助手即可，已有配置档案会保留；本次会作为新配置档案加入，不会覆盖原档案。
   - 当前是官方版：必须先卸载官方版（或按方法 A 先导出/保留手机端需要的数据）。 
3. 连接手机，确认 `adb devices` 出现设备并已在手机上授权 USB 调试；安装助手：

   ```powershell
   adb install -r .\pc-to-phone-2026-12-22\joplin-3.7.15-softcard-v2-debuggable.apk
   ```

4. 执行直写（本次实机先文本后图片；多设备时加 `--serial <序列号>`）：

   ```powershell
   cd D:\工作综合区\joplin-migration
   $s = '<设备序列号>'
   python .\pc-to-phone-2026-12-22\push_profile_direct.py --export-dir .\pc-to-phone-export --serial $s --db-only --transport stage
   python .\pc-to-phone-2026-12-22\push_profile_direct.py --export-dir .\pc-to-phone-export --serial $s --resources-only --transport stage
   ```

   脚本默认 `--transport auto`：手机有 `nc` 走 `nc`，没有就自动改走 `stage`；本次用显式 `stage`。只传数据库时笔记列表和正文立即能用、图片暂缺，资源传完即完整。也可以用原来的单次直写（加 `--restore-normal`，传完自动换回正常 APK）。

   脚本会：
   - 验证导出目录和资源完整性、检查手机可用空间；
   - `am force-stop` 后读取/更新 `files/profiles.json`，新增一个“PC 导入 <时间>”配置档案，**不改动现有档案**；
   - 有 `nc` 时通过 `adb forward` + 手机端 `run-as ... nc` 的二进制 TCP 通道写入；没有 `nc` 时自动用 `stage`（`adb push` 到 `/data/local/tmp`，再 `run-as cp/tar`）写数据库和资源；
   - 以 200 个文件 / 256 MB 为一批流式传输 tar，直接解包到 `files/resources-<profileId>/`，每批打印进度；中断后重跑可从 `push-state-<profileId>.json` 续传；
   - 最后切换当前档案并启动应用；
   - `--restore-normal` 成功后自动重装正常版 APK（同签名，所有配置档案和数据库保留）。不加这个参数就保留助手，方便排查。

   注意：脚本会主动结束 Joplin 进程后再改数据；如果手机当前正在编辑未保存内容，先手动确认保存。

5. 在手机上打开 Joplin，检查新档案“PC 导入…”的笔记/图片。旧配置档案仍保留，可在配置档案列表里切回或删除。

技术细节（为什么不是直接 `adb shell cat`）：Windows 上 `adb shell` 的 stdin 是文本模式，遇到二进制里的 `0x1A` 会提前截断（实测 1 MiB 数据只写入 26 字节）。所以脚本在有 `nc` 时用 `adb forward` 把本机 TCP 端口映到手机，由 `run-as` 下的 `nc` 建二进制通道，并在接收命令开头打印 `READY` 握手；没有 `nc`（如本次 Huawei 手机）时用 `adb push` 把 tar/数据库先放到 `/data/local/tmp`，再在 `run-as` 中解包/复制。传输后脚本会核对手机端资源文件数是否等于待传文件数。

## 可选：把已保存的同步凭据写入手机

如果 PC 已经在当前 Windows 用户的凭据管理器中保存了 WebDAV 密码和 E2EE 主密码，并且手机当前是目标配置档案、装有同签名 debuggable 助手 APK，可以在资源传输完成后运行：

```powershell
python .\pc-to-phone-2026-12-22\configure_phone_sync.py --serial <设备序列号>
```

- 脚本只更新当前手机档案数据库里的同步字段：`sync.target=6`、`sync.6.password`、`encryption.masterPassword`、`sync.resourceDownloadMode=always` 和手机端的 `keychain.supported=0`；PC 开了 `net.ignoreTlsErrors` 时也会补写 `net.ignoreTlsErrors=1`（只复制这一项，不复制 PC 的本地限速代理 `net.proxy*`）。不会输出密码。
- 本次实机第一次同步曾因缺少 `net.ignoreTlsErrors` 报 `Network request failed`（PC 的 WebDAV 是自签名 HTTPS）；脚本现在会自动补上。
- 修改前会检查手机数据库没有未提交的 `-wal` / `-shm` / `-journal` 并停止应用；先把不含密码的原数据库备份到 `work/phone-sync-config/`，本地含密码的临时数据库用后覆盖并删除。
- `--check-only` 只检查凭据、设备和当前档案，不写数据库。
- 默认迁移流程仍保持 `sync.target=0`（关闭同步）。只有确认要连接同一同步目标时才运行本脚本；E2EE 主密码必须与 PC 一致。该自动配置和随后第一次完整同步已在 HUAWEI HBN-AL00 实体手机上验证成功。
- 备份数据库不保留 WebDAV/E2EE 密码（脚本会在备份中清除 `sync.6.password`、`encryption.masterPassword`、`encryption.passwordCache` 并 VACUUM）。

## 已验证 / 未验证

已验证（Android 14 模拟器 `JoplinTest`，x86_64；实体机结果见顶部）：

- `prepare_phone_profile.py` 生成的数据库 `integrity_check=ok`，版本 54，统计与 PC 一致；完整 PC 数据库可在定制版 v2 上打开，笔记列表正常，中文界面正常；缺失未复制的资源时只报缩略图缺失，不影响启动。
- 正常 v2 上覆盖安装助手 APK 成功；`run-as` 可用；`--restore-normal` 重装正常 APK 后数据仍在、`run-as` 恢复为不可用。
- `push_profile_direct.py` 在模拟器上通过 `adb forward + run-as + nc + tar` 写入新配置档案（完整 11,992 篇笔记数据库 + 5 个抽样资源）并成功启动；`profiles.json` 正确追加且未覆盖旧档案；中断后续传逻辑在“数据库/资源已完成、只差 profiles.json”的情况下复测成功。
- 实测发现并修复了两个真实的传输问题：`adb forward` 在手机监听尚未就绪时会提前接受并丢数据；小数据在连接后立刻关闭时也会丢。对应修复为先确认手机端监听、再用 `READY` 握手后才发送。

未验证：

- 除 HUAWEI HBN-AL00 / Android 12 之外的其他 OEM 或 Android 版本；不同 toybox 对 `nc`、`run-as`、`/proc/net/tcp` 或 `adb forward` 的差异仍需实测（方法 B 自动降级到 `stage`；方法 A 亦可作后备，两者使用同一个导出目录）。
- 测试中启动新档案会看到 `EncryptionService: Loading master key ... failed. No valid password found.`；这是没有复制 E2EE 主密码的预期结果，本地笔记仍可正常阅读。填入主密码并开启同步前不会解密远端新数据。

## 文件

| 文件 | 说明 |
|---|---|
| `prepare_phone_profile.py` | PC 端转换脚本：生成 `JoplinProfileExport`（数据库 + 资源） |
| `push_profile_direct.py` | 通过 USB/adb 直接写入手机应用私有目录的脚本（需先装助手 APK） |
| `joplin-3.7.15-softcard-v2-debuggable.apk` | 同签名 debuggable 助手 APK，仅用于方法 B |
| `build_debuggable_helper.ps1` | 从正常 v2 APK 重建助手 APK 的脚本（需要本机 keystore 与 apktool） |
| `configure_phone_sync.py` | 可选：从当前 Windows 凭据管理器读取 WebDAV/E2EE 密码，写入手机当前档案，设置 `sync.target=6`、`sync.resourceDownloadMode=always`、`net.ignoreTlsErrors`（需要 debuggable 助手）；备份数据库会清除密码 |
| `fix_adb_interface_guid.ps1` | 可选：Windows 下 ADB Interface 未注册 Google ADB 设备接口 GUID 时的诊断/修复脚本；可加 `-CheckOnly`，修改可逆 |
| `SHA256SUMS.txt` | 主要交付文件校验和（含助手 APK；正常 v2 APK 在 `modern-card-ui-android-2026-12-22/`） |

## 重建助手 APK（可选）

正常 v2 APK 更新后，可以重新生成同签名的 debuggable 助手：

```powershell
cd D:\工作综合区\joplin-migration
pwsh -File .\pc-to-phone-2026-12-22\build_debuggable_helper.ps1
```

脚本只改 `AndroidManifest.xml` 的 `android:debuggable`，其余包内容来自正常 v2 APK；使用 `work\modern-card-ui\signing\modern-card.p12` 同一把密钥重新签名。签名口令从本机文件读取，不写入仓库。
