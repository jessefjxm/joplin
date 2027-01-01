# -*- coding: utf-8 -*-
"""Build data (with embedded thumbnails) for the person-view interaction mockup."""
import os, sys, json, glob, re, base64, sqlite3, html
import numpy as np
import cv2
from PIL import Image, ImageDraw

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
DEST = os.path.join(BASE, 'mockups')
os.makedirs(DEST, exist_ok=True)
PROFILE = r'D:\Program\Joplin\JoplinProfile'


def b64(data, mime='image/jpeg'):
    return f'data:{mime};base64,' + base64.b64encode(data).decode()


def jpeg_bytes(img_rgb, quality=75):
    import io
    buf = io.BytesIO()
    Image.fromarray(img_rgb).save(buf, format='JPEG', quality=quality, optimize=True)
    return buf.getvalue()


def make_thumb(img, maxdim=420, quality=72):
    h, w = img.shape[:2]
    s = min(1.0, maxdim / max(w, h))
    nw, nh = max(1, int(w * s)), max(1, int(h * s))
    r = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA)
    return jpeg_bytes(cv2.cvtColor(r, cv2.COLOR_BGR2RGB), quality)


def make_face(img, bbox, size=112, margin=0.4, quality=82):
    h, w = img.shape[:2]
    x1, y1, x2, y2 = bbox
    cx = (x1 + x2) / 2; cy = (y1 + y2) / 2
    side = max(x2 - x1, y2 - y1) * (1 + 2 * margin)
    sx = int(max(0, cx - side / 2)); sy = int(max(0, cy - side / 2))
    ex = int(min(w, cx + side / 2)); ey = int(min(h, cy + side / 2))
    crop = img[sy:ey, sx:ex]
    ch, cw = crop.shape[:2]
    sc = min(size / cw, size / ch)
    nw, nh = max(1, int(cw * sc)), max(1, int(ch * sc))
    crop = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.zeros((size, size, 3), dtype=np.uint8)
    oy = (size - nh) // 2; ox = (size - nw) // 2
    canvas[oy:oy + nh, ox:ox + nw] = crop
    return jpeg_bytes(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB), quality)


def strip_snippet(body, rid, maxlen=90):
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


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    clusters = json.load(open(os.path.join(OUT, 'clusters.json'), encoding='utf-8'))
    mapping = json.load(open(os.path.join(OUT, 'montage_notes.json'), encoding='utf-8'))
    meta = json.load(open(os.path.join(OUT, 'faces_meta.json'), encoding='utf-8'))['meta']
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    c = con.cursor()

    def note_body(nid):
        r = c.execute('select title, body from notes where id=?', (nid,)).fetchone()
        return (r[0], r[1]) if r else ('', '')

    def res_path(rid):
        hits = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
        return hits[0] if hits else None

    people = []
    entries = []
    sample = {'A': ('人物 A', '（示例）我自己；2017–2018 年日记里最常见的脸', 12),
              'B': ('人物 B', '（示例）朋友/同学，2017 年一起出行过', 8),
              'F': ('人物 F', '（示例）家人/朋友，待确认', 4)}
    for letter in ['A', 'B', 'F']:
        info = mapping[letter]
        cl = clusters[info['cluster']]
        bbox_by_res = {m['res_id']: m['bbox'] for m in cl['members']}
        items = info['items']
        limit = sample[letter][2]
        if len(items) > limit:
            idxs = sorted({round(i * (len(items) - 1) / (limit - 1)) for i in range(limit)})
            items = [items[i] for i in idxs]
        name, desc, _ = sample[letter]
        avatar = None
        for it in items:
            p = res_path(it['res_id'])
            if not p:
                continue
            img = cv2.imdecode(np.fromfile(p, dtype=np.uint8), cv2.IMREAD_COLOR)
            if img is None:
                continue
            bbox = bbox_by_res[it['res_id']]
            if avatar is None:
                avatar = b64(make_face(img, bbox, 160, 0.35, 85))
            h, w = img.shape[:2]
            x1, y1, x2, y2 = bbox
            title, body = note_body(it['note_id'])
            entries.append({
                'person': letter, 'index': it['index'],
                'date': (lambda m: f'{int(m.group(1))}.{int(m.group(2))}.{int(m.group(3))}' if m else it['year'])(re.match(r'(\d{4})\.(\d{1,2})\.(\d{1,2})', it['note_title'])),
                'year': it['year'], 'noteTitle': it['note_title'], 'noteId': it['note_id'],
                'excerpt': strip_snippet(body, it['res_id']),
                'thumb': b64(make_thumb(img)),
                'crop': b64(make_face(img, bbox)),
                'face': {'x': round(x1 / w * 100, 2), 'y': round(y1 / h * 100, 2),
                         'w': round((x2 - x1) / w * 100, 2), 'h': round((y2 - y1) / h * 100, 2)},
                'resId': it['res_id'],
            })
        montage_path = os.path.join(OUT, f'montage_{letter}.jpg')
        people.append({'id': letter, 'name': name, 'desc': desc, 'avatar': avatar,
                       'count': info['photos'], 'shown': len(items),
                       'diaryCount': len({it['note_id'] for it in info['items']}),
                       'montage': b64(open(montage_path, 'rb').read()),
                       'years': sorted({it['year'] for it in items})})
        print(letter, 'entries', len(items), flush=True)

    data = {'people': people, 'entries': entries}
    json.dump(data, open(os.path.join(DEST, 'data.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('json bytes', os.path.getsize(os.path.join(DEST, 'data.json')), 'entries', len(entries))


if __name__ == '__main__':
    main()
