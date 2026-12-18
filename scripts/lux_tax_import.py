#!/usr/bin/env python3
"""Converts the Ministry of Economy luxury tax list into the catalog format.

  python3 scripts/lux_tax_import.py list.csv 2027    # -> data/catalog/lux_tax_2027.csv

Input: the table from the Ministry's xlsx saved as CSV with columns brand, model, max_age, volume, fuel
(values as in the list: "Бензин", "PHEV гібрид", "М'ягкий гібрид", displacement "2.0" or "5203*").
Output: the columns from data/schema.json: our fuel codes (petrol, diesel, hybrid, mhev, phev, ev) and engine_cc in cc,
plus fuel_raw and volume_raw as in the list, so they can be checked.
"""

import csv, io, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIELDS = ["brand", "model", "max_age", "fuel", "engine_cc", "fuel_raw", "volume_raw"]
# order matters: "PHEV гібрид" is phev, not hybrid
FUEL = [
    ("phev", ("phev", "плагін")),
    ("mhev", ("mhev", "м'ягкий", "м’ягкий", "м'який", "м’який")),
    ("hybrid", ("гібрид", "hev")),
    ("petrol", ("бензин",)),
    ("diesel", ("дизель",)),
    ("ev", ("електро",)),
]


def fuel_code(t):
    t = t.lower()
    for code, keys in FUEL:
        if any(k in t for k in keys):
            return code
    return ""


def engine_cc(v):
    """'5203*' is cc; '2.0', '4', '2,5' are litres."""
    v = v.strip()
    if not v:
        return ""
    if v.endswith("*"):
        return str(int(float(v[:-1])))
    return str(int(round(float(v.replace(",", ".")) * 1000)))


def convert(rows):
    out, unknown = [], set()
    for r in rows:
        f = fuel_code(r["fuel"])
        if not f:
            unknown.add(r["fuel"])
        out.append(
            {
                "brand": r["brand"].strip(),
                "model": re.sub(r"\s+", " ", r["model"]).strip(),
                "max_age": r["max_age"].strip(),
                "fuel": f,
                "engine_cc": engine_cc(r["volume"]),
                "fuel_raw": r["fuel"],
                "volume_raw": r["volume"],
            }
        )
    if unknown:
        sys.exit(f"Невідоме пальне в переліку: {sorted(unknown)} — додайте до FUEL у scripts/lux_tax_import.py")
    return out


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    src, year = Path(sys.argv[1]), int(sys.argv[2])
    rows = convert(list(csv.DictReader(open(src, encoding="utf-8-sig"))))
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=FIELDS, lineterminator="\n")
    w.writeheader()
    w.writerows(rows)
    dst = ROOT / "data" / "catalog" / f"lux_tax_{year}.csv"
    dst.write_text(buf.getvalue(), encoding="utf-8")
    print(f"{dst.relative_to(ROOT)}: {len(rows)} рядків")


if __name__ == "__main__":
    main()
