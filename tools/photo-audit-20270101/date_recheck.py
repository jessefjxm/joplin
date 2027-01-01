# -*- coding: utf-8 -*-
"""按片日期复查：未找到的 xxxx年照片记录 照片，对照同日 Joplin 笔记资源（允许 90/180/270 度旋转）。"""
import os, sys, json, re, csv, sqlite3, collections, time, datetime
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageOps
Image.MAX_IMAGE_PIXELS = None

OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
PROFILE = r'D:\Program\Joplin\JoplinProfile'
ROOT = r'D:\Picutres'
YEAR_RE = re.compile(r'^(20\d{2})年照片记录$')


def load_unmatched():
    rows = list(csv.DictReader(open(os.path.join(OUT, 'audit-all.csv'), encoding='utf-8-sig')))
    out = []
    for r in rows:
        top = r['path'].split('\\')[0]
        if YEAR_RE.match(top) and r['status'] != '在笔记中':
            out.append(r)
    return out


def photo_date(path, rel):
    """Return (date string or '', source of date)."""
    try:
        with Image.open(os.path.join(ROOT, rel)) as im:
            ex = im.getexif()
            for tag in (36867, 36868, 306):
                v = ex.get(tag)
                if isinstance(v, str):
                    m = re.match(r'(\d{4}):(\d{2}):(\d{2})', v)
                    if m:
                        y, mo, d = map(int, m.groups())
                        if 1990 <= y <= 2030 and 1 <= mo <= 12 and 1 <= d <= 31:
                            return f'{y:04d}-{mo:02d}-{d:02d}', f'exif{tag}'
    except Exception:
        pass
    base = os.path.basename(rel)
    for pat in (r'(20\d{2})(\d{2})(\d{2})', r'(20\d{2})[-_.](\d{2})[-_.](\d{2})'):
        m = re.search(pat, base)
        if m:
            try:
                y, mo, d = map(int, m.groups())
                if 1990 <= y <= 2030 and 1 <= mo <= 12 and 1 <= d <= 31:
                    return f'{y:04d}-{mo:02d}-{d:02d}', 'filename'
            except Exception:
                pass
    for part in rel.split('\\')[1:]:
        m = re.match(r'(20\d{2})\.(\d{1,2})\.(\d{1,2})', part)
        if m:
            y, mo, d = map(int, m.groups())
            return f'{y:04d}-{mo:02d}-{d:02d}', 'folder'
    try:
        dt = datetime.datetime.fromtimestamp(os.path.getmtime(os.path.join(ROOT, rel)))
        return f'{dt.year:04d}-{dt.month:02d}-{dt.day:02d}', 'mtime'
    except Exception:
        return '', 'none'


def feat(path):
    """32x32 RGB uint8 array (after EXIF orientation)."""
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
            return np.asarray(rgb.resize((32, 32), Image.Resampling.BOX), dtype=np.uint8)
    except Exception:
        return None


def feat_work(item):
    key, path = item
    a = feat(path)
    return key, (a.tobytes() if a is not None else None)


