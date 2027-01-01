# Joplin 云笔记 Android v45（图片旋转 90° + 图片日期脚注 + 搜索匹配笔记本）

2027-01-01。基于 v44 的源码与 APK（保留 v44 的卡片右下角「图片张数 + 总占用」及其全部旧改动）；本次新增三个功能，修改了 JS/TS、`zh_CN`、WebView 注入的 renderer 脚本，并重新编译了原生 `classes5.dex`，所以重新打包 bundle + DEX 并重签。包名、版本号（3.7.15）、签名不变。

- APK：`joplin-3.7.15-softcard-v45.apk`
- 大小：186,884,359 字节
- SHA-256：`7A5A33FB960EA0F8343D83573196EAF38C6695C09122C4BF87D94E39F6B29105`
- 状态：**中文模拟器 `emulator-5554` 已验证；实体手机 2027-01-01 22:52:08 已同签名覆盖安装（当前手机版本，原 v43）**。用户确认后通过 `work/android-install-locked.ps1 -Serial 2NP0224613024021 -Apk ...v45.apk -AllowPhysical` 只安装一次；含 v43→v44→v45 全部改动。
- 真机安装核对：安装前 `lastUpdateTime=2027-01-01 20:05:46`（v43），安装后 `lastUpdateTime=2027-01-01 22:52:08`、`firstInstallTime=2026-12-22 23:15:54` 不变；`pm path` 取出的 `/data/app/.../base.apk` 设备端 SHA-256 = `7a5a33fb960ea0f8343d83573196eaf38c6695c09122c4bf87d94e39f6b29105`，与本地 APK 一致；非 debuggable（`dumpsys` 无 DEBUGGABLE 输出）。启动后 pid 2912 存活、ReactNativeJS 正常、`AndroidRuntime:E` 0 行；列表卡片仍显示 v44 的元数据（首屏 `6 张 / 3.4 MB`）；22:53:04 日志 `Sync: finished: Synchronisation finished [1798815141244]` 且 `Operations completed:` 为空、无同步错误。**未在真机旋转或改动任何正式图片**；真机上的旋转/脚注/搜索交互未逐项操作（同一 APK hash 已在中文 AVD 夹具上逐项验证），真实同步上传新 blob 未验证。证据：`work/android-v45-features-20270101/evidence/phone-v45-install.txt`、`phone-v45-package.txt`、`phone-v45-hash.txt`、`phone-v45-postlaunch.txt`、`phone-v45-sync.txt`。
- 最终构建于中文 AVD `JoplinTest`（Android 14，`zh-CN`）2027-01-01 22:03:57 通过 `work/android-install-locked.ps1` 覆盖安装：`lastUpdateTime=2027-01-01 22:03:57`，`firstInstallTime=2026-12-24 09:47:34` 未变；设备端 `base.apk` SHA-256 与本地 APK 一致（`work/android-v45-features-20270101/evidence/apk-hash.txt`）。

## 1. 图片一键旋转 90°（阅读模式，长按图片）

### 行为

- 进入笔记的**阅读模式**，长按正文图片：支持的类型会在原有「打开 / 共享」菜单里增加 **「向左旋转 90°」「向右旋转 90°」**（位于「共享」上方；PNG/JPEG/WebP 没有 js-draw「编辑」入口时即 打开 → 左转 → 右转 → 共享）。
- 仅 `image/png`、`image/jpeg`、`image/jpg`、`image/webp` 显示旋转项；`image/gif`、`image/svg+xml`、`image/bmp` 等不显示。APNG、动画 WebP 由原生检测后拒绝并提示「此图片类型不支持旋转。」（不会压成静态一帧）。
- 旋转的是**资源文件本身**（同 id、同格式、同扩展名），所有引用该资源的笔记都会看到旋转后的图；不是只改某篇笔记的显示。没有单独撤销；可反向旋转，或从同步历史/备份恢复。
- 旋转会重新编码：PNG 无损；JPEG/WebP 使用质量 92（与 PC 的 0.92 对应）。JPEG 先按 EXIF Orientation 1–8 转正像素再旋转；重新编码后 **EXIF 不会保留**（PC 同样如此）。所以无日期的 `DSC_0001.jpg` 旋转后会从 EXIF 脚注变成「创建时间 …」兜底，这是预期行为。
- 只支持 Android；iOS/web 上不提供此菜单调用（本 APK 仅 Android）。
- **范围限制**：入口在阅读模式的图片长按菜单；Rich Text / Markdown 编辑模式没有 PC 那样的编辑器内右键旋转。与手机现有的「打开/编辑/共享」入口保持同一套交互。

