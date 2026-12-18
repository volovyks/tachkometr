// Unit tests of the formulas: a made-up car with simple numbers, expected values worked out by hand.
// Inputs are frozen (tests/fixtures/defaults-2026-12-16.json, "today" = 2026-12-16), so the tests do not
// depend on price updates or the calendar. A failure means a formula in calc() changed:
// if the change is deliberate, fix the expectation here and the «Як ми рахуємо» text on the site.
"use strict";
const {describe, it} = require("node:test");
const assert = require("node:assert/strict");
const {loadModel, readJson, readText} = require("./lib/model");

const m = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2026-12-16"});
const NOW = m.nowYear();
const UAH = 45.33;

function close(got, want, msg, tol = 0.01){
  assert.ok(Number.isFinite(got), `${msg}: отримано ${got}`);
  assert.ok(Math.abs(got - want) <= tol, `${msg}: отримано ${got}, очікувалось ${want}`);
}
// the made-up car: petrol sedan, compact, 1.6 l, $10 000, 5 years old, 10%/yr, 7 l/100 km, $300 repairs
const car = o => m.car(o);
const calc = (o, set = {}, km) => m.calcWith(car(o), set, km);

describe("знімок налаштувань, від якого рахуються очікування", () => {
  it("налаштування за замовчуванням", () => {
    const s = m.sh;
    assert.equal(NOW, 2026);
    assert.deepEqual([s.km, s.years, s.refKm, s.cityShare, s.homeShare, s.night], [15000, 3, 15000, 50, 60, 1]);
    assert.deepEqual([s.fuelPrice, s.dieselPrice, s.lpgPrice, s.elecPrice, s.pubPrice, s.nightFactor], [1.73, 2.01, 1.29, 0.095, 0.53, 0.5]);
    assert.deepEqual([s.rate, s.swapIce, s.swapEv, s.sellPct, s.parkMonth, s.evExtra, s.dieselReal, s.phevReal], [4.5, 500, 1000, 3, 25, 18, 12, 0.75]);
  });
});

describe("пальне й зарядка", () => {
  it("бензин: км × л/100 км × ціна", () => close(calc({}).energy, 15000 * 7 * 1.73 / 100, "енергія"));
  it("пробіг з другого аргументу calc()", () => close(m.calc(car(), 10000).energy, 10000 * 7 * 1.73 / 100, "енергія при 10 000 км"));
  it("від'ємний пробіг рахується як 0", () => {
    const r = calc({}, {km: -5000});
    assert.equal(r.energy, 0); assert.equal(r.perKm, null);
  });
  it("місто: бензин +20% у місті, −15% на трасі, лінійно між ними", () => {
    const base = 15000 * 7 * 1.73 / 100;
    close(calc({}, {cityShare: 100}).energy, base * 1.2, "100% місто");
    close(calc({}, {cityShare: 0}).energy, base * 0.85, "100% траса");
    close(calc({}, {cityShare: 75}).energy, base * 1.1, "75% місто");
    close(calc({}, {cityShare: 150}).energy, base * 1.2, "більше 100% обрізається");
  });
  it("дизель: паспортна витрата +12% (власники на AUTO.RIA)", () => {
    close(calc({fuel: "diesel", cons: 6}).energy, 15000 * 6 * 1.12 * 2.01 / 100, "дизель з паспорта");
  });
  it("дизель з оцінкою за класом: без +12%", () => {
    close(calc({fuel: "diesel", cons: 6, est: true}).energy, 15000 * 6 * 2.01 / 100, "оцінений дизель");
  });
  it("газ із заводу (lpg): ціна газу", () => close(calc({fuel: "lpg", cons: 8}).energy, 15000 * 8 * 1.29 / 100, "lpg"));
  it("гібрид: у місті −5%, на трасі +10%", () => {
    const base = 15000 * 5 * 1.73 / 100;
    close(calc({fuel: "hybrid", cons: 5}).energy, base, "50/50");
    close(calc({fuel: "hybrid", cons: 5}, {cityShare: 100}).energy, base * 0.95, "місто");
    close(calc({fuel: "hybrid", cons: 5}, {cityShare: 0}).energy, base * 1.1, "траса");
  });
  it("електро: +18% до паспорта, середня ціна дому (нічний тариф) і швидких станцій", () => {
    const kwh = 0.6 * 0.095 * 0.5 + 0.4 * 0.53;
    close(calc({fuel: "ev", cons: 16}).energy, 15000 * 16 * 1.18 * kwh / 100, "електро");
    close(calc({fuel: "ev", cons: 16}, {homeShare: 100, night: 0}).energy, 15000 * 16 * 1.18 * 0.095 / 100, "лише вдома, денний тариф");
    close(calc({fuel: "ev", cons: 16}, {homeShare: 0}).energy, 15000 * 16 * 1.18 * 0.53 / 100, "лише швидкі станції");
    close(calc({fuel: "ev", cons: 16}, {cityShare: 100}).energy, 15000 * 16 * 1.18 * kwh / 100 * 0.9, "місто −10%");
    close(calc({fuel: "ev", cons: 16}, {cityShare: 0}).energy, 15000 * 16 * 1.18 * kwh / 100 * 1.2, "траса +20%");
  });
  it("електро не залежить від ціни бензину", () => {
    assert.equal(calc({fuel: "ev", cons: 16}, {fuelPrice: 5}).energy, calc({fuel: "ev", cons: 16}).energy);
  });
  it("плагін-гібрид: частка електрики × 0,75, заряджається лише вдома", () => {
    const sh = 0.6 * 0.75, home = 0.095 * 0.5;
    const want = 15000 * (sh * 18 * 1.18 * home + (1 - sh) * 6 * 1.73) / 100;
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 60}).energy, want, "PHEV");
    // public charging price and home share do not matter for a plug-in hybrid
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 60}, {pubPrice: 9, homeShare: 0}).energy, want, "PHEV без швидких станцій");
  });
  it("плагін-гібрид: частка електрики понад 100% обрізається", () => {
    const want = 15000 * (0.75 * 18 * 1.18 * 0.0475 + 0.25 * 6 * 1.73) / 100;
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 150}).energy, want, "PHEV 150%");
  });
  it("плагін-гібрид у місті: бензинова частина як у гібрида, електрична як в електро", () => {
    const sh = 0.45, home = 0.0475;
    close(calc({fuel: "phev", cons: 6, consE: 18, evShare: 60}, {cityShare: 100}).energy, 15000 * (sh * 18 * 0.9 * 1.18 * home + (1 - sh) * 6 * 0.95 * 1.73) / 100, "PHEV місто");
  });
});

