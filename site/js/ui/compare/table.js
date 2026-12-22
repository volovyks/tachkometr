// «Детально про кожне авто»: the figures of every car side by side, the best in each row in green.
import { classLabel, DRIVES } from "../../data/labels.js";
import { COST_PARTS, MONTHS_IN_YEAR } from "../../logic/cost.js";
import { costOf, starredCars } from "../../store.js";
import { carIcon } from "../car-icon.js";
import { COST_PART_VIEW } from "../cost-parts.js";
import { $ } from "../dom.js";
import { isMonthly, money, perPeriod, perPeriodText, priceText } from "../money.js";
import { fullName, modelYearName } from "../names.js";
import { comparisonOrder } from "../sort.js";
import { DASH, escapeHtml, plainNumber } from "../text.js";

const WIDE_TABLE = 3; // more cars do not fit a screen

const sums = (name, numberOf, best = "low", shortName) => ({
  name,
  shortName,
  numberOf,
  best,
  textOf: (value) => money(value)
});

/** unit: after the number; a car without the figure gets a dash. */
const figures = (name, key, unit, best) => ({
  name,
  numberOf: (car) => car[key],
  textOf: (value) => (value > 0 ? `${plainNumber(value)}${unit}` : DASH),
  best
});

/** A row is { name, numberOf(car), textOf(value, car), best: "low" | "high" }; a row with only a name is a heading. */
const rows = () => [
  { name: "Гроші" },
  sums(`Вартість ${perPeriodText()}`, (car) => perPeriod(costOf(car).total)),
  isMonthly()
    ? sums("На рік", (car) => costOf(car).total)
    : sums("На місяць", (car) => costOf(car).total / MONTHS_IN_YEAR),
  { ...sums("Ціна зараз", (car) => car.price), textOf: (_, car) => priceText(car) },
  sums("Ціна при продажу", (car) => costOf(car).endValue, "high"),
  { name: "З чого складається, на рік" },
  ...COST_PARTS.map((part) => {
    const { name, shortName } = COST_PART_VIEW[part];
    return sums(name, (car) => costOf(car)[part], "low", shortName);
  }),
  { name: "Авто" },
  { name: "Привід", numberOf: (car) => DRIVES[car.drive], textOf: (value) => value ?? DASH, isText: true },
  figures("Потужність", "hp", " к.с.", "high"),
  figures("0–100 км/год", "acceleration", " с", "low"),
  figures("Запас ходу", "range", " км", "high"),
  figures("Кліренс", "clearance", " мм", "high"),
  figures("Місць", "seats", "", "high")
];

/** Nothing is the best when all the cars are equal or only one has the figure. */
function bestOf(values, best) {
  const known = values.filter((value) => best && value !== 0);
  const [lowest, highest] = [Math.min(...known), Math.max(...known)];
  if (known.length < 2 || lowest === highest) return null;
  return best === "low" ? lowest : highest;
}

function headHtml(cars) {
  const cell = (car) =>
    `<th>${carIcon(car)}<button type="button" class="nm" data-select="${escapeHtml(car.id)}" title="${escapeHtml(fullName(car))}">${escapeHtml(modelYearName(car))}</button>` +
    `<small>${escapeHtml(car.modification || classLabel(car))}</small></th>`;
  return `<tr><th><span class="sr">Параметр</span></th>${cars.map(cell).join("")}</tr>`;
}

function rowHtml({ name, shortName, numberOf, textOf, best, isText }, cars) {
  if (!numberOf) return `<tr class="sec"><td colspan="${cars.length + 1}"><span>${name}</span></td></tr>`;
  const values = cars.map(numberOf);
  const bestValue = bestOf(values, best);
  const cell = (value, i) => {
    const className = isText ? "txt" : value === bestValue ? "best" : "";
    return `<td${className && ` class="${className}"`}>${textOf(value, cars[i])}</td>`;
  };
  const nameHtml = shortName ? `<span class="lnm">${name}</span><span class="snm">${shortName}</span>` : name;
  return `<tr><td>${nameHtml}</td>${values.map(cell).join("")}</tr>`;
}

// ---- a table wider than the screen: the edge fades and a line says how many cars are still to the right ----

const HIDDEN_FROM = 24; // px; a column seen less than this counts as hidden
const SCROLL_END = 4;

function showWhatIsHidden() {
  const wrap = document.querySelector("#starCmp .cmpwrap");
  if (!wrap?.clientWidth) return; // the section is folded
  const { right } = wrap.getBoundingClientRect();
  const columns = [...wrap.querySelectorAll("thead th:not(:first-child)")];
  const hidden = columns.filter((column) => column.getBoundingClientRect().left + HIDDEN_FROM > right).length;
  wrap.classList.toggle("more", wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - SCROLL_END);
  const hint = document.querySelector("#starCmp .cmpmore");
  hint.hidden = !hidden;
  hint.textContent = hidden ? `Гортайте таблицю вбік: ще ${hidden} авто →` : "";
}

const sizeObserver = new ResizeObserver(showWhatIsHidden); // also when the folded section opens

export function drawTable() {
  const cars = starredCars().sort(comparisonOrder());
  const scrollHint = cars.length > WIDE_TABLE ? "; таблицю можна гортати вбік." : ".";
  $("starSub").textContent = `Зеленим — найкраще в рядку. Натисніть на назву, щоб відкрити авто${scrollHint}`;
  const columns = "<col>".repeat(cars.length + 1);
  const body = rows().map((row) => rowHtml(row, cars));
  $("starCmp").innerHTML =
    `<p class="cmpmore" hidden></p><div class="cmpwrap"><table class="cmp"><colgroup>${columns}</colgroup>` +
    `<thead>${headHtml(cars)}</thead><tbody>${body.join("")}</tbody></table></div>`;
  const wrap = $("starCmp").querySelector(".cmpwrap");
  wrap.addEventListener("scroll", showWhatIsHidden, { passive: true });
  sizeObserver.disconnect();
  sizeObserver.observe(wrap);
  showWhatIsHidden();
}
