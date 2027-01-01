# 人物相册插件（local.joplin.people）

Joplin 桌面端本地插件，ID `local.joplin.people`，当前版本 **1.1.0**（2027-01-01）。v1.1.0 修正入口：不再占用中间独立面板，改为**最左侧边栏的「人物」条目 + 全宽人物页**。

## 入口与交互（v1.1.0）

- **最左侧边栏**（`rli-sideBar` 的 `sidebar-list-items-wrapper` 内、笔记本/标签下面）注入「👤 人物」可折叠分组：8 个人物（A–H）的头像、姓名、待命名标记、照片数（如 `人物 A 待命名 50`）。展开状态与选中人物用 localStorage 记住。
- **点击某个人物** → 在**笔记列表 + 编辑器**所在的主区域打开全宽「人物」页（页面覆盖层从侧栏右边开始，顶栏不遮；笔记列表/编辑器暂时被覆盖，原笔记不动）。点「返回笔记」、按 Esc、或点击左侧任意笔记本/标签即可关闭页面回到原笔记。
- 页面顶部：`照片墙 | 时间线` 分段按钮 + 「返回笔记」。**默认每次加载/重启都是照片墙（B）**；在同一会话内切到时间线（A）后关闭再打开会记住（直到 Joplin 重启）。
- **照片墙（默认）**：宽屏瀑布流（约 6 列）；每张照片在目标脸上画红框、标「第 N 张」；悬停显示日记标题+摘录；点击打开灯箱（大图+人脸框+日记标题/日期/摘录+我的描述+上一张/下一张+打开原日记）。
- **时间线**：按年份分组；每行「目标脸裁图（可切 原图+框）+ 第 N 张 + 日记标题 + 日记摘录」；点击同样打开灯箱。
- **人物档案**：姓名可直接改（失焦保存；不再显示“待命名”，并 best-effort 同步试点人物笔记标题）；「我对 TA 的描述」自动保存（550ms 防抖）到插件数据 `people.json`，每个角色只存一份；年份筛选（全部/2017/2018）。
- **命令/菜单/工具栏**：`togglePeoplePanel` 命令（标签「人物相册」）在「工具」菜单和 `noteToolbar` 工具栏按钮；执行时通过 `postMessage` 让面板脚本开关人物页。

## 存储

- 原照片仍然是 Joplin 资源，只引用；**没有新增/复制 Joplin 图片资源**（插件自身不新增/复制 Joplin 资源；全库资源数随同步变动，2027-01-01 晚检查为 37,168）。
- 插件本地数据目录 `D:\Program\Joplin\JoplinProfile\plugin-data\local.joplin.people\`：
  - `people.json`（姓名、描述、统计、85 条照片条目、bbox 百分比、日记 ID、摘录）
  - `covers/` 8 张头像（160px）
  - `thumbs/` 71 张照片墙缩略图（最长边 420px；85 条按资源去重，合影可属于多个人物）
  - `faces/` 85 张目标脸裁图（112px；按「人物字母_资源ID」命名，同一合影不同人物各有自己的裁图，时间线“只看目标脸”用）
  - 全部约 1.92 MB；不进 Joplin 资源库、不随同步上传。
- v1.1.0 仍保留隐藏的 plugin panel webview，仅用于运行 `panel.js`（注入侧栏人物分组 + 渲染 Shadow DOM 人物页）；Joplin 重启后仍会在 `ui.layout` 里自动保留一个 `plugin-view-local.joplin.people-people` 的**隐藏占位节点**（visible:false, width:250）；它不显示、不占中间列。

## 安装状态（正式 profile，2027-01-01 晚更新为 1.1.0）

- `JoplinProfile\plugins\local.joplin.people.jpl`（40,960 B，1.1.0）
- `JoplinProfile\plugin-data\local.joplin.people\`（people.json + 165 个文件，约 1.92 MB）
- DB `settings.plugins.states` 含 `local.joplin.people: {enabled:true,deleted:false,hasBeenUpdated:false}`
- `settings.json` 的 `ui.layout` 中 `plugin-view-local.joplin.people-people` 是 Joplin 自动重建的隐藏占位：`visible:false, width:250`（不显示、不占中间列；v1.0 的可见 680px 中间面板已移除）
- 备份：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`
- 安装/重装脚本：`work/people-plugin/install_people_plugin.py`（退出 Joplin 后运行；备份 DB/settings、复制 jpl、复制 data、启用插件、确保旧中间面板不可见；Joplin 重启后可能自动重建 `visible:false` 的隐藏占位节点）
- 数据生成：`work/people-plugin/build_data.py`（从 `work/face-pilot/out/` 的 clusters/montage_notes/pilot_created 生成）

## 构建

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\people-album
python build.py    # -> local.joplin.people-1.1.0.jpl
```

修改插件后需重启 Joplin；若缓存没更新，停 Joplin 删除 `JoplinProfile\cache\local.joplin.people\` 再启动。

## 验证（2027-01-01，正式 profile，Joplin 3.7.27）

用临时 CDP 调试实例（9223，验证后退出并正常重启，9223 不再监听）：
- 侧栏注入：`.folder-and-tag-list .sidebar-list-items-wrapper` 末尾出现 `#joplin-people-sidebar-host`（Shadow DOM，8 行头像/姓名/待命名/计数：A 50、B 8、C 7、D 5、E 4、F 4、G 4、H 3）。
- 点击侧栏「人物 A」→ `#joplin-people-page-host` 显示在 `left=249, top=38, 1671×1002`（正好覆盖笔记列表+编辑器，侧栏保留），默认「照片墙」50 张卡片、8 人列表不在页面内（列表只在最左侧栏）。
- 切「时间线」→ 50 行（2018 年 31 / 2017 年 19，后面截图用人物 A）；切「原图 + 框」/「只看目标脸」正常；点行 → 灯箱《2018.1.14 周日 尼亚加拉瀑布游》第 20 张、人脸框、摘录、描述正常。
- 修改人物 A 描述 → `plugin-data/local.joplin.people/people.json` 保存成功；清空后回到空串。
- 「打开原日记」调用 `openNote` 正常（旧版面板时实测切到 2017.1.17 日记后恢复 2027.01.01 笔记）。
- 「返回笔记」/点击左侧「笔记本」标题 → 页面 `display:none`，笔记列表/编辑器恢复，侧栏「人物」分组仍在；`togglePeoplePanel` 命令可隐藏/显示页面。
- 截图：`work/people-plugin/joplin-people-wall.png`（默认照片墙，人物 A，全宽页 + 左侧人物列表）、`joplin-people-timeline.png`（时间线）、`joplin-people-modal.png`（灯箱）。

## 限制 / 后续

- 当前只覆盖试点：2017–2018 日记、前 8 个人脸簇（A–H；C/D/G 为游戏/动漫角色簇），85 条。
- 姓名/描述保存在插件数据；改名 best-effort 改试点人物笔记标题，不改标签名/其他笔记。
- 数据更新（扩年份/重聚类）后需重建 `plugin-data` 并重启；无在线刷新按钮。
- 只桌面端；人物页是 Shadow DOM 覆盖层（DOM 注入，非官方 panel API 的固定面板）；Joplin 大版本升级后需复测选择器（`.rli-sideBar` / `.sidebar-list-items-wrapper`）与 `webviewApi` 消息。
- 回滚：停 Joplin，删 `plugins\local.joplin.people.jpl`、`plugin-data\local.joplin.people\`、`cache\local.joplin.people\`，恢复 DB/settings 备份，重启。
