/* A&Y Agent, offline loading, so 🪄 opens on a plane after one online visit.

   Install keeps a copy of the page, every file the page loads at start,
   and everything 🪄 needs: its module, CSS, gesture library and images,
   the MediaPipe files in gesture/vendor/, and the fonts.

   - The page itself (a navigation): the network first, as today; with no
     network, the kept copy of the page.
   - The app's own files: the network first too, so online nothing changes
     and a deploy shows at once; each answer refreshes the kept copy, and
     with no network the kept copy answers.
   - gesture/vendor/ and the font files: kept, from the copy first. They
     never change under the same address (the version is in the path).
   - /api/: never touched. Not kept, never answered from here.

   VERSION names the copy. Raise it when the list below or the vendor
   files change: the next online visit installs the new copy and the old
   one is deleted. */
const VERSION = "2026-12-23.1";
const CACHE = "pa-offline-" + VERSION;
const SHELL = [
  "/", "/manifest.json", "/icon-180.png", "/icon-192.png", "/icon-512.png", "/cat.svg", "/raccoon.svg",
  "/search/ui.js", "/search/ui.css",
  "/pipeline/ui.js", "/pipeline/ui.css", "/thought/ui.js", "/thought/ui.css", "/targets/ui.js", "/targets/ui.css",
  "/holiday/fx.js",
  "/gesture/ui.js", "/gesture/ui.css", "/gesture/features.js", "/gesture/gestures/index.json",
  "/gesture/vendor/tasks-vision-1.4.0/vision_bundle.mjs",
  "/gesture/vendor/tasks-vision-1.4.0/wasm/vision_wasm_internal.js",
  "/gesture/vendor/tasks-vision-1.4.0/wasm/vision_wasm_internal.wasm",
  "/gesture/vendor/models/hand_landmarker.task",
  "/gesture/vendor/models/blaze_face_short_range.tflite"
];
const FONTS = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Jost:wght@300;400;500&display=swap";
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* Each file is read whole before it is kept: a large file streamed
       straight into the cache can fail half way (the 15 MB wasm did). Any
       file that does not arrive fails the install, and the next visit
       tries again. */
    const keep = async (u, tries = 4) => {
      for (let i = 1; ; i++) {
        try {
          const r = await fetch(new Request(u, { cache: "reload" }));
          if (!r.ok) throw new Error(u + " " + r.status);
          await cache.put(u, new Response(await r.arrayBuffer(), { status: r.status, statusText: r.statusText, headers: r.headers }));
          return;
        } catch (err) {
          /* A dropped download is tried again; a file the server does not have is not. */
          if (i >= tries || /\s\d{3}$/.test(err.message)) throw err;
          await new Promise((ok) => setTimeout(ok, 500 * i));
        }
      }
    };
    /* One at a time: gentler on a slow line, and the big files never race. */
    const keepAll = async (list) => { for (const u of list) await keep(u); };
    await keepAll(SHELL);
    /* Every gesture in the library, and the image each one shows. */
    const list = await (await cache.match("/gesture/gestures/index.json")).json();
    const files = list.map((f) => "/gesture/gestures/" + f);
    await keepAll(files);
    const images = [];
    for (const f of files) {
      const g = await (await cache.match(f)).json();
      if (g.image) images.push("/gesture/" + g.image);
    }
    await keepAll([...new Set(images)]);
    /* The fonts: the stylesheet, then each font file it names. A missing
       font only changes the type, so it never stops the install. */
    try {
      const css = await fetch(FONTS, { mode: "cors", cache: "reload" });
      if (css.ok) {
        await cache.put(FONTS, css.clone());
        const urls = [...(await css.text()).matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
        await Promise.all([...new Set(urls)].map(async (u) => {
          const r = await fetch(u, { mode: "cors", cache: "reload" });
          if (r.ok) await cache.put(u, r);
        }));
      }
    } catch {}
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("pa-offline-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

/* The app's own files worth keeping: the list above and the gesture library. */
const kept = (path) => SHELL.includes(path) || path.startsWith("/gesture/");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith("/api/")) return;
    if (req.mode === "navigate") {
      e.respondWith(fetch(req).then((r) => {
        if (r.ok && url.pathname === "/") caches.open(CACHE).then((c) => c.put("/", r.clone()));
        return r;
      }).catch(async () => (await caches.match("/")) || Response.error()));
      return;
    }
    if (url.pathname.startsWith("/gesture/vendor/")) { e.respondWith(cacheFirst(req)); return; }
    if (kept(url.pathname)) {
      const key = url.origin + url.pathname;
      e.respondWith(fetch(req).then((r) => {
        if (r.ok && r.type === "basic") { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); }
        return r;
      }).catch(async () => (await caches.match(key)) || Response.error()));
    }
    return;
  }
  if (FONT_HOSTS.includes(url.hostname)) e.respondWith(cacheFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreVary: true, ignoreSearch: false });
  if (hit) return hit;
  return fetch(req);
}
