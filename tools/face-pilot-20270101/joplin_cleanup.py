# -*- coding: utf-8 -*-
"""Clean up the face-recognition pilot notes/tags from Joplin via Data API."""
import os, sys, json, urllib.request, urllib.parse, urllib.error

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
SETTINGS = r'D:\Program\Joplin\JoplinProfile\settings.json'


def api(method, path, data=None, params=None):
    s = json.load(open(SETTINGS, encoding='utf-8'))
    q = {'token': s['api.token']}
    if params:
        q.update(params)
    url = 'http://127.0.0.1:41184/' + path + '?' + urllib.parse.urlencode(q)
    body = json.dumps(data, ensure_ascii=False).encode('utf-8') if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    if body is not None:
        req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, method, path, e.read()[:300]); return None


def main():
    p = os.path.join(OUT, 'pilot_created.json')
    if not os.path.exists(p):
        print('nothing to clean'); return
    c = json.load(open(p, encoding='utf-8'))
    for n in c['notes']:
        api('DELETE', f"notes/{n['id']}", params={'permanent': 0})
        print('trashed note', n['title'])
    for letter, rid in (c.get('montage_resources') or {}).items():
        r = api('DELETE', f'resources/{rid}')
        print('deleted montage resource', letter, rid, 'ok' if r is not None else 'failed')
    # find tags by title
    s = json.load(open(SETTINGS, encoding='utf-8'))
    def list_tags():
        out = []; page = 1
        while True:
            r = api('GET', 'tags', params={'fields': 'id,title', 'limit': 100, 'page': page})
            items = r.get('items', r if isinstance(r, list) else [])
            out.extend(items)
            if not (isinstance(r, dict) and r.get('has_more')):
                break
            page += 1
        return out
    titles = {'人脸识别试点'} | set(c.get('tags', []))
    for t in list_tags():
        if t['title'] in titles:
            api('DELETE', f"tags/{t['id']}")
            print('deleted tag', t['title'])
    # folder: try DELETE; notes are already trashed so folder should be empty
    if c.get('folder_id'):
        r = api('DELETE', f"folders/{c['folder_id']}")
        print('folder delete result', r)
    os.rename(p, p + '.cleaned')
    print('done')


if __name__ == '__main__':
    main()
