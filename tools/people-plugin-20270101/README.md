# 人物相册插件（local.joplin.people）安装/数据工作目录

当前 **v1.1.0**（2027-01-01 晚，入口修正）；正式 Joplin 已装并正常重启（无 9223 调试端口）。

## v1.1.0 交互（按用户反馈修正）

- **入口在最左侧边栏**：在 `rli-sideBar` 的 `.sidebar-list-items-wrapper` 末尾（笔记本 / 标签下面）注入「👤 人物」分组，8 行头像+姓名+待命名+照片数（A 50 / B 8 / C 7 / D 5 / E 4 / F 4 / G 4 / H 3）。侧栏保留，不再是中间独立面板。
- 点击侧栏某个人物 → 用全宽「人物」页覆盖 **笔记列表 + 编辑器** 区域（`left=249, top=38, 1671×1002`，Shadow DOM，覆盖而非修改笔记）。默认「照片墙」；顶部可切「时间线」；「返回笔记」、Esc、或点击左侧任意笔记本/标签关闭页面，原笔记列表/编辑器即时恢复。
- 页面不含人物列表（列表只在最左侧边栏）；照片墙带人脸框/「第 N 张」、悬停日记摘录、灯箱（大图+框+日记上下文+我的描述+上一张/下一张+打开原日记）；时间线按年分组、目标脸裁图可切原图+框。
- 姓名/描述可在人物页顶部编辑，保存到 `plugin-data/local.joplin.people/people.json`。改名 best-effort 同步试点人物笔记标题。
- 旧的 v1.0 中间停靠面板已隐藏（`ui.layout` 中 `plugin-view-local.joplin.people-people` 是 Joplin 自动保留的隐藏占位：`visible:false, width:250`，不占中间列）；隐藏的 plugin webview 只用于运行 `panel.js`（注入侧栏 + Shadow DOM 人物页）。

## 文件

- 插件源码：`joplin-plugins/people-album/`（manifest.json / index.js / panel.js / build.py / README.md）
- 安装包：`joplin-plugins/people-album/local.joplin.people-1.1.0.jpl`（不入 git）
- `build_data.py`：从 `work/face-pilot/out/` 生成 `data/people.json` + `covers/ thumbs/ faces/`（8 人 / 85 条；71 个去重缩略图；85 张按人物区分的脸裁图；约 1.92 MB）
- `install_people_plugin.py`：Joplin 停止时安装（备份 DB/settings、复制 jpl、复制 data 到 `plugin-data/local.joplin.people`、plugins.states 启用、从 ui.layout 移除旧的 people 面板节点）
- `cdp.mjs`：调试时用的 CDP eval/screenshot 小工具（9223 仅临时；正式运行已关闭）
- 验证截图（v1.1.0，Joplin 实机）：
  - `joplin-people-wall.png`：最左「人物」列表 + 全宽人物页（人物 A 照片墙 50 张）
  - `joplin-people-timeline.png`：人物 A 时间线（50 行）
  - `joplin-people-modal.png`：灯箱（尼亚加拉瀑布第 20 张）
- 回滚备份（工作区根目录）：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`

## 验证记录（2027-01-01 晚，临时 CDP 9223；验证后已退出并正常重启）

- 侧栏 host `#joplin-people-sidebar-host`（Shadow DOM）8 行；`.jps-title`=人物。
- 点击侧栏 A → `#joplin-people-page-host` 显示，rect `[249,38,1671,1002]`；页面内 `.pp-card`=50；`.pp-person`=0（无重复人物栏）；默认（重启后）照片墙。
- 切时间线 → 50 行（2018 年 31 / 2017 年 19）；切回/切人物正常；点击行 → 灯箱（A 第 20 张《2018.1.14 周日 尼亚加拉瀑布游》）。
- 描述输入 → `people.json` 保存，清空后为空串。
- 返回笔记 / 点击笔记本标题关闭页面：`pageHost.style.display=none`，侧栏分组仍在；`togglePeoplePanel` 命令通过 `postMessage` 开关人物页。
- 正常重启（无 9223）：日志 `Starting plugin: local.joplin.people` / `Finished running onStart handler`；`ui.layout` 中 people 节点为 `visible:false` 隐藏占位；`listening: 41184`。

## 已知限制

- 只覆盖试点 2017–2018 前 8 个簇（A–H，85 条；C/D/G 为游戏/动漫角色）。
- 人物页是插件注入的 Shadow DOM 覆盖层（非官方 panel API 固定面板）；Joplin 大版本升级后需复测 `.rli-sideBar` / `.sidebar-list-items-wrapper` 选择器与 `webviewApi` 消息。
- 扩年份/重聚类后要重建 data 并重启；无在线刷新。
- 当前 `togglePeoplePanel` 是隐藏 webview 发消息；如 `panel.js` 尚未加载（启动后约 10 秒内），命令可能暂无响应，等侧栏「人物」出现即可。
