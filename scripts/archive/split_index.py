#!/usr/bin/env python3
"""One-off: moves the styles and the main script out of index.html into styles.css and app.js.

Safe to run again: if index.html no longer has an inline <style> and main <script>, it does nothing.
The content moves byte for byte, so the site behaves exactly as before.
The small inline scripts stay in index.html: choosing the tab before the page is shown, and GoatCounter.

  python3 scripts/archive/split_index.py   # works on site/index.html
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SITE = ROOT / "site"
HTML = SITE / "index.html"


def main():
    s = HTML.read_text(encoding="utf-8")
    changed = False

    m = re.search(r"\n<style>\n(.*?)</style>\n", s, re.S)
    if m:
        (SITE / "styles.css").write_text(m.group(1), encoding="utf-8")
        s = s[: m.start()] + '\n<link rel="stylesheet" href="styles.css">\n' + s[m.end() :]
        changed = True

    for m in re.finditer(r"\n<script>\n(.*?)</script>\n", s, re.S):
        if "function calc(" in m.group(1):
            (SITE / "app.js").write_text(m.group(1), encoding="utf-8")
            s = s[: m.start()] + '\n<script src="app.js"></script>\n' + s[m.end() :]
            changed = True
            break

    if not changed:
        print("index.html is already split, nothing changed")
        return
    HTML.write_text(s, encoding="utf-8")
    print("index.html -> styles.css, app.js")
    subprocess.run([sys.executable, str(ROOT / "scripts" / "stamp_assets.py")], check=True)


if __name__ == "__main__":
    main()
