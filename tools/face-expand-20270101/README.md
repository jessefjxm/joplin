# 更多日记 · 人脸扫描扩展（进行中，2027-01-01 晚暂停）

用户 2027-01-01 23:52 左右要求暂停任务去睡觉。**本轮尚未把扩展结果应用到正式插件数据**；只完成了工具验证/scratch 测试，并已把 v1.6.0 的时间线与懒加载修复正式安装、Joplin 正常重启。

## 当前状态（恢复时先读）

- 正式 `JoplinProfile/plugin-data/local.joplin.people/people.json`：**未变**，仍是 7 人 / 81 entries（用户当前状态：A/E/F 可见在「亲戚」；B/C/D/H hidden；C=游戏角色 7；F 头像已改为 `faces/F_09eb6dfde4f649fd9ba9464955f66d05.jpg`；A 50 / E 4 / F 4）。
- 正式插件：`local.joplin.people.jpl` v1.6.0（102,400 B；时间线真实排序 + 正序/逆序分段 + 目标脸/原图分段 + 懒加载图片），Joplin 正常模式运行（41184，无 9223）。
- `out/scan_state.json`：**done=8400 / total=15655，faces=3001，complete=false**（日志最后到 8500，但每 200 张才存盘，所以恢复从 8400 开始；重扫 100 张很正常）。
- 已保存 `out/items_ext.json`（15,655 个待扫描资源的元数据，倒序：2027→2000，跳过 pilot 已扫的 1,486 个）、`out/faces_ext_meta.json`、`out/faces_ext_emb.npy`（与 meta 对齐）。
- `work/face-pilot/libs/insightface-0.7.3`（从回收站恢复、已打补丁的源码）与 `work/face-pilot/models/buffalo_sc/{det_500m.onnx,w600k_mbf.onnx}`（从回收站恢复）**保留用于恢复扫描，勿清**。
- `work/face-expand/face_scan_ext.py`：CPU 扫描；用 JiangxiaAI Python（已有 onnxruntime/cv2/numpy）运行；无 CUDA（缺 cublasLt64_12.dll，自动回退 CPU）。CPU 平均约 0.15~0.3s/图，部分大图 0.6s+；一轮剩余约 20~30 分钟。
- `work/face-expand/integrate.py`：**已在 scratch 数据副本上验证跑通（约 5000 张扫描时的旧结果）**，但未对正式数据执行。脚本默认 dry-run；`--apply` 才写。
- 没有后台 Java/JS/Python扫描进程在跑；`pwsh` 扫描任务已 kill。

## 恢复步骤

```powershell
# 1) 继续扫描（断点续跑；约 8400→15655）
Set-Location 'D:\工作综合区\joplin-migration\work\face-expand'
$env:PYTHONIOENCODING='utf-8'
& 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' 'face_scan_ext.py' *>> 'D:\工作综合区\joplin-migration\work\face-expand\scan.log'

# 2) 完成后检查：out/scan_state.json complete=true

# 3) 先 dry-run（不写数据）看统计；需要 Joplin 已停止（读库只读，但 apply 写 plugin-data 前必须停）
& 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' 'integrate.py' --min-photos 3 --max-new 36

# 4) 确认后应用（自动备份 people.json；新增缩略图/人脸/封面；自动建「新扫脸」文件夹放新人物）
& 'D:\Program\JianxiaAI-CreativePack-v2.2\python\python.exe' 'integrate.py' --apply --min-photos 3 --max-new 36

# 5) 重启 Joplin（调试/正常）；检查人物数、时间线、滚到底、头像/合并菜单; 截图/文档/归档/清理
```

`integrate.py` 关键参数：`--threshold 0.5`（新脸匹配到现有人的余弦阈值）、`--min-photos 3`（新簇至少 3 张不同照片）、`--max-new 36`（最多新增人物簇，按照片数取前 36）。`--data-dir <dir>` 可用于 scratch 测试（复制 plugin-data 并指向它，别动正式数据）。

## 已设计的融合算法（integrate.py）

- 现有人的原型：从 `face-pilot/out/clusters.json` + `montage_notes.json` 取 A..H 的原簇成员；C 还包含已合并的 G 簇（共 11 个 prototype face）。
- 对所有 det_score>=0.6 且未属于现有簇的 pilot 剩余脸 + 扩展新脸：与每个现有人的 centroid 及 max member 余弦相似度取最大，>=0.5 归到该人；每个 person 每张 resource 只保留相似度最高的脸，若该人已有该 resId 则跳过。
  - 上次 partial（5000 张）统计：A +37、E +9、F +20；C/D 有 2/1 个匹配但都已在原条目里，不新增；B/H 0。用户当前 C hidden、F 自定义头像/文件夹/命名都保留。
- 剩余脸（包括 pilot 未使用的 cluster 8–22 与新扫描未匹配脸）用 det_score 降序做贪心聚类，余弦阈值 0.5，同一 cluster 不放同一 resId 的多个脸；保留 ≥3 张不同照片的簇，按照片数取前 36 个。
- 新人物 ID 从 I 起（跳过已存在/已合并的 G；Z 后 AA、AB…）；新人物 `name='人物 '+id`、pending=true、folder=`新扫脸`（自动建/复用 folder id `auto-newfaces`）、cover 用第一个条目的脸生成 `covers/<id>.jpg`，裁剪 `faces/<id>_<rid>.jpg`。
- 现有 A/E/F 新条目按日期排序、index 重排 1..N；所有 entries 写 `timestamp`（UTC 毫秒）；`count/diaryCount/years` 重算；新增缩略图 thumbs/<rid>.jpg（300px q70）、crop 96px q80、cover 128px q82。原 user fields（names/descriptions/folders/hidden/avatar/mergedFrom）不动。
- partial scratch（~5000张、ext faces 1555）：43 人 / 328 entries / 新条目 247；meta JSON 约 168 KB；所有文件存在、无重复 (person,index)、0 缺失；截图 `scratch-new-people-sheet.jpg`（已回收）显示新簇 top20 多为真实不同的人（婴儿/家人/伴郎/亲戚等），但部分小簇可能混杂，可后续用合并/屏蔽修。
- 上次 scratch 结果文件已清理：**不要在恢复时依赖 scratch 数据**；请用最终完整扫描重跑。

## v1.6 已验收的 UI 点（不依赖扫描）

- 时间线：A 逆序 2018.12.21→2017.1.13、正序反向；年份组随序；`data-tl-order=asc|desc`；`data-tl-mode=crop|photo` 分段；photo 50 `.pp-photo`/0 crop，crop 反向。
- 懒加载：初始 HTML 50,480 字符（原 1.76MB）；A 墙 51 张、时间线 50 张、侧栏 3 头像全部 data:image/jpeg，0 占位。`getImages` 每批最多 32 路；assetCache 缓存。
- 说明：v1.6 只改了 `people-album` 源码/正式 jpl 与本地 docs（未 archive 的话恢复后补 commit）；正式数据未加人。
