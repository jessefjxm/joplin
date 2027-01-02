# 人物相册插件（local.joplin.people）

Joplin 桌面端本地插件，ID `local.joplin.people`，当前版本 **1.12.0**（2027-01-02 午）。
- v1.1.0：入口改到最左侧边栏（全宽人物页）。
- v1.2.0：「标签」「人物」固定侧栏底部；焦点样式统一；人物文件夹分类；屏蔽/恢复人物。
- v1.3.0：删重复原生标签、原生笔记本头改样式（但标题随树滚动，底部空白/频闪，已废弃）。
- **v1.4.0：固定「笔记本」标题栏在顶部 + 把两个按钮放进标题栏；用稳定的隐藏行/重叠布局修复底部大空白和频闪。**
- **v1.5.0：清理人脸试点笔记本/标签；人物可「关联合并」（同照片去重）；⋯ 子菜单改为悬浮弹层不再挤压列表；点人物页头像可从 TA 的照片里换头像。**
- **v1.12.0 数据应用（2027-01-02 15:11）：保守重聚类候选全部采纳——53 张高置信照片补进 15 位现有人物 + 229 个新人物候选簇（1,297 张，ID AT–JN，均为「人物 XX」待命名，在新扫脸）→ 正式数据 272 人 / 2,969 条 entries / 11 条关系；未应用 73 张中置信参考。详见 `work/face-recluster-20270102/README.md`。**
- **v1.12.0：修复「打开原日记」——点击后主进程确实切到了目标日记，但人物页 overlay 没关，把日记挡在后面；现在成功打开后自动关闭人物页，直接显示原日记；失败时才保留页面并提示错误。**
- **v1.11.0：侧栏三个标题（笔记本/标签/人物）常驻可见——标签、人物标题在 `.jps` 内 sticky 固定在滚动区顶部；点击下方人物不再跳回列表顶部（renderSidebar 保存并恢复 `.jps.scrollTop`），人物标题不再加 active 高亮（避免像焦点）。**
- **v1.10.0：「关联到另一人物」弹层也加了姓名搜索框，并默认隐藏已屏蔽人物（「显示已屏蔽（N）」切换按钮）；搜索与显示开关组合生效。**
- **v1.9.0：选择关系对象/转移目标时，已屏蔽人物默认不显示；弹层顶部有「显示已屏蔽（N）」切换按钮，按需才显示。**
- **v1.8.0：新增「关系网络」——以当前人物为中心的社交关系图与关系列表；可添加/编辑/移除关系，双向各有称呼（如「王旻 是 王弘宇 的 爸爸」「王弘宇 是 王旻 的儿子」），支持预设自动带出对方称呼。**
- **v1.7.0：可转移人脸归属——人物页「选择照片 / 转移归属…」批量勾选（或灯箱单张「转移归属…」），可转给已有的人或新建一个人物（母女误聚类可按照片拆开）。**
- **v1.6.0：时间线按日记日期真实排序（正序 ↑ / 逆序 ↓ 可切）；「只看目标脸 / 原图 + 框」改成显式双态分段按钮（非 checkbox 样式）；图片改为按需加载以支持更多日记/人物；扩展扫脸已全部完成并应用：13,029 个新 face，新增 36 个新人物簇，总计 43 人 / 1619 条 entries。**

## 入口与交互（v1.6.0）

- **左侧栏布局**（`.folder-and-tag-list` 注入为纵向 flex，`min-height:0;overflow:hidden`）：
  1. 顶部固定 `#joplin-people-notebook-host`（Shadow DOM，高 30）：自定义「笔记本」折叠头 —— 图标 + 笔记本 + ▸/▾；右侧两个按钮：**折叠/展开全部笔记本**（调用隐藏的原生 `-collapseall` 按钮，也就是 `toggleAllFolders`）与 **＋ 新建笔记本**（调用原生 `-newfolder`，打开 Joplin 原生新建笔记本对话框）。三个控件随标题栏固定在顶部，树滚动不消失。
  2. 中间 `.item-list.items`（弹性高度，原生虚拟化笔记本树滚动）。原生「笔记本」头与原生「标签」头被 `visibility:hidden`（保留 30px 行高）并通过布局重叠隐藏：列表 `margin-top:-30px` 让原生笔记本头藏到自定义标题栏后面；`#joplin-people-sidebar-host` 底部固定并在顶部 `margin-top:-30px` 盖住隐藏标签头。原生右上两个绝对定位按钮 `display:none`（已由自定义标题栏按钮替代）。**不再用 display:none 隐藏虚拟化行**，高度恒稳定，不会频闪。
  3. 底部固定 `#joplin-people-sidebar-host`（Shadow DOM，高 71 折叠时 / 323 仅人物展开 / 561 标签+人物都展开）：同款「标签」「人物」折叠头（图标/字号/焦点蓝框/active 与自定义笔记本头一致）。
