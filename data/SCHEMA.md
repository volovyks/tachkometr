# TachkoMetr data schema

_Generated from `data/schema.json` by `python3 scripts/validate_data.py --doc`. Do not edit by hand: change the schema._

TachkoMetr data schema: which files there are, their columns, type, unit, allowed values and where the data comes from. Check: python3 scripts/validate_data.py. The document data/SCHEMA.md is built from this file (--doc).

## Conventions

- CSV: UTF-8 without BOM, comma separator, the first row is the header, LF line endings, a newline at the end of the file. The column order is fixed (as in this schema).
- An empty cell means the value is unknown or does not apply to this car. No placeholder zeros instead of "unknown".
- Numbers with a dot (7.5, not 7,5), no spaces, units or currency signs. The unit is in the column name: _usd (US dollars), _pct (percent, 0–100), _km, _mm, _m, _cc (cm³), _kwh, _s, _per_100km; hp is horsepower.
- Money in CSV is in US dollars; amounts from laws in defaults.json are in hryvnias and have the Uah suffix.
- Dates are YYYY-MM-DD. Years are four digits.
- Lists in one cell are separated by «;» without spaces and without repeats. RIA modification ids in ascending order, in ria_generation_ids the main generation first, gearboxes in the order manual, auto, robot, cvt, none.
- Codes (fuel, body, size, gearbox, drive, range_standard) are Latin from a fixed list; the site makes the Ukrainian labels.
- Text without spaces at the start or end and without double spaces. The apostrophe in Ukrainian words is ’ (U+2019), as on the site.
- Keys (id, engine_id, generation_id, model_key) are lowercase Latin letters, digits and hyphens; car ids are never renamed: saved comparisons and "Share" links point to them.

## Files

| File | What is in it | Source |
|---|---|---|
| `data/catalog/brands.csv` | Brands | our names + AUTO.RIA ids (scripts/ria_map.py) |
| `data/catalog/models.csv` | Models | our names + AUTO.RIA ids (scripts/ria_map.py, ria_add_missing.py) |
| `data/catalog/generations.csv` | Generations (a facelift is not a separate generation) | ours + AUTO.RIA (generations_tidy.py) |
| `data/catalog/engines.csv` | Engine variant in a generation: fuel, displacement, power, specs | by hand (empty source) or from the AUTO.RIA catalog (source=ria); 0–100, length, clearance also from the open autoevolution database |
| `data/catalog/ownership.csv` | Per engine variant: where the price comes from, whether costs were estimated by a rule, a note | by hand or scripts/ria_new_years.py |
| `data/catalog/years.csv` | A model year of an engine: id for the site, price, repairs, new price | prices from AUTO.RIA (scripts/ria_prices.py) or by hand; the rest is ours |
| `data/catalog/lux_tax_2026.csv` | The Ministry of Economy luxury tax list (lux_tax_YYYY.csv for each year), in our codes | me.gov.ua, xlsx «Перелік легкових автомобілів…» → CSV → scripts/lux_tax_import.py |
| `data/catalog/ria/ria_models.csv` | AUTO.RIA catalog cache: models | AUTO.RIA API (scripts/ria_catalog.py), not edited by hand |
| `data/catalog/ria/ria_generations.csv` | AUTO.RIA catalog cache: generations | API AUTO.RIA (scripts/ria_catalog.py) |
| `data/catalog/ria/ria_modifications.csv` | AUTO.RIA catalog cache: modifications (parsed from the name) | AUTO.RIA API (scripts/ria_catalog.py, --reparse without requests) |
| `data/catalog/ria/ria_missing_models.csv` | Report: RIA models missing from the catalog | scripts/ria_map.py |
| `site/cars.csv` | The site's database: one row is one version of one year. Built by scripts/build_cars.py from data/catalog/, not edited by hand | data/catalog/* (build_cars.py fills in depreciation and repairs of estimated rows, displacement, luxury tax) |

## `data/catalog/brands.csv`

