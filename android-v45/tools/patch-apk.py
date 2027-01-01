import sys
import zipfile

if len(sys.argv) != 5:
    raise SystemExit('usage: patch-apk.py <base.apk> <new index.android.bundle> <new classes5.dex> <output-unsigned.apk>')

src, bundle, dex, out = sys.argv[1:5]
with open(bundle, 'rb') as f:
    new_bundle = f.read()
with open(dex, 'rb') as f:
    new_dex = f.read()

seen_bundle = False
seen_dex = False
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(out, 'w') as zout:
    for info in zin.infolist():
        name = info.filename
        if name.upper().startswith('META-INF/') and (name.upper().endswith('.SF') or name.upper().endswith('.RSA') or name.upper().endswith('.DSA') or name.upper().startswith('META-INF/SIG-')):
            continue
        data = zin.read(name)
        if name == 'assets/index.android.bundle':
            data = new_bundle
            seen_bundle = True
        elif name == 'classes5.dex':
            data = new_dex
            seen_dex = True
        zi = zipfile.ZipInfo(name, info.date_time)
        zi.compress_type = info.compress_type
        zi.external_attr = info.external_attr
        zi.internal_attr = info.internal_attr
        zi.comment = info.comment
        zout.writestr(zi, data)

if not seen_bundle:
    raise SystemExit('assets/index.android.bundle not found in base APK')
if not seen_dex:
    raise SystemExit('classes5.dex not found in base APK')

print(f'wrote {out}')