- **笔记本折叠**：点自定义「笔记本」头切换 `joplinPeopleNotebookCollapsed`；折叠时给 `html` 加 `jpc-notebooks-collapsed` → 隐藏 `.item-list.items`，`#joplin-people-sidebar-host` 自动回到底部；标题栏仍固定顶部，箭头 ▸/▾。展开恢复原滚动位置。保留原生全部/新建按钮在标题栏右侧（不再漂浮）。
- **标签**：底部「标签」组显示数量（9），展开列出全部标签；点任一标签执行 `openTag` 并关闭人物页。启动时通过 React fiber 找到原生 `ItemList.items` 里的 tagHeader，调用它自己的 `onClick` 把全局设置 `tagHeaderIsExpanded` 置为 false（持久化；`ensureNativeTagsCollapsed`，每个进程只做一次）。因此原生标签列表只保留一个被重叠覆盖的 30px 隐藏头，不会出现 9 行占位/空白；正常重启后设置已是 0，无需再次操作。
- **人物**：同 v1.2（＋新建文件夹；人物行 ⋯ → 移到文件夹 / 新建并移入 / 屏蔽；文件夹 ⋯ → 重命名 / 二次确认删除；组折叠、未分组在末尾；已屏蔽 N 折叠组可恢复；计数只算可见）。人物页打开时「人物」标题保持 active 高亮；底部两组标题在 mouse/keyboard focus 时与原侧栏一致的蓝色 2px 圆角外框 + accent-soft 底。
- **人物页**：点人物后在笔记列表+编辑器区域打开全宽 Shadow DOM 人物页（侧栏保持）。默认照片墙，可切时间线；灯箱（大图+人脸框+日记标题/日期/摘录+描述+上一张/下一张+打开原日记）；年份筛选；姓名/描述自动保存（改名 best-effort 同步试点人物笔记标题）；「返回笔记」/Esc/点侧栏其他项关闭。
- 命令 `togglePeoplePanel`（「人物相册」，工具菜单 + noteToolbar 按钮）通过 `postMessage` 开关人物页。
- 说明：隐藏的 plugin webview 只用于运行 `panel.js` 注入侧栏/人物页；`index.js` 启动 0.9/2.5/6s 重放 `setHtml/addScript`（`__joplinPeopleLoaded` 防重复）处理隐藏 iframe 基础文档晚加载。首次启动/同步中侧栏注入可能要等十几秒到几十秒才出现，属 Joplin 启动时序。

## v1.5.0 增量（2027-01-01 晚）

- **试点清理**：Joplin 笔记本「[试点] 人脸识别」及其中 9 篇笔记已移入 Joplin 回收站；9 个试点标签（`人脸识别试点`、`人物/待命名A–H`）和 8 张试点拼图资源已删除；插件不再尝试同步 pilot 笔记标题，`people.json` 里的 `pilotNoteId` 已去掉。底部固定「标签」在 0 个标签时保持折叠（不再出现“暂无标签”占位）。侧栏人物和用户编辑（名字/描述/亲戚文件夹/已屏蔽）全部保留。
- **悬浮菜单（不挤压列表）**：人物行 ⋯ / 文件夹 ⋯ 菜单改为挂到 `body` 的 `#joplin-people-popup-host`（独立 Shadow DOM，`position:fixed;z-index:9999`），按按钮位置向上/向下定位，宽度 214px，超出侧栏可浮到笔记列表上方。打开菜单时 `.folder-and-tag-list`、`#joplin-people-sidebar-host` 高度与所有人物行位置完全不变（实测 317→317；文件夹菜单 286→286）。点空白处/按 Esc/点取消关闭。菜单内容：移到文件夹胶囊（未分组/各文件夹）、＋新建文件夹并移入、关联到另一人物（同一人）、屏蔽；文件夹菜单：重命名/删除（二次确认）。
- **关联/合并同一人物（去重）**：人物 ⋯ →「关联到另一人物（同一人）…」→ 选择要合并到的目标人物。`mergePerson` 把源人物的条目按 `resId` 做并集：目标已有照片优先保留，源里重复同一张资源的条目不重复计数；**真实数据中 G 的 4 张照片全部已包含在 C 的 7 张里，合并后 C 仍为 7 张（不是 11），C 7 篇日记 / 2017,2018 / 唯一 resId 7；G 整行移除，条目总数 85→81**。合并时描述去重拼接（目标含源相同描述不重复）、`pending` 仅两者都待命名才待命名、`hidden` 仅两者都隐藏才隐藏；目标目录为空才继承源目录。写盘前在 plugin-data 保存 `people.json.bak-merge-<UTC时间>.json`。主进程与页面本地状态同时合并并重排 index=1..N、更新 count/diaryCount/years；若当前页选中源人物则切到目标。
- **更换头像（从某张照片的脸）**：人物页头部头像变为按钮（右下蓝色 ✎ 小标），点击弹出「更换 XX 的头像」网格：列出该人物全部条目的目标脸裁图（当前使用的头像有蓝框高亮），点一张即保存；灯箱也新增「用这张脸做头像」按钮。主进程 `savePerson({coverEntry})` 按人物当前条目 index 找 `entry.crop` 并写回 `people.json.cover`（也保留 `cover` 相对路径校验）；侧栏头像/人物页头像即时更新，失败回滚。已实测（选中后 raw cover 变为 `faces/C_e5e096….jpg`、侧栏/页头同步、toast“头像已更换”，测试后已还原为 `covers/C.jpg`）。
- **payload 精简**：不再为每条 entry 附带 file-path 字段（头像用 coverEntry index）；本地缩略图缓存现为 thumbs 300px q70、faces 96px q80、covers 128px q82，HTML 从约 3.0MB 降到约 1.76MB，低于 Joplin `setHtml` 约 3,000,000 字符的隐性上限，保证头像/描述变长后也不容易顶到上限；`build_data.py` 常量同步（THUMB=300/FACE=96/COVER=128）。
- **调试提示**：Joplin 面板是隐藏 webview；其基础脚本用 `requestAnimationFrame` 发 ready 消息。若 Joplin 窗口被完全遮挡/隐藏（`document.visibilityState === 'hidden'`，例如全屏游戏蓋住），rAF 不执行、setHtml 已调用但面板脚本不会加载（`useHtmlLoader: isReady false`）；把 Joplin 窗口切到前台后约 0.5s 自动加载。不是插件死循环。本次最终正常模式仍无 9223。

