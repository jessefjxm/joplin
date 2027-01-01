# 人物相册插件（local.joplin.people）

Joplin 桌面端本地插件，ID `local.joplin.people`，当前版本 **1.3.0**（2027-01-01 晚）。
- v1.1.0：入口改到最左侧边栏（全宽人物页）。
- v1.2.0：「标签」「人物」固定侧栏底部；焦点样式统一；人物文件夹分类；屏蔽/恢复人物。
- v1.3.0：**隐藏上方重复的原生「标签」；原生「笔记本」标题改成与底部相同的折叠头样式（统一图标/字号/配色/焦点 + 折叠箭头 ▸/▾）**。

## 入口与交互（v1.3.0）

- **最左侧栏结构**：`folder-and-tag-list` 被注入样式改为纵向 flex（`min-height:0;overflow:hidden`）：上方 `.item-list.items` 是独立滚动的笔记本树；下方固定 `#joplin-people-sidebar-host`（`flex:0 0 auto`，Shadow DOM；默认高 323，展开标签后 561）。
- **上方重复的原生「标签」已删掉**：注入 CSS 隐藏原生标签头（`.sidebar-list-items-wrapper > .sidebar-header-container:not([data-folder-id])`）以及原生标签行（`[data-tag-id]` / `[data-type="5"]`），`display:none !important`。原生「笔记本」树与「全部笔记」等保持可用，滚动到底部不再出现原生标签段（实测展开标签时隐藏 10 行，scrollHeight 自适应收缩，无大段空白）。
- **原生「笔记本」标题改为同款折叠头**：仍由 Joplin 原生逻辑折叠/展开（点击保留全部行为），但注入样式统一为：高 30、rounded `--mc-radius-sm`、同色 `--mc-text-subtle`、13px、左侧 icon、hover 同色、focus/active 同 `outline:2px solid var(--mc-accent); outline-offset:-2px; background:var(--mc-accent-soft)`；用 `::after` 根据 `aria-expanded` 显示折叠箭头（▸/▾），右侧留出 58px 给原生「折叠全部 / 新建笔记本」两个按钮。原生笔记本标题在树滚动时随内容滚动（不像底部两个固定）。
- **底部固定的「标签」「人物」**（与 v1.2.0 相同样式）：
  - 「标签」：显示数量（9），点击展开/收起当前标签列表（由启动时 Data API 快照）；点任一标签执行 `openTag` 打开标签并关闭人物页。**它是现在唯一的标签入口**（原生标签段已隐藏）。
  - 「人物」：显示可见人数（不含被屏蔽），默认展开，右侧 `＋` 新建人物文件夹。与「标签」标题共用同一套 `.jps-header` 样式和 focus/active 高亮。
- **人物文件夹**：`＋` 新建（内联输入、trim、≤30 字、同名拒绝）；人物行 `⋯` →「移到文件夹（未分组/各文件夹）」「＋新建文件夹并移入…」「屏蔽此人（收进已屏蔽）」；文件夹标题 `⋯` → 重命名 / 删除（二次确认，成员回未分组）；文件夹可折叠，未分组在末尾，空文件夹有提示。关系存 `people.json`。
- **屏蔽 / 恢复**：屏蔽的人从普通列表/可选人物页中隐藏，收进底部「已屏蔽 N」折叠组，展开可「恢复」；不改原图/描述/笔记。
- **人物页**：点人物后在笔记列表+编辑器区域打开全宽 Shadow DOM 人物页（左侧栏保持可见）。默认照片墙，可切时间线；灯箱（大图+人脸框+日记标题/日期/摘录+描述+上一张/下一张+打开原日记）；年份筛选；姓名/描述自动保存（改名 best-effort 同步试点人物笔记标题）；返回笔记/Esc/点侧栏其他项关闭。
- 命令 `togglePeoplePanel`（标签「人物相册」；工具菜单 + noteToolbar 工具栏按钮）通过 `postMessage` 开关人物页。
- 焦点样式：底部「标签」「人物」和上方「笔记本」聚焦时统一 accent 蓝 2px 圆角外框 + accent-soft 底；打开人物页时「人物」标题 active 高亮；人物行/文件夹行/标签行也有键盘 focus 样式。

## 存储与数据

