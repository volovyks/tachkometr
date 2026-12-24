// The sliders that split something in two: city and highway, home and stations, electricity and petrol.
import { electricityPrice, electricShare } from "../../logic/cost.js";
import { state, terms } from "../../store.js";
import { $ } from "../dom.js";
import { unitPrice } from "../money.js";

/** An ordinary plug-in hybrid: the slider stands at its share until the visitor sets one. */
const TYPICAL_PLUG_IN = { electricShare: 60, range: 45 };

/** left, right: { label: the element, name, mark: the class of its colour }. isAbout: «≈» before the numbers. */
function drawSlider(key, percent, { left, right, isAbout = false }) {
  const slider = $(key);
  const about = isAbout ? "≈" : "";
  const rest = 100 - percent;
  const mark = (side) => `<i class="sw ${side.mark}"></i>`;
  slider.value = percent;
  slider.style.setProperty("--p", `${percent}%`);
  slider.setAttribute("aria-valuetext", `${left.name} ${percent}%, ${right.name.toLowerCase()} ${rest}%`);
  $(left.label).innerHTML = `${mark(left)}${left.name} <b>${about}${percent}%</b>`;
  $(right.label).innerHTML = `${right.name} <b>${about}${rest}%</b>${mark(right)}`;
}

function drawPlugInShare() {
  const isAutomatic = state.settings.phevEl < 0;
  drawSlider("phevEl", Math.round(electricShare(TYPICAL_PLUG_IN, terms()) * 100), {
    left: { label: "phevElLbl", name: "На електриці", mark: "sw-ev" },
    right: { label: "phevIceLbl", name: "На бензині", mark: "sw-petrol" },
    isAbout: isAutomatic
  });
  $("phevNote").textContent = isAutomatic
    ? "Рахуємо для кожного авто окремо, тут показано типове. Посуньте, щоб задати своє число."
    : "Ваше число діє для всіх плагін-гібридів.";
}

export function drawSliders() {
  const { cityShare, homeShare } = terms();
  drawSlider("cityShare", cityShare, {
    left: { label: "cityLbl", name: "Місто", mark: "sw-city" },
    right: { label: "hwyLbl", name: "Траса", mark: "sw-hwy" }
  });
  drawSlider("homeShare", homeShare, {
    left: { label: "homeLbl", name: "Вдома", mark: "sw-home" },
    right: { label: "pubLbl", name: "На станціях", mark: "sw-pub" }
  });
  $("blendOut").textContent = `У середньому ви платите ${unitPrice(electricityPrice(terms()))} за кВт·год`;
  drawPlugInShare();
}
