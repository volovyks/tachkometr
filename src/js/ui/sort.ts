// The orders of the catalog and the comparison: see SORTS in store.ts.
import type { Car } from "../types.ts";
import { costOf, popularityOf, type Sort, state } from "../store.ts";
import { fullName } from "./names.ts";

type Order = (a: Car, b: Car) => number;

const byTotal: Order = (a, b) => costOf(a).total - costOf(b).total;

const COMPARE: Record<Sort, Order> = {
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
