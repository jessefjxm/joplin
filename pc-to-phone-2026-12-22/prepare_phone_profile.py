#!/usr/bin/env python3
"""
把 PC 版 Joplin 的 JoplinProfile 转换成 Android 定制版可导入的
JoplinProfileExport（joplin.sqlite + resources）。

本脚本只读取 PC 上的源 profile，所有修改都发生在副本上：
- 用 SQLite backup API 做一致性快照；
- 只复制 resources 表中被引用的资源文件，跳过 .crypted（E2EE 同步缓存）；
- 把 PC 的 settings.json 中适合同步到手机的部分写入副本数据库的 settings 表；
- 生成新的 clientId，默认把 sync.target 设为 0（禁用），避免刚导入就联网同步；
- 清除 PC 专用/密钥类设置，不携带同步密码或 E2EE 主密码；
- 输出可直接交给定制版 APK “从官方版导入配置档案”的目录。

兼容性前提：Android 定制版 v2（Joplin 3.7.15）与 PC 版 Joplin 3.7.27 的
数据库版本均为 54。已在 Android 14 模拟器用 11,992 篇笔记 / 35,760 个资源
记录验证过 PC 数据库可被手机版直接打开（见同目录 README）。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import time
import uuid
from pathlib import Path

DEFAULT_PROFILE = Path(r"D:\Program\Joplin\JoplinProfile")
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "pc-to-phone-export"

# 允许从 PC 的 settings.json 带入手机的设置。手机版把这些设置保存在数据库的
# settings 表里（PC 版很多 UI/同步设置保存在 settings.json 里）。
SETTINGS_ALLOWLIST = [
    "locale",
    "theme",
    "themeAutoDetect",
    "dateFormat",
    "timeFormat",
    "editor.codeView",
    "editor.spellcheck",
    "markdown.plugin.softbreaks",
    "markdown.plugin.typographer",
    "notes.sortOrder.field",
    "notes.sortOrder.reverse",
    "notes.perFieldReverse",
    "notes.sharedSortOrder",
    "sync.interval",
    "sync.maxConcurrentConnections",
    "sync.allowUnsupportedProviders",
    "sync.mobileWifiOnly",
    "linking.extraAllowedExtensions",
    "imageResizing",
    "spellChecker.languages",
    # 只复制“忽略自签名 HTTPS 证书错误”；PC 的本地限速代理 net.proxy* 绝不能带入手机。
    "net.ignoreTlsErrors",
]

# 这些同步配置有助于用户在手机上继续使用同一 WebDAV 目标，但密码不复制。
# 导入后 sync.target 被强制设为 0；用户需要自行选择 WebDAV 并输入密码。
SYNC_PATH_KEYS = ["sync.6.path", "sync.6.username"]

# 桌面端密钥链/网络/更新等，不属于要迁移的笔记数据。
DROP_SETTINGS_SQL = [
    "api.token",
    "autoUpdateEnabled",
    "featureFlag.autoUpdaterServiceEnabled",
    "clipperServer.autoStart",
    "notes.listRendererId",
    "ui.layout",
    "window-state-prod.json",
    "encryption.masterPassword",
    "encryption.passwordCache",
    "sync.6.password",
]


def eprint(*args: object) -> None:
    print(*args, file=sys.stderr)


def human(num: float) -> str:
    n = float(num)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if abs(n) < 1024.0 or unit == "TB":
            return f"{n:.1f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024.0
    return f"{n:.1f} TB"


def value_to_setting_string(value: object) -> str:
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(int(value)) if float(value).is_integer() else str(value)
    if isinstance(value, (dict, list)):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return "" if value is None else str(value)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def is_joplin_running() -> bool:
    # 仅用于提醒，不阻止脚本运行。用 tasklist 避免额外依赖。
    try:
        import subprocess

        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq Joplin.exe", "/NH"],
            capture_output=True,
            text=True,
            timeout=10,
        ).stdout
        return "Joplin.exe" in out
    except Exception:
        return False


def snapshot_database(source_db: Path, target_db: Path) -> None:
    target_db.parent.mkdir(parents=True, exist_ok=True)
    tmp = target_db.with_suffix(target_db.suffix + ".tmp")
    if tmp.exists():
        tmp.unlink()
    src = sqlite3.connect(f"file:{source_db.as_posix()}?mode=ro", uri=True)
    dst = sqlite3.connect(tmp)
    try:
        src.backup(dst, pages=8192)
    finally:
        dst.close()
        src.close()
    os.replace(tmp, target_db)


def convert_database(
    db_path: Path,
    settings_json_path: Path,
    report: dict,
) -> None:
    con = sqlite3.connect(db_path)
    cur = con.cursor()

    # 1) 桌面端密钥链中的秘密不带到手机：桌面用 Windows 密钥链，手机版缺少
    #    keychain 时会把安全设置存到数据库；这些 DPAPI 值在手机上无法使用。
    cur.execute("delete from key_values where key like 'KeychainServiceDriver.%'")

    # 2) 清掉 PC 专用插件设置，只保留跨端使用的日记插件设置。
    cur.execute(
        "delete from settings where key like 'plugin-%' "
        "and key not like 'plugin-com.leenzhu.journal.%'"
    )
    cur.execute(
        "delete from settings where key in ('plugins.states','installedDefaultPlugins')"
    )

    # 3) 删除 PC 专用、联网/更新相关以及任何明文密码设置。
    for key in DROP_SETTINGS_SQL:
        cur.execute("delete from settings where key = ?", (key,))
    cur.execute("delete from settings where key like 'net.%'")
    cur.execute("delete from settings where key like 'plugin-io.github.jackgruber.%'")
    cur.execute(
        "delete from settings where key like 'plugin-io.github.personalizedrefrigerator.%'"
    )

    # 4) 从 PC settings.json 合并允许的设置到数据库。
    if settings_json_path.exists():
        with settings_json_path.open("r", encoding="utf-8") as f:
            pc_settings = json.load(f)
        for key in SETTINGS_ALLOWLIST + SYNC_PATH_KEYS:
            if key in pc_settings and not key.lower().endswith("password"):
                cur.execute(
                    "insert into settings(key, value) values(?, ?) "
                    "on conflict(key) do update set value = excluded.value",
                    (key, value_to_setting_string(pc_settings[key])),
                )
        # 记录实际从 settings.json 带入的键，便于审计。
        report["copied_json_settings"] = sorted(
            k for k in SETTINGS_ALLOWLIST + SYNC_PATH_KEYS if k in pc_settings
        )
    else:
        report["copied_json_settings"] = []

    # 5) 手机侧行为：
    #    - 新 clientId：不要把手机伪装成桌面端同一个同步客户端；
    #    - sync.target=0：导入后默认不自动同步，由用户检查后再启用；
    #    - 手机没有可用的系统密钥链，按手机版的常见状态设置。
    new_client_id = uuid.uuid4().hex
    for key, value in [
        ("clientId", new_client_id),
        ("sync.target", "0"),
        ("keychain.supported", "0"),
        ("keychain.lastAvailableDrivers", "[]"),
    ]:
        cur.execute(
            "insert into settings(key, value) values(?, ?) "
            "on conflict(key) do update set value = excluded.value",
            (key, value),
        )
    report["new_client_id"] = new_client_id

    # 6) 校验副本。
    integrity = cur.execute("pragma integrity_check").fetchone()[0]
    if integrity != "ok":
        raise RuntimeError(f"复制后的数据库 integrity_check 失败: {integrity}")
    report["integrity_check"] = integrity
    report["counts"] = {
        "notes": cur.execute("select count(*) from notes").fetchone()[0],
        "folders": cur.execute("select count(*) from folders").fetchone()[0],
        "resources": cur.execute("select count(*) from resources").fetchone()[0],
        "tags": cur.execute("select count(*) from tags").fetchone()[0],
        "note_tags": cur.execute("select count(*) from note_tags").fetchone()[0],
    }
    report["db_version"] = cur.execute("select version from version").fetchone()[0]

    # 读取资源表，后面复制资源时使用。
    report["resource_files"] = cur.execute(
        "select id, file_extension from resources order by id"
    ).fetchall()
    con.commit()
    con.close()


def copy_resources(
    source_resource_dir: Path,
    target_resource_dir: Path,
    records: list[tuple[str, str]],
    *,
    sample: int | None,
    copy_all: bool,
    allow_missing: bool,
    report: dict,
) -> None:
    target_resource_dir.mkdir(parents=True, exist_ok=True)
    selected = records if sample is None else records[:sample]
    if copy_all is False:
        selected = []

    files = []
    missing = []
    for rid, ext in selected:
        src = source_resource_dir / f"{rid}.{ext}"
        if not src.exists():
            missing.append(src.name)
            continue
        files.append((src, target_resource_dir / src.name))

    if missing:
        msg = f"源 resources 缺少 {len(missing)} 个数据库引用的文件，例如: {missing[:5]}"
        if allow_missing:
            eprint("警告: " + msg)
            report.setdefault("warnings", []).append(msg)
        else:
            raise RuntimeError(msg + "。可加 --allow-missing 忽略，但不建议。")

    total_bytes = sum(src.stat().st_size for src, _ in files)
    total_files = len(files)
    print(f"资源文件: {total_files} 个，共 {human(total_bytes)}")
    print("复制中（已存在的同大小同 mtime 文件会跳过，可中断后重跑）...")
    done_files = 0
    done_bytes = 0
    skipped = 0
    copied = 0
    start = time.time()
    last_print = start
    for src, dst in files:
        src_stat = src.stat()
        need = True
        if dst.exists():
            try:
                dst_stat = dst.stat()
                if (
                    dst_stat.st_size == src_stat.st_size
                    and dst_stat.st_mtime_ns == src_stat.st_mtime_ns
                ):
                    need = False
            except OSError:
                need = True
        if need:
            tmp = dst.with_name(dst.name + ".part")
            shutil.copy2(src, tmp)
            os.replace(tmp, dst)
            copied += 1
        else:
            skipped += 1
        done_files += 1
        done_bytes += src_stat.st_size

        now = time.time()
        if now - last_print >= 2 or done_files == total_files:
            elapsed = max(now - start, 0.001)
            speed = done_bytes / elapsed
            pct = (done_bytes / total_bytes * 100) if total_bytes else 100
            eta = (total_bytes - done_bytes) / speed if speed else 0
            print(
                f"  {done_files}/{total_files} 个 ({pct:5.1f}%)  "
                f"{human(done_bytes)} / {human(total_bytes)}  "
                f"{human(speed)}/s  剩余约 {int(eta)}s",
                flush=True,
            )
            last_print = now

    report["resources_copied"] = {
        "files": total_files,
        "bytes": total_bytes,
        "copied": copied,
        "skipped_same_size_mtime": skipped,
        "missing": len(missing),
        "sample": sample,
        "crypted_copied": False,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="生成 Android 定制版 Joplin 可导入的 PC 配置档案（joplin.sqlite + resources）。"
    )
    parser.add_argument("--profile", type=Path, default=DEFAULT_PROFILE, help="PC Joplin profile 目录")
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUT,
        help="输出根目录；最终会创建 <out>/JoplinProfileExport",
    )
    parser.add_argument(
        "--db-only",
        action="store_true",
        help="只生成 joplin.sqlite，不复制资源（用于结构/兼容性测试）",
    )
    parser.add_argument(
        "--sample",
        type=int,
        default=None,
        metavar="N",
        help="只复制前 N 个资源文件（测试用；数据库仍包含全部资源记录）",
    )
    parser.add_argument(
        "--allow-missing",
        action="store_true",
        help="源 resources 缺少数据库引用文件时继续（默认报错）",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="输出已存在时仍然覆盖 joplin.sqlite（资源文件按大小/mtime 增量补齐）",
    )
    args = parser.parse_args()

    profile: Path = args.profile
    source_db = profile / "database.sqlite"
    source_resources = profile / "resources"
    settings_json = profile / "settings.json"
    if not source_db.exists():
        eprint(f"找不到 {source_db}")
        return 1
    if not source_resources.is_dir():
        eprint(f"找不到 {source_resources}")
        return 1

    out_root: Path = args.out
    export_dir = out_root / "JoplinProfileExport"
    target_db = export_dir / "joplin.sqlite"
    if target_db.exists() and not args.force:
        eprint(f"输出已存在: {target_db}\n如确认覆盖数据库副本（资源会增量补齐），加 --force")
        return 1
    export_dir.mkdir(parents=True, exist_ok=True)

    if is_joplin_running():
        print("提示: 检测到 Joplin.exe 正在运行。数据库使用在线备份快照；")
        print("      资源若在复制期间被改写，重跑本脚本可增量修正。为最稳妥，建议在同步/压缩空闲时执行。")

    print(f"源 profile: {profile}")
    print(f"输出: {export_dir}")

    stage = export_dir / "joplin.sqlite"
    snapshot_database(source_db, stage)
    print(f"已生成数据库快照: {human(stage.stat().st_size)}")

    report: dict = {
        "created_at": time.strftime("%Y-%m-%d %H:%M:%S"),
        "source_profile": str(profile),
        "source_database_sha256": sha256_file(source_db),
        "output_database_sha256": sha256_file(stage),
        "crypted_cache": "not copied (E2EE cache; phone regenerates as needed)",
    }
    convert_database(stage, settings_json, report)
    print(
        "数据库已转换: "
        f"{report['counts']['notes']} 篇笔记, "
        f"{report['counts']['folders']} 个文件夹, "
        f"{report['counts']['resources']} 个资源, db version {report['db_version']}"
    )
    print("同步设置: sync.target=0（禁用），已保留 WebDAV 路径/用户名；密码需在手机上手输。")

    copy_resources(
        source_resources,
        export_dir / "resources",
        report.pop("resource_files"),
        sample=args.sample,
        copy_all=not args.db_only,
        allow_missing=args.allow_missing,
        report=report,
    )

    # 再校验一次：数据库引用的每个资源文件是否都已复制到位。
    if not args.db_only and args.sample is None and not args.allow_missing:
        con = sqlite3.connect(stage)
        missing = []
        for rid, ext in con.execute("select id, file_extension from resources"):
            if not (export_dir / "resources" / f"{rid}.{ext}").exists():
                missing.append(f"{rid}.{ext}")
        con.close()
        if missing:
            raise RuntimeError(f"复制完成后仍缺 {len(missing)} 个资源文件: {missing[:5]}")
        report["missing_after_copy"] = 0

    report["output_dir"] = str(export_dir)
    manifest = out_root / "migration-manifest.json"
    manifest.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"完成。清单: {manifest}")
    print(f"把 {export_dir} 整个目录传到手机后，在定制版里用“从官方版导入配置档案”导入。")
    print("提醒: 手机导入时会在本机新建一个配置档案，原手机配置档案不会被覆盖；")
    print("      导入需要同时容纳外部暂存目录和目标档案（约 2 倍资源大小）。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
