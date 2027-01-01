# 人脸识别 + Joplin Data API 试点（2027-01-01，16:10 更新展示）

## 本次更新（回应用户反馈）

- 旧版人物笔记直接摆出原照片（合影里一堆人，不知道标的是谁）。已改为：每人一篇笔记顶部是一张 **人脸拼图**——把每张照片里被归到该人物的那张脸单独裁出来并编号 1–N；下方只列**原日记链接**（第几张对应哪篇日记），不再显示整张合影。
- **没有复制原照片**：人物笔记里的照片引用仍是 `:/资源id`；本轮唯一新增的是 8 张拼图小图（A–H，共约 388 KB），Joplin 资源数 37,138 → 37,146。原 37,138 个资源未动。
- 拼图在 `out/montage_A.jpg` ～ `out/montage_H.jpg`；已上传到 Joplin 并改写 `人物 A–H` 笔记与 `【试点说明】` 笔记。

## 试点结果（上一轮）

1. **本地人脸识别**（不联网、不上传云端）：InsightFace `buffalo_sc`（det_500m + w600k_mbf，CPU）扫描 `[1]日记 / 2017年、2018年` 共 1,486 张图片。
   - 检出 618 个面孔（221 张图片）；过滤 `det_score<0.6`，同一张照片里的不同脸不合并，512 维向量余弦阈值 0.5 贪心聚类 → 23 个簇（≥2 张照片），13 个簇 ≥3 张；最大簇 50 张。
   - 包含游戏/动漫角色（C2/C3/C6 等）与小图误聚/漏聚。
2. **Joplin Data API 写入**（本地 `127.0.0.1:41184`，不改 `app.asar`/SQLite）：
   - 新建顶层笔记本 `[试点] 人脸识别`；前 8 个簇各一篇人物索引笔记 `人物 A（待命名）` ～ `人物 H（待命名）`（对应簇 C0–C7），另加 `【试点说明】人脸识别 2017–2018`。
   - 标签 9 个：`人脸识别试点`、`人物/待命名A`～`人物/待命名H`。
   - 已校验：人物笔记只引用 1 张拼图 + 原日记链接；拼图与链接均存在。
   - 对象 ID 记录在 `out/pilot_created.json`（含 `montage_resources`）；`python joplin_cleanup.py` 可撤回（9 篇笔记送回收站、删 9 个标签、删 8 张拼图资源、尝试删除试点笔记本）。

## 交互方案模拟（16:20 新增，等用户选择）

- `mockups/person-view-mockups.html`：**自包含 HTML**（内嵌人物 A/B/F 的抽样图片，约 1.1 MB），用浏览器打开即可；顶部切换 5 个方案，每个方案都有「选这个方案」按钮；描述文字可编辑（localStorage，本地模拟）。
- 方案 A：档案卡 + 时间线（左人物描述/统计，右按年份列表：目标脸 + 日记标题 + 摘录）。
- 方案 B：Picasa 照片墙（人物栏 + 瀑布照片墙，悬停显示日记摘录，灯箱里框脸 + 显示日记上下文 + 上一张/下一张）。
- 方案 C：Joplin 插件面板（模拟三栏：侧栏人物列表、中间相册、右侧选中照片的日记上下文）。
- 方案 D：人物档案笔记（普通 Markdown 笔记：描述 + 一张人脸拼图 + 日期/日记/摘录/位置表格）。
- 方案 E：日记卡片流（按日期卡片：摘录 + 目标脸照片 + 第几张 + 打开原日记）。
- 所有方案共享原则：原图只引用 Joplin 资源，不复制；描述/日记关联/人脸坐标是独立小数据；缩略图仅本地缓存（不同步）。最终选定后再按该方案实现（插件/应用补丁或笔记生成）。
- 模拟页由 `template.html` + `build_mockup_data.py` 生成；含个人照片的最终 HTML 只放本工作区、不入库。
- 截图（临时核对用）已清理；用浏览器打开 `mockups/person-view-mockups.html?mode=A`（或 B/C/D/E）可直达对应方案。

## 确认标记

看每个人物笔记顶部的人脸拼图（或 `out/montage_*.jpg`）确认每组脸对应谁，然后直接改 Joplin 里笔记标题和 `人物/待命名X` 标签，或告诉我对应关系由我批量改。确认后可按同样方式扩大年份范围（全部 17,127 张日记图片）。

## 文件

- `out/montage_A.jpg` ～ `montage_H.jpg`：每个人物的人脸拼图（编号 1–N）。
- `out/montage_notes.json`：拼图编号 ↔ 资源 ID/原日记的对应表。
- `out/contact_sheet.jpg`：前 16 个簇总览拼图。
- `out/clusters.json`：23 个簇成员（资源 ID、原日记、bbox、det_score）。
- `out/faces_meta.json`、`out/faces_emb.npy`：618 个面孔元数据与向量（本地）。
- `out/pilot_created.json`：Joplin 中创建的笔记本/笔记/标签/拼图资源 ID。
- `face_scan.py`：扫描 + 检测 + 向量；`cluster_final.py`：过滤/聚类/总览拼图；`make_montages.py`：每人脸拼图；`joplin_pilot_sync.py`：建试点笔记；`joplin_update_montages.py`：上传拼图并改写试点笔记；`joplin_cleanup.py`：撤回。
- 依赖（`libs/`、`models/`、临时 `venv/`、`out_r50/` 半成品）已回收，约 0.93 GB；复跑按 README 末尾命令准备。

## 复跑环境（本次实际使用）

- Python：`C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`（已有 numpy/onnxruntime/opencv/pillow；`make_montages.py` 和 `joplin_update_montages.py` 目前也可用系统 Python + Pillow/cv2？`make_montages.py` 需要 numpy/cv2/PIL）。
- insightface 0.7.3 源码（pip `--target libs/py onnx requests tqdm`；本机无 MSVC，给 `insightface/app/__init__.py` 去掉 mask_renderer、`utils/face_align.py` 用 `cv2.estimateAffinePartial2D`、`utils/transform.py` 的 skimage import 加 try/except）。
- 模型：`buffalo_sc.zip`（15 MB，det_500m.onnx + w600k_mbf.onnx），放到 `models/buffalo_sc`。