Brands.

Key: `brand`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `brand` | text |  |  | Brand as the site shows it (Mercedes, VW, Range Rover) (required) |
| `ria_brand_id` | whole |  | 1… | Brand id on AUTO.RIA |

## `data/catalog/models.csv`

Models.

Key: `model_key`. References: `brand` → `brands.csv`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `model_key` | key |  |  | Model key: brand-model in Latin (skoda-octavia) (required) |
| `brand` | text |  |  | Brand as the site shows it (Mercedes, VW, Range Rover) |
| `model` | text |  |  | Model without the brand (Octavia, 3 Series) |
| `ria_model_id` | whole |  | 1… | Model id on AUTO.RIA |

## `data/catalog/generations.csv`

Generations (a facelift is not a separate generation).

Key: `generation_id`. References: `model_key` → `models.csv`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `generation_id` | key |  |  | Generation key (usually model_key + generation code) (required) |
| `model_key` | key |  |  | Model key: brand-model in Latin (skoda-octavia) |
| `generation` | text |  |  | Generation label: a code (W205, J12) or «N-го покоління (код)» (Nth generation (code)); empty if the model has one generation |
| `year_from` | whole |  | 1950…next year | First model year |
| `year_to` | whole |  | 1950…next year | Last model year; empty means still in production (RIA has no end year) |
| `ria_generation_ids` | list «;» (int) |  |  | AUTO.RIA generation ids that make up ours (a facelift has its own RIA id). The first is the main one |
| `tags` | list «;» |  | `мало даних` | Service tags; «мало даних» (little data) means the model was added from RIA without manual review (does not go to the site) |

## `data/catalog/engines.csv`

Engine variant in a generation: fuel, displacement, power, specs.

Key: `engine_id`. References: `generation_id` → `generations.csv`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `engine_id` | key |  |  | Engine variant key: generation_id--engine (required) |
| `generation_id` | key |  |  | Generation key (usually model_key + generation code) |
| `modification` | text |  |  | Version name within the generation (2.0 TDI, 330i xDrive, 77 kWh) |
| `fuel` | code |  | `petrol`, `diesel`, `lpg`, `hybrid`, `phev`, `ev` | Fuel: petrol, diesel, factory LPG, hybrid (HEV), plug-in hybrid, electric. A mild hybrid (MHEV) is petrol or diesel |
| `body` | code |  | `suv`, `sedan`, `hatch`, `wagon`, `liftback`, `coupe`, `mpv`, `pickup` | Body (convertible and roadster are coupe) |
| `size` | code |  | `small`, `compact`, `mid`, `large`, `offroad` | Size class: affects servicing, tyres and the icon |
| `engine` | text |  |  | Engine and gearbox description for the card («2.0 турбо бензин, 8-ст. автомат») |
| `engine_cc` | whole | cc | 500…9000 | Engine displacement; empty for EVs. Needed for compulsory insurance and servicing |
| `hp` | number | hp | 1…2500 | Power (combined for hybrids) |
| `gearbox` | code |  | `manual`, `auto`, `robot`, `cvt`, `none` | Main gearbox: manual, automatic (torque converter), robotised, CVT, none (EV) |
| `drive` | code |  | `FWD`, `RWD`, `AWD` | Main drive: front, rear, all-wheel |
| `fuel_use_per_100km` | number | l or kWh / 100 km | 1…60 | Official combined consumption: litres for petrol, diesel, lpg, hybrid, phev (on petrol); kWh for ev |
| `phev_kwh_per_100km` | number | kWh / 100 km | 5…50 | Plug-in hybrid: electricity consumption per 100 km (only phev) |
| `phev_electric_share_pct` | number | % | 0…100 | Plug-in hybrid: share of kilometres on electricity per the manufacturer (the site also multiplies by builtIn.phevReal) (only phev) |
| `battery_kwh` | number | kWh | 0.5…250 | Usable battery capacity (only ev, phev, hybrid) |
| `range_km` | whole | km | 10…1200 | Real mixed range of a new car in mild weather (≈ WLTP × 0.82, EPA × 0.9, CLTC × 0.72, NEDC × 0.65) (only ev, phev) |
| `range_official_km` | whole | km | 10…1500 | Official range on the range_standard cycle (only ev, phev) |
| `range_standard` | code |  | `WLTP`, `EPA`, `CLTC`, `NEDC` | The cycle range_official_km was measured on |
| `accel_0_100_s` | number | s | 1.5…60 | Acceleration 0–100 km/h |
| `clearance_mm` | whole | mm | 60…450 | Ground clearance |
| `seats` | whole |  | 1…20 | Number of seats |
| `length_m` | number | m | 2…7.5 | Body length in metres (4.69, not 4690) |
| `lux_tax_max_age` | whole | years | 1…5 | Up to what age the model is on the luxury tax list (the list of year law.luxListYear); empty means not on the list |
| `depreciation_pct_per_year` | number | % per year | 0…40 | By how many percent the car loses value per year (from the AUTO.RIA price ladder or by hand) |
| `gearboxes` | list «;» |  | `manual`, `auto`, `robot`, `cvt`, `none` | All gearboxes of this engine per AUTO.RIA |
| `drives` | list «;» |  | `2WD`, `FWD`, `RWD`, `AWD` | All drives per AUTO.RIA; 2WD means RIA does not say all-wheel, but does not say front or rear either |
| `ria_modification_ids` | list «;» (int) |  |  | AUTO.RIA modification ids the engine is made of |
| `source` | code |  | `ria` | ria means the engine was added automatically from the AUTO.RIA catalog; empty means added and sorted out by hand |

