# 图片日期脚注（方案 A：底部元数据条）实施记录

时间：2026-12-29 10:06–10:30（Asia/Shanghai）

## 结果

- 采用**本地插件 + 很小的 app.asar 辅助补丁**实现：
  - 插件：`joplin-plugins/image-date-footer/`，ID `local.joplin.image-date-footer`（显示名「图片日期脚注」），已安装到 `D:\Program\Joplin\JoplinProfile\plugins\local.joplin.image-date-footer.jpl`。
  - app.asar 补丁标记：`/* joplin-image-date-resources v1 */`。只做一件事：富文本模式（TinyMCE）渲染时，`useMarkupToHtml` 也把 `resourceInfos` 传给渲染器，使插件能从资源标题取到日期。
- 当前正式 `app.asar` 为 **`894a886cfa96db7032bc84b8671ef697c2c0223495cd8f61a00e1f79cc4e5594`**：
  - 这是与并发会话的 `image-rotate-menu` 补丁（图片右键旋转 90° + 菜单图标）合并后的包；
  - 两个标记都在正式包中：`/* joplin-image-date-resources v1 */`、`joplin-rotate-image-menu`；
  - 文件清单无增删（7,653 条）。
- `work/local-mods/check-local-mods.mjs`：**34/34 全部通过**（已登记 `image-date-resources` 和 `image-date-footer-plugin` 两项）。
- 插件已在隔离 profile 验证：3 张有日期标题的图显示脚注条，无日期图保持原样；富文本中编辑并保存后 Markdown 正文不含日期/来源文字（显示层不改正文）。
- 截图证据：`test-richtext-caption.png`（脚注条可见）、`test-richtext-v3.png`、`test-viewer.png`（若存在）。隔离测试使用一次性 profile/测试 app 副本，已清理。

## 显示约定

- 日期来源：资源标题（即文件名），例如 `RimWorldWin64 2021-10-04 23-58-25.webp` → 左 `2021-10-04 23:58:25`，右 `RimWorldWin64`。
- 通用名（`截图`、`Screenshot`、`IMG`、`image` 等）不会作为右侧来源显示；无日期标题的图片不生成脚注条。
- 支持格式：`YYYY-MM-DD HH-MM-SS`、`YYYY-MM-DD HH:MM:SS`、`YYYY-MM-DD HH MM SS`、`IMG_YYYYMMDD_HHMMSS`、`Screenshot_YYYYMMDD-HHMMSS`、纯日期等。
- 所有在文件名/资源标题中带日期的图片（包括照片，如 `IMG_20230407_154044.webp`）都会显示；没有日期标题的图片（如大量迁移来的 `image.webp` / `截图.webp`）不会显示。

## 所有图片/照片的边界

- **能自动显示**：标题里带日期的图片（当前库中约 8,600+ 个资源，含 `IMG_`/`Screenshot_` 类照片）。
- **不能自动显示**：标题为 `image.webp` / `截图.webp` / `clipboard.webp` 等通用名且没有日期的图片；照片的 EXIF 拍摄时间未接入。
  - 只读检查发现：无日期标题的 JPG 中约 924 张仍有 EXIF 拍摄时间；无日期标题的 WebP 均无 EXIF（迁移压缩时已剥离）。如需要，可以另做一次性脚本把 EXIF 日期补进这些 JPG 的资源标题，或扩展插件读取元数据索引。
- 只作用于桌面端显示；手机端、导出 Markdown、图片文件本身不会出现日期条。

## 回滚

- 只撤掉本次日期脚注：
  - 停 Joplin，删除（或移入回收站）`JoplinProfile\plugins\local.joplin.image-date-footer.jpl` 和 `JoplinProfile\cache\local.joplin.image-date-footer\`；
  - 把 `backup/app.asar-before-image-date-footer-rotate-base-f82132c8.asar` 复制回 `D:\Program\Joplin\resources\app.asar`（保留并发 image-rotate-menu 补丁，去掉本补丁）。
- 恢复到本次操作前的原始 asar（sha256 `018249be…`）：`work/image-rotate-menu-20261229/backup/app.asar-before-rotate-menu-20261229.asar`（该备份由并发会话保存；本目录不再另留重复副本）。
- 插件源码与构建：`joplin-plugins/image-date-footer/`（`manifest.json`、`index.js`、`markdownItPlugin.js`、`build.py`、`.jpl`）。

## 文件

- `patch-app-asar.mjs`：对解包源树打 `joplin-image-date-resources v1` 补丁（幂等，检查唯一匹配）。
- `build-asar.mjs`：打包并核对文件清单、记录 sha256。
- `backup/app.asar-before-image-date-footer-rotate-base-f82132c8.asar`：回滚到仅含并发 image-rotate-menu 补丁。
- `test-richtext-caption.png`：隔离 profile 富文本脚注条效果截图。
- `test-richtext-v3.png`：隔离 profile 富文本整体截图。
- `prepare_test_profile.py`：隔离测试 profile 准备脚本（测试副本已清理）。
- 说明：构建时曾先产出过中间包 `90ef2a82…`（只含本次补丁、不含并发 image-rotate 补丁）；发现并发会话的正式包 `f82132c8…` 后，已基于 `f82132c8…` 解包重新打补丁合并，最终正式包为 `894a886c…`。中间包不安装。

## 清理

已送回收站：隔离测试 app 副本与测试 profile、解包源树 `src`/`src-merged`、中间合并 asar、旧截图与测试日志、`find-lock.ps1`。

暂时保留（被 DSH 主进程 PID 29908 占用，重启 DSH 后可删除）：
- `app-3.7.27-image-date-footer.asar`（中间包 90ef，约 218.8 MB）
- `test-app/resources/app.asar`（测试 app 副本残留的同一中间包，约 218.8 MB）

保留的交付/回滚文件：`README.md`、两个脚本、`backup/app.asar-before-image-date-footer-rotate-base-f82132c8.asar`、两张验证截图。
