#!/usr/bin/env python3
"""Writes the "popularity" field to site/defaults.json: {"Brand|Model": number of AUTO.RIA listings}.

The site sorts the catalog by this number when "Популярність" is chosen. No new AUTO.RIA requests are needed:
the numbers come from the price checks already collected (catalog.PRICE_CHECK).
1. log.csv: listings per (id, year, fuel); summed per model, each year+fuel pair once.
2. new_models_prices.csv: listings of a model per year (rows without fuel) for models added from RIA.
A model without data is left out of the field and sorts after all the others.

  python3 scripts/popularity.py
"""

from collections import Counter

import site_defaults
from catalog import PRICE_CHECK, SITE, read_csv, to_int


def model_key(car):
    return car["brand"] + "|" + car["model"]


def count_by_fuel(cars):
    """Listings per model, summed over years and fuels."""
    car_by_id = {car["id"]: car for car in cars}
    listings = {}
    for row in read_csv(PRICE_CHECK / "log.csv"):
        car = car_by_id.get(row["id"])
        if car and row["listings"]:
            key = model_key(car), row["year"], row["fuel"]
            listings[key] = max(listings.get(key, 0), to_int(row["listings"]))
    total = Counter()
    for (model, _, _), n in listings.items():
        total[model] += n
    return total


def count_by_year(cars):
    """Listings per model from the checks without fuel."""
    model_by_ria = {car["ria"].split(".")[1]: model_key(car) for car in cars if car["ria"]}
    total = Counter()
    for row in read_csv(PRICE_CHECK / "new_models_prices.csv"):
        model = model_by_ria.get(row["ria_model_id"])
        if model and not row["fuel_id"]:
            total[model] += to_int(row["listings"])
    return total


def main():
    cars = read_csv(SITE / "cars.csv")
    listings = count_by_fuel(cars) | count_by_year(cars)  # the larger of the two
    defaults = site_defaults.load()
    defaults["popularity"] = dict(sorted(((m, n) for m, n in listings.items() if n > 0), key=lambda x: (-x[1], x[0])))
    site_defaults.save(defaults)
    print(len(defaults["popularity"]), "models of", len({model_key(car) for car in cars}))


if __name__ == "__main__":
    main()
