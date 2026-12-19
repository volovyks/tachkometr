// Offline copy of the site, for the installed app and for any browser that keeps service workers.
//
// Every request still goes to the network first, exactly as without this file. The saved copy answers
// only when the network fails (no connection), so a deploy is seen on the next open with internet, and
// nothing here needs a version bump when the site changes. Change CACHE only if the way files are saved
// changes: the old copy is then deleted on the next visit.
//
// Saved: the page itself, styles.css and app.js of the version the page names (?v=…, see
// scripts/stamp_assets.py), defaults.json, cars.min.json, fonts and icons. Other sites (the visit
// counter, AUTO.RIA, the feedback form) are not touched.
"use strict";
var CACHE = "tachkometr-v1";
var SCOPE = self.registration.scope; // the site's folder, ends with "/"
var CORE = [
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

// "styles.css?v=1a2b3c4d" and "app.js?v=…" as the page names them
function marks(html) {
  var out = [],
    re = /["']((?:styles\.css|app\.js)\?v=[0-9a-f]+)["']/g,
    m;
  while ((m = re.exec(html))) out.push(new URL(m[1], SCOPE).href);
  return out;
}

// the page is the folder itself or index.html in it; anything else is a file
function isPage(url) {
  return url.href.split(/[?#]/)[0] === SCOPE || url.href.split(/[?#]/)[0] === SCOPE + "index.html";
}

// keeps the page and drops styles.css/app.js of versions it no longer names
function savePage(cache, res) {
  return res
    .clone()
    .text()
    .then(function (html) {
      var keep = marks(html);
      return cache.put(SCOPE, res).then(function () {
        return cache.keys().then(function (reqs) {
          return Promise.all(
            reqs
              .filter(function (r) {
                return /\/(styles\.css|app\.js)$/.test(new URL(r.url).pathname) && keep.indexOf(r.url) < 0;
              })
              .map(function (r) {
                return cache.delete(r);
              })
          );
        });
      });
    });
}

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        return fetch(SCOPE, { cache: "no-cache" }).then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res
            .clone()
            .text()
            .then(function (html) {
              var files = CORE.map(function (f) {
                return new URL(f, SCOPE).href;
              }).concat(marks(html));
              return Promise.all([
                cache.put(SCOPE, res),
                cache.addAll(
                  files.map(function (u) {
                    return new Request(u, { cache: "no-cache" });
                  })
                )
              ]);
            });
        });
      })
      .then(function () {
        return self.skipWaiting(); // safe: the network still comes first, so old and new pages work the same
      })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches
      .keys()
      .then(function (names) {
        return Promise.all(
          names
            .filter(function (n) {
              return n.indexOf("tachkometr-") === 0 && n !== CACHE;
            })
            .map(function (n) {
              return caches.delete(n);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  var url = new URL(req.url);
  if (req.url.indexOf(SCOPE) !== 0) return; // other sites and other folders: the browser handles them as usual
  var page = req.mode === "navigate" && isPage(url);
  e.respondWith(
    fetch(req)
      .then(function (res) {
        if (res.ok && res.type === "basic" && !res.redirected)
          e.waitUntil(
            caches.open(CACHE).then(function (cache) {
              return page ? savePage(cache, res.clone()) : cache.put(req, res.clone());
            })
          );
        return res;
      })
      .catch(function (err) {
        // no network: the saved copy, first of exactly this file, then of any version of it
        var saved = page ? caches.match(SCOPE) : caches.match(req);
        return saved
          .then(function (r) {
            return r || (page ? null : caches.match(req, { ignoreSearch: true }));
          })
          .then(function (r) {
            if (r) return r;
            throw err;
          });
      })
  );
});
