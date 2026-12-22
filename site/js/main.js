// The entry of the site. Layers: data/ reads the files, logic/ calculates, store.js keeps the state, ui/ shows it
// (docs/development.md).
import { loadData } from "./data/load.js";
import { initStore, loadState } from "./store.js";
import { startCounter, takeShareMark } from "./ui/analytics.js";
import { closeCard, initCard, isCardOpen } from "./ui/card/card.js";
import { initCatalog } from "./ui/catalog/catalog.js";
import { searchTyped } from "./ui/catalog/search-box.js";
import { initCompare } from "./ui/compare/compare.js";
import { initTooltips } from "./ui/chart-tooltip.js";
import { initComparisonCars } from "./ui/comparison-cars.js";
import { initHelp } from "./ui/help.js";
import { initHow } from "./ui/how.js";
import { initInstall } from "./ui/install.js";
import { showLoaded, showLoadError } from "./ui/load-state.js";
import { startRoutes } from "./ui/routes.js";
import { initSettings } from "./ui/settings/settings.js";
import { initTabs, openFirstTab, openTab, tabPath } from "./ui/tabs.js";
import { initTour, offerTour } from "./ui/tour/tour.js";
import { startRendering } from "./ui/view.js";

function initLogo() {
  document.querySelector(".brand-home").addEventListener("click", (event) => {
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