describe("ГБО", () => {
  it("вже стоїть: газ, витрата +20%, обслуговування ГБО $30 на 15 000 км", () => {
    const r = calc({}, {gbo: 1});
    close(r.energy, 15000 * 7 * 1.2 * 1.29 / 100, "енергія на газі");
    close(r.gboSvc, 30, "обслуговування ГБО"); assert.equal(r.gboInst, 0); assert.equal(r.gbo, true);
  });
  it("обслуговування ГБО росте з пробігом", () => close(calc({}, {gbo: 1, km: 30000}).gboSvc, 60, "30 000 км"));
  it("поставлю: установка $550 разово, в разових витратах", () => {
    const r = calc({}, {gbo: 2});
    assert.equal(r.gboInst, 550); close(r.swap, 500 + 550, "разові при купівлі");
  });
  it("поставлю на безпосереднє уприскування (TSI, TFSI, GDI…): $1 100", () => {
    assert.equal(calc({name: "Skoda Octavia 1.4 TSI"}, {gbo: 2}).gboInst, 1100);
    assert.equal(calc({engine: "2.0 TFSI"}, {gbo: 2}).gboInst, 1100);
    assert.equal(calc({name: "Hyundai Tucson 1.6 T-GDI"}, {gbo: 2}).gboInst, 1100);
  });
  for (const fuel of ["diesel", "hybrid", "phev", "ev", "lpg"]){
    it(`для ${fuel} ГБО нічого не змінює`, () => {
      const o = {fuel, consE: 18, evShare: 50};
      const a = calc(o, {gbo: 2}), b = calc(o);
      assert.equal(a.gbo, false); assert.equal(a.total, b.total);
    });
  }
});

