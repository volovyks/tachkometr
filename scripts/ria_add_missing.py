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
import re
from collections import Counter, defaultdict

import site_defaults
from catalog import CATALOG, ENGINE_LITRES, LOOKALIKE, LOW_DATA, RIA, RIA_FUEL, RIA_SOURCE, SINCE
from catalog import generation_number, join_ids, read_csv, sort_gearboxes, split_ids, to_int, write_csv

REFERENCE_YEAR = site_defaults.reference_year()
FUEL_NAMES = {"petrol": "бензин", "diesel": "дизель", "ev": "електро", "phev": "плагін-гібрид", "hybrid": "гібрид"}
# RIA sub-model suffixes that are versions of our model, not separate models
VARIANT_SUFFIXES = set(
    """
    gti gtd gte gts r rs st gt sport sports hybrid phev electric ev recharge
    alltrack allroad scout cross countryman plus l xl lwb long maxi
    variant kombi combi wagon estate touring sportback avant sw sportswagon tourer grandtour break clubman sportsvan van
    coupe cabrio cabriolet sedan hatchback liftback limousine
    """.split()
)
# the second word of an engine code: "45 TFSI", "320 d"
CODE_WORDS = {"tfsi", "tdi", "tsi", "tfsie", "cdi", "d", "e", "e-tron", "crdi", "hdi", "dci", "tce", "gdi", "t-gdi"}
LATIN = dict(
    pair.split(":")
    for pair in """
    а:a б:b в:v г:h ґ:g д:d е:e є:ie ж:zh з:z и:y і:i ї:i й:i к:k л:l м:m н:n о:o п:p р:r с:s т:t у:u ф:f х:kh ц:ts ч:ch ш:sh щ:shch
    ь: ю:iu я:ia э:e ы:y ё:e
    """.split()
)


def slug(text):
    latin = "".join(LATIN.get(ch, ch) for ch in text.lower())
    return re.sub(r"[^a-z0-9.]+", "-", latin).strip("-").replace(".", "")


def unique_id(base, used):
    """base, base-2, base-3 …"""
    name, n = base, 2
    while name in used:
        name, n = f"{base}-{n}", n + 1
    used.add(name)
    return name


def joined(*words):
    return " ".join(word for word in words if word)


def last_year(generation):
    return to_int(generation["year_to"]) or REFERENCE_YEAR


# ---- reading AUTO.RIA names ----


def engine_code(name):
    """Engine code from a name without displacement: '320d AT (190 к.с.)' -> '320d', '45 TFSI quattro' -> '45 TFSI'."""
    words = re.sub(r"\(.*", "", name.translate(LOOKALIKE)).split()
    code = joined(*words[: 2 if len(words) > 1 and words[1].lower() in CODE_WORDS else 1])
    return code if re.search(r"\d", code) else ""


def fuel_of(modification, prefix):
    fuel = RIA_FUEL.get(modification["fuel_guess"]) or ("petrol" if to_int(modification["power_hp"]) else "")
    if fuel == "hybrid" and re.search(r"PHEV|Plug-?in", prefix, re.I):  # RIA sub-model "RAV4 PHEV"
        return "phev"
    return fuel


def split_variant(name, our_models):
    """'Golf GTI' -> (our model Golf, 'GTI') if the rest of the name is a known version suffix, otherwise (None, '')."""
    best, suffix = None, ""
    for model in our_models:
        base = model["model"]
        if not name.lower().startswith(base.lower() + " "):
            continue
        rest = name[len(base) :].strip()
        words = rest.lower().replace("-", " ").split()
        if len(words) <= 2 and set(words) <= VARIANT_SUFFIXES and (not best or len(base) > len(best["model"])):
            best, suffix = model, rest
    return best, suffix


# ---- engines ----


def is_same_engine(engine, fuel, version):
    """An engine entered by hand with this fuel and displacement ("2.0") or engine code ("320d")."""
    if engine["fuel"] != fuel or engine["source"] == RIA_SOURCE or not version:
        return False
    cc = to_int(engine["engine_cc"])
    return (cc and f"{cc / 1000:.1f}" == version) or (engine["modification"].split() or [""])[0] == version.split()[0]


def power_text(powers):
    if not powers:
        return ""
    low, high = min(powers), max(powers)
    return f"{low}–{high} к.с." if low != high else f"{low} к.с."


