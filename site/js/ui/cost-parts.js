// The six parts of the yearly cost (COST_PARTS in logic/cost.js) as people see them: names and colours, the same in the card,
// the comparison, the pictures and the model pages.

export const COST_PART_VIEW = {
  energy: { name: "Пальне чи зарядка", color: "--seg-fuel", help: "energy" },
  upkeep: { name: "ТО, ремонти й шини", color: "--seg-svc", help: "svc" },
  fees: {
    name: "Страховка, податок, паркування",
    shortName: "Страховка й податки",
    color: "--seg-run",
    help: "fees"
  },
  depreciation: { name: "Знецінення", color: "--seg-dep", help: "dep" },
  lostIncome: {
    name: "Недоотриманий дохід від грошей",
    shortName: "Втрачений дохід",
    color: "--seg-opp",
    help: "opp"
  },
  oneOff: {
    name: "Разові витрати: купівля й продаж",
    shortName: "Купівля й продаж",
    color: "--seg-loan",
    help: "extra"
  }
};

export const shortPartName = (part) => COST_PART_VIEW[part].shortName ?? COST_PART_VIEW[part].name;
