// Drawing the page: each part of the site registers its renderer, and render() draws them all after the state changes.
import type { Timer } from "./dom.ts";
import { saveState } from "../store.ts";

type Renderer = () => void;
const renderers: Renderer[] = [];
let isStarted = false;

export const onRender = (renderer: Renderer) => renderers.push(renderer);

/** Draws everything that shows the state, and saves the state. Does nothing until the catalog is loaded. */
export function render() {
  if (!isStarted) return;
  saveSoon();
  for (const renderer of renderers) renderer();
}

// ---- saving: after a pause in typing or moving a slider, and at once when the page is left ----

const SAVE_DELAY = 400; // ms
let saveTimer: Timer;

function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveState, SAVE_DELAY);
}

export function saveNow() {
  clearTimeout(saveTimer);
  if (isStarted) saveState();
}

// ---- redrawing when the width changes: charts and folded filters depend on it ----

const RESIZE_DELAY = 150; // ms
let resizeTimer: Timer;
let lastWidth = window.innerWidth;

function redrawOnNewWidth() {
  // the on-screen keyboard and the address bar of a phone change only the height
  if (window.innerWidth === lastWidth) return;
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(render, RESIZE_DELAY);
}

/** Call once the catalog is loaded. */
export function startRendering() {
  isStarted = true;
  window.addEventListener("pagehide", saveNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveNow();
  });
  window.addEventListener("resize", redrawOnNewWidth);
  render();
}
