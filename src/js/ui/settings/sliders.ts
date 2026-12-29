// The sliders that split something in two: city and highway, home and stations, electricity and petrol.
import type { SettingKey } from "../../types.ts";
import { electricityPrice, electricShare } from "../../logic/cost.ts";
import { state, terms } from "../../store.ts";
import { $ } from "../dom.ts";
import { unitPrice } from "../money.ts";

/** An ordinary plug-in hybrid: the slider stands at its share until the visitor sets one. */
const TYPICAL_PLUG_IN = { electricShare: 60, range: 45 };

interface Side {
  /** The id of the element. */
  label: string;
  name: string;
  /** The class of its colour. */
  mark: string;
}

/** isAbout: «≈» before the numbers. */
function drawSlider(
  key: SettingKey,
  percent: number,
  { left, right, isAbout = false }: { left: Side; right: Side; isAbout?: boolean }
) {
  const slider = $<HTMLInputElement>(key);
  const about = isAbout ? "≈" : "";
  const rest = 100 - percent;
  const mark = (side: Side) => `<i class="sw ${side.mark}"></i>`;
  slider.value = String(percent);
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
