// The «Порівняння» tab.
import { starredCars } from "../../store.js";
import { $ } from "../dom.js";
import { isTabOpen } from "../tabs.js";
import { onRender } from "../view.js";
import { initShareComparison } from "../pictures/share-comparison.js";
import { initFolds } from "./folds.js";
import { drawMoneyChart, initMoneyChart } from "./money-chart.js";
import { drawProfiles, initProfileChart } from "./profile-chart.js";
import { drawRanking, initRanking } from "./ranking.js";
import { initSharedList } from "./shared-list.js";
import { drawTable } from "./table.js";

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
