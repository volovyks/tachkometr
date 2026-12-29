// The notes behind the «?» buttons: a topic, its text and the section of «Як ми рахуємо» that says more.
// {names} stand for numbers from examples.ts. A text that depends on the open car is a function.
import type { Car } from "../types.ts";
import { RANGE_STANDARDS } from "../data/labels.ts";
import { WINTER_LOSS_PCT, winterRange } from "./range.ts";

export interface HelpNote {
  text: string | ((car: Car) => string);
  section?: string;
}

function rangeText(car: Car) {
  const { range, officialRange, rangeStandard } = car;
  const cycle = rangeStandard ? ` за ${rangeStandard} (${RANGE_STANDARDS[rangeStandard]})` : "";
  const official = officialRange > 0 ? `${officialRange} км — офіційно${cycle}. ` : "";
  return `${official}${range} км — насправді, місто й траса за помірної погоди. ❄ ${winterRange(car)} км — узимку, приблизно на ${WINTER_LOSS_PCT}% менше. Зі зношеною батареєю всі цифри нижчі.`;
}

export const HELP = {
  total: {
    text: "Скільки грошей авто забирає у вас за рік, з усіма витратами й втратою ціни. {yearCost} на рік — це ≈{monthCost} на місяць.",
    section: "what"
  },
  energy: {
    text: "Ваш пробіг × витрата × ціна. Наприклад, {km} км × {fuelUse} л на 100 км × {fuelPrice} ≈ {fuelCost} на рік.",
    section: "fuel"
  },
  energyEv: {
    text: "Ваш пробіг × споживання × ціна кВт·год, із втратами при зарядці й обігрівом узимку. У плагін-гібрида ще й бензин.",
    section: "charge"
  },
  cons: {
    text: "Витрата на 100 км, порівну місто й траса. Якщо внизу розбивки вартості сказано, що витрату оцінено, цифру пораховано за двигуном, а не взято з паспорта.",
    section: "fuel"
  },
  svc: {
    text: "Планове ТО, ремонти, шини й обслуговування ГБО, якщо воно є. Залежить від авто, його віку, пробігу й того, де ви обслуговуєтесь.",
    section: "maint"
  },
  fees: {
    text: "«Автоцивілка», КАСКО, якщо обрано, податок на розкіш, паркування, мийка й штрафи.",
    section: "ins"
  },
  dep: {
    text: "На скільки авто подешевшає, поки ви ним їздите. Купили за {price}, через {years} продали за {soldFor}: це {lostPerYear} на рік.",
    section: "dep"
  },
  opp: {
    text: "Дохід, який гроші принесли б на депозиті під {depositPct}% зі складним відсотком, якби ви не купили авто. За {price} через {years} це ≈{lostIncomeInAll}, або ≈{lostIncome} на рік.",
    section: "opp"
  },
  extra: {
    text: "Переоформлення, перевірка й дрібний ремонт при купівлі, пенсійний збір для нового авто, знижка покупцеві при продажі. Поділено на роки володіння.",
    section: "total"
  },
  park: {
    text: "Стоянка, мийка, платні парковки, штрафи й дрібниці, на місяць. Сума однакова для всіх авто.",
    section: "total"
  },
  km: {
    text: "Від пробігу залежать пальне, шини, ТО, ремонти й те, як швидко авто дешевшає.",
    section: "km"
  },
  city: {
    text: "У місті бензинове чи дизельне авто витрачає до {cityPct}% більше, на трасі до {highwayPct}% менше. Гібрид і електромобіль навпаки: у місті економніші.",
    section: "fuel"
  },
  svcMode: {
    text: "СТО — базові ціни. Дилер: ТО ×{dealerServicing}, ремонти ×{dealerRepairs}. Власноруч: ТО ×{selfServicing}, лише запчастини й олива, ремонти ×{selfRepairs}, бо складне все одно роблять на СТО.",
    section: "maint"
  },
  gbo: {
    text: "«Вже стоїть»: дешевший газ і обслуговування. «Поставлю»: ще й установка ≈{lpgKit}, для безпосереднього вприскування ≈{lpgKitDI}. На дизелі, гібриди й електромобілі не впливає.",
    section: "gbo"
  },
  years: {
    text: "Що довше їздите, то менше на рік припадає знецінення й разових витрат, але ремонти з віком дорожчають.",
    section: "dep"
  },
  charge: {
    text: "Удома електрика в кілька разів дешевша, ніж на швидких станціях, а вночі ще дешевша. Зараз удома {homePct}%.",
    section: "charge"
  },
  phevEl: {
    text: "Решту кілометрів плагін-гібрид їде на бензині. Поки ви не задали свого числа, рахуємо для кожного авто окремо: за його запасом ходу, вашим пробігом і однією зарядкою на день.",
    section: "charge"
  },
  radar: {
    text: "Що далі точка від центру, то краще: 50% означає, що половина авто каталогу гірші. Торкніться малого профілю, щоб додати його на великий графік (до 3), або точки, щоб побачити число."
  },
  payback: {
    text: "Скільки грошей ви віддали за авто на кожен момент: спершу ціна покупки, далі щорічні витрати. Де лінії перетинаються, дорожче авто окупилося. Остання точка — після продажу: стільки авто коштувало насправді."
  },
  kasko: {
    text: "Необов’язкова страховка вашого авто. Міні ≈{cascoMini} на рік: крадіжка, повне знищення, стихія. Повне ≈{cascoFullPct}% ціни авто на рік.",
    section: "ins"
  },
  range: { text: rangeText, section: "range" }
} satisfies Record<string, HelpNote>;

export type HelpTopic = keyof typeof HELP;
