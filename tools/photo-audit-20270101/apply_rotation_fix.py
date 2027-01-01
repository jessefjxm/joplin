# -*- coding: utf-8 -*-
"""Apply rotation-rescue results to audit-all.csv (year folders only) and rewrite lists/summary."""
import os, json, csv, collections
import numpy as np

OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
src = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
rb = json.load(open(os.path.join(OUT, 'rotate_best.json'), encoding='utf-8'))
idx = json.load(open(os.path.join(OUT, 'db_index.json'), encoding='utf-8'))
res_info = {r['id']: r for r in idx['resources']}
res_fp = json.load(open(os.path.join(OUT, 'res_fp_list.json'), encoding='utf-8'))
res_rest = json.load(open(os.path.join(OUT, 'res_rest_list.json'), encoding='utf-8'))
RES = res_fp + res_rest
res_row = {r['id']: j for j, r in enumerate(RES)}
SG = np.load(os.path.join(OUT, 'src_gray64.npy')).astype(np.int16)
RG = np.concatenate([np.load(os.path.join(OUT, 'res_gray64.npy')),
                     np.load(os.path.join(OUT, 'res_rest_gray64.npy'))]).astype(np.int16)
rows = list(csv.DictReader(open(os.path.join(OUT, 'audit-all.csv'), encoding='utf-8-sig')))
fields = list(rows[0].keys())
path_to_src = {s['rel']: i for i, s in enumerate(src)}
ALLOW_NONTITLE = {
    r'2010年照片记录\2010.12.18夜景\原图\DSC09182 - 副本.JPG',
    r'2010年照片记录\2010.9.29-9.30校运会\精选\运动场全景.JPG',
    r'2012年照片记录\2012.1.26云水谣\源文件\DSC06493 - 副本.JPG',
}
rescued = []
for r in rows:
    if r['status'] != '未找到':
        continue
    if not r['path'].split('\\')[0].endswith('年照片记录'):
        continue
    i = path_to_src.get(r['path'])
    v = rb.get(str(i)) if i is not None else None
    if not v or v['corr'] < 0.99:
        continue
    if not (v['title_hit'] or r['path'] in ALLOW_NONTITLE):
        continue
    a = res_info.get(v['res_id'])
    notes = a['active_notes'] if a else []
    if not notes:
        continue
    k = v['rot'] // 90
    j = res_row[v['res_id']]
    mad = float(np.abs(np.rot90(SG[i].reshape(64, 64), k) - RG[j].reshape(64, 64)).mean())
    r['status'] = '在笔记中'
    r['reason'] = 'rotation_fix'
    r['res_id'] = v['res_id']
    r['res_title'] = v['res_title']
    r['corr'] = v['corr']
    r['mad'] = round(mad, 2)
    r['note'] = notes[0]['title']
    r['folder'] = notes[0]['folder']
    r['note_count'] = len(notes)
    r['remark'] = f"旋转 {v['rot']}° 后匹配"
    rescued.append(dict(r))

with open(os.path.join(OUT, 'audit-all.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    for r in rows:
        w.writerow({k: r[k] for k in fields})
with open(os.path.join(OUT, 'rotation-rescued.csv'), 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.DictWriter(f, fieldnames=fields)
    w.writeheader()
    for r in rescued:
        w.writerow({k: r[k] for k in fields})
with open(os.path.join(OUT, 'not-in-notes.txt'), 'w', encoding='utf-8') as f:
    for r in rows:
        if r['status'] in ('未找到', '无法识别'):
            extra = f"  [{r['status']}] {r['remark']}" if r['remark'] else f"  [{r['status']}]"
            f.write(r['path'] + extra + '\n')

counts = collections.Counter(r['status'] for r in rows)
topstats = collections.defaultdict(collections.Counter)
for r in rows:
    t = r['path'].split('\\')[0]
    topstats[t]['total'] += 1
    topstats[t][r['status']] += 1
summary = {
    'total_images': len(rows),
    'counts': dict(counts),
    'rotation_rescued': len(rescued),
    'top_folders': {k: dict(v) for k, v in sorted(topstats.items())},
    'non_image_files': 12174 - len(rows),
}
json.dump(summary, open(os.path.join(OUT, 'summary.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('rescued', len(rescued))
print('counts', dict(counts))
print(collections.Counter(r['path'].split('\\')[0] for r in rescued))
