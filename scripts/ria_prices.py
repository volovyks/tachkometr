#!/usr/bin/env python3
"""Updates car prices from AUTO.RIA in one command: the median listing price of a model by year and fuel.

  python3 scripts/ria_prices.py --budget 1000            # fetch stale prices, update years.csv and cars.csv
  python3 scripts/ria_prices.py --offline                # no requests: only apply what is already cached
  python3 scripts/ria_prices.py --budget 300 --dry-run   # show what would change without writing anything

Only rows whose price already comes from AUTO.RIA (ownership.csv price_source = ria-..., ~11k). Manual rows
(~6k) are estimated more precisely than the model median by fuel (AMG, RS, Performance cost more than the average model),
so the script leaves them alone.

1. For each such row of data/catalog/years.csv works out the request: RIA brand and model, year and fuel
   (for ria-model-year rows, without fuel, as they were collected).
2. Requests what is missing from the cache or older than --max-age days, oldest first; at most --budget requests.
   The key is the RIA_API_KEY environment variable. The cache (RIA_CACHE) is the one ria_new_years.py reads.
3. Where there are at least 5 listings, sets price_usd = median rounded to $100 and price_checked = request date.
   Changes over 40% are not applied but listed separately: worth a look by hand.
4. Runs ria_new_years.py (new years, evening out prices), build_cars.py and the tests.

The RIA plan has a request limit (in December 2026 it ran out at ~11k). Every response is cached,
so an interrupted run continues from the same place, and a full cycle can be spread over several days.
"""

import argparse
import csv
import datetime
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from catalog import CATALOG, MIN_LISTINGS, PRICE_CHECK, RIA_CACHE, RIA_FUEL_ID, ROOT, average_price_file, read_csv, read_index, to_float, write_csv
from pricing import round_price
from ria_new_years import median_of

API = "https://developers.ria.com/auto/average_price"
MAX_JUMP = 0.40
LOG = PRICE_CHECK / "log.csv"
LOG_FIELDS = ["date", "id", "name", "year", "fuel", "old_usd", "new_usd", "listings"]


def request_for(engine, year, model, brand_id, price_source):
    """(cache file, request parameters), or None when the price of the row does not come from an AUTO.RIA request."""
    if price_source not in ("ria-fuel", "ria-model-year") or not brand_id or not model["ria_model_id"]:
        return None  # ria-other-fuel is recomputed by ria_new_years.py
    fuel_id = RIA_FUEL_ID.get(engine["fuel"], "") if price_source == "ria-fuel" else ""
    params = {"main_category": 1, "marka_id": brand_id, "model_id": model["ria_model_id"], "yers": year}
    if fuel_id:
        params["fuel_id"] = fuel_id
    return average_price_file(brand_id, model["ria_model_id"], year, fuel_id), params


def requests_for(years, engines):
    """{years.csv id: (cache file, request parameters)}"""
    brands = read_index(CATALOG / "brands.csv", "brand")
    models = read_index(CATALOG / "models.csv", "model_key")
    generations = read_index(CATALOG / "generations.csv", "generation_id")
    ownership = read_index(CATALOG / "ownership.csv", "engine_id")
    requests = {}
    for row in years:
        engine = engines[row["engine_id"]]
        model = models[generations[engine["generation_id"]]["model_key"]]
        brand_id = brands[model["brand"]]["ria_brand_id"]
        request = request_for(engine, row["year"], model, brand_id, ownership[row["engine_id"]]["price_source"])
        if request:
            requests[row["id"]] = request
    return requests


def fetch(params, key):
    url = API + "?" + urllib.parse.urlencode({**params, "api_key": key})
    for last_try in (False, False, True):
        try:
            with urllib.request.urlopen(url, timeout=30) as reply:
                return json.load(reply)
        except urllib.error.HTTPError as error:
            if error.code in (403, 429):
                body = error.read().decode("utf-8", "replace")[:200]
                sys.exit(f"RIA refused ({error.code}): {body}. The plan limit is used up; what was already fetched is saved in the cache.")
            if error.code == 404:
                return {}
            if last_try:
                raise
        except (urllib.error.URLError, TimeoutError):
            if last_try:
                raise
        time.sleep(5)


def fetch_stale(stale, params, per_hour):
    """Saves the answers to the cache at an even pace."""
    key = os.environ.get("RIA_API_KEY") or sys.exit("No RIA_API_KEY")
    RIA_CACHE.mkdir(parents=True, exist_ok=True)
    done = 0
    try:
        for name in stale:
            started = time.time()
            (RIA_CACHE / name).write_text(json.dumps(fetch(params[name], key), ensure_ascii=False))
            done += 1
            time.sleep(max(0, 3600 / per_hour - (time.time() - started)))
    finally:
        print(f"Fetched: {done} of {len(stale)}")


