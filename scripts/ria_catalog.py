#!/usr/bin/env python3
"""Collects the AUTO.RIA catalog for the brands in data/catalog/brands.csv:
brand -> models -> generations -> modifications (only for generations made after --since).

The key comes from the RIA_API_KEY environment variable. Every response is cached in catalog/ of the RIA_CACHE folder,
so a repeated run picks up where it stopped and does not spend the quota twice.

  python3 scripts/ria_catalog.py --per-hour 1500 --budget 3000 --max-minutes 9
  python3 scripts/ria_catalog.py --offline     # only rebuild the CSVs from the cache
  python3 scripts/ria_catalog.py --reparse     # only read the modification names in ria_modifications.csv again

Result: data/catalog/ria/{ria_models,ria_generations,ria_modifications}.csv
and ria_brand_id filled in data/catalog/brands.csv.
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from datetime import datetime, timezone

from catalog import CATALOG, LOOKALIKE, RIA, RIA_CACHE, SINCE, read_csv, to_float, to_int, write_csv

CACHE = RIA_CACHE / "catalog"
USAGE_LOG = RIA_CACHE / "_usage.log"
API = "https://developers.ria.com"
MODIFICATIONS = RIA / "ria_modifications.csv"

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


class LimitError(Exception):
    """A limit is reached: what was already fetched stays in the cache, and the next run continues from there."""


class Client:
    """AUTO.RIA requests with a cache and limits."""

    def __init__(self, key, budget, per_hour, deadline, offline):
        self.key, self.budget, self.per_hour, self.deadline, self.offline = key, budget, per_hour, deadline, offline
        self.used, self.last_request = 0, 0.0

    def get(self, name, path):
        """The answer as JSON; [] when AUTO.RIA has nothing there, or offline without a cached copy."""
        cached = CACHE / f"{name}.json"
        if cached.exists():
            return json.loads(cached.read_text())
        if self.offline:
            return []
        if self.used >= self.budget:
            raise LimitError("the run budget is used up")
        if time.time() > self.deadline:
            raise LimitError("the run time is used up")
        time.sleep(max(0, self.last_request + 3600 / self.per_hour - time.time()))
        self.last_request = time.time()
        data = self.request(name, path)
        self.used += 1
        CACHE.mkdir(parents=True, exist_ok=True)
        cached.write_text(json.dumps(data, ensure_ascii=False))
        return data

    def request(self, name, path):
        for last_try in (False, False, True):
            try:
                with urllib.request.urlopen(f"{API}/{path}?api_key={self.key}", timeout=30) as reply:
                    data = json.load(reply)
                self.log(name, 200)
                return data
            except urllib.error.HTTPError as error:
                self.log(name, error.code)
                if error.code == 429:
                    raise LimitError("429: RIA limit") from error
                if error.code == 404:
                    return []
                if last_try:
                    raise
            except (urllib.error.URLError, TimeoutError):
                if last_try:
                    raise
            time.sleep(5)

    @staticmethod
    def log(name, code):
        USAGE_LOG.parent.mkdir(parents=True, exist_ok=True)
        with open(USAGE_LOG, "a") as f:
            f.write(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} build-db {name} HTTP {code}\n")


# ---- parsing modification names ---------------------------------------------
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


def as_word(pattern):
    """\\b counts a digit as part of a word; here "2.0TDI" must still match TDI."""
    return pattern.replace(r"\b(", r"(?<![A-Za-z])(").replace(r")\b", r")(?![A-Za-z])")


def fuel_of(name, litres, hp):
    is_mild = False
    fuel = "petrol" if litres else ""
    for pattern, kind in FUEL:
        flags = 0 if "[Dd]" in pattern else re.I
        if not re.search(as_word(pattern), name, flags):
            continue
        if kind == "mild":
            is_mild = True
        elif kind == "ehybrid":
            fuel = "phev" if hp >= 180 and not is_mild else "petrol"
            break
        elif not (is_mild and kind in ("hybrid", "electric")):
            fuel = kind
            break
    # "Hybrid" on a 2-litre engine with 300+ hp is a plug-in hybrid (Volvo T8 "2.0 AT (407 к.с.) Hybrid")
    return "phev" if fuel == "hybrid" and 0 < litres <= 2.1 and hp >= 300 else fuel


def parse_modification(name):
    """Specs written in a modification name: "2.0 TDI DSG (150 к.с.) 4Motion"."""
    name = name.translate(LOOKALIKE)
    litres = re.search(r"(?<![\d.])(\d\.\d)(?!\d)", name)
    power = re.search(r"\((\d+)(?:\+\d+)*\s*([кk]\.?\s*[сc]|hp|л\.?\s*[сc])", name, re.I)  # "(211+82 к.с.)": combustion engine
    litres, power = litres.group(1) if litres else "", power.group(1) if power else ""
    fuel = fuel_of(name, to_float(litres, 0), to_int(power))
    gearbox = next((kind for pattern, kind in GEARBOX if re.search(pattern, name, re.I)), "auto" if fuel == "electric" else "")
    return {
        "engine_l": litres,
        "power_hp": power,
        "fuel_guess": fuel,
        "gearbox": gearbox,
        "drive": "AWD" if re.search(AWD, name, re.I) else "",
    }


def reparse():
    rows, changed = read_csv(MODIFICATIONS), Counter()
    for row in rows:
        parsed = parse_modification(row["name_raw"])
        if parsed["fuel_guess"] != row["fuel_guess"]:
            changed[f"{row['fuel_guess'] or '-'}->{parsed['fuel_guess'] or '-'}"] += 1
        row.update(parsed)
    write_csv(MODIFICATIONS, rows)
    print(json.dumps({"modifications": len(rows), "fuel_changed": dict(changed.most_common())}, ensure_ascii=False))


# ---- collecting the catalog -------------------------------------------------


def simplify(name):
    return re.sub(r"[^a-zа-яіїєґё0-9ë]", "", name.lower())


def match_brands(marks):
    """Puts AUTO.RIA ids on our brands that have none. Returns (all our brands, names without a match)."""
    id_by_name = {simplify(mark["name"]): str(mark["value"]) for mark in marks}
    brands, unmatched = read_csv(CATALOG / "brands.csv"), []
    for row in brands:
        name = simplify(row["brand"])
        row["ria_brand_id"] = row["ria_brand_id"] or id_by_name.get(BRAND_ALIASES.get(name, name), "")
        if not row["ria_brand_id"]:
            unmatched.append(row["brand"])
    write_csv(CATALOG / "brands.csv", brands)
    return brands, unmatched


class Collector:
    """Rows for the three AUTO.RIA tables."""

    def __init__(self, client, since):
        self.client, self.since = client, since
        self.models, self.generations, self.modifications = [], [], []

    def collect_brand(self, brand_id, brand):
        for model in self.client.get(f"models_mark{brand_id}", f"auto/categories/1/marks/{brand_id}/models"):
            self.models.append({"ria_model_id": model["value"], "ria_brand_id": brand_id, "brand": brand, "model": model["name"]})
            answer = self.client.get(f"generations_model{model['value']}", f"generations/by/models/{model['value']}/generations")
            for generation in answer[0].get("generations", []) if answer else []:
                self.collect_generation(model["value"], generation)

    def collect_generation(self, model_id, generation):
        generation_id, last_year = generation["generationId"], generation.get("yearTo") or 0
        self.generations.append(
            {
                "ria_generation_id": generation_id,
                "ria_model_id": model_id,
                "name": generation["name"],
                "slug": generation.get("eng", ""),
                "year_from": generation.get("yearFrom", ""),
                "year_to": last_year,
            }
        )
        if 0 < last_year < self.since:
            return
        for modification in self.client.get(f"mods_gen{generation_id}", f"modifications/by/generation/{generation_id}/modifications"):
            name = modification["name"]
            self.modifications.append(
                {"ria_modification_id": modification["value"], "ria_generation_id": generation_id, "name_raw": name, **parse_modification(name)}
            )

    def save(self):
        for name, rows in (("ria_models", self.models), ("ria_generations", self.generations), ("ria_modifications", self.modifications)):
            if rows:  # one RIA generation can belong to several models and arrive several times
                write_csv(RIA / f"{name}.csv", list({tuple(row.values()): row for row in rows}.values()))


def parse_args():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--since", type=int, default=SINCE, help="modifications only of generations made in this year or later")
    ap.add_argument("--budget", type=int, default=1000, help="max new requests per run")
    ap.add_argument("--per-hour", type=int, default=1500)
    ap.add_argument("--max-minutes", type=float, default=9)
    ap.add_argument("--offline", action="store_true")
    ap.add_argument("--reparse", action="store_true")
    return ap.parse_args()


def main():
    args = parse_args()
    if args.reparse:
        reparse()
        return
    key = os.environ.get("RIA_API_KEY", "")
    if not key and not args.offline:
        sys.exit("No RIA_API_KEY")
    client = Client(key, args.budget, args.per_hour, time.time() + args.max_minutes * 60, args.offline)
    collector = Collector(client, args.since)
    stopped, unmatched = "", []
    try:
        marks = client.get("marks", "auto/categories/1/marks")
        brands, unmatched = match_brands(marks)
        names = {str(mark["value"]): mark["name"] for mark in marks}
        for brand_id in sorted({row["ria_brand_id"] for row in brands} - {""}, key=int):
            collector.collect_brand(brand_id, names.get(brand_id, ""))
    except LimitError as reason:
        stopped = str(reason)
    if stopped:  # a part of the catalog must not replace the whole one
        print("Stopped before the end, the CSVs are left as they were: run again to continue")
    else:
        collector.save()
    summary = {
        "requests": client.used,
        "stopped": stopped or "done",
        "models": len(collector.models),
        "generations": len(collector.generations),
        "modifications": len(collector.modifications),
        "unmatched_brands": unmatched,
    }
    print(json.dumps(summary, ensure_ascii=False))


if __name__ == "__main__":
    main()
