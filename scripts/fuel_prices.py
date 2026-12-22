#!/usr/bin/env python3
"""Daily average fuel prices across Ukraine (A-95, diesel, LPG) and the NBU dollar and euro rates, for the site build.

The GitHub Action .github/workflows/fuel-prices.yml runs `fetch` once a day and keeps the result as the fuel-prices artifact;
the site builds (pages.yml for production, env-deploy.yml for dev) run `apply` on it. Nothing is committed: the repository
keeps the prices set by hand with set_prices.py, and the build puts the day's prices over them.

  python3 scripts/fuel_prices.py fetch --out fuel-prices.json [--prev old.json]   # ask the sources, write the day's prices
  python3 scripts/fuel_prices.py apply fuel-prices.json                           # put them into site/defaults.json (the build's copy)

How the price is chosen, for each fuel separately:
  1. every source gives its average across Ukraine (in hryvnias per litre, with excise and VAT);
  2. a reading is dropped if it is not a sane number (20..200 UAH) or moved more than MAX_JUMP from the last known price
     (a changed page layout or a parse error, not a real price move);
  3. the price is the median of the readings left (with two sources, their mean);
  4. if no reading is left (every source is down or rejected), the last known price stays: from --prev, otherwise from defaults.json.
A source that is down only gives a warning: the others are enough. `fetch` exits with an error only when no source gave anything,
so that GitHub shows a red run and sends an email; the builds then keep the last good prices.

The official NBU rates follow the same rules: the NBU API, and PrivatBank's API (it repeats the NBU rate) as a spare; a rate is dropped
if it is not sane or moved more than MAX_RATE_JUMP from the last known one, unless both sources show the same move; if none is left,
the last known rate stays. A missing rate never holds back the fuel prices, and the other way round.

`apply` puts in the fuel prices and the rates, each only if newer than in defaults.json, and converts every hryvnia price (fuel and
electricity) to dollars at that rate: the site calculates in dollars. Amounts from laws and compulsory insurance stay in hryvnias in
defaults.json, and the site converts them at the same rate. It also updates pricesDate, currency.date and the numbers in the notes.
It does not touch `updated`: that year is the reference year for car age and changes only with car prices.
If defaults.json already has newer prices (set by hand), they win.
"""

import argparse
import datetime
import html.parser
import json
import os
import re
import statistics
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULTS = ROOT / "site" / "defaults.json"
FUELS = ("fuelPrice", "dieselPrice", "lpgPrice")  # keys in defaults.json: A-95, diesel, LPG
LABELS = {"fuelPrice": "А-95", "dieselPrice": "дизель", "lpgPrice": "газ"}
SANE = (20.0, 200.0)  # UAH per litre
MAX_JUMP = 0.15  # a day-to-day move larger than this is a parse error, not the market
DISAGREE = 0.04  # sources further apart than this get a warning in the run summary (the median is still used)
MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

RATE_CODES = ("USD", "EUR")
RATE_SANE = {"USD": (20.0, 200.0), "EUR": (20.0, 250.0)}  # UAH per unit
MAX_RATE_JUMP = 0.05  # the official rate moves by a fraction of a percent a day
RATE_AGREE = 0.005  # two sources of one official rate must show the same number

