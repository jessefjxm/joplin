#!/usr/bin/env python3
"""
把 PC 版 Joplin 的 WebDAV 密码和 E2EE 主密码（来自 Windows 凭据管理器）
写入 Android 定制版当前配置档案，并把 sync.target 设为 6（WebDAV）。

前提：
- 手机装的是同签名 debuggable 助手 APK（run-as 可用）；
- PC 的 Joplin 已在当前 Windows 用户下保存过同步密码/E2EE 主密码；
- 手机当前配置档案就是目标（通常为“PC 导入 ...”）。

安全：
- 不在 stdout/stderr 输出密码；
- 密码只写入手机应用私有目录中的 SQLite；
- 本地临时副本用完即删；清理前会先保存一份不含密码的手机数据库备份。
"""

from __future__ import annotations

import argparse
import ctypes
import ctypes.wintypes as wt
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from push_profile_direct import (
    Adb,
    PACKAGE,
    APP_DATA,
    PROFILES_PATH,
    DEFAULT_ADB,
    NORMAL_APK_DEFAULT,
    adb_push_file,
    normalize_config,
    pick_device,
    human,
)

DESKTOP_APP_ID = "net.cozic.joplin-desktop"
DESKTOP_PROFILE_DEFAULT = Path(r"D:\Program\Joplin\JoplinProfile")
WORK_DIR = Path(__file__).resolve().parent.parent / "work" / "phone-sync-config"


class CREDENTIAL(ctypes.Structure):
    _fields_ = [
        ("Flags", wt.DWORD),
        ("Type", wt.DWORD),
        ("TargetName", wt.LPWSTR),
        ("Comment", wt.LPWSTR),
        ("LastWritten", wt.FILETIME),
        ("CredentialBlobSize", wt.DWORD),
        ("CredentialBlob", ctypes.POINTER(ctypes.c_byte)),
        ("Persist", wt.DWORD),
        ("AttributeCount", wt.DWORD),
        ("Attributes", ctypes.c_void_p),
        ("TargetAlias", wt.LPWSTR),
        ("UserName", wt.LPWSTR),
    ]


def read_keytar_credential(target: str) -> bytes:
    advapi32 = ctypes.WinDLL("advapi32", use_last_error=True)
    advapi32.CredReadW.argtypes = [
        wt.LPCWSTR,
        wt.DWORD,
        wt.DWORD,
        ctypes.POINTER(ctypes.POINTER(CREDENTIAL)),
    ]
    advapi32.CredReadW.restype = wt.BOOL
    advapi32.CredFree.argtypes = [ctypes.c_void_p]
    p = ctypes.POINTER(CREDENTIAL)()
    if not advapi32.CredReadW(target, 1, 0, ctypes.byref(p)):
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(p.contents.CredentialBlob, p.contents.CredentialBlobSize)
    finally:
        advapi32.CredFree(p)


def decode_secret(blob: bytes) -> str:
    # node-keytar on Windows stores the password as UTF-8 bytes; older paths
    # could store UTF-16LE. Accept both, but never log the value.
    try:
        text = blob.decode("utf-8")
        if "\x00" not in text:
            return text
    except UnicodeDecodeError:
        pass
    text = blob.decode("utf-16-le")
    if "\x00" in text:
        raise RuntimeError("凭据内容包含异常 NUL")
    return text


def desktop_client_id(profile: Path) -> str:
    con = sqlite3.connect(f"file:{profile.as_posix()}/database.sqlite?mode=ro", uri=True)
    try:
        row = con.execute("select value from settings where key='clientId'").fetchone()
    finally:
        con.close()
    if not row or not row[0]:
        raise RuntimeError("PC Joplin 数据库里没有 clientId")
    return row[0]


def read_pc_credentials(profile: Path) -> tuple[str, str]:
    client_id = desktop_client_id(profile)
    webdav = decode_secret(
        read_keytar_credential(
            f"{DESKTOP_APP_ID}.setting.sync.6.password/{client_id}@joplin"
        )
    )
    master = decode_secret(
        read_keytar_credential(
            f"{DESKTOP_APP_ID}.setting.encryption.masterPassword/{client_id}@joplin"
        )
    )
    if not webdav or not master:
        raise RuntimeError("无法从 Windows 凭据管理器读取 WebDAV/E2EE 密码")
    return webdav, master


