# -*- coding: utf-8 -*-
"""Generate corrected report from audit-all.csv after rotation fix."""
import csv, json, os, re, datetime, collections
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
rows = list(csv.DictReader(open(os.path.join(OUT, 'audit-all.csv'), encoding='utf-8-sig')))
counts = collections.Counter(r['status'] for r in rows)
total = len(rows)
resc = [r for r in rows if r['reason'] == 'rotation_fix']
dr = {r['path']: r for r in json.load(open(os.path.join(OUT, 'date_recheck.json'), encoding='utf-8'))}
delta = collections.Counter()
for r in resc:
    d = dr.get(r['path'], {}).get('date')
    m = re.match(r'(\d{4})\.(\d{1,2})\.(\d{1,2})', r['note'] or '')
    if d and m:
        nd = f'{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}'
        delta[(datetime.date.fromisoformat(nd) - datetime.date.fromisoformat(d)).days] += 1
withinsame = delta[0] + delta[-1] + delta[1]
year_rows = [r for r in rows if r['path'].split('\\')[0].endswith('年照片记录') and r['path'].split('\\')[0] != '2000年照片']
year_counts = collections.Counter(r['status'] for r in year_rows)
topstats = collections.defaultdict(collections.Counter)
for r in rows:
    top = r['path'].split('\\')[0]
    topstats[top]['total'] += 1
    topstats[top][r['status']] += 1
leaf_missing = collections.Counter(); leaf_total = collections.Counter()
for r in rows:
    d = os.path.dirname(r['path']); leaf_total[d] += 1
    if r['status'] in ('未找到', '无法识别'):
        leaf_missing[d] += 1
orphans = [r for r in rows if r['status'] == '仅在资源库(未挂笔记)']

L = []
L.append('# D:\\Picutres 照片与 Joplin 笔记核对报告（2027-01-01，含旋转复查）')
L.append('')
L.append('- 核对时间：2027-01-01（下午补充按日期/方向的复查）')
L.append('- 源目录：`D:\\Picutres`（盘上没有 `D:\\Pictures`，实际目录名就是 `Picutres`）')
L.append(f'- 源图片：**{total:,} 个**（jpg 11,240、png 92、webp 28、jfif 26、nef 19、gif 11、jpeg 6、arw 1、psd 2），目录内另有 749 个非图片文件（含 250 个 mp4），未计入本次核对。')
L.append('- 对照：Joplin profile `D:\\Program\\Joplin\\JoplinProfile`，12,074 篇活跃笔记、37,138 个资源（36,460 个资源在活跃笔记正文中有 `:/资源id` 引用，678 个没有）。')
L.append('')
L.append('## 结论：**不是全部在笔记里**（但比第一版多找回 416 张）')
L.append('')
L.append('| 状态 | 数量 | 占比 |')
L.append('|---|---:|---:|')
for k in ['在笔记中', '仅在资源库(未挂笔记)', '未找到', '无法识别']:
    n = counts.get(k, 0)
    L.append(f'| {k} | {n:,} | {n/total*100:.1f}% |')
L.append(f'| **合计** | **{total:,}** | 100% |')
L.append('')
L.append(f'- 第一版报“未找到” 6,147 张；按要求只复查 `xxxx年照片记录` 文件夹后，其中 **416 张确认其实在笔记里**（原因见下），所以更新为：在笔记中 **{counts.get("在笔记中",0):,}**、未找到 **{counts.get("未找到",0):,}**。其他目录（个人生活、他人图片、游戏记录、电脑截图等）按要求未复查。')
L.append('')
L.append('## 按日期/方向复查（2027-01-01 下午）')
L.append('')
L.append('- 复查对象：`xxxx年照片记录` 里第一版“未找到/无法识别”的 **5,051 张**（2009–2019 年照片记录；不含 `2016~2018年美国留学生活记录` 等其他目录）。')
L.append('- 先按照片日期（EXIF 拍摄时间，其次文件名/文件夹日期）找同日笔记：**4,988/5,051 张** 都能找到同日（或前后 1 天）的 Joplin 笔记。')
L.append('- 再复查图像方向：允许源图和笔记资源分别旋转 0/90/180/270° 后重新做内容比对（并允许缩放、改名）。结果 **416 张找回**，它们的源图与笔记里的资源只差 90° 方向（本地原片横着、Joplin 里的资源是正的），内容相关系数均 ≥ 0.99：')
L.append(f'  - 413 张文件名与笔记资源标题相同；3 张是“副本/全景”等改名或副本文件。')
L.append(f'  - {delta[0]} 张在照片当天笔记、{delta[-1]+delta[1]} 张在前后 1 天笔记，另外 {sum(v for k,v in delta.items() if k not in (0,-1,1))} 张在更晚日期的笔记；全部在活跃笔记中。')
L.append(f'- 按年份找回：' + '、'.join(f'{y}年 {sum(1 for r in resc if r["path"].startswith(y+"年照片记录"))} 张' for y in ['2010','2011','2012','2013','2014','2015','2016','2017','2018']))
L.append('')
L.append('**为什么不是“转码有损认不出”**：')
L.append('')
L.append(f'- 剩下未找到的年份照片里，绝大多数照片的当天笔记本身图片数就远少于本地文件夹。以下事件日期的笔记图片数从 Joplin 和有道 2026-07-12 备份的 `.md` 核对完全一致，说明不是 Joplin 迁移/压缩时丢图：')
L.append('')
L.append('| 事件日期/目录 | 本地文件夹图片 | Joplin 笔记图片 | 有道备份 md 图片引用 |')
L.append('|---|---:|---:|---:|')
L.append('| 2011.12.25 厦外30周年校庆 | 968 | 38 | 38 |')
L.append('| 2011.4.30 黄春燕婚礼-山城 | 350 | 15 | 15 |')
L.append('| 2012.5.2 毕业照 | 766 | 27 | 27 |')
L.append('| 2011.12.24 平安夜活动 | 159 | 23 | 23 |')
L.append('')
L.append('也就是说，本地文件夹里的原片大部分当时就没有放进对应日期的笔记（或在那份 2026-07-12 备份之前就已经从笔记里删掉）；被找回的 416 张是唯一一类“在笔记里但没认出来”的情况，原因是方向而不是画质。文件夹名 `被删` 也与“这些图当时被从笔记里删除”相符。')
L.append('')
L.append('## 按顶层目录统计（已计入 416 张找回）')
L.append('')
L.append('| 顶层目录 | 总数 | 在笔记中 | 仅资源库 | 未找到 | 无法识别 | 在笔记中占比 |')
L.append('|---|---:|---:|---:|---:|---:|---:|')
for k, v in sorted(topstats.items()):
    t = v['total']; n = v.get('在笔记中', 0)
    L.append(f"| {k} | {t:,} | {n:,} | {v.get('仅在资源库(未挂笔记)',0)} | {v.get('未找到',0):,} | {v.get('无法识别',0)} | {n/t*100:.0f}% |")