describe("страховка (ОСЦПВ за об'ємом) і КАСКО", () => {
  const ins = (o) => calc(o).ins;
  it("смуги об'єму: до 1,6 л, до 2 л, до 3 л, більше", () => {
    assert.equal(ins({cc: 1600}), Math.round(3100 / UAH));
    assert.equal(ins({cc: 1601}), Math.round(3500 / UAH));
    assert.equal(ins({cc: 2000}), Math.round(3500 / UAH));
    assert.equal(ins({cc: 2001}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 3000}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 3001}), Math.round(5100 / UAH));
  });
  it("електро: своя ціна, об'єм не важливий", () => assert.equal(ins({fuel: "ev", cc: 0}), Math.round(3100 / UAH)));
  it("об'єм з назви чи двигуна, коли engine_cc порожній", () => {
    assert.equal(ins({cc: 0, name: "Testmobile", engine: "2.5 бензин"}), Math.round(3600 / UAH));
    assert.equal(ins({cc: 0, name: "Testmobile 1.8 T"}), Math.round(3500 / UAH));
  });
  it("об'єм невідомий: оцінка $50 + ціна/400", () => assert.equal(ins({cc: 0, name: "Testmobile"}), Math.round(50 + 10000 / 400)));
  it("КАСКО міні: $200 на рік", () => close(calc({}, {kasko: 1}).kasko, 200, "міні"));
  it("КАСКО повне: 3% середньої вартості авто за кожен рік", () => {
    const v = [10000, 9000, 9000 * 0.903, 9000 * 0.903 * 0.906];
    const want = [0, 1, 2].map(t => (v[t] + v[t + 1]) / 2 * 0.03).reduce((a, b) => a + b) / 3;
    close(calc({}, {kasko: 2}).kasko, want, "повне");
  });
  it("платежі = ОСЦПВ + КАСКО + податок + паркування", () => {
    const r = calc({}, {kasko: 1});
    close(r.fees, 68 + 200 + 0 + 25 * 12, "платежі");
  });
  it("паркування: $ на місяць × 12", () => close(calc({}, {parkMonth: 0}).fees, 68, "без паркування"));
});

describe("ТО", () => {
  const maint = (o, s = {}, km) => calc(o, s, km).maint;
  it("за класом при 15 000 км: компактний бензин $220", () => assert.equal(maint({}), 220));
  it("половина від часу, половина від пробігу", () => {
    close(maint({}, {km: 30000}), 330, "30 000 км");
    close(maint({}, {km: 0}), 110, "0 км");
  });
  it("класи: малий, середній, великий; кросовер на клас вище; пікап як позашляховик", () => {
    assert.equal(maint({size: "small"}), 180);
    assert.equal(maint({size: "mid"}), 260);
    assert.equal(maint({size: "large"}), 320);
    assert.equal(maint({body: "suv", size: "compact"}), 260);
    assert.equal(maint({body: "pickup", size: "mid"}), 340);
  });
  it("поправки: преміум ×1,7, дизель ×1,15, гібрид ×0,9, понад 3 л ×1,2", () => {
    assert.equal(maint({name: "BMW 320i"}), Math.round(220 * 1.7));
    assert.equal(maint({name: "Land Rover Discovery Sport", body: "suv", size: "mid"}), Math.round(320 * 1.7));
    assert.equal(maint({fuel: "diesel"}), Math.round(220 * 1.15));
    assert.equal(maint({fuel: "hybrid"}), Math.round(220 * 0.9));
    assert.equal(maint({fuel: "phev"}), Math.round(220 * 0.9));
    assert.equal(maint({cc: 3500}), Math.round(220 * 1.2));
    assert.equal(maint({fuel: "diesel", cc: 3500, name: "Mercedes GLE 350d", body: "suv", size: "mid"}), Math.round(320 * 1.7 * 1.15 * 1.2));
  });
  it("марка рахується преміальною лише цілим словом", () => assert.equal(maint({name: "BMWish 1.6"}), 220));
  it("електро: дешевше ТО, преміум ×1,4", () => {
    assert.equal(maint({fuel: "ev"}), 120);
    assert.equal(maint({fuel: "ev", name: "BMW i3"}), Math.round(120 * 1.4));
    assert.equal(maint({fuel: "ev", cc: 5000}), 120);
  });
  it("дилер ×1,6, своїми руками ×0,6", () => {
    close(maint({}, {svcMode: 1}), 220 * 1.6, "дилер");
    close(maint({}, {svcMode: 2}), 220 * 0.6, "самі");
  });
});