def remote_sha256(adb: Adb, path: str) -> str:
    p = adb.run_as_shell(f"sha256sum {path}")
    if p.returncode != 0:
        raise RuntimeError(
            "手机端 sha256sum 失败: " + (p.stderr or b"").decode("utf-8", "replace")[:300]
        )
    return (p.stdout or b"").decode().strip().split()[0]


def pull_db(adb: Adb, remote_path: str, local_path: Path) -> None:
    local_path.parent.mkdir(parents=True, exist_ok=True)
    with local_path.open("wb") as f:
        p = subprocess.run(
            adb.cmd("exec-out", "run-as", PACKAGE, "cat", remote_path),
            stdout=f,
            stderr=subprocess.PIPE,
            timeout=600,
        )
    if p.returncode != 0:
        raise RuntimeError(
            "拉取手机数据库失败: " + (p.stderr or b"").decode("utf-8", "replace")[:500]
        )


def push_db(adb: Adb, local_path: Path, remote_path: str) -> None:
    remote_tmp = f"/data/local/tmp/joplin-sync-{os.getpid()}.sqlite"
    try:
        adb_push_file(adb, local_path, remote_tmp)
        p = adb.run_as_shell(
            f"cp {remote_tmp} {remote_path}.new && mv {remote_path}.new {remote_path}"
        )
        if p.returncode != 0:
            raise RuntimeError(
                "写入手机数据库失败: " + (p.stderr or b"").decode("utf-8", "replace")[:300]
            )
    finally:
        adb.shell(f"rm -f {remote_tmp}")


