# 人物相册插件（local.joplin.people）安装/数据工作目录

当前 **v1.12.0**（2027-01-02 午）；正式 Joplin 已装并在正常模式运行（无 9223 调试端口）。

**2027-01-02 15:11 应用保守重聚类候选**：按用户确认「全部加上」，高置信 53 张补进 15 位现有人物 + 全部 229 个新人物候选簇（1,297 张，ID **AT–JN**，待命名，在新扫脸）→ 正式数据 **272 人 / 2,969 entries / 11 条关系**；未应用 73 张中置信参考。原 43 人的名字/描述/文件夹/头像/关系保留；B/C/D/H 仍屏蔽。备份：`backups/people-before-recluster-20270102-151149.json`、plugin-data `people.json.bak-recluster-20270102-151149`。脚本/报告/审阅：`work/face-recluster-20270102/`。验证：人物可见 268，新扫脸 230；AT 15 张全部加载；A 417 张/229 篇/8 条关系；正常重启 15:12:35/36 pid147692 仅 41184。v1.1.0：入口移到最左侧边栏；v1.2.0：底部固定 + 焦点样式统一 + 文件夹分类 + 屏蔽人物；v1.3.0：隐藏上方重复原生标签，原生笔记本头改成同款折叠头。











## v1.12.0 增量（2027-01-02 午）· 修复 openNote 被人像页 overlay 盖住

- 用户截图：灯箱 打开原日记 没反应、toast 停在正在打开原日记。
- 根因：插件 `joplin.commands.execute('openNote', id)` 实际成功（插件 target 直接执行后 `joplin.workspace.selectedNote()` 返回目标 7e8a... 2019.10.5 周六 正式看房了）；但 `#joplin-people-page-host` overlay 一直 display:block 盖住编辑器，panel 没 closePage。
- 修复：panel `data-open-note` 改为 post().then(res=>{若 ok closePage();否则 showToast('打开原日记失败：'+res.error)}).catch(...). closePage 隐藏 host、清 modal、renderSidebar（保留滚动、无 active person）；index.js handler 原本返回 ok/error 无需改。
- 实测：先插件 target openNote 另一篇《Cosplay快打》(467db6fb...) 作为基线；UI 打开 A:307 灯箱点击打开原日记 → selectedNote = 7e8a... / title 2019.10.5 周六 正式看房了；pageHost inline & computed display none；sidebar active rows 0；截图 `v112-open-note.png` 显示目标日记而非人物页。数据 43/1619/relations11 未变。正常重启 14:41:11/12 pid114368 仅41184；jpl 143,360 B。

## v1.11.0 增量（2027-01-02 午）· 侧栏标题 sticky + 点击人物保持滚动位置

- 用户反馈：人物列表下滑后标签/人物标题消失；点下方人物后跳回列表顶部，「人物」标题蓝框像焦点跑过去。
- 根因：标签/人物标题在 `.jps` 滚动容器内无 sticky；`renderSidebar` 整块替换 innerHTML 导致 `.jps.scrollTop` 归零；`.jps-header.active` 给人物标题加蓝色 outline。
- 修复：SIDEBAR_CSS `.jps` padding top 0、`.jps-header` margin 0；`.jps-sec{display:contents}`；`.jps-sec-tags > .jps-header{position:sticky;top:0;z-index:7;background:...;box-shadow}`；`.jps-sec-people > .jps-headrow{position:sticky;top:30px;z-index:7;background:...}`。renderSidebar 保存旧 `.jps.scrollTop`（prevScroll），innerHTML 重建后恢复；移除 anyActive/人物 header active class；保留选中行 `.jps-row.active`。
- 实测：scrollHeight1424/client748，初始 tag 217–247、people 247–277；scrollTop=400 后位置完全不变、visible true、position sticky；真实 CDP 点击可见行 人物 AO（123,383）→页面打开人物 AO，scrollTop仍400，activeRow可见，人物标题 class 无 active。数据未变（43/1619；用户已配置关系11条都保留，hidden B/C/D/H）。截图 `v111-sidebar-sticky.png`、`v111-sidebar-after-click.png`。jpl 143,360 B；正常重启 14:36:29/30 pid146276 仅41184。

