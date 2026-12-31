# -*- coding: utf-8 -*-
"""Incremental Plan-B image compressor for Joplin resources.

Runs as a daemon on this Windows PC:
- scans local Joplin resources after sync completion and every 10 minutes;
- compresses new/changed images (JPEG>85q -> WebP 85, PNG -> lossless WebP);
- leaves resolution, animated images, low-quality JPEGs, unsupported formats alone;
- updates the same Joplin resource through the Web Clipper Data API;
- optionally recycles superseded original files when the Recycle Bin has room.

No permanent deletes: originals go to the Windows Recycle Bin via a helper.
"""
import ctypes
import hashlib
import io
import json
import msvcrt
import os
import re
import sqlite3
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageOps

Image.MAX_IMAGE_PIXELS = None
HERE = Path(__file__).resolve().parent
PROFILE = Path(r'D:\Program\Joplin\JoplinProfile')
RES_DIR = PROFILE / 'resources'
DB = PROFILE / 'database.sqlite'
SETTINGS = PROFILE / 'settings.json'
SYNC_LOG = PROFILE / 'log.txt'
STATE_FILE = HERE / 'state.json'
LOG_FILE = HERE / 'watcher.log'
LOCK_FILE = HERE / 'watcher.lock'
RECYCLE_LIST = HERE / 'recycle-list.txt'
RECYCLE_PS1 = HERE / 'recycle_files.ps1'
API_BASE = 'http://127.0.0.1:41184'
ACTIVE_START = 8
ACTIVE_END = 24
SCAN_INTERVAL = 600
MIN_SAVING = 0.05
RECYCLE_GUARD_BYTES = 82 * 1024 ** 3
POWERSHELL = r'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe'
CREATE_NO_WINDOW = 0x08000000

STD = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55,
       14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
       18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92,
       49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99]


