// The orders of the catalog and the comparison: see SORTS in store.js.
import { costOf, popularityOf, state } from "../store.js";
import { fullName } from "./names.js";

const byTotal = (a, b) => costOf(a).total - costOf(b).total;

const COMPARE = {
  pop: (a, b) => popularityOf(b) - popularityOf(a) || byTotal(a, b),
  total: byTotal,
  value: (a, b) => a.price - b.price,
  acc: (a, b) => (a.acceleration || Infinity) - (b.acceleration || Infinity) || 0, // Infinity − Infinity is NaN
  year: (a, b) => b.year - a.year || a.price - b.price,
  name: (a, b) => fullName(a).localeCompare(fullName(b))
};

export const catalogOrder = () => COMPARE[state.filter.bsort];

/** The comparison follows the catalog, except popularity: there the cheapest to own goes first. */
export const comparisonOrder = () => (state.filter.bsort === "pop" ? byTotal : catalogOrder());