## v1.10.0 增量（2027-01-02 午）· merge 弹层搜索/默认隐藏已屏蔽

- 用户截图：关联同一个人（merge popup）无文本输入框，且已屏蔽的路人/游戏角色被列出。
- 实现：`renderPopup` kind='merge' 加 `input.jpm-search[data-merge-search]`（value=popup.query，进入时清空）、`button.jpm-toggle[data-merge-toggle-hidden]`（显示/隐藏已屏蔽 N）、行 `data-person-hidden` + `data-search=name+id` + 初始 hidden 行 display:none；`filterMergeRows`（按 query+showHidden 切行 display、更新 `.jpm-empty` hidden）；`menuRoot.addEventListener('input', onPopupInput)`（不是 menuHost，避免 target retarget）；onPopupClick key 加 mergeToggleHidden：不重渲染，改 popup.showHidden、按钮文案/class、调 filter；`mergePerson` 进入时 popup `{query:'',showHidden:false}`；首次 merge render 后 focus 搜索框（`_focused` 防重复）。
- 实测：A merge：42 rows / 38 visible / hidden B,C,D,H none visible / button 显示已屏蔽（4）；搜「王」→仅王旻、hiddenVisible0；清空后显示→42 visible hiddenVisible4、按钮隐藏已屏蔽（4）；再点→38。数据未变（43/1619**用户已配置 8 条关系均保留**）；正式正常重启 12:21:15/16 pid112176 仅41184；jpl 143,360 B；screenshot `v110-merge-picker-filter.png`。

## v1.9.0 增量（2027-01-02 午）· 选择人物默认隐藏已屏蔽

- 用户反馈截图：关系对象列表把已屏蔽的 B/C/D/H 也列出来；要求默认不显示或 checkbox。
- 实现：`relationModalHTML` / `transferModalHTML` 中 `.pp-show-hidden-btn` 作为可选择性显示按钮（默认 showHidden=false）；hidden 行带 `data-person-hidden="1"` 默认 `style="display:none"`。`[data-rel-toggle-hidden]` 切换 `state.relationModal.showHidden` + `applyRelTargetFilter()`（保留搜索词）；`[data-transfer-toggle-hidden]` 切换 `state.transfer.showHidden` 并直接改行 display/按钮（不重渲染，保留新人物名字输入）。隐藏者显示后仍可被选；不改 hidden。
- 先尝试原生 checkbox（`data-rel-show-hidden`），实测在 shadow 弹层内点击后 checked 回弹（未进一步定位，已改按钮，避免怪异行为）。按钮文案「显示已屏蔽（N）」/「隐藏已屏蔽（N）」并 `.on` 高亮。
- 实测：relation picker total42 默认 visible38，hidden B/C/D/H 不可见；button 显示已屏蔽（4）；click → 42 visible/4 hidden visible, button 隐藏已屏蔽（4）；再 click 38。搜索「路人」hidden off→0/on→2。transfer picker total42 默认38→toggle 42 hidden visible4→toggle 38。数据未变：43 人/1619 条，用户已配置 3 条关系保留；正式重启 v1.9.0 jpl 143,360 B，正常模式 pid 110720，API 41184，日志 12:07:55/12:07:56。截图 `v19-relation-picker-hidden.png`。

## v1.8.0 增量（2027-01-02 午）· 社交关系网络

