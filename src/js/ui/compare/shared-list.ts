// A link shows exactly the cars that were sent. A different list of one's own is kept aside, and «Повернути мій список» brings
// it back until the shown list is changed: from then on it is the visitor's own.
import { readStoredJson, removeStored, STORED, writeStoredJson } from "../../data/storage.ts";
import { carById, starredCars, state } from "../../store.ts";
import { $ } from "../dom.ts";
import { say } from "../feedback.ts";
import { NBSP } from "../text.ts";
import { onRender, render, saveNow } from "../view.ts";

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
export const starredIds = () => starredCars().map(({ id }) => id);

/** Ids of the cars. */
export interface KeptLists {
  own: string[];
  sent: string[];
}

/** Null when nothing is kept aside. */
export const keptList = () => readStoredJson(STORED.ownList) as KeptLists | null;
export const keepList = (lists: KeptLists | null) =>
  lists ? writeStoredJson(STORED.ownList, lists) : removeStored(STORED.ownList);

function starOnly(ids: string[]) {
  for (const car of state.cars) car.starred = ids.includes(car.id);
}

export function showSharedList(ids: string[]) {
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
  starOnly(keptList()!.own);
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
