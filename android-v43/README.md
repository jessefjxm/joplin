# Joplin 云笔记 Android v43（插图即转 WebP q85，上传前完成压缩）

2027-01-01。基于 v42 的源码与 APK（保留其全部改动、原生 MediaStore 模块和 RN interop 补丁）；本次新增原生 WebP 压缩方法并修改插图流程，因此重新编译了 `classes5.dex` 和 JS bundle，重新签名。包名、版本号（3.7.15）、签名不变。

- APK：`joplin-3.7.15-softcard-v43.apk`
- 大小：186,831,111 字节
- SHA-256：`B487E177DB3BB60A10F14776EC9B133EE735AFA10A3008D825CCDA033B0AA66C`
- 中文模拟器 `emulator-5554`（Android 14，`zh-CN`）：2027-01-01 19:00:37 通过 `work/android-install-locked.ps1` 同签名覆盖安装，`lastUpdateTime=2027-01-01 19:00:37`；启动正常、同步目标为空（测试 profile），无 FATAL/RN 错误。
- 实体手机 HUAWEI HBN-AL00（序列号 `2NP0224613024021`，Android 12，`zh-Hans-CN`）：用户确认模拟器测试通过后，**2027-01-01 20:05:46 已通过 `work/android-install-locked.ps1 -AllowPhysical` 同签名覆盖安装成功**。安装前为 v42（`lastUpdateTime=2026-12-31 20:16:37`）；安装后 `lastUpdateTime=2027-01-01 20:05:46`，`firstInstallTime` 仍为 `2026-12-22 23:15:54`（未卸载/未清数据）。`pm path` 取到的 `base.apk` 经设备端 `sha256sum` 为 `b487e177db3bb60a10f14776ec9b133ee735afa10a3008d825ccda033b0aa66c`，与本版 APK 一致。启动后进程存活（pid 14429），`ReactNativeJS: Application is ready`，等待约 20 秒无 `AndroidRuntime:E`/`ReactNativeJS:E`；未在真机插入测试图以免污染正式笔记与同步，证据见 `work/android-webp-compress-v43/evidence/phone-v43-install.txt`。

## 为什么要改

PC 端此前的标准流程是：图片先以 JPEG/PNG 原样上传 → PC 同步收到后由 `AutoCompress/watcher.py`（Pillow）转成有损 WebP q85 → PC 再上传压缩版 → 手机再同步回来。上传的第一次走的是原件，不省手机上行时间。

v43 把这个转换提前到安卓端**插图时**：图片在选择器/相机 `copyToCache` 后进入上游 `createResourceFromPicker`，在目标资源文件写好之后、`Resource.save()`（以及随后的同步上传）之前转成 WebP q85。首次上传的资源本身就是压缩后的 WebP。

## 行为规则（与 PC watcher 对齐）

- 仅处理 **单帧 JPEG / PNG**；WebP、GIF、BMP、HEIC 等其他格式原样保存；GIF、APNG（PNG 第一个 `IDAT` 前出现 `acTL`）不动。
- 编码为**有损 WebP，质量 85**（Android 14 用 `Bitmap.CompressFormat.WEBP_LOSSY`；API < 30 回退到等价的已废弃 `WEBP` 格式 + quality 85，仍是 lossy）。不缩放、不改分辨率。
- 只有输出字节数 **严格小于原文件 95%**（节省 ≥5%）才替换；否则保留原件。
- JPEG 按 EXIF Orientation 1–8 转正像素（结果如 Orientation 6 的 800×600 存储图 → 600×800 输出）；PNG 的透明/半透明 alpha 原样保留（`ARGB_8888` → lossy WebP，实测 alpha 差为 0）。
- 接受替换时：写 `<id>.webp`，删除同 id 的旧 JPEG/PNG 目标文件；资源 `mime=image/webp`、`file_extension=webp`、`title=<原文件名去扩展名>.webp`、`size` 取实际新文件大小，然后才 `Resource.save()`。笔记正文引用同一个资源 id。
- 任一步失败（原生模块缺失、OOM、解码/编码/写入失败、体积收益不足）都不改元数据，继续走上游原逻辑保存原文件；PC watcher 仍会在同步后兜底。
- 上游既有的“大图缩放询问（>1920px，`imageResizing`）”保持原样：先按原逻辑得到目标文件（原图或缩放后的 JPEG/PNG），再对这个最终文件做 WebP 转换。本测试 profile 没有弹窗（2400×1800 的大图按原分辨率 2400×1800 压缩）。

## 改动文件

- 新增 `packages/app-mobile/utils/image/compressResourceToWebp.ts`：调用原生模块；接受时更新资源元数据并删除旧目标文件；失败/跳过返回 null。
- `packages/app-mobile/components/screens/Note/Note.tsx`：`createResourceFromPicker` 在目标文件写好后、`waitTillExists`/`stat`/`Resource.save` 之前，对 Android 的 `image/*` 资源调用上面的 helper；之后用转换后的最终路径计算 `resource.size`。
- `work/android-mediastore-native/java/src/net/cozic/joplin/mediastore/ImageCompressor.java`（新增）：魔数识别、APNG 检测、JPEG EXIF 转正、Bitmap 压缩、≥5% 判定、原子写入。
- `work/android-mediastore-native/java/src/net/cozic/joplin/mediastore/MediaStoreModule.java`：新增 `@ReactMethod compressImageToWebp(String inputPath, String outputPath, int quality, Promise)`，返回 `{compressed, reason, path, origBytes, newBytes, width, height, outWidth, outHeight}`；只在内存/后台原生模块线程编码，不占 JS 线程。
- `work/android-mediastore-native/java/stubs/com/facebook/react/bridge/WritableMap.java`：编译桩补 `putBoolean`（真实 RN 接口已有）。
- 编译产物：`packages/app-mobile/components/screens/Note/Note.js`、`packages/app-mobile/utils/image/compressResourceToWebp.js`；新 DEX 由 `work/android-webp-compress-v43/build-native/` 重新编译（`javac` JDK 17 + d8，min-api 24），替换 APK 的 `classes5.dex`；Metro/Hermes 新 bundle 替换 `assets/index.android.bundle`。
- `source-changes.diff`：相对改动前的源码 diff（含新文件）。

