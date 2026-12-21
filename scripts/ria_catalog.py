#!/usr/bin/env python3
"""Collects the AUTO.RIA catalog for the brands in data/catalog/brands.csv:
brand -> models -> generations -> modifications (only for generations made after --since).

The key comes from the RIA_API_KEY environment variable. Every response is cached
(by default in /mnt/project-files/ria-cache/catalog/, variable RIA_CACHE),
so a repeated run picks up where it stopped and does not spend the quota twice.

  python3 scripts/ria_catalog.py --per-hour 1500 --budget 3000 --max-minutes 9
  python3 scripts/ria_catalog.py --offline     # only rebuild the CSVs from the cache

Result: data/catalog/ria/{ria_models,ria_generations,ria_modifications}.csv
and ria_brand_id filled in data/catalog/brands.csv.
"""

import argparse, csv, json, os, re, sys, time, urllib.request, urllib.error
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
OUT = CAT / "ria"
CACHE = Path(os.environ.get("RIA_CACHE", "/mnt/project-files/ria-cache/catalog"))
USAGE = CACHE.parent / "_usage.log"
BASE = "https://developers.ria.com"

# our brand names -> AUTO.RIA names, where they differ
BRAND_ALIASES = {
    "vw": "volkswagen",
    "mercedes": "mercedesbenz",
    "mercedesamg": "mercedesbenz",
    "range": "landrover",
    "land": "landrover",
    "great": "greatwall",
    "alfa": "alfaromeo",
    "citroën": "citroen",
    "zaz": "заз",
    "mg4": "mg",
    "lynk": "lynkco",
}


class Stop(Exception):
    pass


class Client:
    def __init__(self, key, budget, per_hour, deadline, offline):
        self.key, self.budget, self.per_hour, self.deadline, self.offline = key, budget, per_hour, deadline, offline
        self.used, self.stamps = 0, []

    def get(self, name, path):
        f = CACHE / f"{name}.json"
        if f.exists():
            return json.loads(f.read_text())
        if self.offline:
            return None
        if self.used >= self.budget:
            raise Stop("the run budget is used up")
        if time.time() > self.deadline:
            raise Stop("the run time is used up")
        now = time.time()
        self.stamps = [t for t in self.stamps if now - t < 3600]
        if len(self.stamps) >= self.per_hour:
            raise Stop("this run's hourly limit")
        # even pace: no faster than per_hour per hour
        if self.stamps:
            gap = 3600 / self.per_hour - (now - self.stamps[-1])
            if gap > 0:
                time.sleep(gap)
        sep = "&" if "?" in path else "?"
        started = time.time()
        for attempt in range(3):
            try:
                with urllib.request.urlopen(f"{BASE}/{path}{sep}api_key={self.key}", timeout=30) as r:
                    data = json.load(r)
                code = 200
                break
            except urllib.error.HTTPError as e:
                code = e.code
                self._log(name, code)
                if e.code == 429:
                    raise Stop("429: RIA limit")
                if e.code == 404:
                    data = []
                    break
                if attempt == 2:
                    raise
                time.sleep(5)
            except (urllib.error.URLError, TimeoutError):
                if attempt == 2:
                    raise
                time.sleep(5)
        self.used += 1
        self.stamps.append(started)
        self._log(name, code)
        CACHE.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(data, ensure_ascii=False))
        return data

    def _log(self, name, code):
        with open(USAGE, "a") as u:
            u.write(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} build-db {name} HTTP {code}\n")


