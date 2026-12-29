// The entry of the site. Layers: data/ reads the files, logic/ calculates, store.ts keeps the state, ui/ shows it
// (docs/development.md).
import { loadData } from "./data/load.ts";
import { initStore, loadState } from "./store.ts";
import { startCounter, takeShareMark } from "./ui/analytics.ts";
import { closeCard, initCard, isCardOpen } from "./ui/card/card.ts";
import { initCatalog } from "./ui/catalog/catalog.ts";
import { searchTyped } from "./ui/catalog/search-box.ts";
import { initCompare } from "./ui/compare/compare.ts";
import { initTooltips } from "./ui/chart-tooltip.ts";
import { initComparisonCars } from "./ui/comparison-cars.ts";
import { initHelp } from "./ui/help.ts";
import { initHow } from "./ui/how.ts";
import { initInstall } from "./ui/install.ts";
import { showLoaded, showLoadError } from "./ui/load-state.ts";
import { startRoutes } from "./ui/routes.ts";
import { initSettings } from "./ui/settings/settings.ts";
import { initTabs, openFirstTab, openTab, tabPath } from "./ui/tabs.ts";
import { initTour, offerTour } from "./ui/tour/tour.ts";
import { startRendering } from "./ui/view.ts";

declare global {
  /** The code works. index.html looks at it: without it, the page got a mix of old and new files. */
  var __tmStarted: boolean | undefined;
}

function initLogo() {
  document.querySelector(".brand-home")!.addEventListener("click", (event) => {
    event.preventDefault();
    if (isCardOpen()) closeCard();
    openTab("browse");
    window.scrollTo(0, 0);
  });
}

/** Everything that works before the catalog is loaded. */
function initPage() {
  history.scrollRestoration = "manual"; // Back that closes a card must not move the page
  initTabs();
  initLogo();
  initCatalog();
  initCard();
  initCompare();
  initComparisonCars();
  initSettings();
  initTooltips();
  initHelp();
  initHow();
  initTour();
  initInstall();
}

async function start() {
  const shareMark = takeShareMark();
  initPage();
  openFirstTab();
  globalThis.__tmStarted = true;
  startCounter(tabPath);
  try {
    initStore(await loadData());
  } catch (error) {
    showLoadError();
    console.error("The catalog could not be loaded", error);
    return;
  }
  loadState();
  searchTyped();
  showLoaded();
  startRendering();
  startRoutes(shareMark);
  offerTour();
}

start();
