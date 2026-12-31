# -*- coding: utf-8 -*-
"""全量把 Joplin 里无损 WebP(VP8L)资源转成有损 WebP q85。

- 仅处理文件头为 VP8L 的 image/webp 资源；已经是有损(VP8)的跳过。
- 与 watcher 的 JPEG>85 -> WebP q85 同样的编码参数：format=WEBP, method=4, quality=85。
- 不改分辨率、不改资源 ID、不改标题（标题保持 xxx.webp）。
- 编码在 ProcessPoolExecutor 里并行；上传用本地 Joplin Data API（同 watcher）。
- 上传前把原无损文件复制到 originals_backup/；绝不永久删除。
- 节省不足 5% 或转换后变大则跳过（不替换）。
- 进度写 progress.jsonl，可续跑。
"""
import concurrent.futures as cf
import io
import json
import os
import shutil
import sqlite3
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageOps

PROFILE = Path(r'D:\Program\Joplin\JoplinProfile')
RES_DIR = PROFILE / 'resources'
SETTINGS = PROFILE / 'settings.json'
DB = PROFILE / 'database.sqlite'
API_BASE = 'http://127.0.0.1:41184'
WORK = Path(__file__).resolve().parent
MANIFEST = WORK / 'manifest.json'
ORIG_DIR = WORK / 'originals_backup'
LOGJSONL = WORK / 'progress.jsonl'
MIN_SAVING = 0.05

Image.MAX_IMAGE_PIXELS = None


def now():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S')


def load_token():
    with open(SETTINGS, encoding='utf-8') as f:
        return json.load(f).get('api.token')


def api_opener():
    return urllib.request.build_opener(urllib.request.ProxyHandler({}))


def api_url(path, token):
    sep = '&' if '?' in path else '?'
    return API_BASE + path + sep + 'token=' + urllib.parse.quote(token)


def api_put(rid, title, data, token):
    boundary = '----JoplinLossyQ85' + uuid.uuid4().hex
    props = {'title': title, 'filename': title, 'mime': 'image/webp'}
    chunks = [
        ('--' + boundary + '\r\n').encode('ascii'),
        b'Content-Disposition: form-data; name="props"\r\nContent-Type: application/json\r\n\r\n',
        json.dumps(props, ensure_ascii=False).encode('utf-8'),
        b'\r\n',
        ('--' + boundary + '\r\n').encode('ascii'),
        b'Content-Disposition: form-data; name="data"; filename="',
        title.encode('utf-8'),
        b'"\r\nContent-Type: image/webp\r\n\r\n',
        data,
        b'\r\n',
        ('--' + boundary + '--\r\n').encode('ascii'),
    ]
    body = b''.join(chunks)
    url = api_url('/resources/' + rid, token)
    last = None
    for attempt in range(1, 5):
        try:
            req = urllib.request.Request(url, data=body, method='PUT', headers={
                'Content-Type': 'multipart/form-data; boundary=' + boundary,
            })
            with api_opener().open(req, timeout=120) as r:
                return r.status, r.read().decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            last = 'HTTP %s: %s' % (e.code, e.read().decode('utf-8', 'replace')[:500])
            if e.code < 500 and e.code != 429:
                break
        except Exception as e:
            last = repr(e)
        time.sleep(1.0 * attempt)
    raise RuntimeError(last or 'API update failed')


def webp_kind(path):
    """Return 'lossless' / 'lossy' / None by scanning RIFF chunks."""
    try:
        with open(path, 'rb') as f:
            head = f.read(65536)
        if head[:4] != b'RIFF' or head[8:12] != b'WEBP':
            return None
        i = 12
        while i + 8 <= len(head):
            tag = head[i:i + 4]
            sz = int.from_bytes(head[i + 4:i + 8], 'little')
            if tag == b'VP8L':
                return 'lossless'
            if tag == b'VP8 ':
                return 'lossy'
            i += 8 + sz + (sz & 1)
        return 'unknown'
    except Exception:
        return None


