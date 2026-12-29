"""The luxury tax: which cars are on the Ministry of Economy list and until what age (data/catalog/lux_tax_YYYY.csv)."""

import re

from catalog import CATALOG, read_csv, to_float, to_int
from pricing import car_age, luxury_threshold

# our brand -> brands in the list
BRANDS = {
    "Mercedes": ("Mercedes", "Mercedes-Benz", "Mercedes-AMG", "Mercedes-Maybach"),
    "BMW": ("BMW", "BMW Alpina"),
    "Range Rover": ("Land Rover",),
    "GMC": ("GMC", "GMC Hummer", "GMC Yukon"),
    "Ineos": ("Ineos", "Ineos Grenadier"),
}
GENERIC_WORDS = {"бензин", "дизель", "електро", "гібрид", "плагін-гібрид", "газ", "xdrive", "4matic", "quattro", "awd", "sedan", "coupe"}
SPORT_WORDS = {"rs", "amg", "svr"}
NEAR_CC = 150  # closer than this it is the same engine
ASSUMED_YEARLY_DROP = 0.1  # tells from the price today roughly what the car cost when new
FUEL_SUFFIX = re.compile(r"\s*(бензин|дизель|плагін-гібрид|гібрид)$")

# Versions whose displacement AUTO.RIA does not give (it is guessed from power), matched to the 2026 list by hand:
# (brand, model): {version: max age}, the largest age among the same version in lux_tax_2026.csv.
# Not on the list and so not here: BMW X5 40i, 25d; Audi Q7 45 TFSI; VW Touareg; Land Cruiser 300; Tesla Model S Long Range.
AGE_BY_VERSION = {
    ("BMW", "X5"): {"30d": 1, "40d": 1, "M60i": 1},
    ("BMW", "X6"): {"30d": 1, "40d": 1, "40i": 1, "M60i": 2},
    ("BMW", "8 Series Gran Coupe"): {"840i": 1},
    ("Audi", "Q7"): {"45 TDI": 1},
    ("Land Rover", "Range Rover Sport"): {"P530": 3},
    ("Mercedes", "G-Class"): {"350d": 2, "400d": 2, "450d": 2, "G63": 5, "700": 5, "850": 5, "900": 5},  # 700-900: Brabus on the G 63
    ("Mercedes", "GLS"): {"350d": 1, "400d": 2, "450d": 2, "580": 2},
    ("Mercedes", "GLE"): {"350de": 1, "400e": 1, "580": 1},
    ("Mercedes", "GLE-Class Coupe"): {"450d": 1},
    ("Mercedes", "S-Class"): {"350d": 2, "400d": 2, "450d": 2, "500": 2, "580": 2, "580e": 3},
    ("Mercedes", "Maybach"): {"600": 5, "650": 5, "680": 5},
    ("Mercedes", "SL-Class"): {"43": 3, "": 5},  # without a version: 585 hp, the SL 63
}


def drop_brackets(text):
    return re.sub(r"\([^)]*\)", " ", text)


def code_numbers(text):
    """Version numbers (330, 50i -> 50, 45 TDI -> 45), without body codes (G05, W223) and displacements (3.0)."""
    text = re.sub(r"\b[A-Z]\d{2,3}\b", " ", drop_brackets(text))
    return set(re.findall(r"(?<![\d.,])(\d{2,3})(?![\d.,])", text))


def name_words(text):
    words = re.findall(r"[a-zа-яії0-9+-]+", drop_brackets(text.lower()))
    return {w for w in words if w not in GENERIC_WORDS and not re.fullmatch(r"[\d.]+", w)}


def same_fuel(listed, ours):
    """The list has mild hybrids (mhev) separately; for us they are petrol or diesel."""
    return listed == ours or (listed == "mhev" and ours in ("petrol", "diesel"))


def matches(listed, car, own_words):
    """A row of the list is this version: not another one (CLA 220 is not CLA 45 AMG), with nearly the same displacement."""
    numbers, listed_numbers = code_numbers(car["modification"]), code_numbers(listed["model"])
    listed_words = name_words(listed["model"])
    if not same_fuel(listed["fuel"], car["fuel"]) or (numbers and listed_numbers and not numbers & listed_numbers):
        return False
    if (listed_words & SPORT_WORDS) - own_words - name_words(car["model"]):
        return False  # the list has only the sport version
    if car["fuel"] == "ev":
        return bool(own_words & listed_words)
    cc, listed_cc = to_float(car["engine_cc"]), to_float(listed["engine_cc"])
    return bool(cc and listed_cc and abs(cc - listed_cc) <= NEAR_CC)


def max_age(car, tax_list, cc_is_guess, threshold, reference_year):
    """Until what age the car pays the tax: the largest among its matches, or 0 when it is not on the list."""
    if cc_is_guess:  # displacement worked out from power is not enough for the tax: only the versions matched by hand
        version = FUEL_SUFFIX.sub("", car["modification"])
        return AGE_BY_VERSION.get((car["brand"], car["model"]), {}).get(version, 0)
    if (to_float(car["price_usd"]) or 0) < threshold * (1 - ASSUMED_YEARLY_DROP) ** car_age(int(car["year"]), reference_year):
        return 0  # even before depreciation the price is too low for the car to have cost more than the threshold new
    own_words = name_words(car["modification"]) - name_words(car["model"])
    if car["fuel"] == "ev" and not own_words:
        return 0  # an EV without a version in the name: the list usually has only the dearer versions
    brands = BRANDS.get(car["brand"], (car["brand"],))
    model = re.compile(r"(^|[\s(])" + re.escape(car["model"]) + r"($|[\s),])", re.I)
    listed = (row for row in tax_list if row["brand"] in brands and model.search(row["model"]))
    return max((to_int(row["max_age"]) for row in listed if matches(row, car, own_words)), default=0)


def fill_lux_tax(cars, defaults, reference_year):
    """Sets lux_tax_max_age of estimated cars. Cars entered by hand are checked separately."""
    tax_list = read_csv(CATALOG / f"lux_tax_{defaults['law']['luxListYear']}.csv")
    threshold = luxury_threshold(defaults)
    for car in cars:
        if car.is_estimated and car["lux_tax_max_age"] in ("", "0"):
            age = max_age(car, tax_list, car.cc_is_guess, threshold, reference_year)
            if age:
                car["lux_tax_max_age"] = str(age)
