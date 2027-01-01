# -*- coding: utf-8 -*-
"""Scan all remaining diary images (outside the 2017-2018 pilot) with InsightFace buffalo_sc.

Outputs under work/face-expand/out:
  items_ext.json        all scanned resources (res_id, title, file, notes[])
  faces_ext_meta.json   {items:[...], meta:[...]} (meta appended checkpoint style)
  faces_ext_emb.npy     embeddings aligned with meta order
  scan_state.json       {done: n, total: n, complete: bool}

Run with the preinstalled JianxiaAI python (has onnxruntime/cv2/numpy/Pillow)
and the insightface 0.7.3 source restored under work/face-pilot/libs.
Dedup by resource id: a resource already in the pilot's faces_meta.items is skipped.
"""
import os, sys, json, re, sqlite3, time

BASE = r'D:\工作综合区\joplin-migration\work\face-expand'
PILOT = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
sys.path.insert(0, os.path.join(PILOT, 'libs', 'insightface-0.7.3'))
import numpy as np
import cv2
from insightface.app import FaceAnalysis


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    os.makedirs(OUT, exist_ok=True)
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    c = con.cursor()
    folders = {r[0]: r for r in c.execute('select id,title,parent_id from folders where deleted_time=0')}

    def path(fid):
        out = []
        while fid and fid in folders:
            out.append(folders[fid][1]); fid = folders[fid][2]
        return '/'.join(reversed(out))

    year_fids = {}
    for fid, (i, title, parent) in folders.items():
        if title.endswith('年') and '[1]日记' in path(fid):
            year_fids[fid] = title.replace('年', '')

    pat = re.compile(r':/([0-9a-f]{32})')
    res_notes = {}
    for nid, title, body, parent in c.execute('select id,title,body,parent_id from notes where deleted_time=0'):
        if parent not in year_fids:
            continue
        n = {'note_id': nid, 'title': title, 'year': year_fids[parent]}
        for rid in dict.fromkeys(pat.findall(body or '')):
            res_notes.setdefault(rid, []).append(n)
    pilot = json.load(open(os.path.join(PILOT, 'out', 'faces_meta.json'), encoding='utf-8'))
    pilot_ids = {it['res_id'] for it in pilot['items']}
    items = []
    for rid, notes in res_notes.items():
        if rid in pilot_ids:
            continue
        row = c.execute('select title,file_extension from resources where id=?', (rid,)).fetchone()
        if not row:
            continue
        p = os.path.join(PROFILE, 'resources', f'{rid}.{row[1]}')
        if os.path.exists(p):
            items.append({'res_id': rid, 'title': row[0], 'file': p, 'notes': notes})
    # recent years first, then older years; within a year most recently titled first
    items.sort(key=lambda it: (it['notes'][0]['year'], it['notes'][0]['title'], it['res_id']), reverse=True)
    total = len(items)
    print(f'ext items: {total}; skipped pilot resources: {len(pilot_ids)}; diary resources: {len(res_notes)}', flush=True)
    items_path = os.path.join(OUT, 'items_ext.json')
    json.dump(items, open(items_path, 'w', encoding='utf-8'), ensure_ascii=False)

    state_path = os.path.join(OUT, 'scan_state.json')
    meta_path = os.path.join(OUT, 'faces_ext_meta.json')
    emb_path = os.path.join(OUT, 'faces_ext_emb.npy')
    done = 0
    meta = []
    embs = []
    if os.path.exists(state_path) and os.path.exists(meta_path) and os.path.exists(emb_path):
        st = json.load(open(state_path, encoding='utf-8'))
        if st.get('total') == total:
            done = int(st.get('done', 0))
            saved = json.load(open(meta_path, encoding='utf-8'))
            meta = saved.get('meta', [])
            embs = list(np.load(emb_path).astype(np.float32))
            print('resume at', done, 'faces', len(meta), flush=True)

    app = FaceAnalysis(name='buffalo_sc', root=PILOT, providers=['CPUExecutionProvider'])
    app.prepare(ctx_id=-1, det_size=(640, 640))
    t0 = time.time()
    noface = 0
    errs = 0
    for k in range(done, total):
        it = items[k]
        try:
            img = cv2.imdecode(np.fromfile(it['file'], dtype=np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                errs += 1
            else:
                faces = app.get(img)
                if not faces:
                    noface += 1
                for fi, f in enumerate(faces):
                    emb = np.asarray(f.normed_embedding, dtype=np.float32)
                    bbox = [float(x) for x in f.bbox]
                    note = it['notes'][0]
                    meta.append({
                        'res_id': it['res_id'], 'res_title': it['title'],
                        'year': note['year'], 'note_id': note['note_id'], 'note_title': note['title'],
                        'face_idx': fi, 'bbox': bbox, 'det_score': float(f.det_score),
                        'emb_idx': len(embs), 'img_w': int(img.shape[1]), 'img_h': int(img.shape[0]),
                    })
                    embs.append(emb)
        except Exception as e:
            errs += 1
            if errs <= 10:
                print('ERR', it['res_id'], repr(e)[:200], flush=True)
        if (k + 1) % 50 == 0 or k + 1 == total:
            print(f'{k+1}/{total} faces={len(embs)} noface_imgs={noface} errs={errs} elapsed={time.time()-t0:.0f}s', flush=True)
        if (k + 1) % 200 == 0 or k + 1 == total:
            np.save(emb_path, np.asarray(embs, dtype=np.float32))
            json.dump({'meta': meta}, open(meta_path, 'w', encoding='utf-8'), ensure_ascii=False)
            json.dump({'done': k + 1, 'total': total, 'faces': len(meta), 'complete': k + 1 == total,
                       'updated': time.strftime('%Y-%m-%d %H:%M:%S')}, open(state_path, 'w', encoding='utf-8'))
    con.close()
    print('DONE', total, 'faces', len(meta), 'images_with_faces', len({m['res_id'] for m in meta}), flush=True)


if __name__ == '__main__':
    main()
