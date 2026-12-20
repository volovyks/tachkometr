#!/usr/bin/env python3
"""Checks the TachkoMetr data against the schema in data/schema.json. No dependencies.

  python3 scripts/validate_data.py            # check everything; exit code 1 if there are errors
  python3 scripts/validate_data.py --doc      # rewrite data/SCHEMA.md from the schema
  python3 scripts/validate_data.py -v         # show all examples, not just the first 5

What is checked:
  * file format: UTF-8 without BOM, LF, newline at the end, header as in the schema (same order);
  * every cell: type (integer, decimal, date YYYY-MM-DD, code from a list, list separated by ";", JSON),
    limits (min/max are errors, warn_min/warn_max are warnings), spaces, apostrophe;
  * keys are unique, references between files are intact (year -> engine -> generation -> model -> brand);
  * fields that only make sense for some fuels (battery, PHEV), and field pairs (official range + cycle);
  * defaults.json: every key is described in the schema, value types and limits;
  * data/SCHEMA.md matches the schema.
"""

import csv, datetime, glob, json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "data" / "schema.json"
DOC_PATH = ROOT / "data" / "SCHEMA.md"
INT = re.compile(r"-?\d+")
NUM = re.compile(r"-?\d+(\.\d+)?")
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
SLUG = re.compile(r"[a-z0-9][a-z0-9-]*")
BAD_APOSTROPHE = re.compile(r"(?<=[а-яіїєґА-ЯІЇЄҐ])['ʼ`](?=[а-яіїєґ])")  # Ukrainian words use ’
GEAR_ORDER = ["manual", "auto", "robot", "cvt", "none"]
NEXT_YEAR = datetime.date.today().year + 1


class Report:
    def __init__(self):
        self.errors = defaultdict(list)
        self.warnings = defaultdict(list)

    def err(self, where, rule, example):
        self.errors[(where, rule)].append(example)

    def warn(self, where, rule, example):
        self.warnings[(where, rule)].append(example)

    def show(self, verbose):
        for title, items in (("ERRORS", self.errors), ("Warnings", self.warnings)):
            if not items:
                continue
            print(f"\n{title}:")
            for (where, rule), ex in sorted(items.items()):
                shown = ex if verbose else ex[:5]
                more = f" … {len(ex) - len(shown)} more" if len(ex) > len(shown) else ""
                print(f"  {where}: {rule} — {len(ex)}: {'; '.join(map(str, shown))}{more}")


def limit(v):
    return NEXT_YEAR if v == "NEXT_YEAR" else v


def column_defs(schema, spec):
    """Columns of a file: the shared description from schema.columns + the file's own refinements."""
    out = []
    for c in spec["columns"]:
        if isinstance(c, str):
            c = {"name": c}
        base = dict(schema["columns"].get(c["name"], {}))
        base.update(c)
        base.setdefault("type", "text")
        out.append(base)
    return out


