// Visit statistics with GoatCounter: page views, a few events, visits from shared links. What visitors are told about it:
// «Приватність» in index.html.

// only the public site counts: not previews and not local copies (scripts/mark_env.py changes these two for the test copy)
const PUBLIC_HOST = "tachkometr.com.ua";
const COUNTER = "https://tachkometr.goatcounter.com/count";
// a fixed version checked by its hash: a changed file on their server will not run here
const SCRIPT = {
  src: "https://gc.zgo.at/count.v5.js",
  integrity: "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ",
  crossOrigin: "anonymous",
  async: true
};

export interface Visit {
  path: string;
  title?: string;
  event?: boolean;
}
declare global {
  interface Window {
    /** Ours before their script has loaded: what to count. Then theirs. */
    goatcounter?: { path?: () => string; count?: (visit: Visit) => void };
  }
}

/** Loads the counter, which counts this view. pathOf: returns the address to count, when it is not the page's own. */
export function startCounter(pathOf?: () => string) {
  if (location.hostname !== PUBLIC_HOST) return;
  if (pathOf) window.goatcounter = { path: pathOf };
  const script = Object.assign(document.createElement("script"), SCRIPT);
  script.dataset.goatcounter = COUNTER;
  document.body.append(script);
}

function count(visit: Visit) {
  try {
    window.goatcounter!.count!(visit);
  } catch {
    // statistics must never break the page
  }
}

/** Counts a view of another part of the page. Before the counter is loaded there is none to add: it counts the first view. */
export function countView(path: string) {
  if (window.goatcounter?.count) count({ path });
}

/**
 * Counts an event. Names are "<action>/<kind>[-variant]/<id>": the id is last in the path, never in the title, so that
 * GoatCounter keeps one row per car. An event from the first moments waits for the counter.
 */
export function countEvent(path: string, title = path) {
  const send = () => count({ path, title, event: true });
  if (window.goatcounter?.count) send();
  else document.querySelector("script[data-goatcounter]")?.addEventListener("load", send);
}

/**
 * Links from «Поділитися» carry a mark: ?s=share, ?s=car … It is read once and taken off the address, so that a reload or
 * a bookmark is not counted as one more visit from a shared link. It says only that the link was shared, not by whom.
 */
export function takeShareMark() {
  const address = new URL(location.href);
  const mark = address.searchParams.get("s");
  if (mark === null) return "";
  // not searchParams.delete(): it would rewrite the other parameters too
  const rest = address.search
    .slice(1)
    .split("&")
    .filter((parameter) => !parameter.startsWith("s="));
  history.replaceState(
    history.state,
    "",
    location.pathname + (rest.length ? `?${rest.join("&")}` : "") + location.hash
  );
  return mark;
}
