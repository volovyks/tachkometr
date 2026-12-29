"""The price arithmetic of the car catalog: what a car costs in listings, how fast it gets cheaper, what its repairs cost.

Pure functions of numbers, with no files and no catalog rows, so each rule can be read and tested on its own.
What an owner pays per year is worked out from these numbers on the site, in src/js/logic/cost.ts.
"""

import math
import statistics

DEPRECIATION_LIMITS = (4, 15)  # % per year for estimated cars
TYPICAL_DEPRECIATION = 7.5  # % per year when there is nothing to compare with
DEPRECIATION_SPREAD = 1.0  # versions of one model, year and fuel differ by no more than this many points from the middle
BRAND_FACTOR_LIMITS = (0.85, 1.2)
OWN_DROP_LIMITS = (0.6, 1.6)  # how far a car's own listings may move it from what is typical

TREND_YEARS = 4  # a price trend is drawn through the model years this close to the car's
TREND_MIN_PRICES = 3
TREND_MIN_SPAN = 3  # years between the oldest and the newest of them
TREND_TRUSTED_PRICES = 5  # with this many prices the trend is trusted as far as they lie on one line

POWER_EXPONENT = 0.45  # price ~ power^0.45: the median over 637 pairs of hand-priced versions of one model, year and fuel
POWER_FACTOR_LIMITS = (0.4, 1.6)

NEW_CAR_REPAIRS = 250  # $ per year for a car of age 0; the growth per year of age is in site/defaults.json (repairsGrowth, repairsGrowthEv)
NEW_EV_REPAIRS = 220

LUXURY_MIN_WAGES = 375  # the luxury tax list starts at this many minimum wages

EV_USE_BY_SIZE = {"small": 15.0, "compact": 16.5, "mid": 18.0, "large": 21.0, "offroad": 23.0}  # kWh/100 km
TO_WLTP = {"WLTP": 1.0, "EPA": 0.9 / 0.82, "CLTC": 0.72 / 0.82, "NEDC": 0.65 / 0.82}  # range by other cycles, see data/catalog/README.md


def clamp(x, low, high):
    return min(max(x, low), high)


def round_price(price):
    """Car prices are kept in whole hundreds of dollars."""
    return int(round(price / 100) * 100)


def car_age(year, reference_year):
    return max(reference_year - year, 0)


# ---- depreciation ----


def yearly_drop(price_by_year, year):
    """(% per year, trust 0…1) from prices of one engine in neighbouring model years, or None when they say too little.

    A straight line through the logarithms of prices of the model years around the car's.
    The smoother the prices and the more of them, the higher the trust.
    """
    points = [(y, math.log(price)) for y, price in price_by_year.items() if abs(y - year) <= TREND_YEARS]
    if len(points) < TREND_MIN_PRICES or max(y for y, _ in points) - min(y for y, _ in points) < TREND_MIN_SPAN:
        return None
    mid_year = sum(y for y, _ in points) / len(points)
    mid_log = sum(log for _, log in points) / len(points)
    year_spread = sum((y - mid_year) ** 2 for y, _ in points)
    log_spread = sum((log - mid_log) ** 2 for _, log in points)
    slope = sum((y - mid_year) * (log - mid_log) for y, log in points) / year_spread
    rate = (1 - math.exp(-slope)) * 100  # the price grows with the model year, so the car gets cheaper with age
    if rate <= 0:
        return None
    fit = slope * slope * year_spread / log_spread if log_spread > 0 else 0
    return rate, fit * min(1, (len(points) - 2) / (TREND_TRUSTED_PRICES - 2))  # any two prices lie on one line


def estimate_depreciation(typical, drop):
    """% per year: the car's own listing prices (yearly_drop) as far as they can be trusted, otherwise what is typical for such cars."""
    rate = typical
    if drop:
        own, trust = drop
        low, high = OWN_DROP_LIMITS
        rate = trust * clamp(own, typical * low, typical * high) + (1 - trust) * typical
    return clamp(rate, *DEPRECIATION_LIMITS)


def brand_factor(ratios):
    """How much faster or slower a brand gets cheaper: the median ratio of its cars to typical ones."""
    return clamp(statistics.median(ratios), *BRAND_FACTOR_LIMITS)


def limit_depreciation(rate, middle):
    """Bigger differences between versions come from too few listings, not from the engine."""
    return clamp(rate, middle - DEPRECIATION_SPREAD, middle + DEPRECIATION_SPREAD)


