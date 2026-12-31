#!/usr/bin/env python3
"""نسخهٔ Cargo.toml و Cargo.lock را برای انتشار خودکار تنظیم می‌کند."""
import re
import sys
from pathlib import Path

version = sys.argv[1].strip()
if not re.fullmatch(r"\d+\.\d+\.\d+", version):
    raise SystemExit(f"invalid version: {version}")

root = Path(__file__).resolve().parent.parent
cargo = root / "Cargo.toml"
text = cargo.read_text(encoding="utf-8")
text, count = re.subn(
    r'(?m)^(\[package\][\s\S]*?^version\s*=\s*")[^"]+(")',
    lambda m: m.group(1) + version + m.group(2),
    text,
    count=1,
)
if count != 1:
    raise SystemExit("could not update version in Cargo.toml")
cargo.write_text(text, encoding="utf-8")

lock = root / "Cargo.lock"
if lock.exists():
    lock_text = lock.read_text(encoding="utf-8")
    lock_text, count = re.subn(
        r'(?m)^(name = "libgen-fa"\r?\nversion = ")[^"]+(")',
        lambda m: m.group(1) + version + m.group(2),
        lock_text,
        count=1,
    )
    if count == 1:
        lock.write_text(lock_text, encoding="utf-8")

print(f"version set to {version}")