def sanitize_backup_db(path: Path) -> None:
    """备份用于数据回滚，但不保留本次/上次写入的明文密码。"""
    con = sqlite3.connect(path)
    try:
        con.execute("pragma secure_delete=on")
        con.execute(
            "delete from settings where key in ("
            "'sync.6.password', 'encryption.masterPassword', 'encryption.passwordCache'"
            ")"
        )
        con.commit()
        con.execute("vacuum")
    finally:
        con.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="给手机 Joplin 配置 WebDAV + E2EE 同步凭据")
    parser.add_argument("--adb", default=DEFAULT_ADB if Path(DEFAULT_ADB).exists() else "adb")
    parser.add_argument("--serial", required=True)
    parser.add_argument("--desktop-profile", type=Path, default=DESKTOP_PROFILE_DEFAULT)
    parser.add_argument("--check-only", action="store_true", help="只检查凭据和手机，不写数据库")
    args = parser.parse_args()

    webdav_password, master_password = read_pc_credentials(args.desktop_profile)
    print(f"已读取 PC 凭据（不显示内容）：WebDAV {len(webdav_password)} 字符，E2EE 主密码 {len(master_password)} 字符")

    serial = pick_device(args.adb, args.serial)
    adb = Adb(args.adb, serial)
    if not adb.run_as_ok():
        raise RuntimeError("手机需要先安装 debuggable 助手 APK（run-as 不可用）。")

    p = adb.shell(f"run-as {PACKAGE} cat {PROFILES_PATH}")
    if p.returncode != 0:
        raise RuntimeError("读取手机 profiles.json 失败；请先确认 Joplin 已安装并被启动过。")
    config = normalize_config(json.loads(p.stdout.decode("utf-8")))
    profile_id = config["currentProfileId"]
    db_name = "joplin.sqlite" if profile_id == "default" else f"joplin-{profile_id}.sqlite"
    remote_db = f"{APP_DATA}/databases/{db_name}"
    print(f"手机当前配置档案: {profile_id}，数据库: {remote_db}")

    # 检查未提交日志，避免拉到不一致的数据库。
    for suffix in ("-wal", "-shm", "-journal"):
        p = adb.run_as_shell(f"wc -c < {remote_db}{suffix}")
        if p.returncode == 0:
            try:
                size = int((p.stdout or b"0").decode().strip().split()[0])
            except Exception:
                size = 0
            if size > 0:
                raise RuntimeError(f"手机数据库存在非空 {suffix}（{size} 字节），请先正常退出应用后再试。")

    tmpdir = Path(tempfile.mkdtemp(prefix="joplin-sync-"))
    local_db = tmpdir / "phone.sqlite"
    backup_dir = WORK_DIR
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime("%Y%m%d-%H%M%S")
    backup_path = backup_dir / f"phone-before-sync-{stamp}.sqlite"
    try:
        print("停止应用并拉取手机数据库...")
        adb.shell(f"am force-stop {PACKAGE}")
        time.sleep(0.5)
        remote_size = int(
            (adb.run_as_shell(f"wc -c < {remote_db}").stdout or b"0").decode().strip().split()[0]
        )
        pull_db(adb, remote_db, local_db)
        local_size = local_db.stat().st_size
        if local_size != remote_size:
            raise RuntimeError(f"数据库拉取大小不一致: 本地 {local_size}, 远端 {remote_size}")
        local_sha = hashlib.sha256(local_db.read_bytes()).hexdigest()
        if remote_sha256(adb, remote_db) != local_sha:
            raise RuntimeError("数据库 sha256 不一致，已中止。")
        shutil.copy2(local_db, backup_path)
        sanitize_backup_db(backup_path)
        print(f"已保存不含 WebDAV/E2EE 密码的原数据库备份: {backup_path}")

        con = sqlite3.connect(local_db)
        cur = con.cursor()
        settings = dict(cur.execute("select key, value from settings").fetchall())
        for needed in ("sync.6.path", "sync.6.username", "clientId"):
            if not settings.get(needed):
                raise RuntimeError(f"手机数据库缺少 {needed}，请先检查配置档案来源。")
        if settings.get("keychain.supported") not in ("0", None):
            # 手机没有可用系统密钥链；保持与导入时一致。
            print("警告: keychain.supported 不是 0，将改回 0。")
        print(
            "写前状态（不显示密码）：sync.target="
            f"{settings.get('sync.target')!r}, 已有 E2EE 主密码={bool(settings.get('encryption.masterPassword'))}, "
            f"ignoreTlsErrors={settings.get('net.ignoreTlsErrors')!r}"
        )
        if args.check_only:
            print("检查模式：不修改数据库。")
            con.close()
            adb.shell(f"am start -n {PACKAGE}/.MainActivity")
            return 0

        # PC 用的是自签名 HTTPS WebDAV；只复制忽略证书这一项，不能复制 PC 的本地限速代理。
        pc_settings = {}
        settings_json = args.desktop_profile / "settings.json"
        if settings_json.exists():
            with settings_json.open("r", encoding="utf-8") as f:
                pc_settings = json.load(f)

        # 仅写同步需要的设置。密码不会出现在输出里。
        updates = {
            "sync.target": "6",
            "sync.6.password": webdav_password,
            "encryption.masterPassword": master_password,
            "sync.resourceDownloadMode": "always",
            "keychain.supported": "0",
            "keychain.lastAvailableDrivers": "[]",
        }
        if pc_settings.get("net.ignoreTlsErrors"):
            updates["net.ignoreTlsErrors"] = "1"
        for key, value in updates.items():
            cur.execute(
                "insert into settings(key, value) values(?, ?) "
                "on conflict(key) do update set value = excluded.value",
                (key, value),
            )
        con.commit()
        if cur.execute("pragma integrity_check").fetchone()[0] != "ok":
            raise RuntimeError("修改后的数据库 integrity_check 失败")
        con.close()

        # 本地临时副本含有明文凭据：推送并校验后立即清除。
        print("写回手机并校验 sha256...")
        push_db(adb, local_db, remote_db)
        if remote_sha256(adb, remote_db) != hashlib.sha256(local_db.read_bytes()).hexdigest():
            raise RuntimeError("数据库写回后 sha256 不一致；手机原配置未被覆盖（已备份）")

        print("启动 Joplin...")
        adb.shell(f"am start -n {PACKAGE}/.MainActivity")
        time.sleep(4)
        print("完成：已设置 WebDAV 同步目标 6、WebDAV 密码、E2EE 主密码。")
        print("首次同步可能需要几分钟；请查看手机 Joplin 同步状态。")
    finally:
        # 删除本地含凭据的临时副本（先覆盖再删；不保留在 workspace）。
        if local_db.exists():
            try:
                size = local_db.stat().st_size
                with local_db.open("r+b") as f:
                    f.write(b"\0" * min(size, 4 * 1024 * 1024))
            except OSError:
                pass
            local_db.unlink(missing_ok=True)
        try:
            tmpdir.rmdir()
        except OSError:
            pass
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"错误: {exc}", file=sys.stderr)
        raise SystemExit(1)
