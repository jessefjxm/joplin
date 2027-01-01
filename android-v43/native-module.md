# Android MediaStore 原生模块构建记录

本目录保存 2026-12-24 给 Joplin Android 自定义 APK 增加原生 MediaStore 模块时用到的源码、stub、DEX 和中间产物。最终交付 APK 是 `modern-card-ui-android-2026-12-23-v40/`（v41 是它的 JS-only 增量版本）。

## 为什么需要它

Joplin 官方 3.7.15 的手机图片选择器用 `RNFS.readDir` / `File.listFiles` 扫描 `/storage/emulated/0`。华为 Android 12 的 MediaStore 把同一相机目录分成 `DCIM/CAMERA`（3128 张）和 `DCIM/Camera`（15 张），FUSE 每次只把其中一种大小写子集返回给应用，重启后子集还会切换；系统相册走 MediaStore，所以能看到全部。JS 层补目录别名、改权限、用 SAF 都不能稳定解决，最终改为原生 MediaStore。

## 最终实现

- `net.cozic.joplin.mediastore.MediaStoreModule`：
  - `getImages(Promise)`：查询 `MediaStore.Images.Media.EXTERNAL_CONTENT_URI` 的 `_ID / DISPLAY_NAME / DATE_MODIFIED / SIZE / MIME_TYPE`，返回 `content://media/external/images/media/<id>`；
  - `copyToCache(uri, name, Promise)`：`ContentResolver.openInputStream` 复制到 `cache/image-picker-media/`，返回 `file://`。
- `MediaStorePackage`：传统 `ReactPackage`，`createNativeModules` 返回上面的模块。
- JS `useImageIndex` 优先用原生列表，`ImagePickerModal.confirm` 对 selected content URI 调 `copyToCache` 后再交给 Joplin 插入；没有原生模块时保留旧目录扫描回退。
- **RN 0.81 新架构注意**：官方 base 的 `useTurboModuleInterop` 默认 `false`，旧式 `ReactPackage` 不注册。必须把 `ReactNativeFeatureFlagsCxxAccessor.useTurboModuleInterop()` 的 smali 改成返回 `true`；`BaseReactPackage` 单独不够。不要在 `MainApplication.onCreate` 自己调 `ReactNativeFeatureFlags.override`：`loadReactNative` 前 SoLoader 未初始化，之后 RN 已 override，会报 `Feature flags cannot be overridden more than once`。
- `FeatureFlags.java` 是失败尝试留下的空类，不调用；真正生效的是上面 smali 的 flag patch。

## 源文件

- `java/src/net/cozic/joplin/mediastore/MediaStoreModule.java`
- `java/src/net/cozic/joplin/mediastore/MediaStorePackage.java`
- `java/stubs/**`：编译用的最小 RN bridge 签名桩，运行时使用 APK 里真正的 RN 类；不要把这批 stub 打进 DEX。
- `dexout5/classes.dex`：v40 实际使用的 classes5.dex。
- `apktool-base/`：从 `work/joplin-v5-base.apk` 解码的官方基座，已 patch：
  - `smali_classes4/net/cozic/joplin/MainApplication$reactNativeHost$1.smali` 加 `MediaStorePackage`；
  - `smali_classes2/com/facebook/react/internal/featureflags/ReactNativeFeatureFlagsCxxAccessor.smali` 的 `useTurboModuleInterop()` 返回 true。
- `D:\Program\Temp\joplin-mediastore-apk\`：从 `apktool-base` 复制出的纯 ASCII 构建副本（apktool/aapt2 在中文路径下构建资源会失败）。
- v40 基座 APK 在 `D:\Program\Temp\joplin-mediastore-native-unsigned4.apk`，加入 `dexout5/classes.dex` 为 `classes5.dex` 并替换 JS bundle 后签名，得到 v40。

## 重建命令摘要

```powershell
# 1. 编译 stub 和模块（JDK 17）
$d = 'D:\工作综合区\joplin-migration\work\android-mediastore-native'
New-Item -ItemType Directory -Force -Path "$d\stub-classes5","$d\module-classes5","$d\dexout5" | Out-Null
javac -encoding UTF-8 -source 8 -target 8 -classpath 'D:\Program\Android\Sdk\platforms\android-36\android.jar' `
  -d "$d\stub-classes5" (Get-ChildItem "$d\java\stubs" -Recurse -Filter *.java).FullName
javac -encoding UTF-8 -source 8 -target 8 -classpath "D:\Program\Android\Sdk\platforms\android-36\android.jar;$d\stub-classes5" `
  -d "$d\module-classes5" (Get-ChildItem "$d\java\src" -Recurse -Filter *.java).FullName
d8 --release --lib 'D:\Program\Android\Sdk\platforms\android-36\android.jar' --min-api 24 --output "$d\dexout5" `
  (Get-ChildItem "$d\module-classes5" -Recurse -Filter *.class).FullName
```

```powershell
# 2. 把 patched smali 复制到 ASCII 位置后构建 native APK
java -Xmx4g -jar 'D:\工作综合区\joplin-migration\work\tools\apktool_3.0.3.jar' b 'D:\Program\Temp\joplin-mediastore-apk' `
  -o 'D:\Program\Temp\joplin-mediastore-native-unsigned4.apk'
