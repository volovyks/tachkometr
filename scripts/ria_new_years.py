#!/usr/bin/env python3
"""Adds model years (years.csv rows) for engines added from AUTO.RIA (engines.csv source=ria) from the prices already collected.

Price sources, only years with at least 5 listings, best first:
1. "ria-fuel": the model's median price for that year and fuel, from the cache of ria_prices.py. Every engine of that fuel gets it
   (AUTO.RIA does not filter by displacement). Only this one counts as checked (price_checked); the site shows the others with "≈".
2. "ria-other-fuel": the price of another fuel, times the typical ratio between the two fuels.
3. "ria-model-year": the model's price for that year without fuel, from the cache or new_models_prices.csv.
   Only one engine gets it: of the most common fuel, with the most modifications.
Empty engine specs are estimated from our engines of the same model, otherwise of the same fuel.
Then tidy() removes repeated rows and evens out prices.

Idempotent: existing rows are left alone. Run: python3 scripts/ria_new_years.py [--dry-run]
"""

import argparse
import datetime
import json
import os
import re
import statistics
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pricing
import site_defaults
from catalog import CATALOG, MIN_LISTINGS, PRICE_CHECK, RIA, RIA_CACHE, RIA_FUEL_ID, RIA_SOURCE, SINCE, read_csv, read_index, split_ids, to_float, to_int
from catalog import write_csv

REFERENCE_YEAR = site_defaults.reference_year()
CLASS_FIELDS = ("body", "size", "seats", "length_m", "clearance_mm")  # the same for every engine of a generation
TYPICAL_USE = {"petrol": 8.5, "diesel": 6.5, "hybrid": 5.5, "phev": 6.5, "ev": 18.0}
FUEL_ONLY = re.compile(r"(бензин|дизель|гібрид|електро|плагін-гібрид)")  # a modification that names no engine
CACHE_READERS = 16  # files read at once
DIP_TOLERANCE = 0.07  # a newer year may be this much cheaper before the two are averaged


def is_ria(engine):
    return engine["source"] == RIA_SOURCE


def text(x, digits=1):
    return f"{x:.{digits}f}".rstrip("0").rstrip(".") if digits else str(round(x))


def most_common(values):
    return Counter(values).most_common(1)[0][0]


def copy_class_fields(engine, siblings):
    """Body and size of a new engine: the most common among its siblings."""
    for field in CLASS_FIELDS:
        values = [e[field] for e in siblings if e[field]]
        if values and not engine[field]:
            engine[field] = most_common(values)


class Catalog:
    """The catalog tables this script reads and changes."""

    def __init__(self):
        self.models = read_index(CATALOG / "models.csv", "model_key")
        self.generations = read_index(CATALOG / "generations.csv", "generation_id")
        self.engines = read_index(CATALOG / "engines.csv", "engine_id")
        self.ownership = read_csv(CATALOG / "ownership.csv")
        self.years = read_csv(CATALOG / "years.csv")

    def engine(self, year):
        return self.engines[year["engine_id"]]

    def model_key(self, engine):
        return self.generations[engine["generation_id"]]["model_key"]

    def years_by_engine(self):
        groups = defaultdict(list)
        for year in self.years:
            groups[year["engine_id"]].append(year)
        for same in groups.values():
            same.sort(key=lambda year: int(year["year"]))
        return groups

    def save(self):
        write_csv(CATALOG / "engines.csv", list(self.engines.values()))
        write_csv(CATALOG / "ownership.csv", self.ownership)
        write_csv(CATALOG / "years.csv", self.years)


# ---- AUTO.RIA prices ----


def price_index():
    """{cache file: {total, p50}}. ria_prices.py passes one ready (RIA_PRICE_INDEX), so that 11k small files are not read twice."""
    ready = os.environ.get("RIA_PRICE_INDEX")
    return json.loads(Path(ready).read_text()) if ready else read_cache([f.name for f in RIA_CACHE.glob("average_price*")])


def read_cache(names):
    """{cache file: {total, p50}} without the files that cannot be read; in parallel: the network drive is slow on small files."""

    def read(name):
        try:
            return name, median_of(json.loads((RIA_CACHE / name).read_text()))
        except (OSError, ValueError, AttributeError):
            return name, None

    with ThreadPoolExecutor(CACHE_READERS) as pool:
        return {name: price for name, price in pool.map(read, names) if price}


def median_of(answer):
    """The two numbers we use from an average_price answer."""
    return {"total": answer.get("total"), "p50": (answer.get("percentiles") or {}).get("50.0")}


