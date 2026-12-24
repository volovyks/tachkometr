// The sections of the comparison under the ranking fold under their headings. What one opens stays open in this browser.
import { readStoredJson, STORED, writeStoredJson } from "../../data/storage.js";
import { $ } from "../dom.js";
import { scrollStyle } from "../feedback.js";
import { render } from "../view.js";

const ALL_FOLDED = { radar: 1, cum: 1, star: 1 }; // so that the ranking is the first thing seen
const savedFolds = () => ({ ...(readStoredJson(STORED.folds) ?? ALL_FOLDED) });

export const isSavedAsFolded = (name) => Boolean(savedFolds()[name]);

export function saveFold(name, isShut) {
  const folds = savedFolds();
  if (isShut) folds[name] = 1;
  else delete folds[name];
  writeStoredJson(STORED.folds, folds);
}

const toggleOf = (section) => section.querySelector(".ftog");
const isFolded = (section) => section.classList.contains("shut");

function setFolded(section, isShut) {
  section.classList.toggle("shut", isShut);
  toggleOf(section).setAttribute("aria-expanded", String(!isShut));
}

function toggleSection(section) {
  const isShut = !isFolded(section);
  setFolded(section, isShut);
  saveFold(toggleOf(section).dataset.fold, isShut);
  render(); // charts measure their width, so they are drawn once they are seen
}

/** «Згорнути» at the end of a section: a chart on a phone is taller than the screen, so its heading is out of sight. */
function foldFromEnd(section) {
  toggleSection(section);
  const stickyBar = parseFloat(getComputedStyle(section).scrollMarginTop);
  if (section.getBoundingClientRect().top < stickyBar)
    section.scrollIntoView({ block: "start", behavior: scrollStyle() });
  toggleOf(section).focus({ preventScroll: true }); // a plain focus() would scroll on its own
}

export function initFolds() {
  for (const section of $("vizArea").querySelectorAll(".fold")) {
    setFolded(section, isSavedAsFolded(toggleOf(section).dataset.fold));
    // the whole heading folds the section, not only its words
    section.querySelector("h2").addEventListener("click", ({ target }) => {
      if (!target.closest(".hq")) toggleSection(section);
    });
    section.querySelector("[data-fold-close]").addEventListener("click", () => foldFromEnd(section));
  }
}