describe("шини", () => {
  const tires = (o, s = {}, km) => calc(o, s, km).tires;
  it("комплект × км/45 000 + дві перевзувки", () => close(tires({}), 265 * 15000 / 45000 + 44, "компактне авто"));
  it("навіть без пробігу шини старіють: комплект на 7 років (два комплекти)", () => close(tires({}, {km: 0}), 265 * 2 / 7 + 44, "0 км"));
  it("електро: комплект +15%, ходить 35 000 км", () => close(tires({fuel: "ev"}), 265 * 1.15 * 15000 / 35000 + 44, "електро"));
  it("за ціною салону від $60 000 колеса на розмір більші", () => {
    close(tires({newPrice: 60000}), 355 * 15000 / 45000 + 50, "компактне за $60 000");
    close(tires({newPrice: 59999}), 265 * 15000 / 45000 + 44, "компактне за $59 999");
  });
  it("кросовери й пікапи: свої розміри", () => {
    close(tires({body: "suv", size: "compact"}), 380 * 15000 / 45000 + 60, "компактний кросовер");
    close(tires({body: "pickup", size: "compact"}), 470 * 15000 / 45000 + 60, "компактний пікап");
    close(tires({body: "pickup", size: "large"}), 665 * 15000 / 45000 + 80, "великий пікап");
  });
});

describe("позапланові ремонти", () => {
  it("ростуть на $45 щороку, × 0,85", () => close(calc({}).rep, (300 + 345 + 390) * 0.85 / 3, "3 роки"));
  it("за перший рік — без росту", () => close(calc({}, {years: 1}).rep, 300 * 0.85, "1 рік"));
  it("пробіг: половина ремонтів від кілометрів", () => close(calc({}, {years: 1, km: 30000}).rep, 300 * 0.85 * 1.5, "30 000 км"));
  it("дилер ×1,3, самі ×0,8", () => {
    close(calc({}, {years: 1, svcMode: 1}).rep, 300 * 0.85 * 1.3, "дилер");
    close(calc({}, {years: 1, svcMode: 2}).rep, 300 * 0.85 * 0.8, "самі");
  });
  it("стеля: 35% вартості авто, але не менше $400", () => {
    // $1 000 car, $600 repairs: 510 is over 35% of the average value (332.5), the $400 floor applies
    close(calc({value: 1000, rep: 600}, {years: 1}).rep, 400, "дешеве авто");
    // $3 000 car: 35% of (3000+2700)/2 = 997.5
    close(calc({value: 3000, rep: 2000}, {years: 1}).rep, 997.5, "стеля 35%");
  });
  it("стеля діє і після поправки на пробіг (аудит 18.12, п. 2.3)", () => close(calc({value: 1000, rep: 600}, {years: 1, km: 45000}).rep, 400, "45 000 км"));
  it("обслуговування = ТО + шини + ремонти + ГБО", () => {
    const r = calc({}, {gbo: 1});
    close(r.svc, r.maint + r.tires + r.rep + r.gboSvc, "сума");
  });
});

describe("знецінення", () => {
  it("1 рік: 10% ціни", () => {
    const r = calc({}, {years: 1});
    close(r.endValue, 9000, "кінцева ціна"); close(r.depYr, 1000, "на рік");
  });
  it("сповільнюється на 0,3 п.п. щороку", () => {
    const r = calc({});
    close(r.endValue, 10000 * 0.9 * 0.903 * 0.906, "через 3 роки");
    close(r.depYr, (10000 - 10000 * 0.9 * 0.903 * 0.906) / 3, "на рік");
  });
  it("не нижче 5% на рік", () => {
    const rates = [0.06, 0.057, 0.054, 0.051, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05];
    close(calc({dep: 6}, {years: 10}).endValue, rates.reduce((v, d) => v * (1 - d), 10000), "10 років, 6%");
  });
  it("авто, що дешевшає повільніше за 5%, дешевшає рівно", () => close(calc({dep: 4}, {years: 10}).endValue, 10000 * Math.pow(0.96, 10), "4% × 10 років"));
  it("більший пробіг: +2 п.п. на кожні 10 000 км понад 15 000; менший: −1 п.п.", () => {
    close(calc({}, {km: 25000}).d0, 12, "25 000 км");
    close(calc({}, {km: 45000}).d0, 16, "45 000 км: +6 п.п.");
    close(calc({}, {km: 5000}).d0, 9, "5 000 км");
  });
  it("не більше 60% і не менше 0% на рік", () => {
    close(calc({dep: 70}).d0, 60, "70%");
    close(calc({dep: 0.5}, {km: 0}).d0, 0, "0 км");
  });
  it("неповний рік: 0,5 року", () => {
    const r = calc({}, {years: 0.5}), end = 10000 * Math.sqrt(0.9);
    close(r.endValue, end, "кінцева ціна"); close(r.depYr, (10000 - end) / 0.5, "на рік");
  });
  it("0 років рахується як 1 рік", () => {
    const a = calc({}, {years: 0}), b = calc({}, {years: 1});
    assert.equal(a.N, 1); close(a.total, b.total, "підсумок");
  });
  it("нове з салону: за перший рік щонайменше −16%", () => {
    const o = {year: NOW, value: 30000, newPrice: 30000};
    close(calc(o, {years: 1}).endValue, 30000 * 0.84, "перший рік");
    close(calc(o, {years: 2}).endValue, 30000 * 0.84 * 0.903, "другий рік як звичайно");
    close(calc(Object.assign({}, o, {dep: 20}), {years: 1}).endValue, 30000 * 0.8, "своє знецінення більше 16%");
  });
  it("авто поточного року з оголошення (без ціни салону) — вживане (аудит 18.12, п. 2.2)", () => {
    close(calc({year: NOW, value: 30000, newPrice: 0}, {years: 1}).endValue, 27000, "без −16%");
  });
  it("рік не вказано: вік 0, але не нове без ціни салону", () => close(calc({year: 0}, {years: 1}).endValue, 9000, "без року"));
});

