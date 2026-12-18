#!/usr/bin/env python3
"""One-off, already done: split cars.csv into the catalog layers in data/catalog/.
Kept as a record of how the catalog was made; running it again would overwrite data/catalog/.

Layers:
  brands.csv       brand (+ ria_brand_id, filled in from AUTO.RIA)
  models.csv       model (+ ria_model_id)
  generations.csv  our generation (+ ria_generation_ids, separated by ";")
  engines.csv      engine variant: fuel, displacement, hp, gearbox, drive and specs
                   (+ ria_modification_ids, gearboxes, drives)
  ownership.csv    per engine variant: where the price comes from, whether costs are estimated by rule, notes
  years.csv        one "engine variant + year" row: price, repairs, new price, id for the site;
                   the overrides column (JSON) keeps values that differ for this year
                   from the engine variant's value.

Reverse build: scripts/build_cars.py. The script checks that the build gives the same cars.csv.
"""

import csv, json, re, sys, collections
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "catalog"

TR = dict(
    zip(
        "абвгґдеєжзиіїйклмнопрстуфхцчшщьюяэыё",
        [
            "a",
            "b",
            "v",
            "h",
            "g",
            "d",
            "e",
            "ie",
            "zh",
            "z",
            "y",
            "i",
            "i",
            "i",
            "k",
            "l",
            "m",
            "n",
            "o",
            "p",
            "r",
            "s",
            "t",
            "u",
            "f",
            "kh",
            "ts",
            "ch",
            "sh",
            "shch",
            "",
            "iu",
            "ia",
            "e",
            "y",
            "e",
        ],
    )
)


def slug(s):
    s = "".join(TR.get(ch, ch) for ch in s.lower())
    s = re.sub(r"[^a-z0-9.]+", "-", s).strip("-")
    return s.replace(".", "")


GEN_COLS = ["tags"]
ENGINE_COLS = [
    "fuel",
    "body",
    "size",
    "engine",
    "engine_cc",
    "hp",
    "gearbox",
    "drive",
    "fuel_use_per_100km",
    "phev_kwh_per_100km",
    "phev_electric_share_pct",
    "battery_kwh",
    "range_km",
    "range_official_km",
    "range_standard",
    "accel_0_100_s",
    "clearance_mm",
    "seats",
    "length_m",
    "lux_tax_max_age",
    "depreciation_pct_per_year",
]
OWN_COLS = ["price_source", "costs_estimated", "notes"]
YEAR_COLS = ["id", "starred", "name", "year", "price_usd", "price_checked", "repairs_usd", "new_price_usd"]


def mode(vals):
    c = collections.Counter(vals)
    best = max(c.values())
    for v in vals:  # the first of the most frequent, in order: deterministic
        if c[v] == best:
            return v


def write(name, fields, rows):
    with open(OUT / name, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main():
    src = ROOT / "cars.csv"
    rows = list(csv.DictReader(open(src, encoding="utf-8")))
    cols = list(rows[0].keys())
    covered = set(GEN_COLS + ENGINE_COLS + OWN_COLS + YEAR_COLS + ["brand", "model", "generation", "modification"])
    missing = [c for c in cols if c not in covered]
    if missing:
        sys.exit(f"Columns without a layer: {missing}")
    OUT.mkdir(parents=True, exist_ok=True)

    brands, models, gens, engines = {}, {}, {}, {}
    gen_rows, eng_rows = collections.defaultdict(list), collections.defaultdict(list)
    used_gen_ids, used_eng_ids = {}, {}

    def uniq(base, used, key):
        if key in used:
            return used[key]
        i, cand = 2, base or "x"
        taken = set(used.values())
        while cand in taken:
            cand = f"{base}-{i}"
            i += 1
        used[key] = cand
        return cand

    for r in rows:
        bk = r["brand"]
        mk = (r["brand"], r["model"])
        gk = mk + (r["generation"],)
        ek = gk + (r["modification"],)
        brands.setdefault(bk, {"brand": bk, "ria_brand_id": ""})
        models.setdefault(mk, {"model_key": slug(f"{r['brand']}-{r['model']}"), "brand": r["brand"], "model": r["model"], "ria_model_id": ""})
        gid = uniq(slug(f"{r['brand']}-{r['model']}-{r['generation']}"), used_gen_ids, gk)
        eid = uniq(f"{gid}--{slug(r['modification'])}", used_eng_ids, ek)
        gen_rows[gk].append(r)
        eng_rows[ek].append(r)
        gens.setdefault(gk, gid)
        engines.setdefault(ek, eid)

    write("brands.csv", ["brand", "ria_brand_id"], brands.values())
    write("models.csv", ["model_key", "brand", "model", "ria_model_id"], models.values())

    g_out = []
    for gk, gid in gens.items():
        rs = gen_rows[gk]
        years = [int(x["year"]) for x in rs if x["year"].isdigit()]
        d = {
            "generation_id": gid,
            "model_key": models[gk[:2]]["model_key"],
            "generation": gk[2],
            "year_from": min(years) if years else "",
            "year_to": max(years) if years else "",
            "ria_generation_ids": "",
        }
        for c in GEN_COLS:
            d[c] = mode([x[c] for x in rs])
        g_out.append(d)
    write("generations.csv", ["generation_id", "model_key", "generation", "year_from", "year_to", "ria_generation_ids"] + GEN_COLS, g_out)

    e_out, o_out, base = [], [], {}
    for ek, eid in engines.items():
        rs = eng_rows[ek]
        d = {"engine_id": eid, "generation_id": gens[ek[:3]], "modification": ek[3]}
        for c in ENGINE_COLS:
            d[c] = mode([x[c] for x in rs])
        d.update({"gearboxes": "", "drives": "", "ria_modification_ids": ""})
        e_out.append(d)
        o = {"engine_id": eid}
        for c in OWN_COLS:
            o[c] = mode([x[c] for x in rs])
        o_out.append(o)
        base[eid] = {**d, **o}
    write("engines.csv", ["engine_id", "generation_id", "modification"] + ENGINE_COLS + ["gearboxes", "drives", "ria_modification_ids"], e_out)
    write("ownership.csv", ["engine_id"] + OWN_COLS, o_out)

    y_out = []
    for r in rows:
        eid = engines[(r["brand"], r["model"], r["generation"], r["modification"])]
        ov = {c: r[c] for c in ENGINE_COLS + OWN_COLS if r[c] != base[eid][c]}
        y = {"engine_id": eid, **{c: r[c] for c in YEAR_COLS}, "overrides": json.dumps(ov, ensure_ascii=False) if ov else ""}
        y_out.append(y)
    write("years.csv", ["engine_id"] + YEAR_COLS + ["overrides"], y_out)

    # generation tags: check that they really are the same within a generation
    gtags = {g["generation_id"]: g["tags"] for g in g_out}
    bad = [r["id"] for r in rows if r["tags"] != gtags[gens[(r["brand"], r["model"], r["generation"])]]]
    if bad:
        sys.exit(f"Tags differ within a generation: {bad[:5]}")

    print(
        f"brands {len(brands)}, models {len(models)}, generations {len(g_out)}, engines {len(e_out)}, years {len(y_out)}, "
        f"rows with overrides {sum(1 for y in y_out if y['overrides'])}"
    )


if __name__ == "__main__":
    main()
