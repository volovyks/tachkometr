// The «Порівняння» tab.
import { starredCars } from "../../store.ts";
import { $ } from "../dom.ts";
import { isTabOpen } from "../tabs.ts";
import { onRender } from "../view.ts";
import { initShareComparison } from "../pictures/share-comparison.ts";
import { initFolds } from "./folds.ts";
import { drawMoneyChart, initMoneyChart } from "./money-chart.ts";
import { drawProfiles, initProfileChart } from "./profile-chart.ts";
import { drawRanking, initRanking } from "./ranking.ts";
import { initSharedList } from "./shared-list.ts";
import { drawTable } from "./table.ts";

function drawCompare() {
  const hasCars = starredCars().length > 0;
  $("cmpEmpty").hidden = hasCars;
  $("vizArea").hidden = !hasCars;
  if (!hasCars || !isTabOpen("compare")) return;
  drawRanking();
  drawMoneyChart();
  drawProfiles();
  drawTable();
}

export function initCompare() {
  initRanking();
  initMoneyChart();
  initProfileChart();
  initFolds();
  initSharedList();
  initShareComparison();
  onRender(drawCompare);
}
