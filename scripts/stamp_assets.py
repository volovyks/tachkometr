#!/usr/bin/env python3
"""Ставить у index.html мітку версії для styles.css і app.js: href="styles.css?v=1a2b3c4d".

GitHub Pages дозволяє браузеру 10 хвилин тримати файли в кеші. Без мітки відвідувач після оновлення сайту
може отримати новий index.html зі старим app.js. Мітка — початок SHA-256 вмісту файлу, тож змінюється
лише тоді, коли змінився сам файл.

На main мітки ставить GitHub Action (.github/workflows/site-data.yml), руками запускати не обов'язково.

  python3 scripts/stamp_assets.py           # оновлює мітки в index.html
  python3 scripts/stamp_assets.py --check   # лише перевіряє, що мітки актуальні
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "index.html"
ASSETS = ["styles.css", "app.js"]


def stamped(html):
    for name in ASSETS:
        path = ROOT / name
        if not path.exists():
            continue
        v = hashlib.sha256(path.read_bytes()).hexdigest()[:8]
        html = re.sub(r'(["\'])' + re.escape(name) + r'(\?v=[0-9a-f]*)?\1', lambda m: f"{m.group(1)}{name}?v={v}{m.group(1)}", html)
    return html


def main():
    old = HTML.read_text(encoding="utf-8")
    new = stamped(old)
    if "--check" in sys.argv:
        if new != old:
            sys.exit("index.html: мітки версій styles.css/app.js застарілі: python3 scripts/stamp_assets.py")
        print("index.html: мітки версій актуальні")
        return
    if new != old:
        HTML.write_text(new, encoding="utf-8")
        print("index.html: мітки версій оновлено")
    else:
        print("index.html: мітки версій актуальні")


if __name__ == "__main__":
    main()
