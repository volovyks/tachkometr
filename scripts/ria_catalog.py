#!/usr/bin/env python3
"""Збирає довідник AUTO.RIA для марок з data/catalog/brands.csv:
марка -> моделі -> покоління -> модифікації (лише для поколінь, що випускались після --since).

Ключ береться зі змінної середовища RIA_API_KEY. Кожна відповідь кешується
(за замовчуванням у /mnt/project-files/ria-cache/catalog/, змінна RIA_CACHE),
тож повторний запуск продовжує з місця зупинки і не витрачає ліміт двічі.

  python3 scripts/ria_catalog.py --per-hour 1500 --budget 3000 --max-minutes 9
  python3 scripts/ria_catalog.py --offline     # лише перебудувати CSV з кешу

Результат: data/catalog/ria/{ria_models,ria_generations,ria_modifications}.csv
і заповнений ria_brand_id у data/catalog/brands.csv.
"""
import argparse, csv, json, os, re, sys, time, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
OUT = CAT / "ria"
CACHE = Path(os.environ.get("RIA_CACHE", "/mnt/project-files/ria-cache/catalog"))
USAGE = CACHE.parent / "_usage.log"
BASE = "https://developers.ria.com"

# наші назви марок -> назви в AUTO.RIA, де вони відрізняються
BRAND_ALIASES = {
    "vw": "volkswagen", "mercedes": "mercedesbenz", "mercedesamg": "mercedesbenz",
    "range": "landrover", "land": "landrover", "great": "greatwall", "alfa": "alfaromeo",
    "citroën": "citroen", "zaz": "заз", "mg4": "mg", "lynk": "lynkco",
}


class Stop(Exception):
    pass


class Client:
    def __init__(self, key, budget, per_hour, deadline, offline):
        self.key, self.budget, self.per_hour, self.deadline, self.offline = key, budget, per_hour, deadline, offline
        self.used, self.stamps = 0, []

    def get(self, name, path):
        f = CACHE / f"{name}.json"
        if f.exists():
            return json.loads(f.read_text())
        if self.offline:
            return None
        if self.used >= self.budget:
            raise Stop("бюджет запуску вичерпано")
        if time.time() > self.deadline:
            raise Stop("час запуску вичерпано")
        now = time.time()
        self.stamps = [t for t in self.stamps if now - t < 3600]
        if len(self.stamps) >= self.per_hour:
            raise Stop("годинний ліміт цього запуску")
        # рівномірний темп: не швидше за per_hour на годину
        if self.stamps:
            gap = 3600 / self.per_hour - (now - self.stamps[-1])
            if gap > 0:
                time.sleep(gap)
        sep = "&" if "?" in path else "?"
        started = time.time()
        for attempt in range(3):
            try:
                with urllib.request.urlopen(f"{BASE}/{path}{sep}api_key={self.key}", timeout=30) as r:
                    data = json.load(r)
                code = 200
                break
            except urllib.error.HTTPError as e:
                code = e.code
                self._log(name, code)
                if e.code == 429:
                    raise Stop("429: ліміт RIA")
                if e.code == 404:
                    data = []
                    break
                if attempt == 2:
                    raise
                time.sleep(5)
            except (urllib.error.URLError, TimeoutError):
                if attempt == 2:
                    raise
                time.sleep(5)
        self.used += 1
        self.stamps.append(started)
        self._log(name, code)
        CACHE.mkdir(parents=True, exist_ok=True)
        f.write_text(json.dumps(data, ensure_ascii=False))
        return data

    def _log(self, name, code):
        with open(USAGE, "a") as u:
            u.write(f"{datetime.now(timezone.utc):%Y-%m-%dT%H:%M:%SZ} build-db {name} HTTP {code}\n")


# ---- розбір назв модифікацій -------------------------------------------------
LOOKALIKE = str.maketrans("АВЕКМНОРСТХаеорсхі", "ABEKMHOPCTXaeopcxi")
GEARBOX = [
    (r"\b(DSG|S[- ]?tronic|PDK|DCT|EDC|Powershift|AMT|ETG|MMT|SMG|робот)\b", "robot"),
    (r"\b(CVT|e-CVT|Multitronic|Xtronic|Lineartronic|варіатор)\b", "cvt"),
    (r"\b(\d*AT|Tip-?tronic|Automatic|Steptronic|Geartronic|автомат)\b", "auto"),
    (r"\b(\d*MT|механіка)\b", "manual"),
]
AWD = r"(4x4|4Motion|quattro|xDrive|4MATIC|AWD|4WD|ALL4|Q4|ALL-?GRIP|e-Four|SH-AWD|Haldex)"
FUEL = [
    (r"\b(TDI|CDI|CRDi|dCi|HDi|BlueHDi|TDCi|CRD|D-4D|JTD|JTDm|MultiJet|TD|SDV\d|TDV\d|diesel|дизель|i-DTEC|DID|Bluetec)\b", "diesel"),
    (r"\b(Hybrid|гібрид|HEV|FHEV|e-Power)\b", "hybrid"),
    (r"\b(PHEV|Plug-in|e-Hybrid|iPerformance|Recharge)\b", "phev"),
    (r"\b(EV|Electric|kWh|кВт)\b", "electric"),
    (r"\b(\d{2,3}(x|L)?d|\d{3}sd)\b", "diesel"),
    (r"(?:^|\s)(d)(?=\s|$)", "diesel"),  # "2.0 d", але не "3d"/"5d" (двері)
    (r"\b(\d{2,3}x?e)\b", "phev"),
    (r"\b(TFSI|TSI|FSI|TFSIe|GDI|T-GDI|MPI|VVT-?i|TCe|PureTech|EcoBoost|VTEC|SkyActiv-G|Turbo|\d{2,3}(x|L|C|s|t)?i)\b", "petrol"),
]


