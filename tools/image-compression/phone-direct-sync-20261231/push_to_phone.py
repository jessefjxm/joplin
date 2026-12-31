# -*- coding: utf-8 -*-
"""把 q85 压缩后的资源 + 更新后的手机 DB 通过 adb 直传到手机 Joplin 私有目录。

前置：手机已安装同签名 debuggable 助手（v42），Joplin 已 force-stop。
文件经 /data/local/tmp 暂存 tar，再 run-as 解包到 files/resources-pcd842ae。
"""
import hashlib
import json
import os
import subprocess
import sys
import tarfile
import time

WORK = os.path.dirname(os.path.abspath(__file__))
ADB = r'D:\Program\Android\Sdk\platform-tools\adb.exe'
SERIAL = '2NP0224613024021'
PKG = 'net.cozic.joplin'
PROGRESS = r'D:\工作综合区\joplin-migration\work\lossy-q85-20261231\progress.jsonl'
RES_DIR = r'D:\Program\Joplin\JoplinProfile\resources'
TAR_DIR = os.path.join(WORK, 'tars')
PHONE_RES = 'files/resources-pcd842ae'
PHONE_DB = 'databases/joplin-pcd842ae.sqlite'
DB_LOCAL = os.path.join(WORK, 'phone-db-updated-20261231.sqlite')
BATCH_BYTES = 180 * 1024 * 1024
BATCH_FILES = 1200


def adb(args, timeout=900, binary=False):
    p = subprocess.run([ADB, '-s', SERIAL] + args, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(f'adb {args[:3]} failed rc={p.returncode}: {(p.stderr or b"")[:500]!r}')
    return p.stdout if binary else p.stdout.decode('utf-8', 'replace')


def shell(cmd, timeout=900):
    return adb(['shell', cmd], timeout=timeout)


def run_as(inner, timeout=900):
    if "'" in inner:
        raise ValueError(inner)
    return shell(f"run-as {PKG} sh -c '{inner}'", timeout=timeout)


def main():
    done = {}
    for l in open(PROGRESS, encoding='utf-8'):
        r = json.loads(l)
        if r['status'] == 'done':
            done[r['id']] = r
    os.makedirs(TAR_DIR, exist_ok=True)
    items = [(rid, os.path.join(RES_DIR, rid + '.webp')) for rid in done]
    for rid, path in items:
        if not os.path.isfile(path):
            raise RuntimeError('missing ' + path)
    batches = []
    cur = []
    cur_bytes = 0
    for rid, path in items:
        sz = os.path.getsize(path)
        if cur and (len(cur) >= BATCH_FILES or cur_bytes + sz > BATCH_BYTES):
            batches.append(cur)
            cur = []
            cur_bytes = 0
        cur.append((rid, path))
        cur_bytes += sz
    if cur:
        batches.append(cur)
    total_bytes = sum(os.path.getsize(p) for _, p in items)
    print(f'files={len(items)} bytes={total_bytes/1048576:.1f}MB batches={len(batches)}', flush=True)

    # safety: app stopped?
    pid = shell('pidof net.cozic.joplin || true').strip()
    if pid:
        raise RuntimeError('Joplin still running on phone: ' + pid)

    done_batches = set()
    state_file = os.path.join(WORK, 'push-state.json')
    if os.path.exists(state_file):
        done_batches = set(json.load(open(state_file, encoding='utf-8')).get('batches', []))
    t0 = time.time()
    for bi, batch in enumerate(batches):
        if bi in done_batches:
            continue
        tar_name = f'q85-b{bi:03d}.tar'
        local_tar = os.path.join(TAR_DIR, tar_name)
        remote_tar = '/data/local/tmp/' + tar_name
        if not os.path.exists(local_tar):
            with tarfile.open(local_tar, 'w', format=tarfile.PAX_FORMAT) as tf:
                for rid, path in batch:
                    tf.add(path, arcname=rid + '.webp', recursive=False)
        size = os.path.getsize(local_tar)
        print(f'[{bi+1}/{len(batches)}] push {tar_name} {size/1048576:.1f}MB ...', flush=True)
        adb(['push', local_tar, remote_tar], timeout=1800)
        out = run_as(f'cd {PHONE_RES} && tar -xf {remote_tar}', timeout=1800)
        # remove remote temp tar (our own staging file)
        shell(f'rm -f {remote_tar}')
        done_batches.add(bi)
        json.dump({'batches': sorted(done_batches), 'updated': time.strftime('%Y-%m-%d %H:%M:%S')},
                  open(state_file, 'w', encoding='utf-8'))
        print(f'[{bi+1}/{len(batches)}] ok ({time.time()-t0:.0f}s)', flush=True)

    # push DB last
    print('push updated DB ...', flush=True)
    adb(['push', DB_LOCAL, '/data/local/tmp/q85-db.sqlite'], timeout=600)
    run_as(f'cp /data/local/tmp/q85-db.sqlite {PHONE_DB}', timeout=600)
    shell('rm -f /data/local/tmp/q85-db.sqlite')
    local_sha = hashlib.sha256(open(DB_LOCAL, 'rb').read()).hexdigest()
    phone_sha = run_as(f'sha256sum {PHONE_DB}').split()[0]
    print('db sha local', local_sha[:16], 'phone', phone_sha[:16], flush=True)
    if local_sha != phone_sha:
        raise RuntimeError('DB sha mismatch after push')

    # verify sample resource hashes
    sample = [items[0][0], items[len(items)//2][0], items[-1][0]]
    for rid in sample:
        want = hashlib.sha256(open(os.path.join(RES_DIR, rid + '.webp'), 'rb').read()).hexdigest()
        got = run_as(f'sha256sum {PHONE_RES}/{rid}.webp').split()[0]
        print('sample', rid[:8], 'ok' if want == got else 'MISMATCH', flush=True)
        if want != got:
            raise RuntimeError('resource hash mismatch ' + rid)
    cnt = run_as(f'ls {PHONE_RES} | wc -l').strip()
    print('phone resources count now:', cnt, flush=True)
    print('ALL DONE', flush=True)


if __name__ == '__main__':
    main()
