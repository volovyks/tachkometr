// What the site keeps in this browser. Nothing works worse than usual when the browser forbids it (private windows).

// the names are a contract with browsers that already have saved data: never rename them
const KEY = "car-true-cost-v4";
export const STORED = {
  state: KEY, // cars in the comparison, tags, filters, settings (store.js)
  tab: `${KEY}-tab`, // the last open tab; index.html reads it too
  howDone: `${KEY}-howdone`, // «1» once a car was added to the comparison; index.html reads it too
  folds: `${KEY}-fold`, // folded sections of the comparison
  ownList: `${KEY}-own`, // the own comparison, while a shared one is shown
  tour: `${KEY}-tour`, // «1» once the first-visit tour was seen
  app: `${KEY}-app` // «1» once the site was opened as an installed app
};

export function readStored(name) {
  try {
    return localStorage.getItem(name);
  } catch {
    return null;
  }
}

export function writeStored(name, text) {
  try {
    localStorage.setItem(name, text);
  } catch {
    // no storage or no room: the site works without saving
  }
}

export function removeStored(name) {
  try {
    localStorage.removeItem(name);
  } catch {
    // nothing was stored either
  }
}

export function readStoredJson(name) {
  try {
    return JSON.parse(readStored(name));
  } catch {
    return null;
  }
}

export const writeStoredJson = (name, value) => writeStored(name, JSON.stringify(value));
