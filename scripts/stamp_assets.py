"""Puts version marks into index.html of the built site: one for every style (css/card.css?v=1a2b3c4d)
and every module of the code (js/main.js?v=… and all that it needs).

GitHub Pages lets browsers cache files for 10 minutes. Without a mark, a visitor could get the new
index.html with old cached code right after a deploy. The mark is the start of the file's SHA-256,
so it changes only when the file itself changes.

The modules import each other by plain relative names (import … from "./logic/cost.js"). Their marks live in an import map
in <head>, which tells the browser to load the marked address instead, and in <link rel="modulepreload">, which starts
all the downloads at once rather than one level of imports after another. A browser without import maps (Safari before 16.4)
loads the plain names: the site works there too, only without the protection above.

site/index.html itself has no marks: scripts/build_site.py sets them in _site/ on every build.
"""

import hashlib
import json
import re
from pathlib import PurePosixPath

ENTRY = "js/main.js"
IMPORT = re.compile(r'^(?:import|export|\}) (?:[^;"]*? )?(?:from )?"(\.{1,2}/[^"]+)"', re.M)


def marked(site, name):
    return f"{name}?v={hashlib.sha256((site / name).read_bytes()).hexdigest()[:8]}"


def resolved(importer, address):
    """ "js/ui/card.js" + "../store.js" → "js/store.js" """
    parts = list(PurePosixPath(importer).parent.parts)
    for part in PurePosixPath(address).parts:
        if part == "..":
            parts.pop()
        else:
            parts.append(part)
    return "/".join(parts)


def needed_modules(site, entry):
    """Every module the entry imports, directly or through another one."""
    found, queue = {entry}, [entry]
    while queue:
        name = queue.pop()
        for address in IMPORT.findall((site / name).read_text(encoding="utf-8")):
            module = resolved(name, address)
            if module not in found:
                found.add(module)
                queue.append(module)
    return sorted(found - {entry})


def stamped(site, html):
    html = re.sub(r'"(css/[\w-]+\.css|js/main\.js)(\?v=[0-9a-f]*)?"', lambda link: f'"{marked(site, link[1])}"', html)
    modules = needed_modules(site, ENTRY)
    imports = {f"./{name}": f"./{marked(site, name)}" for name in modules}
    head = [f'<script type="importmap">{json.dumps({"imports": imports}, separators=(",", ":"))}</script>']
    head += [f'<link rel="modulepreload" href="{marked(site, name)}">' for name in modules]
    return re.sub(r'<script type="importmap">.*?</script>\n(<link rel="modulepreload"[^>]*>\n)*', "\n".join(head) + "\n", html)


def stamp(site):
    page = site / "index.html"
    page.write_text(stamped(site, page.read_text(encoding="utf-8")), encoding="utf-8")
