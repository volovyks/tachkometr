#!/usr/bin/env python3
"""Puts version marks into index.html: href="styles.css?v=1a2b3c4d", src="js/main.js?v=…" and one for every other module.

GitHub Pages lets browsers cache files for 10 minutes. Without a mark, a visitor could get the new
index.html with old cached code right after a deploy. The mark is the start of the file's SHA-256,
so it changes only when the file itself changes.

The modules import each other by plain relative names (import … from "./logic/cost.js"). Their marks live in an import map
in <head>, which tells the browser to load the marked address instead, and in <link rel="modulepreload">, which starts
all the downloads at once rather than one level of imports after another. A browser without import maps (Safari before 16.4)
loads the plain names: the site works there too, only without the protection above.

On main a GitHub Action (.github/workflows/site-data.yml) sets the marks, so running this by hand is optional.

  python3 scripts/stamp_assets.py           # updates the marks in index.html
  python3 scripts/stamp_assets.py --check   # only checks that the marks are current
"""

import hashlib
import json
import re
import sys

from catalog import SITE

HTML = SITE / "index.html"
ENTRY = "js/main.js"


def marked(name):
    return f"{name}?v={hashlib.sha256((SITE / name).read_bytes()).hexdigest()[:8]}"


def stamped(html):
    for name in ("styles.css", ENTRY):
        html = re.sub(rf'"{re.escape(name)}(\?v=[0-9a-f]*)?"', f'"{marked(name)}"', html)
    modules = sorted(path.relative_to(SITE).as_posix() for path in (SITE / "js").rglob("*.js"))
    modules.remove(ENTRY)
    imports = {f"./{name}": f"./{marked(name)}" for name in modules}
    head = [f'<script type="importmap">{json.dumps({"imports": imports}, separators=(",", ":"))}</script>']
    head += [f'<link rel="modulepreload" href="{marked(name)}">' for name in modules]
    return re.sub(r'<script type="importmap">.*?</script>\n(<link rel="modulepreload"[^>]*>\n)*', "\n".join(head) + "\n", html)


def main():
    old = HTML.read_text(encoding="utf-8")
    new = stamped(old)
    if new == old:
        print("index.html: version marks are up to date")
    elif "--check" in sys.argv:
        sys.exit("index.html: version marks are out of date: python3 scripts/stamp_assets.py")
    else:
        HTML.write_text(new, encoding="utf-8")
        print("index.html: version marks updated")


if __name__ == "__main__":
    main()
