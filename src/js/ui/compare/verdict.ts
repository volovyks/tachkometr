// The comparison in one or two sentences, for the picture and the message that «Поділитися» sends.
import type { Car } from "../../types.ts";
import { compareCosts } from "../../logic/comparison.ts";
import { costOf, terms } from "../../store.ts";
import { COST_PART_VIEW } from "../cost-parts.ts";
import { money, periodMoney, perPeriodText, shortMoney } from "../money.ts";
import { shortestNames } from "../names.ts";
import { yearsText } from "../text.ts";

/** Null for fewer than two cars. */
export function verdictText(cars: Car[]) {
  const verdict = compareCosts(cars, costOf);
  if (!verdict) return null;
  const { cheapest, next, difference, isTie, saving, loss, extraPrice } = verdict;
  const names = shortestNames(cars);
  const perPeriod = `${periodMoney(difference)} ${perPeriodText()}`;
  if (isTie) {
    const title = `${names.get(cheapest)} і ${names.get(next)} обійдуться майже однаково: різниця лише ${perPeriod}.`;
    return { title, details: "", isTie };
  }
  const { years } = terms();
  const reasons: string[] = [];
  if (saving)
    reasons.push(
      `Найбільше економить ${COST_PART_VIEW[saving.part].where}: ${periodMoney(saving.amount)} ${perPeriodText()}`
    );
  if (loss) reasons.push(`хоча ${COST_PART_VIEW[loss.part].where} втрачає ${periodMoney(loss.amount)}`);
  // the car cheaper to own is often the dearer one to buy: this is the point of the whole site
  if (extraPrice) reasons.push(`${reasons.length ? "і " : "Хоча "}купити його на ${shortMoney(extraPrice)} дорожче`);
  const wholeTime = years > 1 ? `За ${yearsText(years)} володіння це ${money(difference * years)}.` : "";
  return {
    title: `${names.get(cheapest)} обійдеться на ${perPeriod} дешевше, ніж ${names.get(next)}.`,
    details: [wholeTime, reasons.length && `${reasons.join(", ")}.`].filter(Boolean).join(" "),
    isTie
  };
}

export type Verdict = NonNullable<ReturnType<typeof verdictText>>;
