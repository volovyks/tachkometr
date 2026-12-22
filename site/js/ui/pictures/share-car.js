// «Поділитися» in the card: a message with the car's name and cost, its picture and the link to its model page.
import { modelPageUrl } from "../../data/links.js";
import { carEventPath, carEventTitle, countCar } from "../car-events.js";
import { fullName } from "../names.js";
import { canSendPictures, sendMessage, siteUrl } from "../send.js";
import { shareCarText } from "../share-text.js";
import { carPicture } from "./car-picture.js";

const SHARE_MARK = "car";

/** The model page shows the car and its cost in a messenger's preview, and the page opens this version. */
const linkTo = (car) => modelPageUrl(car, siteUrl(), SHARE_MARK);

export function shareCar(car, button) {
  sendMessage(button, {
    label: button.querySelector("span"),
    title: fullName(car),
    text: `${shareCarText(car)} ${linkTo(car)}`,
    picture: canSendPictures() ? carPicture(car).file(`tachkometr-${car.id}.png`) : null,
    eventPath: (action, variant = "") => carEventPath(`${action}/car${variant}`, car),
    eventTitle: carEventTitle(car),
    countPress: (hasPicture) => countCar(`share/car${hasPicture ? "-img" : ""}`, car)
  });
}
