# -*- coding: utf-8 -*-
"""Upload per-person face-crop montage (8 small images) and rewrite pilot notes to show faces, not full group photos."""
import os, sys, json, urllib.request, urllib.parse, urllib.error, collections, re

BASE = r'D:\工作综合区\joplin-migration\work\face-pilot'
OUT = os.path.join(BASE, 'out')
SETTINGS = r'D:\Program\Joplin\JoplinProfile\settings.json'
PILOT_FOLDER = '[试点] 人脸识别'


def token():
    return json.load(open(SETTINGS, encoding='utf-8'))['api.token']


def api(method, path, data=None, params=None, raw_body=None, content_type=None):
    q = {'token': token()}
    if params:
        q.update(params)
    url = 'http://127.0.0.1:41184/' + path + '?' + urllib.parse.urlencode(q)
    if raw_body is not None:
        body = raw_body
    else:
        body = json.dumps(data, ensure_ascii=False).encode('utf-8') if data is not None else None
    req = urllib.request.Request(url, data=body, method=method)
    if content_type:
        req.add_header('Content-Type', content_type)
    elif body is not None:
        req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else None
    except urllib.error.HTTPError as e:
        print('HTTP', e.code, method, path, e.read()[:300]); raise


def upload_resource(path, title):
    boundary = '----DshFacePilot' + os.urandom(8).hex()
    props = json.dumps({'title': title, 'filename': os.path.basename(path)}, ensure_ascii=False).encode('utf-8')
    data = open(path, 'rb').read()
    fn = os.path.basename(path).encode('utf-8')
    parts = []
    parts.append(('--' + boundary).encode() + b'\r\nContent-Disposition: form-data; name="props"\r\nContent-Type: application/json\r\n\r\n' + props + b'\r\n')
    parts.append(('--' + boundary).encode() + b'\r\nContent-Disposition: form-data; name="data"; filename="' + fn + b'"\r\nContent-Type: image/jpeg\r\n\r\n' + data + b'\r\n')
    parts.append(('--' + boundary + '--\r\n').encode())
    body = b''.join(parts)
    return api('POST', 'resources', raw_body=body, content_type='multipart/form-data; boundary=' + boundary)


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    created_path = os.path.join(OUT, 'pilot_created.json')
    created = json.load(open(created_path, encoding='utf-8'))
    mapping = json.load(open(os.path.join(OUT, 'montage_notes.json'), encoding='utf-8'))
    person_notes = sorted([n for n in created['notes'] if n.get('cluster') is not None], key=lambda n: n['cluster'])
    montage_res = created.setdefault('montage_resources', {})
    for idx, n in enumerate(person_notes):
        letter = chr(ord('A') + idx)
        if letter in montage_res:
            rid = montage_res[letter]
        else:
            path = os.path.join(OUT, f'montage_{letter}.jpg')
            r = upload_resource(path, f'人脸识别_人物{letter}_人脸拼图.jpg')
            rid = r['id']
            montage_res[letter] = rid
            created['notes'].append if False else None
            json.dump(created, open(created_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
            print('uploaded montage', letter, rid, os.path.getsize(path), flush=True)
        info = mapping[letter]
        # group indices by original diary note, preserving order
        groups = collections.OrderedDict()
        for it in info['items']:
            key = (it['year'], it['note_id'], it['note_title'])
            groups.setdefault(key, []).append(it['index'])
        lines = [
            f"# 人物 {letter}（待命名）", '',
            f"> 由本地人脸识别试点自动聚类：**{info['photos']} 张照片**（2017–2018 日记图片）。",
            "> 下面这张拼图把每张照片里**被标成人物 " + letter + " 的那张脸**单独截出来并编号 1–" + str(info['photos']) + "（不是整张合影；未复制原照片）。",
            "> 点开下面的原日记链接可以看完整照片；若这组脸不是你/某人，直接告诉我改名字。", '',
            f"![人物 {letter} 的人脸拼图（共 {info['photos']} 张）](:/{rid})", '',
            '## 原日记（点开看完整照片）', '',
        ]
        for (year, nid, ntitle), idxs in groups.items():
            if len(idxs) == 1:
                label = f'第 {idxs[0]} 张'
            else:
                label = f'第 {idxs[0]}–{idxs[-1]} 张'
            lines.append(f'- [{ntitle}](:/{nid})（{label}）')
        body = '\n'.join(lines) + '\n'
        api('PUT', f"notes/{n['id']}", {'body': body})
        print('updated note', n['title'], 'groups', len(groups), 'montage', rid, flush=True)

    # explanation note
    expl = next((n for n in created['notes'] if n.get('cluster') is None), None)
    if expl:
        sizes = sum(os.path.getsize(os.path.join(OUT, f'montage_{chr(65+i)}.jpg')) for i in range(8))
        body = '\n'.join([
            '# 【试点说明】人脸识别 2017–2018',
            '',
            '本笔记本由「本地人脸识别 + Joplin Data API」试点自动创建（2027-01-01）。',
            '',
            '## 现在怎么看',
            '- 每个人物笔记（人物 A–H）顶部是一张**人脸拼图**：只把每张照片里被归到该人物的那张脸截出来并编号，不再是整张合影。',
            '- 拼图下方是这些照片所在的**原日记链接**（例如“第 1–3 张”对应某篇日记），点开可以看完整原图。',
            '- 图片仍引用原有 Joplin 资源（`:/资源id`），**没有复制原照片**；拼图是 8 张新增的小缩略图（合计约 ' + f'{sizes/1024:.0f} KB' + '），原 37,138 个资源未变。',
            '',
            '## 范围和限制',
            '- 数据范围：`【0】记录：时间流 / [1]日记 / 2017年、2018年` 的 1,486 张图片资源；本地 InsightFace（det_500m + w600k_mbf）检测到 618 个面孔，过滤后聚成 23 个簇；这里展示前 8 个簇。',
            '- C2/C3/C6 等簇可能是游戏/动漫角色；小图和合影可能有误聚/漏聚。',
            '- 命名方式：直接改 `人物 A（待命名）` 的标题和 `人物/待命名A` 标签即可；标签 `人脸识别试点` 是所有试点笔记共用的。',
            '',
            '- 撤回：运行 `work/face-pilot/joplin_cleanup.py`（把试点笔记送回收站、删标签，并尝试删除拼图资源和试点笔记本）。',
            '',
        ])
        api('PUT', f"notes/{expl['id']}", {'body': body})
        print('updated explanation note')
    json.dump(created, open(created_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('done')


if __name__ == '__main__':
    main()
