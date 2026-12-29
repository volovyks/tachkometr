// «Поділитися» in the card: a message with the car's name and cost, its picture and the link to its model page.
import type { Car } from "../../types.ts";
import { modelPageUrl } from "../../data/links.ts";
import { carEventPath, carEventTitle, countCar } from "../car-events.ts";
import { fullName } from "../names.ts";
import { canSendPictures, sendMessage, siteUrl } from "../send.ts";
import { shareCarText } from "../share-text.ts";
import { carPicture } from "./car-picture.ts";

const SHARE_MARK = "car";

/** The model page shows the car and its cost in a messenger's preview, and the page opens this version. */
const linkTo = (car: Car) => modelPageUrl(car, siteUrl(), SHARE_MARK);

export function shareCar(car: Car, button: HTMLElement) {
  sendMessage(button, {
    label: button.querySelector("span")!,
    title: fullName(car),
    text: `${shareCarText(car)} ${linkTo(car)}`,
    picture: canSendPictures() ? carPicture(car).file(`tachkometr-${car.id}.png`) : null,
    eventPath: (action, variant = "") => carEventPath(`${action}/car${variant}`, car),
    eventTitle: carEventTitle(car),
    countPress: (hasPicture) => countCar(`share/car${hasPicture ? "-img" : ""}`, car)
  });
}
