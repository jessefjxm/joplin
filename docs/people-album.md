# 人物相册插件（local.joplin.people）

Joplin 桌面端本地插件，ID `local.joplin.people`，当前版本 **1.2.0**（2027-01-01 晚）。
v1.1.0：入口改到最左侧边栏；v1.2.0：**「标签」「人物」固定在侧栏底部 + 焦点样式统一 + 人物文件夹分类 + 屏蔽/恢复人物**。

## 入口与交互（v1.2.0）

- **固定在左侧栏底部的两个分组**：「标签」和「人物」始终显示在侧栏底部（`folder-and-tag-list` 改为纵向 flex：上方 `.item-list.items` 是可滚动的笔记本树，底部是我们注入的 `#joplin-people-sidebar-host`）。笔记本展开再多/滚到任何位置都不用收起，就能直接点「标签」或「人物」。
- **样式与原生统一**：自定义「标签」「人物」标题使用与原侧栏相同的主题变量（`--mc-accent` / `--mc-accent-soft` / `--mc-radius-sm` / `--mc-surface-muted` / `--mc-border` / `--mc-text*`）；hover 有浅底，**键盘/鼠标聚焦时**为 `outline: 2px solid var(--mc-accent); outline-offset:-2px; background: var(--mc-accent-soft); border-radius: var(--mc-radius-sm)`；打开人物页时「人物」标题同时保持 `active` 高亮。人物行、文件夹行、标签行、按钮均支持键盘 focus 样式。
- **标签**（固定分组）：标题显示标签总数（9）；点击展开后列出当前全部标签（由 Joplin Data API 读取，含 `人物/待命名A–H` 等），点任一标签执行 `openTag` 打开该标签并关闭人物页。默认折叠。
- **人物**（固定分组）：标题显示可见人数（不含被屏蔽）；右侧 `＋` 新建文件夹；可折叠整个分组。默认展开。人物页打开时该标题有蓝色 focus/active 外框。
- **人物文件夹**：
  - 点「＋」输入名称创建空文件夹（trim、≤30 字、同名拒绝，有内联错误提示）。
  - 每个人物行右侧 `⋯` → 菜单含「移到文件夹」（未分组 / 各文件夹胶囊）、「＋ 新建文件夹并移入…」、「屏蔽此人（收进“已屏蔽”）」。
  - 存在文件夹时人物按「文件夹分组（可折叠、显示人数）→ 未分组」排列；空文件夹显示提示「点人物行的 ⋯ 可移进来」。
  - 文件夹标题右侧 `⋯` → 重命名 / 删除（删除需二次点击确认；删除后成员回到未分组，不删人物、不删原图）。文件夹顺序按创建顺序。
  - 文件夹折叠状态、标签/人物分组折叠状态、已屏蔽展开状态存 localStorage；文件夹/成员关系存 `people.json`。
- **屏蔽 / 恢复人物**：`⋯` → 「屏蔽此人」将该人物从普通列表和人物页选择中隐藏（`hidden:true`），收进列表底部「已屏蔽 N」折叠组；若正在看该人物页会先关闭页面回到笔记。展开「已屏蔽」点「恢复」即可还原（`hidden:false`）。当前「人物」计数只算可见人物；「已屏蔽」是折叠收纳的隐藏列表，可随时恢复，人员数据/原图不动。
- **点击人物** → 仍在**笔记列表 + 编辑器**所在主区域打开全宽人物页（Shadow DOM 覆盖层，`left=249, top=38, 1671×1002`；笔记本/标签保持可见）。`照片墙 | 时间线` 按钮、「返回笔记」、Esc 或点击任意笔记本/标签关闭并恢复笔记界面。
- 人物页功能同前：默认照片墙（每次 Joplin 重启回到照片墙），悬停看日记摘录，点击灯箱（大图+人脸框+日记上下文+我的描述+上一张/下一张+打开原日记）；时间线按年分组、目标脸裁图/原图+框切换；年份筛选；姓名/描述自动保存（改名 best-effort 同步试点人物笔记标题）；只引用原资源。
- 命令 `togglePeoplePanel`（标签「人物相册」；「工具」菜单 + `noteToolbar` 工具栏按钮）通过 `postMessage` 开关人物页。

## 存储与数据

