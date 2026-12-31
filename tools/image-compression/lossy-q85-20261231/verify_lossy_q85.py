# -*- coding: utf-8 -*-
"""核对无损 WebP -> 有损 q85 全量转换结果（只读）。"""
import json
import os
import sqlite3
from pathlib import Path

from lossy_q85_full import DB, RES_DIR, WORK, MANIFEST, LOGJSONL, ORIG_DIR, webp_kind


def main():
    c = sqlite3.connect('file:' + str(DB).replace('\\', '/') + '?mode=ro', uri=True)
    manifest = json.load(open(MANIFEST, encoding='utf-8'))
    done, skip, err = {}, {}, []
    for line in open(LOGJSONL, encoding='utf-8'):
        line = line.strip()
        if not line:
            continue
        r = json.loads(line)
        if r['status'] == 'done':
            done[r['id']] = r
        elif r['status'] == 'skip':
            skip[r['id']] = r
        else:
            err.append(r)
    bad = []
    tot_old = tot_new = 0
    for rid, r in done.items():
        row = c.execute('select mime,size,file_extension,title from resources where id=?', (rid,)).fetchone()
        p = RES_DIR / (rid + '.webp')
        ok = True
        if not row or row[0] != 'image/webp' or row[1] != r['new_size'] or row[2] != 'webp':
            ok = False
        if not p.is_file() or p.stat().st_size != r['new_size']:
            ok = False
        if webp_kind(str(p)) == 'lossless':
            ok = False
        bp = ORIG_DIR / (rid + '.webp')
        if not bp.is_file() or bp.stat().st_size != r['old_size'] or webp_kind(str(bp)) != 'lossless':
            ok = False
        if not ok:
            bad.append(rid)
        tot_old += r['old_size']
        tot_new += r['new_size']
    # remaining lossless in resources
    rem_lossless = []
    rem_size = 0
    for fn in os.listdir(RES_DIR):
        if not fn.endswith('.webp'):
            continue
        p = RES_DIR / fn
        try:
            if webp_kind(str(p)) == 'lossless':
                rid = fn[:-5]
                row = c.execute('select size from resources where id=?', (rid,)).fetchone()
                if row:
                    rem_lossless.append(rid)
                    rem_size += p.stat().st_size
        except Exception:
            pass
    print(json.dumps({
        'manifest': len(manifest),
        'done': len(done), 'skip': len(skip), 'errors': len(err),
        'bad': len(bad), 'bad_sample': bad[:10],
        'done_old_MB': round(tot_old / 1048576, 2),
        'done_new_MB': round(tot_new / 1048576, 2),
        'saved_MB': round((tot_old - tot_new) / 1048576, 2),
        'ratio_pct': round(tot_new / tot_old * 100, 2) if tot_old else None,
        'remaining_lossless_in_resources': len(rem_lossless),
        'remaining_lossless_MB': round(rem_size / 1048576, 2),
        'errors_detail': err[:5],
    }, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
