// The tooltip of the charts and the cost bars: follows a mouse, opens by a tap on a phone.
import { onPress, type Timer } from "./dom.ts";
import { escapeHtml } from "./text.ts";

const POINTER_GAP = 16; // px
const EDGE_GAP = 8;
const TAP_TIME = 2500; // ms; how long the tooltip of a cost bar stays after a tap

/** A place on a chart, in the units of the drawing. pixel: the size of a screen pixel in them. */
export interface Point {
  x: number;
  y: number;
  pixel: number;
}
/** What is under the pointer. */
interface Found {
  html: string;
  /** SVG drawn over the chart. */
  marks: string;
  /** The number of the line to highlight. */
  line?: number;
}
export type Describe = (point: Point) => Found | null;

const tooltip = Object.assign(document.createElement("div"), { id: "ctip" });
tooltip.setAttribute("role", "status");
const describers = new Map<Element, Describe>(); // by chart
let hoveredChart: SVGSVGElement | null = null;
let tapTimer: Timer;

const isShown = () => tooltip.classList.contains("show");

function place({ clientX, clientY }: MouseEvent) {
  const { offsetWidth, offsetHeight } = tooltip;
  const beside = (pointer: number, size: number, screen: number) =>
    pointer + POINTER_GAP + size <= screen - EDGE_GAP
      ? pointer + POINTER_GAP
      : Math.max(EDGE_GAP, pointer - size - POINTER_GAP);
  tooltip.style.left = `${beside(clientX, offsetWidth, window.innerWidth)}px`;
  tooltip.style.top = `${beside(clientY, offsetHeight, window.innerHeight)}px`;
}

function show(html: string, event: MouseEvent) {
  tooltip.innerHTML = html;
  tooltip.classList.add("show");
  place(event);
}

export function hideTooltip() {
  tooltip.classList.remove("show");
  if (!hoveredChart) return;
  hoveredChart.querySelector(".hov")!.innerHTML = "";
  hoveredChart.classList.remove("hovering");
  for (const line of hoveredChart.querySelectorAll(".ln.hi")) line.classList.remove("hi");
  hoveredChart = null;
}

// ---- charts ----

export const describeOnHover = (chart: Element, describe: Describe) => describers.set(chart, describe);

function pointOf(chart: SVGSVGElement, { clientX, clientY }: MouseEvent) {
  const { left, top, width, height } = chart.getBoundingClientRect();
  const { width: drawnWidth, height: drawnHeight } = chart.viewBox.baseVal;
  return {
    x: ((clientX - left) * drawnWidth) / width,
    y: ((clientY - top) * drawnHeight) / height,
    pixel: drawnWidth / width
  };
}

function hoverChart(event: PointerEvent) {
  const chart = event.currentTarget as SVGSVGElement;
  const overlay = chart.querySelector(".hov");
  if (!overlay) return; // nothing is drawn
  const found = describers.get(chart)!(pointOf(chart, event));
  if (!found) {
    overlay.innerHTML = "";
    tooltip.classList.remove("show");
    return;
  }
  hoveredChart = chart;
  overlay.innerHTML = found.marks;
  if (found.line !== undefined) {
    chart.classList.add("hovering");
    chart.querySelectorAll(".ln").forEach((line, i) => line.classList.toggle("hi", i === found.line));
  }
  show(found.html, event);
}

export function initChartHover(chart: SVGSVGElement) {
  chart.addEventListener("pointermove", hoverChart);
  chart.addEventListener("pointerdown", hoverChart);
  chart.addEventListener("pointerleave", ({ pointerType }) => {
    if (pointerType === "mouse") hideTooltip();
  });
}

// ---- parts of a cost bar: their text is in data-tip ----

function showTip(element: HTMLElement, event: MouseEvent) {
  const host = element.closest("dialog") ?? document.body; // an open dialog hides the rest of the page
  if (tooltip.parentNode !== host) host.append(tooltip);
  show(escapeHtml(element.dataset.tip!).replace(/\n/g, "<br>"), event);
}

export function initTooltips() {
  document.body.append(tooltip);
  const tipOf = ({ target }: Event) => (target as Element).closest?.<HTMLElement>("[data-tip]");
  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "mouse" && tipOf(event)) showTip(tipOf(event)!, event);
  });
  document.addEventListener("pointermove", (event) => {
    if (!hoveredChart && isShown() && tipOf(event)) place(event);
  });
  document.addEventListener("pointerout", (event) => {
    if (!hoveredChart && tipOf(event)) hideTooltip();
  });
  onPress(".rbar [data-tip]", (element, event) => {
    showTip(element, event);
    clearTimeout(tapTimer);
    tapTimer = setTimeout(hideTooltip, TAP_TIME);
  });
  document.addEventListener(
    "pointerdown",
    ({ target }) => {
      if (!(target as Element).closest?.("svg.chart")) hideTooltip();
    },
    true
  );
  window.addEventListener("scroll", () => hoveredChart && hideTooltip(), { passive: true });
}
