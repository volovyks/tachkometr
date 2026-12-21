#!/usr/bin/env python3
"""Puts version marks for styles.css and app.js into index.html: href="styles.css?v=1a2b3c4d".

GitHub Pages lets browsers cache files for 10 minutes. Without a mark, a visitor could get the new
index.html with an old cached app.js right after a deploy. The mark is the start of the file's SHA-256,
so it changes only when the file itself changes.

On main a GitHub Action (.github/workflows/site-data.yml) sets the marks, so running this by hand is optional.

  python3 scripts/stamp_assets.py           # updates the marks in index.html
  python3 scripts/stamp_assets.py --check   # only checks that the marks are current
"""

import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"  # the files the site serves
HTML = SITE / "index.html"
ASSETS = ["styles.css", "app.js"]


def stamped(html):
    for name in ASSETS:
        path = SITE / name
        if not path.exists():
            continue
        v = hashlib.sha256(path.read_bytes()).hexdigest()[:8]
        html = re.sub(r'(["\'])' + re.escape(name) + r"(\?v=[0-9a-f]*)?\1", lambda m: f"{m.group(1)}{name}?v={v}{m.group(1)}", html)
    return html


def main():
    old = HTML.read_text(encoding="utf-8")
    new = stamped(old)
    if "--check" in sys.argv:
        if new != old:
            sys.exit("index.html: version marks of styles.css/app.js are out of date: python3 scripts/stamp_assets.py")
        print("index.html: version marks are up to date")
        return
    if new != old:
        HTML.write_text(new, encoding="utf-8")
        print("index.html: version marks updated")
    else:
        print("index.html: version marks are up to date")


if __name__ == "__main__":
    main()
