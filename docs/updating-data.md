# Updating TachkoMetr data

After any change to the data or the calculation:

```
python3 scripts/build_cars.py      # if anything changed in data/catalog/
python3 scripts/validate_data.py   # format, units and links against data/schema.json (described in data/SCHEMA.md)
node --test "tests/*.test.js"       # calculation tests (see tests/README.md)
```

GitHub runs the same checks itself on every push and PR (`.github/workflows/check.yml`).
The tests print a warning if fuel prices are older than 45 days or the luxury tax list is from last year.

## Every day, by itself: fuel prices and exchange rates

A-95, diesel and LPG come from several sources once a day (`.github/workflows/fuel-prices.yml`, `scripts/fuel_prices.py`):
the average across Ukraine from Minfin's index, from Consulting Group A-95 (published by 24 Канал) and, as a spare, from AUTO.RIA.
Per fuel the price is the median of the sane readings; a reading that moved more than 15% from the last known price is dropped
unless two sources show the same move. A source that is down gives a warning in the run, and the others are enough; if none gives anything,
the run is red and the site keeps the last good prices. The result is the `fuel-prices` artifact, not a commit: the site builds
(production and dev) put it over `site/defaults.json`, together with `pricesDate` and the numbers in `pricesNote`.

The official NBU dollar and euro rates come in the same run: from the NBU API and, as a spare, from PrivatBank's API, which repeats the NBU rate.
A rate that moved more than 5% from the last known one is dropped unless both sources show the same move; if none is left, the last known rate stays.
The rates have their own date (`currency.date`). If only fuel or only the rates have no source, the other is still updated, and the run is red.

The site calculates in dollars. Car prices, repairs and servicing are dollar amounts. What is paid in hryvnias (fuel, electricity, compulsory
insurance, the luxury tax, the pension levy bands) keeps its hryvnia amount in `defaults.json` and is converted at the rate of the day.

`updated` (the reference year for car age) and the hryvnia prices of electricity are not touched: they stay manual, below.
If you set newer prices or rates by hand with `set_prices.py`, they win until the daily ones are newer.

## By hand: electricity (check monthly), or fuel and exchange rates if the daily run is broken

One command; prices in hryvnias, as at the filling station:

```
python3 scripts/set_prices.py --show                                   # what is there now
python3 scripts/set_prices.py --date 2027-01-15 --nbu --a95 79 --diesel 92 --lpg 57
```

`--nbu` takes the dollar and euro rates from the NBU API for that date (needs access to bank.gov.ua; otherwise `--usd 44.8 --eur 48.1`).
Prices not given stay the same in hryvnias (`pricesUah` in `site/defaults.json`). The script updates `updated`,
the rates and the price note; the date on the site («станом на…», «Ціни в Україні на…») comes from there too.

Where to get them: average filling station prices at minfin.com.ua/ua/markets/fuel; home electricity at 4.32 UAH/kWh
is fixed until 30 April 2027 (check in May); fast chargers, the average across networks.

## 1 January: amounts from laws

Nothing breaks by itself: car age is counted from the year in `updated`, not from today's date,
so December prices and the age "as of December" stay consistent.

The site switches to the new year's `law.byYear` row by itself (the pension levy thresholds). The row only has to exist:
- `livingWageUah`: the subsistence minimum for able-bodied persons on 1 January (State Budget Law);
- `minWageUah`: the minimum wage on 1 January (the luxury tax list threshold = 375 minimum wages).

Check at the same time:
- the luxury tax rate (`law.luxTaxUah`, art. 267 of the Tax Code, now 25,000 UAH);
- the EV exemption from the pension levy (currently without an end date);
- the compulsory motor insurance (OSAGO) rates in hryvnias (`tariffs.osagoUah`, average prices in Ukraine; the market is free, they change without a date).

## By 1 February: the luxury tax list

The Ministry of Economy publishes the new list (me.gov.ua, «Перелік легкових автомобілів, які підлягають
оподаткуванню транспортним податком у РРРР році», xlsx).
1. Save the table as CSV with the columns `brand,model,max_age,volume,fuel` (values as in the list; «до N років» → `max_age` N) and convert it to our codes: `python3 scripts/lux_tax_import.py list.csv YYYY` → `data/catalog/lux_tax_YYYY.csv`.
2. In `site/defaults.json`: `law.luxListYear` = YYYY.
3. Hand-entered cars: compare `lux_tax_max_age` in `data/catalog/engines.csv` with the new list.
   `build_cars.py` matches the estimated ones («оцінено за класом», estimated by class) against the list by itself.
4. `python3 scripts/build_cars.py && node --test "tests/*.test.js"`.

## Car prices from AUTO.RIA

```
python3 scripts/ria_prices.py --budget 1000      # fetch the stale ones (older than 30 days) and rebuild everything
python3 scripts/ria_prices.py --offline          # no requests: apply what is already in the cache
python3 scripts/ria_prices.py --budget 300 --dry-run
```

`build_cars.py` then spreads the AUTO.RIA median by engine power (price ~ power^0.45, `split_by_power`) and keeps depreciation within
±1 point for one model, year and fuel (`even_depreciation`): the catalog layers keep the original numbers, `site/cars.csv` gets the results.

Needs `RIA_API_KEY`; the cache is `/mnt/project-files/ria-cache` (the `RIA_CACHE` variable). The script updates only rows
whose price already comes from AUTO.RIA (≈11 thousand, `price_source` in ownership.csv): the median of the model's listings by year and fuel,
from 5 listings. It does not apply changes over 40%, but lists them for a manual check. Then it runs
`ria_new_years.py` (new years, smoothing inversions), `build_cars.py` and the tests by itself. Hand-entered rows (≈6 thousand, AMG, RS,
Performance and so on) are checked separately: the model median is too low for them.

The RIA plan has a request limit (in December 2026 it ran out after ≈11 thousand). A full update is ≈4,100 requests;
an interrupted run continues from the cache.

## A new reference year

Car prices and the reference year go together:
when prices are rebuilt in a new year, set `updated` to the new year (with `set_prices.py`).
Then last year's cars become a year old, and new cars from the showroom (rows with `new_price_usd` of the current year)
need to be added for the new model year, otherwise the site will have no "new" cars.
