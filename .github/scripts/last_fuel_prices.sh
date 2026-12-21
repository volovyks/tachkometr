#!/bin/sh
# Downloads the newest fuel-prices artifact (made once a day by fuel-prices.yml) into the folder $1: $1/fuel-prices.json.
# Needs GH_TOKEN with actions: read. When there is none yet, or GitHub does not answer, it leaves the folder empty
# and exits 0: the build then keeps the prices from site/defaults.json, and fuel-prices.yml starts from defaults.json.
dir=${1:-fuel}
mkdir -p "$dir"
id=$(gh api "repos/$GITHUB_REPOSITORY/actions/artifacts?name=fuel-prices&per_page=20" \
  --jq '[.artifacts[] | select(.expired | not)] | sort_by(.created_at) | last | .id // empty' 2>/dev/null) || id=
if [ -z "$id" ]; then echo "No fuel-prices artifact yet"; exit 0; fi
if gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/$id/zip" > "$dir/a.zip" 2>/dev/null && unzip -oq "$dir/a.zip" -d "$dir"; then
  echo "fuel-prices artifact $id:"; cat "$dir/fuel-prices.json"
else
  echo "::warning::Could not download the fuel-prices artifact $id"
fi
rm -f "$dir/a.zip"
exit 0
