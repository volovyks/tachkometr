"""site/defaults.json: default settings, laws, fuel prices and rates. Reading, writing and the hryvnia prices in it."""

import datetime
import json

from catalog import SITE

DEFAULTS = SITE / "defaults.json"
MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]


def load(path=DEFAULTS):
    return json.loads(path.read_text(encoding="utf-8"))


def save(defaults, path=DEFAULTS):
    path.write_text(json.dumps(defaults, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def reference_year(defaults=None):
    """The year car prices are from: car age is counted from it, not from today."""
    return int((defaults or load())["updated"][:4])


def day_text(iso_date):
    """2026-12-16 -> 16 грудня 2026"""
    day = datetime.date.fromisoformat(iso_date)
    return f"{day.day} {MONTHS[day.month - 1]} {day.year}"


def uah_text(amount):
    """4.320 -> 4,32"""
    return f"{amount:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def set_rates(defaults, usd, eur, iso_date):
    """Official rates in hryvnias per dollar and per euro."""
    currency = defaults["currency"]
    currency["rates"]["UAH"] = round(usd, 4)
    currency["rates"]["EUR"] = round(usd / eur, 4)
    currency["date"] = iso_date
    currency["note"] = f"Офіційний курс НБУ на {day_text(iso_date)} року"


def set_prices(defaults, prices_uah, iso_date):
    """Fuel and electricity prices in hryvnias. Prices that are not given stay the same in hryvnias."""
    defaults["pricesUah"].update(prices_uah)
    defaults["pricesDate"] = iso_date


def convert_prices(defaults):
    """The site calculates in dollars: brings the dollar prices and the note under them in line with the hryvnia prices and the rate."""
    uah, rate = defaults["pricesUah"], defaults["currency"]["rates"]["UAH"]
    for key, price in uah.items():
        defaults["settings"][key] = round(price / rate, 4)  # 4 digits, so 78 UAH is shown as 78 again
    remarks = defaults["pricesRemarks"]
    text = {key: uah_text(price) for key, price in uah.items()}
    remark = {key: f" ({remarks[key]})" if key in remarks else "" for key in uah}
    defaults["pricesNote"] = (
        f"Ціни станом на {day_text(defaults['pricesDate'])} року в Україні: А-95 близько {text['fuelPrice']} грн за літр, "
        f"дизель {text['dieselPrice']}, газ {text['lpgPrice']}, домашня електрика {text['elecPrice']} грн/кВт·год{remark['elecPrice']}, "
        f"публічні швидкі зарядки близько {text['pubPrice']} грн/кВт·год{remark['pubPrice']}, "
        f"за курсом близько {uah_text(round(rate, 1))} грн за долар."
    )
