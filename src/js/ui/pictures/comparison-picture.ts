// The picture of the comparison: the verdict, then a bar for each car, the cheapest first.
import type { Car } from "../../types.ts";
import { cheapestFirst } from "../../logic/comparison.ts";
import { type Cost, COST_PARTS } from "../../logic/cost.ts";
import { sum } from "../../logic/numbers.ts";
import { costOf, terms } from "../../store.ts";
import { type Verdict, verdictText } from "../compare/verdict.ts";
import { COST_PART_VIEW, partShares } from "../cost-parts.ts";
import { periodMoney, perPeriodSuffix, perPeriodText, priceText } from "../money.ts";
import { fullName } from "../names.ts";
import { formatNumber, yearsText } from "../text.ts";
import { Painter, PICTURE, SITE_ADDRESS, token } from "./painter.ts";

const MARGIN = 72;
const CONTENT_WIDTH = PICTURE.width - 2 * MARGIN;
const RIGHT = PICTURE.width - MARGIN;
const BOTTOM = PICTURE.height - MARGIN;

const HEADER = { y: MARGIN + 18, size: 44 };
const TITLE = { y: MARGIN + 146, line: 64, lines: 3 };
const DETAILS = { line: 40, lines: 3, gap: 28 };
const LEGEND = { top: BOTTOM - 140, line: 34, mark: 18, sink: 2, text: 26, gap: 54 };
const ROWS_BOTTOM = LEGEND.top - 30;
const FOOTER_LINE = { y: BOTTOM - 70, height: 2 };
const FOOTER_Y = BOTTOM - 22;

const MOST_CARS = 4;
const MORE_CARS_ROOM = 50;
/** Two or three cars get bigger rows, so that they fill the picture instead of leaving a gap. */
const ROW_SCALE: Record<number, number> = { 1: 1.3, 2: 1.3, 3: 1.15, 4: 1 };
/** Sizes of a row at scale 1; y from the top of the row. */
const ROW = { height: 190, tightHeight: 150, ink: 130, name: 38, nameLine: 44, bar: 62, barHeight: 26, price: 36 };
const NAME_LINES = 2;
const NAME_GAP = 30; // between the name and the sum

function styles(scale: number) {
  const [strong, ink, muted, accent, good] = ["--ink", "--ink", "--muted", "--mark", "--good"].map(token);
  return {
    title: { size: 52, weight: 800, color: strong },
    details: { size: 30, color: muted },
    name: { size: Math.round(34 * scale), weight: 700, color: ink },
    total: { size: Math.round(38 * scale), weight: 800, color: ink },
    bestTotal: { size: Math.round(38 * scale), weight: 800, color: good },
    price: { size: Math.round(26 * scale), color: muted },
    small: { size: 26, color: muted },
    legend: { size: 22, color: muted },
    address: { size: 28, weight: 700, color: accent }
  };
}

type Styles = ReturnType<typeof styles>;

const sumText = (usdPerYear: number) => periodMoney(usdPerYear) + perPeriodSuffix();

/** The year tells the generation already, and without it the name fits more often. */
const pictureName = (car: Car) => fullName(car).replace(/\s*\([^()]*поколін[^()]*\)/, "");

/** Returns the y where the rows may begin. */
function drawVerdict(painter: Painter, verdict: Verdict | null, style: Styles) {
  const title = verdict?.title ?? `Вартість ${perPeriodText()}`;
  let y = TITLE.y;
  y = painter.paragraph(
    painter.lines(title, CONTENT_WIDTH, style.title, TITLE.lines),
    MARGIN,
    y,
    TITLE.line,
    style.title
  );
  if (verdict?.details) {
    const lines = painter.lines(verdict.details, CONTENT_WIDTH, style.details, DETAILS.lines);
    y = painter.paragraph(lines, MARGIN, y, DETAILS.line, style.details);
  }
  return y + DETAILS.gap;
}

function drawStackedBar(
  painter: Painter,
  cost: Cost,
  y: number,
  { height, longest }: { height: number; longest: number }
) {
  painter.rect(MARGIN, y, CONTENT_WIDTH, height, token("--track"));
  const length = (cost.total / longest) * CONTENT_WIDTH;
  let x = MARGIN;
  for (const { part, share } of partShares(cost)) {
    painter.rect(x, y, share * length, height, token(COST_PART_VIEW[part].color));
    x += share * length;
  }
}

