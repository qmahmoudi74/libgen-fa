#!/usr/bin/env python3
"""ساخت latest.json برای به‌روزرسانی خودکار از فایل‌های خروجی rune bundle."""
import hashlib
import json
import sys
from pathlib import Path

version = sys.argv[1].strip()
dist = Path(sys.argv[2])
out = Path(sys.argv[3])
repo = "qmahmoudi74/libgen-fa"
tag = f"app-v{version}"

files = [p for p in dist.rglob("*") if p.is_file() and not p.name.endswith(".bundle.json")]


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def url_for(path: Path) -> str:
    return f"https://github.com/{repo}/releases/download/{tag}/{path.name}"


platforms = {}
for path in sorted(files, key=lambda p: p.name):
    name = path.name.lower()
    entry = None
    if name.endswith("-setup.exe") and "windows" in name:
        entry = "windows-x86_64"
    elif name.endswith(".appimage") and "x86_64" in name:
        entry = "linux-x86_64"
    elif name.endswith(".deb") and "amd64" in name:
        entry = "linux-x86_64-deb"
    elif name.endswith(".dmg") and "aarch64" in name:
        entry = "darwin-aarch64"
    elif name.endswith(".dmg") and "x86_64" in name:
        entry = "darwin-x86_64"
    elif name.endswith(".app.zip") and "aarch64" in name:
        entry = "darwin-aarch64-app"
    elif name.endswith(".app.zip") and "x86_64" in name:
        entry = "darwin-x86_64-app"
    if entry and entry not in platforms:
        platforms[entry] = {
            "url": url_for(path),
            "sha256": digest(path),
            "size": path.stat().st_size,
        }

if not platforms:
    raise SystemExit(f"no release artifacts found in {dist}")

payload = {
    "version": version,
    "notes": "نسخهٔ جدید کتابخانهٔ فارسی — بهبودها و رفع اشکال‌ها. مدل‌های هوش مصنوعی پس از اولین اجرا به‌صورت خودکار دانلود می‌شوند.",
    "pub_date": __import__("datetime").datetime.now(__import__("datetime").timezone.utc)
    .replace(microsecond=0)
    .isoformat()
    .replace("+00:00", "Z"),
    "platforms": platforms,
}
out.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("latest.json platforms:", ", ".join(sorted(platforms)))
