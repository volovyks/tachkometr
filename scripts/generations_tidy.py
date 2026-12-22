#!/usr/bin/env python3
"""Tidies up the generations in the catalog (run by ria_regen.py, can also be run on its own).

  python3 scripts/generations_tidy.py --prune   # before ria_add_missing: unlink RIA generations that belong elsewhere
  python3 scripts/generations_tidy.py           # after ria_add_missing: names, facelift merges, manual fixes

1. Names: "N-го покоління (code)"; Roman numerals and "II покоління/XV30" are brought to this format.
   If most generations of a model are named by code only (E90, W205, XV40), the rest are named by code only too.
2. A facelift (", рестайлінг", "(FL)", "(2nd FL)", "LCI") is not a separate generation: it is merged into the main one
   (years, RIA ids). Engines move to the merged generation; identical RIA engines are merged into one.
3. A RIA generation that started earlier than ours and overlaps it by less than half
   (E46 in E90, C207 in W213) is unlinked (--prune): ria_add_missing puts it into a generation of its own.
4. Manual model fixes: Outlander Sport is a separate model; Outlander XL is the 2nd-generation Outlander;
   Ypsilon Elettrica does not share RIA generations with Ypsilon.
"""

import re
import sys
from collections import defaultdict
from typing import NamedTuple

import site_defaults
from catalog import CATALOG, LOW_DATA, RIA, RIA_SOURCE, ROMAN, join_ids, read_csv, read_index, split_ids, to_int, write_csv

REFERENCE_YEAR = site_defaults.reference_year()
FACELIFT = re.compile(r"\s*(,\s*рестайлінг|\((?:\d+(?:st|nd|rd|th)\s+)?FL\)|\bLCI\b|\bрестайлінг\b)", re.I)
NUMBERED = re.compile(r"^(?P<prefix>.*?)\s*(?P<number>[IVX]+|\d+)(?:-го)?\s+покоління\s*(?P<rest>.*)$")
OUTLANDER, OUTLANDER_SPORT, YPSILON_ELETTRICA = "mitsubishi-outlander", "mitsubishi-outlander-sport", "lancia-ypsilon-elettrica"
TABLES = ("models", "generations", "engines", "ownership", "years")


class Name(NamedTuple):
    prefix: str
    number: int  # 0 when the name has none
    code: str
    is_facelift: bool

    @classmethod
    def parse(cls, label):
        label = label.replace("поколiння", "покоління").replace("І", "I")  # Cyrillic І -> Latin I
        is_facelift = bool(FACELIFT.search(label))
        label = FACELIFT.sub("", label).strip(" ,/")
        match = NUMBERED.match(label)
        if not match:
            return cls("", 0, label.strip(" ,/()"), is_facelift)
        number = match["number"]
        code = re.sub(r"^[/(]\s*|\s*\)$", "", match["rest"].strip(" ,")).strip(" ,/()")
        return cls(match["prefix"].strip(), int(number) if number.isdigit() else ROMAN.get(number, 0), code, is_facelift)

    def label(self, code_only):
        if self.number and not (code_only and self.code):
            text = f"{self.number}-го покоління" + (f" ({self.code})" if self.code else "")
        else:
            text = self.code
        return " ".join(x for x in (self.prefix, text) if x)


def made_years(generation):
    """(first year, last year)"""
    return to_int(generation["year_from"]), to_int(generation["year_to"]) or REFERENCE_YEAR


def are_adjacent(a, b):
    (a_first, a_last), (b_first, b_last) = made_years(a), made_years(b)
    return a_first <= b_last + 1 and b_first <= a_last + 1


# ---- --prune ----


def belongs_elsewhere(ria_generation, first, last):
    ria_first, ria_last = made_years(ria_generation)
    shared = min(last, ria_last) - max(first, ria_first) + 1
    return ria_first < first and shared / (ria_last - ria_first + 1) < 0.5


def prune():
    generations = read_csv(CATALOG / "generations.csv")
    ria_generations = read_index(RIA / "ria_generations.csv", "ria_generation_id")
    unlinked = 0
    for generation in generations:
        first, last = made_years(generation)
        if last - first < 3:
            continue  # our narrow (up to three years) generations are not judged
        ids = split_ids(generation["ria_generation_ids"])
        keep = [x for x in ids if x not in ria_generations or not belongs_elsewhere(ria_generations[x], first, last)]
        unlinked += len(ids) - len(keep)
        generation["ria_generation_ids"] = ";".join(keep)
    # all RIA generations of the model belong to the plain Ypsilon
    models = read_csv(CATALOG / "models.csv")
    for row, field in [(m, "ria_model_id") for m in models] + [(g, "ria_generation_ids") for g in generations]:
        if row["model_key"] == YPSILON_ELETTRICA:
            row[field] = ""
    write_csv(CATALOG / "models.csv", models)
    write_csv(CATALOG / "generations.csv", generations)
    print(f"unlinked foreign RIA generations: {unlinked}")


# ---- names and merges ----


def fix_outlander(models, generations):
    if not any(model["model_key"] == OUTLANDER_SPORT for model in models):
        row = dict.fromkeys(models[0], "")
        models.append(row | {"model_key": OUTLANDER_SPORT, "brand": "Mitsubishi", "model": "Outlander Sport", "ria_model_id": "60035"})
    for generation in generations:
        if generation["model_key"] == OUTLANDER and generation["generation"].startswith("Sport"):
            generation["model_key"] = OUTLANDER_SPORT
            generation["generation"] = generation["generation"].removeprefix("Sport").strip()
        if generation["model_key"] == OUTLANDER and generation["generation"].startswith("XL"):
            generation["generation"] = "2-го покоління"
        if generation["generation_id"] == "mitsubishi-outlander-i-pokolenie":
            generation["year_to"] = "2006"