### 实现

- 原生 `work/android-mediastore-native/java/src/net/cozic/joplin/mediastore/ImageRotator.java`（新增）：
  - 魔数识别 JPEG / PNG / WebP；WebP 解析 RIFF 块（`ANIM`/`ANMF` 或 `VP8X` 动画位）拒绝动画，PNG 检查 `IDAT` 前是否有 `acTL` 拒绝 APNG。
  - `BitmapFactory.decodeFile(..., ARGB_8888)` 解码 → JPEG 用 `ExifInterface` 的 Orientation 矩阵转正 → `Matrix.setRotate(clockwise ? 90 : 270)` → 编码：PNG lossless、JPEG q92、WebP q92（API≥30 `WEBP_LOSSY`，旧版 `WEBP`）。输出先写 `.tmp` 再改名替换，`OutOfMemoryError`/异常返回失败原因，不半写。
- 原生 `MediaStoreModule.java` 新增：
  - `@ReactMethod rotateImage(String inputPath, String outputPath, boolean clockwise, Promise)` → `{rotated, reason, path, width, height, outWidth, outHeight, bytes, format}`。
  - `@ReactMethod getImageExifDate(String path, Promise)` → `DateTimeOriginal` → `DateTimeDigitized` → `DateTime` 的原始字符串或 `null`（给日期脚注用，见下节）。
- JS `packages/app-mobile/utils/image/rotateResourceImage.ts`（新增）：校验 mime 与本机状态；把临时文件写到 `cache/rotate-image/<id>-<ts>.<ext>`；调用原生；成功后 `Resource.updateResourceBlobContent(resourceId, outputPath)`（更新 `size`、`updated_time`、`blob_updated_time`，再把临时文件复制到资源路径）；`finally` 清理临时文件。错误按原因转成中文提示。
- 成功后 `invalidateNoteListPreviewCache()`（`NoteListPreview.ts` 新增导出）清空列表预览缓存并通知订阅者，卡片缩略图/大小统计会用新 `updated_time` 重载（v44 的 stats 缓存也就一起刷新）。
- `components/NoteBodyViewer/hooks/useOnResourceLongPress.ts` 增加菜单项、`rotateResourceImage` 调用与 `onResourceUpdated(resourceId)` 回调；`NoteBodyViewer.tsx` 透传；`Note.tsx` 收到后调用已有 `refreshResource()`（清 `attachedResources` 缓存并重取 `noteResources`）。渲染器用资源 `updated_time` 生成 `?t=` 图片 URL，因此阅读模式**立即**加载旋转后的图，无需手动刷新。

### 模拟器实测（中文 AVD 测试数据，v45 最终包）

测试用笔记/资源由 `work/android-v45-features-20270101/make_testdata.py` 写入 AVD 测试库（不是正式手机数据）。