def check_value(rep, where, col, v, row_id):
    """Checks one non-empty cell. Returns the parsed value or None."""
    t, name = col["type"], col["name"]
    ex = f"{row_id}={v!r}"
    if col.get("trim", True) and (v != v.strip() or "  " in v):
        rep.err(where, f"{name}: extra spaces", ex)
    if t == "text" and not col.get("_raw") and BAD_APOSTROPHE.search(v):
        rep.err(where, f"{name}: the apostrophe must be ’", ex)
    if "pattern" in col and t != "slug" and not re.search(col["pattern"], v):
        rep.err(where, f"{name}: does not match {col['pattern']}", ex)
    val = v
    if t in ("int", "number"):
        if not (INT if t == "int" else NUM).fullmatch(v):
            rep.err(where, f"{name}: must be {'a whole number' if t == 'int' else 'a number with a dot'}", ex)
            return None
        val = float(v)
        if "min" in col and val < limit(col["min"]) or "max" in col and val > limit(col["max"]):
            rep.err(where, f"{name}: out of range {col.get('min', '')}…{limit(col.get('max', ''))} {col.get('unit', '')}".rstrip(), ex)
        elif "warn_min" in col and val < col["warn_min"] or "warn_max" in col and val > col["warn_max"]:
            rep.warn(where, f"{name}: unusual value (normal {col.get('warn_min', col.get('min', ''))}…{col.get('warn_max', limit(col.get('max', '')))})", ex)
    elif t == "enum":
        if v not in col["values"]:
            rep.err(where, f"{name}: not one of {col['values']}", ex)
    elif t == "date":
        try:
            d = datetime.date.fromisoformat(v) if DATE.fullmatch(v) else None
        except ValueError:
            d = None
        if not d:
            rep.err(where, f"{name}: the date must be YYYY-MM-DD", ex)
        elif d > datetime.date.today():
            rep.err(where, f"{name}: the date is in the future", ex)
    elif t == "slug":
        if not (re.search(col["pattern"], v) if "pattern" in col else SLUG.fullmatch(v)):
            rep.err(where, f"{name}: a key is only a-z, 0-9 and hyphens", ex)
    elif t == "list":
        items = v.split(";")
        if any(i == "" or i != i.strip() for i in items):
            rep.err(where, f"{name}: an empty item or spaces in the list", ex)
        if len(set(items)) != len(items):
            rep.err(where, f"{name}: repeats in the list", ex)
        if "values" in col and not set(items) <= set(col["values"]):
            rep.err(where, f"{name}: items not from {col['values']}", ex)
        if col.get("item") == "int" and not all(INT.fullmatch(i) for i in items):
            rep.err(where, f"{name}: items must be numbers", ex)
        order = col.get("order")
        if order == "numeric" and all(INT.fullmatch(i) for i in items) and items != sorted(items, key=int):
            rep.err(where, f"{name}: ids must be in ascending order", ex)
        elif order == "gearbox" and items != sorted(items, key=lambda x: GEAR_ORDER.index(x) if x in GEAR_ORDER else 99):
            rep.err(where, f"{name}: the order must be {', '.join(GEAR_ORDER)}", ex)
        elif order == "alpha" and items != sorted(items):
            rep.err(where, f"{name}: items must be in alphabetical order", ex)
        val = items
    elif t == "json":
        try:
            val = json.loads(v)
        except ValueError:
            rep.err(where, f"{name}: invalid JSON", ex)
            return None
        if not isinstance(val, dict):
            rep.err(where, f"{name}: the JSON must be an object", ex)
            return None
    return val


def check_file(rep, schema, rel, spec, tables):
    path = ROOT / rel
    if not path.exists():
        rep.err(rel, "the file is missing", rel)
        return
    data = path.read_bytes()
    if data.startswith(b"\xef\xbb\xbf"):
        rep.err(rel, "BOM at the start of the file", rel)
    if b"\r\n" in data:
        rep.err(rel, "CRLF line endings instead of LF", rel)
    if data and not data.endswith(b"\n"):
        rep.err(rel, "no newline at the end", rel)
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as e:
        rep.err(rel, "not UTF-8", str(e))
        return
    cols = column_defs(schema, spec)
    for c in cols:
        c["_raw"] = spec.get("raw", False) or c.get("raw", False)
    names = [c["name"] for c in cols]
    reader = csv.reader(text.splitlines())
    head = next(reader, [])
    if head != names:
        missing, extra = [n for n in names if n not in head], [h for h in head if h not in names]
        rep.err(rel, "the header differs from the schema", f"missing {missing}, extra {extra}" if missing or extra else "a different column order")
        return
    key = spec.get("key", [])
    required = set(spec.get("required", key))
    rows, parsed = [], []
    for n, cells in enumerate(reader, start=2):
        if len(cells) != len(names):
            rep.err(rel, "the number of cells differs from the header", f"row {n}")
            continue
        r = dict(zip(names, cells))
        rid = "/".join(r[k] for k in key) if key else f"row {n}"
        p = {}
        for c in cols:
            v = r[c["name"]]
            if v == "":
                if c["name"] in required:
                    rep.err(rel, f"{c['name']}: empty, but the field is required", rid)
                continue
            p[c["name"]] = check_value(rep, rel, c, v, rid)
            if "only_fuel" in c and "fuel" in r and r["fuel"] and r["fuel"] not in c["only_fuel"]:
                rep.err(rel, f"{c['name']}: only for fuel {c['only_fuel']}", f"{rid} ({r['fuel']})")
            if "with" in c and r.get(c["with"], "x") == "":
                rep.err(rel, f"{c['name']} without {c['with']}", rid)
        rows.append(r)
        parsed.append(p)
    for combo in ([key] if key else []) + spec.get("unique", []):
        dup = [k for k, cnt in Counter(tuple(r[c] for c in combo) for r in rows).items() if cnt > 1]
        for k in dup:
            rep.err(rel, f"repeated key {'+'.join(combo)}", "/".join(k))
    tables[rel] = (rows, parsed)


