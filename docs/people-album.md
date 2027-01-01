# 人物相册插件（local.joplin.people）

Joplin 桌面端本地插件，ID `local.joplin.people`，当前版本 1.0.0（2027-01-01）。

## 功能

停靠面板 **「人物」**（位于笔记列表与编辑器之间，默认宽度 680，可在 视图 → 更改应用布局 中拖动/移动；工具栏 `noteToolbar` 和「工具」菜单有「人物相册」切换入口）。

- **人物插件列表**：左侧 8 个人物（A–H）的头像（人脸裁图）、姓名、「待命名」标记、照片数 / 日记数；点击切换。
- **默认模式 = 照片墙（B Picasa 风格）**：按人物显示照片瀑布墙；每张图自动在目标脸上画椭圆框并标“第 N 张”；悬停显示日记标题与摘录；点击打开面板内灯箱（大图 + 人脸框 + 日记标题/日期/摘录 + 描述 + 上一张/下一张 + 打开原日记）。
- **可切换到时间线（A）**：顶部 `照片墙 | 时间线` 分段按钮；时间线按年份分组，每行「目标脸裁图（可切换 原图+框）+ 第 N 张 + 日记标题 + 日记摘录」，点击看原图/上下文。默认每次面板加载都是照片墙。
- **人物档案**：名字可直接改（失焦保存；不再显示“待命名”，并 best-effort 同步到试点人物笔记标题）；「我对 TA 的描述」自动保存（550ms 防抖）到插件数据 `people.json`，每个角色只存一份，不写进每张照片/笔记。
- **年份筛选**：全部 / 2017 / 2018。
- **打开原日记**：灯箱里的「打开原日记」调用 Joplin 命令 `openNote` 跳到原日记。

## 存储

- 原照片仍然是 Joplin 资源，只引用；**没有新增/复制任何 Joplin 图片资源**（仍 37,146 个资源，仅上一步试点新增的 8 张人脸拼图）。
- 插件只读自己的本地数据目录 `D:\Program\Joplin\JoplinProfile\plugin-data\local.joplin.people\`：
  - `people.json`（姓名、描述、统计、85 条照片条目、bbox 百分比、日记 ID、摘录）
  - `covers/` 8 张头像（160px）
  - `thumbs/` 71 张照片墙缩略图（最长边 420px；85 条人物条目按资源去重后 71 个文件，合影可同时出现在多个人物里）
  - `faces/` 71 张目标脸裁图（112px；同一合影里不同人物共用原图，但各自 bbox 不同，裁图按当前人物生成时以该簇的 bbox 为准——同一资源若属于多个簇只在后写入的簇里保留一张裁图，运行时人物列表/卡片仍以该资源的缩略图+各自 bbox 画框为准）
  - 全部数据约 1.87 MB
- 这些是本地缩略图缓存，不进 Joplin 资源库、不随同步上传；全量扩展时可清理/重建。

## 安装状态（正式 profile，2027-01-01）

- `JoplinProfile\plugins\local.joplin.people.jpl`（40,960 B）
- `JoplinProfile\plugin-data\local.joplin.people\`（数据：8 人 / 85 条，约 1.87 MB）
- DB `settings.plugins.states` 增加 `local.joplin.people: {enabled:true,deleted:false,hasBeenUpdated:false}`
- `settings.json` 的 `ui.layout` 增加 `plugin-view-local.joplin.people-people`（visible:true, width:680，位于 noteList 与 editor 之间）
- 备份：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`
- 安装/重装脚本：`work/people-plugin/install_people_plugin.py`（需要先退出 Joplin；安装前会备份 DB/settings）
- 数据生成：`work/people-plugin/build_data.py`（从 `work/face-pilot/out/` 的 clusters/montage_notes/pilot_created 生成）

## 构建

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\people-album
python build.py
# 安装：见 work/people-plugin/install_people_plugin.py；或停 Joplin 后复制 jpl 并重启
```

修改插件后需重启 Joplin；若缓存没更新，停 Joplin 删除 `JoplinProfile\cache\local.joplin.people\` 再启动。

## 验证（2027-01-01，正式 profile，Joplin 3.7.27）

用 CDP 调试实例（临时 9223，验证后已退出并正常重启、9223 不再监听）验证：
- 日志 `Starting plugin: local.joplin.people` / `Finished running onStart handler` 两次（调试与正常启动）。
- 面板 iframe 675×1002；默认显示「照片墙」，人物 A 有 50 张卡片；8 个人物列表头像/计数正确。
- 点「时间线」→ 50 行、2018 年 31 张 / 2017 年 19 张；再切回照片墙。
- 点人物 B → 8 张；点第一张 → 灯箱标题《2017.1.17 周二 前往拉斯维加斯③》、人脸框、摘录正常。
- 修改人物 A 描述 → `plugin-data/local.joplin.people/people.json` 保存成功；清空后回到空串。
- 灯箱「打开原日记」→ Joplin 切到 `2017.1.17 周二 前往拉斯维加斯③`；测试后 `openNote` 恢复原笔记 `2027.01.01 周五 新年来喽！`。
- `togglePeoplePanel` 命令隐藏/显示面板正常（宽度 0 ↔ 675）。
- 正常重启后无 9223 调试端口；`ui.layout` 中面板可见、宽度 680。

截图（验证证据）：`work/people-plugin/joplin-after-install.png`（默认照片墙）、`joplin-timeline.png`（时间线）、`joplin-modal.png`（灯箱）。

## 限制 / 后续

- 当前只是试点范围：2017–2018 日记、前 8 个人脸簇（A–H；C/D/G 为游戏/动漫角色簇）；含 50 张人物 A，共 85 条。
- 人物姓名/描述保存在插件数据；改名时会 best-effort 改试点人物笔记标题，但不会改标签名、不会改其他笔记。
- 数据更新（重新跑人脸识别/扩年份）后需要重建 `plugin-data` 并重启（或重新加载插件）；无在线刷新按钮。
- 仅桌面端；缩略图/人脸裁图是本地缓存，不是同步内容；原图不复制。
- 回滚：停 Joplin，删 `plugins\local.joplin.people.jpl`、`plugin-data\local.joplin.people\`、`cache\local.joplin.people\`，恢复 DB/settings 备份（或移除 plugins.states 键与 ui.layout 的面板节点），重启。
