#!/usr/bin/env python3
"""Updates car prices from AUTO.RIA in one command: the median listing price of a model by year and fuel.

  python3 scripts/ria_prices.py --budget 1000            # fetch stale prices, update years.csv and cars.csv
  python3 scripts/ria_prices.py --offline                # no requests: only apply what is already cached
  python3 scripts/ria_prices.py --budget 300 --dry-run   # show what would change without writing anything

Steps:
Only rows whose price already comes from AUTO.RIA (ownership.csv price_source = ria-..., ~11k). Manual rows
(~6k) are estimated more precisely than the model median by fuel (AMG, RS, Performance cost more than the average model),
so the script leaves them alone.

1. For each such row of data/catalog/years.csv works out the request: RIA brand and model, year and fuel
   (for RIA rows noted "за моделлю і роком", without fuel, as they were collected).
2. Requests what is missing from the cache or older than --max-age days, oldest first; at most --budget requests.
   The key is the RIA_API_KEY environment variable. Cache: RIA_CACHE (default /mnt/project-files/ria-cache),
   files average_price_mark{M}_model{N}_year{Y}[_fuel{F}].json, the same ones ria_new_years.py reads.
3. Where there are at least 5 listings, sets price_usd = median rounded to $100 and price_checked = request date.
   Changes over 40% are not applied but listed separately: worth a look by hand.
4. Runs ria_new_years.py (new years, smoothing inversions, capping by the new price), build_cars.py and the tests.

The RIA plan has a request limit (in December 2026 it ran out at ~11k). Every response is cached,
so an interrupted run continues from the same place, and a full cycle can be spread over several days.
"""

import argparse, csv, datetime, json, os, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
CACHE = Path(os.environ.get("RIA_CACHE", "/mnt/project-files/ria-cache"))
LOG = Path(os.environ.get("RIA_PRICE_LOG", "/mnt/project-files/price-check/log.csv"))
BASE = "https://developers.ria.com/auto/average_price"
FUEL_ID = {"petrol": 1, "diesel": 2, "hybrid": 5, "phev": 10, "ev": 6}
MIN_LISTINGS = 5
MAX_JUMP = 0.40


