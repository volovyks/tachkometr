// The picture of one car: its cost in the sender's currency and period, what is paid from the pocket and what is not seen.
import { classLabel } from "../../data/labels.js";
import { HIDDEN_PARTS, POCKET_PARTS } from "../../logic/cost.js";
import { sum } from "../../logic/numbers.js";
import { costOf, terms } from "../../store.js";
import { COST_PART_VIEW, partShares } from "../cost-parts.js";
import { headlineMoney, perPeriodText, readableMoney } from "../money.js";
import { fuelName, fullName } from "../names.js";
import { formatNumber, NBSP, yearsText } from "../text.js";
import { Painter, PICTURE, SITE_ADDRESS, token } from "./painter.js";

const MARGIN = 84;
const CONTENT_WIDTH = PICTURE.width - 2 * MARGIN;

const TOP_LINE = 14;
const SITE_NAME = { y: 130, size: 52 };
const KIND_Y = 178;
const NAME_Y = 300;
const NAME_LINES = 2;
const NAME_LINE = 66;
const BAR = { height: 36, gap: 4 };
const FOOTER = { height: 170, question: 92, address: 44 }; // question and address: from the bottom
const COLUMN_GAP = 60;
const LEGEND = { title: 58, row: 50, dot: 11, text: 36 };

/** From one line of text to the next. */
const SPACE = { name: 30, total: 150, currency: 22, conditions: 70, bar: 80, legend: 96, note: 250 };
const ONE_LINE_ROOM = 66; // a name of one line leaves this much, spread over the gaps below
const ROOM_SHARE = { aboveName: 0.4, aboveBar: 0.3, aboveNote: 0.3 };

const CONDITIONS_SIZE = { most: 40, least: 28, step: 2 };

function styles() {
  const [strong, soft, muted, accent] = ["--brand-strong", "--brand-muted", "--brand-faint", "--brand-gold"].map(token);
  return {
    kind: { size: 30, weight: 500, color: muted },
    name: { size: 54, weight: 700, color: strong },
    lead: { size: 40, weight: 500, color: soft },
    total: { size: 150, weight: 800, color: accent },
    currency: { size: 56, weight: 700, color: accent },
    conditions: { size: CONDITIONS_SIZE.most, weight: 500, color: soft },
    columnTitle: { size: 34, weight: 700, color: strong },
    part: { size: 30, weight: 500, color: soft },
    partSum: { size: 30, weight: 500, color: strong },
    note: { size: 30, weight: 500, color: muted },
    question: { size: 44, weight: 700, color: strong },
    address: { size: 32, weight: 500, color: accent }
  };
}

/** «12 400» big and «грн» small; a sign before the number stays as big as the number. */
function drawTotal(painter, total, y, style) {
  const [, number, currency] = total.match(/^(.+?)(?:\s(грн))?$/);
  painter.text(number, MARGIN, y, style.total);
  if (currency)
    painter.text(currency, MARGIN + painter.widthOf(number, style.total) + SPACE.currency, y, style.currency);
}

/** The sum depends on the mileage and on how long the car is kept, so the picture says both. */
function drawConditions(painter, y, style) {
  const { km, years } = terms();
  const text = `${perPeriodText()} · пробіг ${formatNumber(km)}${NBSP}км/рік · володіння ${yearsText(years)}`;
  let { size } = style;
  while (size > CONDITIONS_SIZE.least && painter.widthOf(text, { ...style, size }) > CONTENT_WIDTH)
    size -= CONDITIONS_SIZE.step;
  painter.text(text, MARGIN, y, { ...style, size });
}

function drawBar(painter, cost, y) {
  let x = MARGIN;
  for (const { part, share } of partShares(cost)) {
    const width = CONTENT_WIDTH * share;
    painter.rect(x, y, Math.max(width - BAR.gap, 0), BAR.height, token(COST_PART_VIEW[part].color));
    x += width;
  }
}

function drawColumn(painter, { title, parts, cost, x, y }, style) {
  const right = x + (CONTENT_WIDTH - COLUMN_GAP) / 2;
  const total = sum(parts.map((part) => Math.max(cost[part], 0)));
  painter.text(`${title} ${headlineMoney(total)}`, x, y, style.columnTitle);
  parts.forEach((part, i) => {
    const rowY = y + LEGEND.title + i * LEGEND.row;
    const { color, inPicture } = COST_PART_VIEW[part];
    painter.dot(x + LEGEND.dot, rowY - LEGEND.dot, LEGEND.dot, token(color));
    painter.text(inPicture, x + LEGEND.text, rowY, style.part);
    painter.text(readableMoney(Math.max(cost[part], 0)), right, rowY, style.partSum, "right");
  });
}

function drawFooter(painter, style) {
  const { width, height } = PICTURE;
  painter.rect(0, height - FOOTER.height, width, FOOTER.height, token("--brand-surface"));
  painter.text("А скільки коштує ваше?", MARGIN, height - FOOTER.question, style.question);
  painter.text(SITE_ADDRESS, MARGIN, height - FOOTER.address, style.address);
}

export function carPicture(car) {
  const cost = costOf(car);
  const painter = new Painter();
  const style = styles();
  painter.rect(0, 0, PICTURE.width, TOP_LINE, token("--brand-gold"));
  painter.siteName(MARGIN, SITE_NAME.y, SITE_NAME.size);
  painter.text(`${classLabel(car)} · ${fuelName(car)}`, MARGIN, KIND_Y, style.kind);

  const nameLines = painter.lines(fullName(car), CONTENT_WIDTH, style.name, NAME_LINES);
  const room = (NAME_LINES - nameLines.length) * ONE_LINE_ROOM;
  let y = NAME_Y + room * ROOM_SHARE.aboveName;
  y = painter.paragraph(nameLines, MARGIN, y, NAME_LINE, style.name) + SPACE.name;
  painter.text("коштує власнику", MARGIN, y, style.lead);
  y += SPACE.total;
  drawTotal(painter, headlineMoney(cost.total), y, style);
  y += SPACE.conditions;
  drawConditions(painter, y, style.conditions);
  y += SPACE.bar + room * ROOM_SHARE.aboveBar;
  drawBar(painter, cost, y);
  y += SPACE.legend;
  const secondColumn = MARGIN + (CONTENT_WIDTH + COLUMN_GAP) / 2;
  drawColumn(painter, { title: "З кишені", parts: POCKET_PARTS, cost, x: MARGIN, y }, style);
  drawColumn(painter, { title: "Невидимі", parts: HIDDEN_PARTS, cost, x: secondColumn, y }, style);
  y += SPACE.note + room * ROOM_SHARE.aboveNote;
  painter.text("Невидимі: авто дешевшає, а гроші в ньому не заробляють.", MARGIN, y, style.note);
  drawFooter(painter, style);
  return painter;
}
