#!/usr/bin/env python3
"""Збирає cars.csv для сайту з шарів data/catalog/ (див. scripts/catalog_split.py).

  python3 scripts/build_cars.py            # перезаписує cars.csv
  python3 scripts/build_cars.py --check    # лише перевіряє, що cars.csv збігається зі збіркою
"""
import csv, io, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
COLUMNS = ["id", "starred", "tags", "name", "year", "fuel", "body", "size", "price_usd", "price_checked",
           "depreciation_pct_per_year", "buying_cost_usd", "fuel_use_per_100km", "phev_kwh_per_100km",
           "phev_electric_share_pct", "insurance_usd", "servicing_usd", "repairs_usd", "tyres_usd", "hp",
           "accel_0_100_s", "drive", "engine", "battery_kwh", "range_km", "range_official_km", "range_standard", "clearance_mm", "seats", "length_m",
           "notes", "new_price_usd", "engine_cc", "lux_tax_max_age", "brand", "model", "generation",
           "modification", "gearbox"]


INTERNAL_TAGS = {"мало даних"}  # службовий тег шару (нова модель з RIA), на сайт не йде


def public_tags(tags):
    return ";".join(t for t in tags.split(";") if t.strip() and t.strip() not in INTERNAL_TAGS)


def load(name, key):
    return {r[key]: r for r in csv.DictReader(open(CAT / name, encoding="utf-8"))}


def build():
    models = load("models.csv", "model_key")
    gens = load("generations.csv", "generation_id")
    engines = load("engines.csv", "engine_id")
    own = load("ownership.csv", "engine_id")
    out = []
    for y in csv.DictReader(open(CAT / "years.csv", encoding="utf-8")):
        e = engines[y["engine_id"]]; g = gens[e["generation_id"]]; m = models[g["model_key"]]
        row = {**e, **own[y["engine_id"]], **y, "tags": public_tags(g["tags"]), "brand": m["brand"], "model": m["model"],
               "generation": g["generation"]}
        if y["overrides"]:
            row.update(json.loads(y["overrides"]))
        out.append({c: row[c] for c in COLUMNS})
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader(); w.writerows(out)
    return buf.getvalue(), out


def main():
    text, rows = build()
    target = ROOT / "cars.csv"
    if "--check" in sys.argv:
        cur = list(csv.DictReader(open(target, encoding="utf-8")))
        same = [{c: r[c] for c in COLUMNS} for r in cur] == rows
        print("cars.csv збігається зі збіркою" if same else "cars.csv ВІДРІЗНЯЄТЬСЯ від збірки")
        sys.exit(0 if same else 1)
    target.write_text(text, encoding="utf-8")
    print(f"cars.csv: {len(rows)} рядків")


if __name__ == "__main__":
    main()
