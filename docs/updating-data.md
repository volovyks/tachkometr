# Updating the data

After any change: `make build && make check`. The checks warn when prices or the luxury tax list are old.

| When | What | How |
|---|---|---|
| daily | fuel prices, exchange rates | by itself |
| monthly | electricity | `set_prices.py` |
| 1 January | amounts from laws | `law.byYear` in `defaults.json` |
| by 1 February | the luxury tax list | `lux_tax_import.py` |
| when prices age | car prices | `ria_prices.py` |

## How money is kept

The site counts in dollars. What is paid in hryvnias (fuel, electricity, compulsory insurance, the luxury tax, the pension levy bands) keeps its hryvnia amount in `site/defaults.json` and is converted at the rate of the day. Car prices, servicing and repairs are in dollars.

What every key means: [data/SCHEMA.md](../data/SCHEMA.md).

## Daily, by itself

`fuel-prices.yml` runs `scripts/fuel_prices.py`. Fuel is the median of Minfin, Consulting Group A-95 and AUTO.RIA; the rates are from the NBU, with PrivatBank as a spare. A jump over 15% for fuel or 5% for a rate counts only when two sources show it. When no source answers, the run is red and the last good numbers stay.

The result is an artifact, not a commit: the deploys put it over `defaults.json`. Numbers set by hand win until the daily ones are newer.

## Electricity, or everything if the daily run is broken

```
python3 scripts/set_prices.py --show
python3 scripts/set_prices.py --date 2027-01-15 --nbu --a95 79 --diesel 92 --lpg 57
```

Prices are in hryvnias; what is not given stays. `--nbu` takes the rates from the NBU, or give them: `--usd 44.8 --eur 48.1`.
The home tariff of 4.32 UAH is fixed until 30 April 2027: check it in May. Fast stations: the average of the networks.

## 1 January

The site takes the row of `law.byYear` for the current year by itself; the row has to exist:

- `livingWageUah`: the subsistence minimum for able-bodied persons (State Budget Law);
- `minWageUah`: the minimum wage.

Check too: the luxury tax rate (`law.luxTaxUah`), the pension levy exemption of electric cars, the average prices of compulsory insurance (`tariffs.osagoUah`).

The age of a car is counted from the year of `updated`, not from today, so December prices and ages stay together. `set_prices.py` changes `updated`: do it in a new year together with new car prices, and add new cars (rows with `new_price_usd`) of that model year.

## By 1 February: the luxury tax list

The Ministry of Economy publishes it on me.gov.ua: «Перелік легкових автомобілів, які підлягають оподаткуванню транспортним податком».

1. Save it as CSV with the columns `brand,model,max_age,volume,fuel` («до N років» is `max_age` N).
2. `python3 scripts/lux_tax_import.py list.csv YYYY`
3. Set `law.luxListYear` in `defaults.json`.
4. Compare `lux_tax_max_age` in `data/catalog/engines.csv` with the list for the cars entered by hand; the estimated ones are matched by the build.

## Car prices from AUTO.RIA

```
python3 scripts/ria_prices.py --budget 1000              # fetch prices older than 30 days, rebuild, test
python3 scripts/ria_prices.py --budget 300 --dry-run     # only show
python3 scripts/ria_prices.py --offline                  # apply what is in the cache
```

- It needs `RIA_API_KEY`. The cache (`RIA_CACHE`) and the logs (`RIA_PRICE_CHECK`) are in `/mnt/project-files` unless you set other folders.
- A full update is about 4,100 requests; an interrupted run continues from the cache.
- It touches only rows whose price came from AUTO.RIA. Changes over 40% are listed for a check by hand, not applied.
- `build_cars.py` then spreads a model's median price by engine power and evens out depreciation: `split_by_power` and `even_depreciation`.
