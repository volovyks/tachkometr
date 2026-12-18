#!/usr/bin/env python3
"""Matches our catalog (data/catalog/*.csv) with the AUTO.RIA catalog (data/catalog/ria/*.csv).

Fills only empty fields and leaves manual values alone:
  models.csv       ria_model_id
  generations.csv  ria_generation_ids (separated by ;)
  engines.csv      ria_modification_ids, gearboxes, drives (separated by ;)

Writes the report data/catalog/ria/mapping_report.json and the list of RIA models from 2004 on
that we do not have yet: data/catalog/ria/ria_missing_models.csv.

Run: python3 scripts/ria_map.py [--dry-run]
"""

import argparse
import csv
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

GEAR_ORDER = ["manual", "auto", "robot", "cvt", "none"]

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
RIA = CAT / "ria"
SINCE = 2004
NOW = 2026

FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9а-яіїєґ]", "", s)


def read(name, base=CAT):
    with open(base / name, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(name, rows):
    with open(CAT / name, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def year(v, default):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


MODEL_ALIASES = {"ml": "m", "gl": "gl", "johncooperworks": "cooper", "sealion": "sealion07", "emgrand7": "emgrand7ec7"}
# our model -> exact RIA name, where the automatic match is ambiguous
MANUAL = {
    ("Chevrolet", "Bolt"): "Bolt EV",
    ("Volvo", "C40"): "C40 Recharge",
    ("GMC", "Hummer"): "Hummer EV",
    ("VW", "Passat CC"): "CC / Passat CC",
    ("Dodge", "Ram"): "RAM 1500",
}
# RIA has no counterpart or the name match is wrong: leave without an id
NO_MATCH = {"rs"}


def mnorm(s):
    n = norm(s)
    return re.sub(r"class$", "", n) if n.endswith("class") and len(n) > 5 else n


def match_model(our, ria_models):
    """our: our model name; ria_models: the RIA rows of this brand."""
    by = {}
    for m in ria_models:
        by.setdefault(mnorm(m["model"]), m)
    n = norm(our)
    n = MODEL_ALIASES.get(n, n)
    if n in NO_MATCH:
        return None
    if n in by:
        return by[n]
    # "Junior Elettrica" -> "Junior", "DS 7 E-Tense" -> "7": the longest RIA name ours starts with
    cands = [(k, m) for k, m in by.items() if k and n.startswith(k)]
    if cands:
        return max(cands, key=lambda x: len(x[0]))[1]
    # "GR Yaris" -> "Yaris"
    cands = [(k, m) for k, m in by.items() if len(k) >= 3 and n.endswith(k)]
    if cands:
        return max(cands, key=lambda x: len(x[0]))[1]
    # our name is shorter: "Hummer" -> "Hummer EV", "595" -> "Fiat 595": the shortest
    cands = [(k, m) for k, m in by.items() if len(n) >= 2 and (k.startswith(n) or k.endswith(n))]
    if len(cands) > 1 and len({re.sub(r"(ev|plus|pro)$", "", k) for k, _ in cands}) > 1:
        return None  # several different models ("Arrizo 3/5/7"): decided by hand
    if cands:
        return min(cands, key=lambda x: len(x[0]))[1]
    return None


ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12}


def our_num(label):
    m = re.search(r"(\d+)-(?:го|е|й)\s+покол", label or "")
    return int(m.group(1)) if m else None


def ria_num(name):
    m = re.match(r"\s*([IVX]+)\s+покол", name or "")
    return ROMAN.get(m.group(1)) if m else None


def match_generations(g, ria_gens):
    yf, yt = year(g["year_from"], 0), year(g["year_to"], NOW)
    num = our_num(g["generation"])
    out = []
    for r in ria_gens:
        rn = ria_num(r["name"])
        if num and rn and num != rn:
            continue  # the generation number is known on both sides and differs
        rf, rt = year(r["year_from"], 0), year(r["year_to"], 0) or NOW
        if rt < SINCE and yf >= SINCE:
            continue
        inter = min(yt, rt) - max(yf, rf)  # 0 = one shared year
        if yt - yf <= 1:
            ok = inter >= 0  # we have only a year or two: take all RIA generations that contain them
        else:
            ok = inter >= 1 or (yf - 1 <= rf <= yt - 1)
        if ok:
            out.append(r)
    return out


def gear_ok(ours, ria):
    if not ria or not ours:
        return True
    if ours == "none":
        return True  # an EV with a single-speed reduction gear; RIA writes AT
    return ours == ria or {ours, ria} <= {"auto", "robot"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    brands = read("brands.csv")
    models = read("models.csv")
    gens = read("generations.csv")
    engines = read("engines.csv")
    r_models = read("ria_models.csv", RIA)
    r_gens = read("ria_generations.csv", RIA)
    r_mods = read("ria_modifications.csv", RIA)

    brand_id = {b["brand"]: b["ria_brand_id"] for b in brands}
    rm_by_brand = defaultdict(list)
    for m in r_models:
        rm_by_brand[m["ria_brand_id"]].append(m)
    rg_by_model = defaultdict(list)
    for g in r_gens:
        rg_by_model[g["ria_model_id"]].append(g)
    rmod_by_gen = defaultdict(list)
    for m in r_mods:
        rmod_by_gen[m["ria_generation_id"]].append(m)
    crawled_brands = {m["ria_brand_id"] for m in r_models}
    crawled_models = {g["ria_model_id"] for g in r_gens}

    rep = defaultdict(int)
    unmatched = defaultdict(list)

    # models
    for m in models:
        bid = brand_id.get(m["brand"], "")
        if m["ria_model_id"] or bid not in crawled_brands:
            if m["ria_model_id"]:
                rep["models_kept"] += 1
            continue
        want = MANUAL.get((m["brand"], m["model"]))
        hit = next((r for r in rm_by_brand[bid] if r["model"] == want), None) if want else match_model(m["model"], rm_by_brand[bid])
        if hit:
            m["ria_model_id"] = hit["ria_model_id"]
            rep["models_mapped"] += 1
        else:
            unmatched["models"].append(f"{m['brand']} {m['model']}")
    model_ria = {m["model_key"]: m["ria_model_id"] for m in models}

    # generations
    for g in gens:
        mid = model_ria.get(g["model_key"], "")
        if g["ria_generation_ids"]:
            rep["generations_kept"] += 1
            continue
        if not mid or mid not in crawled_models:
            continue
        hits = match_generations(g, rg_by_model[mid])
        if hits:
            g["ria_generation_ids"] = ";".join(h["ria_generation_id"] for h in hits)
            rep["generations_mapped"] += 1
        else:
            unmatched["generations"].append(f"{g['generation_id']} {g['year_from']}-{g['year_to']}")
    gen_ria = {g["generation_id"]: [x for x in g["ria_generation_ids"].split(";") if x] for g in gens}

    # engines
    for e in engines:
        gids = gen_ria.get(e["generation_id"], [])
        if not gids or not e["hp"]:
            continue
        if e["ria_modification_ids"]:
            rep["engines_kept"] += 1
            continue
        if not any(rmod_by_gen.get(x) for x in gids):
            continue  # modifications of these generations are not collected yet
        hp = year(e["hp"], 0)

        def find(strict):
            out = []
            for gid in gids:
                for r in rmod_by_gen.get(gid, []):
                    rhp = year(r["power_hp"], -99)
                    if abs(rhp - hp) > max(3, hp * 0.02):
                        continue
                    rf = FUEL.get(r["fuel_guess"], "")
                    pair = {rf, e["fuel"]}
                    if rf and e["fuel"] and rf != e["fuel"] and not pair <= {"hybrid", "phev"}:
                        if strict or not pair <= {"hybrid", "petrol", "diesel"}:
                            continue
                    if strict and not gear_ok(e["gearbox"], r["gearbox"]):
                        continue
                    out.append(r)
            return out

        hits = find(True) or find(False)
        if hits:
            e["ria_modification_ids"] = ";".join(sorted({h["ria_modification_id"] for h in hits}, key=int))
            gb = sorted(
                {h["gearbox"] for h in hits if h["gearbox"]} | ({e["gearbox"]} if e["gearbox"] else set()),
                key=lambda x: GEAR_ORDER.index(x) if x in GEAR_ORDER else 9,
            )  # order as in data/schema.json
            dr = {"AWD"} if any(h["drive"] == "AWD" for h in hits) else set()
            if e["drive"]:
                dr.add(e["drive"])
            if not e["gearboxes"]:
                e["gearboxes"] = ";".join(gb)
            if not e["drives"]:
                e["drives"] = ";".join(sorted(dr))
            rep["engines_mapped"] += 1
        else:
            unmatched["engines"].append(f"{e['engine_id']} ({e['hp']} к.с.)")

    # RIA models from 2004 on that we do not have
    ours = {m["ria_model_id"] for m in models if m["ria_model_id"]}
    missing = []
    for m in r_models:
        if m["ria_model_id"] in ours or m["ria_model_id"] not in crawled_models:
            continue
        gs = [g for g in rg_by_model[m["ria_model_id"]] if (year(g["year_to"], 0) or NOW) >= SINCE]
        if not gs:
            continue
        nmods = sum(len(rmod_by_gen.get(g["ria_generation_id"], [])) for g in gs)
        missing.append(
            {
                "ria_model_id": m["ria_model_id"],
                "brand": m["brand"],
                "model": m["model"],
                "generations": len(gs),
                "modifications": nmods,
                "year_from": min(year(g["year_from"], 0) for g in gs),
                "year_to": max(year(g["year_to"], 0) or NOW for g in gs),
            }
        )
    missing.sort(key=lambda r: (r["brand"], r["model"]))

    report = {
        "counts": dict(rep),
        "unmatched_counts": {k: len(v) for k, v in unmatched.items()},
        "missing_models_since_2004": len(missing),
        "unmatched": unmatched,
    }
    if a.dry_run:
        Path("/tmp/mapping_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    else:
        write("models.csv", models)
        write("generations.csv", gens)
        write("engines.csv", engines)
        with open(RIA / "ria_missing_models.csv", "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["ria_model_id", "brand", "model", "generations", "modifications", "year_from", "year_to"], lineterminator="\n")
            w.writeheader()
            w.writerows(missing)
        (RIA / "mapping_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
    print(json.dumps({k: report[k] for k in ("counts", "unmatched_counts", "missing_models_since_2004")}, ensure_ascii=False))


if __name__ == "__main__":
    main()
