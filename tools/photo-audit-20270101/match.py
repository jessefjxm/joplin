# -*- coding: utf-8 -*-
"""Match source photos to Joplin resources by same dimensions + RGB32 correlation + gray64 MAD."""
import json, os, sys, time, collections
import numpy as np
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
sys.stdout.reconfigure(encoding='utf-8')
src = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
res = json.load(open(os.path.join(OUT, 'res_fp_list.json'), encoding='utf-8'))
S = np.load(os.path.join(OUT, 'src_rgb32.npy'))
R = np.load(os.path.join(OUT, 'res_rgb32.npy'))
SG = np.load(os.path.join(OUT, 'src_gray64.npy')).astype(np.float32)
RG = np.load(os.path.join(OUT, 'res_gray64.npy')).astype(np.float32)
se = {e[0] for e in json.load(open(os.path.join(OUT, 'src_errors.json'), encoding='utf-8'))}
re_ = {e[0] for e in json.load(open(os.path.join(OUT, 'res_errors.json'), encoding='utf-8'))}
print('src', len(src), 'res_sub', len(res), 'src_err', len(se), 'res_err', len(re_), flush=True)

sd = collections.defaultdict(list)
rd = collections.defaultdict(list)
for i, s in enumerate(src):
    if i in se or not s['w']:
        continue
    sd[(s['w'], s['h'])].append(i)
for j, r in enumerate(res):
    if j in re_ or not r['w']:
        continue
    rd[(r['w'], r['h'])].append(j)
print('dim groups', len(sd), flush=True)

# normalize matrices lazily per group
def norm(X):
    X = X.astype(np.float32)
    X = X - X.mean(axis=1, keepdims=True)
    n = np.linalg.norm(X, axis=1, keepdims=True)
    n[n == 0] = 1
    return X / n

res_best = np.full(len(src), -1, dtype=np.int64)
res_corr = np.full(len(src), -2.0, dtype=np.float32)
res_corr2 = np.full(len(src), -2.0, dtype=np.float32)
res_mad = np.full(len(src), 999.0, dtype=np.float32)
t0 = time.time()
done = 0
for gi, dim in enumerate(sorted(sd, key=lambda d: -(len(sd[d]) * len(rd.get(d, []))))):
    si = sd[dim]
    rj = rd.get(dim)
    if not rj:
        continue
    X = norm(S[si])
    Y = norm(R[rj])
    C = X @ Y.T
    top = np.argmax(C, axis=1)
    rows = np.arange(len(si))
    v1 = C[rows, top]
    C[rows, top] = -2
    v2 = C.max(axis=1) if C.shape[1] > 1 else np.full(len(si), -2.0)
    gi_idx = np.array(rj)[top]
    mad = np.abs(SG[si] - RG[gi_idx]).mean(axis=1)
    res_best[si] = gi_idx
    res_corr[si] = v1
    res_corr2[si] = v2
    res_mad[si] = mad
    done += len(si)
    if (gi + 1) % 50 == 0 or len(si) > 500:
        print(f'group {gi+1}/{len(sd)} dim={dim} s={len(si)} r={len(rj)} done_src={done} elapsed={time.time()-t0:.0f}s', flush=True)

out = []
for i, s in enumerate(src):
    j = int(res_best[i])
    out.append({
        'rel': s['rel'], 'w': s['w'], 'h': s['h'],
        'res_idx': j,
        'res_id': res[j]['id'] if j >= 0 else None,
        'res_title': res[j]['title'] if j >= 0 else None,
        'corr': float(round(float(res_corr[i]), 5)),
        'corr2': float(round(float(res_corr2[i]), 5)),
        'mad': float(round(float(res_mad[i]), 2)) if j >= 0 else None,
    })
json.dump(out, open(os.path.join(OUT, 'match_best.json'), 'w', encoding='utf-8'), ensure_ascii=False)
strong = [m for m in out if m['res_idx'] >= 0 and m['mad'] is not None and m['mad'] < 2 and m['corr'] > 0.99]
print('strong matches', len(strong), '/', len(out))
for th in (0.999, 0.995, 0.99, 0.98, 0.95, 0.9):
    print('corr>', th, sum(1 for m in out if m['corr'] > th))
for th in (0, 1, 2, 4, 8, 16):
    print('mad<=', th, sum(1 for m in out if m['mad'] is not None and m['mad'] <= th))
print('no same-dim candidate', sum(1 for m in out if m['res_idx'] < 0))
