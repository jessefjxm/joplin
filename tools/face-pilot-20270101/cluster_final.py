# -*- coding: utf-8 -*-
"""Final pilot clustering: det_score>=0.6, cosine threshold 0.5; contact sheet."""
import os, sys, json, glob
import numpy as np
import cv2
from PIL import Image, ImageDraw
BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
MIN_DET = 0.6
THRESH = 0.5


def file_of(rid):
    hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
    return hits[0] if hits else None


def crop_face(rid, bbox, size=120):
    p = file_of(rid)
    if not p:
        return None
    img = cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None
    h, w = img.shape[:2]
    x1, y1, x2, y2 = bbox
    fw = x2 - x1; fh = y2 - y1; m = 0.25
    x1 = max(0, int(x1 - fw * m)); y1 = max(0, int(y1 - fh * m))
    x2 = min(w, int(x2 + fw * m)); y2 = min(h, int(y2 + fh * m))
    if x2 <= x1 or y2 <= y1:
        return None
    crop = cv2.resize(img[y1:y2, x1:x2], (size, size), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    data = json.load(open(os.path.join(OUT, 'faces_meta.json'), encoding='utf-8'))
    meta = data['meta']; embs = np.load(os.path.join(OUT, 'faces_emb.npy')).astype(np.float32)
    order = sorted([i for i in range(len(meta)) if meta[i]['det_score'] >= MIN_DET], key=lambda i: -meta[i]['det_score'])
    clusters = []
    for idx in order:
        e = embs[idx]
        best = None; best_s = THRESH
        for c in clusters:
            if meta[idx]['res_id'] in c['photos']:
                continue
            s = float(e @ c['centroid'])
            if s > best_s:
                best_s = s; best = c
        if best is None:
            clusters.append({'members': [idx], 'centroid': e.copy(), 'photos': {meta[idx]['res_id']}, 'sum': e.copy(), 'n': 1})
        else:
            best['members'].append(idx); best['photos'].add(meta[idx]['res_id']); best['sum'] += e; best['n'] += 1
            v = best['sum']; best['centroid'] = v / (np.linalg.norm(v) or 1)
    clusters = [c for c in clusters if len(c['photos']) >= 2]
    clusters.sort(key=lambda c: (-len(c['photos']), -len(c['members'])))
    out = []
    for ci, c in enumerate(clusters):
        out.append({'cluster': ci, 'photos': len(c['photos']), 'faces': len(c['members']),
                    'members': [{'res_id': meta[i]['res_id'], 'res_title': meta[i]['res_title'],
                                 'note_id': meta[i]['note_id'], 'note_title': meta[i]['note_title'],
                                 'year': meta[i]['year'], 'bbox': meta[i]['bbox'],
                                 'det_score': meta[i]['det_score']} for i in c['members']]})
    json.dump(out, open(os.path.join(OUT, 'clusters.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('clusters', len(out), '>=3 photos', sum(1 for c in out if c['photos'] >= 3),
          'top', [(c['cluster'], c['photos'], c['faces']) for c in out[:12]])
    # contact sheet top 16
    rows = []
    for c in out[:16]:
        crops = []; seen = set()
        for m in c['members']:
            if m['res_id'] in seen:
                continue
            seen.add(m['res_id'])
            cr = crop_face(m['res_id'], m['bbox'])
            if cr is not None:
                crops.append(cr)
            if len(crops) >= 10:
                break
        row = Image.new('RGB', (10 * 124 + 220, 132), (255, 255, 255))
        ImageDraw.Draw(row).text((6, 40), f"C{c['cluster']}  {c['photos']}p/{c['faces']}f", fill=(0, 0, 0))
        for k, cr in enumerate(crops):
            row.paste(Image.fromarray(cr), (220 + k * 124 + 2, 6))
        rows.append(row)
    if rows:
        sheet = Image.new('RGB', (rows[0].width, sum(r.height for r in rows)), (255, 255, 255))
        y = 0
        for r in rows:
            sheet.paste(r, (0, y)); y += r.height
        sheet.save(os.path.join(OUT, 'contact_sheet.jpg'), quality=88)
        print('contact sheet', sheet.size)


if __name__ == '__main__':
    main()
