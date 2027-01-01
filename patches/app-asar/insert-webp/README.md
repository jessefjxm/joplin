# PC 端插图即转 WebP q85（Joplin 3.7.27 本地补丁 `insert-webp`）

2027-01-01。目标：PC 版也做到「插入图片后立刻转码、在上传前就转换」，不再等同步完成后由 `AutoCompress/watcher.py` 事后压缩再二次上传。

## 结论与当前状态

- 已安装到正式 Joplin：`D:\Program\Joplin\resources\app.asar`，当前 SHA-256 `931a5cb194c24c3cdf7858787ea4335e48ab84ca1f1703cd8581b33d8c9ce595`（229,492,657 字节）。
- 安装前 SHA-256 `1a7153d0d6bf1178d137281799405992eafeb284345b8e54566c23f3811809e2` 的完整回滚备份：`work/pc-webp-v1/backup/app.asar-before-insert-webp-20270101.asar`。
- 2027-01-01 19:22 已优雅退出正式 Joplin（Ctrl+Q，同步空闲时），替换 asar 后以 `Joplin.exe --profile "D:\Program\Joplin\JoplinProfile"` 正常重启（主进程 PID 92820）；`http://127.0.0.1:41184/ping` 返回 200 `JoplinClipperServer`；`node work/local-mods/check-local-mods.mjs` **41/41 通过**（包含新增 `insert-webp`，其他 40 个补丁标记全部保留）。
- 正式 profile 未插入测试图（避免把测试笔记同步到服务器/手机）；行为验证在隔离实例完成，所用程序副本里的 `app.asar` 与正式安装文件 SHA-256 完全相同。

## 实现

挂载点：`main-html.bundle.js` 里的 `shim.createResourceFromPath()`（`app-desktop` 的 attach-file、编辑器拖放、剪贴板图片粘贴等所有本地插图最终都走这里）。

1. 在 `si.default.createResourceFromPath=async function(u,d=null,p=null){` 之前注入带标记 `/* joplin-insert-webp v1 */` 的 helper `shim.joplinConvertInsertedImageToWebp_(filePath, resource)`。
2. 在上游把图片写到资源目标路径之后（包括 `handleResizeImage_` 的原图复制 / 缩放输出，或非 JPEG/PNG 的普通 copy）追加：
   `let joplinWebpResult=await si.default.joplinConvertInsertedImageToWebp_(y,m);if(joplinWebpResult)y=joplinWebpResult;`
   位置在 `Resource.save()`、`stat(y)` 设置 `resource.size` 之前，也远早于 Joplin 的防抖同步/定时同步。因此同步器第一次看到该资源时，元数据、标题、文件都已经是 WebP；不会上传原始 JPEG/PNG。
3. helper 行为（与 PC watcher / 安卓 v43 同一标准）：
   - 仅当 `resource.mime` 为 `image/jpeg|image/jpg|image/png` 且文件魔数确实是 JPEG/PNG 才处理；WebP/GIF 等直接返回 null 原样保存。
   - PNG 若第一个 `IDAT` 之前有 `acTL`（APNG）则跳过，保留动画。
   - 用 `<img>` 从目标文件 URL 加载（浏览器按 EXIF Orientation 应用方向；对缩放后的输出也如此），`OffscreenCanvas` 按自然尺寸绘制，`convertToBlob({type:'image/webp', quality:0.85})` → Chromium 内置 libwebp 有损 WebP q85。不缩放；RGBA 画布保留 PNG alpha。
   - 仅当 WebP `blob.size < origBytes * 0.95` 才接受。否则 `console.log("[joplin-insert-webp] skipped not-smaller-enough ...")` 后不改任何东西。
   - 接受时：新资源文件名改为 `<id>.webp`（`fullPath(next)`，同一 id、同目录）；`fs.promises.writeFile` 写 WebP；更新 `resource.mime='image/webp'`、`file_extension='webp'`；新建资源时 `title=<原题干>.webp`（更新已有资源的 `Resource.save` 分支保持上游不覆盖标题）；unlink 旧 `<id>.jpg/.png` 目标文件；返回新路径 `y`。上游随后 `waitTillExists(y)`、`stat(y)` 得到真实 WebP 大小并 `Resource.save(resource)`。
   - 任何异常（读文件、Image 解码失败、画布内存/尺寸超限、写失败、编码不支持）被捕获，`console.warn("[joplin-insert-webp] skipped after error; keeping original ...")` 并返回 null，上游继续按原逻辑保存原文件。
   - 防护：宽×高 > 100,000,000 像素直接跳过，避免 canvas 内存问题（这类图仍会原样保存，之后由仍启用的 watcher 兜底）。
