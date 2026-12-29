// The parts of the card under the version: panels that fold under their headings, like the ones of the comparison. The card is
// redrawn on every change, so what is folded is kept in the browser, together with the folds of the comparison.
import { isSavedAsFolded, saveFold } from "../compare/folds.ts";
import { chevron, icon } from "../dom.ts";

const foldKey = (name: string) => `card-${name}`;

interface Section {
  name: "cost" | "specs" | "similar";
  /** The icon of the heading. */
  image: string;
  title: string;
  /** The «?» button of the heading. */
  help?: string;
}

export function cardSection({ name, image, title, help = "" }: Section, content: string) {
  const open = isSavedAsFolded(foldKey(name)) ? "" : " open";
  return (
    `<details class="dtsec" data-section="${name}"${open}><summary><h4>${icon(image)}<span>${title}</span>${help}</h4>${chevron()}</summary>` +
    `${content}</details>`
  );
}

export function initSections(dialog: HTMLDialogElement) {
  // «toggle» does not bubble, so it is caught on the way down; it also comes for every open section that was just drawn
  dialog.addEventListener(
    "toggle",
    ({ target }) => {
      const details = target as HTMLDetailsElement;
      const { section } = details.dataset;
      if (section && isSavedAsFolded(foldKey(section)) === details.open) saveFold(foldKey(section), !details.open);
    },
    true
  );
}
