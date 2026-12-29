// The notes behind the «?» buttons. With a mouse a note opens on hover, elsewhere on a press; one at a time.
import { carById, state } from "../store.ts";
import { $, onPress, type Timer } from "./dom.ts";
import { exampleTexts } from "./examples.ts";
import { HELP, type HelpNote, type HelpTopic } from "./help-texts.ts";
import { onRender } from "./view.ts";

const HOVER_DELAY = 250; // ms to move the pointer from the button to the link in the note
const GAP = 8; // px between the note, the button and the edge of the screen

const note = Object.assign(document.createElement("div"), { id: "hpop", hidden: true });
note.setAttribute("role", "tooltip");
let openButton: HTMLElement | null = null;
let hasMouse = false;
let hoverTimer: Timer;

export function closeHelp() {
  note.hidden = true;
  openButton?.setAttribute("aria-expanded", "false");
  openButton = null;
}

function noteHtml({ text, section }: HelpNote) {
  const examples = exampleTexts();
  const template = typeof text === "function" ? text(carById(state.carId)!) : text;
  const filled = template.replace(/\{(\w+)\}/g, (_, name) => examples[name]);
  const more = section ? `<a href="#how-${section}" data-howlink="${section}">Детальніше про розрахунок →</a>` : "";
  return `<p>${filled}</p>${more}`;
}

/** Under the button, or above it when there is no room below. */
function placeNote(button: HTMLElement) {
  const { left, width, top, bottom } = button.getBoundingClientRect();
  const { offsetWidth, offsetHeight } = note;
  const mostLeft = document.documentElement.clientWidth - offsetWidth - GAP;
  const above = top - offsetHeight - GAP;
  const fitsBelow = bottom + GAP + offsetHeight <= window.innerHeight - GAP;
  note.style.left = `${Math.max(GAP, Math.min(mostLeft, left + width / 2 - offsetWidth / 2))}px`;
  note.style.top = `${fitsBelow || above <= GAP ? bottom + GAP : above}px`;
}

function openHelp(button: HTMLElement) {
  closeHelp();
  note.innerHTML = noteHtml(HELP[button.dataset.help as HelpTopic]);
  const host = button.closest("dialog") ?? document.body; // an open dialog hides the rest of the page
  if (note.parentNode !== host) host.append(note);
  note.hidden = false;
  openButton = button;
  button.setAttribute("aria-expanded", "true");
  placeNote(button);
}

function initHover() {
  const partOf = (element: EventTarget | null) =>
    (element as Element | null)?.closest?.<HTMLElement>(".hq, #hpop") ?? null;
  document.addEventListener("pointerover", ({ pointerType, target }) => {
    if (pointerType !== "mouse") return;
    hasMouse = true;
    const part = partOf(target);
    if (!part) return;
    clearTimeout(hoverTimer);
    if (part !== note && part !== openButton) openHelp(part);
  });
  document.addEventListener("pointerout", ({ pointerType, target, relatedTarget }) => {
    const part = partOf(target);
    if (pointerType !== "mouse" || !openButton || !part || part === partOf(relatedTarget)) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(closeHelp, HOVER_DELAY);
  });
}

function initPresses() {
  onPress(".hq", (button, event) => {
    event.preventDefault(); // the button may stand in the label of a field
    if (button !== openButton) return openHelp(button);
    // a mouse has already opened the note by hovering: a click must not close it
    const isMouse = event.pointerType === "mouse" || (event.detail > 0 && hasMouse);
    if (!isMouse) closeHelp();
  });
  document.addEventListener("click", ({ target }) => {
    if (openButton && !(target as Element).closest(".hq, #hpop")) closeHelp();
  });
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !openButton) return;
      event.preventDefault(); // closes only the note, not the card under it
      event.stopPropagation();
      const button = openButton;
      closeHelp();
      button.focus();
    },
    true
  );
}

/**
 * A «?» inside a field's label must not get into the field's spoken name («Де їздите Пояснення»), and each «?» says what it
 * explains instead of a row of equal «Пояснення».
 */
function nameButtonsAndFields() {
  const textOf = (element: Element) => {
    const copy = element.cloneNode(true) as Element;
    for (const button of copy.querySelectorAll(".hq")) button.replaceWith(" ");
    return copy.textContent.replace(/\s+/g, " ").trim();
  };
  for (const group of document.querySelectorAll("[aria-labelledby]")) {
    const label = $(group.getAttribute("aria-labelledby")!);
    if (!label?.querySelector(".hq")) continue; // the title of the card is not there until the card opens
    group.setAttribute("aria-label", textOf(label));
    group.removeAttribute("aria-labelledby");
  }
  for (const label of document.querySelectorAll("label")) {
    const button = label.querySelector(".hq");
    if (!button) continue;
    const text = textOf(label);
    if (label.control && !label.control.hasAttribute("aria-label")) label.control.setAttribute("aria-label", text);
    button.setAttribute("aria-label", `Пояснення: ${text}`);
  }
}

function fillExamples() {
  const examples = exampleTexts();
  for (const element of document.querySelectorAll<HTMLElement>("[data-number]"))
    element.textContent = examples[element.dataset.number!];
}

export function initHelp() {
  document.body.append(note);
  nameButtonsAndFields();
  initPresses();
  initHover();
  const closeIfOpen = () => openButton && closeHelp();
  window.addEventListener("scroll", closeIfOpen, { passive: true });
  window.addEventListener("resize", closeIfOpen);
  onRender(fillExamples);
}
