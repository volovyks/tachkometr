// «Як ми рахуємо»: the explanation of the calculation. It opens as a screen of its own over «Налаштування»; Back closes it,
// and when it was opened from a card, brings the card back.
import { carById, state } from "../store.js";
import { countEvent } from "./analytics.js";
import { isCardOpen, leaveCard, openCard } from "./card/card.js";
import { $, onPress, replayAnimation } from "./dom.js";
import { scrollStyle } from "./feedback.js";
import { closeHelp } from "./help.js";
import { addStep, currentStep, isCardStep, replaceAddress, replaceStep, STEP } from "./history-steps.js";
import { currentTab, onOpenTabPress, openTab } from "./tabs.js";
import { escapeHtml } from "./text.js";

const ADDRESS = /^#how-([a-z]+)$/;
const LAYOUT_DELAY = 30; // ms; the opened section needs a moment to get its place on the page

const how = $("how");
let cardBefore = null; // { car, tab }: the card the explanation was opened from

export const sectionOfAddress = () => location.hash.match(ADDRESS)?.[1];

function setCardBefore(card) {
  cardBefore = card;
  how.querySelector(".howback").lastChild.textContent = card ? "До авто" : "Налаштування";
}

function showSection(section) {
  const target = $(`how-${section}`) ?? how;
  setTimeout(() => {
    target.scrollIntoView({ block: "center", behavior: scrollStyle() });
    replayAnimation(target, "flash");
  }, LAYOUT_DELAY);
}

export function openHow(section) {
  const address = `#how-${section}`;
  const card = isCardOpen() ? { car: carById(state.carId), tab: currentTab() } : null;
  closeHelp();
  if (card) leaveCard(); // its history step stays: Back returns to it
  openTab("settings");
  how.open = true;
  countEvent(`how/${section}`, `Як ми рахуємо: ${section}`);
  if (card) {
    (isCardStep() ? addStep : replaceStep)(STEP.how, address);
    setCardBefore(card);
  } else replaceAddress(address);
  showSection(section);
}

/** «Налаштування» pressed under the open explanation closes it, like a tab bar in an app. */
function closeHow() {
  if (!document.body.classList.contains("howscreen")) return false;
  if (cardBefore) {
    setCardBefore(null);
    replaceStep(null, "#settings");
  }
  how.open = false;
  window.scrollTo(0, 0);
  return true;
}

function followToggle() {
  if (document.body.classList.contains("howscreen") !== how.open) {
    document.body.classList.toggle("howscreen", how.open);
    if (how.open) window.scrollTo(0, 0);
  }
  const hasStep = currentStep() === STEP.how;
  if (how.open && !hasStep) addStep(STEP.how);
  else if (!how.open && hasStep) history.back();
}

function followBack() {
  const isHowStep = currentStep() === STEP.how;
  if (how.open && !isHowStep) how.open = false;
  // the closed explanation must not stay in the address: a reload would open it again
  if (!how.open && sectionOfAddress() && !cardBefore) replaceAddress("#settings");
  if (!cardBefore || isHowStep) return;
  const { car, tab } = cardBefore;
  setCardBefore(null);
  if (!isCardStep()) return;
  openTab(tab, { keepAddress: true });
  openCard(car);
}

/** A list of the topics on top, so that a phone reader can jump instead of scrolling nine screens. */
function fillContents() {
  const link = (paragraph) => {
    const name = paragraph.querySelector("strong").textContent.replace(/[.:]\s*$/, "");
    return `<a href="#${paragraph.id}" data-how-jump="${paragraph.id}">${escapeHtml(name)}</a>`;
  };
  $("howToc").innerHTML = [...document.querySelectorAll("#how > p[id^='how-']")].map(link).join("");
}

export function initHow() {
  fillContents();
  how.addEventListener("toggle", followToggle);
  how.querySelector("summary").addEventListener("click", () => {
    if (!how.open) countEvent("how/open", "Як ми рахуємо");
  });
  window.addEventListener("popstate", followBack);
  onOpenTabPress("settings", closeHow);
  onPress("[data-howlink]", (link, event) => {
    event.preventDefault();
    openHow(link.dataset.howlink);
  });
  onPress("[data-how-jump]", (link, event) => {
    event.preventDefault();
    $(link.dataset.howJump).scrollIntoView({ block: "start", behavior: scrollStyle() });
  });
}
