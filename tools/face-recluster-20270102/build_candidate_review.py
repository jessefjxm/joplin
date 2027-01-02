# -*- coding: utf-8 -*-
"""Conservative candidate review builder (READ-ONLY on live People data).

No writes to people.json, plugin-data, Joplin DB, relations or images.
Outputs only under work/face-recluster-20270102/{out,review_sheets}.

Pipeline:
  1. Map every current people.json entry back to its embedding face index.
  2. Build prototypes from CURRENT manually curated people (except AM "不同人的侧脸").
  3. Score not-yet-in-people valid faces against current people; strong candidates
     (best cosine >=0.55 and margin >=0.05) for visible people are listed for review
     (never auto-added). Medium 0.50-0.55 are listed as weak/reference only.
  4. Remaining faces: DBSCAN(cosine, eps=0.45 => sim>=0.55, min_samples=3), then
     cohesion gate: mean pairwise cosine >=0.45 and centroid norm >=0.70.
     Each cluster uses at most one face per resource (highest det).
  5. Generate face crops, contact sheets and a local HTML review page.
"""
import os, sys, json, re, sqlite3, glob, time, math, csv, html
import collections
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
from sklearn.cluster import DBSCAN

BASE = r'D:\工作综合区\joplin-migration\work\face-recluster-20270102'
ROOT = r'D:\工作综合区\joplin-migration\work'
PILOT_OUT = os.path.join(ROOT, 'face-pilot', 'out')
EXT_OUT = os.path.join(ROOT, 'face-expand', 'out')
RESCAN_OUT = os.path.join(BASE, 'rescan_out')
OUT = os.path.join(BASE, 'out')
CROPS = os.path.join(OUT, 'crops')
SHEETS = os.path.join(BASE, 'review_sheets')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
DATA_DIR = os.path.join(PROFILE, 'plugin-data', 'local.joplin.people')
MIN_DET = 0.6
PROTO_THRESH = 0.55
PROTO_WEAK_THRESH = 0.50
PROTO_MARGIN = 0.05
DBSCAN_EPS = 0.45
DBSCAN_MIN_SAMPLES = 3
COHESION_MEAN = 0.45
COHESION_CENTROID = 0.70
EXCLUDE_PROTOTYPE = {'AM'}   # "不同人的侧脸" — not a person; must not be a seed
CHUNK = 512


def iou(a, b):
    ax1, ay1, ax2, ay2 = a; bx1, by1, bx2, by2 = b
    ix1 = max(ax1, bx1); iy1 = max(ay1, by1); ix2 = min(ax2, bx2); iy2 = min(ay2, by2)
    iw = max(0.0, ix2 - ix1); ih = max(0.0, iy2 - iy1); inter = iw * ih
    ua = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter
    return inter / ua if ua else 0.0


def norm_meta(m):
    w = m.get('img_w') or 1; h = m.get('img_h') or 1
    x1, y1, x2, y2 = m['bbox']
    return (x1 / w * 100.0, y1 / h * 100.0, x2 / w * 100.0, y2 / h * 100.0)


def res_path(rid):
    hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
    for h in hits:
        if not h.endswith('.crypted'):
            return h
    return hits[0] if hits else None


def parse_date(title, year):
    m = re.match(r'(\d{4})\.(\d{1,2})\.(\d{1,2})', title or '')
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return f'{y}.{mo}.{d}', y, mo, d
    try:
        y = int(year)
    except Exception:
        y = 1970
    return str(year), y, 1, 1


def utc_ms(y, m, d):
    import calendar
    return calendar.timegm((y, m, d, 0, 0, 0)) * 1000


def strip_snippet(body, rid, maxlen=96):
    pos = (body or '').find(':/' + rid)
    if pos < 0:
        pos = 0
    seg = (body or '')[max(0, pos - 500):pos + 500]
    seg = re.sub(r'!\[[^\]]*\]\([^)]*\)', ' ', seg)
    seg = re.sub(r'\[\d+/\d+\]|\([^)]*\)', ' ', seg)
    seg = re.sub(r':/[0-9a-f]{32}', ' ', seg)
    seg = re.sub(r'<[^>]+>', ' ', seg)
    seg = html.unescape(seg)
    seg = re.sub(r'https?://\S+', ' ', seg)
    seg = re.sub(r'\s+', ' ', seg).strip()
    if not seg:
        return '（这篇日记主要是照片）'
    if len(seg) > maxlen:
        seg = '…' + seg[-maxlen:] if pos > 500 else seg[:maxlen] + '…'
    return seg