# ---- parsing modification names ---------------------------------------------
LOOKALIKE = str.maketrans("АВЕКМНОРСТХаеорсхі", "ABEKMHOPCTXaeopcxi")
GEARBOX = [
    (r"\b(DSG|S[- ]?tronic|PDK|DCT|EDC|Powershift|AMT|ETG|MMT|SMG|робот)\b", "robot"),
    (r"\b(CVT|e-CVT|Multitronic|Xtronic|Lineartronic|варіатор)\b", "cvt"),
    (r"\b(\d*AT|Tip-?tronic|Automatic|Steptronic|Geartronic|автомат)\b", "auto"),
    (r"\b(\d*MT|механіка)\b", "manual"),
]
AWD = r"(\b\d{3}x[id]\b|\b\d{2}x[id]\b|4x4|4Motion|quattro|xDrive|4MATIC|AWD|4WD|ALL4|Q4|ALL-?GRIP|e-Four|SH-AWD|Haldex)"
FUEL = [
    # plug-in hybrids and range extenders before diesel, because diesel PHEVs exist (300de)
    (r"\b(PHEV|Plug-in|iPerformance|Recharge|DM-i|DM-p|DM|EREV|REEV|EQ Hybrid|P\d{3}e)\b", "phev"),
    # a battery of 45 kWh or more is an EV (Tesla 90D, Mach-E Extended Range), not a diesel or PHEV
    (r"(?<![\d.])([4-9]\d|1\d\d|2\d\d)(\.\d)?\s?kWh", "electric"),
    (r"\b(\d{2,3}x?e|\d{2,3}de)\b", "phev"),
    # a mild hybrid (48 V) is plain petrol or diesel: the rules below decide the fuel
    (r"\b(Mild Hybrid|MHEV|mHEV|EQ Boost|48V)\b", "mild"),
    (
        r"\b(TDI|CDI|CDTI|CRDi|CDRI|dCi|HDi|BlueHDi|TDCi|CRD|D-4D|DI-D|DID|TDDi|JTD|JTDm|MultiJet|TD|TDV\d|SDV\d|SD\d|TD\d|eD\d|ED\d|diesel|дизель|i-DTEC|DTEC|Bluetec|BlueTEC|SkyActiv-D|Skyactiv-D|D\d{3}|e-HDi|BlueMotion TDI)\b",
        "diesel",
    ),
    (r"(?<![\d.])\d\.\d\s?[Dd](?![A-Za-z-])", "diesel"),  # "1.9D", "2.2d", but not "3d 2.0" (doors)
    (r"\b(\d{2,3}(x|L)?d|\d{3}sd)\b", "diesel"),
    (r"(?<![A-Za-z])M\d{2}d\b", "diesel"),  # BMW M50d
    (r"(?:^|\s)(d)(?=\s|$)", "diesel"),  # "2.0 d", but not "3d"/"5d" (doors)
    (r"\b(e-Hybrid|eHybrid)\b", "ehybrid"),  # PHEV at VW/Audi/Porsche, mild hybrid at Stellantis: power decides
    (r"\b(Hybrid|гібрид|HEV|FHEV|e-Power|Hybrid4)\b", "hybrid"),
    (r"\b\d{3}h\+", "phev"),  # Lexus 450h+, 550h+ are plug-in hybrids
    (r"\b\d{3}h\b", "hybrid"),  # Lexus 450h, 300h
    (r"\b(EV|Electric|kWh|kWt|кВт)\b", "electric"),
    (r"\b(TFSI|TSI|FSI|TFSIe|GDI|T-GDI|MPI|VVT-?i|TCe|PureTech|EcoBoost|VTEC|SkyActiv-G|Turbo|\d{2,3}(x|L|C|s|t)?i)\b", "petrol"),
]


def parse_mod(name):
    n = name.translate(LOOKALIKE)
    out = {"engine_l": "", "power_hp": "", "fuel_guess": "", "gearbox": "", "drive": ""}
    m = re.search(r"(?<![\d.])(\d\.\d)(?!\d)", n)
    if m:
        out["engine_l"] = m.group(1)
    m = re.search(r"\((\d+)(?:\+\d+)*\s*([кk]\.?\s*[сc]|hp|л\.?\s*[сc])", n, re.I)  # "(211+82 к.с.)": combustion engine
    if m:
        out["power_hp"] = m.group(1)
    for rx, v in GEARBOX:
        if re.search(rx, n, re.I):
            out["gearbox"] = v
            break
    out["drive"] = "AWD" if re.search(AWD, n, re.I) else ""
    mild = False
    for rx, v in FUEL:
        rx = rx.replace(r"\b(", r"(?<![A-Za-z])(").replace(r")\b", r")(?![A-Za-z])")
        if re.search(rx, n, 0 if v == "diesel" and "[Dd]" in rx else re.I):
            if v == "mild":
                mild = True
                continue
            if v == "ehybrid":
                v = "phev" if int(out["power_hp"] or 0) >= 180 and not mild else "petrol"
            if mild and v in ("hybrid", "electric"):
                continue
            out["fuel_guess"] = v
            break
    if not out["fuel_guess"] and out["engine_l"]:
        out["fuel_guess"] = "petrol"
    # "Hybrid" on a 2-litre engine with 300+ hp is a plug-in hybrid (Volvo T8 "2.0 AT (407 к.с.) Hybrid")
    if out["fuel_guess"] == "hybrid" and out["engine_l"] and float(out["engine_l"]) <= 2.1 and int(out["power_hp"] or 0) >= 300:
        out["fuel_guess"] = "phev"
    if out["fuel_guess"] == "electric" and not out["gearbox"]:
        out["gearbox"] = "auto"
    return out


def norm(s):
    return re.sub(r"[^a-zа-яіїєґё0-9ë]", "", s.lower())


