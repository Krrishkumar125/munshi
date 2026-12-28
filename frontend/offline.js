// The build injects version and shell. Cache this app's public assets only.
const scope = self.registration.scope;
const prefix = "munshi-shell:" + scope + ":";
const cacheName = prefix + version;
const assets = new Set(shell.map(file => new URL(file, scope).href));
const index = new URL("index.html", scope).href;

self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: "reload" })))
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  // #counter and #classic both load the same HTML shell. Keep the fragment
  // in the browser and remove it only from the cache lookup.
  if (event.request.mode === "navigate") {
    url.search = "";
    url.hash = "";
  }
  const key = url.href === scope ? index : url.href;
  if (!assets.has(key)) return;
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(event.request)));
});
