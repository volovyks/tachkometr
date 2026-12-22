// «Поділитися підбіркою»: a message with the verdict, the picture and a link that opens the same comparison. On a computer the
// picture has a link of its own that downloads it.
import { starredCars } from "../../store.js";
import { countEvent } from "../analytics.js";
import { verdictText } from "../compare/verdict.js";
import { $, onPress } from "../dom.js";
import { confirmPress, isTouchScreen } from "../feedback.js";
import { canSendPictures, copyText, sendMessage, siteUrl } from "../send.js";
import { onRender } from "../view.js";
import { comparisonPicture } from "./comparison-picture.js";

const PICTURE_NAME = "tachkometr-porivnyannya.png";
const SHARE_MARK = "share";

const linkTo = (cars) =>
  `${siteUrl()}?s=${SHARE_MARK}#compare=${cars.map(({ id }) => encodeURIComponent(id)).join(",")}`;

function messageText(cars) {
  const verdict = verdictText(cars);
  if (verdict) return `${verdict.title} Порахуйте свої авто в ТачкоМетрі:`;
  const [{ name }] = cars; // the only one
  return `Моя підбірка авто: ${name}. Скільки кожне реально коштує на рік, у ТачкоМетрі:`;
}

function shareComparison(button) {
  const cars = starredCars();
  if (!cars.length) return;
  const link = linkTo(cars);
  const hasPicture = cars.length > 1 && canSendPictures();
  sendMessage(button, {
    label: button.querySelector(".sl"),
    title: "Моя підбірка авто в ТачкоМетрі",
    text: `${messageText(cars)} ${link}`,
    picture: hasPicture ? comparisonPicture(cars).file(PICTURE_NAME) : null,
    eventPath: (action, variant = "") => `${action}/compare${variant}`,
    eventTitle: "Поділилися підбіркою",
    countPress: (isPictureSent) => {
      const count = String(cars.length);
      countEvent("share/compare", count);
      if (!isPictureSent) return;
      countEvent("share/compare-image", count);
      copyText(link); // Facebook and Instagram drop the text that comes with a picture: the link is ready to paste
    }
  });
}

function downloadPicture(button) {
  const cars = starredCars();
  copyText(linkTo(cars));
  countEvent("share/compare-image-post", String(cars.length));
  Object.assign(document.createElement("a"), {
    download: PICTURE_NAME,
    href: comparisonPicture(cars).dataUrl()
  }).click();
  confirmPress(button, "Збережено, посилання скопійовано");
}

export function initShareComparison() {
  $("shareCmp").addEventListener("click", ({ currentTarget }) => shareComparison(currentTarget));
  onPress("[data-cmpimg]", downloadPicture);
  onRender(() => {
    const { length } = starredCars();
    $("shareN").textContent = length ? `${length} авто` : "";
    // a phone sends the picture from the share menu
    $("cmpVerdict").hidden = length < 2 || isTouchScreen();
  });
}