- 原照片仍引用 Joplin 资源，插件不新增/复制 Joplin 图片资源（总数随同步变动）。
- `JoplinProfile\plugin-data\local.joplin.people\`：`people.json`（`version`, `folders:[{id,name,createdAt}]`, `people` 含 `folder`/`hidden`/name/description/pending…, 85 条 entries bbox%/日记 ID/摘录）；`covers/` 8 头像 160px；`thumbs/` 71 缩略图 420px（按资源去重）；`faces/` 85 张 112px 目标脸裁图（按人物字母_资源ID，合影不同人物各有裁图）。约 1.92 MB，本地缓存不进同步。
- 干净基线：`folders: []`、所有人物 `folder:'' hidden:false`、name 人物 A–H、描述空。`build_data.py` 与 `work/people-plugin/data/people.json` 已输出 v2 字段。
- 旧 v1.0 的可见中间面板已隐藏：`ui.layout` 中 `plugin-view-local.joplin.people-people` 是 Joplin 自动保留的 `visible:false,width:250` 隐藏占位，不占中间列。

## 安装状态（正式 profile，2027-01-01 晚，v1.3.0）

- `JoplinProfile\plugins\local.joplin.people.jpl`（71,680 B，1.3.0）
- `JoplinProfile\plugin-data\local.joplin.people\`（people.json + 165 文件，约 1.92 MB）
- `plugins.states` enabled；`ui.layout` people 节点 `visible:false`。
- 回滚备份：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`
- 源码 `joplin-plugins/people-album/`，数据/安装脚本 `work/people-plugin/`。

## 构建

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\people-album
python build.py    # -> local.joplin.people-1.3.0.jpl
```

改后需重启 Joplin；缓存没更新时停 Joplin 删 `JoplinProfile\cache\local.joplin.people\` 再启动。隐藏 webview 基础文档可能晚加载，`index.js` 在启动 0.9/2.5/6s 重放 `setHtml/addScript`；`panel.js` 有 `__joplinPeopleLoaded` 防重复。约启动 9s 内左侧底部出现标签/人物。

## 验证（2027-01-01 晚，Joplin 3.7.27，正式 profile；临时 CDP 9223，结束后正常重启无 9223）

- v1.3 实机（1920×1040）：原生标签头 `display:none`；原生笔记本头 `display:flex; padding-right:58px; ::after "▾"/"▸"`；点击后 `aria-expanded` 切换 → 折叠/展开，arrow 随状态变化；展开时 `scrollHeight 3663/clientHeight 366`（底部标签和人物展开时），树独立滚动；底部 host 始终 `x0..243,y378..939`（标签展开占 561 高）或含折叠状态也贴底。
- 滚动到原树底部：隐藏的原生标签头+9 标签行共 10 个 `display:none`，可见末尾为笔记本项（模板/回收站），`scrollHeight` 自适应 3316，无空白大段。
- 标签仍由底部固定「标签」提供：展开 9 个、点 `人脸识别试点` → openTag 成功并关闭人物页（v1.2 验证）；文件夹/屏蔽/恢复/描述/人物页验证见 v1.2 记录（本轮未改动其逻辑）。
- 正常重启后监听仅 41184；日志 `Starting plugin: local.joplin.people` / `Finished running onStart handler`（v1.3.0）。
- 截图：`work/people-plugin/joplin-people-v13.png`（v1.3：顶部统一笔记本折叠头 + 无原生标签；底部固定标签/人物）；`v13-collapsed.png`（笔记本折叠状态）；此前 `joplin-people-pinned.png`、`joplin-people-folders.png`、`joplin-people-wall.png`、`joplin-people-timeline.png`、`joplin-people-modal.png`、`v12-tags.png`。

## 限制 / 后续

- 只覆盖试点 2017–2018 前 8 簇（A–H，85 条；C/D/G 游戏/动漫角色）。
- 侧栏/页面由隐藏 webview 注入 Shadow DOM；依赖 `.folder-and-tag-list` / `.item-list.items` / `.sidebar-list-items-wrapper` / `.sidebar-header-container[data-folder-id=""]` / `[data-tag-id]` / `[data-type="5"]` / `.rli-sideBar` 等选择器与 `webviewApi`；Joplin 大版本升级需复测。
- 固定「标签」列表为启动时 Data API 快照（9 个）；新建标签重启插件/Joplin 刷新。原生笔记本头仍随树滚动（顶部）；底部标签/人物固定。原生「折叠全部/新建笔记本」两个按钮保留在右上角。
- 文件夹/屏蔽状态存本地 plugin-data，不随 Joplin 同步；扩年份/重聚类需重建 data 并重启；无在线刷新。
