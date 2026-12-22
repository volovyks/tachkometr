// The range of an electric car as people meet it: official, real and in winter.

const WINTER_SHARE = 0.7; // heating takes about 30%
const WINTER_STEP = 10; // km

export const winterRange = ({ range }) => Math.round((range * WINTER_SHARE) / WINTER_STEP) * WINTER_STEP;

/** «602 / 510 / ❄ 360 км» */
export const rangesText = (car) =>
  `${[car.officialRange, car.range].filter((km) => km > 0).join(" / ")} / ❄ ${winterRange(car)} км`;