def check_refs(rep, schema, tables):
    for rel, spec in schema["files"].items():
        if rel not in tables:
            continue
        for col, target in spec.get("refs", {}).items():
            if target not in tables:
                continue
            tkey = schema["files"][target].get("key", [None])[0]
            have = {r[tkey] for r in tables[target][0]}
            for r in tables[rel][0]:
                if r[col] and r[col] not in have:
                    rep.err(rel, f"{col} points to a missing record in {Path(target).name}", r[col])


def check_catalog(rep, schema, tables):
    """Links that cannot be seen from a single row."""
    cat = "data/catalog/"
    need = [cat + f for f in ("years.csv", "engines.csv", "generations.csv", "ownership.csv")]
    if not all(n in tables for n in need):
        return
    years, engines, gens, own = (tables[n][0] for n in need)
    eng = {e["engine_id"]: e for e in engines}
    gen = {g["generation_id"]: g for g in gens}
    has_own = {o["engine_id"] for o in own}
    cars_cols = set(schema["files"]["site/cars.csv"]["columns"])
    fixed = {"id", "name", "year", "brand", "model", "generation", "ria", "starred"}
    for y in years:
        e = eng.get(y["engine_id"])
        if not e:
            continue
        if y["engine_id"] not in has_own:
            rep.err(cat + "years.csv", "an engine without a row in ownership.csv", y["engine_id"])
        g = gen.get(e["generation_id"])
        if g and y["year"].isdigit():
            yr = int(y["year"])
            if yr < int(g["year_from"]) or (g["year_to"] and yr > int(g["year_to"])):
                rep.err(cat + "years.csv", "the year is outside the generation's years", f"{y['id']} {yr} ({g['year_from']}–{g['year_to']})")
        if y["overrides"]:
            try:
                keys = set(json.loads(y["overrides"]))
            except ValueError:
                continue
            bad = keys - cars_cols or keys & fixed
            if bad:
                rep.err(cat + "years.csv", "overrides: the key is not a cars.csv column (or is the name or the year)", f"{y['id']}: {sorted(bad)}")
        if y["new_price_usd"] and y["price_usd"] and float(y["new_price_usd"]) < float(y["price_usd"]):
            rep.warn(cat + "years.csv", "used is more expensive than new", f"{y['id']} {y['price_usd']} > {y['new_price_usd']}")
    for g in gens:
        if g["year_to"] and g["year_from"] and int(g["year_to"]) < int(g["year_from"]):
            rep.err(cat + "generations.csv", "year_to before year_from", g["generation_id"])
    used = {y["engine_id"] for y in years}
    for e in engines:
        if not e["fuel"]:
            (rep.err if e["engine_id"] in used else rep.warn)(
                cat + "engines.csv", "an engine without fuel" + ("" if e["engine_id"] in used else " (not on the site)"), e["engine_id"]
            )
        if e["fuel"] == "ev" and e["engine_cc"]:
            rep.err(cat + "engines.csv", "an EV with an engine displacement", e["engine_id"])
    if "site/cars.csv" in tables:
        for r in tables["site/cars.csv"][0]:
            if r["fuel"] == "ev" and r["engine_cc"]:
                rep.err("site/cars.csv", "an EV with an engine displacement", r["id"])