| 图片 | 旋转前 | 操作 | 旋转后（磁盘文件 + 原生日志） | 结果 |
|---|---|---|---|---|
| 四色 PNG 120×60（红/绿/蓝/黄四象限） | 241 B，TL 红、TR 绿、BL 蓝、BR 黄 | 长按 → 向右旋转 90° | 60×120，270 B；`rotateImage right ok orig=120x60 out=60x120 bytes=270 format=PNG`；颜色 TL 蓝、TR 红、BL 黄、BR 绿 | 方向正确；阅读模式立刻显示 60×120 并重新挂好日期脚注 |
| 同上 | 60×120 | 长按 → 向左旋转 90° | 120×60，272 B；`rotateImage left ok orig=60x120 out=120x60 bytes=272 format=PNG`；四角颜色恢复为红/绿/蓝/黄 | 左右互逆，像素无损还原（PNG 编码字节数可略有差异） |
| 紫蓝色 JPEG 100×60，标题 `DSC_0001.jpg`，EXIF DateTimeOriginal 2020-05-06 07:08:09 | 880 B | 向右旋转 90° | 60×100，802 B；`rotateImage right ok orig=100x60 out=60x100 bytes=802 format=JPEG` | 方向正确；EXIF 已去除，脚注由 `EXIF时间 … · 创建时间 …` 变为 `创建时间 2023-02-03 04:05:06`（与 PC 重编码丢 EXIF 一致） |
| 四色 WebP 80×40 | 184 B | 向右旋转 90° | 40×80，720 B；`rotateImage right ok orig=80x40 out=40x80 bytes=720 format=WEBP`；四角颜色顺序正确（有损，通道值仅 1 的舍入差） | 仍为 WebP，显示立即更新，脚注保持 |
| 最终包重测 PNG | 120×60 | 向右旋转 90° | `rotateImage right ok orig=120x60 out=60x120 bytes=270 format=PNG`（pid 3245，22:04:44） | 重新构建后的 DEX 中方法正常 |

每次成功的旋转都核对 DB：`resources.size` 等于新文件大小，`updated_time` 与 `blob_updated_time` 变为当前时间（例 PNG 右转后 `270|1798812023428|1798812023428`）。旋转后返回「Photo Album」列表，V45 测试卡片的元数据由 `4 张 1.9 KB` 更新为 `4 张 2.3 KB`，`cache/note-list-thumbnails/` 出现按新 `updated_time` 命名的新缩略图缓存文件，说明 v44 的 stats 缓存失效与缩略图刷新链路正常。

**未直接验证**：APNG/动画 WebP 的拒绝分支只做了原生代码与最终 DEX 构建（正常 PNG 旋转通过）；GIF 菜单不显示旋转项由 `supportsImageRotation(mime)` 代码路径决定，未单独截图。真实 WebDAV/E2EE 上传（测试 profile `sync.target=0`）：本次沿用 `Resource.updateResourceBlobContent` 的标准资源保存路径，未在真机/真实同步环境验证新 blob 的端到端上传。

## 2. 图片日期脚注（阅读模式，只读显示）

### 行为

- **只在阅读模式（`NoteBodyViewer` 的 WebView）显示**：每张能算出日期的图片下方多一条元数据条（与 PC 的 `joplin-image-date-frame` 同样的包装类、`::before/::after` 只读装饰；不是笔记正文，不改 DB，不会在同步/导出里多出文字）。
- 日期来源与 PC 插件 v1.4.0 对齐：
  1. 资源标题里的日期/时间（`截图 2021-10-02 00-30-58.webp`、`RimWorldWin64 2021-10-04 23-58-25.webp`、`IMG_20230407_154044.webp`、`Screenshot_20190318-124215.webp`、`2023-10-06 10 11 38.webp`、`20211002.webp` 等模式；去掉扩展名和 `WEBRESOURCE` 前缀，非通用来源名保留在括号里）。
  2. 标题无日期且资源为 JPEG 时，原生 `getImageExifDate` 读 EXIF（`DateTimeOriginal` → `DateTimeDigitized` → `DateTime`），显示 `EXIF时间 …`。
  3. 兜底的**最早时间**：资源 `user_created_time/created_time`（创建时间）、`user_updated_time/updated_time`（修改时间）、文件 `birthtime/mtime`（文件时间），排除 2000 年前；无标题日期/EXIF 时只显示它，有则与首选日期一起显示。