## `data/catalog/ownership.csv`

Per engine variant: where the price comes from, whether costs were estimated by a rule, a note.

Key: `engine_id`. References: `engine_id` → `engines.csv`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `engine_id` | key |  |  | Engine variant key: generation_id--engine (required) |
| `price_source` | code |  | `ria-fuel`, `ria-other-fuel`, `ria-model-year` | Where the price of a row added from AUTO.RIA comes from: ria-fuel is the median of the model's listings by year and fuel (not split by displacement); ria-other-fuel is an estimate from another fuel's price; ria-model-year is the median by model and year. Empty means the price was set by hand. scripts/ria_prices.py updates ria-fuel and ria-model-year prices; the site shows the source in the card |
| `costs_estimated` | code |  | `yes` | yes means depreciation, repairs and consumption were estimated by a rule (class, age, brand), not worked out by hand; the site marks it «оцінка» (estimate). build_cars.py fills in such rows |
| `notes` | text |  |  | A note for the card, for people only: scripts and the site do not parse it |

## `data/catalog/years.csv`

A model year of an engine: id for the site, price, repairs, new price.

Key: `id`. References: `engine_id` → `engines.csv`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `engine_id` | key |  |  | Engine variant key: generation_id--engine (required) |
| `id` | key |  |  | Stable id of a version of a given year for the site. Do not change: saved comparisons point to it (required) |
| `starred` | code |  | `yes` | yes means the car was in the initial comparison list of old saves; otherwise empty |
| `name` | text |  |  | Full name for the site: brand model version (generation) (required) |
| `year` | whole |  | 1950…next year | Model year (required) |
| `price_usd` | whole | $ | 100…5000000 | Current market price of a used car of this year (median of AUTO.RIA listings or by hand) (required) |
| `price_checked` | date |  |  | When the price was checked against listings of exactly this version; empty means an estimate, the site shows «≈» |
| `repairs_usd` | whole | $ per year | 0…50000 | Typical unplanned repairs per year (required) |
| `new_price_usd` | whole | $ | 1000…5000000 | Showroom price of a new car of this model year: a new car (pension levy, −16% in the first year), pricier tyres from $60,000 |
| `overrides` | JSON |  |  | JSON object of values that differ in this year from the engine ({"size": "mid"}). Keys are cars.csv column names |

