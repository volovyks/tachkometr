#!/usr/bin/env python3
"""Виносить стилі й головний скрипт з index.html в окремі файли: styles.css і app.js.

Одноразовий і безпечний для повтору: якщо в index.html уже немає вбудованих <style> і головного <script>,
нічого не робить. Вміст переноситься байт у байт, тому поведінка сайту не змінюється.
Маленькі вбудовані скрипти лишаються в index.html: вибір вкладки до показу сторінки і лічильник GoatCounter.

  python3 scripts/split_index.py
"""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "index.html"


def main():
    s = HTML.read_text(encoding="utf-8")
    changed = False

    m = re.search(r"\n<style>\n(.*?)</style>\n", s, re.S)
    if m:
        (ROOT / "styles.css").write_text(m.group(1), encoding="utf-8")
        s = s[: m.start()] + '\n<link rel="stylesheet" href="styles.css">\n' + s[m.end():]
        changed = True

    for m in re.finditer(r"\n<script>\n(.*?)</script>\n", s, re.S):
        if "function calc(" in m.group(1):
            (ROOT / "app.js").write_text(m.group(1), encoding="utf-8")
            s = s[: m.start()] + '\n<script src="app.js"></script>\n' + s[m.end():]
            changed = True
            break

    if not changed:
        print("index.html уже розділений, нічого не змінено")
        return
    HTML.write_text(s, encoding="utf-8")
    print("index.html -> styles.css, app.js")
    subprocess.run([sys.executable, str(ROOT / "scripts" / "stamp_assets.py")], check=True)


if __name__ == "__main__":
    main()
