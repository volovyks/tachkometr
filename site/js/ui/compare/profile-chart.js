// «Профіль характеристик»: a ray per characteristic; the farther from the centre, the better the car is among all cars.
import { PROFILE_AXES, profileScale } from "../../logic/profile.js";
import { minBy } from "../../logic/numbers.js";
import { carById, costOf, starredCars, state } from "../../store.js";
import { describeOnHover, initChartHover } from "../chart-tooltip.js";
import { colorOf } from "../comparison-cars.js";
import { $, onPress } from "../dom.js";
import { money, periodMoney, perPeriodText } from "../money.js";
import { fullName } from "../names.js";
import { comparisonOrder } from "../sort.js";
import { escapeHtml, plainNumber } from "../text.js";

const AXIS_VIEW = {
  power: { name: "Потужність", textOf: (hp) => `${hp} к.с.` },
  acceleration: { name: "Розгін", textOf: (seconds) => `${plainNumber(seconds)} с до 100 км/год` },
  economy: {
    name: "Економність",
    textOf: (perKm) => `${money(perKm * 100, state.currency === "UAH" ? 0 : 2)} на пальне/зарядку на 100 км`
  },
  ownership: { name: "Дешеве утримання", textOf: (total) => `${periodMoney(total)} ${perPeriodText()} загалом` },
  clearance: { name: "Кліренс", textOf: (mm) => `${mm} мм` },
  seats: { name: "Місць", textOf: (seats) => `${seats} місць` },
  length: { name: "Розмір", textOf: (metres) => `${plainNumber(metres)} м завдовжки` }
};
const AXES = PROFILE_AXES.map(({ key }, i) => ({
  key,
  ...AXIS_VIEW[key],
  angle: (i * 2 * Math.PI) / PROFILE_AXES.length - Math.PI / 2 // the first one points up
}));

const MOST_SHOWN = 3; // profiles on the big chart
const NARROW_CHART = 420; // px; the drawing shrinks there, so the rays get shorter and the labels bigger
const BIG = { width: 520, height: 400, x: 260, y: 204, radius: 145, narrowRadius: 112 };
const SMALL = { size: 120, x: 60, y: 60, radius: 50 };
const RINGS = [0.25, 0.5, 0.75, 1];
const MIDDLE_RING = 0.5;
const CENTRE = 0.06; // the worst car is not drawn as a dot
const LABEL_GAP = 14;
const TOUCH_RADIUS = 28; // px
const UPRIGHT = 0.2; // a ray this close to the vertical has its label in the middle

let chosenIds = null; // on the big chart; null: the first cars of the list

const percent = (score) => `${Math.round(score * 100)}%`;

function pointAt({ x, y, radius }, { angle }, score) {
  const distance = radius * (CENTRE + (1 - CENTRE) * score);
  return { x: x + distance * Math.cos(angle), y: y + distance * Math.sin(angle) };
}

const pointsText = (points) => points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

// ---- drawing ----

function webSvg(chart) {
  const rings = RINGS.map((ring) => {
    const points = pointsText(AXES.map((axis) => pointAt(chart, axis, ring)));
    const dashes = ring === MIDDLE_RING ? ' stroke-dasharray="3 3"' : "";
    return `<polygon points="${points}" fill="none" class="radar-axis"${dashes}/>`;
  });
  const rays = AXES.map((axis) => {
    const end = pointAt(chart, axis, 1);
    return `<line class="radar-axis" x1="${chart.x}" y1="${chart.y}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}"/>`;
  });
  return [...rings, ...rays].join("");
}

function labelsSvg(chart) {
  const names = AXES.map((axis) => {
    const { x, y } = pointAt({ ...chart, radius: chart.radius + LABEL_GAP }, axis, 1);
    const side = Math.cos(axis.angle);
    const anchor = Math.abs(side) < UPRIGHT ? "middle" : side > 0 ? "start" : "end";
    return `<text class="radar-lbl" x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}">${axis.name}</text>`;
  });
  const middle = pointAt(chart, AXES[0], MIDDLE_RING);
  return `${names.join("")}<text class="radar-lbl ring" x="${chart.x + 4}" y="${(middle.y - 3).toFixed(1)}">${percent(MIDDLE_RING)}</text>`;
}

const SHAPE_OPACITY = { big: 0.12, small: 0.18 }; // several shapes overlap on the big chart

