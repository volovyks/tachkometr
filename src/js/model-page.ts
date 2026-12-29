// The script of the static pages: auto/<model>/ and auto/<brand>/ (scripts/build_model_pages.ts) and rating/
// (scripts/build_rating.ts). Counts the visit, «Поділитися», and shows the version that a shared link is about.
import { countEvent, startCounter, takeShareMark } from "./ui/analytics.ts";
import { sendMessage } from "./ui/send.ts";

const page = {
  path: location.pathname.match(/auto\/([^/]+)\/$/)?.[1] ?? "auto",
  title: document.title.replace(/[:|].*/, "").trim()
};
/** …/?car=<id> or #car=<id>: the version that «Поділитися» in the app was pressed for */
const sentId = decodeURIComponent((location.search + location.hash).match(/[?#&]car=([^&#]+)/)?.[1] ?? "");

function countShareVisit(mark: string) {
  if (mark === "car" && sentId) countEvent(`fromshare/car/${sentId}`, "Відкрили авто за посиланням (сторінка моделі)");
  if (mark === "page") countEvent(`fromshare/page/${page.path}`, page.title);
}

/** Links to the calculator open the version that was sent. */
function openSentVersion() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-app]"))
    link.hash = `car=${encodeURIComponent(sentId)}`;
}

/** The cost of the sent version, the same as in the message, goes on top of the page. */
function showSentVersion() {
  const costs = document.getElementById("sent-data");
  if (!costs) return;
  const [name, sum] = (JSON.parse(costs.textContent) as Record<string, [name: string, sum: string]>)[sentId] ?? [];
  if (!name) return;
  const block = document.querySelector<HTMLElement>("[data-sent]")!;
  block.querySelector("[data-sent-name]")!.textContent = name;
  block.querySelector("[data-sent-sum]")!.textContent = sum;
  block.hidden = false;
}

function initShareButton() {
  const button = document.querySelector<HTMLElement>("[data-share]");
  button?.addEventListener("click", () => {
    const eventPath = (action: string, variant = "") => `${action}/page${variant}/${page.path}`;
    sendMessage(button, {
      label: button.querySelector("span")!,
      title: document.title,
      text: `${button.dataset.share} ${location.origin}${location.pathname}?s=page`,
      eventPath,
      eventTitle: page.title,
      countPress: () => countEvent(eventPath("share"), page.title)
    });
  });
}

const shareMark = takeShareMark();
startCounter();
countShareVisit(shareMark);
if (sentId) {
  openSentVersion();
  showSentVersion();
}
initShareButton();
