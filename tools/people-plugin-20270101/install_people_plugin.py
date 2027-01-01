# -*- coding: utf-8 -*-
"""Install the local.joplin.people plugin (Joplin must be stopped). Backs up DB/settings first."""
import os, sys, json, shutil, sqlite3, time

WS = r'D:\工作综合区\joplin-migration'
PROFILE = r'D:\Program\Joplin\JoplinProfile'
PLUG = 'local.joplin.people'
SRC_PLUGIN = os.path.join(WS, 'joplin-plugins', 'people-album', 'local.joplin.people-1.0.0.jpl')
SRC_DATA = os.path.join(WS, 'work', 'people-plugin', 'data')
DB = os.path.join(PROFILE, 'database.sqlite')
SETTINGS = os.path.join(PROFILE, 'settings.json')
BACKUP_DB = os.path.join(WS, 'backup-before-people-plugin-20270101.sqlite')
BACKUP_SET = os.path.join(WS, 'settings-before-people-plugin-20270101.json')

if os.popen('tasklist /FI "IMAGENAME eq Joplin.exe" /NH').read().lower().count('joplin.exe') > 0:
    print('Joplin is still running; abort'); sys.exit(1)

for src, dst in [(DB, BACKUP_DB), (SETTINGS, BACKUP_SET)]:
    if not os.path.exists(dst):
        shutil.copy2(src, dst)
        print('backed up', os.path.basename(dst), os.path.getsize(dst))

# 1. plugin file
os.makedirs(os.path.join(PROFILE, 'plugins'), exist_ok=True)
dst_jpl = os.path.join(PROFILE, 'plugins', PLUG + '.jpl')
shutil.copy2(SRC_PLUGIN, dst_jpl)
print('copied plugin', dst_jpl, os.path.getsize(dst_jpl))

# 2. plugin data (local index + thumb cache)
dst_data = os.path.join(PROFILE, 'plugin-data', PLUG)
if os.path.exists(dst_data):
    print('data dir already exists:', dst_data)
for sub in ['', 'covers', 'thumbs', 'faces']:
    os.makedirs(os.path.join(dst_data, sub), exist_ok=True)
for name in os.listdir(SRC_DATA):
    sp = os.path.join(SRC_DATA, name)
    dp = os.path.join(dst_data, name)
    if os.path.isdir(sp):
        for f in os.listdir(sp):
            shutil.copy2(os.path.join(sp, f), os.path.join(dp, f))
    elif os.path.isfile(sp):
        shutil.copy2(sp, dp)
print('copied data ->', dst_data)

# 3. enable plugin in DB
con = sqlite3.connect(DB)
row = con.execute("select value from settings where key='plugins.states'").fetchone()
states = json.loads(row[0]) if row and row[0] else {}
states[PLUG] = {'enabled': True, 'deleted': False, 'hasBeenUpdated': False}
con.execute("update settings set value=? where key='plugins.states'", (json.dumps(states, separators=(',', ':')),))
con.commit(); con.close()
print('enabled in plugins.states')

# 4. make sure our panel is in the saved layout: after note-list container, before editor, width 680
s = json.load(open(SETTINGS, encoding='utf-8'))
layout = s.get('ui.layout')
if isinstance(layout, str):
    layout = json.loads(layout)
    s['ui.layout'] = layout
children = layout.get('children', [])
children = [c for c in children if not (isinstance(c, dict) and str(c.get('key', '')).startswith('plugin-view-local.joplin.people-'))]
entry = {'key': 'plugin-view-local.joplin.people-people', 'visible': True, 'context': {'pluginId': PLUG}, 'width': 680}
idx = len(children)
for i, c in enumerate(children):
    if isinstance(c, dict) and c.get('key') == 'editor':
        idx = i; break
children.insert(idx, entry)
layout['children'] = children
json.dump(s, open(SETTINGS, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('layout entry inserted at', idx, 'children keys:', [c.get('key') for c in children if isinstance(c, dict)])
