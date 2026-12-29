// What the site keeps in this browser. Nothing works worse than usual when the browser forbids it (private windows).

// the names are a contract with browsers that already have saved data: never rename them
const KEY = "car-true-cost-v4";
export const STORED = {
  state: KEY, // cars in the comparison, tags, filters, settings (store.ts)
  tab: `${KEY}-tab`, // the last open tab; index.html reads it too
  howDone: `${KEY}-howdone`, // «1» once a car was added to the comparison; index.html reads it too
  folds: `${KEY}-fold`, // folded sections of the comparison
  ownList: `${KEY}-own`, // the own comparison, while a shared one is shown
  tour: `${KEY}-tour`, // «1» once the first-visit tour was seen
  app: `${KEY}-app` // «1» once the site was opened as an installed app
} as const;
type StoredName = (typeof STORED)[keyof typeof STORED];

export function readStored(name: StoredName) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function writeStored(name: StoredName, text: string) {
  try {
    localStorage.setItem(name, text);
  } catch {
    // no storage or no room: the site works without saving
  }
}

export function removeStored(name: StoredName) {
  try {
    localStorage.removeItem(name);
  } catch {
    // nothing was stored either
  }
}

/** Whatever was saved, maybe by an older version of the site: check it before use. */
export function readStoredJson(name: StoredName): unknown {
  try {
    return JSON.parse(readStored(name)!); // null is «null» for JSON
  } catch {
    return null;
  }
}

export const writeStoredJson = (name: StoredName, value: unknown) => writeStored(name, JSON.stringify(value));