## v1.6.0 增量（2027-01-01 晚）

- **时间线修复**：`entryTimestamp(e)` 把日记标题日期 `YYYY.M.D` 解析为 UTC 毫秒（后续新条目另有 `timestamp` 字段）；`timelineEntries()` 按时间戳排序（同时间按 index），`timelineHTML()` 的年份分组按 `state.tlAsc` 正/逆序。工具栏新增「时间」分段按钮 `正序 ↑` / `逆序 ↓`（`state.tlAsc`，默认逆序＝新→旧）；实测 A：逆序 2018.12.21 → … → 2017.1.13，正序 2017.1.13 → … → 2018.12.21，年份 2017/2018 也随之换序。
- **显示模式按钮**：去掉原来的单按钮 chip（像 checkbox 的开关）；时间线工具栏改为「显示」双态 segmented control：`只看目标脸` / `原图 + 框`（`data-tl-mode="crop|photo"`，aria-pressed），当前模式用蓝色实底；`state.tlPhoto` 由它设置。实测 photo 模式 50 个 `.pp-photo`、0 个 `.pp-crop`，crop 模式相反。
- **按需加载图片（为扩展扫脸准备）**：初始 `setHtml` 不再内嵌所有 base64 图片——`buildPayload` 只传 people/entries 元数据（`cover`/`thumb`/`crop` 是相对路径）；`panel.js` 用 `imgTag(path)` + `data-asset` 渲染，`hydrateAssets(root)` 批量 `postMessage({type:'getImages',paths})` 到主进程 `getImages()`，主进程读 `plugin-data` 的 JPEG 转 data URL 返回，面板 `assetCache` 缓存并回填三个 shadow root。HTML 从 ~1.76MB 降到 ~50KB（81 条时），头像/封面/墙/时间线/灯箱/头像选择器/合并弹层弹窗均适用；实测侧栏 3 个头像与 A 墙 51 张、时间线 50 张全部加载（0 占位）。
- 兼容：`setAvatarFromEntry` 现在写 `p.cover = e.crop`（路径），主进程 `coverEntry` 校验不变；`mergePerson` 去重按 `resId` 逻辑不变；新增 cover 文件可支持 `covers/[A-Z]+.jpg`（AA 等新 ID）。
- **扩展扫脸已完成（2027-01-02 08:52–08:58）**：`work/face-expand/face_scan_ext.py` 扫完剩余 **15,655** 个日记资源（2000–2027），扩展 face **13,029**（pilot 618 合计 13,647）；`integrate.py --apply --min-photos 3 --max-new 36` 后：A +360→410 张/227 篇、E +91→95 张、F +162→166 张；新增 36 个自动簇 `I..AR`（18–61 张/人，共 925 条）→ **43 人 / 1619 entries**；新文件夹「新扫脸」(`auto-newfaces`) 默认折叠；B/C/D/H 保持屏蔽，F 自定义头像、A/E/F「亲戚」、人名/描述全部保留。备份 `people.json.bak-expand-20270102-085236`。详情/数据见 `work/face-expand/README.md`。

## v1.7.0 增量（2027-01-02 午）· 转移人脸归属

当自动聚类把两个很像的人（如母女）合进同一人物时，可以按照片把人脸/条目转移出去：