NUM = r"(\d{2,3}[.,]\d{1,2})"
DATE = r"(?P<d>\d{2})\.(?P<m>\d{2})\.(?P<y>\d{4})"
ISO = r"(?P<y>\d{4})-(?P<m>\d{2})-(?P<d>\d{2})"
A = "[АA]"  # Cyrillic or Latin A in "А-95"
# Each source: page, the date of its data, and one pattern per fuel on the page text (tags stripped, spaces collapsed).
SOURCES = {
    # Minfin's own index: «Середні ціни на пальне по Україні на 18.12.2026», rows «Бензин А-95 | 77,35 | -0,36 | -0,46%»
    "minfin": {
        "name": "Мінфін (index.minfin.com.ua)",
        "url": "https://index.minfin.com.ua/ua/markets/fuel/",
        "date": r"по Україні на " + DATE,
        "fuels": {
            "fuelPrice": rf"Бензин {A}-?95(?!\s*(?:преміум|\+))\s+{NUM}",
            "dieselPrice": rf"Дизельне паливо\s+{NUM}",
            "lpgPrice": rf"Газ автомобільний\s+{NUM}",
        },
    },
    # Consulting Group A-95 (an independent fuel market analyst), published by 24 Канал: «А-95 77,35₴ -0.36 Знизилась», «Оновлено:18.12.2026»
    "a95": {
        "name": "Консалтингова група А-95 (24tv.ua/fuel)",
        "url": "https://24tv.ua/fuel/",
        "date": r"Оновлено:?\s*" + DATE,
        "fuels": {
            "fuelPrice": rf"{A}-?95(?!\s*\+)\s+{NUM}\s*₴",
            "dieselPrice": rf"ДП\s+{NUM}\s*₴",
            "lpgPrice": rf"Автогаз\s+{NUM}\s*₴",
        },
    },
    # AUTO.RIA: «Середня ціна на пальне в Україні, грн/л», «Інформація оновлена 2026-12-14»; cites Minfin and lags a day or two,
    # so it is a spare in case both pages above are down, not a third opinion (the median keeps it from outvoting them).
    "ria": {
        "name": "AUTO.RIA (auto.ria.com/uk/toplivo)",
        "url": "https://auto.ria.com/uk/toplivo/",
        "after": "Середня ціна на пальне в Україні",
        "date": r"оновлена\s*" + ISO,
        "fuels": {
            "fuelPrice": rf"{A}-?95(?!\s*\+)\s+{NUM}",
            "dieselPrice": rf"ДП\s+{NUM}",
            "lpgPrice": rf"Газ\s+{NUM}",
        },
    },
}


