#!/usr/bin/env python3
"""
通过 ADB + 临时 debuggable 助手 APK，把 PC 生成的 JoplinProfileExport 直接写入
Joplin 的 Android 应用私有目录，不经过手机端“复制一份 40GB”的导入拷贝。

要求：
- 手机已开启 USB 调试并授权本机；
- 手机上装的是同签名的 debuggable 助手 APK
  （joplin-3.7.15-softcard-v2-debuggable.apk），否则 run-as 不可用；
- PC 上已用 prepare_phone_profile.py 生成 JoplinProfileExport。

脚本会：
1. 读取/创建 profiles.json，新增一个独立配置档案（不覆盖现有档案）；
2. 用 adb shell + run-as 把 joplin.sqlite 写入 databases/；
3. 用 tar 流把 resources 写入 files/resources-<profile id>/（分批、可重试、可续传）；
4. 把当前配置档案切到新档案并启动 Joplin。

不需要 root，不需要把 40GB 先放到手机外部存储；旧配置档案保持不动。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import random
import shutil
import socket
import sqlite3
import subprocess
import sys
import tarfile
import time
from pathlib import Path

DEFAULT_ADB = r"D:\Program\Android\Sdk\platform-tools\adb.exe"
PACKAGE = "net.cozic.joplin"
APP_DATA = f"/data/data/{PACKAGE}"
# 应用自己的 profiles.json 路径。Joplin 的 RNFetchBlob DocumentDir 是 files 目录。
PROFILES_PATH = f"{APP_DATA}/files/profiles.json"
BATCH_MAX_FILES = 200
BATCH_MAX_BYTES = 256 * 1024 * 1024
HELPER_APK_NAME = "joplin-3.7.15-softcard-v2-debuggable.apk"
NORMAL_APK_NAME = "joplin-3.7.15-softcard-v2.apk"
NORMAL_APK_DEFAULT = Path(__file__).resolve().parent.parent / "modern-card-ui-android-2026-12-22" / NORMAL_APK_NAME


def human(num: float) -> str:
    n = float(num)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024.0 or unit == "TB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024.0
    return f"{n:.1f} TB"


def default_config() -> dict:
    return {
        "version": 2,
        "currentProfileId": "default",
        "profiles": [{"name": "Default", "id": "default"}],
    }


def normalize_config(raw: object) -> dict:
    if not isinstance(raw, dict):
        raise ValueError("profiles.json 不是对象")
    config = default_config()
    if isinstance(raw.get("version"), int):
        config["version"] = raw["version"]
    if isinstance(raw.get("currentProfileId"), str):
        config["currentProfileId"] = raw["currentProfileId"]
    if isinstance(raw.get("profiles"), list) and raw["profiles"]:
        config["profiles"] = raw["profiles"]
    if not config["profiles"]:
        raise ValueError("profiles.json 中没有配置档案")
    return config


class Adb:
    def __init__(self, adb_path: str, serial: str | None):
        self.adb_path = adb_path
        self.serial = serial

    def cmd(self, *args: str) -> list[str]:
        base = [self.adb_path]
        if self.serial:
            base += ["-s", self.serial]
        return base + list(args)

    def check(self, *args: str, binary: bool = False) -> subprocess.CompletedProcess:
        return subprocess.run(
            self.cmd(*args),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=not binary,
            timeout=120,
        )

    def shell(self, command: str, input_bytes: bytes | None = None) -> subprocess.CompletedProcess:
        return subprocess.run(
            self.cmd("shell", command),
            input=input_bytes,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=600,
        )

    def shell_text(self, command: str) -> str:
        p = self.shell(command)
        return p.stdout.decode("utf-8", errors="replace").strip() if p.stdout else ""

    def run_as_shell(self, inner: str) -> subprocess.CompletedProcess:
        # adb shell 会把这整串命令交给 Android sh；内部不会再被 PC shell 解析。
        if "'" in inner:
            raise ValueError("内部命令不应含单引号")
        return self.shell(f"run-as {PACKAGE} sh -c '{inner}'")

    def run_as_ok(self) -> bool:
        p = self.shell(f"run-as {PACKAGE} id")
        return p.returncode == 0 and b"uid=" in (p.stdout or b"")


def pick_device(adb_path: str, serial_arg: str | None) -> str | None:
    p = subprocess.run([adb_path, "devices"], capture_output=True, text=True, timeout=30)
    devices = []
    for line in p.stdout.splitlines()[1:]:
        parts = line.split()
        if len(parts) >= 2 and parts[1] == "device":
            devices.append(parts[0])
    if serial_arg:
        if serial_arg not in devices:
            raise RuntimeError(f"设备 {serial_arg} 不在线。当前设备: {devices}")
        return serial_arg
    if not devices:
        raise RuntimeError("没有在线的 adb 设备。请连接手机并确认 USB 调试已授权。")
    if len(devices) > 1:
        raise RuntimeError(f"检测到多个设备 {devices}，请用 --serial 指定一个。")
    return devices[0]


def parse_export_dir(path: Path) -> Path:
    if (path / "joplin.sqlite").exists():
        return path
    if (path / "JoplinProfileExport" / "joplin.sqlite").exists():
        return path / "JoplinProfileExport"
    raise RuntimeError(f"{path} 里找不到 joplin.sqlite（应为 JoplinProfileExport 目录或其上一级）")


def read_local_resources(export_dir: Path, allow_missing: bool) -> tuple[list[tuple[Path, str, int]], dict]:
    db = export_dir / "joplin.sqlite"
    con = sqlite3.connect(f"file:{db.as_posix()}?mode=ro", uri=True)
    try:
        rows = con.execute("select id, file_extension from resources order by id").fetchall()
        counts = {
            "notes": con.execute("select count(*) from notes").fetchone()[0],
            "folders": con.execute("select count(*) from folders").fetchone()[0],
            "resources": len(rows),
        }
    finally:
        con.close()
    files = []
    missing = []
    for rid, ext in rows:
        p = export_dir / "resources" / f"{rid}.{ext}"
        if not p.is_file():
            missing.append(p.name)
            continue
        files.append((p, p.name, p.stat().st_size))
    if missing:
        msg = f"导出目录缺少 {len(missing)} 个资源文件（例如 {missing[:3]}）"
        if not allow_missing:
            raise RuntimeError(msg + "。请重跑 prepare_phone_profile.py 补齐，或加 --allow-missing 仅用于测试。")
        print("警告: " + msg)
    return files, counts


def build_batches(files: list[tuple[Path, str, int]]) -> list[list[tuple[Path, str, int]]]:
    batches: list[list[tuple[Path, str, int]]] = []
    cur: list[tuple[Path, str, int]] = []
    cur_bytes = 0
    for f in files:
        if cur and (len(cur) >= BATCH_MAX_FILES or cur_bytes + f[2] > BATCH_MAX_BYTES):
            batches.append(cur)
            cur = []
            cur_bytes = 0
        cur.append(f)
        cur_bytes += f[2]
    if cur:
        batches.append(cur)
    return batches


class Receiver:
    """一次 adb forward + 手机上 netcat 监听的接收会话。

    注意：Windows 上 adb shell 的 stdin 会按文本模式处理 0x1A（Ctrl-Z），
    不能用来传二进制。这里用 adb forward 建立本机 TCP 到手机 run-as 内
    netcat 的二进制通道，避免该问题，也不需要把 40GB 先放到手机存储。
    """

    def __init__(self, adb: Adb, proc: subprocess.Popen, sock: socket.socket, host_port: int, device_port: int):
        self.adb = adb
        self.proc = proc
        self.sock = sock
        self.host_port = host_port
        self.device_port = device_port

    def finish(self, timeout: int = 3600) -> None:
        try:
            self.sock.shutdown(socket.SHUT_WR)
        except OSError:
            pass
        try:
            self.sock.settimeout(300)
            while self.sock.recv(65536):
                pass
        except OSError:
            pass
        try:
            self.sock.close()
        except OSError:
            pass
        try:
            _out, err = self.proc.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            self.proc.kill()
            _out, err = self.proc.communicate()
            self._cleanup()
            raise RuntimeError("手机端接收进程超时未退出")
        self._cleanup()
        if self.proc.returncode != 0:
            raise RuntimeError(
                f"手机端接收失败 (exit {self.proc.returncode}): "
                f"{(err or b'').decode('utf-8', errors='replace')[:500]}"
            )

    def _cleanup(self) -> None:
        self.adb.check("forward", "--remove", f"tcp:{self.host_port}")
        # 清理可能残留的监听进程；失败不影响结果。
        self.adb.shell(f"run-as {PACKAGE} pkill -f 'nc -l -p {self.device_port}'")

    def abort(self) -> None:
        try:
            self.sock.close()
        except OSError:
            pass
        try:
            self.proc.kill()
        except Exception:
            pass
        try:
            self.proc.communicate(timeout=5)
        except Exception:
            pass
        self._cleanup()


def device_port_listening(adb: Adb, port: int) -> bool | None:
    """检查手机端 TCP 端口是否已有 LISTEN。返回 None 表示无法读取 /proc/net。"""
    needle = f":{port:04X}"
    readable = False
    for path in ("/proc/net/tcp", "/proc/net/tcp6"):
        p = adb.shell(f"cat {path}")
        if p.returncode != 0:
            continue
        readable = True
        for line in (p.stdout or b"").decode("ascii", errors="ignore").splitlines()[1:]:
            parts = line.split()
            if len(parts) >= 4 and parts[1].endswith(needle) and parts[3] == "0A":
                return True
    return False if readable else None


def text(value: object) -> str:
    if isinstance(value, str):
        return value
    return (value or b"").decode("utf-8", errors="replace")


def start_receiver(adb: Adb, inner: str, timeout: int = 30) -> Receiver:
    if "'" in inner:
        raise ValueError("接收命令不应包含单引号")
    device_port = random.SystemRandom().randint(20000, 60000)

    # 关键顺序：先启动手机端 netcat 监听并等它真正进入 LISTEN，再建立 adb forward。
    # 反过来做的话，`adb forward` 的本机端口会先接受连接，数据会被转发到还不存在的
    # 设备端口而丢失，表现为脚本卡在等待 adb shell 退出。
    # 另外在接收命令开头打印 READY：主机收到 READY 后才开始发送，避免 adb forward
    # 已接受本机连接、但手机端命令还没接管连接时把很小的数据（如 profiles.json）丢掉。
    # 手机端：run-as sh -> netcat 监听 -> 收到连接后把 socket 交给子命令 stdin
    device_cmd = (
        f'run-as {PACKAGE} sh -c "nc -l -p {device_port} '
        f"sh -c 'printf READY; {inner}'\""
    )
    proc = subprocess.Popen(
        adb.cmd("shell", device_cmd),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    deadline = time.time() + 15
    while time.time() < deadline:
        if proc.poll() is not None:
            err = (proc.stderr.read() or b"").decode("utf-8", errors="replace")
            raise RuntimeError(f"手机端监听提前退出 (exit {proc.returncode}): {err[:300]}")
        listening = device_port_listening(adb, device_port)
        if listening is True:
            break
        if listening is None:
            # 读不到 /proc/net 的旧设备，退回固定等待。
            time.sleep(1.0)
            break
        time.sleep(0.1)
    else:
        proc.kill()
        try:
            proc.communicate(timeout=5)
        except Exception:
            pass
        adb.shell(f"run-as {PACKAGE} pkill -f 'nc -l -p {device_port}'")
        raise RuntimeError("手机端监听没有在 15 秒内就绪")

    fwd = adb.check("forward", "tcp:0", f"tcp:{device_port}")
    if fwd.returncode != 0:
        proc.kill()
        try:
            proc.communicate(timeout=5)
        except Exception:
            pass
        adb.shell(f"run-as {PACKAGE} pkill -f 'nc -l -p {device_port}'")
        raise RuntimeError(f"adb forward 失败: {text(fwd.stderr)[:300]}")
    try:
        raw = fwd.stdout
        host_port = int(raw.strip() if isinstance(raw, str) else raw.decode().strip())
    except Exception:
        proc.kill()
        adb.check("forward", "--remove", f"tcp:{host_port if 'host_port' in locals() else 0}")
        adb.shell(f"run-as {PACKAGE} pkill -f 'nc -l -p {device_port}'")
        raise RuntimeError(f"无法解析 adb forward 返回的本机端口: {fwd.stdout!r}")

    sock = None
    last_err = None
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            candidate = socket.create_connection(("127.0.0.1", host_port), timeout=2)
            candidate.settimeout(15)
            marker = b""
            while len(marker) < 5:
                part = candidate.recv(5 - len(marker))
                if not part:
                    break
                marker += part
            if marker == b"READY":
                candidate.settimeout(None)
                sock = candidate
                break
            candidate.close()
            last_err = RuntimeError(f"未收到 READY 握手（收到 {marker!r}）")
        except OSError as e:
            last_err = e
        time.sleep(0.1)
    if sock is None:
        proc.kill()
        try:
            proc.communicate(timeout=5)
        except Exception:
            pass
        adb.check("forward", "--remove", f"tcp:{host_port}")
        adb.shell(f"run-as {PACKAGE} pkill -f 'nc -l -p {device_port}'")
        raise RuntimeError(f"连接手机接收端口失败: {last_err}")
    return Receiver(adb, proc, sock, host_port, device_port)


def send_bytes_to_device(adb: Adb, inner: str, data: bytes) -> None:
    receiver = start_receiver(adb, inner)
    try:
        receiver.sock.sendall(data)
    except Exception:
        receiver.abort()
        raise
    receiver.finish()


def send_file_to_device(adb: Adb, inner: str, path: Path, label: str = "") -> None:
    receiver = start_receiver(adb, inner)
    total = path.stat().st_size
    sent = 0
    last_print = time.time()
    try:
        with path.open("rb") as f:
            while True:
                chunk = f.read(1024 * 1024)
                if not chunk:
                    break
                receiver.sock.sendall(chunk)
                sent += len(chunk)
                now = time.time()
                if now - last_print >= 2 and total:
                    print(
                        f"  {label}{sent / 1048576:.0f}/{total / 1048576:.0f} MB",
                        flush=True,
                    )
                    last_print = now
    except Exception:
        receiver.abort()
        raise
    receiver.finish()


def adb_push_file(adb: Adb, local: Path, remote: str) -> None:
    p = subprocess.run(
        adb.cmd("push", str(local), remote),
        capture_output=True,
        text=True,
        timeout=3600,
    )
    if p.returncode != 0:
        raise RuntimeError(
            f"adb push 失败 (exit {p.returncode}): "
            f"{((p.stderr or p.stdout or '').strip())[-500:]}"
        )


def choose_transport(adb: Adb, requested: str) -> str:
    if requested in ("nc", "stage"):
        return requested
    # 华为 Android 12 的 toybox 没有 nc；自动退回到 adb push + /data/local/tmp 暂存。
    p = adb.shell(f"run-as {PACKAGE} sh -c 'nc --help >/dev/null 2>&1'")
    return "nc" if p.returncode == 0 else "stage"


def send_bytes_staged(
    adb: Adb, data: bytes, dest: str, tag: str, tmp_dir: Path
) -> None:
    local = tmp_dir / tag
    remote = f"/data/local/tmp/{tag}"
    try:
        local.write_bytes(data)
        adb_push_file(adb, local, remote)
        p = adb.run_as_shell(f"cat {remote} > {dest}.tmp && mv {dest}.tmp {dest}")
        if p.returncode != 0:
            raise RuntimeError(
                f"手机端写入失败: {(p.stderr or b'').decode('utf-8', 'replace')[:500]}"
            )
    finally:
        adb.shell(f"rm -f {remote}")
        try:
            local.unlink()
        except OSError:
            pass


def send_file_staged(adb: Adb, local: Path, dest: str, tag: str) -> None:
    remote = f"/data/local/tmp/{tag}"
    try:
        adb_push_file(adb, local, remote)
        p = adb.run_as_shell(f"cp {remote} {dest}")
        if p.returncode != 0:
            raise RuntimeError(
                f"手机端复制失败: {(p.stderr or b'').decode('utf-8', 'replace')[:500]}"
            )
    finally:
        adb.shell(f"rm -f {remote}")


def send_tar_batch_staged(
    adb: Adb,
    destination: str,
    batch: list[tuple[Path, str, int]],
    tag: str,
    tmp_dir: Path,
) -> None:
    tmp = tmp_dir / f"{tag}.tar"
    remote = f"/data/local/tmp/{tag}.tar"
    try:
        with tarfile.open(tmp, "w", format=tarfile.PAX_FORMAT) as tf:
            for path, name, _size in batch:
                tf.add(str(path), arcname=name, recursive=False)
        adb_push_file(adb, tmp, remote)
        p = adb.run_as_shell(f"cd {destination} && tar -xf {remote}")
        if p.returncode != 0:
            raise RuntimeError(
                f"tar 解包失败 (exit {p.returncode}): "
                f"{(p.stderr or b'').decode('utf-8', 'replace')[:500]}"
            )
    finally:
        adb.shell(f"rm -f {remote}")
        try:
            tmp.unlink()
        except OSError:
            pass


def send_tar_batch(adb: Adb, destination: str, batch: list[tuple[Path, str, int]]) -> None:
    inner = f"cd {destination} && tar -xf -"
    receiver = start_receiver(adb, inner)
    try:
        writer = receiver.sock.makefile("wb")
        try:
            with tarfile.open(fileobj=writer, mode="w|", format=tarfile.PAX_FORMAT) as tf:
                for path, name, _size in batch:
                    tf.add(str(path), arcname=name, recursive=False)
            writer.flush()
        finally:
            writer.close()
    except Exception:
        receiver.abort()
        raise
    receiver.finish()


def main() -> int:
    parser = argparse.ArgumentParser(description="通过 run-as 把 PC 配置档案直接写入手机 Joplin 应用私有目录")
    parser.add_argument("--export-dir", type=Path, required=True, help="JoplinProfileExport 目录（或其上一级）")
    parser.add_argument("--adb", default=DEFAULT_ADB if Path(DEFAULT_ADB).exists() else "adb")
    parser.add_argument("--serial", default=None)
    parser.add_argument("--profile-name", default=None, help="新配置档案显示名；省略则用 PC 导入 + 时间")
    parser.add_argument("--allow-missing", action="store_true", help="允许缺少资源文件（仅测试）")
    parser.add_argument("--db-only", action="store_true", help="只写入新配置档案的数据库，不传资源（先得到纯文本版）")
    parser.add_argument("--resources-only", action="store_true", help="给已经用 --db-only 建好的配置档案补传资源")
    parser.add_argument(
        "--transport",
        choices=["auto", "nc", "stage"],
        default="auto",
        help="传输通道：nc=adb forward+netcat（需要手机有 nc），stage=adb push /data/local/tmp 暂存 + run-as 解包",
    )
    parser.add_argument("--restore-normal", action="store_true", help="成功后重新安装正常版 APK（同签名，保留数据）")
    parser.add_argument("--normal-apk", type=Path, default=NORMAL_APK_DEFAULT)
    args = parser.parse_args()
    if args.db_only and args.resources_only:
        raise RuntimeError("--db-only 和 --resources-only 不能同时使用。")

    export_dir = parse_export_dir(args.export_dir)
    db_file = export_dir / "joplin.sqlite"
    resources_dir = export_dir / "resources"
    if not db_file.is_file() or not resources_dir.is_dir():
        raise RuntimeError(f"{export_dir} 不完整：需要 joplin.sqlite 和 resources/")

    # 先做本地校验，避免传了一半才发现导出不完整。
    files, counts = read_local_resources(export_dir, args.allow_missing)
    if args.db_only:
        # 纯文本阶段：数据库完整保留资源记录，但先不传资源文件。
        files = []
        batches = []
        total_bytes = 0
    else:
        batches = build_batches(files)
        total_bytes = sum(s for _, _, s in files)
    db_bytes = db_file.stat().st_size
    print(
        f"准备推送: {counts['notes']} 篇笔记, {counts['folders']} 个文件夹, "
        f"{counts['resources']} 个资源记录 / 本次 {len(files)} 个文件, "
        f"{human(total_bytes)} + 数据库 {human(db_bytes)}"
    )
    if args.db_only:
        print("--db-only：只传数据库，先建立纯文本版；之后用同一个导出目录加 --resources-only 补传资源。")

    serial = pick_device(args.adb, args.serial)
    adb = Adb(args.adb, serial)
    print(f"设备: {serial}")

    if not adb.run_as_ok():
        helper = Path(__file__).resolve().parent / HELPER_APK_NAME
        raise RuntimeError(
            "run-as 不可用。手机必须安装 debuggable 助手 APK（同签名）:\n"
            f"  {adb.adb_path} -s {serial} install -r \"{helper}\"\n"
            "如果当前装的是官方版，需要先卸载官方版（会清空手机现有数据）。"
        )

    transport = choose_transport(adb, args.transport)
    print(f"传输通道: {transport}")

    db_sha = hashlib.sha256(db_file.read_bytes()).hexdigest()
    profile_id = "pc" + db_sha[:6]
    profile_name = args.profile_name or time.strftime("PC 导入 %Y-%m-%d %H:%M")
    state_path = export_dir.parent / f"push-state-{profile_id}.json"

    # 读取现有 profile 配置
    p = adb.shell(f"run-as {PACKAGE} cat {PROFILES_PATH}")
    if p.returncode == 0 and p.stdout.strip():
        try:
            config = normalize_config(json.loads(p.stdout.decode("utf-8")))
        except Exception as e:
            raise RuntimeError(f"手机上 profiles.json 无法解析，未做任何修改: {e}")
    else:
        # 文件不存在（首次使用）或空；只接受不存在的情况。
        err = (p.stderr or b"").decode("utf-8", errors="replace")
        if "No such file" not in err and "not exist" not in err.lower():
            raise RuntimeError(f"读取手机 profiles.json 失败: {err[:300]}")
        config = default_config()

    if not args.resources_only and any(x.get("id") == profile_id for x in config["profiles"]):
        raise RuntimeError(
            f"手机上已有配置档案 {profile_id}（可能上次已导入成功）。"
            "为避免覆盖手机上的新改动，本脚本不会重复覆盖；请重新运行 prepare_phone_profile.py 生成新快照。"
        )
    if args.resources_only and not any(x.get("id") == profile_id for x in config["profiles"]):
        raise RuntimeError(
            f"手机上还没有配置档案 {profile_id}。请先用同一个导出目录运行 --db-only 建立配置档案。"
        )

    # 检查剩余空间。至少需要 DB + resources 大小 + 50MB 余量。
    df = adb.shell_text("df -k /data")
    free_bytes = None
    for line in df.splitlines()[1:]:
        parts = line.split()
        if len(parts) >= 4 and parts[0].startswith("/dev"):
            try:
                free_bytes = int(parts[3]) * 1024
            except ValueError:
                pass
    if free_bytes is not None:
        need = db_bytes + total_bytes + 50 * 1024 * 1024
        print(f"手机 /data 可用 {human(free_bytes)}，需要约 {human(need)}")
        if free_bytes < need:
            raise RuntimeError("手机可用空间不足。")

    # 停止应用，后面的 profile/DB 修改都在停止状态下进行。
    # 补传资源时不强制停止，用户可以继续看纯文本版；写资源文件不需要改数据库。
    if not args.resources_only:
        adb.shell(f"am force-stop {PACKAGE}")
        time.sleep(0.5)

    state = {}
    if state_path.exists():
        try:
            state = json.loads(state_path.read_text(encoding="utf-8"))
        except Exception:
            state = {}
        if state.get("profile_id") != profile_id or state.get("db_sha256") != db_sha:
            state = {}
    if not state:
        if args.resources_only:
            raise RuntimeError(
                "找不到续传状态文件，无法确定上次 --db-only 建立的配置档案。"
                f"请确认 {state_path} 存在，或重新运行 --db-only。"
            )
        state = {
            "profile_id": profile_id,
            "profile_name": profile_name,
            "db_sha256": db_sha,
            "completed_batches": 0,
            "batch_files": BATCH_MAX_FILES,
            "batch_bytes": BATCH_MAX_BYTES,
            "db_ok": False,
            "resources_ok": False,
        }
    if args.resources_only and not state.get("db_ok"):
        raise RuntimeError("续传状态显示数据库尚未写入；请先运行 --db-only。")
    if state.get("batch_files") != BATCH_MAX_FILES or state.get("batch_bytes") != BATCH_MAX_BYTES:
        raise RuntimeError("续传状态使用了不同的分批参数，无法安全续传；请重新生成导出目录。")

    def save_state() -> None:
        tmp = state_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, state_path)

    # 1) 数据库
    db_dst = f"{APP_DATA}/databases/joplin-{profile_id}.sqlite"
    if not state.get("db_ok"):
        p = adb.run_as_shell(f"mkdir -p {APP_DATA}/databases")
        if p.returncode != 0:
            raise RuntimeError("创建 databases 目录失败: " + (p.stderr or b"").decode("utf-8", "replace")[:300])
        print("推送数据库...", flush=True)
        if transport == "stage":
            send_file_staged(adb, db_file, db_dst, f"joplin-{profile_id}-db")
        else:
            send_file_to_device(adb, f"cat > {db_dst}", db_file, label="数据库 ")
        p = adb.run_as_shell(f"wc -c < {db_dst}")
        try:
            remote_size = int((p.stdout or b"0").decode().strip().split()[0])
        except Exception:
            remote_size = -1
        if remote_size != db_bytes:
            raise RuntimeError(f"数据库回读大小不一致: 远端 {remote_size}, 本地 {db_bytes}")
        state["db_ok"] = True
        save_state()
        print("数据库写入完成。")
    else:
        print("数据库已在上次运行写入，跳过。")

    # 2) 资源（分批 tar 流，可续传）
    res_dst = f"{APP_DATA}/files/resources-{profile_id}"
    p = adb.run_as_shell(f"mkdir -p {res_dst}")
    if p.returncode != 0:
        raise RuntimeError("创建资源目录失败: " + (p.stderr or b"").decode("utf-8", "replace")[:300])

    start_batch = int(state.get("completed_batches", 0))
    done_bytes = sum(
        sum(f[2] for f in b) for b in batches[:start_batch]
    )
    if start_batch:
        print(f"续传：已完成 {start_batch}/{len(batches)} 批，跳过 {human(done_bytes)}。")
    start_time = time.time()
    completed_bytes_this_run = 0
    stage_tmp_dir = export_dir.parent / ".stage-tmp"
    if transport == "stage":
        stage_tmp_dir.mkdir(parents=True, exist_ok=True)
    for idx in range(start_batch, len(batches)):
        batch = batches[idx]
        attempt = 0
        while True:
            attempt += 1
            print(
                f"资源批次 {idx + 1}/{len(batches)}: {len(batch)} 个文件, "
                f"{human(sum(f[2] for f in batch))} ...",
                end=" ",
                flush=True,
            )
            t0 = time.time()
            try:
                if transport == "stage":
                    send_tar_batch_staged(
                        adb, res_dst, batch, f"joplin-{profile_id}-{idx:05d}", stage_tmp_dir
                    )
                else:
                    send_tar_batch(adb, res_dst, batch)
                break
            except Exception as e:
                print(f"失败: {e}")
                if attempt >= 3:
                    raise
                print("2 秒后重试...", flush=True)
                time.sleep(2)
        elapsed = max(time.time() - t0, 0.001)
        completed_bytes_this_run += sum(f[2] for f in batch)
        done_bytes += sum(f[2] for f in batch)
        rate = completed_bytes_this_run / max(time.time() - start_time, 0.001)
        remaining = total_bytes - done_bytes
        eta = remaining / rate if rate else 0
        print(
            f"OK ({human(sum(f[2] for f in batch) / elapsed)}/s, "
            f"总 {done_bytes}/{total_bytes} = {done_bytes / max(total_bytes, 1) * 100:.1f}%, "
            f"约剩 {int(eta)}s)",
            flush=True,
        )
        state["completed_batches"] = idx + 1
        save_state()

    if not args.db_only and state.get("completed_batches", 0) == len(batches):
        state["resources_ok"] = True
        save_state()

    # 3) 校验资源文件数量（只数文件；resource 目录里还会有 pluginAssets/ 等子目录）
    if not args.allow_missing:
        p = adb.run_as_shell(f"find {res_dst} -maxdepth 1 -type f | wc -l")
        try:
            remote_count = int((p.stdout or b"0").decode().strip().split()[0])
        except Exception:
            remote_count = -1
        if remote_count != len(files):
            raise RuntimeError(f"资源文件数不一致: 远端 {remote_count}, 本地 {len(files)}")
    print(f"资源写入完成: {len(files)} 个文件。")

    # 4) 写入 profiles.json：新增档案并切到当前。先写临时文件再 mv。
    if not args.resources_only:
        config["profiles"] = list(config["profiles"]) + [{"name": profile_name, "id": profile_id}]
        config["currentProfileId"] = profile_id
        payload = json.dumps(config, ensure_ascii=False, indent="\t").encode("utf-8")
        if transport == "stage":
            send_bytes_staged(
                adb, payload, PROFILES_PATH, f"joplin-{profile_id}-profiles.json", stage_tmp_dir
            )
        else:
            tmp_path = PROFILES_PATH + ".tmp"
            send_bytes_to_device(
                adb,
                f"cat > {tmp_path} && mv {tmp_path} {PROFILES_PATH}",
                payload,
            )
        # 回读确认切换成功。
        p = adb.shell(f"run-as {PACKAGE} cat {PROFILES_PATH}")
        if p.returncode != 0:
            raise RuntimeError("写入 profiles.json 后回读失败")
        check_config = normalize_config(json.loads(p.stdout.decode("utf-8")))
        if check_config.get("currentProfileId") != profile_id:
            raise RuntimeError("profiles.json 回读后当前配置档案不是新档案")
        print(f"已切换配置档案: {profile_name} ({profile_id})")
    else:
        print(f"资源补传模式：配置档案 {profile_id} 已存在，不修改 profiles.json。")

    # 5) 启动应用。
    if not args.resources_only:
        adb.shell(f"am start -n {PACKAGE}/.MainActivity")
        time.sleep(4)
        top = adb.shell_text("dumpsys activity activities | grep topResumedActivity | head -1")
        print("启动状态:", top)
    else:
        print("资源补传模式：不重启应用，保持你当前的使用状态。")

    # 6) 可选：把 debuggable 助手换回正常 APK（同签名，数据保留）。
    if args.restore_normal:
        if not args.normal_apk.is_file():
            raise RuntimeError(f"找不到正常版 APK: {args.normal_apk}")
        print(f"重新安装正常版 APK: {args.normal_apk}")
        p = subprocess.run(
            adb.cmd("install", "-r", str(args.normal_apk)),
            capture_output=True,
            text=True,
            timeout=600,
        )
        print((p.stdout or "").strip().splitlines()[-1] if p.stdout else "")
        if p.returncode != 0:
            raise RuntimeError("安装正常版失败: " + (p.stderr or "")[:500])
        adb.shell(f"am start -n {PACKAGE}/.MainActivity")

    print("完成。请打开手机 Joplin 检查笔记/图片；旧配置档案仍保留在配置档案列表里。")
    print("如果之后不需要 debuggable 助手，请安装正常版 APK（同签名，数据保留）。")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n已中断；已完成的资源批次记录在 push-state 文件里，重跑可续传。", file=sys.stderr)
        raise SystemExit(130)
    except Exception as exc:
        print(f"错误: {exc}", file=sys.stderr)
        raise SystemExit(1)
