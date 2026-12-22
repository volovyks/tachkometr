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
import json
import re
import unicodedata
from collections import Counter, defaultdict

import site_defaults
from catalog import CATALOG, RIA, RIA_FUEL, SINCE, generation_number, join_ids, read_csv, read_index, sort_gearboxes, split_ids, to_int, write_csv

REFERENCE_YEAR = site_defaults.reference_year()
MODEL_ALIASES = {"ml": "m", "johncooperworks": "cooper", "sealion": "sealion07", "emgrand7": "emgrand7ec7"}
# our model -> exact RIA name, where the automatic match is ambiguous
MANUAL = {
    ("Chevrolet", "Bolt"): "Bolt EV",
    ("Volvo", "C40"): "C40 Recharge",
    ("GMC", "Hummer"): "Hummer EV",
    ("VW", "Passat CC"): "CC / Passat CC",
    ("Dodge", "Ram"): "RAM 1500",
}
NO_MATCH = {"rs"}  # RIA has no counterpart or the name match is wrong


def simplify(name):
    """ "Citroën C4 Picasso" -> "citroenc4picasso" """
    letters = (ch for ch in unicodedata.normalize("NFKD", name.lower()) if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9а-яіїєґ]", "", "".join(letters))


def simplify_model(name):
    return re.sub(r"(?<=...)class$", "", simplify(name))


def match_model(name, ria_models):
    """The RIA model (of the same brand) for our model name, or None."""
    by_name = {}
    for model in ria_models:
        by_name.setdefault(simplify_model(model["model"]), model)
    ours = simplify(name)
    ours = MODEL_ALIASES.get(ours, ours)
    if ours in NO_MATCH:
        return None
    if ours in by_name:
        return by_name[ours]
    # "Junior Elettrica" -> "Junior", "DS 7 E-Tense" -> "7": the longest RIA name ours starts with; then "GR Yaris" -> "Yaris"
    longer = [n for n in by_name if n and ours.startswith(n)] or [n for n in by_name if len(n) >= 3 and ours.endswith(n)]
    if longer:
        return by_name[max(longer, key=len)]
    # our name is shorter: "Hummer" -> "Hummer EV", "595" -> "Fiat 595": the shortest, unless they are
    # several different models ("Arrizo 3/5/7"), which are decided by hand
    shorter = [n for n in by_name if len(ours) >= 2 and (n.startswith(ours) or n.endswith(ours))]
    if shorter and len({re.sub(r"(ev|plus|pro)$", "", n) for n in shorter}) == 1:
        return by_name[min(shorter, key=len)]
    return None


def match_generations(generation, ria_generations):
    first, last = to_int(generation["year_from"]), to_int(generation["year_to"], REFERENCE_YEAR)
    number = generation_number(generation["generation"])
    found = []
    for ria in ria_generations:
        ria_number = generation_number(ria["name"])
        ria_first, ria_last = to_int(ria["year_from"]), to_int(ria["year_to"]) or REFERENCE_YEAR
        if (number and ria_number and number != ria_number) or ria_last < SINCE <= first:
            continue
        shared = min(last, ria_last) - max(first, ria_first)  # 0 = one shared year
        if last - first <= 1:
            fits = shared >= 0  # we have only a year or two: take all RIA generations that contain them
        else:
            fits = shared >= 1 or first - 1 <= ria_first <= last - 1
        if fits:
            found.append(ria)
    return found


def same_gearbox(ours, ria):
    """ "none" is an EV with a single-speed reduction gear; RIA writes AT. Automatics and robots are often mixed up."""
    return not ria or not ours or ours == "none" or ours == ria or {ours, ria} == {"auto", "robot"}


def same_fuel(ours, ria, strict):
    if not ria or not ours or ours == ria or {ours, ria} == {"hybrid", "phev"}:
        return True
    return not strict and "hybrid" in (ours, ria) and {ours, ria} <= {"hybrid", "petrol", "diesel"}


def match_engine(engine, modifications):
    """RIA modifications of nearly the same power, fuel and gearbox; if there are none, fuel and gearbox may differ a little."""
    hp = to_int(engine["hp"])
    near = [m for m in modifications if abs(to_int(m["power_hp"], -99) - hp) <= max(3, hp * 0.02)]
    for strict in (True, False):
        found = [
            m
            for m in near
            if same_fuel(engine["fuel"], RIA_FUEL.get(m["fuel_guess"], ""), strict) and (not strict or same_gearbox(engine["gearbox"], m["gearbox"]))
        ]
        if found:
            return found
    return []


def link_engine(engine, modifications):
    engine["ria_modification_ids"] = join_ids(m["ria_modification_id"] for m in modifications)
    gearboxes = {m["gearbox"] for m in modifications} | {engine["gearbox"]}
    drives = {"AWD" for m in modifications if m["drive"] == "AWD"} | {engine["drive"]}
    engine["gearboxes"] = engine["gearboxes"] or ";".join(sort_gearboxes(gearboxes - {""}))
    engine["drives"] = engine["drives"] or ";".join(sorted(drives - {""}))