- 显示格式与 PC 相同：每条都是 `类型 时间戳`；文件名来源形如 `文件名时间 2021-10-02 08:30:45（四色测试）`；EXIF 为 `EXIF时间 …`；创建/修改/文件时间为 `创建时间 …` 等；两个日期不同则按时间先后排序用 ` · ` 连接（同一毫秒只显示首选日期）。
- **未移植**：PC 的截图文件夹 dHash 匹配（`screenshotDate.js` + `screenshot-dates.json`）。手机上没有 `D:\Picutres\电脑截图`，也没有那份映射文件；32 位哈希标题的剪贴板截图不会停在 pending，而是直接走「最早资源/文件时间」兜底。PC 的 pending 包装/截图时间在 Android 不出现。
- **范围限制**：和旋转一样，只做阅读模式；Android 的 Rich Text（ProseMirror）与 Markdown 编辑器不走 `NoteBodyViewer` 的渲染管线，**编辑模式不显示脚注**（PC 的 TinyMCE 富文本也能显示，这一点未在 Android 复刻）。

### 实现

- `components/NoteBodyViewer/imageDateMeta.ts`（新增）：
  - `parseImageMeta` / `normalizeExifDate` / `formatLocalTimestamp` / `parseDisplayDateMs` / `getEarliestImageMeta` / `formatMetaTime` / `buildImageDateMeta`，从 PC `markdownItPlugin.js` 的日期逻辑移植；为 Hermes 兼容把 4 个标题正则的 negative lookbehind 改为捕获前导非字母数字字符（`(^|[^A-Za-z0-9])` + 尾部 lookahead），语义保持。
  - 对 `noteResources` 中每个图片资源算出最终显示文本；用 `Map<id:updated_time:…, Promise<string|null>>` 缓存（上限 1000）；单资源失败只 warn，不影响渲染。
- `hooks/useRerenderHandler.ts`：监听 `noteResources`，异步 `buildImageDateMeta()`，把 `imageDateMeta: Record<resourceId, text>` 放进 `RenderOptions`（新字段加在 `rendererBundle/types.ts` 的 `RenderOptions` 与 `Renderer.ts` 的 `RenderSettings`）。
- `contentScripts/rendererBundle/contentScript/Renderer.ts`：`rerenderToBody` 设置 `innerHTML` 后调用 `applyImageDateFooters(container, settings.imageDateMeta)`。
- `contentScripts/rendererBundle/contentScript/utils/imageDateFooters.ts`（新增）：仅处理有 `imageDateMeta[id]` 的 `<img>`（优先 `data-resource-id`，回退从 `src` 识别 `:/id`、`<id>.<ext>?t=` 等）；用 `span.joplin-image-date-frame data-date="…" data-source="" data-date-extra="1"` 包住 img；已有 frame 的跳过；不匹配的图片保持原样。
- `contentScripts/rendererBundle/imageDateFooterCss.ts`（新增）：复制 PC 的 `.joplin-image-date-frame` 样式（框/圆角/底部条、日期字体、flex/grid、`[data-source=""]::after` 隐藏、`[data-extra]` 允许换行）；由 `useWebViewSetup.ts` 追加进 `pageSetup.css`。
- renderer 是 WebView 注入 bundle：运行 `yarn workspace @joplin/app-mobile buildInjectedJs` 重建了 `packages/app-mobile/lib/rnInjectedJs/rendererBundle.bundle.js`（以及其它注入 bundle），再 `tsc`/Metro。**以后修改 rendererBundle/contentScript 的源码后必须先重跑 `buildInjectedJs` 再打包**，否则 Metro 用的是旧的 `lib/rnInjectedJs/*.bundle.js`。

### 模拟器实测

