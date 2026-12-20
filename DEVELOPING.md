# Для розробника

Як влаштований код ТачкоМетра і як його змінювати, нічого не зламавши.
Що сайт робить і як оновлювати дані — у [README.md](README.md) і [UPDATING.md](UPDATING.md).
Дизайн-токени (кольори, шрифти, радіуси, кнопки) — у [README.md](README.md#стилі-дизайн-токени), правила поведінки інтерфейсу — у [UX.md](UX.md).

## Коротко

```
make serve    # сайт на http://localhost:8000
make check    # усе, що перевіряє GitHub на кожен PR: довідник, cars.min.json, розрахунок, лінтер скриптів
make build    # після змін у data/catalog/: cars.csv, cars.min.json і мітки версій styles.css/app.js
```

Без `make`: команди — у [Makefile](Makefile), кожна з них — один рядок `python3 …` чи `node …`.
Для сайту, даних і розрахунку потрібні лише Python 3 і Node 22+ (`node --test` з шаблоном файлів; CI бере Python 3.12 і Node 22), без `pip`/`npm install`.
Лінтер (`ruff`) — за бажанням, див. нижче. Лише для перевірок у браузері — `npm ci` (Playwright), `make ui`.

## Середовища й релізи

Дві копії сайту з двох гілок:

| Гілка | Адреса | Що там | Публікує |
|---|---|---|---|
| `develop` | dev.tachkometr.com.ua | усе нове, експерименти | `env-deploy.yml`, Cloudflare Pages |
| `main` | tachkometr.com.ua | прод | `pages.yml`, GitHub Pages |

- **Нова робота:** гілка від `develop` → PR у `develop`. Перевірки (`check.yml`, `ui.yml`) ідуть на кожен PR.
- **Злиття в `develop`:** автозлиття (Enable auto-merge / «merge when ready»). PR зливається сам, щойно зелені `check-ok` і `ui-ok`: їх вимагає правило (ruleset) на `develop`. Гілку підтягувати до свіжого `develop` не треба, лише коли GitHub показує конфлікт. Бот `cars.min.json` (`site-data.yml`) комітить лише в `main`; для dev ці файли перезбирає `env-deploy.yml` під час публікації.
- **Випустити реліз:** перевірити dev.tachkometr.com.ua, потім PR `develop` → `main`. Після злиття `release.yml` ставить тег за датою (`v2026.12.20`, другий того ж дня — `v2026.12.20.2`), створює GitHub Release зі списком PR і перезапускає публікацію, щоб версія з'явилась у підвалі сайту.
- **Термінова правка проду:** гілка `hotfix/…` від `main` → PR у `main` (теж стає релізом), потім той самий коміт — у `develop` (`git cherry-pick`), щоб правка не загубилась.
- У `main` напряму нічого не зливаємо, лише за схемою вище.
- Прод змінюється лише так. Гілка за замовчуванням у репозиторії — `develop`, а GitHub бере `schedule` і `workflow_run` саме з неї, тому щогодинна публікація винесена в `pages-trigger.yml`: він лише запускає `pages.yml --ref main`, тож прод збирається з коду й за версією `pages.yml` з `main`. Правка `pages.yml` на `develop` дійде до проду лише з релізом.
- Сторінки моделей і рейтинг у збірці обов'язкові (на них ведуть «Поділитися» й підвал): якщо збірка впаде, публікація зупиниться й лишиться попередня версія сайту. Картинки для прев'ю — ні: без них сайт публікується з попередженням.

Тестова копія позначена плашкою DEV вгорі сторінки, закрита від пошуковиків (`noindex`, `robots.txt`, `X-Robots-Tag`), а відвідування там або не рахуються, або йдуть в окремий сайт GoatCounter (змінна `GOATCOUNTER_DEV`). Усе це робить `scripts/mark_env.py` під час збірки, у репозиторії нічого не змінюється. Що налаштувати один раз (Cloudflare, DNS) — на початку `env-deploy.yml`.

## Файли

| Що | Де | Як змінюється |
|---|---|---|
| Сайт: розмітка | `index.html` | руками |
| Стилі | `styles.css` | руками |
| Увесь код сайту й розрахунок | `app.js` | руками |
| База авто для сайту | `cars.csv` | **збирається** `scripts/build_cars.py` з `data/catalog/` |
| Стиснута копія бази, яку сайт вантажить першою | `cars.min.json` | **збирається** `scripts/build_site_data.py` (або GitHub Action на `main`) |
| Налаштування, ціни пального, курси, закони | `defaults.json` | руками або `scripts/set_prices.py`, `scripts/popularity.py` |
| Довідник авто (джерело правди) | `data/catalog/*.csv` | руками та скриптами `scripts/ria_*.py`; див. [його README](data/catalog/README.md) |
| Шрифт Archivo | `fonts/` | руками (ліцензія `fonts/OFL.txt`) |
| Іконки, картинка для соцмереж | `favicon*`, `apple-touch-icon.png`, `og-image.png` | руками |
| Застосунок: опис для встановлення й іконки | `manifest.webmanifest`, `icons/` | руками |
| Офлайн-копія сайту (service worker) | `sw.js` | руками; див. «Застосунок» нижче |
| Перевірка розрахунку | `tests/*.test.js`, `tests/lib/`, `tests/fixtures/` | руками; див. [tests/README.md](tests/README.md) |
| Перевірки інтерфейсу в браузері (Playwright) | `tests/ui/`, `playwright.config.js`, `package.json` | руками; див. [tests/ui/README.md](tests/ui/README.md) |
| Схема даних | `data/schema.json`, [data/SCHEMA.md](data/SCHEMA.md) | руками; перевіряє `scripts/validate_data.py` |
| CI | `.github/workflows/check.yml` (дані й розрахунок), `ui.yml` (браузер), `site-data.yml` (перезбирає `cars.min.json`), `pages.yml` (публікує прод на Pages з `main`, зі статистикою для віджета), `pages-trigger.yml` (щогодини й після бота запускає `pages.yml` з `main`), `env-deploy.yml` (dev), `release.yml` (тег і реліз) | руками |
| Що публікується | `scripts/site_files.txt`: лише ці файли (і зібрані `auto/`, `rating/`, `sitemap.xml`, `stats/`) потрапляють на сайт; `data/`, `scripts/`, `tests/` і документація лишаються тільки в репозиторії. Новий файл, який завантажує сторінка, допишіть туди | руками |
| Сторінки моделей для Google і прев’ю в месенджерах (`auto/<модель>/`, картинка `og.png`, `sitemap.xml`) | у репозиторії немає, **збирає** `.github/workflows/pages.yml`: `scripts/build_model_pages.js` (суми з `calc()` з налаштуваннями за замовчуванням), `scripts/render_og_images.js` (Playwright), стиль `model-pages.css` | скриптами; локально: `node scripts/build_model_pages.js --out /tmp/site`. Адреси бере з `modelSlug()` в `app.js`, тож «Поділитися» в картці веде на ту саму сторінку (`auto/<модель>/?car=<id>&s=car`) |
| Рейтинг вартості володіння (`rating/`) | лише на сайті, не в репозиторії | **збирається** `scripts/build_rating.js` у `pages.yml` на кожну публікацію, тож числа завжди за поточними цінами; локально `make rating` |
| Статистика відвідувань для віджета на телефоні | `stats/traffic.json` лише на сайті, не в репозиторії | **збирається** `scripts/goatcounter_stats.py` у `pages.yml` щогодини (потрібен секрет `GOATCOUNTER_KEY`) |

Згенеровані файли (`cars.csv`, `cars.min.json`) руками не редагують. Мітки `?v=…` біля `styles.css` і `app.js`
в `index.html` ставить `scripts/stamp_assets.py` (на `main` — GitHub Action), руками їх теж не міняють: наступна збірка перезапише правку,
а CI впаде на `--check`.

## Як влаштований сайт

Три файли без збірки: GitHub Pages віддає їх як є. `index.html` по черзі:

1. `<head>`: мета-теги, іконки, попереднє завантаження шрифту. Сам шрифт Archivo лежить у `fonts/` (ліцензія OFL) і підключається `@font-face` на початку `styles.css`, без Google Fonts.
2. `<link rel="stylesheet" href="styles.css?v=…">`: усі стилі. Розділи в `styles.css` позначені коментарями
   `/* ---- назва ---- */` (основа, бренд, телефон, правки після аудиту, тур).
3. Маленький `<script>` одразу після `<body>`: до показу сторінки вибирає вкладку з адреси або `localStorage`, щоб не блимало.
4. Розмітка: шапка з вкладками, `<main>` з трьома панелями `#pane-browse` (каталог), `#pane-compare` (порівняння),
   `#pane-settings` (налаштування й «Як ми рахуємо»).
5. `<script src="app.js?v=…">` наприкінці `<body>`, звичайний (не `defer` і не модуль), тож виконується тоді ж,
   коли раніше вбудований. `app.js` — одна функція `(function(){ … })()`, ES5 (`var`, без модулів), щоб працювало й на старих телефонах.
   Розділи позначені коментарями `// ---- назва ----`. Зміст:
   ```
   grep -n '^  // ---- ' app.js
   ```
   Головні: довідники (`FUELS`, `TYPES` …) на початку, `DEFAULTS` (значення за замовчуванням), `calc()` у розділі «model» (розрахунок вартості), «car data» (читання `cars.min.json`/`cars.csv`),
   «persistence» (`localStorage`), «filtering»/«search», «ranking», «charts», «settings», «tabs», «first-visit tour».
6. Останній `<script>`: лічильник відвідувань GoatCounter, лише на `tachkometr.com.ua`.

Дані сайт вантажить сам (`fetch`): спершу `defaults.json` і `cars.min.json`, якщо той недоступний — `cars.csv`.
Тому сайт не відкривається через `file://`, лише через сервер (`make serve`).

### Застосунок (PWA)

Сайт можна встановити як застосунок: на Android і в Chrome/Edge на комп’ютері — кнопкою «Встановити застосунок» у шапці
(вона з’являється, лише коли браузер сам пропонує встановлення, подія `beforeinstallprompt`), у Firefox на Android — через меню ⋮ → «Більше» → «Додати на головний екран», на iPhone і iPad — через
«Поширити → На Початковий екран» (у Safari 26 «Поширити» ховається в меню «•••», у Safari 27 — у меню ≡, підказка це каже) (в обох випадках та сама кнопка показує підказку `#installHint`). Код — розділ «installable app» в `app.js`.

- На телефоні з другого відкриття сайту (не в турі й не поверх картки) один раз з’являється плашка «Встановити ТачкоМетр на телефон?», далі — кожне десяте відкриття після останньої.
- `manifest.webmanifest` — назва, кольори, іконки (`icons/`, одна з них `maskable` з полями для круглих іконок Android) і швидкі переходи до «Порівняння» й «Налаштувань».
- `sw.js` — офлайн-копія. Кожен запит спершу йде в мережу, як і без нього; збережена копія відповідає лише без інтернету.
  Тому після злиття в `main` нова версія з’являється в застосунку під час наступного відкриття з інтернетом, і нічого в `sw.js`
  міняти не треба. Він зберігає сторінку, `styles.css`/`app.js` тієї версії, яку називає сторінка (`?v=…`), `defaults.json`,
  `cars.min.json`, шрифти й іконки. `CACHE` міняють, лише якщо змінився спосіб збереження: стара копія тоді стирається.
- Сторінка, відкрита довго (вкладка чи застосунок у пам’яті), коли повертається на екран (не частіше ніж раз на 30 хв), перевіряє,
  чи змінилися мітки `?v=…` в `index.html` або `ETag` у `defaults.json`/`cars.min.json`, і тоді показує «Вийшла нова версія ТачкоМетра · Оновити».
- Перевірки в браузері (`playwright.config.js`) вимикають service worker, бо він відповідав би замість заглушок `page.route()`;
  `tests/ui/pwa.spec.js` вмикає його для своєї перевірки офлайну.

### Що не можна ламати

- **Хук для тестів.** Наприкінці `app.js` `window.__TM_TEST__({calc, applyBackendDefaults, initDefaults, …})`.
  `tests/lib/model.js` читає `app.js` і запускає його в Node з порожньою заглушкою замість сторінки.
  Якщо перейменовуєте ці функції чи ділите `app.js` на кілька файлів, оновіть і тест.
- **Ключі `localStorage`:** `car-true-cost-v4` (обрані авто й налаштування; старе поле `pick` від прибраної панелі «Що взяти за мої гроші» ігнорується), `car-true-cost-v4-tab`, `car-true-cost-v4-howdone`, `car-true-cost-v4-app` (сайт хоч раз відкривали як встановлений застосунок), `car-true-cost-v4-visits` і `car-true-cost-v4-instnudge` (скільки разів відкривали сайт і чи вже пропонували встановлення).
  Зміна ключа скидає збереження всіх відвідувачів.
- **Адреси розділів** `#browse`, `#compare`, `#settings`, `#how-…`: на них ведуть кнопки «?» і зовнішні посилання.
- **Текст «Як ми рахуємо».** Числа з налаштувань підставляються самі (`data-dv`, `{…}` у підказках), правила словами — ні:
  змінили формулу в `calc()` (`app.js`) — оновіть відповідний розділ `#how-…`.
- **Колонки `cars.csv`.** Перелік і що з них читає сайт — у README. Нову колонку додають у `scripts/build_cars.py`,
  а `build_site_data.py` пакує всі колонки сам.

## Скрипти

Усі скрипти — `python3 scripts/<назва>.py`, лише стандартна бібліотека. Шлях до репозиторію кожен визначає сам,
запускати можна з будь-якої теки.

| Скрипт | Коли |
|---|---|
| `build_cars.py` | після будь-якої зміни в `data/catalog/`; `--check` — у CI |
| `build_site_data.py` | після зміни `cars.csv` (сам запускається з `build_cars.py`); `--check` — у CI |
| `set_prices.py` | щомісяця: пальне, електрика, курси (див. UPDATING.md) |
| `ria_prices.py` | оновлення цін авто з AUTO.RIA; потрібен `RIA_API_KEY`. Після себе запускає `ria_new_years.py`, `build_cars.py` і тест |
| `ria_catalog.py` → `ria_map.py` → `ria_add_missing.py` | поповнення довідника з AUTO.RIA |
| `ria_regen.py` (з `generations_tidy.py`), `ria_new_years.py` | перегрупування моторів RIA; нові роки |
| `popularity.py` | сортування «Популярність» у `defaults.json` |
| `lux_tax_import.py` | раз на рік: перелік авто з податком на розкіш → `data/catalog/lux_tax_РРРР.csv` (див. UPDATING.md) |
| `validate_data.py` | перевірка даних за `data/schema.json`; `--doc` перезбирає `data/SCHEMA.md` |
| `archive/` | одноразові, вже виконані: `catalog_split.py` (розклав `cars.csv` на довідник), `accel_from_autoevolution.py` (0–100), `split_index.py` (виніс стилі й код з `index.html` у `styles.css` і `app.js`). Лишені як історія того, звідки взялися дані |
| `stamp_assets.py` | мітки версій `?v=…` для `styles.css` і `app.js`, щоб браузер не змішав новий `index.html` зі старим кешованим `app.js` |
| `sync.sh` | копіює файли, експортовані з Claude-артефакту, у репозиторій: старий односторінковий `index.html` ділить на три файли, перезбирає `cars.min.json` і мітки версій. `cars.csv` не копіює: він збирається з `data/catalog/`. Нічого не комітить і не пушить: далі гілка й PR |

Кеш AUTO.RIA за замовчуванням — `/mnt/project-files/ria-cache` (змінна `RIA_CACHE`); на іншій машині задайте свою теку.

## Стиль коду

Записано в [.editorconfig](.editorconfig), більшість редакторів підхоплює сам:
UTF-8, `\n`, відступ 2 пробіли в HTML/CSS/JS, 4 — у Python, табуляція — лише в `Makefile`.

- **Мова.** Інтерфейс, документація (`*.md`) і повідомлення комітів — українською. Коментарі й docstring-и в коді
  (`app.js`, `styles.css`, скрипти, тести) — англійською. Українською в коді лишаються тексти для відвідувачів сайту,
  дані (назви поколінь, теги тощо), а також повідомлення скриптів, назви тестів і кроків CI — як у сусідніх рядках.
- **Коміти й PR.** Заголовок у форматі `Розділ: що змінилося для людини` (`Порівняння: …`, `Налаштування: …`, `Дані: …`),
  як в історії `main`. Один PR — одна зміна; `main` одразу йде на сайт.
- **JS** в `app.js`: ES5, як навколо (`var`, `function`), без залежностей і збірки.
- **Форматування `app.js` і `styles.css`** — Prettier (`.prettierrc.json`, рядок до 120 символів): `make format`
  або `npm run format`. CI перевіряє його на кожен PR, тож після правки запустіть форматер.
- **Python**: лише стандартна бібліотека. Форматування — `ruff format scripts` (`make format`), CI перевіряє його на кожен PR.
  `ruff check scripts` (налаштування в `pyproject.toml`) ловить синтаксичні помилки, невизначені імена й невикористані імпорти.

## Перевірки

`make check` запускає те саме, що CI ([check.yml](.github/workflows/check.yml)):

1. `python3 scripts/validate_data.py` — довідник відповідає схемі `data/schema.json`;
1. `python3 scripts/build_cars.py --check` — `cars.csv` відповідає `data/catalog/`;
1. `python3 scripts/build_site_data.py --check` — `cars.min.json` відповідає `cars.csv`;
1. `node --test "tests/*.test.js"` — формули, еталонні авто, увесь каталог, дати й закони в `defaults.json`;
1. `ruff check scripts` і `ruff format --check scripts` — якщо `ruff` встановлено (`pipx install ruff` або `pip install ruff`).

Окремо CI запускає перевірки в браузері (`ui.yml`, Playwright): сценарії на комп’ютері, Android та iPhone; локально — `make ui`.
