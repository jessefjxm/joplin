# -*- coding: utf-8 -*-
"""Finalize the D:\\Picutres photo audit: CSV, missing list, summary and Markdown report."""
import os, json, csv, collections, sys
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
sys.stdout.reconfigure(encoding='utf-8')
src = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
mb = json.load(open(os.path.join(OUT, 'match_best.json'), encoding='utf-8'))
cd = json.load(open(os.path.join(OUT, 'crossdim_best.json'), encoding='utf-8'))
idx = json.load(open(os.path.join(OUT, 'db_index.json'), encoding='utf-8'))
src_err = {e[0]: e[2] for e in json.load(open(os.path.join(OUT, 'src_errors.json'), encoding='utf-8'))}
res = {r['id']: r for r in idx['resources']}


def stem(t):
    return os.path.splitext(t or '')[0].lower().strip()


by_stem = collections.defaultdict(set)
for r in idx['resources']:
    by_stem[stem(r['title'])].add(r['id'])

rows = []
for i, s in enumerate(src):
    top = s['rel'].split(os.sep)[0]
    rec = {
        'path': s['rel'], 'w': s['w'], 'h': s['h'], 'top': top,
        'status': '', 'reason': '', 'res_id': '', 'res_title': '', 'res_src': '',
        'corr': '', 'mad': '', 'note': '', 'folder': '', 'note_count': '', 'remark': '',
    }
    if i in src_err:
        rec['status'] = '无法识别'
        rec['remark'] = src_err[i]
        rows.append(rec)
        continue
    m = mb[i]
    n = len(s['rel'])
    matched = None
    if m['res_idx'] >= 0 and m['mad'] is not None and m['corr'] > 0.99 and m['mad'] < 4:
        matched = ('same_dim', m)
    elif m['res_idx'] >= 0 and m['res_id'] in by_stem.get(stem(os.path.basename(s['rel'])), set()) and m['corr'] >= 0.97:
        matched = ('title_consensus', m)
    if matched is None:
        v = cd.get(str(i))
        if v and v['corr'] >= 0.96:
            matched = ('cross_dim', {'res_id': v['res_id'], 'res_title': v['res_title'], 'corr': v['corr'], 'mad': v['mad']})
    if matched is None:
        rec['status'] = '未找到'
        rows.append(rec)
        continue
    reason, mm = matched
    a = res.get(mm['res_id'])
    notes = a['active_notes'] if a else []
    rec['reason'] = reason
    rec['res_id'] = mm['res_id']
    rec['res_title'] = mm['res_title']
    rec['corr'] = mm['corr']
    rec['mad'] = mm['mad']
    rec['note_count'] = len(notes)
    if notes:
        rec['status'] = '在笔记中'
        rec['note'] = notes[0]['title']
        rec['folder'] = notes[0]['folder']
    else:
        rec['status'] = '仅在资源库(未挂笔记)'
    rows.append(rec)

counts = collections.Counter(r['status'] for r in rows)
topstats = collections.defaultdict(collections.Counter)
for r in rows:
    topstats[r['top']]['total'] += 1
    topstats[r['top']][r['status']] += 1
# missing leaf dirs
leaf_missing = collections.Counter()
leaf_total = collections.Counter()
for r in rows:
    d = os.path.dirname(r['path'])
    leaf_total[d] += 1
    if r['status'] in ('未找到', '无法识别'):
        leaf_missing[d] += 1