- 用户要求：有个社交关系网络功能，方便配置不同人之间的关系。
- 实现：人物页顶部第三视图 `关系网络`（state.view='network'）；`networkHTML` 中心当前人物、邻接人物椭圆/双环排布 + SVG 连线 + 邻接节点卡（头像/姓名/对 TA 的称呼），点节点 `data-net-person` 切到该人的 network；下方关系列表（编辑/移除二次确认）与空状态 + 添加按钮；header stats 显示 N 条关系。
- 关系编辑器：两段式 `.pp-rel-*` 复用 `.pp-transfer-modal`：第一步筛选人物 `[data-rel-search]` 列表 `[data-rel-target]`；第二步 `[data-rel-current]`（对方是 TA 的）/ `[data-rel-other]`（TA 是对方的）+ datalist 预设 20 个；`REL_REVERSE` 自动带出反向称呼（爸爸/妈妈→子女，儿子/女儿→父母，丈夫↔妻子，老师↔学生，朋友→朋友等）；手动改第二行会 data-auto=0 不再覆盖；返回重选/取消/保存。
- 数据：people.json.relations[] 每无序对一条 `{id,aId,bId,labelA,labelB,createdAt,updatedAt?}`；labelA = bId 是 aId 的什么，labelB = aId 是 bId 的什么；`relationsFor(pid)` 按当前视角取 myLabel/otherLabel；`saveRelation` upsert 保留原方向/ID，`deleteRelation` 按 id；修改前备份 `people.json.bak-relations`（最近一次覆盖）；buildPayload 带 relations；初始 HTML 仍仅元数据。
- 实测（临时加关系后已从 `people-before-relations-uitest.json` 还原）：A 空网络→加 A/E 爸爸/儿子（第一行自动补子女，改儿子）→正式 people.json.relations 保存正确；graph 2节点1线；点 E 节点看到反向 `儿子/爸爸`；E 编辑改为女儿（record 仍 aId=A,bId=E labelA=爸爸 labelB=女儿）；移除二次确认后 relations []；最终正式数据 43/1619/0 关系；文件夹（亲戚、新扫脸、大学同学）保留。
- 截图：`v18-network-empty.png`、`v18-network-added.png`；jpl v1.8.0 143,360 B；archive commit 见 git log。

## v1.7.0 增量（2027-01-02 午）· 转移人脸归属

- 用户问题：自动聚类把很像的母女识别为同一人；要求设计可转移人脸归属的方法。
- 实现：人物页工具栏 `选择照片 / 转移归属…` → 多选模式（`.pp-card.selectable`/`.pp-tl.selectable` + `.pp-select-tick`，点卡片切换 `.selected`，底部 `.pp-select-bar`: 已选 N / 全选当前 / 清空 / 转移到… / 取消）；灯箱 `转移归属…` 单张；二者打开 `.pp-transfer-modal`（顶部新人物名字输入 + `新建人物并转移`；下方所有其他人物列表 42 个，不包含 source；隐藏人物标注“已屏蔽”）；Esc/遮罩/取消；成功后退出多选、toast。
- 主进程 `transferEntries`：先备份 `people.json.bak-transfer-<UTC>`；按 resIds 移条目；目标 existing 或 new (`nextFreePersonId`，当前 AS；名字输入或 `人物 <id>`；folder 继承源；cover=第一张 moved.crop；pending 仅默认名；autoCluster=false; splitFrom)；目标已有同 resId → 从源删除并 skipped（保留目标原条目）；双方按 timestamp,index 排序重排 index=1..N；count/diaryCount/years 重算；源空则自动移除人物；返回 moved/skipped/sourceRemoved/targetCount/target；面板 `applyLocalTransfer` 同步 local PEOPLE/ENTRIES/state maps。
- 实测（live 数据，测试后恢复 `work/people-plugin/backups/people-before-transfer-uitest.json`）：AR 18 → 选 AR:12/AR:13 两张 → 新人物「测试女儿」=AS 2张/待命名 false/新扫脸/cover=移入crop；AR16；总44/1619；toast 正确。AS 灯箱单张→A：A410→411、AS2→1；再转 AS 剩下一张→A（重复）：moved0 skipped1，A411，AS 空被移除，总43/1618，toast 正确。恢复后 43/1619，A410，无 AS，用户文件夹「大学同学」等保留。
- 测试产生的 3 个 people.json.bak-transfer-* 已回收；保留测试前备份 `people-before-transfer-uitest.json` 供回滚（当前正式数据与其一致）。
- 归档/源码：index.js + panel.js v1.7.0，manifest 1.7.0，jpl 122,880 B；截图 `v17-select-mode.png`、`v17-transfer-picker.png`。

