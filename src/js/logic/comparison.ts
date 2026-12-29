// What the comparison says in one sentence: which car is cheaper to own, by how much and why.
import type { Car } from "../types.ts";
import { COST_PARTS, type Cost } from "./cost.ts";

const TIE = { usd: 50, share: 0.03 }; // a smaller difference is within the error of the estimate
const WORTH_SAYING = {
  loss: { usd: 30, share: 0.2 }, // of the whole difference
  price: { usd: 500, share: 0.05 } // of the other car's price
};

interface Threshold {
  usd: number;
  share: number;
}
type CostOf = (car: Car) => Cost;

const above = (value: number, { usd, share }: Threshold, base: number) => value > Math.max(usd, share * base);

export const cheapestFirst = (cars: Car[], costOf: CostOf) =>
  [...cars].sort((a, b) => costOf(a).total - costOf(b).total);

/**
 * Compares the two cheapest of the cars, per year. Null when there is nothing to compare.
 * saving: the part where the cheapest car wins most; loss: the part where it loses most; extraPrice: how much more it costs
 * to buy. Each is 0 or null when it is too small to mention.
 */
export function compareCosts(cars: Car[], costOf: CostOf) {
  if (cars.length < 2) return null;
  const sorted = cheapestFirst(cars, costOf);
  const [cheapest, next] = sorted;
  const last = sorted.at(-1)!;
  const cost = costOf(cheapest);
  const nextCost = costOf(next);
  const difference = nextCost.total - cost.total;
  const gains = COST_PARTS.map((part) => ({ part, amount: nextCost[part] - cost[part] }));
  gains.sort((a, b) => b.amount - a.amount);
  const saving = gains[0];
  const loss = { part: gains.at(-1)!.part, amount: -gains.at(-1)!.amount };
  const extraPrice = cheapest.price - next.price;
  return {
    cheapest,
    next,
    difference,
    isTie: difference < Math.max(TIE.usd, TIE.share * nextCost.total),
    saving: saving.amount > 0 ? saving : null,
    loss: above(loss.amount, WORTH_SAYING.loss, difference) ? loss : null,
    extraPrice: above(extraPrice, WORTH_SAYING.price, next.price) ? extraPrice : 0,
    last: { car: last, difference: costOf(last).total - cost.total }
  };
}

export type Comparison = NonNullable<ReturnType<typeof compareCosts>>;
