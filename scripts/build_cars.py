#!/usr/bin/env python3
"""Builds cars.csv for the site from the layers in data/catalog/ (see scripts/archive/catalog_split.py).

python3 scripts/build_cars.py            # rewrites cars.csv
python3 scripts/build_cars.py --check    # only checks that cars.csv matches the build
"""

import csv, io, json, math, re, statistics, subprocess, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"  # the files the site serves
CAT = ROOT / "data" / "catalog"
COLUMNS = [
    "id",
    "starred",
    "tags",
    "name",
    "year",
    "fuel",
    "body",
    "size",
    "price_usd",
    "price_checked",
    "depreciation_pct_per_year",
    "fuel_use_per_100km",
    "phev_kwh_per_100km",
    "phev_electric_share_pct",
    "repairs_usd",
    "hp",
    "accel_0_100_s",
    "drive",
    "engine",
    "battery_kwh",
    "range_km",
    "range_official_km",
    "range_standard",
    "clearance_mm",
    "seats",
    "length_m",
    "notes",
    "new_price_usd",
    "engine_cc",
    "lux_tax_max_age",
    "brand",
    "model",
    "generation",
    "modification",
    "gearbox",
    "ria",
    "price_source",
    "costs_estimated",
]


INTERNAL_TAGS = {"мало даних"}  # internal layer tag (a new model from RIA), not sent to the site


def public_tags(tags):
    return ";".join(t for t in tags.split(";") if t.strip() and t.strip() not in INTERNAL_TAGS)


def load(name, key):
    return {r[key]: r for r in csv.DictReader(open(CAT / name, encoding="utf-8"))}


def is_est(r):
    """The row's costs are estimated by rule, not worked out by hand (ownership.csv costs_estimated)."""
    return r["costs_estimated"] == "yes"


