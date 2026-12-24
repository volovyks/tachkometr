// The card of a car: a dialog over any tab. It is a step in the browser's history, so Back closes it; closing it puts the
// focus back where it was opened from.
import { carById, state } from "../../store.js";
import { countCar } from "../car-events.js";
import { popCounter, swingNeedle, toggleCar, toggleKeepingPlace } from "../comparison-cars.js";
import { $, icon, onPress } from "../dom.js";
import { isCalm, pressThen, say, scrollStyle, turnOnPresses } from "../feedback.js";
import { addStep, currentStep, isCardStep, replaceStep, STEP } from "../history-steps.js";
import { fullName } from "../names.js";
import { shareCar } from "../pictures/share-car.js";
import { currentTab } from "../tabs.js";
import { onRender, render } from "../view.js";
import { cardHtml } from "./card-html.js";
import { initSections } from "./sections.js";
import { initTags } from "./tags.js";
import { pickedVersion } from "./version-picker.js";

const dialog = $("details");

export const isCardOpen = () => dialog.open;
const cardAddress = (car) => `#car=${encodeURIComponent(car.id)}`;

// ---- drawing ----

const SHRINK_WAY = 72; // px of scrolling, in which the heading gets its small size

/** The heading follows the finger, so it needs no animation of its own; with calm motion it changes at once. */
function shrinkHeading() {
  const way = Math.min(1, Math.max(0, dialog.scrollTop / SHRINK_WAY));
  dialog.style.setProperty("--shrink", isCalm() ? Math.floor(way) : way);
}

function drawCard() {
  $("dtBody").innerHTML = cardHtml(carById(state.carId));
  shrinkHeading();
}

// ---- opening ----

/** action: how it is counted, "open" or "variant" (another version of the same model picked in the card). */
export function openCard(car, { action = "open" } = {}) {
  const isOpen = isCardOpen();
  if (!isOpen) opener = document.activeElement;
  if (!isOpen || state.carId !== car.id) countCar(action, car);
  state.carId = car.id;
  render();
  if (isCardStep()) replaceStep(currentStep(), cardAddress(car));
  else addStep(STEP.card, cardAddress(car));
  if (isOpen) return;
  drawCard();
  dialog.showModal();
  shrinkHeading();
}

// ---- closing ----

let isStepKept = false; // Back returns to the card
let isLeavingStep = false; // history.back() was called and has not happened yet

export const closeCard = () => dialog.close();

/** Closes the card but keeps its step in the history, for a page opened over it. */
export function leaveCard() {
  isStepKept = isCardStep();
  dialog.close();
}

function leaveStep() {
  if (isStepKept) isStepKept = false;
  else if (currentStep() === STEP.linkedCard) replaceStep(null, `#${currentTab()}`);
  else if (currentStep() === STEP.card) {
    isLeavingStep = true;
    history.back();
  }
}

function followBack() {
  if (isCardOpen() && !isCardStep()) closeCard();
  if (!isLeavingStep) return;
  isLeavingStep = false;
  // a tab chosen while the card was open stays chosen after the card's step is gone
  if (location.hash !== `#${currentTab()}`) replaceStep(null, `#${currentTab()}`);
}

// ---- focus ----

const FOCUS_TIME = 1000; // ms; Back redraws the list once more after the card has closed
let opener = null;
let focusTarget = null; // { element, selector }

const isVisible = (element) => element.getClientRects().length > 0;

function restoreFocus() {
  if (!focusTarget || document.activeElement !== document.body) return;
  const { element, selector } = focusTarget;
  // the list may have been redrawn: then the same car is in another element
  const same = element.isConnected ? [element] : selector ? [...document.querySelectorAll(selector)] : [];
  same.find(isVisible)?.focus({ preventScroll: true });
}

function rememberFocus() {
  if (!opener || opener === document.body) return;
  const { edit, select } = opener.dataset;
  const selector = edit ? `[data-edit="${CSS.escape(edit)}"]` : select && `[data-select="${CSS.escape(select)}"]`;
  focusTarget = { element: opener, selector };
  opener = null;
  setTimeout(restoreFocus);
  setTimeout(() => {
    focusTarget = null;
  }, FOCUS_TIME);
}

// ---- adding to the comparison from the card ----

const ADDED_TIME = 800; // ms; long enough to read «Додано»

/**
 * Adding is the end of choosing: the button says «Додано», then the card closes, and the needle in the logo swings where it
 * can be seen. Taking a car off keeps the card open, so a slip is one press to fix.
 */
function addFromCard(car) {
  toggleKeepingPlace(car);
  const button = dialog.querySelector(".cmpb"); // the card has just been redrawn
  button.classList.add("added");
  button.removeAttribute("title");
  button.innerHTML = `${icon("check")}<span>Додано до порівняння</span>`;
  say(`Додано до порівняння: ${fullName(car)}`, button);
  setTimeout(() => {
    if (isCardOpen()) {
      if (!button.isConnected) return; // another version or car was picked meanwhile
      closeCard();
    }
    swingNeedle();
    popCounter();
  }, ADDED_TIME);
}

function pressCompare(button) {
  const car = carById(button.dataset.star);
  if (!dialog.contains(button)) {
    toggleCar(car);
    if (car.starred) swingNeedle();
  } else if (button.classList.contains("added"))
    return; // a second tap must not undo the first
  else if (car.starred) toggleKeepingPlace(car);
  else addFromCard(car);
}

// ---- presses ----

function pickVersionFrom(button) {
  const car = carById(state.carId);
  const picked = pickedVersion(car, button.dataset);
  const { scrollTop } = dialog;
  if (picked === car) drawCard();
  else openCard(picked, { action: "variant" });
  dialog.scrollTop = scrollTop;
}

/** A finger on the dark area around the card (a tablet) must not scroll the list behind it: older Safari does not obey CSS here. */
function holdPage(event) {
  if (event.target === dialog && event.cancelable) event.preventDefault();
}

export function initCard() {
  turnOnPresses();
  initTags();
  initSections(dialog);
  onRender(() => isCardOpen() && drawCard());
  dialog.addEventListener("scroll", shrinkHeading, { passive: true });
  dialog.addEventListener("touchmove", holdPage, { passive: false });
  dialog.addEventListener("close", leaveStep);
  dialog.addEventListener("close", rememberFocus);
  window.addEventListener("popstate", followBack);
  window.addEventListener("hashchange", () => setTimeout(restoreFocus));
  dialog.addEventListener("click", ({ target }) => {
    if (target === dialog || target.closest("[data-dt-close]")) closeCard();
  });
  onPress("[data-pick], [data-pick-all]", pickVersionFrom);
  onPress("[data-share-car]", (button) => shareCar(carById(button.dataset.shareCar), button));
  // ✕ may stand inside a row that opens the car: the innermost of the two answers
  onPress("[data-star], [data-edit], [data-select]", (element) => {
    const { star, edit, select } = element.dataset;
    if (star !== undefined) return pressCompare(element);
    const isSimilar = dialog.contains(element);
    pressThen(element, () => {
      openCard(carById(edit ?? select));
      if (isSimilar) dialog.scrollTo({ top: 0, behavior: scrollStyle() }); // the card now shows another car: its cost is on top
    });
  });
}