## v1.6.0 增量（2027-01-01 晚）

- 用户要求：时间线按真实时间戳排序并支持正序/逆序；「只看目标脸」不是 checkbox，要换模式样式；推广到更多日记继续扫脸。
- 数据快照：用户已在使用 v1.5（22:49 改过：C 游戏角色 hidden=True；F 黄秀丽 cover 改为 `faces/F_09eb6dfde4f649fd9ba9464955f66d05.jpg`；B/D/H hidden，A/E/F 在亲戚，人物数 3 可见/4 已屏蔽）。这些都在扩展流程中保留。
- 时间线：state.tlAsc=false 默认逆序；entryTimestamp 从 `date` 解析 UTC；timelineEntries sort(timestamp,index)；年份组随 tlAsc。工具栏：`时间 [正序 ↑][逆序 ↓]`、`显示 [只看目标脸][原图 + 框]` 均为 segmented；实测 A 50 条：逆序 2018.12.21→2017.1.13，正序反向；photo 模式 50 个 .pp-photo/0 crops，crop 模式 50 crops。
- 懒加载：index.buildPayload 只传路径元数据；getImages 消息返回 dataUrl；panel imgTag/data-asset + hydrateAssets + assetCache + inflight；测 HTML len 50,480（原 1.76MB）、侧栏 3 封面、A 墙 51、时间线 50 全部 data:image/jpeg 无占位。`jpl` v1.6.0 102,400 B (before final rebuild); screenshots `v16-timeline.png`, `v16-timeline-asc-photo.png`, `v16-timeline-lazy.png`（可用后两张替换）。
- 扫脸扩展：`work/face-expand/face_scan_ext.py` 扫描 2017-2018 以外 25 个年份 15,655 个唯一资源（pilot 1,486 跳过），输出 faces_ext_*；JianxiaAI python 3.13 + insightface 0.7.3 源（从回收站复制回 work/face-pilot/libs/insightface-0.7.3）+ buffalo_sc models（从回收站复制）；root 必须传 work/face-pilot（其下 models/buffalo_sc），不是 models 目录否则会尝试下载。CPU 0.1-0.6s/图；CUDA provider 因缺 cublasLt64_12.dll 自动回退 CPU。扫描 2026→2000 年倒序，断点 `out/scan_state.json` 每 200 张。**2027-01-02 08:51 全部完成**：15,655/15,655 已扫，扩展 faces=13,029（noface 4959，errs 11）；按用户要求扫描进程限制 8 逻辑核（起始 6 核）+BelowNormal，未再打满 CPU。`integrate.py --apply --min-photos 3 --max-new 36` 已应用到正式数据：匹配 A 377/E 91/F 162；新增 A +360→410、E +91→95、F +162→166；36 个新人物 `I..AR`（18–61 张/人，共 925 entries）→ **43 人 / 1619 entries**，新文件夹「新扫脸」默认折叠；B/C/D/H hidden、F 头像、亲戚、人名/描述保留。详见 `work/face-expand/README.md`。

## v1.5.0 增量（2027-01-01 晚）

