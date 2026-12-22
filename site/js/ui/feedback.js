// How the site answers a press and speaks to screen readers. The rules: docs/ux.md.

/** For people who turned motion off, scrolls and animations jump instead of gliding. */
export const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const scrollStyle = () => (isCalm() ? "auto" : "smooth");

export const isTouchScreen = () => matchMedia("(pointer: coarse)").matches;

const LIVE_REGION_ID = "say";
const READER_DELAY = 50; // ms; a screen reader notices the text only when it changes a moment after the region is emptied

function liveRegion() {
  const region = Object.assign(document.createElement("p"), { id: LIVE_REGION_ID, className: "sr" });
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  return region;
}

/** Says the text to screen readers. near: the pressed element; an open dialog hides the rest of the page from them. */
export function say(text, near) {
  const region = document.getElementById(LIVE_REGION_ID) ?? liveRegion();
  const host = near?.closest("dialog") ?? document.body;
  if (region.parentNode !== host) host.append(region);
  region.textContent = "";
  setTimeout(() => {
    region.textContent = text;
  }, READER_DELAY);
}

const CONFIRM_TIME = 2500; // ms
const BLINK_TIME = 120;

const confirmations = new WeakMap(); // button → { usualHtml, timers }

/** The button itself says what happened, «✓ Скопійовано», then its label comes back. A second press blinks the answer. */
export function confirmPress(button, text, label = button) {
  const isRepeated = confirmations.has(button);
  const usualHtml = isRepeated ? confirmations.get(button).usualHtml : label.innerHTML;
  cancelConfirmation(button);
  const show = () => {
    label.textContent = `✓ ${text}`;
    button.classList.add("done");
  };
  const restore = () => {
    label.innerHTML = usualHtml;
    cancelConfirmation(button);
  };
  const timers = [setTimeout(restore, CONFIRM_TIME)];
  if (isRepeated) {
    label.textContent = "…";
    timers.push(setTimeout(show, BLINK_TIME));
  } else show();
  confirmations.set(button, { usualHtml, timers });
  say(text, button);
}

/** Forgets the answer without bringing the label back: for a button that is drawn anew. */
export function cancelConfirmation(button) {
  confirmations.get(button)?.timers.forEach(clearTimeout);
  confirmations.delete(button);
  button.classList.remove("done");
}
