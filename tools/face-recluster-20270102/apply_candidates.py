# -*- coding: utf-8 -*-
"""Apply the approved candidate review to a People data directory.

Applies:
  * report['existingCandidates']  (high-confidence additions to existing people: 53)
  * report['newCandidateClusters'] (all Cxxx candidate clusters: 229 / 1,297 faces)
Does NOT apply report['existingWeakCandidates'] (73 reference-only).
Preserves existing person names / descriptions / folders / hidden / covers / relations.

Use --data-dir for a scratch copy first. --apply writes people.json + new assets only.
Outputs mapping/report files outside the People directory (path via --report-out).
"""
import os, sys, json, time, shutil, glob, argparse, hashlib, re, collections
from copy import deepcopy
import cv2
import numpy as np

BASE = r'D:\工作综合区\joplin-migration\work\face-recluster-20270102'
REPORT = os.path.join(BASE, 'out', 'candidate_report.json')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
LIVE_DATA = os.path.join(PROFILE, 'plugin-data', 'local.joplin.people')
THUMB = 300
FACE = 96
COVER = 128


def letter_id(n):
    s = ''
    n += 1
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def next_free_id(raw, used):
    n = 0
    while True:
        c = letter_id(n); n += 1
        if c not in used:
            used.add(c)
            return c


def res_path(rid):
    hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
    for h in hits:
        if not h.endswith('.crypted'):
            return h
    return hits[0] if hits else None


def read_img(p):
    if not p or not os.path.exists(p):
        return None
    return cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)


