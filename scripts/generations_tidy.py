#!/usr/bin/env python3
"""Наводить лад у поколіннях довідника (запускається з ria_regen.py, можна й окремо).

  python3 scripts/generations_tidy.py --prune   # до ria_add_missing: відв'язати чужі покоління RIA
  python3 scripts/generations_tidy.py           # після ria_add_missing: назви, злиття рестайлінгів, ручні правки

1. Назви: «N-го покоління (код)»; римські цифри й «II покоління/XV30» зводяться до цього формату.
   Якщо в моделі більшість поколінь названо лише кодом (E90, W205, XV40), то й решта — лише кодом.
2. Рестайлінг («, рестайлінг», «(FL)», «(2nd FL)», «LCI») — не окреме покоління: зливається з основним
   (роки, id RIA). Мотори переходять у спільне покоління; однакові мотори RIA зливаються в один.
3. Покоління RIA, яке почалося раніше за наше й перетинається з ним менш ніж наполовину
   (E46 у E90, C207 у W213), відв'язується (--prune): ria_add_missing покладе його у своє покоління.
4. Ручні правки моделей: Outlander Sport — окрема модель; Outlander XL — це Outlander 2-го покоління;
   Ypsilon Elettrica не ділить покоління RIA з Ypsilon.
"""
import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAT = ROOT / "data" / "catalog"
NOW = 2026
TAG = "мало даних"
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10,
         "XI": 11, "XII": 12, "XIII": 13, "XIV": 14, "XV": 15}
FL = re.compile(r"\s*(,\s*рестайлінг|\((?:\d+(?:st|nd|rd|th)\s+)?FL\)|\bLCI\b|\bрестайлінг\b)", re.I)