def write(path, rows, fields):
    """CSV with no repeated rows (one RIA generation can belong to several models and arrive several times)."""
    seen, uniq = set(), []
    for r in rows:
        k = tuple(str(r.get(f, "")) for f in fields)
        if k not in seen:
            seen.add(k)
            uniq.append(r)
    rows = uniq
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", type=int, default=2004)
    ap.add_argument("--budget", type=int, default=1000, help="max new requests per run")
    ap.add_argument("--per-hour", type=int, default=1500)
    ap.add_argument("--max-minutes", type=float, default=9)
    ap.add_argument("--brands", default="", help="only these brands of ours, comma-separated")
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--reparse", action="store_true", help="only parse the names in ria_modifications.csv again")
    a = ap.parse_args()
    if a.reparse:
        path = OUT / "ria_modifications.csv"
        rows = list(csv.DictReader(open(path, encoding="utf-8")))
        changed = Counter()
        for r in rows:
            new = parse_mod(r["name_raw"])
            if new["fuel_guess"] != r["fuel_guess"]:
                changed[f"{r['fuel_guess'] or '-'}->{new['fuel_guess'] or '-'}"] += 1
            r.update(new)
        write(path, rows, list(rows[0].keys()))
        print(json.dumps({"modifications": len(rows), "fuel_changed": dict(changed.most_common())}, ensure_ascii=False))
        return
    key = os.environ.get("RIA_API_KEY", "")
    if not key and not a.offline:
        sys.exit("No RIA_API_KEY")
    c = Client(key, a.budget, a.per_hour, time.time() + a.max_minutes * 60, a.offline)

    brands_path = CAT / "brands.csv"
    brands = list(csv.DictReader(open(brands_path, encoding="utf-8")))
    marks = c.get("marks", "auto/categories/1/marks") or []
    by_norm = {norm(m["name"]): m for m in marks}
    unmatched = []
    for b in brands:
        if not b["ria_brand_id"]:
            k = norm(b["brand"])
            k = BRAND_ALIASES.get(k, k)
            m = by_norm.get(k)
            if m:
                b["ria_brand_id"] = str(m["value"])
            else:
                unmatched.append(b["brand"])
    write(brands_path, brands, list(brands[0].keys()))

    only = {norm(x) for x in a.brands.split(",") if x}
    todo = sorted({b["ria_brand_id"] for b in brands if b["ria_brand_id"] and (not only or norm(b["brand"]) in only)}, key=int)
    names = {str(m["value"]): m["name"] for m in marks}
    r_models, r_gens, r_mods = [], [], []
    stopped = ""
    try:
        for bid in todo:
            for md in c.get(f"models_mark{bid}", f"auto/categories/1/marks/{bid}/models") or []:
                r_models.append({"ria_model_id": md["value"], "ria_brand_id": bid, "brand": names.get(bid, ""), "model": md["name"]})
                g = c.get(f"generations_model{md['value']}", f"generations/by/models/{md['value']}/generations") or []
                for gen in g[0].get("generations", []) if g else []:
                    yt = gen.get("yearTo") or 0
                    r_gens.append(
                        {
                            "ria_generation_id": gen["generationId"],
                            "ria_model_id": md["value"],
                            "name": gen["name"],
                            "slug": gen.get("eng", ""),
                            "year_from": gen.get("yearFrom", ""),
                            "year_to": yt,
                        }
                    )
                    if yt and yt < a.since:
                        continue
                    mods = c.get(f"mods_gen{gen['generationId']}", f"modifications/by/generation/{gen['generationId']}/modifications") or []
                    for mo in mods:
                        r_mods.append(
                            {"ria_modification_id": mo["value"], "ria_generation_id": gen["generationId"], "name_raw": mo["name"], **parse_mod(mo["name"])}
                        )
    except Stop as e:
        stopped = str(e)

    write(OUT / "ria_models.csv", r_models, ["ria_model_id", "ria_brand_id", "brand", "model"])
    write(OUT / "ria_generations.csv", r_gens, ["ria_generation_id", "ria_model_id", "name", "slug", "year_from", "year_to"])
    write(
        OUT / "ria_modifications.csv",
        r_mods,
        ["ria_modification_id", "ria_generation_id", "name_raw", "engine_l", "power_hp", "fuel_guess", "gearbox", "drive"],
    )
    print(
        json.dumps(
            {
                "requests": c.used,
                "stopped": stopped or "done",
                "brands": len(todo),
                "models": len(r_models),
                "generations": len(r_gens),
                "modifications": len(r_mods),
                "unmatched_brands": unmatched,
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