def db_rows():
    c = sqlite3.connect('file:' + str(DB).replace('\\', '/') + '?mode=ro', uri=True)
    c.row_factory = sqlite3.Row
    rows = c.execute(
        "select id,title,mime,file_extension,size,blob_updated_time,updated_time "
        "from resources where mime='image/webp'").fetchall()
    c.close()
    return [dict(r) for r in rows]


def gather():
    rows = db_rows()
    out = []
    kinds = {}
    for r in rows:
        path = RES_DIR / (r['id'] + '.' + (r['file_extension'] or 'webp'))
        if not path.is_file():
            kinds['missing'] = kinds.get('missing', 0) + 1
            continue
        k = webp_kind(str(path))
        kinds[k] = kinds.get(k, 0) + 1
        if k == 'lossless':
            out.append({'id': r['id'], 'title': r['title'], 'size': r['size'],
                        'path': str(path), 'exists_size': path.stat().st_size})
    json.dump(out, open(MANIFEST, 'w', encoding='utf-8'), ensure_ascii=False)
    print('gather:', len(rows), 'webp rows;', kinds, '; candidates', len(out),
          '; total GB', round(sum(x['exists_size'] for x in out) / 1024 ** 3, 2))


def encode_one(item):
    rid = item['id']
    path = item['path']
    title = item['title']
    try:
        old_size = os.path.getsize(path)
        if webp_kind(path) != 'lossless':
            return {'id': rid, 'status': 'skip', 'reason': 'already-converted-or-not-lossless'}
        with Image.open(path) as opened:
            if opened.format != 'WEBP':
                return {'id': rid, 'status': 'skip', 'reason': 'not-webp'}
            im = opened.copy()
            icc = opened.info.get('icc_profile')
        im = ImageOps.exif_transpose(im)
        w, h = im.size
        if 'A' in im.getbands():
            amin, amax = im.getchannel('A').getextrema()
            if amin == 255:
                im = im.convert('RGB')
            elif im.mode != 'RGBA':
                im = im.convert('RGBA')
        elif im.mode not in ('RGB', 'L'):
            im = im.convert('RGB')
        bio = io.BytesIO()
        kw = {'format': 'WEBP', 'method': 4, 'quality': 85}
        if icc:
            kw['icc_profile'] = icc
        im.save(bio, **kw)
        data = bio.getvalue()
        new_size = len(data)
        if new_size >= old_size * (1.0 - MIN_SAVING):
            return {'id': rid, 'status': 'skip', 'reason': 'not_smaller_enough',
                    'old_size': old_size, 'new_size': new_size}
        return {'id': rid, 'status': 'ok', 'old_size': old_size, 'new_size': new_size,
                'width': w, 'height': h, 'title': title, 'data': data}
    except Exception as e:
        return {'id': rid, 'status': 'error', 'reason': repr(e), 'title': title}


def load_done():
    done = {}
    if LOGJSONL.exists():
        for line in open(LOGJSONL, encoding='utf-8'):
            line = line.strip()
            if not line:
                continue
            try:
                rec = json.loads(line)
            except Exception:
                continue
            if rec.get('status') == 'done':
                done[rec['id']] = rec
    return done


def append_log(rec):
    with open(LOGJSONL, 'a', encoding='utf-8') as f:
        f.write(json.dumps(rec, ensure_ascii=False) + '\n')


def verify_size(rid, expected=None):
    """Read the current DB size for one resource (read-only)."""
    c = sqlite3.connect('file:' + str(DB).replace('\\', '/') + '?mode=ro', uri=True)
    row = c.execute('select size from resources where id=?', (rid,)).fetchone()
    c.close()
    return row[0] if row else None


