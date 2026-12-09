/**
 * Train of Thought, front end: one hand-drawn page, admin only.
 *
 * Adds its tab to the tab bar and draws into a content area of its own
 * beside the page's #canvas; the chat dock below is untouched. It talks
 * only to /api/thought/*. Excalidraw (MIT, vendored in ./vendor) is loaded
 * the first time the tab opens, so nobody else's page grows.
 *
 * Strokes are never lost: every change is copied to this device
 * (IndexedDB) before it is sent, sent about 2 seconds after the last one,
 * and retried until the server has it. The server is the record: coming
 * back to the tab first sends what is unsent, then loads anything newer.
 * A device's copy is only ever sent to the account it was made for, and
 * only if it holds unsent work; it never seeds an account.
 */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const KEY_ON = "shsf-thought";
const VENDOR = "thought/vendor/";
const SAVE_AFTER = 2000;

let admin = false, on = false;
try { on = localStorage.getItem(KEY_ON) === "1"; } catch (e) {}
const remember = () => { try { localStorage.setItem(KEY_ON, on ? "1" : "0"); } catch (e) {} };

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas thought-canvas";
main.id = "thought-canvas";
main.setAttribute("aria-label", "Train of Thought");
main.innerHTML = `<div class="th-board"></div><p class="th-saved" role="status" aria-live="polite"></p>`;
$("#canvas").after(main);
const board = $(".th-board", main), savedEl = $(".th-saved", main);

/* ---- the tab ----
   It carries a data-id so that whatever closes on a click of a canvas tab
   (Sweet Spot does) closes for this one too; its own handler stops the
   click there, so the page never takes it for a canvas of its own. */
const nav = $("#tabs");
function syncTab() {
  let b = nav.querySelector("[data-thought]");
  if (!admin) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement("button");
    b.className = "tab"; b.setAttribute("role", "tab");
    b.dataset.thought = "1"; b.dataset.id = "__thought";
    b.textContent = "🚂 Train of Thought";
    b.addEventListener("click", (e) => { e.stopPropagation(); setOn(true); });
    nav.appendChild(b);
  }
  /* Stay after every other tab, whichever module adds its tab first. */
  const tabs = nav.querySelectorAll(".tab"), last = tabs[tabs.length - 1];
  if (last !== b) last.after(b);
  b.setAttribute("aria-selected", String(shown()));
  if (shown()) nav.querySelectorAll(".tab").forEach((t) => { if (t !== b) t.setAttribute("aria-selected", "false"); });
}
const shown = () => admin && on;
new MutationObserver(syncTab).observe(nav, { childList: true });
/* Any other tab closes this one before its own handler runs. */
nav.addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (shown() && t && !t.dataset.thought) setOn(false); }, true);
/* If another area opens anyway (Sweet Spot restoring itself), it wins. */
new MutationObserver(() => { if (shown() && document.body.classList.contains("pipe-open")) setOn(false); })
  .observe(document.body, { attributes: true, attributeFilter: ["class"] });

function setOn(v) {
  if (v && !on) { on = true; remember(); }
  else if (!v && on) { flush(); on = false; remember(); }
  document.body.classList.toggle("thought-open", shown());
  syncTab();
  if (shown()) start();
}

/* ---- server ---- */
async function api(method, path, data) {
  const r = await fetch("/api/thought" + path, { method, cache: "no-store", headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(b.error || "The server did not take that."); err.status = r.status; throw err; }
  return b;
}

/* ---- this device's copy: IndexedDB, one record per account and page ---- */
let idbp = null;
const idb = () => idbp || (idbp = new Promise((res, rej) => {
  const q = indexedDB.open("a-y-thought", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("pages");
  q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
}));
async function local(key, value) {
  try {
    const d = await idb();
    return await new Promise((res, rej) => {
      const tx = d.transaction("pages", value === undefined ? "readonly" : "readwrite"), st = tx.objectStore("pages");
      const q = value === undefined ? st.get(key) : st.put(value, key);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  } catch (e) { return undefined; }
}

/* ---- loading the drawing library, once ---- */
let libp = null;
function lib() {
  if (libp) return libp;
  window.EXCALIDRAW_ASSET_PATH = new URL(VENDOR, location.href).href;
  const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = VENDOR + src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });
  libp = load("react.production.min.js").then(() => load("react-dom.production.min.js")).then(() => load("excalidraw.production.min.js"));
  libp.catch(() => { libp = null; });
  return libp;
}

/* ---- the page ---- */
let me = null;          // { userId, page }
let xapi = null;        // Excalidraw's handle
let base = 0;           // the server version this device last had
let sentVersion = -1;   // scene version the server has from us
let seenVersion = -1;   // scene version last copied to this device
let dirty = false, saving = false, timer = null, retry = null, backoff = 3000, ready = false;
let knownFiles = new Set();
const cacheKey = () => me && `${me.userId}:${me.page.id}`;
const sceneVersion = () => xapi ? window.ExcalidrawLib.getSceneVersion(xapi.getSceneElementsIncludingDeleted()) : -1;
const paper = () => {
  const c = getComputedStyle(document.body).backgroundColor, m = c.match(/\d+/g);
  return m ? "#" + m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, "0")).join("") : "#ffffff";
};

