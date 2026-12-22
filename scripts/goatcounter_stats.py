#!/usr/bin/env python3
"""Site visit summary from GoatCounter for the phone widget: stats/traffic.json.

The GitHub Action .github/workflows/pages.yml runs it hourly, and the file goes only to the site, not to the repository. The API key comes from
the GOATCOUNTER_KEY variable (a repository secret) and is written nowhere. Only aggregated numbers go into the file.

Periods (Kyiv time): d is today, w the last 7 days, m the last 30 days, all including today.
The labels in the file are Ukrainian: the widget shows them as they are.
By hand: GOATCOUNTER_KEY=... python3 scripts/goatcounter_stats.py [path]
"""

import collections
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import zoneinfo
from pathlib import Path

BASE = "https://tachkometr.goatcounter.com/api/v0/stats/"
KYIV = zoneinfo.ZoneInfo("Europe/Kyiv")
UTC = datetime.timezone.utc
OUT = sys.argv[1] if len(sys.argv) > 1 else "stats/traffic.json"
KEEP_HOURS = 6  # same numbers: rewrite the file only when it is this old, so the widget still sees that it is fresh

TAB = {"browse": "Каталог", "compare": "Порівняння", "settings": "Налаштування"}
# Events that the widget shows, by the part of the path before the first "/"; the rest are not counted.
# A press of «Поділитися» (share) and a link that went out (shared) are one row: the person shared.
EVENTS = {
    "open": "Відкрили авто",
    "star": "Додали в порівняння",
    "variant": "Обрали версію",
    "share": "Поділилися",
    "shared": "Поділилися",
    "fromshare": "Прийшли за посиланням",
    "app-installed": "Встановили застосунок",
    "install": "Встановили застосунок",
}
DEVICES = {"phone": "Телефон", "tablet": "Планшет", "desktop": "Комп'ютер", "desktophd": "Комп'ютер", "unknown": "Інше"}
COUNTRIES = {
    "UA": "Україна",
    "US": "США",
    "PL": "Польща",
    "DE": "Німеччина",
    "GB": "Британія",
    "NL": "Нідерланди",
    "CZ": "Чехія",
    "SK": "Словаччина",
    "RO": "Румунія",
    "MD": "Молдова",
    "LT": "Литва",
    "LV": "Латвія",
    "EE": "Естонія",
    "FR": "Франція",
    "IT": "Італія",
    "ES": "Іспанія",
    "PT": "Португалія",
    "AT": "Австрія",
    "CH": "Швейцарія",
    "BE": "Бельгія",
    "IE": "Ірландія",
    "SE": "Швеція",
    "NO": "Норвегія",
    "FI": "Фінляндія",
    "DK": "Данія",
    "HU": "Угорщина",
    "BG": "Болгарія",
    "GR": "Греція",
    "TR": "Туреччина",
    "GE": "Грузія",
    "IL": "Ізраїль",
    "CA": "Канада",
    "EC": "Еквадор",
    "CU": "Куба",
    "AE": "ОАЕ",
}
# GoatCounter returns the regions of Ukraine by English name with no code ("Vinnytsya Oblast"); the widget's map wants ISO 3166-2 codes.
# Matched by the start of the name, because the spelling varies (Odesa/Odessa, Zaporizhzhia/Zaporizhzhya). Kyiv is in region_code().
REGIONS = {
    "vinn": "UA-05",
    "volyn": "UA-07",
    "luhans": "UA-09",
    "dnipro": "UA-12",
    "donets": "UA-14",
    "zhytom": "UA-18",
    "zakarp": "UA-21",
    "transcarp": "UA-21",
    "zapor": "UA-23",
    "ivano": "UA-26",
    "kirovo": "UA-35",
    "sevastopol": "UA-40",
    "crimea": "UA-43",
    "autonomous republic of crimea": "UA-43",
    "lviv": "UA-46",
    "mykola": "UA-48",
    "odes": "UA-51",
    "poltav": "UA-53",
    "rivn": "UA-56",
    "sumy": "UA-59",
    "sums": "UA-59",
    "ternop": "UA-61",
    "khark": "UA-63",
    "kherson": "UA-65",
    "khmeln": "UA-68",
    "cherkas": "UA-71",
    "chernih": "UA-74",
    "cherniv": "UA-77",
}
CAR_PARTS = re.compile(r"\s*\([^)]*\)|\s*\b(4Motion|xDrive|quattro|AWD)\b")


def get(path):
    headers = {"Content-Type": "application/json"}
    key = re.sub(r"^\s*(Authorization:\s*)?(Bearer\s+)?", "", os.environ.get("GOATCOUNTER_KEY", ""), flags=re.I).strip()  # pasted with a prefix or a newline
    if key:
        headers["Authorization"] = "Bearer " + key
    for attempt in range(6):
        time.sleep(1)  # the API allows only a few requests a second
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=headers), timeout=30) as reply:
                return json.load(reply)
        except urllib.error.HTTPError as error:
            if error.code != 429:
                # GoatCounter's own words help: 401 or 404 means that the key is wrong or lacks "read statistics"
                raise SystemExit(f"GoatCounter {error.code} on {path.split('?')[0]}: {error.read(300).decode('utf-8', 'replace')}") from error
            time.sleep(5 * (attempt + 1))
    raise SystemExit("GoatCounter: too many requests")


