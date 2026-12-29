// The units next to the price fields, and where the prices and the exchange rate come from.
import { defaults, state } from "../../store.ts";
import { $ } from "../dom.ts";
import { currencySign, formatNumber } from "../text.ts";

export function drawUnits() {
  for (const unit of document.querySelectorAll<HTMLElement>("[data-unit]"))
    unit.textContent = `${currencySign(state.currency)}/${unit.dataset.unit}`;
  const { rates, ratesNote, pricesNote } = defaults;
  const hryvnias = (rate: number) => `${formatNumber(rate, 2)} грн`;
  $("pricesNote").textContent = pricesNote;
  $("rateNote").textContent =
    `1 $ = ${hryvnias(rates.UAH)}, 1 € = ${hryvnias(rates.UAH / rates.EUR)}. ${ratesNote}. Ціни авто в каталозі — у доларах.`;
}