describe("недоотриманий дохід від грошей", () => {
  it("4,5% від середньої вартості авто за рік", () => close(calc({}, {years: 1}).opp, (10000 + 9000) / 2 * 0.045, "1 рік"));
  it("за кілька років — середнє", () => {
    const v = [10000, 9000, 9000 * 0.903, 9000 * 0.903 * 0.906];
    close(calc({}).opp, [0, 1, 2].map(t => (v[t] + v[t + 1]) / 2 * 0.045).reduce((a, b) => a + b) / 3, "3 роки");
  });
  it("ставка 0% — нуль", () => assert.equal(calc({}, {rate: 0}).opp, 0));
});

describe("разові витрати", () => {
  it("вживане: $500 при купівлі + 3% при продажі, поділено на роки", () => {
    const r = calc({});
    close(r.swap, 500, "купівля"); close(r.sell, 0.03 * r.endValue, "продаж");
    close(r.extra, (500 + 0.03 * r.endValue) / 3, "на рік");
  });
  it("електро й плагін-гібрид: $1 000 (з домашньою зарядкою)", () => {
    assert.equal(calc({fuel: "ev"}).swap, 1000);
    assert.equal(calc({fuel: "phev", consE: 18, evShare: 50}).swap, 1000);
    assert.equal(calc({fuel: "hybrid"}).swap, 500);
  });
  it("без витрат на продаж", () => assert.equal(calc({}, {sellPct: 0}).sell, 0));
  it("пенсійний збір для нового: 3% / 4% / 5% від ціни без ПДВ за порогами 165 і 290 прожиткових мінімумів", () => {
    const levy = v => calc({year: NOW, value: v, newPrice: v}).levy;
    // $12 000 / 1.2 = $10 000 = 453 300 UAH ≤ 549 120 → 3%
    close(levy(12000), 300, "3%");
    // $18 000 / 1.2 = $15 000 = 679 950 UAH ≤ 965 120 → 4%
    close(levy(18000), 600, "4%");
    // $30 000 / 1.2 = $25 000 = 1 133 250 UAH → 5%
    close(levy(30000), 1250, "5%");
    close(calc({year: NOW, value: 30000, newPrice: 30000}).swap, 500 + 1250, "збір у разових витратах");
  });
  it("пенсійний збір: межа порогу включно", () => {
    const v = 549120 / UAH * 1.2;
    close(calc({year: NOW, value: v, newPrice: v}).levy, v / 1.2 * 0.03, "рівно 165 ПМ");
  });
  it("без пенсійного збору: електро, вживане, поточного року з оголошення", () => {
    assert.equal(calc({fuel: "ev", year: NOW, value: 30000, newPrice: 30000}).levy, 0);
    assert.equal(calc({value: 30000, newPrice: 30000}).levy, 0);
    assert.equal(calc({year: NOW, value: 30000}).levy, 0);
  });
  it("плагін-гібрид платить пенсійний збір", () => assert.ok(calc({fuel: "phev", consE: 18, evShare: 50, year: NOW, value: 30000, newPrice: 30000}).levy > 0));
});

describe("податок на розкіш", () => {
  it("поки авто не старше межі з переліку", () => {
    const r = calc({year: NOW - 3, luxAge: 5});
    close(r.tax, 552, "щороку"); assert.equal(r.luxury, true);
  });
  it("зникає, коли авто стає старшим за межу", () => close(calc({year: NOW - 3, luxAge: 5}, {years: 5}).tax, 552 * 3 / 5, "3 з 5 років"));
  it("старше за межу — без податку", () => {
    const r = calc({year: NOW - 6, luxAge: 5});
    assert.equal(r.tax, 0); assert.equal(r.luxury, false);
  });
  it("не в переліку — без податку", () => assert.equal(calc({year: NOW, luxAge: 0, value: 200000}).tax, 0));
  it("неповний рік", () => close(calc({year: NOW - 1, luxAge: 5}, {years: 0.5}).tax, 552, "півроку"));
  it("входить у платежі", () => close(calc({year: NOW - 1, luxAge: 5}).fees, 68 + 552 + 300, "платежі"));
});

