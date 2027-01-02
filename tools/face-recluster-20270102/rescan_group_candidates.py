# -*- coding: utf-8 -*-
"""Rescan no-face diary images whose note title looks like a group/people event.

Read-only on Joplin resources. Writes only under work/face-recluster-20270102/rescan_out.
This does NOT modify people.json. It is a candidate-recovery pass for tiny/partial faces
that the initial 640px detector missed.
"""
import os, sys, json, re, time
import numpy as np
import cv2

BASE = r'D:\工作综合区\joplin-migration\work\face-recluster-20270102'
RESCAN = os.path.join(BASE, 'rescan_out')
ROOT = r'D:\工作综合区\joplin-migration\work'
PILOT = os.path.join(ROOT, 'face-pilot')
PILOT_OUT = os.path.join(PILOT, 'out')
EXT_OUT = os.path.join(ROOT, 'face-expand', 'out')
sys.path.insert(0, os.path.join(PILOT, 'libs', 'insightface-0.7.3'))
from insightface.app import FaceAnalysis

KW = re.compile('集体照|合照|合影|毕业|聚会|聚餐|旅游|婚礼|同学|生日|团建|全家|家人|朋友|年会|活动|出游|旅行|欢送|欢迎|宴|婚礼|比赛|晚会|演出|课堂')


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    os.makedirs(RESCAN, exist_ok=True)
    pm = json.load(open(os.path.join(PILOT_OUT, 'faces_meta.json'), encoding='utf-8'))
    xm = json.load(open(os.path.join(EXT_OUT, 'faces_ext_meta.json'), encoding='utf-8'))
    all_meta = list(pm.get('meta', [])) + list(xm.get('meta', []))
    have_face = {m['res_id'] for m in all_meta}
    items = []
    seen = set()
    for it in list(pm.get('items', [])) + list(json.load(open(os.path.join(EXT_OUT, 'items_ext.json'), encoding='utf-8'))):
        rid = it.get('res_id')
        if not rid or rid in have_face or rid in seen:
            continue
        notes = it.get('notes') or []
        if not notes:
            continue
        title = notes[0].get('title') or ''
        if not KW.search(title):
            continue
        if not os.path.exists(it.get('file', '')):
            continue
        seen.add(rid)
        items.append(it)
    items.sort(key=lambda it: (it['notes'][0].get('year', ''), it['notes'][0].get('title', ''), it['res_id']), reverse=True)
    json.dump(items, open(os.path.join(RESCAN, 'rescan_candidates.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('rescan candidates (noface + group/people keyword):', len(items), flush=True)

    state_path = os.path.join(RESCAN, 'rescan_state.json')
    meta_path = os.path.join(RESCAN, 'rescan_faces_meta.json')
    emb_path = os.path.join(RESCAN, 'rescan_faces_emb.npy')
    done = 0
    meta = []
    embs = []
    if os.path.exists(state_path) and os.path.exists(meta_path) and os.path.exists(emb_path):
        st = json.load(open(state_path, encoding='utf-8'))
        if st.get('total') == len(items) and st.get('det_size') == [960, 960]:
            done = int(st.get('done', 0))
            meta = json.load(open(meta_path, encoding='utf-8')).get('meta', [])
            embs = list(np.load(emb_path).astype(np.float32))
            print('resume at', done, 'faces', len(meta), flush=True)

    app = FaceAnalysis(name='buffalo_sc', root=PILOT, providers=['CPUExecutionProvider'])
    app.prepare(ctx_id=-1, det_size=(960, 960))
    t0 = time.time()
    newfaces_imgs = 0
    errs = 0
    for k in range(done, len(items)):
        it = items[k]
        try:
            img = cv2.imdecode(np.fromfile(it['file'], dtype=np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                errs += 1
            else:
                faces = app.get(img)
                if faces:
                    newfaces_imgs += 1
                for fi, f in enumerate(faces):
                    emb = np.asarray(f.normed_embedding, dtype=np.float32)
                    note = it['notes'][0]
                    meta.append({
                        'res_id': it['res_id'], 'res_title': it.get('title', ''),
                        'year': note.get('year', ''), 'note_id': note.get('note_id', ''),
                        'note_title': note.get('title', ''), 'face_idx': fi,
                        'bbox': [float(x) for x in f.bbox], 'det_score': float(f.det_score),
                        'emb_idx': len(embs), 'img_w': int(img.shape[1]), 'img_h': int(img.shape[0]),
                        'rescan': True, 'det_size': [960, 960],
                    })
                    embs.append(emb)
        except Exception as e:
            errs += 1
            if errs <= 10:
                print('ERR', it['res_id'], repr(e)[:200], flush=True)
        if (k + 1) % 25 == 0 or k + 1 == len(items):
            print(f'{k+1}/{len(items)} newfaces_imgs={newfaces_imgs} faces={len(embs)} errs={errs} elapsed={time.time()-t0:.0f}s', flush=True)
        if (k + 1) % 25 == 0 or k + 1 == len(items):
            np.save(emb_path, np.asarray(embs, dtype=np.float32))
            json.dump({'meta': meta}, open(meta_path, 'w', encoding='utf-8'), ensure_ascii=False)
            json.dump({'done': k + 1, 'total': len(items), 'faces': len(embs), 'images_with_new_faces': newfaces_imgs,
                       'complete': k + 1 == len(items), 'det_size': [960, 960],
                       'updated': time.strftime('%Y-%m-%d %H:%M:%S')}, open(state_path, 'w', encoding='utf-8'))
    print('DONE', len(items), 'images_with_new_faces', newfaces_imgs, 'faces', len(embs), 'errs', errs, flush=True)


if __name__ == '__main__':
    main()
