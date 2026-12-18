#!/usr/bin/env bash
# Copy the latest index.html, cars.csv and defaults.json from a folder
# (e.g. files exported from the Claude artifact) into this repo, then commit and push.
# Usage: scripts/sync.sh /path/to/exported/files
set -euo pipefail
SRC="${1:?Usage: scripts/sync.sh /path/to/exported/files}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
for f in index.html cars.csv defaults.json; do
  [ -f "$SRC/$f" ] || { echo "Missing $SRC/$f" >&2; exit 1; }
  cp "$SRC/$f" "$ROOT/$f"
done
cd "$ROOT"
python3 scripts/build_site_data.py   # cars.min.json, the packed copy of cars.csv the site loads first
if git diff --quiet -- index.html cars.csv cars.min.json defaults.json; then
  echo "Nothing changed."; exit 0
fi
git add index.html cars.csv cars.min.json defaults.json
git commit -m "Sync from Claude artifact ($(date +%Y-%m-%d))"
git push
