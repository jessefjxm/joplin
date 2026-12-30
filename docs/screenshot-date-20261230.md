# 截图日期脚注（2026-12-30）

## 问题

- 用户按 Print Screen 触发本地截图小工具：图片进入剪贴板，同时也保存到 `D:\Picutres\电脑截图`（文件名 `YYYY-MM-DD HH-mm-ss.jpg`）。
- 粘贴进 Joplin 后，资源标题是 32 位哈希（如 `60c3f244…webp`），没有 EXIF；图片日期脚注原本只解析资源标题和 JPEG EXIF，所以刚粘贴的截图不显示日期。
- 截图目录里的 14 张图与笔记里的 14 个资源经 dHash 比对全部一致（距离 0–1）；但资源 `created_time` 最近截图文件时间也可能偏差几秒到几十秒，会匹配错文件，不能用“最近时间”代替内容匹配。

## 方案（插件 v1.2.0）

- `markdownItPlugin.js`：资源标题是 `^[0-9a-f]{32}\.[a-z0-9]+$` 且标题/EXIF 都无日期时，输出 pending wrapper：`data-pending="1"`、`data-resource-id`、`data-resource-path`；CSS `[data-pending="1"] { display: contents }` 隐藏脚注栏，图片看起来仍像普通图片。若已有 `<profile>/screenshot-dates.json` 映射，直接按映射显示日期，不进入 pending。
- 新增 `screenshotDate.js`（插件 JS asset，TinyMCE 会加载）：
  - 通过 `window.parent.require('fs')` 读截图目录与 Joplin 资源文件；
  - 用 `window.parent.createImageBitmap` + canvas 把图片缩到 9×8 并计算 64 位 dHash（BigInt）；
  - 要求宽高相同、dHash 距离 ≤ 2；匹配截图文件名解析日期，来源 `截图`；
  - 成功后设置 `data-date` / `data-source`、移除 pending，并把映射写入 `<profile>/screenshot-dates.json`（临时文件 + rename，失败回退直接写）；
  - 匹配不到时先重试（MutationObserver + 2.5 秒定时），30 秒后把 wrapper 还原成普通 `<img>`；
  - 在 Markdown 查看器 iframe 中不能访问父窗口 Node/fs 时安静退出；查看器由内容脚本读取 `screenshot-dates.json` 显示日期。
- 没有新增后台任务，没有改笔记正文/资源文件，没有改 app.asar。

## 文件

- 源码：`joplin-plugins/image-date-footer/`（`manifest.json` 1.2.0、`markdownItPlugin.js`、`screenshotDate.js`、`tinyMceCleanup.js`、`build.py`）。
- 正式 profile 映射文件：`D:\Program\Joplin\JoplinProfile\screenshot-dates.json`（14 条，插件自动生成；可删除，删后下次富文本渲染会重建）。
- 备份：`backup/local.joplin.image-date-footer-1.1.2.jpl`。
- 验证截图：`test-screenshot-date.png`。

## 验证（隔离 profile，Joplin 3.7.27）

- 测试笔记 14 张剪贴板截图（哈希标题、无 EXIF）首次打开：
  - 14 个 wrapper 全部在 3–4 秒内匹配，`pending=0`；
  - 日期为 `2026-12-30 12:19:05` … `12:52:59`，来源 `截图`；
  - `test-profile/screenshot-dates.json` 写入 14 条；
  - 重启后直接读映射，14 个日期仍在且 `pending=0`；
  - 手动动态插入一个 pending wrapper，2.5 秒轮询内也匹配到 `2026-12-30 12:19:05`。
- 正式 profile：生成 `screenshot-dates.json`（14 条），插件 1.2.0 加载，`check-local-mods` 39/39。
- 说明：截图目录匹配由 `screenshotDate.js` 在富文本里执行；Markdown 查看器靠映射文件，因此第一次在查看器看到的新截图若尚未在富文本渲染过，需要切回富文本一次。匹配失败 30 秒后恢复普通图片。

## 清理与回滚

- 回滚：停 Joplin，用 `backup/local.joplin.image-date-footer-1.1.2.jpl` 替换 `JoplinProfile\plugins\local.joplin.image-date-footer.jpl`，删除 cache 下 `local.joplin.image-date-footer` 和 `JoplinProfile\screenshot-dates.json`，重启。
- 已回收：测试 profile/userdata/tmp、测试用临时插件副本（instrumented）等；保留本 README、备份和验证截图。
