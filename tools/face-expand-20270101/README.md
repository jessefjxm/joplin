# 更多日记 · 人脸扫描扩展（2027-01-02 完成）

## 结果

- 扫描范围：`[1]日记` 下 2000–2027 年（25 个年份文件夹），**15,655 个** 不在 2017–2018 pilot 内的唯一图片资源；全部扫完。
- 模型：InsightFace `buffalo_sc`（det_500m + w600k_mbf），CPU；JianxiaAI 预装 Python 3.13（onnxruntime/cv2/numpy 可用）。**按用户要求限制 CPU**：初始 0x3F（6 核）+BelowNormal，随后 0xFF（8 核）+BelowNormal；`OMP_NUM_THREADS=6`。扫描过程未再出现无约束满核。
- 本轮扩展扫描：`faces_ext_meta.json` 13,029 个 face；`noface` 4959 图；errs 11（个别坏图/超限）；与 pilot 的 618 个 face 合并共 13,647。
- 扫描断点：`out/scan_state.json` = `done=15655,total=15655,complete=true,faces=13029`；扫描日志 `scan_resume.out`（续扫耗时 2979s）与旧 `scan.log`。

## 融合（`integrate.py --apply --min-photos 3 --max-new 36`）

- 现有人的原型：从 pilot cluster 0–7 取（C 包含已合并的 G 簇），共 7 个现有 person 的关键 face 原型。
- 对所有 `det_score>=0.6` 且不属于现有簇的 face（pilot 剩余 + 扩展新脸）与现有 7 人做余弦匹配（centroid + max member，阈值 0.5）：
  - matched faces：A 377、C 2、D 1、E 91、F 162；其中 C/D 的匹配都已在原条目资源中，不新增；B/H 0。
  - 新增照片：**A +360 → 410 张 / 227 篇日记 / 2004–2026**；**E +91 → 95 张**；**F +162 → 166 张**。原有名字、描述、隐藏状态、文件夹、F 自定义头像、C hidden 全部保留。
- 剩余 valid face 9,799 个做贪心聚类（det_score 降序，余弦 0.5，同簇同 resId 最多一张）；按不同照片数排序，保留 **前 36 个簇**（min 18 / median 23 / max 61 张照片）：
  - 新人物 ID `I..Z, AA..AR`；新人物默认 `name='人物 '+id`、pending、autoCluster=true；新增 925 条 entries。
  - 新文件夹：`新扫脸`（id=`auto-newfaces`）；`panel.js` 默认折叠该文件夹（用户展开后的选择存 localStorage）。
  - 36 个新人物共 925 张照片（18–61 张/人）。全部 43 人 = A,B,C,D,E,F,H + 36 新；总 entries **1619**；总 folders：亲戚、新扫脸。
- 所有 entries 写 UTC `timestamp`；现有人的新条目按日期排序并重排 index=1..N；`count/diaryCount/years` 重算；新增 thumbs 300px q70 / faces 96px q80 / covers 128px q82；**校验 0 缺失、0 重复 (person,index)**。
- 备份：正式 plugin-data `people.json.bak-expand-20270102-085236`；`work/people-plugin/backups/people-before-expand-20270102-085236.json`（均为应用前 7 人/81 条/用户当前状态）。旧 `people-before-expand-20270101-234128.json` 为同一未变数据的早期副本，可回收。
- 未加入的剩余簇/人脸仍在 embeddings 中（`out/faces_ext_*`），以后可调整 `--max-new` / `--min-photos` 再生成一轮；已加入 36 个的 resId 列表见 `out/new_clusters_added.json`，报告 `out/integration_report.json`。
- 本地审阅图：`new-people-sheet.jpg`（36 个新人物各取前 8 张脸，仅供本人看，不入库）。

## 文件

