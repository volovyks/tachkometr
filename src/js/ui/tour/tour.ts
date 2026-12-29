// The first-visit tour: a welcome, then the site's own path walked for real. Two cars are searched for, opened and added, «До
// порівняння» leads to the comparison, and a change of the mileage shows how the sums move.
//
// Nothing here is a mock-up: every step presses the site's own controls, by the visitor (a press on the lit-up place) or by
// the tour («Далі»). The tour only watches what the page shows. What it did itself (the example cars, the mileage, the search)
// is taken back at the end; what the visitor picked stays. «Показати підказки» in the settings starts it again.
import { readStored, STORED, writeStored } from "../../data/storage.ts";
import { NO_FILTERS } from "../../logic/filters.ts";
import { changeSettings, starredCars, state } from "../../store.ts";
import { closeCard, isCardOpen } from "../card/card.ts";
import { setSearch } from "../catalog/search-box.ts";
import { keepList, keptList, starredIds } from "../compare/shared-list.ts";
import { $ } from "../dom.ts";
import { currentTab, openTab } from "../tabs.ts";
import { render, saveNow } from "../view.ts";
import { tourMode } from "./mode.ts";
import { FIRST_SCREEN, LAST_SCREEN, type ScreenKey, SCREENS, STEP_COUNT, type Tour } from "./screens.ts";
import { drawSpotlight, forgetSpotlight } from "./spotlight.ts";

const START_DELAY = 350; // ms after the catalog is drawn

/** Null while there is no tour: startTour(), endTour() and watch() ask, the rest runs only during one. */
let tour: Tour = null!;

// ---- start and end ----

function takeBack({ keepsExamples }: { keepsExamples: boolean }) {
  const { picks, start, isOwnChange, before } = tour;
  if (!keepsExamples) for (const { car, isExample } of picks) if (isExample) car.starred = false;
  if (start && !isOwnChange) changeSettings({ years: start.years, km: start.km });
  setSearch(before.filter.q);
  state.filter = before.filter;
  const { ownList } = before;
  if (ownList && starredIds().sort().join() === [...ownList.sent].sort().join()) keepList(ownList);
}

/** The page is closed or reloaded halfway: the examples must not be saved as the visitor's own. */
function leavePage({ persisted }: PageTransitionEvent) {
  if (persisted) return endTour(); // the browser keeps the page for Back: it must not come back half-undone
  takeBack({ keepsExamples: false });
  saveNow();
}

export function endTour({ keepsExamples = false } = {}) {
  if (!tour) return;
  cancelAnimationFrame(tour.frame!);
  clearTimeout(tour.timer);
  document.removeEventListener("keydown", pressKey, true);
  window.removeEventListener("pagehide", leavePage);
  if (isCardOpen()) closeCard();
  tour.layer.remove();
  takeBack({ keepsExamples });
  tour = null!;
  Object.assign(tourMode, { isOn: false, isExample: false });
  writeStored(STORED.tour, "1");
  render();
  openTab(keepsExamples ? "compare" : "browse");
  window.scrollTo(0, 0);
  setTimeout(() => {
    if (document.activeElement === document.body) $(`tab-${currentTab()}`).focus({ preventScroll: true });
  });
}

function startTour() {
  if (tour) return;
  const layer = Object.assign(document.createElement("div"), { className: "tour" });
  layer.setAttribute("role", "dialog");
  layer.setAttribute("aria-modal", "true");
  layer.setAttribute("aria-label", "Як користуватися сайтом");
  layer.setAttribute("aria-describedby", "tourT tourD");
  tour = {
    layer,
    screen: null,
    picks: [],
    isOwnSearch: false,
    isOwnChange: false,
    start: null,
    before: { filter: state.filter, starred: starredCars(), ownList: keptList() }
  };
  Object.assign(tourMode, { isOn: true, isExample: true });
  state.filter = { ...state.filter, ...NO_FILTERS, q: "" }; // filters left from earlier would hide what the tour looks for
  render();
  document.body.append(layer);
  layer.addEventListener("click", pressLayer);
  document.addEventListener("keydown", pressKey, true);
  window.addEventListener("pagehide", leavePage);
  showWelcome();
  tour.frame = requestAnimationFrame(watch);
}

