// The screens of the first-visit tour, by the site's own path. Each one is:
//   step, title, text(tour)   the text is asked again on every frame, so it follows what happens on the page
//   enter(tour, isReturn)     gets the page ready
//   targets(tour)             what is lit up: lists of elements, a frame around each list
//   next(tour)                «Далі»: does the step for the visitor; may return the key of the next screen
//   pressTarget(tour, element) a press on a lit-up place
//   reached(tour)             the key of another screen when the visitor got there on their own
//   back                      the key of the screen before; dropsFrom, dropsChange: what «Назад» takes back on the way
import { THOUSAND } from "../../logic/numbers.js";
import { carById, changeSettings, costOf, state } from "../../store.js";
import { closeCard, isCardOpen } from "../card/card.js";
import { setSearch } from "../catalog/search-box.js";
import { $, isNarrowPage } from "../dom.js";
import { isCalm } from "../feedback.js";
import { periodMoney, perPeriodText } from "../money.js";
import { modelName } from "../names.js";
import { isTabOpen, openTab } from "../tabs.js";
import { escapeHtml, plainNumber, roundTo, yearsText } from "../text.js";
import { render } from "../view.js";
import { tourMode } from "./mode.js";

export const STEP_COUNT = 5;
export const FIRST_SCREEN = "findFirst";
export const LAST_SCREEN = "difference";

// an affordable pair, and the mileage turns it around: at 15 thousand km a year the Octavia is a little cheaper, at
// EXAMPLE_KM the electric Bolt clearly is
const EXAMPLE_CARS = ["Octavia", "Bolt"];
const EXAMPLE_KM = 50000;
const USUAL_KM = 10000; // when the visitor's own mileage is the example one already

const TYPING = { letter: 170, first: 500, second: 900 }; // ms; the second search waits until the first car is seen on top
const FOUND_TIME = 600; // ms to see what was found
const CARD_TIME = 260; // ms until an opened card is in place
const LIT_MODELS = 3;
const LOW_SCREEN = 720; // px; there the tip needs the room, and it says the sums itself

const search = () => $("q").value.trim();
const foundRows = () => [...document.querySelectorAll("#restList li.mrow")].slice(0, LIT_MODELS); // without the pinned cars
const openFirstFound = () => foundRows()[0]?.querySelector(".row").click();
const compareButton = () => document.querySelector("#restList .lgo");
const addButton = () => $("details").querySelector(".cmpb");
const costPanel = () => $("cmpHead").closest(".panel");

function searchFor(text) {
  setSearch(text);
  render();
}

// ---- 1 and 2: find a car and add it ----

/** Letter by letter through the field's own «input», so that the list narrows down as it does for a person. */
function typeExample(tour, name, delay) {
  if (isCalm()) return searchFor(name);
  tour.timer = setTimeout(() => {
    const field = $("q");
    field.value = name.slice(0, field.value.length + 1);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    if (field.value.length < name.length) typeExample(tour, name, TYPING.letter);
  }, delay);
}

function setOwnSearch(tour, isOwn) {
  tour.isOwnSearch = isOwn;
  tourMode.isExample = !isOwn;
}

function findScreen({ index, title, lead, ...screen }) {
  const example = EXAMPLE_CARS[index];
  return {
    ...screen,
    step: index + 1,
    title,
    isSearch: true,
    text: ({ isOwnSearch }) => {
      if (!isOwnSearch) return `${lead} Відкрийте авто зі списку або впишіть у пошук своє.`;
      if (search() && !foundRows().length) return "Нічого не знайшли. Спробуйте іншу назву.";
      return "Впишіть марку чи модель і відкрийте авто зі списку.";
    },
    enter: (tour, isReturn) => {
      openTab("browse");
      window.scrollTo(0, 0);
      if (isReturn) return;
      setOwnSearch(tour, false);
      searchFor("");
      typeExample(tour, example, index ? TYPING.second : TYPING.first);
    },
    targets: () => [[$("q").closest(".field")], foundRows()],
    pressTarget: (tour, element) => {
      clearTimeout(tour.timer);
      element.closest("li").querySelector(".row").click();
    },
    next: (tour) => {
      clearTimeout(tour.timer);
      if (tour.isOwnSearch && search() && foundRows().length) return openFirstFound();
      setOwnSearch(tour, false);
      if (state.filter.q === example) return openFirstFound();
      searchFor(example);
      tour.layer.classList.add("wait");
      tour.timer = setTimeout(() => {
        tour.layer.classList.remove("wait");
        openFirstFound();
      }, FOUND_TIME);
    }
  };
}

/** The open card: its own «Додати до порівняння» adds the car, shows that it did and closes the card. */
function addScreen({ index, title, found, ...screen }) {
  const isFirstPick = ({ picks, car }) => index > 0 && picks[0].car === car;
  const pressAdd = (tour) => {
    const { car, wasAdded, isOwnSearch, picks } = tour;
    if (wasAdded) {
      if (!isFirstPick(tour)) picks[index] = { car, isExample: false };
      closeCard();
      return;
    }
    picks[index] = { car, isExample: !isOwnSearch };
    tour.layer.classList.add("wait"); // the button answers «Додано», then the card closes by itself
    addButton().click();
  };
  return {
    ...screen,
    step: index + 1,
    title,
    text: (tour) => {
      if (!tour.wasAdded) return "Тут уся вартість цієї версії. Іншу модифікацію й рік можна вибрати в цій же картці.";
      return isFirstPick(tour)
        ? "Це авто ви щойно додали. Поверніться й знайдіть інше."
        : "Це авто вже є у вашому порівнянні.";
    },
    enter: (tour) => {
      tour.car = carById(state.carId);
      tour.wasAdded = tour.car.starred;
      setTimeout(() => addButton()?.scrollIntoView({ block: "center" }), CARD_TIME);
    },
    targets: () => [[addButton()]],
    pressTarget: pressAdd,
    next: pressAdd,
    reached: ({ picks }) => {
      if (isCardOpen()) return null;
      return picks[index] ? found : screen.back;
    }
  };
}