def ypsilon_copies(generations, engines, years):
    """Ypsilon Elettrica generations before 2024 are copies of Ypsilon with no cars of their own."""
    on_site = {year["engine_id"] for year in years}
    with_cars = {e["generation_id"] for e in engines if e["engine_id"] in on_site and e["source"] != RIA_SOURCE}
    return {
        g["generation_id"] for g in generations if g["model_key"] == YPSILON_ELETTRICA and to_int(g["year_from"]) < 2024 and g["generation_id"] not in with_cars
    }


class GenerationMerger:
    """Merges the generations of one model that are the same one: the same code (RIA and we sometimes count generations
    differently: Ypsilon "IV покоління/846" = our "3-го покоління (846)"), or a facelift and its main generation (the same number).
    Only generations adjacent in years."""

    def __init__(self, generations_by_hand):
        self.by_hand = generations_by_hand
        self.merged_into = {}  # generation_id -> generation_id

    def merge_model(self, generations):
        names = {g["generation_id"]: Name.parse(g["generation"]) for g in generations}
        code_only = sum(not name.number and bool(name.code) for name in names.values()) * 2 > len(generations)
        for part in ("code", "number"):
            groups = defaultdict(list)
            for generation in generations:
                name = names[generation["generation_id"]]
                if generation["generation_id"] not in self.merged_into and getattr(name, part):
                    groups[name.prefix, getattr(name, part)].append(generation)
            for same in groups.values():
                self.merge_group(same, names)
        for generation in generations:
            generation["generation"] = names[generation["generation_id"]].label(code_only)

    def merge_group(self, same, names):
        def rank(generation):
            """The base is our generation (with engines entered by hand), then the main one and not a facelift, then the earlier one."""
            gid = generation["generation_id"]
            return gid not in self.by_hand, names[gid].is_facelift, LOW_DATA in generation["tags"], to_int(generation["year_from"])

        def fits(base, generation):
            codes = {names[g["generation_id"]].code for g in (base, generation)} - {""}
            return are_adjacent(base, generation) and len(codes) < 2  # different codes (843 and 846) are different generations

        bases = []
        for generation in sorted(same, key=rank):
            base = next((b for b in bases if fits(b, generation)), None)
            if base:
                self.absorb(base, generation, names)
            else:
                bases.append(generation)

    def absorb(self, base, generation, names):
        base_id, gid = base["generation_id"], generation["generation_id"]
        self.merged_into[gid] = base_id
        base["year_from"] = str(min(to_int(base["year_from"]) or 9999, to_int(generation["year_from"]) or 9999))
        ends = [base["year_to"], generation["year_to"]]
        base["year_to"] = "" if "" in ends else str(max(map(to_int, ends)))
        ids = split_ids(base["ria_generation_ids"]) + split_ids(generation["ria_generation_ids"])
        base["ria_generation_ids"] = ";".join(dict.fromkeys(ids))
        if LOW_DATA not in generation["tags"]:
            base["tags"] = ";".join(tag for tag in split_ids(base["tags"]) if tag != LOW_DATA)
        if not names[base_id].code:
            names[base_id] = names[base_id]._replace(code=names[gid].code)

    def final_id(self, gid):
        while gid in self.merged_into:
            gid = self.merged_into[gid]
        return gid


def merge_ria_engines(engines):
    """Identical RIA engines in one generation become one. Returns the ids of the engines that are gone."""
    seen, gone = {}, set()
    for engine in engines:
        if engine["source"] != RIA_SOURCE:
            continue
        first = seen.setdefault((engine["generation_id"], engine["fuel"], engine["modification"].lower()), engine)
        if first is not engine:
            first["ria_modification_ids"] = join_ids(split_ids(first["ria_modification_ids"]) + split_ids(engine["ria_modification_ids"]))
            gone.add(engine["engine_id"])
    return gone


def tidy():
    tables = {name: read_csv(CATALOG / f"{name}.csv") for name in TABLES}

    def drop(name, field, values):
        tables[name] = [row for row in tables[name] if row[field] not in values]

    fix_outlander(tables["models"], tables["generations"])
    copies = ypsilon_copies(tables["generations"], tables["engines"], tables["years"])
    drop("generations", "generation_id", copies)
    drop("engines", "generation_id", copies)

    by_model = defaultdict(list)
    for generation in tables["generations"]:
        by_model[generation["model_key"]].append(generation)
    merger = GenerationMerger({engine["generation_id"] for engine in tables["engines"] if engine["source"] != RIA_SOURCE})
    for generations in by_model.values():
        merger.merge_model(generations)
    drop("generations", "generation_id", merger.merged_into)
    for engine in tables["engines"]:
        engine["generation_id"] = merger.final_id(engine["generation_id"])

    gone = merge_ria_engines(tables["engines"])
    for name in ("engines", "ownership", "years"):
        drop(name, "engine_id", gone)
    for name, rows in tables.items():
        write_csv(CATALOG / f"{name}.csv", rows)
    print(f"generations merged: {len(merger.merged_into)}, Ypsilon Elettrica copies removed: {len(copies)}, RIA engines merged: {len(gone)}")


if __name__ == "__main__":
    prune() if "--prune" in sys.argv else tidy()
