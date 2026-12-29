// «Профіль характеристик»: a ray per characteristic; the farther from the centre, the better the car is among all cars.
import type { Car } from "../../types.ts";
import { type AxisKey, type Profile, PROFILE_AXES, profileScale } from "../../logic/profile.ts";
import { minBy } from "../../logic/numbers.ts";
import { carById, costOf, starredCars, state } from "../../store.ts";
import { describeOnHover, initChartHover, type Point } from "../chart-tooltip.ts";
import { colorOf } from "../comparison-cars.ts";
import { $, onPress } from "../dom.ts";
import { money, periodMoney, perPeriodText } from "../money.ts";
import { fullName } from "../names.ts";
import { comparisonOrder } from "../sort.ts";
import { escapeHtml, plainNumber } from "../text.ts";

const AXIS_VIEW: Record<AxisKey, { name: string; textOf: (value: number) => string }> = {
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
const LABEL_DROP = 4; // a text stands on its baseline: this puts its middle on the ray
const RING_LABEL = { right: 4, up: 3 }; // «50%» beside its ring
const DOT_RADIUS = 4.5;
const HOVERED_RADIUS = 11;
const TOUCH_RADIUS = 28; // px
const UPRIGHT = 0.2; // a ray this close to the vertical has its label in the middle

let chosenIds: string[] | null = null; // on the big chart; null: the first cars of the list

interface Circle {
  x: number;
  y: number;
  radius: number;
}
type Axis = (typeof AXES)[number];
interface ProfileView {
  car: Car;
  color: string;
  scores: Profile;
}
interface Dot {
  x: number;
  y: number;
  axis: Axis;
  profile: ProfileView;
  value: number;
  score: number;
}

const percent = (score: number) => `${Math.round(score * 100)}%`;

function pointAt({ x, y, radius }: Circle, { angle }: Axis, score: number) {
  const distance = radius * (CENTRE + (1 - CENTRE) * score);
  return { x: x + distance * Math.cos(angle), y: y + distance * Math.sin(angle) };
}

const pointsText = (points: { x: number; y: number }[]) =>
  points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

// ---- drawing ----

function webSvg(chart: Circle) {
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

function labelsSvg(chart: Circle) {
  const names = AXES.map((axis) => {
    const { x, y } = pointAt({ ...chart, radius: chart.radius + LABEL_GAP }, axis, 1);
    const side = Math.cos(axis.angle);
    const anchor = Math.abs(side) < UPRIGHT ? "middle" : side > 0 ? "start" : "end";
    return `<text class="radar-lbl" x="${x.toFixed(1)}" y="${(y + LABEL_DROP).toFixed(1)}" text-anchor="${anchor}">${axis.name}</text>`;
  });
  const middle = pointAt(chart, AXES[0], MIDDLE_RING);
  return `${names.join("")}<text class="radar-lbl ring" x="${chart.x + RING_LABEL.right}" y="${(middle.y - RING_LABEL.up).toFixed(1)}">${percent(MIDDLE_RING)}</text>`;
}

const SHAPE_OPACITY = { big: 0.12, small: 0.18 }; // several shapes overlap on the big chart

function shapeSvg(chart: Circle, { color, scores }: ProfileView, opacity: number) {
  const points = AXES.map((axis) => pointAt(chart, axis, scores[axis.key].score ?? 0));
  return `<polygon points="${pointsText(points)}" fill="${color}" fill-opacity="${opacity}" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
}

function drawBigChart(profiles: ProfileView[]) {
  const svg = $<SVGSVGElement>("radarBig");
  const isNarrow = (svg.getBoundingClientRect().width || BIG.width) < NARROW_CHART;
  const chart = { ...BIG, radius: isNarrow ? BIG.narrowRadius : BIG.radius };
  const dots: Dot[] = profiles.flatMap((profile) =>
    AXES.filter(({ key }) => profile.scores[key].score !== null).map((axis) => {
      const { value, score } = profile.scores[axis.key] as { value: number; score: number };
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
        return `<circle class="radar-pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${DOT_RADIUS}" fill="${profile.color}"/>`;
      })
      .join("") +
    '<g class="hov"></g>';
  describeOnHover(svg, (point) => describeDot(dots, point));
}

function describeDot(dots: Dot[], point: Point) {
  const distance = (dot: Dot) => Math.hypot(dot.x - point.x, dot.y - point.y);
  if (!dots.length) return null;
  const dot = minBy(dots, distance);
  if (distance(dot) > TOUCH_RADIUS * Math.max(1, point.pixel)) return null;
  const { axis, profile, value, score } = dot;
  return {
    html:
      `<div class="tr on"><i style="background:${profile.color}"></i><span><b>${escapeHtml(fullName(profile.car))}</b></span></div>` +
      `<div class="tl">${axis.name}: ${axis.textOf(value)}</div><div class="tl">краще за ${percent(score)} авто</div>`,
    marks: `<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="${HOVERED_RADIUS}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`
  };
}

function legendRow({ car, color, scores }: ProfileView) {
  const missing = AXES.filter(({ key }) => scores[key].score === null).map(({ name }) => name.toLowerCase());
  const note = missing.length ? ` <span class="muted">(немає даних: ${missing.join(", ")})</span>` : "";
  return `<li><span class="chip round" style="background:${color}"></span><span>${escapeHtml(fullName(car))}${note}</span></li>`;
}

function smallProfile(profile: ProfileView, isShown: boolean) {
  const { car, scores } = profile;
  const scoreText = ({ score }: { score: number | null }) => (score === null ? "немає даних" : percent(score));
  const title = [fullName(car), ...AXES.map(({ key, name }) => `${name}: ${scoreText(scores[key])}`)].join("\n");
  return (
    `<button type="button" data-radar="${escapeHtml(car.id)}" aria-pressed="${isShown}" title="${escapeHtml(title)}">` +
    `<svg viewBox="0 0 ${SMALL.size} ${SMALL.size}" aria-hidden="true">${webSvg(SMALL)}${shapeSvg(SMALL, profile, SHAPE_OPACITY.small)}</svg>` +
    `<span>${escapeHtml(car.name)}</span><small>${car.year}${isShown ? " · на графіку" : ""}</small></button>`
  );
}

// ---- choosing ----

/** The cars on the big chart, in the order they were pressed; at first, those at the top of the comparison. */
function chosenCars() {
  const chosen = chosenIds?.map((id) => carById(id)!).filter(({ starred }) => starred);
  if (chosen?.length || chosenIds?.length === 0) return chosen!;
  return starredCars().sort(comparisonOrder()).slice(0, MOST_SHOWN);
}

function toggleProfile(button: HTMLElement) {
  const car = carById(button.dataset.radar!)!;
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
  const profileOf = (car: Car): ProfileView => ({ car, color: colorOf(car), scores: scoresOf(car) });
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
  initChartHover($<SVGSVGElement>("radarBig"));
  onPress("[data-radar]", toggleProfile);
}