- 原照片仍引用 Joplin 资源，**插件不新增/复制 Joplin 资源**（资源总数随同步变动，插件无新增）。
- 插件本地数据目录 `D:\Program\Joplin\JoplinProfile\plugin-data\local.joplin.people\`：
  - `people.json`：`version`、`folders: [{id,name,createdAt}]`、`people`（含 `folder`, `hidden`, `name`, `description`, `pending`…）、85 条 `entries`（bbox%、日记 ID、摘录）。
  - `covers/` 8 头像（160px）；`thumbs/` 71 张照片墙缩略图（420px，按资源去重）；`faces/` 85 张目标脸裁图（112px，按「人物字母_资源ID」命名，合影不同人物各有裁图）。全部约 1.92 MB。
- 重装/更新时 `work/people-plugin/install_people_plugin.py` 会从 `work/people-plugin/data` 复制（当前干净基线：`folders: []`、所有人物 `folder:'' hidden:false`、name 人物 A–H、描述空）。`build_data.py` 已生成 v2 字段（`folders`, `folder`, `hidden`）。
- 旧 v1.0 中间停靠面板已从可见布局消失；Joplin 重启后 `ui.layout` 仍自动保留 `plugin-view-local.joplin.people-people` 隐藏占位（`visible:false, width:250`），不占中间列。

## 安装状态（正式 profile，2027-01-01 晚，v1.2.0）

- `JoplinProfile\plugins\local.joplin.people.jpl`（71,680 B）
- `JoplinProfile\plugin-data\local.joplin.people\`（people.json + 165 文件，约 1.92 MB）
- `plugins.states` 含 `local.joplin.people` enabled；`ui.layout` 中 people 节点 `visible:false`。
- 回滚备份：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`
- 源码 `joplin-plugins/people-album/`，数据/安装脚本 `work/people-plugin/`。

## 构建

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\people-album
python build.py    # -> local.joplin.people-1.2.0.jpl
```

改后需重启 Joplin；缓存没更新时停 Joplin 删除 `JoplinProfile\cache\local.joplin.people\` 再启动。若面板启动瞬间被基础 webview 的重载覆盖，`index.js` 在 0.9s / 2.5s / 6s 后重放 `setHtml/addScript`（`panel.js` 有 `__joplinPeopleLoaded` 防重复，重放安全）。隐藏面板约在启动几秒后完成注入。

## 验证（2027-01-01 晚，正式 profile，Joplin 3.7.27；临时 CDP 9223，验证后退出并正常重启，无 9223）

- 底部固定：窗口最大化 1920×1040 时，`folder-and-tag-list` 高 901，`item-list.items` 578，`#joplin-people-sidebar-host`（标签 9 + 人物 8）位于 `y=616..939`，底边与 folder 底边对齐；**笔记本展开**（树高 3393、scrollHeight>clientHeight，内部滚动）与**笔记本收起**两种状态下 footer 的底边都是 939 / 100% 可见；滚动树时 footer 不动。空树时也在底部（不是紧随标题）。
- 焦点样式：`h.focus()` 后 computed `outline: rgb(29,122,252) solid 2px; outline-offset:-2px; background: rgb(234,242,255)`（与主题 accent 一致）；人物页打开时人物标题 `active` 同样高亮；无焦点时恢复透明无框。
- 标签：点固定「标签」→ 展开 9 个标签（人脸识别试点、人物/待命名A–H）；点击「人脸识别试点」→ Joplin 打开该标签（列表显示其笔记）并关闭人物页；随后 `openNote` 恢复原笔记 `2027.01.01 周五 新年来喽！`。
- 文件夹：UI 创建「亲戚」→ B 行的 `⋯` 选择「亲戚」→ 出现文件夹组（亲戚 1 / 未分组 6）；C 行「新建文件夹并移入」创建「同学」成功；文件夹重命名为「家人」成功；删除（二次确认）后成员全部回未分组；最终 clean：`folders:[]`、所有 `folder:''`。
- 屏蔽：D 行「屏蔽此人」→ 可见行 A,B,C,E,F,G,H（7），出现「已屏蔽 1」；恢复 D 后 8 人、hidden 全部 false、`people.json` 校验通过。
- 人物页：点 A → 显示 50 张照片卡片、人物页 header active 蓝框；返回笔记后正常；全宽页、时间线 50 行、灯箱等沿用 v1.1 验证（截图保留）。
- 截图：`work/people-plugin/joplin-people-pinned.png`（笔记本展开 + 底部固定 + 人物 focus 高亮）、`joplin-people-pinned-collapsed.png`（收起时也底部）、`joplin-people-folders.png`（文件夹 + 已屏蔽）、`joplin-people-wall.png`、`joplin-people-timeline.png`、`joplin-people-modal.png`、`v12-tags.png`（标签展开）。

## 限制 / 后续

- 只覆盖试点 2017–2018 前 8 簇（A–H，85 条；C/D/G 游戏/动漫角色）。
- 侧栏/页面由 `panel.js` DOM 注入（隐藏 webview），依赖 `.folder-and-tag-list` / `.item-list.items` / `.rli-sideBar` 选择器与 `webviewApi`；Joplin 大版本升级需复测。原生「标签」树节点仍在虚拟化列表中（滚动到底部可见）；固定底部的是插件提供的标签列表（当前 9 个，启动时从 Data API 读取快照；新建标签后需重启插件/Joplin 刷新）。
- 扩年份/重聚类需重建 data 并重启；无在线刷新。数据文件夹/屏蔽状态保存在 plugin-data，不随 Joplin 同步；原图/笔记不改。
