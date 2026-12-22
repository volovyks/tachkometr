#!/usr/bin/env python3
"""Converts the Ministry of Economy luxury tax list into the catalog format.

  python3 scripts/lux_tax_import.py list.csv 2027    # -> data/catalog/lux_tax_2027.csv

Input: the table from the Ministry's xlsx saved as CSV with columns brand, model, max_age, volume, fuel
(values as in the list: "Бензин", "PHEV гібрид", "М'ягкий гібрид", displacement "2.0" or "5203*").
Output: the columns from data/schema.json: our fuel codes (petrol, diesel, hybrid, mhev, phev, ev) and engine_cc in cc,
plus fuel_raw and volume_raw as in the list, so they can be checked.
"""

import csv
import re
import sys

from catalog import CATALOG, ROOT, write_csv

# words in the list -> our code; order matters: "PHEV гібрид" is phev, not hybrid
FUEL_WORDS = [
    ("phev", ("phev", "плагін")),
    ("mhev", ("mhev", "м'ягкий", "м’ягкий", "м'який", "м’який")),
    ("hybrid", ("гібрид", "hev")),
    ("petrol", ("бензин",)),
    ("diesel", ("дизель",)),
    ("ev", ("електро",)),
]


def fuel_code(name):
    for code, words in FUEL_WORDS:
        if any(word in name.lower() for word in words):
            return code
    sys.exit(f"Unknown fuel in the list: {name!r}; add it to FUEL_WORDS in scripts/lux_tax_import.py")


def engine_cc(volume):
    """'5203*' is cc; '2.0', '4', '2,5' are litres."""
    volume = volume.strip().replace(",", ".")
    if volume.endswith("*"):
        return round(float(volume[:-1]))
    return round(float(volume) * 1000) if volume else ""


def convert(row):
    return {
        "brand": row["brand"].strip(),
        "model": re.sub(r"\s+", " ", row["model"]).strip(),
        "max_age": row["max_age"].strip(),
        "fuel": fuel_code(row["fuel"]),
        "engine_cc": engine_cc(row["volume"]),
        "fuel_raw": row["fuel"],
        "volume_raw": row["volume"],
    }


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    source, year = sys.argv[1], int(sys.argv[2])
    with open(source, encoding="utf-8-sig", newline="") as f:
        rows = [convert(row) for row in csv.DictReader(f)]
    target = CATALOG / f"lux_tax_{year}.csv"
    write_csv(target, rows)
    print(f"{target.relative_to(ROOT)}: {len(rows)} rows")


if __name__ == "__main__":
    main()