中文 AVD 阅读模式打开 `V45 测试笔记：图片旋转与日期脚注`，uiautomator 文本与截图逐条一致：

| 图片测试资源 | 屏幕上的脚注（实测） |
|---|---|
| `四色测试 2021-10-02 08-30-45.png`，创建时间与标题日期相同 | `文件名时间 2021-10-02 08:30:45（四色测试）` |
| `Camera 2022-03-04 05-06-07.png`，创建于 2021-01-01 | `创建时间 2021-01-01 00:00:00 · 文件名时间 2022-03-04 05:06:07（Camera）`（两行换行显示） |
| `DSC_0001.jpg`，EXIF DateTimeOriginal 2020-05-06 07:08:09，创建于 2023-02-03 | `EXIF时间 2020-05-06 07:08:09 · 创建时间 2023-02-03 04:05:06` |
| `Webp测试 2023-01-02 03-04-05.webp` | `文件名时间 2023-01-02 03:04:05（Webp测试）` |
| 上表 JPEG 旋转一次后 | `创建时间 2023-02-03 04:05:06`（EXIF 被重编码去掉后的预期兜底） |

截图：`work/android-v45-features-20270101/evidence/v45-note-reading.png`（四张图的脚注）、`v45-jpeg-after.xml`（旋转后文字）；uiautomator 可读到 `<TextView>` 与 `<Image>` 节点。

## 3. 搜索时匹配笔记本

### 行为

- 在搜索页输入查询时，若匹配到未删除的笔记本，在搜索框与笔记搜索结果之间显示「**匹配的笔记本**」卡片（`MatchedFolders`）：文件夹图标 + 标题（命中的词高亮）+ 上级路径（父级路径，不含自身标题）；最多 30 条；列表最高 190dp，超出内部滚动。
- 匹配规则移植自 PC `folder-children` 1.6.0 的 `findMatchingFolders`：全局匹配（与笔记搜索的「全局/当前文件夹」范围无关）；标题去掉重音、转小写；查询按空白分成多个 token，**每个 token 都要包含在标题中**；排序：完全相等 → 前缀匹配 → 其他，同级按标题 `zh-CN` 再按 id；`deleted_time` 的笔记本排除。
- 点击匹配的笔记本：清空搜索词并派发 `SEARCH_QUERY ''`，然后 `NAV_GO` 到 `Notes`（`folderId`）打开该笔记本。重新进入搜索页时输入框为空（已实测）。
- 仅标题匹配（不匹配路径/正文）；没有匹配时不显示该卡片，原笔记搜索不受影响。无搜索范围限制的全局匹配是 PC 原逻辑。

### 实现

- `components/screens/SearchScreen/folderSearch.ts`（新增）：`normalizeFolderSearchText`、`folderPathString`、`findMatchingFolders`、`MAX_FOLDER_SEARCH_RESULTS=30`、`FolderSearchMatch`。
- `MatchedFolders.tsx`（新增）：主题适配卡片，使用 `Icon ionicon folder-outline`；高亮用主题 `searchMarkerBackgroundColor/searchMarkerColor`；`ScrollView` 设 `maxHeight:190`、`nestedScrollEnabled`、`keyboardShouldPersistTaps="handled"`，点击时键盘不拦截；标题文案用 `_('Matching notebooks')` → `匹配的笔记本`。
- `SearchScreen/index.tsx`：`useMemo(() => findMatchingFolders(props.folders, query))`；在 `SearchBar` 与 `SearchResults` 之间条件渲染；`openMatchedFolder` 清空查询并跳转。
- 本地化：`zh_CN.json` 新增 `Matching notebooks` → `匹配的笔记本`（以及旋转/错误提示等，见下）。

### 模拟器实测