def _scaled_table(q):
    s = 5000 / q if q < 50 else 200 - 2 * q
    return [min(255, max(1, (v * s + 50) // 100)) for v in STD]


TABLES = {q: _scaled_table(q) for q in range(1, 101)}


def log(msg):
    line = '%s %s' % (datetime.now().strftime('%Y-%m-%d %H:%M:%S'), msg)
    try:
        with open(LOG_FILE, 'a', encoding='utf-8') as f:
            f.write(line + '\n')
    except Exception:
        pass
    try:
        if sys.stdout and not sys.stdout.closed:
            print(line, flush=True)
    except Exception:
        pass


def load_token():
    try:
        with open(SETTINGS, encoding='utf-8') as f:
            return json.load(f).get('api.token')
    except Exception:
        return None


def api_opener():
    # Do not send localhost requests through an HTTP proxy configured for web access.
    return urllib.request.build_opener(urllib.request.ProxyHandler({}))


def api_url(path, token):
    sep = '&' if '?' in path else '?'
    return API_BASE + path + sep + 'token=' + urllib.parse.quote(token)


def api_ping(token):
    try:
        req = urllib.request.Request(api_url('/ping', token))
        with api_opener().open(req, timeout=10) as r:
            return r.status == 200
    except Exception:
        return False


def api_put_resource(rid, props, filename, data, token):
    boundary = '----JoplinAutoCompress' + uuid.uuid4().hex
    chunks = []
    chunks.append(('--' + boundary + '\r\n').encode('ascii'))
    chunks.append(b'Content-Disposition: form-data; name="props"\r\n')
    chunks.append(b'Content-Type: application/json\r\n\r\n')
    chunks.append(json.dumps(props, ensure_ascii=False).encode('utf-8'))
    chunks.append(b'\r\n')
    chunks.append(('--' + boundary + '\r\n').encode('ascii'))
    chunks.append(b'Content-Disposition: form-data; name="data"; filename="')
    chunks.append(filename.encode('utf-8'))
    chunks.append(b'"\r\nContent-Type: image/webp\r\n\r\n')
    chunks.append(data)
    chunks.append(b'\r\n')
    chunks.append(('--' + boundary + '--\r\n').encode('ascii'))
    body = b''.join(chunks)
    url = api_url('/resources/' + rid, token)
    last = None
    for attempt in range(1, 5):
        try:
            req = urllib.request.Request(url, data=body, method='PUT', headers={
                'Content-Type': 'multipart/form-data; boundary=' + boundary,
            })
            with api_opener().open(req, timeout=120) as r:
                txt = r.read().decode('utf-8', 'replace')
                return r.status, txt
        except urllib.error.HTTPError as e:
            last = 'HTTP %s: %s' % (e.code, e.read().decode('utf-8', 'replace')[:500])
            if e.code < 500 and e.code != 429:
                break
        except Exception as e:
            last = repr(e)
        time.sleep(1.0 * attempt)
    raise RuntimeError(last or 'API update failed')


def db_connect():
    con = sqlite3.connect('file:' + DB.as_posix() + '?mode=ro', uri=True, timeout=30)
    con.row_factory = sqlite3.Row
    con.execute('PRAGMA busy_timeout=30000')
    return con


def image_rows():
    con = db_connect()
    try:
        return [dict(r) for r in con.execute(
            "SELECT id,title,mime,file_extension,size,blob_updated_time,updated_time "
            "FROM resources WHERE mime LIKE 'image/%'")]
    finally:
        con.close()


def all_rows():
    con = db_connect()
    try:
        return [dict(r) for r in con.execute(
            "SELECT id,title,mime,file_extension,size,blob_updated_time,updated_time "
            "FROM resources")]
    finally:
        con.close()


def current_filename(row):
    return row['id'] + ('.' + row['file_extension'] if row.get('file_extension') else '')


def current_path(row):
    return RES_DIR / current_filename(row)


def signature(row):
    return '%s|%s|%s|%s' % (row.get('blob_updated_time'), row.get('size'),
                            row.get('mime'), row.get('file_extension'))


def load_state():
    if STATE_FILE.exists():
        try:
            with open(STATE_FILE, encoding='utf-8') as f:
                st = json.load(f)
            if isinstance(st, dict) and isinstance(st.get('resources'), dict):
                return st
        except Exception:
            log('state file unreadable; starting a new one')
    return {'version': 1, 'resources': {}}


def save_state(st):
    st['updated_at'] = datetime.now().isoformat(timespec='seconds')
    tmp = STATE_FILE.with_suffix('.json.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(st, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, STATE_FILE)


def estimate_jpeg_quality(im):
    qt = getattr(im, 'quantization', None)
    if not qt:
        return None
    actual = qt.get(0) or next(iter(qt.values()))
    if len(actual) < 64:
        return None
    actual = list(actual[:64])
    best, best_d = None, 10 ** 9
    for q, t in TABLES.items():
        d = sum(abs(a - b) for a, b in zip(actual, t))
        if d < best_d:
            best, best_d = q, d
    return best


def compress_data(src, title, rid):
    """Return a Plan-B result with data bytes when accepted."""
    result = {'status': 'skipped'}
    try:
        src_size = os.path.getsize(src)
    except Exception as e:
        return {'status': 'error', 'reason': 'stat: ' + repr(e)}
    try:
        with Image.open(src) as opened:
            actual = opened.format or ''
            anim = bool(getattr(opened, 'is_animated', False)) or int(getattr(opened, 'n_frames', 1) or 1) > 1
            quality = None
            if actual == 'JPEG':
                quality = estimate_jpeg_quality(opened)
            if anim:
                return {'status': 'skipped', 'reason': 'animated/multiframe', 'actual_format': actual}
            if actual == 'JPEG':
                if quality is None:
                    return {'status': 'skipped', 'reason': 'jpeg_quality_unknown', 'actual_format': actual}
                if quality <= 85:
                    return {'status': 'skipped', 'reason': 'jpeg_quality<=85', 'actual_format': actual,
                            'quality_est': quality}
                qout = 85
                lossless = False
            elif actual == 'PNG':
                qout = 100
                lossless = True
            else:
                return {'status': 'skipped', 'reason': 'format ' + actual, 'actual_format': actual}
            icc = opened.info.get('icc_profile')
            w, h = opened.size
            im = ImageOps.exif_transpose(opened)
            im.load()
            if actual == 'JPEG':
                if im.mode != 'RGB':
                    im = im.convert('RGB')
            else:
                if im.mode == 'P':
                    im = im.convert('RGBA' if 'transparency' in im.info else 'RGB')
                elif im.mode in ('LA', 'PA', 'RGBA'):
                    im = im.convert('RGBA')
                elif im.mode not in ('RGB', 'L'):
                    im = im.convert('RGB')
            bio = io.BytesIO()
            kwargs = {'format': 'WEBP', 'method': 4, 'quality': qout}
            if lossless:
                kwargs['lossless'] = True
                kwargs['exact'] = True
            if icc:
                kwargs['icc_profile'] = icc
            im.save(bio, **kwargs)
            data = bio.getvalue()
            if len(data) >= src_size * (1.0 - MIN_SAVING):
                return {'status': 'skipped', 'reason': 'not_smaller_enough', 'actual_format': actual,
                        'quality_est': quality, 'width': w, 'height': h, 'new_bytes': len(data)}
            title = title or (rid + '.webp')
            stem = os.path.splitext(title)[0] or rid
            new_name = stem + '.webp'
            return {'status': 'compressed', 'actual_format': actual, 'quality_est': quality,
                    'lossless': lossless, 'width': w, 'height': h, 'orig_bytes': src_size,
                    'new_bytes': len(data), 'data': data, 'title_new': new_name,
                    'filename_new': new_name}
    except Exception as e:
        return {'status': 'error', 'reason': repr(e)}


def fresh_row(rid, expected_size=None, tries=30):
    for _ in range(tries):
        try:
            con = db_connect()
            try:
                row = con.execute(
                    'SELECT id,title,mime,file_extension,size,blob_updated_time,updated_time '
                    'FROM resources WHERE id=?', (rid,)).fetchone()
            finally:
                con.close()
            if row:
                row = dict(row)
                if row.get('mime') == 'image/webp' and (expected_size is None or row.get('size') == expected_size):
                    return row
        except Exception:
            pass
        time.sleep(0.2)
    return None


def update_state_for(row, st, status, **extra):
    entry = {
        'sig': signature(row),
        'blob_updated_time': row.get('blob_updated_time'),
        'size': row.get('size'),
        'mime': row.get('mime'),
        'file_extension': row.get('file_extension'),
        'status': status,
        'processed_at': datetime.now().isoformat(timespec='seconds'),
    }
    entry.update(extra)
    st['resources'][row['id']] = entry


def baseline():
    st = load_state()
    rows = image_rows()
    n = 0
    for row in rows:
        if row['id'] in st['resources']:
            continue
        p = current_path(row)
        if not p.is_file():
            continue
        update_state_for(row, st, 'baseline')
        n += 1
    save_state(st)
    log('baseline: %d current image resources recorded, total state %d' % (n, len(st['resources'])))


def scan_once():
    token = load_token()
    if not token or not api_ping(token):
        log('scan skipped: Joplin Web Clipper API unavailable')
        return 0
    st = load_state()
    rows = image_rows()
    candidates = []
    for row in rows:
        if row['id'] in st['resources'] and st['resources'][row['id']].get('sig') == signature(row):
            continue
        p = current_path(row)
        if not p.is_file():
            continue
        candidates.append(row)
    log('scan: %d image resources, %d new/changed candidates' % (len(rows), len(candidates)))
    compressed = 0
    skipped = 0
    errors = 0
    for row in candidates:
        p = current_path(row)
        if row.get('mime') == 'image/webp':
            update_state_for(row, st, 'skipped', reason='already webp')
            skipped += 1
            continue
        result = compress_data(str(p), row.get('title'), row['id'])
        if result.get('status') != 'compressed':
            reason = result.get('reason', 'unknown')
            update_state_for(row, st, 'error' if result.get('status') == 'error' else 'skipped', reason=reason)
            if result.get('status') == 'error':
                errors += 1
                log('ERROR %s %s: %s' % (row['id'], row.get('title'), reason))
            else:
                skipped += 1
            save_state(st)
            continue
        try:
            status, txt = api_put_resource(row['id'], {
                'title': result['title_new'],
                'filename': result['filename_new'],
                'mime': 'image/webp',
            }, result['filename_new'], result['data'], token)
            new_row = fresh_row(row['id'], result['new_bytes'])
            if not new_row:
                raise RuntimeError('API returned %s but the updated row was not visible' % status)
            old_size = row.get('size')
            update_state_for(new_row, st, 'compressed', old_size=old_size,
                             old_mime=row.get('mime'), new_bytes=result['new_bytes'])
            compressed += 1
            log('COMPRESSED %s %s: %s -> %s bytes' % (
                row['id'], row.get('title'), old_size, result['new_bytes']))
        except Exception as e:
            # Leave the old state untouched so the next scan retries this resource.
            errors += 1
            log('UPDATE ERROR %s %s: %s' % (row['id'], row.get('title'), repr(e)))
        save_state(st)
    save_state(st)
    log('scan done: compressed=%d skipped=%d errors=%d' % (compressed, skipped, errors))
    # Housekeeping only after a scan, and only if the Recycle Bin has room.
    try:
        cleanup_superseded_originals()
    except Exception as e:
        log('housekeeping error: ' + repr(e))
    return compressed


def get_recycle_size():
    try:
        class SHQUERYRBINFO(ctypes.Structure):
            _fields_ = [('cbSize', ctypes.c_uint32),
                        ('i64Size', ctypes.c_longlong),
                        ('i64NumItems', ctypes.c_longlong)]
        info = SHQUERYRBINFO()
        info.cbSize = ctypes.sizeof(SHQUERYRBINFO)
        func = ctypes.windll.shell32.SHQueryRecycleBinW
        func.argtypes = [ctypes.c_wchar_p, ctypes.POINTER(SHQUERYRBINFO)]
        func.restype = ctypes.c_long
        rc = func('D:\\', ctypes.byref(info))
        if rc == 0:
            return int(info.i64Size)
    except Exception:
        pass
    return None


def cleanup_superseded_originals():
    rows = all_rows()
    byid = {r['id']: r for r in rows}
    try:
        files = os.listdir(RES_DIR)
    except Exception:
        return
    old = []
    total = 0
    for f in files:
        stem, ext = os.path.splitext(f)
        if ext.lower() == '.crypted':
            continue
        row = byid.get(stem)
        if not row:
            continue
        cur = current_filename(row)
        if not cur or f == cur:
            continue
        if not (RES_DIR / cur).is_file():
            # Never remove the only visible copy.
            continue
        p = RES_DIR / f
        try:
            sz = p.stat().st_size
        except Exception:
            continue
        old.append(str(p))
        total += sz
    if not old:
        return
    recycle_size = get_recycle_size()
    if recycle_size is None:
        log('housekeeping skipped: could not query Recycle Bin')
        return
    if recycle_size + total > RECYCLE_GUARD_BYTES:
        log('housekeeping skipped: Recycle Bin %0.2fGB + old %0.2fGB exceeds guard %0.2fGB' % (
            recycle_size / 1024 ** 3, total / 1024 ** 3, RECYCLE_GUARD_BYTES / 1024 ** 3))
        return
    with open(RECYCLE_LIST, 'w', encoding='utf-8') as f:
        for p in old:
            f.write(p + '\n')
    try:
        r = subprocess.run([POWERSHELL, '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                            str(RECYCLE_PS1), '-ListPath', str(RECYCLE_LIST)],
                           capture_output=True, text=True, timeout=900,
                           creationflags=CREATE_NO_WINDOW, cwd=str(HERE))
        out = (r.stdout or '').strip()[-500:]
        err = (r.stderr or '').strip()[-500:]
        log('housekeeping recycler exit=%s out=%s err=%s' % (r.returncode, out, err))
    except Exception as e:
        log('housekeeping recycler failed: ' + repr(e))


def is_active_hour():
    h = datetime.now().hour
    return ACTIVE_START <= h < ACTIVE_END


def check_sync_log(offset):
    try:
        st = SYNC_LOG.stat()
    except Exception:
        return offset, False
    size = st.st_size
    if size < offset:
        offset = 0
    if size == offset:
        return size, False
    try:
        with open(SYNC_LOG, 'rb') as f:
            f.seek(offset)
            data = f.read()
    except Exception:
        return offset, False
    text = data.decode('utf-8', 'replace')
    return size, ('Sync: finished' in text)


def daemon():
    lock_fh = open(LOCK_FILE, 'a+')
    try:
        lock_fh.seek(0)
        msvcrt.locking(lock_fh.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        log('daemon already running')
        return
    log('daemon started pid=%s' % os.getpid())
    try:
        offset = SYNC_LOG.stat().st_size if SYNC_LOG.exists() else 0
    except Exception:
        offset = 0
    last_scan = 0.0
    while True:
        try:
            if not is_active_hour():
                time.sleep(60)
                continue
            offset, finished = check_sync_log(offset)
            now = time.time()
            if finished or now - last_scan >= SCAN_INTERVAL:
                last_scan = now
                try:
                    scan_once()
                except Exception as e:
                    log('scan failed: ' + repr(e))
            time.sleep(2)
        except Exception as e:
            log('daemon loop error: ' + repr(e))
            time.sleep(60)


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else '--daemon'
    if mode == '--baseline':
        baseline()
    elif mode == '--once':
        scan_once()
    else:
        daemon()