## `data/catalog/lux_tax_2026.csv`

The Ministry of Economy luxury tax list (lux_tax_YYYY.csv for each year), in our codes.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `brand` | text |  |  | Brand, as in the list |
| `model` | text |  |  | Model, as in the list (spaces normalised) |
| `max_age` | whole | years | 1…5 | Up to how many years the model is on the list |
| `fuel` | code |  | `petrol`, `diesel`, `hybrid`, `mhev`, `phev`, `ev` | Fuel: our codes + mhev (mild hybrid; matches petrol and diesel) |
| `engine_cc` | whole | cc | 500…9000 | Displacement; empty for EVs |
| `fuel_raw` | text |  |  | Fuel in words, as in the list |
| `volume_raw` | text |  |  | Displacement as in the list: litres (2.0) or cc with an asterisk (5203*) |

## `data/catalog/ria/ria_models.csv`

AUTO.RIA catalog cache: models.

Key: `ria_model_id`. Raw data from the source: text stays as in the source.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `ria_model_id` | whole |  | 1… | Model id on AUTO.RIA (required) |
| `ria_brand_id` | whole |  | 1… | Brand id on AUTO.RIA |
| `brand` | text |  |  | Brand as the site shows it (Mercedes, VW, Range Rover) |
| `model` | text |  |  | Model without the brand (Octavia, 3 Series) |

## `data/catalog/ria/ria_generations.csv`

AUTO.RIA catalog cache: generations.

Key: `ria_generation_id`. Raw data from the source: text stays as in the source.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `ria_generation_id` | whole |  | 1… | AUTO.RIA generation id (required) |
| `ria_model_id` | whole |  | 1… | Model id on AUTO.RIA |
| `name` | text |  |  | Generation name on RIA |
| `slug` | text |  |  |  |
| `year_from` | whole |  | 1900…next year | First model year |
| `year_to` | whole |  | 0…next year | 0 means RIA does not say |

## `data/catalog/ria/ria_modifications.csv`

AUTO.RIA catalog cache: modifications (parsed from the name).

Key: `ria_modification_id`. Raw data from the source: text stays as in the source.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `ria_modification_id` | whole |  | 1… | AUTO.RIA modification id (required) |
| `ria_generation_id` | whole |  | 1… | AUTO.RIA generation id |
| `name_raw` | text |  |  | Modification name on RIA |
| `engine_l` | number | l | 0.3…10 | Displacement from the name, litres |
| `power_hp` | number | hp | 1…2500 |  |
| `fuel_guess` | code |  | `petrol`, `diesel`, `hybrid`, `phev`, `electric` | Fuel from the name; electric = our ev |
| `gearbox` | code |  | `manual`, `auto`, `robot`, `cvt` | Main gearbox: manual, automatic (torque converter), robotised, CVT, none (EV) |
| `drive` | code |  | `AWD` | AWD or empty |

## `data/catalog/ria/ria_missing_models.csv`

Report: RIA models missing from the catalog.

Key: `ria_model_id`. Raw data from the source: text stays as in the source.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `ria_model_id` | whole |  | 1… | Model id on AUTO.RIA (required) |
| `brand` | text |  |  | Brand as the site shows it (Mercedes, VW, Range Rover) |
| `model` | text |  |  | Model without the brand (Octavia, 3 Series) |
| `generations` | whole |  | 0… |  |
| `modifications` | whole |  | 0… |  |
| `year_from` | whole |  | 1950…next year | First model year |
| `year_to` | whole |  | 1950…next year | Last model year; empty means still in production (RIA has no end year) |

## `site/cars.csv`

The site's database: one row is one version of one year. Built by scripts/build_cars.py from data/catalog/, not edited by hand.

Key: `id`.