4. 现有 `imageResizing`（>1920px 询问/强制缩放/永不缩放）逻辑完全不变。若上游缩放，输出 JPEG/PNG 后同样立即转 WebP；若用户选「否」或「永不」则保持原分辨率转 WebP。
5. `AutoCompress/watcher.py` 未改动、计划任务仍运行：它现在对“插入时已转好的 WebP”直接跳过（already webp），仍负责其他来源/旧图/异常回退图的同步后压缩。

## 改动文件与构建

- `patch-insert-webp.mjs`：读取解包树 `main-html.bundle.js`，精确唯一匹配两个锚点后注入 helper 与调用，并备份原 bundle 到 `backup/main-html.bundle.js.before-insert-webp`；写 `patch-report.json`。可重复执行（有 marker 即跳过）。
- `build-asar.mjs`：用 `@electron/asar`（`D:\工作综合区\_tmp\asartool`）按与正式包相同的 4 个 `unpackDir` 重打包，输出 `app-3.7.27-insert-webp.asar`；核对文件清单与安装前一致：`filesOld=filesNew=7653`，`added=[] removed=[]`；写 `build-report.json`。
- 构建命令（停 Joplin 前可先解包到临时树）：
  ```powershell
  $env:PC_WEBP_SRC = '<解包目录，含 main-html.bundle.js>'
  node work/pc-webp-v1/patch-insert-webp.mjs
  $env:PC_WEBP_DEST = 'work/pc-webp-v1/app-3.7.27-insert-webp.asar'
  node work/pc-webp-v1/build-asar.mjs
  ```
- 安装：停 Joplin（先确认同步空闲）→ 备份现有 `D:\Program\Joplin\resources\app.asar` → 用构建出的 asar 覆盖 → 清掉 `ELECTRON_RUN_AS_NODE` 后启动 `Joplin.exe --profile "D:\Program\Joplin\JoplinProfile"` → 跑 `node work/local-mods/check-local-mods.mjs`。
- 已登记：`work/local-mods/registry.json` 追加 `insert-webp`（check 为 `main-html.bundle.js` 中的 marker / helper 名 / 日志串），`joplin.knownGoodAsarSha256` 更新为当前 hash；同内容归档到 `D:\工作综合区\joplin\tools\registry.json`。说明文档 `本地魔改事项.md` 追加条目。
- Joplin 升级后：解包新版本 → 重跑两个脚本；若上游改了 `createResourceFromPath` 的压缩代码，脚本会因锚点不匹配报错而不是静默改错地方。

## 验证（隔离实例，与正式安装同一 asar）

隔离环境：`D:\Program\Temp\pc-webp-v43\app` 为安装运行时的临时副本（不含正式 profile/资源；`app.asar` SHA-256 `931A5CB1…`），独立 profile 拷贝自 `doc-colors-test/profile`（`sync.target=0`、`altInstanceId`，无真实同步/无远端凭据使用），独立 `--user-data-dir`、`--alt-instance-id pcwebp43`、`--remote-debugging-port=9334`。用 CDP 驱动真实界面：

