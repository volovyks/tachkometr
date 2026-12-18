#!/usr/bin/env python3
"""Пише в defaults.json поле "popularity": {"Марка|Модель": кількість оголошень AUTO.RIA}.

Сайт сортує каталог за цим числом, коли обрано «Популярність». Нові запити до AUTO.RIA не потрібні:
числа беруться з уже зібраних звірок цін.
1. price-check/log.csv: оголошення на (id, рік, пальне); сума по моделі, кожна пара рік+пальне один раз.
2. price-check/new_models_prices.csv: оголошення моделі за рік (рядки без пального) для моделей, доданих з RIA.
Модель без даних у полі відсутня й стоїть після всіх інших.

    python3 scripts/popularity.py [тека price-check]
"""
import collections
import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/project-files/price-check")


def read(p):
    with open(p, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main():
    cars = read(ROOT / "cars.csv")
    key = lambda c: c["brand"] + "|" + c["model"]
    by_id = {c["id"]: c for c in cars}
    by_ria = {}
    for c in cars:
        p = c["ria"].split(".")
        if len(p) > 1:
            by_ria[p[1]] = key(c)
    cell = {}
    for l in read(SRC / "log.csv"):
        c = by_id.get(l["id"])
        if c and l["listings"]:
            k = (key(c), l["year"], l["fuel"])
            cell[k] = max(cell.get(k, 0), int(float(l["listings"])))
    pop = collections.Counter()
    for (m, _, _), n in cell.items():
        pop[m] += n
    extra = collections.Counter()
    for p in read(SRC / "new_models_prices.csv"):
        m = by_ria.get(p["ria_model_id"])
        if m and not p["fuel_id"] and p["listings"]:
            extra[m] += int(float(p["listings"]))
    for m, n in extra.items():
        pop[m] = max(pop[m], n)
    path = ROOT / "defaults.json"
    d = json.load(open(path, encoding="utf-8"))
    d["popularity"] = {m: n for m, n in sorted(pop.items(), key=lambda x: (-x[1], x[0])) if n > 0}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(len(d["popularity"]), "моделей із", len({key(c) for c in cars}))


if __name__ == "__main__":
    main()
