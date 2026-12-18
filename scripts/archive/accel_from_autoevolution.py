# One-off, already done (April 2026); kept as a record of where accel_0_100_s came from.
# 0-100 km/h times from the open autoevolution.com export (github.com/ilyasozkurt/automobile-models-and-specs).
# Matching: brand+model, year within the generation +-1, power +-5%, fuel. Checked against our rows that had 0-100:
# median difference 1.6%. Run: unzip automobiles.csv.zip into /tmp/ext/csv/, then this script;
# the result (row id, 0-100) goes to /home/user/tools/ae_matches.csv, then the median per engine into engines.csv.
import csv, json, re, collections, sys, unicodedata

csv.field_size_limit(10**9)
D = "/tmp/ext/csv/"
autos = {}
for x in csv.reader(open(D + "automobiles.csv")):
    if x[0] == "id":
        continue
    t = re.sub(r"\s+", " ", x[4].replace("&amp;", "&")).strip()
    m = re.match(r"(.*?) (\d{4})(?:-(\d{4}|Present))? Photos", t)
    if m:
        y2 = m.group(3)
        y2 = 2026 if y2 == "Present" else int(y2 or m.group(2))
        autos[x[0]] = (m.group(1).lower(), int(m.group(2)), y2)
        continue
    m = re.match(r"(\d{4}) (.*?) Photos", t)  # "2019 BMW 3 Series Touring (G21) Photos": start year, end unknown
    if m:
        autos[x[0]] = (m.group(2).lower(), int(m.group(1)), int(m.group(1)) + 6)
FUEL = {"gasoline": "petrol", "diesel": "diesel", "electric": "ev", "hybrid": "hybrid"}
idx = collections.defaultdict(list)
bad = 0
tot = 0
for x in csv.DictReader(open(D + "engines.csv")):
    a = autos.get(x["automobile_id"])
    if not a:
        continue
    try:
        s = json.loads(x["specs"])
    except:
        continue
    p = s.get("Performance Specs", {})
    acc = None
    for k, v in p.items():
        if "0-62" in k:
            m = re.search(r"([\d.]+)\s*S", v, re.I)
            acc = float(m.group(1)) if m else None
    if not acc:
        continue
    m = re.search(r"\((\d+)\s*HP\)", x["name"], re.I)
    hp = int(m.group(1)) if m else None
    pw = s.get("Engine Specs", {}).get("Total Maximum Power:") or s.get("Engine Specs", {}).get("Power:", "")
    m = re.search(r"(\d+)\s*Hp", pw)
    shp = int(m.group(1)) if m else None
    tot += 1
    if not hp or not shp or abs(hp - shp) > max(3, hp * 0.03):
        bad += 1
        continue
    f = s.get("Engine Specs", {}).get("Fuel:", "").lower()
    fuel = "ev" if "electric" in f and "gasoline" not in f else ("hybrid" if "hybrid" in f or ("electric" in f) else ("diesel" if "diesel" in f else "petrol"))
    if "plug-in" in x["name"].lower() or "phev" in x["name"].lower():
        fuel = "phev"
    idx[a[0]].append(dict(y1=a[1], y2=a[2], hp=hp, fuel=fuel, acc=acc, name=x["name"]))
print("acc engines", tot, "hp mismatch", bad, "usable", sum(map(len, idx.values())), file=sys.stderr)
norm = lambda s: re.sub(r"[^a-z0-9]+", " ", re.sub(r"\(.*?\)", "", unicodedata.normalize("NFKD", s.lower()))).strip()
keys = {norm(k): k for k in idx}
cars = list(csv.DictReader(open("/home/user/tachkometr/cars.csv")))
import os

miss = [r for r in cars if (not r["accel_0_100_s"]) ^ bool(os.environ.get("VAL"))]
hit = 0
out = []
for r in miss:
    b = norm({"Mercedes": "Mercedes Benz", "VW": "Volkswagen", "Citroën": "Citroen", "ZAZ": "Daewoo"}.get(r["brand"], r["brand"]))
    m = norm(r["model"])
    cands = [k for nk, k in keys.items() if nk.startswith(b + " ") and (" " + m + " " in " " + nk[len(b) + 1 :] + " " or nk[len(b) + 1 :].startswith(m))]
    y = int(r["year"])
    hp = float(r["hp"] or 0)
    if not hp:
        continue
    f = r["fuel"]
    best = [
        e
        for k in cands
        for e in idx[k]
        if e["y1"] - 1 <= y <= e["y2"] + 1 and abs(e["hp"] - hp) <= hp * 0.05 and (e["fuel"] == f or (f == "phev" and e["fuel"] in ("hybrid", "phev")))
    ]
    if best:
        hit += 1
        accs = sorted(e["acc"] for e in best)
        out.append((r["id"], accs[len(accs) // 2], len(best), r["accel_0_100_s"]))
print(len(miss), "matched", hit, file=sys.stderr)
w = csv.writer(open("/home/user/tools/ae_matches.csv", "w"))
w.writerows(out)