def displacement_cc(version, fuel):
    if fuel == "ev" or not re.fullmatch(r"\d\.\d", version) or not ENGINE_LITRES[0] <= float(version) <= ENGINE_LITRES[1]:
        return ""
    return str(round(float(version) * 1000))


def describe_engine(label, fuel, version, modifications):
    """engines.csv fields from the AUTO.RIA modifications of one engine."""
    powers = [to_int(m["power_hp"]) for m in modifications if to_int(m["power_hp"])]
    gearboxes = ["none"] if fuel == "ev" else [m["gearbox"] for m in modifications if m["gearbox"]]
    awd = sum(m["drive"] == "AWD" for m in modifications)
    drives = ["AWD"] if awd == len(modifications) else ["2WD", "AWD"] if awd else ["2WD"]
    return {
        "modification": label,
        "fuel": fuel,
        "engine": joined(label, power_text(powers)),
        "engine_cc": displacement_cc(version, fuel),
        "hp": str(Counter(powers).most_common(1)[0][0]) if powers else "",
        "gearbox": Counter(gearboxes).most_common(1)[0][0] if gearboxes else "",
        "drive": "AWD" if drives == ["AWD"] else "",
        "gearboxes": ";".join(sort_gearboxes(gearboxes)),
        "drives": ";".join(drives),
        "ria_modification_ids": join_ids(m["ria_modification_id"] for m in modifications),
        "source": RIA_SOURCE,
    }


