// A car drawn as a small silhouette: the body and the size of the class. The colour shows where its yearly cost is among all
// cars, from green to red. It is a hint, not a rating, so there is no legend.
import type { Body, Car, Size } from "../types.ts";
import { countBelow } from "../logic/numbers.ts";
import { allTotals, costOf } from "../store.ts";

interface Shape {
  body: string;
  windows: string;
  headlight?: { x: number; y: number };
}

const SHAPES: Record<Body | "offroad", Shape> = {
  offroad: {
    body: "M2 16V7h5V3h23l5 4h11q2 0 2 2v7z",
    windows: "M8.5 4.3h6.5v3.3H8.5zM16.5 4.3H23v3.3h-6.5zM24.5 4.3h5l3.5 3.3h-8.5z"
  },
  suv: {
    body: "M2 16V9q0-2 2-2h5l2-4h19l7 4h7q2 0 2 3v6z",
    windows: "M10.6 7.8l1.6-3.5h5.8v3.5zM19.5 4.3h6v3.5h-6zM27 4.3h2.7l5.3 3.5h-8z"
  },
  hatch: {
    body: "M3 16V8q0-2 2-3l5-1h12q6 0 11 4l11 1q2 0 2 2v5z",
    windows: "M6.2 8.3V6.4q0-.8 1-1.1l3.6-.7h5.2v3.7zM17.5 4.6h4.3q4.2 0 8 3.7H17.5z"
  },
  wagon: {
    body: "M2 16V7q0-3 3-3h24l6 5h9q2 0 2 2v5z",
    windows: "M4.6 8.4V5.9q0-.7.8-.7H11v3.2zM12.5 5.2H20v3.2h-7.5zM21.5 5.2h7.1l3.8 3.2H21.5z"
  },
  liftback: {
    body: "M2 16v-5q0-2 2-2h3l9-5h14l6 5h8q2 0 2 2v5z",
    windows: "M11.2 8.4l5.3-3.2H22v3.2zM23.5 5.2h6.1l3.6 3.2h-9.7z"
  },
  sedan: {
    body: "M2 16v-5q0-2 2-2h6l5-5h15l6 5h8q2 0 2 2v5z",
    windows: "M12.6 8.4l3.2-3.2H22v3.2zM23.5 5.2h6.1l3.6 3.2h-9.7z"
  },
  coupe: {
    body: "M2 16v-4q0-2 3-2h5l8-5h10q8 1 14 6l4 2v3z",
    windows: "M13.2 9.4l5.1-3.2H23v3.2zM24.5 6.2h3.7q3.6.4 7.1 3.2H24.5z",
    headlight: { x: 43.6, y: 12.6 }
  },
  mpv: {
    body: "M2 16V5q0-3 4-3h26l8 5h5q1 0 1 3v6z",
    windows: "M4.4 7V4.6q0-1.3 1.4-1.3H12V7zM13.5 3.3h7.5V7h-7.5zM22.5 3.3h5.5V7h-5.5zM29.5 3.3h2.2l5.6 3.7h-7.8z"
  },
  pickup: {
    body: "M2 16V8h22V3h10l6 5h5q1 0 1 2v6z",
    windows: "M25.5 4.3h7.9l3.5 2.9H25.5z"
  }
};
const HEADLIGHT = { x: 45, y: 11.6 };
const WHEELS_X = [11, 37];
const WIDTH: Record<Size, number> = { small: 28, compact: 33, mid: 38, large: 44, offroad: 38 }; // px
const HEIGHT_TO_WIDTH = 24 / 50;

const wheel = (x: number, color: string) =>
  `<circle cx="${x}" cy="16.2" r="5.3" fill="var(--bg)"/><circle cx="${x}" cy="16.2" r="4" fill="${color}"/><circle cx="${x}" cy="16.2" r="1.5" fill="var(--bg)"/>`;

/** size: "offroad" of a crossover is drawn as an off-roader. */
export function silhouette(
  { body, size }: Pick<Car, "body" | "size">,
  { color = "currentColor", scale = 1 }: { color?: string; scale?: number } = {}
) {
  const shape = body === "suv" && size === "offroad" ? SHAPES.offroad : SHAPES[body];
  const width = WIDTH[size] * scale;
  const { x, y } = shape.headlight ?? HEADLIGHT;
  return (
    `<svg class="cicon" style="width:${width.toFixed(1)}px;height:${(width * HEIGHT_TO_WIDTH).toFixed(1)}px" viewBox="-1 -1 50 24" preserveAspectRatio="xMinYMax meet" aria-hidden="true">` +
    `<path d="${shape.body}" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="${shape.windows}" fill="var(--bg)" stroke="var(--bg)" stroke-width=".5" stroke-linejoin="round"/>` +
    WHEELS_X.map((wheelX) => wheel(wheelX, color)).join("") +
    `<circle cx="${x}" cy="${y}" r=".9" fill="var(--bg)"/></svg>`
  );
}

/** From the cheapest car to the most expensive one, in equal steps. */
const COST_COLORS = [
  [63, 127, 92],
  [125, 142, 67],
  [165, 130, 48],
  [199, 106, 62],
  [158, 58, 72]
];

function costColor(place: number) {
  const position = place * (COST_COLORS.length - 1);
  const index = Math.min(Math.floor(position), COST_COLORS.length - 2);
  const mix = (from: number, i: number) => Math.round(from + (COST_COLORS[index + 1][i] - from) * (position - index));
  return `rgb(${COST_COLORS[index].map(mix).join(",")})`;
}

/** versions: when the icon stands for several versions, the cheapest of them gives the colour. */
export function carIcon(car: Car, { versions = [car], scale }: { versions?: Car[]; scale?: number } = {}) {
  const totals = allTotals();
  const lowest = Math.min(...versions.map((version) => costOf(version).total));
  return silhouette(car, { color: costColor(countBelow(totals, lowest) / (totals.length - 1)), scale });
}
