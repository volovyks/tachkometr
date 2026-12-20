// Shared by tests/reference.test.js and tests/update-reference.js: the frozen inputs and the settings profiles.
"use strict";
const {loadModel, readJson, readText} = require("./model");

// drivers with different habits; each is a set of changes to the default settings
const PROFILES = {
  "default": {},
  "taxi: 40,000 km, 5 years, city, installing LPG, self-service": {km: 40000, years: 5, cityShare: 80, gbo: 2, svcMode: 2},
  "careful: 8,000 km, 10 years, highway, dealer, full comprehensive, home by day": {km: 8000, years: 10, cityShare: 20, svcMode: 1, kasko: 2, homeShare: 100, night: 0},
  "half a year, no mileage, fast chargers only": {km: 0, years: 0.5, homeShare: 0, kasko: 1}
};
// the parts that are stored for each car and profile
const FIELDS = ["total", "energy", "svc", "fees", "depYr", "opp", "extra", "endValue", "levy", "tax", "ins", "maint", "tires", "rep"];

function frozenModel(){
  return loadModel({defaults: readJson("tests/fixtures/defaults-2026-12-16.json"), csv: readText("tests/fixtures/reference-cars.csv"), today: "2026-12-16"});
}
function compute(m){
  const out = {};
  for (const c of m.cars){
    out[c.id] = {name: c.name + " " + c.year};
    for (const [p, set] of Object.entries(PROFILES)){
      const r = m.calcWith(c, set);
      out[c.id][p] = Object.fromEntries(FIELDS.map(k => [k, Math.round(r[k] * 100) / 100]));
    }
  }
  return out;
}
module.exports = {PROFILES, FIELDS, frozenModel, compute, EXPECTED: "tests/fixtures/reference-expected.json"};