- 搜索框输入 `diary` → 截图/控件树出现「匹配的笔记本」：`Diary 2026`、`Diary 2026 Backup`（路径 `Diary 2026`）、`Archive Diary`；命中片段 `Diary`/`Diary` 黄色高亮；`Photo Album`、`Études` 不出现。
- 点 `Diary 2026 Backup` → 页面标题变为 `Diary 2026 Backup`、显示空笔记本提示「当前没有任何笔记。点击 (+) 按钮创建一个。」；再点搜索图标，输入框显示占位符「搜索笔记、笔记本……」，没有残留 `diary` 或匹配卡片。
- 输入 `photo` → 出现 `Photo Album`；点它 → 打开 `Photo Album`，列表中出现 `V45 测试笔记：图片旋转与日期脚注`（`4 张`、`2.3 KB`）。选中的匹配卡/导航正确。
- 单元测试 `folderSearch.test.ts` 5 个用例：空查询；重音/大小写 + 精确/前缀排序；多 token 全包含；排除已删除 + 祖先路径；30 条上限与同级排序。

## 4. 本地化与用户可见文案

`packages/lib/locales/zh_CN.json` 新增 12 个键（总计 1878 键）：`Rotate left 90°`→`向左旋转 90°`、`Rotate right 90°`→`向右旋转 90°`、`This image type does not support rotation.`→`此图片类型不支持旋转。`、`Could not rotate image: %s`→`无法旋转图片：%s`、`Image is too large to rotate.`→`图片太大，无法旋转。`、`Could not decode the image.`→`无法解码图片。`、`Could not save the rotated image.`→`无法保存旋转后的图片。`、`Could not rotate the image on this device.`→`此设备无法旋转图片。`、`Image is not downloaded yet.`→`图片尚未下载，无法旋转。`、`Could not rotate the image.`→`无法旋转图片。`、`unknown error`→`未知错误`、`Matching notebooks`→`匹配的笔记本`。

模拟器是 `zh-CN` 系统：菜单项、搜索标签、空笔记本提示等均为中文；没有新增英文界面文案。

## 5. 改动文件

完整 diff 见 `source-changes.diff`（相对 v44 源状态；不含生成文件）。

**新增：**

- `work/android-mediastore-native/java/src/net/cozic/joplin/mediastore/ImageRotator.java`（归档在 `android-v45/native-src/`）
- `packages/app-mobile/utils/image/rotateResourceImage.ts`
- `packages/app-mobile/components/NoteBodyViewer/imageDateMeta.ts`、`imageDateMeta.test.ts`
- `packages/app-mobile/contentScripts/rendererBundle/imageDateFooterCss.ts`
- `packages/app-mobile/contentScripts/rendererBundle/contentScript/utils/imageDateFooters.ts`
- `packages/app-mobile/components/screens/SearchScreen/folderSearch.ts`、`folderSearch.test.ts`、`MatchedFolders.tsx`

**修改：**

- `work/android-mediastore-native/java/src/net/cozic/joplin/mediastore/MediaStoreModule.java`（`rotateImage`、`getImageExifDate`）
- `packages/app-mobile/components/NoteBodyViewer/hooks/useOnResourceLongPress.ts`（旋转菜单/错误提示/回调）
- `packages/app-mobile/components/NoteBodyViewer/NoteBodyViewer.tsx`（`onResourceUpdated` 透传）
- `packages/app-mobile/components/NoteBodyViewer/hooks/useRerenderHandler.ts`（算并传递 `imageDateMeta`）
- `packages/app-mobile/components/screens/Note/Note.tsx`（旋转成功后 `refreshResource`）
- `packages/app-mobile/components/NoteListPreview.ts`（`invalidateNoteListPreviewCache`）
- `packages/app-mobile/contentScripts/rendererBundle/types.ts`、`useWebViewSetup.ts`、`contentScript/Renderer.ts`
- `packages/app-mobile/components/screens/SearchScreen/index.tsx`
- `packages/lib/locales/zh_CN.json`

**生成/构建产物（不入库）：**

