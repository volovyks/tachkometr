# Car catalog

The source of truth for `site/cars.csv`. The site reads only the built `site/cars.csv`; `scripts/build_cars.py` puts it together.

| File | Row | Source |
|---|---|---|
| `brands.csv` | brand, `ria_brand_id` | our name + AUTO.RIA id |
| `models.csv` | model (`model_key`), `ria_model_id` | our name + AUTO.RIA id |
| `generations.csv` | our generation, years, `ria_generation_ids` (separated by `;`, a facelift has its own RIA id), `tags` | ours + AUTO.RIA ids |
| `engines.csv` | engine variant: fuel, displacement, hp, main gearbox and drive, specs; `gearboxes`, `drives`, `ria_modification_ids` | ours + AUTO.RIA |
| `ownership.csv` | per engine variant: `price_source` (where the price comes from), `costs_estimated` (costs estimated by a rule), notes | ours + `ria_new_years.py` |
| `years.csv` | engine variant + year: the `id` for the site, price, repairs, new price; `overrides` (JSON) for values that differ in that year from the engine variant | AUTO.RIA (prices) + ours |

The columns of every file, units and allowed values are in [`../SCHEMA.md`](../SCHEMA.md) (from the schema `../schema.json`).

How to work:
- changed files here → `python3 scripts/build_cars.py` → commit `site/cars.csv` together with them;
- `python3 scripts/build_cars.py --check` checks that `site/cars.csv` matches the catalog;
- `python3 scripts/validate_data.py` checks the format and links against the schema;
- AUTO.RIA requests: `scripts/ria_catalog.py` (answers are cached in the `RIA_CACHE` folder, outside the repository).

Structure decisions and the plan: the document «Довідник авто ТачкоМетра: план на основі AUTO.RIA» (TachkoMetr car catalog: a plan based on AUTO.RIA).

## Completeness against AUTO.RIA

- `scripts/ria_catalog.py` collects the RIA catalog (models, generations, modifications since 2004) into `data/catalog/ria/`.
- `scripts/ria_map.py` puts RIA ids on our models, generations and engines (empty fields only).
- `scripts/ria_add_missing.py` adds everything we do not have: models, generations tagged `мало даних` (little data) and engines,
  grouped by fuel, displacement and power. `drives`: `2WD` means RIA does not list all-wheel drive.
  It adds no rows to `years.csv`, so `site/cars.csv` changes only when an engine gets a year and a price.

## EV range

- `range_km`: real mixed range (a new car, mild weather). Guide: WLTP × ~0.82, EPA × ~0.9, CLTC × ~0.72, NEDC × ~0.65.
- `range_official_km` + `range_standard`: the official figure and the cycle it was measured on (`WLTP`, `EPA`, `CLTC`, `NEDC`).
- The site works out the winter range itself: `range_km` × 0.7.
- Sources: manufacturer data and open references. EV Database is not used: its terms forbid automated collection.

## Filling in specs (December 2026)

- 0–100, length, ground clearance, displacement and drive from the open autoevolution database (github.com/ilyasozkurt/automobile-models-and-specs, 2024-10 snapshot):
  matched by brand, model, generation year, fuel and power (±4%), median of the matches. Only empty cells were filled.
- Body, class, seats, typical length and clearance for models without data: by hand per model (one value per model).
- Drive without data: from the other engines of the generation, the model or the brand (if ≥80% of the brand's engines have the same drive).
- If the RIA engine grouping changes, regenerate only through `scripts/ria_regen.py`:
  it carries the manual additions (body, dimensions, battery, range, consumption and so on) over to the new ids
  through shared RIA modification ids.

## Fuel from RIA modification names

- `ria_catalog.py --reparse` parses the names in `ria/ria_modifications.csv` again without API requests.
- Diesel: «1.9D», «2.2d», CDTI, CDI, TDI, dCi, HDi, CRDi, DI-D, D-4D, TD4, SDV6, D250 and so on (but not «3d», which is doors, and not D-4S, which is a Toyota petrol engine).
- Plug-in hybrid: Plug-in, PHEV, DM-i/DM-p, REEV, P400e, 300e/300de, e-Hybrid from 180 hp; «Hybrid» on an engine up to 2.1 l from 300 hp (Volvo T8).
- Mild hybrid (Mild Hybrid, MHEV, 48V, Stellantis e-Hybrid below 180 hp) is ordinary petrol or diesel.
- A battery from 45 kWh means an EV (Tesla 90D is not a diesel).
- `ria_regen.py` removes modification ids with a different fuel from the manual engines and recomputes consumption for RIA engines:
  petrol and diesel by displacement and power, hybrid and PHEV by displacement, EV from the battery and the official range (converted to WLTP), otherwise by class.
- `price_checked` (no «≈») is set only for a RIA price for exactly this fuel; estimates from another fuel or from the model and year are shown with «≈».

## Cleaning up RIA rows (`ria_new_years.py`, `tidy()`)

- A generic row («GLC бензин», GLC petrol) is removed if the generation has specific engines with the same fuel in the same year.
- A RIA row without a sub-model prefix is removed if the same engine (generation, fuel, displacement, year) is already among the manual ones.
- The same engine and year in two generations with the same price stays in one, where the year is not at the edge.
- The last year of a generation with a price ≥1.6 times the previous one, when the next generation starts that year, is removed.
- A used car is not more expensive than a new one (the price is capped at the new price, without "checked").
- If a newer year is cheaper by >7%, the neighbouring years get the average price (RIA rows with «≈», manual ones stay checked).
- 0–100 and the new price for RIA rows come from manual engines of the same model, the same fuel and power ±5% (±10% and ±1 year for the price).

## Generations (`generations_tidy.py`, run by `ria_regen.py`)

- The name is «N-го покоління (код)» (Nth generation (code)); if most generations of the model are named by code (E90, W205, XV40), the code alone.
- A facelift is not a separate generation: it merges with the main one (first by the same code, then by number; only neighbours by years and without different codes).
- A RIA generation that started earlier than ours and overlaps less than half is unlinked and becomes its own generation (E46 not in E90).
- Manual edits: Outlander Sport is a separate model, Outlander XL = 2nd generation, Ypsilon Elettrica is 2024+ only.
- `ria_regen.py` repeats the cycle until the catalog stops changing (usually 2–3 passes).
- A missing year of a RIA engine between two existing ones is filled with the average of the neighbours (with «≈»).

## 0–100 from autoevolution

Empty engine 0–100 values were filled from the open autoevolution.com export
(github.com/ilyasozkurt/automobile-models-and-specs, April 2026) by a one-off script, removed since (kept in the git history).
Match: brand and model, year within the generation, power ±5%, the same fuel; for an engine, the median.
On rows that already had a 0–100, the difference averages 1.6%, over 15% in 5% of cases.
