// The message that «Поділитися» in the card sends.
import { costOf, state } from "../store.js";
import { headlineMoney, perPeriodText } from "./money.js";
import { fullName } from "./names.js";
import { formatNumber, yearsText } from "./text.js";

/** The sum is the same as on the model page the link opens (scripts/build_model_pages.js). */
export function shareCarText(car) {
  const { km, years } = state.settings;
  const sum = `≈${headlineMoney(costOf(car).total)} ${perPeriodText()}`;
  return `${fullName(car)} коштує ${sum} з усім: пальне, ремонти, страховка й знецінення (при ${formatNumber(km)} км на рік, володіння ${yearsText(years)}). Порахуйте зі своїми цифрами в ТачкоМетрі:`;
}
