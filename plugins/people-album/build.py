# -*- coding: utf-8 -*-
"""Build local.joplin.people.jpl (a Joplin plugin archive)."""
import os, json, tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
manifest = json.load(open(os.path.join(HERE, 'manifest.json'), encoding='utf-8'))
OUT = os.path.join(HERE, f"local.joplin.people-{manifest['version']}.jpl")
FILES = ['manifest.json', 'index.js', 'panel.js']
with tarfile.open(OUT, 'w', format=tarfile.USTAR_FORMAT) as archive:
    for name in FILES:
        archive.add(os.path.join(HERE, name), arcname=name)
print('built', OUT, os.path.getsize(OUT))
with tarfile.open(OUT) as archive:
    print(archive.getnames())