def listing_prices():
    """({(RIA model, year, fuel id): $}, {(RIA model, year): $})"""
    by_fuel, by_year = {}, {}
    for name, price in price_index().items():
        match = re.match(r"average_price_mark\d+_model(\d+)_year(\d+)(?:_fuel(\d+))?\.json$", name)
        if not match:
            continue
        median = to_float(price["p50"])
        if (price["total"] or 0) < MIN_LISTINGS or not median:
            continue
        model, year, fuel = match.groups()
        if fuel:
            by_fuel[model, int(year), int(fuel)] = median
        else:
            by_year[model, int(year)] = median
    collected = PRICE_CHECK / "new_models_prices.csv"
    for row in read_csv(collected) if collected.exists() else []:
        if to_float(row["listings"], 0) >= MIN_LISTINGS and to_float(row["median_usd"]):
            by_year[row["ria_model_id"], int(row["year"])] = to_float(row["median_usd"])
    return by_fuel, by_year


# ---- new rows ----


class Estimates:
    """Specs of an engine that AUTO.RIA does not give, from our engines entered by hand."""

    def __init__(self, catalog):
        self.catalog = catalog
        by_hand = [e for e in catalog.engines.values() if not is_ria(e)]
        self.by_generation, self.by_model, self.values = defaultdict(list), defaultdict(list), defaultdict(list)
        for engine in by_hand:
            self.by_generation[engine["generation_id"]].append(engine)
            self.by_model[catalog.model_key(engine)].append(engine)
            for field in ("fuel_use_per_100km", "depreciation_pct_per_year", "phev_kwh_per_100km", "phev_electric_share_pct"):
                self.add(engine["fuel"], field, engine[field])
        for year in catalog.years:
            engine = catalog.engine(year)
            if not is_ria(engine):
                self.add(engine["fuel"], "repairs_usd", year["repairs_usd"])
        self.typical_use = {fuel: self.median(fuel, "fuel_use_per_100km", use) for fuel, use in TYPICAL_USE.items()}

    def add(self, fuel, field, value):
        if to_float(value):
            self.values[fuel, field].append(to_float(value))

    def median(self, fuel, field, default):
        values = self.values[fuel, field]
        return statistics.median(values) if values else default

    def rated_use(self, engine):
        fuel = engine["fuel"]
        if fuel == "ev":
            battery, official = to_float(engine["battery_kwh"]), to_float(engine["range_official_km"])
            return pricing.rated_ev_use(battery, official, engine["range_standard"], engine["size"], self.typical_use["ev"])
        litres = to_float(engine["engine_cc"], 0) / 1000
        return pricing.rated_use(fuel, litres, to_float(engine["hp"], 0), self.typical_use)

    def fuel_use(self, engine):
        """The formula does not know the model (Camry 2.0 came out at 9.4 l while our 2.5 has 7.5 l), so it is scaled by our engines
        of the same model and fuel. Not for diesel: the site adds its own correction."""
        use = self.rated_use(engine)
        if engine["fuel"] not in ("petrol", "hybrid"):
            return use
        ratios = [
            to_float(ours["fuel_use_per_100km"]) / self.rated_use(ours)
            for ours in self.by_model[self.catalog.model_key(engine)]
            if ours["fuel"] == engine["fuel"] and to_float(ours["fuel_use_per_100km"]) and to_float(ours["engine_cc"])
        ]
        return use * pricing.clamp(statistics.median(ratios), 0.6, 1.3) if ratios else use

    def fill(self, engine):
        fuel = engine["fuel"]
        if not engine["body"]:
            copy_class_fields(engine, self.by_generation[engine["generation_id"]] or self.by_model[self.catalog.model_key(engine)])
        if not engine["fuel_use_per_100km"]:
            engine["fuel_use_per_100km"] = text(self.fuel_use(engine))
        if fuel == "phev":
            engine["phev_kwh_per_100km"] = engine["phev_kwh_per_100km"] or text(self.median(fuel, "phev_kwh_per_100km", 18))
            engine["phev_electric_share_pct"] = engine["phev_electric_share_pct"] or text(self.median(fuel, "phev_electric_share_pct", 50), 0)
        if not engine["depreciation_pct_per_year"]:
            engine["depreciation_pct_per_year"] = text(self.median(fuel, "depreciation_pct_per_year", 8))


