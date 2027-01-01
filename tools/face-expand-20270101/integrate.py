# -*- coding: utf-8 -*-
"""Integrate extended face-scan results into the live People plugin data.

Reads:
  work/face-pilot/out/{faces_meta.json,faces_emb.npy,clusters.json,montage_notes.json}
  work/face-expand/out/{items_ext.json,faces_ext_meta.json,faces_ext_emb.npy,scan_state.json}
  JoplinProfile/plugin-data/local.joplin.people/people.json (current user data, names etc)

Algorithm:
  * build face prototypes for existing people A..H from pilot cluster members (C also
    takes the merged-away G cluster);
  * for every qualifying face (det >= 0.6) not yet in an existing person's photos,
    match to existing people by cosine similarity (centroid + max member) >= threshold;
    one entry per photo (best face), never duplicates an existing resId for that person;
  * cluster all remaining faces (including unused pilot clusters 8-22) greedily at
    cosine >= 0.5, at most one face of a photo per cluster; keep clusters with at least
    --min-photos unique photos, take the top --max-new clusters by photo count;
  * append new entries to people and create new generic people I, J, ...;
  * write thumbnails/crops/covers for the new entries only.

Usage:
  JianxiaAI python integrate.py --dry-run
  JianxiaAI python integrate.py --apply [--min-photos 3 --max-new 36]
"""
import os, sys, json, re, sqlite3, glob, time, argparse, shutil, html
import numpy as np
import cv2

ROOT = r'D:\工作综合区\joplin-migration\work'
PILOT_OUT = os.path.join(ROOT, 'face-pilot', 'out')
EXT_OUT = os.path.join(ROOT, 'face-expand', 'out')
DATA_DIR = r'D:\Program\Joplin\JoplinProfile\plugin-data\local.joplin.people'
PROFILE = r'D:\Program\Joplin\JoplinProfile'
THUMB = 300
FACE = 96
COVER = 128
MIN_DET = 0.6
CLUSTER_THRESH = 0.5


def strip_snippet(body, rid, maxlen=96):
    pos = body.find(':/' + rid)
    if pos < 0:
        pos = 0
    seg = body[max(0, pos - 500):pos + 500]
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


def res_path(rid):
    hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
    for h in hits:
        if not h.endswith('.crypted'):
            return h
    return hits[0] if hits else None


def read_img(p):
    return cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)


