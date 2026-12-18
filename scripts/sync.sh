#!/usr/bin/env bash
# Copy the site files exported from a Claude artifact into this repo and rebuild what is generated from them.
# It does not commit or push: review the diff, then commit on a branch and open a pull request.
# Usage: scripts/sync.sh /path/to/exported/files
set -euo pipefail
SRC="${1:?Usage: scripts/sync.sh /path/to/exported/files}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
copied=()
for f in index.html styles.css app.js cars.csv defaults.json; do
  if [ -f "$SRC/$f" ]; then cp "$SRC/$f" "$ROOT/$f"; copied+=("$f"); fi
done
[ ${#copied[@]} -gt 0 ] || { echo "No site files in $SRC" >&2; exit 1; }
echo "Copied: ${copied[*]}"
# an export of the old single-file page is split the same way as the repo; a split page is left as it is
python3 "$ROOT/scripts/archive/split_index.py"
cd "$ROOT"
python3 scripts/build_site_data.py   # cars.min.json, the packed copy of cars.csv the site loads first
python3 scripts/stamp_assets.py      # ?v= marks of styles.css and app.js in index.html
git status --short -- index.html styles.css app.js cars.csv cars.min.json defaults.json
echo "Next: node tests/calc.test.js, then commit on a branch and open a pull request."