// ---- 3 to 5: compare and change the settings ----

const totalsNow = ({ picks }) => picks.map(({ car }) => ({ name: modelName(car), total: costOf(car).total }));
const cheaperOf = ([first, second]) => (first.total <= second.total ? first : second);

function cheaperText(totals, lead) {
  const difference = Math.abs(totals[0].total - totals[1].total);
  return `${lead} <b>${escapeHtml(cheaperOf(totals).name)}</b>: на ${periodMoney(difference)} ${perPeriodText()}.`;
}

const yearsAndMileage = () => [...$("cmpBar").querySelectorAll(".cbg")];
const hasChanged = ({ start }) => state.settings.km !== start.km || state.settings.years !== start.years;
const thousands = (km) => plainNumber(roundTo(km / THOUSAND, 0.1));

function pressSetting(tour, element) {
  const button = element.closest("[data-setting]");
  if (!button) return;
  tour.isOwnChange = true;
  button.click();
}

function differenceText(tour) {
  const { start } = tour;
  const { km, years } = state.settings;
  const totals = totalsNow(tour);
  const changes = [
    km !== start.km && `${thousands(start.km)} → <b>${thousands(km)} тис. км</b> на рік`,
    years !== start.years && `${plainNumber(start.years)} → <b>${yearsText(years)}</b> володіння`
  ].filter(Boolean);
  const rows = totals.map(({ name, total }, i) => {
    const before = periodMoney(start.totals[i].total);
    return `<span>${escapeHtml(name)}</span><span>${before} → <b>${periodMoney(total)}</b></span>`;
  });
  const isSame = cheaperOf(totals).name === cheaperOf(start.totals).name;
  const verdict = cheaperText(totals, isSame ? "Дешевше, як і було," : "Тепер дешевше");
  return `${changes.join(", ")}<span class="tour-diff">${rows.join("")}</span>${verdict}`;
}

export const SCREENS = {
  findFirst: findScreen({
    index: 0,
    title: "Знайдіть перше авто",
    lead: `Для прикладу шукаємо ${EXAMPLE_CARS[0]}.`,
    reached: () => isCardOpen() && "addFirst"
  }),
  addFirst: addScreen({ index: 0, title: "Додайте до порівняння", back: "findFirst", found: "findSecond" }),
  findSecond: findScreen({
    index: 1,
    title: "Знайдіть друге авто",
    lead: "Тепер шукаємо, з чим порівняти.",
    reached: () => isCardOpen() && "addSecond",
    back: "findFirst",
    dropsFrom: 0
  }),
  addSecond: addScreen({ index: 1, title: "Додайте й друге", back: "findSecond", found: "goCompare" }),
  goCompare: {
    step: 3,
    title: "Перейдіть до порівняння",
    text: () => "Обидва авто тепер зверху каталогу. Порівняймо їх.",
    enter: () => {
      searchFor("");
      openTab("browse");
      window.scrollTo(0, 0);
      if (compareButton().getBoundingClientRect().bottom > window.innerHeight / 2)
        compareButton().scrollIntoView({ block: "center" });
    },
    targets: () => [[compareButton()]],
    pressTarget: () => compareButton().click(),
    next: () => compareButton().click(),
    reached: () => isTabOpen("compare") && "compare",
    back: "findSecond",
    dropsFrom: 1
  },
  compare: {
    step: 4,
    title: "Порівняйте",
    text: (tour) =>
      `${cheaperText(totalsNow(tour), "Дешевше обходиться")} Кольорова смужка показує, на що йдуть гроші: пальне, ремонти, знецінення та інше.`,
    enter: () => {
      openTab("compare");
      costPanel().scrollIntoView({ block: "start" });
    },
    targets: () => [[costPanel()]],
    next: () => "adjust",
    back: "goCompare"
  },
  adjust: {
    step: 5,
    title: "Підлаштуйте під себе",
    text: () =>
      "Скільки років ви їздитимете цим авто і скільки кілометрів на рік? Натисніть своє значення, і суми перерахуються.",
    enter: (tour) => {
      openTab("compare");
      window.scrollTo(0, 0);
      const { years, km } = state.settings;
      tour.start = { years, km, totals: totalsNow(tour) };
      tour.isOwnChange = false;
    },
    targets: () => [yearsAndMileage()],
    pressTarget: pressSetting,
    next: () => {
      changeSettings({ km: state.settings.km >= EXAMPLE_KM ? USUAL_KM : EXAMPLE_KM });
      render();
    },
    reached: (tour) => hasChanged(tour) && "difference",
    back: "compare"
  },
  difference: {
    step: 5,
    title: "Ось різниця",
    text: differenceText,
    targets: () =>
      isNarrowPage() && window.innerHeight < LOW_SCREEN ? [yearsAndMileage()] : [yearsAndMileage(), [$("rank")]],
    pressTarget: pressSetting,
    reached: (tour) => !hasChanged(tour) && "adjust", // back at the value it started from: nothing to show
    back: "adjust",
    dropsChange: true
  }
};
