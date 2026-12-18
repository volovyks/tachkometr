#!/usr/bin/env python3
"""Збирає cars.csv для сайту з шарів data/catalog/ (див. scripts/catalog_split.py).

  python3 scripts/build_cars.py            # перезаписує cars.csv
  python3 scripts/build_cars.py --check    # лише перевіряє, що cars.csv збігається зі збіркою
"""
import csv, io, json, math, statistics, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
COLUMNS = ["id", "starred", "tags", "name", "year", "fuel", "body", "size", "price_usd", "price_checked",
           "depreciation_pct_per_year", "buying_cost_usd", "fuel_use_per_100km", "phev_kwh_per_100km",
           "phev_electric_share_pct", "insurance_usd", "servicing_usd", "repairs_usd", "tyres_usd", "hp",
           "accel_0_100_s", "drive", "engine", "battery_kwh", "range_km", "range_official_km", "range_standard", "clearance_mm", "seats", "length_m",
           "notes", "new_price_usd", "engine_cc", "lux_tax_max_age", "brand", "model", "generation",
           "modification", "gearbox"]


INTERNAL_TAGS = {"мало даних"}  # службовий тег шару (нова модель з RIA), на сайт не йде


def public_tags(tags):
    return ";".join(t for t in tags.split(";") if t.strip() and t.strip() not in INTERNAL_TAGS)


def load(name, key):
    return {r[key]: r for r in csv.DictReader(open(CAT / name, encoding="utf-8"))}


EST_MARK = "оцінено за класом"  # рядки, для яких витрати не розібрано вручну


def num(v):
    try:
        x = float(v)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None


def is_premium(name, brands):
    return any(name == b or (name.startswith(b) and name[len(b)] in " ,-/") for b in brands)