def read(n):
    with open(CAT / n, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def write(n, rows, fields):
    with open(CAT / n, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def num(v, d=0):
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return d


def parse(label):
    """-> (префікс, номер, код, рестайлінг?)"""
    s = label.replace("поколiння", "покоління").replace("І", "I")  # кирилична І -> латинська
    fl = bool(FL.search(s))
    s = FL.sub("", s).strip(" ,/")
    m = re.match(r"^(?P<pre>.*?)\s*(?P<n>[IVX]+|\d+)(?:-го)?\s+покоління\s*(?P<rest>.*)$", s)
    if not m:
        return "", 0, s.strip(" ,/()"), fl
    n = ROMAN.get(m.group("n"), 0) or num(m.group("n"))
    rest = m.group("rest").strip(" ,")
    code = re.sub(r"^[/(]\s*|\s*\)$", "", rest).strip(" ,/()")
    return m.group("pre").strip(), n, code, fl


def label_of(pre, n, code, code_only):
    if n and not (code_only and code):
        out = f"{n}-го покоління" + (f" ({code})" if code else "")
    else:
        out = code
    return " ".join(x for x in (pre, out) if x)


def prune():
    gens = read("generations.csv")
    rg = {g["ria_generation_id"]: g for g in read("ria/ria_generations.csv")}
    dropped = 0
    for g in gens:
        a, b = num(g["year_from"]), num(g["year_to"]) or NOW
        if b - a + 1 < 4:
            continue  # вузькі (одно-дворічні) наші покоління не судимо
        keep = []
        for x in [x for x in g["ria_generation_ids"].split(";") if x]:
            r = rg.get(x)
            if r:
                ra, rb = num(r["year_from"]), num(r["year_to"]) or NOW
                if ra < a and (min(b, rb) - max(a, ra) + 1) / (rb - ra + 1) < 0.5:
                    dropped += 1
                    continue
            keep.append(x)
        g["ria_generation_ids"] = ";".join(keep)
    # Ypsilon Elettrica не ділить id RIA з Ypsilon: усі покоління RIA належать Ypsilon
    for m in (models := read("models.csv")):
        if m["model_key"] == "lancia-ypsilon-elettrica":
            m["ria_model_id"] = ""
    write("models.csv", models, list(models[0]))
    for g in gens:
        if g["model_key"] == "lancia-ypsilon-elettrica":
            g["ria_generation_ids"] = ""
    write("generations.csv", gens, list(gens[0]))
    print(f"відв'язано чужих поколінь RIA: {dropped}")


def tidy():
    models, gens, engines = read("models.csv"), read("generations.csv"), read("engines.csv")
    years = read("years.csv")
    eng_with_years = {y["engine_id"] for y in years}

    # 4. ручні правки моделей
    if not any(m["model_key"] == "mitsubishi-outlander-sport" for m in models):
        models.append({**{k: "" for k in models[0]}, "model_key": "mitsubishi-outlander-sport",
                       "brand": "Mitsubishi", "model": "Outlander Sport", "ria_model_id": "60035"})
    for g in gens:
        if g["model_key"] == "mitsubishi-outlander" and g["generation"].startswith("Sport"):
            g["model_key"] = "mitsubishi-outlander-sport"
            g["generation"] = g["generation"][len("Sport"):].strip()
        if g["model_key"] == "mitsubishi-outlander" and g["generation"].startswith("XL"):
            g["generation"] = "2-го покоління"
        if g["generation_id"] == "mitsubishi-outlander-i-pokolenie":
            g["year_to"] = "2006"
    # покоління Ypsilon Elettrica до 2024 року — копії Ypsilon без власних авто
    drop_gens = {g["generation_id"] for g in gens if g["model_key"] == "lancia-ypsilon-elettrica"
                 and num(g["year_from"]) < 2024
                 and not any(e["generation_id"] == g["generation_id"] and e["engine_id"] in eng_with_years
                             and e.get("source") != "ria" for e in engines)}
    gens = [g for g in gens if g["generation_id"] not in drop_gens]
    engines = [e for e in engines if e["generation_id"] not in drop_gens]

    # 1. розбір назв
    by_model = defaultdict(list)
    for g in gens:
        by_model[g["model_key"]].append(g)
    renamed, merged = {}, 0

    def absorb(base, g):
        nonlocal merged
        renamed[g["generation_id"]] = base["generation_id"]
        base["year_from"] = str(min(num(base["year_from"]) or 9999, num(g["year_from"]) or 9999))
        ends = [base["year_to"], g["year_to"]]
        base["year_to"] = "" if "" in ends else str(max(num(x) for x in ends))
        ids = [x for x in (base["ria_generation_ids"] + ";" + g["ria_generation_ids"]).split(";") if x]
        base["ria_generation_ids"] = ";".join(dict.fromkeys(ids))
        if TAG not in g["tags"]:
            base["tags"] = ";".join(t for t in base["tags"].split(";") if t and t != TAG)
        if not base["_p"][2] and g["_p"][2]:
            base["_p"] = (base["_p"][0], base["_p"][1], g["_p"][2], base["_p"][3])
        merged += 1

    def adjacent(a, b):
        aa, ab = num(a["year_from"]), num(a["year_to"]) or NOW
        ba, bb = num(b["year_from"]), num(b["year_to"]) or NOW
        return not (aa > bb + 1 or ba > ab + 1)

    ours = {e["generation_id"] for e in engines if e.get("source") != "ria"}
    for mk, gs in by_model.items():
        for g in gs:
            g["_p"] = parse(g["generation"])
        code_only = sum(1 for g in gs if not g["_p"][1] and g["_p"][2]) * 2 > len(gs)
        # 2. злиття: спершу однаковий код (RIA й ми інколи рахуємо покоління по-різному: Ypsilon
        # «IV покоління/846» = наше «3-го покоління (846)»), потім рестайлінг з основним (той самий номер).
        # Лише сусідні за роками.
        for keyf in (lambda g: f'{g["_p"][0]}|{g["_p"][2]}' if g["_p"][2] else "",
                     lambda g: f'{g["_p"][0]}|{g["_p"][1]}' if g["_p"][1] else ""):
            alive = [g for g in gs if g["generation_id"] not in renamed]
            groups = defaultdict(list)
            for g in alive:
                if keyf(g):
                    groups[keyf(g)].append(g)
            for grp in groups.values():
                # основою стає наше покоління (з ручними моторами), далі не-рестайлінг і раніше
                grp.sort(key=lambda g: (g["generation_id"] not in ours, g["_p"][3], TAG in g["tags"], num(g["year_from"])))
                bases = []
                for g in grp:
                    # різні коди (843 і 846) — різні покоління, навіть з тим самим номером
                    base = next((b for b in bases if adjacent(b, g)
                                 and not (b["_p"][2] and g["_p"][2] and b["_p"][2] != g["_p"][2])), None)
                    if base:
                        absorb(base, g)
                    else:
                        bases.append(g)
        for g in gs:
            pre, n, code, fl = g["_p"]
            g["generation"] = label_of(pre, n, code, code_only)
    gens = [g for g in gens if g["generation_id"] not in renamed]
    def final(gid):
        while gid in renamed:
            gid = renamed[gid]
        return gid
    for e in engines:
        e["generation_id"] = final(e["generation_id"])

    # однакові мотори RIA в одному поколінні -> один
    seen, gone = {}, {}
    for e in engines:
        if e.get("source") != "ria":
            continue
        k = (e["generation_id"], e["fuel"], e["modification"].lower())
        if k in seen:
            t = seen[k]
            ids = [x for x in (t["ria_modification_ids"] + ";" + e["ria_modification_ids"]).split(";") if x]
            t["ria_modification_ids"] = ";".join(sorted(set(ids), key=int))
            gone[e["engine_id"]] = t["engine_id"]
        else:
            seen[k] = e
    engines = [e for e in engines if e["engine_id"] not in gone]
    own = [o for o in read("ownership.csv") if o["engine_id"] not in gone]
    ys = [y for y in years if y["engine_id"] not in gone]

    for g in gens:
        g.pop("_p", None)
    write("models.csv", models, list(models[0]))
    write("generations.csv", gens, list(gens[0]))
    write("engines.csv", engines, list(engines[0]))
    write("ownership.csv", own, list(own[0]))
    write("years.csv", ys, list(years[0]))
    print(f"поколінь злито: {merged}, прибрано копій Ypsilon Elettrica: {len(drop_gens)}, моторів RIA злито: {len(gone)}")


if __name__ == "__main__":
    prune() if "--prune" in sys.argv else tidy()
