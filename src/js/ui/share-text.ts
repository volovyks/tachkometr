// The message that «Поділитися» in the card sends.
import type { Car } from "../types.ts";
import { costOf, state } from "../store.ts";
import { headlineMoney, perPeriodText } from "./money.ts";
import { fullName } from "./names.ts";
import { formatNumber, yearsText } from "./text.ts";

/** The sum is the same as on the model page the link opens (scripts/build_model_pages.ts). */
export function shareCarText(car: Car) {
  const { km, years } = state.settings;
  const sum = `≈${headlineMoney(costOf(car).total)} ${perPeriodText()}`;
  return `${fullName(car)} коштує ${sum} з усім: пальне, ремонти, страховка й знецінення (при ${formatNumber(km)} км на рік, володіння ${yearsText(years)}). Порахуйте зі своїми цифрами в ТачкоМетрі:`;
}
