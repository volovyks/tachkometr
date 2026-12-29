// Small helpers for the page: elements, presses, icons.
import type { HelpTopic } from "./help-texts.ts";

/** An element that index.html has. Kind: what it is, where more than HTMLElement matters. */
export const $ = <Kind extends Element = HTMLElement>(id: string) => document.getElementById(id) as Element as Kind;

export type Timer = ReturnType<typeof setTimeout>;

/** Calls the handler with the element that fits the selector, now or later in the page, when it or something in it is pressed. */
export function onPress(selector: string, handler: (element: HTMLElement, event: PointerEvent) => void) {
  document.addEventListener("click", (event) => {
    const element = (event.target as Element).closest<HTMLElement>(selector);
    if (element) handler(element, event);
  });
}

/** Status texts are read aloud when they change, so an equal text is not written again. */
export function setText(element: Element, text: string) {
  if (element.textContent !== text) element.textContent = text;
}

/** Restarts a CSS animation that a class turns on. */
export function replayAnimation(element: HTMLElement, className: string) {
  element.classList.remove(className);
  void element.offsetWidth; // the browser must lay the page out without the class first
  element.classList.add(className);
}

/** An icon from the <symbol>s at the top of index.html. */
export const icon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export const chevron = ({ isUp = false } = {}) =>
  `<svg class="chev${isUp ? " up" : ""}" aria-hidden="true"><use href="#i-chev"/></svg>`;

/** The «?» button; the texts are in help-texts.ts. */
export const helpButton = (topic: HelpTopic) =>
  `<button type="button" class="hq" data-help="${topic}" aria-label="Пояснення">?</button>`;

/** The page without the sidebar: phones, tablets, narrow windows. The same width is in css/tokens.css. */
const NARROW_PAGE = matchMedia("(max-width: 899px)");
export const isNarrowPage = () => NARROW_PAGE.matches;
