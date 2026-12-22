import json
import os
import tarfile

src = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(src, 'manifest.json'), encoding='utf-8') as f:
    manifest = json.load(f)
out = os.path.join(src, f"local.joplin.folder-children-{manifest['version']}.jpl")
with tarfile.open(out, 'w', format=tarfile.USTAR_FORMAT) as tf:
    for name in ['manifest.json', 'index.js', 'panel.js']:
        tf.add(os.path.join(src, name), arcname=name)
print('built', out, os.path.getsize(out))
with tarfile.open(out) as tf:
    print(tf.getnames())
