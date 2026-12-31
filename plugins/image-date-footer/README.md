# 图片日期脚注（image-date-footer）

Joplin 本地插件，ID：`local.joplin.image-date-footer`。实现方案 A「底部元数据条」：在笔记中的图片下方显示一条很窄的元数据栏，左侧是解析出的日期时间，右侧是截图中除日期外的来源文件名（没有来源时自动隐藏）。

## 显示效果

- 图片本身不变，不修改资源文件，也不修改笔记正文。
- 优先从**资源标题**解析日期（支持 `2021-10-04 23-58-25`、`2021-10-04 23:58:25`、`2023-10-06 10 11 38`、`IMG_20230407_154044`、`Screenshot_20190318-124215`、纯日期等）。
- 标题看不出日期时，**回退读取 JPEG 的 EXIF 拍摄时间**（`DateTimeOriginal` → `DateTimeDigitized` → `DateTime`），显示为 `EXIF时间 2023-...`；当前库中约 924 张无日期标题 JPG 会因此显示日期。
- **兜底时间（v1.3.0）**：始终计算所有资源/文件时间中最早的一个——`user_created_time`、`created_time`、`user_updated_time`、`updated_time`、资源文件的 `birthtime/ctime/mtime`，以及已匹配的截图文件名时间；排除 2000 年以前的值。单独显示时右侧标出来源（`创建时间`/`修改时间`/`文件时间`/`截图`）。
- **所有日期**（包括只有一个日期的图片）都显示为“类型 + 时间戳”成对放在一起，右侧来源列留空；所有时间类型的标签都以“时间”结尾：`文件名时间`、`EXIF时间`、`截图时间`、`创建时间`、`修改时间`、`文件时间`。文件名日期若还有来源名（如 `RimWorldWin64`），放在时间戳后的括号里：`文件名时间 2021-10-04 23:58:25（RimWorldWin64）`，标签本身仍是 `文件名时间`。
- 同时有最早资源/文件时间和文件名/EXIF/截图日期且不一致时，**两个日期都显示**，按实际时间从早到晚排列，用 ` · ` 分隔。例：`文件名时间 2020-10-26 21:33:30 · 创建时间 2026-12-20 13:29:38`。相同时只显示一个。`screenshotDate.js` 在编辑器内直接写回日期时也使用同一格式（`截图时间 ...` / `创建时间 ...`，`data-source=""`）。
- 剪贴板截图（资源标题是 32 位十六进制哈希，如 `60c3f244…webp`，没有 EXIF）会尝试与本地截图文件夹 `D:\Picutres\电脑截图` 里的时间戳文件做感知哈希匹配（dHash）：匹配成功后显示为 `截图时间 2026-...`；匹配失败 30 秒后由兜底时间接管，不留空框。
- 无日期标题、无 EXIF 且不是剪贴板哈希标题的图片（如 `image.webp`、`截图.webp`）会显示兜底的最早资源/文件时间；只有所有可用时间都在 2000 年以前或不可读时才保持原样。
- 使用 CSS `::before/::after` + `data-date` / `data-source` 显示文字，因此在富文本编辑器里保存时不会把脚注写回 Markdown 正文（已在隔离 profile 中验证）。
- 删除图片时自动清理空脚注：`tinyMceCleanup.js` 被 TinyMCE 作为 JS 资源加载，用 `MutationObserver` 移除没有 `<img>` 子元素的 `.joplin-image-date-frame` wrapper；另有 CSS `:not(:has(> img))` 兜底隐藏。
- 在图片前换行后输入的文字不会再被吸进脚注框：`tinyMceCleanup.js` 会把误进入 wrapper 的非图片节点（IMG 之前/之后的文本等）移出到独立的 `<p>`（之前优先复用紧邻的空段落，否则新建；之后新建），并恢复光标；IME 组合期间暂停移动，组合结束后再处理。
- 字体：日期/类型名里的汉字使用 `Microsoft YaHei`（微软雅黑，兼容 `Microsoft YaHei UI`/`PingFang SC` 回退），数字仍优先 `Cascadia Mono`/`Consolas` 等等宽字体；来源列中的汉字同样以微软雅黑回退。
- 深色/浅色主题通过 `--joplin-*` CSS 变量自适应。

## 文件

- `manifest.json` / `index.js`：插件入口，注册 `markdownItPlugin` 内容脚本。
- `markdownItPlugin.js`：解析资源标题/EXIF、包装图片输出、内联 CSS。
- `tinyMceCleanup.js`：富文本编辑器里删除图片后清理空 wrapper、把误入 wrapper 的文字移回独立段落的 MutationObserver 脚本。
- `screenshotDate.js`：在富文本编辑器里读取 `D:\Picutres\电脑截图`，用 canvas dHash 匹配待识别截图并把 `data-date` 填回 wrapper；成功映射写入 `<profile>/screenshot-dates.json` 供 Markdown 查看器复用。
- `build.py`：打包成 `local.joplin.image-date-footer.jpl`。
- `local.joplin.image-date-footer.jpl`：已构建的安装包（当前 1.4.0）。

## 构建与安装

```bash
python build.py
copy local.joplin.image-date-footer.jpl D:\Program\Joplin\JoplinProfile\plugins\
```