def norm(a):
    x = a.astype(np.float32).ravel()
    x -= x.mean()
    n = np.linalg.norm(x)
    return x / (n or 1)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    uncon = load_unmatched()
    print('unmatched year-folder photos:', len(uncon), flush=True)
    # notes by date
    con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
    c = con.cursor()
    pat = re.compile(r':/([0-9a-f]{32})')
    notes = collections.defaultdict(list)
    res_title = {}
    for rid, title in c.execute('select id,title from resources'):
        res_title[rid] = title
    for nid, title, body in c.execute('select id,title,body from notes where deleted_time=0'):
        m = re.match(r'(\d{4})\.(\d{1,2})\.(\d{1,2})', title)
        if not m:
            continue
        y, mo, d = map(int, m.groups())
        ids = list(dict.fromkeys(pat.findall(body or '')))
        if ids:
            notes[f'{y:04d}-{mo:02d}-{d:02d}'].append({'note': nid, 'title': title, 'ids': ids})
    con.close()
    print('dated notes with images:', len(notes), flush=True)

    # dates for sources
    sources = []
    date_src = collections.Counter()
    for r in uncon:
        d, how = photo_date(None, r['path'])
        date_src[how] += 1
        sources.append({'path': r['path'], 'date': d, 'date_how': how, 'status': r['status']})
    print('date sources:', dict(date_src), flush=True)

    # candidate note resources for d-1,d,d+1
    cand_notes = {}
    cand_rids = set()
    for i, s in enumerate(sources):
        d = s['date']
        if not d:
            continue
        try:
            base = datetime.date.fromisoformat(d)
        except Exception:
            continue
        ns = []
        for delta in (-1, 0, 1):
            dd = (base + datetime.timedelta(days=delta)).isoformat()
            ns.extend(notes.get(dd, []))
        cand_notes[i] = ns
        for n in ns:
            cand_rids.update(n['ids'])
    print('candidate resources from same-date (+/-1) notes:', len(cand_rids), flush=True)

    # feature extraction for sources and candidate resources
    t0 = time.time()
    src_items = [(i, os.path.join(ROOT, s['path'])) for i, s in enumerate(sources)]
    res_paths = []
    for rid in cand_rids:
        found = None
        for ext in ('jpg', 'webp', 'png', 'JPG', 'jpeg', 'gif', 'webp'):
            p = os.path.join(PROFILE, 'resources', f'{rid}.{ext}')
            if os.path.exists(p):
                found = p
                break
        if found:
            res_paths.append((rid, found))
    with Pool(12) as pool:
        sf = dict(pool.map(feat_work, src_items, chunksize=16))
        rf = dict(pool.map(feat_work, res_paths, chunksize=16))
    print('features done', round(time.time() - t0, 1), 's, res feat', len(rf), flush=True)

    # compare
    res_norm = {}
    for rid, b in rf.items():
        if b is None:
            continue
        a = np.frombuffer(b, dtype=np.uint8).reshape(32, 32, 3)
        res_norm[rid] = [norm(np.rot90(a, k)) for k in range(4)]
    results = []
    for i, s in enumerate(sources):
        rec = {'path': s['path'], 'date': s['date'], 'date_how': s['date_how'], 'status': s['status'],
               'note_count': 0, 'best': None, 'title_hit': None}
        b = sf.get(i)
        ns = cand_notes.get(i, [])
        rec['note_count'] = len(ns)
        if b is None or not ns:
            results.append(rec)
            continue
        a = np.frombuffer(b, dtype=np.uint8).reshape(32, 32, 3)
        q = [norm(np.rot90(a, k)) for k in range(4)]
        best = (-2.0, None)
        for n in ns:
            for rid in n['ids']:
                if rid not in res_norm:
                    continue
                for rv in res_norm[rid]:
                    for qv in q:
                        v = float(qv @ rv)
                        if v > best[0]:
                            best = (v, rid)
            # title hit in same-date note
            base_stem = os.path.splitext(os.path.basename(s['path']))[0].lower()
            for rid in n['ids']:
                if os.path.splitext(res_title.get(rid, ''))[0].lower() == base_stem:
                    rec['title_hit'] = rid
        rec['best'] = {'corr': round(best[0], 5), 'res_id': best[1],
                       'res_title': res_title.get(best[1]) if best[1] else None} if best[1] else None
        results.append(rec)
        if (i + 1) % 500 == 0 or i + 1 == len(sources):
            print(f'compared {i+1}/{len(sources)}', flush=True)

    json.dump(results, open(os.path.join(OUT, 'date_recheck.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    have_note = sum(1 for r in results if r['note_count'])
    print('with same-date note:', have_note, '/', len(results))
    for th in (0.99, 0.98, 0.95, 0.9, 0.85, 0.8):
        print('best corr>=', th, sum(1 for r in results if r['best'] and r['best']['corr'] >= th))
    print('title hit in same-date note:', sum(1 for r in results if r['title_hit']))
    # suspicious matches
    sus = [r for r in results if r['best'] and r['best']['corr'] >= 0.9]
    sus.sort(key=lambda r: -r['best']['corr'])
    print('top candidates:')
    for r in sus[:20]:
        print(' ', r['path'], '->', r['best'])
    # no note dates summary
    by_year = collections.Counter(r['path'].split('\\')[0] for r in results if not r['note_count'])
    print('no same-date note by year:', dict(by_year))


if __name__ == '__main__':
    main()
