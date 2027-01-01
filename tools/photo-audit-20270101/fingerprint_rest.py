# -*- coding: utf-8 -*-
"""Fingerprint remaining Joplin image resources (not covered by the same-dimension subset)."""
import os, sys, json, time, warnings
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = None
warnings.filterwarnings('ignore')
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'


def feat(path):
    try:
        with Image.open(path) as im:
            try:
                im.draft('RGB', (128, 128))
            except Exception:
                pass
            im = ImageOps.exif_transpose(im)
            if getattr(im, 'is_animated', False):
                im.seek(0)
            if im.mode in ('RGBA', 'LA', 'P', 'PA'):
                im = im.convert('RGBA')
                bg = Image.new('RGB', im.size, (255, 255, 255))
                bg.paste(im, mask=im.split()[-1])
                rgb = bg
            else:
                rgb = im.convert('RGB')
            small = rgb.resize((32, 32), Image.Resampling.BOX)
            gray = rgb.convert('L').resize((64, 64), Image.Resampling.BOX)
            return small.tobytes(), gray.tobytes(), None
    except Exception as e:
        return None, None, f'{type(e).__name__}: {e}'


def work(item):
    i, path = item
    sm, gy, err = feat(path)
    return i, sm, gy, err


def main():
    res = json.load(open(os.path.join(OUT, 'res_dims.json'), encoding='utf-8'))
    done = {r['id'] for r in json.load(open(os.path.join(OUT, 'res_fp_list.json'), encoding='utf-8'))}
    items = [r for r in res if r['id'] not in done and r['mime'] and r['mime'].startswith('image/') and r['mime'] != 'image/svg+xml']
    print('rest resources', len(items), flush=True)
    n = len(items)
    rgb = np.zeros((n, 32 * 32 * 3), dtype=np.uint8)
    gray = np.zeros((n, 64 * 64), dtype=np.uint8)
    errs = []
    t0 = time.time()
    with Pool(12) as pool:
        for k, (i, sm, gy, err) in enumerate(pool.imap_unordered(work, [(i, it['file']) for i, it in enumerate(items)], chunksize=8)):
            if err:
                errs.append([i, items[i]['id'], items[i]['title'], err])
            else:
                rgb[i] = np.frombuffer(sm, dtype=np.uint8)
                gray[i] = np.frombuffer(gy, dtype=np.uint8)
            if (k + 1) % 500 == 0 or k + 1 == n:
                print(f'rest: {k+1}/{n} ({time.time()-t0:.0f}s) errors={len(errs)}', flush=True)
    np.save(os.path.join(OUT, 'res_rest_rgb32.npy'), rgb)
    np.save(os.path.join(OUT, 'res_rest_gray64.npy'), gray)
    json.dump(items, open(os.path.join(OUT, 'res_rest_list.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    json.dump(errs, open(os.path.join(OUT, 'res_rest_errors.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('done', round(time.time() - t0, 1), 'errors', len(errs), flush=True)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