- 用户要求：删人脸试点文件夹/标签；同一角色跨簇要能关联；人物 ⋯ 菜单应悬浮不挤压列表；头像可从 TA 的照片里换。
- 清理：用 `work/face-pilot/joplin_cleanup.py` 通过 Data API 把试点 9 篇笔记（用户已改标题「王弘宇」「游戏角色1…」等）和试点文件夹移入 Joplin 回收站（deleted_time 非 0；DB folders 344 含该已删条目、tags 0、8 张 montage resource 硬删除）；`pilot_created.json.cleaned` 已改名。面板标签数 0 时自动折叠。`people.json` 去掉 pilotNoteId；savePerson 不再 PUT 笔记标题。
- 数据备份：`work/people-plugin/backups/people-before-v1.5-20270101.json`（用户原名/描述/亲戚文件夹/B,D,H hidden/8人85条）；plugin-data 合并备份 `people.json.bak-merge-2027-01-01T14-39-20-915Z`（第二次合并前，8人85条）。
- 悬浮菜单：`#joplin-people-popup-host`（body，fixed,z-index 9999，独立 shadow，POPUP_CSS）。`openPopup` 必须调用 `ensureMenuHost()`（曾漏掉导致菜单不出现）。实测人物菜单打开前后 host 317→317、5 行 top 全部不变（菜单在 x213..427 y697..872 浮在侧栏外/笔记列表上方）；文件夹菜单 286→286；点取消 display none。
- 关联合并：G→C 实测。第一次未去重把 C 变 11（G 的4张 resId 全在 C 7 张里）→ 立即从备份还原并把合并改为按 `resId` 并集：目标条目优先、源重复条目丢弃、重新 index1..N；再执行 C count 7 entries 7 unique7、总 entries 81、G 行移除、D 仍 hidden、B/H hidden、亲戚 A/E/F 保留；C 描述只保留一份「暗黑挂机，好像是大号」；`mergedFrom` 记录源 G。备份文件两份：14-37（第一次前）与14-39（第二次前）内容都是合并前8人85条；可回收旧一份。
- 头像：头像按钮 `[data-avatar-picker]` → `.pp-avatar-card`（7个 `[data-set-avatar]` 网格，当前蓝框，第一项 C:7 是当前 covers/C.jpg? 实际高亮按 crop==cover 决定，原 cover covers/C.jpg 不匹配任何 crop，无高亮；选择后蓝框/高亮更新）。测 C:3 → raw C.cover=`faces/C_e5e096f951b3483ab0b1ed3cdb80b6bb.jpg`，侧栏/页头 src 变化、toast 头像已更换。最终已还原 `covers/C.jpg`。灯箱有 `data-use-avatar` 同一函数。
- 性能/上限：Joplin `setHtml` 的 html 长度 ~3,000,000 字符是隐性上限（3,009,783 时 setHtml resolve 但面板空白；压到 1,763,283 后正常）。最终去掉 entry 的 File 字段、缩略图 thumbs 420→300(q70) [824,478B/71]、faces 112→96(q80) [237,611B/85]、covers160→128(q82) [31,626B/8]；最终 html 约 1.6MB。**不要在 payload 每 entry 加长字段**；将来若变大应继续缩图/分载。
- **重要调试发现**：面板空白并不是代码坏了，而是 Joplin 窗口被全屏游戏遮住 → `document.visibilityState=hidden` → 隐藏 webview 的 `UserWebviewIndex.js` requestAnimationFrame 不触发，收不到 ready；控制台一直 `useHtmlLoader: isReady false`。用 electron remote `w.show(); w.focus(); w.moveTop()` 让 Joplin 可见后 0.7s 内 loaded true。final normal 启动后用户桌面目前是游戏在前台；用户 alt-tab 到 Joplin 时会自动加载。**不要为了测试反复强行抢焦点太久**；调试时 focus 一下即可。另一个 `ensureMenuHost` 漏调用已修。`panelReady` 重试/remount 方案试过无效/会让面板显示250px；最终回到 v1.4 hidden+5 个延迟重放（900/2500/6000/12000/20000），窗口可见时首次刷新即可；不可见时等切回前台由 rAF 触发 ready 并自动补发。
- 测试截图保留：`v15-menu.png`、`v15-merge-picker.png`、`v15-avatar-picker.png`、`v15-page-merged.png`；`v15-current.png`/`v15-avatar-set.png`/`v15-final-normal.png` 是草稿（final-normal 截到游戏，勿引用/已计划回收）。
- 最终正常模式：API 41184、无 9223、pid 147316、日志 22:40:35 starting / onStart 469ms。最终 raw：7人（A,B,C,D,E,F,H），81 entries，folders [亲戚]，A/E/F 在亲戚，B/D/H hidden，C=7游戏角色 desc大号，G gone；全部人 cover 回到 covers/X.jpg（C 已还原）；pilotNoteId 已清。jpl 92,160 B。


## v1.4.0 增量（2027-01-01 晚，修固定标题/频闪/空白）

