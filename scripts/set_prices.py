#!/usr/bin/env python3
"""Updates fuel and electricity prices and exchange rates in defaults.json in one command.

Prices are given in hryvnias, as at the pump; the site keeps them in dollars at the NBU rate.
Whatever is not given stays the same in hryvnias (only converted at the new rate).

  python3 scripts/set_prices.py --date 2027-01-15 --usd 44.80 --eur 48.10 --a95 79 --diesel 92 --lpg 57
  python3 scripts/set_prices.py --date 2027-01-15 --nbu          # rates from the NBU API for that date
  python3 scripts/set_prices.py --show                            # only show the current values in hryvnias

After running: check `git diff site/defaults.json`, run `node --test "tests/*.test.js"`, commit.
"""

import argparse, datetime, json, sys, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"  # the files the site serves
DEFAULTS = SITE / "defaults.json"
# key in defaults.json -> (argument, name in the note, unit)
PRICES = {
    "fuelPrice": ("a95", "А-95", "л"),
    "dieselPrice": ("diesel", "дизель", "л"),
    "lpgPrice": ("lpg", "газ", "л"),
    "elecPrice": ("home_kwh", "домашня електрика", "кВт·год"),
    "pubPrice": ("public_kwh", "публічні швидкі зарядки", "кВт·год"),
}
MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]


def nbu(date, code):
    url = f"https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?valcode={code}&date={date:%Y%m%d}&json"
    with urllib.request.urlopen(url, timeout=20) as r:
        data = json.load(r)
    if not data:
        sys.exit(f"НБУ не дав курсу {code} на {date}")
    return float(data[0]["rate"])


def fmt_uah(x):
    s = f"{x:.2f}".rstrip("0").rstrip(".")
    return s.replace(".", ",")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--date", help="дата цін, РРРР-ММ-ДД (за замовчуванням сьогодні)")
    ap.add_argument("--usd", type=float, help="гривень за 1 долар")
    ap.add_argument("--eur", type=float, help="гривень за 1 євро")
    ap.add_argument("--nbu", action="store_true", help="взяти курси долара й євро з API НБУ на --date")
    for key, (arg, label, unit) in PRICES.items():
        ap.add_argument("--" + arg.replace("_", "-"), dest=arg, type=float, help=f"{label}, грн/{unit}")
    ap.add_argument("--show", action="store_true", help="лише показати поточні ціни в гривнях")
    a = ap.parse_args()

    d = json.loads(DEFAULTS.read_text(encoding="utf-8"))
    rates, st = d["currency"]["rates"], d["settings"]
    old_uah = rates["UAH"]
    # hryvnia prices are the source of truth (pricesUah), so dollar rounding errors do not pile up
    src = d.get("pricesUah") or {}
    uah_now = {k: float(src[k]) if k in src else st[k] * old_uah for k in PRICES}
    if a.show:
        print(f"Дата: {d.get('updated')}, 1 $ = {old_uah} грн, 1 € = {old_uah / rates['EUR']:.2f} грн")
        for k, (arg, label, unit) in PRICES.items():
            print(f"  {label}: {uah_now[k]:.2f} грн/{unit}  (--{arg.replace('_', '-')})")
        return

    date = datetime.date.fromisoformat(a.date) if a.date else datetime.date.today()
    usd, eur = a.usd, a.eur
    if a.nbu:
        usd, eur = usd or nbu(date, "USD"), eur or nbu(date, "EUR")
    usd = usd or old_uah
    eur = eur or old_uah / rates["EUR"]

    new_uah = {k: (getattr(a, arg) if getattr(a, arg) is not None else uah_now[k]) for k, (arg, _, _) in PRICES.items()}
    d["pricesUah"] = {k: new_uah[k] for k in PRICES}
    for k in PRICES:
        st[k] = round(new_uah[k] / usd, 3 if new_uah[k] / usd < 1 else 2)
    rates["UAH"] = round(usd, 2)
    rates["EUR"] = round(usd / eur, 4)
    day = f"{date.day} {MONTHS[date.month - 1]} {date.year}"
    d["currency"]["note"] = f"Офіційний курс НБУ на {day} року"
    d["updated"] = date.isoformat()
    d["pricesNote"] = (
        f"Ціни станом на {day} року в Україні: А-95 близько {fmt_uah(new_uah['fuelPrice'])} грн за літр, "
        f"дизель {fmt_uah(new_uah['dieselPrice'])}, газ {fmt_uah(new_uah['lpgPrice'])}, "
        f"домашня електрика {fmt_uah(new_uah['elecPrice'])} грн/кВт·год, "
        f"публічні швидкі зарядки близько {fmt_uah(new_uah['pubPrice'])} грн/кВт·год, "
        f"за курсом близько {fmt_uah(round(usd, 1))} грн за долар."
    )
    DEFAULTS.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(d["pricesNote"])
    print("Збережено в defaults.json. Перевірте: git diff site/defaults.json && node --test 'tests/*.test.js'")


if __name__ == "__main__":
    main()
