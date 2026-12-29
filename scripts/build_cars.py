#!/usr/bin/env python3
"""Builds site/cars.csv from the layers in data/catalog/ (see its README).

Cars worked out by hand are taken as they are. For the rest (costs_estimated=yes) depreciation, repairs, engine size
and the luxury tax are estimated here; the arithmetic is in pricing.py.

  python3 scripts/build_cars.py            # rewrites cars.csv and cars.min.json
  python3 scripts/build_cars.py --check    # only checks that cars.csv matches the catalog
"""

import csv
import io
import json
import statistics
import sys
from collections import defaultdict

import build_site_data
import pricing
import site_defaults
from catalog import CATALOG, ENGINE_LITRES, LOW_DATA, RIA, SITE, group_by, read_csv, read_index, split_ids, to_float
from lux_tax import fill_lux_tax

CARS = SITE / "cars.csv"
COLUMNS = """
    id starred tags name year fuel body size price_usd price_checked depreciation_pct_per_year fuel_use_per_100km phev_kwh_per_100km
    phev_electric_share_pct repairs_usd hp accel_0_100_s drive engine battery_kwh range_km range_official_km range_standard clearance_mm
    seats length_m notes new_price_usd engine_cc lux_tax_max_age brand model generation modification gearbox ria price_source costs_estimated
""".split()
AGE_BAND = 3  # years of age compared together
LAST_AGE_BAND = 5  # this one and all the older cars
MIN_CARS_FOR_BAND = 5  # a median of fewer cars says nothing about the others
MIN_CARS_FOR_BRAND = 8
NEAR_POWER = 0.15  # versions within this share of power are nearly the same car


class Car(dict):
    """A cars.csv row and what the build needs to know about it."""

    def __init__(self, row, engine):
        super().__init__({column: row[column] for column in COLUMNS})
        self.engine = engine
        self.cc_is_guess = False

    @property
    def is_estimated(self):
        return self["costs_estimated"] == "yes"

    @property
    def engine_id(self):
        return self.engine["engine_id"]

    @property
    def version_group(self):
        """Versions of one model that differ only in the engine and equipment."""
        return self["brand"], self["model"], self["year"], self["fuel"]

    def number(self, column):
        return to_float(self[column])


def is_premium(name, brands):
    return any(name == brand or (name.startswith(brand) and name[len(brand)] in " ,-/") for brand in brands)


