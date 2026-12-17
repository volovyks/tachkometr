#!/usr/bin/env python3
"""Робить рядки years.csv для моделей "мало даних" з цін AUTO.RIA, щоб вони з'явились на сайті.

Вхід: /mnt/project-files/price-check/new_models_prices.csv
  (ria_model_id, brand, model, year, fuel_id, listings, median_usd, p25_usd, p75_usd), беремо listings >= 5.

Для кожної моделі й року: покоління, що містить рік (найновіше з тих, що почались до нього),
у ньому мотор найпоширенішого пального з найбільшою кількістю модифікацій RIA.
Порожні характеристики мотора заповнюються оцінкою за класом (пальне, об'єм):
витрата, втрата вартості на рік; ремонт за роком — медіана наших авто того ж пального.
Страховку, ТО й шини сайт рахує сам, коли поле порожнє.

Ідемпотентний: наявні id не чіпає. Запуск: python3 scripts/ria_new_years.py [--prices PATH] [--dry-run]
"""
import argparse
import csv
import datetime
import json
import statistics
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
TAG = "мало даних"
MIN_LISTINGS = 5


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


def fuel_use(fuel, cc, typical):
    litres = (num(cc) or 0) / 1000
    if fuel == "petrol":
        return 5.0 + 2.2 * litres if litres else typical["petrol"]
    if fuel == "diesel":
        return 3.6 + 1.5 * litres if litres else typical["diesel"]
    if fuel == "lpg":
        return 6.5 + 2.6 * litres if litres else typical["petrol"] * 1.2
    return typical.get(fuel)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prices", default="/mnt/project-files/price-check/new_models_prices.csv")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    models = read(CAT / "models.csv")
    gens = read(CAT / "generations.csv")
    engines = read(CAT / "engines.csv")
    own = read(CAT / "ownership.csv")
    years = read(CAT / "years.csv")
    e_fields, o_fields, y_fields = list(engines[0]), list(own[0]), list(years[0])

    # оцінки за класом з наших повних даних
    by_fuel = defaultdict(lambda: defaultdict(list))
    eng_by_id = {e["engine_id"]: e for e in engines}
    for e in engines:
        for k in ("fuel_use_per_100km", "depreciation_pct_per_year", "phev_kwh_per_100km", "phev_electric_share_pct"):
            v = num(e[k])
            if v:
                by_fuel[e["fuel"]][k].append(v)
    for y in years:
        e = eng_by_id.get(y["engine_id"])
        v = num(y["repairs_usd"])
        if e and v:
            by_fuel[e["fuel"]]["repairs_usd"].append(v)
    med = lambda f, k, d: statistics.median(by_fuel[f][k]) if by_fuel[f][k] else d
    typical = {f: med(f, "fuel_use_per_100km", d) for f, d in
               (("petrol", 8.5), ("diesel", 6.5), ("hybrid", 5.5), ("phev", 2.5), ("ev", 18.0))}

    model_by_ria = {m["ria_model_id"]: m for m in models if m["ria_model_id"]}
    gens_by_model = defaultdict(list)
    for g in gens:
        gens_by_model[g["model_key"]].append(g)
    eng_by_gen = defaultdict(list)
    for e in engines:
        eng_by_gen[e["generation_id"]].append(e)
    own_ids = {o["engine_id"] for o in own}
    year_ids = {y["id"] for y in years}
    today = datetime.date.today().isoformat()
    added, skipped = Counter(), Counter()

    for p in read(a.prices):
        if (num(p["listings"]) or 0) < MIN_LISTINGS or not num(p["median_usd"]):
            skipped["few_listings"] += 1
            continue
        m = model_by_ria.get(p["ria_model_id"])
        if not m:
            skipped["no_model"] += 1
            continue
        yr = int(p["year"])
        cands = [g for g in gens_by_model[m["model_key"]] if TAG in g["tags"]
                 and int(num(g["year_from"], 0)) <= yr <= int(num(g["year_to"], 9999) or 9999)]
        if not cands:
            skipped["no_generation"] += 1
            continue
        g = max(cands, key=lambda g: int(num(g["year_from"], 0)))
        es = [e for e in eng_by_gen[g["generation_id"]] if e["fuel"]]
        if not es:
            skipped["no_engine"] += 1
            continue
        nmods = lambda e: len([x for x in e["ria_modification_ids"].split(";") if x])
        fuel_weight = Counter()
        for e in es:
            fuel_weight[e["fuel"]] += nmods(e)
        top_fuel = fuel_weight.most_common(1)[0][0]
        e = max((e for e in es if e["fuel"] == top_fuel), key=lambda e: (nmods(e), num(e["hp"], 0)))
        yid = f'{m["model_key"]}-{yr}'
        if yid in year_ids:
            skipped["exists"] += 1
            continue

        # оцінки за класом у порожні поля мотора
        f = e["fuel"]
        if not e["fuel_use_per_100km"]:
            u = fuel_use(f, e["engine_cc"], typical)
            if u:
                e["fuel_use_per_100km"] = fmt(u)
        if f == "phev":
            e["phev_kwh_per_100km"] = e["phev_kwh_per_100km"] or fmt(med("phev", "phev_kwh_per_100km", 18))
            e["phev_electric_share_pct"] = e["phev_electric_share_pct"] or fmt(med("phev", "phev_electric_share_pct", 50), 0)
        if not e["depreciation_pct_per_year"]:
            e["depreciation_pct_per_year"] = fmt(med(f, "depreciation_pct_per_year", 8))
        if not e["engine"]:
            e["engine"] = e["modification"]
        if e["engine_id"] not in own_ids:
            own.append({k: "" for k in o_fields} | {"engine_id": e["engine_id"],
                        "notes": "Мало даних: ціна з AUTO.RIA, решта витрат оцінена за класом авто."})
            own_ids.add(e["engine_id"])
        row = {k: "" for k in y_fields}
        row.update(engine_id=e["engine_id"], id=yid, name=f'{m["brand"]} {m["model"]}', year=str(yr),
                   price_usd=str(int(round(num(p["median_usd"]) / 100) * 100)), price_checked=today,
                   repairs_usd=fmt(med(f, "repairs_usd", 500), 0))
        years.append(row)
        year_ids.add(yid)
        added["years"] += 1

    print(json.dumps({"added": dict(added), "skipped": dict(skipped)}, ensure_ascii=False))
    if not a.dry_run:
        write(CAT / "engines.csv", engines, e_fields)
        write(CAT / "ownership.csv", own, o_fields)
        write(CAT / "years.csv", years, y_fields)


if __name__ == "__main__":
    main()