def read(p):
    with open(p, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(p, rows, fields):
    with open(p, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def cache_name(mark, model, year, fuel):
    return f"average_price_mark{mark}_model{model}_year{year}" + (f"_fuel{fuel}" if fuel else "") + ".json"


def requests_for(years, engines, gens, models, brands, own):
    """years.csv row -> (cache file, request parameters), or None if RIA does not have the model."""
    out = {}
    for y in years:
        e = engines.get(y["engine_id"])
        if not e:
            continue
        m = models[gens[e["generation_id"]]["model_key"]]
        mark, model = brands.get(m["brand"], ""), m["ria_model_id"]
        if not mark or not model:
            continue
        src = own.get(y["engine_id"], "")
        if not src.startswith("ria"):
            continue  # manual rows are estimated more precisely (by version, with corrections); they are checked separately
        if src == "ria-other-fuel":
            continue  # too few listings for this fuel; ria_new_years.py recomputes the estimate
        fuel = "" if src == "ria-model-year" else FUEL_ID.get(e["fuel"], "")
        params = {"main_category": 1, "marka_id": mark, "model_id": model, "yers": y["year"]}
        if fuel:
            params["fuel_id"] = fuel
        out[y["id"]] = (cache_name(mark, model, y["year"], fuel), params)
    return out


def fetch(name, params, key):
    url = BASE + "?" + "&".join(f"{k}={v}" for k, v in params.items()) + "&api_key=" + key
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", "replace")[:200]
            if e.code in (403, 429):
                raise SystemExit(f"RIA відмовила ({e.code}): {body}. Ліміт пакета вичерпано; вже завантажене збережено в кеші.")
            if e.code == 404:
                return {}
            if attempt == 2:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == 2:
                raise
        time.sleep(5)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--budget", type=int, default=0, help="скільки запитів до RIA можна зробити (0 = жодного)")
    ap.add_argument("--max-age", type=int, default=30, help="ціна в кеші старша за стільки днів вважається застарілою")
    ap.add_argument("--per-hour", type=int, default=1500, help="не частіше за стільки запитів на годину")
    ap.add_argument("--offline", action="store_true", help="без запитів до RIA")
    ap.add_argument("--dry-run", action="store_true", help="нічого не записувати")
    ap.add_argument("--no-build", action="store_true", help="не запускати ria_new_years.py, build_cars.py і тести")
    a = ap.parse_args()

    brands = {b["brand"]: b["ria_brand_id"] for b in read(CAT / "brands.csv")}
    models = {m["model_key"]: m for m in read(CAT / "models.csv")}
    gens = {g["generation_id"]: g for g in read(CAT / "generations.csv")}
    engines = {e["engine_id"]: e for e in read(CAT / "engines.csv")}
    own = {o["engine_id"]: o["price_source"] for o in read(CAT / "ownership.csv")}
    years = read(CAT / "years.csv")
    fields = list(years[0])
    req = requests_for(years, engines, gens, models, brands, own)

    # 1. what to fetch: missing from the cache or stale, oldest first
    now = time.time()
    uniq = {}
    for name, params in req.values():
        uniq[name] = params
    # the cache is on a network drive: file dates in one pass, not one by one
    mtime = {e.name: e.stat().st_mtime for e in os.scandir(CACHE) if e.name.startswith("average_price")} if CACHE.exists() else {}
    age = {n: (now - mtime[n]) / 86400 if n in mtime else 1e9 for n in uniq}
    stale = sorted((n for n in uniq if age[n] > a.max_age), key=lambda n: -age[n])
    print(f"Рядків з ціною RIA: {len(req)}, різних запитів: {len(uniq)}, застарілих або відсутніх: {len(stale)}")
    budget = 0 if a.offline else a.budget
    if budget and stale:
        key = os.environ.get("RIA_API_KEY", "")
        if not key:
            sys.exit("Немає RIA_API_KEY")
        CACHE.mkdir(parents=True, exist_ok=True)
        gap = 3600 / max(a.per_hour, 1)
        done = 0
        try:
            for n in stale[:budget]:
                t = time.time()
                data = fetch(n, uniq[n], key)
                if not a.dry_run:
                    (CACHE / n).write_text(json.dumps(data, ensure_ascii=False))
                    mtime[n] = time.time()
                done += 1
                time.sleep(max(0, gap - (time.time() - t)))
        finally:
            print(f"Завантажено: {done}; лишилося застарілих: {len(stale) - done}")

    # 2. apply prices from the cache (each file read once, in parallel: the network drive is slow on small files)
    def load(n):
        try:
            return n, json.loads((CACHE / n).read_text())
        except (OSError, ValueError):
            return n, None

    with ThreadPoolExecutor(16) as pool:
        cached = dict(pool.map(load, [n for n in uniq if n in mtime]))
    today = datetime.date.today().isoformat()
    changed, jumps, log = 0, [], []
    for y in years:
        if y["id"] not in req:
            continue
        n = req[y["id"]][0]
        d = cached.get(n)
        if not d:
            continue
        med = ((d or {}).get("percentiles") or {}).get("50.0")
        if not med or (d.get("total") or 0) < MIN_LISTINGS:
            continue
        new, old = int(round(float(med) / 100) * 100), int(float(y["price_usd"] or 0))
        checked = datetime.date.fromtimestamp(mtime[n]).isoformat()
        if old and abs(new - old) / old > MAX_JUMP:
            jumps.append(f"{y['id']}: ${old} → ${new} ({d.get('total')} оголошень)")
            continue
        if new != old:
            changed += 1
            e = engines[y["engine_id"]]
            log.append([today, y["id"], y["name"], y["year"], e["fuel"], old, new, d.get("total")])
            y["price_usd"], y["price_checked"] = str(new), checked
    print(f"Змінено цін: {changed}")
    if jumps:
        print(f"Не застосовано, зміна понад {int(MAX_JUMP * 100)}% (гляньте руками): {len(jumps)}")
        for j in jumps[:20]:
            print("  " + j)
    if a.dry_run:
        return
    write(CAT / "years.csv", years, fields)
    if log and LOG.parent.exists():
        new_file = not LOG.exists()
        with open(LOG, "a", encoding="utf-8", newline="") as fh:
            w = csv.writer(fh, lineterminator="\n")
            if new_file:
                w.writerow(["date", "id", "name", "year", "fuel", "old_usd", "new_usd", "listings"])
            w.writerows(log)

    # 3. rebuild the rest; ria_new_years.py reads the cache index instead of 11k separate files
    if not a.no_build:
        names = [n for n in mtime if n not in cached]
        with ThreadPoolExecutor(16) as pool:
            cached.update(dict(pool.map(load, names)))
        index = {
            n: {"total": (d or {}).get("total"), "p50": ((d or {}).get("percentiles") or {}).get("50.0")} for n, d in cached.items() if isinstance(d, dict)
        }
        idx = Path(os.environ.get("TMPDIR", "/tmp")) / "ria_price_index.json"
        idx.write_text(json.dumps(index))
        env = dict(os.environ, RIA_PRICE_INDEX=str(idx))
        for cmd in (["python3", "scripts/ria_new_years.py"], ["python3", "scripts/build_cars.py"], ["node", "--test", "tests/*.test.js"]):
            print("$ " + " ".join(cmd))
            r = subprocess.run(cmd, cwd=ROOT, env=env)
            if r.returncode:
                sys.exit(f"{cmd[-1]} завершився з помилкою")


if __name__ == "__main__":
    main()
