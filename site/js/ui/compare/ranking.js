// The first panel of the comparison: the cars from the best one with a bar of what each cost is made of.
import { classLabel } from "../../data/labels.js";
import { COST_PARTS } from "../../logic/cost.js";
import { costOf, starredCars, state } from "../../store.js";
import { carIcon } from "../car-icon.js";
import { fuelHtml, removeButton, tagPills } from "../car-html.js";
import { colorChip, COST_PART_VIEW, costBar } from "../cost-parts.js";
import { $, helpButton, onPress } from "../dom.js";
import { money, periodMoney, perPeriodSuffix, perPeriodText, priceText } from "../money.js";
import { fuelName, fullName, performanceText } from "../names.js";
import { comparisonOrder } from "../sort.js";
import { escapeHtml } from "../text.js";
import { render } from "../view.js";

const PAGE = 30;
const SMALLEST_DIFFERENCE = 0.5; // dollars a year
let shownCount = PAGE;

const tag = (html, className = "tag") => (html ? `<span class="${className}">${html}</span>` : "");

function rowHtml(car, { lowest, highest }) {
  const cost = costOf(car);
  const { total, perKm } = cost;
  const extra = total - lowest;
  const difference =
    extra < SMALLEST_DIFFERENCE
      ? '<b class="low">Найдешевше</b>'
      : `+${periodMoney(extra)}${perPeriodSuffix()} до найдешевшого`;
  const bar = costBar(cost, (_, text) => `${fullName(car)}\n${text}`);
  return (
    `<button type="button" class="rrow${car.id === state.carId ? " editing" : ""}" data-edit="${escapeHtml(car.id)}">` +
    `<span class="nm">${carIcon(car)}${escapeHtml(car.name)}<span class="yr">${car.year}</span>` +
    tag(classLabel(car)) +
    tag(fuelHtml(car.fuel, fuelName(car))) +
    tag(performanceText(car), "tag perf") +
    `${tagPills(car.tags)}</span>` +
    `<span class="amt">${periodMoney(total)}${perKm === null ? "" : `<small>${money(perKm, 2)}/км</small>`}</span>` +
    removeButton(car, "span") +
    `<span class="rbar" style="width:${((total / highest) * 100).toFixed(2)}%">${bar}</span>` +
    `<span class="diff"><span class="pr">${priceText(car)} покупка</span><span>${difference}</span></span></button>`
  );
}

function moreHtml(count) {
  if (count > shownCount) {
    const next = Math.min(PAGE, count - shownCount);
    return `Показано ${shownCount} з ${count}. <button type="button" data-rank-count="${shownCount + PAGE}">Показати ще ${next}</button>`;
  }
  return shownCount > PAGE && count > PAGE
    ? `<button type="button" data-rank-count="${PAGE}">Показати менше</button>`
    : "";
}

function legendRow(part) {
  const { name, help } = COST_PART_VIEW[part];
  return `<li>${colorChip(part)}<span>${name}${helpButton(help)}</span></li>`;
}

export function drawRanking() {
  const cars = starredCars().sort(comparisonOrder());
  const totals = cars.map((car) => costOf(car).total);
  const limits = { lowest: Math.min(...totals), highest: Math.max(...totals) };
  $("cmpHead").textContent = `Вартість ${perPeriodText()}`;
  $("rank").innerHTML = cars
    .slice(0, shownCount)
    .map((car) => rowHtml(car, limits))
    .join("");
  $("rankMore").innerHTML = moreHtml(cars.length);
  $("segLegend").innerHTML = COST_PARTS.map(legendRow).join("");
}

export function initRanking() {
  onPress("[data-rank-count]", ({ dataset }) => {
    shownCount = Number(dataset.rankCount);
    render();
  });
}
