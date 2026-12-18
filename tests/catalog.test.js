// Увесь каталог на живих даних (cars.csv + defaults.json): кожне авто з різними налаштуваннями
// рахується без NaN і від'ємних сум, частини сходяться з підсумком, а зміна налаштування рухає
// підсумок у правильний бік для кожного авто. Падіння тут частіше означає помилку в даних, ніж у формулі.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel} = require("./lib/model");

const m = loadModel();
const cars = m.cars, NOW = m.nowYear();
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// up to 5 examples for the message
function bad(list, what){ return list.length ? `${list.length} авто: ${what} (напр. ${list.slice(0, 5).join(", ")})` : ""; }
function each(fn){ const out = []; for (const c of cars){ const r = fn(c); if (r) out.push(typeof r === "string" ? r : c.id); } return out; }

describe("вхідні дані, з яких рахується вартість", () => {
  it("каталог завантажився", () => assert.ok(cars.length > 10000, `лише ${cars.length} авто`));
  it("ціна більша за 0", () => assert.equal(bad(each(c => !(c.value > 0)), "немає ціни"), ""));
  it("витрата пального чи електрики більша за 0", () => assert.equal(bad(each(c => !(c.cons > 0)), "немає витрати"), ""));
  it("плагін-гібриди мають витрату електрики й частку їзди на ній", () =>
    assert.equal(bad(each(c => c.fuel === "phev" && !(c.consE > 0 && c.evShare > 0 && c.evShare <= 100)), "немає даних PHEV"), ""));
  it("знецінення від 0 до 30% на рік", () => assert.equal(bad(each(c => !(c.dep > 0 && c.dep <= 30) && `${c.id} (${c.dep})`), "дивне знецінення"), ""));
  it("рік випуску не в майбутньому", () => assert.equal(bad(each(c => c.year > NOW && `${c.id} (${c.year})`), "рік після року цін"), ""));
  it("ціна салону не менша за ціну зараз (крім рідкісних)", () => {
    // collectors' cars may cost more than new; more than a handful means a units or column mix-up
    const up = each(c => c.newPrice > 0 && c.value > c.newPrice * 1.5);
    assert.ok(up.length <= 50, bad(up, "ціна зараз у 1,5 раза більша за ціну салону"));
  });
});

describe("кожне авто з різними налаштуваннями", () => {
  const SETTINGS = [{}, {km: 0}, {km: 60000}, {years: 1}, {years: 0.5}, {years: 10}, {kasko: 2}, {gbo: 2}, {homeShare: 0}, {svcMode: 1}, {svcMode: 2}, {cityShare: 100}, {cityShare: 0}, {night: 0}, {rate: 0}, {sellPct: 0}];
  const PARTS = ["energy", "other", "depYr", "opp", "extra"];
  for (const o of SETTINGS){
    it(JSON.stringify(o), () => m.with(o, () => {
      const nan = [], sum = [], cash = [], chart = [];
      for (const c of cars){
        const r = m.calc(c);
        if (![...PARTS, "total", "svc", "fees", "endValue"].every(k => isFinite(r[k]) && r[k] >= 0)) nan.push(c.id);
        if (!near(PARTS.reduce((s, k) => s + r[k], 0), r.total, 0.01)) sum.push(c.id);
        if (!near(r.cash[r.cash.length - 1] - r.back, r.total * r.N, 1)) cash.push(c.id);
        if (Number.isInteger(r.N) && !near(r.cum[r.N], r.total * r.N, 1)) chart.push(c.id);
      }
      assert.equal([bad(nan, "NaN або від'ємна частина"), bad(sum, "частини не дають підсумок"),
        bad(cash, "гроші за періодами не сходяться з підсумком"), bad(chart, "графік за роками не сходиться з підсумком")].filter(Boolean).join("; "), "");
    }));
  }
  it("підсумок за замовчуванням від $1 500 до $80 000 на рік", () =>
    assert.equal(bad(each(c => { const t = m.calc(c).total; return (t < 1500 || t > 80000) && `${c.id} ($${Math.round(t)})`; }), "підсумок поза межами"), ""));
});

