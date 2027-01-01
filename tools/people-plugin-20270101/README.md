# 人物相册插件（local.joplin.people）安装/数据工作目录

- 插件源码：`joplin-plugins/people-album/`（manifest.json / index.js / panel.js / build.py / README.md）
- 安装包：`joplin-plugins/people-album/local.joplin.people-1.0.0.jpl`（不入 git）
- 本目录脚本：
  - `build_data.py`：从 `work/face-pilot/out/`（clusters.json、montage_notes.json、pilot_created.json）生成 `data/people.json` + `covers/ thumbs/ faces/`（8 人 / 85 条，约 1.87 MB）
  - `install_people_plugin.py`：Joplin 停止时安装（备份 DB/settings、复制 jpl、复制 data 到 plugin-data、plugins.states、ui.layout 插入人物面板）
  - `cdp.mjs`：调试时用的 CDP eval/screenshot 小工具（9223 仅临时；正式运行已关闭）
- 验证截图：`joplin-after-install.png`（默认照片墙，Joplin 实机）、`joplin-timeline.png`（时间线）、`joplin-modal.png`（灯箱）
- 备份：`../backup-before-people-plugin-20270101.sqlite`、`../settings-before-people-plugin-20270101.json`
- 数据临时目录：`data/` 为安装源，`plugin-data/local.joplin.people/` 为运行时数据（插件启动时读取；编辑名称/描述写回这里的 people.json）。

## 当前状态

正式 Joplin 已在正常模式运行（无 9223 调试端口），加载 `local.joplin.people` 1.0.0；`ui.layout` 中 `plugin-view-local.joplin.people-people` 位于 noteList 与 editor 之间，可见宽度 680。默认显示「照片墙」，可切「时间线」。