1. **批量拆开（推荐）**：打开被误聚类的人物页 → 工具栏「选择照片 / 转移归属…」→ 卡片/时间线行右上出现圆形勾选标记，点照片选中/取消（可跨年份，可切照片墙/时间线）→ 底部悬浮条约 `已选 N 张 [全选当前] [清空] [转移到…] [取消]`。点「转移到…」→ 目标弹层：顶部可输入新人物名字（如「女儿」/「妈妈」）点「＋ 新建人物并转移」，或在下面 42 个已有人的列表里点一个已有目标（列表显示头像、姓名、照片数，已屏蔽的人有标注，不包含源人物）。
2. **单张转移**：点开某张照片的灯箱 → 新增「转移归属…」按钮（与上面同一个目标弹层）。
3. 取消/点遮罩/Esc 关闭；Esc 在多选模式先退出多选，不会关闭人物页。选择目标后立即保存；成功后 toast「已把 N 张转给「X」」，自动退出多选并刷新侧栏/人物页。
4. **数据行为**（`index.js transferEntries`）：
   - 先写回滚备份 `people.json.bak-transfer-<UTC时间>`；
   - 按 `resIds` 在源人物里找条目；目标可以是已有 `targetId`，或不填 `targetId` 用 `newName` 新建；
   - 新人物：取下一个未用 ID（当前到 AR，下一个 AS；跳过已合并的 G）；名字=输入（trim ≤30 字）或 `人物 <id>`（留空时 pending）；`folder` 继承源人物（默认在新扫脸）；`cover` 直接用移入的第一张脸裁图；`autoCluster:false`, `splitFrom:源id`；
   - 条目移动到目标（`person=targetId`）；目标已有同一 `resId` 时保留目标原条目、丢弃被移动的重复项并在结果 `skipped` 报告；源/目标各自按 timestamp,index 排序后重排 `index=1..N`，重算 `count/diaryCount/years`；
   - 若源人物转完已无照片，自动移除该人物（当前页切到目标）；否则留在原处。
   - 不改源/目标的名字、描述、目录、隐藏、头像；不动其他人物；主进程写盘后返回 `moved/skipped/sourceRemoved/targetCount/target`，面板同步本地 state（不整页重载）。
5. **实测**（用正式数据做过端到端，随后从测试前备份还原；测试产生的 transfer 备份已回收）：
   - AR 18 张 → 多选 2 张 → 新建「测试女儿」：新人物 AS 2 张/pending=false/在 新扫脸、cover 用移入 crop；AR 16；总 44 人 / 1619 条；页面 toast「已把 2 张转给「测试女儿」」。
   - 从「测试女儿」灯箱单张转给已有 A：A 410→411、AS 2→1，toast「已把 1 张转给「王弘宇」」。
   - 再把 AS 剩下 1 张转给 A（该 res 已在 A）：`moved=0, skipped=1`，A 仍 411，AS 0 → 被自动移除，总 43 人 / 1618 条，toast 明示「1 张目标已有，已去重；原人物已无照片，已移除」。
   - 还原后正式数据：43 人 / 1619 条；用户自建的「大学同学」文件夹/移动均保留；A 410；无 AS。
6. 截图：`v17-select-mode.png`（AR 多选 18 可选/已选 0 条）、`v17-transfer-picker.png`（把 2 张转给谁：42 个已有目标 + 新建输入框）。
7. 主进程 `nextFreePersonId` / `transferEntries`；面板 `startSelectMode/exitSelectMode/openTransferForSelection/openTransferForEntry/submitTransfer/applyLocalTransfer`；样式 `.pp-select-tick/.pp-select-bar/.pp-transfer-*`。

## v1.8.0 增量（2027-01-02 午）· 社交关系网络

- **入口**：人物页顶部视图分段现在是 `照片墙 | 时间线 | 关系网络`；标题副标题 `关系网络 · 本地配置，不写回日记`；header stats 末尾显示 `N 条关系`。
- **关系网络视图（第三视图）**：
  - 以当前人物为中心（大圆头像）的 ego 网络图：邻接人物围绕中心排布（≤12 一个环；>12 外环/内环），SVG 连线 + 绝对定位节点卡（头像、姓名、当前人物对 TA 的称呼 pill）。点邻接节点/关系行姓名直接切换打开那个人的关系网络（视图保留在关系网络）。
  - 下方「与「X」的关系（N）」列表：每行对方头像/姓名、`我的称呼 · TA 是对方的 X`、编辑、移除（二次确认：第一次变「确认移除？」，第二次删除）。空状态有说明与「＋ 添加关系」。
  - 节点与列表头像复用懒加载 `imgTag`/`data-asset`；头像更新后同样自动刷新。
- **添加/编辑关系**（`data-rel-add` / `[data-rel-edit]`）：
  1. 第一步：`给「X」添加社会关系 — 先选择对方是谁`，42 个其他人（头像/姓名/照片数，隐藏者有标注）带 `筛选人物姓名…` 输入框；点选对方。
  2. 第二步：`X ↔ Y`，两个输入：
     - **Y 是 TA（X）的**：`data-rel-current`，第一行；这是当前页面对对方的称呼（如 爸爸）。
     - **TA（X）是 Y 的**：`data-rel-other`，第二行；默认可留空（如 儿子/女儿）。
     预设 datalist：爸爸/妈妈/儿子/女儿/丈夫/妻子/哥哥/姐姐/弟弟/妹妹/男朋友/女朋友/朋友/同学/同事/老师/学生/亲戚/邻居/其他。填第一行命中预设时自动填第二行（爸爸/妈妈→子女，丈夫↔妻子，老师↔学生，朋友→朋友 等），可手动改成 儿子/女儿；手动编辑第二行后不再覆盖。`← 返回重选`、`取消`、`保存关系`；Esc/点遮罩关闭。
  3. 同一对人物只保留一条关系（无序对）；如果从任一方再次添加或编辑，会更新同一条并保持原 aId/bId 方向（例如从 E 页点编辑改称呼，存储记录仍 aId=A,bId=E，只更新对应 label）。保存后 toast「已添加关系」/「关系已更新」。