// a change of one setting moves every car's total the expected way
describe("напрямок впливу налаштувань (для кожного авто)", () => {
  function cmp(a, b, pick, test, what){
    const out = [];
    for (const c of cars){
      const x = pick(m.calcWith(c, a)), y = pick(m.calcWith(c, b));
      if (!test(x, y, c)) out.push(`${c.id} (${Math.round(x)} → ${Math.round(y)})`);
    }
    assert.equal(bad(out, what), "");
  }
  const total = r => r.total, energy = r => r.energy;
  it("більший пробіг — дорожче", () => cmp({km: 10000}, {km: 20000}, total, (x, y) => y > x, "20 000 км не дорожче за 10 000"));
  it("довше володіння — менше разових витрат на рік", () => cmp({years: 2}, {years: 6}, r => r.extra, (x, y) => y < x, "разові на рік не меншають"));
  it("вища ставка депозиту — більший недоотриманий дохід", () => cmp({rate: 3}, {rate: 8}, r => r.opp, (x, y) => y > x, "дохід не росте"));
  it("КАСКО додає витрат", () => {
    cmp({kasko: 0}, {kasko: 1}, total, (x, y) => y > x, "міні-КАСКО не додає");
    cmp({kasko: 0}, {kasko: 2}, total, (x, y) => y > x, "повне КАСКО не додає");
  });
  it("ТО: самі < СТО < дилер", () => {
    cmp({svcMode: 2}, {svcMode: 0}, r => r.maint, (x, y) => y > x, "СТО не дорожче за самостійне");
    cmp({svcMode: 0}, {svcMode: 1}, r => r.maint, (x, y) => y > x, "дилер не дорожчий за СТО");
  });
  it("дорожчий бензин: дорожче для бензинових, гібридів і PHEV; не змінює електро, дизель і газ", () =>
    cmp({}, {fuelPrice: 2.5}, energy, (x, y, c) => ["petrol", "hybrid", "phev"].includes(c.fuel) ? y > x : y === x, "не так"));
  it("дорожча електрика: дорожче для електро й PHEV, решта без змін", () =>
    cmp({}, {elecPrice: 0.2}, energy, (x, y, c) => ["ev", "phev"].includes(c.fuel) ? y > x : y === x, "не так"));
  it("більше заряджаєте вдома — дешевше електро; PHEV і так лише вдома", () =>
    cmp({homeShare: 20}, {homeShare: 90}, energy, (x, y, c) => c.fuel === "ev" ? y < x : y === x, "не так"));
  it("місто замість траси: ДВЗ дорожче, гібрид і електро дешевше", () =>
    cmp({cityShare: 0}, {cityShare: 100}, energy, (x, y, c) => ["petrol", "diesel", "lpg"].includes(c.fuel) ? y > x : y < x, "не так"));
  it("ГБО на бензиновому авто дешевше в пальному; інших не змінює", () =>
    cmp({gbo: 0}, {gbo: 1}, energy, (x, y, c) => c.fuel === "petrol" ? y < x : y === x, "не так"));
  it("електромобілі не платять пенсійний збір", () => assert.equal(bad(each(c => c.fuel === "ev" && m.calc(c).levy > 0), "електро зі збором"), ""));
  it("пенсійний збір лише для авто з ціною салону поточного року", () =>
    assert.equal(bad(each(c => m.calc(c).levy > 0 && !(c.year === NOW && c.newPrice > 0)), "збір не для нового"), ""));
  it("податок на розкіш лише для авто з переліку, поки вони не старші за межу", () =>
    assert.equal(bad(each(c => { const t = m.calc(c).tax; return (t > 0) !== (c.luxAge > 0 && NOW - c.year <= c.luxAge); }), "податок не за переліком"), ""));
});

// a change of more than 1% means the live calculation moved: formulas, prices in defaults.json or the car's data
// update the number together with a deliberate change
describe("еталон на живих даних", () => {
  const REF = {"qashqai-23": 6265};
  for (const [id, want] of Object.entries(REF)){
    it(id, () => {
      const c = m.byId(id); assert.ok(c, `еталонного авто ${id} немає в cars.csv`);
      const got = m.calc(c).total;
      assert.ok(Math.abs(got - want) / want <= 0.01, `${id}: ${Math.round(got)} $/рік замість ≈${want} (змінено формули, ціни чи дані?)`);
    });
  }
});