def estimate_costs(out):
    """Знецінення й ремонти для рядків «оцінено за класом» — за тими ж правилами, що й для ручних рядків.

    Ремонти: ручні рядки мають типову суму, що росте з віком (бензин/дизель/гібрид 250 + 45 $ за рік віку,
    електро 220 + 39 $), преміум-марки ×1,6. Тим самим правилом рахуємо й оцінені.
    Знецінення: % на рік із цін AUTO.RIA того ж мотора за сусідні роки (±4 роки від року авто, щонайменше
    3 ціни на проміжку від 3 років). Якщо цін мало або вони суперечливі — медіана ручних рядків того ж
    пального й віку з поправкою на марку.
    """
    year_now = int(str(json.load(open(ROOT / "defaults.json", encoding="utf-8")).get("updated", "2026"))[:4])
    prem = json.load(open(ROOT / "defaults.json", encoding="utf-8"))["estimateRules"]["servicing"]["premiumBrands"]
    est = [r for r in out if EST_MARK in (r["notes"] or "")]
    cur = [r for r in out if EST_MARK not in (r["notes"] or "")]
    age = lambda r: max(year_now - int(r["year"]), 0)
    bucket = lambda r: min(age(r) // 3, 5)
    grp = lambda r: r["fuel"] if r["fuel"] in ("ev", "phev") else "ice"
    # медіани знецінення ручних рядків: пальне × вік; поправка марки = медіана відношення до цієї медіани
    by = defaultdict(list)
    for r in cur:
        d = num(r["depreciation_pct_per_year"])
        if d:
            by[(grp(r), bucket(r))].append(d)
    med = {k: statistics.median(v) for k, v in by.items() if len(v) >= 5}
    def base_dep(r):
        for b in range(bucket(r), -1, -1):
            if (grp(r), b) in med:
                return med[(grp(r), b)]
        return 7.5
    rel = defaultdict(list)
    for r in cur:
        d = num(r["depreciation_pct_per_year"])
        if d:
            rel[r["brand"]].append(d / base_dep(r))
    brand_k = {b: min(max(statistics.median(v), 0.85), 1.2) for b, v in rel.items() if len(v) >= 8}
    # ціни за роками для кожного мотора
    ladder = defaultdict(dict)
    for r in est:
        p = num(r["price_usd"])
        if p:
            ladder[r["_engine"]][int(r["year"])] = p
    def ladder_rate(r):
        y0 = int(r["year"])
        pts = [(y, math.log(p)) for y, p in ladder[r["_engine"]].items() if abs(y - y0) <= 4]
        if len(pts) < 3 or max(y for y, _ in pts) - min(y for y, _ in pts) < 3:
            return None
        my = sum(y for y, _ in pts) / len(pts); ml = sum(l for _, l in pts) / len(pts)
        sxx = sum((y - my) ** 2 for y, _ in pts)
        slope = sum((y - my) * (l - ml) for y, l in pts) / sxx
        sst = sum((l - ml) ** 2 for _, l in pts)
        r2 = (slope * slope * sxx / sst) if sst > 0 else 0
        rate = (1 - math.exp(-slope)) * 100  # ціна росте з роком випуску → авто дешевшає з віком
        # що рівніша драбина цін і що більше років, то більше їй віримо; інакше ближче до медіани схожих авто
        return (rate, r2 * min(1, (len(pts) - 2) / 3)) if rate > 0 else None
    n_ladder = 0
    for r in est:
        base = base_dep(r) * brand_k.get(r["brand"], 1)
        fit = ladder_rate(r)
        if fit:
            rate = fit[1] * min(max(fit[0], base * 0.6), base * 1.6) + (1 - fit[1]) * base
            n_ladder += 1
        else:
            rate = base
        r["depreciation_pct_per_year"] = f"{min(max(rate, 4), 15):.1f}"
        a = age(r); ev = r["fuel"] == "ev"
        rep = (220 + 39 * a) if ev else (250 + 45 * a)
        if is_premium(r["name"], prem):
            rep *= 1.6
        r["repairs_usd"] = str(int(round(rep / 5) * 5))
    return len(est), n_ladder


def fill_cc(out, engines):
    """Обʼєм двигуна з модифікацій AUTO.RIA, якщо в моторі його немає (потрібен для ОСЦПВ і ТО)."""
    path = CAT / "ria" / "ria_modifications.csv"
    if not path.exists():
        return 0
    vol = {m["ria_modification_id"]: num(m["engine_l"]) for m in csv.DictReader(open(path, encoding="utf-8"))}
    n = 0
    for r in out:
        if r["engine_cc"] or r["fuel"] == "ev":
            continue
        ids = [x for x in (engines[r["_engine"]].get("ria_modification_ids") or "").split(";") if x]
        ls = [vol[x] for x in ids if vol.get(x) and 0.6 <= vol[x] <= 8.5]
        if ls:
            r["engine_cc"] = str(int(round(statistics.median(ls) * 10)) * 100)
            n += 1
        elif num(r["hp"]):
            # RIA не дає обʼєму (Mercedes, BMW, Audi з кодами замість літрів): грубо з потужності,
            # ≈85 к.с. з літра для моторів від 2010 року (турбо), ≈70 для старших. Потрібно лише для смуги ОСЦПВ і ТО.
            litres = num(r["hp"]) / (85 if int(r["year"]) >= 2010 else 70)
            r["engine_cc"] = str(int(round(min(max(litres, 1.0), 6.5) * 10)) * 100)
            n += 1
    return n


def build():
    models = load("models.csv", "model_key")
    gens = load("generations.csv", "generation_id")
    engines = load("engines.csv", "engine_id")
    own = load("ownership.csv", "engine_id")
    out = []
    for y in csv.DictReader(open(CAT / "years.csv", encoding="utf-8")):
        e = engines[y["engine_id"]]; g = gens[e["generation_id"]]; m = models[g["model_key"]]
        row = {**e, **own[y["engine_id"]], **y, "tags": public_tags(g["tags"]), "brand": m["brand"], "model": m["model"],
               "generation": g["generation"]}
        if y["overrides"]:
            row.update(json.loads(y["overrides"]))
        out.append({**{c: row[c] for c in COLUMNS}, "_engine": y["engine_id"]})
    estimate_costs(out)
    fill_cc(out, engines)
    out = [{c: r[c] for c in COLUMNS} for r in out]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator="\n")
    w.writeheader(); w.writerows(out)
    return buf.getvalue(), out


def main():
    text, rows = build()
    target = ROOT / "cars.csv"
    if "--check" in sys.argv:
        cur = list(csv.DictReader(open(target, encoding="utf-8")))
        same = [{c: r[c] for c in COLUMNS} for r in cur] == rows
        print("cars.csv збігається зі збіркою" if same else "cars.csv ВІДРІЗНЯЄТЬСЯ від збірки")
        sys.exit(0 if same else 1)
    target.write_text(text, encoding="utf-8")
    print(f"cars.csv: {len(rows)} рядків")


if __name__ == "__main__":
    main()
