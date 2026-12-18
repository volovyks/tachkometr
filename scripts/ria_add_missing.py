#!/usr/bin/env python3
"""Fills our catalog with everything AUTO.RIA has from 2004 on.

1. Engines of our generations: RIA modifications we do not have yet, grouped by fuel and displacement
   (Golf 5: 1.4 petrol, 1.9 diesel, 2.0 diesel ...). A group that matches one of our engines
   (same fuel and displacement) is not added: its RIA ids are added to our engine.
2. RIA sub-models (Golf GTI, Golf Plus, Octavia Scout ...) are merged into our model:
   their engines go into our generation by years, with a name prefix ("GTI 2.0 бензин").
3. Models we do not have: a new model, a generation tagged "мало даних" and engines.

Added engines have source=ria. No years.csv rows are added (scripts/ria_new_years.py does that).
Idempotent: modifications already linked to any engine are skipped.

Run: python3 scripts/ria_add_missing.py [--dry-run]
"""

import argparse
import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
RIA = CAT / "ria"
SINCE = 2004
NOW = 2026
TAG = "мало даних"
LOOKALIKE = str.maketrans("АВЕКМНОРСТХаеорсхі", "ABEKMHOPCTXaeopcxi")  # Cyrillic letters in RIA names (320і)
FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}
FUEL_UA = {"petrol": "бензин", "diesel": "дизель", "ev": "електро", "phev": "плагін-гібрид", "hybrid": "гібрид"}
GEAR_ORDER = ["manual", "auto", "robot", "cvt", "none"]
# RIA sub-model suffixes that are versions of our model, not separate models
VARIANT_SUFFIXES = {
    "gti",
    "gtd",
    "gte",
    "gts",
    "r",
    "rs",
    "st",
    "plus",
    "alltrack",
    "variant",
    "kombi",
    "combi",
    "wagon",
    "estate",
    "touring",
    "sportback",
    "avant",
    "allroad",
    "sw",
    "cross",
    "coupe",
    "cabrio",
    "cabriolet",
    "sedan",
    "hatchback",
    "liftback",
    "scout",
    "sportsvan",
    "sportswagon",
    "tourer",
    "grandtour",
    "break",
    "clubman",
    "countryman",
    "limousine",
    "hybrid",
    "phev",
    "electric",
    "ev",
    "e-tense",
    "recharge",
    "gt",
    "sport",
    "sports",
    "l",
    "xl",
    "lwb",
    "long",
    "maxi",
    "van",
}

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