- 自定义固定 `#joplin-people-notebook-host`（Shadow DOM，30px，`.folder-and-tag-list` 首个子项）：同款「笔记本」折叠头（图标/文字/▸▾/焦点蓝框）+ 右侧两个按钮：折叠展开全部（点隐藏原生 `-collapseall`，即 toggleAllFolders）+ 新建笔记本（点隐藏原生 `-newfolder`，打开原生对话框，已实测取消无变更）。
- 原生笔记本头/标签头与标签行改为 `visibility:hidden` 保留行高；列表 `margin-top:-30px` 与自定义标题栏重叠隐藏原生笔记本头；底部 host `margin-top:-30px` 盖住隐藏 tag 头。不再 display:none 虚拟化行（消除频闪根因）。
- 启动 `ensureNativeTagsCollapsed()` 经 React fiber 拿 `ItemList.items` 的 tagHeader.onClick 把全局 `tagHeaderIsExpanded` 设为 false（只在需要时调一次）；实测先设 true（DB 1、scrollHeight 3633）→ 重启 → 插件回调后 DB 0、visTags 0、scrollHeight 3394。
- 笔记本折叠：`data-nb-toggle` 切 `jpc-notebooks-collapsed` 类 → 列表 display:none、底部 host margin-top:auto 贴底、箭头 ▸/▾、再展开恢复；不改变 Joplin 原生 folderHeaderIsExpanded。
- 实测布局（1920）：nb y38..68 固定；滚动 1100 时 nbTop=38，底部 host top=584/bottom=907（当时 folder 869）。滚到底 scrollTop 2778, scrollHeight 3354, clientHeight 576；hostTop-8 = 回收站，无空白；12 次×250ms 采样 st2747/sh3355/ch608/wH3352 稳定不振荡。
- 截图：`joplin-people-v14-fixed.png`（滚动中固定标题 + focus）、`joplin-people-v14-bottom.png`（滚到底紧贴底部栏）、`v14-collapsed.png`（折叠笔记本时）。
- 注意：Joplin 同步/启动中，隐藏 panel webview 的 `__joplinPeopleLoaded` 可能 30~60 秒后才就绪（本次一次等了约 50s），不是插件崩溃；最终正常重启日志 22:10:19 / onStart 934ms，仅 41184。

## v1.3.0 增量（2027-01-01 晚）

- 注入 CSS 隐藏原生标签头（`.sidebar-list-items-wrapper > .sidebar-header-container:not([data-folder-id])`）和原生标签行（`[data-tag-id]` / `[data-type="5"]` `display:none`），只保留底部固定「标签」。滚动到底部验证隐藏 10 行（1 头 + 9 标签），scrollHeight 自适应收缩。
- 原生「笔记本」头保留 Joplin 原生折叠逻辑（点击切换 aria-expanded，真实点击验证 ▸↔▾），只改外观：高30/rounded/主题色、hover、focus/active accent 2px 外框 + accent-soft 底、icon+文字+gap 8；`::after` 根据 aria-expanded 显示 ▸/▾；`padding-right:58px` 让箭头在原生「折叠全部/新建笔记本」按钮左侧可见。
- 实机：笔记本展开 + 标签展开时 host 仍固定 y378..939（561 高）；`scrollHeight 3663 / clientHeight 366`；折叠后箭头 ▸；原生标签隐藏。
- 截图：`joplin-people-v13.png`（最终：顶部统一笔记本折叠头 + 无重复标签 + 底部固定标签/人物），`v13-collapsed.png`（折叠状态）。

## v1.2.0 交互