class NewYears:
    """Adds the missing model years of AUTO.RIA engines."""

    def __init__(self, catalog):
        self.catalog = catalog
        self.estimates = Estimates(catalog)
        self.ids = {year["id"] for year in catalog.years}
        self.owned = {row["engine_id"] for row in catalog.ownership}
        self.generation_names = Counter((g["model_key"], g["generation"]) for g in catalog.generations.values())
        self.modification_generation = {m["ria_modification_id"]: m["ria_generation_id"] for m in read_csv(RIA / "ria_modifications.csv")}
        self.ria_generations = read_index(RIA / "ria_generations.csv", "ria_generation_id")
        self.added = 0

    def engine_name(self, engine):
        """ "VW Golf 1.4 бензин (5-го покоління)", with years when the model has two generations of that name"""
        generation = self.catalog.generations[engine["generation_id"]]
        model = self.catalog.models[generation["model_key"]]
        name = f"{model['brand']} {model['model']} {engine['modification']}".strip()
        label = generation["generation"]
        if self.generation_names[generation["model_key"], label] > 1:
            label += f", {generation['year_from']}–{generation['year_to'] or 'н.ч.'}"
        return f"{name} ({label})" if generation["generation"] else name

    def made_in(self, engine):
        """(RIA model, model years) from the engine's AUTO.RIA modifications, within our generation."""
        ria_models, years = Counter(), set()
        for modification in split_ids(engine["ria_modification_ids"]):
            made = self.ria_generations.get(self.modification_generation.get(modification))
            if made:
                ria_models[made["ria_model_id"]] += 1
                years.update(range(to_int(made["year_from"]), (to_int(made["year_to"]) or REFERENCE_YEAR) + 1))
        generation = self.catalog.generations[engine["generation_id"]]
        first = max(to_int(generation["year_from"], SINCE), SINCE)
        last = min(to_int(generation["year_to"], REFERENCE_YEAR), REFERENCE_YEAR)
        return (ria_models.most_common(1)[0][0] if ria_models else ""), sorted(year for year in years if first <= year <= last)

    def has(self, engine, year):
        return f"{engine['engine_id']}-{year}" in self.ids

    def add(self, engine, year, price, source):
        if self.has(engine, year):
            return
        self.estimates.fill(engine)
        if engine["engine_id"] not in self.owned:
            row = dict.fromkeys(self.catalog.ownership[0], "")
            row.update(engine_id=engine["engine_id"], price_source=source, costs_estimated="yes")
            self.catalog.ownership.append(row)
            self.owned.add(engine["engine_id"])
        row = dict.fromkeys(self.catalog.years[0], "")
        row.update(
            engine_id=engine["engine_id"],
            id=f"{engine['engine_id']}-{year}",
            name=self.engine_name(engine),
            year=str(year),
            price_usd=str(pricing.round_price(price)),
            price_checked=datetime.date.today().isoformat() if source == "ria-fuel" else "",
            repairs_usd=text(self.estimates.median(engine["fuel"], "repairs_usd", 500), 0),
        )
        self.catalog.years.append(row)
        self.ids.add(row["id"])
        self.added += 1

    def add_all(self, price_by_fuel, price_by_year):
        lines = defaultdict(list)  # (generation, RIA model) -> [(engine, its model years)]
        for engine in self.catalog.engines.values():
            if is_ria(engine) and engine["fuel"]:
                ria_model, years = self.made_in(engine)
                lines[engine["generation_id"], ria_model].append((engine, years))

        # prices by fuel are only for our model's own RIA model, not for sub-models such as Golf GTI
        own = [(ria_model, line) for (generation, ria_model), line in lines.items() if ria_model and ria_model == self.ria_model(generation)]
        for ria_model, line in own:
            for engine, years in line:
                for year in years:
                    price = price_by_fuel.get((ria_model, year, RIA_FUEL_ID.get(engine["fuel"])))
                    if price:
                        self.add(engine, year, price, "ria-fuel")

        fuel_ids = sorted(RIA_FUEL_ID.values())
        ratios = pricing.fuel_price_ratios(price_by_fuel, fuel_ids)
        for ria_model, line in own:
            for engine, years in line:
                fuel = RIA_FUEL_ID.get(engine["fuel"])
                for year in years:
                    other = next((f for f in fuel_ids if (fuel, f) in ratios and (ria_model, year, f) in price_by_fuel), None)
                    if other:
                        self.add(engine, year, price_by_fuel[ria_model, year, other] * ratios[fuel, other], "ria-other-fuel")

        for (_, ria_model), line in lines.items():
            weight = Counter()
            for engine, _ in line:
                weight[engine["fuel"]] += len(split_ids(engine["ria_modification_ids"]))
            top_fuel = weight.most_common(1)[0][0]

            def importance(engine, top_fuel=top_fuel):
                return engine["fuel"] == top_fuel, len(split_ids(engine["ria_modification_ids"])), to_float(engine["hp"], 0)

            for year in sorted({year for _, years in line for year in years}):
                price = price_by_year.get((ria_model, year))
                if price and not any(self.has(engine, year) for engine, _ in line):
                    self.add(max((engine for engine, years in line if year in years), key=importance), year, price, "ria-model-year")

    def ria_model(self, generation_id):
        return self.catalog.models[self.catalog.generations[generation_id]["model_key"]]["ria_model_id"]


