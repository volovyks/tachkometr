#!/usr/bin/env node
// Перевірка розрахунку ТачкоМетра без браузера: node tests/calc.test.js
// Бере скрипт сторінки з app.js, запускає його з порожньою заглушкою замість сторінки
// і рахує всі авто з cars.csv за defaults.json. Залежностей немає.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..");
let failed = 0, passed = 0;
function check(ok, msg){ if (ok) passed++; else { failed++; console.error("✗ " + msg); } }
function near(a, b, tol){ return Math.abs(a - b) <= tol; }

// ---- load the page script with a do-nothing DOM ----
function stub(){
  const f = function(){ return p; };
  const p = new Proxy(f, {
    get(t, k){
      if (k === Symbol.toPrimitive) return () => "";
      if (k === Symbol.iterator) return function*(){};
      if (k === "length") return 0;
      if (k === "then") return undefined; // not a promise
      return p;
    },
    apply(){ return p; }, construct(){ return p; }, set(){ return true; }, has(){ return true; }
  });
  return p;
}
function loadModel(){
  // the page script lives in app.js; older copies of the site had it inline in index.html
  const appJs = path.join(ROOT, "app.js");
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const scripts = fs.existsSync(appJs) ? [fs.readFileSync(appJs, "utf8")] : [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const main = scripts.find(s => s.includes("function calc("));
  if (!main) throw new Error("app.js: не знайдено скрипт з calc()");
  let api = null;
  const dom = stub();
  const winBase = {__TM_TEST__: a => { api = a; }, matchMedia: () => ({matches: false, addEventListener(){}}), location: {hash: "", hostname: "test", search: "", pathname: "/"}};
  const win = new Proxy(winBase, {get: (t, k) => k in t ? t[k] : dom, set: (t, k, v) => { t[k] = v; return true; }});
  const ctx = vm.createContext({window: win, document: dom, localStorage: {getItem: () => null, setItem(){}, removeItem(){}}, navigator: {userAgent: "node"},
    location: win.location, history: dom, fetch: () => new Promise(() => {}), setTimeout: () => 0, clearTimeout(){}, requestAnimationFrame: () => 0,
    console, Math, JSON, Date, Object, Array, String, Number, RegExp, Error, isFinite, parseFloat, parseInt, Intl, Promise, Symbol, Map, Set,
    getComputedStyle: () => dom, ResizeObserver: function(){ return dom; }, IntersectionObserver: function(){ return dom; }, CSS: {supports: () => false}});
  winBase.document = dom;
  vm.runInContext(main, ctx, {filename: "app.js"});
  if (!api) throw new Error("app.js: скрипт не викликав window.__TM_TEST__ (хук для тестів прибрано?)");
  const defaults = JSON.parse(fs.readFileSync(path.join(ROOT, "defaults.json"), "utf8"));
  check(api.applyBackendDefaults(defaults), "defaults.json не застосувався");
  api.initDefaults(fs.readFileSync(path.join(ROOT, "cars.csv"), "utf8"));
  return {api, defaults};
}

const {api, defaults} = loadModel();
const state = api.state(), cars = state.cars, sh = state.shared;
console.log(`Авто: ${cars.length}, рік відліку: ${api.nowYear()}, ціни від ${defaults.updated}`);

// ---- defaults.json: dates and laws ----
const upd = new Date(defaults.updated + "T00:00:00Z"), today = new Date();
check(!isNaN(upd), "defaults.json: updated має бути датою РРРР-ММ-ДД");
check(upd <= today, "defaults.json: updated у майбутньому");
const ageDays = (today - upd) / 864e5;
if (ageDays > 45) console.warn(`! Ціни пального й курси старші за ${Math.floor(ageDays)} днів: scripts/set_prices.py`);
const law = defaults.law || {}, year = today.getFullYear();
check(law.byYear && law.byYear[String(year)], `defaults.json: law.byYear не має рядка для ${year} (прожитковий мінімум, мінімалка)`);
if (+law.luxListYear < year) console.warn(`! Перелік податку на розкіш за ${law.luxListYear} рік; Мінекономіки публікує новий до 1 лютого`);
check(api.nowYear() === +defaults.updated.slice(0, 4), "рік відліку не збігається з роком у defaults.json updated");
const lw = law.byYear && law.byYear[String(Math.max(...Object.keys(law.byYear).map(Number).filter(y => y <= year)))];
if (lw) check(sh.pensionUah[0] === 165 * lw.livingWageUah && sh.pensionUah[1] === 290 * lw.livingWageUah, "пороги пенсійного збору не з прожиткового мінімуму поточного року");
check(near(sh.luxTax, law.luxTaxUah / api.rates().UAH, 1), "податок на розкіш у доларах не відповідає гривневій сумі");

// ---- every car, several settings: finite, non-negative, totals add up ----
const SETTINGS = [{}, {km: 0}, {km: 60000}, {years: 1}, {years: 0.5}, {years: 10}, {kasko: 2}, {gbo: 2}, {homeShare: 0}, {svcMode: 1}, {svcMode: 2}, {cityShare: 100}, {night: 0}];
const PARTS = ["energy", "other", "depYr", "opp", "extra"];
for (const o of SETTINGS){
  const saved = Object.assign({}, sh); Object.assign(sh, o);
  let bad = 0, sum = 0, cash = 0, chart = 0, ex = "";
  for (const c of cars){
    const r = api.calc(c);
    if (![...PARTS, "total"].every(k => isFinite(r[k]) && r[k] >= 0)){ bad++; ex = ex || c.id; }
    if (!near(PARTS.reduce((s, k) => s + r[k], 0), r.total, 0.01)){ sum++; ex = ex || c.id; }
    if (!near(r.cash[r.cash.length - 1] - r.back, r.total * r.N, 1)){ cash++; ex = ex || c.id; }
    if (Number.isInteger(r.N) && !near(r.cum[r.N], r.total * r.N, 1)){ chart++; ex = ex || c.id; }
  }
  const tag = JSON.stringify(o);
  check(!bad, `${tag}: ${bad} авто з NaN або від'ємною частиною (напр. ${ex})`);
  check(!sum, `${tag}: у ${sum} авто частини не дають підсумок`);
  check(!cash, `${tag}: у ${cash} авто гроші за періодами не сходяться з підсумком`);
  check(!chart, `${tag}: у ${chart} авто графік за роками не сходиться з підсумком`);
  Object.keys(sh).forEach(k => delete sh[k]); Object.assign(sh, saved);
}

// ---- rules that should always hold ----
const byId = id => cars.find(c => c.id === id);
const some = cars.find(c => c.fuel === "petrol" && c.year < api.nowYear() - 3);
if (some){
  const a = api.calc(some, 10000).total, b = api.calc(some, 30000).total;
  check(b > a, "більший пробіг має коштувати більше");
  const r0 = Object.assign({}, sh); sh.kasko = 2; const k = api.calc(some).total; sh.kasko = r0.kasko;
  check(k > api.calc(some).total, "повне КАСКО має додавати витрати");
}
const ev = cars.find(c => c.fuel === "ev" && c.newPrice > 0 && c.year === api.nowYear());
if (ev) check(api.calc(ev).levy === 0, "електромобіль не платить пенсійний збір");
const fresh = cars.find(c => c.fuel === "petrol" && c.newPrice > 0 && c.year === api.nowYear());
if (fresh) check(api.calc(fresh).levy > 0, "нове бензинове авто з салону платить пенсійний збір");
const used = cars.find(c => c.year === api.nowYear() && !(c.newPrice > 0) && c.fuel !== "ev");
if (used) check(api.calc(used).levy === 0, "авто поточного року з оголошення (без ціни салону) не платить пенсійний збір");
const lux = cars.find(c => c.luxAge > 0 && api.nowYear() - c.year <= c.luxAge);
if (lux) check(api.calc(lux).tax > 0, "авто з переліку податку на розкіш має податок");
const old = cars.find(c => c.luxAge > 0 && api.nowYear() - c.year > c.luxAge);
if (old) check(api.calc(old).tax === 0, "авто, старше за межу переліку, не має податку");

// ---- reference cars: a change of more than 1% here means the calculation changed on purpose or by mistake ----
// update the numbers together with a deliberate change in the formulas or in defaults.json
const REF = {"qashqai-23": 6265};
for (const [id, want] of Object.entries(REF)){
  const c = byId(id); if (!c){ console.warn(`! еталонного авто ${id} немає в cars.csv`); continue; }
  const got = api.calc(c).total;
  check(Math.abs(got - want) / want <= 0.01, `${id}: ${Math.round(got)} $/рік замість ≈${want} (змінено формули, ціни чи дані?)`);
}

console.log(`${passed} перевірок пройдено` + (failed ? `, ${failed} НЕ пройдено` : ""));
process.exit(failed ? 1 : 0);