describe("підсумок і як він складається", () => {
  it("вигадане авто: $4 336 на рік", () => {
    const r = calc({});
    // energy 1816.50 + servicing 645.58 + fees 368 + depreciation 878.98 + money 387.13 + one-off 240.30
    close(r.energy, 1816.5, "пальне"); close(r.svc, 220 + 132.3333 + 293.25, "ТО, шини, ремонти", 0.001); close(r.fees, 368, "платежі");
    close(r.total, 4336.49, "підсумок");
  });
  it("підсумок = пальне + інше + знецінення + дохід + разові", () => {
    for (const s of [{}, {years: 7, km: 30000, kasko: 2, gbo: 2}, {years: 0.5, km: 0}]){
      const r = calc({year: NOW - 1, luxAge: 5}, s);
      close(r.total, r.energy + r.other + r.depYr + r.opp + r.extra, JSON.stringify(s));
      close(r.other, r.svc + r.fees, "інше = обслуговування + платежі");
      close(r.running, r.energy + r.other, "утримання");
    }
  });
  it("ціна кілометра", () => {
    const r = calc({});
    close(r.perKm, r.total / 15000, "$ за км", 1e-9);
  });
});

describe("графік і гроші за періодами", () => {
  it("графік на 10 років починається з разових витрат і лише росте", () => {
    const r = calc({});
    assert.equal(r.cum.length, 11); assert.equal(r.cum[0], r.swap);
    for (let i = 1; i < r.cum.length; i++) assert.ok(r.cum[i] > r.cum[i - 1], `рік ${i}`);
  });
  it("графік у році N = підсумок на рік × N", () => {
    for (const years of [1, 3, 5, 10]){
      const r = calc({year: NOW - 2, luxAge: 4}, {years, kasko: 2});
      close(r.cum[years], r.total * years, `${years} р.`, 0.5);
    }
  });
  it("гроші: старт = ціна + разові; кінець мінус повернуте при продажі = підсумок × роки", () => {
    const r = calc({}, {years: 2.5});
    assert.deepEqual([...r.cashT], [0, 1, 2, 2.5]);
    assert.equal(r.cash[0], 10000 + 500);
    close(r.cash[r.cash.length - 1] - r.back, r.total * 2.5, "сходиться", 0.5);
    close(r.back, r.endValue - r.sell, "повернуто");
  });
});

describe("суми з законів (defaults.json → law)", () => {
  it("пороги пенсійного збору = 165 і 290 прожиткових мінімумів 2026 року", () => assert.deepEqual([...m.sh.pensionUah], [165 * 3328, 290 * 3328]));
  it("податок на розкіш у доларах за курсом", () => assert.equal(m.sh.luxTax, Math.round(25000 / UAH)));
  it("поріг переліку: 375 мінімальних зарплат року переліку", () => assert.equal(m.sh.luxMin, Math.round(375 * 8647 / UAH / 100) * 100));
  it("з 1 січня береться рядок нового року", () => {
    const m27 = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2027-01-01"});
    assert.deepEqual([...m27.sh.pensionUah], [165 * 3691, 290 * 3691]);
    assert.equal(m27.nowYear(), 2026, "вік авто рахується від року цін, а не від календаря");
  });
  it("рік без свого рядка бере найближчий попередній", () => {
    const m29 = loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2029-06-01"});
    assert.deepEqual([...m29.sh.pensionUah], [165 * 3691, 290 * 3691]);
  });
  it("рік відліку віку — з поля updated", () => {
    const d = readJson("tests/fixtures/defaults-2026-12-16.json"); d.updated = "2027-01-15";
    const m2 = loadModel({defaults: d, csv: readText("tests/fixtures/reference-cars.csv"), today: "2027-01-15"});
    assert.equal(m2.nowYear(), 2027);
    // a 2026 showroom car is a year old now: no levy and no −16% first year
    const c = m2.car({year: 2026, value: 30000, newPrice: 30000});
    assert.equal(m2.calc(c).levy, 0);
  });
});
