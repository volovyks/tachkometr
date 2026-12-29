// The types every layer shares: a car of the catalog, the settings and tariffs of defaults.json, the filters.
// Types of one file stand in that file. Nothing here reaches the browser.

export type Fuel = "petrol" | "diesel" | "lpg" | "hybrid" | "phev" | "ev";
export type Body = "suv" | "sedan" | "hatch" | "liftback" | "wagon" | "mpv" | "pickup" | "coupe";
/** "offroad" stands only with the bodies "suv" and "pickup". */
export type Size = "small" | "compact" | "mid" | "large" | "offroad";
export type Drive = "FWD" | "RWD" | "AWD";
export type Gearbox = "manual" | "auto" | "robot" | "cvt" | "none";
export type RangeStandard = "WLTP" | "EPA" | "CLTC" | "NEDC";

/** A version of a car, as data/cars.ts reads it. A number the catalog does not know is 0, a text is "". Sums are in dollars. */
export interface Car {
  id: string;
  name: string;
  brand: string;
  model: string;
  generation: string;
  modification: string;
  fuel: Fuel;
  body: Body;
  size: Size;
  drive: Drive | "";
  gearbox: Gearbox | "";
  engine: string;
  rangeStandard: RangeStandard | "";
  /** Search ids on AUTO.RIA: "brand.model.generation;generation" */
  ria: string;
  note: string;

  year: number;
  price: number;
  /** In a showroom; 0 when it is not sold new. */
  newPrice: number;
  /** Percent a year. */
  depreciation: number;
  /** Per 100 km: litres, or kWh for an electric car. */
  use: number;
  /** A plug-in hybrid: kWh per 100 km, and the percent of its distance on electricity. */
  electricUse: number;
  electricShare: number;
  repairs: number;
  engineCc: number;
  /** The luxury tax is paid up to this age; 0: never. */
  luxTaxMaxAge: number;
  hp: number;
  /** Seconds from 0 to 100 km/h. */
  acceleration: number;
  battery: number;
  range: number;
  officialRange: number;
  clearance: number;
  seats: number;
  lengthM: number;

  /** Checked against listings. */
  priceChecked: boolean;
  /** Use, repairs and depreciation are by class, not by hand. */
  estimated: boolean;
  priceNote: string;

  // what the visitor did with it
  starred: boolean;
  tags: string[];
}

export type Currency = "USD" | "EUR" | "UAH";
export type Rates = Record<Currency, number>;

/** What a visitor can change. The names are saved in browsers: never rename them. */
export interface Settings {
  km: number;
  years: number;
  fuelPrice: number;
  dieselPrice: number;
  lpgPrice: number;
  elecPrice: number;
  pubPrice: number;
  homeShare: number;
  cityShare: number;
  /** SERVICE, LPG, NIGHT_TARIFF and CASCO in logic/cost.ts */
  svcMode: number;
  gbo: number;
  night: number;
  kasko: number;
  parkMonth: number;
  /** Percent; -1 until the visitor sets it. */
  phevEl: number;
}
export type SettingKey = keyof Settings;

/** Prices and rates that are the same for everyone: docs/updating-data.md. */
interface TariffsInFile {
  depositPct: number;
  buyingCost: number;
  buyingCostEv: number;
  usualKm: number;
  mileageLossPct: number;
  repairsFactor: number;
  scrapValue: number;
  lpgKitCost: number;
  lpgKitCostDI: number;
  lpgKitService: number;
  lpgExtraUsePct: number;
  newCarLossPct: number;
  nightPriceFactor: number;
  phevRealFactor: number;
  cascoMini: number;
  cascoFullPct: number;
  repairsGrowth: number;
  repairsGrowthEv: number;
  repairsPremiumFactor: number;
  sellingPct: number;
  pensionLevyPct: number[];
  evExtraUsePct: number;
  dieselExtraUsePct: number;
  servicing: Record<Size | "evSmall" | "evCompact" | "evMid" | "evLarge", number> & {
    premium: number;
    premiumEv: number;
    diesel: number;
    hybrid: number;
    bigEngine: number;
    bigEngineCc: number;
    premiumBrands: string[];
  };
  osagoUah: Record<"uptoCc1600" | "uptoCc2000" | "uptoCc3000" | "overCc3000" | "ev", number>;
}

export interface Tariffs extends TariffsInFile {
  luxTax: number;
  pensionUah: number[];
  uahRate: number;
  year: number;
}

/** defaults.json; data/schema.json checks the file itself. */
export interface DefaultsFile {
  updated: string;
  pricesDate: string;
  pricesNote: string;
  settings: Omit<Settings, "phevEl">;
  tariffs: TariffsInFile;
  law: {
    luxListYear: number;
    luxTaxUah: number;
    pensionLivingWages: number[];
    byYear: Record<string, { livingWageUah: number; minWageUah: number }>;
  };
  currency: { default: Currency; rates: Rates; note: string };
  feedbackUrl: string;
  popularity: Record<string, number>;
}

/** defaults.json as the site uses it: data/defaults.ts. */
export interface Defaults {
  settings: Settings;
  tariffs: Tariffs;
  luxuryTax: { uah: number; listYear: number };
  currency: Currency;
  rates: Rates;
  ratesNote: string;
  pricesDate: string;
  pricesNote: string;
  /** The rating page is for the year after the prices. */
  ratingYear: number;
  feedbackUrl: string;
  popularity: Record<string, number>;
}
