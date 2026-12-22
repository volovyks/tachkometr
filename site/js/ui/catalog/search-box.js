// The search field above the catalog.
import { state } from "../../store.js";
import { $ } from "../dom.js";
import { render } from "../view.js";
import { showFirstPage } from "./page.js";

const TYPING_PAUSE = 150; // ms
let typingTimer;

const field = $("q");
const showClearButton = () => ($("qx").hidden = !field.value);

/** Searches at once; the page is not drawn yet. */
export function setSearch(text) {
  clearTimeout(typingTimer);
  field.value = text;
  state.filter.q = text.trim();
  showClearButton();
  showFirstPage();
}

function clearSearch() {
  setSearch("");
  render();
  field.focus();
}

/** What was typed while the catalog was loading. */
export function searchTyped() {
  if (field.value) setSearch(field.value);
}

/** The field shows the saved search, but is never rewritten under the hands of someone who is typing. */
export function drawSearchBox() {
  if (document.activeElement !== field && field.value.trim() !== state.filter.q) field.value = state.filter.q;
  showClearButton();
}

export function initSearchBox() {
  field.addEventListener("input", () => {
    showClearButton();
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
      state.filter.q = field.value.trim();
      showFirstPage();
      render();
    }, TYPING_PAUSE);
  });
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !field.value) return;
    event.preventDefault();
    clearSearch();
  });
  $("qx").addEventListener("click", clearSearch);
}
