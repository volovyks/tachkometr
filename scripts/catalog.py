"""What the data scripts share: where the files are, how CSV tables are read and written, and the words AUTO.RIA uses for ours."""

import csv
import math
import os
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"  # the files the site serves
CATALOG = ROOT / "data" / "catalog"
RIA = CATALOG / "ria"  # the AUTO.RIA catalog as collected
RIA_CACHE = Path(os.environ.get("RIA_CACHE", "/mnt/project-files/ria-cache"))  # AUTO.RIA responses
PRICE_CHECK = Path(os.environ.get("RIA_PRICE_CHECK", "/mnt/project-files/price-check"))  # price logs outside the repository

SINCE = 2004  # the first model year in the catalog
ENGINE_LITRES = (0.6, 8.5)  # a displacement outside these is a mistake in the source
MIN_LISTINGS = 5  # a median of fewer AUTO.RIA listings is not a price
LOW_DATA = "мало даних"  # internal tag of a model known only from AUTO.RIA, never sent to the site
RIA_SOURCE = "ria"  # engines.csv source: the engine was added from AUTO.RIA, not by hand

GEARBOXES = ["manual", "auto", "robot", "cvt", "none"]  # order as in data/schema.json
RIA_FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}  # ria_modifications.csv fuel_guess
RIA_FUEL_ID = {"petrol": 1, "diesel": 2, "hybrid": 5, "phev": 10, "ev": 6}
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12, "XIII": 13, "XIV": 14, "XV": 15}
LOOKALIKE = str.maketrans("АВЕКМНОРСТХаеорсхі", "ABEKMHOPCTXaeopcxi")  # Cyrillic letters in Latin names (320і)


def read_csv(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, rows, fields=None):
    """fields defaults to the keys of the first row; other keys of a row are an error, so nothing is lost silently."""
    with open(path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fields or list(rows[0]), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def read_index(path, key):
    """A table as {key: row}."""
    return {row[key]: row for row in read_csv(path)}


def group_by(rows, key):
    """{key(row): [rows]}, in the order of the rows."""
    groups = defaultdict(list)
    for row in rows:
        groups[key(row)].append(row)
    return groups


def to_float(value, default=None):
    try:
        x = float(value)
    except (TypeError, ValueError):
        return default
    return x if math.isfinite(x) else default


def to_int(value, default=0):
    x = to_float(value)
    return default if x is None else int(x)


def split_ids(text):
    """ "12;34;" -> ["12", "34"]"""
    return [x for x in text.split(";") if x]


def join_ids(ids):
    return ";".join(sorted(set(ids), key=int))


def sort_gearboxes(gearboxes):
    return sorted(set(gearboxes), key=GEARBOXES.index)


def average_price_file(mark, model, year, fuel_id=""):
    """The cached AUTO.RIA answer: listing prices of a model by year and, when given, fuel."""
    return f"average_price_mark{mark}_model{model}_year{year}" + (f"_fuel{fuel_id}" if fuel_id else "") + ".json"


def generation_number(label):
    """ "3-го покоління (E90)" or "III покоління" -> 3, None when the name has no number"""
    match = re.search(r"(\d+)-(?:го|е|й)\s+покол", label) or re.match(r"\s*([IVX]+)\s+покол", label)
    if not match:
        return None
    number = match.group(1)
    return int(number) if number.isdigit() else ROMAN.get(number)
