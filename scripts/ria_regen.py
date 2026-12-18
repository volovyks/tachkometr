#!/usr/bin/env python3
"""Перегенеровує мотори, додані з AUTO.RIA (engines.csv source=ria), і їхні рядки years/ownership,
зберігаючи ручні дозаповнення (кузов, розміри, батарея, запас ходу тощо).

Старе значення переноситься на новий мотор, який ділить з ним найбільше id модифікацій RIA,
лише в порожні поля. Використовуйте замість ручного видалення, коли змінюється групування моторів.

Запуск: python3 scripts/ria_regen.py   (далі сам запускає ria_add_missing, ria_new_years, build_cars)
"""
import csv
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
SKIP = {"engine_id", "generation_id", "modification", "engine", "gearboxes", "drives", "ria_modification_ids",
        "source", "fuel", "hp", "gearbox", "engine_cc",
        # оцінки за класом (не ручні дані): ria_new_years.py рахує їх заново
        "fuel_use_per_100km", "phev_kwh_per_100km", "phev_electric_share_pct"}  # ці поля генеруються заново
FUEL = {"petrol": "petrol", "diesel": "diesel", "electric": "ev", "phev": "phev", "hybrid": "hybrid"}


def read(n):
    with open(CAT / n, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(n, rows, fields):
    with open(CAT / n, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def run(*args):
    subprocess.run([sys.executable, *args], cwd=ROOT, check=True)


def main():
    es, os_, ys = read("engines.csv"), read("ownership.csv"), read("years.csv")
    ef, of, yf = list(es[0]), list(os_[0]), list(ys[0])
    # з наших (ручних) моторів прибираємо id модифікацій RIA з іншим пальним: вони потрапили туди,
    # коли назви RIA розбиралися з помилками ("1.9D" як бензин тощо), і тепер дістануться правильному мотору
    mod_fuel = {m["ria_modification_id"]: FUEL.get(m["fuel_guess"], "")
                for m in csv.DictReader(open(CAT / "ria" / "ria_modifications.csv", encoding="utf-8"))}
    unlinked = 0
    for e in es:
        if e.get("source") == "ria" or not e["ria_modification_ids"]:
            continue
        ids = [x for x in e["ria_modification_ids"].split(";") if x]
        keep = [x for x in ids if not mod_fuel.get(x) or mod_fuel[x] == e["fuel"] or e["fuel"] == "lpg"]
        unlinked += len(ids) - len(keep)
        e["ria_modification_ids"] = ";".join(keep)
    print(f"з ручних моторів прибрано id RIA з іншим пальним: {unlinked}")
    old = [e for e in es if e.get("source") == "ria"]
    ids = {e["engine_id"] for e in old}
    write("engines.csv", [e for e in es if e["engine_id"] not in ids], ef)
    write("ownership.csv", [o for o in os_ if o["engine_id"] not in ids], of)
    write("years.csv", [y for y in ys if y["engine_id"] not in ids], yf)

    run("scripts/generations_tidy.py", "--prune")
    run("scripts/ria_add_missing.py")
    run("scripts/generations_tidy.py")

    by_mod = {}
    for e in old:
        for x in e["ria_modification_ids"].split(";"):
            if x:
                by_mod[x] = e
    es = read("engines.csv")
    restored = 0
    for e in es:
        if e.get("source") != "ria":
            continue
        votes = Counter(by_mod[x]["engine_id"] for x in e["ria_modification_ids"].split(";") if x in by_mod)
        cands = [next(o for o in old if o["engine_id"] == eid) for eid, _ in votes.most_common()]
        if e["engine_id"] in ids:
            cands.insert(0, next(o for o in old if o["engine_id"] == e["engine_id"]))
        for o in cands:
            for k in ef:
                # потужність і об'єм, яких немає в модифікаціях RIA (xDrive335i, M550i), дописані вручну — лишаємо
                if (k not in SKIP or k in ("hp", "engine_cc")) and not e.get(k) and o.get(k):
                    e[k] = o[k]
                    restored += 1
    write("engines.csv", es, list(es[0]))
    print(f"мотори RIA: було {len(old)}, перенесено значень {restored}")

    run("scripts/ria_new_years.py")
    run("scripts/build_cars.py")
    run("scripts/build_cars.py", "--check")


if __name__ == "__main__":
    # злиття поколінь і моторів може відкрити нові збіги: повторюємо, доки довідник не перестане змінюватися
    for _ in range(5):
        before = (CAT / "engines.csv").read_bytes() + (CAT / "years.csv").read_bytes()
        main()
        if (CAT / "engines.csv").read_bytes() + (CAT / "years.csv").read_bytes() == before:
            break
