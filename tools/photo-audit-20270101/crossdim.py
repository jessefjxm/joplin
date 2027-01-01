# -*- coding: utf-8 -*-
"""Cross-dimension check: compare unmatched sources against all image resources with a similar aspect ratio."""
import os, sys, json, time, bisect
import numpy as np

OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
sys.stdout.reconfigure(encoding='utf-8')
src = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
mb = json.load(open(os.path.join(OUT, 'match_best.json'), encoding='utf-8'))
idx = json.load(open(os.path.join(OUT, 'db_index.json'), encoding='utf-8'))
res_fp = json.load(open(os.path.join(OUT, 'res_fp_list.json'), encoding='utf-8'))
res_rest = json.load(open(os.path.join(OUT, 'res_rest_list.json'), encoding='utf-8'))
S = np.load(os.path.join(OUT, 'src_rgb32.npy'))
SG = np.load(os.path.join(OUT, 'src_gray64.npy')).astype(np.int16)
R = np.concatenate([np.load(os.path.join(OUT, 'res_fp_list_rgb32.npy')) if False else np.load(os.path.join(OUT, 'res_rgb32.npy')),
                    np.load(os.path.join(OUT, 'res_rest_rgb32.npy'))])
RG = np.concatenate([np.load(os.path.join(OUT, 'res_gray64.npy')),
                     np.load(os.path.join(OUT, 'res_rest_gray64.npy'))]).astype(np.int16)
RES = res_fp + res_rest
err_fp = {e[0] for e in json.load(open(os.path.join(OUT, 'res_errors.json'), encoding='utf-8'))}
err_rest = {e[0] for e in json.load(open(os.path.join(OUT, 'res_rest_errors.json'), encoding='utf-8'))}
src_err = {e[0] for e in json.load(open(os.path.join(OUT, 'src_errors.json'), encoding='utf-8'))}
bad_res = err_fp | {len(res_fp) + i for i in err_rest}
print('res total', len(RES), 'bad', len(bad_res), flush=True)

# accepted same-dim rule
def stem(t): return os.path.splitext(t or '')[0].lower().strip()
from collections import defaultdict
by_stem = defaultdict(set)
for r in idx['resources']:
    by_stem[stem(r['title'])].add(r['id'])

accepted = set()
for i, s in enumerate(src):
    m = mb[i]
    ok = m['res_idx'] >= 0 and m['mad'] is not None and m['corr'] > 0.99 and m['mad'] < 4
    if not ok and m['res_idx'] >= 0:
        ids = by_stem.get(stem(os.path.basename(s['rel'])), set())
        if m['res_id'] in ids and m['corr'] >= 0.97:
            ok = True
    if ok:
        accepted.add(i)
todo = [i for i in range(len(src)) if i not in accepted and i not in src_err]
print('accepted', len(accepted), 'todo', len(todo), flush=True)

# normalized features
def norm_rows(X, idxs):
    X = X[idxs].astype(np.float32)
    X -= X.mean(axis=1, keepdims=True)
    n = np.linalg.norm(X, axis=1, keepdims=True)
    n[n == 0] = 1
    return X / n

# only valid resources
valid = [j for j in range(len(RES)) if j not in bad_res]
Rv = norm_rows(R, valid)
ratios = np.array([RES[j]['w'] / RES[j]['h'] for j in valid], dtype=np.float64)
order = np.argsort(ratios)
ratios_sorted = ratios[order]
Rv_sorted = Rv[order]
valid_sorted = np.array(valid)[order]
print('valid res', len(valid), flush=True)

out = {}
t0 = time.time()
for k, i in enumerate(todo):
    s = src[i]
    r = s['w'] / s['h']
    lo = bisect.bisect_left(ratios_sorted, r * 0.99)
    hi = bisect.bisect_right(ratios_sorted, r * 1.01)
    js = valid_sorted[lo:hi]
    Y = Rv_sorted[lo:hi]
    # exclude same dims already tested
    dims_mask = np.array([(RES[j]['w'], RES[j]['h']) != (s['w'], s['h']) for j in js], dtype=bool)
    Y = Y[dims_mask]
    js = js[dims_mask]
    if len(js) == 0:
        out[i] = None
        continue
    xs = S[i].astype(np.float32)
    xs -= xs.mean()
    nn = np.linalg.norm(xs)
    if nn == 0:
        out[i] = None
        continue
    xs /= nn
    corr = Y @ xs
    b = int(np.argmax(corr))
    c = float(corr[b])
    j = int(js[b])
    mad = float(np.abs(SG[i] - RG[j]).mean())
    out[i] = {'res_id': RES[j]['id'], 'res_title': RES[j]['title'],
              'res_wh': [RES[j]['w'], RES[j]['h']], 'corr': round(c, 5), 'mad': round(mad, 2)}
    if (k + 1) % 500 == 0 or k + 1 == len(todo):
        print(f'crossdim {k+1}/{len(todo)} ({time.time()-t0:.0f}s)', flush=True)

json.dump({str(k): v for k, v in out.items()}, open(os.path.join(OUT, 'crossdim_best.json'), 'w', encoding='utf-8'), ensure_ascii=False)
hi = [(k, v) for k, v in out.items() if v and v['corr'] > 0.95]
print('candidates corr>0.95:', len(hi), flush=True)
for k, v in sorted(hi, key=lambda kv: -kv[1]['corr'])[:30]:
    print(src[k]['rel'], v)