L.append('')
L.append(f'- 2009–2019 年照片记录文件夹合计：**在笔记中 {year_counts.get("在笔记中",0):,} / {len(year_rows):,}**（{year_counts.get("在笔记中",0)/len(year_rows)*100:.0f}%）；未找到 {year_counts.get("未找到",0):,}；无法识别 {year_counts.get("无法识别",0)}。')
L.append('')
L.append('## 未找到的主要集中目录（已更新）')
L.append('')
L.append('| 目录 | 未找到/无法识别 | 该目录总数 |')
L.append('|---|---:|---:|')
for d, n in leaf_missing.most_common(22):
    L.append(f'| {d} | {n} | {leaf_total[d]} |')
L.append('')
if orphans:
    L.append('## 仅在资源库、未挂到任何笔记的 3 张')
    L.append('')
    L.append('| 源文件 | Joplin 资源 ID | 资源标题 |')
    L.append('|---|---|---|')
    for r in orphans:
        L.append(f"| {r['path']} | {r['res_id']} | {r['res_title']} |")
    L.append('')
    L.append('它们位于 `电脑截图`，日期是 2026-12-31，资源在 Joplin 里但没有笔记引用。')
    L.append('')
L.append('## 无法识别的 2 张')
L.append('')
for r in rows:
    if r['status'] == '无法识别':
        L.append(f"- `{r['path']}`：{r['remark']}")
L.append('')
L.append('补充：`个人生活\\美国签证用照片.2016\\DSC09505.ARW` 是 RAW，同目录的 `DSC09505-iloveimg-converted.jpg` 已匹配到笔记里的 `DSC09505-iloveimg-converted.webp`。')
L.append('')
L.append('## 方法')
L.append('')
L.append('- “在笔记中”按活跃笔记正文的 `:/资源id` 链接判定（不单用 `note_resources`；未计回收站笔记）。')
L.append('- 第一版：同尺寸 32×32 RGB 相关系数 + 64×64 灰度 MAD；未命中项按近似宽高比跨尺寸比对；边界案例人工看图。')
L.append('- 复查版（本次）：对 `xxxx年照片记录` 未命中照片，按 EXIF/文件名/文件夹日期找同日（±1 天）笔记，并在 32×32 RGB 指纹上允许 0/90/180/270° 旋转与缩放后与全库 37,132 个位图资源比对；接受标准为相关系数 ≥ 0.99，且同名或人工看图确认为同一张。')
L.append('')
L.append('## 限制')
L.append('')
L.append('- 旋转复查只覆盖 `xxxx年照片记录` 目录；其他目录按要求未复查，可能同样存在方向导致的漏配。')
L.append('- 第一版及复查都只做内容比对：大幅裁剪、换滤镜、拼图、加标注后仅部分重叠的版本可能仍被判为“未找到”。')
L.append('- 只核对图片文件；mp4 等 749 个非图片文件未核对。')
L.append('- 逐张结果见 `audit-all.csv`（“reason=rotation_fix” 为本次找回）；找回清单 `rotation-rescued.csv`；未在笔记中的清单见 `not-in-notes.txt`；机器可读汇总见 `summary.json`。')
L.append('')
open(os.path.join(OUT, 'report.md'), 'w', encoding='utf-8').write('\n'.join(L))
print('report written', dict(counts), 'rescued', len(resc), 'within +-1', withinsame)