def save_jpg(path, img, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ok, buf = cv2.imencode('.jpg', img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
    if ok:
        buf.tofile(path)


def make_thumb(rid):
    dst = os.path.join(DATA_DIR, 'thumbs', rid + '.jpg')
    if os.path.exists(dst):
        return
    p = res_path(rid)
    img = read_img(p) if p else None
    if img is None:
        return
    h, w = img.shape[:2]
    sc = min(1.0, THUMB / max(w, h))
    if sc < 1.0:
        img = cv2.resize(img, (max(1, int(w * sc)), max(1, int(h * sc))), interpolation=cv2.INTER_AREA)
    save_jpg(dst, img, 70)


def make_crop(path, rid, bbox, size, margin):
    if os.path.exists(path):
        return True
    p = res_path(rid)
    img = read_img(p) if p else None
    if img is None:
        return False
    h, w = img.shape[:2]
    x1, y1, x2, y2 = [float(x) for x in bbox]
    cx = (x1 + x2) / 2.0; cy = (y1 + y2) / 2.0
    side = max(x2 - x1, y2 - y1) * (1 + 2 * margin)
    sx = max(0, int(cx - side / 2)); sy = max(0, int(cy - side / 2))
    ex = min(w, int(cx + side / 2)); ey = min(h, int(cy + side / 2))
    if ex <= sx or ey <= sy:
        return False
    crop = img[sy:ey, sx:ex]
    ch, cw = crop.shape[:2]
    sc = min(size / cw, size / ch)
    nw, nh = max(1, int(cw * sc)), max(1, int(ch * sc))
    rs = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.full((size, size, 3), 20, dtype=np.uint8)
    oy = (size - nh) // 2; ox = (size - nw) // 2
    canvas[oy:oy + nh, ox:ox + nw] = rs
    save_jpg(path, canvas, 80)
    return True


def letter_id(n):
    # 0 -> A, 25 -> Z, 26 -> AA ...
    s = ''
    n += 1
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--min-photos', type=int, default=3)
    ap.add_argument('--max-new', type=int, default=36)
    ap.add_argument('--threshold', type=float, default=CLUSTER_THRESH)
    ap.add_argument('--ext-only', action='store_true', help='debug on a partial scan')
    ap.add_argument('--data-dir', default=None, help='override plugin-data/local.joplin.people (for scratch tests)')
    args = ap.parse_args()
    global DATA_DIR
    if args.data_dir:
        DATA_DIR = args.data_dir

    mon = json.load(open(os.path.join(PILOT_OUT, 'montage_notes.json'), encoding='utf-8'))
    cl = json.load(open(os.path.join(PILOT_OUT, 'clusters.json'), encoding='utf-8'))
    pm = json.load(open(os.path.join(PILOT_OUT, 'faces_meta.json'), encoding='utf-8'))['meta']
    pe = np.load(os.path.join(PILOT_OUT, 'faces_emb.npy')).astype(np.float32)
    lut = {}
    for i, m in enumerate(pm):
        lut[(m['res_id'], tuple(round(float(x), 3) for x in m['bbox']))] = i
    protos = {}
    for letter, info in mon.items():
        idxs = []
        for mm in next(c for c in cl if c['cluster'] == info['cluster'])['members']:
            k = (mm['res_id'], tuple(round(float(x), 3) for x in mm['bbox']))
            if k in lut:
                idxs.append(lut[k])
        protos[letter] = idxs
    if 'G' in protos:
        protos['C'] = protos.get('C', []) + protos['G']
        del protos['G']

    raw = json.load(open(os.path.join(DATA_DIR, 'people.json'), encoding='utf-8'))
    existing_ids = [p['id'] for p in raw['people']]
    proto_ids = [k for k in existing_ids if protos.get(k)]
    means = {}
    for k in proto_ids:
        v = pe[protos[k]].mean(0)
        means[k] = v / (np.linalg.norm(v) or 1)
    print('existing', existing_ids, 'prototype faces', {k: len(protos[k]) for k in proto_ids}, flush=True)

    ext_meta = json.load(open(os.path.join(EXT_OUT, 'faces_ext_meta.json'), encoding='utf-8'))['meta']
    ext_emb = np.load(os.path.join(EXT_OUT, 'faces_ext_emb.npy')).astype(np.float32)
    print('ext faces', len(ext_meta), flush=True)
    # existing-cluster pilot faces are already in people; leftovers are candidates too
    existing_face_idx = set()
    for k in proto_ids:
        # all faces of all pilot clusters mapped to an existing person (C includes G)
        for c_letter, info in mon.items():
            if c_letter == 'G':
                target = 'C'
            else:
                target = c_letter
            if target == k:
                for mm in next(c for c in cl if c['cluster'] == info['cluster'])['members']:
                    kk = (mm['res_id'], tuple(round(float(x), 3) for x in mm['bbox']))
                    if kk in lut:
                        existing_face_idx.add(lut[kk])

    all_meta = list(pm) + list(ext_meta)
    all_emb = np.vstack([pe, ext_emb]) if len(ext_emb) else pe.copy()
    valid_all = [i for i, m in enumerate(all_meta) if float(m['det_score']) >= MIN_DET]
    # assign to existing people
    existing_assign = {k: [] for k in proto_ids}   # k -> list (score, face_idx)
    leftover = []
    for i in valid_all:
        if i < len(pm) and i in existing_face_idx:
            continue
        e = all_emb[i]
        best_k = None; best_s = -1
        for k in proto_ids:
            csim = float(e @ means[k])
            msim = float(np.max(pe[protos[k]] @ e))
            s = max(csim, msim)
            if s > best_s:
                best_s = s; best_k = k
        if best_k is not None and best_s >= args.threshold:
            existing_assign[best_k].append((best_s, i))
        else:
            leftover.append(i)
    print('matched faces to existing:', {k: len(v) for k, v in existing_assign.items() if v}, 'leftover', len(leftover), flush=True)

    # cluster leftovers (includes unused pilot clusters + ext unassigned)
    leftover.sort(key=lambda i: -float(all_meta[i]['det_score']))
    clusters = []
    for i in leftover:
        e = all_emb[i]; best = None; best_s = CLUSTER_THRESH
        for c in clusters:
            if all_meta[i]['res_id'] in c['photos']:
                continue
            s = float(e @ c['centroid'])
            if s > best_s:
                best_s = s; best = c
        if best is None:
            clusters.append({'members': [i], 'centroid': e.copy(), 'photos': {all_meta[i]['res_id']}, 'sum': e.copy(), 'n': 1})
        else:
            best['members'].append(i); best['photos'].add(all_meta[i]['res_id']); best['sum'] += e; best['n'] += 1
            v = best['sum']; best['centroid'] = v / (np.linalg.norm(v) or 1)
    clusters = [c for c in clusters if len(c['photos']) >= args.min_photos]
    clusters.sort(key=lambda c: (-len(c['photos']), -len(c['members'])))
    clusters = clusters[:args.max_new]
    print('new clusters:', len(clusters), 'photos min/median/max', (min(len(c['photos']) for c in clusters) if clusters else 0), (sorted(len(c['photos']) for c in clusters)[len(clusters)//2] if clusters else 0), (max(len(c['photos']) for c in clusters) if clusters else 0), flush=True)
    print('cluster sizes:', [(len(c['photos']), len(c['members'])) for c in clusters][:40], flush=True)

    # DB lookups
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    cur = con.cursor()
    notes_cache = {}
    def note_row(nid):
        if nid not in notes_cache:
            r = cur.execute('select title,body from notes where id=?', (nid,)).fetchone()
            notes_cache[nid] = r if r else (None, '')
        return notes_cache[nid]

    def face_meta(i):
        return all_meta[i]

    def build_entry(pid, face_idx, index_hint=0):
        m = all_meta[face_idx]; rid = m['res_id']
        title, body = note_row(m['note_id'])
        if not title:
            title = m.get('note_title') or ''
        date, y, mo, d = parse_date(title, m.get('year'))
        x1, y1, x2, y2 = [float(x) for x in m['bbox']]
        w = float(m.get('img_w') or 1); h = float(m.get('img_h') or 1)
        crop = 'faces/' + pid + '_' + rid + '.jpg'
        return {
            'person': pid, 'index': index_hint, 'date': date, 'year': str(y),
            'timestamp': utc_ms(y, mo, d),
            'noteId': m['note_id'], 'noteTitle': title,
            'excerpt': strip_snippet(body or '', rid), 'resId': rid,
            'imgW': int(w), 'imgH': int(h),
            'face': {'x': round(x1 / w * 100, 2), 'y': round(y1 / h * 100, 2),
                     'w': round((x2 - x1) / w * 100, 2), 'h': round((y2 - y1) / h * 100, 2)},
            'thumb': 'thumbs/' + rid + '.jpg', 'crop': crop,
            '_face_idx': face_idx,
        }

    # existing people additions: one best face per resource, skip resources already in the person's entries
    raw_by_person = {}
    for e in raw.get('entries', []):
        raw_by_person.setdefault(e['person'], []).append(e)
    additions = {}
    for k in proto_ids:
        have = {e['resId'] for e in raw_by_person.get(k, [])}
        best_by_res = {}
        for s, i in existing_assign[k]:
            rid = all_meta[i]['res_id']
            if rid in have:
                continue
            if rid not in best_by_res or s > best_by_res[rid][0]:
                best_by_res[rid] = (s, i)
        additions[k] = [build_entry(k, i) for s, i in best_by_res.values()]
        print('add to', k, len(additions[k]), 'new photos', flush=True)

    # new people ids
    used = set(existing_ids)
    for p in raw['people']:
        for mm in p.get('mergedFrom', []) or []:
            if mm.get('id'):
                used.add(mm['id'])
    new_ids = []
    n = 0
    while len(new_ids) < len(clusters):
        cand = letter_id(n); n += 1
        if cand not in used:
            new_ids.append(cand); used.add(cand)
    new_people = []
    new_cluster_entries = {}
    added_clusters = []
    for cid, c in zip(new_ids, clusters):
        ents = []
        seen = set()
        for i in c['members']:
            m = all_meta[i]; rid = m['res_id']
            if rid in seen:
                continue
            seen.add(rid)
            ents.append(build_entry(cid, i))
        ents.sort(key=lambda e: (e['timestamp'], e['index']))
        for j, e in enumerate(ents, 1):
            e['index'] = j
        new_cluster_entries[cid] = ents
        years = sorted({e['year'] for e in ents})
        added_clusters.append({'id': cid, 'photos': len(ents), 'years': years,
                               'resIds': [e['resId'] for e in ents]})
        new_people.append({'id': cid, 'name': '人物 ' + cid, 'pending': True, 'description': '',
                           'folder': '', 'hidden': False,
                           'count': len(ents), 'diaryCount': len({e['noteId'] for e in ents}),
                           'years': years, 'cover': 'covers/' + cid + '.jpg',
                           'autoCluster': True})

    # merge into raw (deep copy by JSON)
    out = json.loads(json.dumps(raw, ensure_ascii=False))
    if new_people:
        # keep auto clusters separated from family/ungrouped in the sidebar
        auto_name = '新扫脸'
        auto_folder = next((f for f in (out.get('folders') or []) if f.get('name') == auto_name), None)
        if auto_folder is None:
            auto_folder = {'id': 'auto-newfaces', 'name': auto_name,
                           'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
            out.setdefault('folders', []).append(auto_folder)
        for np_ in new_people:
            np_['folder'] = auto_folder['id']
    by_id = {p['id']: p for p in out['people']}
    # existing people
    for pid in existing_ids:
        ents = list(raw_by_person.get(pid, [])) + additions.get(pid, [])
        if not ents:
            continue
        for e in ents:
            if 'timestamp' not in e:
                dt, y, mo, d = parse_date(e.get('date', ''), e.get('year'))
                e['timestamp'] = utc_ms(y, mo, d)
        ents.sort(key=lambda e: (int(e.get('timestamp', 0)), int(e.get('index', 0))))
        for j, e in enumerate(ents, 1):
            e['index'] = j
        p = by_id[pid]
        p['count'] = len(ents); p['diaryCount'] = len({e['noteId'] for e in ents}); p['years'] = sorted({str(e['year']) for e in ents})
        raw_by_person[pid] = ents
    # append new people/entries
    for np_ in new_people:
        out['people'].append(np_)
        raw_by_person[np_['id']] = new_cluster_entries[np_['id']]
    out_entries = []
    for p in out['people']:
        out_entries.extend(raw_by_person.get(p['id'], []))
    # internal asset lookup: (person, resId) -> face index in the combined arrays
    fi_map = {}
    for k in proto_ids:
        for e in additions[k]:
            if '_face_idx' in e:
                fi_map[(k, e['resId'])] = e['_face_idx']
    for cid, ents in new_cluster_entries.items():
        for e in ents:
            if '_face_idx' in e:
                fi_map[(cid, e['resId'])] = e['_face_idx']
    for e in out_entries:
        e.pop('_face_idx', None)
    out['entries'] = out_entries
    out['generatedAt'] = time.strftime('%Y-%m-%d %H:%M:%S')

    # generate assets only for new/changed entries
    need_assets = []
    for pid, ents in raw_by_person.items():
        existing_res = {e['resId'] for e in raw.get('entries', []) if e['person'] == pid}
        for e in ents:
            if e['resId'] not in existing_res:
                need_assets.append(e)
    print('entries to add', len(need_assets), 'total entries', len(out_entries), 'people', len(out['people']), flush=True)
    if args.apply:
        os.makedirs(DATA_DIR, exist_ok=True)
        stamp = time.strftime('%Y%m%d-%H%M%S')
        shutil.copy2(os.path.join(DATA_DIR, 'people.json'), os.path.join(DATA_DIR, 'people.json.bak-expand-' + stamp))
        backups = os.path.join(ROOT, 'people-plugin', 'backups')
        os.makedirs(backups, exist_ok=True)
        shutil.copy2(os.path.join(DATA_DIR, 'people.json'), os.path.join(backups, 'people-before-expand-' + stamp + '.json'))
        for e in need_assets:
            rid = e['resId']; fi = fi_map.get((e['person'], rid))
            if fi is None:
                # existing raw entry missing face idx should not happen for additions
                continue
            m = all_meta[fi]; bbox = m['bbox']
            make_thumb(rid); make_crop(os.path.join(DATA_DIR, e['crop']), rid, bbox, FACE, 0.4)
        # covers for new people from their first chronological entry
        for np_ in new_people:
            ents = new_cluster_entries[np_['id']]
            if not ents: continue
            e = ents[0]; fi = fi_map.get((np_['id'], e['resId']))
            if fi is not None:
                m = all_meta[fi]
                make_crop(os.path.join(DATA_DIR, np_['cover']), m['res_id'], m['bbox'], COVER, 0.35)
        json.dump(out, open(os.path.join(DATA_DIR, 'people.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        print('APPLIED', flush=True)
    # report
    rep = {
        'existing_added': {k: len(v) for k, v in additions.items() if v},
        'new_people': [{'id': p['id'], 'count': p['count']} for p in new_people],
        'entries_added': len(need_assets), 'total_entries': len(out_entries), 'total_people': len(out['people']),
        'payload_meta_json_chars': len(json.dumps(out, ensure_ascii=False, separators=(',', ':'))),
        'seconds': round(time.time() - t0, 1) if 't0' in globals() else None,
    }
    json.dump(added_clusters, open(os.path.join(EXT_OUT, 'new_clusters_added.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(rep, open(os.path.join(EXT_OUT, 'integration_report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(json.dumps(rep, ensure_ascii=False)[:1200], flush=True)


if __name__ == '__main__':
    t0 = time.time()
    main()
