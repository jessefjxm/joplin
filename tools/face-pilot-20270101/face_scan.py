# -*- coding: utf-8 -*-
"""Face detection + embedding pilot on Joplin diary photos (2017-2018)."""
import os, sys, json, re, sqlite3, time
import numpy as np
import cv2

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, os.path.join(BASE, 'libs', 'py'))
sys.path.insert(0, os.path.join(BASE, 'libs', 'insightface-0.7.3'))
from insightface.app import FaceAnalysis

PROFILE = r'D:\Program\Joplin\JoplinProfile'
YEARS = ['2017', '2018']


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    c = con.cursor()
    folders = {r[0]: r for r in c.execute('select id,title,parent_id from folders')}

    def path(fid):
        out = []
        while fid and fid in folders:
            out.append(folders[fid][1]); fid = folders[fid][2]
        return '/'.join(reversed(out))

    year_fids = {}
    for fid, (i, title, parent) in folders.items():
        if title in [f'{y}年' for y in YEARS] and '[1]日记' in path(fid):
            year_fids[fid] = title
    print('year folders:', [(year_fids[k], k) for k in year_fids], flush=True)

    pat = re.compile(r':/([0-9a-f]{32})')
    res_notes = {}
    note_info = {}
    for nid, title, body, parent in c.execute('select id,title,body,parent_id from notes where deleted_time=0'):
        if parent not in year_fids:
            continue
        n = {'note_id': nid, 'title': title, 'year': year_fids[parent].replace('年', '')}
        for rid in dict.fromkeys(pat.findall(body or '')):
            res_notes.setdefault(rid, []).append(n)
            note_info[nid] = n
    print('diary resources:', len(res_notes), flush=True)

    items = []
    for rid, notes in res_notes.items():
        row = c.execute('select title,file_extension from resources where id=?', (rid,)).fetchone()
        if not row:
            continue
        p = os.path.join(PROFILE, 'resources', f'{rid}.{row[1]}')
        if os.path.exists(p):
            items.append({'res_id': rid, 'title': row[0], 'file': p, 'notes': notes})
    con.close()
    print('files:', len(items), flush=True)

    app = FaceAnalysis(name='buffalo_sc', root=os.path.join(BASE, 'models'), providers=['CPUExecutionProvider'])
    app.prepare(ctx_id=-1, det_size=(640, 640))

    meta = []
    embs = []
    t0 = time.time()
    noface = 0
    errs = 0
    for k, it in enumerate(items):
        try:
            img = cv2.imdecode(np.fromfile(it['file'], dtype=np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                errs += 1
                continue
            faces = app.get(img)
            if not faces:
                noface += 1
            for fi, f in enumerate(faces):
                emb = np.asarray(f.normed_embedding, dtype=np.float32)
                bbox = [float(x) for x in f.bbox]
                meta.append({
                    'res_id': it['res_id'], 'res_title': it['title'],
                    'year': it['notes'][0]['year'], 'note_id': it['notes'][0]['note_id'],
                    'note_title': it['notes'][0]['title'],
                    'face_idx': fi, 'bbox': bbox, 'det_score': float(f.det_score),
                    'emb_idx': len(embs), 'img_w': int(img.shape[1]), 'img_h': int(img.shape[0]),
                })
                embs.append(emb)
        except Exception as e:
            errs += 1
        if (k + 1) % 50 == 0 or k + 1 == len(items):
            print(f'{k+1}/{len(items)} faces={len(embs)} noface_imgs={noface} errs={errs} ({time.time()-t0:.0f}s)', flush=True)

    np.save(os.path.join(OUT, 'faces_emb.npy'), np.array(embs, dtype=np.float32))
    json.dump({'items': items, 'meta': meta}, open(os.path.join(OUT, 'faces_meta.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('done faces', len(meta), 'images with faces', len({m['res_id'] for m in meta}), flush=True)


if __name__ == '__main__':
    main()