def group_by(rows, field):
    groups = defaultdict(list)
    for row in rows:
        groups[row[field]].append(row)
    return groups


class Mapper:
    def __init__(self):
        self.brand_ids = {row["brand"]: row["ria_brand_id"] for row in read_csv(CATALOG / "brands.csv")}
        self.models = read_index(CATALOG / "models.csv", "model_key")
        self.generations = read_index(CATALOG / "generations.csv", "generation_id")
        self.engines = read_csv(CATALOG / "engines.csv")
        self.ria_models = read_csv(RIA / "ria_models.csv")
        self.models_of_brand = group_by(self.ria_models, "ria_brand_id")
        self.generations_of_model = group_by(read_csv(RIA / "ria_generations.csv"), "ria_model_id")
        self.modifications_of_generation = group_by(read_csv(RIA / "ria_modifications.csv"), "ria_generation_id")
        self.counts, self.unmatched = Counter(), defaultdict(list)

    def map_models(self):
        for model in self.models.values():
            candidates = self.models_of_brand.get(self.brand_ids.get(model["brand"]))
            if model["ria_model_id"]:
                self.counts["models_kept"] += 1
            elif candidates:
                exact = MANUAL.get((model["brand"], model["model"]))
                found = next((m for m in candidates if m["model"] == exact), None) if exact else match_model(model["model"], candidates)
                if found:
                    model["ria_model_id"] = found["ria_model_id"]
                    self.counts["models_mapped"] += 1
                else:
                    self.unmatched["models"].append(f"{model['brand']} {model['model']}")

    def map_generations(self):
        for generation in self.generations.values():
            candidates = self.generations_of_model.get(self.models[generation["model_key"]]["ria_model_id"])
            if generation["ria_generation_ids"]:
                self.counts["generations_kept"] += 1
            elif candidates:
                found = match_generations(generation, candidates)
                if found:
                    generation["ria_generation_ids"] = ";".join(ria["ria_generation_id"] for ria in found)
                    self.counts["generations_mapped"] += 1
                else:
                    self.unmatched["generations"].append(f"{generation['generation_id']} {generation['year_from']}-{generation['year_to']}")

    def map_engines(self):
        for engine in self.engines:
            ria_generations = split_ids(self.generations[engine["generation_id"]]["ria_generation_ids"])
            if not ria_generations or not engine["hp"]:
                continue
            candidates = [m for gid in ria_generations for m in self.modifications_of_generation.get(gid, [])]
            if engine["ria_modification_ids"]:
                self.counts["engines_kept"] += 1
            elif candidates:
                found = match_engine(engine, candidates)
                if found:
                    link_engine(engine, found)
                    self.counts["engines_mapped"] += 1
                else:
                    self.unmatched["engines"].append(f"{engine['engine_id']} ({engine['hp']} hp)")

    def missing_models(self):
        """RIA models made since 2004 that we do not have."""
        ours = {model["ria_model_id"] for model in self.models.values()}
        missing = []
        for model in self.ria_models:
            generations = [g for g in self.generations_of_model.get(model["ria_model_id"], []) if (to_int(g["year_to"]) or REFERENCE_YEAR) >= SINCE]
            if model["ria_model_id"] in ours or not generations:
                continue
            missing.append(
                {
                    "ria_model_id": model["ria_model_id"],
                    "brand": model["brand"],
                    "model": model["model"],
                    "generations": len(generations),
                    "modifications": sum(len(self.modifications_of_generation.get(g["ria_generation_id"], [])) for g in generations),
                    "year_from": min(to_int(g["year_from"]) for g in generations),
                    "year_to": max(to_int(g["year_to"]) or REFERENCE_YEAR for g in generations),
                }
            )
        return sorted(missing, key=lambda row: (row["brand"], row["model"]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="only print the counts")
    args = ap.parse_args()

    mapper = Mapper()
    mapper.map_models()
    mapper.map_generations()
    mapper.map_engines()
    missing = mapper.missing_models()
    summary = {
        "counts": mapper.counts,
        "unmatched_counts": {table: len(names) for table, names in mapper.unmatched.items()},
        "missing_models_since_2004": len(missing),
    }
    print(json.dumps(summary, ensure_ascii=False))
    if args.dry_run:
        return
    write_csv(CATALOG / "models.csv", list(mapper.models.values()))
    write_csv(CATALOG / "generations.csv", list(mapper.generations.values()))
    write_csv(CATALOG / "engines.csv", mapper.engines)
    write_csv(RIA / "ria_missing_models.csv", missing)
    (RIA / "mapping_report.json").write_text(json.dumps({**summary, "unmatched": mapper.unmatched}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
