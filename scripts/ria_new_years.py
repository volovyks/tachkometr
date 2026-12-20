#!/usr/bin/env python3
"""Makes years.csv rows for engines added from AUTO.RIA (engines.csv source=ria) from the RIA prices already collected.

Price sources (only years with at least 5 listings):
1. Cache /mnt/project-files/ria-cache/average_price_mark{M}_model{N}_year{Y}_fuel{F}.json:
   model price by year and fuel. Every engine of that fuel gets it (RIA does not filter by displacement).
2. /mnt/project-files/price-check/new_models_prices.csv: model price by year without fuel
   (new models and sub-models such as Golf GTI). One engine gets it: the most common fuel,
   the most modifications.
A price from 1 counts as checked (price_checked); estimates from 1b and 2 do not, so the site shows "≈".
Empty engine specs are filled with an estimate by class (fuel, displacement, size; for EVs
battery and official range); repairs are the median
of our cars with the same fuel; the site works out insurance, servicing and tyres itself. The rows get the "мало даних" tag.

Idempotent: existing ids are left alone. Run: python3 scripts/ria_new_years.py [--dry-run]
"""

import argparse
import csv
import datetime
import json
import os
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
RIA = CAT / "ria"
CACHE = Path("/mnt/project-files/ria-cache")
PRICES = Path("/mnt/project-files/price-check/new_models_prices.csv")
TAG = "мало даних"
MIN_LISTINGS = 5
NOW = 2026
FUEL_ID = {"petrol": 1, "diesel": 2, "hybrid": 5, "phev": 10, "ev": 6}


def read(path):
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(path, rows, fields):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def num(v, default=None):
    try:
        return float(v)
    except (TypeError, ValueError):
        return default


def fmt(x, nd=1):
    return str(int(round(x))) if nd == 0 else f"{x:.{nd}f}".rstrip("0").rstrip(".")


EV_BY_SIZE = {"small": 15.0, "compact": 16.5, "mid": 18.0, "large": 21.0, "offroad": 23.0}


RANGE_FACTOR = {"WLTP": 1.0, "EPA": 0.9 / 0.82, "CLTC": 0.72 / 0.82, "NEDC": 0.65 / 0.82}  # to WLTP, as in the README


def fuel_use(fuel, cc, typical, e=None):
    """Rated consumption (l/100 km) by fuel, displacement and power; for EVs kWh/100 km
    from the battery and official range (brought to WLTP), otherwise by car class."""
    e = e or {}
    litres = (num(cc) or 0) / 1000
    hp = num(e.get("hp")) or 0
    if fuel == "petrol":
        if litres:
            return 5.0 + 2.2 * litres + (max(hp - 150 * litres, 0) * 0.01 if hp else 0)
        return 4.5 + 0.02 * hp if hp else typical["petrol"]
    if fuel == "diesel":
        if litres:
            return 3.6 + 1.5 * litres
        return 3.5 + 0.013 * hp if hp else typical["diesel"]
    if fuel == "hybrid":
        if litres:
            return 2.0 + 1.0 * litres + 0.006 * hp if hp else 2.6 + 1.3 * litres
        return 3.0 + 0.01 * hp if hp else typical["hybrid"]
    if fuel == "phev":  # petrol in hybrid mode when the battery is flat
        return 3.5 + 1.6 * litres if litres else typical["phev"]
    if fuel == "ev":
        bat, off = num(e.get("battery_kwh")), num(e.get("range_official_km"))
        if bat and off:
            wltp = off * RANGE_FACTOR.get(e.get("range_standard"), 1.0)
            return min(max(bat / wltp * 100 * 1.1, 13.0), 30.0)  # +10%: WLTP counts from the socket
        return EV_BY_SIZE.get(e.get("size"), typical["ev"])
    return typical.get(fuel)


GENERIC = re.compile(r"(бензин|дизель|гібрид|електро|плагін-гібрид)")