def esc(s):
    return html.escape(str(s if s is not None else ''), quote=True)


def load_all():
    pm = json.load(open(os.path.join(PILOT_OUT, 'faces_meta.json'), encoding='utf-8'))
    pmeta = pm.get('meta', []); pe = np.load(os.path.join(PILOT_OUT, 'faces_emb.npy')).astype(np.float32)
    xm = json.load(open(os.path.join(EXT_OUT, 'faces_ext_meta.json'), encoding='utf-8'))
    xmeta = xm.get('meta', []); xe = np.load(os.path.join(EXT_OUT, 'faces_ext_emb.npy')).astype(np.float32)
    all_meta = list(pmeta) + list(xmeta)
    all_emb = np.vstack([pe, xe]) if len(xe) else pe.copy()
    rescan_info = {'included': False}
    state_path = os.path.join(RESCAN_OUT, 'rescan_state.json')
    if os.path.exists(state_path):
        st = json.load(open(state_path, encoding='utf-8'))
        rescan_info['state'] = st
        if st.get('complete') and st.get('total') == st.get('done'):
            rm = json.load(open(os.path.join(RESCAN_OUT, 'rescan_faces_meta.json'), encoding='utf-8')).get('meta', [])
            re_emb = np.load(os.path.join(RESCAN_OUT, 'rescan_faces_emb.npy')).astype(np.float32)
            base_n = len(all_meta)
            for m in rm:
                m = dict(m); m['rescan'] = True; m['emb_idx'] = len(all_meta); all_meta.append(m)
            if len(re_emb):
                all_emb = np.vstack([all_emb, re_emb])
            rescan_info.update({'included': True, 'faces': len(rm), 'candidate_images': st.get('total')})
    return all_meta, all_emb, rescan_info


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    t0 = time.time()
    os.makedirs(CROPS, exist_ok=True); os.makedirs(SHEETS, exist_ok=True)
    raw = json.load(open(os.path.join(DATA_DIR, 'people.json'), encoding='utf-8'))
    all_meta, all_emb, rescan_info = load_all()
    print('faces total', len(all_meta), 'emb', all_emb.shape, 'rescan', rescan_info.get('included'), rescan_info.get('faces', 0), flush=True)
    byres = collections.defaultdict(list)
    for i, m in enumerate(all_meta):
        byres[m['res_id']].append(i)

    # --- 1. map current entries to face indices ---
    used = set(); pid_faces = collections.defaultdict(set); unmatched = 0
    for e in raw['entries']:
        f = e.get('face') or {}; cand = byres.get(e['resId'], [])
        if not cand or not f:
            unmatched += 1; continue
        eb = (float(f.get('x', 0)), float(f.get('y', 0)), float(f.get('x', 0)) + float(f.get('w', 0)), float(f.get('y', 0)) + float(f.get('h', 0)))
        best = max(cand, key=lambda i: iou(eb, norm_meta(all_meta[i])))
        if iou(eb, norm_meta(all_meta[best])) < 0.2:
            unmatched += 1; continue
        pid_faces[e['person']].add(best); used.add(best)
    print('current entries', len(raw['entries']), 'mapped unique faces', len(used), 'unmatched', unmatched, flush=True)
    pid_by_id = {p['id']: p for p in raw['people']}
    existing_res = collections.defaultdict(set)
    for e in raw['entries']:
        existing_res[e['person']].add(e['resId'])

    # --- 2. current curated people as prototypes (exclude AM) ---
    protos = {}; pids = []
    for p in raw['people']:
        pid = p['id']; idxs = sorted(pid_faces.get(pid, []))
        if pid in EXCLUDE_PROTOTYPE or not idxs:
            continue
        E = all_emb[idxs]; cen = E.mean(0); cn = np.linalg.norm(cen)
        protos[pid] = {'idxs': idxs, 'E': E, 'mean': cen / (cn or 1), 'name': p.get('name', pid), 'hidden': bool(p.get('hidden')), 'n': len(idxs)}
        pids.append(pid)
    print('prototype people', len(pids), 'excluded', EXCLUDE_PROTOTYPE, flush=True)

    # --- 3. score every valid face not already in current people ---
    valid = [i for i, m in enumerate(all_meta) if float(m.get('det_score', 0)) >= MIN_DET]
    pool = [i for i in valid if i not in used]
    pool_E = all_emb[pool]
    C = np.vstack([protos[k]['mean'] for k in pids])
    cent = pool_E @ C.T
    maxmem = np.full(cent.shape, -1.0, dtype=np.float32)
    for j, k in enumerate(pids):
        E = protos[k]['E']
        for a in range(0, len(pool_E), CHUNK):
            maxmem[a:a + CHUNK, j] = np.max(pool_E[a:a + CHUNK] @ E.T, axis=1)
    score = np.maximum(cent, maxmem)
    bestj = score.argmax(1)
    best = score[np.arange(len(pool)), bestj]
    s2 = score.copy(); s2[np.arange(len(pool)), bestj] = -2
    second = s2.max(1); margin = best - second
    print('pool valid', len(pool), 'score>=0.55', int((best >= PROTO_THRESH).sum()), '>=0.50', int((best >= PROTO_WEAK_THRESH).sum()), flush=True)

    strong = collections.defaultdict(dict)   # pid -> resId -> record
    weak = collections.defaultdict(dict)
    assigned = set()   # pool positions consumed as strong visible candidate
    hidden_strong = 0; own_res_strong = 0
    for pos, idx in enumerate(pool):
        s = float(best[pos]); mg = float(margin[pos]); j = int(bestj[pos])
        if s < PROTO_WEAK_THRESH or mg < PROTO_MARGIN:
            continue
        pid = pids[j]; rid = all_meta[idx]['res_id']; p = protos[pid]
        if p['hidden']:
            if s >= PROTO_THRESH: hidden_strong += 1
            continue
        is_own = rid in existing_res[pid]
        if s >= PROTO_THRESH and not is_own:
            old = strong[pid].get(rid)
            if old is None or s > old['score']:
                strong[pid][rid] = {'faceIdx': idx, 'score': s, 'margin': mg, 'scoreCentroid': float(cent[pos, j]), 'scoreMaxMember': float(maxmem[pos, j])}
            assigned.add(pos)
        elif PROTO_WEAK_THRESH <= s < PROTO_THRESH and not is_own:
            old = weak[pid].get(rid)
            if old is None or s > old['score']:
                weak[pid][rid] = {'faceIdx': idx, 'score': s, 'margin': mg, 'scoreCentroid': float(cent[pos, j]), 'scoreMaxMember': float(maxmem[pos, j])}
            if is_own: own_res_strong += 1
        elif s >= PROTO_THRESH and is_own:
            own_res_strong += 1
    # remove weak entries already strong for same person/resId
    for pid in list(weak):
        for rid in list(weak[pid]):
            if rid in strong.get(pid, {}): del weak[pid][rid]
        if not weak[pid]: del weak[pid]
    print('strong candidates', sum(len(v) for v in strong.values()), 'weak', sum(len(v) for v in weak.values()), 'assigned', len(assigned), 'own-res matched', own_res_strong, 'hidden matched', hidden_strong, flush=True)

    # --- 4. DBSCAN + cohesion gate on remaining pool ---
    rem_idx = [idx for pos, idx in enumerate(pool) if pos not in assigned]
    E = all_emb[rem_idx]
    lab = DBSCAN(eps=DBSCAN_EPS, min_samples=DBSCAN_MIN_SAMPLES, metric='cosine').fit_predict(E)
    groups = collections.defaultdict(list)
    for pos, l in enumerate(lab):
        if l >= 0:
            groups[int(l)].append(pos)
    clusters = []
    for l, positions in groups.items():
        # keep one face per resource (highest det_score); same-photo multiple faces go to the same cluster -> warning
        byrid = {}
        for pos in positions:
            idx = rem_idx[pos]; rid = all_meta[idx]['res_id']; det = float(all_meta[idx]['det_score'])
            if rid not in byrid or det > float(all_meta[byrid[rid]]['det_score']):
                byrid[rid] = idx
        members = sorted(byrid.values(), key=lambda idx: -float(all_meta[idx]['det_score']))
        if len(members) < 3:
            continue
        G = all_emb[members]; S = G @ G.T; iu = np.triu_indices(len(members), 1); sims = S[iu]
        mean_s = float(sims.mean()); med_s = float(np.median(sims)); min_s = float(sims.min())
        cen = G.mean(0); cn = float(np.linalg.norm(cen)); cen_norm = cen / (cn or 1)
        mean_cen = float((G @ cen_norm).mean())
        # A cluster containing two different detected faces from the same photo is
        # suspicious (could be different people in a group photo) -> manual review.
        ready = mean_s >= COHESION_MEAN and cn >= COHESION_CENTROID and len(positions) == len(members)
        clusters.append({'members': members, 'raw_count': len(positions), 'sims': (mean_s, med_s, min_s, cn, mean_cen), 'ready': ready})
    clusters.sort(key=lambda c: (-len(c['members']), -c['sims'][0], -c['sims'][3]))
    for ci, c in enumerate(clusters, 1):
        c['cid'] = 'C%03d' % ci

    # --- 5. metadata/crop records ---
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    cur = con.cursor()
    note_cache = {}
    def note_row(nid):
        if nid not in note_cache:
            r = cur.execute('select title, body from notes where id=?', (nid,)).fetchone()
            note_cache[nid] = r if r else (None, '')
        return note_cache[nid]
    def face_record(idx, crop_rel):
        m = all_meta[idx]; nid = m.get('note_id', '')
        ntitle, body = note_row(nid)
        title = ntitle or m.get('note_title') or m.get('res_title') or ''
        date, y, mo, d = parse_date(title, m.get('year', ''))
        x1, y1, x2, y2 = [float(x) for x in m['bbox']]
        w = float(m.get('img_w') or 1); h = float(m.get('img_h') or 1)
        return {
            'resId': m['res_id'], 'noteId': nid, 'noteTitle': title, 'date': date, 'year': str(y),
            'timestamp': utc_ms(y, mo, d), 'excerpt': strip_snippet(body or '', m['res_id']),
            'detScore': round(float(m.get('det_score', 0)), 4),
            'bbox': [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)],
            'imgW': int(w), 'imgH': int(h),
            'face': {'x': round(x1 / w * 100, 2), 'y': round(y1 / h * 100, 2),
                     'w': round((x2 - x1) / w * 100, 2), 'h': round((y2 - y1) / h * 100, 2)},
            'rescan': bool(m.get('rescan')), 'crop': crop_rel,
        }
    existing_out = {}
    for pid in pids:
        p = protos[pid]
        if pid not in strong: continue
        items = []
        for rid, c in sorted(strong[pid].items(), key=lambda kv: -kv[1]['score']):
            rel = 'out/crops/ex_%s_%s.jpg' % (pid, rid)
            rec = face_record(c['faceIdx'], rel)
            rec.update({'score': round(c['score'], 4), 'margin': round(c['margin'], 4),
                        'scoreCentroid': round(c['scoreCentroid'], 4), 'scoreMaxMember': round(c['scoreMaxMember'], 4)})
            items.append((c['faceIdx'], rec))
        existing_out[pid] = {'id': pid, 'name': p['name'], 'hidden': p['hidden'], 'prototypeCount': p['n'], 'candidates': items}
    weak_out = {}
    for pid in pids:
        p = protos[pid]
        if pid not in weak: continue
        items = []
        for rid, c in sorted(weak[pid].items(), key=lambda kv: -kv[1]['score']):
            rel = 'out/crops/wk_%s_%s.jpg' % (pid, rid)
            rec = face_record(c['faceIdx'], rel)
            rec.update({'score': round(c['score'], 4), 'margin': round(c['margin'], 4),
                        'scoreCentroid': round(c['scoreCentroid'], 4), 'scoreMaxMember': round(c['scoreMaxMember'], 4)})
            items.append((c['faceIdx'], rec))
        weak_out[pid] = {'id': pid, 'name': p['name'], 'hidden': p['hidden'], 'candidates': items}

    new_out = []
    for c in clusters:
        recs = []
        for idx in c['members']:
            m = all_meta[idx]; rel = 'out/crops/nc_%s_%s.jpg' % (c['cid'], m['res_id'])
            recs.append((idx, face_record(idx, rel)))
        new_out.append({'cid': c['cid'], 'count': len(c['members']), 'rawMembers': c['raw_count'],
                        'meanPairSim': round(c['sims'][0], 4), 'medianPairSim': round(c['sims'][1], 4),
                        'minPairSim': round(c['sims'][2], 4), 'centroidNorm': round(c['sims'][3], 4),
                        'meanCentroidSim': round(c['sims'][4], 4), 'status': 'ready' if c['ready'] else 'review',
                        'warnings': (['同一照片检测到多张脸，已取分数最高一张'] if c['raw_count'] != len(c['members']) else []),
                        'candidates': recs})

    # --- 6. crops (make only for published candidate faces) ---
    requests = collections.defaultdict(list)
    for pid, grp in existing_out.items():
        for idx, rec in grp['candidates']: requests[rec['resId']].append((idx, os.path.join(BASE, rec['crop'])))
    for pid, grp in weak_out.items():
        for idx, rec in grp['candidates']: requests[rec['resId']].append((idx, os.path.join(BASE, rec['crop'])))
    for grp in new_out:
        for idx, rec in grp['candidates']: requests[rec['resId']].append((idx, os.path.join(BASE, rec['crop'])))
    print('crop requests', sum(len(v) for v in requests.values()), 'photos', len(requests), flush=True)
    for k, (rid, reqs) in enumerate(requests.items()):
        p = res_path(rid)
        if not p: continue
        img = cv2.imread(p, cv2.IMREAD_COLOR)
        if img is None: continue
        h, w = img.shape[:2]
        for idx, dst in reqs:
            m = all_meta[idx]; x1, y1, x2, y2 = [float(x) for x in m['bbox']]
            cx = (x1 + x2) / 2; cy = (y1 + y2) / 2; side = max(x2 - x1, y2 - y1) * 1.5
            sx = max(0, int(cx - side / 2)); sy = max(0, int(cy - side / 2)); ex = min(w, int(cx + side / 2)); ey = min(h, int(cy + side / 2))
            if ex <= sx or ey <= sy: continue
            crop = img[sy:ey, sx:ex]; ch, cw = crop.shape[:2]; sc = min(128 / cw, 128 / ch)
            nw, nh = max(1, int(cw * sc)), max(1, int(ch * sc)); rs = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
            canvas = np.full((128, 128, 3), 20, dtype=np.uint8); oy = (128 - nh) // 2; ox = (128 - nw) // 2; canvas[oy:oy + nh, ox:ox + nw] = rs
            cv2.imencode('.jpg', canvas, [int(cv2.IMWRITE_JPEG_QUALITY), 84])[1].tofile(dst)
        if (k + 1) % 100 == 0:
            print('crops', k + 1, '/', len(requests), flush=True)

    # --- 7. JSON report + summary CSV ---
    noise_local = int((lab < 0).sum())
    cluster_face_count = sum(g['count'] for g in new_out)
    report = {
        'generatedAt': time.strftime('%Y-%m-%d %H:%M:%S'),
        'liveDataUntouched': True,
        'thresholds': {'minDet': MIN_DET, 'protoThresh': PROTO_THRESH, 'protoWeakThresh': PROTO_WEAK_THRESH, 'protoMargin': PROTO_MARGIN,
                       'dbscanEps': DBSCAN_EPS, 'dbscanMinSamples': DBSCAN_MIN_SAMPLES, 'cohesionMean': COHESION_MEAN, 'cohesionCentroid': COHESION_CENTROID},
        'excludedPrototype': sorted(EXCLUDE_PROTOTYPE),
        'summary': {
            'currentPeople': len(raw['people']), 'currentEntries': len(raw['entries']), 'currentRelations': len(raw.get('relations', [])),
            'facesTotal': len(all_meta), 'validFaces': len(valid), 'missingPool': len(pool),
            'rescanIncluded': rescan_info.get('included', False), 'rescanFaces': rescan_info.get('faces', 0),
            'existingStrongCandidates': sum(len(v['candidates']) for v in existing_out.values()),
            'existingWeakCandidates': sum(len(v['candidates']) for v in weak_out.values()),
            'existingPeopleWithCandidates': len(existing_out),
            'newClusters': len(new_out), 'newClustersReady': sum(1 for g in new_out if g['status'] == 'ready'),
            'newClustersReview': sum(1 for g in new_out if g['status'] == 'review'),
            'newClusterFaces': cluster_face_count, 'noiseAfterRemaining': noise_local,
            'remainingAfterExisting': len(rem_idx),
            'rescanFacesBelowDet': sum(1 for m in all_meta if m.get('rescan') and float(m.get('det_score', 0)) < MIN_DET),
        },
        'existingCandidates': existing_out,
        'existingWeakCandidates': weak_out,
        'newCandidateClusters': new_out,
    }
    json.dump(report, open(os.path.join(OUT, 'candidate_report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with open(os.path.join(OUT, 'new_clusters_summary.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f); w.writerow(['cid', 'photos', 'meanPairSim', 'medianPairSim', 'minPairSim', 'centroidNorm', 'status', 'years', 'sample_titles'])
        for g in new_out:
            years = sorted({rec['year'] for _, rec in g['candidates']})
            titles = ' | '.join(list(dict.fromkeys(rec['noteTitle'] for _, rec in g['candidates']))[:3])
            w.writerow([g['cid'], g['count'], g['meanPairSim'], g['medianPairSim'], g['minPairSim'], g['centroidNorm'], g['status'], '/'.join(years), titles])
    with open(os.path.join(OUT, 'existing_candidates_summary.csv'), 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f); w.writerow(['person', 'name', 'photos', 'titles'])
        for pid, g in sorted(existing_out.items()):
            w.writerow([pid, g['name'], len(g['candidates']), ' | '.join(rec['noteTitle'] for _, rec in g['candidates'][:5])])

    # --- 8. contact sheets with PIL (Chinese labels) ---
    font_path = r'C:\Windows\Fonts\msyh.ttc'
    def font(sz):
        try: return ImageFont.truetype(font_path, sz)
        except Exception: return ImageFont.load_default()
    def sheet_existing():
        rows = []
        for pid, g in sorted(existing_out.items()):
            cands = g['candidates'][:8]
            rows.append((pid, g['name'], len(g['candidates']), cands))
        if not rows: return
        cell = 120; labelw = 190; cols = 8; pad = 8
        W = labelw + cols * cell + pad * 2; H = len(rows) * (cell + 26) + 46
        im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
        d.text((10, 10), '候选补充到已有人物（高置信，仅审阅，未写入）', fill=(20, 30, 50), font=font(18))
        y = 44
        for pid, name, n, cands in rows:
            d.text((10, y + 40), f'{pid} {name}', fill=(20, 30, 50), font=font(15))
            d.text((10, y + 62), f'{n} 张候选', fill=(100, 110, 130), font=font(12))
            for k, (idx, rec) in enumerate(cands):
                p = os.path.join(BASE, rec['crop'])
                if os.path.exists(p):
                    try:
                        thumb = Image.open(p).convert('RGB').resize((cell - 6, cell - 6))
                        im.paste(thumb, (labelw + k * cell + 3, y + 3))
                    except Exception: pass
                d.text((labelw + k * cell + 4, y + cell), rec['date'], fill=(80, 90, 110), font=font(11))
            y += cell + 26
        im.save(os.path.join(SHEETS, 'existing_candidates.jpg'), quality=88)
    def sheet_new_top(nclusters=48, per_page=12, cols=3):
        groups = new_out[:nclusters]
        if not groups: return
        cell = 86; face_cols = 5; colw = face_cols * (cell + 4) + 12; row_h = 150
        per_page = 12; rows = per_page // cols
        for pi in range(0, len(groups), per_page):
            chunk = groups[pi:pi + per_page]
            rn = math.ceil(len(chunk) / cols)
            W = cols * colw + 20; H = rn * row_h + 44
            im = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(im)
            d.text((10, 10), f'新人物候选簇（审阅版，未写入）第 {pi//per_page+1} 页 · {groups[0]["cid"]}–{groups[-1]["cid"]}', fill=(20, 30, 50), font=font(16))
            for k, g in enumerate(chunk):
                cx = 10 + (k % cols) * colw; cy = 40 + (k // cols) * row_h
                d.rectangle([cx, cy, cx + colw - 8, cy + row_h - 8], outline=(225, 230, 240), width=1)
                d.text((cx + 6, cy + 4), f'{g["cid"]}  {g["count"]}张  sim {g["meanPairSim"]:.2f}  cen {g["centroidNorm"]:.2f}  {g["status"]}', fill=(20, 30, 50), font=font(13))
                for j, (idx, rec) in enumerate(g['candidates'][:face_cols]):
                    p = os.path.join(BASE, rec['crop'])
                    if os.path.exists(p):
                        try:
                            thumb = Image.open(p).convert('RGB').resize((cell, cell))
                            im.paste(thumb, (cx + 4 + j * (cell + 4), cy + 28))
                        except Exception: pass
                if len(g['candidates']) > face_cols:
                    d.text((cx + 6, cy + 28 + cell + 2), f'+{len(g["candidates"])-face_cols} 张', fill=(90, 100, 120), font=font(11))
            im.save(os.path.join(SHEETS, 'new_clusters_top_%02d.jpg' % (pi // per_page + 1)), quality=88)

    # --- 9. local HTML review page ---
    counts = report['summary']
    parts = []
    parts.append('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>人物候选审阅（未写入）</title>')
    parts.append('''<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f9;color:#1c2430;font:14px/1.55 "Microsoft YaHei","Segoe UI",sans-serif}
header{position:sticky;top:0;z-index:10;background:#16223a;color:#fff;padding:14px 22px;box-shadow:0 3px 14px rgba(0,0,0,.2)}
header h1{margin:0 0 4px;font-size:19px}header p{margin:2px 0;color:#c7d2e5;font-size:12px}
.wrap{max-width:1680px;margin:0 auto;padding:18px 22px 80px}
.note{background:#fff7e6;border:1px solid #f5cf87;border-radius:10px;padding:10px 14px;margin-bottom:16px;font-size:13px}
h2{margin:24px 10px 10px;font-size:17px}h3{margin:10px 10px 6px;font-size:14px;color:#475467}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px;margin:0 6px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:9px 10px;box-shadow:0 2px 6px rgba(15,23,42,.04)}
.card.review{border-color:#f59e0b;background:#fffbeb}
.ch{display:flex;justify-content:space-between;gap:8px;align-items:baseline;margin-bottom:5px;font-weight:600;font-size:13px}
.ch small{font-weight:400;color:#667085;font-size:11px;white-space:nowrap}
.faces{display:flex;flex-wrap:wrap;gap:5px}
figure{margin:0;width:78px}figure img{width:78px;height:78px;object-fit:cover;border-radius:8px;background:#e5e7eb;display:block}
figcaption{font-size:10px;color:#667085;line-height:1.25;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.badge{display:inline-block;background:#e8f0ff;color:#1d4ed8;border-radius:999px;padding:0 7px;font-size:10.5px;font-weight:500}
.badge.g{background:#e7f7ee;color:#15803d}.badge.r{background:#fef3c7;color:#b45309}
.person{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:9px 10px;margin:0 6px 12px}
.person h4{margin:0 0 6px;font-size:13.5px}.person .hint{font-size:11px;color:#667085;font-weight:400}
.filters{display:flex;gap:6px;flex-wrap:wrap;margin:8px 6px 12px}.filters button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:4px 12px;font-size:12px;cursor:pointer}.filters button.on{background:#2563eb;color:#fff;border-color:#2563eb}
details{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:8px 12px;margin:8px 6px}summary{cursor:pointer;font-weight:600;font-size:13px}
.tip{color:#667085;font-size:12px;margin:4px 8px 8px}
</style></head><body>''')
    parts.append('<header><h1>人物候选审阅（只读，未写入相册）</h1><p>基于当前手工整理的人物作为种子 + 保守 DBSCAN；不会改 people.json、关系、名字或图片。</p></header><div class="wrap">')
    parts.append('<div class="note"><b>怎么确认：</b>看中哪些「已有人的候选照片」或「新人物候选簇 Cxxx」，把人物编号 / Cxxx 编号告诉我即可；目前只是审阅版。' + (' 本次已并入 960px 补扫的候选脸。' if counts['rescanIncluded'] else ' 本次暂未并入 960px 补扫（后台仍在跑或未完成）。') + '</div>')
    parts.append('<div class="note"><b>摘要：</b>现有 %d 人 / %d 条（保持不动）；本次检查 %d 张未入人物的有效脸。高置信补充到已有人物：<b>%d 张</b>（%d 人）；中置信参考：%d 张；新人物候选簇：<b>%d 个 / %d 张脸</b>（内聚度达标 %d 个）；剩余噪声 %d 张不强行成簇。补扫脸：%d 张。</div>' % (
        counts['currentPeople'], counts['currentEntries'], counts['missingPool'], counts['existingStrongCandidates'], counts['existingPeopleWithCandidates'],
        counts['existingWeakCandidates'], counts['newClusters'], counts['newClusterFaces'], counts['newClustersReady'], counts['noiseAfterRemaining'], counts['rescanFaces']))
    parts.append('<h2>一、补充到当前人物（高置信，%d 张）</h2>' % counts['existingStrongCandidates'])
    parts.append('<div class="tip">判定：最佳相似度 ≥ %.2f，且领先第二名 ≥ %.2f；同一照片若已是该人物的条目则跳过。' % (PROTO_THRESH, PROTO_MARGIN))
    for pid, g in sorted(existing_out.items()):
        parts.append('<div class="person"><h4>%s %s <span class="hint">%d 张候选 · 原型 %d 张</span></h4><div class="faces">' % (esc(pid), esc(g['name']), len(g['candidates']), g['prototypeCount']))
        for idx, rec in g['candidates']:
            parts.append('<figure title="%s｜相似度 %.3f｜%s"><img loading="lazy" src="%s"><figcaption>%s<br>%.3f</figcaption></figure>' % (esc(rec['noteTitle']), rec['score'], esc(rec['date']), esc(rec['crop']), esc(rec['date']), rec['score']))
        parts.append('</div></div>')
    if weak_out:
        parts.append('<details><summary>中置信参考（%.2f–%.2f，%d 张，先看上面高置信即可）</summary><div class="faces" style="margin-top:8px">' % (PROTO_WEAK_THRESH, PROTO_THRESH, counts['existingWeakCandidates']))
        for pid, g in sorted(weak_out.items()):
            parts.append('<div style="width:100%%;font-weight:600;font-size:12px;margin-top:6px">%s %s</div>' % (esc(pid), esc(g['name'])))
            for idx, rec in g['candidates']:
                parts.append('<figure title="%s｜相似度 %.3f"><img loading="lazy" src="%s"><figcaption>%s<br>%.3f</figcaption></figure>' % (esc(rec['noteTitle']), rec['score'], esc(rec['crop']), esc(rec['date']), rec['score']))
        parts.append('</div></details>')
    parts.append('<h2>二、新人物候选簇（%d 个 / %d 张脸）</h2>' % (counts['newClusters'], counts['newClusterFaces']))
    parts.append('<div class="tip">DBSCAN: cosine sim ≥ %.2f 且至少 3 张；内聚度门槛：平均两两相似度 ≥ %.2f、质心范数 ≥ %.2f。每簇每张照片只用一张脸。C 编号可用于确认。</div>' % (1 - DBSCAN_EPS, COHESION_MEAN, COHESION_CENTROID))
    parts.append('<div class="filters"><button class="on" data-min="0">全部 %d</button><button data-min="10">≥10 张</button><button data-min="8" data-max="9">8–9 张</button><button data-min="6" data-max="7">6–7 张</button><button data-min="4" data-max="5">4–5 张</button><button data-min="3" data-max="3">3 张</button></div>' % len(new_out))
    parts.append('<div class="cards" id="clusterCards">')
    for g in new_out:
        years = sorted({rec['year'] for _, rec in g['candidates']})
        cls = 'card' + (' review' if g['status'] != 'ready' else '')
        parts.append('<div class="%s" data-size="%d"><div class="ch"><span>%s <span class="badge">%d 张</span> %s</span><small>sim %.2f · 质心 %.2f · %s–%s</small></div><div class="faces">' % (
            cls, g['count'], g['cid'], g['count'], ('<span class="badge g">内聚达标</span>' if g['status'] == 'ready' else '<span class="badge r">需复核</span>'), g['meanPairSim'], g['centroidNorm'], years[0], years[-1]))
        for idx, rec in g['candidates']:
            parts.append('<figure title="%s｜%s｜det %.2f%s"><img loading="lazy" src="%s"><figcaption>%s<br>%.2f</figcaption></figure>' % (esc(rec['noteTitle']), esc(rec['date']), rec['detScore'], ('｜补扫' if rec['rescan'] else ''), esc(rec['crop']), esc(rec['date']), rec['detScore']))
        parts.append('</div></div>')
    parts.append('</div></div><script>document.querySelectorAll(".filters button").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".filters button").forEach(x=>x.classList.remove("on"));b.classList.add("on");const mn=+b.dataset.min||0,mx=+b.dataset.max||1e9;document.querySelectorAll("#clusterCards .card").forEach(c=>{const n=+c.dataset.size;c.style.display=(n>=mn&&n<=mx)?"":"none"});}));</script></body></html>')
    open(os.path.join(BASE, 'candidate_review.html'), 'w', encoding='utf-8').write('\n'.join(parts))

    sheet_existing()
    sheet_new_top(48)
    print('SUMMARY', json.dumps(counts, ensure_ascii=False), flush=True)
    print('wrote', os.path.join(OUT, 'candidate_report.json'), 'html', os.path.join(BASE, 'candidate_review.html'), 'elapsed', round(time.time() - t0, 1), flush=True)


if __name__ == '__main__':
    main()
