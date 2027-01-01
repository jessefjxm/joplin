# -*- coding: utf-8 -*-
"""Scan dimensions of source photos in D:\\Picutres and Joplin resources."""
import os, sys, json, time, sqlite3, warnings
from multiprocessing import Pool
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
warnings.filterwarnings('ignore')

ROOT = r'D:\Picutres'
PROFILE = r'D:\Program\Joplin\JoplinProfile'
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
IMG_EXT = {'.jpg', '.jpeg', '.png', '.webp', '.jfif', '.gif', '.nef', '.arw', '.psd', '.bmp', '.tif', '.tiff'}


def get_dims(path):
    try:
        with Image.open(path) as im:
            w, h = im.size
            try:
                o = im.getexif().get(274, 1)
            except Exception:
                o = 1
            if o in (5, 6, 7, 8):
                w, h = h, w
            return w, h, None
    except Exception as e:
        return 0, 0, f'{type(e).__name__}: {e}'


def work(item):
    i, path = item
    w, h, err = get_dims(path)
    return i, w, h, err


def main():
    os.makedirs(OUT, exist_ok=True)
    srcs = []
    for dp, dn, fn in os.walk(ROOT):
        for f in fn:
            if os.path.splitext(f)[1].lower() in IMG_EXT:
                p = os.path.join(dp, f)
                srcs.append({'rel': os.path.relpath(p, ROOT), 'file': p})
    srcs.sort(key=lambda x: x['rel'])
    print('sources', len(srcs), flush=True)

    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    rows = con.execute('select id,title,file_extension,mime,size from resources').fetchall()
    con.close()
    res = []
    missing = 0
    for rid, title, ext, mime, size in rows:
        p = os.path.join(PROFILE, 'resources', f'{rid}.{ext}')
        if not os.path.exists(p):
            missing += 1
        res.append({'id': rid, 'title': title, 'ext': ext, 'mime': mime, 'size': size, 'file': p})
    res.sort(key=lambda x: x['id'])
    print('resources', len(res), 'missing files', missing, flush=True)

    for name, items in (('src', srcs), ('res', res)):
        t0 = time.time()
        with Pool(12) as pool:
            results = pool.map(work, [(i, it['file']) for i, it in enumerate(items)], chunksize=32)
        errs = 0
        for i, w, h, err in results:
            items[i]['w'] = w
            items[i]['h'] = h
            if err:
                items[i]['err'] = err
                errs += 1
        print(name, 'done in', round(time.time() - t0, 1), 's, errors', errs, flush=True)
    json.dump(srcs, open(os.path.join(OUT, 'src_dims.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(res, open(os.path.join(OUT, 'res_dims.json'), 'w', encoding='utf-8'), ensure_ascii=False)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
