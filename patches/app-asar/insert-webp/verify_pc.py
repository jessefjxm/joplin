# Verify the PC (Electron renderer) insert-time WebP conversion using the
# isolated test profile database and the resource files it wrote.
import hashlib
import json
import sqlite3
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
ANDROID_TESTDATA = HERE.parent / 'android-webp-compress-v43' / 'testdata'
SRC = ANDROID_TESTDATA / 'src'
PROFILE = Path(r'D:\Program\Temp\pc-webp-v43\profile-data')
RES = PROFILE / 'resources'
NOTE_ID = 'fd1184fc184b4604a8c17b45ec6adf6f'
manifest = {m['name']: m for m in json.loads((ANDROID_TESTDATA / 'manifest-src.json').read_text(encoding='utf-8'))}

con = sqlite3.connect(str(PROFILE / 'database.sqlite'))
rows = con.execute('SELECT id,title,mime,file_extension,size FROM resources').fetchall()
body = con.execute('SELECT body FROM notes WHERE id=?', (NOTE_ID,)).fetchone()[0]
con.close()
by_title = {}
for r in rows:
    by_title.setdefault(r[1], []).append(r)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def stem(name):
    return name.rsplit('.', 1)[0]


errors = []


def check(cond, msg):
    if not cond:
        errors.append(msg)


report = {'method': 'CDP Input.dispatchDragEvent (real file drop onto TinyMCE editor) + real Ctrl+V paste', 'images': [], 'totals': {}}
compressed = []
uncompressed = []
for name in sorted(manifest):
    m = manifest[name]
    expect_compressed = name.startswith(('01_', '02_', '03_', '07_', '09_'))
    title = stem(name) + '.webp' if expect_compressed else name
    matches = by_title.get(title, [])
    check(len(matches) == 1, f'{name}: expected exactly one resources row titled {title}, got {len(matches)}')
    if len(matches) != 1:
        continue
    rid, rtitle, mime, ext, size = matches[0]
    out_path = RES / f'{rid}.{ext}'
    check(out_path.is_file(), f'{name}: output file missing {out_path.name}')
    if not out_path.is_file():
        continue
    check(rid in body, f'{name}: dropped resource id {rid} not referenced in note body')
    actual_size = out_path.stat().st_size
    check(size == actual_size, f'{name}: DB size {size} != file bytes {actual_size}')
    entry = {'source': name, 'resourceId': rid, 'title': rtitle, 'mime': mime, 'extension': ext,
             'expectedCompressed': expect_compressed, 'origBytes': m['bytes'], 'finalBytes': actual_size,
             'savedPct': round(100 * (1 - actual_size / m['bytes']), 2)}
    with Image.open(out_path) as out_img:
        out_img.load()
        entry['finalFormat'] = out_img.format
        entry['finalMode'] = out_img.mode
        entry['finalSize'] = list(out_img.size)
        if expect_compressed:
            compressed.append((m['bytes'], actual_size))
            check(mime == 'image/webp' and ext == 'webp', f'{name}: DB not marked webp ({mime}/{ext})')
            check(out_img.format == 'WEBP', f'{name}: output is not a WebP file ({out_img.format})')
            check(actual_size < m['bytes'] * 0.95, f'{name}: saving below 5% but file was replaced')
            for old_ext in ('png', 'jpg', 'jpeg'):
                check(not (RES / f'{rid}.{old_ext}').exists(), f'{name}: original .{old_ext} target file was not removed')
            if name.startswith('07_'):
                check(out_img.size == (600, 800), f'{name}: EXIF-rotated output size is {out_img.size}, expected 600x800')
                expected_img = ImageOps.exif_transpose(Image.open(SRC / name)).convert('RGB')
                diff = np.abs(np.asarray(out_img.convert('RGB'), dtype=np.float32) - np.asarray(expected_img, dtype=np.float32))
                entry['meanAbsDiffVsExifTransposedSource'] = round(float(diff.mean()), 3)
                check(diff.mean() < 12, f'{name}: rotated pixels differ too much from exif_transpose reference ({diff.mean():.2f})')
                rgb = np.asarray(out_img.convert('RGB'))
                corners = {
                    'TL': rgb[40:80, 40:80].mean(axis=(0, 1)).round().astype(int).tolist(),
                    'TR': rgb[40:80, 520:560].mean(axis=(0, 1)).round().astype(int).tolist(),
                    'BL': rgb[720:760, 40:80].mean(axis=(0, 1)).round().astype(int).tolist(),
                    'BR': rgb[720:760, 520:560].mean(axis=(0, 1)).round().astype(int).tolist(),
                }
                entry['cornersAfterRotation'] = corners
                check(corners['TL'][2] > 180 and corners['TL'][0] < 100, '07: TL is not blue')
                check(corners['TR'][0] > 160 and corners['TR'][1] < 100, '07: TR is not red')
                check(corners['BL'][0] > 180 and corners['BL'][1] > 150 and corners['BL'][2] < 100, '07: BL is not yellow')
                check(corners['BR'][1] > 150 and corners['BR'][0] < 100, '07: BR is not green')
            else:
                check(out_img.size == tuple(m['size']), f'{name}: dimensions changed from {m["size"]} to {out_img.size}')
            if name.startswith('09_'):
                src_img = Image.open(SRC / name).convert('RGBA')
                a_src = np.asarray(src_img.getchannel('A')).astype(np.int16)
                check('A' in out_img.getbands(), f'{name}: output mode {out_img.mode} lost the alpha channel')
                if 'A' in out_img.getbands():
                    out_rgba = out_img.convert('RGBA')
                    a_out = np.asarray(out_rgba.getchannel('A')).astype(np.int16)
                    entry['alphaSourceMinMax'] = [int(a_src.min()), int(a_src.max())]
                    entry['alphaOutputMinMax'] = [int(a_out.min()), int(a_out.max())]
                    entry['alphaMeanAbsDiff'] = round(float(np.abs(a_out - a_src).mean()), 4)
                    check(int(a_out.min()) == 0 and int(a_out.max()) == 255, f'{name}: output alpha lacks transparent/opaque pixels')
                    check(np.abs(a_out - a_src).mean() < 2.0, f'{name}: output alpha differs from source ({np.abs(a_out - a_src).mean():.3f})')
        else:
            uncompressed.append((m['bytes'], actual_size))
            expected_mime = {'PNG': 'image/png', 'JPEG': 'image/jpeg', 'WEBP': 'image/webp', 'GIF': 'image/gif'}[m['format']]
            check(mime == expected_mime, f'{name}: skipped image mime changed {mime} != {expected_mime}')
            check(rtitle == name, f'{name}: skipped image title changed to {rtitle}')
            check(actual_size == m['bytes'], f'{name}: skipped image size changed {actual_size} != {m["bytes"]}')
            check(sha(out_path) == m['sha256'], f'{name}: skipped image bytes were modified (sha256 differs)')
            check(out_img.format == m['format'], f'{name}: skipped image format changed')
    entry['fileSha256'] = sha(out_path)
    entry['originalSha256'] = m['sha256']
    report['images'].append(entry)