- **数据模型**（`people.json.relations[]`，本地不同步；不改原日记）：
  ```
  { id, aId, bId, labelA, labelB, createdAt, updatedAt? }
  ```
  - `labelA` = **bId 是 aId 的什么**（aId 对 bId 的称呼；例 aId=A 王弘宇, bId=E 王旻：爸爸）
  - `labelB` = **aId 是 bId 的什么**（bId 对 aId 的称呼；例：儿子/女儿）
  - 页面上按当前 pid 取 `myLabel/otherLabel`；`relationsFor(pid)` 处理方向。
- **主进程**：`saveRelation` upsert（aId/bId 存在且不同；label trim ≤30，至少一个非空；已有同一无序对用原 record 更新对应字段，保留 id/createdAt；返回 `{ok,relation,updated}`）；`deleteRelation` 按 id 删除；每次修改前把上一版写入 `people.json.bak-relations`（覆盖式最近一次备份）；`buildPayload` 增加 `relations` 数组；GET 初始 HTML 仅元数据无图片。
- **实测（debug 9223，正式数据的临时测试后已从 `work/people-plugin/backups/people-before-relations-uitest.json` 完整还原）**：
  - A 页关系网络空状态：`0 条关系`、`还没有关系`、2 个添加按钮；截图 `v18-network-empty.png`。
  - A → 添加：筛选「王旻」显示 E；选 E；输入第一行「爸爸」→ 第二行自动「子女」；改第二行「儿子」→ `data-auto=0`；保存后 data `{aId:'A',bId:'E',labelA:'爸爸',labelB:'儿子'}`；toast 已添加关系；graph 2 nodes/1 line，节点 `王旻 爸爸`，列表行 `王旻 爸爸 · TA 是对方的 儿子`，header `1 条关系`；截图 `v18-network-added.png`。
  - 点邻接 E 节点 → E 页 network：中心王旻，邻接 `王弘宇 儿子`，列表 `王弘宇 儿子 · TA 是对方的 爸爸`（双向称呼正确）。
  - E 页编辑：预填 [`儿子`,`爸爸`]；第一行改「女儿」保存 → relation 仍 aId A/bId E, labelA 爸爸, labelB 女儿；E 页显示 王弘宇 女儿；toast 关系已更新。
  - 移除：第一次点变「确认移除？」，数据不改；第二次删 → `relations: []`，空状态、`0 条关系`、toast 已移除关系。
  - 还原后正式数据：43 人 / 1619 条 / 0 关系；用户文件夹（亲戚、新扫脸、大学同学）与之前所有修改保留。
- 注意：关系用户目前未配置（0 条）；以后可在任意人物页的「关系网络」自行添加。关系只存本地 plugin-data；Joplin 同步不会带走彼此关系。

## v1.9.0 增量（2027-01-02 午）· 选择人物时默认隐藏已屏蔽者

- 问题：添加社会关系时，目标列表把已屏蔽人物也列出来（截图中 B/C/D/H），干扰选择。
- 修复：**关系对象选择**和**转移归属目标选择**两个人物弹层都默认不显示 `hidden` 的人；顶部提供「显示已屏蔽（N）」切换按钮（点击变「隐藏已屏蔽（N）」，再点收起；每次打开默认收起，不记忆上次；不是强制 checkbox）。
  - 关系弹层：`data-rel-toggle-hidden`；`applyRelTargetFilter()` 同时尊重 `state.relationModal.showHidden` 和姓名筛选输入；已屏蔽行带 `data-person-hidden="1"`，默认 `display:none`。
  - 转移弹层：`data-transfer-toggle-hidden`；行 `data-person-hidden`，切换只更新行显示与按钮文案/`.on`，不重渲染，不丢正在输入的新人物名字；同样默认隐藏。
  - 搜索与显示切换可组合：关着时搜「路人」得 0，点显示后得两人；再隐藏恢复。
  - 隐藏人物如果手动点「显示已屏蔽」后仍然可被选择（用于确有需要的关系/转移）；不改变 hidden 状态或计数。
- 实测（v1.9.0 debug 9223，正式数据只读测试；当前用户已自行配置 3 条关系，均保留）：
  - 关系弹层：总 42 行、默认可见 38；暗藏行 B/C/D/H 无可见；按钮 `显示已屏蔽（4）`；点击后按钮 `隐藏已屏蔽（4）`、可见 42、四个都出现；再点恢复 38。
  - 搜索：隐藏关闭搜「路人」→ 0；显示后 → 2 个「路人」。
  - 转移弹层：总 42 行、默认可见 38、按钮 `显示已屏蔽（4）`；切换后可见 42 / hiddenVisible 4，再点恢复。
  - 数据未变（43 人 / 1619 条 / 3 条关系）；截图 `v19-relation-picker-hidden.png`。