let starting = null;
function start() {
  if (xapi) { refresh(); return; }
  if (starting) return;
  starting = (async () => {
    try {
      const [, home] = await Promise.all([lib(), api("GET", "")]);
      me = home;
      /* Unsent work from this device for this account goes up first. */
      const cached = await local(cacheKey());
      if (cached && cached.dirty) {
        try { await api("PUT", `/pages/${me.page.id}/scene`, { elements: cached.elements, appState: cached.appState, files: cached.files }); await local(cacheKey(), { ...cached, dirty: false }); }
        catch (e) { /* kept on the device; it goes up with the next save */ }
      }
      const got = await api("GET", `/pages/${me.page.id}`);
      base = got.page.updated_at;
      let scene = got.scene;
      const stillUnsent = (await local(cacheKey()) || {}).dirty;
      if (stillUnsent) {
        /* The server could not be reached: draw from the server's copy and
           this device's unsent strokes together, and keep trying. */
        scene = { ...scene, elements: mergeLocal(scene.elements, cached.elements), files: { ...(scene.files || {}), ...(cached.files || {}) } };
        dirty = true;
      }
      mount(scene);
      if (dirty) schedule(0);
    } catch (e) {
      starting = null;
      showSaved(e.status === 404 ? "" : "Offline. Drawing is kept on this device.", true);
    }
  })();
}
/* The same rule as the server's: per element, the higher version. */
function mergeLocal(a, b) {
  const m = new Map((a || []).map((e) => [e.id, e]));
  (b || []).forEach((e) => { const c = m.get(e.id); if (!c || (e.version || 0) >= (c.version || 0)) m.set(e.id, e); });
  return [...m.values()];
}

function mount(scene) {
  const X = window.ExcalidrawLib, h = window.React.createElement;
  knownFiles = new Set(Object.keys(scene.files || {}));
  const initialData = {
    elements: scene.elements || [],
    files: scene.files || {},
    appState: { viewBackgroundColor: (scene.appState && scene.appState.viewBackgroundColor) || paper(), activeTool: { type: "freedraw", customType: null, locked: false, lastActiveTool: null }, penMode: false },
    scrollToContent: true
  };
  /* Menu: only the drawing's own items. No library, collaboration,
     export, socials or help. */
  const menu = h(X.MainMenu, null,
    h(X.MainMenu.DefaultItems.ClearCanvas),
    h(X.MainMenu.DefaultItems.ToggleTheme),
    h(X.MainMenu.DefaultItems.ChangeCanvasBackground));
  const app = h(X.Excalidraw, {
    initialData,
    langCode: "en",
    name: me.page.title,
    excalidrawAPI: (a) => { xapi = a; setTimeout(() => { if (!xapi) return; xapi.setActiveTool({ type: "freedraw" }); seenVersion = sceneVersion(); sentVersion = dirty ? -1 : seenVersion; ready = true; }, 0); },
    onChange,
    UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, clearCanvas: true, toggleTheme: true, changeViewBackgroundColor: true }, tools: { image: true } }
  }, menu);
  window.ReactDOM.createRoot(board).render(app);
}