def save_jpg(path, img, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ok, buf = cv2.imencode('.jpg', img, [int(cv2.IMWRITE_JPEG_QUALITY), q])
    if not ok:
        raise RuntimeError('encode failed ' + path)
    buf.tofile(path)


def make_thumb(rid, data_dir):
    dst = os.path.join(data_dir, 'thumbs', rid + '.jpg')
    if os.path.exists(dst):
        return False
    img = read_img(res_path(rid))
    if img is None:
        raise RuntimeError('cannot read resource for thumb: ' + rid)
    h, w = img.shape[:2]; sc = min(1.0, THUMB / max(w, h))
    if sc < 1.0:
        img = cv2.resize(img, (max(1, int(w * sc)), max(1, int(h * sc))), interpolation=cv2.INTER_AREA)
    save_jpg(dst, img, 70)
    return True


def make_face_from_review(rec, dst, size, q=80):
    """The review crop is already a square 128px face crop; convert for plugin."""
    src = os.path.join(BASE, rec['crop'])
    img = read_img(src)
    if img is not None:
        im = cv2.resize(img, (size, size), interpolation=cv2.INTER_AREA)
        save_jpg(dst, im, q)
        return True
    # fallback: crop from original
    img = read_img(res_path(rec['resId']))
    if img is None:
        raise RuntimeError('cannot make face crop for ' + rec['resId'])
    h, w = img.shape[:2]; x1, y1, x2, y2 = [float(x) for x in rec['bbox']]
    cx = (x1 + x2) / 2; cy = (y1 + y2) / 2; side = max(x2 - x1, y2 - y1) * 1.5
    sx = max(0, int(cx - side / 2)); sy = max(0, int(cy - side / 2)); ex = min(w, int(cx + side / 2)); ey = min(h, int(cy + side / 2))
    crop = img[sy:ey, sx:ex]; ch, cw = crop.shape[:2]; sc = min(size / cw, size / ch)
    nw, nh = max(1, int(cw * sc)), max(1, int(ch * sc)); rs = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.full((size, size, 3), 20, dtype=np.uint8); oy = (size - nh) // 2; ox = (size - nw) // 2; canvas[oy:oy + nh, ox:ox + nw] = rs
    save_jpg(dst, canvas, q)
    return True


def build_entry(pid, rec):
    rid = rec['resId']
    return {
        'person': pid, 'index': 0, 'date': rec['date'], 'year': str(rec['year']),
        'timestamp': int(rec['timestamp']), 'noteId': rec['noteId'], 'noteTitle': rec['noteTitle'],
        'excerpt': rec['excerpt'], 'resId': rid, 'imgW': int(rec['imgW']), 'imgH': int(rec['imgH']),
        'face': dict(rec['face']), 'thumb': 'thumbs/' + rid + '.jpg',
        'crop': 'faces/' + pid + '_' + rid + '.jpg',
    }


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    ap = argparse.ArgumentParser()
    ap.add_argument('--data-dir', default=LIVE_DATA)
    ap.add_argument('--report', default=REPORT)
    ap.add_argument('--apply', action='store_true')
    ap.add_argument('--backup-dir', default='')
    ap.add_argument('--report-out', default='')
    args = ap.parse_args()
    data_dir = os.path.abspath(args.data_dir)
    report = json.load(open(args.report, encoding='utf-8'))
    live_path = os.path.join(data_dir, 'people.json')
    before_text = open(live_path, encoding='utf-8').read()
    raw = json.loads(before_text)
    s = report['summary']
    if len(raw['people']) != s['currentPeople'] or len(raw['entries']) != s['currentEntries'] or len(raw.get('relations', [])) != s['currentRelations']:
        raise SystemExit('LIVE SNAPSHOT MISMATCH: report expects %s/%s/%s; data has %s/%s/%s — abort' % (
            s['currentPeople'], s['currentEntries'], s['currentRelations'], len(raw['people']), len(raw['entries']), len(raw.get('relations', []))))
    orig_people = {p['id']: deepcopy(p) for p in raw['people']}
    orig_relations = deepcopy(raw.get('relations', []))
    orig_folders = deepcopy(raw.get('folders', []))
    by_id = {p['id']: p for p in raw['people']}
    entries = raw['entries']
    entry_keys = {(e['person'], e['resId']) for e in entries}
    used_ids = set(by_id.keys())
    for p in raw['people']:
        for m in p.get('mergedFrom', []) or []:
            if m.get('id'): used_ids.add(m['id'])

    added_existing = []
    for pid, grp in report['existingCandidates'].items():
        if pid not in by_id:
            raise SystemExit('missing target person ' + pid)
        p = by_id[pid]
        for idx, rec in grp['candidates']:
            if (pid, rec['resId']) in entry_keys:
                print('SKIP duplicate existing entry', pid, rec['resId']); continue
            e = build_entry(pid, rec)
            entries.append(e); entry_keys.add((pid, rec['resId']))
            added_existing.append((pid, rec['resId'], rec))

    added_new_people = []
    added_new_entries = []
    mapping = []
    cluster_map = {}
    for cl in report['newCandidateClusters']:
        nid = next_free_id(raw, used_ids)
        cluster_map[cl['cid']] = nid
        p = {'id': nid, 'name': '人物 ' + nid, 'pending': True, 'description': '', 'folder': '',
             'hidden': False, 'count': 0, 'diaryCount': 0, 'years': [], 'cover': '',
             'autoCluster': True}
        recs = [rec for idx, rec in cl['candidates']]
        for rec in recs:
            rid = rec['resId']
            if (nid, rid) in entry_keys:
                raise SystemExit('unexpected duplicate in new cluster ' + cl['cid'] + ' ' + rid)
            e = build_entry(nid, rec); entries.append(e); entry_keys.add((nid, rid)); added_new_entries.append((nid, rec))
        # cover from first candidate face (highest det)
        cover_rel = 'covers/' + nid + '.jpg'
        p['cover'] = cover_rel
        p['_first_rec'] = recs[0]
        raw['people'].append(p); by_id[nid] = p
        added_new_people.append((nid, cl, recs))
        mapping.append({'cid': cl['cid'], 'id': nid, 'count': len(recs), 'status': cl['status'], 'meanPairSim': cl['meanPairSim'], 'centroidNorm': cl['centroidNorm']})

    # folder for new candidate people
    auto = next((f for f in raw.get('folders', []) if f.get('id') == 'auto-newfaces' or f.get('name') == '新扫脸'), None)
    if auto is None:
        auto = {'id': 'auto-newfaces', 'name': '新扫脸', 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())}
        raw.setdefault('folders', []).append(auto)
    for nid, cl, recs in added_new_people:
        by_id[nid]['folder'] = auto['id']

    # renumber only touched existing people + new people
    touched = set(pid for pid, _, _ in added_existing) | set(nid for nid, _, _ in added_new_people)
    for pid in touched:
        p = by_id[pid]
        arr = [e for e in entries if e['person'] == pid]
        arr.sort(key=lambda e: (int(e.get('timestamp', 0)), int(e.get('index', 0))))
        for j, e in enumerate(arr, 1): e['index'] = j
        p['count'] = len(arr)
        p['diaryCount'] = len({e['noteId'] for e in arr})
        p['years'] = sorted({str(e['year']) for e in arr})
    # strip temp key before writing
    for nid, cl, recs in added_new_people:
        by_id[nid].pop('_first_rec', None)
    raw['generatedAt'] = time.strftime('%Y-%m-%d %H:%M:%S')

    # ---------- build assets (only when applying; never write in dry-run) ----------
    new_assets = []
    if args.apply:
      for pid, rid, rec in added_existing:
        dst = os.path.join(data_dir, 'faces', pid + '_' + rid + '.jpg')
        if os.path.exists(dst):
            print('WARN existing face crop exists, keeping:', dst)
        else:
            make_face_from_review(rec, dst, FACE, 80); new_assets.append(dst)
        th = os.path.join(data_dir, 'thumbs', rid + '.jpg')
        if make_thumb(rid, data_dir): new_assets.append(th)
      for nid, cl, recs in added_new_people:
        for rec in recs:
            rid = rec['resId']; dst = os.path.join(data_dir, 'faces', nid + '_' + rid + '.jpg')
            if os.path.exists(dst):
                raise RuntimeError('unexpected existing face crop ' + dst)
            make_face_from_review(rec, dst, FACE, 80); new_assets.append(dst)
            th = os.path.join(data_dir, 'thumbs', rid + '.jpg')
            if make_thumb(rid, data_dir): new_assets.append(th)
        cov = os.path.join(data_dir, 'covers', nid + '.jpg')
        if os.path.exists(cov):
            raise RuntimeError('unexpected existing cover ' + cov)
        make_face_from_review(recs[0], cov, COVER, 82); new_assets.append(cov)

    # ---------- validation ----------
    assert len(raw['people']) == s['currentPeople'] + len(added_new_people)
    assert len(raw['entries']) == s['currentEntries'] + len(added_existing) + len(added_new_entries)
    assert raw.get('relations', []) == orig_relations
    assert raw.get('folders', []) == orig_folders or [f for f in raw['folders'] if f['id'] != 'auto-newfaces'] == orig_folders
    # untouched existing people unchanged
    for pid, oldp in orig_people.items():
        if pid not in touched:
            assert by_id[pid] == oldp, 'untouched person changed: ' + pid
        else:
            p = by_id[pid]
            for k in ('name', 'description', 'folder', 'hidden', 'cover', 'pending', 'autoCluster', 'mergedFrom'):
                if k in oldp:
                    assert p.get(k) == oldp.get(k), 'field changed %s.%s' % (pid, k)
    # keys unique
    pis = [(e['person'], e['index']) for e in entries]
    assert len(pis) == len(set(pis)), 'duplicate (person,index)'
    prs = [(e['person'], e['resId']) for e in entries]
    assert len(prs) == len(set(prs)), 'duplicate (person,resId)'
    # files exist
    missing = []
    if args.apply:
        for e in entries:
            for k in ('thumb', 'crop'):
                if not os.path.exists(os.path.join(data_dir, e[k])):
                    missing.append(e[k])
            if not e.get('noteId') or not str(e.get('noteTitle', '')).strip():
                raise AssertionError('entry missing note info: %s:%s' % (e['person'], e['index']))
        for p in raw['people']:
            if p.get('cover') and not os.path.exists(os.path.join(data_dir, p['cover'])):
                missing.append(p['cover'])
        if missing:
            raise SystemExit('missing assets: %d %s' % (len(missing), missing[:5]))
    counts = {
        'dataDir': data_dir, 'applied': bool(args.apply),
        'peopleBefore': s['currentPeople'], 'peopleAfter': len(raw['people']),
        'entriesBefore': s['currentEntries'], 'entriesAfter': len(raw['entries']),
        'existingAdded': len(added_existing), 'newPeople': len(added_new_people), 'newEntries': len(added_new_entries),
        'relationsPreserved': len(raw.get('relations', [])),
        'newAssetFiles': len(new_assets), 'skippedWeakReference': s['existingWeakCandidates'],
        'newClustersByStatus': dict(collections.Counter(c['status'] for c in report['newCandidateClusters'])),
        'mappingSample': mapping[:5],
    }
    print('COUNTS', json.dumps({k: v for k, v in counts.items() if k != 'mappingSample'}, ensure_ascii=False), flush=True)
    if not args.apply:
        print('DRY RUN: no files written')
        return

    # backup before overwrite
    stamp = time.strftime('%Y%m%d-%H%M%S')
    bak1 = os.path.join(data_dir, 'people.json.bak-recluster-' + stamp)
    shutil.copy2(live_path, bak1)
    baks = [bak1]
    if args.backup_dir:
        os.makedirs(args.backup_dir, exist_ok=True)
        bak2 = os.path.join(args.backup_dir, 'people-before-recluster-' + stamp + '.json')
        shutil.copy2(live_path, bak2); baks.append(bak2)
    tmp = live_path + '.tmp-recluster'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(raw, f, ensure_ascii=False, indent=1)
    os.replace(tmp, live_path)
    out_report = args.report_out or os.path.join(BASE, 'out', 'apply_report.json')
    os.makedirs(os.path.dirname(out_report), exist_ok=True)
    json.dump({'appliedAt': time.strftime('%Y-%m-%d %H:%M:%S'), 'backups': baks, 'counts': counts, 'mapping': mapping,
               'existingAdded': [{'person': pid, 'resId': rid, 'noteTitle': rec['noteTitle'], 'score': rec.get('score'), 'rescan': rec.get('rescan', False)} for pid, rid, rec in added_existing]},
              open(out_report, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('WROTE', live_path, 'backup', baks, 'report', out_report, 'assets', len(new_assets), flush=True)


if __name__ == '__main__':
    main()