def flatten(obj, path=()):
    """All JSON keys as tuples of parts (a key can contain a dot: "VW|ID.4")."""
    yield path, obj
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from flatten(v, path + (k,))


def match_key(keys, parts):
    """Schema key ("law.byYear.*.minWageUah") for a path; an exact match wins over "*"."""
    best = None
    for k in keys:
        kp = k.split(".")
        if len(kp) == len(parts) and all(a == "*" or a == b for a, b in zip(kp, parts)):
            if "*" not in kp:
                return k
            best = best or k
    return best


def check_defaults(rep, schema):
    where = "site/defaults.json"
    path = ROOT / where
    try:
        d = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        rep.err(where, "cannot be read as JSON", str(e))
        return
    keys = schema["defaults"]["keys"]
    seen = set()
    for parts, v in flatten(d):
        if not parts:
            continue
        p = ".".join(parts)
        k = match_key(keys, parts)
        if not k:
            rep.err(where, "the key is not described in data/schema.json", p)
            continue
        seen.add(k)
        spec = dict(keys[k], name=p)
        if "key_pattern" in spec and not re.search(spec["key_pattern"], parts[-1]):
            rep.err(where, f"the key does not match {spec['key_pattern']}", p)
        t = spec.get("type")
        if t == "object":
            if not isinstance(v, dict):
                rep.err(where, "must be an object", p)
        elif t == "list":
            if not isinstance(v, list):
                rep.err(where, "must be a list", p)
                continue
            if "length" in spec and len(v) != spec["length"]:
                rep.err(where, f"the list must have {spec['length']} values", p)
            want = {"number": (int, float), "text": str}.get(spec.get("item"), object)
            if not all(isinstance(x, want) and not isinstance(x, bool) for x in v):
                rep.err(where, f"list items must be {spec.get('item')}", p)
        elif t in ("number", "int"):
            if isinstance(v, bool) or not isinstance(v, (int, float)) or (t == "int" and not float(v).is_integer()):
                rep.err(where, f"must be a {'whole ' if t == 'int' else ''}number (JSON, no quotes)", f"{p}={v!r}")
                continue
            if "min" in spec and v < limit(spec["min"]) or "max" in spec and v > limit(spec["max"]):
                rep.err(where, f"out of range {spec.get('min', '')}…{limit(spec.get('max', ''))} {spec.get('unit', '')}".rstrip(), f"{p}={v}")
        elif t == "enum":
            if v not in spec["values"]:
                rep.err(where, f"not one of {spec['values']}", f"{p}={v!r}")
        elif t in ("text", "date"):
            if not isinstance(v, str):
                rep.err(where, "must be text", p)
            elif t == "date":
                check_value(rep, where, spec, v, p)
            elif "pattern" in spec and not re.search(spec["pattern"], v):
                rep.err(where, f"does not match {spec['pattern']}", p)
    for k in keys:
        if "*" not in k and k not in seen:
            rep.err(where, "missing key", k)


# ---------- document ----------


def md(s):
    return str(s).replace("|", "\\|").replace("\n", " ")


def describe(c):
    t = c.get("type", "text")
    bits = {
        "int": "whole",
        "number": "number",
        "text": "text",
        "enum": "code",
        "date": "date",
        "slug": "key",
        "list": "list «;»",
        "json": "JSON",
        "object": "object",
    }.get(t, t)
    if t == "list" and c.get("item"):
        bits += f" ({c['item']})"
    allowed = ""
    if "values" in c:
        allowed = ", ".join(f"`{v}`" for v in c["values"])
    elif "min" in c or "max" in c:
        mx = "next year" if c.get("max") == "NEXT_YEAR" else c.get("max", "")
        allowed = f"{c.get('min', '')}…{mx}"
    return bits, allowed


