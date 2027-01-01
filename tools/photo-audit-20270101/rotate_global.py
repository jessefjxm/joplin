# -*- coding: utf-8 -*-
"""Rotation-aware global recheck for unmatched xxxx年照片记录 photos.

Compares every previously-unmatched year-folder photo against all decodable Joplin image
resources, allowing 0/90/180/270 degree rotation and scale (aspect-ratio based candidate selection).
"""
import os, sys, json, re, csv, bisect, time, collections
import numpy as np

OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
sys.stdout.reconfigure(encoding='utf-8')
src = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
res_fp = json.load(open(os.path.join(OUT, 'res_fp_list.json'), encoding='utf-8'))
res_rest = json.load(open(os.path.join(OUT, 'res_rest_list.json'), encoding='utf-8'))
RES = res_fp + res_rest
S = np.load(os.path.join(OUT, 'src_rgb32.npy'))
SG = np.load(os.path.join(OUT, 'src_gray64.npy'))
R = np.concatenate([np.load(os.path.join(OUT, 'res_rgb32.npy')), np.load(os.path.join(OUT, 'res_rest_rgb32.npy'))])
RG = np.concatenate([np.load(os.path.join(OUT, 'res_gray64.npy')), np.load(os.path.join(OUT, 'res_rest_gray64.npy'))])
err_fp = {e[0] for e in json.load(open(os.path.join(OUT, 'res_errors.json'), encoding='utf-8'))}
err_rest = {len(res_fp) + e[0] for e in json.load(open(os.path.join(OUT, 'res_rest_errors.json'), encoding='utf-8'))}
bad_res = err_fp | err_rest
src_err = {e[0] for e in json.load(open(os.path.join(OUT, 'src_errors.json'), encoding='utf-8'))}
idx = json.load(open(os.path.join(OUT, 'db_index.json'), encoding='utf-8'))
res_info = {r['id']: r for r in idx['resources']}

# targets: unmatched rows (including error, but skip error in matching) in xxxx年照片记录
YEAR_RE = re.compile(r'^(20\d{2})年照片记录$')
rows = list(csv.DictReader(open(os.path.join(OUT, 'audit-all.csv'), encoding='utf-8-sig')))
path_to_src = {s['rel']: i for i, s in enumerate(src)}
targets = []
for r in rows:
    if YEAR_RE.match(r['path'].split('\\')[0]) and r['status'] != '在笔记中':
        i = path_to_src.get(r['path'])
        if i is not None and i not in src_err:
            targets.append(i)
print('targets', len(targets), 'resources', len(RES), 'bad res', len(bad_res), flush=True)

# normalized resources (float32) and ratio-sorted index
valid = [j for j in range(len(RES)) if j not in bad_res and RES[j].get('w')]
Rf = R[valid].astype(np.float32)
Rf -= Rf.mean(axis=1, keepdims=True)
n = np.linalg.norm(Rf, axis=1, keepdims=True); n[n == 0] = 1
Rf /= n
ratios = np.array([RES[j]['w'] / RES[j]['h'] for j in valid], dtype=np.float64)
order = np.argsort(ratios)
ratios_s = ratios[order]
Rf_s = Rf[order]
valid_s = np.array(valid)[order]
print('normalized resources', Rf.shape, flush=True)

# title candidates (stem -> valid indices)
def stem(t): return os.path.splitext(t or '')[0].lower().strip()
title_map = collections.defaultdict(list)
for pos, j in enumerate(valid):
    title_map[stem(RES[j]['title'])].append(pos)


def rot_norm(a32, k):
    x = np.rot90(a32, k).astype(np.float32).ravel()
    x -= x.mean()
    v = np.linalg.norm(x)
    return x / (v or 1)


out = {}
t0 = time.time()
for ti, i in enumerate(targets):
    s = src[i]
    a32 = S[i].reshape(32, 32, 3)
    q = [rot_norm(a32, k) for k in range(4)]
    r = s['w'] / s['h']
    # candidate resources: same aspect or reciprocal (within 1%)
    cand_positions = set()
    for rr in (r, 1.0 / r):
        lo = bisect.bisect_left(ratios_s, rr / 1.01)
        hi = bisect.bisect_right(ratios_s, rr * 1.01)
        cand_positions.update(range(lo, hi))
    # title candidates even if aspect differs
    for pos in title_map.get(stem(os.path.basename(s['rel'])), []):
        cand_positions.add(pos)
    if not cand_positions:
        out[str(i)] = None
        continue
    cand_positions = np.array(sorted(cand_positions))
    Y = Rf_s[cand_positions]
    best = (-2.0, -1, 0)
    for k in range(4):
        c = Y @ q[k]
        b = int(np.argmax(c))
        if c[b] > best[0]:
            best = (float(c[b]), int(cand_positions[b]), k)
    corr, pos, k = best
    j = int(valid_s[pos])
    # mad with matching rotation
    mad = float(np.abs(np.rot90(SG[i].reshape(64, 64), k) - RG[j].reshape(64, 64)).mean())
    a = res_info.get(RES[j]['id'])
    out[str(i)] = {
        'corr': round(corr, 5), 'mad': round(mad, 2), 'res_id': RES[j]['id'], 'res_title': RES[j]['title'],
        'rot': k * 90,
        'title_hit': stem(RES[j]['title']) == stem(os.path.basename(s['rel'])),
        'in_notes': bool(a and a['active_notes']),
        'note': a['active_notes'][0]['title'] if a and a['active_notes'] else None,
        'folder': a['active_notes'][0]['folder'] if a and a['active_notes'] else None,
        'candidates': int(len(cand_positions)),
    }
    if (ti + 1) % 500 == 0 or ti + 1 == len(targets):
        print(f'{ti+1}/{len(targets)} ({time.time()-t0:.0f}s)', flush=True)

json.dump(out, open(os.path.join(OUT, 'rotate_best.json'), 'w', encoding='utf-8'), ensure_ascii=False)
for th in (0.999, 0.99, 0.98, 0.95, 0.9, 0.85):
    print('corr>=', th, sum(1 for v in out.values() if v and v['corr'] >= th))
print('title_hit', sum(1 for v in out.values() if v and v['title_hit']))
print('high corr in active notes:', sum(1 for v in out.values() if v and v['corr'] >= 0.95 and v['in_notes']))