重启 Joplin 即可。若修改了内容脚本且插件缓存未更新，删除
`JoplinProfile\cache\local.joplin.image-date-footer\` 后重启。

## 依赖的 app.asar 辅助补丁

富文本编辑器（TinyMCE）渲染前会把 `:/id` 换成 `file:///.../resources/<id>.<ext>`，并且原先不走 `resources` 资源信息；本插件还需要 `app.asar` 中一项很小的补丁
`/* joplin-image-date-resources v1 */`（`useMarkupToHtml` 始终把 `resourceInfos` 传给渲染器），否则富文本模式下拿不到资源标题。补丁脚本见
`work/image-date-footer-20261229/patch-app-asar.mjs`。当前正式 asar 已合并该补丁（也合并了并发的图片右键旋转补丁）。

## 限制

- 只影响桌面端笔记显示（Markdown 查看器 + 富文本编辑器），不改变手机端、Joplin 导出的 Markdown 文本或图片文件本身。
- 日期显示：资源/文件最早时间始终显示（排除 2000 年前）；资源标题 / JPEG EXIF / 截图匹配日期作为“已知日期”并列显示（相同则只显示一个）。三种已知来源和资源/文件时间都没有有效值的图片才不显示。
- 截图匹配的目录写死为 `D:\Picutres\电脑截图`，文件名需包含 `YYYY-MM-DD HH-mm-ss`（也支持紧凑的 `YYYYMMDD_HHmmss`）。只在**文件恰好匹配**（dHash 距离 ≤ 2 且宽高相同）时显示；截图匹配结果在首次于富文本里渲染后写入 `<profile>/screenshot-dates.json`，Markdown 查看器读取该文件显示；从未在富文本渲染过的新截图，在查看器首次打开时可能暂不显示，切回富文本一次即可。
- 只解析 JPEG 的 EXIF；当前库的 WebP 在迁移压缩时已剥离 EXIF（只读检查为 0），PNG/GIF/HEIC 等不解析。损坏或 EXIF 段超过 1 MiB 的图片会安静跳过。
- EXIF 按图片内记录的本地时间显示，不做时区换算；标题已有日期时不会用 EXIF 覆盖标题。
- 有日期的照片（如 `IMG_20230407_154044`、`Screenshot_...`）和只有 EXIF 的相机照片同样会自动显示脚注，因此也可以用于照片。

## 验证记录

隔离 profile 测试（Joplin 3.7.27）：

- 5 张测试图（2026-12-29 加入 EXIF 用例）：3 张生成脚注条（2 张标题日期 + 1 张无日期标题但 EXIF 为 `2023-09-07 16:27:52` / 来源 `EXIF`），2 张无日期且无 EXIF 的图片保持原样。
- EXIF 解析器与 Pillow 对照随机 200 个 JPG：66 个有日期、134 个无日期，0 不一致。
- 在富文本编辑器中追加文字并保存后，Markdown 正文仍是 `![](:/资源ID)`，日期/来源没有被写进正文。
- 截图：`work/image-date-exif-20261229/test-exif-caption.png`、`work/image-date-footer-20261229/test-richtext-caption.png`。
- 删除图片清理（v1.1.1）：隔离 profile 2 张图，删除第一张后 `imgs=1`、`wrappers=1`，第二个脚注保留；真实编辑保存后 DB 正文只有 1 个图片引用且不含 `joplin-image-date-frame`/日期。详见 `work/date-footer-delete-20261229/README.md`。
- 图片前换行输入（v1.1.2）：光标放在 wrapper 开头，换行后输入“俯瞰”，DOM 变成独立 `<p>俯瞰</p>` 在前、`<p><span wrapper><img></span></p>` 在后；wrapper 的 `textContent` 为空，继续输入仍留在独立段落；删除图片仍能清空 wrapper。详见 `work/date-footer-newline-20261229/README.md`。
- 截图匹配（v1.2.0）：隔离 profile 的测试笔记 14 张剪贴板截图（资源标题哈希、无 EXIF）在首次打开时全部从 `D:\Picutres\电脑截图` 匹配到正确时间（12:19:05 … 12:52:59），来源均为 `截图`；重启后直接读取 `screenshot-dates.json` 仍有 14 个日期；动态插入 pending wrapper 也能在 2.5 秒轮询内匹配。正式 profile 已生成 `screenshot-dates.json`（14 条），插件 1.2.0 已加载。详见 `work/screenshot-date-20261230/README.md`。
- 全量统一格式（v1.4.0，Node 渲染测试，真实资源）：旧图 `data-date="文件名时间 2020-10-26 21:33:30 · 创建时间 2026-12-20 13:29:38"`；截图 `data-date="截图时间 2026-12-30 12:19:05"`（不再右侧显示 `截图`）；通用 `image.webp` `data-date="创建时间 2026-12-20 10:50:28"`；带来源名的文件名日期 `data-date="文件名时间 2021-10-04 23:58:25（RimWorldWin64） · 创建时间 2026-12-20 13:24:56"`；所有行 `data-source=""`、`data-date-extra="1"`。`screenshotDate.js` 的匹配/兜底写入同样附带类型后缀。`node --check` 通过；正式 profile 已安装 v1.4.0，`check-local-mods` 39/39。
- 正式 profile 已安装 v1.4.0（2026-12-30），日志确认插件启动。
