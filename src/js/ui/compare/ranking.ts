// The first panel of the comparison: the cars from the best one with a bar of what each cost is made of.
import type { Car } from "../../types.ts";
import { classLabel } from "../../data/labels.ts";
import { COST_PARTS, type CostPart } from "../../logic/cost.ts";
import { costOf, starredCars, state } from "../../store.ts";
import { carIcon } from "../car-icon.ts";
import { fuelHtml, removeButton, tagPills } from "../car-html.ts";
import { colorChip, COST_PART_VIEW, costBar } from "../cost-parts.ts";
import { $, onPress } from "../dom.ts";
import { money, periodMoney, perPeriodText, priceText } from "../money.ts";
import { fuelName, fullName, performanceText } from "../names.ts";
import { comparisonOrder } from "../sort.ts";
import { escapeHtml } from "../text.ts";
import { render } from "../view.ts";

const PAGE = 30;
let shownCount = PAGE;

const tag = (html: string, className = "tag") => (html ? `<span class="${className}">${html}</span>` : "");

function rowHtml(car: Car, highest: number) {
  const cost = costOf(car);
  const { total, perKm } = cost;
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
    `<span class="diff"><span class="pr">${priceText(car)} покупка</span></span></button>`
  );
}

function moreHtml(count: number) {
  if (count > shownCount) {
    const next = Math.min(PAGE, count - shownCount);
    return `Показано ${shownCount} з ${count}. <button type="button" data-rank-count="${shownCount + PAGE}">Показати ще ${next}</button>`;
  }
  return shownCount > PAGE && count > PAGE
    ? `<button type="button" data-rank-count="${PAGE}">Показати менше</button>`
    : "";
}

function legendRow(part: CostPart) {
  return `<li>${colorChip(part)}<span>${COST_PART_VIEW[part].name}</span></li>`;
}

export function drawRanking() {
  const cars = starredCars().sort(comparisonOrder());
  const totals = cars.map((car) => costOf(car).total);
  const highest = Math.max(...totals);
  $("cmpHead").textContent = `Вартість ${perPeriodText()}`;
  $("rank").innerHTML = cars
    .slice(0, shownCount)
    .map((car) => rowHtml(car, highest))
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