## 验证

模拟器上把 9 个测试文件推到 `/sdcard/Pictures/WebpTestV43/`，由 MediaStore 索引后通过真实的自定义图片选择器「全选当天 8 张 + 插入」及单独选中第 9 张插入到一个新笔记，然后从模拟器 `sqlite3 .backup` 导出测试库快照、adb root 拉出应用 `files/` 下的真实资源，用主机 Python/Pillow 独立断言。

| 测试文件 | 原始 | 结果 | 备注 |
|---|---:|---|---|
| 01_photo_rgba_1200x900.png | 2,402,781 | WebP 85,738（-96.43%） | 1200×900，RGB |
| 02_jpeg_1600x1200_q98.jpg | 1,714,633 | WebP 158,882（-90.73%） | 1600×1200 |
| 03_big_2400x1800_q95.jpg | 1,094,793 | WebP 344,208（-68.56%） | 分辨率保持 2400×1800 |
| 04_already.webp | 12,810 | 原样 WebP 12,810 | 跳过 already webp |
| 05_animated.gif | 99,178 | 原样 GIF 99,178 | 跳过 format |
| 06_tiny_no_saving.png | 187 | 原样 PNG 187 | 跳过 not-smaller-enough（WebP 2,978，大于原图） |
| 07_exif_rotate6.jpg | 176,631 | WebP 67,552（-61.76%） | 800×600 存储 + Orientation 6 → 600×800；四角颜色与 `exif_transpose` 一致，平均绝对差远小于阈值 |
| 08_animated.png | 199,525 | 原样 APNG 199,525 | 跳过 animated（acTL） |
| 09_alpha_real_1000x800.png | 1,873,616 | WebP 74,428（-96.03%） | 输出 Pillow 识别 `RGBA`；alpha 范围仍 0–255；与源 alpha 平均绝对差 0.0 |

合计：

- 5 张可压缩图：7,262,454 → **730,808** 字节，节省 6,531,646 字节（**89.94%**）。
- 4 张跳过图：字节数与源文件 SHA-256 完全一致。
- 9 张全部：7,574,154 → 1,042,508 字节（-86.24%）。
- 测试库：`resources` 从 7 行到 16 行；9 个新资源行均是预期 mime/扩展名/大小；新笔记 `1b45c954048a4487a5d216fcc5669025` 的正文包含 9 个 `:/<id>` 引用。原生日志逐条记录 `compressImageToWebp ok/format/not-smaller-enough/animated`，JS 日志记录 `Converted inserted image to WebP q85: ...`，8 张从 `copyToCache` 开始到第 8 张压缩结束约 0.95 秒（19:03:01.603–02.552，其中原生压缩日志 01.813–02.552 约 0.74 秒），第 9 张约 0.16 秒。

验证脚本/证据：`work/android-webp-compress-v43/testdata/make_testdata.py`、`verify_emulator.py`、`emulator-verification.json`、`joplin-v43-final.sqlite`、`emulator-output/`；`work/android-webp-compress-v43/evidence/`（UI XML、日志摘录、截图、DB 行）。本机模拟器 `emulator-5554` 上的测试笔记与 9 个测试资源只在 AVD 测试 profile 中，未触碰实体手机。

## 构建 / 安装 / 回滚

- 构建：`powershell -File modern-card-ui-android-2026-12-23-v43/build-apk.ps1`（默认以 v42 APK 为基座、注入 `work/android-webp-compress-v43/build-native/dexout/classes.dex` 为新 `classes5.dex` 与新 JS bundle；自动取 Android 锁；签名 keystore 与 v42 相同）。`tools/patch-apk.py` 同时替换 `assets/index.android.bundle` 与 `classes5.dex`。
- 本次模拟器安装：`pwsh work/android-install-locked.ps1 -Serial emulator-5554 -Apk ...v43\joplin-3.7.15-softcard-v43.apk`（中文检查通过）。
- 真机安装记录：`pwsh work/android-install-locked.ps1 -Serial 2NP0224613024021 -Apk ...v43\joplin-3.7.15-softcard-v43.apk -AllowPhysical` → Success（2027-01-01 20:05:46）；同签名覆盖、不卸载、不清数据。以后再有新版仍须沿用同一命令和 `-AllowPhysical`，并先完成模拟器验证。
- 源码回滚：`work/android-webp-compress-v43/backup/` 保存 `Note.tsx.before`、`Note.js.before`、`MediaStoreModule.java.before`；恢复后重新 tsc/构建。新增的 `compressResourceToWebp.*`、`ImageCompressor.java` 可直接不再引用。
- APK 回滚：同签名覆盖安装 `modern-card-ui-android-2026-12-23-v42/joplin-3.7.15-softcard-v42.apk`（SHA-256 `22028A1D…`）。回滚后手机插图恢复为原样上传，PC watcher 仍会事后压缩。
- 升级/重建注意：v42 及更早的 `build-apk.ps1` 只换 JS bundle、会把原生模块退回旧版；v43 起必须保留本版 `build-apk.ps1` 的 DEX 注入（`work/android-mediastore-native/README.md` 的 v40 说明仍是 v40–v42 的旧流程）。
