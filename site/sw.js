// Offline copy of the site, for the installed app and for any browser that keeps service workers.
//
// Every request still goes to the network first, exactly as without this file. The saved copy answers
// only when the network fails (no connection), so a deploy is seen on the next open with internet, and
// nothing here needs a version bump when the site changes. Change CACHE only if the way files are saved
// changes: the old copy is then deleted on the next visit.
//
// Saved: the page itself, the styles and code of the version the page names (?v=…, see
// scripts/stamp_assets.py), defaults.json, cars.min.json, fonts and icons. Other sites (the visit
// counter, AUTO.RIA, the feedback form) are not touched.
const CACHE = "tachkometr-v2";
const SCOPE = self.registration.scope; // the site's folder, ends with "/"
const CORE = [
  "defaults.json",
  "cars.min.json",
  "manifest.webmanifest",
  "favicon.svg",
  "favicon-32.png",
  "apple-touch-icon.png",
  "icons/icon-192.png",
  "fonts/archivo-latin.woff2",
  "fonts/archivo-latin-ext.woff2"
];
const VERSIONED = /\/(css|js)\/[\w/-]+\.(css|js)$/;

// addresses of "css/card.css?v=1a2b3c4d" and "js/…/….js?v=…" as the page names them
function versionedFiles(html) {
  const names = html.matchAll(/"((?:\.\/)?(?:css|js)\/[\w/-]+\.(?:css|js)\?v=[0-9a-f]+)"/g);
  return [...new Set(Array.from(names, ([, name]) => new URL(name, SCOPE).href))];
}

// the page is the folder itself or index.html in it; anything else is a file
function isPage(request) {
  const address = request.url.split(/[?#]/)[0];
  return request.mode === "navigate" && (address === SCOPE || address === `${SCOPE}index.html`);
}

// keeps the page and drops styles and code of versions it no longer names
async function savePage(cache, response) {
  const current = versionedFiles(await response.clone().text());
  await cache.put(SCOPE, response);
  const saved = await cache.keys();
  const outdated = saved.filter(({ url }) => VERSIONED.test(new URL(url).pathname) && !current.includes(url));
  await Promise.all(outdated.map((request) => cache.delete(request)));
}

async function save(request, response) {
  const cache = await caches.open(CACHE);
  return isPage(request) ? savePage(cache, response) : cache.put(request, response);
}

async function saveEverything() {
  const cache = await caches.open(CACHE);
  const page = await fetch(SCOPE, { cache: "no-cache" });
  if (!page.ok) throw new Error(`HTTP ${page.status}`);
  const html = await page.clone().text();
  const files = [...CORE.map((name) => new URL(name, SCOPE).href), ...versionedFiles(html)];
  await Promise.all([
    cache.put(SCOPE, page),
    cache.addAll(files.map((url) => new Request(url, { cache: "no-cache" })))
  ]);
  await self.skipWaiting(); // safe: the network still comes first, so old and new pages work the same
}

async function dropOldCaches() {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith("tachkometr-") && n !== CACHE).map((n) => caches.delete(n)));
  await self.clients.claim();
}

// no network: the saved copy, first of exactly this file, then of any version of it
async function savedCopy(request) {
  if (isPage(request)) return caches.match(SCOPE);
  return (await caches.match(request)) || caches.match(request, { ignoreSearch: true });
}

async function answer(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === "basic" && !response.redirected)
      event.waitUntil(save(request, response.clone()));
    return response;
  } catch (error) {
    const saved = await savedCopy(request);
    if (saved) return saved;
    throw error;
  }
}

self.addEventListener("install", (event) => event.waitUntil(saveEverything()));
self.addEventListener("activate", (event) => event.waitUntil(dropOldCaches()));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  if (!request.url.startsWith(SCOPE)) return; // other sites and folders: the browser handles them as usual
  event.respondWith(answer(event));
});