# ---- tidying up; each step returns how many rows it changed ----


def keep_years(catalog, keep):
    before = len(catalog.years)
    catalog.years = [year for year in catalog.years if keep(year)]
    return before - len(catalog.years)


def drop_repeats_of_manual(catalog):
    """A RIA row for an engine we already have: the same generation, fuel, displacement and year.
    Not for sub-models: "Alltrack 2.0 дизель" is a separate version, not a repeat of "2.0 TDI"."""

    def key(year):
        engine = catalog.engine(year)
        return engine["generation_id"], engine["fuel"], engine["engine_cc"], year["year"]

    by_hand = {key(year) for year in catalog.years if not is_ria(catalog.engine(year))}

    def is_repeat(year):
        engine = catalog.engine(year)
        return is_ria(engine) and engine["engine_cc"] and re.match(r"\d", engine["modification"]) and key(year) in by_hand

    return keep_years(catalog, lambda year: not is_repeat(year))


def drop_rows_without_engine(catalog):
    """A generic row ("Mercedes GLC бензин") next to specific engines of the same fuel and year."""

    def key(year):
        engine = catalog.engine(year)
        return engine["generation_id"], engine["fuel"], year["year"]

    def is_generic(year):
        return FUEL_ONLY.fullmatch(catalog.engine(year)["modification"])

    specific = {key(year) for year in catalog.years if not is_generic(year)}
    return keep_years(catalog, lambda year: not (is_ria(catalog.engine(year)) and is_generic(year) and key(year) in specific))


def drop_second_generation(catalog):
    """The same engine and year in two generations of a model at the same price: stays where the year is not the first or the last."""
    groups = defaultdict(list)
    for year in catalog.years:
        engine = catalog.engine(year)
        if is_ria(engine):
            groups[catalog.model_key(engine), engine["modification"], engine["fuel"], year["year"], year["price_usd"]].append(year)

    def at_the_edge(year):
        generation = catalog.generations[catalog.engine(year)["generation_id"]]
        return year["year"] in (generation["year_from"], generation["year_to"]), -to_int(generation["year_from"])

    extra = {year["id"] for same in groups.values() for year in sorted(same, key=at_the_edge)[1:]}
    return keep_years(catalog, lambda year: year["id"] not in extra)


def drop_price_of_next_generation(catalog):
    """The last year of a generation priced like the next one, which starts that year (Range Rover Sport L494 2022 = L461 price)."""
    starts = defaultdict(set)
    for generation in catalog.generations.values():
        starts[generation["model_key"]].add((generation["generation_id"], to_int(generation["year_from"])))
    wrong = set()
    for engine_id, years in catalog.years_by_engine().items():
        engine = catalog.engines[engine_id]
        if not is_ria(engine) or len(years) < 2:
            continue
        previous, last = years[-2:]
        generation = catalog.generations[engine["generation_id"]]
        last_year = int(last["year"])
        next_starts = any(other != generation["generation_id"] and start in (last_year, last_year + 1) for other, start in starts[generation["model_key"]])
        jump = to_float(last["price_usd"]) > 1.6 * to_float(previous["price_usd"])
        if last["year"] == generation["year_to"] and last_year - int(previous["year"]) == 1 and jump and next_starts:
            wrong.add(last["id"])
    return keep_years(catalog, lambda year: year["id"] not in wrong)


def cap_by_new_price(catalog):
    """A used car is not dearer than a new one: listings mix versions (G 500 with G 63)."""
    n = 0
    for year in catalog.years:
        new, price = to_float(year["new_price_usd"]), to_float(year["price_usd"])
        if new and price and price > new and int(year["year"]) < REFERENCE_YEAR:
            year["price_usd"], year["price_checked"] = str(pricing.round_price(new)), ""
            n += 1
    return n


def smooth_dips(catalog):
    """Neighbouring years get an average price when the newer one is cheaper. In RIA rows it becomes "≈";
    rows entered by hand stay checked: it is the average of their own listing prices."""
    n = 0
    for engine_id, years in catalog.years_by_engine().items():
        for year, price in zip(years, pricing.smooth_dips([to_float(year["price_usd"]) for year in years], DIP_TOLERANCE)):
            if price is not None and year["price_usd"] != str(price):
                year["price_usd"] = str(price)
                if is_ria(catalog.engines[engine_id]):
                    year["price_checked"] = ""
                n += 1
    return n