## v1.10.0 增量（2027-01-02 午）· 「关联同一人物」弹层加搜索并默认隐藏已屏蔽

- 截图问题：人物 `⋯ → 关联到另一人物（同一人）…` 的浮动弹层没有搜索框，而且把已屏蔽 B/C/D/H（路人/游戏角色）也列出来。
- 修复（popup kind='merge'，非页面模态）：
  - 新增 `<input type="search" class="jpm-search" data-merge-search placeholder="搜索人物姓名…">`，支持按姓名或人物 ID 筛选（`data-search = 姓名 + id`，大小写不敏感）；输入时只切换 `.jpm-person` 行 display，不重渲染、不丢焦点；空结果时显示 `.jpm-empty`「没有匹配的人物」。
  - **默认隐藏已屏蔽**：行带 `data-person-hidden`；state.popup.showHidden 默认 false；按钮 `<button class="jpm-toggle" data-merge-toggle-hidden>显示已屏蔽（N）</button>`（点击后变「隐藏已屏蔽（N）」并加 `.on`；再点收起）。每次进入 merge 弹层重置 query=''、showHidden=false；不改变人物 hidden 状态。
  - 搜索与显示开关组合：隐藏关时已屏蔽者即使名字匹配也不显示；打开显示后才出现。
  - 输入事件监听挂在 `menuRoot`（shadow root 内）而不是 menuHost，避免事件 target 重定向导致找不到 input；`ensureMenuHost` 注册 `menuRoot.addEventListener('input', onPopupInput)`。
  - 进入 merge 时自动把焦点放搜索框（`popup._focused` 只做一次，错误重渲染不抢焦点）；关闭/返回/选择目标行为不变。
- 实测（debug 9223，正式数据只读；当前用户已配置 8 条关系，均保留）：打开 A 的 merge 弹层：标题“把‘王弘宇’关联为同一人”；搜索框存在、placeholder 正确；总 42 行，默认可见 38，hidden 行 B/C/D/H 全部 display none；按钮「显示已屏蔽（4）」；输入「王」→ 仅「王旻」可见、hiddenVisible=0；清空 query 后点显示→按钮「隐藏已屏蔽（4）」，可见 42 / hiddenVisible 4；再点收起→38。数据未变（43 人 / 1619 条 / 8 条关系）；截图 `v110-merge-picker-filter.png`。
- jpl `local.joplin.people-1.10.0.jpl` 143,360 B；正常重启 12:21:15/16，仅 41184。

## v1.11.0 增量（2027-01-02 午）· 侧栏标题常驻 + 点击人物不跳回顶部

- 用户反馈：人物列表向下滑后「标签」「人物」标题消失；点下方人物后列表强制跳回顶部，「人物」标题出现蓝框像焦点跑过去。
- 根因：
  1. 三个标题里只有「笔记本」是独立固定在侧栏顶部的 host；「标签」「人物」标题都放在 `.jps` 这个 `max-height:72vh; overflow-y:auto` 滚动容器里，随人物列表一起上滚（无 sticky）。
  2. 点击人物行走 `onSidebarClick → openPage → renderSidebar()`；renderSidebar 直接 `sidebarRoot.innerHTML = html` 把 `.jps` 整个 replace 掉，`scrollTop` 归零。选中行被替换后还有 `.jps-header.active` 给「人物」标题加的蓝色 outline，视觉上像焦点跳到标题。
- 修复：
  - **三个标题全部常驻**：笔记本标题保持原固定 host；SIDEBAR_CSS 里 `.jps-sec { display: contents; }` 让两个 section 的标题参与 `.jps` 滚动容器；`.jps-sec-tags > .jps-header { position: sticky; top: 0; z-index: 7; background: var(--mc-surface-muted,#f3f6fb); box-shadow: ... }`；`.jps-sec-people > .jps-headrow { position: sticky; top: 30px; z-index: 7; background: ... }`。并调整 `.jps` padding-top 0、`.jps-header` margin 0，使两行正好 30+30px 叠在滚动区顶部；滚动人物列表时标签/人物标题始终在原位，列表内容从下面滚过；高度仍由各自 30px 行高决定，折叠/展开不影响标题显示。
  - **不跳回顶部**：renderSidebar 在 `innerHTML` 前取旧 `.jps.scrollTop`，重建后给新 `.jps.scrollTop` 赋回；对所有侧栏重绘（点人物、切换文件夹/菜单等）通用。列表变短时浏览器自然 clamp。
  - **避免“焦点”错觉**：去掉任何 renderSidebar 给「人物」标题的 `active` class（原 anyActive 变量移除）；选中人物行仍保留 `.jps-row.active` 高亮；标题仍保留正常 keyboard `:focus-visible` 样式以便键盘操作。
