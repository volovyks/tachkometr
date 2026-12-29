// The six parts of the yearly cost (COST_PARTS in logic/cost.ts) as people see them: names and colours, the same in the card,
// the comparison, the pictures and the model pages.
import type { HelpTopic } from "./help-texts.ts";
import { type Cost, COST_PARTS, type CostPart } from "../logic/cost.ts";
import { sum } from "../logic/numbers.ts";
import { periodMoney, perPeriodText } from "./money.ts";
import { escapeHtml } from "./text.ts";

interface PartView {
  name: string;
  /** In the comparison table on a phone. */
  shortName?: string;
  /** In the legend of the pictures. */
  inPicture: string;
  /** After «економить …». */
  where: string;
  color: string;
  help: HelpTopic;
}

export const COST_PART_VIEW: Record<CostPart, PartView> = {
  energy: {
    name: "Пальне чи зарядка",
    inPicture: "Пальне",
    where: "на пальному чи зарядці",
    color: "--seg-fuel",
    help: "energy"
  },
  upkeep: {
    name: "ТО, ремонти й шини",
    inPicture: "ТО й ремонти",
    where: "на ТО, ремонтах і шинах",
    color: "--seg-svc",
    help: "svc"
  },
  fees: {
    name: "Страховка, податок, паркування",
    shortName: "Страховка й податки",
    inPicture: "Страховка й ін.",
    where: "на страховці, податку й паркуванні",
    color: "--seg-run",
    help: "fees"
  },
  depreciation: {
    name: "Знецінення",
    inPicture: "Знецінення",
    where: "на знеціненні",
    color: "--seg-dep",
    help: "dep"
  },
  lostIncome: {
    name: "Недоотриманий дохід від грошей",
    shortName: "Втрачений дохід",
    inPicture: "Гроші в авто",
    where: "на недоотриманому доході від грошей",
    color: "--seg-opp",
    help: "opp"
  },
  oneOff: {
    name: "Разові витрати: купівля й продаж",
    shortName: "Купівля й продаж",
    inPicture: "Купівля, продаж",
    where: "на разових витратах при купівлі й продажу",
    color: "--seg-loan",
    help: "extra"
  }
};

export const shortPartName = (part: CostPart) => COST_PART_VIEW[part].shortName ?? COST_PART_VIEW[part].name;

/** A part as a share of the whole bar, from 0 to 1. A negative part (a car that gains value) takes no place in the bar. */
export function partShares(cost: Cost) {
  const sizes = COST_PARTS.map((part) => Math.max(cost[part], 0));
  const whole = sum(sizes);
  return COST_PARTS.map((part, i) => ({ part, share: whole > 0 ? sizes[i] / whole : 0 }));
}

/** The coloured bar of what the cost is made of. tipOf: the tooltip of a part. */
export function costBar(cost: Cost, tipOf: (part: CostPart, text: string) => string) {
  return partShares(cost)
    .map(({ part, share }) => {
      const { name, color } = COST_PART_VIEW[part];
      const tip = tipOf(part, `${name}: ${periodMoney(cost[part])} ${perPeriodText()}`);
      return `<i style="width:${(share * 100).toFixed(2)}%;background:var(${color})" data-tip="${escapeHtml(tip)}"></i>`;
    })
    .join("");
}

export const colorChip = (part: CostPart) =>
  `<span class="chip" style="background:var(${COST_PART_VIEW[part].color})"></span>`;
