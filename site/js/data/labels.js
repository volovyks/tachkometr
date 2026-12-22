// Ukrainian names of the codes used in the catalog, in the order the filters show them.

export const FUELS = {
  petrol: "Бензин",
  diesel: "Дизель",
  lpg: "Газ",
  hybrid: "Гібрид",
  phev: "Плагін-гібрид",
  ev: "Електро"
};

export const BODIES = {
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

export const SIZES = { small: "Малий", compact: "Компактний", mid: "Середній", large: "Великий" };
const COUPE_SIZES = { small: "Мале", compact: "Компактне", mid: "Середнє", large: "Велике" }; // «купе» is neuter

export const GEARBOXES = {
  manual: "Механіка",
  auto: "Автомат",
  robot: "Робот",
  cvt: "Варіатор",
  none: "Без коробки (редуктор)"
};

export const DRIVES = { FWD: "передній", RWD: "задній", AWD: "повний" };

export const RANGE_STANDARDS = {
  WLTP: "європейський лабораторний цикл",
  EPA: "американський цикл, найближчий до реального",
  CLTC: "китайський цикл, найоптимістичніший",
  NEDC: "старий європейський цикл, дуже оптимістичний"
};

/** «Компактний кросовер», «Мале купе», «Позашляховик». */
export function classLabel({ body, size }) {
  if (body === "suv" && size === "offroad") return BODIES.offroad;
  if (body === "pickup" && size === "large") return "Повнорозмірний пікап";
  if (body === "pickup" && size === "offroad") return "Позашляховий пікап";
  if (body === "coupe" && size === "small") return "Малий родстер";
  return `${(body === "coupe" ? COUPE_SIZES : SIZES)[size]} ${BODIES[body].toLowerCase()}`;
}
