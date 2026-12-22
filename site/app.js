(function () {
  var KEY = "car-true-cost-v4";
  var SHARED_IDS = [
    "years",
    "km",
    "gbo",
    "fuelPrice",
    "dieselPrice",
    "lpgPrice",
    "elecPrice",
    "pubPrice",
    "homeShare",
    "phevEl",
    "night",
    "kasko",
    "parkMonth",
    "cityShare",
    "svcMode"
  ]; // the only settings a user changes; everything else in state.shared is a fixed default
  var AUTO_FIELDS = { ins: 1, maint: 1, tires: 1, swap: 1 }; // blank in the table = filled in by rule
  var FUELS = {
    petrol: "Бензин",
    diesel: "Дизель",
    lpg: "Газ",
    hybrid: "Гібрид",
    phev: "Плагін-гібрид",
    ev: "Електро"
  };
  var FUEL_COLOR = {
    petrol: "var(--f-petrol)",
    diesel: "var(--f-diesel)",
    lpg: "var(--f-lpg)",
    hybrid: "var(--f-hybrid)",
    phev: "var(--f-phev)",
    ev: "var(--f-ev)"
  };
  var BODIES = {
    suv: "Кросовер",
    hatch: "Хетчбек",
    wagon: "Універсал",
    liftback: "Ліфтбек",
    sedan: "Седан",
    coupe: "Купе",
    mpv: "Мінівен",
    pickup: "Пікап"
  };
  var SIZES = { small: "Малий", compact: "Компактний", mid: "Середній", large: "Великий", offroad: "Позашляховик" };
  var SIZE_W = { small: 28, compact: 33, mid: 38, large: 44, offroad: 38 };
  // one "Тип" filter instead of separate body and size filters
  var TYPES = {
    "suv-small": ["Кросовер малий", "suv", "small"],
    "suv-compact": ["Кросовер компактний", "suv", "compact"],
    "suv-mid": ["Кросовер середній", "suv", "mid"],
    "suv-large": ["Кросовер великий", "suv", "large"],
    "suv-offroad": ["Позашляховик", "suv", "offroad"],
    "hatch-small": ["Хетчбек малий", "hatch", "small"],
    "hatch-compact": ["Хетчбек компактний", "hatch", "compact"],
    "hatch-mid": ["Хетчбек середній", "hatch", "mid"],
    "wagon-small": ["Універсал малий", "wagon", "small"],
    "wagon-compact": ["Універсал компактний", "wagon", "compact"],
    "wagon-mid": ["Універсал середній", "wagon", "mid"],
    "wagon-large": ["Універсал великий", "wagon", "large"],
    "liftback-compact": ["Ліфтбек компактний", "liftback", "compact"],
    "liftback-mid": ["Ліфтбек середній", "liftback", "mid"],
    "liftback-large": ["Ліфтбек великий", "liftback", "large"],
    "sedan-small": ["Седан малий", "sedan", "small"],
    "sedan-compact": ["Седан компактний", "sedan", "compact"],
    "sedan-mid": ["Седан середній", "sedan", "mid"],
    "sedan-large": ["Седан великий", "sedan", "large"],
    mpv: ["Мінівен", "mpv", "large"],
    coupe: ["Купе", "coupe", "compact"],
    pickup: ["Пікап", "pickup", "large"]
  };
  // labels start with the body, then the size, so the filter reads alphabetically by body with sizes small to large inside
  var SIZE_ORDER = { small: 0, compact: 1, mid: 2, large: 3, offroad: 4 };
  var TYPE_LABELS = {};
  Object.keys(TYPES)
    .sort(function (a, b) {
      var la = TYPES[a][0].split(" ")[0],
        lb = TYPES[b][0].split(" ")[0];
      return la.localeCompare(lb, "uk") || SIZE_ORDER[TYPES[a][2]] - SIZE_ORDER[TYPES[b][2]];
    })
    .forEach(function (k) {
      TYPE_LABELS[k] = TYPES[k][0];
    });
  function typeOf(c) {
    var sz = SIZES[c.size] ? c.size : defaultSize(c.body);
    if (c.body === "mpv" || c.body === "coupe" || c.body === "pickup") return c.body;
    if (c.body === "hatch") return sz === "small" || sz === "compact" ? "hatch-" + sz : "hatch-mid";
    if (c.body === "wagon") return "wagon-" + (sz === "offroad" ? "large" : sz);
    if (c.body === "liftback") return "liftback-" + (sz === "small" ? "compact" : sz === "offroad" ? "large" : sz);
    if (c.body === "sedan") return "sedan-" + (sz === "offroad" ? "large" : sz);
    if (c.body === "suv") return "suv-" + sz;
    return null;
  }
  function defaultSize(body) {
    return body === "sedan" || body === "liftback" ? "mid" : body === "pickup" || body === "mpv" ? "large" : "compact";
  }
  // the size word in its own span: on a phone the catalogue row leaves it out, so the line fits (the size filter and the card still show it)
  function classHtml(c) {
    var cl = classLabel(c),
      sp = cl.indexOf(" ");
    return sp > 0 ? '<span class="cla">' + esc(cl.slice(0, sp + 1)) + "</span>" + esc(cl.slice(sp + 1)) : esc(cl);
  }
  function classLabel(c) {
    var sz = SIZES[c.size] ? c.size : defaultSize(c.body);
    if (c.body === "suv" && sz === "offroad") return "Позашляховик";
    if (c.body === "pickup" && sz === "large") return "Повнорозмірний пікап";
    if (c.body === "coupe" && sz === "small") return "Малий родстер";
    var adj =
      { small: "Малий", compact: "Компактний", mid: "Середній", large: "Великий", offroad: "Позашляховий" }[sz] || "";
    if (c.body === "coupe")
      adj = { small: "Мале", compact: "Компактне", mid: "Середнє", large: "Велике", offroad: "Велике" }[sz] || "";
    var noun =
      {
        suv: "кросовер",
        hatch: "хетчбек",
        wagon: "універсал",
        liftback: "ліфтбек",
        sedan: "седан",
        coupe: "купе",
        mpv: "мінівен",
        pickup: "пікап"
      }[c.body] || "авто";
    return adj + " " + noun;
  }
  // the type filter is two rows: body (with off-roaders as their own body) and size; mpv, pickup and coupe take their size from TYPES
  var BODY_F = {
    suv: "Кросовер",
    offroad: "Позашляховик",
    sedan: "Седан",
    hatch: "Хетчбек",
    liftback: "Ліфтбек",
    wagon: "Універсал",
    mpv: "Мінівен",
    pickup: "Пікап",
    coupe: "Купе"
  };
  var SIZE_F = { small: "Малий", compact: "Компактний", mid: "Середній", large: "Великий" };
  function bodyF(c) {
    if (c._bfk === c.body + c.size) return c._bf;
    var t = typeOf(c);
    c._bfk = c.body + c.size;
    c._bf = !t ? null : t === "suv-offroad" ? "offroad" : TYPES[t][1];
    return c._bf;
  }
  function sizeF(c) {
    if (c._sfk === c.body + c.size) return c._sf;
    var t = typeOf(c),
      z = t ? TYPES[t][2] : null;
    c._sfk = c.body + c.size;
    c._sf = z === "offroad" ? "large" : z;
    return c._sf;
  }
  var COUNTRY_UA = {
    Japan: "Японія",
    Germany: "Німеччина",
    USA: "США",
    Korea: "Корея",
    China: "Китай",
    Italy: "Італія",
    France: "Франція",
    Sweden: "Швеція",
    UK: "Велика Британія",
    Czechia: "Чехія",
    Spain: "Іспанія",
    Romania: "Румунія",
    Ukraine: "Україна",
    Other: "Інше"
  };
  function driveUa(d) {
    if (!d) return "";
    var m = { FWD: "передній", RWD: "задній", AWD: "повний", "4WD": "повний" };
    return m[String(d).toUpperCase()] || d;
  }
  function yearsUa(n) {
    n = Math.round(n * 10) / 10;
    if (!Number.isInteger(n)) return plain(n) + " року";
    var m10 = n % 10,
      m100 = n % 100;
    return (
      n + (m10 === 1 && m100 !== 11 ? " рік" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? " роки" : " років")
    );
  }
  var BRAND_COUNTRY = {
    "Alfa Romeo": "Italy",
    Fiat: "Italy",
    Abarth: "Italy",
    Jeep: "USA",
    Ford: "USA",
    Chevrolet: "USA",
    Tesla: "USA",
    Rivian: "USA",
    Lincoln: "USA",
    Cadillac: "USA",
    Dodge: "USA",
    Ram: "USA",
    Chrysler: "USA",
    Fisker: "USA",
    Nissan: "Japan",
    Honda: "Japan",
    Acura: "Japan",
    Toyota: "Japan",
    Lexus: "Japan",
    Mazda: "Japan",
    Subaru: "Japan",
    Mitsubishi: "Japan",
    Suzuki: "Japan",
    Isuzu: "Japan",
    Infiniti: "Japan",
    BMW: "Germany",
    Audi: "Germany",
    VW: "Germany",
    Mercedes: "Germany",
    Opel: "Germany",
    Porsche: "Germany",
    Mini: "UK",
    Jaguar: "UK",
    "Land Rover": "UK",
    "Range Rover": "UK",
    Hyundai: "Korea",
    Kia: "Korea",
    Genesis: "Korea",
    Volvo: "Sweden",
    Polestar: "Sweden",
    Renault: "France",
    Peugeot: "France",
    "Citro\u00ebn": "France",
    Dacia: "Romania",
    Skoda: "Czechia",
    Cupra: "Spain",
    MG: "China",
    Zeekr: "China",
    Xpeng: "China",
    BYD: "China",
    Smart: "China",
    Nio: "China",
    Avatr: "China",
    Geely: "China",
    Leapmotor: "China",
    Haval: "China",
    Chery: "China",
    Changan: "China",
    Xiaomi: "China",
    GMC: "USA",
    Buick: "USA",
    Seat: "Spain",
    DS: "France",
    SsangYong: "Korea",
    KGM: "Korea",
    "Lynk & Co": "China",
    "Li Auto": "China",
    Omoda: "China",
    Jaecoo: "China",
    Exeed: "China",
    Tank: "China",
    Wey: "China",
    Ora: "China",
    GWM: "China",
    Voyah: "China",
    Denza: "China",
    Deepal: "China",
    Aito: "China",
    Hongqi: "China",
    Wuling: "China",
    Daewoo: "Korea",
    ZAZ: "Ukraine",
    Lancia: "Italy",
    "Great Wall": "China"
  };
  var BRAND_ALIAS = { "Range Rover": "Land Rover", KGM: "SsangYong" };
  var BRANDS_SORTED = Object.keys(BRAND_COUNTRY).sort(function (a, b) {
    return b.length - a.length;
  });
  var BRAND_CACHE = {};
  function brandOf(c) {
    if (c.brand) return BRAND_COUNTRY[c.brand] || BRAND_ALIAS[c.brand] ? BRAND_ALIAS[c.brand] || c.brand : "Other";
    var n = String(c.name);
    if (BRAND_CACHE[n]) return BRAND_CACHE[n];
    var res = "Other";
    for (var i = 0; i < BRANDS_SORTED.length; i++) {
      var b = BRANDS_SORTED[i];
      if (
        n.indexOf(b) === 0 &&
        (n.length === b.length || /[\s,/]/.test(n.charAt(b.length)) || (b === "MG" && /\d/.test(n.charAt(2))))
      ) {
        res = BRAND_ALIAS[b] || b;
        break;
      }
    }
    BRAND_CACHE[n] = res;
    return res;
  }
  function countryOf(c) {
    var b = brandOf(c);
    return BRAND_COUNTRY[b] || "Other";
  }
  var BRANDS = {};
  Object.keys(BRAND_COUNTRY)
    .sort(function (a, b) {
      return a.localeCompare(b);
    })
    .forEach(function (b) {
      if (!BRAND_ALIAS[b]) BRANDS[b] = b;
    });
  BRANDS.Other = "Інші";
  var BAND_EDGES = {
    USD: [10000, 15000, 20000, 30000],
    EUR: [10000, 15000, 20000, 30000],
    UAH: [500000, 700000, 1000000, 1500000]
  };
  function priceBands() {
    var c = cur(),
      e = BAND_EDGES[c],
      r = RATES[c],
      u = function (v) {
        return v / r;
      };
    var L =
      c === "UAH"
        ? ["до 500 тис. грн", "500–700 тис. грн", "700 тис.–1 млн грн", "1–1.5 млн грн", "від 1.5 млн грн"]
        : (function (s) {
            return [
              "до " + s + "10 тис.",
              s + "10–15 тис.",
              s + "15–20 тис.",
              s + "20–30 тис.",
              "від " + s + "30 тис."
            ];
          })(CUR_SYM[c]);
    return [
      [L[0], 0, u(e[0])],
      [L[1], u(e[0]), u(e[1])],
      [L[2], u(e[1]), u(e[2])],
      [L[3], u(e[2]), u(e[3])],
      [L[4], u(e[3]), 1e12]
    ];
  }
  var ACC_BANDS = [
    ["до 6 с", 0, 6],
    ["6–8 с", 6, 8],
    ["8–10 с", 8, 10],
    ["10 с+", 10, 1e9]
  ];
  var HORIZON = 10;

  function C(id, name, fuel) {
    return {
      id: id,
      name: name,
      year: 0,
      fuel: fuel,
      body: "sedan",
      size: "",
      value: 0,
      checked: "",
      dep: 0,
      swap: null,
      cons: 0,
      consE: 0,
      evShare: 0,
      ins: null,
      maint: null,
      rep: 0,
      tires: null,
      hp: 0,
      acc: 0,
      star: false,
      tags: [],
      drive: "",
      engine: "",
      batt: 0,
      range: 0,
      clear: 0,
      seats: 0,
      len: 0
    };
  }
  // running costs filled in by rule where the table leaves them blank
  // Estimate rules; replaced by defaults.json when it loads.
  var RULES = {
    osagoUah: { uptoCc1600: 3100, uptoCc2000: 3500, uptoCc3000: 3600, overCc3000: 5100, ev: 3100 },
    insurance: { base: 50, baseEv: 50, pricePer: 400 },
    servicing: {
      small: 180,
      compact: 220,
      mid: 260,
      large: 320,
      offroad: 340,
      evSmall: 100,
      evCompact: 120,
      evMid: 140,
      evLarge: 170,
      premium: 1.7,
      premiumEv: 1.4,
      diesel: 1.15,
      hybrid: 0.9,
      bigEngine: 1.2,
      bigEngineCc: 3000
    },
    tyres: { base: 150, baseEv: 190, pricePer: 200, suvExtra: 30 }
  };
  var PREMIUM_BRANDS = [
    "BMW",
    "Mercedes",
    "Audi",
    "Lexus",
    "Volvo",
    "Land Rover",
    "Range Rover",
    "Jaguar",
    "Porsche",
    "Infiniti",
    "Acura",
    "Genesis",
    "Cadillac",
    "Lincoln",
    "Alfa Romeo",
    "Maserati",
    "DS"
  ];
  function isPremium(c) {
    var n = String(c.name);
    return PREMIUM_BRANDS.some(function (b) {
      return n.indexOf(b) === 0 && /^($|[\s,\-/])/.test(n.slice(b.length));
    });
  }
  // planned servicing per year at refKm, independent-garage prices: by size class and brand, not by the car's price
  function maintCost(c) {
    var R = RULES.servicing,
      sz = SIZES[c.size] ? c.size : defaultSize(c.body),
      ev = c.fuel === "ev",
      cls;
    if (c.body === "pickup") cls = "offroad";
    else if (c.body === "suv")
      cls = { small: "compact", compact: "mid", mid: "large", large: "large", offroad: "offroad" }[sz];
    else cls = { small: "small", compact: "compact", mid: "mid", large: "large", offroad: "offroad" }[sz];
    cls = cls || "compact";
    var base = ev
      ? R[{ small: "evSmall", compact: "evCompact", mid: "evMid", large: "evLarge", offroad: "evLarge" }[cls]]
      : R[cls];
    var m = isPremium(c) ? (ev ? R.premiumEv : R.premium) : 1;
    if (c.fuel === "diesel") m *= R.diesel;
    if (c.fuel === "hybrid" || c.fuel === "phev") m *= R.hybrid;
    if (!ev && c.cc > R.bigEngineCc) m *= R.bigEngine;
    return Math.round(base * m);
  }
  var PREV_STARRED_10 = ["leaf", "cybertruck", "octavia-a7-17"]; // default stars in format 10
  var PREV_STARRED = []; // default stars before format 10; browsers saved before then keep them
  function applyBackendDefaults(d) {
    if (!d || typeof d !== "object") return false;
    [d.settings, d.builtIn].forEach(function (o) {
      if (o && typeof o === "object")
        Object.keys(o).forEach(function (k) {
          if (!(k in DEFAULTS.shared)) return;
          if (
            Array.isArray(o[k]) &&
            Array.isArray(DEFAULTS.shared[k]) &&
            o[k].every(function (x) {
              return isFinite(+x);
            })
          )
            DEFAULTS.shared[k] = o[k].map(Number);
          else if (isFinite(+o[k])) DEFAULTS.shared[k] = +o[k];
        });
    });
    var er = d.estimateRules;
    if (er && er.servicing && Array.isArray(er.servicing.premiumBrands))
      PREMIUM_BRANDS = er.servicing.premiumBrands.map(String);
    if (er && typeof er === "object")
      Object.keys(RULES).forEach(function (g) {
        if (er[g] && typeof er[g] === "object")
          Object.keys(RULES[g]).forEach(function (k) {
            if (isFinite(+er[g][k]) && (k.indexOf("pricePer") !== 0 || +er[g][k] > 0)) RULES[g][k] = +er[g][k];
          });
      });
    if (typeof d.pricesNote === "string") $("pricesNote").textContent = d.pricesNote;
    if (typeof d.feedbackUrl === "string" && /^https:\/\//.test(d.feedbackUrl)) {
      document.querySelectorAll("[data-fb]").forEach(function (a) {
        a.href = d.feedbackUrl;
        a.hidden = false;
      });
    }
    var upd = /^(\d{4})-/.exec(String(d.updated || ""));
    if (upd) NOW_YEAR = +upd[1]; // ages are counted from the year of the price data
    if (d.popularity && typeof d.popularity === "object") POP = d.popularity;
    if (Array.isArray(d.previousStarred)) PREV_STARRED = d.previousStarred.map(String);
    var cu = d.currency;
    if (cu && typeof cu === "object") {
      if (cu.rates && typeof cu.rates === "object")
        Object.keys(RATES).forEach(function (k) {
          if (isFinite(+cu.rates[k]) && +cu.rates[k] > 0) RATES[k] = +cu.rates[k];
        });
      if (RATES[cu["default"]]) DEFAULTS.currency = cu["default"];
      if (typeof cu.note === "string") RATES_NOTE = cu.note;
    }
    applyLaw(d.law);
    if (typeof d.updated === "string") PRICES_ASOF = d.updated;
    if (typeof d.pricesDate === "string") PRICES_ASOF = d.pricesDate; // fuel prices of the day (the build puts them in)
    return true;
  }
  // amounts set by law in hryvnias: they change on 1 January, so each year has its own line and the site takes the line for today's year
  var LAW = { luxListYear: 2026, luxTaxUah: 25000 };
  function lawFor(byYear, year) {
    var best = null;
    Object.keys(byYear || {}).forEach(function (y) {
      if (+y <= year && (best === null || +y > +best)) best = y;
    });
    return best === null ? null : byYear[best];
  }
  function applyLaw(law) {
    if (!law || typeof law !== "object") return;
    if (isFinite(+law.luxListYear) && +law.luxListYear > 0) LAW.luxListYear = +law.luxListYear;
    if (isFinite(+law.luxTaxUah) && +law.luxTaxUah > 0) {
      LAW.luxTaxUah = +law.luxTaxUah;
      DEFAULTS.shared.luxTax = Math.round(LAW.luxTaxUah / RATES.UAH);
    }
    // the luxury-tax threshold of the list in use: 375 minimum wages on 1 January of the list's year
    var ly = law.byYear && law.byYear[String(LAW.luxListYear)];
    if (ly && isFinite(+ly.minWageUah))
      DEFAULTS.shared.luxMin = Math.round((375 * +ly.minWageUah) / RATES.UAH / 100) * 100;
    var y = lawFor(law.byYear, new Date().getFullYear()),
      k = Array.isArray(law.pensionLivingWages) ? law.pensionLivingWages.map(Number) : null;
    // pension levy bands: 165 and 290 living wages (for able-bodied persons) on 1 January of the year the car is registered
    if (y && isFinite(+y.livingWageUah) && k && k.length === 2 && k.every(isFinite))
      DEFAULTS.shared.pensionUah = k.map(function (n) {
        return n * +y.livingWageUah;
      });
  }
  // the date of the fuel prices and exchange rates, from defaults.json "updated"
  var PRICES_ASOF = "2026-12-16";
  var MONTHS_GEN = [
    "січня",
    "лютого",
    "березня",
    "квітня",
    "травня",
    "червня",
    "липня",
    "серпня",
    "вересня",
    "жовтня",
    "листопада",
    "грудня"
  ];
  var MONTHS_NOM = [
    "січень",
    "лютий",
    "березень",
    "квітень",
    "травень",
    "червень",
    "липень",
    "серпень",
    "вересень",
    "жовтень",
    "листопад",
    "грудень"
  ];
  function asOf(kind) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(PRICES_ASOF);
    if (!m) return "";
    return kind === "month" ? MONTHS_NOM[+m[2] - 1] + " " + m[1] : +m[3] + " " + MONTHS_GEN[+m[2] - 1] + " " + m[1];
  }
  function describeBuiltIn() {
    var b = (typeof state !== "undefined" && state && state.shared) || DEFAULTS.shared;
    $("builtInText").textContent =
      "найважливіше з них — дохідність депозиту, з яким порівнюємо: " +
      plain(b.rate) +
      "% на рік (якби поставити 0% чи 9%, сума за рік змінилася б у середньому на ≈10%, а дорогі авто піднялися б чи опустилися в рейтингу). Решта впливає мало: при купівлі ви разово витрачаєте " +
      money(b.swapIce) +
      " (переоформлення й перші дрібниці), для електромобіля чи плагін-гібрида " +
      money(b.swapEv) +
      ", бо сюди входить домашня зарядна станція; при продажу втрачаєте " +
      plain(b.sellPct) +
      "% ціни на торгу чи перекупі; електромобіль бере з розетки на ≈" +
      plain(b.evExtra) +
      "% більше за паспорт (втрати при зарядці й обігрів узимку); платних доріг і кредиту не рахуємо.";
  }
  function ruleCost(c, k) {
    var p = c.value || 0,
      ev = c.fuel === "ev";
    var R = RULES;
    if (k === "ins") return Math.round((ev ? R.insurance.baseEv : R.insurance.base) + p / R.insurance.pricePer);
    if (k === "tires")
      return Math.round(
        (ev ? R.tyres.baseEv : R.tyres.base) +
          p / R.tyres.pricePer +
          (c.body === "suv" || c.body === "pickup" ? R.tyres.suvExtra : 0)
      );
    if (k === "swap") return ev || c.fuel === "phev" ? state.shared.swapEv : state.shared.swapIce;
    return 0;
  }
  function isAuto(c, k) {
    return AUTO_FIELDS[k] && (c[k] === null || c[k] === undefined || c[k] === "");
  }
  // engine size in cm³: the engine_cc column, or read from the engine text or the name ("1.5 бензин" -> 1500)
  function engineCc(c) {
    if (c.cc > 0) return c.cc;
    var m = /(?:^|[^\d.])(\d\.\d)(?![\d.])/.exec((c.engine || "") + " " + c.name);
    return m ? Math.round(parseFloat(m[1]) * 1000) : 0;
  }
  // compulsory motor insurance (ОСЦПВ), Ukraine-average prices in hryvnias by engine size; null when the engine size is unknown
  function osagoUsd(c) {
    var O = RULES.osagoUah,
      cc = engineCc(c),
      uah;
    if (c.fuel === "ev") uah = O.ev;
    else if (!cc) return null;
    else uah = cc <= 1600 ? O.uptoCc1600 : cc <= 2000 ? O.uptoCc2000 : cc <= 3000 ? O.uptoCc3000 : O.overCc3000;
    return Math.round(uah / RATES.UAH);
  }
  function cost(c, k) {
    if (k === "maint") return maintCost(c);
    if (k === "ins") {
      var o = osagoUsd(c);
      if (o !== null) return o;
    }
    return isAuto(c, k) ? ruleCost(c, k) : +c[k] || 0;
  }
  function winterRange(c) {
    return Math.round((c.range * 0.7) / 10) * 10;
  }
  var RANGE_STD = {
    WLTP: "європейський лабораторний цикл",
    EPA: "американський цикл, найближчий до реального",
    CLTC: "китайський цикл, найоптимістичніший",
    NEDC: "старий європейський цикл, дуже оптимістичний"
  };
  function rangeLine(c) {
    return (c.rangeOff > 0 ? c.rangeOff + " / " : "") + c.range + " / ❄ " + winterRange(c) + " км";
  } // official / real / winter
  function rangeHelp(c) {
    return (
      (c.rangeOff > 0
        ? c.rangeOff +
          " км — офіційно" +
          (c.rangeStd ? " за " + c.rangeStd + (RANGE_STD[c.rangeStd] ? " (" + RANGE_STD[c.rangeStd] + ")" : "") : "") +
          ", як в оголошеннях. "
        : "") +
      c.range +
      " км — реально в змішаному режимі (місто й траса) у помірну погоду. " +
      "❄ " +
      winterRange(c) +
      " км — взимку з обігрівом, приблизно на 30% менше. Для вживаного авто зі зношеною батареєю всі цифри нижчі."
    );
  }
  // ---- car data: read from cars.csv, the table served with this page ----
  var CSV_COLS = {
    id: "id",
    name: "name",
    year: "year",
    fuel: "fuel",
    body: "body",
    size: "size",
    price_usd: "value",
    price_checked: "checked",
    depreciation_pct_per_year: "dep",
    fuel_use_per_100km: "cons",
    phev_kwh_per_100km: "consE",
    phev_electric_share_pct: "evShare",
    repairs_usd: "rep",
    hp: "hp",
    accel_0_100_s: "acc",
    drive: "drive",
    engine: "engine",
    battery_kwh: "batt",
    range_km: "range",
    range_official_km: "rangeOff",
    range_standard: "rangeStd",
    clearance_mm: "clear",
    seats: "seats",
    length_m: "len",
    new_price_usd: "newPrice",
    engine_cc: "cc",
    lux_tax_max_age: "luxAge",
    brand: "brand",
    model: "model",
    generation: "gen",
    modification: "mod",
    gearbox: "gear",
    ria: "ria"
  };
  var TEXT_KEYS = {
    rangeStd: 1,
    id: 1,
    name: 1,
    fuel: 1,
    body: 1,
    size: 1,
    drive: 1,
    engine: 1,
    checked: 1,
    brand: 1,
    model: 1,
    gen: 1,
    mod: 1,
    gear: 1,
    ria: 1
  };
  var NOTES = {};
  var PRICE_SRC = {
    "ria-fuel": "за пальним, без поділу за об’ємом",
    "ria-other-fuel": "оцінка з ціни іншого пального",
    "ria-model-year": "за моделлю і роком"
  }; // cars.csv price_source
  // fields are cut out with indexOf and slice instead of being built a character at a time: about 4× faster on 6 MB
  function parseCSV(text) {
    text = String(text).replace(/^\uFEFF/, "");
    var rows = [],
      row = [],
      i = 0,
      n = text.length,
      nl = -1,
      f,
      ch;
    while (i < n) {
      if (text.charCodeAt(i) === 34) {
        // a quoted field; "" inside it is one quote
        var j = i + 1;
        f = "";
        for (;;) {
          var k = text.indexOf('"', j);
          if (k < 0) {
            f += text.slice(j);
            i = n;
            break;
          }
          if (text.charCodeAt(k + 1) === 34) {
            f += text.slice(j, k + 1);
            j = k + 2;
          } else {
            f += text.slice(j, k);
            i = k + 1;
            break;
          }
        }
      } else {
        if (nl < i) {
          nl = text.indexOf("\n", i);
          if (nl < 0) nl = n;
        }
        var c = text.indexOf(",", i);
        if (c < 0 || c > nl) c = nl;
        f = text.slice(i, c);
        i = c;
        if (f.charCodeAt(f.length - 1) === 13) f = f.slice(0, -1);
      }
      row.push(f);
      ch = text.charCodeAt(i);
      if (ch === 44) {
        i++;
        if (i >= n) row.push("");
      } else {
        if (ch === 13) i++;
        if (text.charCodeAt(i) === 10) i++;
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      }
    }
    if (row.length && (row.length > 1 || row[0] !== "")) rows.push(row);
    return rows;
  }
  // cars.min.json (built by scripts/build_site_data.py) holds the same rows as cars.csv, packed by column: ≈ 40% less to download
  function rowsFromPacked(p) {
    if (!p || p.format !== 1 || !Array.isArray(p.head) || !p.cols) throw new Error("невідомий формат cars.min.json");
    var n = p.rows,
      head = p.head,
      cols = head.map(function (h) {
        var c = p.cols[h] || {},
          out = new Array(n),
          i;
        if (c.n) for (i = 0; i < n; i++) out[i] = c.n[i] === null ? "" : String(c.n[i]);
        else if (c.d) for (i = 0; i < n; i++) out[i] = c.d[c.i[i]];
        else if (c.s) for (i = 0; i < n; i++) out[i] = c.s[i];
        else if (c.x) for (i = 0; i < n; i++) out[i] = c.x[i];
        else for (i = 0; i < n; i++) out[i] = "";
        return out;
      });
    var at = {};
    head.forEach(function (h, j) {
      at[h] = j;
    });
    var rows = [head.slice()];
    for (var i = 0; i < n; i++) {
      var r = new Array(head.length);
      for (var j = 0; j < head.length; j++) r[j] = cols[j][i];
      // a name left out of the file is "<brand> <model> <modification> (<generation>)"
      if (r[at.name] === null || r[at.name] === undefined) {
        var g = r[at.generation];
        r[at.name] =
          [r[at.brand], r[at.model], r[at.modification]]
            .filter(function (x) {
              return x;
            })
            .join(" ") + (g ? " (" + g + ")" : "");
      }
      rows.push(r);
    }
    return rows;
  }
  function parseTags(v) {
    var seen = {};
    return (Array.isArray(v) ? v : String(v || "").split(/[;,]/))
      .map(function (t) {
        return String(t).trim().replace(/\s+/g, " ").slice(0, 40);
      })
      .filter(function (t) {
        var k = t.toLowerCase();
        if (!t || seen[k]) return false;
        seen[k] = 1;
        return true;
      });
  }
  function estNote(on) {
    return on
      ? ' <a class="est" href="#how-data" data-howlink="data" title="Ця цифра оцінена за загальним правилом (пальне, вік, марка, двигун), а не розібрана вручну для цієї моделі. Натисніть, щоб дізнатися більше">оцінка</a>'
      : "";
  }
  var CSV_STARRED = []; // cars marked "starred" in cars.csv: the default shortlist saves in format 12 were made against
  function carsFromCSV(text) {
    var rows = typeof text === "string" ? parseCSV(text) : text.slice(),
      head = rows.shift().map(function (h) {
        return h.trim();
      }),
      out = [],
      seen = {};
    // which column feeds which car field, worked out once instead of for every row
    var colAt = {};
    head.forEach(function (h, j) {
      if (!(h in colAt)) colAt[h] = j;
    });
    var maps = Object.keys(CSV_COLS)
      .filter(function (h) {
        var k = CSV_COLS[h];
        return h in colAt && k !== "fuel" && k !== "id" && k !== "name";
      })
      .map(function (h) {
        var k = CSV_COLS[h];
        return { j: colAt[h], k: k, text: !!TEXT_KEYS[k], auto: !!AUTO_FIELDS[k] };
      });
    var cell = function (r, h) {
      var j = colAt[h];
      if (j === undefined) return "";
      var v = r[j];
      return v === undefined ? "" : v.trim();
    };
    rows.forEach(function (r) {
      var o = {
        id: cell(r, "id"),
        name: cell(r, "name"),
        fuel: cell(r, "fuel"),
        starred: cell(r, "starred"),
        tags: cell(r, "tags"),
        notes: cell(r, "notes"),
        src: cell(r, "price_source"),
        est: cell(r, "costs_estimated")
      };
      if (!o.id || !o.name || seen[o.id]) return;
      seen[o.id] = 1;
      var c = C(o.id, genUa(o.name), FUELS[o.fuel] ? o.fuel : "petrol");
      if (/^(yes|y|1|true|★)$/i.test(o.starred)) CSV_STARRED.push(o.id);
      c.star = false; // a new visitor starts with an empty comparison
      c.tags = parseTags(o.tags);
      for (var m = 0; m < maps.length; m++) {
        var mp = maps[m],
          v = r[mp.j];
        v = v === undefined ? "" : v.trim();
        c[mp.k] = mp.text ? v : mp.auto && v === "" ? null : numOf(v);
      }
      if (!BODIES[c.body]) c.body = "sedan";
      if (!SIZES[c.size]) c.size = defaultSize(c.body);
      if (c.gen) c.gen = genUa(c.gen);
      c.est = o.est === "yes"; // costs estimated by rule (class, age, brand), not worked out by hand
      if (!o.notes && PRICE_SRC[o.src])
        o.notes = "Ціна: AUTO.RIA, " + PRICE_SRC[o.src] + "." + (c.est ? " Витрати оцінено за класом авто." : "");
      if (o.notes) NOTES[c.id] = o.notes;
      out.push(c);
    });
    return out;
  }
  function splitYear(c) {
    if (c.year > 0) return;
    var m = String(c.name).match(/\b(19|20)\d{2}\b/);
    if (m) {
      c.year = parseInt(m[0], 10);
      c.name = c.name
        .replace(m[0], "")
        .replace(/\s{2,}/g, " ")
        .replace(/\s+([,)])/g, "$1")
        .replace(/\(\s*\)/g, "")
        .trim();
    } else c.year = NOW_YEAR;
  }
  function label(c) {
    return c.name + (c.year > 0 ? " " + c.year : "");
  }
  var DEFAULTS = {
    shared: {
      years: 3,
      km: 15000,
      gbo: 0,
      newFirst: 16,
      refKm: 15000,
      mileSens: 2,
      repMult: 0.85,
      rate: 4.5,
      fuelPrice: 1.73,
      dieselPrice: 2.01,
      lpgPrice: 1.29,
      elecPrice: 0.095,
      pubPrice: 0.53,
      homeShare: 60,
      phevEl: -1, // % of a plug-in hybrid's distance on electricity; -1: worked out for each car (phevShare)
      cityShare: 50,
      svcMode: 0,
      night: 1,
      nightFactor: 0.5,
      phevReal: 0.75,
      kasko: 0,
      sellPct: 3,
      pensionUah: [549120, 965120],
      pensionPct: [3, 4, 5],
      repGrow: 45, // repairs grow by this much a year; electric cars, and premium brands (times)
      repGrowEv: 39,
      repPremium: 1.6,
      kaskoMini: 200,
      kaskoPct: 4.2,
      parkMonth: 25,
      swapIce: 500,
      swapEv: 1000,
      luxTax: 552,
      luxMin: 71500,
      depStep: 0, // points a year the depreciation rate falls by; 0: prices of older cars show no slowing (Dec 2026)
      depFloor: 5,
      minValue: 400, // what a car is worth at the very least: metal and parts
      gboCost: 550,
      gboCostDI: 1100,
      gboService: 30,
      gboUse: 20,
      evExtra: 18,
      dieselReal: 12
    },
    filter: {
      type: [],
      body: [],
      size: [],
      fuel: [],
      country: [],
      brand: [],
      price: [],
      acc: [],
      hp: [],
      tags: [],
      q: "",
      sort: "total",
      bsort: "pop"
    },
    editing: "",
    currency: "UAH",
    period: "month",
    cars: []
  };
  var DEFAULT_BY = {},
    state;
  function initDefaults(csvText) {
    DEFAULTS.cars = carsFromCSV(csvText);
    DEFAULTS.cars.forEach(splitYear);
    DEFAULT_BY = {};
    DEFAULTS.cars.forEach(function (c) {
      DEFAULT_BY[c.id] = c;
    });
    if (!DEFAULT_BY[DEFAULTS.editing] && DEFAULTS.cars.length) DEFAULTS.editing = DEFAULTS.cars[0].id;
    state = freshState();
  }

  var ICON_PATHS = {
    offroad: "M2 16V7h5V3h23l5 4h11q2 0 2 2v7z",
    suv: "M2 16V9q0-2 2-2h5l2-4h19l7 4h7q2 0 2 3v6z",
    hatch: "M3 16V8q0-2 2-3l5-1h12q6 0 11 4l11 1q2 0 2 2v5z",
    wagon: "M2 16V7q0-3 3-3h24l6 5h9q2 0 2 2v5z",
    liftback: "M2 16v-5q0-2 2-2h3l9-5h14l6 5h8q2 0 2 2v5z",
    sedan: "M2 16v-5q0-2 2-2h6l5-5h15l6 5h8q2 0 2 2v5z",
    coupe: "M2 16v-4q0-2 3-2h5l8-5h10q8 1 14 6l4 2v3z",
    mpv: "M2 16V5q0-3 4-3h26l8 5h5q1 0 1 3v6z",
    pickup: "M2 16V8h22V3h10l6 5h5q1 0 1 2v6z"
  };
  var ICON_WIN = {
    offroad: "M8.5 4.3h6.5v3.3H8.5zM16.5 4.3H23v3.3h-6.5zM24.5 4.3h5l3.5 3.3h-8.5z",
    suv: "M10.6 7.8l1.6-3.5h5.8v3.5zM19.5 4.3h6v3.5h-6zM27 4.3h2.7l5.3 3.5h-8z",
    hatch: "M6.2 8.3V6.4q0-.8 1-1.1l3.6-.7h5.2v3.7zM17.5 4.6h4.3q4.2 0 8 3.7H17.5z",
    wagon: "M4.6 8.4V5.9q0-.7.8-.7H11v3.2zM12.5 5.2H20v3.2h-7.5zM21.5 5.2h7.1l3.8 3.2H21.5z",
    liftback: "M11.2 8.4l5.3-3.2H22v3.2zM23.5 5.2h6.1l3.6 3.2h-9.7z",
    sedan: "M12.6 8.4l3.2-3.2H22v3.2zM23.5 5.2h6.1l3.6 3.2h-9.7z",
    coupe: "M13.2 9.4l5.1-3.2H23v3.2zM24.5 6.2h3.7q3.6.4 7.1 3.2H24.5z",
    mpv: "M4.4 7V4.6q0-1.3 1.4-1.3H12V7zM13.5 3.3h7.5V7h-7.5zM22.5 3.3h5.5V7h-5.5zM29.5 3.3h2.2l5.6 3.7h-7.8z",
    pickup: "M25.5 4.3h7.9l3.5 2.9H25.5z"
  };
  // toy-like: the old silhouettes with soft corners, window cut-outs, big wheels and a headlight
  var gradN = 0;
  function carIcon(body, color, size, carId, sc) {
    var defs = "";
    if (Array.isArray(color)) {
      if (color.length === 1) color = color[0];
      else {
        var gid = "cg" + ++gradN,
          n = color.length;
        defs =
          '<defs><linearGradient id="' +
          gid +
          '">' +
          color
            .map(function (c, i) {
              return (
                '<stop offset="' +
                i / n +
                '" stop-color="' +
                c +
                '"/><stop offset="' +
                (i + 1) / n +
                '" stop-color="' +
                c +
                '"/>'
              );
            })
            .join("") +
          "</linearGradient></defs>";
        color = "url(#" + gid + ")";
      }
    }
    var k = body === "suv" && size === "offroad" ? "offroad" : ICON_PATHS[body] ? body : "sedan";
    var w = (SIZE_W[size] || 34) * (sc || 1),
      h = (w * 24) / 50; // keep the drawing's proportions; bigger classes are drawn bigger
    var attrs = carId
      ? ' data-car="' + esc(carId) + '" role="button" tabindex="0" aria-label="Details"'
      : ' aria-hidden="true"';
    var wheels = [11, 37]
      .map(function (x) {
        return (
          '<circle cx="' +
          x +
          '" cy="16.2" r="5.3" fill="var(--bg)"/><circle cx="' +
          x +
          '" cy="16.2" r="4" fill="' +
          color +
          '"/><circle cx="' +
          x +
          '" cy="16.2" r="1.5" fill="var(--bg)"/>'
        );
      })
      .join("");
    return (
      '<svg class="cicon" style="width:' +
      w.toFixed(1) +
      "px;height:" +
      h.toFixed(1) +
      'px" viewBox="-1 -1 50 24" preserveAspectRatio="xMidYMax meet"' +
      attrs +
      ">" +
      (carId ? "<title>Деталі</title>" : "") +
      defs +
      '<path d="' +
      ICON_PATHS[k] +
      '" fill="' +
      color +
      '" stroke="' +
      color +
      '" stroke-width="1.6" stroke-linejoin="round"/>' +
      '<path d="' +
      ICON_WIN[k] +
      '" fill="var(--bg)" stroke="var(--bg)" stroke-width=".5" stroke-linejoin="round"/>' +
      wheels +
      '<circle cx="' +
      (k === "coupe" ? 43.6 : 45) +
      '" cy="' +
      (k === "coupe" ? 12.6 : 11.6) +
      '" r=".9" fill="var(--bg)"/>' +
      "</svg>"
    );
  }
  function ico(n) {
    return '<svg class="i" aria-hidden="true"><use href="#i-' + n + '"/></svg>';
  }
  // a fuel name with its colour dot; the fuel filter shows the same dots, so it doubles as the legend
  function fuelHtml(f, text) {
    return FUEL_COLOR[f]
      ? '<span class="fu"><i class="fdot" style="background:' +
          FUEL_COLOR[f] +
          '"></i><span class="fnm">' +
          esc(text) +
          "</span></span>"
      : esc(text);
  }
  // the silhouette shows body and size; fuel is shown by the coloured dots next to the fuel names, since a model has several
  // the icon's colour: where the yearly cost falls among all cars, on a smooth scale from green (cheapest) to red; a hint, not a rating, so no legend
  var COST_STOPS = [
    [109, 179, 138],
    [169, 196, 106],
    [233, 185, 58],
    [229, 154, 76],
    [224, 100, 110]
  ];
  var costSorted = null;
  function costColor(p) {
    var x = Math.max(0, Math.min(1, p)) * (COST_STOPS.length - 1),
      i = Math.min(COST_STOPS.length - 2, Math.floor(x)),
      f = x - i;
    return (
      "rgb(" +
      COST_STOPS[i]
        .map(function (v, j) {
          return Math.round(v + (COST_STOPS[i + 1][j] - v) * f);
        })
        .join(",") +
      ")"
    );
  }
  function iconColor(c, vs) {
    if (!costSorted || !costSorted.length) return "currentColor";
    var t = Math.min.apply(
      null,
      (vs || [c]).map(function (o) {
        return lastResults[o.id] ? lastResults[o.id].total : Infinity;
      })
    );
    if (!isFinite(t)) return "currentColor";
    var lo = 0,
      hi = costSorted.length;
    while (lo < hi) {
      var m = (lo + hi) >> 1;
      if (costSorted[m] < t) lo = m + 1;
      else hi = m;
    }
    return costColor(lo / Math.max(1, costSorted.length - 1));
  }
  function iconFor(c, vs) {
    return carIcon(c.body, iconColor(c, vs), c.size, null);
  } // decorative: the row or name around it already opens the car
  function openCar(id) {
    if (!carById(id)) return;
    openDetails(id);
  }
  // visit statistics: events such as "star/Tesla Cybertruck AWD 2024" (only where the counter is loaded)
  // the counter script loads after the page, so an event from the first moments waits for it instead of being lost
  function gcEvent(path, title) {
    // the counter is set up by the script after app.js: an event from before the page finished parsing
    // (cars.min.json can arrive that early, see window.__tmEarly) waits for it instead of being lost
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        gcEvent(path, title);
      });
      return;
    }
    if (!window.goatcounter) return;
    var send = function () {
      try {
        window.goatcounter.count({ path: path, title: title || path, event: true });
      } catch (e) {}
    };
    if (window.goatcounter.count) return send();
    var s = document.querySelector("script[data-goatcounter]");
    if (s) s.addEventListener("load", send);
  }
  // ---- share tags: ?s=share on a shared comparison, ?s=car on a copied car link ----
  // Read once on arrival and taken off the address, so a reload, a bookmark or a link copied
  // from the address bar is not counted as a new visit from a shared link. The tag says only
  // that the link was shared, not by whom: GoatCounter sees the same as for any visit.
  var SHARE_TAGS = { share: "compare", car: "car", my: "my" };
  var shareTag = (function () {
    var m = /[?&]s=([a-z]+)/.exec(location.search);
    if (!m) return "";
    var rest = location.search
      .slice(1)
      .split("&")
      .filter(function (x) {
        return !/^s=/.test(x);
      })
      .join("&");
    try {
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    } catch (e) {}
    return SHARE_TAGS[m[1]] || "";
  })();
  function shareLink(tag, hash) {
    return location.origin + location.pathname + "?s=" + tag + "#" + hash;
  }
  // Event names: "<action>/<kind>[-variant]/<id>", the car's id (or a model page's slug) always last in the path,
  // never in the title, so GoatCounter keeps one row per car: "share/car/<id>" a press, "shared/car-copy/<id>",
  // "fromshare/car/<id>"; a comparison has no id ("share/compare", "shared/compare-copy").
  // by id: a name and year can be shared by several versions (different engines or power), and their stats must not merge
  function track(kind, c) {
    // cars the first-visit tour opens and adds as its examples are not the visitor's choice
    if (tour && !tour.own) {
      if (kind !== "open") return;
      kind = "tour";
    }
    gcEvent(kind + "/" + c.id, label(c) + (c.hp ? ", " + c.hp + " к.с." : "") + (c.drive ? ", " + c.drive : ""));
  }

  // ---- "?" help: a short note with a link to the matching part of «Як ми рахуємо» ----
  var HELP = {
    total: [
      "Скільки авто реально коштує вам щороку: пальне, утримання, знецінення, дохід, який ви не отримали з цих грошей, і разові витрати при купівлі й продажі. {total4} на рік ≈ {month4} на місяць.",
      "what"
    ],
    energy: [
      "Скільки ви витратите на бензин, дизель, газ чи електрику за рік. Наприклад, {km} км × 7 л на 100 км × {fuelL} ≈ {fuelEx}. Для електромобіля — кВт·год за середньою ціною вашої зарядки.",
      "fuel"
    ],
    energyEv: [
      "Скільки ви витратите на електрику (а плагін-гібрид — ще й на бензин) за рік: споживання на 100 км з поправкою на втрати при зарядці й зиму × ваш пробіг × середня ціна кВт·год за вашою зарядкою.",
      "charge"
    ],
    cons: [
      "Скільки авто витрачає на 100 км у змішаному циклі. З позначкою «оцінка» — оцінено з об’єму й потужності двигуна, а не з паспорта цієї моделі.",
      "fuel"
    ],
    range: [
      "Реальний запас ходу в змішаному режимі в теплу пору; взимку ≈30% менше. Офіційний показано окремо, за циклом виробника.",
      "range"
    ],
    svc: [
      "Усе, щоб авто було справним: планове ТО, позапланові ремонти, шини, а також обслуговування ГБО, якщо обрано. Залежить від класу й марки авто, віку, пробігу і того, де ви обслуговуєтесь (СТО, дилер чи самі).",
      "maint"
    ],
    fees: [
      "Обов’язкові й побутові платежі: «автоцивілка» (і КАСКО, якщо обрано), податок, паркування, мийка, штрафи та інше з ваших налаштувань.",
      "ins"
    ],
    dep: [
      "Скільки авто втратить у ціні, поки ви ним їздите, у розрахунку на рік. Відсоток беремо з цін тієї ж моделі різних років; нове авто з салону за перший рік втрачає щонайменше {newFirst}%. Купили за {depBuy}, через {years} продали за {depSell}, отже {depYr} на рік.",
      "dep"
    ],
    opp: [
      "Гроші, які ви могли б заробити, якби не купували авто, а поклали суму на депозит під {rate}%. Рахуємо від середньої ціни авто, поки ви ним володієте: для авто за {depBuy} це ≈{oppEx} на рік.",
      "opp"
    ],
    extra: [
      "Разові витрати: при купівлі — переоформлення, перевірка й дрібний ремонт (≈{swapIce}, для електромобіля чи плагін-гібрида ≈{swapEv} з домашньою зарядкою); для нового авто ще й пенсійний збір 3–5% від ціни (електромобілі не платять). При продажі — ≈{sellPct}% від ціни на торг або перекупа. Усе це ділимо на роки володіння.",
      "total"
    ],
    park: [
      "Усе, що не залежить від моделі авто, на місяць: місце для авто (двір — 0, охоронювана стоянка чи паркінг — ваша сума), мийка, платні парковки в місті, штрафи, дрібні аксесуари. Однакове для всіх авто, але впливає на те, скільки авто коштує вам загалом.",
      "total"
    ],
    km: [
      "Скільки ви проїжджаєте за рік. Від цього залежать пальне, шини, ТО, ремонти й те, як швидко авто дешевшає.",
      "km"
    ],
    city: [
      "Яку частку кілометрів ви проїжджаєте містом, а яку трасою. У таблиці — змішана витрата (50/50). У місті бензинове чи дизельне авто їсть до 20% більше, на трасі до 15% менше. Гібрид і електромобіль навпаки: у місті економніші (рекуперація), на трасі витрачають більше — електромобіль до 20%.",
      "fuel"
    ],
    svcMode: [
      "Де робите планове ТО і ремонти. СТО (незалежний сервіс) — базові ціни. Дилер: ТО ≈1,6 раза дорожче, ремонти ≈1,3 раза. Власноруч: ТО ≈0,6 (платите лише за запчастини й оливу), ремонти ≈0,8 — складне все одно везете на СТО.",
      "maint"
    ],
    gbo: [
      "Вже стоїть — рахуємо дешевший газ і обслуговування. Поставлю — ще й установку ≈{gboCost} (≈{gboCostDI} для безпосереднього уприскування), поділену на роки. Для дизелів, гібридів і електромобілів нічого не змінюється.",
      "gbo"
    ],
    years: [
      "Скільки років ви плануєте їздити цим авто, перш ніж продати. Що довше, то менше на рік припадає знецінення й разових витрат, але ремонти з роками дорожчають, а податок на розкіш може зникнути.",
      "dep"
    ],
    charge: [
      "Яку частку електромобіль чи плагін-гібрид заряджає вдома, а яку на швидких станціях (зараз {home}% вдома). Вдома електрика в кілька разів дешевша, а з нічним тарифом — ще вдвічі. Ціни за кВт·год можна змінити в «Цінах на пальне та електрику».",
      "charge"
    ],
    phevEl: [
      "Яку частку кілометрів плагін-гібрид проїжджає на електриці, решту — на бензині. Поки ви не поставили свого числа, рахуємо для кожного авто окремо: за його запасом ходу, вашим пробігом і однією зарядкою на день. Зазвичай виходить ≈45%, а за великого пробігу менше. Ваше число діятиме для всіх плагін-гібридів.",
      "charge"
    ],
    radar: [
      "Що далі точка від центру, то краще авто за цією характеристикою порівняно з усіма авто в каталозі: 50% означає, що половина авто гірші. Торкніться малого профілю, щоб додати його на великий графік (до 3 одночасно), або точки, щоб побачити число.",
      ""
    ],
    payback: [
      "Лінії показують, скільки грошей ви віддали за авто на кожен момент: ціна покупки й разові витрати, плюс пальне, страховка, обслуговування, ремонти й недоотриманий дохід від грошей, вкладених в авто. Де лінія дорожчого авто перетинає лінію дешевшого, там дорожче окупилося. Після продажу ви отримуєте назад його ринкову ціну мінус витрати на продаж, і кінцева точка — це скільки авто реально коштувало. Кінцева точка — це «Вартість на рік», помножена на строк володіння.",
      ""
    ],
    kasko: [
      "Обов’язкову ОСЦПВ рахуємо завжди. КАСКО — добровільне: міні (≈{kaskoMini} на рік) або повне (≈{kaskoPct}% ціни авто на рік). Його зазвичай беруть на нові, дорогі чи кредитні авто.",
      "ins"
    ]
  };
  var SPEC_HELP = {
    "Витрата пального": "cons",
    Споживання: "cons",
    "Бензин / електрика": "cons",
    ГБО: "gbo"
  };
  function hq(k) {
    return k && HELP[k]
      ? '<button type="button" class="hq" data-help="' + k + '" aria-label="Пояснення">?</button>'
      : "";
  }
  var hpop = document.createElement("div");
  hpop.id = "hpop";
  hpop.setAttribute("role", "tooltip");
  hpop.hidden = true;
  document.body.appendChild(hpop);
  var hpopFor = null;
  function closeHelp() {
    hpop.hidden = true;
    if (hpopFor) hpopFor.setAttribute("aria-expanded", "false");
    hpopFor = null;
  }
  function openHelp(b) {
    var h = HELP[b.getAttribute("data-help")];
    if (!h) return;
    if (hpopFor === b) {
      if (!openHelp.keep) closeHelp();
      return;
    }
    closeHelp();
    hpop.innerHTML =
      "<p>" +
      esc(fillT(h[0])) +
      "</p>" +
      (h[1] ? '<a href="#how-' + h[1] + '" data-howlink="' + h[1] + '">Детальніше про розрахунок →</a>' : "");
    var host = b.closest("dialog") || document.body;
    if (hpop.parentNode !== host) host.appendChild(hpop);
    hpop.hidden = false;
    hpopFor = b;
    b.setAttribute("aria-expanded", "true");
    var r = b.getBoundingClientRect(),
      w = hpop.offsetWidth,
      ht = hpop.offsetHeight,
      vw = document.documentElement.clientWidth;
    var left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
    var top = r.bottom + 8;
    if (top + ht > window.innerHeight - 8 && r.top - ht - 8 > 8) top = r.top - ht - 8;
    hpop.style.left = left + "px";
    hpop.style.top = top + "px";
  }
  // a list of topics at the top of «Як ми рахуємо», so a phone reader can jump instead of scrolling nine screens
  (function () {
    var toc = $("howToc");
    if (!toc) return;
    toc.innerHTML = Array.prototype.map
      .call(document.querySelectorAll("#how > p[id^='how-']"), function (p) {
        var b = p.querySelector("strong");
        if (!b) return "";
        var name = b.textContent.replace(/[.:]\s*$/, "").trim();
        return '<a href="#' + p.id + '" data-how-jump="' + p.id + '">' + esc(name) + "</a>";
      })
      .join("");
    toc.addEventListener("click", function (e) {
      var a = e.target.closest("[data-how-jump]");
      if (!a) return;
      e.preventDefault();
      var t = document.getElementById(a.getAttribute("data-how-jump"));
      if (t) t.scrollIntoView({ block: "start", behavior: glide() });
    });
  })();
  // «Як ми рахуємо» opened from a card is a step on top of the card: Back (or «‹ До авто») brings the card back
  var howFrom = null,
    keepCardStep = false;
  function setHowBack() {
    var b = document.querySelector("#how .howback"),
      t = b && b.lastChild;
    if (t && t.nodeType === 3) t.textContent = howFrom ? "До авто" : "Налаштування";
  }
  function goHow(sec) {
    closeHelp();
    var from = null;
    if ($("details").open) {
      from = { id: state.editing, tab: curTab };
      // the card's own history step stays: it is where Back returns to
      if (history.state && history.state.dt) keepCardStep = true;
      closeDetails();
    }
    setTab("settings");
    var d = $("how");
    d.open = true;
    gcEvent("how/" + sec, "Як ми рахуємо: " + sec);
    var t = document.getElementById("how-" + sec) || d;
    try {
      if (from && history.state && history.state.dt) history.pushState({ how: 1 }, "", "#how-" + sec);
      else if (from) history.replaceState({ how: 1 }, "", "#how-" + sec);
      else history.replaceState(history.state, "", "#how-" + sec);
    } catch (e) {}
    if (from) {
      howFrom = from;
      setHowBack();
    }
    setTimeout(function () {
      t.scrollIntoView({ block: "center", behavior: glide() });
      t.classList.remove("flash");
      void t.offsetWidth;
      t.classList.add("flash");
    }, 30);
  }
  document.addEventListener(
    "click",
    function (e) {
      var t = e.target;
      if (!t.closest) return;
      var b = t.closest(".hq");
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        openHelp.keep = e.pointerType === "mouse" || (e.detail > 0 && canHover);
        openHelp(b);
        openHelp.keep = false;
        return;
      }
      var a = t.closest("[data-howlink]");
      if (a) {
        e.preventDefault();
        e.stopPropagation();
        goHow(a.getAttribute("data-howlink"));
        return;
      }
      if (hpopFor && !t.closest("#hpop")) closeHelp();
    },
    true
  );
  document.addEventListener(
    "keydown",
    function (e) {
      if (e.key === "Escape" && hpopFor) {
        e.preventDefault();
        e.stopPropagation();
        var b = hpopFor;
        closeHelp();
        b.focus();
      }
    },
    true
  );
  // hover shows the note on devices with a mouse; a short delay lets the pointer reach the link inside it
  var canHover = false,
    hTimer = null;
  function keepHelp() {
    clearTimeout(hTimer);
  }
  function leaveHelp() {
    clearTimeout(hTimer);
    hTimer = setTimeout(closeHelp, 250);
  }
  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse" || !e.target.closest) return;
    canHover = true;
    var b = e.target.closest(".hq");
    if (b) {
      keepHelp();
      if (hpopFor !== b) openHelp(b);
    } else if (e.target.closest("#hpop")) keepHelp();
  });
  document.addEventListener("pointerout", function (e) {
    if (e.pointerType !== "mouse" || !hpopFor || !e.target.closest) return;
    var from = e.target.closest(".hq, #hpop"),
      to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest(".hq, #hpop") : null;
    if (from && from !== to) leaveHelp();
  });
  window.addEventListener(
    "scroll",
    function () {
      if (hpopFor) closeHelp();
    },
    { passive: true }
  );
  window.addEventListener("resize", function () {
    if (hpopFor) closeHelp();
  });

  function fuelLabel(c) {
    return c.fuel === "petrol" && +state.shared.gbo >= 1 ? "Бензин + ГБО" : FUELS[c.fuel];
  }
  // a short line in the details: what LPG saves on fuel, or why it does not apply
  function gboEffect(c) {
    var sh = state.shared,
      mode = +sh.gbo;
    if (mode !== 1 && mode !== 2) return "";
    if (c.fuel !== "petrol")
      return c.fuel === "lpg"
        ? "вже на газі"
        : "не ставиться на " +
            ({ diesel: "дизель", hybrid: "гібриди", phev: "плагін-гібриди", ev: "електромобілі" }[c.fuel] || "це авто");
    sh.gbo = 0;
    var a = calc(c);
    sh.gbo = mode;
    var g = calc(c);
    var fuelSave = a.energy - g.energy,
      svc = g.gboSvc,
      net = fuelSave - svc;
    var t = "газ дешевший на " + money(fuelSave) + "/рік, обслуговування −" + money(svc) + "/рік";
    if (mode === 1)
      return t + " → " + (net >= 0 ? "заощаджуєте " + money(net) : "дорожче на " + money(-net)) + " на рік";
    var inst = g.gboInst,
      gain = net * g.N - inst;
    t += ", установка " + money(inst) + " → за " + yearsUa(g.N) + " ";
    if (gain >= 0) return t + "заощадите " + money(gain);
    return (
      t +
      "−" +
      money(-gain) +
      (net > 0 ? ", окупиться за ≈" + plain(Math.round((inst / net) * 10) / 10) + " р." : ", не окупиться")
    );
  }

  // ---- model pages: auto/<model>/, static pages for search engines and link previews ----
  // Built by scripts/build_model_pages.js, which takes the addresses from here, so the app and the pages agree.
  // Names people type into Google: the table keeps the short ones.
  var BRAND_FULL = { VW: "Volkswagen", Mercedes: "Mercedes-Benz", ZAZ: "ЗАЗ" };
  // Ukrainian letters in Latin (the national transliteration), for addresses
  var UA_LAT = {
    а: "a",
    б: "b",
    в: "v",
    г: "h",
    ґ: "g",
    д: "d",
    е: "e",
    є: "ye",
    ж: "zh",
    з: "z",
    и: "y",
    і: "i",
    ї: "yi",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "kh",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "shch",
    ь: "",
    ю: "yu",
    я: "ya",
    "’": "",
    "'": ""
  };
  function brandFull(b) {
    return BRAND_FULL[b] || b;
  }
  function slugOf(str) {
    var s = String(str)
      .toLowerCase()
      .replace(/[а-яієїґ’']/g, function (ch) {
        return UA_LAT[ch] !== undefined ? UA_LAT[ch] : ch;
      });
    if (s.normalize) s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    return s
      .replace(/&/g, " and ")
      .replace(/\+/g, " plus ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }
  function modelSlug(c) {
    return slugOf(brandFull(c.brand) + " " + c.model);
  }
  function brandSlug(brand) {
    return slugOf(brandFull(brand));
  }
  // the model page with this version picked: its buttons open this version, and messengers show the model and its cost;
  // tag "car" marks a link someone shared (the page counts the visit, like ?s=car on the site)
  function modelPageUrl(c, tag) {
    return (
      location.origin +
      location.pathname.replace(/[^/]*$/, "") +
      "auto/" +
      modelSlug(c) +
      "/?car=" +
      encodeURIComponent(c.id) +
      (tag ? "&s=" + tag : "")
    );
  }

  // ---- AUTO.RIA links: brand and model pages checked on auto.ria.com (Dec 2026), with the car's year ----
  var RIA_BRAND = {
    Alfa: ["alfa-romeo", 2],
    Great: ["great-wall", 2],
    Land: ["land-rover", 2],
    Lynk: ["lynk-co", 3],
    Li: ["li-auto", 2],
    "Mercedes-AMG": ["mercedes-benz", 1],
    Mercedes: ["mercedes-benz", 1],
    VW: ["volkswagen", 1],
    Range: ["land-rover", 0],
    MG4: ["mg", 0],
    MG5: ["mg", 0],
    KGM: ["ssangyong", 1],
    GWM: ["great-wall", 1]
  };
  var RIA_NO_BRAND = ["exeed", "jaecoo", "omoda", "wey"];
  var RIA_MODEL = {
    "peugeot|208": "208",
    "peugeot|508": "508",
    "porsche|718-cayman": "718-cayman",
    "porsche|911": "911",
    "peugeot|2008": "2008",
    "peugeot|3008": "3008",
    "peugeot|5008": "5008",
    "alfa-romeo|stelvio": "stelvio",
    "jeep|renegade": "renegade",
    "fiat|500e": "500e",
    "nissan|qashqai": "qashqai",
    "bmw|330i": "3-series",
    "hyundai|ioniq": "ioniq",
    "nissan|leaf": "leaf",
    "volkswagen|e-golf": "e-golf",
    "renault|zoe": "zoe",
    "chevrolet|bolt": "bolt-ev",
    "volkswagen|id-4": "id-4",
    "volkswagen|id-3": "id-3",
    "hyundai|kona": "kona",
    "kia|e-niro": "e-niro",
    "tesla|model-3": "model-3",
    "toyota|prius": "prius",
    "kia|niro": "niro",
    "mitsubishi|outlander": "outlander",
    "toyota|yaris": "yaris",
    "toyota|corolla": "corolla",
    "toyota|camry": "camry",
    "renault|logan": "logan",
    "renault|duster": "duster",
    "kia|forte": "forte",
    "hyundai|elantra": "elantra",
    "hyundai|accent": "accent",
    "dacia|sandero": "sandero",
    "skoda|fabia": "fabia",
    "volkswagen|golf": "golf",
    "honda|civic": "civic",
    "mazda|3": "3",
    "hyundai|tucson": "tucson",
    "skoda|octavia": "octavia",
    "toyota|c-hr": "c-hr",
    "suzuki|vitara": "vitara",
    "mazda|cx-5": "cx-5",
    "toyota|rav4": "rav4",
    "honda|hr-v": "hr-v",
    "honda|cr-v": "cr-v",
    "alfa-romeo|tonale": "tonale",
    "alfa-romeo|junior": "junior",
    "suzuki|swift": "swift",
    "mini|cooper": "cooper",
    "suzuki|jimny": "jimny",
    "alfa-romeo|giulia": "giulia",
    "ford|fusion": "fusion",
    "ford|mustang": "mustang",
    "ford|escape": "escape",
    "ford|maverick": "maverick",
    "chevrolet|camaro": "camaro",
    "jeep|wrangler": "wrangler",
    "kia|soul": "soul",
    "kia|ev6": "ev6",
    "kia|sorento": "sorento",
    "kia|stinger": "stinger",
    "genesis|g70": "g70",
    "tesla|model-y": "model-y",
    "volkswagen|t-roc": "t-roc",
    "renault|clio": "clio",
    "volkswagen|tiguan": "tiguan",
    "opel|corsa": "corsa",
    "ford|puma": "puma",
    "fiat|500": "500",
    "volkswagen|polo": "polo",
    "bmw|x1": "x1",
    "mercedes-benz|glc": "glc-class",
    "audi|a3": "a3",
    "mercedes-benz|a": "a-class",
    "audi|q3": "q3",
    "skoda|kodiaq": "kodiaq",
    "skoda|kamiq": "kamiq",
    "dacia|jogger": "jogger",
    "toyota|aygo": "aygo",
    "citroen|c3": "c3",
    "renault|captur": "captur",
    "volvo|xc40": "xc40",
    "volvo|xc60": "xc60",
    "bmw|x3": "x3",
    "mercedes-benz|c": "c-class",
    "audi|a4": "a4",
    "skoda|superb": "superb",
    "volkswagen|passat": "passat",
    "kia|ceed": "ceed",
    "hyundai|i30": "i30",
    "nissan|juke": "juke",
    "mg|zs": "zs",
    "cupra|formentor": "formentor",
    "bmw|118i": "1-series",
    "dacia|spring": "spring",
    "renault|megane": "megane",
    "skoda|enyaq": "enyaq",
    "peugeot|e-208": "e-208",
    "fiat|panda": "panda",
    "ford|focus": "focus",
    "opel|astra": "astra",
    "mercedes-benz|gla": "gla-class",
    "bmw|530i": "5-series",
    "mercedes-benz|e": "e-class",
    "audi|q5": "q5",
    "land-rover|range-rover": "range-rover",
    "jeep|compass": "compass",
    "lexus|nx": "nx",
    "lexus|rx": "rx",
    "ford|f-150": "f-150",
    "chevrolet|silverado": "silverado",
    "ram|1500": "1500",
    "nissan|rogue": "rogue",
    "chevrolet|equinox": "equinox",
    "toyota|tacoma": "tacoma",
    "ford|explorer": "explorer",
    "jeep|grand-cherokee": "grand-cherokee",
    "subaru|crosstrek": "crosstrek",
    "honda|accord": "accord",
    "subaru|outback": "outback",
    "toyota|highlander": "highlander",
    "nissan|sentra": "sentra",
    "hyundai|santa-fe": "santa-fe",
    "kia|telluride": "telluride",
    "ford|bronco": "bronco",
    "toyota|tundra": "tundra",
    "mazda|cx-30": "cx-30",
    "chevrolet|malibu": "malibu",
    "dodge|charger": "charger",
    "toyota|sienna": "sienna",
    "honda|odyssey": "odyssey",
    "chrysler|pacifica": "pacifica",
    "jeep|cherokee": "cherokee",
    "nissan|altima": "altima",
    "volkswagen|jetta": "jetta",
    "volkswagen|atlas": "atlas",
    "hyundai|sonata": "sonata",
    "kia|k5": "k5",
    "toyota|4runner": "4runner",
    "subaru|forester": "forester",
    "chevrolet|traverse": "traverse",
    "ford|edge": "edge",
    "lexus|es": "es",
    "honda|pilot": "pilot",
    "hyundai|palisade": "palisade",
    "toyota|land-cruiser": "land-cruiser",
    "toyota|hilux": "hilux",
    "honda|fit": "fit",
    "nissan|note": "note",
    "mazda|6": "6",
    "mitsubishi|eclipse": "eclipse",
    "suzuki|sx4": "sx4",
    "hyundai|creta": "creta",
    "hyundai|grandeur": "grandeur",
    "kia|carnival": "carnival",
    "kia|seltos": "seltos",
    "hyundai|venue": "venue",
    "byd|song": "song",
    "byd|dolphin": "dolphin",
    "byd|seagull": "seagull",
    "byd|atto-3": "atto-3",
    "byd|qin": "qin",
    "zeekr|001": "001",
    "xiaomi|su7": "su7",
    "haval|h6": "h6",
    "haval|jolion": "jolion",
    "chery|tiggo": "tiggo",
    "geely|coolray": "coolray",
    "mg|hs": "hs",
    "isuzu|d-max": "d-max",
    "lexus|ux": "ux",
    "infiniti|qx50": "qx50",
    "kia|ev3": "ev3",
    "nissan|ariya": "ariya",
    "toyota|bz4x": "bz4x",
    "toyota|venza": "venza",
    "genesis|gv70": "gv70",
    "genesis|gv60": "gv60",
    "audi|q4-e-tron": "q4-e-tron",
    "polestar|2": "2",
    "polestar|3": "3",
    "lincoln|corsair": "corsair",
    "acura|rdx": "rdx",
    "mazda|cx-60": "cx-60",
    "jaguar|i-pace": "i-pace",
    "land-rover|discovery": "discovery",
    "land-rover|defender": "defender",
    "rivian|r1t": "r1t",
    "rivian|r1s": "r1s",
    "kia|ev9": "ev9",
    "chevrolet|blazer": "blazer",
    "subaru|solterra": "solterra",
    "honda|e-ns1": "ens1",
    "zeekr|x": "x",
    "audi|e-tron": "e-tron",
    "audi|q8": "q8",
    "mercedes-benz|eqc": "eqc",
    "mercedes-benz|eqa": "eqa",
    "mercedes-benz|eqb": "eqb",
    "mercedes-benz|eqe": "eqe",
    "bmw|ix3": "ix3",
    "bmw|ix": "ix",
    "tesla|model-x": "model-x",
    "volvo|ex30": "ex30",
    "volvo|c40-recharge": "c40-recharge",
    "volkswagen|id-6": "id-6",
    "cupra|tavascan": "tavascan",
    "renault|scenic": "scenic",
    "smart|1": "1",
    "avatr|11": "11",
    "genesis|electrified-gv70": "gv70",
    "lexus|rz": "rz",
    "cadillac|lyriq": "lyriq",
    "porsche|macan": "macan",
    "peugeot|e-2008": "e-2008",
    "opel|mokka-e": "mokka-e",
    "mazda|mx-30": "mx-30",
    "mg|marvel-r": "marvel-r",
    "leapmotor|c10": "c10",
    "fisker|ocean": "ocean",
    "jeep|avenger": "avenger",
    "toyota|avalon": "avalon",
    "toyota|crown": "crown",
    "toyota|sequoia": "sequoia",
    "toyota|proace": "proace",
    "toyota|gr-yaris": "yaris",
    "toyota|gr86": "gr86",
    "toyota|gr-supra": "gr-supra",
    "volkswagen|up": "up",
    "volkswagen|e-up": "e-up",
    "volkswagen|taigo": "taigo",
    "volkswagen|t-cross": "t-cross",
    "volkswagen|arteon": "arteon",
    "volkswagen|touareg": "touareg",
    "volkswagen|taos": "taos",
    "volkswagen|id-5": "id-5",
    "volkswagen|id-7": "id-7",
    "volkswagen|id": "id",
    "volkswagen|multivan": "multivan",
    "volkswagen|caddy": "caddy",
    "volkswagen|amarok": "amarok",
    "hyundai|i10": "i10",
    "hyundai|i20": "i20",
    "hyundai|bayon": "bayon",
    "hyundai|staria": "staria",
    "kia|picanto": "picanto",
    "kia|rio": "rio",
    "kia|stonic": "stonic",
    "kia|xceed": "xceed",
    "kia|sportage": "sportage",
    "ford|fiesta": "fiesta",
    "ford|kuga": "kuga",
    "ford|expedition": "expedition",
    "ford|ranger": "ranger",
    "ford|tourneo-custom": "tourneo-custom",
    "honda|jazz": "jazz",
    "honda|zr-v": "zr-v",
    "honda|passport": "passport",
    "honda|ridgeline": "ridgeline",
    "honda|e": "e",
    "honda|prologue": "prologue",
    "nissan|micra": "micra",
    "nissan|kicks": "kicks",
    "nissan|x-trail": "x-trail",
    "nissan|murano": "murano",
    "nissan|pathfinder": "pathfinder",
    "nissan|armada": "armada",
    "nissan|frontier": "frontier",
    "nissan|navara": "navara",
    "nissan|maxima": "maxima",
    "nissan|z": "z",
    "chevrolet|spark": "spark",
    "chevrolet|trax": "trax",
    "chevrolet|trailblazer": "trailblazer",
    "chevrolet|tahoe": "tahoe",
    "chevrolet|suburban": "suburban",
    "chevrolet|colorado": "colorado",
    "chevrolet|corvette": "corvette",
    "gmc|terrain": "terrain",
    "gmc|acadia": "acadia",
    "gmc|sierra": "sierra",
    "gmc|yukon": "yukon",
    "gmc|hummer-ev": "hummer-ev",
    "buick|encore": "encore",
    "buick|envision": "envision",
    "buick|enclave": "enclave",
    "cadillac|xt4": "xt4",
    "cadillac|xt5": "xt5",
    "cadillac|xt6": "xt6",
    "cadillac|escalade": "escalade",
    "cadillac|ct5": "ct5",
    "lincoln|nautilus": "nautilus",
    "lincoln|aviator": "aviator",
    "lincoln|navigator": "navigator",
    "dodge|durango": "durango",
    "dodge|challenger": "challenger",
    "dodge|hornet": "hornet",
    "ram|2500": "2500",
    "chrysler|300": "300",
    "jeep|wagoneer": "wagoneer",
    "jeep|gladiator": "gladiator",
    "tesla|model-s": "model-s",
    "tesla|cybertruck": "cybertruck",
    "bmw|ix1": "ix1",
    "bmw|x2": "x2",
    "bmw|x4": "x4",
    "bmw|x5": "x5",
    "bmw|x6": "x6",
    "bmw|x7": "x7",
    "bmw|320d": "3-series",
    "bmw|330e": "3-series",
    "bmw|m340i": "3-series",
    "bmw|i4": "i4",
    "bmw|520d": "5-series",
    "bmw|i5": "i5",
    "bmw|740i": "7-series",
    "bmw|m3": "m3",
    "bmw|m2": "m2",
    "bmw|z4": "z4",
    "bmw|220i": "2-series",
    "mercedes-benz|cla": "cla-class",
    "mercedes-benz|s": "s-class",
    "mercedes-benz|glb": "glb-class",
    "mercedes-benz|gle": "gle-class",
    "mercedes-benz|gls": "gls-class",
    "mercedes-benz|g": "g-class",
    "mercedes-benz|eqs": "eqs",
    "mercedes-benz|v": "v-class",
    "mercedes-benz|sprinter": "sprinter",
    "mercedes-benz|citan": "citan",
    "audi|a1": "a1",
    "audi|s3": "s3",
    "audi|a5": "a5",
    "audi|a6": "a6",
    "audi|a8": "a8",
    "audi|q2": "q2",
    "audi|q7": "q7",
    "audi|rs-3": "rs3",
    "porsche|cayenne": "cayenne",
    "porsche|panamera": "panamera",
    "porsche|taycan": "taycan",
    "volvo|xc90": "xc90",
    "volvo|ex40": "ex40",
    "volvo|s60": "s60",
    "volvo|v60": "v60",
    "volvo|v90": "v90",
    "jaguar|f-pace": "f-pace",
    "jaguar|e-pace": "e-pace",
    "jaguar|xf": "xf",
    "jaguar|f-type": "f-type",
    "mini|countryman": "countryman",
    "skoda|scala": "scala",
    "skoda|karoq": "karoq",
    "seat|ibiza": "ibiza",
    "seat|arona": "arona",
    "seat|leon": "leon",
    "seat|ateca": "ateca",
    "seat|tarraco": "tarraco",
    "cupra|born": "born",
    "renault|arkana": "arkana",
    "renault|austral": "austral",
    "renault|kadjar": "kadjar",
    "renault|koleos": "koleos",
    "dacia|duster": "duster",
    "renault|espace": "espace",
    "renault|kangoo": "kangoo",
    "peugeot|308": "308",
    "peugeot|e-308": "e-308",
    "peugeot|e-3008": "e-3008",
    "peugeot|rifter": "rifter",
    "citroen|c4": "c4",
    "citroen|e-c4": "e-c4",
    "citroen|c5": "c5",
    "citroen|berlingo": "berlingo",
    "opel|mokka": "mokka",
    "opel|crossland": "crossland",
    "opel|grandland": "grandland",
    "opel|insignia": "insignia",
    "opel|zafira": "zafira",
    "ds|7": "7",
    "ds|4": "4",
    "fiat|tipo": "tipo",
    "fiat|500x": "500x",
    "fiat|600e": "600e",
    "fiat|doblo": "doblo",
    "mazda|2": "2",
    "mazda|cx-3": "cx-3",
    "mazda|cx-50": "cx-50",
    "mazda|cx-90": "cx-90",
    "mazda|cx-9": "cx-9",
    "subaru|impreza": "impreza",
    "subaru|wrx": "wrx",
    "subaru|ascent": "ascent",
    "mitsubishi|asx": "asx",
    "mitsubishi|pajero": "pajero",
    "mitsubishi|l200": "l200",
    "suzuki|ignis": "ignis",
    "lexus|lbx": "lbx",
    "lexus|is": "is",
    "lexus|gx": "gx",
    "lexus|lx": "lx",
    "lexus|ls": "ls",
    "lexus|tx": "tx",
    "genesis|g80": "g80",
    "genesis|electrified-g80": "g80",
    "genesis|g90": "g90",
    "genesis|gv80": "gv80",
    "acura|integra": "integra",
    "acura|tlx": "tlx",
    "acura|mdx": "mdx",
    "infiniti|q50": "q50",
    "infiniti|qx60": "qx60",
    "infiniti|qx80": "qx80",
    "ssangyong|korando": "korando",
    "ssangyong|tivoli": "tivoli",
    "ssangyong|rexton": "rexton",
    "ssangyong|torres": "torres",
    "byd|han": "han",
    "byd|tang": "tang",
    "byd|seal": "seal",
    "byd|yuan": "yuan",
    "denza|d9": "d9",
    "denza|n7": "n7",
    "geely|monjaro": "monjaro",
    "geely|atlas": "atlas",
    "geely|geometry-c": "geometry-c",
    "geely|emgrand": "emgrand",
    "lynk-co|01": "01",
    "lynk-co|09": "09",
    "zeekr|009": "009",
    "zeekr|007": "007",
    "chery|arrizo-8": "arrizo-8",
    "haval|dargo": "dargo",
    "haval|h9": "h9",
    "great-wall|poer": "poer",
    "mg|mg4": "4",
    "mg|mg5": "5",
    "mg|cyberster": "cyberster",
    "changan|uni-k": "uni-k",
    "deepal|s07": "s07",
    "avatr|12": "12",
    "li-auto|l7": "l7",
    "li-auto|l9": "l9",
    "li-auto|l6": "l6",
    "aito|m9": "m9",
    "nio|et5": "et5",
    "nio|es8": "es8",
    "xpeng|p7": "p7",
    "xpeng|g3i": "g3i",
    "voyah|free": "free",
    "hongqi|e-hs9": "e-hs9",
    "hongqi|h5": "h5",
    "smart|3": "3",
    "skoda|rapid": "rapid",
    "nissan|e-nv200": "e-nv200",
    "opel|ampera-e": "ampera-e",
    "byd|e2": "e2",
    "honda|insight": "insight",
    "bmw|i3": "i3",
    "audi|q6-e-tron": "q6-e-tron",
    "byd|sea-lion": "sea-lion-07",
    "geely|galaxy-e5": "galaxy-e5",
    "kia|ev5": "ev5",
    "mini|aceman": "aceman",
    "polestar|4": "4",
    "volkswagen|id-unyx": "id-unyx",
    "volvo|ex90": "ex90",
    "xpeng|g6": "g6",
    "xpeng|g9": "g9",
    "zeekr|7x": "7x",
    "volkswagen|touran": "touran",
    "volkswagen|sharan": "sharan",
    "seat|alhambra": "alhambra",
    "renault|trafic": "trafic",
    "renault|sandero": "sandero",
    "toyota|auris": "auris",
    "toyota|avensis": "avensis",
    "lexus|ct200h": "ct",
    "kia|optima": "optima",
    "ford|mondeo": "mondeo",
    "ford|transit": "transit",
    "ford|c-max": "c-max",
    "opel|vivaro": "vivaro",
    "peugeot|expert": "expert",
    "peugeot|301": "301",
    "citroen|c-elysee": "c-elysee",
    "fiat|500l": "500l",
    "mercedes-benz|vito": "vito",
    "volvo|v40": "v40",
    "dodge|journey": "journey",
    "dodge|grand-caravan": "grand-caravan",
    "subaru|legacy": "legacy",
    "smart|fortwo": "fortwo",
    "chevrolet|cruze": "cruze",
    "chevrolet|volt": "volt",
    "dacia|logan": "logan",
    "mazda|mx-5": "mx-5",
    "toyota|gt86": "gt-86",
    "alfa-romeo|giulietta": "giulietta",
    "bmw|320i": "3-series",
    "bmw|328i": "3-series",
    "bmw|520i": "5-series",
    "bmw|525i": "5-series",
    "bmw|528i": "5-series",
    "bmw|530d": "5-series",
    "byd|f3": "f3",
    "byd|leopard-3": "leopard-3",
    "cadillac|optiq": "optiq",
    "chery|amulet": "amulet",
    "chevrolet|aveo": "aveo",
    "chevrolet|captiva": "captiva",
    "chevrolet|epica": "epica",
    "chevrolet|lacetti": "lacetti",
    "chrysler|200": "200",
    "chrysler|300c": "300c",
    "chrysler|town": "town-country",
    "dacia|bigster": "bigster",
    "daewoo|lanos": "lanos",
    "daewoo|matiz": "matiz",
    "daewoo|nexia": "nexia",
    "daewoo|sens": "sens",
    "dodge|avenger": "avenger",
    "dodge|caliber": "caliber",
    "dodge|ram-1500": "ram-1500",
    "fiat|linea": "linea",
    "geely|ck": "ck",
    "geely|mk": "mk",
    "great-wall|haval": "haval",
    "great-wall|hover": "hover",
    "hyundai|getz": "getz",
    "hyundai|ix35": "ix35",
    "infiniti|g37": "g37",
    "infiniti|m37": "m37",
    "infiniti|qx70": "qx70",
    "jeep|patriot": "patriot",
    "kia|cerato": "cerato",
    "kia|ev4": "ev4",
    "lancia|delta": "delta",
    "lancia|flavia": "flavia",
    "lancia|musa": "musa",
    "lancia|phedra": "phedra",
    "lancia|thema": "thema",
    "lancia|thesis": "thesis",
    "lancia|voyager": "voyager",
    "lancia|ypsilon": "ypsilon",
    "land-rover|freelander": "freelander",
    "lexus|ct": "ct",
    "mazda|cx-7": "cx-7",
    "mercedes-benz|b": "b-class",
    "mercedes-benz|cls": "cls-class",
    "mercedes-benz|gl": "gl-class",
    "mercedes-benz|glk": "glk-class",
    "mitsubishi|grandis": "grandis",
    "mitsubishi|lancer": "lancer",
    "mitsubishi|i-miev": "i-miev",
    "opel|antara": "antara",
    "opel|combo": "combo",
    "opel|vectra": "vectra",
    "peugeot|307": "307",
    "peugeot|407": "407",
    "peugeot|partner": "partner",
    "renault|5": "5",
    "renault|fluence": "fluence",
    "renault|laguna": "laguna",
    "seat|toledo": "toledo",
    "skoda|elroq": "elroq",
    "skoda|roomster": "roomster",
    "skoda|yeti": "yeti",
    "subaru|xv": "xv",
    "suzuki|grand-vitara": "grand-vitara",
    "volkswagen|transporter": "transporter",
    "volvo|s80": "s80",
    "volvo|xc70": "xc70",
    "xiaomi|yu7": "yu7",
    "zaz|1103": "1103-slavuta",
    "zaz|968": "968",
    "zaz|forza": "forza",
    "zaz|lanos": "lanos",
    "zaz|vida": "vida",
    "mercedes-benz|ml": "m-class"
  };
  function riaSlug(t) {
    return String(t)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }
  function riaSlugLink(c) {
    var w = String(c.name).split(/\s+/),
      b = w[0],
      m = RIA_BRAND[b] || [riaSlug(b), 1],
      bs = m[0],
      rest = w.slice(m[1]);
    if (RIA_NO_BRAND.indexOf(bs) >= 0) return null;
    var model = null;
    if (rest.length) {
      if (bs === "mercedes-benz") model = RIA_MODEL[bs + "|" + rest[0].toLowerCase().replace(/[^a-z]/g, "")];
      else if (bs === "bmw" && /^m?\d\d\d/i.test(rest[0])) model = RIA_MODEL[bs + "|" + riaSlug(rest[0])];
      else model = RIA_MODEL[bs + "|" + riaSlug(rest.slice(0, 2).join(" "))] || RIA_MODEL[bs + "|" + riaSlug(rest[0])];
    }
    var yr = c.year > 0 ? "year/" + c.year + "/" : "";
    return { url: "https://auto.ria.com/uk/car/" + bs + "/" + (model ? model + "/" : "") + yr, exact: !!model };
  } // AUTO.RIA search by RIA ids from cars.csv (column ria: "brand.model.gen;gen"), checked on auto.ria.com (Dec 2026).
  // Two links: this version (generation, year, fuel, gearbox, engine size, AWD) and the whole model for that year, because an exact version is often not on sale.
  // Power and modification are left out on purpose: many sellers leave them empty, and such listings would drop out of the search.
  var RIA_FUEL = { petrol: [1, 4, 8], lpg: [4], diesel: [2], hybrid: [5], phev: [10], ev: [6] }; // 4 and 8: petrol cars fitted with gas
  function riaLinks(c) {
    var ids = /^(\d+)\.(\d+)\.([\d;]*)$/.exec(c.ria || "");
    if (!ids) {
      var o = riaSlugLink(c);
      return o
        ? [
            {
              url: o.url,
              text: o.exact
                ? "Оголошення на AUTO.RIA"
                : "Усі " + brandOf(c) + (c.year > 0 ? " " + c.year : "") + " на AUTO.RIA"
            }
          ]
        : [];
    }
    var base =
      "https://auto.ria.com/uk/search/?search_type=1&category=1&all[0].any[0].brand=" +
      ids[1] +
      "&all[0].any[0].any[0].model=" +
      ids[2];
    if (c.year > 0) base += "&all[0].any[0].year[0]=" + c.year + "&all[0].any[0].year[1]=" + c.year;
    var p = [];
    ids[3]
      .split(";")
      .filter(Boolean)
      .forEach(function (g, i) {
        p.push("all[0].any[0].any[0].any[" + i + "].generation=" + g);
      });
    (RIA_FUEL[c.fuel] || []).forEach(function (f, i) {
      p.push("fuel[" + i + "]=" + f);
    });
    if (c.gear === "manual") p.push("gearbox[0]=1");
    else if (/^(auto|robot|cvt)$/.test(c.gear || ""))
      [2, 3, 4, 5].forEach(function (g, i) {
        p.push("gearbox[" + i + "]=" + g);
      }); // sellers mix up automatic, tiptronic, robot and CVT
    if (c.fuel !== "ev" && c.cc > 0) {
      var l = Math.round(c.cc / 100) / 10;
      p.push("engine_volume[0]=" + (l - 0.05).toFixed(2), "engine_volume[1]=" + (l + 0.05).toFixed(2));
    }
    if (/^(AWD|4WD)$/i.test(c.drive || "")) p.push("drive[0]=1");
    var name = modelInfo(c).model + (c.year > 0 ? " " + c.year : "");
    return [
      { url: base + "&" + p.join("&"), text: "Ця версія на AUTO.RIA" },
      { url: base, text: "Усі " + name }
    ];
  }

  // ---- tyres: price of a set of four by wheel size (class of car), wear by kilometres, two seasonal swaps a year ----
  // mid-range brand, summer and winter averaged, Ukraine late 2026 (≈45 UAH/$)
  var TYRE_SET = { small: 205, compact: 265, mid: 355, suvS: 300, suvC: 380, large: 470, big: 665 };
  var TYRE_SWAP = { small: 22, compact: 22, mid: 25, suvS: 25, suvC: 30, large: 30, big: 40 };
  var TYRE_UP = {
    small: "compact",
    compact: "mid",
    mid: "large",
    suvS: "suvC",
    suvC: "large",
    large: "big",
    big: "big"
  };
  var TYRE_LIFE = 45000,
    TYRE_LIFE_EV = 35000,
    TYRE_MAX_AGE = 7;
  function tyreTier(c) {
    var sz = SIZES[c.size] ? c.size : defaultSize(c.body),
      t;
    if (c.body === "suv") t = { small: "suvS", compact: "suvC", mid: "large", large: "big", offroad: "big" }[sz];
    else if (c.body === "pickup") t = sz === "compact" ? "large" : "big";
    else t = { small: "small", compact: "compact", mid: "mid", large: "large", offroad: "large" }[sz];
    t = t || "compact";
    if (c.newPrice >= 60000) t = TYRE_UP[t]; // expensive cars sit on bigger wheels
    return t;
  }
  function tyreInfo(c) {
    var t = tyreTier(c),
      ev = c.fuel === "ev";
    return { tier: t, set: TYRE_SET[t] * (ev ? 1.15 : 1), life: ev ? TYRE_LIFE_EV : TYRE_LIFE, swap: 2 * TYRE_SWAP[t] };
  }
  // two sets wear out in turn: each kilometre wears the set that is on; even unused tyres are replaced after about 7 years
  function tyreCost(c, km) {
    var i = tyreInfo(c);
    return i.set * Math.max(km / i.life, 2 / TYRE_MAX_AGE) + i.swap;
  }

  // numbers in the explanations follow the user's own settings
  function dynVals() {
    var sh = state.shared,
      km = Math.max(+sh.km || 0, 0),
      N = Math.max(+sh.years || 1, 1),
      k = sh.refKm > 0 ? km / sh.refKm : 1;
    var v0 = 10000,
      vN = v0,
      opp = 0;
    for (var t = 0; t < N; t++) {
      var rt = Math.max(0.08 - (sh.depStep / 100) * t, sh.depFloor / 100),
        nv = vN * (1 - rt);
      opp += (((vN + nv) / 2) * sh.rate) / 100;
      vN = nv;
    }
    var ti = { set: TYRE_SET.compact, life: TYRE_LIFE, swap: 2 * TYRE_SWAP.compact };
    return {
      km: Math.round(km).toLocaleString("uk-UA"),
      km2: Math.round(km * 2).toLocaleString("uk-UA"),
      years: yearsUa(N),
      yearsN: String(N),
      home: String(Math.round(+sh.homeShare || 0)),
      rate: plain(sh.rate),
      fuelL: money(sh.fuelPrice, 2),
      fuelEx: money(((km * 7) / 100) * sh.fuelPrice),
      maintX: (Math.round((0.5 + 0.5 * k) * 100) / 100).toLocaleString("uk-UA"),
      repX: (Math.round(repKm(k) * 100) / 100).toLocaleString("uk-UA"),
      repTime: String(Math.round(REP_TIME * 100)),
      repDist: String(Math.round((1 - REP_TIME) * 100)),
      ref: Math.round(sh.refKm).toLocaleString("uk-UA"),
      depBuy: money(v0),
      depSell: money(vN),
      depLoss: money(v0 - vN),
      depYr: money((v0 - vN) / N),
      oppEx: money(opp / N),
      oppFull: money((v0 * sh.rate) / 100),
      evPct: plain(sh.evExtra),
      swapIce: money(sh.swapIce),
      park: money(sh.parkMonth * 12),
      swapEv: money(sh.swapEv),
      sellPct: plain(sh.sellPct),
      swapYr: money(sh.swapIce / N),
      total4: money(4000),
      month4: money(4000 / 12),
      tyreSet: money(ti.set),
      tyreWear: money(ti.set * Math.max(km / ti.life, 2 / TYRE_MAX_AGE)),
      tyreSwap: money(ti.swap),
      tyreYr: money(ti.set * Math.max(km / ti.life, 2 / TYRE_MAX_AGE) + ti.swap),
      tyreLife: TYRE_LIFE.toLocaleString("uk-UA"),
      tyreLifeEv: TYRE_LIFE_EV.toLocaleString("uk-UA"),
      tyreMin: money(TYRE_SET.small),
      tyreMax: money(TYRE_SET.big),
      evAdd: plain(sh.evExtra),
      dieselAdd: plain(sh.dieselReal),
      phevPct: String(Math.round(sh.phevReal * 100)),
      phevEx: String(Math.round(60 * sh.phevReal)),
      tyreUp: money(60000),
      kaskoMini: money(sh.kaskoMini),
      repGrow: money(sh.repGrow),
      minValue: money(sh.minValue),
      repGrowEv: money(sh.repGrowEv),
      repGrowPrem: money(sh.repGrow * sh.repPremium),
      repPct: String(Math.round(sh.repMult * 100)),
      maintEx: money(RULES.servicing.compact * (0.5 + 0.5 * k)),
      maintExP: money(RULES.servicing.compact * RULES.servicing.premium * (0.5 + 0.5 * k)),
      gboSave: String(Math.round((1 - ((1 + sh.gboUse / 100) * sh.lpgPrice) / sh.fuelPrice) * 100)),
      gboService: money(sh.gboService),
      gboCost: money(sh.gboCost),
      gboCostDI: money(sh.gboCostDI),
      kaskoPct: plain(sh.kaskoPct),
      kaskoEx: money((((v0 + v0 * (1 - Math.max(0.08, sh.depFloor / 100))) / 2) * sh.kaskoPct) / 100),
      luxUah: LAW.luxTaxUah.toLocaleString("uk-UA"),
      luxYear: String(LAW.luxListYear),
      asOfMonth: asOf("month"),
      asOfDay: asOf("day"),
      lux: money(sh.luxTax),
      luxMin: money(sh.luxMin),
      newFirst: plain(sh.newFirst),
      depStep: plain(sh.depStep).replace(".", ","),
      depFloor: plain(sh.depFloor),
      mileSens: plain(sh.mileSens),
      mileHalf: plain(sh.mileSens / 2).replace(".", ","),
      os1: uahPlain(RULES.osagoUah.uptoCc1600),
      os2: uahPlain(RULES.osagoUah.uptoCc2000),
      os3: uahPlain(RULES.osagoUah.uptoCc3000),
      os4: uahPlain(RULES.osagoUah.overCc3000),
      osEv: uahPlain(RULES.osagoUah.ev)
    };
  }
  // a sum already in hryvnias (laws, insurance), formatted; not uah() of «Моє авто», which converts dollars
  function uahPlain(v) {
    return Math.round(v).toLocaleString("uk-UA");
  }
  function fillT(t) {
    var d = dynVals();
    return String(t).replace(/\{(\w+)\}/g, function (m, k) {
      return d[k] != null ? d[k] : m;
    });
  }
  function fillDyn() {
    var d = dynVals();
    document.querySelectorAll("[data-dv]").forEach(function (el) {
      var v = d[el.getAttribute("data-dv")];
      if (v != null) el.textContent = v;
    });
  }
  function openDetails(id, how) {
    var c = carById(id);
    if (!c) return;
    if (!$("details").open) dtOpener = document.activeElement; // taken before the list redraws under the card
    if (!$("details").open || state.editing !== id) track(how || "open", c);
    if (state.editing !== id) {
      state.editing = id;
      render();
    }
    var x = calc(c);
    var yrs = yearsUa(x.N);
    var pos =
      SEGS.reduce(function (a, sg) {
        return a + Math.max(x[sg.k], 0);
      }, 0) || 1;
    var bar = SEGS.map(function (sg) {
      var pct = x.total > 0 ? Math.round((x[sg.k] / x.total) * 100) : 0;
      return (
        '<i style="width:' +
        ((Math.max(x[sg.k], 0) / pos) * 100).toFixed(2) +
        "%;background:" +
        sg.c +
        '" data-tip="' +
        esc(sg.name + ": " + pm(x[sg.k]) + " " + perW() + " (" + pct + "%)") +
        '"></i>'
      );
    }).join("");
    // what each part is made of goes on a line under it, so no sum is shown twice in the card
    var parts = {
      svc:
        "ремонти " +
        pm(x.rep) +
        " · ТО " +
        pm(x.maint) +
        " · шини " +
        pm(x.tires) +
        (x.gboSvc > 0 ? " · ГБО " + pm(x.gboSvc) : ""),
      fees:
        (osagoUsd(c) !== null ? "ОСЦПВ " : "страховка ") +
        pm(x.ins) +
        (x.kasko > 0 ? " · КАСКО " + pm(x.kasko) : "") +
        (x.tax > 0 ? " · податок на розкіш " + pm(x.tax) : "") +
        (state.shared.parkMonth > 0 ? " · паркування й інше " + pm(state.shared.parkMonth * 12) : ""),
      depYr:
        priceOf(c) +
        (c.checked ? "" : " (орієнтовна)") +
        " зараз, " +
        money(x.endValue) +
        " через " +
        yrs +
        ": дешевшає на " +
        plain(Math.round(x.d0 * 10) / 10) +
        "% на рік" +
        (x.d0 > state.shared.depFloor + 0.05 ? ", далі менше" : ""),
      extra:
        "купівля " +
        money(x.swap) +
        (x.levy > 0 ? " (зокрема пенсійний збір " + money(x.levy) + ")" : "") +
        " + продаж " +
        money(x.sell) +
        ", один раз, розкладено на " +
        yrs
    };
    var partEst = { svc: c.est, depYr: c.est };
    var segRow = function (sg) {
      var pct = x.total > 0 ? Math.round((x[sg.k] / x.total) * 100) : 0;
      return (
        '<li><span class="chip" style="background:' +
        sg.c +
        '"></span><span>' +
        esc(sg.name) +
        hq(sg.h === "energy" && (c.fuel === "ev" || c.fuel === "phev") ? "energyEv" : sg.h) +
        '</span><span class="amt">' +
        esc(pm(x[sg.k])) +
        '<span class="pct">' +
        pct +
        "%</span></span>" +
        (parts[sg.k] ? '<span class="part">' + esc(parts[sg.k]) + estNote(partEst[sg.k]) + "</span>" : "") +
        "</li>"
      );
    };
    // the first three parts are paid from the pocket, the other three are not seen: the car gets cheaper,
    // the money in it earns nothing, and buying and selling cost once
    var grp3 = function (cls, title, sub, list) {
      var sum = list.reduce(function (a, sg) {
        return a + x[sg.k];
      }, 0);
      return (
        '<h5 class="rgrp ' +
        cls +
        '"><span>' +
        title +
        '</span><span class="amt">' +
        esc(pm(sum)) +
        "</span>" +
        (sub ? '<span class="rsub">' + sub + "</span>" : "") +
        '</h5><ul class="rows">' +
        list.map(segRow).join("") +
        "</ul>"
      );
    };
    var rows =
      grp3("pocket", "З кишені", "", SEGS.slice(0, 3)) +
      grp3("hidden", "Невидимі", "авто дешевшає, а гроші в ньому не заробляють", SEGS.slice(3));
    var diff = "";
    var energyLabel = c.fuel === "ev" ? "Споживання" : c.fuel === "phev" ? "Бензин / електрика" : "Витрата пального";
    var energyVal =
      c.fuel === "ev"
        ? plain(c.cons) + " кВт·год/100 км"
        : c.fuel === "phev"
          ? plain(c.cons) +
            " л + " +
            plain(c.consE) +
            " кВт·год, " +
            Math.round(phevShare(c, state.shared, state.shared.km) * 100) +
            "% на електриці"
          : iceUse(c, state.shared) !== c.cons
            ? plain(Math.round(iceUse(c, state.shared) * 10) / 10) + " л/100 км (у паспорті " + plain(c.cons) + ")"
            : plain(c.cons) + " л/100 км";
    if (x.gbo)
      energyVal =
        plain(c.cons) +
        " л бензину; на газі ≈" +
        plain(Math.round(c.cons * (1 + state.shared.gboUse / 100) * 10) / 10) +
        " л/100 км";
    var gboRow = gboEffect(c);
    var dash = "\u2014";
    var carData = [
      ["Потужність", c.hp > 0 ? c.hp + " к.с." : dash],
      ["0–100 км/год", c.acc > 0 ? plain(c.acc) + " с" : dash],
      [energyLabel, energyVal, c.est],
      ["Привід", driveUa(c.drive) || dash],
      ["Коробка", gearOf(c) === "Не вказано" ? dash : gearOf(c)],
      // power has its own row above, so a range of power in the engine line («1.4 бензин 75–122 к.с.») only confuses
      [
        "Двигун",
        (c.hp > 0
          ? String(c.engine || "")
              .replace(/,?\s*\d+(?:\s*[–-]\s*\d+)?\s*к\.\s*с\.?/g, "")
              .trim()
          : c.engine) || dash
      ],
      ["Батарея", c.batt > 0 ? plain(c.batt) + " кВт·год" : dash],
      [
        "Запас ходу",
        c.fuel === "ev" && c.range > 0
          ? rangeLine(c)
          : c.range > 0
            ? c.range + " км" + (c.fuel === "phev" ? " на електриці" : "")
            : dash,
        null,
        c.fuel === "ev" && c.range > 0 ? "range" : null
      ],
      ["Кліренс", c.clear > 0 ? c.clear + " мм" : dash],
      ["Місць", c.seats > 0 ? String(c.seats) : dash],
      ["Довжина", c.len > 0 ? plain(c.len) + " м" : dash],
      ["Марка", brandOf(c) + " (" + (COUNTRY_UA[countryOf(c)] || countryOf(c)) + ")"]
    ].filter(function (sp) {
      // the class is in the tags under the name; battery and range only matter for cars that charge; the gearbox only when the engine line doesn't name it
      if ((sp[0] === "Батарея" || sp[0] === "Запас ходу") && sp[1] === dash) return false;
      if (sp[0] === "Коробка" && /механ|автомат|робот|варіат|dsg|cvt|ст\./i.test(c.engine || "")) return false;
      return true;
    });
    if (c.fuel === "ev" && c.range > 0) HELP.range = [rangeHelp(c), "range"]; // one row with the real range; official figure and winter estimate sit behind its "?"
    var ria = riaLinks(c);
    var q = encodeURIComponent(
      label(c)
        .replace(/\([^()]*\)/g, "") // inner brackets first: «(2-ге покоління (A5))»
        .replace(/\([^()]*\)/g, "")
        .replace(/\s+/g, " ")
        .trim()
    );
    $("dtBody").innerHTML =
      '<div class="dtbar"><span class="dtbn">' +
      esc(shortName(c)) +
      '</span><button type="button" class="dtx" data-dt-close aria-label="Закрити">' +
      ico("x") +
      "</button></div>" +
      '<button type="button" class="dtx2" data-dt-close aria-label="Закрити" title="Закрити (Esc)">' +
      ico("x") +
      '</button><div class="head">' +
      carIcon(c.body, iconColor(c), c.size, null, 1.9) +
      '<div><h3 id="dtTitle"><span class="nmtext">' +
      esc(shortName(c)) +
      "</span>" +
      (nameSub(c) ? '<span class="dtsub">' + esc(nameSub(c)) + "</span>" : "") +
      '</h3><div class="tags"><span class="tag">' +
      esc(classLabel(c)) +
      '</span><span class="tag">' +
      fuelHtml(c.fuel, fuelLabel(c)) +
      "</span>" +
      "</div>" +
      '</div></div><div class="dtcols"><div class="dtl">' +
      pickerHtml(c) +
      '<div class="resrow"><div class="resn"><p class="big">' +
      esc(pm(x.total)) +
      ' <span class="per">' +
      perW() +
      "</span></p>" +
      '<p class="sub">' +
      (perN() === 12 ? esc(money(x.total)) + " на рік" : esc(money(x.total / 12)) + " на місяць") +
      (x.perKm !== null ? ", " + esc(money(x.perKm, 2)) + " за км" : "") +
      ". " +
      diff +
      "</p></div>" +
      // the card's two actions side by side and the same size: add to the comparison, send this version
      '<div class="dtacts"><button type="button" class="cmpb' +
      (c.star ? " on" : "") +
      '" data-star="' +
      esc(c.id) +
      '" aria-pressed="' +
      !!c.star +
      '" title="' +
      (c.star ? "Прибрати цю версію з порівняння" : "Додати цю версію до порівняння") +
      '">' +
      ico(c.star ? "x" : "scales") +
      (c.star ? "<span>Прибрати з порівняння</span>" : "<span>Додати до порівняння</span>") +
      "</button>" +
      '<button type="button" class="shareb dtsh" data-share-car="' +
      esc(c.id) +
      '" title="Надіслати цю версію з її вартістю">' +
      ico("share") +
      '<span class="cl">Поділитися</span></button></div>' +
      "</div>" +
      '</div><div class="dtr"><h4 class="dtcar">Авто</h4><ul class="specs dtcar">' +
      carData
        .map(function (sp) {
          return (
            "<li>" +
            esc(sp[0]) +
            hq(sp[3] || SPEC_HELP[sp[0]]) +
            "<strong>" +
            esc(sp[1]) +
            estNote(sp[2]) +
            "</strong></li>"
          );
        })
        .join("") +
      "</ul>" +
      '<p class="links dtcar">' +
      ria
        .map(function (l) {
          return (
            '<a href="' +
            esc(l.url) +
            '" target="_blank" rel="noopener">' +
            esc(l.text) +
            '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3H3.5A.5.5 0 0 0 3 3.5v9a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V10M9 3h4v4M13 3 7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></a>'
          );
        })
        .join("") +
      '<a href="https://www.google.com/search?q=' +
      q +
      '" target="_blank" rel="noopener"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m10.2 10.2 3.3 3.3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>Пошук у Google</a></p>' +
      "<h4>Скільки коштує" +
      hq("total") +
      '</h4><div class="rbar">' +
      bar +
      "</div>" +
      rows +
      (gboRow ? '<p class="gborow"><strong>ГБО' + hq("gbo") + "</strong> " + esc(gboRow) + "</p>" : "") +
      (NOTES[c.id] ? '<p class="notes">' + esc(NOTES[c.id]) + "</p>" : "") +
      "</div></div>" +
      similarHtml(c) +
      '<div class="f dttags"><label for="dtTags">Ваші теги <span class="muted thint">— Enter або кома, щоб додати</span></label>' +
      tagEditor(c) +
      "</div>";
    var dlg = $("details");
    // an open card gets its own history step, so the phone's Back button closes the card instead of leaving the site
    try {
      if (!dlg.open && !(history.state && history.state.dt))
        history.pushState({ dt: 1 }, "", "#car=" + encodeURIComponent(c.id));
      else if (history.state && history.state.dt)
        history.replaceState({ dt: history.state.dt }, "", "#car=" + encodeURIComponent(c.id));
    } catch (e) {}
    if (dlg.showModal && !dlg.open) dlg.showModal();
    else dlg.setAttribute("open", "");
    dtScrolled();
  }
  // on a phone the name sits in the top strip only once the big title has scrolled away, so it is never shown twice
  function dtScrolled() {
    var dlg = $("details"),
      h = dlg.querySelector(".head");
    dlg.classList.toggle("scrolled", !!h && dlg.scrollTop > h.offsetTop + h.offsetHeight - 40);
  }
  $("details").addEventListener("scroll", dtScrolled, { passive: true });

  // ---- similar cars: same kind of car at a similar price and power ----
  var SIMILAR_SIZE_ORDER = { small: 0, compact: 1, mid: 2, large: 3, offroad: 3 };
  function fuelGroup(f) {
    return f === "ev" ? "ev" : f === "phev" ? "phev" : "ice";
  }
  var FUEL_ORDER = { petrol: 0, lpg: 1, diesel: 2, hybrid: 3, phev: 4, ev: 5 };
  function plural(n, one, few, many) {
    var m10 = n % 10,
      m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
  }
  // brand, model, generation and modification are columns of cars.csv. A row without them (a car added by hand) is its own model, named by its full name.
  function modelInfo(c) {
    var b = c.brand || "",
      m = c.model || "";
    var model = b && m ? b + " " + m : c.name;
    return { key: model.toLowerCase(), model: model, ver: c.mod || "", gen: c.gen || "" };
  }
  function modelKey(c) {
    return modelInfo(c).key;
  }
  var MODELS = null,
    MODELS_N = -1;
  function modelsIndex() {
    if (MODELS && MODELS_N === state.cars.length) return MODELS;
    MODELS = {};
    MODELS_N = state.cars.length;
    state.cars.forEach(function (c) {
      var k = modelKey(c);
      (MODELS[k] = MODELS[k] || []).push(c);
    });
    return MODELS;
  }
  function modelCars(c) {
    return modelsIndex()[modelKey(c)] || [c];
  }
  function genOf(c) {
    return c.gen || "";
  }
  // the card's heading on two lines: «Skoda Octavia 2008» and under it «1.4 бензин · 2-ге покоління (A5)»
  // instead of one long name with brackets inside brackets (Mobile First audit, Dec 2026)
  function shortName(c) {
    return c.brand && c.model ? modelInfo(c).model + (c.year > 0 ? " " + c.year : "") : label(c);
  }
  function nameSub(c) {
    return c.brand && c.model ? [c.mod || "", genUa(genOf(c))].filter(Boolean).join(" · ") : "";
  }
  // AUTO.RIA names generations in the genitive («1-го покоління»); a chip reads better in the nominative («1-ше покоління»)
  function genUa(g) {
    return String(g).replace(/(\d+)-го покоління/g, function (m, n) {
      var d = +n % 10,
        t = +n % 100;
      return (
        n +
        "-" +
        (t >= 10 && t <= 20
          ? "те"
          : d === 1
            ? "ше"
            : d === 2
              ? "ге"
              : d === 3
                ? "тє"
                : d === 7 || d === 8
                  ? "ме"
                  : "те") +
        " покоління"
      );
    });
  }
  function otherGenLabel(cars, pool) {
    var named = pool
      .filter(function (o) {
        return genOf(o);
      })
      .map(function (o) {
        return o.year;
      });
    if (!named.length) return "Інші";
    var lo = Math.min.apply(
        null,
        cars.map(function (o) {
          return o.year;
        })
      ),
      hi = Math.max.apply(
        null,
        cars.map(function (o) {
          return o.year;
        })
      );
    return lo > Math.max.apply(null, named) ? "Новіше" : hi < Math.min.apply(null, named) ? "Старіше" : "Інші";
  }
  function yearSpan(cars) {
    var a = Math.min.apply(
        null,
        cars.map(function (o) {
          return o.year;
        })
      ),
      b = Math.max.apply(
        null,
        cars.map(function (o) {
          return o.year;
        })
      );
    return a === b ? String(a) : a + "–" + b;
  }
  // ---- variant picker inside a model card: generation → engine/version → drive → year ----
  var GEARS = { manual: "Механіка", auto: "Автомат", robot: "Робот", cvt: "Варіатор", none: "Без коробки (редуктор)" };
  function gearOf(c) {
    return GEARS[c.gear] || "Не вказано";
  }
  var pickAll = false,
    pickModel = "";
  // AUTO.RIA's order: generation → modification (engine, gearbox, power, drive, body in one line) → year
  function modKey(c) {
    return [modelInfo(c).ver, c.fuel, c.hp || 0, gearOf(c), c.drive || "", c.body].join("|");
  }
  // what every version in the list shares is not repeated in each chip: the body only on the versions whose body is
  // not the usual one («· універсал»), the gearbox only when the versions differ in it
  function modLabel(c, pool) {
    var bodies = {},
      gears = {};
    pool.forEach(function (o) {
      bodies[o.body] = (bodies[o.body] || 0) + 1;
      gears[gearOf(o)] = 1;
    });
    var usual = Object.keys(bodies).sort(function (a, b) {
      return bodies[b] - bodies[a];
    })[0];
    var g = gearOf(c),
      p = [modelInfo(c).ver || String(c.engine || "").split(",")[0] || FUELS[c.fuel]];
    if (g !== "Не вказано" && !/^Без коробки/.test(g) && (pool.length < 2 || Object.keys(gears).length > 1))
      p.push(g.toLowerCase());
    if (c.hp > 0) p.push(c.hp + " к.с.");
    if (/^(AWD|4WD)$/i.test(c.drive || "")) p.push("повний привід");
    if (Object.keys(bodies).length > 1 && c.body !== usual) p.push((BODIES[c.body] || c.body).toLowerCase());
    return p.join(" · ");
  }
  var PICK_DIMS = [
    { k: "gen", t: "Покоління", v: genOf },
    { k: "ver", t: "Модифікація", v: modKey },
    {
      k: "year",
      t: "Рік",
      v: function (c) {
        return String(c.year);
      }
    }
  ];
  function kNum(n) {
    var k = (n * rate()) / 1000;
    return k >= 100 ? String(Math.round(k)) : k.toFixed(1).replace(".", ",");
  }
  // the cost under a year's bar, for the chosen period: in thousands, but a month in dollars or euros in full
  // (thousands would round every year to the same «0,2»)
  function costFull() {
    return perN() === 12 && cur() !== "UAH";
  }
  function costNum(n) {
    return costFull() ? fmt((n / 12) * rate()) : kNum(n / perN());
  }
  function pickerHtml(c) {
    var all = modelCars(c);
    if (pickModel !== modelKey(c)) {
      pickModel = modelKey(c);
      pickAll = false;
    }
    var ok = all.filter(function (o) {
      return visible(o) && matchesSearch(o);
    });
    var pool = pickAll
      ? all
      : all.filter(function (o) {
          return o === c || ok.indexOf(o) >= 0;
        });
    var hiddenN = all.length - pool.length;
    var html = "",
      prev = [],
      kUnit = cur() === "UAH" ? "тис. грн" : "тис. " + CUR_SYM[cur()],
      costUnit = costFull() ? CUR_SYM[cur()] : kUnit;
    PICK_DIMS.forEach(function (d) {
      var allVals = {};
      pool.forEach(function (o) {
        allVals[d.v(o)] = 1;
      });
      // a lone modification, or a lone generation with no name, has nothing to pick
      var nv = Object.keys(allVals);
      if (nv.length < 2 && (d.k === "ver" || (d.k === "gen" && !nv[0]))) {
        prev.push(d);
        return;
      }
      var compat = pool.filter(function (o) {
        return prev.every(function (p) {
          return p.v(o) === p.v(c);
        });
      });
      var groups = {};
      compat.forEach(function (o) {
        var v = d.v(o);
        (groups[v] = groups[v] || []).push(o);
      });
      var vals = Object.keys(groups);
      var first = function (v) {
        return groups[v].slice().sort(function (a, b) {
          return a.year - b.year;
        })[0];
      };
      if (d.k === "year")
        vals.sort(function (a, b) {
          return a - b;
        });
      // generations by the middle of their years, so «I 2004–2010» comes before «II 2004–2013»
      else if (d.k === "gen") {
        var mid = function (v) {
          var ys = modelCars(c)
            .filter(function (x) {
              return genOf(x) === v;
            })
            .map(function (x) {
              return x.year;
            });
          return ys.length ? (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2 : 0;
        };
        vals.sort(function (a, b) {
          return mid(a) - mid(b) || a.localeCompare(b);
        });
      } else if (d.k === "ver")
        vals.sort(function (a, b) {
          var x = first(a),
            y = first(b);
          return (
            (FUEL_ORDER[x.fuel] || 0) - (FUEL_ORDER[y.fuel] || 0) || (x.hp || 0) - (y.hp || 0) || a.localeCompare(b)
          );
        });
      else vals.sort();
      var cur = d.v(c);
      if (d.k === "year" && vals.length > 1) {
        var tot = vals.map(function (v) {
            var r = lastResults[first(v).id];
            return r ? r.total : 0;
          }),
          lo = Math.min.apply(null, tot);
        var prc = vals.map(function (v) {
            return first(v).value;
          }),
          pHi = Math.max.apply(null, prc);
        html +=
          '<div class="ychart"><span class="lbl">Рік <small>ціна, ' +
          esc(kUnit) +
          '; <b class="lowk">зелений</b> — найдешевший у володінні</small></span><div class="ybars">' +
          vals
            .map(function (v, i) {
              var h = pHi > 0 ? (Math.max(prc[i], 0) / pHi) * 100 : 0;
              return (
                '<button type="button" data-pick="year" data-v="' +
                esc(v) +
                '" aria-pressed="' +
                (v === cur) +
                '" class="' +
                (tot[i] === lo ? "low" : "") +
                '" title="' +
                esc(v + ": ціна " + money(prc[i]) + ", " + pm(tot[i]) + " " + perW()) +
                '"><small>' +
                esc(kNum(prc[i])) +
                '<span class="sr"> ' +
                esc(kUnit) +
                ' покупка,</span></small><b class="bw"><i style="height:' +
                h.toFixed(0) +
                '%"></i></b><span>' +
                (vals.length > 8 ? "’" + String(v).slice(2) : esc(v)) +
                "</span><em>" +
                esc(costNum(tot[i])) +
                '<span class="sr"> ' +
                esc(costUnit) +
                " " +
                perW() +
                (tot[i] === lo ? ", найдешевший у володінні" : "") +
                "</span></em></button>"
              );
            })
            .join("") +
          "</div></div>";
        prev.push(d);
        return;
      }
      // many modifications with more than one fuel get a small fuel heading before each group
      var fuelHead =
          d.k === "ver" &&
          vals.length > 8 &&
          vals.some(function (v) {
            return first(v).fuel !== first(vals[0]).fuel;
          }),
        lastF = null;
      // on a phone each choice is one line with the current pick; a tap opens the full list (Mobile First, Dec 2026)
      var co = groups[cur] ? first(cur) : c,
        curLbl = d.k === "gen" ? cur || otherGenLabel(groups[cur] || [c], pool) : modLabel(co, compat);
      html +=
        '<details class="vsel"' +
        '><summary><span class="vsl">' +
        d.t +
        '</span><span class="vsv">' +
        esc(curLbl) +
        (d.k === "gen"
          ? "<small>" +
            esc(
              yearSpan(
                modelCars(c).filter(function (x) {
                  return genOf(x) === cur;
                })
              )
            ) +
            "</small>"
          : "") +
        '</span><span class="vsn">' +
        vals.length +
        '</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></summary>' +
        '<div class="chips vpick' +
        (fuelHead ? " vgrouped" : "") +
        '"><span class="lbl">' +
        d.t +
        "</span>" +
        vals
          .map(function (v) {
            var fh = "";
            if (fuelHead) {
              var fu = first(v).fuel;
              if (fu !== lastF) {
                lastF = fu;
                fh = '<span class="vgrp">' + esc(FUELS[fu] || fu) + "</span>";
              }
            }
            var o = first(v),
              lbl = d.k === "gen" ? v || otherGenLabel(groups[v], pool) : d.k === "ver" ? modLabel(o, compat) : v;
            var cheap = Math.min.apply(
              null,
              groups[v].map(function (x) {
                return lastResults[x.id] ? lastResults[x.id].total : Infinity;
              })
            );
            return (
              fh +
              '<button type="button" data-pick="' +
              d.k +
              '" data-v="' +
              esc(v) +
              '" aria-pressed="' +
              (v === cur) +
              '"' +
              (d.k !== "year" && isFinite(cheap) ? ' title="' + esc("від " + money(cheap) + " на рік") + '"' : "") +
              ">" +
              esc(lbl) +
              (d.k === "gen"
                ? "<small>" +
                  esc(
                    yearSpan(
                      modelCars(c).filter(function (x) {
                        return genOf(x) === v;
                      })
                    )
                  ) +
                  "</small>"
                : d.k === "year" && lastResults[o.id]
                  ? "<small>" + esc(shortMoney(lastResults[o.id].total)) + "</small>"
                  : "") +
              "</button>"
            );
          })
          .join("") +
        "</div></details>";
      prev.push(d);
    });
    var best = pool.slice().sort(function (a, b) {
      return (lastResults[a.id] ? lastResults[a.id].total : 0) - (lastResults[b.id] ? lastResults[b.id].total : 0);
    })[0];
    var pr = pool.map(function (o) {
      return o.value;
    });
    return (
      '<div class="vpicker"><p class="vsum">' +
      esc(modelInfo(c).model) +
      ": " +
      pool.length +
      " " +
      plural(pool.length, "версія", "версії", "версій") +
      ", " +
      esc(yearSpan(pool)) +
      ", " +
      esc(money(Math.min.apply(null, pr))) +
      (Math.max.apply(null, pr) > Math.min.apply(null, pr) ? "–" + esc(money(Math.max.apply(null, pr))) : "") +
      "." +
      (best && best !== c
        ? ' <button type="button" class="linkb" data-pick-id="' +
          esc(best.id) +
          '">Найдешевша у володінні: ' +
          esc(modelInfo(best).ver || "") +
          " " +
          best.year +
          "</button>"
        : best === c && pool.length > 1
          ? ' <span class="okb">Ця версія найдешевша у володінні.</span>'
          : "") +
      "</p>" +
      html +
      (hiddenN || pickAll
        ? '<p class="vsum"><button type="button" class="linkb" data-pick-all>' +
          (pickAll
            ? "Лише ті, що відповідають фільтрам"
            : "Показати ще " + hiddenN + ", які не відповідають фільтрам") +
          "</button></p>"
        : "") +
      "</div>"
    );
  }
  function pickVariant(c, dimK, val) {
    var all = modelCars(c),
      ok = all.filter(function (o) {
        return pickAll || o === c || (visible(o) && matchesSearch(o));
      });
    var di = PICK_DIMS.map(function (d) {
        return d.k;
      }).indexOf(dimK),
      d = PICK_DIMS[di];
    var cand = ok.filter(function (o) {
      return (
        d.v(o) === val &&
        PICK_DIMS.slice(0, di).every(function (p) {
          return p.v(o) === p.v(c);
        })
      );
    });
    if (!cand.length)
      cand = ok.filter(function (o) {
        return d.v(o) === val;
      });
    if (!cand.length) return null;
    cand.sort(function (a, b) {
      var sa = 0,
        sb = 0;
      PICK_DIMS.forEach(function (p, i) {
        if (i <= di || p.k === "year") return;
        if (p.v(a) === p.v(c)) sa += 10;
        if (p.v(b) === p.v(c)) sb += 10;
      });
      return sb - Math.abs(b.year - c.year) - (sa - Math.abs(a.year - c.year)) || a.year - b.year;
    });
    return cand[0];
  }
  // Same body type only; price closeness weighs most (within about ±30%), then size (length), power and 0–100, seats; fuel is a light factor.
  function similarCars(c, n) {
    var p0 = Math.max(c.value, 1),
      mk = modelKey(c),
      seen = {};
    var len0 = c.len > 0 ? c.len : null,
      sz = SIMILAR_SIZE_ORDER[c.size];
    var pool = state.cars.filter(function (o) {
      return o.id !== c.id && o.body === c.body && o.value > 0 && modelKey(o) !== mk;
    });
    var scored = pool
      .map(function (o) {
        var pr = Math.abs(Math.log(o.value / p0)),
          d = 0;
        d += 6 * pr + (pr > Math.log(1.3) ? 4 : 0);
        if (len0 && o.len > 0) d += ((4 * Math.abs(o.len - len0)) / len0) * 4;
        else
          d +=
            1.2 *
            Math.abs(
              (SIMILAR_SIZE_ORDER[o.size] === undefined ? 1 : SIMILAR_SIZE_ORDER[o.size]) - (sz === undefined ? 1 : sz)
            );
        if (c.hp > 0 && o.hp > 0) d += 2 * Math.abs(Math.log(o.hp / c.hp));
        else d += 0.5;
        if (c.acc > 0 && o.acc > 0) d += 1.5 * Math.abs(Math.log(o.acc / c.acc));
        else d += 0.4;
        if (c.seats > 0 && o.seats > 0 && o.seats !== c.seats) d += 1;
        if (fuelGroup(o.fuel) !== fuelGroup(c.fuel)) d += 0.4;
        return { c: o, d: d };
      })
      .sort(function (a, b) {
        return a.d - b.d;
      });
    return scored
      .filter(function (x) {
        var k = modelKey(x.c);
        if (seen[k]) return false;
        seen[k] = 1;
        return true;
      })
      .slice(0, n)
      .map(function (x) {
        return x.c;
      });
  }
  function similarHtml(c) {
    var sim = similarCars(c, 5);
    if (!sim.length) return "";
    return (
      '<h4>Схожі авто</h4><p class="sub" style="margin:-.2rem 0 .5rem">Той самий тип кузова, близькі за ціною, розміром і потужністю.</p><ul class="list simlist">' +
      sim
        .map(function (o) {
          var x = calc(o),
            meta = modLabel(o, [o]);
          return (
            '<li class="mrow"><button type="button" class="row" data-select="' +
            esc(o.id) +
            '"><span class="nm">' +
            iconFor(o) +
            esc(modelInfo(o).model) +
            '<span class="yr">' +
            esc(o.year || "") +
            '</span><span class="meta">' +
            esc(meta) +
            '</span></span></button><span class="price">' +
            esc(pm(x.total)) +
            "<small>" +
            perU() +
            '</small><small class="buy">' +
            esc(priceOf(o)) +
            " покупка</small></span></li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }
  // a shared car goes to its model page: messengers show the model and its cost there, and the page opens this version
  // ("?s=car" is counted on that page, as it is here for older "?s=car#car=…" links)
  function carUrl(c) {
    return modelPageUrl(c, "car");
  }
  function closeDetails() {
    var dlg = $("details");
    if (dlg.close && dlg.open) dlg.close();
    else {
      dlg.removeAttribute("open");
      dropCardStep();
    }
  }
  // closing the card by ✕, Esc or a tap outside also removes its history step
  var droppingCard = false;
  // a card opened from a link has no step of its own to go back to (dt:2), so closing it only rewrites the address
  function dropCardStep() {
    if (keepCardStep) {
      keepCardStep = false;
      return;
    }
    try {
      if (history.state && history.state.dt === 2) {
        history.replaceState(null, "", "#" + (typeof curTab === "string" && curTab ? curTab : "browse"));
      } else if (history.state && history.state.dt) {
        droppingCard = true;
        history.back();
      }
    } catch (e) {}
  }
  $("details").addEventListener("close", dropCardStep);
  // closing the card puts focus back on the row (or button) that opened it, even when the list is redrawn meanwhile
  var dtOpener = null,
    dtBack = null;
  function dtFocusBack() {
    var b = dtBack,
      a = document.activeElement;
    if (!b || (a && a !== document.body)) return;
    var seen = function (x) {
      return x && x.focus && x.getClientRects().length;
    };
    var t = document.contains(b.el) ? b.el : null;
    if (!seen(t) && b.k && window.CSS && CSS.escape)
      t = [].filter.call(document.querySelectorAll(b.sel + '="' + CSS.escape(b.k) + '"]'), seen)[0];
    if (seen(t)) t.focus({ preventScroll: true });
  }
  $("details").addEventListener("close", function () {
    var o = dtOpener;
    dtOpener = null;
    if (!o || o === document.body) return;
    var ed = o.getAttribute && o.getAttribute("data-edit");
    dtBack = {
      el: o,
      sel: ed ? "[data-edit" : "[data-select",
      k: ed || (o.getAttribute && o.getAttribute("data-select"))
    };
    setTimeout(dtFocusBack, 0);
    setTimeout(function () {
      dtBack = null;
    }, 1000);
  });
  // the Back step the card leaves behind redraws the list once more
  window.addEventListener("hashchange", function () {
    if (dtBack) setTimeout(dtFocusBack, 0);
  });
  window.addEventListener("popstate", function () {
    var dlg = $("details");
    if (dlg.open && !(history.state && history.state.dt)) {
      if (dlg.close) dlg.close();
      else dlg.removeAttribute("open");
    }
    // a tab chosen while the card was open stays chosen after its history step goes
    if (droppingCard) {
      droppingCard = false;
      if (typeof curTab === "string" && location.hash !== "#" + curTab) {
        try {
          history.replaceState(null, "", "#" + curTab);
        } catch (e) {}
      }
    }
  });

  function $(id) {
    return document.getElementById(id);
  }
  // Back that closes a card or the filter sheet must not move the page: the app keeps the scroll position itself
  try {
    history.scrollRestoration = "manual";
  } catch (e) {}
  // ---- shared feedback (see docs/ux.md) ----
  // motion: every scripted scroll or animation asks calm() and jumps instead of gliding for people who turned motion off
  function calm() {
    return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  }
  function glide() {
    return calm() ? "auto" : "smooth";
  }
  // a press that finishes in place answers on the button itself: «✓ Скопійовано» for FEEDBACK_MS, then the label
  // comes back; a second press blinks the answer so it is seen again. Screen readers hear the same words.
  var FEEDBACK_MS = 2500;
  function confirmPress(btn, el, text) {
    el = el || btn;
    if (btn._lbl == null) btn._lbl = el.innerHTML;
    clearTimeout(btn._t);
    clearTimeout(btn._t2);
    var show = function () {
      el.textContent = "✓ " + text;
      btn.classList.add("done");
    };
    if (btn.classList.contains("done")) {
      el.textContent = "…";
      btn._t2 = setTimeout(show, 120);
    } else show();
    say(text, btn);
    btn._t = setTimeout(function () {
      if (btn._lbl != null) el.innerHTML = btn._lbl;
      btn._lbl = null;
      btn.classList.remove("done");
    }, FEEDBACK_MS);
  }
  function confirmCancel(btn) {
    clearTimeout(btn._t);
    clearTimeout(btn._t2);
    btn._lbl = null;
    btn.classList.remove("done");
  }
  // one polite live region; inside an open card it moves into the card, since a modal hides the rest of the page from screen readers
  function say(text, near) {
    var r = $("say");
    if (!r) {
      r = document.createElement("p");
      r.id = "say";
      r.className = "sr";
      r.setAttribute("role", "status");
      r.setAttribute("aria-live", "polite");
    }
    var host = (near && near.closest && near.closest("dialog")) || document.body;
    if (r.parentNode !== host) host.appendChild(r);
    r.textContent = "";
    setTimeout(function () {
      r.textContent = text;
    }, 50);
  }
  // a live status is read aloud only when its text really changes
  function setText(el, t) {
    if (el && el.textContent !== t) el.textContent = t;
  }
  // a "?" inside a field's label must not end up in the field's spoken name ("Де їздите Пояснення"),
  // and each "?" says what it explains instead of a row of identical "Пояснення"
  (function () {
    function textNoHq(el) {
      var c = el.cloneNode(true);
      [].forEach.call(c.querySelectorAll(".hq"), function (b) {
        b.replaceWith(" ");
      });
      return c.textContent.replace(/\s+/g, " ").trim();
    }
    [].forEach.call(document.querySelectorAll("[aria-labelledby]"), function (g) {
      var els = g.getAttribute("aria-labelledby").split(/\s+/).map($).filter(Boolean);
      if (
        !els.some(function (e) {
          return e.querySelector(".hq");
        })
      )
        return;
      g.setAttribute("aria-label", els.map(textNoHq).join(" "));
      g.removeAttribute("aria-labelledby");
    });
    [].forEach.call(document.querySelectorAll("label"), function (l) {
      var b = l.querySelector(".hq");
      if (!b) return;
      var t = textNoHq(l);
      var c = l.htmlFor && $(l.htmlFor);
      if (c && !c.hasAttribute("aria-label")) c.setAttribute("aria-label", t);
      b.setAttribute("aria-label", "Пояснення: " + t);
    });
  })();
  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }
  function copyCar(c) {
    var o = {};
    for (var k in c) {
      var v = c[k];
      o[k] = Array.isArray(v) ? v.slice() : v && typeof v === "object" ? clone(v) : v;
    }
    return o;
  }
  // a fresh state: settings deep-copied, cars copied one level (only stars and tags change on them)
  function freshState() {
    var cars = DEFAULTS.cars;
    DEFAULTS.cars = [];
    var st = clone(DEFAULTS);
    DEFAULTS.cars = cars;
    st.cars = cars.map(copyCar);
    return st;
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function numOf(x) {
    var n = parseFloat(x);
    return isFinite(n) ? n : 0;
  }
  // number fields are plain text with a numeric keyboard: a comma and a dot both mean the decimal point
  // (type="number" silently drops the comma, so «1,8» became 18), spaces between thousands are ignored
  var KM_MAX = 250000; // the most km a year the site counts with (≈685 a day)
  function numIn(x) {
    var t = String(x == null ? "" : x)
      .replace(/[\s\u00A0\u202F]/g, "")
      .replace(",", ".");
    if (!/^\d*\.?\d*$/.test(t) || !/\d/.test(t)) return NaN;
    return parseFloat(t);
  }
  function numOut(v) {
    return String(v).replace(".", ",");
  }
  function plain(n) {
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace(".", ",");
  }
  function fmt(n, dec) {
    return Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: dec || 0, maximumFractionDigits: dec || 0 });
  }
  // ---- currency: every amount is kept in US dollars and shown in the chosen currency ----
  var RATES = { USD: 1, EUR: 0.9314, UAH: 45.33 }; // units per 1 USD; replaced by defaults.json when it loads
  var RATES_NOTE = "";
  var CUR_SYM = { USD: "$", EUR: "€", UAH: "грн" };
  // yearly costs can be shown per month instead
  function perN() {
    return state && state.period === "month" ? 12 : 1;
  }
  function pm(n, dec) {
    return money(n / perN(), dec);
  }
  function perU() {
    return perN() === 12 ? "/міс" : "/рік";
  }
  function perW() {
    return perN() === 12 ? "на місяць" : "на рік";
  }
  function cur() {
    return state && RATES[state.currency] ? state.currency : "USD";
  }
  function rate() {
    return RATES[cur()];
  }
  // Ukrainian style: a space between thousands and a comma before decimals («$4 297», «$0,29»)
  function grp(str) {
    return str.replace(/,/g, "\u00A0").replace(/\./g, ",");
  }
  function money(n, dec) {
    var c = cur(),
      v = n * RATES[c],
      sg = v < 0 ? "−" : "";
    if (c === "UAH") return sg + grp(fmt(v, dec)) + "\u00A0грн";
    return sg + CUR_SYM[c] + grp(fmt(v, dec));
  }
  // step: the gap between neighbouring chart labels (in the shown currency), so that they don't round to the same text
  function shortMoney(n, step) {
    var c = cur(),
      v = n * RATES[c],
      a = Math.abs(v),
      sg = v < 0 ? "−" : "",
      t;
    if (a >= 1000) {
      var unit = a >= 1e6 ? 1e6 : 1000,
        q = a >= 1e6 ? 1e5 : a >= 1e5 ? 1000 : 100; // what the number is rounded to
      if (step) while (q > 1 && Math.round(step) % q) q /= 10;
      t =
        ((Math.round(a / q) * q) / unit)
          .toLocaleString("en-US", { maximumFractionDigits: 3 })
          .replace(/,/g, "\u00A0")
          .replace(".", ",") + (unit === 1e6 ? " млн" : " тис.");
    } else t = String(Math.round(a));
    return c === "UAH" ? sg + t + "\u00A0грн" : sg + CUR_SYM[c] + t;
  }
  // prices not yet checked against listings carry a "≈"
  function priceOf(c) {
    return (c.checked ? "" : "≈\u00A0") + money(c.value);
  }
  function unitPrice(n) {
    var c = cur();
    return money(n, c === "UAH" ? 2 : 3);
  }
  // inputs: shown in the chosen currency, stored in dollars
  var MONEY_INPUTS = { parkMonth: 1, fuelPrice: 1, dieselPrice: 1, lpgPrice: 1, elecPrice: 1, pubPrice: 1 };
  function toShown(k, v) {
    if (!MONEY_INPUTS[k]) return v;
    var x = v * rate();
    // a monthly sum in hryvnia needs no kopecks: «1133», not «1133,25» (the stored dollars stay exact until edited)
    if (k === "parkMonth" && cur() === "UAH") return Math.round(x);
    return +x.toFixed(cur() === "UAH" ? 2 : 3);
  }
  function fromShown(k, v) {
    return MONEY_INPUTS[k] ? v / rate() : v;
  }
  function carById(id) {
    for (var i = 0; i < state.cars.length; i++) if (state.cars[i].id === id) return state.cars[i];
    return null;
  }
  function truncate(s, n) {
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  // ---- persistence ----
  // ids of duplicate rows removed from cars.csv, and the row of the same car and year that replaced each
  var MERGED_IDS = {
    "mini-f56": "mini-f56-20",
    outlander: "outlander3-20",
    "outback-19": "outback5-19",
    "highlander-19": "highlander3-19",
    "tesla-3-new-26": "model3-h-26",
    rogue: "rogue2-20",
    "rogue-19": "rogue2-19",
    id4: "id4-pro-21",
    "id4-22": "id4-pro-22",
    "id4-23": "id4-pro-23",
    "id4-24": "id4-pro-24",
    "id4-25": "id4-pro-25",
    "modely-rwd": "modely-sr-23",
    "niro-h17-17": "niro-17",
    "eniro-22": "niro-ev2-22",
    "lexus-ct-12-11": "ct200h-11",
    "lexus-ct-12-12": "ct200h-12",
    "lexus-ct-12-13": "ct200h-13"
  };
  var KEEP_KEYS = ["star", "tags"]; // car data comes from cars.csv; a viewer keeps only their stars and tags
  function load() {
    var s = null;
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) s = JSON.parse(raw);
    } catch (e) {
      s = null;
    }
    if (!s || typeof s !== "object" || !Array.isArray(s.cars)) return;
    var cars0 = DEFAULTS.cars;
    DEFAULTS.cars = [];
    var st = clone(DEFAULTS);
    DEFAULTS.cars = cars0;
    var fmt = +s.fmt || 0;
    // sums you typed are kept in dollars, but were typed in the currency shown: when the rate has changed since, they keep
    // their value in that currency («80 грн» stays 80). Saves without the rate are from before 22 Dec 2026, at the rates below
    var sc = RATES[s.currency] ? s.currency : DEFAULTS.currency,
      fx = (s.fxRate > 0 ? +s.fxRate : { USD: 1, EUR: 0.9314, UAH: 45.33 }[sc]) / RATES[sc];
    // only settings you changed are saved (from format 6 on); older saves hold every setting, so their values are ignored
    if (fmt >= 6 && s.shared)
      SHARED_IDS.forEach(function (k) {
        if (k === "km" && !(+s.shared[k] >= 0 && +s.shared[k] <= KM_MAX)) return; // saved before the limit: back to the default
        if (k in s.shared && isFinite(+s.shared[k])) st.shared[k] = +s.shared[k] * (MONEY_INPUTS[k] ? fx : 1);
      });
    // parking and washing/fines were two settings before format 12: fold a changed one into the monthly sum
    if (fmt >= 6 && fmt < 12 && s.shared && ("misc" in s.shared || "parkMonth" in s.shared))
      st.shared.parkMonth =
        ("parkMonth" in s.shared && isFinite(+s.shared.parkMonth) ? +s.shared.parkMonth : fmt >= 11 ? 10 : 100 / 12) +
        ("misc" in s.shared && isFinite(+s.shared.misc) ? +s.shared.misc : fmt >= 11 ? 180 : 200) / 12;
    if (RATES[s.currency]) st.currency = s.currency;
    if (s.period === "month" || s.period === "year") st.period = s.period;
    // saved cars by id (a map, not a list: indexOf over 17 602 ids took seconds on phones)
    var byId = {};
    s.cars.forEach(function (o) {
      if (o && MERGED_IDS[o.id]) {
        // a duplicate row was merged into another one: its star moves there
        var to = MERGED_IDS[o.id];
        if (byId[to]) {
          if (o.star && fmt >= 8) byId[to].star = true;
          return;
        }
        o = Object.assign({}, o, { id: to });
      }
      if (!o || !o.id) return;
      var id = String(o.id);
      if (byId[id]) {
        if (o.star && fmt >= 8) byId[id].star = true;
        return;
      }
      var d = DEFAULT_BY[id];
      if (!d) return; // cars no longer in the table, or added by hand in older versions, are dropped
      var c = copyCar(d);
      // saves older than format 5 hold full car records: keep only your ticks and stars from them
      // stars became the shortlist in format 8; earlier saves recorded every car as unstarred, so their stars are ignored
      var keys = (fmt >= 5 ? KEEP_KEYS : []).filter(function (k) {
        return fmt >= 8 || k !== "star";
      });
      keys.forEach(function (k) {
        if (!(k in o)) return;
        var v = o[k];
        if (k === "star") c[k] = !!v;
        else if (k === "tags") c[k] = parseTags(v);
        else if (k === "fuel") c[k] = FUELS[v] ? v : c[k];
        else if (k === "body") c[k] = BODIES[v] ? v : c[k];
        else if (k === "size") c[k] = SIZES[v] ? v : c[k];
        else if (TEXT_KEYS[k]) c[k] = typeof v === "string" ? v : c[k];
        else if (AUTO_FIELDS[k] && (v === null || v === "")) c[k] = null;
        else c[k] = numOf(v);
      });
      // saves older than format 10 stored stars relative to the old default shortlist
      if (fmt >= 8 && fmt < 10 && !("star" in o)) c.star = PREV_STARRED.indexOf(c.id) >= 0;
      // format 10 saved stars against the 16 Dec 2026 default shortlist
      if (fmt === 10 && !("star" in o)) c.star = PREV_STARRED_10.indexOf(c.id) >= 0;
      // formats 11–12 saved stars against the shortlist marked in cars.csv
      if (fmt >= 11 && fmt <= 12 && !("star" in o)) c.star = CSV_STARRED.indexOf(c.id) >= 0;
      splitYear(c);
      byId[id] = c;
    });
    st.cars = DEFAULTS.cars.map(function (dc) {
      return byId[dc.id] || copyCar(dc);
    });
    var f = s.filter || {};
    function multi(v, ok) {
      var arr = Array.isArray(v) ? v : [];
      return arr.map(String).filter(function (x, i, a) {
        return ok(x) && a.indexOf(x) === i;
      });
    }
    var isBand = function (n) {
      return function (x) {
        return /^\d$/.test(x) && +x < n;
      };
    };
    st.filter = {
      type: [],
      body: multi(f.body, function (x) {
        return !!BODY_F[x];
      }),
      size: multi(f.size, function (x) {
        return !!SIZE_F[x];
      }),
      fuel: multi(f.fuel, function (x) {
        return !!FUELS[x];
      }),
      country: [],
      brand: multi(f.brand, function (x) {
        return !!BRANDS[x];
      }),
      price: multi(f.price, isBand(priceBands().length)),
      acc: multi(f.acc, isBand(ACC_BANDS.length)),
      hp: [],
      tags: multi(f.tags, function (x) {
        return !!x;
      }),
      q: typeof f.q === "string" ? f.q : "",
      sort: ["total", "value", "acc", "name"].indexOf(f.sort) >= 0 ? f.sort : "total",
      bsort: ["pop", "total", "value", "acc", "hp", "year", "name"].indexOf(f.bsort) >= 0 ? f.bsort : "pop"
    };
    st.editing = DEFAULT_BY[s.editing] ? s.editing : st.cars[0] ? st.cars[0].id : "";
    state = st;
  }
  // saves only what differs from the table and the default settings, so later changes to cars.csv show up wherever you haven't edited
  function save() {
    try {
      var sh = {};
      Object.keys(state.shared).forEach(function (k) {
        if (state.shared[k] !== DEFAULTS.shared[k]) sh[k] = state.shared[k];
      });
      var out = { fmt: 13, shared: sh, filter: state.filter, editing: state.editing, fxRate: rate() };
      if (state.currency !== DEFAULTS.currency) out.currency = state.currency;
      if (state.period !== DEFAULTS.period) out.period = state.period;
      // from format 13 only cars you starred or tagged are saved (format 12 listed all 17 000+ ids, ≈ 650 KB, on every tap)
      out.cars = [];
      state.cars.forEach(function (c) {
        var d = DEFAULT_BY[c.id],
          o = null;
        KEEP_KEYS.forEach(function (k) {
          var a = c[k],
            b = d[k];
          if (
            a === b ||
            (Array.isArray(a) && Array.isArray(b) && !a.length && !b.length) ||
            JSON.stringify(a) === JSON.stringify(b)
          )
            return;
          (o = o || { id: c.id })[k] = a;
        });
        if (o) out.cars.push(o);
      });
      localStorage.setItem(KEY, JSON.stringify(out));
    } catch (e) {}
  }

  // ---- model ----
  function homePrice(s) {
    return +s.night === 1 ? s.elecPrice * s.nightFactor : s.elecPrice;
  }
  // the share of a plug-in hybrid's distance driven on electricity: the one set by the user, otherwise the table's share cut to
  // what owners really get, and no more than one charge a day gives (the real electric range is ≈85% of the rated one)
  function phevShare(c, s, km) {
    if (+s.phevEl >= 0) return Math.min(+s.phevEl, 100) / 100;
    var sh = (Math.min(Math.max(c.evShare, 0), 100) / 100) * s.phevReal;
    return c.range > 0 && km > 0 ? Math.min(sh, (c.range * 0.85 * 365) / km) : sh;
  }
  // homeMax: the largest share the car can take at home, when it is driven more than one charge a night allows
  function elecBlend(s, homeMax) {
    var h = Math.min(Math.max(+s.homeShare, 0), 100) / 100;
    if (homeMax >= 0) h = Math.min(h, homeMax);
    return h * homePrice(s) + (1 - h) * s.pubPrice;
  }
  // ages are counted from this year: the year of the price data, replaced by defaults.json "updated" when it loads
  var NOW_YEAR = 2026;
  // diesel rated figures (mostly the old NEDC cycle) are optimistic: owners on AUTO.RIA report ≈12% more; class-estimated rows are already near owner figures
  function iceUse(c, s) {
    return c.fuel === "diesel" && !c.est ? c.cons * (1 + (+s.dieselReal || 0) / 100) : c.cons;
  }
  // how repairs scale with mileage: k = km a year / refKm, so 1 at the usual mileage
  var REP_TIME = 0.2; // the share of repairs that comes with time, whatever the mileage
  function repKm(k) {
    return REP_TIME + (1 - REP_TIME) * k;
  }
  function calc(c, kmOverride) {
    var s = state.shared;
    var N = s.years > 0 ? s.years : 1,
      r = s.rate / 100,
      km = Math.max(kmOverride === undefined ? s.km : kmOverride, 0);
    // an electric car charges at home once a night: what it drives beyond that comes from fast stations
    var kwh = elecBlend(s, c.fuel === "ev" && c.range > 0 && km > 0 ? (c.range * 0.85 * 365) / km : undefined);
    var price =
      c.fuel === "ev" ? kwh : c.fuel === "diesel" ? s.dieselPrice : c.fuel === "lpg" ? s.lpgPrice : s.fuelPrice;
    var energyPerKm;
    // electric cars use more than the rated figure: charging losses all year, plus extra in winter months
    var evF = 1 + s.evExtra / 100; // charging losses (~10%) and winter heating, one combined allowance over the rated use
    var gbo = (+s.gbo === 1 || +s.gbo === 2) && c.fuel === "petrol";
    // the table holds combined use; city driving raises a combustion engine's use and lowers a hybrid's or an electric car's
    var cs = Math.min(Math.max(+s.cityShare, 0), 100) / 100;
    function road(up, down) {
      return cs >= 0.5 ? 1 + up * (cs - 0.5) * 2 : 1 + down * (0.5 - cs) * 2;
    }
    var fIce = road(0.2, -0.15),
      fHyb = road(-0.05, 0.1),
      fEv = road(-0.1, 0.2);
    var fComb = c.fuel === "hybrid" ? fHyb : fIce;
    if (c.fuel === "phev") {
      var sh = phevShare(c, s, km);
      energyPerKm = (sh * c.consE * fEv * evF * kwh + (1 - sh) * c.cons * fHyb * s.fuelPrice) / 100;
    } else if (c.fuel === "ev") energyPerKm = (c.cons * fEv * evF * price) / 100;
    else if (gbo) energyPerKm = (c.cons * fComb * (1 + s.gboUse / 100) * s.lpgPrice) / 100;
    else energyPerKm = (iceUse(c, s) * fComb * price) / 100;
    var energy = km * energyPerKm;
    // tyres wear with distance; servicing is half time-based (oil, fluids), half distance-based;
    // repairs are mostly distance-based: a car that stands still ages, but little of it breaks (the split is our estimate)
    var k = s.refKm > 0 ? km / s.refKm : 1;
    // LPG kit: servicing scales with distance; installing it now is a one-off cost like the buying cost
    var gboSvc = gbo ? s.gboService * (s.refKm > 0 ? km / s.refKm : 1) : 0;
    var gboInst =
      gbo && +s.gbo === 2
        ? /TSI|TFSI|FSI|GDI|T-GDI|EcoBoost|DIG-T|THP|PureTech|SkyActiv-G|безпосередн/i.test(
            (c.engine || "") + " " + c.name
          )
          ? s.gboCostDI
          : s.gboCost
        : 0;
    var ins = cost(c, "ins");
    // servicing at a dealer costs more, doing it yourself saves the labour; repairs move less, since parts dominate
    var svcM = +s.svcMode === 1 ? [1.6, 1.3] : +s.svcMode === 2 ? [0.6, 0.8] : [1, 1];
    var tires = tyreCost(c, km),
      maint = cost(c, "maint") * (0.5 + 0.5 * k) * svcM[0];
    var fixed = ins + maint + tires + gboSvc + s.parkMonth * 12;
    var over = (km - Math.max(s.refKm, 0)) / 10000;
    var adj = (s.mileSens / 100) * over * (over < 0 ? 0.5 : 1);
    var d0 = Math.min(Math.max(c.dep / 100 + adj, 0), 0.6);
    // depreciation slows as the car ages: the rate drops each year, but not below the floor (or the car's own rate, if lower)
    var floor = Math.min(d0, s.depFloor / 100);
    function rateAt(t) {
      return Math.max(d0 - (s.depStep / 100) * t, floor);
    }
    // age of the car, counted from the year of the price data
    var age0 = Math.max(NOW_YEAR - (c.year > 0 ? c.year : NOW_YEAR), 0);
    var baseDep = Math.min(Math.max(c.dep / 100, 0), 0.6);
    var newPrice = c.newPrice > 0 ? c.newPrice : c.value / Math.pow(1 - baseDep, age0);
    // luxury tax: only models on the Ministry of Economy 2026 list, while the car is no older than the list says for that model
    var luxAge = c.luxAge > 0 ? c.luxAge : 0,
      luxury = s.luxTax > 0 && luxAge > 0 && age0 <= luxAge;
    function taxAt(t) {
      return luxAge > 0 && age0 + t <= luxAge ? s.luxTax : 0;
    }
    // one-off buying costs (the table's buying_cost_usd is not used): re-registration and first fixes, the LPG kit,
    // and for a brand-new non-EV car the pension levy on first registration, 3–5% of the price without VAT
    // a car is new from the showroom only when the table has its showroom price; a current-year car from a listing is treated as used
    var isNew = age0 === 0 && c.newPrice > 0;
    var levy = 0;
    if (isNew && c.fuel !== "ev") {
      var baseUah = (c.value / 1.2) * RATES.UAH,
        pu = s.pensionUah || [],
        pp = s.pensionPct || [];
      levy = ((c.value / 1.2) * (baseUah <= pu[0] ? pp[0] : baseUah <= pu[1] ? pp[1] : pp[2])) / 100 || 0;
    }
    var swap = (c.fuel === "ev" || c.fuel === "phev" ? s.swapEv : s.swapIce) + levy + gboInst;
    // a brand-new car loses at least newFirst % in its first year, then depreciates as usual
    function rateY(t) {
      return isNew && t === 0 ? Math.max(rateAt(0), (s.newFirst || 0) / 100) : rateAt(t);
    }
    // the ownership period, year by year (the last year may be partial)
    // voluntary comprehensive insurance (КАСКО) on top of the compulsory one (ОСЦПВ): mini is a flat sum, full is a share of the car's value in that year
    // unplanned repairs grow with each year of ownership; they may exceed the car's value: the site shows what such driving
    // would cost, not whether anyone would pay it
    var repGrow = (c.fuel === "ev" ? s.repGrowEv : s.repGrow) * (isPremium(c) ? s.repPremium : 1);
    function repAt(t) {
      // wear adds up with distance too: after a year of 30,000 km the car is nearly two usual years "older"
      return (c.rep + repGrow * t * repKm(k)) * Math.max(s.repMult, 0) * svcM[1] * repKm(k);
    }
    // the value after a year (or its part f), never below the scrap price; a car already cheaper than that keeps its price
    var scrap = Math.min(c.value, s.minValue);
    function aged(v0, t, f) {
      return Math.max(v0 * Math.pow(1 - rateY(t), f), scrap);
    }
    function kaskoAt(a, b) {
      return +s.kasko === 1 ? s.kaskoMini : +s.kasko === 2 ? (((a + b) / 2) * s.kaskoPct) / 100 : 0;
    }
    var v = c.value,
      oppSum = 0,
      taxSum = 0,
      kaskoSum = 0,
      repSum = 0;
    for (var t = 0; t < N; t++) {
      var fr = Math.min(1, N - t),
        nv = aged(v, t, fr);
      oppSum += ((v + nv) / 2) * r * fr;
      taxSum += taxAt(t) * fr;
      kaskoSum += kaskoAt(v, nv) * fr;
      repSum += repAt(t) * fr;
      v = nv;
    }
    var endValue = v;
    var depYr = (c.value - endValue) / N;
    var opp = oppSum / N,
      tax = taxSum / N,
      kasko = kaskoSum / N,
      rep = repSum / N;
    var other = fixed + tax + kasko + rep;
    var svc = maint + tires + gboSvc + rep,
      fees = other - svc;
    var running = energy + other;
    var sell = ((s.sellPct || 0) / 100) * endValue; // selling: haggling or a dealer's margin
    var extra = (swap + sell) / N;
    var total = running + depYr + opp + extra;
    // cumulative cost over the chart horizon, whole years
    // each point is what you have spent if you sell in that year, so it includes that year's selling cost
    var cum = [swap],
      w = c.value,
      acc = swap;
    for (var y = 0; y < HORIZON; y++) {
      var nw = aged(w, y, 1);
      acc += energy + fixed + taxAt(y) + kaskoAt(w, nw) + repAt(y) + (w - nw) + ((w + nw) / 2) * r;
      cum.push(acc + ((s.sellPct || 0) / 100) * nw);
      w = nw;
    }
    // money spent, point by point over the ownership period (whole years, then the last part-year):
    // the price and buying costs at the start, then the running costs and the income the money could have earned;
    // at the end you get back the car's value less the selling cost, so cashT[last] - back equals total*N
    var cashT = [0],
      cash = [c.value + swap],
      cw = c.value;
    for (var y2 = 0; y2 < N; y2++) {
      var f2 = Math.min(1, N - y2),
        cn = aged(cw, y2, f2);
      cash.push(
        cash[cash.length - 1] + (energy + fixed + taxAt(y2) + kaskoAt(cw, cn) + repAt(y2) + ((cw + cn) / 2) * r) * f2
      );
      cashT.push(y2 + f2);
      cw = cn;
    }
    var back = endValue - sell;
    return {
      cash: cash,
      cashT: cashT,
      back: back,
      N: N,
      energy: energy,
      energyPerKm: energyPerKm,
      other: other,
      svc: svc,
      fees: fees,
      running: running,
      endValue: endValue,
      depYr: depYr,
      opp: opp,
      extra: extra,
      total: total,
      swap: swap,
      levy: levy,
      sell: sell,
      tires: tires,
      maint: maint,
      rep: rep,
      ins: ins,
      kasko: kasko,
      tax: tax,
      luxury: luxury,
      d0: d0 * 100,
      gbo: gbo,
      gboSvc: gboSvc,
      gboInst: gboInst,
      perKm: km > 0 ? total / km : null,
      cum: cum
    };
  }
  var SEGS = [
    { k: "energy", name: "Пальне чи зарядка", c: "var(--seg-fuel)", h: "energy" },
    { k: "svc", name: "ТО, ремонти й шини", c: "var(--seg-svc)", h: "svc" },
    {
      k: "fees",
      name: "Страховка, податок, паркування та інше",
      sh: "Страховка й податки",
      c: "var(--seg-run)",
      h: "fees"
    },
    { k: "depYr", name: "Знецінення", c: "var(--seg-dep)", h: "dep" },
    { k: "opp", name: "Недоотриманий дохід від грошей", sh: "Втрачений дохід", c: "var(--seg-opp)", h: "opp" },
    { k: "extra", name: "Разові витрати: купівля й продаж", sh: "Купівля й продаж", c: "var(--seg-loan)", h: "extra" }
  ];

  // ---- filtering ----
  function inBands(bands, sel, v) {
    if (!sel.length) return true;
    return sel.some(function (idx) {
      var b = bands[+idx];
      return b && v >= b[1] && v < b[2];
    });
  }
  function has(sel, v) {
    return !sel.length || sel.indexOf(v) >= 0;
  }
  // search applies only to the list of cars that are not on the shortlist; filters apply everywhere
  // ---- search: every word must match somewhere in name, brand, engine, fuel, type, country, year or tags ----
  // case- and accent-insensitive; Cyrillic brand names and simple transliteration work too («хонда», «мерседес»)
  var SEARCH_ALIAS = {
    мерседес: "mercedes",
    мерс: "mercedes",
    бмв: "bmw",
    тойота: "toyota",
    тойоту: "toyota",
    фольксваген: "vw",
    volkswagen: "vw",
    фольц: "vw",
    шкода: "skoda",
    кіа: "kia",
    киа: "kia",
    хюндай: "hyundai",
    хендай: "hyundai",
    хундай: "hyundai",
    рено: "renault",
    міцубісі: "mitsubishi",
    мітсубісі: "mitsubishi",
    мицубиси: "mitsubishi",
    лексус: "lexus",
    ауді: "audi",
    ауди: "audi",
    ніссан: "nissan",
    ниссан: "nissan",
    нісан: "nissan",
    хонда: "honda",
    лянча: "lancia",
    лянчя: "lancia",
    мазда: "mazda",
    джип: "jeep",
    пежо: "peugeot",
    вольво: "volvo",
    шевроле: "chevrolet",
    опель: "opel",
    додж: "dodge",
    субару: "subaru",
    тесла: "tesla",
    порше: "porsche",
    фіат: "fiat",
    фиат: "fiat",
    сузукі: "suzuki",
    сузуки: "suzuki",
    сеат: "seat",
    інфініті: "infiniti",
    сітроен: "citroen",
    ситроен: "citroen",
    деу: "daewoo",
    дэу: "daewoo",
    джилі: "geely",
    чері: "chery",
    чери: "chery",
    заз: "zaz",
    запорожець: "zaz",
    славута: "slavuta",
    ленд: "land",
    ровер: "rover",
    смарт: "smart",
    ягуар: "jaguar",
    кадилак: "cadillac",
    форд: "ford",
    дачія: "dacia",
    ланос: "lanos",
    "ленд-ровер": "land rover",
    рендж: "range",
    аккорд: "accord",
    акорд: "accord",
    сівік: "civic",
    цивик: "civic",
    октавія: "octavia",
    октавия: "octavia",
    фабія: "fabia",
    суперб: "superb",
    гольф: "golf",
    пасат: "passat",
    пассат: "passat",
    поло: "polo",
    тігуан: "tiguan",
    туарег: "touareg",
    камрі: "camry",
    камри: "camry",
    королла: "corolla",
    корола: "corolla",
    "ленд-крузер": "land cruiser",
    крузер: "cruiser",
    прадо: "prado",
    яріс: "yaris",
    аурис: "auris",
    авенсіс: "avensis",
    рав4: "rav4",
    лансер: "lancer",
    аутлендер: "outlander",
    паджеро: "pajero",
    ліф: "leaf",
    лиф: "leaf",
    кашкай: "qashqai",
    жук: "juke",
    мурано: "murano",
    фокус: "focus",
    фієста: "fiesta",
    мондео: "mondeo",
    ланцер: "lancer",
    еволюшн: "evolution",
    кайен: "cayenne",
    логан: "logan",
    дастер: "duster",
    меган: "megane",
    сандеро: "sandero",
    соната: "sonata",
    туксон: "tucson",
    елантра: "elantra",
    спортейдж: "sportage",
    сід: "ceed",
    оптима: "optima",
    астра: "astra",
    вектра: "vectra",
    інсігнія: "insignia",
    матіз: "matiz",
    сенс: "sens",
    нексія: "nexia",
    таврія: "tavria",
    кібертрак: "cybertruck"
  };
  var TRANSLIT = {
    а: "a",
    б: "b",
    в: "v",
    г: "h",
    ґ: "g",
    д: "d",
    е: "e",
    є: "ye",
    ж: "zh",
    з: "z",
    и: "y",
    і: "i",
    ї: "i",
    й: "y",
    к: "k",
    л: "l",
    м: "m",
    н: "n",
    о: "o",
    п: "p",
    р: "r",
    с: "s",
    т: "t",
    у: "u",
    ф: "f",
    х: "h",
    ц: "ts",
    ч: "ch",
    ш: "sh",
    щ: "sch",
    ь: "",
    ю: "yu",
    я: "ya",
    ы: "y",
    э: "e",
    ъ: "",
    ё: "e"
  };
  function normS(t) {
    return String(t || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[’'`"«»()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function searchHay(c) {
    if (c._s && c._sn === c.name) return c._s;
    var base = normS(
      [
        c.name,
        brandOf(c),
        c.brand,
        c.model,
        c.gen,
        c.mod,
        c.engine,
        FUELS[c.fuel],
        classLabel(c),
        COUNTRY_UA[countryOf(c)] || "",
        c.year
      ].join(" ")
    );
    c._s = base + " " + base.replace(/[\s\-.]/g, "");
    c._sn = c.name;
    return c._s;
  }
  // word forms of types and fuels («кросовери», «седанів», «дизельні», «електромобілі») find what the singular finds
  var SEARCH_STEMS = [
    ["кросовер", "кросовер"],
    ["кроссовер", "кросовер"],
    ["паркетник", "кросовер"],
    ["позашлях", "позашляховик"],
    ["внедорожн", "позашляховик"],
    ["седан", "седан"],
    ["хетчбек", "хетчбек"],
    ["хечбек", "хетчбек"],
    ["хэтчбек", "хетчбек"],
    ["універсал", "універсал"],
    ["ліфтбек", "ліфтбек"],
    ["лифтбек", "ліфтбек"],
    ["мінівен", "мінівен"],
    ["минивэн", "мінівен"],
    ["пікап", "пікап"],
    ["пикап", "пікап"],
    ["родстер", "родстер"],
    ["дизел", "дизель"],
    ["бензин", "бензин"],
    ["гібрид", "гібрид"],
    ["гибрид", "гібрид"],
    ["електр", "електро"],
    ["электр", "електро"]
  ];
  // linking words that mean nothing on their own once «до 6 с» or «до $20 тис.» is taken out of the search
  var SEARCH_STOP = {
    до: 1,
    від: 1,
    з: 1,
    із: 1,
    зі: 1,
    та: 1,
    і: 1,
    и: 1,
    на: 1,
    за: 1,
    або: 1,
    чи: 1,
    для: 1,
    по: 1
  };
  // numbers in the search: «до 6 с», «6–8 с», «до 20 тис. $», «від 300 к.с.», «4x4»; a search reads like the filters do
  var NUM = "(\\d+(?:[.,]\\d+)?)";
  var END = "(?=\\s|$)";
  function sNum(t) {
    return parseFloat(String(t).replace(",", "."));
  }
  function searchLimits(n, lim) {
    function take(re, fn) {
      n = n.replace(re, function () {
        fn.apply(null, [].slice.call(arguments, 1));
        return " ";
      });
    }
    var SEC = "\\s*(?:с|сек\\S*|s|sec)\\.?" + END,
      LESS = "(?:до|<|менше|менш|швидше(?:\\s+(?:ніж|за))?|under)\\s*",
      MORE = "(?:від|>|більше|понад|повільніше(?:\\s+(?:ніж|за))?|over)\\s*";
    // «0–100» names the measure and is not a range of seconds
    take(/(?:^|\s)0\s*[-–—]\s*100(?:\s*км\/?год)?(?=\s|$)/g, function () {});
    take(new RegExp("(?:^|\\s)" + NUM + "\\s*[-–—]\\s*" + NUM + SEC, "g"), function (a, b) {
      lim.acc = [Math.min(sNum(a), sNum(b)), Math.max(sNum(a), sNum(b))];
    });
    take(new RegExp("(?:^|\\s)" + LESS + NUM + SEC, "g"), function (a) {
      lim.acc = [0, sNum(a)];
    });
    take(new RegExp("(?:^|\\s)" + MORE + NUM + SEC, "g"), function (a) {
      lim.acc = [sNum(a), 1e9];
    });
    var HP = "\\s*(?:к\\.?\\s?с|л\\.?\\s?с|hp|кс|лс)\\.?" + END;
    take(new RegExp("(?:^|\\s)" + MORE + NUM + HP, "g"), function (a) {
      lim.hp = [sNum(a), 1e9];
    });
    take(new RegExp("(?:^|\\s)" + LESS + NUM + HP, "g"), function (a) {
      lim.hp = [0, sNum(a)];
    });
    // a price needs a currency or «тис.»/«k», so «до 2020» stays a year
    var CUR = "(\\$|usd|дол\\S*|€|eur|євро|евро|грн|uah|гривень)",
      K = "(к|k|тис\\S*|тыс\\S*)";
    function money(num, k, cu) {
      var v = sNum(String(num).replace(/\s/g, "")) * (k ? 1000 : 1),
        c = !cu ? cur() : /^(€|eur|євро|евро)/.test(cu) ? "EUR" : /^(грн|uah|гривень)/.test(cu) ? "UAH" : "USD";
      return v / RATES[c];
    }
    var PRICE = "(\\$|€)?\\s*(\\d[\\d\\s]*(?:[.,]\\d+)?)\\s*" + K + "?\\.?\\s*" + CUR + "?" + END;
    function price(i) {
      return function (pre, num, k, cu) {
        cu = cu || pre;
        if (!k && !cu) return false;
        if (!lim.price) lim.price = [0, 1e12];
        lim.price[i] = money(num, k, cu);
      };
    }
    [
      [LESS, 1],
      [MORE, 0]
    ].forEach(function (d) {
      var fn = price(d[1]);
      n = n.replace(new RegExp("(?:^|\\s)" + d[0] + PRICE, "g"), function (m, pre, num, k, cu) {
        // «до 2020» or «до 6» without a currency or «тис.» is not a price: leave it in the search
        return fn(pre, num, k, cu) === false ? m : " ";
      });
    });
    take(
      /(?:^|\s)(?:4x4|4х4|awd|4wd|повнопривідн\S*|повн\S*\s+прив[іо]д\S*|quattro|xdrive|4matic|4motion)(?=\s|$)/g,
      function () {
        lim.awd = 1;
      }
    );
    return n;
  }
  var searchCache = { q: null, words: null, yr: null };
  function parseSearch(q) {
    if (searchCache.q === q) return searchCache;
    var n = normS(q),
      yr = null,
      lim = {};
    n = n.replace(/\b((?:19|20)\d\d)\s*[-–—]\s*((?:19|20)\d\d)\b/, function (m, a, b) {
      yr = [Math.min(+a, +b), Math.max(+a, +b)];
      return " ";
    });
    n = searchLimits(n, lim);
    var parts = n.split(" ").filter(Boolean);
    if (parts.length > 1 || Object.keys(lim).length)
      parts = parts.filter(function (w) {
        return !SEARCH_STOP[w];
      });
    var words = parts.map(function (w) {
      var alts = [w];
      if (SEARCH_ALIAS[w]) alts.push(SEARCH_ALIAS[w]);
      SEARCH_STEMS.forEach(function (st) {
        if (w.indexOf(st[0]) === 0 && alts.indexOf(st[1]) < 0) alts.push(st[1]);
      });
      if (/[а-яіїєґ]/.test(w)) {
        var t = w.replace(/[а-яіїєґыэъё]/g, function (ch) {
          return TRANSLIT[ch] != null ? TRANSLIT[ch] : ch;
        });
        if (t !== w) alts.push(t);
      }
      return { w: w, alts: alts, year: /^(19|20)\d\d$/.test(w) ? +w : 0 };
    });
    searchCache = { q: q, words: words, yr: yr, lim: lim };
    return searchCache;
  }
  // seconds to 100 km/h count like the «0–100» chips: «до 6 с» is under 6, and 6.0 is in «6–8 с»
  function inLim(r, v, open) {
    return !r || (v > 0 && v >= r[0] && (open ? v < r[1] : v <= r[1]));
  }
  function matchesSearch(c) {
    var q = state.filter.q || "";
    if (!q.trim()) return true;
    var ps = parseSearch(q),
      lim = ps.lim;
    if (ps.yr && !(c.year >= ps.yr[0] && c.year <= ps.yr[1])) return false;
    if (!inLim(lim.acc, c.acc, true) || !inLim(lim.hp, c.hp) || !inLim(lim.price, c.value)) return false;
    if (lim.awd && !/^(AWD|4WD)$/i.test(c.drive || "")) return false;
    if (!ps.words.length) return true;
    var hay = searchHay(c),
      tags = c.tags && c.tags.length ? normS(c.tags.join(" ")) : "";
    return ps.words.every(function (o) {
      if (o.year) return c.year === o.year || hay.indexOf(o.w) >= 0;
      for (var i = 0; i < o.alts.length; i++) {
        var a = o.alts[i];
        // «3» or «x5» must start a word, or «bmw 3» finds i3 and 530d
        if (a.length <= 2 || /^\d+$/.test(a)) {
          if ((" " + hay).indexOf(" " + a) >= 0 || (tags && (" " + tags).indexOf(" " + a) >= 0)) return true;
        } else if (hay.indexOf(a) >= 0 || (tags && tags.indexOf(a) >= 0)) return true;
      }
      return false;
    });
  }
  // 0 when every word of the search is in the model's own name (brand + model), so «bmw 3» puts 3 Series above i3
  function searchRank(c) {
    var q = state.filter.q || "";
    if (!q.trim()) return 0;
    var nm = " " + normS(modelInfo(c).model + " " + (c.brand ? brandOf(c) : "")),
      nm2 = nm.replace(/[\s\-.]/g, "");
    var ws = parseSearch(q).words.filter(function (o) {
      return !o.year;
    });
    if (!ws.length) return 0;
    return ws.every(function (o) {
      return o.alts.some(function (a) {
        return nm.indexOf(" " + a) >= 0 || (a.length > 2 && nm2.indexOf(a) >= 0);
      });
    })
      ? 0
      : 1;
  }
  function visibleOnly(c, k) {
    var f = state.filter;
    if (!f[k].length) return true;
    if (k === "body") return has(f.body, bodyF(c));
    if (k === "size") return has(f.size, sizeF(c));
    if (k === "brand") return f.brand.indexOf(brandOf(c)) >= 0;
    if (k === "fuel") return has(f.fuel, c.fuel);
    if (k === "price") return inBands(priceBands(), f.price, c.value);
    if (k === "acc") return c.acc > 0 && inBands(ACC_BANDS, f.acc, c.acc);
    if (k === "tags")
      return (c.tags || []).some(function (t) {
        return f.tags.indexOf(t.toLowerCase()) >= 0;
      });
    return true;
  }
  // skip leaves one filter out, so a chip's count says how many models it would show with the other filters kept
  function visible(c, skip) {
    var f = state.filter;
    if (skip !== "body" && !has(f.body, bodyF(c))) return false;
    if (skip !== "size" && !has(f.size, sizeF(c))) return false;
    if (skip !== "brand" && f.brand.length && f.brand.indexOf(brandOf(c)) < 0) return false;
    if (skip !== "fuel" && !has(f.fuel, c.fuel)) return false;
    if (skip !== "price" && f.price.length && !inBands(priceBands(), f.price, c.value)) return false;
    if (skip !== "acc" && f.acc.length && !(c.acc > 0 && inBands(ACC_BANDS, f.acc, c.acc))) return false;
    if (
      skip !== "tags" &&
      f.tags.length &&
      !(c.tags || []).some(function (t) {
        return f.tags.indexOf(t.toLowerCase()) >= 0;
      })
    )
      return false;
    return true;
  }
  function selectedCars() {
    return state.cars.filter(function (c) {
      return c.star;
    });
  }
  // a reset button says what it clears: the filters, the search or both
  function resetLabel() {
    var n = activeFilterCount(),
      q = !!state.filter.q;
    return n && q ? "Скинути фільтри й пошук" : q ? "Скинути пошук" : "Скинути фільтри";
  }
  function activeFilterCount() {
    var f = state.filter,
      n = 0;
    ["body", "size", "fuel", "brand", "price", "acc", "tags"].forEach(function (k) {
      if (f[k].length) n++;
    });
    return n;
  }
  // brands most bought in Ukraine are shown first; the rest fold under «+N марок»
  var BRANDS_UA = [
    "VW",
    "Toyota",
    "Skoda",
    "Renault",
    "Hyundai",
    "Kia",
    "BMW",
    "Mercedes",
    "Audi",
    "Nissan",
    "Ford",
    "Chevrolet",
    "Daewoo",
    "ZAZ",
    "Mazda",
    "Honda",
    "Mitsubishi",
    "Peugeot",
    "Opel",
    "Citroën",
    "Tesla",
    "BYD",
    "Lexus",
    "Volvo",
    "Geely",
    "Chery"
  ];
  function renderFilters() {
    var f = state.filter;
    // one pass over all cars: all[key] decides which chips exist; cnt[key] counts models that pass the search and every filter but that key's own,
    // so a chip says how many models it would show. A model with versions in two price bands counts in both.
    var pb = priceBands(),
      tagSet = {};
    state.cars.forEach(function (c) {
      (c.tags || []).forEach(function (t) {
        var k = t.toLowerCase();
        if (!tagSet[k]) tagSet[k] = t;
      });
    });
    f.tags = f.tags.filter(function (t) {
      return tagSet[t];
    });
    var hasTags = Object.keys(tagSet).length > 0;
    function bandOf(bands, v) {
      for (var i = 0; i < bands.length; i++) if (v >= bands[i][1] && v < bands[i][2]) return String(i);
      return null;
    }
    var G = [
      {
        key: "fuel",
        v: function (c) {
          return c.fuel;
        }
      },
      { key: "body", v: bodyF },
      { key: "size", v: sizeF },
      {
        key: "brand",
        v: function (c) {
          return brandOf(c);
        }
      },
      {
        key: "price",
        v: function (c) {
          return bandOf(pb, c.value);
        }
      },
      {
        key: "acc",
        v: function (c) {
          return c.acc > 0 ? bandOf(ACC_BANDS, c.acc) : null;
        }
      }
    ];
    if (hasTags)
      G.push({
        key: "tags",
        v: function (c) {
          return (c.tags || []).map(function (t) {
            return t.toLowerCase();
          });
        }
      });
    var all = {},
      cnt = {},
      seenA = {},
      seenC = {},
      vm = {};
    G.forEach(function (g) {
      all[g.key] = {};
      cnt[g.key] = {};
      seenA[g.key] = {};
      seenC[g.key] = {};
    });
    function add(n, seen, v, mk) {
      (Array.isArray(v) ? v : [v]).forEach(function (x) {
        if (x === undefined || x === null) return;
        var sx = seen[x] || (seen[x] = {});
        if (sx[mk]) return;
        sx[mk] = 1;
        n[x] = (n[x] || 0) + 1;
      });
    }
    state.cars.forEach(function (c) {
      var mk = c._mk || (c._mk = modelKey(c)),
        vals = G.map(function (g) {
          return g.v(c);
        });
      G.forEach(function (g, j) {
        add(all[g.key], seenA[g.key], vals[j], mk);
      });
      if (!matchesSearch(c)) return;
      var miss = -1,
        nMiss = 0;
      for (var j = 0; j < G.length && nMiss < 2; j++)
        if (!visibleOnly(c, G[j].key)) {
          miss = j;
          nMiss++;
        }
      if (nMiss === 0) {
        vm[mk] = 1;
        G.forEach(function (g, j) {
          add(cnt[g.key], seenC[g.key], vals[j], mk);
        });
      } else if (nMiss === 1) add(cnt[G[miss].key], seenC[G[miss].key], vals[miss], mk);
    });
    function chips(id, key, opts, labelText) {
      var counts = cnt[key];
      var html =
        '<span class="lbl">' +
        labelText +
        '</span><button type="button" data-f="' +
        key +
        '" data-v="all" aria-pressed="' +
        (f[key].length === 0) +
        '">Усі</button>';
      var keys = Object.keys(opts).filter(function (v) {
        return all[key][v];
      });
      var hidden = 0,
        many = key === "brand" && keys.length > 24;
      if (many && !showAllBrands) {
        var kept = keys.filter(function (v) {
          return BRANDS_UA.indexOf(v) >= 0 || f.brand.indexOf(v) >= 0;
        });
        hidden = keys.length - kept.length;
        keys = kept;
      }
      if (key === "brand") {
        var oi = keys.indexOf("Other");
        if (oi >= 0) {
          keys.splice(oi, 1);
          if (showAllBrands || f.brand.indexOf("Other") >= 0) keys.push("Other");
          else hidden++;
        }
      }
      keys.forEach(function (v) {
        var ic =
          key === "body"
            ? carIcon(
                v === "offroad" ? "suv" : v,
                "currentColor",
                v === "offroad" ? "offroad" : v === "mpv" || v === "pickup" ? "large" : "mid",
                null,
                0.75
              )
            : "";
        var on = f[key].indexOf(v) >= 0,
          n = counts[v] || 0;
        html +=
          '<button type="button" data-f="' +
          key +
          '" data-v="' +
          esc(v) +
          '" aria-pressed="' +
          on +
          '"' +
          (n || on ? "" : ' class="zero"') +
          ">" +
          ic +
          (key === "tags" ? '<i class="tdot" style="background:' + tagHue(v) + '"></i>' : "") +
          (key === "fuel" ? fuelHtml(v, opts[v]) : esc(opts[v])) +
          "<small>" +
          n +
          "</small></button>";
      });
      if (many)
        html +=
          '<button type="button" class="more" data-more-brands>' +
          (hidden ? "+" + hidden + " " + plural(hidden, "марка", "марки", "марок") : "Менше") +
          '<svg class="chev' +
          (hidden ? "" : " up") +
          '" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
      $(id).innerHTML = html;
    }
    function bandOpts(bands) {
      var o = {};
      bands.forEach(function (b, i) {
        o[i] = b[0];
      });
      return o;
    }
    chips("fuelFilter", "fuel", FUELS, "Пальне");
    chips("bodyFilter", "body", BODY_F, "Кузов");
    chips("sizeFilter", "size", SIZE_F, "Розмір");
    chips("brandFilter", "brand", BRANDS, "Марка");
    chips("priceFilter", "price", bandOpts(pb), "Ціна");
    chips("accFilter", "acc", bandOpts(ACC_BANDS), "0–100 км/год");
    if (hasTags) chips("tagFilter", "tags", tagSet, "Теги");
    else $("tagFilter").innerHTML = "";
    var n = activeFilterCount(),
      vis = Object.keys(vm).length,
      nOther = Object.keys(modelsIndex()).length;
    $("filterCount").textContent = n
      ? "вибрано " + n + " · " + vis + " з " + nOther
      : f.q
        ? vis + " з " + nOther + " " + plural(nOther, "модель", "моделі", "моделей")
        : "усі " + nOther + " " + plural(nOther, "модель", "моделі", "моделей");
    $("fdone").textContent = "Показати " + vis + " " + plural(vis, "модель", "моделі", "моделей");
    filtersStale = false;
    renderFilterBar();
  }
  var filtersStale = false;
  // the price chips stand outside the filter sheet, under the search box (Dec 2026: instead of the «Що взяти за мої гроші» panel);
  // while the sheet is closed on a phone they are drawn without counts, which only the full renderFilters() works out
  function renderPriceBar() {
    var f = state.filter,
      html =
        '<span class="lbl">Ціна</span><button type="button" data-f="price" data-v="all" aria-pressed="' +
        (f.price.length === 0) +
        '">Усі</button>';
    priceBands().forEach(function (b, i) {
      html +=
        '<button type="button" data-f="price" data-v="' +
        i +
        '" aria-pressed="' +
        (f.price.indexOf(String(i)) >= 0) +
        '">' +
        esc(b[0]) +
        "</button>";
    });
    $("priceFilter").innerHTML = html;
  }
  // what shows outside the filter sheet: the count on «Фільтри», the reset buttons and the search box
  function renderFilterBar() {
    var f = state.filter,
      n = activeFilterCount(),
      any = n > 0 || !!f.q;
    document.querySelectorAll("[data-freset]").forEach(function (b) {
      b.hidden = b.closest(".fdone") ? n === 0 : !any;
      if (!b.closest(".fdone")) setText(b.querySelector("span") || b, resetLabel());
    });
    // the badge counts only what is inside the sheet; price chips stand outside it
    var nIn = n - (f.price.length ? 1 : 0);
    $("fbtnN").textContent = nIn ? String(nIn) : "";
    $("fbtn").classList.toggle("on", nIn > 0);
    // while searching, the phone hides what stands between the search box and the results (docs/ux.md, "Phone")
    document.body.classList.toggle("searching", !!f.q);
    document.body.classList.toggle("filtered", n > 0);
    renderApplied();
    if ($("q").value.trim() !== f.q && document.activeElement !== $("q")) $("q").value = f.q;
    $("qx").hidden = !$("q").value; // never rewrite the box while someone is typing in it
  }

  // the chosen filters under the search box, each removable with one tap (shown on phones, where the filter sheet is closed)
  function renderApplied() {
    var box = $("fapplied");
    if (!box) return;
    var pb = priceBands(),
      names = {
        fuel: FUELS,
        body: BODY_F,
        size: SIZE_F,
        brand: BRANDS,
        price: pb.map(function (b) {
          return b[0];
        }),
        acc: ACC_BANDS.map(function (b) {
          return b[0];
        })
      },
      html = "";
    // price is left out: its chips sit right above, always in view
    ["fuel", "body", "size", "brand", "acc", "tags"].forEach(function (k) {
      (state.filter[k] || []).forEach(function (v) {
        var t = (names[k] && names[k][v]) || v;
        if (k === "brand" && v === "Other") t = "Інші марки";
        html +=
          '<button type="button" data-f="' +
          k +
          '" data-v="' +
          esc(v) +
          '" aria-label="' +
          esc("Прибрати фільтр: " + t) +
          '">' +
          esc(t) +
          ico("x") +
          "</button>";
      });
    });
    box.innerHTML = html;
    box.hidden = !html;
  }

  // ---- controls ----
  function fillShared() {
    SHARED_IDS.forEach(function (k) {
      if (k === "night") $(k).checked = +state.shared[k] === 1;
      else if ($(k).hasAttribute("data-num")) {
        if (document.activeElement !== $(k) && !numBad(k)) $(k).value = numOut(toShown(k, state.shared[k]));
        numWarn(k);
      } else if (k !== "phevEl" || +state.shared[k] >= 0) $(k).value = toShown(k, state.shared[k]); // otherwise phevLabels() places it
    });
    $("currency").value = cur();
    fillUnits();
  }
  function fillUnits() {
    var c = cur(),
      u = c === "UAH" ? "грн" : CUR_SYM[c];
    Array.prototype.forEach.call(document.querySelectorAll("[data-unit]"), function (el) {
      el.textContent = u + "/" + el.getAttribute("data-unit");
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-cur]"), function (el) {
      el.textContent = u;
    });
    var r = RATES,
      f = function (v) {
        return v.toFixed(2).replace(".", ",");
      };
    $("rateNote").textContent =
      "1 $ = " +
      f(r.UAH) +
      " грн, 1 € = " +
      f(r.UAH / r.EUR) +
      " грн" +
      (RATES_NOTE ? ". " + RATES_NOTE : "") +
      ". Усі ціни в таблиці авто — у доларах, ми їх лише перераховуємо.";
  }
  function colorFor(idx) {
    return "var(--c" + ((idx % 12) + 1) + ")";
  }
  var REST_PAGE = 60,
    restShown = 60;
  var showAllBrands = false;
  var TAG_HUES = 8;
  function tagHue(t) {
    var h = 0,
      k = String(t).toLowerCase();
    for (var i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) >>> 0;
    return "var(--c" + ((h % TAG_HUES) + 1) + ")";
  }
  function tagPill(t, inner) {
    return '<span class="utag" style="--tc:' + tagHue(t) + '">' + esc(t) + (inner || "") + "</span>";
  }
  function tagChips(c) {
    return (c.tags || [])
      .map(function (t) {
        return tagPill(t);
      })
      .join("");
  }
  function allTags() {
    var m = {};
    state.cars.forEach(function (c) {
      (c.tags || []).forEach(function (t) {
        var k = t.toLowerCase();
        if (!m[k]) m[k] = t;
      });
    });
    return m;
  }
  function tagEditor(c) {
    var mine = {};
    (c.tags || []).forEach(function (t) {
      mine[t.toLowerCase()] = 1;
    });
    var pills = (c.tags || [])
      .map(function (t, i) {
        return tagPill(
          t,
          '<button type="button" data-untag="' + i + '" aria-label="Прибрати тег ' + esc(t) + '">×</button>'
        );
      })
      .join("");
    var all = allTags(),
      sugg = Object.keys(all)
        .filter(function (k) {
          return !mine[k];
        })
        .slice(0, 12);
    return (
      '<div class="tagbox" id="tagBox">' +
      pills +
      '<input id="dtTags" type="text" autocomplete="off" enterkeyhint="done" aria-label="Додати тег" placeholder="' +
      ((c.tags || []).length ? "Ще тег…" : "напр. тест-драйв, замала") +
      '"></div>' +
      (sugg.length
        ? '<div class="tagsugg">Ваші теги: ' +
          sugg
            .map(function (k) {
              return (
                '<button type="button" class="utag" style="--tc:' +
                tagHue(k) +
                '" data-addtag="' +
                esc(all[k]) +
                '">' +
                esc(all[k]) +
                "</button>"
              );
            })
            .join("") +
          "</div>"
        : "")
    );
  }
  function perfText(c) {
    var p = [];
    if (c.hp > 0) p.push(c.hp + " к.с.");
    if (c.acc > 0) p.push(plain(c.acc) + " с");
    return p.join(", ");
  }
  var lastResults = {};
  // listings on AUTO.RIA per model, from defaults.json; models without a figure go last
  var POP = {};
  function popOf(c) {
    return POP[c.brand + "|" + c.model] || 0;
  }
  var BSORTS = {
    pop: function (a, b) {
      return popOf(b) - popOf(a) || lastResults[a.id].total - lastResults[b.id].total;
    },
    total: function (a, b) {
      return lastResults[a.id].total - lastResults[b.id].total;
    },
    value: function (a, b) {
      return a.value - b.value;
    },
    acc: function (a, b) {
      return (a.acc > 0 ? a.acc : 99) - (b.acc > 0 ? b.acc : 99);
    },
    year: function (a, b) {
      return (b.year || 0) - (a.year || 0) || a.value - b.value;
    },
    name: function (a, b) {
      return label(a).localeCompare(label(b));
    }
  };

  function renderList() {
    var sel = selectedCars(),
      colorIdx = {};
    sel.forEach(function (c, i) {
      colorIdx[c.id] = i;
    });
    function item(c) {
      var meta = [esc(classLabel(c)), fuelHtml(c.fuel, fuelLabel(c)), esc(perfText(c))].filter(Boolean).join(", ");
      return (
        '<li class="starred"><button type="button" class="row' +
        (c.id === state.editing ? " editing" : "") +
        '" data-edit="' +
        esc(c.id) +
        '"><span class="dot" style="background:' +
        colorFor(colorIdx[c.id]) +
        '"></span>' +
        '<span class="nm">' +
        iconFor(c) +
        esc(c.name) +
        '<span class="yr">' +
        esc(c.year || "") +
        "</span>" +
        tagChips(c) +
        '<span class="meta"><span class="yrm">' +
        esc(c.year || "") +
        " · </span>" +
        meta +
        "</span></span></button>" +
        priceCell(priceOf(c), lastResults[c.id] ? pm(lastResults[c.id].total) + perU() : "") +
        rmBtn(c) +
        "</li>"
      );
    }
    // the figure the list is sorted by goes first: yearly cost when sorting by it, the purchase price otherwise
    function priceCell(buy, year) {
      var byYear = /^(pop|total)$/.test(state.filter.bsort || "pop") && year;
      return (
        '<span class="price">' +
        esc(byYear ? year : buy) +
        (year ? "<small>" + esc(byYear ? buy + " покупка" : year) + "</small>" : "") +
        "</span>"
      );
    }
    // one row per model: the variants that pass the filters and search are folded into it, and the row shows the best of them for the chosen sort
    function modelTags(vs) {
      var seen = {},
        out = [];
      vs.forEach(function (o) {
        (o.tags || []).forEach(function (t) {
          var k = t.toLowerCase();
          if (!seen[k]) {
            seen[k] = 1;
            out.push(t);
          }
        });
      });
      return out
        .map(function (t) {
          return tagPill(t);
        })
        .join("");
    }
    function mitem(g) {
      var c = g.rep,
        vs = g.cars;
      var one = vs.length === 1;
      var pr = vs.map(function (o) {
          return o.value;
        }),
        lo = Math.min.apply(null, pr),
        hi = Math.max.apply(null, pr);
      var loT = Math.min.apply(
        null,
        vs.map(function (o) {
          return lastResults[o.id] ? lastResults[o.id].total : Infinity;
        })
      );
      var fuels = [];
      vs.forEach(function (o) {
        var f = fuelHtml(o.fuel, fuelLabel(o));
        if (fuels.indexOf(f) < 0) fuels.push(f);
      });
      var hps = vs
          .map(function (o) {
            return o.hp;
          })
          .filter(function (h) {
            return h > 0;
          }),
        hpT = hps.length
          ? (Math.min.apply(null, hps) === Math.max.apply(null, hps)
              ? hps[0]
              : Math.min.apply(null, hps) + "–" + Math.max.apply(null, hps)) + " к.с."
          : "";
      // each part in its own span: on a phone the count of versions and the power are left out, so the line fits (Mobile First)
      var meta = (
        one
          ? [
              ["", classHtml(c)],
              ["", fuelHtml(c.fuel, fuelLabel(c))],
              ["mx", esc(perfText(c))]
            ]
          : [
              ["mx", esc(vs.length + " " + plural(vs.length, "версія", "версії", "версій"))],
              ["", classHtml(c)],
              // several fuels: on a phone only their dots, the names stay for screen readers
              [fuels.length > 1 ? "fmany" : "", fuels.join('<i class="fsep"> / </i>')],
              ["mx", esc(hpT)]
            ]
      )
        .filter(function (p) {
          return p[1];
        })
        .map(function (p, i) {
          return '<span class="mp' + (p[0] ? " " + p[0] : "") + '">' + (i ? "<i>, </i>" : "") + p[1] + "</span>";
        })
        .join("");
      var ed = vs.some(function (o) {
        return o.id === state.editing;
      });
      var nSt = vs.filter(function (o) {
        return o.star;
      }).length;
      var badge = nSt
        ? '<span class="mst" title="' +
          esc("У порівнянні: " + nSt + " " + plural(nSt, "версія", "версії", "версій")) +
          '">' +
          ico("scales") +
          (nSt > 1 ? "\u00A0" + nSt : "") +
          "</span>"
        : "";
      return (
        '<li class="mrow">' +
        '<button type="button" class="row' +
        (ed ? " editing" : "") +
        '" data-edit="' +
        esc(c.id) +
        '" data-model="1">' +
        '<span class="nm">' +
        iconFor(c, vs) +
        esc(modelInfo(c).model) +
        '<span class="yr">' +
        esc(yearSpan(vs)) +
        "</span>" +
        modelTags(vs) +
        '<span class="meta">' +
        badge +
        '<span class="yrm">' +
        esc(yearSpan(vs)) +
        " · </span>" +
        meta +
        "</span></span></button>" +
        priceCell(
          one ? priceOf(c) : (lo === hi ? "" : "від ") + money(lo),
          isFinite(loT) ? (one ? "" : "від ") + pm(loT) + perU() : ""
        ) +
        "</li>"
      );
    }
    var cmp = BSORTS[state.filter.bsort] || BSORTS.total;
    var searching = !!state.filter.q;
    var match = state.cars.filter(function (c) {
      return visible(c) && matchesSearch(c);
    });
    // starred cars are always pinned to the top as single versions: neither the search nor the filters hide them
    var starred = state.cars
      .filter(function (c) {
        return c.star;
      })
      .sort(cmp);
    var groups = {},
      order = [];
    match.forEach(function (c) {
      var k = modelKey(c);
      if (!groups[k]) {
        groups[k] = { cars: [] };
        order.push(k);
      }
      groups[k].cars.push(c);
    });
    var models = order
      .map(function (k) {
        var g = groups[k];
        g.rep = g.cars.slice().sort(cmp)[0];
        return g;
      })
      .sort(function (a, b) {
        return (searching ? searchRank(a.rep) - searchRank(b.rep) : 0) || cmp(a.rep, b.rep);
      });
    var nModels = Object.keys(modelsIndex()).length;
    var filtering = activeFilterCount() > 0;
    function empty(t) {
      return (
        '<div class="lempty"><p class="sub">' +
        t +
        '</p><button type="button" class="btn" data-freset>' +
        resetLabel() +
        "</button></div>"
      );
    }
    var cntHtml =
      esc(
        models.length +
          (models.length !== nModels ? " з " + nModels : "") +
          " " +
          plural(nModels, "модель", "моделі", "моделей")
      ) +
      '<span class="cntv"> · ' +
      esc(match.length.toLocaleString("uk-UA") + " " + plural(match.length, "версія", "версії", "версій")) +
      "</span>";
    if ($("restCount").getAttribute("data-h") !== cntHtml) {
      $("restCount").setAttribute("data-h", cntHtml);
      $("restCount").innerHTML = cntHtml;
    }
    var page = models.slice(0, restShown),
      nS = starred.length;
    // the chosen cars and the way to «Порівняння» are one block: title, cars, and at the bottom the button, once there are two to compare
    var pinned = nS
      ? '<section class="picked" aria-label="У порівнянні"><h3>' +
        ico("scales") +
        "<span>У порівнянні</span><b>" +
        nS +
        '</b></h3><ul class="list">' +
        starred.map(item).join("") +
        "</ul>" +
        (nS > 1
          ? '<button type="button" class="lgo" data-goto="compare"><span>До порівняння</span>' +
            '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>'
          : "") +
        "</section>"
      : "";
    var sep = nS
      ? '<li class="lsep" aria-hidden="true"><span>' +
        (searching || filtering ? "Знайдені моделі" : "Усі моделі") +
        "</span></li>"
      : "";
    $("restList").innerHTML =
      pinned +
      (nS || page.length ? '<ul class="list">' + sep + page.map(mitem).join("") + "</ul>" : "") +
      (models.length > page.length
        ? '<p class="more"><button type="button" class="btn" id="showMore">Показати ще ' +
          Math.min(REST_PAGE, models.length - page.length) +
          '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button> <span class="saved">показано ' +
          page.length +
          " з " +
          models.length +
          " " +
          plural(models.length, "моделі", "моделей", "моделей") +
          "</span></p>"
        : "") +
      (models.length
        ? ""
        : empty(
            searching
              ? "Немає авто за запитом «" + esc(state.filter.q) + "»" + (filtering ? " з цими фільтрами" : "") + "."
              : "Немає авто з цими фільтрами."
          ));
  }

  // ---- editor ----

  // ✕ at the right end of a car already in the comparison. The scales are only a sign («in the comparison»), never the way out
  function rmBtn(c, tag) {
    var a =
      ' class="rmx" data-star="' +
      esc(c.id) +
      '" aria-label="' +
      esc("Прибрати " + label(c) + " з порівняння") +
      '" title="Прибрати з порівняння"';
    return tag === "span"
      ? '<span role="button" tabindex="0"' + a + ">" + ico("x") + "</span>"
      : '<button type="button"' + a + ">" + ico("x") + "</button>";
  }
  // ---- starred comparison ----
  function renderStarred(results) {
    var cars = sortCars(
      state.cars.filter(function (c) {
        return c.star;
      }),
      results
    );
    var starredN = cars.length;
    if (!starredN) {
      $("starSub").textContent =
        "Відкрийте модель у каталозі й натисніть «Додати до порівняння», і вона з’явиться тут.";
      $("starCmp").innerHTML = '<div class="empty">Поки немає авто в порівнянні.</div>';
      return;
    }
    $("starSub").textContent =
      "Зеленим — найкраще в рядку. Натисніть на назву, щоб відкрити авто" +
      (starredN > 3 ? "; таблицю можна гортати вбік." : ".");
    var R = cars.map(function (c) {
        return results[c.id];
      }),
      minTotal = Math.min.apply(
        null,
        R.map(function (x) {
          return x.total;
        })
      );
    var dash = "\u2014";
    // [label, valueFn, displayFn, better: "low"|"high"|null]
    var rows = [
      ["sec", "Гроші"],
      [
        "Вартість " + perW(),
        function (c, x) {
          return x.total / perN();
        },
        function (v) {
          return money(v);
        },
        "low"
      ],
      [
        perN() === 12 ? "На рік" : "На місяць",
        function (c, x) {
          return perN() === 12 ? x.total : x.total / 12;
        },
        function (v) {
          return money(v);
        },
        "low"
      ],
      [
        "Ціна зараз",
        function (c) {
          return c.value;
        },
        function (v, c) {
          return c ? priceOf(c) : money(v);
        },
        "low"
      ],
      [
        "Ціна при продажу",
        function (c, x) {
          return x.endValue;
        },
        function (v) {
          return money(v);
        },
        "high"
      ],
      ["sec", "З чого складається, на рік"]
    ]
      .concat(
        SEGS.map(function (g) {
          return [
            g.name,
            function (c, x) {
              return x[g.k];
            },
            function (v) {
              return money(v);
            },
            "low",
            false,
            g.sh
          ];
        })
      )
      .concat([
        ["sec", "Авто"],
        [
          "Привід",
          function (c) {
            return driveUa(c.drive) || null;
          },
          function (v) {
            return v || dash;
          },
          null,
          true
        ],
        [
          "Потужність",
          function (c) {
            return c.hp > 0 ? c.hp : null;
          },
          function (v) {
            return v ? v + " к.с." : dash;
          },
          "high"
        ],
        [
          "0–100 км/год",
          function (c) {
            return c.acc > 0 ? c.acc : null;
          },
          function (v) {
            return v ? plain(v) + " с" : dash;
          },
          "low"
        ],
        [
          "Запас ходу",
          function (c) {
            return c.range > 0 ? c.range : null;
          },
          function (v) {
            return v ? v + " км" : dash;
          },
          "high"
        ],
        [
          "Кліренс",
          function (c) {
            return c.clear > 0 ? c.clear : null;
          },
          function (v) {
            return v ? v + " мм" : dash;
          },
          "high"
        ],
        [
          "Місць",
          function (c) {
            return c.seats > 0 ? c.seats : null;
          },
          function (v) {
            return v ? String(v) : dash;
          },
          "high"
        ]
      ]);
    var head =
      '<tr><th><span class="sr">Параметр</span></th>' +
      cars
        .map(function (c) {
          return (
            "<th>" +
            iconFor(c) +
            '<button type="button" class="nm" data-select="' +
            esc(c.id) +
            '" title="' +
            esc(label(c)) +
            '">' +
            esc(shortName(c)) +
            "</button><small>" +
            esc(c.brand && c.model && c.mod ? c.mod : classLabel(c)) +
            "</small>" +
            "</th>"
          );
        })
        .join("") +
      "</tr>";
    var body = rows
      .map(function (r) {
        if (r[0] === "sec")
          return '<tr class="sec"><td colspan="' + (cars.length + 1) + '"><span>' + r[1] + "</span></td></tr>";
        var vals = cars.map(function (c, i) {
          return r[1](c, R[i]);
        });
        var best = null;
        if (r[3]) {
          var nums = vals.filter(function (v) {
            return typeof v === "number" && isFinite(v);
          });
          if (nums.length > 1) {
            best = r[3] === "low" ? Math.min.apply(null, nums) : Math.max.apply(null, nums);
            if (Math.min.apply(null, nums) === Math.max.apply(null, nums)) best = null;
          }
        }
        return (
          "<tr><td>" +
          (r[5] ? '<span class="lnm">' + esc(r[0]) + '</span><span class="snm">' + esc(r[5]) + "</span>" : esc(r[0])) +
          "</td>" +
          vals
            .map(function (v, vi) {
              var isBest = best !== null && v === best;
              return (
                '<td class="' + (r[4] ? "txt" : "") + (isBest ? " best" : "") + '">' + esc(r[2](v, cars[vi])) + "</td>"
              );
            })
            .join("") +
          "</tr>"
        );
      })
      .join("");
    $("starCmp").innerHTML =
      '<p class="cmpmore" hidden></p><div class="cmpwrap"><table class="cmp"><colgroup><col>' +
      cars
        .map(function () {
          return "<col>";
        })
        .join("") +
      "</colgroup><thead>" +
      head +
      "</thead><tbody>" +
      body +
      "</tbody></table></div>";
    cmpMore();
  }
  // a table wider than the phone: the edge fades and a line says how many cars are still to the right
  // (NN/g, «Mobile Tables»: show that the content goes on), until the table is scrolled to its end
  function cmpMore() {
    var w = document.querySelector("#starCmp .cmpwrap"),
      p = document.querySelector("#starCmp .cmpmore");
    if (!w || !p) return;
    if (!w._ro && window.ResizeObserver) {
      // the table is often drawn while «Порівняння» is hidden; measure again once it has a size
      w._ro = new ResizeObserver(function () {
        cmpMore();
      });
      w._ro.observe(w);
    }
    if (!w.clientWidth) return;
    var cols = w.querySelectorAll("thead th:not(:first-child)"),
      right = w.getBoundingClientRect().right,
      hid = 0;
    for (var i = 0; i < cols.length; i++) if (cols[i].getBoundingClientRect().left + 24 > right) hid++;
    var more = w.scrollLeft + w.clientWidth < w.scrollWidth - 4;
    w.classList.toggle("more", more);
    p.hidden = !hid;
    p.textContent = hid ? "Гортайте таблицю вбік: ще " + hid + " авто →" : "";
    if (!w._more) {
      w._more = 1;
      w.addEventListener(
        "scroll",
        function () {
          cmpMore();
        },
        { passive: true }
      );
    }
  }

  // ---- ranking ----
  var rankLimit = 30;
  // the comparison follows the catalog's sort
  function sortCars(cars, results) {
    return cars.slice().sort((state.filter.bsort !== "pop" && BSORTS[state.filter.bsort]) || BSORTS.total);
  }

  function renderRanking(results) {
    var sel = selectedCars();
    var minT = Math.min.apply(
      null,
      sel
        .map(function (c) {
          return results[c.id].total;
        })
        .concat([Infinity])
    );
    var yrs = yearsUa(state.shared.years);
    if (!sel.length) {
      $("rank").innerHTML = '<div class="empty">Відкрийте модель у каталозі й додайте версії до порівняння.</div>';
      $("segLegend").innerHTML = "";
      $("rankMore").innerHTML = "";
      return;
    }
    var sorted = sortCars(sel, results),
      shown = sorted.slice(0, rankLimit);
    var maxT = Math.max.apply(
      null,
      sel
        .map(function (c) {
          return Math.max(results[c.id].total, 0);
        })
        .concat([1])
    );
    $("rank").innerHTML = shown
      .map(function (c) {
        var x = results[c.id];
        var pos =
          SEGS.reduce(function (a, sg) {
            return a + Math.max(x[sg.k], 0);
          }, 0) || 1;
        var bar = SEGS.map(function (sg) {
          return (
            '<i style="width:' +
            ((Math.max(x[sg.k], 0) / pos) * 100).toFixed(2) +
            "%;background:" +
            sg.c +
            '" data-tip="' +
            esc(label(c) + "\n" + sg.name + ": " + pm(x[sg.k]) + " " + perW()) +
            '"></i>'
          );
        }).join("");
        var dlt = x.total - minT;
        var diff = dlt < 0.5 ? "Найдешевше" : "+" + esc(pm(dlt)) + perU() + " до найдешевшого";
        var perf = perfText(c);
        return (
          '<button type="button" class="rrow' +
          (c.id === state.editing ? " editing" : "") +
          '" data-edit="' +
          esc(c.id) +
          '">' +
          '<span class="nm">' +
          iconFor(c) +
          esc(c.name) +
          '<span class="yr">' +
          esc(c.year || "") +
          '</span><span class="tag">' +
          esc(classLabel(c)) +
          '</span><span class="tag">' +
          fuelHtml(c.fuel, fuelLabel(c)) +
          "</span>" +
          (perf ? '<span class="tag perf">' + esc(perf) + "</span>" : "") +
          tagChips(c) +
          "</span>" +
          '<span class="amt">' +
          esc(pm(x.total)) +
          (x.perKm !== null ? "<small>" + esc(money(x.perKm, 2)) + "/км</small>" : "") +
          "</span>" +
          rmBtn(c, "span") +
          '<span class="rbar" style="width:' +
          ((Math.max(x.total, 0) / maxT) * 100).toFixed(2) +
          '%">' +
          bar +
          "</span>" +
          '<span class="diff"><span class="pr">' +
          esc(priceOf(c)) +
          " покупка" +
          "</span><span>" +
          diff +
          "</span></span></button>"
        );
      })
      .join("");
    $("rankMore").innerHTML =
      sorted.length > shown.length
        ? "Показано " +
          shown.length +
          " з " +
          sorted.length +
          '. <button type="button" id="moreBtn">Показати ще ' +
          Math.min(30, sorted.length - shown.length) +
          "</button>"
        : rankLimit > 30 && sorted.length > 30
          ? '<button type="button" id="lessBtn">Показати менше</button>'
          : "";
    $("segLegend").innerHTML = SEGS.map(function (sg) {
      return (
        '<li><span class="chip" style="background:' +
        sg.c +
        '"></span><span>' +
        esc(sg.name) +
        hq(sg.h) +
        "</span></li>"
      );
    }).join("");
  }

  // ---- verdict: the comparison in one plain sentence, and a picture of it to send ----
  // names short enough for a sentence, but never two cars with the same name: then the year, then the engine or fuel
  function shortNames(cars) {
    var keyF = [
      function (c) {
        return modelInfo(c).model;
      },
      function (c) {
        return modelInfo(c).model + " " + (c.year || "");
      },
      function (c) {
        return c.name;
      },
      function (c) {
        return label(c);
      }
    ];
    var out = {};
    cars.forEach(function (c) {
      for (var i = 0; i < keyF.length; i++) {
        var nm = keyF[i](c),
          same = cars.filter(function (o) {
            return keyF[i](o) === nm;
          }).length;
        if (same === 1 || i === keyF.length - 1) {
          out[c.id] = nm;
          break;
        }
      }
    });
    return out;
  }
  // each cost as the image legend names it, and as a sentence says it («економить на …»)
  var SEG_WHY = {
    energy: ["пальне", "на пальному чи зарядці"],
    svc: ["ТО й ремонти", "на ТО, ремонтах і шинах"],
    fees: ["страховка й податок", "на страховці, податку й паркуванні"],
    depYr: ["знецінення", "на знеціненні"],
    opp: ["дохід від грошей", "на недоотриманому доході від грошей"],
    extra: ["купівля й продаж", "на разових витратах при купівлі й продажу"]
  };
  // returns { head, why, more } in plain words, or null when there is nothing to compare
  function verdictOf(sel, results) {
    var cars = sel
      .filter(function (c) {
        return results[c.id] && isFinite(results[c.id].total);
      })
      .sort(function (a, b) {
        return results[a.id].total - results[b.id].total;
      });
    if (cars.length < 2) return null;
    var nm = shortNames(cars),
      a = cars[0],
      b = cars[1],
      z = cars[cars.length - 1],
      ra = results[a.id],
      rb = results[b.id],
      d = rb.total - ra.total,
      N = state.shared.years > 0 ? state.shared.years : 1,
      out = { cheap: a.id };
    // under 3% (or under $50 a year) the difference is smaller than what the estimate can tell apart
    if (d < Math.max(50, rb.total * 0.03)) {
      out.head = nm[a.id] + " і " + nm[b.id] + " обійдуться майже однаково: різниця лише " + pm(d) + " " + perW() + ".";
      out.tie = true;
    } else {
      out.head = nm[a.id] + " обійдеться на " + pm(d) + " " + perW() + " дешевше, ніж " + nm[b.id] + ".";
      if (N > 1) out.head += " За " + yearsUa(N) + " володіння це " + money(d * N) + ".";
      // the one cost that makes most of the difference, and the biggest one that pulls the other way
      var by = SEGS.map(function (sg) {
        return { k: sg.k, v: (rb[sg.k] || 0) - (ra[sg.k] || 0) };
      });
      var plus = by.slice().sort(function (x, y) {
          return y.v - x.v;
        })[0],
        minus = by.slice().sort(function (x, y) {
          return x.v - y.v;
        })[0];
      var why = [];
      if (plus.v > 0) why.push("Найбільше економить " + SEG_WHY[plus.k][1] + ": " + pm(plus.v) + " " + perW());
      if (minus.v < -Math.max(30, d * 0.2)) why.push("хоча " + SEG_WHY[minus.k][1] + " втрачає " + pm(-minus.v));
      // the cheaper car to own is often the dearer one to buy: say so, it is the point of the whole site
      var dv = a.value - b.value;
      if (dv > Math.max(500, b.value * 0.05))
        why.push((why.length ? "і " : "Хоча ") + "купити його на " + shortMoney(dv) + " дорожче");
      if (why.length) out.why = why.join(", ") + ".";
    }
    if (cars.length > 2) {
      var dz = results[z.id].total - ra.total;
      out.more = "Найдорожче з " + cars.length + " — " + nm[z.id] + ": +" + pm(dz) + " " + perW() + ".";
    }
    return out;
  }
  // above the ranking only the picture link: the sentence «X обійдеться на … дешевше» stays in the shared picture and message, not on the page
  function renderVerdict(results) {
    var el = $("cmpVerdict");
    if (!el) return;
    var v = verdictOf(selectedCars(), results);
    // a computer has no share menu, so it gets a link to download the picture;
    // on a phone «Поділитися» already sends it, so there is no link (the 4:5 picture also fits stories)
    var coarse = matchMedia("(pointer:coarse)").matches;
    el.hidden = !v || coarse;
    if (!v || coarse) return (el.innerHTML = "");
    el.className = "cmpimg";
    el.innerHTML =
      '<span class="vimg"><button type="button" class="linkb" data-cmpimg="post">Завантажити картинку порівняння</button></span>';
  }

  // a picture of the comparison: the verdict, then a bar per car.
  // 1080×1350 (4:5), shown whole in messengers and in Facebook and Instagram feeds, and it fits a story too
  function cssVar(n, fb) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return v || fb;
  }
  function cmpCanvas(sel, results) {
    var W = 1080,
      H = 1350,
      P = 72,
      T = P, // top of the content
      B = H - P, // bottom of the content
      cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var g = cv.getContext("2d");
    if (!g) return null;
    var F = '"Archivo", "Helvetica Neue", Arial, sans-serif',
      bg = cssVar("--brand-bg", "#14191e"),
      ink = cssVar("--brand-ink", "#f4f1e6"),
      muted = cssVar("--muted", "#a2abb3"),
      acc = cssVar("--accent", "#e9b93a"),
      track = cssVar("--track", "#2e3236"),
      good = cssVar("--good", "#6db38a");
    var segC = SEGS.map(function (sg) {
      return cssVar(sg.c.replace(/^var\((.*)\)$/, "$1"), "#888");
    });
    function font(w, s) {
      g.font = w + " " + s + "px " + F;
    }
    // wraps text into lines that fit `mw`; returns the y after the last line
    function para(t, x, y, mw, lh, maxL) {
      var words = t.split(" "),
        line = "",
        n = 0;
      for (var i = 0; i < words.length; i++) {
        var test = line ? line + " " + words[i] : words[i];
        if (g.measureText(test).width > mw && line) {
          if (maxL && n === maxL - 1) {
            while (g.measureText(line + "…").width > mw) line = line.slice(0, -1);
            g.fillText(line + "…", x, y);
            return y + lh;
          }
          g.fillText(line, x, y);
          y += lh;
          n++;
          line = words[i];
        } else line = test;
      }
      if (line) g.fillText(line, x, y);
      return y + lh;
    }
    function fit(t, mw) {
      if (g.measureText(t).width <= mw) return t;
      while (t.length > 1 && g.measureText(t + "…").width > mw) t = t.slice(0, -1);
      return t + "…";
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // brand line: «Тачко» white and «Метр» gold, as on the picture of one car
    font("800", 44);
    g.fillStyle = ink;
    g.textBaseline = "alphabetic";
    g.fillText("Тачко", P, T + 38);
    g.fillStyle = acc;
    g.fillText("Метр", P + g.measureText("Тачко").width, T + 38);
    font("500", 28);
    g.fillStyle = muted;
    g.textAlign = "right";
    g.fillText("скільки авто коштує насправді", W - P, T + 36);
    g.textAlign = "left";
    var cars = sel
        .filter(function (c) {
          return results[c.id] && isFinite(results[c.id].total);
        })
        .sort(function (a, b) {
          return results[a.id].total - results[b.id].total;
        }),
      v = verdictOf(cars, results),
      nm = shortNames(cars),
      y = T + 130;
    font("800", 52);
    g.fillStyle = ink;
    y = para(v ? v.head.split(". ")[0].replace(/\.$/, "") + "." : "Вартість " + perW(), P, y, W - 2 * P, 64, 3);
    var sub = v ? (v.head.split(". ").slice(1).join(". ") + " " + (v.why || "")).trim() : "";
    if (sub) {
      font("400", 30);
      g.fillStyle = muted;
      y = para(sub, P, y + 4, W - 2 * P, 40, 3);
    }
    y += 28;
    // the rows: name, total, a stacked bar of what the money goes on, the purchase price
    var shown = cars.slice(0, 4),
      maxT = Math.max.apply(
        null,
        shown
          .map(function (c) {
            return Math.max(results[c.id].total, 0);
          })
          .concat([1])
      ),
      footTop = B - 150,
      // fewer cars, bigger rows: two or three cars fill the picture instead of leaving a gap
      K = shown.length <= 2 ? 1.3 : shown.length === 3 ? 1.15 : 1,
      NAME_LH = Math.round(44 * K);
    // the generation in brackets is left out: the year already tells it, and the name then fits more often
    function imgName(c) {
      return label(c).replace(/\s*\([^()]*поколін[^()]*\)/, "");
    }
    var rowsAt = shown.map(function (c) {
        font("800", Math.round(38 * K));
        var aw = g.measureText(pm(results[c.id].total) + perU()).width;
        font("700", Math.round(34 * K));
        var ls = wrapLines(g, imgName(c), W - 2 * P - aw - 30);
        if (ls.length > 2) ls = [ls[0], fit(ls.slice(1).join(" "), W - 2 * P - aw - 30)];
        return ls;
      }),
      extra = rowsAt.reduce(function (a, ls) {
        return a + (ls.length - 1) * NAME_LH;
      }, 0),
      more = cars.length > shown.length ? 50 : 0,
      rowH = Math.min(
        Math.round((shown.length < 4 ? 190 : 150) * K),
        Math.floor((footTop - y - more - extra) / Math.max(shown.length, 1))
      ),
      ROW_INK = Math.round(130 * K), // a row's visible height: name, bar and the line under it
      block = rowH * Math.max(shown.length - 1, 0) + ROW_INK + extra;
    // what is left above the legend is split evenly above and below the rows
    y += Math.max(0, Math.floor((footTop - 20 - more - y - block) / 2));
    var top = y;
    shown.forEach(function (c, i) {
      var x = results[c.id],
        best = i === 0 && !(v && v.tie),
        ls = rowsAt[i];
      var amt = pm(x.total) + perU();
      font("700", Math.round(34 * K));
      g.fillStyle = ink;
      ls.forEach(function (l, k) {
        g.fillText(l, P, top + Math.round(38 * K) + k * NAME_LH);
      });
      font("800", Math.round(38 * K));
      g.fillStyle = best ? good : ink;
      g.textAlign = "right";
      g.fillText(amt, W - P, top + Math.round(40 * K));
      g.textAlign = "left";
      var bw = W - 2 * P,
        bh = Math.round(26 * K),
        by = top + Math.round(62 * K) + (ls.length - 1) * NAME_LH,
        full = (Math.max(x.total, 0) / maxT) * bw,
        pos =
          SEGS.reduce(function (a, sg) {
            return a + Math.max(x[sg.k], 0);
          }, 0) || 1,
        bx = P;
      g.fillStyle = track;
      g.fillRect(P, by, bw, bh);
      SEGS.forEach(function (sg, j) {
        var w = (Math.max(x[sg.k], 0) / pos) * full;
        g.fillStyle = segC[j];
        g.fillRect(bx, by, w, bh);
        bx += w;
      });
      font("400", Math.round(26 * Math.min(K, 1.15)));
      g.fillStyle = muted;
      var dlt = x.total - results[shown[0].id].total;
      g.fillText(
        priceOf(c) + " покупка" + (i > 0 && dlt >= 0.5 ? "   ·   +" + pm(dlt) + perU() + " до найдешевшого" : ""),
        P,
        by + bh + Math.round(36 * K)
      );
      top += rowH + (ls.length - 1) * NAME_LH;
    });
    if (cars.length > shown.length) {
      font("400", 26);
      g.fillStyle = muted;
      g.fillText("і ще " + (cars.length - shown.length) + " авто за посиланням", P, top + 24);
    }
    // legend, the assumptions the numbers depend on, and where to check them
    var ly = footTop + 10,
      lx = P;
    font("400", 22);
    SEGS.forEach(function (sg, j) {
      var t = SEG_WHY[sg.k][0],
        w = g.measureText(t).width + 40;
      if (lx + w > W - P) {
        lx = P;
        ly += 34;
      }
      g.fillStyle = segC[j];
      g.fillRect(lx, ly - 16, 18, 18);
      g.fillStyle = muted;
      g.fillText(t, lx + 26, ly);
      lx += w + 14;
    });
    g.fillStyle = track;
    g.fillRect(P, B - 70, W - 2 * P, 2);
    font("400", 26);
    g.fillStyle = muted;
    g.fillText(
      fmt(state.shared.km / 1000) +
        " тис. км на рік · володіння " +
        yearsUa(state.shared.years > 0 ? state.shared.years : 1),
      P,
      B - 22
    );
    font("700", 28);
    g.fillStyle = acc;
    g.textAlign = "right";
    g.fillText("tachkometr.com.ua", W - P, B - 22);
    g.textAlign = "left";
    return cv;
  }
  // canvas → File without waiting: navigator.share needs the tap's user activation, which an async toBlob can outlive on iOS
  function canvasFile(cv, name) {
    try {
      var u = cv.toDataURL("image/png"),
        bin = atob(u.split(",")[1]),
        arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new File([arr], name, { type: "image/png" });
    } catch (e) {
      return null;
    }
  }
  // under the picture the message says the verdict, not the list of names the picture already shows
  function imgText(fallback) {
    var v = verdictOf(selectedCars(), lastResults || {});
    return v ? v.head.split(". ")[0].replace(/\.$/, "") + ". Порахуйте свої авто в ТачкоМетрі:" : fallback;
  }
  var CMP_IMAGE_NAME = "tachkometr-porivnyannya.png";
  function cmpImageFile() {
    var cv = cmpCanvas(selectedCars(), lastResults || {});
    return cv ? canvasFile(cv, CMP_IMAGE_NAME) : null;
  }
  function cmpUrl(cars) {
    return shareLink(
      "share",
      "compare=" +
        cars
          .map(function (c) {
            return encodeURIComponent(c.id);
          })
          .join(",")
    );
  }
  // Facebook and Instagram drop the text that comes with a picture, so the link also goes to the clipboard, ready to paste
  function copyQuiet(t) {
    copyText(
      t,
      function () {},
      function () {}
    );
  }
  // the one way the site copies: the clipboard when the browser allows it, otherwise `fail` (a prompt with the text, or a selection)
  function copyText(t, ok, fail) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText)
        return void navigator.clipboard.writeText(t).then(ok, fail);
    } catch (e) {}
    fail();
  }
  // the picture buttons under the verdict: the phone's share menu when it takes files, otherwise a download
  // the picture link under the comparison, on a computer only: downloads the picture and copies the link
  function shareCmpImage(btn) {
    var cars = selectedCars();
    if (cars.length < 2) return;
    var url = cmpUrl(cars);
    copyQuiet(url);
    gcEvent("share/compare-image-post", String(cars.length));
    var cv = cmpCanvas(cars, lastResults || {});
    if (!cv) return;
    var l = document.createElement("a");
    l.download = CMP_IMAGE_NAME;
    l.href = cv.toDataURL("image/png");
    document.body.appendChild(l);
    l.click();
    l.remove();
    confirmPress(btn, null, "Збережено, посилання скопійовано");
  }

  // ---- charts ----
  // a round grid step (1, 2, 2.5 or 5 × 10ⁿ, 4 to 8 of them) that wastes the least height around the values lo..hi
  function niceGrid(lo, hi) {
    var best = null,
      range = hi - lo || Math.abs(hi) || 1,
      p0 = Math.pow(10, Math.floor(Math.log10(range / 7)));
    [p0, p0 * 10].forEach(function (p) {
      [1, 2, 2.5, 5].forEach(function (k) {
        var step = k * p,
          from = Math.floor(lo / step),
          n = Math.max(1, Math.ceil(hi / step) - from);
        if (n < 4 || n > 8) return;
        if (!best || n * step < best.n * best.step) best = { step: step, from: from * step, n: n };
      });
    });
    return best || { step: range, from: lo, n: 1 };
  }
  function chartWidth(el) {
    var w = el.getBoundingClientRect().width || el.parentNode.getBoundingClientRect().width;
    return Math.max(300, Math.round(w));
  }
  function tooMany(svg, legendId, n, W, H) {
    if (n <= 400) return false;
    svg.innerHTML =
      '<text x="' + W / 2 + '" y="' + H / 2 + '" text-anchor="middle">' + n + " авто — забагато для графіка.</text>";
    $(legendId).innerHTML = "";
    return true;
  }

  function renderCumulative(results) {
    var svg = $("cumChart"),
      sel = selectedCars();
    // the chart and the payback cover the years you plan to own the car, not a fixed ten
    var NY = state.shared.years > 0 ? state.shared.years : 1;
    $("cumYrs").textContent = yearsUa(NY);
    var W = chartWidth(svg),
      wide = W >= 600,
      H = wide ? 360 : 320;
    var m = { l: 66, r: wide ? 150 : 16, t: 16, b: 36 };
    var iw = W - m.l - m.r,
      ih = H - m.t - m.b;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    if (!sel.length) {
      svg.innerHTML =
        '<text x="' +
        W / 2 +
        '" y="' +
        H / 2 +
        '" text-anchor="middle">Додайте авто до порівняння, щоб побачити, скільки грошей вони заберуть.</text>';
      $("cumLegend").innerHTML = "";
      $("payback").innerHTML = "";
      $("cumSum").innerHTML = "";
      return;
    }
    if (tooMany(svg, "cumLegend", sel.length, W, H)) return;
    var cashOf = function (c) {
        return results[c.id].cash;
      },
      netOf = function (c) {
        var x = results[c.id];
        return x.cash[x.cash.length - 1] - x.back;
      };
    var TS = results[sel[0].id].cashT,
      L = TS.length - 1,
      HZ = TS[L];
    // payback: a car that takes more money at the start but less each year catches up with the cheaper one; where the lines cross
    var pays = [];
    sel.forEach(function (a) {
      sel.forEach(function (b) {
        var ca = cashOf(a),
          cb = cashOf(b);
        if (a === b || !(ca[0] > cb[0])) return;
        for (var t = 1; t <= L; t++) {
          var d0 = ca[t - 1] - cb[t - 1],
            d1 = ca[t] - cb[t];
          if (d1 <= 0) {
            pays.push({
              a: a,
              b: b,
              dp: ca[0] - cb[0],
              yrs: TS[t - 1] + ((TS[t] - TS[t - 1]) * d0) / (d0 - d1),
              net: netOf(b) - netOf(a)
            });
            break;
          }
        }
      });
    });
    pays.sort(function (x, y) {
      return x.yrs - y.yrs;
    });
    var nm = function (c) {
      return "<b>" + esc(c.name) + " " + esc(String(c.year || "")) + "</b>";
    };
    var yrsTxt = function (y) {
      return y < 1 ? "менш ніж за рік" : "за " + yearsUa(Math.round(y * 2) / 2);
    };
    $("payback").innerHTML =
      sel.length < 2
        ? "<li>Додайте до порівняння щонайменше два авто, щоб побачити, чи окупається дорожче.</li>"
        : pays.length
          ? pays
              .slice(0, 5)
              .map(function (p) {
                return (
                  "<li>" +
                  nm(p.a) +
                  " дорожче за " +
                  nm(p.b) +
                  " на " +
                  esc(money(p.dp)) +
                  " на старті, але дешевше в експлуатації й окупається <b>" +
                  yrsTxt(p.yrs) +
                  "</b>. " +
                  "Після продажу через " +
                  esc(yearsUa(HZ)) +
                  " " +
                  (p.net >= 0
                    ? "обійдеться на " + esc(money(p.net)) + " дешевше."
                    : "все одно обійдеться на " + esc(money(-p.net)) + " дорожче, бо більше знеціниться.") +
                  "</li>"
                );
              })
              .join("") +
            (pays.length > 5
              ? '<li class="more">І ще ' +
                (pays.length - 5) +
                " " +
                plural(pays.length - 5, "пара", "пари", "пар") +
                " на графіку.</li>"
              : "")
          : "<li>Жодне дорожче авто не окупається за " +
            esc(yearsUa(HZ)) +
            ", поки ви ним володієте: дешевші на старті залишаються дешевшими.</li>";
    // the axis spans only the money the lines cover, not from zero, so the lines fill the height of the chart
    var vals = [];
    sel.forEach(function (c) {
      vals = vals.concat(cashOf(c), [netOf(c)]);
    });
    var grid = niceGrid(rate() * Math.min.apply(null, vals), rate() * Math.max.apply(null, vals)),
      step = grid.step,
      nTicks = grid.n,
      minY = grid.from / rate(),
      maxY = (grid.from + nTicks * step) / rate();
    // room on the left for the longest axis label: «1,25 млн грн» is twice as long as «$25k»
    var axisLabels = [];
    for (var j = 0; j <= nTicks; j++) axisLabels.push(shortMoney(minY + ((maxY - minY) * j) / nTicks, step));
    var longest = Math.max.apply(
      null,
      axisLabels.map(function (s) {
        return s.length;
      })
    );
    m.l = Math.max(m.l, Math.ceil(longest * 6.5) + 12);
    iw = W - m.l - m.r;
    var X = function (t) {
        return m.l + (t / (HZ + 0.35)) * iw;
      },
      Y = function (v) {
        return m.t + ih - ((v - minY) / (maxY - minY)) * ih;
      };
    var out = ['<g class="grid">'];
    for (var i = 0; i <= nTicks; i++) {
      var v = minY + ((maxY - minY) * i) / nTicks,
        y = Y(v);
      out.push(
        '<line x1="' +
          m.l +
          '" x2="' +
          (m.l + iw) +
          '" y1="' +
          y +
          '" y2="' +
          y +
          '"/><text x="' +
          (m.l - 8) +
          '" y="' +
          (y + 4) +
          '" text-anchor="end">' +
          esc(axisLabels[i]) +
          "</text>"
      );
    }
    out.push('</g><g class="axis"><path d="M' + m.l + " " + Y(minY > 0 ? minY : 0) + "H" + (m.l + iw) + '"/>');
    // on a narrow chart the last year's label would collide with «продаж», which marks the same moment
    for (var t = 0; t <= L; t++) {
      var tt = TS[t];
      if (!wide && t === L && t > 0 && X(HZ + 0.35) - X(tt) < 60) continue;
      out.push(
        '<text x="' +
          X(tt) +
          '" y="' +
          (m.t + ih + 18) +
          '" text-anchor="middle">' +
          (t === 0 ? "покупка" : Number.isInteger(tt) ? tt + "-й рік" : yearsUa(tt)) +
          "</text>"
      );
    }
    out.push(
      '<text x="' +
        X(HZ + 0.35) +
        '" y="' +
        (m.t + ih + 18) +
        '" text-anchor="' +
        (wide ? "middle" : "end") +
        '">продаж</text></g>'
    );
    var ends = sel
      .map(function (c) {
        return { c: c, y: Y(netOf(c)) };
      })
      .sort(function (a, b) {
        return a.y - b.y;
      });
    for (var k = 1; k < ends.length; k++) {
      if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
    }
    var endY = {};
    ends.forEach(function (e) {
      endY[e.c.id] = e.y;
    });
    var xs = X(HZ + 0.35);
    sel.forEach(function (c, i) {
      var cash = cashOf(c),
        col = colorFor(i),
        net = netOf(c);
      var d = cash
        .map(function (v, t) {
          return (t ? "L" : "M") + X(TS[t]).toFixed(1) + " " + Y(v).toFixed(1);
        })
        .join("");
      out.push(
        '<path class="ln" d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>'
      );
      // the sale: the money you get back
      out.push(
        '<path d="M' +
          X(HZ).toFixed(1) +
          " " +
          Y(cash[L]).toFixed(1) +
          "L" +
          xs.toFixed(1) +
          " " +
          Y(net).toFixed(1) +
          '" fill="none" stroke="' +
          col +
          '" stroke-width="2" stroke-dasharray="4 3"/>'
      );
      out.push(
        '<circle cx="' +
          xs.toFixed(1) +
          '" cy="' +
          Y(net).toFixed(1) +
          '" r="4" fill="' +
          col +
          '" stroke="var(--surface)" stroke-width="2"/>'
      );
      if (wide && sel.length <= 14)
        out.push(
          '<text class="lbl" x="' +
            (xs + 8) +
            '" y="' +
            (endY[c.id] + 4) +
            '" style="fill:var(--ink)">' +
            esc(truncate(c.name, 18)) +
            "</text>"
        );
    });
    out.push('<g class="hov"></g>');
    svg.innerHTML = out.join("");
    var xsC = TS.map(X).concat([xs]); // the last hover stop is the sale point
    svg._hover = {
      type: "lines",
      top: m.t,
      bottom: m.t + ih,
      xs: xsC,
      xlabel: function (j) {
        return j === 0
          ? "Покупка: ціна й разові витрати"
          : j > L
            ? "Після продажу: скільки авто коштувало насправді"
            : j === L
              ? "Перед продажем, через " + yearsUa(TS[j])
              : "Після " + TS[j] + "-го року";
      },
      series: sel.map(function (c, i) {
        var v = cashOf(c).concat([netOf(c)]);
        return { c: c, col: colorFor(i), vals: v, ys: v.map(Y) };
      }),
      fmt: function (v) {
        return money(v);
      }
    };
    $("cumLegend").innerHTML = sel
      .map(function (c, i) {
        return (
          '<li><span class="chip round" style="background:' +
          colorFor(i) +
          '"></span>' +
          esc(label(c)) +
          ' <span style="font-variant-numeric:tabular-nums">' +
          esc(shortMoney(netOf(c))) +
          " після продажу</span></li>"
        );
      })
      .join("");
    // the short version, seen with the section folded: one line per car, the cheapest first
    $("cumSum").innerHTML = sel
      .map(function (c, i) {
        return { c: c, i: i, v: netOf(c) };
      })
      .sort(function (a, b) {
        return a.v - b.v;
      })
      .map(function (r) {
        return (
          '<li><span class="chip round" style="background:' +
          colorFor(r.i) +
          '"></span><span class="csn">' +
          esc(label(r.c)) +
          "</span><b>" +
          esc(money(r.v)) +
          "</b></li>"
        );
      })
      .join("");
    $("cumSumYrs").textContent = "За " + yearsUa(NY) + " володіння, з урахуванням продажу";
  }

  // ---- render all ----

  // ---- performance profile (radar) ----
  var radarPick = null; // ids shown in the big chart; null = default
  var RADAR_AXES = [
    {
      k: "hp",
      name: "Потужність",
      val: function (c) {
        return c.hp > 0 ? c.hp : null;
      },
      hi: true,
      fmt: function (v) {
        return v + " к.с.";
      }
    },
    {
      k: "acc",
      name: "Розгін",
      val: function (c) {
        return c.acc > 0 ? c.acc : null;
      },
      hi: false,
      fmt: function (v) {
        return plain(v) + " с до 100 км/год";
      }
    },
    {
      k: "eco",
      name: "Економність",
      // per 100 km, not per year: at 0 km a year every car would score the same
      val: function (c, r) {
        return r[c.id].energyPerKm * 100;
      },
      hi: false,
      fmt: function (v) {
        return money(v, cur() === "UAH" ? 0 : 2) + " на пальне/зарядку на 100 км";
      }
    },
    {
      k: "own",
      name: "Дешеве утримання",
      val: function (c, r) {
        return r[c.id].total;
      },
      hi: false,
      fmt: function (v) {
        return pm(v) + " " + perW() + " загалом";
      }
    },
    {
      k: "clr",
      name: "Кліренс",
      val: function (c) {
        return c.clear > 0 ? c.clear : null;
      },
      hi: true,
      fmt: function (v) {
        return v + " мм";
      }
    },
    {
      k: "seat",
      name: "Місць",
      val: function (c) {
        return c.seats > 0 ? c.seats : null;
      },
      hi: true,
      fmt: function (v) {
        return v + " місць";
      }
    },
    {
      k: "len",
      name: "Розмір",
      val: function (c) {
        return c.len > 0 ? c.len : null;
      },
      hi: true,
      fmt: function (v) {
        return plain(v) + " м завдовжки";
      }
    }
  ];
  function radarScores(results) {
    // percentile of each car on each axis, against every car in the table that has the value
    var out = {};
    RADAR_AXES.forEach(function (ax) {
      var vals = [];
      state.cars.forEach(function (c) {
        var v = ax.val(c, results);
        if (v !== null && isFinite(v)) vals.push(v);
      });
      vals.sort(function (a, b) {
        return a - b;
      });
      var n = vals.length;
      function rankLE(v) {
        var lo = 0,
          hi = n;
        while (lo < hi) {
          var m = (lo + hi) >> 1;
          if (vals[m] <= v) lo = m + 1;
          else hi = m;
        }
        return lo;
      }
      function rankLT(v) {
        var lo = 0,
          hi = n;
        while (lo < hi) {
          var m = (lo + hi) >> 1;
          if (vals[m] < v) lo = m + 1;
          else hi = m;
        }
        return lo;
      }
      state.cars.forEach(function (c) {
        var v = ax.val(c, results),
          sc = null;
        if (v !== null && isFinite(v) && n > 1) {
          var lt = rankLT(v),
            le = rankLE(v);
          var mid = (lt + le - 1) / 2;
          sc = ax.hi ? mid / (n - 1) : 1 - mid / (n - 1);
        }
        (out[c.id] = out[c.id] || {})[ax.k] = { v: v, s: sc };
      });
    });
    return out;
  }
  function radarShape(sc, cx, cy, R) {
    var N = RADAR_AXES.length;
    return RADAR_AXES.map(function (ax, i) {
      var a = -Math.PI / 2 + (i * 2 * Math.PI) / N,
        s = sc[ax.k].s,
        r = R * (0.06 + 0.94 * (s === null ? 0 : s));
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), ax: ax, d: sc[ax.k], a: a };
    });
  }
  function radarGridSvg(cx, cy, R, labels) {
    var N = RADAR_AXES.length,
      out = [];
    [0.25, 0.5, 0.75, 1].forEach(function (f) {
      var pts = RADAR_AXES.map(function (ax, i) {
        var a = -Math.PI / 2 + (i * 2 * Math.PI) / N,
          r = R * (0.06 + 0.94 * f);
        return (cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1);
      }).join(" ");
      out.push(
        '<polygon points="' +
          pts +
          '" fill="none" class="radar-axis"' +
          (f === 0.5 ? ' stroke-dasharray="3 3"' : "") +
          "/>"
      );
    });
    RADAR_AXES.forEach(function (ax, i) {
      var a = -Math.PI / 2 + (i * 2 * Math.PI) / N;
      out.push(
        '<line class="radar-axis" x1="' +
          cx +
          '" y1="' +
          cy +
          '" x2="' +
          (cx + R * Math.cos(a)).toFixed(1) +
          '" y2="' +
          (cy + R * Math.sin(a)).toFixed(1) +
          '"/>'
      );
      if (labels) {
        var lx = cx + (R + 14) * Math.cos(a),
          ly = cy + (R + 14) * Math.sin(a),
          c = Math.cos(a);
        var anchor = Math.abs(c) < 0.2 ? "middle" : c > 0 ? "start" : "end";
        out.push(
          '<text class="radar-lbl" x="' +
            lx.toFixed(1) +
            '" y="' +
            (ly + 4).toFixed(1) +
            '" text-anchor="' +
            anchor +
            '">' +
            ax.name +
            "</text>"
        );
      }
    });
    return out.join("");
  }
  // the comparison sections (profile, money over the years, details) fold under their heading; the choice is kept in this browser
  var FOLD_KEY = KEY + "-fold",
    FOLD_DEFAULT = { radar: 1, cum: 1, star: 1 }; // all start folded, so the ranking is the first thing seen; what one opens stays open
  function foldState() {
    try {
      return JSON.parse(localStorage.getItem(FOLD_KEY)) || FOLD_DEFAULT;
    } catch (e) {
      return FOLD_DEFAULT;
    }
  }
  function applyFold(b, shut) {
    b.closest(".fold").classList.toggle("shut", shut);
    b.setAttribute("aria-expanded", String(!shut));
  }
  document.querySelectorAll(".ftog").forEach(function (b) {
    applyFold(b, !!foldState()[b.dataset.fold]);
  });
  // the whole heading row toggles (not only the words), and an opened section has «Згорнути» at its end too:
  // a chart on a phone is taller than the screen, and its heading is out of sight by the time one has read it
  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target : e.target.parentNode;
    if (!t || !t.closest || t.closest(".hq")) return;
    var b = t.closest(".ftog"),
      end = t.closest("[data-fold-close]");
    if (!b) {
      var h = t.closest(".fold > h2");
      if (h) b = h.querySelector(".ftog");
      else if (end) b = end.closest(".fold").querySelector(".ftog");
    }
    if (!b) return;
    var pn = b.closest(".fold"),
      k = b.dataset.fold,
      st = Object.assign({}, foldState()),
      shut = !pn.classList.contains("shut");
    applyFold(b, shut);
    if (shut) st[k] = 1;
    else delete st[k];
    try {
      localStorage.setItem(FOLD_KEY, JSON.stringify(st));
    } catch (e2) {}
    // charts measure their width, so a section opened for the first time is drawn now
    if (!shut) {
      if (k === "radar") renderRadar(lastResults);
      else if (k === "cum") renderCumulative(lastResults);
    }
    // folded from its end: the heading may now be above the screen or under the sticky top bar, so bring it back into view
    if (shut && pn.getBoundingClientRect().top < (parseFloat(getComputedStyle(pn).scrollMarginTop) || 0))
      pn.scrollIntoView({ block: "start", behavior: glide() });
    if (end) b.focus({ preventScroll: true }); // a plain focus() would scroll on its own and cut the glide short
  });
  function renderRadar(results) {
    var sel = sortCars(selectedCars(), results),
      all = selectedCars(),
      colorIdx = {};
    all.forEach(function (c, i) {
      colorIdx[c.id] = i;
    });
    if (!sel.length) {
      $("radarBig").innerHTML = "";
      $("radarBig").setAttribute("viewBox", "0 0 10 1");
      $("radarLegend").innerHTML = "";
      $("radarGrid").innerHTML = '<div class="empty">Додайте авто до порівняння, щоб побачити їхні профілі.</div>';
      return;
    }
    var scores = radarScores(results);
    var pick = (radarPick || []).filter(function (id) {
      var c = carById(id);
      return c && c.star;
    });
    if (!radarPick || (!pick.length && radarPick.length))
      pick = sel.slice(0, 3).map(function (c) {
        return c.id;
      });
    // big chart
    // on a phone the 520-wide chart shrinks to about half, so the rays get shorter and the labels bigger to stay readable
    var narrow = ($("radarBig").getBoundingClientRect().width || 520) < 420;
    $("radarBig").classList.toggle("narrow", narrow);
    var W = 520,
      H = 400,
      cx = W / 2,
      cy = H / 2 + 4,
      R = narrow ? 112 : 145,
      out = [radarGridSvg(cx, cy, R, true)];
    out.push(
      '<text class="radar-lbl" x="' +
        (cx + 4) +
        '" y="' +
        (cy - R * (0.06 + 0.94 * 0.5) - 3).toFixed(1) +
        '" style="font-size:' +
        (narrow ? 22 : 12) +
        'px">50%</text>'
    );
    pick.forEach(function (id) {
      var c = carById(id),
        col = colorFor(colorIdx[id]),
        pts = radarShape(scores[id], cx, cy, R);
      out.push(
        '<polygon points="' +
          pts
            .map(function (p) {
              return p.x.toFixed(1) + "," + p.y.toFixed(1);
            })
            .join(" ") +
          '" fill="' +
          col +
          '" fill-opacity=".12" stroke="' +
          col +
          '" stroke-width="2" stroke-linejoin="round"/>'
      );
    });
    var hp = [];
    pick.forEach(function (id) {
      var c = carById(id),
        col = colorFor(colorIdx[id]),
        pts = radarShape(scores[id], cx, cy, R);
      pts.forEach(function (p) {
        if (p.d.s === null) return;
        out.push(
          '<circle class="radar-pt" cx="' +
            p.x.toFixed(1) +
            '" cy="' +
            p.y.toFixed(1) +
            '" r="4.5" fill="' +
            col +
            '"/>'
        );
        hp.push({
          x: p.x,
          y: p.y,
          c: c,
          col: col,
          lines: [p.ax.name + ": " + p.ax.fmt(p.d.v), "краще за " + Math.round(p.d.s * 100) + "% авто"]
        });
      });
    });
    out.push('<g class="hov"></g>');
    $("radarBig").setAttribute("viewBox", "0 0 " + W + " " + H);
    $("radarBig").innerHTML = out.join("");
    $("radarBig")._hover = { type: "points", pts: hp };
    $("radarLegend").innerHTML =
      pick
        .map(function (id) {
          var c = carById(id),
            sc = scores[id];
          var missing = RADAR_AXES.filter(function (ax) {
            return sc[ax.k].s === null;
          }).map(function (ax) {
            return ax.name.toLowerCase();
          });
          return (
            '<li><span class="chip round" style="background:' +
            colorFor(colorIdx[id]) +
            '"></span><span>' +
            esc(label(c)) +
            (missing.length
              ? ' <span style="color:var(--muted)">(немає даних: ' + esc(missing.join(", ")) + ")</span>"
              : "") +
            "</span></li>"
          );
        })
        .join("") + (pick.length ? "" : "<li>Натисніть на профіль нижче, щоб показати його тут.</li>");
    // small multiples
    $("radarGrid").innerHTML = sel
      .map(function (c) {
        var col = colorFor(colorIdx[c.id]),
          pts = radarShape(scores[c.id], 60, 60, 50),
          on = pick.indexOf(c.id) >= 0;
        var tip =
          label(c) +
          "\n" +
          RADAR_AXES.map(function (ax) {
            var d = scores[c.id][ax.k];
            return ax.name + ": " + (d.s === null ? "немає даних" : Math.round(d.s * 100) + "%");
          }).join("\n");
        return (
          '<button type="button" data-radar="' +
          esc(c.id) +
          '" aria-pressed="' +
          on +
          '" title="' +
          esc(tip) +
          '"><svg viewBox="0 0 120 120" aria-hidden="true">' +
          radarGridSvg(60, 60, 50, false) +
          '<polygon points="' +
          pts
            .map(function (p) {
              return p.x.toFixed(1) + "," + p.y.toFixed(1);
            })
            .join(" ") +
          '" fill="' +
          col +
          '" fill-opacity=".18" stroke="' +
          col +
          '" stroke-width="2" stroke-linejoin="round"/></svg>' +
          "<span>" +
          esc(c.name) +
          "</span><small>" +
          esc(String(c.year || "")) +
          (on ? " · на графіку" : "") +
          "</small></button>"
        );
      })
      .join("");
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-radar]");
    if (!b) return;
    e.preventDefault();
    var id = b.getAttribute("data-radar"),
      res = {};
    state.cars.forEach(function (c) {
      res[c.id] = calc(c);
    });
    var cur = (
      radarPick ||
      sortCars(selectedCars(), res)
        .slice(0, 3)
        .map(function (c) {
          return c.id;
        })
    ).filter(function (x) {
      var c = carById(x);
      return c && c.star;
    });
    var i = cur.indexOf(id);
    if (i >= 0) cur.splice(i, 1);
    else {
      cur.push(id);
      if (cur.length > 3) cur.shift();
    }
    radarPick = cur;
    renderRadar(res);
  });
  // the logo's needle swings briefly when a car is added to the comparison
  var needleBusy = false;
  function swingNeedle() {
    var n = document.getElementById("needle");
    if (!n || needleBusy) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var keys = [0, -75, -40, 18, -8, 4, 0],
      dur = 750,
      t0 = null;
    needleBusy = true;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min((ts - t0) / dur, 1) * (keys.length - 1),
        i = Math.min(Math.floor(k), keys.length - 2),
        f = k - i,
        e = f * f * (3 - 2 * f);
      n.setAttribute("transform", "rotate(" + (keys[i] + (keys[i + 1] - keys[i]) * e).toFixed(2) + " 32 44)");
      if (k < keys.length - 1) requestAnimationFrame(step);
      else {
        n.removeAttribute("transform");
        needleBusy = false;
      }
    }
    requestAnimationFrame(step);
  }
  // saving waits until a slider or typing pauses, and runs at once when the page is hidden
  var lastResKey = null;
  var saveT;
  function saveSoon() {
    clearTimeout(saveT);
    saveT = setTimeout(save, 400);
  }
  window.addEventListener("pagehide", function () {
    clearTimeout(saveT);
    if (state) save();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") {
      clearTimeout(saveT);
      if (state) save();
    }
  });
  function render() {
    try {
      fillDyn();
    } catch (e) {}
    if (!state) return;
    saveSoon();
    // costs depend only on the settings: recount all 17 000+ cars only when a setting changed, not on every filter tap or star
    var resKey = JSON.stringify(state.shared) + "|" + state.currency + "|" + state.period + "|" + state.cars.length,
      results;
    if (resKey === lastResKey && lastResults) results = lastResults;
    else {
      results = {};
      state.cars.forEach(function (c) {
        results[c.id] = calc(c);
      });
      lastResKey = resKey;
    }
    lastResults = results;
    var tot = Object.keys(results)
      .map(function (id) {
        return results[id].total;
      })
      .filter(isFinite)
      .sort(function (x, y) {
        return x - y;
      });
    costSorted = tot;
    if (!BSORTS[state.filter.bsort]) state.filter.bsort = "pop";
    if ($("bsort").value !== (state.filter.bsort || "pop")) $("bsort").value = state.filter.bsort || "pop";
    // only the visible tab is drawn; switching tabs calls render() again
    if (!$("pane-browse").hidden) {
      // on a phone the filter chips sit in a closed sheet: count them when the sheet opens, not on every redraw (the slowest part of the first load)
      if (isSheet() && !$("filters").open) {
        filtersStale = true;
        renderPriceBar();
        renderFilterBar();
      } else renderFilters();
      renderList();
    }
    if (!$("pane-compare").hidden) {
      syncSegs();
      renderStarred(results);
      renderRanking(results);
      renderVerdict(results);
      renderCumulative(results);
      renderRadar(results);
    }
    var hs = Math.round(Math.min(Math.max(+state.shared.homeShare, 0), 100));
    if (!$("pane-settings").hidden) renderSettingsState(results);
    $("cmpHead").textContent = "Вартість " + perW();
    $("bsortTotal").textContent = "Вартість" + perU();
    $("homeLbl").innerHTML = '<i class="sw sw-home"></i>Вдома <b>' + hs + "%</b>";
    $("homeShare").setAttribute("aria-valuetext", "Вдома " + hs + "%, на станціях " + (100 - hs) + "%");
    $("pubLbl").innerHTML = "На станціях <b>" + (100 - hs) + '%</b><i class="sw sw-pub"></i>';
    $("homeShare").style.setProperty("--p", hs + "%");
    $("blendOut").textContent = "У середньому ви платите " + unitPrice(elecBlend(state.shared)) + " за кВт·год";
    var nSt = state.cars.filter(function (c) {
      return c.star;
    }).length;
    $("tabCount").textContent = nSt ? String(nSt) : "";
    $("shareN").textContent = nSt ? nSt + " авто" : "";
    $("cmpEmpty").hidden = nSt > 0;
    $("vizArea").hidden = nSt === 0;
    ownListShow();
    var e = carById(state.editing);
    if (e && $("details").open) openDetails(e.id);
  }

  // ---- the own comparison list, kept aside while a shared selection is shown ----
  function starIds() {
    return state.cars
      .filter(function (c) {
        return c.star;
      })
      .map(function (c) {
        return c.id;
      })
      .sort();
  }
  function ownListKeep(v) {
    try {
      if (v) localStorage.setItem(KEY + "-own", JSON.stringify(v));
      else localStorage.removeItem(KEY + "-own");
    } catch (e) {}
  }
  function ownListGet() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY + "-own") || "null");
      return v && v.own && v.sent ? v : null;
    } catch (e) {
      return null;
    }
  }
  function ownListShow() {
    var v = ownListGet(),
      b = $("ownBack");
    if (v && starIds().join() !== v.sent.join()) {
      ownListKeep(null); // the shown list was changed: it is the person's own list now
      v = null;
    }
    var n = v
      ? v.own.filter(function (id) {
          return carById(id);
        }).length
      : 0;
    b.hidden = !n;
    if (n) $("ownBackBtn").textContent = "Повернути мій список (" + n + "\u00A0авто)";
  }
  $("ownBackBtn").addEventListener("click", function () {
    var v = ownListGet();
    ownListKeep(null);
    if (!v) return render();
    state.cars.forEach(function (c) {
      c.star = v.own.indexOf(c.id) >= 0;
    });
    save();
    render();
    say("Ваш список повернуто", $("tab-compare"));
    $("tab-compare").focus({ preventScroll: true });
  });

  // a car added or removed in its card changes the starred block at the top of the catalogue; when that block is above
  // the screen, the models being looked at stay where they were
  function keepListPlace(fn) {
    var top = $("restList").getBoundingClientRect().top,
      row =
        top < 0 && curTab === "browse"
          ? [].filter.call(document.querySelectorAll("#restList li.mrow .row"), function (r) {
              return r.getBoundingClientRect().bottom > 0;
            })[0]
          : null;
    if (!row) return fn();
    var id = row.getAttribute("data-edit"),
      y = row.getBoundingClientRect().top;
    fn();
    var now = [].filter.call(document.querySelectorAll("#restList li.mrow .row"), function (r) {
      return r.getAttribute("data-edit") === id;
    })[0];
    if (now) window.scrollBy(0, now.getBoundingClientRect().top - y);
  }
  // the counter on «Порівняння» gives a small jump: on a phone the logo may be scrolled away, the tabs never are
  function popCount() {
    var b = $("tabCount");
    b.classList.remove("pop");
    void b.offsetWidth; // restarts the animation
    b.classList.add("pop");
  }
  // adding is the end of choosing: the button shows «Додано» long enough to be read, then the card closes, and the needle
  // in the logo swings where it can be seen. The car is added at once, so closing the card earlier loses nothing.
  // Removing keeps the card open, so a slip is one press to fix
  var ADDED_MS = 800;
  function addFromCard(c) {
    keepListPlace(function () {
      toggleStar(c, true);
    });
    var btn = document.querySelector("#details .cmpb"); // render() has just redrawn the card with the car added
    btn.classList.add("added");
    btn.removeAttribute("title");
    btn.innerHTML = ico("check") + "<span>Додано до порівняння</span>";
    say("Додано до порівняння: " + label(c), btn);
    setTimeout(function () {
      // meanwhile the person may have picked another version or car in the card: then it stays open
      if ($("details").open) {
        if (!document.contains(btn)) return;
        closeDetails();
      }
      swingNeedle();
      popCount();
    }, ADDED_MS);
  }
  function toggleStar(c, still) {
    c.star = !c.star;
    render();
    if (c.star) {
      if (!still) swingNeedle();
      track("star", c);
    }
    if (c.star && !document.body.classList.contains("howdone")) {
      document.body.classList.add("howdone");
      try {
        localStorage.setItem(KEY + "-howdone", "1");
      } catch (e) {}
    }
  }
  // ---- wiring ----
  function boot(text, defs) {
    var ok = applyBackendDefaults(defs);
    describeBuiltIn();
    initDefaults(text);
    if (!DEFAULTS.cars.length) throw new Error("таблиця порожня");
    load();
    describeBuiltIn();
    fillShared();
    document.body.classList.remove("booting");
    render();
    // a link to a car or a selection that is no longer in the catalog (or any unknown address) lands in «Каталог»
    // and the address says so, so a reload or a bookmark does not keep trying it
    if (!openFromHash() && !/^#(browse|compare|settings|how-[a-z]+)?$/.test(location.hash)) {
      try {
        history.replaceState(history.state, "", "#" + curTab);
      } catch (e) {}
    }
    setTimeout(tourMaybe, 350);
    // a quiet note on what the catalogue covers, e.g. «У каталозі 5 200+ авто 2004–2026 років.»
    (function () {
      var ys = DEFAULTS.cars
          .map(function (c) {
            return c.year;
          })
          .filter(function (y) {
            return y > 0;
          }),
        n = DEFAULTS.cars.length;
      if (!ys.length) return;
      ys.sort(function (a, b) {
        return a - b;
      });
      var lo = ys[Math.floor(ys.length * 0.005)],
        hi = ys[ys.length - 1],
        nr = n >= 200 ? (Math.floor(n / 100) * 100).toLocaleString("uk-UA") + "+" : String(n);
      var t = "У каталозі " + nr + " версій авто, переважно " + lo + "–" + hi + " років. ";
      $("coverage").textContent = t;
      $("coverage2").textContent = t;
    })();
    $("dataStatus").textContent = ok
      ? ""
      : "Не вдалося завантажити типові налаштування, тому використано вбудовані значення.";
    $("dataStatus").hidden = ok;
  }
  // index.html starts both downloads in <head>, so they run while app.js is still loading; plain fetch if it couldn't
  var early = window.__tmEarly || {};
  window.__tmEarly = null;
  function earlyOr(p, url) {
    return p && typeof p.then === "function" ? p : fetch(url, { cache: "no-cache" });
  }
  var defsP = earlyOr(early.defs, "defaults.json")
    .then(function (r) {
      return r.ok ? r.json() : null;
    })
    .catch(function () {
      return null;
    });
  // the packed table first; cars.csv if the packed one is missing or unreadable
  var csvTable = function () {
    return fetch("cars.csv", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    });
  };
  earlyOr(early.cars, "cars.min.json")
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(rowsFromPacked)
    .catch(csvTable)
    .then(function (text) {
      return defsP.then(function (d) {
        boot(text, d);
      });
    })
    .catch(function (e) {
      var sk = document.querySelector("#restList .skel");
      if (sk) sk.classList.add("failed");
      // the same message and the same way out on every tab that needs the cars
      document.body.classList.remove("booting");
      document.body.classList.add("loadfail");
      var msg =
        '<p class="sub">Не вдалося завантажити таблицю авто. Перевірте з’єднання й спробуйте ще раз.</p><button type="button" class="btn primary" data-reload>Спробувати ще раз</button>';
      $("restList").insertAdjacentHTML("beforeend", '<div class="loaderr">' + msg + "</div>");
      var le = document.querySelector("#pane-compare .loaderr");
      le.innerHTML = msg;
      le.hidden = false;
      document.querySelectorAll("[data-reload]").forEach(function (b) {
        b.addEventListener("click", function () {
          location.reload();
        });
      });
      try {
        console.error("ТачкоМетр: таблиця авто не завантажилася", e);
      } catch (err) {}
    });

  // ---- settings: presets, changed marks, live summary ----
  function defShown(k) {
    var d = DEFAULTS.shared[k];
    if (k === "years") return yearsUa(d);
    if (k === "km") return Math.round(d).toLocaleString("uk-UA") + " км";
    if (k === "night") return d ? "так" : "ні";
    if (k === "homeShare") return d + "% вдома";
    if (k === "cityShare") return d + "% місто";
    if (k === "phevEl") return "рахувати для кожного авто";
    var el = $(k);
    if (el && el.tagName === "SELECT") {
      var o = el.querySelector('option[value="' + d + '"]');
      return o ? o.textContent : String(d);
    }
    if (MONEY_INPUTS[k]) return money(d, true);
    var u = el && el.parentNode.querySelector(".unit");
    return plain(d) + (u && u.textContent === "%" ? "%" : "");
  }
  function sameNum(a, b) {
    return Math.abs(+a - +b) < 1e-9 * Math.max(1, Math.abs(+b));
  }
  // the years, km, currency and period buttons live both in Settings and on the comparison
  function syncSegs() {
    var sh = state.shared;
    document.querySelectorAll("button[data-years]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(+b.getAttribute("data-years") === +sh.years));
    });
    document.querySelectorAll("button[data-km]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(+b.getAttribute("data-km") === +sh.km));
    });
    // own mileage on the comparison: one more button, pressed, in thousands; a tap opens the settings, where it is typed
    var own = !document.querySelector('#cmpBar [data-km="' + +sh.km + '"]');
    $("kmOwn").hidden = !own;
    $("kmOwn").textContent = own ? plain(Math.round(+sh.km / 100) / 10) : "";
    $("kmOwn").setAttribute(
      "aria-label",
      own ? "Свій пробіг: " + Math.round(+sh.km).toLocaleString("uk-UA") + " км на рік, змінити" : ""
    );
  }
  // the plug-in hybrid slider; until it is moved it stands at the share of a typical car (45 km of range, 60% in the table)
  function phevLabels(sh) {
    var auto = !(+sh.phevEl >= 0),
      p = Math.round(phevShare({ evShare: 60, range: 45 }, sh, sh.km) * 100);
    if (auto) $("phevEl").value = p;
    $("phevElLbl").innerHTML = '<i class="sw sw-home"></i>На електриці <b>' + (auto ? "≈" : "") + p + "%</b>";
    $("phevIceLbl").innerHTML = "На бензині <b>" + (auto ? "≈" : "") + (100 - p) + '%</b><i class="sw sw-pub"></i>';
    $("phevEl").setAttribute("aria-valuetext", "На електриці " + p + "%, на бензині " + (100 - p) + "%");
    $("phevEl").style.setProperty("--p", p + "%");
    $("phevNote").textContent = auto
      ? "Рахуємо для кожного авто окремо, тут показано типове. Посуньте, щоб задати своє число."
      : "Ваше число діє для всіх плагін-гібридів.";
  }
  function renderSettingsState(results) {
    var sh = state.shared;
    var tg = [
      ["perSeg", "data-period", state.period === "month" ? "month" : "year"],
      ["curSeg", "data-currency", cur()]
    ];
    document.querySelectorAll(".tgl[data-for]").forEach(function (el) {
      if (!el.id) el.id = "tgl-" + el.getAttribute("data-for");
      tg.push([el.id, "data-v", String(+sh[el.getAttribute("data-for")])]);
    });
    tg.forEach(function (t) {
      var bs = $(t[0]).querySelectorAll("button"),
        on = 0;
      bs.forEach(function (b, i) {
        var p = b.getAttribute(t[1]) === t[2];
        b.setAttribute("aria-pressed", String(p));
        if (p) on = i;
      });
      $(t[0]).style.setProperty("--n", bs.length);
      $(t[0]).style.setProperty("--i", on);
    });
    syncSegs();
    var hs = Math.round(Math.min(Math.max(+sh.homeShare, 0), 100));
    $("homeLbl").innerHTML = '<i class="sw sw-home"></i>Вдома <b>' + hs + "%</b>";
    $("homeShare").setAttribute("aria-valuetext", "Вдома " + hs + "%, на станціях " + (100 - hs) + "%");
    $("pubLbl").innerHTML = "На станціях <b>" + (100 - hs) + '%</b><i class="sw sw-pub"></i>';
    $("homeShare").style.setProperty("--p", hs + "%");
    $("blendOut").textContent = "У середньому ви платите " + unitPrice(elecBlend(sh)) + " за кВт·год";
    describeBuiltIn();
    var cs = Math.round(Math.min(Math.max(+sh.cityShare, 0), 100));
    $("cityLbl").innerHTML = '<i class="sw sw-city"></i>Місто <b>' + cs + "%</b>";
    $("cityShare").setAttribute("aria-valuetext", "Місто " + cs + "%, траса " + (100 - cs) + "%");
    $("hwyLbl").innerHTML = "Траса <b>" + (100 - cs) + '%</b><i class="sw sw-hwy"></i>';
    $("cityShare").style.setProperty("--p", cs + "%");
    phevLabels(sh);
    var nCh = 0;
    SHARED_IDS.forEach(function (k) {
      var box = $(k) && $(k).closest(".f, .chkrow");
      if (!box) return;
      var ch = !sameNum(sh[k], DEFAULTS.shared[k]);
      if (ch) nCh++;
      box.classList.toggle("chg", ch);
      var b = box.querySelector(":scope > .defb");
      if (!ch) {
        if (b) b.remove();
        return;
      }
      if (!b) {
        b = document.createElement("button");
        b.type = "button";
        b.className = "defb";
        b.setAttribute("data-def", k);
        box.appendChild(b);
      }
      b.textContent = "↺ Стандарт: " + defShown(k);
    });
    $("reset").classList.toggle("hasch", nCh > 0);
    var pch = ["fuelPrice", "dieselPrice", "lpgPrice", "elecPrice", "pubPrice"].filter(function (k) {
      return !sameNum(sh[k], DEFAULTS.shared[k]);
    }).length;
    $("priceSum").textContent = pch
      ? "Змінено цін: " + pch + "."
      : "Ціни в Україні на " + asOf("month") + ". Змініть, якщо платите інакше.";
  }
  document.addEventListener("click", function (e) {
    var t =
      e.target.closest &&
      e.target.closest("[data-years],[data-km],[data-def],[data-period],[data-currency],.tgl[data-for] > [data-v]");
    if (!t) return;
    if (t.hasAttribute("data-v") && t.parentNode.hasAttribute("data-for")) {
      var sel = $(t.parentNode.getAttribute("data-for"));
      sel.value = t.getAttribute("data-v");
      sel.dispatchEvent(new Event("input"));
      return;
    }
    if (t.hasAttribute("data-currency")) {
      $("currency").value = t.getAttribute("data-currency");
      $("currency").dispatchEvent(new Event("change"));
      return;
    }
    if (t.hasAttribute("data-period")) {
      state.period = t.getAttribute("data-period") === "month" ? "month" : "year";
      render();
      return;
    }
    if (t.hasAttribute("data-years")) state.shared.years = +t.getAttribute("data-years");
    else if (t.hasAttribute("data-km")) {
      state.shared.km = +t.getAttribute("data-km");
      kmNote = "";
      $("km").value = numOut(state.shared.km);
    } else {
      var k = t.getAttribute("data-def");
      state.shared[k] = DEFAULTS.shared[k];
      if (k === "km") {
        kmNote = "";
        $("km").value = numOut(state.shared.km);
      }
    }
    fillShared();
    describeBuiltIn();
    render();
  });
  SHARED_IDS.forEach(function (k) {
    if (k === "night")
      $(k).addEventListener("change", function () {
        state.shared.night = $(k).checked ? 1 : 0;
        render();
      });
    else if ($(k).hasAttribute("data-num")) {
      // a field being cleared to type a new number keeps the old value until a number is there
      $(k).addEventListener("input", function () {
        var v = numIn($(k).value);
        kmNote = "";
        if (numBad(k)) {
          state.shared[k] = DEFAULTS.shared[k];
          numWarn(k);
          render();
          return;
        }
        if (!isFinite(v)) {
          numWarn(k);
          return;
        }
        state.shared[k] = fromShown(k, v);
        numWarn(k);
        render();
      });
      $(k).addEventListener("blur", function () {
        // a number out of bounds gives way to the usual mileage; the reason stays under the field
        if (numBad(k)) kmNote = numBad(k) + " Поставили стандартні " + defShown(k) + ".";
        $(k).value = numOut(toShown(k, state.shared[k]));
        numWarn(k);
      });
    } else
      $(k).addEventListener("input", function () {
        state.shared[k] = fromShown(k, numOf($(k).value));
        render();
      });
  });
  // a mileage below zero or above the limit is not counted: why, or "" when it is fine
  function numBad(k) {
    if (k !== "km") return "";
    var t = $(k).value.replace(/[\s\u00A0\u202F]/g, "");
    if (/^[-−–]/.test(t)) return "Пробіг не може бути меншим за 0.";
    return numIn(t) > KM_MAX ? "Найбільше — " + KM_MAX.toLocaleString("uk-UA") + " км на рік." : "";
  }
  var kmNote = ""; // why the mileage went back to the usual one; shown until the next change
  // a price far above the usual one is most likely a slip (a lost comma, a digit too many): say so under the field,
  // without blocking it
  function numWarn(k) {
    var inp = $(k),
      box = inp && inp.closest(".f");
    if (!box) return;
    var v = +state.shared[k],
      d = +DEFAULTS.shared[k],
      msg = "";
    var bad = numBad(k);
    box.classList.toggle("numbad", !!bad || (k === "km" && !!kmNote));
    inp.setAttribute("aria-invalid", String(!!bad));
    if (bad) msg = bad + " Рахуємо стандартні " + defShown(k) + ".";
    else if (k === "km") msg = kmNote;
    else if (d > 0 && v >= d * 4) {
      var n = Math.round(v / d),
        w10 = n % 10,
        w100 = n % 100;
      msg =
        "Це в " +
        n +
        (w10 === 1 && w100 !== 11 ? " раз" : w10 >= 2 && w10 <= 4 && (w100 < 12 || w100 > 14) ? " рази" : " разів") +
        " більше за звичайне (" +
        defShown(k) +
        "). Перевірте кому.";
    }
    var w = box.querySelector(":scope > .numwarn");
    if (!msg) {
      if (w) w.remove();
      return;
    }
    if (!w) {
      w = document.createElement("p");
      w.className = "numwarn";
      w.setAttribute("role", "status");
      box.appendChild(w);
    }
    w.textContent = msg;
  }
  // tapping a number field selects the whole number, so what you type replaces it instead of landing in front of it.
  // Safari places the caret on mouseup, after focus, so the tap that focused the field selects once more there
  var numTapped = null;
  // Safari on iPhone ignores select() on a field it is focusing; setSelectionRange works there and everywhere else
  function numSelectAll(t) {
    try {
      t.setSelectionRange(0, t.value.length);
    } catch (er) {
      t.select();
    }
  }
  document.addEventListener("focusin", function (e) {
    var t = e.target;
    if (!t || !t.hasAttribute || !t.hasAttribute("data-num")) return;
    numTapped = t;
    var v0 = t.value;
    t.setAttribute("data-v0", v0);
    try {
      numSelectAll(t);
    } catch (er) {}
    // again after the tap itself, which puts the caret where the finger was; not if typing has already begun
    setTimeout(function () {
      if (document.activeElement === t && t.value === v0) {
        try {
          numSelectAll(t);
        } catch (er) {}
      }
    }, 0);
  });
  function numReselect(e, stop) {
    var t = numTapped;
    if (!t || e.target !== t || document.activeElement !== t) return;
    if (t.selectionStart === t.selectionEnd && t.value === t.getAttribute("data-v0")) {
      if (stop) e.preventDefault();
      try {
        numSelectAll(t);
      } catch (er) {}
    }
  }
  document.addEventListener("mouseup", function (e) {
    numReselect(e, true);
  });
  document.addEventListener("click", function (e) {
    numReselect(e, false);
    if (e.target === numTapped) numTapped = null;
  });
  document.addEventListener("focusout", function (e) {
    if (e.target === numTapped) numTapped = null;
  });
  // the first digit typed after the tap replaces the old number even where the browser kept the caret instead of
  // the selection (Safari); starting with Backspace edits the number as usual
  document.addEventListener("beforeinput", function (e) {
    var t = e.target;
    if (!t || !t.hasAttribute || !t.hasAttribute("data-num") || !t.hasAttribute("data-v0")) return;
    var whole = t.selectionStart === 0 && t.selectionEnd === t.value.length;
    var fresh = t.value === t.getAttribute("data-v0");
    t.removeAttribute("data-v0");
    if (e.inputType !== "insertText" || whole || !fresh || !e.data) return;
    e.preventDefault();
    t.value = e.data;
    try {
      t.setSelectionRange(t.value.length, t.value.length);
    } catch (er) {}
    t.dispatchEvent(new Event("input", { bubbles: true }));
  });
  $("currency").addEventListener("change", function () {
    if (!RATES[$("currency").value]) return;
    state.currency = $("currency").value;
    state.filter.price = [];
    fillShared();
    describeBuiltIn();
    render();
  });
  $("shareCmp").addEventListener("click", function () {
    var b = $("shareCmp"),
      cars = selectedCars(),
      ids = cars.map(function (c) {
        return c.id;
      });
    if (!ids.length) return;
    var url = cmpUrl(cars);
    // the message names the cars, so whoever gets it sees it is a list of cars to look at, not an ad for the site
    var names =
      cars
        .slice(0, 3)
        .map(function (c) {
          return c.name;
        })
        .join(", ") + (cars.length > 3 ? " і ще " + (cars.length - 3) : "");
    var text = "Моя підбірка авто: " + names + ". Скільки кожне реально коштує на рік, у ТачкоМетрі:";
    // feedback on every press: the label blinks off and back, and the timer restarts
    var done = function (t) {
      confirmPress(b, b.querySelector(".sl"), t);
    };
    // the copy carries the verdict too, not a bare link: pasted into a chat it reads as a message, and the link is last
    var copy = function () {
      var all = imgText(text) + " " + url;
      copyText(
        all,
        function () {
          gcEvent("shared/compare-copy", "Скопіювали підбірку");
          done("Скопійовано, вставте в чат");
        },
        function () {
          prompt("Скопіюйте й надішліть:", all);
        }
      );
    };
    gcEvent("share/compare", String(ids.length));
    // a phone browser without a share menu (the browser inside Telegram, Viber, Facebook…) gets the copy; counted to see how often
    if (!navigator.share && matchMedia("(pointer:coarse)").matches)
      gcEvent("share-nomenu/compare", navigator.userAgent);
    if (navigator.share && matchMedia("(pointer:coarse)").matches) {
      if (b._sharing) return;
      b._sharing = true;
      // with a picture of the comparison when the phone can send files; some apps then drop `url`, so the link goes in the text too
      var img = ids.length > 1 && navigator.canShare ? cmpImageFile() : null,
        data =
          img && navigator.canShare({ files: [img] })
            ? { files: [img], title: "Моя підбірка авто в ТачкоМетрі", text: imgText(text) + " " + url }
            : // the link goes into the text, never as a separate url: Firefox on Android sends only the url when both are given
              { title: "Моя підбірка авто в ТачкоМетрі", text: imgText(text) + " " + url };
      if (data.files) {
        gcEvent("share/compare-image", String(ids.length));
        copyQuiet(url);
      }
      navigator
        .share(data)
        .then(function () {
          // the menu resolves only when a target was picked; closing it rejects with AbortError
          gcEvent("shared/compare-app", "Надіслали підбірку через меню");
        })
        .catch(function (e) {
          if (e && e.name === "AbortError") return;
          // the menu refused (the name says why, so it is counted); the text and link are copied instead
          gcEvent("share-error/compare", (e && e.name) + ": " + (e && e.message));
          copy();
        })
        .then(function () {
          b._sharing = false;
        });
      return;
    }
    copy();
  });
  $("cmpVerdict").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cmpimg]");
    if (b) shareCmpImage(b);
  });
  $("carList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-edit]");
    if (b) openCar(b.getAttribute("data-edit"));
  });
  document.addEventListener(
    "click",
    function (e) {
      var st = e.target.closest && e.target.closest("[data-star]");
      if (st) {
        e.preventDefault();
        e.stopPropagation();
        var c = carById(st.getAttribute("data-star"));
        if (c) {
          var inCard = $("details").open && st.closest("#details");
          if (st.classList.contains("added")) return; // the card is about to close, a second tap must not undo the first
          if (inCard && !c.star) {
            addFromCard(c);
          } else {
            if (inCard)
              keepListPlace(function () {
                toggleStar(c);
              });
            else toggleStar(c);
            if (inCard) openDetails(c.id);
          }
        }
        return;
      }
      var sl = e.target.closest && e.target.closest("[data-select]");
      if (sl) {
        e.preventDefault();
        var fromSim = !!sl.closest(".simlist");
        openCar(sl.getAttribute("data-select"));
        // a pick from «Схожі авто» swaps the card's content in place, so go back to its top to show the new car's name and cost
        if (fromSim) {
          var dl = $("details");
          if (dl.scrollTo) dl.scrollTo({ top: 0, behavior: glide() });
          else dl.scrollTop = 0;
        }
        return;
      }
      var ic = e.target.closest && e.target.closest(".cicon[data-car]");
      if (ic) {
        e.preventDefault();
        e.stopPropagation();
        openCar(ic.getAttribute("data-car"));
      }
    },
    true
  );
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches("span[data-star]")) {
      e.preventDefault();
      e.stopPropagation();
      var sc = carById(e.target.getAttribute("data-star"));
      if (sc) toggleStar(sc);
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.matches && e.target.matches(".cicon[data-car]")) {
      e.preventDefault();
      openDetails(e.target.getAttribute("data-car"));
    }
  });
  $("details").addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("[data-dt-close]") || t === $("details")) {
      closeDetails();
      return;
    }
    var pk = t.closest("[data-pick],[data-pick-id],[data-pick-all]");
    if (pk) {
      var cur0 = carById(state.editing);
      if (!cur0) return;
      if (pk.hasAttribute("data-pick-all")) {
        pickAll = !pickAll;
        openDetails(cur0.id);
        return;
      }
      var nx = pk.hasAttribute("data-pick-id")
        ? carById(pk.getAttribute("data-pick-id"))
        : pickVariant(cur0, pk.getAttribute("data-pick"), pk.getAttribute("data-v"));
      if (nx && nx.id !== cur0.id) {
        var sc = $("details").scrollTop;
        openDetails(nx.id, "variant");
        $("details").scrollTop = sc;
      }
      return;
    }
    var shb = t.closest("[data-share-car]");
    if (shb) {
      var shc = carById(shb.getAttribute("data-share-car"));
      if (shc) shareCar(shc, shb);
      return;
    }
  });
  // ---- share one car ----
  // the message carries the name and the yearly cost, so it reads as advice from a friend and the link has a reason to be opened;
  // the link itself is only #car=<id>: whoever opens it sees the cost with their own settings
  function shareCarText(c) {
    var d = monthOf(c),
      // in the sender's currency and period; in the default hryvnias a month the same words and rounding
      // as the model page the link opens (sentSum in scripts/build_model_pages.js)
      sum = "≈" + shareSum(d.month, 100) + " " + perW();
    return (
      label(c) +
      " коштує " +
      sum +
      " з усім: пальне, ремонти, страховка й знецінення (при " +
      grp(fmt(d.km)) +
      " км на рік, володіння " +
      yearsUa(state.shared.years > 0 ? state.shared.years : 1) +
      "). Порахуйте зі своїми цифрами в ТачкоМетрі:"
    );
  }
  function shareCarUrl(c) {
    return carUrl(c);
  }
  function wrapLines(g, text, maxW) {
    var words = text.split(" "),
      lines = [],
      cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (cur && g.measureText(t).width > maxW) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }
  // a square picture: name, the yearly cost, what it is made of, and the site's address; built on the phone, nothing is uploaded
  // one picture for any car (1080×1350, 4:5, shown whole by messengers): the cost in the chosen currency and period, what is paid
  // from the pocket and what is not seen, the mileage, the site; built synchronously, nothing is uploaded
  function shareCarImage(c) {
    var d = monthOf(c),
      W = 1080,
      H = 1350,
      cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var g = cv.getContext("2d");
    if (!g) return null;
    var v = cssVar;
    var F = '"Archivo", "Helvetica Neue", Arial, sans-serif',
      acc = v("--accent", "#e9b93a"),
      x0 = 84;
    g.fillStyle = "#14191E";
    g.fillRect(0, 0, W, H);
    g.fillStyle = acc;
    g.fillRect(0, 0, W, 14);
    g.textBaseline = "alphabetic";
    g.font = "800 52px " + F;
    g.fillStyle = "#fff";
    g.fillText("Тачко", x0, 130);
    var tw = g.measureText("Тачко").width;
    g.fillStyle = acc;
    g.fillText("Метр", x0 + tw, 130);
    g.font = "500 30px " + F;
    g.fillStyle = "#9aa3ab";
    g.fillText(classLabel(c) + " · " + fuelLabel(c), x0, 178);
    g.font = "700 54px " + F;
    g.fillStyle = "#fff";
    var nameLines = wrapLines(g, label(c), W - 2 * x0).slice(0, 2),
      // a one-line name leaves room: it is spread over three gaps (above the name, above the bar, above the note),
      // so the content fills the space down to the footer instead of leaving a band above it
      spare = Math.max(0, H - 170 - 60 - (976 + 66 * nameLines.length)),
      y = 300 + Math.round(spare * 0.4);
    nameLines.forEach(function (l) {
      g.fillText(l, x0, y);
      y += 66;
    });
    y += 30;
    g.font = "500 40px " + F;
    g.fillStyle = "#c9cfd5";
    g.fillText("коштує власнику", x0, y);
    y += 150;
    g.font = "800 150px " + F;
    g.fillStyle = acc;
    var isUah = cur() === "UAH",
      big = (isUah ? "" : CUR_SYM[cur()]) + grp(fmt(shareNum(d.month, 100)));
    g.fillText(big, x0, y);
    var bw = g.measureText(big).width;
    g.font = "700 56px " + F;
    if (isUah) g.fillText("грн", x0 + bw + 22, y);
    y += 70;
    g.fillStyle = "#c9cfd5";
    // the yearly sum depends on how long the car is kept (depreciation, the purchase spread over the years), so the picture says it
    var cond =
        perW() +
        " · пробіг " +
        grp(fmt(d.km)) +
        "\u00A0км/рік · володіння " +
        yearsUa(state.shared.years > 0 ? state.shared.years : 1),
      cfs = 40;
    g.font = "500 " + cfs + "px " + F;
    while (cfs > 28 && g.measureText(cond).width > W - 2 * x0) g.font = "500 " + (cfs -= 2) + "px " + F;
    g.fillText(cond, x0, y);
    y += 80 + Math.round(spare * 0.3);
    var rows = SEGS.map(function (sg) {
        return { k: sg.k, c: sg.c, v: d.mo(sg.k) };
      }),
      pos =
        rows.reduce(function (a, r) {
          return a + r.v;
        }, 0) || 1,
      bx = x0,
      colOf = function (r) {
        return v(r.c.replace(/^var\((.*)\)$/, "$1"), "#888");
      };
    rows.forEach(function (r) {
      var w = ((W - 2 * x0) * r.v) / pos;
      g.fillStyle = colOf(r);
      g.fillRect(bx, y, Math.max(w - 4, 0), 36);
      bx += w;
    });
    y += 96;
    var colW = (W - 2 * x0 - 60) / 2,
      SHORT = {
        energy: "Пальне",
        svc: "ТО й ремонти",
        fees: "Страховка й ін.",
        depYr: "Знецінення",
        opp: "Гроші в авто",
        extra: "Купівля, продаж"
      };
    var col = function (title, sum, list, cx) {
      var yy = y;
      g.font = "700 34px " + F;
      g.fillStyle = "#fff";
      g.fillText(title + " " + shareSum(sum, 100), cx, yy);
      yy += 58;
      list.forEach(function (r) {
        g.fillStyle = colOf(r);
        g.beginPath();
        g.arc(cx + 11, yy - 11, 11, 0, 7);
        g.fill();
        g.font = "500 30px " + F;
        g.fillStyle = "#c9cfd5";
        g.fillText(SHORT[r.k], cx + 36, yy);
        g.textAlign = "right";
        g.fillStyle = "#fff";
        g.fillText(shareSum(r.v), cx + colW, yy);
        g.textAlign = "left";
        yy += 50;
      });
    };
    col("З кишені", d.pocket, rows.slice(0, 3), x0);
    col("Невидимі", d.hidden, rows.slice(3), x0 + colW + 60);
    y += 250 + Math.round(spare * 0.3);
    g.font = "500 30px " + F;
    g.fillStyle = "#9aa3ab";
    g.fillText("Невидимі: авто дешевшає, а гроші в ньому не заробляють.", x0, y);
    g.fillStyle = "#1f262d";
    g.fillRect(0, H - 170, W, 170);
    g.font = "700 44px " + F;
    g.fillStyle = "#fff";
    g.fillText("А скільки коштує ваше?", x0, H - 92);
    g.font = "500 32px " + F;
    g.fillStyle = acc;
    g.fillText("tachkometr.com.ua", x0, H - 44);
    return cv;
  }
  function shareCar(c, b) {
    var url = shareCarUrl(c),
      text = shareCarText(c),
      el = b.querySelector(".cl"),
      kind = "car";
    var copy = function () {
      var all = text + " " + url;
      copyText(
        all,
        function () {
          track("shared/" + kind + "-copy", c);
          confirmPress(b, el, "Скопійовано, вставте в чат");
        },
        function () {
          prompt("Скопіюйте й надішліть:", all);
        }
      );
    };
    if (!(navigator.share && matchMedia("(pointer:coarse)").matches)) {
      track("share/" + kind, c);
      if (!navigator.share && matchMedia("(pointer:coarse)").matches) gcEvent("share-nomenu/car", navigator.userAgent);
      copy();
      return;
    }
    if (b._sharing) return;
    b._sharing = true;
    var send = function (files) {
      // the link goes into the text, never as a separate url: several apps drop the url when a file comes with it,
      // and Firefox on Android sends only the url when both are given
      var data = { title: label(c), text: text + " " + url };
      if (files && navigator.canShare && navigator.canShare({ files: files, text: data.text })) data.files = files;
      track("share/" + kind + (data.files ? "-img" : ""), c);
      navigator
        .share(data)
        .then(function () {
          track("shared/" + kind + "-app", c);
        })
        .catch(function (e) {
          if (e && e.name === "AbortError") return;
          gcEvent("share-error/car", (e && e.name) + ": " + (e && e.message));
          copy();
        })
        .then(function () {
          b._sharing = false;
        });
    };
    // the picture is built synchronously (toDataURL, not toBlob): Safari opens the share sheet only straight from the tap
    var cv = null;
    try {
      cv = window.File && navigator.canShare ? shareCarImage(c) : null;
    } catch (e) {}
    var f = cv && canvasFile(cv, "tachkometr-" + c.id + ".png");
    send(f ? [f] : null);
  }
  // tag editor: Enter, comma or Tab adds, Backspace on an empty field removes the last, × removes one
  function setTags(c, tags) {
    c.tags = parseTags(tags);
    save();
    render();
    openCar(c.id);
    var inp = $("dtTags");
    if (inp) inp.focus();
  }
  function commitTag(inp) {
    var c = carById(state.editing),
      v = inp.value.trim();
    if (!c || !v) return false;
    inp.value = "";
    setTags(c, (c.tags || []).concat(v.split(/[;,]/)));
    return true;
  }
  document.addEventListener("keydown", function (e) {
    var inp = e.target;
    if (!inp || inp.id !== "dtTags") return;
    if (e.key === "Enter" || e.key === "," || e.key === ";" || (e.key === "Tab" && inp.value.trim())) {
      if (e.isComposing) return;
      e.preventDefault();
      commitTag(inp);
    } else if (e.key === "Backspace" && !inp.value) {
      var c = carById(state.editing);
      if (c && c.tags && c.tags.length) {
        e.preventDefault();
        setTags(c, c.tags.slice(0, -1));
      }
    }
  });
  document.addEventListener("input", function (e) {
    var inp = e.target;
    if (inp && inp.id === "dtTags" && /[;,]/.test(inp.value)) commitTag(inp);
  });
  document.addEventListener("focusout", function (e) {
    var inp = e.target;
    if (inp && inp.id === "dtTags" && inp.value.trim()) {
      var c = carById(state.editing);
      if (c) {
        var v = inp.value;
        inp.value = "";
        c.tags = parseTags((c.tags || []).concat(v.split(/[;,]/)));
        save();
        render();
        openCar(c.id);
      }
    }
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-untag],[data-addtag],#tagBox");
    if (!t) return;
    var c = carById(state.editing);
    if (!c) return;
    if (t.hasAttribute("data-untag")) {
      var i = +t.getAttribute("data-untag");
      setTags(
        c,
        c.tags.filter(function (_, j) {
          return j !== i;
        })
      );
    } else if (t.hasAttribute("data-addtag")) setTags(c, (c.tags || []).concat([t.getAttribute("data-addtag")]));
    else if (e.target === t) $("dtTags").focus();
  });
  $("restList").addEventListener("click", function (e) {
    if (e.target && e.target.id === "showMore") {
      restShown += REST_PAGE;
      renderList();
    }
  });

  $("rank").addEventListener("click", function (e) {
    var b = e.target.closest("[data-edit]");
    if (b) openCar(b.getAttribute("data-edit"));
  });
  $("rankMore").addEventListener("click", function (e) {
    if (e.target.id === "moreBtn") {
      rankLimit += 30;
      render();
    }
    if (e.target.id === "lessBtn") {
      rankLimit = 30;
      render();
    }
  });
  $("bsort").addEventListener("change", function () {
    state.filter.bsort = $("bsort").value;
    restShown = REST_PAGE;
    render();
  });

  document.addEventListener("click", function (e) {
    if (!e.target.closest || !e.target.closest("[data-freset]")) return;
    var f = state.filter;
    ["body", "size", "fuel", "brand", "price", "acc", "tags"].forEach(function (k) {
      f[k] = [];
    });
    if (!e.target.closest(".fdone")) {
      f.q = "";
      $("q").value = "";
      syncQx();
    }
    restShown = REST_PAGE;
    render();
  });
  function syncQx() {
    $("qx").hidden = !$("q").value;
  }
  $("qx").addEventListener("click", function () {
    clearTimeout(qt);
    $("q").value = "";
    syncQx();
    state.filter.q = "";
    restShown = REST_PAGE;
    render();
    $("q").focus();
  });
  $("q").addEventListener("keydown", function (e) {
    if (e.key === "Escape" && $("q").value) {
      e.preventDefault();
      $("qx").click();
    }
  });
  var qt;
  $("q").addEventListener("input", function () {
    syncQx();
    clearTimeout(qt);
    var v = $("q").value;
    qt = setTimeout(function () {
      state.filter.q = v.trim();
      restShown = REST_PAGE;
      render();
    }, 150);
  });
  function onFilterClick(e) {
    if (e.target.closest("[data-more-brands]")) {
      showAllBrands = !showAllBrands;
      renderFilters();
      return;
    }
    var b = e.target.closest("button[data-f]");
    if (!b) return;
    var k = b.getAttribute("data-f"),
      v = b.getAttribute("data-v"),
      arr = state.filter[k];
    if (v === "all") state.filter[k] = [];
    else {
      var i = arr.indexOf(v);
      if (i >= 0) arr.splice(i, 1);
      else arr.push(v);
    }
    render();
  }
  [
    "bodyFilter",
    "sizeFilter",
    "fuelFilter",
    "brandFilter",
    "priceFilter",
    "accFilter",
    "tagFilter",
    "fapplied"
  ].forEach(function (id) {
    $(id).addEventListener("click", onFilterClick);
  });
  var RESET_HTML = $("reset").innerHTML,
    resetArm = null;
  $("reset").addEventListener("click", function () {
    var b = $("reset");
    if (!resetArm) {
      confirmCancel(b);
      b.textContent = "Точно? Натисніть ще раз";
      b.classList.add("armed");
      say(b.textContent, b);
      resetArm = setTimeout(function () {
        resetArm = null;
        b.innerHTML = RESET_HTML;
        b.classList.remove("armed");
      }, 4000);
      return;
    }
    clearTimeout(resetArm);
    resetArm = null;
    b.innerHTML = RESET_HTML;
    b.classList.remove("armed");
    try {
      localStorage.removeItem(KEY);
    } catch (e) {}
    state = freshState();
    rankLimit = 30;
    radarPick = null;
    restShown = REST_PAGE;
    $("q").value = "";
    syncQx();
    if ($("details").open) closeDetails();
    describeBuiltIn();
    fillShared();
    render();
    confirmPress(b, null, "Скинуто");
  });

  // the on-screen keyboard and the collapsing address bar change only the height: redraw only when the width changes
  var rt,
    lastW = window.innerWidth;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW) return;
    lastW = window.innerWidth;
    clearTimeout(rt);
    rt = setTimeout(render, 150);
  });

  // ---- tabs ----
  // each tab keeps its own scroll position, so a look at «Порівняння» does not lose your place in the catalogue;
  // pressing the tab you are already on takes you to its top
  var TABS = ["browse", "compare", "settings"],
    curTab = "browse",
    tabY = {};
  function setTab(name, fromHash) {
    if (TABS.indexOf(name) < 0) name = "browse";
    var changed = name !== curTab,
      first = !curTab;
    if (changed && curTab) tabY[curTab] = window.pageYOffset;
    curTab = name;
    document.body.classList.toggle("on-browse", name === "browse");
    TABS.forEach(function (t) {
      $("pane-" + t).hidden = t !== name;
      $("tab-" + t).setAttribute("aria-selected", String(t === name));
    });
    // a tab you choose is a step in history, so the phone's Back returns to the previous tab; the tour moves between tabs without leaving steps
    if (!fromHash && location.hash !== "#" + name) {
      try {
        if (changed && !first && !tour) history.pushState(null, "", "#" + name);
        else history.replaceState(null, "", "#" + name);
      } catch (e) {}
    }
    try {
      localStorage.setItem(KEY + "-tab", name);
    } catch (e) {}
    hideTip();
    if (state) render();
    if (changed) window.scrollTo(0, tabY[name] || 0);
    // visit statistics: each tab counts as a page view (the first view is counted when the counter loads)
    if (changed && !first && window.goatcounter && window.goatcounter.count) {
      try {
        window.goatcounter.count({ path: location.pathname + "#" + name });
      } catch (e) {}
    }
  }
  document.querySelectorAll(".tabs [data-tab]").forEach(function (b) {
    b.addEventListener("click", function () {
      var t = b.getAttribute("data-tab");
      if (t === "settings" && t === curTab && document.body.classList.contains("howscreen")) closeHowScreen();
      else if (t === curTab) window.scrollTo({ top: 0, behavior: glide() });
      else setTab(t);
    });
  });
  document.addEventListener("click", function (e) {
    var g = e.target.closest && e.target.closest("[data-goto]");
    if (g) {
      e.preventDefault();
      setTab(g.getAttribute("data-goto"));
    }
  });
  document.querySelector(".brand-home").addEventListener("click", function (e) {
    e.preventDefault();
    if ($("details").open) closeDetails();
    setTab("browse");
    window.scrollTo(0, 0);
  });
  window.addEventListener("hashchange", function () {
    var h = location.hash.slice(1);
    if (/^how-[a-z]+$/.test(h)) {
      goHow(h.slice(4));
      return;
    }
    if (openFromHash()) return;
    setTab(h, true);
  });
  // links: #car=<id> opens that version's card, #compare=<id>,<id> shows a shared comparison
  function openFromHash() {
    if (!state) return false;
    var h = location.hash.slice(1),
      m;
    // a link that arrives while the first-visit hints are open (the app already open in this tab) wins over them
    if (tour && /^(car|my|compare)=/.test(h)) tourEnd();
    // «Моє авто» is gone: a link to someone's own car (#my=<id>~<thousand km>) sent earlier opens that car's card
    if ((m = /^my=([^~]+)~\d+$/.exec(h))) h = "car=" + m[1];
    if ((m = /^car=(.+)$/.exec(h))) {
      var id = decodeURIComponent(m[1]);
      if (!carById(id)) return false;
      if ($("details").open) return true;
      // no extra history step here: Safari and Chrome skip a step added without a tap, so Back would leave the site anyway
      try {
        history.replaceState({ dt: 2 }, "", "#browse");
      } catch (e) {}
      setTab("browse", true);
      openDetails(id);
      if (shareTag) track("fromshare/" + shareTag, carById(id));
      shareTag = "";
      return true;
    }
    if ((m = /^compare=(.+)$/.exec(h))) {
      var ids = decodeURIComponent(m[1])
        .split(",")
        .filter(function (x) {
          return carById(x);
        });
      if (!ids.length) return false;
      // a shared link shows exactly the shared cars; a different list of one's own is kept aside, and
      // «Повернути мій список» above the comparison brings it back until the shown list is changed
      var own = starIds();
      if (own.length && own.join() !== ids.slice().sort().join()) ownListKeep({ own: own, sent: ids.slice().sort() });
      state.cars.forEach(function (c) {
        c.star = ids.indexOf(c.id) >= 0;
      });
      save();
      try {
        history.replaceState(null, "", "#compare");
      } catch (e) {}
      setTab("compare", true);
      render();
      if (shareTag) gcEvent("fromshare/" + shareTag, "Відкрили підбірку за посиланням");
      shareTag = "";
      return true;
    }
    return false;
  }
  $("how")
    .querySelector("summary")
    .addEventListener("click", function () {
      if (!$("how").open) gcEvent("how/open", "Як ми рахуємо");
    });
  // «Як ми рахуємо» opens as its own screen on every width: the rest of «Налаштування» steps aside, the heading stays on top
  // with «‹ Налаштування», and Back closes it (docs/ux.md, section 4)
  function howScreen() {
    var on = $("how").open;
    if (document.body.classList.contains("howscreen") === on) return;
    document.body.classList.toggle("howscreen", on);
    if (on) window.scrollTo(0, 0);
  }
  $("how").addEventListener("toggle", function () {
    howScreen();
    var hs = history.state && history.state.how;
    try {
      if ($("how").open && !hs) history.pushState({ how: 1 }, "", location.href);
      else if (!$("how").open && hs) history.back();
    } catch (e) {}
  });
  window.addEventListener("popstate", function () {
    if ($("how").open && !(history.state && history.state.how)) $("how").open = false;
    // a visit that began at #how-<section> keeps that address under the closed explanation; a reload would open it again
    if (!$("how").open && /^#how-/.test(location.hash) && !howFrom) {
      try {
        history.replaceState(history.state, "", "#settings");
      } catch (e) {}
    }
    // Back from «Як ми рахуємо» opened from a card lands on the card's step: the card opens again over its tab
    if (!howFrom || (history.state && history.state.how)) return;
    var f = howFrom;
    howFrom = null;
    setHowBack();
    if (history.state && history.state.dt && carById(f.id)) {
      if ($("how").open) $("how").open = false;
      setTab(f.tab, true);
      openDetails(f.id);
    }
  });
  // pressing «Налаштування» at the bottom while «Як ми рахуємо» fills the phone screen closes it, like a tab bar in an app
  function closeHowScreen() {
    if (howFrom) {
      howFrom = null;
      setHowBack();
      try {
        history.replaceState(null, "", "#settings");
      } catch (e) {}
    }
    $("how").open = false;
    window.scrollTo(0, 0);
  }

  // ---- chart tooltips (hover with a mouse, tap on a phone) ----
  var tipEl = document.createElement("div");
  tipEl.id = "ctip";
  tipEl.setAttribute("role", "status");
  document.body.appendChild(tipEl);
  var tipSvg = null;
  function hideTip() {
    tipEl.classList.remove("show");
    if (tipSvg) {
      var g = tipSvg.querySelector(".hov");
      if (g) g.innerHTML = "";
      tipSvg.classList.remove("hovering");
      tipSvg.querySelectorAll(".ln.hi").forEach(function (l) {
        l.classList.remove("hi");
      });
      tipSvg = null;
    }
  }
  function placeTip(cx, cy) {
    var w = tipEl.offsetWidth,
      h = tipEl.offsetHeight,
      vw = window.innerWidth,
      vh = window.innerHeight;
    var x = cx + 16,
      y = cy + 16;
    if (x + w > vw - 8) x = Math.max(8, cx - w - 16);
    if (y + h > vh - 8) y = Math.max(8, cy - h - 16);
    tipEl.style.left = x + "px";
    tipEl.style.top = y + "px";
  }
  function svgPoint(svg, e) {
    var r = svg.getBoundingClientRect(),
      vb = svg.viewBox && svg.viewBox.baseVal;
    if (!vb || !r.width) return null;
    return {
      x: ((e.clientX - r.left) * vb.width) / r.width,
      y: ((e.clientY - r.top) * vb.height) / r.height,
      k: vb.width / r.width
    };
  }
  function chartHover(svg, e) {
    var h = svg._hover;
    if (!h) return;
    var p = svgPoint(svg, e);
    if (!p) return;
    var g = svg.querySelector(".hov");
    if (!g) return;
    var html = "",
      marks = "";
    if (h.type === "lines") {
      if (!h.series.length) return hideTip();
      var j = 0,
        bd = Infinity;
      h.xs.forEach(function (x, i) {
        var d = Math.abs(x - p.x);
        if (d < bd) {
          bd = d;
          j = i;
        }
      });
      var near = null,
        nd = Infinity;
      h.series.forEach(function (sr) {
        var d = Math.abs(sr.ys[j] - p.y);
        if (d < nd) {
          nd = d;
          near = sr;
        }
      });
      var x = h.xs[j];
      marks += '<line class="xhair" x1="' + x + '" x2="' + x + '" y1="' + h.top + '" y2="' + h.bottom + '"/>';
      h.series.forEach(function (sr) {
        if (sr !== near)
          marks += '<circle cx="' + x.toFixed(1) + '" cy="' + sr.ys[j].toFixed(1) + '" r="3" fill="' + sr.col + '"/>';
      });
      marks +=
        '<circle class="radar-pt" cx="' +
        x.toFixed(1) +
        '" cy="' +
        near.ys[j].toFixed(1) +
        '" r="6" fill="' +
        near.col +
        '"/>';
      svg.querySelectorAll(".ln").forEach(function (l, i) {
        l.classList.toggle("hi", h.series[i] === near);
      });
      svg.classList.add("hovering");
      var rows = h.series.slice().sort(function (a, b) {
        return a.vals[j] - b.vals[j];
      });
      var MAX = 10,
        idx = rows.indexOf(near),
        shown = rows.slice(0, MAX);
      if (idx >= MAX) shown = rows.slice(0, MAX - 1).concat([near]);
      html =
        "<b>" +
        esc(h.xlabel(j)) +
        "</b>" +
        shown
          .map(function (sr) {
            return (
              '<div class="tr' +
              (sr === near ? " on" : "") +
              '"><i style="background:' +
              sr.col +
              '"></i><span>' +
              esc(truncate(label(sr.c), 30)) +
              "</span><em>" +
              esc(h.fmt(sr.vals[j])) +
              "</em></div>"
            );
          })
          .join("") +
        (rows.length > shown.length
          ? '<div class="tmore">+ ще ' + (rows.length - shown.length) + ", від найдешевших</div>"
          : "");
    } else {
      var best = null,
        bdist = Infinity,
        lim = 28 * Math.max(1, p.k);
      h.pts.forEach(function (q) {
        var d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bdist) {
          bdist = d;
          best = q;
        }
      });
      if (!best || bdist > lim) {
        g.innerHTML = "";
        tipEl.classList.remove("show");
        return;
      }
      marks =
        '<circle cx="' +
        best.x.toFixed(1) +
        '" cy="' +
        best.y.toFixed(1) +
        '" r="11" fill="none" stroke="var(--ink)" stroke-width="1.5"/>';
      html =
        '<div class="tr on"><i style="background:' +
        best.col +
        '"></i><span><b>' +
        esc(label(best.c)) +
        "</b></span></div>" +
        best.lines
          .map(function (l) {
            return '<div class="tl">' + esc(l) + "</div>";
          })
          .join("");
    }
    g.innerHTML = marks;
    tipSvg = svg;
    tipEl.innerHTML = html;
    tipEl.classList.add("show");
    placeTip(e.clientX, e.clientY);
  }
  ["cumChart", "radarBig"].forEach(function (id) {
    var svg = $(id);
    if (!svg) return;
    svg.addEventListener("pointermove", function (e) {
      chartHover(svg, e);
    });
    svg.addEventListener("pointerdown", function (e) {
      chartHover(svg, e);
    });
    svg.addEventListener("pointerleave", function (e) {
      if (e.pointerType === "mouse") hideTip();
    });
  });
  document.addEventListener(
    "pointerdown",
    function (e) {
      if (!(e.target.closest && e.target.closest("svg.chart"))) hideTip();
    },
    true
  );
  window.addEventListener(
    "scroll",
    function () {
      if (tipSvg) hideTip();
    },
    { passive: true }
  );
  // plain hover tips (bar segments in the ranking)
  document.addEventListener("pointerover", function (e) {
    var t = e.target.closest && e.target.closest("[data-tip]");
    if (!t || e.pointerType !== "mouse") return;
    var host = t.closest("dialog") || document.body;
    if (tipEl.parentNode !== host) host.appendChild(tipEl);
    tipEl.innerHTML = esc(t.getAttribute("data-tip")).replace(/\n/g, "<br>");
    tipEl.classList.add("show");
    placeTip(e.clientX, e.clientY);
  });
  document.addEventListener("pointerout", function (e) {
    var t = e.target.closest && e.target.closest("[data-tip]");
    if (t && !tipSvg) tipEl.classList.remove("show");
  });
  // tap on a bar segment shows its tip on touch screens
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-tip]");
    if (!t || !t.closest(".rbar")) return;
    var host = t.closest("dialog") || document.body;
    if (tipEl.parentNode !== host) host.appendChild(tipEl);
    tipEl.innerHTML = esc(t.getAttribute("data-tip")).replace(/\n/g, "<br>");
    tipEl.classList.add("show");
    placeTip(e.clientX, e.clientY);
    clearTimeout(tipEl._t);
    tipEl._t = setTimeout(function () {
      tipEl.classList.remove("show");
    }, 2500);
  });
  document.addEventListener("pointermove", function (e) {
    if (!tipSvg && tipEl.classList.contains("show") && e.target.closest && e.target.closest("[data-tip]"))
      placeTip(e.clientX, e.clientY);
  });
  if (window.matchMedia && window.matchMedia("(max-width:899px)").matches) $("filters").open = false;
  if (/[?&]debug\b/.test(location.search))
    window.__tm = {
      calc: calc,
      car: carById,
      state: function () {
        return state;
      }
    };
  try {
    if (localStorage.getItem(KEY + "-howdone")) document.body.classList.add("howdone");
  } catch (e) {}
  function syncFbtn() {
    $("fbtn").setAttribute("aria-expanded", String($("filters").open));
    document.body.classList.toggle("fopen", $("filters").open);
  }
  $("fbtn").addEventListener("click", function () {
    if (!$("filters").open && filtersStale && state) renderFilters();
    $("filters").open = !$("filters").open;
    syncFbtn();
  });
  $("fdone").addEventListener("click", function () {
    $("filters").open = false;
    syncFbtn();
    var h = $("restHead");
    if (h && h.getBoundingClientRect().top < 0) h.scrollIntoView();
  });
  // without the sidebar (phones, tablets, narrow windows) the filters open as a sheet over the list, and it closes the way the car card does:
  // «Показати N», Esc, a tap outside it (which does nothing else) or the phone's Back button
  var SHEET_MQ = window.matchMedia ? window.matchMedia("(max-width:899px)") : null;
  function isSheet() {
    return !!(SHEET_MQ && SHEET_MQ.matches);
  }
  $("filters").addEventListener("toggle", function () {
    if ($("filters").open && filtersStale && state) renderFilters();
    syncFbtn();
    if (!isSheet()) return;
    var fs = history.state && history.state.fs;
    try {
      if ($("filters").open && !fs) history.pushState({ fs: 1 }, "", location.href);
      else if (!$("filters").open && fs) history.back();
    } catch (e) {}
  });
  window.addEventListener("popstate", function () {
    if ($("filters").open && isSheet() && !(history.state && history.state.fs)) $("filters").open = false;
  });
  window.addEventListener(
    "click",
    function (e) {
      if (!$("filters").open || !isSheet() || tour || !e.target.closest) return;
      if (e.target.closest(".bside, #hpop, dialog")) return;
      e.preventDefault();
      e.stopPropagation();
      $("filters").open = false;
    },
    true
  );
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !$("filters").open || !isSheet() || $("details").open || tour) return;
    e.preventDefault();
    $("filters").open = false;
    $("fbtn").focus();
  });
  $("qhelp").addEventListener("click", function () {
    var on = !document.body.classList.contains("hintopen");
    document.body.classList.toggle("hintopen", on);
    $("qhelp").setAttribute("aria-expanded", String(on));
  });
  (function () {
    var t = location.hash.slice(1),
      how = /^how-[a-z]+$/.test(t) ? t.slice(4) : "";
    if (how) t = "settings";
    if (TABS.indexOf(t) < 0) {
      try {
        t = localStorage.getItem(KEY + "-tab");
      } catch (e) {
        t = null;
      }
    }
    curTab = "";
    setTab(TABS.indexOf(t) >= 0 ? t : "browse", true);
    if (how) goHow(how);
  })();
  // ---- first-visit tour ----
  // Shown once to a visitor with an empty comparison: a welcome card, then the site's own path walked for real.
  // Two cars are searched for, opened and added, «До порівняння» leads to the comparison, and a change of the mileage
  // shows how the sums move. Nothing here is a mock-up: every step presses the site's own controls, by the visitor
  // (a press on the lit-up place) or by the tour («Далі»). The tour only watches what the page shows and never
  // changes how the controls work. What it did itself (example cars, the mileage, the search) is taken back;
  // what the visitor picked stays. «Показати підказки» in settings replays it.
  var tour = null;
  // searched for when the visitor lets the tour do it: both are popular, and the mileage turns them
  // around: at 15 thousand km a year the Passat is clearly cheaper, at TOUR_KM the Tesla is
  var TOUR_CARS = ["Passat", "Model Y"];
  var TOUR_KM = 50000;
  var TOUR_STEPS_N = 5;
  // One entry per screen of the tour; `n` is the step it belongs to, `k` which of the two cars it is about.
  // text() is asked again on every frame, so it follows what happens on the page. go() is «Далі», done() says
  // that the visitor got there on their own and names the next screen.
  var TOUR = [
    tourFind(0),
    tourAdd(0),
    tourFind(1),
    tourAdd(1),
    {
      n: 3,
      title: "Перейдіть до порівняння",
      text: function () {
        return "Обидва авто тепер зверху каталогу. Порівняймо їх.";
      },
      enter: function () {
        tourSearch("");
        setTab("browse");
        window.scrollTo(0, 0);
        var b = document.querySelector("#restList .lgo");
        if (b && b.getBoundingClientRect().bottom > window.innerHeight / 2) b.scrollIntoView({ block: "center" });
      },
      els: function () {
        return [document.querySelector("#restList .lgo")];
      },
      go: function () {
        document.querySelector("#restList .lgo").click();
      },
      done: function () {
        return curTab === "compare" ? 5 : -1;
      },
      back: function () {
        tourDrop(1);
        return 2;
      }
    },
    {
      n: 4,
      title: "Порівняйте",
      text: function () {
        var t = tourTotals();
        return (
          tourCheaper(t, "Дешевше обходиться ") +
          " Кольорова смужка показує, на що йдуть гроші: пальне, ремонти, знецінення та інше."
        );
      },
      enter: function () {
        setTab("compare");
        var pn = $("cmpHead").closest(".panel");
        window.scrollTo(0, Math.max(0, pn.getBoundingClientRect().top + window.pageYOffset - 76));
      },
      els: function () {
        return [$("cmpHead").closest(".panel")];
      },
      go: function () {
        tourShow(6);
      },
      back: function () {
        return 4;
      }
    },
    {
      n: 5,
      title: "Підлаштуйте під себе",
      text: function () {
        return "Скільки років ви їздитимете цим авто і скільки кілометрів на рік? Натисніть своє значення, і суми перерахуються.";
      },
      enter: function () {
        setTab("compare");
        window.scrollTo(0, 0);
        tour.was = { years: state.shared.years, km: state.shared.km, totals: tourTotals() };
      },
      els: tourBars,
      press: true,
      go: function () {
        var b = document.querySelector('#cmpBar [data-km="' + (+state.shared.km >= TOUR_KM ? 10000 : TOUR_KM) + '"]');
        tour.exSet = true;
        b.click();
      },
      done: function () {
        return tourChanged() ? 7 : -1;
      },
      back: function () {
        return 5;
      }
    },
    {
      n: 5,
      title: "Ось різниця",
      text: function () {
        var was = tour.was,
          sh = state.shared,
          now = tourTotals(),
          what = [];
        if (+sh.km !== +was.km) what.push(tourKm(was.km) + " → <b>" + tourKm(sh.km) + " тис. км</b> на рік");
        if (+sh.years !== +was.years) what.push(plain(was.years) + " → <b>" + yearsUa(+sh.years) + "</b> володіння");
        return (
          what.join(", ") +
          '<span class="tour-diff">' +
          now
            .map(function (x, i) {
              return (
                "<span>" + esc(x.name) + "</span><span>" + pm(was.totals[i].v) + " → <b>" + pm(x.v) + "</b></span>"
              );
            })
            .join("") +
          "</span>" +
          tourCheaper(now, tourMin(now) === tourMin(was.totals) ? "Дешевше, як і було, " : "Тепер дешевше ")
        );
      },
      enter: function () {},
      els: function () {
        // on a low phone the tip needs the room under the buttons, and it says the sums itself
        return window.innerWidth >= 900 || window.innerHeight >= 720 ? [tourBars(), [$("rank")]] : [tourBars()];
      },
      press: true,
      go: function () {
        tourEnd(true);
      },
      done: function () {
        return tourChanged() ? -1 : 6; // back at the value it started from: nothing to show
      },
      back: function () {
        tourSetBack();
        return 6;
      }
    }
  ];
  // search for a car: the visitor types a name of their own, or watches the example being typed into the real search
  function tourFind(k) {
    return {
      n: k + 1,
      title: k ? "Знайдіть друге авто" : "Знайдіть перше авто",
      text: function () {
        if (tour.own && $("q").value.trim() && !tourRows().length) return "Нічого не знайшли. Спробуйте іншу назву.";
        return tour.own
          ? "Впишіть марку чи модель і відкрийте авто зі списку."
          : (k ? "Тепер шукаємо, з чим порівняти. " : "Для прикладу шукаємо " + TOUR_CARS[0] + ". ") +
              "Відкрийте авто зі списку або впишіть у пошук своє.";
      },
      enter: function (kept) {
        setTab("browse");
        window.scrollTo(0, 0);
        if (kept) return;
        tour.own = false;
        tourSearch("");
        tourType(TOUR_CARS[k], k ? 900 : 500); // the second search waits until the first car is seen pinned on top
      },
      els: function () {
        return [[$("q").closest(".field")], tourRows()];
      },
      press: true,
      go: function () {
        var typed = $("q").value.trim();
        clearTimeout(tour.typing);
        if (!(tour.own && typed && tourRows().length)) {
          tour.own = false;
          if (state.filter.q !== TOUR_CARS[k]) {
            tourSearch(TOUR_CARS[k]);
            // long enough to see what was found
            tourLater(function () {
              tourOpenFirst();
            }, 600);
            return;
          }
        }
        tourOpenFirst();
      },
      done: function () {
        return $("details").open ? k * 2 + 1 : -1;
      },
      back: function () {
        if (!k) return -1;
        tourDrop(0);
        return 0;
      }
    };
  }
  // the open card: its own «Додати до порівняння» adds the car, shows that it did and closes the card
  function tourAdd(k) {
    var at = k * 2 + 1;
    return {
      n: k + 1,
      title: k ? "Додайте й друге" : "Додайте до порівняння",
      text: function () {
        if (tour.had)
          return tour.picks[0] && tour.picks[0].id === tour.id
            ? "Це авто ви щойно додали. Поверніться й знайдіть інше."
            : "Це авто вже є у вашому порівнянні.";
        return "Тут уся вартість цієї версії. Іншу модифікацію й рік можна вибрати в цій же картці.";
      },
      enter: function () {
        tour.id = state.editing;
        tour.had = !!carById(tour.id).star;
        setTimeout(function () {
          var b = tourAddBtn();
          if (b && tour) b.scrollIntoView({ block: "center" });
        }, 260);
      },
      els: function () {
        return [tourAddBtn()];
      },
      go: function () {
        if (tour.had) {
          if (!(tour.picks[0] && tour.picks[0].id === tour.id)) tour.picks[k] = { id: tour.id, ex: false };
          closeDetails();
          return;
        }
        tour.picks[k] = { id: tour.id, ex: !tour.own };
        tour.el.classList.add("wait"); // the button answers «Додано», then the card closes by itself
        tourAddBtn().click();
      },
      done: function () {
        if ($("details").open) return -1;
        return tour.picks[k] ? at + 1 : at - 1;
      },
      back: function () {
        closeDetails();
        return at - 1;
      }
    };
  }
  function tourAddBtn() {
    return document.querySelector("#details .cmpb");
  }
  function tourBars() {
    return [].slice.call(document.querySelectorAll("#cmpBar .cbg")).slice(0, 2);
  }
  // the first models found, without the cars pinned above them
  function tourRows() {
    return [].slice.call(document.querySelectorAll("#restList li.mrow")).slice(0, 3);
  }
  function tourOpenFirst() {
    var r = document.querySelector("#restList li.mrow .row");
    if (r) r.click();
  }
  function tourLater(fn, ms) {
    tour.el.classList.add("wait");
    var t = tour;
    setTimeout(function () {
      if (tour !== t) return;
      t.el.classList.remove("wait");
      fn();
    }, ms);
  }
  function tourSearch(v) {
    clearTimeout(tour.typing);
    clearTimeout(qt);
    $("q").value = v;
    syncQx();
    if (state.filter.q === v) return;
    state.filter.q = v;
    restShown = REST_PAGE;
    render();
  }
  // letter by letter through the field's own «input», so the list narrows down as it does for a person
  function tourType(word, wait) {
    var i = 0;
    if (calm()) {
      tourSearch(word);
      return;
    }
    (function letter(ms) {
      tour.typing = setTimeout(function () {
        if (!tour) return;
        $("q").value = word.slice(0, ++i);
        $("q").dispatchEvent(new Event("input", { bubbles: true }));
        if (i < word.length) letter(170);
      }, ms);
    })(wait);
  }
  function tourOwnSearch() {
    if (tour.own) return;
    tour.own = true;
    tourSearch("");
  }
  function tourKm(km) {
    return plain(Math.round(+km / 100) / 10);
  }
  function tourChanged() {
    return +state.shared.km !== +tour.was.km || +state.shared.years !== +tour.was.years;
  }
  function tourTotals() {
    return tour.picks
      .map(function (p) {
        return carById(p.id);
      })
      .filter(Boolean)
      .map(function (c) {
        return { name: modelInfo(c).model, v: calc(c).total };
      });
  }
  function tourMin(t) {
    return t[0].v <= t[1].v ? 0 : 1;
  }
  function tourCheaper(t, lead) {
    var i = tourMin(t);
    return lead + "<b>" + esc(t[i].name) + "</b>: на " + pm(Math.abs(t[0].v - t[1].v)) + " " + perW() + ".";
  }
  // the car of search k leaves the comparison again, if the tour was where it came from
  function tourDrop(k) {
    var p = tour.picks[k],
      c = p && carById(p.id);
    if (c && c.star && !tour.before[c.id]) c.star = false;
    tour.picks.length = k;
    render();
  }
  function tourSetBack() {
    if (!tour.was) return;
    state.shared.years = tour.was.years;
    state.shared.km = tour.was.km;
    tour.exSet = false;
    fillShared();
    render();
  }
  // everything the tour did by itself is undone; cars and settings the visitor chose stay
  function tourUndo(t, keepCars) {
    if (!keepCars)
      t.picks.forEach(function (p) {
        var c = carById(p.id);
        if (c && p.ex) c.star = false;
      });
    if (t.exSet && t.was) {
      state.shared.years = t.was.years;
      state.shared.km = t.was.km;
    }
    state.filter = t.filter;
    clearTimeout(qt);
    $("q").value = state.filter.q || "";
    syncQx();
    restShown = REST_PAGE;
    if (t.ownList && starIds().join() === t.ownList.sent.join()) ownListKeep(t.ownList);
  }
  function tourSeen() {
    try {
      localStorage.setItem(KEY + "-tour", "1");
    } catch (e) {}
  }
  function tourMaybe() {
    var seen = false;
    try {
      seen = !!localStorage.getItem(KEY + "-tour");
    } catch (e) {}
    if (seen || tour) return;
    if (
      state.cars.some(function (c) {
        return c.star;
      })
    ) {
      tourSeen();
      return;
    } // a returning visitor already knows the way
    // a link shows its own thing first: a car, a shared list or a part of «Як ми рахуємо»
    // (from a model page or the ranking); the tour waits for the next visit
    if ($("details").open || $("how").open) return;
    tourStart();
  }
  function tourStart() {
    if (tour) return;
    var el = document.createElement("div");
    el.className = "tour";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Як користуватися сайтом");
    el.setAttribute("aria-describedby", "tourT tourD");
    var before = {};
    starIds().forEach(function (id) {
      before[id] = true;
    });
    tour = {
      el: el,
      i: -1,
      raf: 0,
      key: "",
      picks: [], // {id, ex}: the two cars; ex: the tour chose it as an example
      before: before, // cars that were in the comparison already
      ownList: ownListGet(),
      filter: state.filter,
      own: false,
      exSet: false,
      was: null
    };
    // filters left from earlier would hide what the tour looks for; they come back at the end
    state.filter = Object.assign({}, state.filter, { q: "" });
    ["body", "size", "fuel", "brand", "price", "acc", "tags"].forEach(function (k) {
      state.filter[k] = [];
    });
    render();
    document.body.appendChild(el);
    el.addEventListener("click", tourClick);
    document.addEventListener("keydown", tourKey, true);
    window.addEventListener("pagehide", tourLeave);
    tourShow(-1);
    (function loop() {
      if (!tour) return;
      tourWatch();
      if (!tour) return;
      tourPlace();
      tour.raf = requestAnimationFrame(loop);
    })();
  }
  // the page is closed or reloaded halfway: the examples must not be saved as the visitor's own
  function tourLeave(e) {
    if (!tour) return;
    if (e.persisted) return tourEnd(); // the browser keeps the page for Back: it must not come back half-undone
    tourUndo(tour);
    save();
  }
  function tourEnd(keep) {
    if (!tour) return;
    var t = tour;
    cancelAnimationFrame(t.raf);
    clearTimeout(t.typing);
    document.removeEventListener("keydown", tourKey, true);
    window.removeEventListener("pagehide", tourLeave);
    if ($("details").open) closeDetails();
    tour = null;
    t.el.remove();
    tourSeen();
    setTimeout(function () {
      var a = document.activeElement;
      if (a && a !== document.body) return;
      var tb = $("tab-" + curTab);
      if (tb) tb.focus({ preventScroll: true });
    }, 0);
    tourUndo(t, keep);
    fillShared();
    render();
    setTab(keep ? "compare" : "browse");
    window.scrollTo(0, 0);
  }
  function tourKey(e) {
    if (!tour) return;
    var typing = e.target === $("q");
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      tourEnd();
    } else if (typing && e.key === "Enter") {
      e.preventDefault();
      tourGo();
    } else if (e.key === "ArrowRight" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      tourGo();
    } else if (e.key === "ArrowLeft" && !typing && tour.i > 0) {
      e.preventDefault();
      tourBack();
    } else if (e.key === "Tab") {
      // the search field is part of the round while it is lit up
      var b = [].slice.call(tour.el.querySelectorAll("button"));
      if (tour.i === 0 || tour.i === 2) b.push($("q"));
      if (!b.length) return;
      var k = b.indexOf(document.activeElement);
      e.preventDefault();
      b[(k + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus();
    } else if (typing && e.key.length === 1) tourOwnSearch();
  }
  function tourGo() {
    if (!tour || tour.el.classList.contains("wait")) return;
    if (tour.i < 0) tourShow(0);
    else TOUR[tour.i].go();
  }
  function tourBack() {
    if (!tour || tour.el.classList.contains("wait")) return;
    var to = TOUR[tour.i].back();
    if (to >= 0) tourShow(to);
  }
  // the visitor may get ahead on their own (open the car, close the card, press a number): the tour follows
  function tourWatch() {
    var st = TOUR[tour.i],
      to = st && st.done ? st.done() : -1;
    if (to < 0) {
      var p = st && tour.el.querySelector("#tourD"),
        h = p && st.text();
      if (p && h !== tour.text) p.innerHTML = tour.text = h;
      return;
    }
    // a card closed without adding goes back to the same search, not to a new one
    tourShow(to, to === tour.i - 1 && (to === 0 || to === 2));
  }
  function tourClick(e) {
    if (!tour) return;
    var b = e.target.closest("[data-tour]");
    if (b) {
      var a = b.getAttribute("data-tour");
      if (a === "skip") tourEnd();
      else if (a === "back") tourBack();
      else tourGo();
      return;
    }
    if (tour.i < 0 || tour.el.classList.contains("wait") || e.target.closest(".tour-tip")) return;
    // a press on the lit-up control goes through to it, so the step is done in place
    var st = TOUR[tour.i];
    tour.el.style.pointerEvents = "none";
    var under = document.elementFromPoint(e.clientX, e.clientY);
    tour.el.style.pointerEvents = "";
    var ok =
      under &&
      [].concat.apply([], st.els()).some(function (x) {
        return x && x.contains(under);
      });
    if (!ok) return;
    if (!st.press) {
      if (st.go && tour.i < 5) st.go(); // one lit-up button: pressing it and «Далі» are the same
      return;
    }
    if (under.closest(".field")) {
      tourOwnSearch();
      $("q").focus();
      return;
    }
    var hit = under.closest("button") || (under.closest("li.mrow") || under).querySelector(".row");
    if (!hit || (tour.i > 5 && !hit.closest("[data-years],[data-km]"))) return;
    clearTimeout(tour.typing);
    if (tour.i > 5) tour.exSet = false; // from here on it is the visitor's own setting
    hit.click();
  }
  function tourShow(i, kept) {
    if (!tour) return;
    tour.i = i;
    tour.key = "";
    var el = tour.el;
    el.classList.remove("wait");
    if (i < 0) {
      if (el.parentNode !== document.body) document.body.appendChild(el);
      el.classList.remove("spot");
      el.innerHTML =
        '<div class="tour-dim"></div><div class="tour-hi">' +
        document.querySelector(".brand .logo").outerHTML.replace(' class="logo"', "") +
        '<h2 id="tourT">Вітаємо в Тачко<b>Метрі</b>!</h2><p id="tourD">Тут видно, скільки авто коштує насправді: не лише покупка, а й пальне, сервіс і знецінення. Знайдімо два авто й порівняймо їх.</p>' +
        '<button type="button" class="tour-go" data-tour="next">Спробувати →</button><button type="button" class="tour-skip" data-tour="skip">Пропустити</button></div>';
      el.querySelector(".tour-go").focus();
      return;
    }
    var st = TOUR[i],
      last = i === TOUR.length - 1,
      ex = tour.picks.some(function (p) {
        return p.ex;
      });
    st.enter(kept);
    // a modal card sits in the top layer, so the tour moves inside it for that step
    var host = $("details").open ? $("details") : document.body;
    if (el.parentNode !== host) host.appendChild(el);
    var bars = "";
    for (var k = 1; k <= TOUR_STEPS_N; k++) bars += "<i" + (k <= st.n ? ' class="on"' : "") + "></i>";
    tour.text = st.text();
    el.classList.add("spot");
    el.innerHTML =
      '<div class="tour-dim"></div><svg class="tour-mask" aria-hidden="true"><path/></svg><div class="tour-tip" style="visibility:hidden"><div class="tour-k">КРОК ' +
      st.n +
      " ІЗ " +
      TOUR_STEPS_N +
      '<span class="tour-bars">' +
      bars +
      "</span></div>" +
      '<h3 id="tourT">' +
      st.title +
      '</h3><p id="tourD">' +
      tour.text +
      '</p><div class="tour-nav' +
      (last ? " end" : "") +
      '">' +
      (last && !ex
        ? ""
        : '<button type="button" class="tour-skip" data-tour="skip">' +
          (last ? "Прибрати приклади" : "Пропустити") +
          "</button>") +
      (i > 0 ? '<button type="button" class="tour-back" data-tour="back">Назад</button>' : "") +
      '<button type="button" class="tour-go" data-tour="next">' +
      (last ? "Готово ✓" : "Далі →") +
      "</button></div></div>";
    tour.wantFocus = true;
    tourPlace();
  }
  // runs every frame while the tour is open: the page under it re-renders and scrolls, and the spotlight follows
  function tourPlace() {
    if (!tour || tour.i < 0) return;
    var mask = tour.el.querySelector(".tour-mask path"),
      tip = tour.el.querySelector(".tour-tip");
    if (!mask || !tip) return;
    var W = window.innerWidth,
      H = window.innerHeight,
      pad = 6,
      tw = tip.offsetWidth,
      th = tip.offsetHeight;
    // a step lights up one or more groups of elements; each group gets its own frame, and the tip hangs off the last one
    var gs = TOUR[tour.i].els();
    if (!Array.isArray(gs[0])) gs = [gs];
    var boxes = gs
      .map(function (g) {
        var rs = g
          .filter(Boolean)
          .map(function (x) {
            return x.getBoundingClientRect();
          })
          .filter(function (r) {
            return r.width > 0 && r.height > 0;
          });
        if (!rs.length) return null;
        return {
          l: Math.max(
            Math.min.apply(
              null,
              rs.map(function (r) {
                return r.left;
              })
            ) - pad,
            3
          ),
          t: Math.max(
            Math.min.apply(
              null,
              rs.map(function (r) {
                return r.top;
              })
            ) - pad,
            3
          ),
          r: Math.min(
            Math.max.apply(
              null,
              rs.map(function (r) {
                return r.right;
              })
            ) + pad,
            W - 3
          ),
          b: Math.min(
            Math.max.apply(
              null,
              rs.map(function (r) {
                return r.bottom;
              })
            ) + pad,
            H - 3
          )
        };
      })
      .filter(function (x) {
        return x && x.r > x.l && x.b > x.t;
      });
    // a target taller than the room left for the tip is framed only as far as the tip lets it show
    if (boxes.length) {
      var last = boxes[boxes.length - 1],
        room = H - th - 16 - 12,
        side = last.r + 16 + tw <= W - 8 || last.l - 16 - tw >= 8;
      if (!side && last.b > room && last.t - 16 - th < 8 && room - last.t >= 70) last.b = room;
    }
    var key =
      boxes
        .map(function (x) {
          return [x.l, x.t, x.r, x.b].map(Math.round).join(",");
        })
        .join(";") +
      "|" +
      [tw, th, W, H].join(",");
    if (key === tour.key) return;
    tour.key = key;
    var d = "M0 0H" + W + "V" + H + "H0Z",
      R = 12,
      rings = tour.el.querySelectorAll(".tour-ring");
    boxes.forEach(function (x, k) {
      var w = x.r - x.l,
        h = x.b - x.t,
        q = Math.min(R, w / 2, h / 2);
      d +=
        "M" +
        (x.l + q) +
        " " +
        x.t +
        "h" +
        (w - 2 * q) +
        "a" +
        q +
        " " +
        q +
        " 0 0 1 " +
        q +
        " " +
        q +
        "v" +
        (h - 2 * q) +
        "a" +
        q +
        " " +
        q +
        " 0 0 1 " +
        -q +
        " " +
        q +
        "h" +
        -(w - 2 * q) +
        "a" +
        q +
        " " +
        q +
        " 0 0 1 " +
        -q +
        " " +
        -q +
        "v" +
        -(h - 2 * q) +
        "a" +
        q +
        " " +
        q +
        " 0 0 1 " +
        q +
        " " +
        -q +
        "Z";
      var ring = rings[k];
      if (!ring) {
        ring = document.createElement("div");
        ring.className = "tour-ring";
        tour.el.insertBefore(ring, tip);
      }
      ring.style.left = x.l + "px";
      ring.style.top = x.t + "px";
      ring.style.width = w + "px";
      ring.style.height = h + "px";
    });
    for (var k = boxes.length; k < rings.length; k++) rings[k].remove();
    mask.setAttribute("d", d);
    if (!boxes.length) {
      tip.className = "tour-tip float";
      tip.style.left = Math.round((W - tw) / 2) + "px";
      tip.style.top = Math.round((H - th) / 2) + "px";
      tip.style.visibility = "";
      tourFocus(tip);
      return;
    }
    // inside the card the tip stays within the card's edges: Safari clips what pokes out of a dialog, even a fixed element
    var host = tour.el.parentNode,
      hb = host && host.tagName === "DIALOG" ? host.getBoundingClientRect() : null,
      L = hb ? Math.max(0, hb.left) : 0,
      Rt = hb ? Math.min(W, hb.right) : W;
    var a = boxes[boxes.length - 1],
      cx = (a.l + a.r) / 2,
      gap = 16,
      below = a.b + gap + th <= H - 8,
      above = a.t - gap - th >= 8;
    var x = Math.min(Math.max(L + 12, cx - tw / 2), Rt - tw - 12),
      y,
      cls;
    if (below) {
      y = a.b + gap;
      cls = "below";
    } else if (above) {
      y = a.t - gap - th;
      cls = "above";
    } else {
      cls = "float";
      y = Math.min(Math.max(8, a.t), H - th - 8); // a short screen: the tip goes beside the target, or over the bottom edge when there is no room at all
      if (a.r + gap + tw <= Rt - 8) x = a.r + gap;
      else if (a.l - gap - tw >= L + 8) x = a.l - gap - tw;
      else y = H - th - 12;
    }
    tip.className = "tour-tip " + cls;
    tip.style.left = Math.round(x) + "px";
    tip.style.top = Math.round(y) + "px";
    tip.style.setProperty("--ax", Math.round(Math.min(Math.max(18, cx - x - 7), tw - 32)) + "px");
    tip.style.visibility = "";
    tourFocus(tip);
  }
  function tourFocus(tip) {
    if (!tour || !tour.wantFocus) return;
    tour.wantFocus = false;
    var g = tip.querySelector(".tour-go");
    if (g) g.focus({ preventScroll: true });
  }
  $("tourAgain").addEventListener("click", function () {
    tourStart();
  });
  // ---- one car: the text and the picture «Поділитися» sends, in the sender's currency and period ----
  // a monthly sum in dollars → the chosen currency per the chosen period, rounded to 3–4 significant digits
  // uahStep: a fixed rounding in hryvnias (the headline sum, to 100 as on the model pages)
  function shareNum(usdMonth, uahStep) {
    var v = (usdMonth * 12 * RATES[cur()]) / perN(),
      a = Math.abs(v),
      step = uahStep && cur() === "UAH" ? uahStep : a >= 10000 ? 100 : a >= 1000 ? 10 : 1;
    return Math.round(v / step) * step;
  }
  function shareSum(usdMonth, uahStep) {
    var v = shareNum(usdMonth, uahStep),
      t = (v < 0 ? "−" : "") + grp(fmt(v));
    return cur() === "UAH" ? t + "\u00A0грн" : CUR_SYM[cur()] + t;
  }
  // hryvnias, from dollars (the default message's monthly sum)
  function uah(usd, step) {
    var v = usd * RATES.UAH;
    if (step) v = Math.round(v / step) * step;
    return (v < 0 ? "−" : "") + grp(fmt(v)) + "\u00A0грн";
  }
  // at the mileage in the settings, as the card; parts below zero count as zero (as on the model pages)
  function monthOf(c) {
    var km = Math.max(+state.shared.km || 0, 0),
      x = calc(c, km),
      mo = function (k) {
        return Math.max(x[k], 0) / 12;
      };
    return {
      c: c,
      km: km,
      x: x,
      month: x.total / 12,
      pocket: mo("energy") + mo("svc") + mo("fees"),
      hidden: mo("depYr") + mo("opp") + mo("extra"),
      mo: mo
    };
  }
  function kmLine(km) {
    return grp(fmt(km)) + "\u00A0км на рік, ≈\u00A0" + Math.round(km / 365) + "\u00A0км на день";
  }

  // ---- installable app: offline copy (sw.js), «Встановити застосунок» ----
  (function () {
    var nav = window.navigator,
      mm = window.matchMedia,
      standalone = (mm && mm("(display-mode: standalone)").matches) || nav.standalone === true,
      ios = /iPhone|iPad|iPod/.test(nav.userAgent || "") || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1),
      ffAndroid = /Android/.test(nav.userAgent || "") && /Firefox\//.test(nav.userAgent || ""),
      hint = $("installHint"),
      prompted = null; // Chrome's install offer, kept until the button is pressed
    function installBtns(on) {
      document.querySelectorAll("[data-install]").forEach(function (b) {
        b.hidden = !on;
      });
      document.body.classList.toggle("caninstall", on); // makes room for the button next to the logo on phones
    }
    function hintOpen(on, from) {
      if (!hint) return;
      hint.hidden = !on;
      document.querySelectorAll("[data-install]").forEach(function (b) {
        b.setAttribute("aria-expanded", on ? "true" : "false");
      });
      if (on) hint.from = from;
      else if (from === true && hint.from) hint.from.focus({ preventScroll: true });
    }
    if ("serviceWorker" in nav && /^https?:$/.test(location.protocol))
      window.addEventListener("load", function () {
        nav.serviceWorker.register("sw.js").catch(function () {});
      });
    if (standalone) {
      // Firefox on Android shares storage between the app and its tabs: the mark hides the button there
      try {
        localStorage.setItem("car-true-cost-v4-app", "1");
      } catch (e) {}
      return;
    }
    // Android and desktop Chrome/Edge offer to install themselves; the button shows that offer when asked
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      prompted = e;
      installBtns(true);
    });
    window.addEventListener("appinstalled", function () {
      prompted = null;
      installBtns(false);
      hintOpen(false);
      if (window.goatcounter && window.goatcounter.count)
        window.goatcounter.count({ path: "app-installed", title: "Застосунок встановлено", event: true });
    });
    // iPhone, iPad and Firefox on Android make no install offer: the button opens a short how-to instead
    var hadApp = false;
    try {
      hadApp = !!localStorage.getItem("car-true-cost-v4-app");
    } catch (e) {}
    if ((ios || (ffAndroid && !hadApp)) && hint) {
      hint.classList.add(ios ? "for-ios" : "for-ff");
      // Safari 26 and later hide «Поширити» in its compact layout (the default): 26 in «•••», 27 in the ≡ page menu.
      // Chrome, Firefox and Edge on iPhone keep it in the address bar, so they get no extra line.
      var sv = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(nav.userAgent || "")
        ? null
        : /Version\/(\d+)/.exec(nav.userAgent || "");
      if (ios && sv && +sv[1] >= 26) $(+sv[1] >= 27 ? "instIos27" : "instIos26").hidden = false;
      installBtns(true);
    }
    function install(b) {
      if (prompted) {
        var p = prompted;
        prompted = null;
        p.prompt();
        p.userChoice
          .then(function (r) {
            if (r && r.outcome === "accepted") installBtns(false);
          })
          .catch(function () {});
        installBtns(false); // Chrome offers again later if this time was declined
        return;
      }
      hintOpen(hint.hidden, b);
    }
    document.querySelectorAll("[data-install]").forEach(function (b) {
      b.addEventListener("click", function () {
        install(b);
      });
    });
    if (hint) {
      hint.querySelector(".insthx").addEventListener("click", function () {
        hintOpen(false, true);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !hint.hidden) hintOpen(false, true);
      });
      document.addEventListener("click", function (e) {
        if (!hint.hidden && !hint.contains(e.target) && !e.target.closest("[data-install]")) hintOpen(false);
      });
    }
  })();
  // the tests (tests/lib/model.js) read the model through this hook; on the site nothing sets it, so it does nothing
  if (window.__TM_TEST__)
    window.__TM_TEST__({
      calc: calc,
      applyBackendDefaults: applyBackendDefaults,
      initDefaults: initDefaults,
      DEFAULTS: DEFAULTS,
      state: function () {
        return state;
      },
      nowYear: function () {
        return NOW_YEAR;
      },
      law: function () {
        return LAW;
      },
      rates: function () {
        return RATES;
      },
      osagoUsd: osagoUsd,
      modelSlug: modelSlug,
      brandSlug: brandSlug,
      brandFull: brandFull,
      modelPageUrl: modelPageUrl,
      shareCarText: shareCarText
    });
})();