function shapeSvg(chart, { color, scores }, opacity) {
  const points = AXES.map((axis) => pointAt(chart, axis, scores[axis.key].score ?? 0));
  return `<polygon points="${pointsText(points)}" fill="${color}" fill-opacity="${opacity}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
}

function drawBigChart(profiles) {
  const svg = $("radarBig");
  const isNarrow = (svg.getBoundingClientRect().width || BIG.width) < NARROW_CHART;
  const chart = { ...BIG, radius: isNarrow ? BIG.narrowRadius : BIG.radius };
  const dots = profiles.flatMap((profile) =>
    AXES.filter(({ key }) => profile.scores[key].score !== null).map((axis) => {
      const { value, score } = profile.scores[axis.key];
      return { ...pointAt(chart, axis, score), axis, profile, value, score };
    })
  );
  svg.classList.toggle("narrow", isNarrow);
  svg.setAttribute("viewBox", `0 0 ${BIG.width} ${BIG.height}`);
  svg.innerHTML =
    webSvg(chart) +
    labelsSvg(chart) +
    profiles.map((profile) => shapeSvg(chart, profile, SHAPE_OPACITY.big)).join("") +
    dots
      .map(({ x, y, profile }) => {
        return `<circle class="radar-pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${profile.color}"/>`;
      })
      .join("") +
    '<g class="hov"></g>';
  describeOnHover(svg, (point) => describeDot(dots, point));
}

function describeDot(dots, point) {
  const distance = (dot) => Math.hypot(dot.x - point.x, dot.y - point.y);
  if (!dots.length) return null;
  const dot = minBy(dots, distance);
  if (distance(dot) > TOUCH_RADIUS * Math.max(1, point.pixel)) return null;
  const { axis, profile, value, score } = dot;
  return {
    html:
      `<div class="tr on"><i style="background:${profile.color}"></i><span><b>${escapeHtml(fullName(profile.car))}</b></span></div>` +
      `<div class="tl">${axis.name}: ${axis.textOf(value)}</div><div class="tl">краще за ${percent(score)} авто</div>`,
    marks: `<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="11" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`
  };
}

function legendRow({ car, color, scores }) {
  const missing = AXES.filter(({ key }) => scores[key].score === null).map(({ name }) => name.toLowerCase());
  const note = missing.length ? ` <span class="muted">(немає даних: ${missing.join(", ")})</span>` : "";
  return `<li><span class="chip round" style="background:${color}"></span><span>${escapeHtml(fullName(car))}${note}</span></li>`;
}

function smallProfile(profile, isShown) {
  const { car, scores } = profile;
  const scoreText = ({ score }) => (score === null ? "немає даних" : percent(score));
  const title = [fullName(car), ...AXES.map(({ key, name }) => `${name}: ${scoreText(scores[key])}`)].join("\n");
  return (
    `<button type="button" data-radar="${escapeHtml(car.id)}" aria-pressed="${isShown}" title="${escapeHtml(title)}">` +
    `<svg viewBox="0 0 ${SMALL.size} ${SMALL.size}" aria-hidden="true">${webSvg(SMALL)}${shapeSvg(SMALL, profile, SHAPE_OPACITY.small)}</svg>` +
    `<span>${escapeHtml(car.name)}</span><small>${car.year}${isShown ? " · на графіку" : ""}</small></button>`
  );
}

// ---- choosing ----

/** The cars on the big chart, in the order they were added. */
function chosenCars() {
  const chosen = chosenIds?.map(carById).filter(({ starred }) => starred);
  if (chosen?.length || chosenIds?.length === 0) return chosen;
  return starredCars().sort(comparisonOrder()).slice(0, MOST_SHOWN);
}

function toggleProfile(button) {
  const car = carById(button.dataset.radar);
  const cars = chosenCars();
  const next = cars.includes(car) ? cars.filter((other) => other !== car) : [...cars, car].slice(-MOST_SHOWN);
  chosenIds = next.map(({ id }) => id);
  drawProfiles();
}

export function forgetProfiles() {
  chosenIds = null;
}

export function drawProfiles() {
  const scoresOf = profileScale(state.cars, costOf);
  const profileOf = (car) => ({ car, color: colorOf(car), scores: scoresOf(car) });
  const chosen = chosenCars();
  const shown = chosen.map(profileOf);
  drawBigChart(shown);
  $("radarLegend").innerHTML =
    shown.map(legendRow).join("") || "<li>Натисніть на профіль нижче, щоб показати його тут.</li>";
  $("radarGrid").innerHTML = starredCars()
    .sort(comparisonOrder())
    .map((car) => smallProfile(profileOf(car), chosen.includes(car)))
    .join("");
}

export function initProfileChart() {
  initChartHover($("radarBig"));
  onPress("[data-radar]", toggleProfile);
}
