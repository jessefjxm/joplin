# -*- coding: utf-8 -*-
"""把 PC 上已完成 q85 压缩的资源（progress.jsonl done）同步状态写进手机 DB 副本。

- 手机 DB：phone-db-backup-20261231.sqlite（run-as 拉取，force-stop 后）
- PC DB：只读查询
- 输出：phone-db-updated-20261231.sqlite
- 操作：
  * 已存在资源行：更新 title/mime/filename/file_extension/size/updated_time/
    user_updated_time/blob_updated_time/encryption_* /is_shared/share_id/master_key_id/user_data（来自 PC 行）
  * 不存在的资源行（185 个较新的）：整行插入（PC 行）+ 插入 sync_items
  * sync_items：sync_time = 资源 updated_time，remote_item_updated_time = 资源 updated_time
    （>= remote updated_time 且 >= local updated_time，Joplin 不会重下/重传）
"""
import hashlib
import json
import os
import shutil
import sqlite3
import sys

WORK = os.path.dirname(os.path.abspath(__file__))
PHONE_DB = os.path.join(WORK, 'phone-db-backup-20261231.sqlite')
OUT_DB = os.path.join(WORK, 'phone-db-updated-20261231.sqlite')
PC_DB = r'D:\Program\Joplin\JoplinProfile\database.sqlite'
RES_DIR = r'D:\Program\Joplin\JoplinProfile\resources'
PROGRESS = r'D:\工作综合区\joplin-migration\work\lossy-q85-20261231\progress.jsonl'

UPDATE_COLS = [
    'title', 'mime', 'filename', 'file_extension', 'size', 'updated_time',
    'user_updated_time', 'blob_updated_time', 'encryption_cipher_text',
    'encryption_applied', 'encryption_blob_encrypted', 'is_shared', 'share_id',
    'master_key_id', 'user_data',
]


def main():
    done = {}
    for l in open(PROGRESS, encoding='utf-8'):
        r = json.loads(l)
        if r['status'] == 'done':
            done[r['id']] = r
    print('done resources:', len(done))
    if os.path.exists(OUT_DB):
        os.replace(OUT_DB, OUT_DB + '.prev')
        # 旧副本保留为 .prev（由调用方决定清理），不在这里删除
    shutil.copyfile(PHONE_DB, OUT_DB)
    pc = sqlite3.connect('file:' + PC_DB.replace('\\', '/') + '?mode=ro', uri=True)
    pc.row_factory = sqlite3.Row
    ph = sqlite3.connect(OUT_DB)
    ph.row_factory = sqlite3.Row
    missing_files = []
    pc_rows = {}
    for rid in done:
        row = pc.execute('select * from resources where id=?', (rid,)).fetchone()
        if not row:
            missing_files.append(rid + ':no-db-row')
            continue
        f = os.path.join(RES_DIR, rid + '.' + row['file_extension'])
        if not os.path.isfile(f) or os.path.getsize(f) != row['size']:
            missing_files.append(rid + ':file')
            continue
        pc_rows[rid] = dict(row)
    print('PC rows+files ok:', len(pc_rows), 'bad:', len(missing_files), missing_files[:5])
    if missing_files:
        raise SystemExit('PC resource missing, aborting')

    ph_meta = {r['id']: r for r in ph.execute('select id from resources')}
    now_max_sync = ph.execute('select coalesce(max(id),0) from sync_items').fetchone()[0]
    existing = [rid for rid in pc_rows if rid in ph_meta]
    new = [rid for rid in pc_rows if rid not in ph_meta]
    print('phone existing to update:', len(existing), 'new to insert:', len(new))

    upd = 0
    ins = 0
    si_upd = 0
    si_ins = 0
    cols_sql = ', '.join(f'"{c}"=?' for c in UPDATE_COLS)
    all_cols = [r[1] for r in ph.execute('PRAGMA table_info(resources)')]
    ins_sql = 'insert into resources (' + ','.join('"' + c + '"' for c in all_cols) + ') values (' + ','.join('?' for _ in all_cols) + ')'
    for rid, prow in pc_rows.items():
        if rid in ph_meta:
            ph.execute(f'update resources set {cols_sql} where id=?', [prow[c] for c in UPDATE_COLS] + [rid])
            upd += 1
        else:
            ph.execute(ins_sql, [prow[c] for c in all_cols])
            ins += 1
        ut = prow['updated_time']
        cur = ph.execute('update sync_items set sync_time=?, remote_item_updated_time=?, force_sync=0, sync_disabled=0 where item_id=? and sync_target=6', (ut, ut, rid))
        if cur.rowcount:
            si_upd += cur.rowcount
        else:
            now_max_sync += 1
            ph.execute(
                'insert into sync_items (id, sync_target, sync_time, item_type, item_id, sync_disabled, sync_disabled_reason, force_sync, item_location, sync_warning_ignored, remote_item_updated_time, base_body, base_title, base_conflict_note_id) '
                'values (?, 6, ?, 4, ?, 0, \'\', 0, 1, 0, ?, \'\', \'\', \'\')',
                (now_max_sync, ut, rid, ut))
            si_ins += 1
    ph.commit()
    print('updated rows', upd, 'inserted rows', ins, 'sync_items updated', si_upd, 'inserted', si_ins)
    print('integrity:', ph.execute('PRAGMA integrity_check').fetchone()[0])
    print('journal_mode:', ph.execute('PRAGMA journal_mode').fetchone()[0])
    ph.execute('PRAGMA wal_checkpoint(TRUNCATE)')
    ph.close()
    h = hashlib.sha256(open(OUT_DB, 'rb').read()).hexdigest()
    print('out db:', OUT_DB, os.path.getsize(OUT_DB), h[:16])


if __name__ == '__main__':
    main()
