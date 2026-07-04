const CACHE_NAME = "field-app-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.json",
  "./config/app-content.json",
  "./assets/icon.svg",
  "./assets/portfolio/portrait-1.svg",
  "./assets/portfolio/portrait-2.svg",
  "./assets/portfolio/portrait-3.svg",
  "./assets/portfolio/portrait-4.svg",
  "./assets/portfolio/portrait-5.svg",
  "./assets/portfolio/portrait-6.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
