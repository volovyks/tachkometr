// A link shows exactly the cars that were sent. A different list of one's own is kept aside, and «Повернути мій список» brings
// it back until the shown list is changed: from then on it is the visitor's own.
import { readStoredJson, removeStored, STORED, writeStoredJson } from "../../data/storage.js";
import { carById, starredCars, state } from "../../store.js";
import { $ } from "../dom.js";
import { say } from "../feedback.js";
import { NBSP } from "../text.js";
import { onRender, render, saveNow } from "../view.js";

const sameIds = (a, b) => a.length === b.length && a.every((id) => b.includes(id));
export const starredIds = () => starredCars().map(({ id }) => id);

/** { own, sent }: ids of the cars; null when nothing is kept aside. */
export const keptList = () => readStoredJson(STORED.ownList);
export const keepList = (lists) => (lists ? writeStoredJson(STORED.ownList, lists) : removeStored(STORED.ownList));

function starOnly(ids) {
  for (const car of state.cars) car.starred = ids.includes(car.id);
}

export function showSharedList(ids) {
  const own = starredIds();
  if (own.length && !sameIds(own, ids)) keepList({ own, sent: ids });
  starOnly(ids);
  saveNow();
}

function drawOffer() {
  const kept = keptList();
  const isShown = kept && sameIds(starredIds(), kept.sent);
  if (kept && !isShown) keepList(null);
  const count = isShown ? kept.own.filter(carById).length : 0;
  $("ownBack").hidden = !count;
  $("ownBackBtn").textContent = `Повернути мій список (${count}${NBSP}авто)`;
}

function bringBack() {
  starOnly(keptList().own);
  keepList(null);
  render();
  const tab = $("tab-compare");
  say("Ваш список повернуто", tab);
  tab.focus({ preventScroll: true }); // the button is gone
}

export function initSharedList() {
  $("ownBackBtn").addEventListener("click", bringBack);
  onRender(drawOffer);
}