def read(path):
    with open(path, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(path, rows, fields):
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def num(v, default=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return default


def uniq(base, used):
    k, i = base, 2
    while k in used:
        k, i = f"{base}-{i}", i + 1
    used.add(k)
    return k


ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12}


def our_num(label):
    m = re.search(r"(\d+)-(?:го|е|й)\s+покол", label or "")
    return int(m.group(1)) if m else None


def ria_num(name):
    m = re.match(r"\s*([IVX]+)\s+покол", name or "")
    return ROMAN.get(m.group(1)) if m else None


def gen_label(name):
    return name.replace(" (FL)", ", рестайлінг").replace("(FL)", "рестайлінг").strip()


CODE_TECH = {"tfsi", "tdi", "tsi", "tfsie", "cdi", "d", "e", "e-tron", "crdi", "hdi", "dci", "tce", "gdi", "t-gdi"}


def engine_code(name):
    """Engine code from a name without displacement: '320d AT (190 к.с.)' -> '320d', '45 TFSI quattro' -> '45 TFSI'."""
    words = re.sub(r"\(.*", "", name).split()
    if not words:
        return ""
    code = words[0]
    if len(words) > 1 and words[1].lower() in CODE_TECH:
        code += " " + words[1]
    return code if re.search(r"\d", code) else ""


def vol_of(e):
    cc = num(e.get("engine_cc"))
    return f"{cc / 1000:.1f}" if cc else ""


def variant_of(rm_name, our_models):
    """'Golf GTI' -> (our model Golf, 'GTI') if the rest of the name is a known version suffix."""
    best = None
    for m in our_models:
        base = m["model"]
        if rm_name.lower().startswith(base.lower() + " "):
            rest = rm_name[len(base) :].strip()
            words = rest.lower().replace("-", " ").split()
            if words and all(w in VARIANT_SUFFIXES for w in words) and len(words) <= 2:
                if not best or len(base) > len(best[0]["model"]):
                    best = (m, rest)
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    brands = read(CAT / "brands.csv")
    models = read(CAT / "models.csv")
    gens = read(CAT / "generations.csv")
    engines = read(CAT / "engines.csv")
    m_fields, g_fields = list(models[0]), list(gens[0])
    e_fields = list(engines[0]) + ([] if "source" in engines[0] else ["source"])
    for e in engines:
        e.setdefault("source", "")
    r_models = read(RIA / "ria_models.csv")
    r_gens = {g["ria_generation_id"]: g for g in read(RIA / "ria_generations.csv")}
    r_mods = read(RIA / "ria_modifications.csv")

    our_brand = {b["ria_brand_id"]: b["brand"] for b in brands if b["ria_brand_id"]}
    rg_by_model = defaultdict(list)
    for g in r_gens.values():
        rg_by_model[g["ria_model_id"]].append(g)
    rmod_by_gen = defaultdict(list)
    for m in r_mods:
        rmod_by_gen[m["ria_generation_id"]].append(m)

    model_by_ria = {m["ria_model_id"]: m for m in models if m["ria_model_id"]}
    curated = [m for m in models if m["ria_model_id"]]
    # our models: those with at least one generation without the "мало даних" tag
    ours_keys = {g["model_key"] for g in gens if TAG not in g["tags"]}
    for m in models:
        m["_ours"] = m["model_key"] in ours_keys
    gens_by_model = defaultdict(list)
    for g in gens:
        gens_by_model[g["model_key"]].append(g)
    eng_by_gen = defaultdict(list)
    for e in engines:
        eng_by_gen[e["generation_id"]].append(e)
    used_gen_ria = {x for g in gens for x in g["ria_generation_ids"].split(";") if x}
    used_mod_ria = {x for e in engines for x in e["ria_modification_ids"].split(";") if x}
    model_keys = {m["model_key"] for m in models}
    gen_ids = {g["generation_id"] for g in gens}
    engine_ids = {e["engine_id"] for e in engines}
    added = Counter()

    pending = defaultdict(list)  # (generation, prefix) -> modifications from all RIA generations

    def add_engines(gen, mods, prefix=""):
        pending[(gen["generation_id"], prefix)].extend(mods)

    def flush():
        gen_by_id = {g["generation_id"]: g for g in gens}
        for (gid, prefix), mods in pending.items():
            make_engines(gen_by_id[gid], mods, prefix)
        pending.clear()

    def make_engines(gen, mods, prefix=""):
        """Groups modifications by fuel and displacement (without displacement in the name, by engine code, e.g. 320d)."""
        groups, shown = defaultdict(list), {}
        for m in mods:
            if m["ria_modification_id"] in used_mod_ria:
                continue
            fuel = FUEL.get(m["fuel_guess"], "") or ("petrol" if num(m["power_hp"]) else "")
            if fuel == "hybrid" and re.search(r"PHEV|Plug-?in", prefix, re.I):  # RIA sub-model "RAV4 PHEV"
                fuel = "phev"
            vol = m["engine_l"] or engine_code(m["name_raw"].translate(LOOKALIKE))
            groups[(fuel, vol.lower() if vol else vol)].append(m)  # "330Xi" and "330xi" are one engine
            shown.setdefault((fuel, vol.lower() if vol else vol), vol)
        for (fuel, vol), ms in sorted(groups.items()):
            vol = shown.get((fuel, vol), vol)
            ids = sorted({m["ria_modification_id"] for m in ms}, key=int)
            # we already have this engine: only add the ids
            twin = (
                None
                if prefix
                else next(
                    (
                        e
                        for e in eng_by_gen[gen["generation_id"]]
                        if e["fuel"] == fuel
                        and e["source"] != "ria"
                        and (vol_of(e) == vol or (e["modification"].split() or [""])[0] == vol.split()[0] if vol else False)
                    ),
                    None,
                )
            )
            if twin:
                have = [x for x in twin["ria_modification_ids"].split(";") if x]
                twin["ria_modification_ids"] = ";".join(sorted(set(have) | set(ids), key=int))
                used_mod_ria.update(ids)
                added["linked_to_ours"] += 1
                continue
            hps = [num(m["power_hp"]) for m in ms if num(m["power_hp"])]
            hp = Counter(hps).most_common(1)[0][0] if hps else 0
            hp_txt = f"{min(hps)}–{max(hps)} к.с." if hps and min(hps) != max(hps) else (f"{hp} к.с." if hp else "")
            gears = [m["gearbox"] for m in ms if m["gearbox"]]
            if fuel == "ev":
                gears = ["none"]
            gb = sorted(set(gears), key=lambda x: GEAR_ORDER.index(x) if x in GEAR_ORDER else 9)
            awd = sum(1 for m in ms if m["drive"] == "AWD")
            drives = ["AWD"] if awd == len(ms) else (["2WD"] if not awd else ["2WD", "AWD"])
            label = " ".join(x for x in [prefix, vol, FUEL_UA.get(fuel, "")] if x)
            eid = uniq(f"{gen['generation_id']}--{slug(label) or 'motor'}", engine_ids)
            er = {k: "" for k in e_fields}
            er.update(
                engine_id=eid,
                generation_id=gen["generation_id"],
                modification=label,
                fuel=fuel,
                engine=" ".join(x for x in [label, hp_txt] if x),
                engine_cc=(str(round(float(vol) * 1000)) if fuel != "ev" and re.fullmatch(r"\d\.\d", vol or "") and 0.6 <= float(vol) <= 8.5 else ""),
                hp=(str(hp) if hp else ""),
                gearbox=(Counter(gears).most_common(1)[0][0] if gears else ""),
                drive=("AWD" if drives == ["AWD"] else ""),
                gearboxes=";".join(gb),
                drives=";".join(drives),
                ria_modification_ids=";".join(ids),
                source="ria",
            )
            engines.append(er)
            eng_by_gen[gen["generation_id"]].append(er)
            used_mod_ria.update(ids)
            added["engines"] += 1

    def covering_gen(model_key, rg):
        """Our generation of the model that RIA generation rg falls into (by years)."""
        rf, rt = num(rg["year_from"]), num(rg["year_to"]) or NOW
        rn = ria_num(rg["name"])
        best, score = None, 0
        for g in gens_by_model[model_key]:
            on = our_num(g["generation"])
            if rn and on:
                if rn == on:
                    return g
                continue
            gf, gt = num(g["year_from"]), num(g["year_to"]) or NOW
            ov = min(gt, rt) - max(gf, rf) + 1
            if ov > score and ov >= 0.6 * (rt - rf + 1):
                best, score = g, ov
        return best

    def new_gen(model, rg, prefix=""):
        # the "мало даних" tag only for models we did not have; a new generation of our model gets no tag
        gid = uniq(slug(f"{model['model_key']}-{prefix}-{rg['slug'] or rg['name']}"), gen_ids)
        row = {k: "" for k in g_fields}
        row.update(
            generation_id=gid,
            model_key=model["model_key"],
            generation=" ".join(x for x in [prefix, gen_label(rg["name"])] if x),
            year_from=rg["year_from"],
            year_to=(rg["year_to"] if num(rg["year_to"]) else ""),
            ria_generation_ids=rg["ria_generation_id"],
            tags=("" if model.get("_ours") else TAG),
        )
        gens.append(row)
        gens_by_model[model["model_key"]].append(row)
        used_gen_ria.add(rg["ria_generation_id"])
        added["generations"] += 1
        return row

    # 1. engines of our generations
    for g in list(gens):
        for rid in [x for x in g["ria_generation_ids"].split(";") if x]:
            add_engines(g, rmod_by_gen.get(rid, []))

    # 2-3. sub-models and new models
    for rm in sorted(r_models, key=lambda r: (our_brand.get(r["ria_brand_id"], ""), r["model"])):
        brand = our_brand.get(rm["ria_brand_id"])
        if not brand:
            continue
        rgs = [g for g in rg_by_model[rm["ria_model_id"]] if (num(g["year_to"]) or NOW) >= SINCE and g["ria_generation_id"] not in used_gen_ria]
        if not rgs:
            continue
        var = None if rm["ria_model_id"] in model_by_ria else variant_of(rm["model"], [m for m in curated if m["brand"] == brand])
        for rg in sorted(rgs, key=lambda g: (num(g["year_from"]), g["name"])):
            mods = rmod_by_gen.get(rg["ria_generation_id"], [])
            if var:
                parent, suffix = var
                g = covering_gen(parent["model_key"], rg) or new_gen(parent, rg, suffix)
                used_gen_ria.add(rg["ria_generation_id"])
                add_engines(g, mods, suffix)
                added["variant_generations"] += 1
                continue
            model = model_by_ria.get(rm["ria_model_id"])
            if not model:
                model = {k: "" for k in m_fields}
                model["_ours"] = False
                model.update(
                    model_key=uniq(slug(f"{brand}-{rm['model']}"), model_keys), brand=brand, model=rm["model"].strip(), ria_model_id=rm["ria_model_id"]
                )
                models.append(model)
                model_by_ria[rm["ria_model_id"]] = model
                added["models"] += 1
            add_engines(new_gen(model, rg), mods)

    flush()
    print(dict(added))
    if not a.dry_run:
        for m in models:
            m.pop("_ours", None)
        write(CAT / "models.csv", models, m_fields)
        write(CAT / "generations.csv", gens, g_fields)
        write(CAT / "engines.csv", engines, e_fields)


if __name__ == "__main__":
    main()