- `packages/app-mobile/lib/rnInjectedJs/*.bundle.js`（`buildInjectedJs` 重建；Metro 会内联进最终 JS bundle）
- `packages/app-mobile/**/*.js` / `packages/lib/**/*.js`（`tsc` 重新生成）
- `work/android-v45-features-20270101/build-native/` 的 `.class` 与 `dexout/classes.dex`（新 dex 17,188 字节）
- `work/android-v45-features-20270101/build-v45*.log`、`tsc.log`、`buildInjectedJs.log`、`jest-final.log`、`evidence/`、`testdata/`

## 6. 编译、测试、构建

- `yarn workspace @joplin/lib tsc` → 退出 0；`yarn workspace @joplin/app-mobile tsc` → 退出 0。
- `yarn workspace @joplin/app-mobile buildInjectedJs` → 退出 0（rendererBundle 等重新生成）。
- Jest（`--runInBand`，最终一次）：**3 个 suite、29 个测试全部通过**：
  - `NoteListPreview.test.ts` 12/12（v44 原有；包含缓存/大小统计）
  - `NoteBodyViewer/imageDateMeta.test.ts` 12/12（标题日期模式、EXIF 归一化、类型文案、最早时间兜底、单/双日期排序等）
  - `SearchScreen/folderSearch.test.ts` 5/5
- 原生：JDK17 `javac -source 8 -target 8` 编译 `work/android-mediastore-native/java/stubs` 与 `src`，`d8 --release --lib platforms/android-36/android.jar --min-api 24` 输出新 `classes.dex`（17,188 B）。
- 构建：`pwsh -NoProfile -File modern-card-ui-android-2026-12-23-v45/build-apk.ps1`。`BaseApk` 默认指向 v44 APK；`Dex` 默认指向 `work/android-v45-features-20270101/build-native/dexout/classes.dex`；`tools/patch-apk.py` 同时注入新 `assets/index.android.bundle` 与 `classes5.dex`，zipalign + 原 keystore 签名（`CN=Joplin Modern Card, O=Local, C=CN`）。
- **重建注意**：v45 起原生 DEX 与 v43/v44 的不同（多出 `ImageRotator`、`rotateImage`、`getImageExifDate`）；今后从 v45 继续的版本必须用 v45 的 APK 作 BaseApk 或保留/重新注入这个新 dex。修改 rendererBundle 源码后先 `buildInjectedJs` 再 `tsc`/Metro，否则注入的仍是旧 renderer bundle。

## 7. 证据与测试数据（`work/android-v45-features-20270101/`）

- 测试数据生成脚本 `make_testdata.py`、`testdata/`（四色 PNG/JPEG/WebP；五元数据 SQL）。在 AVD `JoplinTest` 的测试库中新增（仅模拟器）：文件夹 `Diary 2026`、`Diary 2026 Backup`（parent=Diary 2026）、`Photo Album`、`Études`、`Archive Diary`；笔记 `V45 测试笔记：图片旋转与日期脚注`（id `b100…0001`，parent=Photo Album）；资源 id `a100…0001`（PNG）、`a200…0002`（PNG 双日期）、`a300…0003`（JPEG EXIF）、`a500…0005`（WebP）。
  - 插入前 AVD 测试库备份：`evidence/joplin-before-v45-tests.sqlite`（测试 profile，不动正式手机数据）。
  - `testdata/testdata.json` 记录了每个夹具资源的标题/字节/SHA-256/期望脚注。
