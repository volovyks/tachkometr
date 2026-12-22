#!/usr/bin/env python3
"""Regenerates the engines added from AUTO.RIA (engines.csv source=ria) and their years/ownership rows,
keeping values filled in by hand (body, dimensions, battery, range and so on).

An old value moves to the new engine that shares the most RIA modification ids with it,
into empty fields only. Use this instead of deleting by hand when the grouping of engines changes.
Merging generations and engines can reveal new matches, so it repeats until the catalog stops changing.

Run: python3 scripts/ria_regen.py   (then runs ria_add_missing, ria_new_years and build_cars itself)
"""

import subprocess
import sys
from collections import Counter

from catalog import CATALOG, RIA, RIA_FUEL, RIA_SOURCE, ROOT, read_csv, split_ids, write_csv

# generated again: ids and names, lists from AUTO.RIA, and estimates by class that ria_new_years.py works out.
# Power and displacement are kept: where RIA modifications have none (xDrive335i, M550i), they were added by hand.
GENERATED = {
    "engine_id",
    "generation_id",
    "modification",
    "engine",
    "gearboxes",
    "drives",
    "ria_modification_ids",
    "source",
    "fuel",
    "gearbox",
    "fuel_use_per_100km",
    "phev_kwh_per_100km",
    "phev_electric_share_pct",
}
ENGINES, YEARS, OWNERSHIP = CATALOG / "engines.csv", CATALOG / "years.csv", CATALOG / "ownership.csv"
MAX_PASSES = 5


def run(script, *args):
    subprocess.run([sys.executable, f"scripts/{script}", *args], cwd=ROOT, check=True)


def unlink_other_fuels(engines):
    """Takes RIA modifications of a different fuel off the engines entered by hand: they got there when RIA names
    were parsed with mistakes ("1.9D" as petrol), and now go to the right engine."""
    fuel = {row["ria_modification_id"]: RIA_FUEL.get(row["fuel_guess"]) for row in read_csv(RIA / "ria_modifications.csv")}
    unlinked = 0
    for engine in engines:
        ids = split_ids(engine["ria_modification_ids"])
        keep = [x for x in ids if fuel.get(x) in (None, engine["fuel"]) or engine["fuel"] == "lpg"]
        unlinked += len(ids) - len(keep)
        engine["ria_modification_ids"] = ";".join(keep)
    print(f"RIA ids with a different fuel removed from manual engines: {unlinked}")


def remove_ria_engines():
    """Returns the removed engines."""
    engines = read_csv(ENGINES)
    by_hand = [engine for engine in engines if engine["source"] != RIA_SOURCE]
    removed = {engine["engine_id"]: engine for engine in engines if engine["source"] == RIA_SOURCE}
    unlink_other_fuels(by_hand)
    write_csv(ENGINES, by_hand)
    for table in (YEARS, OWNERSHIP):
        write_csv(table, [row for row in read_csv(table) if row["engine_id"] not in removed])
    return removed


def restore_values(old_engines):
    """Carries the values filled in by hand over to the new engines."""
    old_by_modification = {x: engine for engine in old_engines.values() for x in split_ids(engine["ria_modification_ids"])}
    engines, restored = read_csv(ENGINES), 0
    for engine in engines:
        if engine["source"] != RIA_SOURCE:
            continue
        shared = [old_by_modification[x]["engine_id"] for x in split_ids(engine["ria_modification_ids"]) if x in old_by_modification]
        sources = [old_id for old_id, _ in Counter(shared).most_common()]
        if engine["engine_id"] in old_engines:
            sources.insert(0, engine["engine_id"])
        for old in (old_engines[old_id] for old_id in sources):
            for field, value in old.items():
                if value and not engine[field] and field not in GENERATED:
                    engine[field] = value
                    restored += 1
    write_csv(ENGINES, engines)
    print(f"RIA engines: was {len(old_engines)}, values carried over {restored}")


def regenerate():
    old_engines = remove_ria_engines()
    run("generations_tidy.py", "--prune")
    run("ria_add_missing.py")
    run("generations_tidy.py")
    restore_values(old_engines)
    run("ria_new_years.py")


def main():
    for _ in range(MAX_PASSES):
        before = ENGINES.read_bytes(), YEARS.read_bytes()
        regenerate()
        if (ENGINES.read_bytes(), YEARS.read_bytes()) == before:
            break
    run("build_cars.py")


if __name__ == "__main__":
    main()