# ---- repairs ----


def estimate_repairs(age, is_ev, is_premium, rules):
    """$ per year at the usual mileage; rules is tariffs of site/defaults.json, which the site uses to grow repairs with age."""
    cost = NEW_EV_REPAIRS + rules["repairsGrowthEv"] * age if is_ev else NEW_CAR_REPAIRS + rules["repairsGrowth"] * age
    if is_premium:
        cost *= rules["repairsPremiumFactor"]
    return int(round(cost / 5) * 5)


# ---- car prices ----


def power_factor(power, median_power):
    """How a version's price differs from the median listing: AUTO.RIA gives one price for a model, year and fuel, whatever the engine."""
    return clamp((power / median_power) ** POWER_EXPONENT, *POWER_FACTOR_LIMITS)


def price_at_power(price, power, other_power):
    """The price of the same car with a slightly different engine."""
    return price * (other_power / power) ** POWER_EXPONENT


def smooth_dips(prices, tolerance=0.0):
    """Prices of one engine from the oldest model year to the newest: a newer car is never cheaper than an older one.

    A newer year that is cheaper by more than the tolerance is averaged with its older neighbours.
    Returns None for a price that stays as it is.
    """
    blocks = []  # neighbouring prices to average
    for price in prices:
        blocks.append([price])
        while len(blocks) > 1 and statistics.fmean(blocks[-1]) < statistics.fmean(blocks[-2]) * (1 - tolerance):
            newer = blocks.pop()
            blocks[-1] += newer
    smooth = []
    for block in blocks:
        smooth += [round_price(statistics.fmean(block))] * len(block) if len(block) > 1 else [None]
    return smooth


def price_between(older, newer):
    """A model year without listings between two years that have them."""
    return round_price(math.sqrt(older * newer))


def fuel_price_ratios(price, fuel_ids, min_pairs=20):
    """{(fuel, other fuel): typical price ratio} from models that have both; price is {(model, year, fuel): $}."""
    ratios = {}
    for fuel in fuel_ids:
        for other in fuel_ids:
            pairs = [price[m, y, fuel] / p for (m, y, f), p in price.items() if f == other and fuel != other and (m, y, fuel) in price]
            if len(pairs) >= min_pairs:
                ratios[fuel, other] = statistics.median(pairs)
    return ratios


def luxury_threshold(defaults):
    """Average price in dollars from which a model gets on the luxury tax list of its year."""
    law = defaults["law"]
    return LUXURY_MIN_WAGES * law["byYear"][str(law["luxListYear"])]["minWageUah"] / defaults["currency"]["rates"]["UAH"]


# ---- consumption and engine size, when the source does not give them ----


def rated_use(fuel, litres, hp, typical):
    """Rated consumption of a combustion engine, l/100 km, from its size and power; litres and hp are 0 when unknown.
    For a plug-in hybrid, petrol with a flat battery."""
    if fuel == "petrol" and litres:
        return 5.0 + 2.2 * litres + (max(hp - 150 * litres, 0) * 0.01 if hp else 0)
    if fuel == "diesel" and litres:
        return 3.6 + 1.5 * litres
    if fuel == "hybrid" and litres:
        return 2.0 + 1.0 * litres + 0.006 * hp if hp else 2.6 + 1.3 * litres
    if fuel == "phev" and litres:
        return 3.5 + 1.6 * litres
    by_power = {"petrol": (4.5, 0.02), "diesel": (3.5, 0.013), "hybrid": (3.0, 0.01)}
    if fuel in by_power and hp:
        base, per_hp = by_power[fuel]
        return base + per_hp * hp
    return typical[fuel]


def rated_ev_use(battery_kwh, range_km, cycle, size, typical):
    """kWh/100 km from the battery and the official range, otherwise by car class."""
    if battery_kwh and range_km:
        wltp = range_km * TO_WLTP.get(cycle, 1.0)
        return clamp(battery_kwh / wltp * 100 * 1.1, 13.0, 30.0)  # +10%: WLTP counts from the socket
    return EV_USE_BY_SIZE.get(size, typical)


def engine_cc_from_power(hp, year):
    """~85 hp per litre for engines from 2010 (turbo), ~70 for older ones. Enough for the insurance band and servicing."""
    litres = clamp(hp / (85 if year >= 2010 else 70), 1.0, 6.5)
    return round(litres * 10) * 100