- `face_scan_ext.py`：续扫/全量扫描脚本；`run_scan_constrained.ps1`：6 核/BelowNormal 启动包装；`run_integrate_constrained.ps1`：BelowNormal 的融合应用包装。
- `integrate.py`：已有人的新条目录入 + 剩余人脸聚类 + 新人物/文件夹/资源生成 + 备份；`--data-dir` 可 scratch。
- `make_sheet.py`：生成 36 个新人物的人脸总览（不入库）。
- 保留依赖用于以后继续扫脸：`work/face-pilot/libs/insightface-0.7.3`、`work/face-pilot/models/buffalo_sc/{det_500m.onnx,w600k_mbf.onnx}`（约 16MB，源文件已补丁；不是程序副本）；`out/` 元数据/embeddings（约 40MB）保留作可重现证据。
- 扫描临时日志 `scan_resume.out/.err`、`integrate_apply.out/.err` 可保留作本次证据；scratch 数据/bench 已清理。

## 验证（Joplin 3.7.27，临时 debug 9223，后已退出）

- 初始 HTML 长度 **794,821 字符**（43 人/1619 条元数据，仍在 3,000,000 隐性上限内）。
- 侧栏：`人物 39`（39 可见 / 4 已屏蔽），`亲戚 3`，`新扫脸 36` 默认折叠；host 高度 253（折叠新扫脸），展开后 749 且内部滚动；39 个头像的 `data-asset` 全部加载（`src.length>1000`，0 占位）。
- A 页：410 张卡片，懒加载 410/410 图片，0 占位；stats `410 张照片 · 227 篇日记 · 2004…2026 · 列表显示 410 张`（标题/描述保留）。
- A 时间线：410 行、22 个年份；逆序首 2026.12.30 → 尾 2004.7.12；正序首 2004.7.12 → 尾 2026.12.30；photo 模式 410 个 `.pp-photo`/0 crop；crop 模式恢复 50?（410 crop）；分段按钮 `正序 ↑/逆序 ↓`、`只看目标脸/原图 + 框`。
- 新人物 I：61 张 / 35 篇 / 2021–2026；wall 61 张全部懒加载 0 占位；头像/封面已生成。截图 `v16-expanded-timeline.png`（侧栏新扫脸折叠）、`v16-expanded-sidebar-collapsed.png`、`v16-expanded-sidebar.png`（展开）、`v16-new-person-I.png`。
- 最终正常模式：API 41184、无 9223、Joplin 2027-01-02 08:58:19 Starting plugin / onStart 405ms、主窗口最大化；人物相册数据保持已扩展结果。

## 2027-01-02 下午质量审计

- 用户反馈侧脸大合集与漏人；只读审计见 `audit-20270102.md`。结论：贪心质心聚类漂移造成 36 个自动簇普遍低内聚（平均两两 0.08–0.30，pilot 真实簇 0.52–0.94）；9,799 剩余脸只导出了 top36 的 925 张，8,874 张未入人物（max-new 截断 310 个≥3簇 1,899 张 + min-photos 丢弃 6,611 个1–2簇 6,975 张），另有检测漏检（603 张合影关键词无脸候选）。不改数据的 DBSCAN dry-run 得 274 个≥3候选簇(2,119张)，其中 273 个内聚度达标(2,004张)，AM 侧脸 20 张中 16 张为噪声。未改 people.json/关系/图片。

## 2027-01-02 下午保守重聚类候选审阅

- 按审计建议生成候选审阅版：`work/face-recluster-20270102/README.md`、`candidate_review.html`、`review_sheets/`、`out/`；未写入 people.json。先用当前手工整理的 42 人（排除 AM 不同人的侧脸）作原型，高置信候选 53 张/15 人；剩余 DBSCAN(cosine≥0.55,min3) + 内聚度门禁得到 229 个候选簇/1,297 张（226 ready / 3 review）；另有 790 张无脸合影候选 960px 补扫，214 新脸/113 图（77 有效）。正式数据仍为 43 人/1,619 条/11 关系。
