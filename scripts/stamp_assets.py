#!/usr/bin/env python3
"""Puts version marks into index.html: href="styles.css?v=1a2b3c4d", src="js/main.js?v=…" and one for every module that main.js needs.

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
from pathlib import PurePosixPath

from catalog import SITE

HTML = SITE / "index.html"
STYLES = ("tokens.css", "styles.css")
ENTRY = "js/main.js"
IMPORT = re.compile(r'^(?:import|export|\}) (?:[^;"]*? )?(?:from )?"(\.{1,2}/[^"]+)"', re.M)


def marked(name):
    return f"{name}?v={hashlib.sha256((SITE / name).read_bytes()).hexdigest()[:8]}"


def resolved(importer, address):
    """ "js/ui/card.js" + "../store.js" → "js/store.js" """
    parts = list(PurePosixPath(importer).parent.parts)
    for part in PurePosixPath(address).parts:
        if part == "..":
            parts.pop()
        else:
            parts.append(part)
    return "/".join(parts)


def needed_modules(entry):
    """Every module the entry imports, directly or through another one."""
    found, queue = {entry}, [entry]
    while queue:
        name = queue.pop()
        for address in IMPORT.findall((SITE / name).read_text(encoding="utf-8")):
            module = resolved(name, address)
            if module not in found:
                found.add(module)
                queue.append(module)
    return sorted(found - {entry})


def stamped(html):
    for name in (*STYLES, ENTRY):
        html = re.sub(rf'"{re.escape(name)}(\?v=[0-9a-f]*)?"', f'"{marked(name)}"', html)
    modules = needed_modules(ENTRY)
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
