# Довідник авто

Джерело правди для `cars.csv`. Сайт читає лише зібраний `cars.csv`; його складає `scripts/build_cars.py`.

| Файл | Рядок | Звідки |
|---|---|---|
| `brands.csv` | марка, `ria_brand_id` | наша назва + id AUTO.RIA |
| `models.csv` | модель (`model_key`), `ria_model_id` | наша назва + id AUTO.RIA |
| `generations.csv` | наше покоління, роки, `ria_generation_ids` (через `;`, рестайлінг у RIA окремим id), `tags` | наше + id AUTO.RIA |
| `engines.csv` | варіант мотора: паливо, об'єм, к.с., основні коробка й привід, характеристики; `gearboxes`, `drives`, `ria_modification_ids` | наше + AUTO.RIA |
| `ownership.csv` | страховка, сервіс, шини, нотатки на варіант мотора | наше |
| `years.csv` | варіант мотора + рік: `id` для сайту, ціна, ремонти, нова ціна; `overrides` (JSON) для значень, що в цьому році відрізняються від варіанта мотора | AUTO.RIA (ціни) + наше |

Як працювати:
- змінили файли тут → `python3 scripts/build_cars.py` → закомітьте `cars.csv` разом із ними;
- `python3 scripts/build_cars.py --check` перевіряє, що `cars.csv` відповідає довіднику;
- запити до AUTO.RIA: `scripts/ria_catalog.py` (кеш у `data/catalog/cache/`, не комітиться).

Рішення про структуру й план: документ «Довідник авто ТачкоМетра: план на основі AUTO.RIA».
