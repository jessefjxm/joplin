# -*- coding: utf-8 -*-
"""Build the local data set for the Joplin 人物相册 plugin from the face-pilot output.

Outputs (under work/people-plugin/data):
  people.json
  covers/<letter>.jpg       (list avatar, 160px)
  thumbs/<resourceId>.jpg   (wall thumbnail, max 420px)
  faces/<resourceId>.jpg    (face crop, 112px)
Only thumbnails/crops are written here (local plugin data, not synced Joplin resources).
"""
import os, sys, json, re, html, sqlite3, glob
from PIL import Image

ROOT = r'D:\工作综合区\joplin-migration\work'
PILOT = os.path.join(ROOT, 'face-pilot', 'out')
OUT = os.path.join(ROOT, 'people-plugin', 'data')
PROFILE = r'D:\Program\Joplin\JoplinProfile'
LETTERS = list('ABCDEFGH')
THUMB = 420
FACE = 112
COVER = 160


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


def save_jpeg(im, path, quality):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, format='JPEG', quality=quality, optimize=True, progressive=False)


def make_face(im, bbox, size, margin=0.4):
    w, h = im.size
    x1, y1, x2, y2 = bbox
    cx = (x1 + x2) / 2.0; cy = (y1 + y2) / 2.0
    side = max(x2 - x1, y2 - y1) * (1 + 2 * margin)
    sx = max(0, int(cx - side / 2)); sy = max(0, int(cy - side / 2))
    ex = min(w, int(cx + side / 2)); ey = min(h, int(cy + side / 2))
    crop = im.crop((sx, sy, ex, ey)).convert('RGB')
    cw, ch = crop.size
    sc = min(size / cw, size / ch)
    nw, nh = max(1, int(cw * sc)), max(1, int(ch * sc))
    crop = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (size, size), (20, 20, 20))
    canvas.paste(crop, ((size - nw) // 2, (size - nh) // 2))
    return canvas


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    os.makedirs(OUT, exist_ok=True)
    for d in ('thumbs', 'faces', 'covers'):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    clusters = json.load(open(os.path.join(PILOT, 'clusters.json'), encoding='utf-8'))
    mapping = json.load(open(os.path.join(PILOT, 'montage_notes.json'), encoding='utf-8'))
    created = json.load(open(os.path.join(PILOT, 'pilot_created.json'), encoding='utf-8'))
    note_by_cluster = {n['cluster']: n['id'] for n in created['notes'] if n.get('cluster') is not None}
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    c = con.cursor()

    people = []
    entries = []
    for letter in LETTERS:
        info = mapping[letter]
        cidx = info['cluster']
        cl = next(x for x in clusters if x['cluster'] == cidx)
        bbox_by_res = {m['res_id']: m['bbox'] for m in cl['members']}
        items = info['items']
        years = sorted({it['year'] for it in items})
        covers_done = False
        for it in items:
            rid = it['res_id']
            path = glob.glob(os.path.join(PROFILE, 'resources', rid + '.*'))
            if not path:
                print('MISSING resource', rid); continue
            im = Image.open(path[0])
            im.load()
            w, h = im.size
            bbox = bbox_by_res[rid]
            # thumb: downscale only; keep natural aspect for masonry wall
            th = im.convert('RGB').copy()
            th.thumbnail((THUMB, THUMB), Image.Resampling.LANCZOS)
            save_jpeg(th, os.path.join(OUT, 'thumbs', rid + '.jpg'), 72)
            face_im = make_face(im, bbox, FACE)
            save_jpeg(face_im, os.path.join(OUT, 'faces', letter + '_' + rid + '.jpg'), 82)
            if not covers_done:
                save_jpeg(make_face(im, bbox, COVER, 0.35), os.path.join(OUT, 'covers', letter + '.jpg'), 85)
                covers_done = True
            row = c.execute('select title, body from notes where id=?', (it['note_id'],)).fetchone()
            title, body = row if row else (it['note_title'], '')
            date_m = re.match(r'(\d{4})\.(\d{1,2})\.(\d{1,2})', it['note_title'])
            date = f'{int(date_m.group(1))}.{int(date_m.group(2))}.{int(date_m.group(3))}' if date_m else it['year']
            x1, y1, x2, y2 = bbox
            entries.append({
                'person': letter, 'index': it['index'], 'date': date, 'year': it['year'],
                'noteId': it['note_id'], 'noteTitle': it['note_title'],
                'excerpt': strip_snippet(body or '', rid), 'resId': rid,
                'imgW': w, 'imgH': h,
                'face': {'x': round(x1 / w * 100, 2), 'y': round(y1 / h * 100, 2),
                         'w': round((x2 - x1) / w * 100, 2), 'h': round((y2 - y1) / h * 100, 2)},
                'thumb': 'thumbs/' + rid + '.jpg', 'crop': 'faces/' + letter + '_' + rid + '.jpg',
            })
        people.append({
            'id': letter, 'name': '人物 ' + letter, 'pending': True, 'description': '',
            'folder': '', 'hidden': False,
            'count': info['photos'], 'diaryCount': len({it['note_id'] for it in items}),
            'years': years, 'cover': 'covers/' + letter + '.jpg',
            'pilotNoteId': note_by_cluster.get(cidx),
        })
        print(letter, len(items), 'entries', 'cover', covers_done, flush=True)
    con.close()
    data = {'version': 2, 'generatedAt': '2027-01-01', 'folders': [], 'people': people, 'entries': entries}
    json.dump(data, open(os.path.join(OUT, 'people.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('people', len(people), 'entries', len(entries))
    # sizes
    total = 0
    for dp, dn, fn in os.walk(OUT):
        total += sum(os.path.getsize(os.path.join(dp, f)) for f in fn)
    print('data dir bytes', total)


if __name__ == '__main__':
    main()
