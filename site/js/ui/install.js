// The site as an installed app: «Встановити застосунок» and the copy that works offline (sw.js).
import { readStored, STORED, writeStored } from "../data/storage.js";
import { countEvent } from "./analytics.js";
import { $ } from "./dom.js";

const { userAgent, platform, maxTouchPoints } = navigator;
// an iPad calls itself a Mac, but no Mac has a touch screen
const isApple = /iPhone|iPad|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1);
const isAndroidFirefox = /Android/.test(userAgent) && /Firefox\//.test(userAgent);
const isInstalled = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

const hint = $("installHint");
const buttons = document.querySelectorAll("[data-install]");

let browserOffer = null; // Chrome's own dialog, kept until the button is pressed
let hintOpener = null;

function showButtons(isShown) {
  for (const button of buttons) button.hidden = !isShown;
  document.body.classList.toggle("caninstall", isShown); // makes room next to the logo on phones
}

function showHint(isShown) {
  hint.hidden = !isShown;
  for (const button of buttons) button.setAttribute("aria-expanded", String(isShown));
}

function closeHint() {
  showHint(false);
  hintOpener?.focus({ preventScroll: true });
}

/** The version of Safari; undefined in other browsers on iPhone, which keep «Поширити» in the address bar. */
function safariVersion() {
  if (/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(userAgent)) return undefined;
  return Number(userAgent.match(/Version\/(\d+)/)?.[1]);
}

/** The compact layout of Safari, the usual one, hides «Поширити»: at first in «•••», later in the ≡ menu of the page. */
const SHARE_IN_DOTS_FROM = 26;
const SHARE_IN_MENU_FROM = 27;

function showWhereShareIs() {
  const version = safariVersion();
  if (version >= SHARE_IN_MENU_FROM) $("instIos27").hidden = false;
  else if (version >= SHARE_IN_DOTS_FROM) $("instIos26").hidden = false;
}

function pressInstall(button) {
  if (browserOffer) {
    browserOffer.prompt();
    browserOffer = null;
    showButtons(false); // Chrome offers again later if it was declined
    return;
  }
  hintOpener = button;
  showHint(hint.hidden);
}

function initHint() {
  for (const button of buttons) button.addEventListener("click", () => pressInstall(button));
  hint.querySelector(".insthx").addEventListener("click", closeHint);
  document.addEventListener("keydown", ({ key }) => {
    if (key === "Escape" && !hint.hidden) closeHint();
  });
  document.addEventListener("click", ({ target }) => {
    if (!hint.hidden && !hint.contains(target) && !target.closest("[data-install]")) showHint(false);
  });
}

/** Chrome and Edge offer to install the site themselves; the button shows that offer when it is pressed. */
function keepBrowserOffer() {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    browserOffer = event;
    showButtons(true);
  });
  window.addEventListener("appinstalled", () => {
    browserOffer = null;
    showButtons(false);
    showHint(false);
    countEvent("app-installed", "Застосунок встановлено");
  });
}

function registerOfflineCopy() {
  if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;
  // after everything else, so that it does not compete with the first loading of the page
  const register = () => navigator.serviceWorker.register("sw.js").catch(() => {});
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register);
}

export function initInstall() {
  registerOfflineCopy();
  if (isInstalled) {
    writeStored(STORED.app, "1"); // Firefox on Android shares it with its tabs, and the button is hidden there
    return;
  }
  keepBrowserOffer();
  initHint();
  // iPhone, iPad and Firefox on Android make no offer: the button opens a short how-to
  if (!isApple && (!isAndroidFirefox || readStored(STORED.app))) return;
  hint.classList.add(isApple ? "for-ios" : "for-ff");
  if (isApple) showWhereShareIs();
  showButtons(true);
}
