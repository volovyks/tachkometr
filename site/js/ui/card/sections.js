// The parts of the card under the version: panels that fold under their headings, like the ones of the comparison. The card is
// redrawn on every change, so what is folded is kept in the browser, together with the folds of the comparison.
import { isSavedAsFolded, saveFold } from "../compare/folds.js";
import { chevron, icon } from "../dom.js";

const foldKey = (name) => `card-${name}`;

/** name: "cost", "specs" or "similar"; image: the icon of the heading; help: its "?" button. */
export function cardSection({ name, image, title, help = "" }, content) {
  const open = isSavedAsFolded(foldKey(name)) ? "" : " open";
  return (
    `<details class="dtsec" data-section="${name}"${open}><summary><h4>${icon(image)}<span>${title}</span>${help}</h4>${chevron()}</summary>` +
    `${content}</details>`
  );
}

export function initSections(dialog) {
  // «toggle» does not bubble, so it is caught on the way down; it also comes for every open section that was just drawn
  dialog.addEventListener(
    "toggle",
    ({ target }) => {
      const { section } = target.dataset;
      if (section && isSavedAsFolded(foldKey(section)) === target.open) saveFold(foldKey(section), !target.open);
    },
    true
  );
}