/** For a first visit to an empty comparison. A link shows its own thing first, and the tour waits for the next visit. */
export function offerTour() {
  setTimeout(() => {
    if (readStored(STORED.tour)) return;
    if (starredCars().length)
      writeStored(STORED.tour, "1"); // a returning visitor already knows the way
    else if (!isCardOpen() && !$<HTMLDetailsElement>("how").open) startTour();
  }, START_DELAY);
}

// ---- screens ----

function showWelcome() {
  const logo = document.querySelector(".brand .logo")!.outerHTML.replace(' class="logo"', "");
  tour.layer.innerHTML =
    `<div class="tour-dim"></div><div class="tour-hi">${logo}<h2 id="tourT">Вітаємо в Тачко<b>Метрі</b>!</h2>` +
    '<p id="tourD">Тут видно, скільки авто коштує насправді: не лише покупка, а й пальне, сервіс і знецінення. Знайдімо два авто й порівняймо їх.</p>' +
    '<button type="button" class="tour-go" data-tour="next">Спробувати →</button><button type="button" class="tour-skip" data-tour="skip">Пропустити</button></div>';
  tour.layer.querySelector<HTMLElement>(".tour-go")!.focus();
}

function tipHtml(screen: ScreenKey, text: string) {
  const { step, title } = SCREENS[screen];
  const isLast = screen === LAST_SCREEN;
  const bars = Array.from({ length: STEP_COUNT }, (_, i) => `<i${i < step ? ' class="on"' : ""}></i>`);
  const hasExamples = tour.picks.some(({ isExample }) => isExample);
  const skip =
    isLast && !hasExamples
      ? ""
      : `<button type="button" class="tour-skip" data-tour="skip">${isLast ? "Прибрати приклади" : "Пропустити"}</button>`;
  const back = screen === FIRST_SCREEN ? "" : '<button type="button" class="tour-back" data-tour="back">Назад</button>';
  return (
    `<div class="tour-dim"></div><svg class="tour-mask" aria-hidden="true"><path/></svg><div class="tour-tip" style="visibility:hidden">` +
    `<div class="tour-k">КРОК ${step} ІЗ ${STEP_COUNT}<span class="tour-bars">${bars.join("")}</span></div>` +
    `<h3 id="tourT">${title}</h3><p id="tourD">${text}</p><div class="tour-nav${isLast ? " end" : ""}">${skip}${back}` +
    `<button type="button" class="tour-go" data-tour="next">${isLast ? "Готово ✓" : "Далі →"}</button></div></div>`
  );
}

/** isReturn: a card was closed without adding the car, so the same search goes on instead of a new one. */
function showScreen(screen: ScreenKey, { isReturn = false } = {}) {
  const { layer } = tour;
  tour.screen = screen;
  layer.classList.remove("wait");
  SCREENS[screen].enter?.(tour, isReturn);
  const host = isCardOpen() ? $("details") : document.body; // an open card is above everything else on the page
  if (layer.parentNode !== host) host.append(layer);
  tour.text = SCREENS[screen].text(tour);
  layer.classList.add("spot");
  layer.innerHTML = tipHtml(screen, tour.text);
  forgetSpotlight();
  drawSpotlight(layer, SCREENS[screen].targets(tour));
  layer.querySelector<HTMLElement>(".tour-go")!.focus({ preventScroll: true });
}