| Column | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `id` | key |  |  | Stable id of a version of a given year for the site. Do not change: saved comparisons point to it (required) |
| `starred` | code |  | `yes` | yes means the car was in the initial comparison list of old saves; otherwise empty |
| `tags` | list «;» |  |  | Search tags separated by «;» |
| `name` | text |  |  | Full name for the site: brand model version (generation) (required) |
| `year` | whole |  | 1950…next year | Model year (required) |
| `fuel` | code |  | `petrol`, `diesel`, `lpg`, `hybrid`, `phev`, `ev` | Fuel: petrol, diesel, factory LPG, hybrid (HEV), plug-in hybrid, electric. A mild hybrid (MHEV) is petrol or diesel (required) |
| `body` | code |  | `suv`, `sedan`, `hatch`, `wagon`, `liftback`, `coupe`, `mpv`, `pickup` | Body (convertible and roadster are coupe) (required) |
| `size` | code |  | `small`, `compact`, `mid`, `large`, `offroad` | Size class: affects servicing, tyres and the icon (required) |
| `price_usd` | whole | $ | 100…5000000 | Current market price of a used car of this year (median of AUTO.RIA listings or by hand) (required) |
| `price_checked` | date |  |  | When the price was checked against listings of exactly this version; empty means an estimate, the site shows «≈» |
| `depreciation_pct_per_year` | number | % per year | 0…40 | By how many percent the car loses value per year (from the AUTO.RIA price ladder or by hand) (required) |
| `fuel_use_per_100km` | number | l or kWh / 100 km | 1…60 | Official combined consumption: litres for petrol, diesel, lpg, hybrid, phev (on petrol); kWh for ev (required) |
| `phev_kwh_per_100km` | number | kWh / 100 km | 5…50 | Plug-in hybrid: electricity consumption per 100 km (only phev) |
| `phev_electric_share_pct` | number | % | 0…100 | Plug-in hybrid: share of kilometres on electricity per the manufacturer (the site also multiplies by builtIn.phevReal) (only phev) |
| `repairs_usd` | whole | $ per year | 0…50000 | Typical unplanned repairs per year (required) |
| `hp` | number | hp | 1…2500 | Power (combined for hybrids) |
| `accel_0_100_s` | number | s | 1.5…60 | Acceleration 0–100 km/h |
| `drive` | code |  | `FWD`, `RWD`, `AWD` | Main drive: front, rear, all-wheel |
| `engine` | text |  |  | Engine and gearbox description for the card («2.0 турбо бензин, 8-ст. автомат») |
| `battery_kwh` | number | kWh | 0.5…250 | Usable battery capacity (only ev, phev, hybrid) |
| `range_km` | whole | km | 10…1200 | Real mixed range of a new car in mild weather (≈ WLTP × 0.82, EPA × 0.9, CLTC × 0.72, NEDC × 0.65) (only ev, phev) |
| `range_official_km` | whole | km | 10…1500 | Official range on the range_standard cycle (only ev, phev) |
| `range_standard` | code |  | `WLTP`, `EPA`, `CLTC`, `NEDC` | The cycle range_official_km was measured on |
| `clearance_mm` | whole | mm | 60…450 | Ground clearance |
| `seats` | whole |  | 1…20 | Number of seats |
| `length_m` | number | m | 2…7.5 | Body length in metres (4.69, not 4690) |
| `notes` | text |  |  | A note for the card, for people only: scripts and the site do not parse it |
| `new_price_usd` | whole | $ | 1000…5000000 | Showroom price of a new car of this model year: a new car (pension levy, −16% in the first year), pricier tyres from $60,000 |
| `engine_cc` | whole | cc | 500…9000 | Engine displacement; empty for EVs. Needed for compulsory insurance and servicing |
| `lux_tax_max_age` | whole | years | 1…5 | Up to what age the model is on the luxury tax list (the list of year law.luxListYear); empty means not on the list |
| `brand` | text |  |  | Brand as the site shows it (Mercedes, VW, Range Rover) (required) |
| `model` | text |  |  | Model without the brand (Octavia, 3 Series) (required) |
| `generation` | text |  |  | Generation label: a code (W205, J12) or «N-го покоління (код)» (Nth generation (code)); empty if the model has one generation |
| `modification` | text |  |  | Version name within the generation (2.0 TDI, 330i xDrive, 77 kWh) |
| `gearbox` | code |  | `manual`, `auto`, `robot`, `cvt`, `none` | Main gearbox: manual, automatic (torque converter), robotised, CVT, none (EV) |
| `ria` | text |  |  | AUTO.RIA ids for the listings link: «brand.model.generation;generation» (built by build_cars.py) |
| `price_source` | code |  | `ria-fuel`, `ria-other-fuel`, `ria-model-year` | Where the price of a row added from AUTO.RIA comes from: ria-fuel is the median of the model's listings by year and fuel (not split by displacement); ria-other-fuel is an estimate from another fuel's price; ria-model-year is the median by model and year. Empty means the price was set by hand. scripts/ria_prices.py updates ria-fuel and ria-model-year prices; the site shows the source in the card |
| `costs_estimated` | code |  | `yes` | yes means depreciation, repairs and consumption were estimated by a rule (class, age, brand), not worked out by hand; the site marks it «оцінка» (estimate). build_cars.py fills in such rows |

