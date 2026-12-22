// The units next to the price fields, and where the prices and the exchange rate come from.
import { defaults, state } from "../../store.js";
import { $ } from "../dom.js";
import { currencySign, formatNumber } from "../text.js";

export function drawUnits() {
  for (const unit of document.querySelectorAll("[data-unit]"))
    unit.textContent = `${currencySign(state.currency)}/${unit.dataset.unit}`;
  const { rates, ratesNote, pricesNote } = defaults;
  const hryvnias = (rate) => `${formatNumber(rate, 2)} грн`;
  $("pricesNote").textContent = pricesNote;
  $("rateNote").textContent =
    `1 $ = ${hryvnias(rates.UAH)}, 1 € = ${hryvnias(rates.UAH / rates.EUR)}. ${ratesNote}. Усі ціни в таблиці авто — у доларах, ми їх лише перераховуємо.`;
}