- 最左侧栏的 `folder-and-tag-list` 变成纵向 flex：上方笔记本树单独滚动，**底部固定「标签」+「人物」**（`#joplin-people-sidebar-host`，约 323px 高；默认标签折叠、人物展开）。笔记本展开/滚动时不用先收起，直接点底部即可。
- 自定义标题与原侧栏同样式：聚焦/激活时 `outline: 2px solid var(--mc-accent); outline-offset:-2px; background: var(--mc-accent-soft)`；「人物」页打开时标题保持 active。
- 「标签」固定分组：显示数量 9，展开列出全部标签；点击发送 `openTag` 并关闭人物页。
- 「人物」固定分组：计数=可见人数；右侧「＋」新建文件夹。每个人物行「⋯」：移到文件夹 / 新建文件夹并移入 / 屏蔽此人。文件夹标题「⋯」：重命名 / 删除（二次确认，成员回未分组）。无文件夹时扁平列表；有文件夹时按组（可折叠）→ 未分组排列。屏蔽的人收进折叠的「已屏蔽 N」，可点「恢复」。
- 点人物仍打开全宽人物页（照片墙默认/时间线/灯箱/年限/改名描述/打开原日记），侧栏底部固定分组仍在。
- 数据：`people.json` 增加 `folders:[{id,name,createdAt}]` 与人物 `folder`,`hidden`；`build_data.py` 已输出 v2 字段，当前干净基线 folders=[]、folder=''、hidden=false。

## 文件

- 插件源码：`joplin-plugins/people-album/`（manifest/index/panel/build.py/README）
- 安装包：`joplin-plugins/people-album/local.joplin.people-1.2.0.jpl`（不入 git）
- `build_data.py`：生成 `data/people.json` + covers 8 / thumbs 71 / faces 85（约 1.92 MB）
- `install_people_plugin.py`：停 Joplin 后运行；备份 DB/settings、复制 jpl/data、启用插件、确保旧中间面板不可见
- `cdp.mjs`：调试用 CDP eval/shot/click 小工具；退出用主页面 `window.require('@electron/remote').app.quit()`（不要再依赖 WScript 焦点）
- 验证截图（实机 Joplin，1920×1040）：
  - `joplin-people-pinned.png`（笔记本展开 + 底部固定 + 人物 focus 高亮）
  - `joplin-people-pinned-collapsed.png`（笔记本收起时 footer 仍在底部）
  - `joplin-people-folders.png`（临时演示「亲戚」文件夹 + 已屏蔽 1；**数据已恢复为空**）
  - `joplin-people-wall.png` / `joplin-people-timeline.png` / `joplin-people-modal.png`（人物页：照片墙/时间线/灯箱）
  - `v12-tags.png`（标签展开截图，1200×768 调试窗口）
- 回滚备份（workspace 根）：`backup-before-people-plugin-20270101.sqlite`、`settings-before-people-plugin-20270101.json`

## 验证（2027-01-01 晚，临时 CDP 9223；结束后 normal 无 9223）

- Flex 底部固定：1920 时 folder 901 / items 578 / host 323（y616..939，底边=939）；笔记本展开（scrollHeight 3393，内滚）与收起均底部可见；空树时也在底部。
- 焦点：`outline rgb(29,122,252) solid 2px`，bg accent-soft；页打开时 active。
- 标签：展开 9 个；点「人脸识别试点」→ openTag 成功显示该标签笔记；后恢复原笔记。
- 文件夹：创建「亲戚」→ B 移入；C 新建并移入「同学」；重命名为「家人」；删除两次确认后成员全部回未分组；当前数据 folders=[]、全部 folder=''。
- 屏蔽：D hidden → 可见 7、出现已屏蔽 1；恢复后 8、hidden=false。people.json 核对通过。
- 人物页：A 打开 50 张、header active 蓝框；关闭正常。
- 正常重启：日志 20:23:09 Starting plugin / Finished onStart；window zoomed=true（最大化）；监听仅 41184。
- 启动注入重放：`index.js` 在 0.9/2.5/6s 重放 setHtml+addScript（panel.js 防重复），解决隐藏 iframe 基础文档晚加载导致空白；本次启动约 9s 内 host 出现。

## 已知限制

- 仅试点 8 人 85 条；文件夹/屏蔽存本地 plugin-data（不同步）；固定标签列表为启动时快照（新建标签需重启刷新）。
- 侧栏/页面均为隐藏 webview 注入的 Shadow DOM（DOM 选择器 `.folder-and-tag-list` / `.item-list.items`），Joplin 大版本升级需复测。原生标签仍在虚拟化列表（滚到底可见），固定的是插件版标签分组。
