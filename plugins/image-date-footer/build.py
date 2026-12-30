"""Build local.joplin.image-date-footer.jpl (a Joplin plugin archive)."""
import os
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "local.joplin.image-date-footer.jpl")
FILES = ["manifest.json", "index.js", "markdownItPlugin.js", "tinyMceCleanup.js", "screenshotDate.js"]

with tarfile.open(OUT, "w", format=tarfile.USTAR_FORMAT) as archive:
    for name in FILES:
        archive.add(os.path.join(HERE, name), arcname=name)

print("built", OUT, os.path.getsize(OUT))
with tarfile.open(OUT) as archive:
    print(archive.getnames())
