// The «Налаштування» tab. A setting stands in a box with data-field="<key>"; a button with data-setting and data-value sets it,
// also on the comparison, which has the same buttons for the years and the mileage.
import type { Currency, SettingKey } from "../../types.ts";
import { THOUSAND } from "../../logic/numbers.ts";
import {
  changeSettings,
  currencyRate,
  defaults,
  KM_MAX,
  MONEY_SETTINGS,
  type Period,
  resetState,
  state
} from "../../store.ts";
import { closeCard, isCardOpen } from "../card/card.ts";
import { showFirstPage } from "../catalog/page.ts";
import { setSearch } from "../catalog/search-box.ts";
import { forgetProfiles } from "../compare/profile-chart.ts";
import { $, onPress, type Timer } from "../dom.ts";
import { cancelConfirmation, confirmPress, say } from "../feedback.ts";
import { money, toCurrency } from "../money.ts";
import { isTabOpen } from "../tabs.ts";
import { formatNumber, monthText, plainNumber, plural, yearsText } from "../text.ts";
import { onRender, render } from "../view.ts";
import { initNumberFields, readNumber, writeNumber } from "./number-field.ts";
import { drawSliders } from "./sliders.ts";
import { drawUnits } from "./units.ts";

const FUEL_PRICES: SettingKey[] = ["fuelPrice", "dieselPrice", "lpgPrice", "elecPrice", "pubPrice"];
const SLIDERS: SettingKey[] = ["cityShare", "homeShare", "phevEl"];
const NUMBERS: SettingKey[] = ["km", "parkMonth", ...FUEL_PRICES];

const boxOf = (key: SettingKey) => document.querySelector(`[data-field="${key}"]`)!;

function setSetting(key: SettingKey, value: number) {
  changeSettings({ [key]: value });
  replacedMileageNote = "";
}

/** How many digits after the comma a sum has: a price of a litre needs more in dollars, a monthly sum needs no kopecks. */
function decimalsOf(key: SettingKey) {
  const isHryvnia = state.currency === "UAH";
  if (key === "parkMonth") return isHryvnia ? 0 : 2;
  return isHryvnia ? 2 : 3;
}

// ---- usual values ----

const SMALLEST_CHANGE = 1e-9; // a sum loses this much on its way to another currency and back
const isUsual = (key: SettingKey) => Math.abs(state.settings[key] - defaults.settings[key]) < SMALLEST_CHANGE;

/** What a press on «Стандарт» brings back. */
function usualText(key: SettingKey) {
  const value = defaults.settings[key];
  const button = boxOf(key).querySelector(`[data-setting][data-value="${value}"]`);
  const texts: Partial<Record<SettingKey, () => string>> = {
    years: () => yearsText(value),
    km: () => `${formatNumber(value)} км`,
    night: () => (value ? "так" : "ні"),
    homeShare: () => `${value}% вдома`,
    cityShare: () => `${value}% місто`,
    phevEl: () => "рахувати для кожного авто"
  };
  if (texts[key]) return texts[key]();
  return MONEY_SETTINGS.includes(key) ? money(value, decimalsOf(key)) : button!.textContent;
}

function drawReturnButton(box: Element, key: SettingKey) {
  const isChanged = !isUsual(key);
  let button = box.querySelector<HTMLButtonElement>(".defb");
  if (!isChanged) return button?.remove();
  if (!button) {
    button = Object.assign(document.createElement("button"), { type: "button", className: "defb" });
    button.dataset.def = key;
    box.append(button);
  }
  button.textContent = `↺ Стандарт: ${usualText(key)}`;
}

// ---- buttons ----

function drawChoices() {
  for (const button of document.querySelectorAll<HTMLElement>("[data-setting]")) {
    const { setting, value } = button.dataset;
    button.setAttribute("aria-pressed", String(Number(value) === state.settings[setting as SettingKey]));
  }
  for (const button of document.querySelectorAll<HTMLElement>("[data-currency]"))
    button.setAttribute("aria-pressed", String(button.dataset.currency === state.currency));
  for (const button of document.querySelectorAll<HTMLElement>("[data-period]"))
    button.setAttribute("aria-pressed", String(button.dataset.period === state.period));
  // the mark under the chosen button slides, so the CSS needs its place and how many there are
  for (const group of document.querySelectorAll<HTMLElement>(".tgl")) {
    const buttons = [...group.children];
    group.style.setProperty("--n", String(buttons.length));
    group.style.setProperty(
      "--i",
      String(buttons.findIndex((button) => button.getAttribute("aria-pressed") === "true"))
    );
  }
}

/** A mileage of one's own is one more button on the comparison; a press opens the settings, where it is typed. */
function drawOwnMileage() {
  const { km } = state.settings;
  const isOwn = !$("cmpBar").querySelector(`[data-setting="km"][data-value="${km}"]`);
  const button = $("kmOwn");
  button.hidden = !isOwn;
  button.textContent = plainNumber(Number((km / THOUSAND).toFixed(1)));
  button.setAttribute("aria-label", `Свій пробіг: ${formatNumber(km)} км на рік, змінити`);
}

// ---- number fields ----

/** A sum is shown in the chosen currency. */
function shownNumber(key: SettingKey) {
  const value = state.settings[key];
  return MONEY_SETTINGS.includes(key) ? Number(toCurrency(value).toFixed(decimalsOf(key))) : value;
}

const toSetting = (key: SettingKey, number: number) =>
  MONEY_SETTINGS.includes(key) ? number / currencyRate() : number;

let replacedMileageNote = ""; // why the mileage went back to the usual one; shown until the next change