## `defaults.json`

site/defaults.json: default settings, fuel prices, exchange rates, amounts from laws and estimate rules. Money is in US dollars unless the key ends in Uah. A key with * is any name.

| Key | Type | Unit | Allowed | What it is |
|---|---|---|---|---|
| `updated` | date |  |  | Date of fuel prices and exchange rates; its year is the reference year for car age (set_prices.py) |
| `pricesDate` | date |  |  | Date of the fuel prices (not older than updated (set_prices.py by hand, or fuel_prices.py in the site build every day) |
| `settings` | object |  |  | Visitor's default settings (they can change them) |
| `settings.km` | number | km per year | 0…200000 |  |
| `settings.years` | number | years | 0.5…30 | Years of ownership |
| `settings.fuelPrice` | number | $ / l | 0.1…10 | A-95 (from pricesUah at the rate) |
| `settings.dieselPrice` | number | $ / l | 0.1…10 |  |
| `settings.lpgPrice` | number | $ / l | 0.1…10 |  |
| `settings.elecPrice` | number | $ / kWh | 0.005…2 | Home electricity |
| `settings.pubPrice` | number | $ / kWh | 0.01…3 | Public fast chargers |
| `settings.homeShare` | number | % | 0…100 | Share of home charging |
| `settings.cityShare` | number | % | 0…100 | Share of city kilometres |
| `settings.svcMode` | code |  | `0`, `1`, `2` | Where serviced: 0 independent shop, 1 dealer, 2 yourself |
| `settings.gbo` | code |  | `0`, `1`, `2` | LPG kit: 0 none, 1 already installed, 2 will install |
| `settings.night` | code |  | `0`, `1` | Night electricity tariff |
| `settings.kasko` | code |  | `0`, `1`, `2` | Comprehensive insurance: 0 none, 1 mini, 2 full |
| `settings.parkMonth` | number | $ per month | 0…5000 | Parking, washing and other costs, the same for every car |
| `pricesNote` | text |  |  | Caption under the prices on the site (set_prices.py) |
| `pricesUah` | object |  |  | The same prices in hryvnias, as at the filling station; set_prices.py computes settings.*Price from them |
| `pricesUah.fuelPrice` | number | UAH / l | 1…500 |  |
| `pricesUah.dieselPrice` | number | UAH / l | 1…500 |  |
| `pricesUah.lpgPrice` | number | UAH / l | 1…500 |  |
| `pricesUah.elecPrice` | number | UAH / kWh | 0.1…100 |  |
| `pricesUah.pubPrice` | number | UAH / kWh | 0.1…100 |  |
| `pricesRemarks` | object |  |  | Remarks shown after electricity prices in pricesNote; set_prices.py drops a remark when its price changes |
| `pricesRemarks.*` | text |  |  |  |
| `builtIn` | object |  |  | Calculation constants the visitor does not change |
| `builtIn.rate` | number | % per year | 0…50 | Deposit yield for lost income |
| `builtIn.swapIce` | number | $ once | 0…10000 | One-off buying costs (re-registration, inspection, minor repairs) |
| `builtIn.swapEv` | number | $ once | 0…10000 | The same for EVs and PHEVs, with home charging |
| `builtIn.refKm` | number | km per year | 1000…100000 | Mileage that servicing and repairs are set for |
| `builtIn.mileSens` | number | p.p. per 10,000 km | 0…20 | Depreciation: + this many percentage points for every 10,000 km above refKm |
| `builtIn.repMult` | number | multiplier | 0…5 | Adjustment of table repairs for shop prices |
| `builtIn.depStep` | number | p.p. per year | 0…5 | How much depreciation drops with each year of age |
| `builtIn.depFloor` | number | % per year | 0…30 | Lower limit of depreciation |
| `builtIn.gboCost` | number | $ once | 0…10000 | LPG kit installation |
| `builtIn.gboCostDI` | number | $ once | 0…10000 | LPG kit installation on direct injection |
| `builtIn.gboUse` | number | % | 0…100 | How much more LPG is used than petrol |
| `builtIn.gboService` | number | $ per year | 0…2000 | LPG kit servicing |
| `builtIn.newFirst` | number | % | 0…60 | Minimum value loss of a new car in the first year |
| `builtIn.nightFactor` | number | multiplier | 0…1 | Night tariff price relative to the day tariff |
| `builtIn.phevReal` | number | multiplier | 0…1 | Real share of PHEV driving on electricity relative to the official figure |
| `builtIn.kaskoMini` | number | $ per year | 0…5000 |  |
| `builtIn.kaskoPct` | number | % of price per year | 0…20 |  |
| `builtIn.minValue` | number | $ | 0…5000 | The lowest value of an old car (scrap and parts, our estimate) |
| `builtIn.repGrow` | number | $ per year per year of age | 0…500 | Growth of repairs with age |
| `builtIn.repGrowEv` | number | $ per year per year of age | 0…500 | The same for electric cars |
| `builtIn.repPremium` | number | multiplier | 1…5 | Growth of repairs for premium brands (estimateRules.servicing.premiumBrands) |
| `builtIn.sellPct` | number | % of price | 0…30 | Losses when selling (haggling, dealers) |
| `builtIn.pensionPct` | list «;» (number) | % of price |  | Pension levy rates for the three bands (law.pensionLivingWages) |
| `builtIn.evExtra` | number | % | 0…100 | Surcharge on official EV consumption (charging losses, heating) |
| `builtIn.dieselReal` | number | % | 0…100 | Surcharge on official consumption of hand-entered diesels (NEDC cycle) |
| `law` | object |  |  | Amounts from laws, in hryvnias |
| `law.note` | text |  |  |  |
| `law.luxListYear` | whole |  | 2020…next year | Year of the luxury tax list (data/catalog/lux_tax_YYYY.csv) |
| `law.luxTaxUah` | number | UAH per year | 0…1000000 | Luxury tax (art. 267 of the Tax Code) |
| `law.pensionLivingWages` | list «;» (number) | subsistence minimums |  | Pension levy band limits |
| `law.byYear` | object |  |  | Amounts on 1 January of each year; the key is the year |
| `law.byYear.*` | object |  |  |  |
| `law.byYear.*.livingWageUah` | number | UAH | 1000…100000 | Subsistence minimum for able-bodied persons |
| `law.byYear.*.minWageUah` | number | UAH | 1000…200000 | Minimum wage |
| `estimateRules` | object |  |  | Cost estimate rules the site applies itself |
| `estimateRules.insurance` | object |  |  | Old insurance rule ($): base + price / pricePer |
| `estimateRules.insurance.base` | number | $ per year | 0… |  |
| `estimateRules.insurance.baseEv` | number | $ per year | 0… |  |
| `estimateRules.insurance.pricePer` | number | $ of price per $1 | 1… |  |
| `estimateRules.servicing` | object |  |  | Scheduled servicing ($ per year at refKm) by class, and multipliers |
| `estimateRules.servicing.small` | number | $ per year | 0… |  |
| `estimateRules.servicing.compact` | number | $ per year | 0… |  |
| `estimateRules.servicing.mid` | number | $ per year | 0… |  |
| `estimateRules.servicing.large` | number | $ per year | 0… |  |
| `estimateRules.servicing.offroad` | number | $ per year | 0… |  |
| `estimateRules.servicing.evSmall` | number | $ per year | 0… |  |
| `estimateRules.servicing.evCompact` | number | $ per year | 0… |  |
| `estimateRules.servicing.evMid` | number | $ per year | 0… |  |
| `estimateRules.servicing.evLarge` | number | $ per year | 0… |  |
| `estimateRules.servicing.premium` | number | multiplier | 0…5 |  |
| `estimateRules.servicing.premiumEv` | number | multiplier | 0…5 |  |
| `estimateRules.servicing.diesel` | number | multiplier | 0…5 |  |
| `estimateRules.servicing.hybrid` | number | multiplier | 0…5 |  |
| `estimateRules.servicing.bigEngine` | number | multiplier | 0…5 |  |
| `estimateRules.servicing.bigEngineCc` | number | cc | 500…9000 | Displacement from which the bigEngine multiplier applies |
| `estimateRules.servicing.premiumBrands` | list «;» (text) |  |  | Brands with pricier servicing and repairs |
| `estimateRules.tyres` | object |  |  | Tyres ($ per year): base + price / pricePer (+ suvExtra for crossovers and pickups) |
| `estimateRules.tyres.base` | number | $ per year | 0… |  |
| `estimateRules.tyres.baseEv` | number | $ per year | 0… |  |
| `estimateRules.tyres.pricePer` | number | $ of price per $1 | 1… |  |
| `estimateRules.tyres.suvExtra` | number | $ per year | 0… |  |
| `estimateRules.osagoUah` | object |  |  | Compulsory insurance (OSAGO) by engine displacement, UAH per year (Kyiv prices) |
| `estimateRules.osagoUah.uptoCc1600` | number | UAH per year | 100…100000 |  |
| `estimateRules.osagoUah.uptoCc2000` | number | UAH per year | 100…100000 |  |
| `estimateRules.osagoUah.uptoCc3000` | number | UAH per year | 100…100000 |  |
| `estimateRules.osagoUah.overCc3000` | number | UAH per year | 100…100000 |  |
| `estimateRules.osagoUah.ev` | number | UAH per year | 100…100000 |  |
| `previousStarred` | list «;» (text) |  |  | Ids of cars that were in the initial comparison before 16.12.2026 (for old saves) |
| `previousStarredNote` | text |  |  |  |
| `currency` | object |  |  |  |
| `currency.default` | code |  | `USD`, `EUR`, `UAH` | Default site currency |
| `currency.rates` | object |  |  | Units of currency per $1 (NBU rate) |
| `currency.rates.USD` | number |  | 1…1 |  |
| `currency.rates.EUR` | number | € per $1 | 0.5…1.5 |  |
| `currency.rates.UAH` | number | UAH per $1 | 10…200 |  |
| `currency.date` | date |  |  | Date of the exchange rates (set_prices.py by hand, or fuel_prices.py in the site build every day) |
| `currency.note` | text |  |  |  |
| `feedbackUrl` | text |  |  | Feedback form |
| `popularity` | object |  |  | Number of the model's listings on AUTO.RIA for the "popular" sort (scripts/popularity.py) |
| `popularity.*` | whole |  | 0… | The key is «Brand\|Model», as in cars.csv |