# CSV
fields = ['path', 'w', 'h', 'status', 'reason', 'res_id', 'res_title', 'corr', 'mad', 'note', 'folder', 'note_count', 'remark']
with open(os.path.join(OUT, 'audit-all.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    for r in rows:
        w.writerow({k: r[k] for k in fields})

# missing list
with open(os.path.join(OUT, 'not-in-notes.txt'), 'w', encoding='utf-8') as f:
    for r in rows:
        if r['status'] in ('未找到', '无法识别'):
            extra = f"  [{r['status']}] {r['remark']}" if r['remark'] else f"  [{r['status']}]"
            f.write(r['path'] + extra + '\n')

# orphan list
orphans = [r for r in rows if r['status'] == '仅在资源库(未挂笔记)']

summary = {
    'total_images': len(rows),
    'counts': dict(counts),
    'top_folders': {k: dict(v) for k, v in sorted(topstats.items())},
    'non_image_files': 12174 - len(rows),
}
json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)

# Markdown report
lines = []
lines.append('# D:\\Picutres 照片与 Joplin 笔记核对报告')
lines.append('')
lines.append('- 核对时间：2027-01-01')
lines.append('- 源目录：`D:\\Picutres`（注意：盘上没有 `D:\\Pictures`，实际目录名就是 `Picutres`）')
lines.append(f'- 源图片：**{len(rows):,} 个**（jpg 11,240、png 92、webp 28、jfif 26、nef 19、gif 11、jpeg 6、arw 1、psd 2），目录内另有 749 个非图片文件（含 250 个 mp4、189 个 db、165 个 ini 等），未计入本次核对。')
lines.append('- 对照：Joplin profile `D:\\Program\\Joplin\\JoplinProfile`，12,074 篇活跃笔记、37,138 个资源（36,460 个资源在活跃笔记正文中有 `:/资源id` 引用，678 个没有）。')
lines.append('')
lines.append('## 结论：**不是全部在笔记里**')
lines.append('')
lines.append('| 状态 | 数量 | 占比 |')
lines.append('|---|---:|---:|')
total = len(rows)
for k in ['在笔记中', '仅在资源库(未挂笔记)', '未找到', '无法识别']:
    n = counts.get(k, 0)
    lines.append(f'| {k} | {n:,} | {n/total*100:.1f}% |')
lines.append(f'| **合计** | **{total:,}** | 100% |')
lines.append('')
lines.append(f'- **在笔记中 {counts.get("在笔记中",0):,} 张**：这些源图能在活跃笔记里找到相同照片（含被压缩为 WebP、改名、全景图/参赛作品等缩放或调色版本）。')
lines.append(f'- **仅在资源库(未挂笔记) {counts.get("仅在资源库(未挂笔记)",0)} 张**：Joplin 资源文件存在，但没有任何活跃笔记正文引用它们（见下）。')
lines.append(f'- **未找到 {counts.get("未找到",0):,} 张**：在 Joplin 的 37,138 个资源中都没有找到同图（含改名、缩放、调色版本）。')
lines.append(f'- **无法识别 {counts.get("无法识别",0)} 张**：源文件本身无法用 Pillow 解码，见下。')
lines.append('')
lines.append('## 按顶层目录统计')
lines.append('')
lines.append('| 顶层目录 | 总数 | 在笔记中 | 仅资源库 | 未找到 | 无法识别 | 在笔记中占比 |')
lines.append('|---|---:|---:|---:|---:|---:|---:|')
for k, v in sorted(topstats.items()):
    t = v['total']
    n = v.get('在笔记中', 0)
    lines.append(f"| {k} | {t:,} | {n:,} | {v.get('仅在资源库(未挂笔记)',0)} | {v.get('未找到',0):,} | {v.get('无法识别',0)} | {n/t*100:.0f}% |")
lines.append('')
lines.append('## 未找到的主要集中目录')
lines.append('')
lines.append('| 目录 | 未找到/无法识别 | 该目录总数 |')
lines.append('|---|---:|---:|')
for d, n in leaf_missing.most_common(25):
    lines.append(f'| {d} | {n} | {leaf_total[d]} |')
lines.append('')
lines.append('说明：「被删」「未整理」「原文件/原图」「其他人拍摄」「人像」「RAW」「连拍」等子文件夹中的大部分原片没有进入笔记；对应日记里保存的是挑选、压缩或处理后的版本。游戏记录 156 张全部不在笔记里（与 2026-12-20 的游戏图片审计结论一致：当时确认 1,893 张已入笔记并移入回收站、457 张未找到；此后剩余 156 张仍未找到）。')
lines.append('')
if orphans:
    lines.append('## 仅在资源库、未挂到任何笔记的 3 张')
    lines.append('')
    lines.append('| 源文件 | Joplin 资源 ID | 资源标题 |')
    lines.append('|---|---|---|')
    for r in orphans:
        lines.append(f"| {r['path']} | {r['res_id']} | {r['res_title']} |")
    lines.append('')
    lines.append('它们位于 `电脑截图`，日期是 2026-12-31。资源本身在 Joplin 里，但没有笔记引用（可能来自未保存的笔记或粘贴后撤销）。')
    lines.append('')
lines.append('## 无法识别的 2 张')
lines.append('')
for r in rows:
    if r['status'] == '无法识别':
        lines.append(f"- `{r['path']}`：{r['remark']}")
lines.append('')
lines.append('补充：`个人生活\\美国签证用照片.2016\\DSC09505.ARW` 是 RAW，Pillow 不能解码；同目录的 `DSC09505-iloveimg-converted.jpg` 已匹配到笔记里的 `DSC09505-iloveimg-converted.webp`，因此这张 RAW 对应的成片在笔记中。')
lines.append('')
lines.append('## 方法')
lines.append('')
lines.append('- 以 Joplin 活跃笔记正文中的 `:/资源id` 判断资源是否真的挂在笔记上（不单用 `note_resources`）。')
lines.append('- 内容匹配：同尺寸候选先用 32×32 RGB 相关系数 + 64×64 灰度平均绝对差（MAD）比对；对未命中项再按近似宽高比跨尺寸比对；全库 37,132 个位图资源中能解码的 37,081 个都参与（另 6 个非图片/SVG 资源不参与）。')
lines.append('- 文件名/资源标题只作为边界案例的辅助证据，不作为唯一判据；同名但内容不同的照片已排除（约 1,021 例）。')
lines.append('- 边界案例人工看图复核：12 张标题一致但颜色差异较大的（同图调色/压缩），以及 5 张跨尺寸/调色的候选。')
lines.append('')
lines.append('## 限制')
lines.append('')
lines.append('- 只按图片内容匹配；大幅裁剪、换滤镜、拼图、加标注后仅有部分重叠的版本可能被判为“未找到”。')
lines.append('- 只核对图片文件；mp4 等 749 个非图片文件未核对。')
lines.append('- “在笔记中”按活跃笔记正文引用判定，未计入回收站笔记。')
lines.append('- 逐张结果见 `audit-all.csv`（可筛选“状态”列）；未在笔记中的清单见 `not-in-notes.txt`；机器可读汇总见 `summary.json`。')
lines.append('')
open(os.path.join(OUT, 'report.md'), 'w', encoding='utf-8').write('\n'.join(lines))

print('counts:', dict(counts))
print('orphans:', [(r['path'], r['res_id']) for r in orphans])
print('wrote report.md audit-all.csv not-in-notes.txt summary.json')
