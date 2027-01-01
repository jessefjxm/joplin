# -*- coding: utf-8 -*-
"""Compute 32x32 RGB / 64x64 gray fingerprints for source photos and matching-candidate Joplin resources."""
import os, sys, json, time, warnings, collections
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


def run(items, name):
    n = len(items)
    rgb = np.zeros((n, 32 * 32 * 3), dtype=np.uint8)
    gray = np.zeros((n, 64 * 64), dtype=np.uint8)
    errs = []
    t0 = time.time()
    with Pool(12) as pool:
        for k, (i, sm, gy, err) in enumerate(pool.imap_unordered(work, [(i, it['file']) for i, it in enumerate(items)], chunksize=8)):
            if err:
                errs.append([i, items[i].get('rel') or items[i].get('id'), err])
            else:
                rgb[i] = np.frombuffer(sm, dtype=np.uint8)
                gray[i] = np.frombuffer(gy, dtype=np.uint8)
            if (k + 1) % 500 == 0 or k + 1 == n:
                print(f'{name}: {k+1}/{n} ({time.time()-t0:.0f}s) errors={len(errs)}', flush=True)
    np.save(os.path.join(OUT, f'{name}_rgb32.npy'), rgb)
    np.save(os.path.join(OUT, f'{name}_gray64.npy'), gray)
    json.dump(errs, open(os.path.join(OUT, f'{name}_errors.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(name, 'done', round(time.time() - t0, 1), 's errors', len(errs), flush=True)


def main():
    srcs = json.load(open(os.path.join(OUT, 'src_dims.json'), encoding='utf-8'))
    res = json.load(open(os.path.join(OUT, 'res_dims.json'), encoding='utf-8'))
    src_dims = {(s['w'], s['h']) for s in srcs if s['w']}
    # resources whose dims match any source dims
    res_sub = [r for r in res if r['w'] and (r['w'], r['h']) in src_dims]
    json.dump(res_sub, open(os.path.join(OUT, 'res_fp_list.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('src', len(srcs), 'res_sub', len(res_sub), flush=True)
    run(srcs, 'src')
    run(res_sub, 'res')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
