#!/usr/bin/env python3
"""Builds the site into _site/, the folder that is served and deployed: a copy of site/, the code of src/js/ turned from
TypeScript into JavaScript (_site/js/), and the version marks in index.html (stamp_assets.py).

  python3 scripts/build_site.py      # needs npm ci once, for the TypeScript compiler

Types are not checked here, only erased. The model pages and the rating are built after this, into the same folder.
"""

import shutil
import subprocess
import sys

from catalog import ROOT, SITE
from stamp_assets import stamp

OUT = ROOT / "_site"
COMPILER = ROOT / "node_modules" / "typescript" / "bin" / "tsc"


def main():
    if not COMPILER.is_file():
        sys.exit("The TypeScript compiler is not installed: run npm ci")
    shutil.rmtree(OUT, ignore_errors=True)
    shutil.copytree(SITE, OUT)
    subprocess.run(["node", COMPILER, "--project", ROOT / "tsconfig.build.json", "--noCheck"], check=True)
    stamp(OUT)
    print(f"{OUT.name}/: built")


if __name__ == "__main__":
    main()