- 实测（v1.11.0 debug 9223，正式数据只读测试；用户当时已配置 11 条关系，全部保留）：
  - `.jps` scrollHeight 1424 / clientHeight 748；未滚动：tag rect top217 bottom247 / people top247 bottom277；设 `scrollTop=400` 后 scrollTop 仍 400，tag/people rect 完全不变（217–247 / 247–277），tagVisible=true、peopleVisible=true，getComputedStyle position: sticky；截图 `v111-sidebar-sticky.png`。
  - 在 scrollTop=400 时用真实 CDP 鼠标点击可见行「人物 AO」(x123,y383)：人物页打开显示人物 AO；`.jps.scrollTop` 仍 400；activeRow=人物 AO 仍可见；人物标题 class 为 `jps-header`（无 active），tag/people 仍固定在滚动区顶部；截图 `v111-sidebar-after-click.png`。
  - 数据未变：43 人 / 1619 条 / 11 条关系；hidden 仍 B/C/D/H。
- jpl `local.joplin.people-1.11.0.jpl` 143,360 B；正常重启 14:36:29/14:36:30，pid 146276，仅 41184。

## v1.12.0 增量（2027-01-02 午）· 修复「打开原日记」打不开

- 用户反馈：灯箱点「打开原日记」没反应，toast 停在「正在打开原日记…」，仍停在照片页。
- 根因（已实测确认）：
  - `index.js` 的 `openNote` 调用 `await joplin.commands.execute('openNote', message.noteId)` 本身成功；在插件 target 里直接执行后 `joplin.workspace.selectedNote()` 变为目标 `7e8aab64cdc4439092665b2a49045a77`（2019.10.5 周六 正式看房了）。Joplin 日记确实切换了。
  - 但人物页 host `#joplin-people-page-host` 是覆盖在 Joplin 编辑器上方的全宽 overlay（`position: fixed/absolute; z-index`），打开后一直 `display:block`；面板的点击处理只 `post({type:'openNote'})` 和显示 toast，**从未关闭人物页/灯箱**，因此被打开的日记被人物页盖住，用户看不到；toast 的宿主也在这层里。
- 修复（panel.js `onPageClick` 的 `data-open-note` 分支）：
  - 保存 `noteId`，先 `showToast('正在打开原日记…')`，再 `post({type:'openNote',noteId}).then(res => { if(res && res.ok) closePage(); else showToast('打开原日记失败：'+...); }).catch(...)`。
  - `closePage()` 隐藏人物页 overlay、清理 modal、`renderSidebar()`（保留滚动位置、清掉人物行 active）；于是原日记直接显示出来。
  - 主进程 `index.js` 原有 openNote handler 不变（已返回 `{ok:true}` 或 `{ok:false,error}`）；仅修面板消费结果的契约。
- 实测（v1.12.0 debug 9223）：
  - 先用插件 target 把当前日记切到另一篇「《Cosplay快打》」(467db6fb...)，确认基线不是目标。
  - 在人物页 A 打开 `A:307` 灯箱（noteId `7e8aab64cdc4439092665b2a49045a77`，标题 2019.10.5 周六 正式看房了），点「打开原日记」。
  - 结果：`joplin.workspace.selectedNote()` → `{id:7e8aab..., title:'2019.10.5 周六 正式看房了'}`；`#joplin-people-page-host` inline/computed 均 `none`；侧栏 `.jps-row.active` 0 个；截图 `v112-open-note.png` 显示 Joplin 日记编辑器中打开目标日记，人物页已消失。
  - 数据未动：43 人 / 1619 条 / 11 条关系；hidden B/C/D/H。
- jpl `local.joplin.people-1.12.0.jpl` 143,360 B；正常重启 14:41:11/14:41:12，pid 114368，仅 41184。

## 存储

- 原照片仍引用 Joplin 资源，插件不新增/复制 Joplin 图片资源。
- `JoplinProfile\plugin-data\local.joplin.people\`：`people.json`（`folders`, `people` 含 `folder`/`hidden`/name/description/pending…, 85 条 entries）；`covers/` 8 头像 160px；`thumbs/` 71 缩略图 420px（按资源去重）；`faces/` 85 张 112px 目标脸裁图（按人物字母_资源ID）。约 1.92 MB，本地缓存不进同步。
- 当前数据（2027-01-02 15:11 应用保守重聚类候选后）：**272 人 / 2,969 entries / 11 条关系**。文件夹：`亲戚`、`新扫脸`（`auto-newfaces`，230 人 = 原 AM 不同人的侧脸 + 新 229 人）、`大学同学`、`高中同学`；B/C/D/H 仍屏蔽。原 43 人（含 A 417 / E 113 / F 179 等）的名字/描述/文件夹/头像/关系保留；新增 229 人 `AT–JN`（`人物 AT`…`人物 JN`，pending=true，autoCluster=true，新扫脸，各自 cover），并给 15 位现有人物补 53 张照片。中置信参考 73 张未应用。应用前备份：plugin-data `people.json.bak-recluster-20270102-151149`、`work/people-plugin/backups/people-before-recluster-20270102-151149.json`；更早的 expand 备份 `people.json.bak-expand-20270102-085236` 等保留。
- v1.0 可见中间面板已隐藏：`ui.layout` 中 `plugin-view-local.joplin.people-people` 为 `visible:false,width:250` 自动占位。

## 安装状态（正式 profile，2027-01-01 晚，v1.6.0）

- `JoplinProfile\plugins\local.joplin.people.jpl`（143,360 B，1.12.0）
- 全局设置 `tagHeaderIsExpanded=false`（v1.4.0 通过原生 tag header 回调写入，防止隐藏标签仍占 9 行）
- `plugins.states` enabled；`ui.layout` 的 people 面板隐藏占位。
- 回滚备份：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`
- 源码 `joplin-plugins/people-album/`（manifest / index.js / panel.js / build.py / README.md），数据/安装脚本 `work/people-plugin/`。

