#!/usr/bin/env python3
"""Збирає довідник авто з AUTO.RIA API: марки -> моделі -> покоління -> модифікації.

Ключ береться зі змінної середовища RIA_API_KEY. Кожна відповідь кешується в
data/catalog/cache/, тож повторний запуск не витрачає ліміт повторно.

Приклади:
  python3 scripts/ria_catalog.py --brands "Skoda,Volkswagen" --budget 100
  python3 scripts/ria_catalog.py --dry-run --brands Skoda   # лише план, без запитів

Безкоштовний пакет: 1000 запитів/місяць, 30/год. Скрипт за замовчуванням
робить не більше 25 запитів на годину (--per-hour) і зупиняється на --budget.
"""
import argparse, csv, json, os, re, sys, time, urllib.request, urllib.error
from pathlib import Path

BASE = "https://developers.ria.com"
ROOT = Path(__file__).resolve().parent.parent / "data" / "catalog"
CACHE = ROOT / "cache"
CATEGORY = 1  # легкові


class Budget(Exception):
    pass


class Client:
    def __init__(self, key, budget, per_hour, dry):
        self.key, self.budget, self.per_hour, self.dry = key, budget, per_hour, dry
        self.used = 0
        self.stamps = []

    def get(self, path):
        f = CACHE / (re.sub(r"[^\w]+", "_", path.strip("/")) + ".json")
        if f.exists():
            return json.loads(f.read_text())
        if self.dry:
            self.used += 1
            return None
        if self.used >= self.budget:
            raise Budget()
        now = time.time()
        self.stamps = [t for t in self.stamps if now - t < 3600]
        if len(self.stamps) >= self.per_hour:
            wait = 3600 - (now - self.stamps[0]) + 5
            print(f"  годинний ліміт: чекаю {int(wait)} с", file=sys.stderr)
            time.sleep(wait)
        sep = "&" if "?" in path else "?"
        url = f"{BASE}{path}{sep}api_key={self.key}"
        for attempt in range(3):
            try:
                with urllib.request.urlopen(url, timeout=30) as r:
                    data = json.load(r)
                break
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    raise Budget("429: ключ тимчасово заблоковано лімітом")
                if attempt == 2:
                    raise
                time.sleep(5)
        self.used += 1
        self.stamps.append(time.time())
        CACHE.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(data, ensure_ascii=False))
        return data


GEARBOX = [
    (r"\b(DSG|S[- ]?tronic|PDK|DCT|EDC|PowerShift|робот|AMT|ETG|MMT|SMG)\b", "robot"),
    (r"\b(CVT|варіатор|Multitronic|Xtronic|Lineartronic|e-CVT)\b", "cvt"),
    (r"\b(AT|АКПП|автомат|Tiptronic|Steptronic|Geartronic|\d+AT)\b", "auto"),
    (r"\b(MT|МКПП|механіка|\d+MT)\b", "manual"),
]
DRIVE = [
    (r"4Motion|quattro|xDrive|4MATIC|4x4|AWD|4WD|ALL4|Q4|e-four|4Matic", "AWD"),
]


def parse_mod(name):
    out = {"engine_l": "", "hp": "", "gearbox": "", "drive": ""}
    m = re.search(r"(\d\.\d)", name)
    if m:
        out["engine_l"] = m.group(1)
    m = re.search(r"\((\d+)\s*к\.?с", name)
    if m:
        out["hp"] = m.group(1)
    for rx, v in GEARBOX:
        if re.search(rx, name, re.I):
            out["gearbox"] = v
            break
    for rx, v in DRIVE:
        if re.search(rx, name, re.I):
            out["drive"] = v
            break
    return out


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--brands", required=True, help="марки через кому, або ALL")
    ap.add_argument("--budget", type=int, default=100, help="макс. нових запитів за запуск")
    ap.add_argument("--per-hour", type=int, default=25)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    key = os.environ.get("RIA_API_KEY", "")
    if not key and not a.dry_run:
        sys.exit("Немає RIA_API_KEY у середовищі")
    c = Client(key, a.budget, a.per_hour, a.dry_run)

    rows = {k: [] for k in ("brands", "models", "generations", "modifications")}
    try:
        marks = c.get(f"/auto/categories/{CATEGORY}/marks") or []
        want = None if a.brands == "ALL" else {norm(b) for b in a.brands.split(",")}
        for mk in marks:
            if want is not None and norm(mk["name"]) not in want:
                continue
            rows["brands"].append({"brand_id": mk["value"], "brand": mk["name"]})
            models = c.get(f"/auto/categories/{CATEGORY}/marks/{mk['value']}/models") or []
            for md in models:
                rows["models"].append({"model_id": md["value"], "brand_id": mk["value"], "model": md["name"]})
                gens = c.get(f"/generations/by/models/{md['value']}/generations") or []
                glist = gens[0].get("generations", []) if gens and isinstance(gens, list) else []
                for g in glist:
                    rows["generations"].append({
                        "generation_id": g["generationId"], "model_id": md["value"],
                        "generation": g["name"], "slug": g.get("eng", ""),
                        "year_from": g.get("yearFrom", ""), "year_to": g.get("yearTo", "")})
                    mods = c.get(f"/modifications/by/generation/{g['generationId']}/modifications") or []
                    for mo in mods:
                        rows["modifications"].append({
                            "modification_id": mo["value"], "generation_id": g["generationId"],
                            "modification": mo["name"], **parse_mod(mo["name"])})
    except Budget as e:
        print(f"Зупинка: бюджет вичерпано {e}".strip(), file=sys.stderr)

    print(f"Нових запитів: {c.used}" + (" (план, без запитів)" if a.dry_run else ""), file=sys.stderr)
    if a.dry_run:
        return
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, data in rows.items():
        if not data:
            continue
        with open(ROOT / f"{name}.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(data[0].keys()))
            w.writeheader()
            w.writerows(data)
        print(f"{name}: {len(data)}", file=sys.stderr)


if __name__ == "__main__":
    main()