class _Text(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts, self._skip = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript"):
            self._skip += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript") and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def page_text(raw):
    p = _Text()
    p.feed(raw)
    t = " ".join(p.parts).replace("\xad", "").replace("\xa0", " ").replace("\u2011", "-").replace("\u2013", "-")
    return re.sub(r"\s+", " ", t)


def parse(key, text):
    """Readings of one source from its page text: ({fuel: UAH}, data date or None)."""
    src = SOURCES[key]
    m = re.search(src["date"], text)
    date = None
    if m:
        try:
            date = datetime.date(int(m["y"]), int(m["m"]), int(m["d"])).isoformat()
        except ValueError:
            pass
    if src.get("after"):
        i = text.find(src["after"])
        if i < 0:
            return {}, date
        text = text[i:]
    out = {}
    for fuel, pat in src["fuels"].items():
        m = re.search(pat, text)
        if m:
            out[fuel] = float(m.group(1).replace(",", "."))
    return out, date


def fetch_text(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "uk,en;q=0.5"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return page_text(r.read().decode(r.headers.get_content_charset() or "utf-8", "replace"))


def parse_nbu(data):
    """[{"cc": "USD", "rate": 45.33, "exchangedate": "22.12.2026"}, …] -> ({code: UAH}, date)"""
    rows = {x["cc"]: x for x in data if x.get("cc") in RATE_CODES}
    day = next((x["exchangedate"] for x in rows.values() if x.get("exchangedate")), None)
    return {c: float(x["rate"]) for c, x in rows.items()}, iso_day(day)


def parse_privat(data):
    """{"date": "22.12.2026", "exchangeRate": [{"currency": "USD", "saleRateNB": 45.33, …}, …]} -> ({code: UAH}, date)"""
    rows = {x.get("currency"): x for x in data.get("exchangeRate", [])}
    return {c: float(rows[c]["saleRateNB"]) for c in RATE_CODES if rows.get(c, {}).get("saleRateNB")}, iso_day(data.get("date"))


def iso_day(text):
    """22.12.2026 -> 2026-12-22"""
    m = re.fullmatch(DATE, text or "")
    return f"{m['y']}-{m['m']}-{m['d']}" if m else None


# the first source that gives a sane rate wins: both publish the same official number
RATE_SOURCES = {
    "nbu": {
        "name": "НБУ (bank.gov.ua)",
        "url": "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?date={d:%Y%m%d}&json",
        "parse": parse_nbu,
    },
    "privat": {
        "name": "ПриватБанк, курс НБУ (api.privatbank.ua)",
        "url": "https://api.privatbank.ua/p24api/exchange_rates?json&date={d:%d.%m.%Y}",
        "parse": parse_privat,
    },
}


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def last_rates(prev_path):
    """The last good rates in UAH per unit and their date: the previous artifact, otherwise defaults.json."""
    if prev_path and Path(prev_path).is_file():
        try:
            p = json.loads(Path(prev_path).read_text(encoding="utf-8"))
            if all(isinstance(p["rates"].get(c), (int, float)) for c in RATE_CODES):
                return p["rates"], p.get("ratesDate")
        except (ValueError, KeyError, TypeError, AttributeError):
            pass
    d = json.loads(DEFAULTS.read_text(encoding="utf-8"))
    r = d["currency"]["rates"]
    return {"USD": r["UAH"], "EUR": round(r["UAH"] / r["EUR"], 4)}, d["currency"].get("date") or d.get("updated")


def combine_rates(readings, prev, prev_date, today):
    """readings: {source: ({code: UAH}, date)}. Both rates come from one source and one day. Returns (rates, date, source or None, warnings)."""
    warns, jumped = [], {}
    for key, (vals, date) in readings.items():
        if any(c not in vals for c in RATE_CODES):
            warns.append(f"курс, {key}: немає долара або євро")
        elif not all(RATE_SANE[c][0] <= vals[c] <= RATE_SANE[c][1] for c in RATE_CODES):
            warns.append(f"курс, {key}: {vals} поза межами")
        elif date and date > today:
            warns.append(f"курс, {key}: дата {date} ще не настала")
        elif any(abs(vals[c] / prev[c] - 1) > MAX_RATE_JUMP for c in RATE_CODES):
            jumped[key] = vals
        else:
            return {c: vals[c] for c in RATE_CODES}, date or today, key, warns
    # a big move is believed only when two sources show it together
    if len(jumped) >= 2 and all(max(v[c] for v in jumped.values()) / min(v[c] for v in jumped.values()) - 1 <= RATE_AGREE for c in RATE_CODES):
        key = next(iter(jumped))
        return {c: jumped[key][c] for c in RATE_CODES}, readings[key][1] or today, key, warns
    warns += [f"курс, {k}: {v} відрізняється від останнього {prev} більш ніж на {MAX_RATE_JUMP:.0%}" for k, v in jumped.items()]
    warns.append(f"курс: жодне джерело не підійшло, лишається останній {prev} ({prev_date})")
    return prev, prev_date, None, warns


def fetch_rates(prev_path, today):
    readings, failed = {}, []
    for key, src in RATE_SOURCES.items():
        try:
            readings[key] = src["parse"](fetch_json(src["url"].format(d=datetime.date.fromisoformat(today))))
        except Exception as e:  # as with fuel: one source down must not stop the others
            failed.append(f"джерело курсу {key}: {type(e).__name__}: {e}")
    prev, prev_date = last_rates(prev_path)
    rates, date, used, warns = combine_rates(readings, prev, prev_date, today)
    return {"rates": rates, "ratesDate": date, "ratesSource": used}, failed + warns, readings


def last_known(prev_path):
    """The last good prices: the previous artifact if there is one, otherwise defaults.json."""
    if prev_path and Path(prev_path).is_file():
        try:
            p = json.loads(Path(prev_path).read_text(encoding="utf-8"))
            if all(isinstance(p["prices"].get(f), (int, float)) for f in FUELS):
                return p["prices"], p.get("date"), "попередній запуск"
        except (ValueError, KeyError, TypeError):
            pass
    d = json.loads(DEFAULTS.read_text(encoding="utf-8"))
    return {f: float(d["pricesUah"][f]) for f in FUELS}, d.get("pricesDate") or d.get("updated"), "defaults.json"


def combine(readings, prev, today):
    """readings: {source: ({fuel: UAH}, date)}. Returns (prices, date, notes, warnings)."""
    prices, notes, warns, dates = {}, {}, [], []
    for fuel in FUELS:
        ok, jumped, dropped = {}, {}, []
        for key, (vals, date) in readings.items():
            v = vals.get(fuel)
            if v is None:
                dropped.append(f"{key}: немає на сторінці")
            elif not SANE[0] <= v <= SANE[1]:
                dropped.append(f"{key}: {v} поза межами {SANE}")
            elif abs(v / prev[fuel] - 1) > MAX_JUMP:
                jumped[key] = v
            else:
                ok[key] = v
        # a big move is believed only when at least two sources show it together (a real market move, or a long outage)
        if len(jumped) >= 2 and max(jumped.values()) / min(jumped.values()) - 1 <= DISAGREE and not ok:
            ok, jumped = jumped, {}
        for key, v in jumped.items():
            dropped.append(f"{key}: {v} відрізняється від останньої {prev[fuel]} більш ніж на {MAX_JUMP:.0%}")
        dates += [readings[k][1] for k in ok if readings[k][1]]
        if ok:
            prices[fuel] = round(statistics.median(ok.values()), 2)
            lo, hi = min(ok.values()), max(ok.values())
            if hi / lo - 1 > DISAGREE:
                warns.append(f"{LABELS[fuel]}: джерела розходяться ({ok}), взято медіану {prices[fuel]}")
        else:
            prices[fuel] = prev[fuel]
            warns.append(f"{LABELS[fuel]}: жодне джерело не дало ціни, лишається остання {prev[fuel]}")
        if dropped:
            warns.append(f"{LABELS[fuel]}: відкинуто " + "; ".join(dropped))
        notes[fuel] = ok
    # the date of the data: the newest date among the readings used (sources update on working days), not later than today
    date = min(max(dates), today) if dates else None
    return prices, date, notes, warns


def cmd_fetch(a):
    today = datetime.date.today().isoformat()
    prev, prev_date, prev_from = last_known(a.prev)
    readings, failed = {}, []
    for key, src in SOURCES.items():
        try:
            vals, date = parse(key, fetch_text(src["url"]))
        except Exception as e:  # any failure of one source must not stop the others
            failed.append(f"{key}: {type(e).__name__}: {e}")
            continue
        if not vals:
            failed.append(f"{key}: на сторінці не знайдено жодної ціни (змінилася верстка?)")
            continue
        readings[key] = (vals, date)
    prices, date, notes, warns = combine(readings, prev, today)
    warns = [f"джерело {f}" for f in failed] + warns
    got = any(notes[f] for f in FUELS)
    rates, rate_warns, rate_readings = fetch_rates(a.prev, today)
    out = {
        "date": (date or today) if got else prev_date,
        "fetched": datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat(),
        "prices": prices,
        "sources": {k: {"name": SOURCES[k]["name"], "url": SOURCES[k]["url"], "date": d, "prices": v} for k, (v, d) in readings.items()},
        "used": notes,
        **rates,
        "warnings": warns + rate_warns,
    }
    report(out, prev, prev_from, rate_readings)
    if not got and not rates["ratesSource"]:
        print("::error::No source gave a usable fuel price or rate; the builds keep the last good ones", file=sys.stderr)
        return 1
    Path(a.out).write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved {a.out}")
    return 0


def report(out, prev, prev_from, rate_readings):
    lines = [
        f"### Ціни на пальне, середні по Україні (дані на {out['date']})",
        "",
        "| | " + " | ".join(SOURCES) + " | взято | було |",
        "|---" * (len(SOURCES) + 3) + "|",
    ]
    for f in FUELS:
        cells = [str(out["sources"].get(k, {}).get("prices", {}).get(f, "—")) for k in SOURCES]
        lines.append(f"| {LABELS[f]} | " + " | ".join(cells) + f" | **{out['prices'][f]}** | {prev[f]} ({prev_from}) |")
    lines.append("")
    for k, s in out["sources"].items():
        lines.append(f"- {k}: [{s['name']}]({s['url']}), дані на {s['date'] or '?'}")
    lines.append(
        f"- курс НБУ на {out['ratesDate']}: 1 $ = **{out['rates']['USD']}** грн, 1 € = **{out['rates']['EUR']}** грн ({out['ratesSource'] or 'останній відомий'})"
    )
    for k, (vals, date) in rate_readings.items():
        lines.append(f"  - {RATE_SOURCES[k]['name']}: {vals}, {date or '?'}")
    for w in out["warnings"]:
        lines.append(f"- ⚠️ {w}")
        print(f"::warning::{w}", file=sys.stderr)
    text = "\n".join(lines) + "\n"
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as fh:
            fh.write(text)


def fmt_uah(x):
    return f"{x:.2f}".rstrip("0").rstrip(".").replace(".", ",")


def day_text(iso):
    d = datetime.date.fromisoformat(iso)
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


def new_fuel(day, d):
    """The day's fuel prices if they are sane and not older than those in defaults.json, otherwise None."""
    have = d.get("pricesDate") or d.get("updated")
    if not day.get("date") or day["date"] < have:
        print(f"defaults.json has fuel prices of {have}, newer than {day.get('date')}: keeping them")
        return None
    new = {f: float(day["prices"][f]) for f in FUELS}
    for f in FUELS:
        if not SANE[0] <= new[f] <= SANE[1]:
            print(f"::warning::{f} = {new[f]} UAH is not sane: keeping the prices from defaults.json")
            return None
    return new


def new_rates(day, d):
    """The day's rates (UAH per unit), by the same rule. Files made before the rates were added have none."""
    if not day.get("rates") or not day.get("ratesDate"):
        return None
    have = d["currency"].get("date") or d.get("updated")
    if day["ratesDate"] < have:
        print(f"defaults.json has rates of {have}, newer than {day['ratesDate']}: keeping them")
        return None
    new = {c: float(day["rates"][c]) for c in RATE_CODES}
    if not all(RATE_SANE[c][0] <= new[c] <= RATE_SANE[c][1] for c in RATE_CODES):
        print(f"::warning::rates {new} are not sane: keeping those from defaults.json")
        return None
    return new


def cmd_apply(a):
    p = Path(a.file)
    if not p.is_file():
        print(f"No {a.file}: the site keeps the prices from defaults.json")
        return 0
    day = json.loads(p.read_text(encoding="utf-8"))
    path = Path(a.defaults)
    d = json.loads(path.read_text(encoding="utf-8"))
    fuel, rates = new_fuel(day, d), new_rates(day, d)
    if not fuel and not rates:
        return 0
    u, cur = d["pricesUah"], d["currency"]
    if fuel:
        u.update(fuel)
        d["pricesDate"] = day["date"]
    if rates:
        cur["rates"]["UAH"] = round(rates["USD"], 4)
        cur["rates"]["EUR"] = round(rates["USD"] / rates["EUR"], 4)
        cur["date"] = day["ratesDate"]
        cur["note"] = f"Офіційний курс НБУ на {day_text(day['ratesDate'])} року"
    # everything given in hryvnias goes to dollars at the current rate, electricity too; 4 digits, so 78 UAH is shown as 78 again
    rate = cur["rates"]["UAH"]
    for k, v in u.items():
        d["settings"][k] = round(v / rate, 4)
    note = d.get("pricesNote", "")
    note, n1 = re.subn(r"^Ціни станом на .*? року", f"Ціни станом на {day_text(d['pricesDate'])} року", note)
    note, n2 = re.subn(
        r"А-95 близько \d+(?:,\d+)? грн за літр, дизель \d+(?:,\d+)?, газ \d+(?:,\d+)?",
        f"А-95 близько {fmt_uah(u['fuelPrice'])} грн за літр, дизель {fmt_uah(u['dieselPrice'])}, газ {fmt_uah(u['lpgPrice'])}",
        note,
    )
    note, n3 = re.subn(r"за курсом близько \d+(?:,\d+)? грн за долар", f"за курсом близько {fmt_uah(round(rate, 1))} грн за долар", note)
    if not (n1 and n2 and n3):  # the note was reworded by hand: write a plain one rather than show old numbers
        note = (
            f"Ціни станом на {day_text(d['pricesDate'])} року в Україні: А-95 близько {fmt_uah(u['fuelPrice'])} грн за літр, "
            f"дизель {fmt_uah(u['dieselPrice'])}, газ {fmt_uah(u['lpgPrice'])}, домашня електрика {fmt_uah(u['elecPrice'])} грн/кВт·год, "
            f"публічні швидкі зарядки близько {fmt_uah(u['pubPrice'])} грн/кВт·год, за курсом близько {fmt_uah(round(rate, 1))} грн за долар."
        )
    d["pricesNote"] = note
    path.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(note)
    print(f"{cur['note']}: 1 $ = {rate} UAH" if cur.get("note") else f"1 $ = {rate} UAH")
    return 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("fetch", help="ask the sources and write the day's prices")
    f.add_argument("--out", default="fuel-prices.json")
    f.add_argument("--prev", help="the previous fuel-prices.json (last known prices)")
    p = sub.add_parser("apply", help="put the day's prices into defaults.json")
    p.add_argument("file", help="fuel-prices.json from fetch")
    p.add_argument("--defaults", default=str(DEFAULTS))
    a = ap.parse_args()
    sys.exit(cmd_fetch(a) if a.cmd == "fetch" else cmd_apply(a))


if __name__ == "__main__":
    main()