class Filler:
    def __init__(self):
        self.models = read_csv(CATALOG / "models.csv")
        self.generations = read_csv(CATALOG / "generations.csv")
        self.engines = read_csv(CATALOG / "engines.csv")
        self.model_keys = {m["model_key"] for m in self.models}
        self.generation_ids = {g["generation_id"] for g in self.generations}
        self.engine_ids = {e["engine_id"] for e in self.engines}
        self.model_by_ria = {m["ria_model_id"]: m for m in self.models if m["ria_model_id"]}
        self.known_models = {g["model_key"] for g in self.generations if LOW_DATA not in g["tags"]}
        self.generations_of_model, self.engines_of_generation = defaultdict(list), defaultdict(list)
        for generation in self.generations:
            self.generations_of_model[generation["model_key"]].append(generation)
        for engine in self.engines:
            self.engines_of_generation[engine["generation_id"]].append(engine)
        self.linked_generations = {x for g in self.generations for x in split_ids(g["ria_generation_ids"])}
        self.linked_modifications = {x for e in self.engines for x in split_ids(e["ria_modification_ids"])}

        self.brands = {b["ria_brand_id"]: b["brand"] for b in read_csv(CATALOG / "brands.csv") if b["ria_brand_id"]}
        self.ria_models = read_csv(RIA / "ria_models.csv")
        self.ria_generations_of_model, self.modifications_of_generation = defaultdict(list), defaultdict(list)
        for generation in read_csv(RIA / "ria_generations.csv"):
            self.ria_generations_of_model[generation["ria_model_id"]].append(generation)
        for modification in read_csv(RIA / "ria_modifications.csv"):
            self.modifications_of_generation[modification["ria_generation_id"]].append(modification)

        self.found = defaultdict(list)  # (our generation, name prefix) -> RIA modifications, before they are grouped into engines
        self.added = Counter()

    # -- models and generations --

    def add_model(self, brand, ria_model):
        name = ria_model["model"].strip()
        key = unique_id(slug(f"{brand}-{ria_model['model']}"), self.model_keys)
        model = dict.fromkeys(self.models[0], "") | {"model_key": key, "brand": brand, "model": name, "ria_model_id": ria_model["ria_model_id"]}
        self.models.append(model)
        self.model_by_ria[ria_model["ria_model_id"]] = model
        self.added["models"] += 1
        return model

    def add_generation(self, model, ria_generation, prefix=""):
        """The "мало даних" tag is only for models we did not have; a new generation of our model gets no tag."""
        name = ria_generation["name"]
        generation = dict.fromkeys(self.generations[0], "") | {
            "generation_id": unique_id(slug(f"{model['model_key']}-{prefix}-{ria_generation['slug'] or name}"), self.generation_ids),
            "model_key": model["model_key"],
            "generation": joined(prefix, name.replace(" (FL)", ", рестайлінг").replace("(FL)", "рестайлінг").strip()),
            "year_from": ria_generation["year_from"],
            "year_to": ria_generation["year_to"] if to_int(ria_generation["year_to"]) else "",
            "tags": "" if model["model_key"] in self.known_models else LOW_DATA,
            "ria_generation_ids": ria_generation["ria_generation_id"],
        }
        self.generations.append(generation)
        self.generations_of_model[model["model_key"]].append(generation)
        self.added["generations"] += 1
        return generation

    def covering_generation(self, model, ria_generation):
        """Our generation with the same number, otherwise the one that shares most of the RIA generation's years."""
        first, last = to_int(ria_generation["year_from"]), last_year(ria_generation)
        number = generation_number(ria_generation["name"])
        best, most = None, 0
        for generation in self.generations_of_model[model["model_key"]]:
            ours = generation_number(generation["generation"])
            if number and ours:
                if number == ours:
                    return generation
                continue
            shared = min(last_year(generation), last) - max(to_int(generation["year_from"]), first) + 1
            if shared > most and shared >= 0.6 * (last - first + 1):
                best, most = generation, shared
        return best

    def add_missing_generations(self):
        """RIA sub-models and models we do not have."""
        our_models = list(self.model_by_ria.values())
        for ria_model in sorted(self.ria_models, key=lambda m: (self.brands.get(m["ria_brand_id"], ""), m["model"])):
            brand = self.brands.get(ria_model["ria_brand_id"])
            generations = [
                g
                for g in self.ria_generations_of_model[ria_model["ria_model_id"]]
                if last_year(g) >= SINCE and g["ria_generation_id"] not in self.linked_generations
            ]
            if not brand or not generations:
                continue
            model, suffix = self.model_by_ria.get(ria_model["ria_model_id"]), ""
            if not model:
                model, suffix = split_variant(ria_model["model"], [m for m in our_models if m["brand"] == brand])
            model = model or self.add_model(brand, ria_model)
            for ria_generation in sorted(generations, key=lambda g: (to_int(g["year_from"]), g["name"])):
                ours = self.covering_generation(model, ria_generation) if suffix else None
                self.collect(ours or self.add_generation(model, ria_generation, suffix), ria_generation["ria_generation_id"], suffix)

    # -- engines --

    def collect(self, generation, ria_generation_id, prefix=""):
        self.found[generation["generation_id"], prefix] += self.modifications_of_generation[ria_generation_id]

    def collect_known_generations(self):
        for generation in self.generations:
            for ria_generation_id in split_ids(generation["ria_generation_ids"]):
                self.collect(generation, ria_generation_id)

    def add_engines(self):
        for (generation_id, prefix), modifications in self.found.items():
            groups, versions = defaultdict(list), {}
            for modification in modifications:
                if modification["ria_modification_id"] in self.linked_modifications:
                    continue
                version = modification["engine_l"] or engine_code(modification["name_raw"])
                key = fuel_of(modification, prefix), version.lower()  # "330Xi" and "330xi" are one engine
                groups[key].append(modification)
                versions.setdefault(key, version)
            for key, same in sorted(groups.items()):
                self.add_engine(generation_id, prefix, key[0], versions[key], same)
                self.linked_modifications.update(m["ria_modification_id"] for m in same)

    def add_engine(self, generation_id, prefix, fuel, version, modifications):
        siblings = self.engines_of_generation[generation_id]
        ours = None if prefix else next((e for e in siblings if is_same_engine(e, fuel, version)), None)
        if ours:
            ids = [m["ria_modification_id"] for m in modifications]
            ours["ria_modification_ids"] = join_ids(split_ids(ours["ria_modification_ids"]) + ids)
            self.added["linked_to_ours"] += 1
            return
        label = joined(prefix, version, FUEL_NAMES.get(fuel))
        engine = dict.fromkeys(self.engines[0], "") | describe_engine(label, fuel, version, modifications)
        engine["engine_id"] = unique_id(f"{generation_id}--{slug(label) or 'motor'}", self.engine_ids)
        engine["generation_id"] = generation_id
        self.engines.append(engine)
        siblings.append(engine)
        self.added["engines"] += 1

    def save(self):
        write_csv(CATALOG / "models.csv", self.models)
        write_csv(CATALOG / "generations.csv", self.generations)
        write_csv(CATALOG / "engines.csv", self.engines)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    filler = Filler()
    filler.collect_known_generations()
    filler.add_missing_generations()
    filler.add_engines()
    print(dict(filler.added))
    if not args.dry_run:
        filler.save()


if __name__ == "__main__":
    main()
