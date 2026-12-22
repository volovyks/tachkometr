// «Скільки грошей забере авто»: a line per car with the money spent by the end of each year, and the sale at the end.
import { cashFlow } from "../../logic/cost.js";
import { minBy } from "../../logic/numbers.js";
import { currencyRate, starredCars, terms } from "../../store.js";
import { describeOnHover, initChartHover } from "../chart-tooltip.js";
import { colorOf } from "../comparison-cars.js";
import { $ } from "../dom.js";
import { money, shortMoney } from "../money.js";
import { fullName } from "../names.js";
import { escapeHtml, shorten, yearsText } from "../text.js";

const LEAST_WIDTH = 300; // px
const WIDE_FROM = 600; // names stand at the ends of the lines
const HEIGHT = { wide: 360, narrow: 320 };
const MARGIN = { top: 16, bottom: 36, left: 66, right: { wide: 150, narrow: 16 } };
const LABEL = { letter: 6.5, gap: 8, padding: 12, middle: 4, underAxis: 18 }; // letter: the width of one
const SALE_STEP = 0.35; // years; the sale is drawn as a step of its own after the last year
const LEAST_LABEL_GAP = 60;

const NAMED_LINES = 14; // more names would not fit one under another
const NAME_LENGTH = 18;
const NAME_HEIGHT = 13;

const TOOLTIP = { cars: 10, nameLength: 30 };

// ---- the grid ----

const STEPS = [1, 2, 2.5, 5];
const LINES = { least: 4, most: 8 };

/** A round step (1, 2, 2.5 or 5 × 10ⁿ) that wastes the least height around the values. */
function roundGrid(lowest, highest) {
  const range = highest - lowest;
  const power = 10 ** Math.floor(Math.log10(range / (LINES.most - 1)));
  const grids = [power, power * 10]
    .flatMap((size) => STEPS.map((step) => step * size))
    .map((step) => {
      const first = Math.floor(lowest / step);
      return { step, from: first * step, count: Math.ceil(highest / step) - first };
    })
    .filter(({ count }) => count >= LINES.least && count <= LINES.most);
  return minBy(grids, ({ step, count }) => step * count);
}

/** Everything the drawing needs: the size, the lines of the grid and the scales x(years), y(dollars). */
function layout(chart, flows) {
  const width = Math.max(LEAST_WIDTH, Math.round(chart.getBoundingClientRect().width));
  const isWide = width >= WIDE_FROM;
  const height = isWide ? HEIGHT.wide : HEIGHT.narrow;
  const top = MARGIN.top;
  const bottom = height - MARGIN.bottom;

  // the axis covers only the money of the lines, not from zero, so that they fill the height
  const sums = flows.flatMap(({ spent, net }) => [...spent, net]);
  const rate = currencyRate();
  const grid = roundGrid(Math.min(...sums) * rate, Math.max(...sums) * rate);
  const lines = Array.from({ length: grid.count + 1 }, (_, i) => (grid.from + i * grid.step) / rate);
  const labels = lines.map((usd) => shortMoney(usd, grid.step));
  const longest = Math.max(...labels.map((label) => label.length));

  const left = Math.max(MARGIN.left, Math.ceil(longest * LABEL.letter) + LABEL.padding);
  const right = width - (isWide ? MARGIN.right.wide : MARGIN.right.narrow);
  const { years } = flows[0];
  const lastYear = years.at(-1);
  const x = (year) => left + (year / (lastYear + SALE_STEP)) * (right - left);
  const y = (usd) => bottom - ((usd - lines[0]) / (lines.at(-1) - lines[0])) * (bottom - top);
  const saleX = x(lastYear + SALE_STEP);
  return { width, height, isWide, top, bottom, left, right, lines, labels, years, x, y, saleX };
}

function gridSvg({ lines, labels, left, right, y }) {
  return lines
    .map(
      (usd, i) =>
        `<line x1="${left}" x2="${right}" y1="${y(usd)}" y2="${y(usd)}"/>` +
        `<text x="${left - LABEL.gap}" y="${y(usd) + LABEL.middle}" text-anchor="end">${labels[i]}</text>`
    )
    .join("");
}

function yearName(year) {
  if (year === 0) return "покупка";
  return Number.isInteger(year) ? `${year}-й рік` : yearsText(year);
}

function axisSvg({ years, lines, left, right, bottom, x, y, saleX, isWide }) {
  const label = (text, at, anchor) =>
    `<text x="${at}" y="${bottom + LABEL.underAxis}" text-anchor="${anchor}">${text}</text>`;
  const labels = years.map((year, i) => {
    // on a narrow chart the last year would collide with «продаж», which marks the same moment
    const isCrowded = !isWide && i > 0 && year === years.at(-1) && saleX - x(year) < LEAST_LABEL_GAP;
    return isCrowded ? "" : label(yearName(year), x(year), "middle");
  });
  const sale = label("продаж", saleX, isWide ? "middle" : "end");
  return `<path d="M${left} ${y(Math.max(lines[0], 0))}H${right}"/>${labels.join("")}${sale}`;
}

// ---- the lines ----