```

```powershell
# 3. 注入 classes5.dex、替换 JS bundle、zipalign、apksigner（使用仓库同一 keystore）
#    /build-apk.ps1 仍是旧的只替换 bundle 脚本，不能直接用来生成带 native 的 v40/v41。
```

## 踩坑记录

1. **`WritableArray.pushMap(WritableMap)` 编译通过但运行 NoSuchMethodError**：RN 0.81 的实际签名是 `pushMap(ReadableMap)`；stub 必须和真实类一致，否则 MediaStore 查询会被 JS 捕获后静默回退到旧目录扫描。
2. **模块没注册时没有明显报错**：没有 interop 时 `NativeModules.JoplinMediaStore` 是 undefined，JS 回退目录扫描，界面仍有图，必须看 logcat 的 `JoplinMediaStore: getImages called` 才能确认走的是原生路径。
3. **替换 `classes5.dex` 后必须重新签名**：apksigner v1/v2/v3 与现有 APK 同一 keystore；否则真机同签名覆盖安装失败。
4. **不要在中文路径下直接 `apktool b`**：aapt2 会报 `failed to open directory ...res`；复制到 `D:\Program\Temp\...` 再构建。
5. **不要用旧的 `work/joplin-v5-base.apk` + bundle 方式重建 v40+**：那会丢掉 `classes5.dex` 和 interop 补丁；v41 是在 v40 APK 上只替换 `assets/index.android.bundle` 再签名。

## 验证证据

- 模拟器：`adb logcat` 有 `JoplinMediaStore: getImages called`；选中后 `copyToCache ... -> /data/user/0/net.cozic.joplin/cache/image-picker-media/...`；Joplin 日志 `Got file: file:///data/user/0/.../cache/...`；笔记正文插入图片正常。
- 手机（HUAWEI HBN-AL00，Android 12）：`JoplinMediaStore: getImages called`；v40 列表 3547 张，今天 3 张、昨天 10 张、12-22 3 张，缩略图无黑框；用户确认插入正常。
- 当前手机最终版本 v41（v40 + `Note.listPreview` 的 `note_resources` 回退），12.23 日记预览图已显示。
- v40 之后未重启手机复测；`MediaStore` 不依赖目录大小写，但重启场景未再次实测。

## v43 扩展：插图即转 WebP q85（2027-01-01）

- 原生模块 `JoplinMediaStore` 新增 `@ReactMethod compressImageToWebp(String inputPath, String outputPath, int quality, Promise)`；实现在 `java/src/net/cozic/joplin/mediastore/ImageCompressor.java`，返回 `{compressed, reason, path, origBytes, newBytes, width, height, outWidth, outHeight}`。
- 规则：魔数只认 JPEG/PNG；PNG 首个 `IDAT` 前有 `acTL` 则跳过（APNG 保留动画）；JPEG 用 `ExifInterface` Orientation 1–8 + Matrix 转正；`ARGB_8888` → API≥30 `Bitmap.CompressFormat.WEBP_LOSSY` q85（API<30 用等价的 `WEBP` q85 lossy），不缩放；输出严格 `< 原文件*0.95` 才写临时文件并替换目标，否则返回 skip；`OutOfMemoryError`/所有异常返回未压缩结果，原图流程不受影响。
- JS 侧 `packages/app-mobile/utils/image/compressResourceToWebp.ts` 在 `createResourceFromPicker`（`Note.tsx`）保存资源前调用；成功时更新 `mime=image/webp`、`file_extension=webp`、`title=<stem>.webp`，删除旧 `<id>.jpg/.png` 目标，再由上游 `stat` 最终 webp 文件并 `Resource.save()`。GIF/WebP/动画/收益不足不动。
- **构建注意**：新增 Java 方法必须重编 `classes5.dex`，不能只换 JS bundle。本次用 JDK17 `javac -source 8 -target 8` 编译 `java/stubs` + `java/src`，再用 SDK 36 `d8 --release --lib platforms/android-36/android.jar --min-api 24` 输出到 `work/android-webp-compress-v43/build-native/dexout/classes.dex`（约 12 KB）；stub `WritableMap` 补了 `putBoolean(String, boolean)`（真实 RN 接口已有）。随后用 `modern-card-ui-android-2026-12-23-v43/build-apk.ps1`（默认 BaseApk=v42 APK）与新版 `tools/patch-apk.py <base> <bundle> <dex> <out>` 同时注入 `assets/index.android.bundle` 和 `classes5.dex`，zipalign + apksigner。v40–v42 的旧说明（只替换 bundle）不适用于 v43+。
- 验证：中文模拟器（AVD JoplinTest，Android 14）9 张图实测：5 张 JPEG/PNG 压缩（7,262,454→730,808 B，-89.94%，alpha 差 0、EXIF 6 输出 600×800），4 张跳过且 SHA 与源一致；真机 HBN-AL00 2027-01-01 20:05:46 已同签名覆盖安装并核对设备端 base.apk sha256=`b487e177…0aa66c`。详见 `modern-card-ui-android-2026-12-23-v43/README.md`、`work/android-webp-compress-v43/`、`经验心得.md` 第 33 节。