- `evidence/`：`v45-home.png`（v44 卡片元数据仍在）、`v45-test-home.png`、`v45-search-diary.png` + `v45-search-diary.xml`（匹配列表）、`v45-folder-open.png` + `.xml`（Diary 2026 Backup）、`v45-photo-album.png` + `.xml`（Photo Album 列表）、`v45-note-reading.png` + `.xml`（四个脚注）、`v45-rotate-menu.png` + `.xml`（PNG 旋转菜单）、`before/after-<id>.png`、`webp-before/after-right.webp`、`jpeg-before/after-right.jpg`、`v45-rotated-png.png`、`v45-rotated-back-png.png`、`v45-jpeg-rotated.png`、`v45-webp-rotated.png`、`v45-list-after-rotate.png` + `.xml`（卡片 2.3 KB）、`v45-final-launch.png`、`v45-final-reading.xml`、`v45-final-menu.xml`、`v45-final-rotated.png` + `.xml`；`apk-hash.txt`、`install.txt`、`install-final.txt`、`emulator-package.txt`；`check_rotate_png.py`、`joplin-before-v45-tests.sqlite`。
- 日志：`tsc.log`、`buildInjectedJs.log`、`jest.log`、`jest-final.log`、`build-v45.log`、`build-v45-final.log`。

## 8. 已知限制 / 回滚 / 清理

- 只支持 Android；阅读模式才有旋转菜单与日期脚注；编辑模式没有。
- 截图 dHash 匹配未做；无 `EXIF`/无标题日期的资源走资源/文件时间兜底。
- 旋转会重新编码（JPEG/WebP 每次有损；PNG 无损但文件大小可能变化），EXIF 不保留；APNG/动画 WebP 被拒绝（不丢动画）；所有引用同一资源的笔记会一起变；无撤销。
- 旋转/脚注只在模拟器的 10 篇测试笔记（9 旧 + 1 新）和 20 个资源（16 旧 + 4 新）上验证；实体手机 11,991 篇/35,841 资源的性能、真实同步上传/E2EE 没有验证。真实同步前建议用户在真机上先对一张小图测试并检查 PC 同步后的图片。
- **实体手机已安装（2027-01-01 22:52:08）**。v45 含 v43→v44→v45 全部改动，已一次同签名覆盖安装到原 v43 手机，命令：
  `pwsh work/android-install-locked.ps1 -Serial 2NP0224613024021 -Apk modern-card-ui-android-2026-12-23-v45\joplin-3.7.15-softcard-v45.apk -AllowPhysical`
  安装后核对设备端 `base.apk` SHA-256 = `7A5A33FB960EA0F8343D83573196EAF38C6695C09122C4BF87D94E39F6B29105`、`lastUpdateTime=2027-01-01 22:52:08`、`firstInstallTime` 不变；详见上方状态与 `evidence/phone-v45-*.txt`。本次真机安装的原因：用户确认要把 v45 装到手机；真机上只验证了安装、启动、列表显示与首轮同步，没有执行任何会改正式数据的旋转操作。
- APK 回滚：同签名覆盖安装 v43（v45 之前手机版本，`modern-card-ui-android-2026-12-23-v43\...v43.apk`）或 v44（含卡片元数据但不含本页三功能）；两条目仍在原目录。源码回滚：`work/android-v45-features-20270101/backup/` 保存 12 个改动前源文件 + `native__MediaStoreModule.java`/`native__ImageCompressor.java`（本页新增文件删掉/不再引用即可）；恢复 `packages` 后需重新 `buildInjectedJs`、`tsc`、重编 DEX、重建 APK。
- 清理（已执行）：构建中间目录 `modern-card-ui-android-2026-12-23-v45/build/`（430.9 MB）、任务目录里的 `base-v44.apk`（178.2 MB）/`base-v43-classes.dex` 副本、`build-native/stub-classes` 与 `module-classes` 编译中间目录、`D:\Program\Temp\v45_exif_probe.*` 探针均已送回收站（合计约 609 MB）；模拟器 `/sdcard` 与 `/data/local/tmp` 临时文件已删；AVD 已关闭、Android 锁已释放；真机安装日志中的敏感原始 logcat 未落盘，私密真机截图已送回收站。保留 APK、README、diff、tools、构建脚本、logs、evidence、testdata、backup、`build-native/dexout/classes.dex`（新 DEX 是重建 v45 必需产物，需保留到后续版本吸收进 BaseApk）。
