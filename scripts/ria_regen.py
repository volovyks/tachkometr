#!/usr/bin/env python3
"""Regenerates the engines added from AUTO.RIA (engines.csv source=ria) and their years/ownership rows,
keeping values filled in by hand (body, dimensions, battery, range and so on).

An old value moves to the new engine that shares the most RIA modification ids with it,
into empty fields only. Use this instead of deleting by hand when the grouping of engines changes.

Run: python3 scripts/ria_regen.py   (then runs ria_add_missing, ria_new_years and build_cars itself)
"""

import csv
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
SKIP = {
    "engine_id",
    "generation_id",
    "modification",
    "engine",
    "gearboxes",
    "drives",
    "ria_modification_ids",
    "source",
    "fuel",
    "hp",
    "gearbox",
    "engine_cc",
    # estimates by class (not manual data): ria_new_years.py computes them again
    "fuel_use_per_100km",
    "phev_kwh_per_100km",
    "phev_electric_share_pct",
}  # these fields are generated again
FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}


def read(n):
    with open(CAT / n, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(n, rows, fields):
    with open(CAT / n, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def run(*args):
    subprocess.run([sys.executable, *args], cwd=ROOT, check=True)


def main():
    es, os_, ys = read("engines.csv"), read("ownership.csv"), read("years.csv")
    ef, of, yf = list(es[0]), list(os_[0]), list(ys[0])
    # remove RIA modification ids with a different fuel from our (manual) engines: they got there
    # when RIA names were parsed with mistakes ("1.9D" as petrol and so on), and now go to the right engine
    mod_fuel = {m["ria_modification_id"]: FUEL.get(m["fuel_guess"], "") for m in csv.DictReader(open(CAT / "ria" / "ria_modifications.csv", encoding="utf-8"))}
    unlinked = 0
    for e in es:
        if e.get("source") == "ria" or not e["ria_modification_ids"]:
            continue
        ids = [x for x in e["ria_modification_ids"].split(";") if x]
        keep = [x for x in ids if not mod_fuel.get(x) or mod_fuel[x] == e["fuel"] or e["fuel"] == "lpg"]
        unlinked += len(ids) - len(keep)
        e["ria_modification_ids"] = ";".join(keep)
    print(f"RIA ids with a different fuel removed from manual engines: {unlinked}")
    old = [e for e in es if e.get("source") == "ria"]
    ids = {e["engine_id"] for e in old}
    write("engines.csv", [e for e in es if e["engine_id"] not in ids], ef)
    write("ownership.csv", [o for o in os_ if o["engine_id"] not in ids], of)
    write("years.csv", [y for y in ys if y["engine_id"] not in ids], yf)

    run("scripts/generations_tidy.py", "--prune")
    run("scripts/ria_add_missing.py")
    run("scripts/generations_tidy.py")

    by_mod = {}
    for e in old:
        for x in e["ria_modification_ids"].split(";"):
            if x:
                by_mod[x] = e
    es = read("engines.csv")
    restored = 0
    for e in es:
        if e.get("source") != "ria":
            continue
        votes = Counter(by_mod[x]["engine_id"] for x in e["ria_modification_ids"].split(";") if x in by_mod)
        cands = [next(o for o in old if o["engine_id"] == eid) for eid, _ in votes.most_common()]
        if e["engine_id"] in ids:
            cands.insert(0, next(o for o in old if o["engine_id"] == e["engine_id"]))
        for o in cands:
            for k in ef:
                # power and displacement missing from RIA modifications (xDrive335i, M550i) were added by hand: keep them
                if (k not in SKIP or k in ("hp", "engine_cc")) and not e.get(k) and o.get(k):
                    e[k] = o[k]
                    restored += 1
    write("engines.csv", es, list(es[0]))
    print(f"RIA engines: was {len(old)}, values carried over {restored}")

    run("scripts/ria_new_years.py")
    run("scripts/build_cars.py")
    run("scripts/build_cars.py", "--check")


if __name__ == "__main__":
    # merging generations and engines can reveal new matches: repeat until the catalog stops changing
    for _ in range(5):
        before = (CAT / "engines.csv").read_bytes() + (CAT / "years.csv").read_bytes()
        main()
        if (CAT / "engines.csv").read_bytes() + (CAT / "years.csv").read_bytes() == before:
            break