def cached_at():
    """{cache file: time it was fetched}. File dates in one pass: the cache is on a network drive."""
    if not RIA_CACHE.exists():
        return {}
    return {entry.name: entry.stat().st_mtime for entry in os.scandir(RIA_CACHE) if entry.name.startswith("average_price")}


def read_cache(names):
    """{cache file: {total, p50}}, read in parallel: the network drive is slow on small files."""

    def read(name):
        try:
            return name, median_of(json.loads((RIA_CACHE / name).read_text()))
        except (OSError, ValueError, AttributeError):
            return name, None

    with ThreadPoolExecutor(16) as pool:
        return {name: price for name, price in pool.map(read, names) if price}


def apply_prices(years, engines, requests, prices, fetched):
    """Puts the medians into the years.csv rows. Returns the log of changes and the jumps that were not applied."""
    today = datetime.date.today().isoformat()
    log, jumps = [], []
    for row in years:
        name = requests[row["id"]][0] if row["id"] in requests else None
        price = prices.get(name)
        median = to_float(price["p50"]) if price else None
        if not median or (price["total"] or 0) < MIN_LISTINGS:
            continue
        old, new = round(to_float(row["price_usd"], 0)), round_price(median)
        if old and abs(new - old) / old > MAX_JUMP:
            jumps.append(f"{row['id']}: ${old} → ${new} ({price['total']} listings)")
        elif new != old:
            log.append([today, row["id"], row["name"], row["year"], engines[row["engine_id"]]["fuel"], old, new, price["total"]])
            row["price_usd"] = str(new)
            row["price_checked"] = datetime.date.fromtimestamp(fetched[name]).isoformat()
    return log, jumps


def append_log(log):
    if not log or not LOG.parent.exists():
        return
    is_new = not LOG.exists()
    with open(LOG, "a", encoding="utf-8", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        if is_new:
            writer.writerow(LOG_FIELDS)
        writer.writerows(log)


def rebuild(prices):
    """The steps after a price update. ria_new_years.py gets the prices in one file instead of 11k small ones."""
    index = Path(tempfile.gettempdir()) / "ria_price_index.json"
    index.write_text(json.dumps(prices))
    for command in ([sys.executable, "scripts/ria_new_years.py"], [sys.executable, "scripts/build_cars.py"], ["node", "--test", "tests/*.test.js"]):
        print("$ " + " ".join(command))
        if subprocess.run(command, cwd=ROOT, env={**os.environ, "RIA_PRICE_INDEX": str(index)}).returncode:
            sys.exit(f"{command[-1]} failed")


def parse_args():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--budget", type=int, default=0, help="how many RIA requests may be made (0 = none)")
    ap.add_argument("--max-age", type=int, default=30, help="a cached price older than this many days counts as stale")
    ap.add_argument("--per-hour", type=int, default=1500, help="no more than this many requests per hour")
    ap.add_argument("--offline", action="store_true", help="no RIA requests")
    ap.add_argument("--dry-run", action="store_true", help="change neither the catalog nor the site")
    ap.add_argument("--no-build", action="store_true", help="do not run ria_new_years.py, build_cars.py and the tests")
    return ap.parse_args()


def main():
    args = parse_args()
    engines = read_index(CATALOG / "engines.csv", "engine_id")
    years = read_csv(CATALOG / "years.csv")
    requests = requests_for(years, engines)
    params = dict(requests.values())

    fetched = cached_at()
    stale_before = time.time() - args.max_age * 86400
    stale = sorted((name for name in params if fetched.get(name, 0) < stale_before), key=lambda name: fetched.get(name, 0))
    print(f"Rows with a RIA price: {len(requests)}, distinct requests: {len(params)}, stale or missing: {len(stale)}")
    if args.budget and stale and not args.offline:
        fetch_stale(stale[: args.budget], params, args.per_hour)
        fetched = cached_at()

    prices = read_cache([name for name in params if name in fetched])
    log, jumps = apply_prices(years, engines, requests, prices, fetched)
    print(f"Prices changed: {len(log)}")
    if jumps:
        print(f"Not applied, change over {MAX_JUMP:.0%} (check by hand): {len(jumps)}")
        print("\n".join("  " + jump for jump in jumps[:20]))
    if args.dry_run:
        return
    write_csv(CATALOG / "years.csv", years)
    append_log(log)
    if not args.no_build:
        rebuild(prices | read_cache([name for name in fetched if name not in params]))


if __name__ == "__main__":
    main()