def fill_gap_years(catalog):
    """A missing year between two present ones (X5 F15 2015): a price between theirs, with "≈"."""
    rows = []
    for engine_id, years in catalog.years_by_engine().items():
        if not is_ria(catalog.engines[engine_id]):
            continue
        for older, newer in zip(years, years[1:]):
            if int(newer["year"]) - int(older["year"]) == 2:
                year = str(int(older["year"]) + 1)
                price = pricing.price_between(to_float(older["price_usd"]), to_float(newer["price_usd"]))
                rows.append({**older, "id": f"{engine_id}-{year}", "year": year, "price_checked": "", "new_price_usd": "", "price_usd": str(price)})
    catalog.years += rows
    return len(rows)


def fill_acceleration(catalog):
    """0-100 from our engine of the same model and fuel with nearly the same power, better of the same generation."""
    known = defaultdict(list)
    for engine in catalog.engines.values():
        if not is_ria(engine) and engine["accel_0_100_s"] and to_float(engine["hp"]):
            known[catalog.model_key(engine), engine["fuel"]].append(engine)
    n = 0
    for engine in catalog.engines.values():
        hp = to_float(engine["hp"])
        if not is_ria(engine) or engine["accel_0_100_s"] or not hp:
            continue
        similar = [e for e in known[catalog.model_key(engine), engine["fuel"]] if abs(to_float(e["hp"]) - hp) <= hp * 0.05]
        similar = [e for e in similar if e["generation_id"] == engine["generation_id"]] or similar
        if similar:
            engine["accel_0_100_s"] = text(statistics.median(to_float(e["accel_0_100_s"]) for e in similar))
            n += 1
    return n


def fill_body(catalog):
    """Body and size still empty (a new generation from AUTO.RIA): the most common in this model."""
    known = defaultdict(list)
    for engine in catalog.engines.values():
        if engine["body"]:
            known[catalog.model_key(engine)].append(engine)
    empty = [engine for engine in catalog.engines.values() if not engine["body"] and known[catalog.model_key(engine)]]
    for engine in empty:
        copy_class_fields(engine, known[catalog.model_key(engine)])
    return len(empty)


def fill_new_price(catalog):
    """The showroom price from our engine of the same model, year and fuel with nearly the same power."""
    known = defaultdict(list)
    for year in catalog.years:
        engine = catalog.engine(year)
        if not is_ria(engine) and to_float(year["new_price_usd"]) and to_float(engine["hp"]):
            known[catalog.model_key(engine), engine["fuel"]].append((int(year["year"]), to_float(engine["hp"]), to_float(year["new_price_usd"])))
    n = 0
    for year in catalog.years:
        engine = catalog.engine(year)
        hp = to_float(engine["hp"])
        if not is_ria(engine) or year["new_price_usd"] or not hp:
            continue
        same = known[catalog.model_key(engine), engine["fuel"]]
        prices = [price for made, power, price in same if abs(made - int(year["year"])) <= 1 and abs(power - hp) <= hp * 0.1]
        # the new price of an older year can be lower than the used one (BMW G60 2024): then it is not set
        if prices and statistics.median(prices) >= to_float(year["price_usd"]):
            year["new_price_usd"] = str(pricing.round_price(statistics.median(prices)))
            n += 1
    return n


TIDY_STEPS = (
    drop_repeats_of_manual,
    drop_rows_without_engine,
    drop_second_generation,
    drop_price_of_next_generation,
    cap_by_new_price,
    smooth_dips,
    fill_gap_years,
    fill_acceleration,
    fill_body,
    fill_new_price,
)


def tidy(catalog, passes=4):
    """One step can make work for another (Matiz 2006-2007 become neighbours), so the steps repeat until nothing changes."""
    changed = Counter()
    for _ in range(passes):
        done = {step.__name__: step(catalog) for step in TIDY_STEPS}
        changed.update(done)
        if not any(done.values()):
            break
    return {step: n for step, n in changed.items() if n}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    catalog = Catalog()
    price_by_fuel, price_by_year = listing_prices()
    new_years = NewYears(catalog)
    new_years.add_all(price_by_fuel, price_by_year)
    changed = tidy(catalog)
    print(json.dumps({"added": new_years.added, "fuel_prices": len(price_by_fuel), "model_prices": len(price_by_year), "tidied": changed}))
    if not args.dry_run:
        catalog.save()


if __name__ == "__main__":
    main()
