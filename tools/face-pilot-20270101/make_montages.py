# -*- coding: utf-8 -*-
"""Build per-cluster face-crop montages (one small image per person, no full-photo copies)."""
import os, sys, json, glob, collections
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
CELL = 112
GAP = 8
COLS = 10


def file_of(rid):
    hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
    return hits[0] if hits else None


def face_crop(rid, bbox, size=CELL):
    p = file_of(rid)
    if not p:
        return None
    img = cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None
    h, w = img.shape[:2]
    x1, y1, x2, y2 = bbox
    cx = (x1 + x2) / 2.0; cy = (y1 + y2) / 2.0
    side = max(x2 - x1, y2 - y1) * 1.8
    sx = int(max(0, cx - side / 2)); sy = int(max(0, cy - side / 2))
    ex = int(min(w, cx + side / 2)); ey = int(min(h, cy + side / 2))
    if ex <= sx or ey <= sy:
        return None
    crop = img[sy:ey, sx:ex]
    # letterbox into square
    ch, cw = crop.shape[:2]
    scale = min(size / cw, size / ch)
    nw, nh = max(1, int(cw * scale)), max(1, int(ch * scale))
    crop = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((size, size, 3), dtype=np.uint8)
    oy = (size - nh) // 2; ox = (size - nw) // 2
    canvas[oy:oy + nh, ox:ox + nw] = crop
    return cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    clusters = json.load(open(os.path.join(OUT, 'clusters.json'), encoding='utf-8'))[:8]
    try:
        font = ImageFont.truetype(r'C:\Windows\Fonts\arialbd.ttf', 16)
    except Exception:
        font = ImageFont.load_default()
    mapping = {}
    for ci, c in enumerate(clusters):
        letter = chr(ord('A') + ci)
        # unique photos, ordered by year/note/res
        by_res = {}
        for m in c['members']:
            by_res.setdefault(m['res_id'], m)
        items = sorted(by_res.values(), key=lambda m: (m['year'], m['note_title'], m['res_id']))
        rows = (len(items) + COLS - 1) // COLS
        W = COLS * (CELL + GAP) + GAP
        H = rows * (CELL + GAP) + GAP
        sheet = Image.new('RGB', (W, H), (245, 245, 245))
        d = ImageDraw.Draw(sheet)
        rec_items = []
        for k, m in enumerate(items):
            cr = face_crop(m['res_id'], m['bbox'])
            x = GAP + (k % COLS) * (CELL + GAP)
            y = GAP + (k // COLS) * (CELL + GAP)
            if cr is not None:
                sheet.paste(Image.fromarray(cr), (x, y))
            # index badge
            label = str(k + 1)
            d.rectangle([x, y, x + 28, y + 20], fill=(0, 0, 0))
            d.text((x + 4, y + 1), label, fill=(255, 255, 255), font=font)
            rec_items.append({'index': k + 1, 'res_id': m['res_id'], 'note_id': m['note_id'],
                              'note_title': m['note_title'], 'year': m['year']})
        sheet.save(os.path.join(OUT, f'montage_{letter}.jpg'), quality=88)
        mapping[letter] = {'cluster': c['cluster'], 'photos': len(items), 'items': rec_items}
        print(letter, 'photos', len(items), 'size', sheet.size, flush=True)
    json.dump(mapping, open(os.path.join(OUT, 'montage_notes.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