## 构建

```powershell
cd D:\工作综合区\joplin-migration\joplin-plugins\people-album
python build.py    # -> local.joplin.people-1.12.0.jpl
```

改后重启 Joplin；若缓存没更新，停 Joplin 删 `JoplinProfile\cache\local.joplin.people\` 再启动。

## 验证（2027-01-01 晚，Joplin 3.7.27，正式 profile；临时 CDP 9223，已退出并正常重启，无 9223）

- 布局（1920×1040，人物组展开 323 / 标签折叠）：`#joplin-people-notebook-host` y38..68（30px，固定顶部）；`.item-list.items` y38..座位，`margin-top:-30` 与原 header 重叠；底部 host 顶=items 底，`margin-top:-30` 覆盖隐藏 tag 头；folder 底 = host 底 965。
- 滚到任意位置 / 底部：自定义笔记本头 top 始终 38（不在滚动容器内）；截图 `joplin-people-v14-fixed.png`（scrollTop 1100，head 蓝 focus 外框）、`joplin-people-v14-bottom.png`（滚到底，回收站紧贴底部标签栏）。
- 底部无空白：滚到底时 `scrollTop` 2778, `scrollHeight` 3354, `clientHeight` 576，footer top 584；`elementFromPoint(x, hostTop-8)` = 回收站（不是空白/隐藏标签）。连续 12 次 250ms 采样 `scrollTop 2747 / scrollHeight 3355 / clientHeight 608 / wrapperH 3352` 完全稳定（0 振荡）。
- `tagHeaderIsExpanded`：先经原生回调设为 true（DB 1、scrollHeight 3633）→ 重启 → 插件 `ensureNativeTagsCollapsed` 调 tagHeader.onClick；DB 读回 0，页面 `visTags=0`、scrollHeight 恢复 3394，无空白；证明首次升级也能自愈。
- 自定义笔记本头：点 `data-nb-toggle` → html 加 `jpc-notebooks-collapsed`、`.item-list.items display:none`、标题变 ▸、底部 host 仍贴底；再点 → 恢复列表与 ▾、滚动位置保留，顶部 header 仍 y38。`data-nb-new` 点击打开 Joplin 原生「新建笔记本」对话框，取消后无数据变更；`data-nb-all` 调用隐藏的原生 `-collapseall`（按钮为原生 onClick，按 Joplin 当前 allFoldersCollapsed 切换）。
- 焦点：自定义笔记本头 focus 后 computed outline `rgb(29,122,252) solid 2px`、bg `rgb(234,242,255)`（与底部 标签/人物 一致）。
- 早前 v1.2/v1.3 功能回归：文件夹/屏蔽/恢复/描述/人物页（照片墙 50、时间线 50、灯箱、打开原日记）沿用已验路径；本轮改动在侧栏 DOM/CSS 层，人物页逻辑未改。
- 正常重启：日志 22:10:19 Starting plugin / Finished onStart handler；仅监听 41184；主窗口最大化。

## 限制 / 后续

- 已扫描 2000–2027 日记（pilot 1,486 + 扩展 15,655 图；13,647 face）。新增人物是自动聚类（top 36，≥18 张/人），未逐一人工确认；有些簇可能混杂或同一人分散为多个簇，可用 ⋯→关联到另一人物/屏蔽处理。其余未加入的簇仍留在 `work/face-expand/out`。
- 侧栏由隐藏 webview 注入 DOM/Shadow DOM，并依赖 Joplin 内部结构与 React fiber：`.folder-and-tag-list` / `.item-list.items` / `.sidebar-list-items-wrapper` / HeaderItem `onClick`（tagHeader）/ 原生 `-collapseall`,`-newfolder` 按钮；Joplin 大版本升级需复测这一层。
- 自定义笔记本头的折叠是插件自己的 `jpc-notebooks-collapsed` 视觉折叠（不改变 Joplin `folderHeaderIsExpanded`）；原生头仅视觉隐藏保留高度。原生「折叠全部」若把所有笔记本收起，仍由 Joplin 逻辑处理。
- 固定标签列表是启动时 Data API 快照（9 个）；新建标签重启刷新。文件夹/屏蔽/自定义折叠状态用 localStorage/plugin-data，是否跨重启持久取决于 Joplin webview 存储；数据（people.json）持久。
- 扩年份/重聚类需重建 data 并重启；无在线刷新。