- **拖放原文件**：`Input.dispatchDragEvent` 带真实文件路径拖到已聚焦的 TinyMCE 编辑器。`resourceHandling: Attaching <原始路径>` → 立刻出现 `[joplin-insert-webp] converted orig -> new bytes (WxH) <resources/id.webp>`。
- **真实粘贴**：用现有本地补丁 helper 把 JPEG 写入系统剪贴板，CDP 发送受信任的 Ctrl+V；Joplin/TinyMCE 把剪贴板图先存成临时 PNG（3,277,593 字节），补丁在同一次插入里转成 158,882 字节 WebP 并保存。
- 测试期间通过现有 `Setting.setValue('imageResizing','neverResize')` 仅修改测试副本，避免 2400×1800 的 Electron 原生询问框阻塞自动化；正式 profile 的该设置未动。隔离 profile 是复制的历史测试数据，控制台里大量旧资源的 ENOENT 属原副本本来缺少资源，与补丁无关；转换/跳过日志与最终 DB/文件断言均正常。

### 拖放 9 张原始文件（`pc-verification.json`）

| 测试文件 | 原始字节 | PC 最终结果 | 说明 |
|---|---:|---|---|
| 01_photo…1200x900.png | 2,402,781 | WebP 85,738（-96.43%） | 1200×900 |
| 02_jpeg…1600x1200_q98.jpg | 1,714,633 | WebP 159,018（-90.73%） | 与安卓编码器结果略有几字节差异 |
| 03_big_2400x1800_q95.jpg | 1,094,793 | WebP 343,670（-68.61%） | 未缩放，2400×1800 |
| 04_already.webp | 12,810 | 原样 | 字节/SHA-256 与源相同 |
| 05_animated.gif | 99,178 | 原样 | 字节/SHA-256 与源相同 |
| 06_tiny_no_saving.png | 187 | 原样 PNG | 日志 skipped not-smaller-enough（WebP 2,978）；SHA 不变 |
| 07_exif_rotate6.jpg | 176,631 | WebP 67,280（-61.91%） | `converted ... (600x800)`；输出四角颜色正确、与 Pillow `exif_transpose(源)` 平均绝对差 < 12 阈值；旧 jpg 已删 |
| 08_animated.png | 199,525 | 原样 APNG | 日志 skipped animated PNG；SHA 不变 |
| 09_alpha_real_1000x800.png | 1,873,616 | WebP 74,474（-96.03%） | Pillow 识别 RGBA；alpha 0–255 仍在；与源 alpha 平均绝对差 0.0 |

合计：5 张可压缩图 7,262,454 → **730,180** 字节（省 6,532,274 = **89.95%**）；4 张跳过图字节与 SHA-256 完全一致；9 张合计 7,574,154 → 1,041,880 字节（-86.24%）。隔离测试笔记 `fd1184fc184b4604a8c17b45ec6adf6f` 正文引用全部 10 个新资源（9 个拖入 + 1 个粘贴）。数据库行 `mime/file_extension/size` 正确；被替换资源的旧 `<id>.png/.jpg` 目标文件已不存在。

证据文件：`evidence/pc-conversion-evidence.txt`（从 CDP 控制台抽取的关键行）、`evidence/pc-verification.json`、`pc-db-report.py`、`verify_pc.py`；`backup/` 有安装前 asar 与 registry。隔离运行日志在清理时已回收，本 README 和证据保留。

## 回滚 / 清理

- 回滚 PC：停正式 Joplin，把 `backup/app.asar-before-insert-webp-20270101.asar` 复制回 `D:\Program\Joplin\resources\app.asar`，重启；把 `work/local-mods/registry.json`（和归档副本）恢复 `backup/registry.json.before-insert-webp` 或手工把 knownGood sha 改回 `1a7153d0…`。回滚只去掉插入即转码，不改/不丢已生成的 WebP 资源，watcher 仍可继续工作。
- 交付前清理：`work/pc-webp-v1/app-test/`（约 953 MB 隔离程序副本）、`work/pc-webp-v1/src/`（解包树）、`D:\Program\Temp\pc-webp-v43\`（临时 ASCII 程序副本/测试 profile/fixtures/userdata）以及 v43 的 Metro/Hermes 中间产物均送回收站；截图/XML 等验证证据、回滚 asar、APK 与本 README 保留。