orig_c = sum(a for a, _ in compressed)
new_c = sum(b for _, b in compressed)
orig_all = sum(a for a, _ in compressed) + sum(a for a, _ in uncompressed)
new_all = sum(b for _, b in compressed) + sum(b for _, b in uncompressed)
report['totals'] = {
    'droppedCount': len(manifest), 'compressedCount': len(compressed), 'untouchedCount': len(uncompressed),
    'compressedOrigBytes': orig_c, 'compressedFinalBytes': new_c,
    'compressedSavedBytes': orig_c - new_c, 'compressedSavedPct': round(100 * (1 - new_c / orig_c), 2),
    'allDroppedOrigBytes': orig_all, 'allDroppedFinalBytes': new_all,
    'allDroppedSavedBytes': orig_all - new_all, 'allDroppedSavedPct': round(100 * (1 - new_all / orig_all), 2),
}

# Clipboard paste path: Ctrl+V of a JPEG gives Joplin a temporary PNG; the same
# insert hook converts that temp PNG before saving the resource.
paste_rows = by_title.get('b50975749e4b7e83bdce2836ea40af0e.webp', [])
check(len(paste_rows) == 1, 'paste: expected one webp resource from pasted-JPEG temporary PNG')
if len(paste_rows) == 1:
    rid, rtitle, mime, ext, size = paste_rows[0]
    p = RES / f'{rid}.{ext}'
    with Image.open(p) as im:
        check(im.format == 'WEBP' and im.size == (1600, 1200), 'paste: not a 1600x1200 WebP')
    check(mime == 'image/webp' and ext == 'webp' and rid in body, 'paste: resource metadata/body reference wrong')
    report['clipboardPaste'] = {'originalClipboardTempPngBytes': 3277593, 'finalBytes': size, 'resourceId': rid, 'mime': mime}

report['checks'] = {
    'errors': errors, 'passed': len(errors) == 0,
    'noteBodyReferencesAllResourceIds': all(e['resourceId'] in body for e in report['images']),
    'noteImageReferenceCount': body.count('!['),
}
(HERE / 'evidence' / 'pc-verification.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(json.dumps(report['totals'], ensure_ascii=False, indent=2))
for e in report['images']:
    print(e['source'], '=>', e['mime'], e['finalSize'], e['origBytes'], '->', e['finalBytes'], '(%.2f%% saved)' % e['savedPct'], 'mode=' + e['finalMode'],
          ('alphaDiff=' + str(e.get('alphaMeanAbsDiff')) if 'alphaMeanAbsDiff' in e else ''))
print('paste:', report.get('clipboardPaste'))
print('errors:', len(errors))
for e in errors:
    print('  ERROR:', e)
if errors:
    raise SystemExit(1)
print('ALL PC CHECKS PASSED')