/** Why the typed mileage cannot be counted, or "". */
function mileageProblem() {
  const { value } = $<HTMLInputElement>("km");
  if (/^\s*[-−–]/.test(value)) return "Пробіг не може бути меншим за 0.";
  return readNumber(value) > KM_MAX ? `Найбільше — ${formatNumber(KM_MAX)} км на рік.` : "";
}

const TOO_BIG = 4; // times the usual price: most likely a lost comma or a digit too many

function bigPriceNote(key: SettingKey) {
  const times = state.settings[key] / defaults.settings[key];
  if (key === "km" || times < TOO_BIG) return "";
  const count = Math.round(times);
  return `Це в ${count} ${plural(count, ["раз", "рази", "разів"])} більше за звичайне (${usualText(key)}). Перевірте кому.`;
}

function drawFieldNote(key: SettingKey) {
  const box = boxOf(key);
  const problem = key === "km" ? mileageProblem() : "";
  const mileageNote = key === "km" ? replacedMileageNote : "";
  const text = problem ? `${problem} Рахуємо стандартні ${usualText(key)}.` : mileageNote || bigPriceNote(key);
  box.classList.toggle("numbad", Boolean(problem || mileageNote));
  $(key).setAttribute("aria-invalid", String(Boolean(problem)));
  let note = box.querySelector<HTMLElement>(".numwarn");
  if (!text) return note?.remove();
  if (!note) {
    note = Object.assign(document.createElement("p"), { className: "numwarn" });
    note.setAttribute("role", "status");
    box.append(note);
  }
  note.textContent = text;
}

function drawNumber(key: SettingKey) {
  const field = $<HTMLInputElement>(key);
  if (document.activeElement !== field) field.value = writeNumber(shownNumber(key));
  drawFieldNote(key);
}

function typeNumber(key: SettingKey) {
  const number = readNumber($<HTMLInputElement>(key).value);
  // a field that is being cleared keeps the old value until a number is there
  if (key === "km" && mileageProblem()) setSetting(key, defaults.settings.km);
  else if (!Number.isNaN(number)) setSetting(key, toSetting(key, number));
  render();
}

function leaveNumber(key: SettingKey) {
  const problem = key === "km" && mileageProblem();
  if (problem) replacedMileageNote = `${problem} Поставили стандартні ${usualText(key)}.`;
  drawNumber(key);
}

function initNumbers() {
  initNumberFields();
  for (const key of NUMBERS) {
    $(key).addEventListener("input", () => typeNumber(key));
    $(key).addEventListener("blur", () => leaveNumber(key));
  }
}

// ---- «Скинути все» ----

const RESET_CONFIRM_TIME = 4000; // ms
let resetTimer: Timer | null = null;

function initReset() {
  const button = $("reset");
  const usualHtml = button.innerHTML;
  const disarm = () => {
    clearTimeout(resetTimer!);
    resetTimer = null;
    button.innerHTML = usualHtml;
    button.classList.remove("armed");
  };
  button.addEventListener("click", () => {
    if (!resetTimer) {
      cancelConfirmation(button);
      button.textContent = "Точно? Натисніть ще раз";
      button.classList.add("armed");
      say(button.textContent, button);
      resetTimer = setTimeout(disarm, RESET_CONFIRM_TIME);
      return;
    }
    disarm();
    resetEverything();
    confirmPress(button, "Скинуто");
  });
}

function resetEverything() {
  resetState();
  setSearch("");
  showFirstPage();
  forgetProfiles();
  if (isCardOpen()) closeCard();
  render();
}

// ---- the whole tab ----

function drawPriceSummary() {
  const changed = FUEL_PRICES.filter((key) => !isUsual(key)).length;
  $("priceSum").textContent = changed
    ? `Змінено цін: ${changed}.`
    : `Ціни в Україні на ${monthText(defaults.pricesDate)}. Змініть, якщо платите інакше.`;
}

function drawSettings() {
  drawChoices();
  drawOwnMileage();
  if (!isTabOpen("settings")) return;
  const keys = [...document.querySelectorAll<HTMLElement>("[data-field]")].map(
    (box) => box.dataset.field as SettingKey
  );
  NUMBERS.forEach(drawNumber);
  drawSliders();
  drawUnits();
  $<HTMLInputElement>("night").checked = Boolean(state.settings.night);
  for (const key of keys) drawReturnButton(boxOf(key), key);
  $("reset").classList.toggle("hasch", !keys.every(isUsual));
  drawPriceSummary();
}

export function initSettings() {
  initNumbers();
  initReset();
  const changeAndRender = (key: SettingKey, value: number) => {
    setSetting(key, value);
    if (key === "km") $<HTMLInputElement>("km").value = writeNumber(value); // a wrong number must not stay in the field
    render();
  };
  onPress("[data-setting]", ({ dataset }) => changeAndRender(dataset.setting as SettingKey, Number(dataset.value)));
  onPress("[data-def]", ({ dataset }) => {
    const key = dataset.def as SettingKey;
    changeAndRender(key, defaults.settings[key]);
  });
  onPress("[data-period]", ({ dataset }) => {
    state.period = dataset.period as Period;
    render();
  });
  onPress("[data-currency]", ({ dataset }) => {
    state.currency = dataset.currency as Currency;
    state.filter.price = []; // the price bands are round sums of each currency
    render();
  });
  for (const key of SLIDERS)
    $(key).addEventListener("input", () => changeAndRender(key, Number($<HTMLInputElement>(key).value)));
  $("night").addEventListener("change", () => changeAndRender("night", Number($<HTMLInputElement>("night").checked)));
  onRender(drawSettings);
}
