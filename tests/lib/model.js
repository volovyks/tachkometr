// Loads the calculation from the page script (app.js, or the inline script of index.html) into Node, without a browser.
// The page script runs inside a vm with a do-nothing DOM; at the end it hands its model to window.__TM_TEST__.
// Each loadModel() call is a separate copy of the page, so tests with frozen data do not affect tests with live data.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
// the files the site serves (index.html, app.js, cars.csv, defaults.json …)
const SITE_DIR = path.join(ROOT, "site");

// any property of any DOM object is another stub, every call returns a stub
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

// a Date whose "now" is fixed, so amounts from laws (chosen by today's year) do not move with the calendar
function fixedDate(iso){
  const ms = Date.parse(iso);
  class D extends Date { constructor(...a){ if (a.length) super(...a); else super(ms); } static now(){ return ms; } }
  return D;
}

let pageScript = null;
// the page script: app.js once it is split out of index.html, otherwise the inline <script> in index.html
let pageFile = null;
function readPageScript(){
  if (pageScript) return pageScript;
  const app = path.join(SITE_DIR, "app.js");
  if (fs.existsSync(app)){
    pageScript = fs.readFileSync(app, "utf8"); pageFile = "app.js";
    if (!pageScript.includes("function calc(")) throw new Error("app.js: calc() not found");
    return pageScript;
  }
  pageFile = "index.html";
  const html = fs.readFileSync(path.join(SITE_DIR, "index.html"), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  pageScript = scripts.find(s => s.includes("function calc("));
  if (!pageScript) throw new Error("index.html: no script with calc() found");
  return pageScript;
}

const readText = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const readJson = f => JSON.parse(readText(f));

/**
 * opts.defaults — object like defaults.json (default: the live defaults.json)
 * opts.csv      — text like cars.csv (default: the live cars.csv)
 * opts.today    — ISO date for "today" inside the page (default: the real date)
 */
function loadModel(opts = {}){
  let api = null;
  const dom = stub();
  const winBase = {__TM_TEST__: a => { api = a; }, matchMedia: () => ({matches: false, addEventListener(){}}), location: {hash: "", hostname: "test", search: "", pathname: "/"}};
  const win = new Proxy(winBase, {get: (t, k) => k in t ? t[k] : dom, set: (t, k, v) => { t[k] = v; return true; }});
  const ctx = vm.createContext({window: win, document: dom, localStorage: {getItem: () => null, setItem(){}, removeItem(){}}, navigator: {userAgent: "node"},
    location: win.location, history: dom, fetch: () => new Promise(() => {}), setTimeout: () => 0, clearTimeout(){}, requestAnimationFrame: () => 0,
    console, Math, JSON, Date: opts.today ? fixedDate(opts.today + "T12:00:00Z") : Date, Object, Array, String, Number, RegExp, Error, isFinite, parseFloat, parseInt, Intl, Promise, Symbol, Map, Set,
    getComputedStyle: () => dom, ResizeObserver: function(){ return dom; }, IntersectionObserver: function(){ return dom; }, CSS: {supports: () => false}});
  winBase.document = dom;
  vm.runInContext(readPageScript(), ctx, {filename: pageFile});
  if (!api) throw new Error(pageFile + ": the script did not call window.__TM_TEST__ (was the test hook removed?)");
  const defaults = opts.defaults || readJson("site/defaults.json");
  if (!api.applyBackendDefaults(defaults)) throw new Error("defaults were not applied");
  api.initDefaults(opts.csv || readText("site/cars.csv"));
  return wrap(api, defaults);
}

// small helpers on top of the page's own API
function wrap(api, defaults){
  const m = {
    api, defaults,
    get state(){ return api.state(); },
    get sh(){ return api.state().shared; },
    get cars(){ return api.state().cars; },
    nowYear: () => api.nowYear(),
    rates: () => api.rates(),
    calc: (c, km) => api.calc(c, km),
    byId: id => api.state().cars.find(c => c.id === id) || null,
    // runs fn with some settings changed, then puts every setting back
    with(o, fn){
      const sh = api.state().shared, saved = JSON.parse(JSON.stringify(sh));
      Object.assign(sh, o);
      try { return fn(); }
      finally { Object.keys(sh).forEach(k => delete sh[k]); Object.assign(sh, saved); }
    },
    // calc for a car with some settings changed
    calcWith: (c, o, km) => m.with(o, () => api.calc(c, km)),
    // a made-up car with every field the calculation reads; override what the test is about
    car(o = {}){
      return Object.assign({id: "test-car", name: "Testmobile 1.6", year: api.nowYear() - 5, fuel: "petrol", body: "sedan", size: "compact",
        value: 10000, checked: "", dep: 10, swap: null, cons: 7, consE: 0, evShare: 0, ins: null, maint: null, rep: 300, tires: null,
        hp: 120, acc: 10, cc: 1598, engine: "", newPrice: 0, luxAge: 0, est: false, star: false, tags: [], drive: "", batt: 0, range: 0, clear: 0, seats: 5, len: 4.5}, o);
    }
  };
  return m;
}

module.exports = {loadModel, readJson, readText, ROOT, SITE_DIR};