def build_doc(schema):
    out = [
        "# TachkoMetr data schema",
        "",
        "_Generated from `data/schema.json` by `python3 scripts/validate_data.py --doc`. Do not edit by hand: change the schema._",
        "",
        schema["about"],
        "",
        "## Conventions",
        "",
    ]
    out += [f"- {c}" for c in schema["conventions"]]
    out += ["", "## Files", "", "| File | What is in it | Source |", "|---|---|---|"]
    for rel, spec in schema["files"].items():
        out.append(f"| `{rel}` | {md(spec['desc'])} | {md(spec.get('source', ''))} |")
    for rel, spec in schema["files"].items():
        out += ["", f"## `{rel}`", "", md(spec["desc"]) + ".", ""]
        meta = [f"Key: `{'+'.join(spec.get('key', []))}`." if spec.get("key") else ""]
        if spec.get("refs"):
            meta.append("References: " + ", ".join(f"`{c}` → `{Path(t).name}`" for c, t in spec["refs"].items()) + ".")
        if spec.get("raw"):
            meta.append("Raw data from the source: text stays as in the source.")
        meta = " ".join(m for m in meta if m)
        if meta:
            out += [meta, ""]
        out += ["| Column | Type | Unit | Allowed | What it is |", "|---|---|---|---|---|"]
        req = set(spec.get("required", spec.get("key", [])))
        for c in column_defs(schema, spec):
            t, allowed = describe(c)
            extra = []
            if c["name"] in req:
                extra.append("required")
            if c.get("only_fuel"):
                extra.append("only " + ", ".join(c["only_fuel"]))
            if c.get("legacy"):
                extra.append("**deprecated**")
            desc = md(c.get("desc", "")) + (f" ({'; '.join(extra)})" if extra else "")
            out.append(f"| `{c['name']}` | {t} | {md(c.get('unit', ''))} | {md(allowed)} | {desc} |")
    dspec = schema["defaults"]
    out += ["", "## `defaults.json`", "", md(dspec["desc"]), "", "| Key | Type | Unit | Allowed | What it is |", "|---|---|---|---|---|"]
    for k, c in dspec["keys"].items():
        t, allowed = describe(c)
        out.append(f"| `{k}` | {t} | {md(c.get('unit', ''))} | {md(allowed)} | {md(c.get('desc', ''))} |")
    return "\n".join(out) + "\n"


def main():
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))
    doc = build_doc(schema)
    if "--doc" in sys.argv:
        DOC_PATH.write_text(doc, encoding="utf-8")
        print(f"written {DOC_PATH.relative_to(ROOT)}")
        return
    rep, tables = Report(), {}
    for rel, spec in schema["files"].items():
        paths = sorted(glob.glob(str(ROOT / spec["glob"]))) if "glob" in spec else [ROOT / rel]
        for p in paths:
            check_file(rep, schema, str(Path(p).relative_to(ROOT)), spec, tables)
    check_refs(rep, schema, tables)
    check_catalog(rep, schema, tables)
    check_defaults(rep, schema)
    if not DOC_PATH.exists() or DOC_PATH.read_text(encoding="utf-8") != doc:
        rep.err("data/SCHEMA.md", "does not match the schema", "python3 scripts/validate_data.py --doc")
    rep.show("-v" in sys.argv)
    n_rows = sum(len(t[0]) for t in tables.values())
    n_err, n_warn = sum(map(len, rep.errors.values())), sum(map(len, rep.warnings.values()))
    print(f"\nChecked {len(tables)} files, {n_rows} rows, defaults.json: {n_err} errors, {n_warn} warnings")
    sys.exit(1 if n_err else 0)


if __name__ == "__main__":
    main()