/* ---- saving ---- */
let copyTimer = null;
function onChange(elements, appState) {
  /* A pencil switches Excalidraw to pen mode, where a finger only pans.
     Fingers draw here too, so pen mode is turned straight back off. */
  if (appState && appState.penMode && xapi) setTimeout(() => xapi && xapi.updateScene({ appState: { penMode: false } }), 0);
  if (!ready) return;   /* the scene being loaded is not a change */
  const v = sceneVersion();
  if (v === seenVersion) return;
  seenVersion = v;
  if (v === sentVersion) return;
  dirty = true;
  clearTimeout(copyTimer); copyTimer = setTimeout(copy, 300);
  schedule(SAVE_AFTER);
}
function snapshot() {
  const s = xapi.getAppState();
  return { elements: xapi.getSceneElementsIncludingDeleted(), appState: { viewBackgroundColor: s.viewBackgroundColor }, files: xapi.getFiles() };
}
async function copy() { if (xapi && me && dirty) await local(cacheKey(), { ...snapshot(), dirty: true, base, at: Date.now() }); }
function schedule(ms) { clearTimeout(timer); timer = setTimeout(save, ms); }

async function save() {
  if (!xapi || !me || !dirty) return;
  if (saving) { schedule(500); return; }
  saving = true; clearTimeout(retry);
  const v = sceneVersion(), snap = snapshot();
  await local(cacheKey(), { ...snap, dirty: true, base, at: Date.now() });
  /* Pictures go up once; after that the server only needs their ids. */
  const files = {}; Object.entries(snap.files || {}).forEach(([k, f]) => { if (!knownFiles.has(k)) files[k] = f; });
  try {
    const r = await api("PUT", `/pages/${me.page.id}/scene`, { elements: snap.elements, appState: snap.appState, files, known_files: [...knownFiles] });
    Object.keys(files).forEach((k) => knownFiles.add(k));
    base = r.updated_at; sentVersion = v; backoff = 3000;
    if (r.scene) take(r.scene, v);
    if (sceneVersion() === v) { dirty = false; await local(cacheKey(), { ...snapshot(), dirty: false, base, at: Date.now() }); }
    showSaved("Saved");
  } catch (e) {
    /* Kept on this device; try again, a little later each time. */
    showSaved(e.status === 413 ? e.message : "Not saved yet. Kept on this device.", true);
    retry = setTimeout(save, backoff); backoff = Math.min(backoff * 2, 60000);
  } finally { saving = false; }
  if (dirty && !timer) schedule(SAVE_AFTER);
}
/* Bring in what the server has, unless this device drew since asking. */
function take(scene, askedAt) {
  if (!xapi) return;
  if (askedAt != null && sceneVersion() !== askedAt) return;
  const fresh = Object.values(scene.files || {}).filter((f) => !knownFiles.has(f.id));
  if (fresh.length) { xapi.addFiles(fresh); fresh.forEach((f) => knownFiles.add(f.id)); }
  xapi.updateScene({ elements: scene.elements || [], appState: scene.appState && scene.appState.viewBackgroundColor ? { viewBackgroundColor: scene.appState.viewBackgroundColor } : undefined });
  sentVersion = seenVersion = sceneVersion();
}
/* Leaving: send now rather than in two seconds. */
function flush() { if (dirty) { clearTimeout(timer); copy(); save(); } }

/* ---- coming back: send what is unsent, then load anything newer ---- */
let refreshing = false;
async function refresh() {
  if (!shown() || !xapi || !me || refreshing) return;
  refreshing = true;
  try {
    if (dirty) { clearTimeout(timer); await save(); }
    if (dirty) return;   /* could not send: keep what is here, the retry goes on */
    const v = sceneVersion();
    const got = await api("GET", `/pages/${me.page.id}?since=${base}`);
    if (got.fresh || !got.scene) return;
    base = got.page.updated_at;
    take(got.scene, v);
    await local(cacheKey(), { ...snapshot(), dirty: false, base, at: Date.now() });
  } catch (e) {} finally { refreshing = false; }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); else refresh(); });
window.addEventListener("focus", refresh);
window.addEventListener("pagehide", flush);
window.addEventListener("online", () => { if (dirty) schedule(0); else refresh(); });

/* ---- "Saved", quietly ---- */
let savedTimer = null;
function showSaved(t, stay) {
  savedEl.textContent = t || "";
  savedEl.classList.toggle("on", !!t);
  clearTimeout(savedTimer);
  if (t && !stay) savedTimer = setTimeout(() => savedEl.classList.remove("on"), 1600);
}

/* ---- start: the tab appears only if the server says this link is admin ---- */
fetch("/api/thought/access", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => {
    admin = !!(b && b.admin); syncTab();
    if (admin && on) { on = false; nav.querySelector("[data-thought]").click(); }
  })
  .catch(() => {});
})();
