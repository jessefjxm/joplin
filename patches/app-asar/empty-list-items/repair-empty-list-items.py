"""Restore the empty bullet placeholders lost from the three Journal notes that
were edited in Joplin's Rich Text editor before the serializer fix.

Only touches the three known note IDs, validates that each heading exists in the
Rich-Text-serialized form, and refuses to run if the expected pattern is absent.
Joplin must be stopped while this runs (database backup was taken beforehand).
"""
import sqlite3
import time
from pathlib import Path

DB = Path(r'D:/Program/Joplin/JoplinProfile/database.sqlite')
NOTES = [
    'dff139de1a714617977969e2c5f29b2d',  # 2026.12.20 周日 笔记升级喽
    'eb9de74636b3451f91f10ed16602e6e3',  # 2026.12.21 周一 忙得头昏脑胀
    '26e8820fabbb48ecb51a98cd9ee85190',  # 2026.12.22 周二
]
B = '<span style="font-weight: bold;">'
H = lambda name, level='####': f'{level} {B}{name}</span>'


def restore(body: str) -> str:
    orig = body
    # 1) standalone empty item after the 今日成果 table, before 今日不足
    needle = '\n\n' + H('今日不足')
    if needle in body and '\n\n- \n\n' + H('今日不足') not in body:
        body = body.replace(needle, '\n\n- \n\n' + H('今日不足'), 1)
    # 2..4) empty item after 今日不足 / 今日思考 / 知乎概要
    for name, nxt in [('今日不足', '今日思考'), ('今日思考', '知乎概要'), ('知乎概要', None)]:
        h = H(name)
        if nxt:
            needle = h + '\n\n' + H(nxt)
            if needle in body:
                body = body.replace(needle, h + '\n\n- \n\n' + H(nxt), 1)
        elif (h + '\n\n- 美国人还在') in body or (h + '\n\n- 高位截瘫') in body or (h + '\n\n- DeepSeek正式进入') in body:
            # filled items are present; insert the empty placeholder above them
            body = body.replace(h + '\n\n', h + '\n\n- \n\n', 1)
    # 12.20 has 今日思考 followed by a &nbsp; paragraph instead of the next heading
    h = H('今日思考')
    if h + '\n\n&nbsp;' in body and h + '\n\n- \n\n&nbsp;' not in body:
        body = body.replace(h + '\n\n&nbsp;', h + '\n\n- \n\n&nbsp;', 1)
    # 5) empty item after 开销
    h = H('开销', '###')
    if h + '\n\n* * *' in body:
        body = body.replace(h + '\n\n* * *', h + '\n\n- \n\n* * *', 1)
    if body == orig:
        raise SystemExit('no changes applied; unexpected note body')
    return body


def main():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    now = int(time.time() * 1000)
    for nid in NOTES:
        row = con.execute('SELECT id,title,body FROM notes WHERE id=?', (nid,)).fetchone()
        if not row:
            raise SystemExit(f'note not found: {nid}')
        new = restore(row['body'])
        con.execute(
            'UPDATE notes SET body=?, updated_time=?, user_updated_time=? WHERE id=?',
            (new, now, now, nid),
        )
        print('repaired', row['title'], 'len', len(row['body']), '->', len(new),
              'empty items', sum(1 for l in new.splitlines() if l.strip() == '-'))
    con.commit()
    con.close()


if __name__ == '__main__':
    main()