interface Row {
  car: Car;
  nameLines: string[];
  y: number;
  scale: number;
  /** The total that fills the whole width. */
  longest: number;
  isBest: boolean;
}

function drawRow(painter: Painter, { car, nameLines, y, scale, longest, isBest }: Row, style: Styles) {
  const at = (size: number) => y + Math.round(size * scale);
  const cost = costOf(car);
  const nameLine = Math.round(ROW.nameLine * scale);
  const barY = at(ROW.bar) + (nameLines.length - 1) * nameLine;
  const height = Math.round(ROW.barHeight * scale);
  painter.paragraph(nameLines, MARGIN, at(ROW.name), nameLine, style.name);
  painter.text(sumText(cost.total), RIGHT, at(ROW.name), isBest ? style.bestTotal : style.total, "right");
  drawStackedBar(painter, cost, barY, { height, longest });
  painter.text(`${priceText(car)} покупка`, MARGIN, barY + height + Math.round(ROW.price * scale), style.price);
}

function drawRows(painter: Painter, cars: Car[], top: number, isTie: boolean, style: Styles) {
  const shown = cars.slice(0, MOST_CARS);
  const scale = ROW_SCALE[shown.length];
  const nameLine = Math.round(ROW.nameLine * scale);
  const totals = shown.map((car) => costOf(car).total);
  const names = shown.map((car, i) => {
    const room = CONTENT_WIDTH - painter.widthOf(sumText(totals[i]), style.total) - NAME_GAP;
    return painter.lines(pictureName(car), room, style.name, NAME_LINES);
  });

  // what is left above the legend is split evenly above and below the rows
  const hiddenCars = cars.length - shown.length;
  const extraLines = sum(names.map((lines) => lines.length - 1)) * nameLine;
  const room = ROWS_BOTTOM - top - (hiddenCars ? MORE_CARS_ROOM : 0);
  const widest = Math.round((shown.length < MOST_CARS ? ROW.height : ROW.tightHeight) * scale);
  const rowHeight = Math.min(widest, Math.floor((room - extraLines) / shown.length));
  const block = rowHeight * (shown.length - 1) + Math.round(ROW.ink * scale) + extraLines;
  let y = top + Math.max(0, Math.floor((room - block) / 2));

  shown.forEach((car, i) => {
    const row = { car, nameLines: names[i], y, scale, longest: totals.at(-1)! };
    drawRow(painter, { ...row, isBest: i === 0 && !isTie }, style);
    y += rowHeight + (names[i].length - 1) * nameLine;
  });
  if (hiddenCars) painter.text(`і ще ${hiddenCars} авто за посиланням`, MARGIN, y + style.small.size, style.small);
}

function drawLegend(painter: Painter, style: Styles) {
  let x = MARGIN;
  let y = LEGEND.top;
  for (const part of COST_PARTS) {
    const { color, inPicture } = COST_PART_VIEW[part];
    const width = painter.widthOf(inPicture, style.legend) + LEGEND.gap;
    if (x + width > RIGHT) {
      x = MARGIN;
      y += LEGEND.line;
    }
    painter.rect(x, y - LEGEND.mark + LEGEND.sink, LEGEND.mark, LEGEND.mark, token(color));
    painter.text(inPicture, x + LEGEND.text, y, style.legend);
    x += width;
  }
}

/** What the sums depend on, and where to check them. */
function drawFooter(painter: Painter, style: Styles) {
  const { km, years } = terms();
  painter.rect(MARGIN, FOOTER_LINE.y, CONTENT_WIDTH, FOOTER_LINE.height, token("--track"));
  painter.text(`${formatNumber(km)} км на рік · володіння ${yearsText(years)}`, MARGIN, FOOTER_Y, style.small);
  painter.text(SITE_ADDRESS, RIGHT, FOOTER_Y, style.address, "right");
}

export function comparisonPicture(cars: Car[]) {
  const painter = new Painter();
  const sorted = cheapestFirst(cars, costOf);
  const verdict = verdictText(cars);
  const style = styles(ROW_SCALE[Math.min(cars.length, MOST_CARS)]);
  painter.siteName(MARGIN, HEADER.y, HEADER.size);
  const top = drawVerdict(painter, verdict, style);
  drawRows(painter, sorted, top, Boolean(verdict?.isTie), style);
  drawLegend(painter, style);
  drawFooter(painter, style);
  return painter;
}
