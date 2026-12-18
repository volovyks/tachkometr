#!/usr/bin/env python3
"""Заморожений набір даних для знімків екрана (tests/ui/visual.spec.js).

Знімки мають змінюватися лише тоді, коли змінився вигляд сайту, а не ціни в cars.csv чи курс у defaults.json.
Тому visual.spec.js підставляє сайту ці файли замість справжніх:
  tests/ui/fixtures/cars.csv      — кілька моделей з cars.csv;
  tests/ui/fixtures/defaults.json — копія defaults.json.

Перезібрати (наприклад, коли змінився формат cars.csv чи defaults.json), а потім оновити знімки:
  python3 tests/ui/fixtures/make_fixtures.py
  npm run test:visual:update
"""
import csv, io, shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = Path(__file__).resolve().parent
MODELS = {("Skoda", "Octavia"), ("Toyota", "Corolla"), ("Tesla", "Model 3"), ("Renault", "Logan"), ("Nissan", "Leaf"),
          ("Toyota", "RAV4"), ("Hyundai", "Tucson"), ("Mitsubishi", "Outlander"), ("Kia", "Sportage"), ("BMW", "X1")}

text = (ROOT / "cars.csv").read_text(encoding="utf-8-sig")
rd = csv.DictReader(io.StringIO(text))
rows = [r for r in rd if (r["brand"], r["model"]) in MODELS]
buf = io.StringIO()
w = csv.DictWriter(buf, fieldnames=rd.fieldnames, lineterminator="\n")
w.writeheader(); w.writerows(rows)
(OUT / "cars.csv").write_text(buf.getvalue(), encoding="utf-8")
shutil.copyfile(ROOT / "defaults.json", OUT / "defaults.json")
print(f"cars.csv: {len(rows)} рядків, {len({(r['brand'], r['model']) for r in rows})} моделей; defaults.json скопійовано")
