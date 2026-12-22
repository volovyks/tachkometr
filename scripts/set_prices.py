#!/usr/bin/env python3
"""Updates fuel and electricity prices and exchange rates in site/defaults.json in one command.

Prices are given in hryvnias, as at the pump; the site keeps them in dollars at the NBU rate.
Whatever is not given stays the same in hryvnias (only converted at the new rate).

  python3 scripts/set_prices.py --date 2027-01-15 --usd 44.80 --eur 48.10 --a95 79 --diesel 92 --lpg 57
  python3 scripts/set_prices.py --date 2027-01-15 --nbu          # rates from the NBU API for that date
  python3 scripts/set_prices.py --show                            # only show the current values in hryvnias

After running: check `git diff site/defaults.json`, run `node --test "tests/*.test.js"`, commit.
"""

import argparse
import datetime
import json
import sys
import urllib.request

import site_defaults

# key in defaults.json -> (option, name, unit)
PRICES = {
    "fuelPrice": ("--a95", "A-95", "l"),
    "dieselPrice": ("--diesel", "diesel", "l"),
    "lpgPrice": ("--lpg", "LPG", "l"),
    "elecPrice": ("--home-kwh", "home electricity", "kWh"),
    "pubPrice": ("--public-kwh", "public fast chargers", "kWh"),
}


def nbu_rate(date, code):
    url = f"https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode={code}&date={date:%Y%m%d}&json"
    with urllib.request.urlopen(url, timeout=20) as reply:
        data = json.load(reply)
    if not data:
        sys.exit(f"The NBU returned no {code} rate for {date}")
    return float(data[0]["rate"])


def show(defaults):
    rates = defaults["currency"]["rates"]
    print(f"Date: {defaults['updated']}, 1 $ = {rates['UAH']} UAH, 1 € = {rates['UAH'] / rates['EUR']:.2f} UAH")
    for key, (option, label, unit) in PRICES.items():
        print(f"  {label}: {defaults['pricesUah'][key]:.2f} UAH/{unit}  ({option})")


def parse_args():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", type=datetime.date.fromisoformat, default=datetime.date.today(), help="date of the prices, YYYY-MM-DD (default: today)")
    ap.add_argument("--usd", type=float, help="hryvnias per 1 dollar")
    ap.add_argument("--eur", type=float, help="hryvnias per 1 euro")
    ap.add_argument("--nbu", action="store_true", help="take the dollar and euro rates from the NBU API for --date")
    for key, (option, label, unit) in PRICES.items():
        ap.add_argument(option, dest=key, type=float, help=f"{label}, UAH/{unit}")
    ap.add_argument("--show", action="store_true", help="only show the current prices in hryvnias")
    return ap.parse_args()


def main():
    args = parse_args()
    defaults = site_defaults.load()
    if args.show:
        show(defaults)
        return

    old = defaults["currency"]["rates"]
    usd = args.usd or (nbu_rate(args.date, "USD") if args.nbu else old["UAH"])
    eur = args.eur or (nbu_rate(args.date, "EUR") if args.nbu else old["UAH"] / old["EUR"])
    prices = {key: getattr(args, key) for key in PRICES if getattr(args, key) is not None}
    for key in prices:
        defaults["pricesRemarks"].pop(key, None)  # the remark was about the old price
    day = args.date.isoformat()
    defaults["updated"] = day
    site_defaults.set_rates(defaults, usd, eur, day)
    site_defaults.set_prices(defaults, prices, day)
    site_defaults.convert_prices(defaults)
    site_defaults.save(defaults)
    print(defaults["pricesNote"])
    print("Saved to site/defaults.json. Check: git diff site/defaults.json && node --test 'tests/*.test.js'")


if __name__ == "__main__":
    main()
