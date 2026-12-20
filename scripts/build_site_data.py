#!/usr/bin/env python3
"""Packs cars.csv into cars.min.json, the smaller file the site loads first.

cars.csv stays the file people edit; cars.min.json is built from it and must not be edited by hand.

  python3 scripts/build_site_data.py           # writes cars.min.json
  python3 scripts/build_site_data.py --check   # exits 1 if cars.min.json is missing or out of date

The packing is lossless: app.js turns the file back into exactly the rows of cars.csv.
  * columns are stored one after another instead of row by row, so gzip finds the repeats;
  * a number is written as a JSON number only when JavaScript's String() gives the same text back;
  * a column with few distinct values is stored as a dictionary plus indexes;
  * "name" is left out where it equals "<brand> <model> <modification> (<generation>)", the rule
    app.js uses to rebuild it.
"""

import csv, hashlib, io, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"  # the files the site serves
SRC, OUT = SITE / "cars.csv", SITE / "cars.min.json"
NUM = re.compile(r"-?(0|[1-9]\d{0,14})(\.\d{0,8}[1-9])?")


def derived_name(r):
    s = " ".join(p for p in (r["brand"], r["model"], r["modification"]) if p)
    return s + (" (" + r["generation"] + ")" if r["generation"] else "")


def pack_column(values):
    if all(v == "" or (NUM.fullmatch(v) and v != "-0") for v in values) and any(values):
        return {"n": [None if v == "" else json.loads(v) for v in values]}
    distinct = sorted(set(values))
    if len(distinct) * 4 < len(values):
        at = {v: i for i, v in enumerate(distinct)}
        return {"d": distinct, "i": [at[v] for v in values]}
    return {"s": values}


def build():
    text = SRC.read_text(encoding="utf-8-sig")
    rows = list(csv.reader(io.StringIO(text, newline="")))
    head, body = rows[0], [r for r in rows[1:] if r and r != [""]]
    width = len(head)
    body = [r + [""] * (width - len(r)) for r in body]
    cols = {}
    for j, h in enumerate(head):
        values = [r[j] for r in body]
        if h == "name" and {"brand", "model", "modification", "generation"} <= set(head):
            dicts = [dict(zip(head, r)) for r in body]
            values = [None if v == derived_name(d) else v for v, d in zip(values, dicts)]
            cols[h] = {"x": values}
        else:
            cols[h] = pack_column(values)
    out = {"format": 1, "source_sha1": hashlib.sha1(text.encode("utf-8")).hexdigest(), "rows": len(body), "head": head, "cols": cols}
    return json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n"


def main():
    data = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != data:
            print("cars.min.json is out of date: run python3 scripts/build_site_data.py", file=sys.stderr)
            sys.exit(1)
        print("cars.min.json is up to date")
        return
    OUT.write_text(data, encoding="utf-8")
    print(f"wrote {OUT.name}: {len(data.encode()) // 1024} KB")


if __name__ == "__main__":
    main()
