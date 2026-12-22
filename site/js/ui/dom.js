// Small helpers for the page: elements, presses, icons.

export const $ = (id) => document.getElementById(id);

/** Calls the handler with the element that fits the selector, now or later in the page, when it or something in it is pressed. */
export function onPress(selector, handler) {
  document.addEventListener("click", (event) => {
    const element = event.target.closest(selector);
    if (element) handler(element, event);
  });
}

/** Status texts are read aloud when they change, so an equal text is not written again. */
export function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** Restarts a CSS animation that a class turns on. */
export function replayAnimation(element, className) {
  element.classList.remove(className);
  void element.offsetWidth; // the browser must lay the page out without the class first
  element.classList.add(className);
}

/** An icon from the <symbol>s at the top of index.html. */
export const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export const chevron = ({ isUp = false } = {}) =>
  `<svg class="chev${isUp ? " up" : ""}" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** The «?» button; the texts are in help-texts.js. */
export const helpButton = (topic) =>
  `<button type="button" class="hq" data-help="${topic}" aria-label="Пояснення">?</button>`;

/** The page without the sidebar: phones, tablets, narrow windows. The same width is in styles.css. */
const NARROW_PAGE = matchMedia("(max-width: 899px)");
export const isNarrowPage = () => NARROW_PAGE.matches;