/** On every frame: the visitor may get ahead on their own (open the car, press a number), and the tour follows. */
function watch() {
  if (!tour) return;
  if (tour.screen) {
    const screen = SCREENS[tour.screen];
    const reached = screen.reached?.(tour);
    if (reached) showScreen(reached, { isReturn: SCREENS[reached].step === screen.step });
    else {
      const text = screen.text(tour);
      if (text !== tour.text) tour.layer.querySelector("#tourD")!.innerHTML = text;
      tour.text = text;
    }
    drawSpotlight(tour.layer, SCREENS[tour.screen].targets(tour));
  }
  tour.frame = requestAnimationFrame(watch);
}

// ---- «Далі», «Назад», keys and presses on the page ----

const isWaiting = () => tour.layer.classList.contains("wait");

function goOn() {
  if (isWaiting()) return;
  if (!tour.screen) return showScreen(FIRST_SCREEN);
  if (tour.screen === LAST_SCREEN) return endTour({ keepsExamples: true });
  const next = SCREENS[tour.screen].next!(tour);
  if (next) showScreen(next);
}

/** Forgets the car of search `index` and takes it off, unless it was in the comparison before the tour. */
function dropPicks(index: number) {
  for (const { car } of tour.picks.splice(index)) car.starred = tour.before.starred.includes(car);
  render();
}

function goBack() {
  if (isWaiting() || !tour.screen || tour.screen === FIRST_SCREEN) return;
  const { back, dropsFrom, dropsChange } = SCREENS[tour.screen];
  if (isCardOpen()) closeCard();
  if (dropsFrom !== undefined) dropPicks(dropsFrom);
  if (dropsChange) {
    changeSettings({ years: tour.start!.years, km: tour.start!.km });
    render();
  }
  showScreen(back!);
}

const isSearching = () => Boolean(tour.screen && SCREENS[tour.screen].isSearch);

function searchOwn() {
  if (tour.isOwnSearch) return;
  tour.isOwnSearch = true;
  tourMode.isExample = false;
  clearTimeout(tour.timer);
  setSearch("");
  render();
}

function moveFocus(isBackwards: boolean) {
  const stops = [...tour.layer.querySelectorAll<HTMLElement>("button")];
  if (isSearching()) stops.push($("q")); // the lit-up field is part of the round
  const step = isBackwards ? stops.length - 1 : 1;
  stops[(stops.indexOf(document.activeElement as HTMLElement) + step) % stops.length].focus();
}

function pressKey(event: KeyboardEvent) {
  const { key, target, shiftKey } = event;
  const isTyping = target === $("q");
  const actions: Record<string, false | (() => void)> = {
    Escape: () => endTour(),
    Tab: () => moveFocus(shiftKey),
    Enter: isTyping && goOn,
    ArrowRight: !isTyping && goOn,
    ArrowLeft: !isTyping && goBack
  };
  if (actions[key]) {
    event.preventDefault();
    event.stopPropagation();
    actions[key]();
  } else if (isTyping && key.length === 1) searchOwn();
}

/** What is under the tour's layer at the pointer. */
function elementUnder({ clientX, clientY }: MouseEvent) {
  tour.layer.style.pointerEvents = "none";
  const element = document.elementFromPoint(clientX, clientY)!;
  tour.layer.style.pointerEvents = "";
  return element;
}

function pressLayer(event: MouseEvent) {
  const target = event.target as Element;
  const action = target.closest<HTMLElement>("[data-tour]")?.dataset.tour;
  if (action === "skip") return endTour();
  if (action === "back") return goBack();
  if (action === "next") return goOn();
  if (!tour.screen || isWaiting() || target.closest(".tour-tip")) return;
  const pressed = elementUnder(event);
  const { targets, pressTarget } = SCREENS[tour.screen];
  const isLit = targets(tour).some((group) => group.some((element) => element?.contains(pressed)));
  if (!isLit) return;
  if (isSearching() && pressed.closest(".field")) {
    searchOwn();
    $("q").focus();
  } else pressTarget?.(tour, pressed);
}

export const initTour = () => $("tourAgain").addEventListener("click", startTour);