def cleanup(years, engines, gens):
    """Removes duplicates among RIA rows, smooths price inversions (in manual rows too), caps the used price
    by the new price and fills in 0-100 and the new price of RIA rows from our engines of the same model."""
    eng = {e["engine_id"]: e for e in engines}
    fixes = Counter()
    is_ria = lambda y: eng[y["engine_id"]].get("source") == "ria"
    gen_of = lambda y: eng[y["engine_id"]]["generation_id"]
    model_of = lambda y: gens[gen_of(y)]["model_key"]

    # 1. a RIA row repeats a manual one: same generation, fuel, displacement and year
    cur = {
        (gen_of(y), eng[y["engine_id"]]["fuel"], eng[y["engine_id"]]["engine_cc"], y["year"])
        for y in years
        if not is_ria(y) and eng[y["engine_id"]]["engine_cc"]
    }
    keep = []
    for y in years:
        e = eng[y["engine_id"]]
        # only engines without a sub-model prefix: "Alltrack 2.0 дизель" is a separate version, not a duplicate of "2.0 TDI"
        if is_ria(y) and e["engine_cc"] and re.match(r"\d", e["modification"]) and (gen_of(y), e["fuel"], e["engine_cc"], y["year"]) in cur:
            fixes["duplicate of a manual row"] += 1
            continue
        keep.append(y)
    years = keep

    # 2. a generic row ("Mercedes GLC бензин") next to specific engines of the same fuel
    specific = {(gen_of(y), eng[y["engine_id"]]["fuel"], y["year"]) for y in years if not GENERIC.fullmatch(eng[y["engine_id"]]["modification"])}
    keep = []
    for y in years:
        e = eng[y["engine_id"]]
        if is_ria(y) and GENERIC.fullmatch(e["modification"]) and (gen_of(y), e["fuel"], y["year"]) in specific:
            fixes["generic row without an engine"] += 1
            continue
        keep.append(y)
    years = keep

    # 3. the same engine and year in two generations of a model at the same price: keep the generation where the year is not at the edge
    groups = defaultdict(list)
    for y in years:
        if is_ria(y):
            e = eng[y["engine_id"]]
            groups[(model_of(y), e["modification"], e["fuel"], y["year"], y["price_usd"])].append(y)
    drop = set()
    for ys in groups.values():
        if len(ys) < 2:
            continue

        def edge(y):
            g = gens[gen_of(y)]
            return (y["year"] in (g["year_from"], g["year_to"]), -int(num(g["year_from"], 0)))

        for y in sorted(ys, key=edge)[1:]:
            drop.add(y["id"])
    fixes["same row in two generations"] += len(drop)
    years = [y for y in years if y["id"] not in drop]

    # 4. the last year of a generation priced like the next one (Range Rover Sport L494 2022 = L461 price)
    by_eng = defaultdict(list)
    for y in years:
        by_eng[y["engine_id"]].append(y)
    model_years = defaultdict(lambda: defaultdict(set))
    for g in gens.values():
        a, b = int(num(g["year_from"], 0)), int(num(g["year_to"], 0) or NOW)
        for yr in range(a, b + 1):
            model_years[g["model_key"]][yr].add(g["generation_id"])
    drop = set()
    for eid, ys in by_eng.items():
        if eng[eid].get("source") != "ria" or len(ys) < 2:
            continue
        ys.sort(key=lambda y: int(y["year"]))
        last, prev = ys[-1], ys[-2]
        g = gens[eng[eid]["generation_id"]]
        if (
            last["year"] == g["year_to"]
            and int(last["year"]) - int(prev["year"]) == 1
            and num(last["price_usd"]) > 1.6 * num(prev["price_usd"])
            and any(
                x["model_key"] == g["model_key"]
                and x["generation_id"] != g["generation_id"]
                and int(num(x["year_from"], 0)) in (int(last["year"]), int(last["year"]) + 1)
                for x in gens.values()
            )
        ):
            drop.add(last["id"])
    fixes["year with the next generation's price"] += len(drop)
    years = [y for y in years if y["id"] not in drop]

    # 5a. used (older than a year) is not dearer than new: listings mix versions (G 500 with G 63)
    for y in years:
        np_, p = num(y["new_price_usd"]), num(y["price_usd"])
        if np_ and p and p > np_ and int(y["year"]) < NOW:
            y["price_usd"], y["price_checked"] = str(int(round(np_ / 100) * 100)), ""
            fixes["used more expensive than new"] += 1

    # 5. a newer year more than 7% cheaper: merge neighbouring years into an average price.
    # For RIA rows the price becomes "≈"; manual rows stay checked: it is the average of their own listing prices.
    by_eng = defaultdict(list)
    for y in years:
        by_eng[y["engine_id"]].append(y)
    for ys in by_eng.values():
        ys.sort(key=lambda y: int(y["year"]))
        blocks = [[y] for y in ys]
        avg = lambda b: sum(num(y["price_usd"]) for y in b) / len(b)
        changed = True
        while changed:
            changed = False
            for i in range(1, len(blocks)):
                if avg(blocks[i]) < avg(blocks[i - 1]) * 0.93:
                    blocks[i - 1 : i + 1] = [blocks[i - 1] + blocks[i]]
                    changed = True
                    break
        for b in blocks:
            if len(b) > 1:
                p = str(int(round(avg(b) / 100) * 100))
                for y in b:
                    if y["price_usd"] != p:
                        y["price_usd"] = p
                        if is_ria(y):
                            y["price_checked"] = ""
                        fixes["inversion smoothed"] += 1

    # 5b. a missing year between two present ones (RIA gave no price, X5 F15 2015): average of the neighbours, with "≈"
    by_eng = defaultdict(dict)
    for y in years:
        if is_ria(y):
            by_eng[y["engine_id"]][int(y["year"])] = y
    for eid, ys in by_eng.items():
        for yr in range(min(ys) + 1, max(ys)):
            if yr not in ys and yr - 1 in ys and yr + 1 in ys:
                a, b = num(ys[yr - 1]["price_usd"]), num(ys[yr + 1]["price_usd"])
                row = dict(
                    ys[yr - 1], id=f"{eid}-{yr}", year=str(yr), price_checked="", new_price_usd="", price_usd=str(int(round((a * b) ** 0.5 / 100) * 100))
                )
                years.append(row)
                fixes["missing year between neighbours"] += 1

    # 6. 0-100 and new price from our engines of the same model with the same fuel and power +-5%
    by_model = defaultdict(list)
    for e in engines:
        if e.get("source") != "ria" and e["accel_0_100_s"] and num(e["hp"]):
            by_model[gens[e["generation_id"]]["model_key"]].append(e)
    for e in engines:
        hp = num(e["hp"])
        if e.get("source") != "ria" or e["accel_0_100_s"] or not hp:
            continue
        g = gens[e["generation_id"]]
        cands = [x for x in by_model[g["model_key"]] if x["fuel"] == e["fuel"] and abs(num(x["hp"]) - hp) <= hp * 0.05]
        same_gen = [x for x in cands if x["generation_id"] == e["generation_id"]]
        cands = same_gen or cands
        if cands:
            e["accel_0_100_s"] = fmt(statistics.median(num(x["accel_0_100_s"]) for x in cands))
            fixes["0–100 from the same engine"] += 1
    # body and size still empty (a new generation from RIA): the most common in this model
    dims = ("body", "size", "seats", "length_m", "clearance_mm")
    by_m = defaultdict(list)
    for e in engines:
        if e["body"]:
            by_m[gens[e["generation_id"]]["model_key"]].append(e)
    for e in engines:
        if not e["body"]:
            sib = by_m.get(gens[e["generation_id"]]["model_key"])
            if sib:
                for k in dims:
                    vals = [x[k] for x in sib if x[k]]
                    if vals and not e[k]:
                        e[k] = Counter(vals).most_common(1)[0][0]
                fixes["body and dimensions from the model"] += 1
    newp = defaultdict(list)
    for y in years:
        e = eng[y["engine_id"]]
        if not is_ria(y) and num(y["new_price_usd"]) and num(e["hp"]):
            newp[(model_of(y), e["fuel"])].append((int(y["year"]), num(e["hp"]), num(y["new_price_usd"])))
    for y in years:
        e = eng[y["engine_id"]]
        hp = num(e["hp"])
        if not is_ria(y) or y["new_price_usd"] or not hp:
            continue
        yr = int(y["year"])
        c = [p for (py, ph, p) in newp[(model_of(y), e["fuel"])] if abs(py - yr) <= 1 and abs(ph - hp) <= hp * 0.1]
        # the new price of an older year can be lower than the used one (BMW G60 2024): then it is not set
        if c and statistics.median(c) >= num(y["price_usd"]):
            y["new_price_usd"] = str(int(round(statistics.median(c) / 100) * 100))
            fixes["new price from the same engine"] += 1
    return years, dict(fixes)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    brands = {b["brand"]: b["ria_brand_id"] for b in read(CAT / "brands.csv")}
    models = {m["model_key"]: m for m in read(CAT / "models.csv")}
    gens = {g["generation_id"]: g for g in read(CAT / "generations.csv")}
    engines = read(CAT / "engines.csv")
    own = read(CAT / "ownership.csv")
    years = read(CAT / "years.csv")
    e_fields, o_fields, y_fields = list(engines[0]), list(own[0]), list(years[0])
    r_gens = {g["ria_generation_id"]: g for g in read(RIA / "ria_generations.csv")}
    r_models = {m["ria_model_id"]: m for m in read(RIA / "ria_models.csv")}
    mod_gen = {m["ria_modification_id"]: m["ria_generation_id"] for m in read(RIA / "ria_modifications.csv")}

    # prices
    fuel_price, year_price = {}, {}
    # cache index (scripts outside the repo can build it in parallel: {file: {total, p50}}), otherwise read the files
    index_path = Path(os.environ.get("RIA_PRICE_INDEX", "/home/user/tools/price_index.json"))
    if index_path.exists():
        index = json.loads(index_path.read_text())
    else:
        index = {}
        for f in os.listdir(CACHE):
            if f.startswith("average_price"):
                try:
                    d = json.loads((CACHE / f).read_text())
                    index[f] = {"total": d.get("total"), "p50": (d.get("percentiles") or {}).get("50.0")}
                except (OSError, ValueError):
                    pass
    for f, d in index.items():
        m = re.match(r"average_price_mark(\d+)_model(\d+)_year(\d+)(?:_fuel(\d+))?\.json$", f)
        if not m or not d:
            continue
        med = num(d.get("p50"))
        if (d.get("total") or 0) >= MIN_LISTINGS and med and med == med:
            if m.group(4):
                fuel_price[(m.group(2), int(m.group(3)), int(m.group(4)))] = med
            else:
                year_price[(m.group(2), int(m.group(3)))] = med
    model_price = dict(year_price)  # model prices per year from the cache; the CSV below takes priority
    if PRICES.exists():
        for p in read(PRICES):
            if (num(p["listings"]) or 0) >= MIN_LISTINGS and num(p["median_usd"]):
                model_price[(p["ria_model_id"], int(p["year"]))] = num(p["median_usd"])

    # estimates by class from our full data
    by_fuel = defaultdict(lambda: defaultdict(list))
    eng_by_id = {e["engine_id"]: e for e in engines}
    for e in engines:
        if e.get("source") == "ria":
            continue
        for k in ("fuel_use_per_100km", "depreciation_pct_per_year", "phev_kwh_per_100km", "phev_electric_share_pct"):
            v = num(e[k])
            if v:
                by_fuel[e["fuel"]][k].append(v)
    for y in years:
        e = eng_by_id.get(y["engine_id"])
        v = num(y["repairs_usd"])
        if e and v and e.get("source") != "ria":
            by_fuel[e["fuel"]]["repairs_usd"].append(v)
    med = lambda f, k, d: statistics.median(by_fuel[f][k]) if by_fuel[f][k] else d
    typical = {f: med(f, "fuel_use_per_100km", d) for f, d in (("petrol", 8.5), ("diesel", 6.5), ("hybrid", 5.5), ("phev", 6.5), ("ev", 18.0))}

    curated_by_gen, curated_by_model = defaultdict(list), defaultdict(list)
    for e in engines:
        if e.get("source") != "ria":
            curated_by_gen[e["generation_id"]].append(e)
            curated_by_model[gens[e["generation_id"]]["model_key"]].append(e)
    label_count = Counter((g["model_key"], g["generation"]) for g in gens.values())

    def gen_name(g):
        if label_count[(g["model_key"], g["generation"])] > 1:
            return f"{g['generation']}, {g['year_from']}–{g['year_to'] or 'н.ч.'}"
        return g["generation"]

    own_ids = {o["engine_id"] for o in own}
    year_ids = {y["id"] for y in years}
    today = datetime.date.today().isoformat()
    added = Counter()

    def ria_info(e):
        """RIA model and years of the engine's modifications."""
        rms, yrs = Counter(), set()
        for x in [x for x in e["ria_modification_ids"].split(";") if x]:
            rg = r_gens.get(mod_gen.get(x, ""))
            if not rg:
                continue
            rms[rg["ria_model_id"]] += 1
            yrs.update(range(int(num(rg["year_from"], 0)), int(num(rg["year_to"], 0) or NOW) + 1))
        return (rms.most_common(1)[0][0] if rms else ""), yrs

    def add_row(e, yr, price, price_source="", checked=False):
        yid = f"{e['engine_id']}-{yr}"
        if yid in year_ids:
            return
        f = e["fuel"]
        # body and size from our engine of the same generation, otherwise of the same model
        if not e["body"]:
            g0 = gens[e["generation_id"]]
            sib = [x for x in curated_by_gen.get(e["generation_id"], [])] or curated_by_model.get(g0["model_key"], [])
            if sib:
                for k in ("body", "size", "seats", "length_m", "clearance_mm"):
                    vals = [x[k] for x in sib if x[k]]
                    if vals and not e[k]:
                        e[k] = Counter(vals).most_common(1)[0][0]
        if not e["fuel_use_per_100km"]:
            u = fuel_use(f, e["engine_cc"], typical, e)
            # the formula does not know the model: Camry 2.0 came out at 9.4 l while our 2.5 has 7.5 l. Scale it
            # by our engines of the same model and fuel (diesel is left alone: the calculation adds its own correction)
            if u and f in ("petrol", "hybrid"):
                k = [
                    num(x["fuel_use_per_100km"]) / fuel_use(f, x["engine_cc"], typical, x)
                    for x in curated_by_model.get(gens[e["generation_id"]]["model_key"], [])
                    if x["fuel"] == f and num(x["fuel_use_per_100km"]) and num(x["engine_cc"])
                ]
                if k:
                    u *= min(max(statistics.median(k), 0.6), 1.3)
            if u:
                e["fuel_use_per_100km"] = fmt(u)
        if f == "phev":
            e["phev_kwh_per_100km"] = e["phev_kwh_per_100km"] or fmt(med("phev", "phev_kwh_per_100km", 18))
            e["phev_electric_share_pct"] = e["phev_electric_share_pct"] or fmt(med("phev", "phev_electric_share_pct", 50), 0)
        if not e["depreciation_pct_per_year"]:
            e["depreciation_pct_per_year"] = fmt(med(f, "depreciation_pct_per_year", 8))
        if e["engine_id"] not in own_ids:
            g1 = gens[e["generation_id"]]
            own.append({k: "" for k in o_fields} | {"engine_id": e["engine_id"], "price_source": price_source or "ria-model-year", "costs_estimated": "yes"})
            own_ids.add(e["engine_id"])
        g = gens[e["generation_id"]]
        m = models[g["model_key"]]
        row = {k: "" for k in y_fields}
        row.update(
            engine_id=e["engine_id"],
            id=yid,
            name=(f"{m['brand']} {m['model']} {e['modification']}".strip() + (f" ({gen_name(g)})" if g["generation"] else "")),
            year=str(yr),
            price_usd=str(int(round(price / 100) * 100)),
            price_checked=(today if checked else ""),
            repairs_usd=fmt(med(f, "repairs_usd", 500), 0),
            overrides="",
        )
        years.append(row)
        year_ids.add(yid)
        added["years"] += 1

    by_gen_model = defaultdict(list)  # (gen, RIA model) -> engines
    for e in engines:
        if e.get("source") != "ria" or not e["fuel"]:
            continue
        g = gens[e["generation_id"]]
        m = models[g["model_key"]]
        rid, ryrs = ria_info(e)
        gf, gt = int(num(g["year_from"], 2004)), int(num(g["year_to"], NOW) or NOW)
        yrs = sorted(y for y in ryrs if gf <= y <= gt and 2004 <= y <= NOW)
        e["_yrs"], e["_rid"] = yrs, rid
        by_gen_model[(g["generation_id"], rid)].append(e)
        # 1. price by fuel (only for our model's own RIA model)
        if rid and rid == m["ria_model_id"] and e["fuel"] in FUEL_ID:
            for y in yrs:
                p = fuel_price.get((rid, y, FUEL_ID[e["fuel"]]))
                if p:
                    add_row(e, y, p, "ria-fuel", checked=True)
                    e["_priced"] = True

    # 1b. no price for this fuel but there is one for another: estimate via the typical price ratio between fuels
    ratio = {}
    for f1 in FUEL_ID.values():
        for f2 in FUEL_ID.values():
            rs = [fuel_price[(r, y, f1)] / fuel_price[(r, y, f2)] for (r, y, f) in fuel_price if f == f2 and (r, y, f1) in fuel_price and f1 != f2]
            if len(rs) >= 20:
                ratio[(f1, f2)] = statistics.median(rs)
    for (gid, rid), es in by_gen_model.items():
        for e in es:
            m = models[gens[gid]["model_key"]]
            f1 = FUEL_ID.get(e["fuel"])
            if not f1 or rid != m["ria_model_id"]:
                continue
            for y in e["_yrs"]:
                if f"{e['engine_id']}-{y}" in year_ids:
                    continue
                for f2 in (1, 2, 5, 6, 10):
                    if (f1, f2) in ratio and (rid, y, f2) in fuel_price:
                        add_row(e, y, fuel_price[(rid, y, f2)] * ratio[(f1, f2)], "ria-other-fuel")
                        break

    # 2. model price per year without fuel: one engine per generation and year
    for (gid, rid), es in by_gen_model.items():
        weight = Counter()
        nm = lambda e: len([x for x in e["ria_modification_ids"].split(";") if x])
        for e in es:
            weight[e["fuel"]] += nm(e)
        top = weight.most_common(1)[0][0]
        for y in sorted({y for e in es for y in e["_yrs"]}):
            if any(f"{x['engine_id']}-{y}" in year_ids for x in es):
                continue
            # the engine made that year: the most common fuel, the most modifications
            cand = [e for e in es if y in e["_yrs"]]
            e = max(cand, key=lambda e: (e["fuel"] == top, nm(e), num(e["hp"], 0)))
            p = model_price.get((rid, y))
            if p:
                add_row(e, y, p)

    for e in engines:
        for k in ("_yrs", "_rid", "_priced"):
            e.pop(k, None)
    years, fixes = cleanup(years, engines, gens)
    # smoothing and filling in years can create a new pair of neighbouring years (Matiz 2006-2007): one more pass
    for _ in range(3):
        years, more = cleanup(years, engines, gens)
        if not any(more.values()):
            break
        for k, v in more.items():
            fixes[k] = fixes.get(k, 0) + v
    print(json.dumps({"added": dict(added), "fuel_prices": len(fuel_price), "model_prices": len(model_price), "cleanup": fixes}, ensure_ascii=False))
    if not a.dry_run:
        write(CAT / "engines.csv", engines, e_fields)
        write(CAT / "ownership.csv", own, o_fields)
        write(CAT / "years.csv", years, y_fields)


if __name__ == "__main__":
    main()
