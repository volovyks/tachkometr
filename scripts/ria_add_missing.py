#!/usr/bin/env python3
"""Додає в наш довідник усе, що є в AUTO.RIA з 2004 року, але чого в нас ще немає.

- нові моделі (models.csv) з ria_model_id;
- покоління RIA з 2004 року, на які не посилається жодне наше покоління (generations.csv),
  з тегом "мало даних"; рестайлінг у RIA окремий, тож і в нас окремим рядком;
- мотори цих поколінь (engines.csv): модифікації RIA, згруповані за пальним, об'ємом і потужністю;
  коробки та приводи всіх модифікацій групи — у gearboxes / drives, id — у ria_modification_ids.

Рядків у years.csv не додає, тож cars.csv і сайт не змінюються, доки для мотора не з'являться ціна й рік.
Скрипт ідемпотентний: повторний запуск додає лише нове.

Запуск: python3 scripts/ria_add_missing.py [--dry-run]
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
FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}
FUEL_UA = {"petrol": "бензин", "diesel": "дизель", "ev": "електро", "phev": "плагін-гібрид", "hybrid": "гібрид"}
GEAR_ORDER = ["manual", "auto", "robot", "cvt"]

TR = dict(zip("абвгґдеєжзиіїйклмнопрстуфхцчшщьюяэыё",
              ["a", "b", "v", "h", "g", "d", "e", "ie", "zh", "z", "y", "i", "i", "i", "k", "l", "m", "n", "o", "p",
               "r", "s", "t", "u", "f", "kh", "ts", "ch", "sh", "shch", "", "iu", "ia", "e", "y", "e"]))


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


def gen_label(name):
    # "III покоління (FL)" -> "III покоління, рестайлінг"
    return name.replace(" (FL)", ", рестайлінг").replace("(FL)", "рестайлінг").strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()

    brands = read(CAT / "brands.csv")
    models = read(CAT / "models.csv")
    gens = read(CAT / "generations.csv")
    engines = read(CAT / "engines.csv")
    m_fields, g_fields, e_fields = list(models[0]), list(gens[0]), list(engines[0])
    r_models = read(RIA / "ria_models.csv")
    r_gens = read(RIA / "ria_generations.csv")
    r_mods = read(RIA / "ria_modifications.csv")

    our_brand = {b["ria_brand_id"]: b["brand"] for b in brands if b["ria_brand_id"]}
    rg_by_model = defaultdict(list)
    for g in r_gens:
        rg_by_model[g["ria_model_id"]].append(g)
    rmod_by_gen = defaultdict(list)
    for m in r_mods:
        rmod_by_gen[m["ria_generation_id"]].append(m)

    model_by_ria = {m["ria_model_id"]: m for m in models if m["ria_model_id"]}
    used_gen_ria = {x for g in gens for x in g["ria_generation_ids"].split(";") if x}
    used_mod_ria = {x for e in engines for x in e["ria_modification_ids"].split(";") if x}
    model_keys = {m["model_key"] for m in models}
    gen_ids = {g["generation_id"] for g in gens}
    engine_ids = {e["engine_id"] for e in engines}
    added = Counter()

    for rm in sorted(r_models, key=lambda r: (our_brand.get(r["ria_brand_id"], ""), r["model"])):
        brand = our_brand.get(rm["ria_brand_id"])
        if not brand:
            continue
        rgs = [g for g in rg_by_model[rm["ria_model_id"]]
               if (num(g["year_to"]) or NOW) >= SINCE and g["ria_generation_id"] not in used_gen_ria]
        if not rgs:
            continue
        model = model_by_ria.get(rm["ria_model_id"])
        if not model:
            model = {k: "" for k in m_fields}
            model.update(model_key=uniq(slug(f"{brand}-{rm['model']}"), model_keys), brand=brand,
                         model=rm["model"], ria_model_id=rm["ria_model_id"])
            models.append(model)
            model_by_ria[rm["ria_model_id"]] = model
            added["models"] += 1
        for rg in sorted(rgs, key=lambda g: (num(g["year_from"]), g["name"])):
            gid = uniq(slug(f"{model['model_key']}-{rg['slug'] or rg['name']}"), gen_ids)
            row = {k: "" for k in g_fields}
            row.update(generation_id=gid, model_key=model["model_key"], generation=gen_label(rg["name"]),
                       year_from=rg["year_from"], year_to=(rg["year_to"] if num(rg["year_to"]) else ""),
                       ria_generation_ids=rg["ria_generation_id"], tags=TAG)
            gens.append(row)
            used_gen_ria.add(rg["ria_generation_id"])
            added["generations"] += 1
            # мотори: пальне + об'єм + потужність
            groups = defaultdict(list)
            for m in rmod_by_gen.get(rg["ria_generation_id"], []):
                if m["ria_modification_id"] in used_mod_ria:
                    continue
                fuel = FUEL.get(m["fuel_guess"], "")
                groups[(fuel, m["engine_l"], num(m["power_hp"]))].append(m)
            for (fuel, vol, hp), ms in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2])):
                gears = [m["gearbox"] for m in ms if m["gearbox"]]
                gb = sorted(set(gears), key=lambda x: GEAR_ORDER.index(x) if x in GEAR_ORDER else 9)
                awd = [m for m in ms if m["drive"] == "AWD"]
                drives = ["AWD"] if len(awd) == len(ms) else ([""] if not awd else ["", "AWD"])
                if fuel == "ev":
                    gb = ["none"]
                label = " ".join(x for x in [vol, FUEL_UA.get(fuel, ""), f"{hp} к.с." if hp else ""] if x)
                eid = uniq(f"{gid}--{slug(label) or 'motor'}", engine_ids)
                er = {k: "" for k in e_fields}
                er.update(engine_id=eid, generation_id=gid, modification=label, fuel=fuel,
                          engine_cc=(str(round(float(vol) * 1000)) if vol else ""), hp=(str(hp) if hp else ""),
                          gearbox=(Counter(gears).most_common(1)[0][0] if gears and fuel != "ev" else ("none" if fuel == "ev" else "")),
                          drive=("AWD" if drives == ["AWD"] else ""),
                          gearboxes=";".join(gb), drives=";".join(d or "2WD" for d in drives),
                          ria_modification_ids=";".join(sorted({m["ria_modification_id"] for m in ms}, key=int)))
                engines.append(er)
                used_mod_ria.update(m["ria_modification_id"] for m in ms)
                added["engines"] += 1

    print(dict(added))
    if not a.dry_run:
        write(CAT / "models.csv", models, m_fields)
        write(CAT / "generations.csv", gens, g_fields)
        write(CAT / "engines.csv", engines, e_fields)


if __name__ == "__main__":
    main()