def parse_mod(name):
    n = name.translate(LOOKALIKE)
    out = {"engine_l": "", "power_hp": "", "fuel_guess": "", "gearbox": "", "drive": ""}
    m = re.search(r"(?<![\d.])(\d\.\d)(?!\d)", n)
    if m:
        out["engine_l"] = m.group(1)
    m = re.search(r"\((\d+)\s*([кk]\.?\s*[сc]|hp|л\.?\s*[сc])", n, re.I)
    if m:
        out["power_hp"] = m.group(1)
    for rx, v in GEARBOX:
        if re.search(rx, n, re.I):
            out["gearbox"] = v
            break
    out["drive"] = "AWD" if re.search(AWD, n, re.I) else ""
    for rx, v in FUEL:
        if re.search(rx.replace(r"\b(", r"(?<![A-Za-z])(").replace(r")\b", r")(?![A-Za-z])"), n, re.I):
            out["fuel_guess"] = v
            break
    if not out["fuel_guess"] and out["engine_l"]:
        out["fuel_guess"] = "petrol"
    if out["fuel_guess"] == "electric" and not out["gearbox"]:
        out["gearbox"] = "auto"
    return out


def norm(s):
    return re.sub(r"[^a-zа-яіїєґё0-9ë]", "", s.lower())


def write(path, rows, fields):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", type=int, default=2004)
    ap.add_argument("--budget", type=int, default=1000, help="макс. нових запитів за запуск")
    ap.add_argument("--per-hour", type=int, default=1500)
    ap.add_argument("--max-minutes", type=float, default=9)
    ap.add_argument("--brands", default="", help="лише ці наші марки, через кому")
    ap.add_argument("--offline", action="store_true")
    a = ap.parse_args()
    key = os.environ.get("RIA_API_KEY", "")
    if not key and not a.offline:
        sys.exit("Немає RIA_API_KEY")
    c = Client(key, a.budget, a.per_hour, time.time() + a.max_minutes * 60, a.offline)

    brands_path = CAT / "brands.csv"
    brands = list(csv.DictReader(open(brands_path, encoding="utf-8")))
    marks = c.get("marks", "auto/categories/1/marks") or []
    by_norm = {norm(m["name"]): m for m in marks}
    unmatched = []
    for b in brands:
        if not b["ria_brand_id"]:
            k = norm(b["brand"]); k = BRAND_ALIASES.get(k, k)
            m = by_norm.get(k)
            if m:
                b["ria_brand_id"] = str(m["value"])
            else:
                unmatched.append(b["brand"])
    write(brands_path, brands, list(brands[0].keys()))

    only = {norm(x) for x in a.brands.split(",") if x}
    todo = sorted({b["ria_brand_id"] for b in brands if b["ria_brand_id"] and (not only or norm(b["brand"]) in only)}, key=int)
    names = {str(m["value"]): m["name"] for m in marks}
    r_models, r_gens, r_mods = [], [], []
    stopped = ""
    try:
        for bid in todo:
            for md in c.get(f"models_mark{bid}", f"auto/categories/1/marks/{bid}/models") or []:
                r_models.append({"ria_model_id": md["value"], "ria_brand_id": bid, "brand": names.get(bid, ""), "model": md["name"]})
                g = c.get(f"generations_model{md['value']}", f"generations/by/models/{md['value']}/generations") or []
                for gen in (g[0].get("generations", []) if g else []):
                    yt = gen.get("yearTo") or 0
                    r_gens.append({"ria_generation_id": gen["generationId"], "ria_model_id": md["value"], "name": gen["name"],
                                   "slug": gen.get("eng", ""), "year_from": gen.get("yearFrom", ""), "year_to": yt})
                    if yt and yt < a.since:
                        continue
                    mods = c.get(f"mods_gen{gen['generationId']}", f"modifications/by/generation/{gen['generationId']}/modifications") or []
                    for mo in mods:
                        r_mods.append({"ria_modification_id": mo["value"], "ria_generation_id": gen["generationId"],
                                       "name_raw": mo["name"], **parse_mod(mo["name"])})
    except Stop as e:
        stopped = str(e)

    write(OUT / "ria_models.csv", r_models, ["ria_model_id", "ria_brand_id", "brand", "model"])
    write(OUT / "ria_generations.csv", r_gens, ["ria_generation_id", "ria_model_id", "name", "slug", "year_from", "year_to"])
    write(OUT / "ria_modifications.csv", r_mods, ["ria_modification_id", "ria_generation_id", "name_raw", "engine_l", "power_hp", "fuel_guess", "gearbox", "drive"])
    print(json.dumps({"requests": c.used, "stopped": stopped or "done", "brands": len(todo), "models": len(r_models),
                      "generations": len(r_gens), "modifications": len(r_mods), "unmatched_brands": unmatched}, ensure_ascii=False))


if __name__ == "__main__":
    main()
