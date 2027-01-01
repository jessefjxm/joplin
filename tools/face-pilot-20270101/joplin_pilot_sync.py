# -*- coding: utf-8 -*-
"""Create the face-recognition pilot notebook/notes/tags in Joplin via Data API (no app.asar changes)."""
import os, sys, json, urllib.request, urllib.parse, urllib.error, collections, time

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
SETTINGS = r'D:\Program\Joplin\JoplinProfile\settings.json'
PILOT_FOLDER = '[试点] 人脸识别'
MAX_CLUSTERS = 8
MAX_PHOTOS = 30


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
        print('HTTP', e.code, method, path, e.read()[:500]); raise


def list_all(path, fields):
    out = []; page = 1
    while True:
        r = api('GET', path, params={'fields': fields, 'limit': 100, 'page': page})
        items = r.get('items', r if isinstance(r, list) else [])
        out.extend(items)
        if not (isinstance(r, dict) and r.get('has_more')):
            break
        page += 1
    return out


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    created_path = os.path.join(OUT, 'pilot_created.json')
    if os.path.exists(created_path):
        print('pilot_created.json exists; already created. Use joplin_cleanup.py first to rerun.')
        return
    clusters = json.load(open(os.path.join(OUT, 'clusters.json'), encoding='utf-8'))
    pick = [c for c in clusters if c['photos'] >= 3][:MAX_CLUSTERS]
    if not pick:
        pick = clusters[:MAX_CLUSTERS]
    print('clusters to write:', [(c['cluster'], c['photos'], c['faces']) for c in pick], flush=True)

    folders = list_all('folders', 'id,title')
    folder = next((f for f in folders if f['title'] == PILOT_FOLDER), None)
    if folder:
        folder_id = folder['id']
    else:
        folder_id = api('POST', 'folders', {'title': PILOT_FOLDER})['id']
    print('pilot folder', folder_id, flush=True)

    tags = list_all('tags', 'id,title')
    tag_map = {t['title']: t['id'] for t in tags}

    def get_or_create_tag(title):
        if title in tag_map:
            return tag_map[title]
        tid = api('POST', 'tags', {'title': title})['id']
        tag_map[title] = tid
        return tid

    shared_tag = get_or_create_tag('人脸识别试点')
    created = {'folder_id': folder_id, 'folder_title': PILOT_FOLDER, 'notes': [], 'tags': []}

    for ci, c in enumerate(pick):
        letter = chr(ord('A') + ci)
        title = f'人物 {letter}（待命名）'
        by_note = collections.OrderedDict()
        seen_res = set()
        members = sorted(c['members'], key=lambda m: -m['det_score'])
        for m in members:
            if m['res_id'] in seen_res:
                continue
            seen_res.add(m['res_id'])
            by_note.setdefault((m['year'], m['note_id'], m['note_title']), []).append(m['res_id'])
            if len(seen_res) >= MAX_PHOTOS:
                break
        lines = [f'# {title}', '',
                 f'> 由本地人脸识别试点自动聚类生成（2017–2018 年日记图片，共 {c["photos"]} 张照片 / {c["faces"]} 个面孔；本笔记只列出前 {len(seen_res)} 张）。',
                 '> 照片只是引用原有 Joplin 资源，未复制文件；可以直接改名/移动/删除本笔记。', '']
        for (year, nid, ntitle), rids in sorted(by_note.items()):
            lines.append(f'## {year} 年')
            lines.append('')
            lines.append(f'### [{ntitle}](:/{nid})')
            lines.append('')
            for rid in rids:
                lines.append(f'![](:/{rid})')
                lines.append('')
        body = '\n'.join(lines)
        note = api('POST', 'notes', {'title': title, 'parent_id': folder_id, 'body': body, 'markup_language': 1})
        nid = note['id']
        personal_tag_title = f'人物/待命名{letter}'
        ptag = get_or_create_tag(personal_tag_title)
        api('POST', f'tags/{shared_tag}/notes', {'id': nid})
        api('POST', f'tags/{ptag}/notes', {'id': nid})
        created['notes'].append({'id': nid, 'title': title, 'cluster': c['cluster'], 'tag': personal_tag_title})
        created['tags'].append(personal_tag_title)
        print('created note', title, nid, len(seen_res), 'photos', flush=True)

    # explanation note
    body = '\n'.join([
        '# 【试点说明】人脸识别 2017–2018',
        '',
        '本笔记本由「本地人脸识别 + Joplin Data API」试点自动创建。',
        '',
        '- 数据范围：`【0】记录：时间流 / [1]日记 / 2017年、2018年` 中的图片资源（1,486 张），本地用 InsightFace 检测面孔并聚类；不是云端上传。',
        '- 每个「人物 X（待命名）」笔记列出该人脸簇的照片引用（`![](:/资源id)`），照片文件没有复制，仍引用原资源。',
        '- 标签：所有试点笔记都有 `人脸识别试点`；每个人物簇另有 `人物/待命名X`。',
        '- 由于试点未做人工命名，人物 A/B/C… 只是聚类编号；请在联系表（`work/face-pilot/out_r50/contact_sheet.jpg`）里确认后改名。',
        '- 重复/误聚（例如游戏角色、食物误检）可忽略；后续正式版会加质量过滤、人工命名与更严格的聚类。',
        '',
        '- 清理：运行 `work/face-pilot/joplin_cleanup.py` 可把本次试点创建的笔记和标签移除（或直接在 Joplin 里删除本笔记本）。',
        '',
    ])
    note = api('POST', 'notes', {'title': '【试点说明】人脸识别 2017–2018', 'parent_id': folder_id, 'body': body, 'markup_language': 1})
    nid = note['id']
    api('POST', f'tags/{shared_tag}/notes', {'id': nid})
    created['notes'].append({'id': nid, 'title': '【试点说明】人脸识别 2017–2018', 'cluster': None, 'tag': None})
    json.dump(created, open(created_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('done; created notes:', len(created['notes']), 'saved', created_path, flush=True)


if __name__ == '__main__':
    main()