def rfc(moment):
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def midnight(day):
    return datetime.datetime.combine(day, datetime.time(), KYIV)


def car(title):
    name = CAR_PARTS.sub("", title.split(", ")[0]).strip()
    while len(name) > 26 and " " in name:
        name = name.rsplit(" ", 1)[0]
    return name


def region_code(key, name):
    """ISO code of a region of Ukraine, or "" when GoatCounter does not know the region."""
    if key:
        return key if key.startswith("UA-") else "UA-" + key
    name = name.strip().lower()
    if name.startswith(("kyiv", "kiev")):
        return "UA-32" if "oblast" in name else "UA-30"
    code = next((code for start, code in REGIONS.items() if name.startswith(start)), "")
    if name and not code:
        print("::warning::Unknown region of Ukraine: " + name)
    return code


def rows(counter, limit):
    return [{"name": name, "n": n} for name, n in counter.most_common(limit) if n > 0]


def period(first, end, days):
    query = f"start={rfc(midnight(first))}&end={rfc(end)}"
    hits, seen = [], []
    for _ in range(5):
        page = get("hits?limit=100&" + query + ("&exclude_paths=" + ",".join(seen) if seen else ""))
        hits += page["hits"]
        seen += [str(hit["path_id"]) for hit in page["hits"]]
        if not page.get("more"):
            break
    cars, events, pages = collections.Counter(), collections.Counter(), collections.Counter()
    for hit in hits:
        path, n = hit["path"], hit["count"]
        if hit["event"]:
            kind = path.split("/")[0]
            if kind in EVENTS:
                events[EVENTS[kind]] += n
            if kind in ("open", "star", "variant", "tour"):
                cars[car(hit.get("title") or path.split("/", 1)[-1])] += n
        else:
            tab = path.split("#")[1] if "#" in path else ""
            pages[TAB.get(tab, tab or "Головна")] += n

    def stat(name, labels, limit):
        counter = collections.Counter()
        for row in get(name + "?" + query).get("stats", []):
            key, label = row.get("id") or "", row.get("name") or ""
            if name == "locations/UA":
                code = region_code(key, label)
                if code:
                    counter[code] += row["count"]
            elif name == "toprefs":
                counter[(key or label).split("/")[0][:20] or "Прямі заходи"] += row["count"]
            else:
                counter[labels.get(key, label or key)] += row["count"]
        return rows(counter, limit)

    return {
        "n": sum(x["n"] for x in days if x["d"] >= first.isoformat()),
        "cars": rows(cars, 10),
        "pages": rows(pages, 5),
        "events": rows(events, 6),
        "refs": stat("toprefs", {}, 5),
        "devices": stat("sizes", DEVICES, 3),
        "systems": stat("systems", {}, 6),
        "browsers": stat("browsers", {}, 6),
        "countries": stat("locations", COUNTRIES, 5),
        "regions": stat("locations/UA", {}, 27),
    }


def main():
    now = datetime.datetime.now(UTC)
    today = now.astimezone(KYIV).date()
    # Hourly counts come in UTC hours: regroup them by Kyiv day and hour.
    total = get(f"total?start={rfc(midnight(today - datetime.timedelta(days=29)))}&end={rfc(now)}")
    daily, hours = collections.Counter(), [0] * 24
    for row in total["stats"]:
        for hour, n in enumerate(row["hourly"]):
            local = datetime.datetime.fromisoformat(row["day"]).replace(hour=hour, tzinfo=UTC).astimezone(KYIV)
            daily[local.date()] += n
            if local.date() == today:
                hours[local.hour] += n
    days = [{"d": (today - datetime.timedelta(days=i)).isoformat(), "n": daily[today - datetime.timedelta(days=i)]} for i in range(29, -1, -1)]
    data = {
        "at": rfc(now),
        "total": get("total?start=2020-01-01T00:00:00Z")["total"],
        "hours": hours,
        "days": days,
        "d": period(today, now, days),
        "w": period(today - datetime.timedelta(days=6), now, days),
        "m": period(today - datetime.timedelta(days=29), now, days),
    }
    try:
        with open(OUT, encoding="utf-8") as old_file:
            old = json.load(old_file)
        age = now - datetime.datetime.fromisoformat(old["at"].replace("Z", "+00:00"))
        if {**old, "at": ""} == {**data, "at": ""} and age < datetime.timedelta(hours=KEEP_HOURS):
            print("no change")
            return
    except (OSError, ValueError, KeyError):
        pass
    Path(OUT).parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as out:
        json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
        out.write("\n")
    print(f"today {data['d']['n']}, 7 days {data['w']['n']}, 30 days {data['m']['n']}")


if __name__ == "__main__":
    main()