def estimate_depreciation(cars, reference_year):
    """% per year of estimated cars: from the prices of the same engine in neighbouring years, otherwise as similar cars entered by hand."""

    def kind(car):
        return car["fuel"] if car["fuel"] in ("ev", "phev") else "ice"

    def age_band(car):
        return min(pricing.car_age(int(car["year"]), reference_year) // AGE_BAND, LAST_AGE_BAND)

    by_hand = [car for car in cars if not car.is_estimated and car.number("depreciation_pct_per_year")]
    medians = {
        group: statistics.median(car.number("depreciation_pct_per_year") for car in same)
        for group, same in group_by(by_hand, lambda car: (kind(car), age_band(car))).items()
        if len(same) >= MIN_CARS_FOR_BAND
    }

    def typical(car):
        bands = range(age_band(car), -1, -1)
        return next((medians[kind(car), band] for band in bands if (kind(car), band) in medians), pricing.TYPICAL_DEPRECIATION)

    brands = {
        brand: pricing.brand_factor([car.number("depreciation_pct_per_year") / typical(car) for car in same])
        for brand, same in group_by(by_hand, lambda car: car["brand"]).items()
        if len(same) >= MIN_CARS_FOR_BRAND
    }
    estimated = [car for car in cars if car.is_estimated]
    prices = {
        engine: {int(car["year"]): car.number("price_usd") for car in same if car.number("price_usd")}
        for engine, same in group_by(estimated, lambda car: car.engine_id).items()
    }
    for car in estimated:
        drop = pricing.yearly_drop(prices[car.engine_id], int(car["year"]))
        rate = pricing.estimate_depreciation(typical(car) * brands.get(car["brand"], 1), drop)
        car["depreciation_pct_per_year"] = f"{rate:.1f}"


def estimate_repairs(cars, defaults, reference_year):
    premium = defaults["tariffs"]["servicing"]["premiumBrands"]
    for car in cars:
        if car.is_estimated:
            age = pricing.car_age(int(car["year"]), reference_year)
            cost = pricing.estimate_repairs(age, car["fuel"] == "ev", is_premium(car["name"], premium), defaults["tariffs"])
            car["repairs_usd"] = str(cost)


def even_depreciation(cars):
    """One depreciation rate for a model, year and fuel, give or take. The middle is the median of the cars entered by hand, if any."""
    known = [car for car in cars if car.number("depreciation_pct_per_year")]
    for same in group_by(known, lambda car: car.version_group).values():
        by_hand = [car for car in same if not car.is_estimated]
        middle = statistics.median(car.number("depreciation_pct_per_year") for car in by_hand or same)
        for car in same:
            rate = car.number("depreciation_pct_per_year")
            even = pricing.limit_depreciation(rate, middle)
            if even != rate:
                car["depreciation_pct_per_year"] = f"{even:.1f}"


def split_by_power(cars):
    """Spreads the AUTO.RIA median price of a model, year and fuel over its versions by power.

    The median belongs to the version of median power (the lower of the middle two, as listings are mostly weaker versions).
    One factor for all years of an engine, so that prices keep falling with age as in the listings. When the same car of nearly
    the same power is priced by hand, its price is taken instead. Cars priced by hand are left alone.
    Runs after estimate_depreciation(), which needs the listing prices.
    """
    factors, listed, price_of_twin = defaultdict(list), defaultdict(list), {}
    known = [car for car in cars if car.number("price_usd") and car.number("hp")]
    for versions in group_by(known, lambda car: car.version_group).values():
        median_power = statistics.median_low([car.number("hp") for car in versions])
        for car in versions:
            if not car["price_source"].startswith("ria"):
                continue
            hp = car.number("hp")
            factors[car.engine_id].append(pricing.power_factor(hp, median_power))
            listed[car.engine_id].append(car)
            twins = [v for v in versions if not v["price_source"] and v["body"] == car["body"] and abs(v.number("hp") / hp - 1) <= NEAR_POWER]
            if twins:
                twin = min(twins, key=lambda v: abs(v.number("hp") - hp))
                price_of_twin[car["id"]] = pricing.price_at_power(twin.number("price_usd"), twin.number("hp"), hp)
    for engine_id, same in listed.items():
        factor = statistics.median(factors[engine_id])
        for car in same:
            median_price, new_price = car.number("price_usd"), car.number("new_price_usd")
            price = price_of_twin.get(car["id"], median_price * factor)
            if new_price and median_price <= new_price:
                price = min(price, new_price)  # a used car does not cost more than a new one
            car["price_usd"] = str(pricing.round_price(price))


def newer_not_cheaper(cars):
    known = [car for car in cars if car.number("price_usd")]
    for same in group_by(known, lambda car: car.engine_id).values():
        same.sort(key=lambda car: int(car["year"]))
        for car, price in zip(same, pricing.smooth_dips([car.number("price_usd") for car in same])):
            if price is not None:
                car["price_usd"] = str(price)


def fill_engine_cc(cars):
    """Engine displacement for the insurance band and servicing: from the engine's AUTO.RIA modifications, otherwise from its power."""
    litres = {row["ria_modification_id"]: to_float(row["engine_l"], 0) for row in read_csv(RIA / "ria_modifications.csv")}
    for car in cars:
        if car["engine_cc"] or car["fuel"] == "ev":
            continue
        sizes = [litres.get(x, 0) for x in split_ids(car.engine["ria_modification_ids"])]
        sizes = [size for size in sizes if ENGINE_LITRES[0] <= size <= ENGINE_LITRES[1]]
        if sizes:
            car["engine_cc"] = str(round(statistics.median(sizes) * 10) * 100)
        elif car.number("hp"):
            car["engine_cc"] = str(pricing.engine_cc_from_power(car.number("hp"), int(car["year"])))
            car.cc_is_guess = True


def ria_ids(brand_id, model, generation):
    """AUTO.RIA ids for the search link: "brand.model.generation;generation" (empty if the brand or model is missing)."""
    if not brand_id or not model["ria_model_id"]:
        return ""
    return f"{brand_id}.{model['ria_model_id']}.{generation['ria_generation_ids']}"


def assemble():
    """Joins the catalog tables into cars, one per engine and model year."""
    brands = read_index(CATALOG / "brands.csv", "brand")
    models = read_index(CATALOG / "models.csv", "model_key")
    generations = read_index(CATALOG / "generations.csv", "generation_id")
    engines = read_index(CATALOG / "engines.csv", "engine_id")
    ownership = read_index(CATALOG / "ownership.csv", "engine_id")
    cars = []
    for year in read_csv(CATALOG / "years.csv"):
        engine = engines[year["engine_id"]]
        generation = generations[engine["generation_id"]]
        model = models[generation["model_key"]]
        row = {
            **engine,
            **ownership[year["engine_id"]],
            **year,
            "tags": ";".join(tag for tag in split_ids(generation["tags"]) if tag != LOW_DATA),
            "brand": model["brand"],
            "model": model["model"],
            "generation": generation["generation"],
            "ria": ria_ids(brands[model["brand"]]["ria_brand_id"], model, generation),
        }
        if year["overrides"]:
            row.update(json.loads(year["overrides"]))
        cars.append(Car(row, engine))
    return cars


def build():
    """The text of cars.csv."""
    defaults = site_defaults.load()
    reference_year = site_defaults.reference_year(defaults)
    cars = assemble()
    estimate_depreciation(cars, reference_year)
    estimate_repairs(cars, defaults, reference_year)
    even_depreciation(cars)
    split_by_power(cars)
    newer_not_cheaper(cars)
    fill_engine_cc(cars)
    fill_lux_tax(cars, defaults, reference_year)
    text = io.StringIO()
    writer = csv.DictWriter(text, fieldnames=COLUMNS, lineterminator="\n")
    writer.writeheader()
    writer.writerows(cars)
    return text.getvalue()


def main():
    text = build()
    if "--check" in sys.argv:
        if CARS.read_text(encoding="utf-8") != text:
            sys.exit("cars.csv DIFFERS from the build: run python3 scripts/build_cars.py")
        print("cars.csv matches the build")
        return
    CARS.write_text(text, encoding="utf-8")
    print(f"cars.csv: {text.count(chr(10)) - 1} rows")
    build_site_data.write()


if __name__ == "__main__":
    main()
