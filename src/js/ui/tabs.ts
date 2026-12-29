// The three tabs: «Каталог», «Порівняння», «Налаштування». Each keeps its place on the page; a tab one chooses is a step in
// the browser's history.
import { readStored, STORED, writeStored } from "../data/storage.ts";
import { countView } from "./analytics.ts";
import { hideTooltip } from "./chart-tooltip.ts";
import { $, onPress } from "./dom.ts";
import { scrollStyle } from "./feedback.ts";
import { addStep, replaceStep } from "./history-steps.ts";
import { tourMode } from "./tour/mode.ts";
import { render } from "./view.ts";

export const TABS = ["browse", "compare", "settings"] as const;
export type Tab = (typeof TABS)[number];
export const isTab = (name: string | null): name is Tab => TABS.includes(name as Tab);

let current: Tab | null = null; // only until openFirstTab()
const scrollPlaces: Partial<Record<Tab, number>> = {};

export const currentTab = () => current!;
export const isTabOpen = (name: Tab) => current === name;

/** The address of the open tab, for the visit statistics. */
export const tabPath = () => `${location.pathname}#${current}`;

/** keepAddress: the tab follows the address (Back, a link), so the address is already right. */
export function openTab(name: Tab, { keepAddress = false } = {}) {
  const isFirst = current === null;
  const isNew = name !== current;
  if (isNew && !isFirst) scrollPlaces[current!] = window.scrollY;
  current = name;
  document.body.classList.toggle("on-browse", name === "browse");
  for (const tab of TABS) {
    $(`pane-${tab}`).hidden = tab !== name;
    $(`tab-${tab}`).setAttribute("aria-selected", String(tab === name));
  }
  if (!keepAddress && location.hash !== `#${name}`) {
    const change = isNew && !tourMode.isOn ? addStep : replaceStep; // the tour moves between tabs without leaving steps
    change(null, `#${name}`);
  }
  writeStored(STORED.tab, name);
  hideTooltip();
  render();
  if (!isNew) return;
  window.scrollTo(0, scrollPlaces[name] ?? 0);
  if (!isFirst) countView(tabPath()); // the counter counts the first view itself
}

/** The tab of the address, or the one that was open last time. */
export function openFirstTab() {
  const wanted = location.hash.startsWith("#how-") ? "settings" : location.hash.slice(1);
  openTab([wanted, readStored(STORED.tab)].find(isTab) ?? "browse", { keepAddress: true });
}

const againHandlers: Partial<Record<Tab, () => boolean>> = {};
/** What a press on the open tab does instead of going to its top. The handler returns false to leave it as usual. */
export function onOpenTabPress(name: Tab, handler: () => boolean) {
  againHandlers[name] = handler;
}

export function initTabs() {
  for (const button of document.querySelectorAll<HTMLElement>(".tabs [data-tab]")) {
    const tab = button.dataset.tab as Tab;
    button.addEventListener("click", () => {
      if (!isTabOpen(tab)) openTab(tab);
      else if (!againHandlers[tab]?.()) window.scrollTo({ top: 0, behavior: scrollStyle() });
    });
  }
  onPress("[data-goto]", (button, event) => {
    event.preventDefault();
    openTab(button.dataset.goto as Tab);
  });
}
