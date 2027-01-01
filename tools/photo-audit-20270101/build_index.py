# -*- coding: utf-8 -*-
"""Build resource -> active note reference map and folder paths from Joplin DB (read-only)."""
import sqlite3, json, re, os, sys
PROFILE = r'D:\Program\Joplin\JoplinProfile'
OUT = r'D:\工作综合区\joplin-migration\work\photo-audit-20270101'
con = sqlite3.connect(f'file:{PROFILE}/database.sqlite?mode=ro', uri=True)
c = con.cursor()

folders = {}
for fid, title, parent in c.execute('select id,title,parent_id from folders'):
    folders[fid] = (title, parent)


def fpath(fid):
    parts = []
    seen = set()
    while fid and fid not in seen and fid in folders:
        seen.add(fid)
        t, p = folders[fid]
        parts.append(t)
        fid = p
    return ' / '.join(reversed(parts))


folders_path = {fid: fpath(fid) for fid in folders}
pat = re.compile(r':/([0-9a-f]{32})')
active = {}
for nid, title, body, parent in c.execute("select id,title,body,parent_id from notes where deleted_time=0"):
    for m in pat.finditer(body or ''):
        rid = m.group(1)
        active.setdefault(rid, []).append({'note': nid, 'title': title, 'folder': folders_path.get(parent, '')})
deleted = set()
for (body,) in c.execute("select body from notes where deleted_time<>0"):
    for m in pat.finditer(body or ''):
        deleted.add(m.group(1))
nr = {}
for nid, rid in c.execute('select note_id,resource_id from note_resources'):
    nr.setdefault(rid, set()).add(nid)
notes_active = {r[0] for r in c.execute('select id from notes where deleted_time=0')}
res = []
for rid, title, ext, mime, size in c.execute('select id,title,file_extension,mime,size from resources'):
    res.append({
        'id': rid, 'title': title, 'ext': ext, 'mime': mime, 'size': size,
        'active_notes': active.get(rid, []),
        'deleted_note_ref': rid in deleted,
        'note_resources_active': sorted(nr.get(rid, set()) & notes_active),
    })
json.dump({'folders': folders_path, 'resources': res}, open(os.path.join(OUT, 'db_index.json'), 'w', encoding='utf-8'), ensure_ascii=False)
print('resources', len(res), 'with active note refs', sum(1 for r in res if r['active_notes']),
      'orphan(no active body ref)', sum(1 for r in res if not r['active_notes']),
      'deleted-only', sum(1 for r in res if not r['active_notes'] and r['deleted_note_ref']))
