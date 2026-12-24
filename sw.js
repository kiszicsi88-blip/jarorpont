/**
 * JárőrPont – Hálózat-első (Network-First) PWA háttér-gyorsítótár (sw.js).
 *
 * Működés:
 * 1. Online kapcsolatnál MINDIG a szerverről kéri le a legfrissebb fájlokat és JSON adatokat,
 *    és a háttérben azonnal frissíti a tartalék gyorsítótárat is.
 * 2. Térerővesztés vagy szerverhiba esetén zökkenőmentesen a legutóbb elmentett
 *    gyorsítótárból szolgálja ki az alkalmazást.
 */
const CACHE_VERZIO = "jarorpont-v12-2026-12-24";

const ALAP_FAJLOK = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./js/birsag-engine.js",
  "./js/search.js",
  "./js/tactical.js",
  "./js/wizards.js",
  "./js/birsag-ui.js",
  "./js/feedback.js",
  "./js/app.js",
  "./data/intezkedesek.json",
  "./data/dontesek.json",
  "./data/fines.json",
  "./data/pontok_236_2000.json",
  "./data/szabalyok.json",
  "./data/legal_sources.json"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERZIO).then(function (cache) {
      return cache.addAll(ALAP_FAJLOK);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (kulcsok) {
      return Promise.all(
        kulcsok.map(function (k) {
          if (k !== CACHE_VERZIO) {
            return caches.delete(k);
          }
          return null;
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Hálózat-első (Network-First) stratégia: online mindig friss, offline tartalék
  event.respondWith(
    fetch(req)
      .then(function (halozatiValasz) {
        if (halozatiValasz && halozatiValasz.status === 200) {
          var masolat = halozatiValasz.clone();
          caches.open(CACHE_VERZIO).then(function (cache) {
            cache.put(req, masolat);
          });
        }
        return halozatiValasz;
      })
      .catch(function () {
        return caches.match(req).then(function (mentett) {
          if (mentett) return mentett;
          if (req.mode === "navigate") {
            return caches.match("./index.html");
          }
          return new Response("Offline – a kért erőforrás még nincs a gyorsítótárban.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" }
          });
        });
      })
  );
});