def num(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def is_premium(name, brands):
    return any(name == b or (name.startswith(b) and name[len(b)] in " ,-/") for b in brands)


def estimate_costs(out):
    """Depreciation and repairs for rows with costs_estimated=yes, by the same rules as for manual rows.

    Repairs: manual rows have a typical amount that grows with age (petrol/diesel/hybrid $250 + $45 per year of age,
    EV $220 + $39), premium brands x1.6. Estimated rows use the same rule.
    Depreciation: % per year from AUTO.RIA prices of the same engine in neighbouring years (+-4 years from the car's year,
    at least 3 prices over a span of 3+ years). If there are too few prices or they contradict each other, the median of
    manual rows with the same fuel and age, adjusted for the brand.
    """
    year_now = int(str(json.load(open(SITE / "defaults.json", encoding="utf-8")).get("updated", "2026"))[:4])
    prem = json.load(open(SITE / "defaults.json", encoding="utf-8"))["estimateRules"]["servicing"]["premiumBrands"]
    est = [r for r in out if is_est(r)]
    cur = [r for r in out if not is_est(r)]
    age = lambda r: max(year_now - int(r["year"]), 0)
    bucket = lambda r: min(age(r) // 3, 5)
    grp = lambda r: r["fuel"] if r["fuel"] in ("ev", "phev") else "ice"
    # depreciation medians of manual rows: fuel x age; brand factor = median ratio to that median
    by = defaultdict(list)
    for r in cur:
        d = num(r["depreciation_pct_per_year"])
        if d:
            by[(grp(r), bucket(r))].append(d)
    med = {k: statistics.median(v) for k, v in by.items() if len(v) >= 5}

    def base_dep(r):
        for b in range(bucket(r), -1, -1):
            if (grp(r), b) in med:
                return med[(grp(r), b)]
        return 7.5

    rel = defaultdict(list)
    for r in cur:
        d = num(r["depreciation_pct_per_year"])
        if d:
            rel[r["brand"]].append(d / base_dep(r))
    brand_k = {b: min(max(statistics.median(v), 0.85), 1.2) for b, v in rel.items() if len(v) >= 8}
    # prices by year for each engine
    ladder = defaultdict(dict)
    for r in est:
        p = num(r["price_usd"])
        if p:
            ladder[r["_engine"]][int(r["year"])] = p

    def ladder_rate(r):
        y0 = int(r["year"])
        pts = [(y, math.log(p)) for y, p in ladder[r["_engine"]].items() if abs(y - y0) <= 4]
        if len(pts) < 3 or max(y for y, _ in pts) - min(y for y, _ in pts) < 3:
            return None
        my = sum(y for y, _ in pts) / len(pts)
        ml = sum(l for _, l in pts) / len(pts)
        sxx = sum((y - my) ** 2 for y, _ in pts)
        slope = sum((y - my) * (l - ml) for y, l in pts) / sxx
        sst = sum((l - ml) ** 2 for _, l in pts)
        r2 = (slope * slope * sxx / sst) if sst > 0 else 0
        rate = (1 - math.exp(-slope)) * 100  # price grows with the model year -> the car gets cheaper with age
        # the smoother the price ladder and the more years, the more we trust it; otherwise closer to the median of similar cars
        return (rate, r2 * min(1, (len(pts) - 2) / 3)) if rate > 0 else None

    n_ladder = 0
    for r in est:
        base = base_dep(r) * brand_k.get(r["brand"], 1)
        fit = ladder_rate(r)
        if fit:
            rate = fit[1] * min(max(fit[0], base * 0.6), base * 1.6) + (1 - fit[1]) * base
            n_ladder += 1
        else:
            rate = base
        r["depreciation_pct_per_year"] = f"{min(max(rate, 4), 15):.1f}"
        a = age(r)
        ev = r["fuel"] == "ev"
        rep = (220 + 39 * a) if ev else (250 + 45 * a)
        if is_premium(r["name"], prem):
            rep *= 1.6
        r["repairs_usd"] = str(int(round(rep / 5) * 5))
    return len(est), n_ladder


def fill_cc(out, engines):
    """Engine displacement from AUTO.RIA modifications when the engine has none (needed for OSCPV and servicing)."""
    path = CAT / "ria" / "ria_modifications.csv"
    if not path.exists():
        return 0
    vol = {m["ria_modification_id"]: num(m["engine_l"]) for m in csv.DictReader(open(path, encoding="utf-8"))}
    n = 0
    for r in out:
        if r["engine_cc"] or r["fuel"] == "ev":
            continue
        ids = [x for x in (engines[r["_engine"]].get("ria_modification_ids") or "").split(";") if x]
        ls = [vol[x] for x in ids if vol.get(x) and 0.6 <= vol[x] <= 8.5]
        if ls:
            r["engine_cc"] = str(int(round(statistics.median(ls) * 10)) * 100)
            n += 1
        elif num(r["hp"]):
            # RIA gives no displacement (Mercedes, BMW, Audi with codes instead of litres): roughly from power,
            # ~85 hp per litre for engines from 2010 (turbo), ~70 for older ones. Only needed for the OSCPV band and servicing.
            litres = num(r["hp"]) / (85 if int(r["year"]) >= 2010 else 70)
            r["engine_cc"] = str(int(round(min(max(litres, 1.0), 6.5) * 10)) * 100)
            r["_cc_guess"] = True
            n += 1
    return n


LUX_BRANDS = {
    "Mercedes": ("Mercedes", "Mercedes-Benz", "Mercedes-AMG", "Mercedes-Maybach"),
    "BMW": ("BMW", "BMW Alpina"),
    "Range Rover": ("Land Rover",),
    "Land Rover": ("Land Rover",),
    "GMC": ("GMC", "GMC Hummer", "GMC Yukon"),
    "Ineos": ("Ineos", "Ineos Grenadier"),
}
GENERIC = {"бензин", "дизель", "електро", "гібрид", "плагін-гібрид", "газ", "xdrive", "4matic", "quattro", "awd", "sedan", "coupe"}


def code_numbers(t):
    """Version numbers (330, 50i -> 50, 45 TDI -> 45), without body codes (G05, W223) and displacements (3.0)."""
    t = re.sub(r"\([^)]*\)", " ", t)
    t = re.sub(r"\b[A-Z]\d{2,3}\b", " ", t)
    return set(re.findall(r"(?<![\d.,])(\d{2,3})(?![\d.,])", t))


def words(t):
    t = re.sub(r"\([^)]*\)", " ", t.lower())
    return {w for w in re.findall(r"[a-zа-яії0-9+-]+", t) if w not in GENERIC and not re.fullmatch(r"[\d.]+", w)}


def lux_min_usd():
    """List threshold: 375 minimum wages on 1 January of the list year, in dollars at the rate in defaults.json."""
    d = json.load(open(SITE / "defaults.json", encoding="utf-8"))
    law = d.get("law") or {}
    mw = num(((law.get("byYear") or {}).get(str(law.get("luxListYear"))) or {}).get("minWageUah"))
    uah = num((d.get("currency") or {}).get("rates", {}).get("UAH"))
    return 375 * mw / uah if mw and uah else 71500


# Versions whose displacement AUTO.RIA does not give (it is guessed from power), matched to the 2026 list by hand:
# (brand, model): {version: max_age}, the largest age among the same version in lux_tax_2026.csv.
# Not on the list and so not here: BMW X5 40i, 25d; Audi Q7 45 TFSI; VW Touareg; Land Cruiser 300; Tesla Model S Long Range.
LUX_BY_VERSION = {
    ("BMW", "X5"): {"30d": 1, "40d": 1, "M60i": 1},
    ("BMW", "X6"): {"30d": 1, "40d": 1, "40i": 1, "M60i": 2},
    ("BMW", "8 Series Gran Coupe"): {"840i": 1},
    ("Audi", "Q7"): {"45 TDI": 1},
    ("Land Rover", "Range Rover Sport"): {"P530": 3},
    ("Mercedes", "G-Class"): {"350d": 2, "400d": 2, "450d": 2, "G63": 5, "700": 5, "850": 5, "900": 5},  # 700-900: Brabus on the G 63
    ("Mercedes", "GLS"): {"350d": 1, "400d": 2, "450d": 2, "580": 2},
    ("Mercedes", "GLE"): {"350de": 1, "400e": 1, "580": 1},
    ("Mercedes", "GLE-Class Coupe"): {"450d": 1},
    ("Mercedes", "S-Class"): {"350d": 2, "400d": 2, "450d": 2, "500": 2, "580": 2, "580e": 3},
    ("Mercedes", "Maybach"): {"600": 5, "650": 5, "680": 5},
    ("Mercedes", "SL-Class"): {"43": 3, "": 5},  # without a version: 585 hp, the SL 63
}


def fill_lux_tax(out):
    """Luxury tax for estimated rows: the Ministry of Economy list for 2026 (lux_tax_2026.csv).

    Match: brand, model as a whole word in the list name, fuel (mild hybrid = petrol or diesel),
    displacement +-150 cc (EVs have none). The largest age among the matches is taken.
    Manual rows are left alone: they are checked separately.
    """
    path = CAT / f"lux_tax_{json.load(open(SITE / 'defaults.json', encoding='utf-8')).get('law', {}).get('luxListYear', 2026)}.csv"
    if not path.exists():
        return 0
    lst = list(csv.DictReader(open(path, encoding="utf-8")))
    year_now = int(str(json.load(open(SITE / "defaults.json", encoding="utf-8")).get("updated", "2026"))[:4])
    lux_min = lux_min_usd()
    n = 0
    for r in out:
        if not is_est(r) or r["lux_tax_max_age"] not in ("", "0"):
            continue
        brands = LUX_BRANDS.get(r["brand"], (r["brand"],))
        model = (r["model"] or "").strip()
        if not model:
            continue
        version = LUX_BY_VERSION.get((r["brand"], model), {}).get(re.sub(r"\s*(бензин|дизель|плагін-гібрид|гібрид)$", "", r["modification"] or ""))
        if version and r.get("_cc_guess"):
            r["lux_tax_max_age"] = str(version)
            n += 1
            continue
        pat = re.compile(r"(^|[\s(])" + re.escape(model) + r"($|[\s),])", re.I)
        if r.get("_cc_guess"):
            continue  # displacement estimated from power: not enough for the tax
        age = max(year_now - int(r["year"]), 0)
        if (num(r["price_usd"]) or 0) < lux_min * 0.9**age:
            continue  # even before depreciation the price is too low for the car to have cost more than the threshold new
        cc = num(r["engine_cc"])
        mod = r["modification"] or ""
        nums = code_numbers(mod)
        mwords = words(mod) - words(model)
        if r["fuel"] == "ev" and not mwords:
            continue  # EV without a version in the name: the list usually has only the dearer versions
        ages = []
        for x in lst:
            if x["brand"] not in brands or not pat.search(x["model"]):
                continue
            f = x["fuel"]  # list fuel codes: same as ours + mhev (mild hybrid = petrol or diesel)
            if f != r["fuel"] and not (f == "mhev" and r["fuel"] in ("petrol", "diesel")):
                continue
            xn = code_numbers(x["model"])
            if nums and xn and not nums & xn:
                continue  # a different version: CLA 220 != CLA 45 AMG
            xw = words(x["model"])
            if r["fuel"] == "ev" and not mwords & xw:
                continue
            if (xw & {"rs", "amg", "svr"}) - mwords - words(model):
                continue  # the list has only the sport version (RS, AMG, SVR)
            if r["fuel"] != "ev":
                xc = num(x["engine_cc"])
                if not cc or not xc or abs(cc - xc) > 150:
                    continue
            if num(x["max_age"]):
                ages.append(int(num(x["max_age"])))
        if ages:
            r["lux_tax_max_age"] = str(max(ages))
            n += 1
    return n


NEAR_POWER = 0.15
POWER_EXP = 0.45  # price ~ power^0.45: the median over 637 pairs of hand-priced versions of one model, year and fuel


def split_by_power(out):
    """AUTO.RIA gives one median price for a model, year and fuel, whatever the engine: spread it by power.

    The median belongs to the version of median power (of all versions of that model, year and fuel; the lower of the middle two,
    as listings are mostly weaker versions); a version k times more powerful costs k^POWER_EXP times as much, within -60…+60%.
    One factor for all years of an engine, so that prices keep falling with age as in the listings. If the same car of nearly the
    same power (+-NEAR_POWER) is priced by hand, its price is taken instead of the median. Rows priced by hand are left alone. Runs after estimate_costs(), so that depreciation is still worked out from listing prices.
    """
    groups = defaultdict(list)
    for r in out:
        if num(r["price_usd"]) and num(r["hp"]):
            groups[(r["brand"], r["model"], r["year"], r["fuel"])].append(r)
    factors, ria, twin = defaultdict(list), defaultdict(list), {}
    for rows in groups.values():
        mid = statistics.median_low([num(r["hp"]) for r in rows])
        for r in rows:
            if r["price_source"].startswith("ria"):
                factors[r["_engine"]].append(min(max((num(r["hp"]) / mid) ** POWER_EXP, 0.4), 1.6))
                ria[r["_engine"]].append(r)
                hp = num(r["hp"])
                near = [h for h in rows if not h["price_source"] and h["body"] == r["body"] and abs(num(h["hp"]) / hp - 1) <= NEAR_POWER]
                if near:
                    h = min(near, key=lambda h: abs(num(h["hp"]) - hp))
                    twin[id(r)] = num(h["price_usd"]) * (hp / num(h["hp"])) ** POWER_EXP
    n = 0
    for engine, rows in ria.items():
        k = statistics.median(factors[engine])
        for r in rows:
            price0, new = num(r["price_usd"]), num(r["new_price_usd"])
            price = twin.get(id(r), price0 * k)
            if new and price0 <= new:
                price = min(price, new)  # a used car does not cost more than a new one
            price = int(round(price / 100) * 100)
            n += price != price0
            r["price_usd"] = str(price)
    return n


def newer_not_cheaper(out):
    """A newer car of the same engine is never cheaper than an older one: small dips in the listings are averaged out."""
    ladder = defaultdict(list)
    for r in out:
        if num(r["price_usd"]):
            ladder[r["_engine"]].append(r)
    n = 0
    for rows in ladder.values():
        rows.sort(key=lambda r: int(r["year"]))
        blocks = []  # [sum, rows]: neighbours are merged while the newer block is cheaper than the older one
        for r in rows:
            blocks.append([num(r["price_usd"]), [r]])
            while len(blocks) > 1 and blocks[-2][0] / len(blocks[-2][1]) > blocks[-1][0] / len(blocks[-1][1]):
                total, more = blocks.pop()
                blocks[-1][0] += total
                blocks[-1][1] += more
        for total, block in blocks:
            if len(block) > 1:
                price = str(int(round(total / len(block) / 100) * 100))
                for r in block:
                    n += r["price_usd"] != price
                    r["price_usd"] = price
    return n


DEP_SPREAD = 1.0  # versions of one model, year and fuel differ in depreciation by no more than this many points from the middle


def even_depreciation(out):
    """One depreciation rate for a model, year and fuel, +-DEP_SPREAD for the version.

    Bigger differences come from too few listings, not from the engine. The middle is the median of the rows worked out by hand,
    if there are any, otherwise of all.
    """
    groups = defaultdict(list)
    for r in out:
        if num(r["depreciation_pct_per_year"]):
            groups[(r["brand"], r["model"], r["year"], r["fuel"])].append(r)
    n = 0
    for rows in groups.values():
        hand = [r for r in rows if not is_est(r)]
        mid = statistics.median(num(r["depreciation_pct_per_year"]) for r in hand or rows)
        for r in rows:
            d = num(r["depreciation_pct_per_year"])
            even = min(max(d, mid - DEP_SPREAD), mid + DEP_SPREAD)
            if even != d:
                r["depreciation_pct_per_year"] = f"{even:.1f}"
                n += 1
    return n


def ria_ids(brand_id, m, g):
    """AUTO.RIA ids for the search link: "brand.model.generation;generation" (empty if the brand or model is missing)."""
    if not brand_id or not m["ria_model_id"]:
        return ""
    return f"{brand_id}.{m['ria_model_id']}.{g['ria_generation_ids']}"


def build():
    models = load("models.csv", "model_key")
    gens = load("generations.csv", "generation_id")
    engines = load("engines.csv", "engine_id")
    own = load("ownership.csv", "engine_id")
    brands = {b: r["ria_brand_id"] for b, r in load("brands.csv", "brand").items()}
    out = []
    for y in csv.DictReader(open(CAT / "years.csv", encoding="utf-8")):
        e = engines[y["engine_id"]]
        g = gens[e["generation_id"]]
        m = models[g["model_key"]]
        row = {
            **e,
            **own[y["engine_id"]],
            **y,
            "tags": public_tags(g["tags"]),
            "brand": m["brand"],
            "model": m["model"],
            "generation": g["generation"],
            "ria": ria_ids(brands.get(m["brand"], ""), m, g),
        }
        if y["overrides"]:
            row.update(json.loads(y["overrides"]))
        out.append({**{c: row[c] for c in COLUMNS}, "_engine": y["engine_id"]})
    estimate_costs(out)
    even_depreciation(out)
    split_by_power(out)
    newer_not_cheaper(out)
    fill_cc(out, engines)
    fill_lux_tax(out)
    out = [{c: r[c] for c in COLUMNS} for r in out]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader()
    w.writerows(out)
    return buf.getvalue(), out


def main():
    text, rows = build()
    target = SITE / "cars.csv"
    if "--check" in sys.argv:
        cur = list(csv.DictReader(open(target, encoding="utf-8")))
        same = [{c: r[c] for c in COLUMNS} for r in cur] == rows
        print("cars.csv matches the build" if same else "cars.csv DIFFERS from the build")
        sys.exit(0 if same else 1)
    target.write_text(text, encoding="utf-8")
    print(f"cars.csv: {len(rows)} rows")
    # the site loads the packed copy first, so it is rebuilt together with cars.csv
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_site_data.py")], check=True)


if __name__ == "__main__":
    main()