function lineSvg({ car, spent, net }, { years, x, y, saleX }) {
  const color = colorOf(car);
  const points = spent.map((usd, i) => `${x(years[i]).toFixed(1)} ${y(usd).toFixed(1)}`);
  const end = `${saleX.toFixed(1)} ${y(net).toFixed(1)}`;
  return (
    `<path class="ln" d="M${points.join("L")}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M${points.at(-1)}L${end}" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="4 3"/>` +
    `<circle cx="${saleX.toFixed(1)}" cy="${y(net).toFixed(1)}" r="4" fill="${color}" stroke="var(--surface)" stroke-width="2"/>`
  );
}

/** Names at the ends of the lines, moved down where they would overlap. */
function namesSvg(flows, { isWide, y, saleX }) {
  if (!isWide || flows.length > NAMED_LINES) return "";
  let lowestY = -Infinity;
  return [...flows]
    .sort((a, b) => b.net - a.net)
    .map(({ car, net }) => {
      lowestY = Math.max(y(net), lowestY + NAME_HEIGHT);
      const name = escapeHtml(shorten(car.name, NAME_LENGTH));
      return `<text class="lbl" x="${saleX + LABEL.gap}" y="${lowestY + LABEL.middle}">${name}</text>`;
    })
    .join("");
}

// ---- the tooltip: all the cars at the moment nearest to the pointer ----

function momentName(i, years) {
  if (i === 0) return "Покупка: ціна й разові витрати";
  if (i === years.length) return "Після продажу: скільки авто коштувало насправді";
  if (i === years.length - 1) return `Перед продажем, через ${yearsText(years[i])}`;
  return `Після ${years[i]}-го року`;
}

function describer(flows, { years, x, y, saleX, top, bottom }) {
  const moments = [...years.map(x), saleX];
  const series = flows.map(({ car, spent, net }) => ({ car, sums: [...spent, net] }));
  return (point) => {
    const at = minBy([...moments.keys()], (i) => Math.abs(moments[i] - point.x));
    const nearest = minBy(series, ({ sums }) => Math.abs(y(sums[at]) - point.y));

    const byCost = [...series].sort((a, b) => a.sums[at] - b.sums[at]);
    const shown = byCost.slice(0, TOOLTIP.cars);
    if (!shown.includes(nearest)) shown.splice(-1, 1, nearest);
    const row = (one) =>
      `<div class="tr${one === nearest ? " on" : ""}"><i style="background:${colorOf(one.car)}"></i><span>${escapeHtml(shorten(fullName(one.car), TOOLTIP.nameLength))}</span><em>${money(one.sums[at])}</em></div>`;
    const rest = series.length - shown.length;
    const more = rest ? `<div class="tmore">+ ще ${rest}, від найдешевших</div>` : "";

    const mark = (one, attributes) =>
      `<circle cx="${moments[at].toFixed(1)}" cy="${y(one.sums[at]).toFixed(1)}" fill="${colorOf(one.car)}" ${attributes}/>`;
    const others = series.filter((one) => one !== nearest).map((one) => mark(one, 'r="3"'));
    return {
      html: `<b>${momentName(at, years)}</b>${shown.map(row).join("")}${more}`,
      marks:
        `<line class="xhair" x1="${moments[at]}" x2="${moments[at]}" y1="${top}" y2="${bottom}"/>` +
        `${others.join("")}${mark(nearest, 'class="radar-pt" r="6"')}`,
      line: series.indexOf(nearest)
    };
  };
}

// ---- the whole section ----

const chip = (car) => `<span class="chip round" style="background:${colorOf(car)}"></span>`;

function drawLines(flows) {
  const chart = $("cumChart");
  if (!chart.getBoundingClientRect().width) return; // folded: it is drawn when it opens
  const drawing = layout(chart, flows);
  const { width, height } = drawing;
  chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
  chart.innerHTML =
    `<g class="grid">${gridSvg(drawing)}</g><g class="axis">${axisSvg(drawing)}</g>` +
    flows.map((flow) => lineSvg(flow, drawing)).join("") +
    `${namesSvg(flows, drawing)}<g class="hov"></g>`;
  describeOnHover(chart, describer(flows, drawing));
}

export function drawMoneyChart() {
  const flows = starredCars().map((car) => ({ car, ...cashFlow(car, terms()) }));
  drawLines(flows);

  const duration = yearsText(terms().years);
  $("cumYrs").textContent = duration;
  $("cumLegend").innerHTML = flows
    .map(
      ({ car, net }) =>
        `<li>${chip(car)}${escapeHtml(fullName(car))} <span>${shortMoney(net)} після продажу</span></li>`
    )
    .join("");
  // the folded section still says the main thing: a line per car, the cheapest first
  $("cumSumYrs").textContent = `За ${duration} володіння, з урахуванням продажу`;
  $("cumSum").innerHTML = [...flows]
    .sort((a, b) => a.net - b.net)
    .map(
      ({ car, net }) => `<li>${chip(car)}<span class="csn">${escapeHtml(fullName(car))}</span><b>${money(net)}</b></li>`
    )
    .join("");
}

export const initMoneyChart = () => initChartHover($("cumChart"));
