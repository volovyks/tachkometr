#!/usr/bin/env python3
"""Переводить перелік Мінекономіки для податку на розкіш у формат довідника.

  python3 scripts/lux_tax_import.py перелік.csv 2027    # → data/catalog/lux_tax_2027.csv

Вхід — таблиця з xlsx Мінекономіки, збережена як CSV з колонками brand, model, max_age, volume, fuel
(значення як у переліку: «Бензин», «PHEV гібрид», «М'ягкий гібрид», об'єм «2.0» або «5203*»).
Вихід — колонки з data/schema.json: наші коди пального (petrol, diesel, hybrid, mhev, phev, ev) і engine_cc у см³,
а поруч fuel_raw і volume_raw як у переліку, щоб можна було звірити.
"""

import csv, io, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FIELDS = ["brand", "model", "max_age", "fuel", "engine_cc", "fuel_raw", "volume_raw"]
# порядок важливий: «PHEV гібрид» — це phev, а не hybrid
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
    """«5203*» — см³; «2.0», «4», «2,5» — літри."""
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
