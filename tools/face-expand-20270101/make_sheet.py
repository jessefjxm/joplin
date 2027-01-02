# -*- coding: utf-8 -*-
"""Build a local-only contact sheet of auto-clustered new people (for review, do not archive)."""
import os, sys, json
import numpy as np
import cv2

DATA = r'D:\Program\Joplin\JoplinProfile\plugin-data\local.joplin.people'
OUT = r'D:\工作综合区\joplin-migration\work\face-expand\new-people-sheet.jpg'


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    x = json.load(open(os.path.join(DATA, 'people.json'), encoding='utf-8'))
    new = [p for p in x['people'] if p.get('autoCluster')]
    cell = 84; labelw = 118; cols = 8
    rows = []
    for p in new:
        es = [e for e in x['entries'] if e['person'] == p['id']][:cols]
        row = np.full((cell, labelw + cols * cell, 3), 255, np.uint8)
        cv2.putText(row, f"{p['id']} ({p['count']})", (4, 32), cv2.FONT_HERSHEY_SIMPLEX,
                    0.6, (0, 0, 0), 1, cv2.LINE_AA)
        for k, e in enumerate(es):
            fp = os.path.join(DATA, e['crop'])
            im = cv2.imdecode(np.fromfile(fp, dtype=np.uint8), cv2.IMREAD_COLOR)
            if im is None:
                continue
            im = cv2.resize(im, (cell - 4, cell - 4))
            row[2:cell - 2, labelw + k * cell + 2:labelw + k * cell + cell - 2] = im
        rows.append(row)
    if not rows:
        print('no auto clusters')
        return
    out = np.vstack(rows)
    cv2.imencode('.jpg', out, [int(cv2.IMWRITE_JPEG_QUALITY), 85])[1].tofile(OUT)
    print('sheet', OUT, out.shape, 'people', len(new))


if __name__ == '__main__':
    main()
