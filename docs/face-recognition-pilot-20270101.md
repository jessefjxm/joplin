# 人脸识别 + Joplin Data API 试点（2027-01-01）

## 做了什么

1. **本地人脸识别**（不联网、不上传云端）：用 InsightFace `buffalo_sc`（det_500m 检测 + w600k_mbf 识别，CPU）扫描 Joplin 中 `【0】记录：时间流 / [1]日记 / 2017年、2018年` 的图片资源，共 1,486 张图片。
   - 检出 618 个面孔，分布在 221 张图片里（其余多为截图/游戏画面/风景/食物等，没有可检出的真实人脸）。
   - 过滤 `det_score < 0.6` 的弱检出；同一张图片里的不同面孔不会被并进同一簇；用 512 维归一化人脸向量的余弦相似度（阈值 0.5）做贪心聚类。
   - 得到 23 个人脸簇（≥2 张照片），其中 13 个簇 ≥3 张照片；最大簇 50 张照片（同一位戴眼镜的男生）。
   - 质量说明：包含游戏/动漫类人脸（如 C2/C3/C6/C12 等簇），不是真人；小图/合影里的误聚和漏聚也存在，这是试点未做人工校正和更严质量过滤的结果。
2. **Joplin Data API 写回**（只走本地 `http://127.0.0.1:41184`，不改 `app.asar`/SQLite）：
   - 新建顶层笔记本 `[试点] 人脸识别`。
   - 为前 8 个簇各建一篇“人物索引”笔记：`人物 A（待命名）` ～ `人物 H（待命名）`（对应簇 C0～C7，按照片数从多到少）。笔记正文按年份/原日记分组，并用 `![](:/资源id)` 引用**原有资源**（未复制图片文件，不额外占资源空间）。
   - 建了 9 个标签：`人脸识别试点`（全部试点笔记）+ `人物/待命名A` ～ `人物/待命名H`（各自人物笔记）。
   - 另建说明笔记 `【试点说明】人脸识别 2017–2018`。
   - 已创建的对象 ID 记在 `out/pilot_created.json`；撤回用 `python joplin_cleanup.py`（把 9 篇笔记送回收站、删 9 个标签，并尝试删除试点笔记本）。
3. **人工确认入口**：`out/contact_sheet.jpg` 是前 16 个簇的缩略拼图（每行一个簇，左侧标注 C编号、照片数/面孔数）。C0→人物A、C1→人物B……C7→人物H。

## 关键结果

- 1,486 张日记图片 → 618 个面孔 → 23 个簇（≥2 照片）。
- 最大簇 50 张（用户本人，跨 2017–2018）；其余为家人/朋友/同学及游戏角色等。
- 人物索引笔记中的图片引用已校验：全部指向存在的 Joplin 资源（`![](:/id)` 0 缺失）。

## 命名/后续

- 直接改 Joplin 里 `[试点] 人脸识别` 笔记本中的笔记标题即可（例如 `人物 A（待命名）` → `人物 A` 或真实姓名）；标签 `人物/待命名A` 也按需重命名。
- 如果要正式做：扩大到全部年份（17,127 张日记图片）、加人工确认队列、提高人脸筛选阈值、用更强的识别模型（buffalo_l 的 w600k_r50 在本机 CPU 上约 0.5 秒/张，1,486 张约 12 分钟，试跑中止未采用）、跨年合并同一人、并决定标签打在原日记笔记还是人物索引笔记。

## 文件

- `out/contact_sheet.jpg`：前 16 个簇的人脸缩略拼图（人工确认用）。
- `out/clusters.json`：23 个簇的成员（资源 ID、原日记、bbox、det_score）。
- `out/faces_meta.json`、`out/faces_emb.npy`：618 个面孔元数据与 512 维向量（本地，未上传）。
- `out/pilot_created.json`：在 Joplin 中创建的笔记本/笔记/标签 ID。
- `face_scan.py`：扫描 + 检测 + 提取向量。
- `cluster_final.py`：过滤/聚类/生成拼图。
- `joplin_pilot_sync.py`：建试点笔记本/笔记/标签；`joplin_cleanup.py`：清理脚本。
- 试点时用到的 Python 依赖（`libs/`、`models/`、临时 `venv/`、`out_r50/` 半成品）已送回收站，约 0.93 GB；复跑按下面的命令准备即可。

## 复跑环境（本次实际使用）

- Python：`C:\Users\Lenovo\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe`（已有 numpy/onnxruntime/opencv/pillow）。
- 额外依赖：insightface 0.7.3 源码（`pip install --target libs/py onnx requests tqdm` 所需的最小包；本机因无 MSVC，改用源码 + 现有 onnxruntime，并给 `insightface/app/__init__.py` 去掉 mask_renderer、`utils/face_align.py` 用 `cv2.estimateAffinePartial2D` 替换 skimage、`utils/transform.py` 的 skimage import 加 try/except）。
- 模型：`buffalo_sc.zip`（约 15 MB，det_500m.onnx + w600k_mbf.onnx），从 insightface v0.7 release 下载，放到 `models/buffalo_sc`。
- 本试点只读 Joplin 图片、只通过 Data API 新增试点笔记；未改现有笔记/资源/数据库。