def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    ap.add_argument('--workers', type=int, default=max(1, min(8, (os.cpu_count() or 4) - 1)))
    ap.add_argument('--gather', action='store_true')
    args = ap.parse_args()
    if args.gather or not MANIFEST.exists():
        gather()
        if args.gather:
            return
    items = json.load(open(MANIFEST, encoding='utf-8'))
    done = load_done()
    todo = []
    for it in items:
        d = done.get(it['id'])
        if d and verify_size(it['id']) == d.get('new_size'):
            continue
        todo.append(it)
    if args.limit:
        todo = todo[:args.limit]
    print('%s start: manifest=%d done=%d todo=%d workers=%d' % (
        now(), len(items), len(done), len(todo), args.workers), flush=True)
    token = load_token()
    ORIG_DIR.mkdir(exist_ok=True)
    stats = {'done': 0, 'skip': 0, 'error': 0, 'old': 0, 'new': 0}
    t0 = time.time()
    batch = 32
    idx = 0
    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        while idx < len(todo):
            chunk = todo[idx:idx + batch]
            idx += len(chunk)
            results = list(ex.map(encode_one, chunk))
            by_id = {it['id']: it for it in chunk}
            for res in results:
                rid = res['id']
                item = by_id[rid]
                if res['status'] == 'skip':
                    stats['skip'] += 1
                    append_log({'id': rid, 'title': res.get('title', ''), 'status': 'skip',
                                'reason': res.get('reason'), 'old_size': res.get('old_size'),
                                'new_size': res.get('new_size'), 'ts': now()})
                    continue
                if res['status'] == 'error':
                    stats['error'] += 1
                    append_log({'id': rid, 'title': res.get('title', ''), 'status': 'error',
                                'reason': res.get('reason'), 'ts': now()})
                    print('ERROR encode', rid, res.get('reason'), flush=True)
                    continue
                # success encode; backup original first
                orig = ORIG_DIR / (rid + '.webp')
                try:
                    if not orig.exists():
                        shutil.copy2(item['path'], orig)
                    if orig.stat().st_size != res['old_size']:
                        raise RuntimeError('backup size mismatch')
                    status, txt = api_put(rid, res['title'], res['data'], token)
                    newsize = verify_size(rid)
                    for _ in range(5):
                        if newsize == res['new_size']:
                            break
                        time.sleep(0.2)
                        newsize = verify_size(rid)
                    if status != 200 or (newsize is not None and newsize != res['new_size']):
                        raise RuntimeError('verify failed status=%s db_size=%s expected=%s txt=%s' % (
                            status, newsize, res['new_size'], txt[:200]))
                    stats['done'] += 1
                    stats['old'] += res['old_size']
                    stats['new'] += res['new_size']
                    append_log({'id': rid, 'title': res['title'], 'status': 'done',
                                'old_size': res['old_size'], 'new_size': res['new_size'],
                                'width': res.get('width'), 'height': res.get('height'),
                                'ts': now()})
                except Exception as e:
                    stats['error'] += 1
                    append_log({'id': rid, 'title': res.get('title', ''), 'status': 'error',
                                'reason': repr(e), 'ts': now()})
                    print('ERROR upload', rid, repr(e), flush=True)
            if idx % 256 < batch:
                el = time.time() - t0
                rate = stats['done'] / el if el > 0 else 0
                left = (len(todo) - idx) / rate / 60 if rate > 0 else -1
                print('%s progress %d/%d done=%d skip=%d err=%d old=%.1fMB new=%.1fMB rate=%.2f/s eta=%.1fmin' % (
                    now(), idx, len(todo), stats['done'], stats['skip'], stats['error'],
                    stats['old'] / 1048576, stats['new'] / 1048576, rate, left), flush=True)
    summary = {'finished': now(), 'manifest': len(items), 'processed': len(todo), **stats,
               'elapsed_sec': round(time.time() - t0, 1)}
    json.dump(summary, open(WORK / 'summary.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('SUMMARY', json.dumps(summary, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
