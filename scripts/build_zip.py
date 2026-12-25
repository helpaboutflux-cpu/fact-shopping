#!/usr/bin/env python3
"""Zip the MV3 extension into public/downloads/factbadge-extension-v1.0.0.zip and record its size."""
import hashlib
import json
import os
import zipfile
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension")
OUT = os.path.join(ROOT, "public", "downloads")
os.makedirs(OUT, exist_ok=True)
MANIFEST = json.load(open(os.path.join(EXT, "manifest.json"), encoding="utf-8"))
VERSION = MANIFEST["version"]
ZIP_PATH = os.path.join(OUT, f"factbadge-extension-v{VERSION}.zip")

FILES = ["manifest.json", "content.js", "popup.html", "popup.js", "icons/icon16.png", "icons/icon32.png", "icons/icon48.png", "icons/icon128.png", "README.md"]

with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for rel in FILES:
        src = os.path.join(EXT, rel)
        if not os.path.exists(src):
            raise SystemExit(f"missing {rel}")
        zi = zipfile.ZipInfo(rel, date_time=(2026, 12, 25, 0, 0, 0))
        zi.compress_type = zipfile.ZIP_DEFLATED
        zi.external_attr = 0o644 << 16
        z.writestr(zi, open(src, "rb").read())

data = open(ZIP_PATH, "rb").read()
sha = hashlib.sha256(data).hexdigest()
meta_path = os.path.join(ROOT, "src", "lib", "meta.json")
meta = json.load(open(meta_path, encoding="utf-8")) if os.path.exists(meta_path) else {}
meta.update({
    "zipBytes": len(data),
    "zipSha256": sha,
    "zipPath": f"/downloads/factbadge-extension-v{VERSION}.zip",
    "builtAt": datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="seconds"),
})
json.dump(meta, open(meta_path, "w", encoding="utf-8"), ensure_ascii=False)
print(f"{ZIP_PATH}: {len(data)} bytes · sha256 {sha[:16]}… · files {len(FILES)}")
