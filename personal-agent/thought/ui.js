/**
 * Train of Thought, front end: hand-drawn pages in topics, for the links the server allows.
 *
 * Adds its tab to the tab bar and draws into a content area of its own
 * beside the page's #canvas. While it is open it also takes over the chat
 * dock below, through the one hook the page offers (window.paChatTab), and
 * gives it back unchanged when another tab opens. It talks only to
 * /api/thought/*. Excalidraw (MIT, vendored in ./vendor) is loaded
 * the first time the tab opens, so nobody else's page grows.
 *
 * A slim list on the left holds the topics, each with its pages. One page
 * is open at a time, in one Excalidraw that is handed the next page's
 * drawing when another page is chosen.
 *
 * Strokes are never lost: every change is copied to this device
 * (IndexedDB, one record per account and page) before it is sent, sent
 * about a second after the last one, and retried until the server has it.
 * The server is the record: coming back to the tab first sends what is
 * unsent, for every page, then loads anything newer. A device's copy is
 * only ever sent to the account it was made for, and only if it holds
 * unsent work; it never seeds an account.
 *
 * Pictures never travel inside a scene. "+ Photo" under a topic turns each
 * picked photo into a page of its own; it and Excalidraw's image tool both
 * resize here (long edge at most 2000 px, JPEG about 0.85), store the
 * picture under thought/img/ and keep only a reference in the scene. The
 * page fetches the picture by that reference when it opens.
 *
 * Each page gets a summary: about 3 minutes after the last change here, or
 * on leaving a page that changed, the page is exported as a PNG and read on
 * the server (thought/server/reader.js) and stored for search later; an
 * "Untitled" page takes its title. It has no UI of its own, never blocks
 * drawing, and a failed read keeps the old summary.
 *
 * The chat dock asks about the open page: each message goes up with the
 * page as a PNG and its typed text, and the answer comes from the same
 * reader. Each page keeps its own conversation on the server, shown when
 * the page opens and picked up from other sessions by the 5-second check.
 *
 * Tidy: asking the chat to tidy the page writes what the server read
 * (after "确认" when it holds Chinese) as new elements to the right of
 * everything on the page: Normal-font text, and boxes and arrows for a
 * simple diagram. They are the page's AI layer (customData.ai, and the run
 * in customData.tidyRun); a new run replaces the last, one undo takes a
 * run away, and nothing of the person's own is moved or covered. The AI
 * layer can be hidden on this device from the toolbar: hidden elements are
 * kept aside here and still saved, so hiding never deletes and other
 * sessions keep them.
 * Writing from the chat: a message that asks to write or draw on the page
 * (or a yes to the chat's offer to) adds text, boxes and arrows to the AI
 * layer the same way (customData.writeRun), to the right of everything or,
 * on an empty page, at the top left of the view, clear of the toolbar and
 * any open settings panel; writes add up, and one
 * undo takes one away. Each answer shows the model that gave it.
 */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY_ON = "shsf-thought";
const KEY_PAGE = "shsf-thought-page";     // last open page on this device: "<user>:<page>"
const KEY_LIST = "shsf-thought-list";     // "0": the list is folded away
const KEY_SHUT = "shsf-thought-shut";     // topics folded on this device
const KEY_PEN = "shsf-thought-pen";       // "1": a pencil was used here, so only the pen draws
const KEY_AI = "shsf-thought-ai";         // "0": the AI layer is hidden on this device
const KEY_VIEW = "shsf-thought-view";     // + ":<user>:<page>": where that page was left here, {x, y, z}
const KEY_PROPS = "shsf-thought-props";   // "1": Excalidraw's style panel is shown on this device
const SUMMARY_AFTER = 3 * 60 * 1000;      // quiet time after the last change, and the least time between reads
const VENDOR = "thought/vendor/";
const SAVE_AFTER = 1000;
const PULL_EVERY = 5000;
const NORMAL_FONT = 2;   // Excalidraw's "Normal" family; new text uses it, old text keeps its own
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
};

let admin = false, on = store.get(KEY_ON) === "1";
let penOn = store.get(KEY_PEN) === "1";
const remember = () => store.set(KEY_ON, on ? "1" : "0");

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas thought-canvas";
main.id = "thought-canvas";
main.setAttribute("aria-label", "Train of Thought");
main.innerHTML = `<div class="th-banner" role="note"><span class="th-btext"><span class="th-bline" lang="zh">手写不丢失，想法不迷路</span><span class="th-bsep" aria-hidden="true">·</span><span class="th-bline" lang="en">Free your brain CPU</span></span><button type="button" class="th-bfold" aria-label="Hide the banner" aria-expanded="true"></button></div>`
  + `<button type="button" class="th-bshow" aria-label="Show the banner" aria-expanded="false"></button>`
  + `<div class="th-rail"><button type="button" class="th-open" aria-label="Show pages" aria-expanded="false"><span></span></button></div>`
  + `<nav class="th-list" aria-label="Topics and pages"></nav>`
  + `<div class="th-board"></div><p class="th-saved" role="status" aria-live="polite"></p>`
  + `<div class="th-up" role="status" aria-live="polite"></div><input type="file" class="th-pick" accept="image/*" multiple hidden>`;
$("#canvas").after(main);
/* ---- the banner: in the ticker's place, folded or open as last left on this device ---- */
const KEY_BANNER = "shsf-thought-banner";
const banner = $(".th-banner", main);
function setBanner(open, keep) {
  main.classList.toggle("th-nobanner", !open);
  if (keep) store.set(KEY_BANNER, open ? "1" : "0");
  fitBanner();
}
/* Both slogans on one line when they fit; on a narrow screen, two lines
   rather than cutting either. Measured on one line each time, and put
   back the same way, so the observer sees no change unless there is one. */
const btext = $(".th-btext", banner);
function fitLines() {
  if (main.classList.contains("th-nobanner")) return;
  banner.classList.remove("th-b2");
  const cs = getComputedStyle(banner);
  const room = banner.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const two = btext.scrollWidth > room + 0.5;
  banner.classList.toggle("th-b2", two);
}
/* Everything below starts where the banner ends. */
function fitBanner() {
  fitLines();
  const v = main.classList.contains("th-nobanner") ? "0px" : banner.offsetHeight + "px";
  if (main.style.getPropertyValue("--th-top") !== v) main.style.setProperty("--th-top", v);
}
/* A frame later, so moving the canvas is never part of this observer's own round. */
new ResizeObserver(() => requestAnimationFrame(fitBanner)).observe(banner);
if (document.fonts) document.fonts.ready.then(() => requestAnimationFrame(fitBanner));   /* the serif's width is known once it loads */
$(".th-bfold", main).addEventListener("click", () => setBanner(false, true));
$(".th-bshow", main).addEventListener("click", () => setBanner(true, true));
setBanner(store.get(KEY_BANNER) !== "0", false);
const board = $(".th-board", main), savedEl = $(".th-saved", main), listEl = $(".th-list", main), openBtn = $(".th-open", main);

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
  dockMode();
  if (shown()) { start(); keepPen(); }
}

/* ---- server ---- */
async function api(method, path, data) {
  const r = await fetch("/api/thought" + path, { method, cache: "no-store", headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(b.error || "The server did not take that."); err.status = r.status; err.quota = !!b.quota; throw err; }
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
/** Every record of this account: [key, value] pairs. */
async function localAll(userId) {
  try {
    const d = await idb();
    return await new Promise((res, rej) => {
      const out = [], q = d.transaction("pages", "readonly").objectStore("pages").openCursor();
      q.onsuccess = () => { const c = q.result; if (!c) return res(out); if (String(c.key).startsWith(userId + ":")) out.push([c.key, c.value]); c.continue(); };
      q.onerror = () => rej(q.error);
    });
  } catch (e) { return []; }
}

/* ---- loading the drawing library, once ---- */
let libp = null;
function lib() {
  if (libp) return libp;
  window.EXCALIDRAW_ASSET_PATH = new URL(VENDOR, location.href).href;
  const load = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });
  libp = load(VENDOR + "react.production.min.js").then(() => load(VENDOR + "react-dom.production.min.js")).then(() => load(VENDOR + "excalidraw.production.min.js")).then(() => load("thought/toolbar.js")).then(() => load("thought/autoshape.js"));
  libp.catch(() => { libp = null; });
  return libp;
}

/* ---- pictures: resized here, kept in R2, referenced from the scene ---- */
const IMG_EDGE = 2000, IMG_QUALITY = 0.85;
const FILE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const refs = new Map();       // file id -> { id, mimeType, created, ref }: what the scene keeps
const loaded = new Set();     // file ids the editor has the picture for
const fetching = new Set();
const isRef = (f) => !!(f && typeof f.ref === "string");
const newFileId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random()).replace(/[^A-Za-z0-9]/g, "");
/** A picture (file or data URL) as a JPEG, long edge at most 2000 px, on white. */
async function toJpeg(src) {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    if (!w0 || !h0) throw new Error("empty");
    const k = Math.min(1, IMG_EDGE / Math.max(w0, h0));
    const width = Math.max(1, Math.round(w0 * k)), height = Math.max(1, Math.round(h0 * k));
    const c = document.createElement("canvas");
    c.width = width; c.height = height;
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, width, height);
    g.drawImage(img, 0, 0, width, height);
    const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", IMG_QUALITY));
    c.width = c.height = 0;
    return { blob, width, height };
  } finally { if (typeof src !== "string") URL.revokeObjectURL(url); }
}
async function uploadImg(fileId, blob) {
  const r = await fetch(`/api/thought/img/${fileId}`, { method: "PUT", cache: "no-store", headers: { "content-type": "image/jpeg" }, body: blob });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(b.error || "Not uploaded."); err.status = r.status; throw err; }
  refs.set(fileId, b.file);
  return b.file;
}
const dataURLOf = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
/** A scene's pictures into the editor: inline ones (older pages) as they
    are, referenced ones fetched by their id. */
function addSceneFiles(files) {
  const inline = [];
  Object.values(files || {}).forEach((f) => {
    if (!f || !f.id) return;
    if (isRef(f)) { refs.set(f.id, f); if (!loaded.has(f.id)) fetchImg(f); }
    else if (f.dataURL && !loaded.has(f.id)) { inline.push(f); loaded.add(f.id); }
  });
  if (inline.length && xapi) xapi.addFiles(inline);
}
async function fetchImg(f) {
  if (fetching.has(f.id) || !xapi) return;
  fetching.add(f.id);
  try {
    const r = await fetch(`/api/thought/img/${f.id}`);
    if (!r.ok) return;
    const dataURL = await dataURLOf(await r.blob());
    if (!xapi) return;
    xapi.addFiles([{ id: f.id, mimeType: "image/jpeg", created: f.created || Date.now(), dataURL }]);
    loaded.add(f.id);
  } catch (e) { /* tried again the next time the page's pictures come in */ }
  finally { fetching.delete(f.id); }
}
/** What goes to the server: references only. A picture still held here as
    data (the image tool's, or one drawn offline) is resized and stored
    first; a network failure throws, so the save is retried. */
async function refify(files) {
  const out = {}, list = Object.entries(files || {});
  const todo = list.filter(([k, f]) => !isRef(f) && !refs.has(k) && f && f.dataURL && FILE_ID.test(k)).length;
  let n = 0;
  for (const [k, f] of list) {
    if (isRef(f)) { out[k] = f; continue; }
    if (refs.has(k)) { out[k] = refs.get(k); continue; }
    if (!f || !f.dataURL || !FILE_ID.test(k)) continue;
    n++;
    showSaved(todo > 1 ? `Uploading ${n} of ${todo}` : "Uploading picture", true);
    let jpeg;
    try { jpeg = await toJpeg(f.dataURL); } catch (e) { continue; }   /* not a picture this browser can read */
    try { out[k] = await uploadImg(k, jpeg.blob); }
    catch (e) { if (e.status === 400 || e.status === 413) continue; throw e; }
  }
  return out;
}

/* ---- state ---- */
let me = null;          // { userId }
let tree = { topics: [], pages: [] };
let cur = null;         // the open page { id, topic_id, title }
let xapi = null;        // Excalidraw's handle
let tools = null;       // our toolbar (toolbar.js), in place of Excalidraw's top bar
let base = 0;           // the server version of the open page this device last had
let sentVersion = -1;   // scene version the server has from us
let seenVersion = -1;   // scene version last copied to this device
let dirty = false, saving = false, timer = null, retry = null, backoff = 3000, ready = false, switching = false;
let knownFiles = new Set();
const keyOf = (pageId) => `${me.userId}:${pageId}`;
const cacheKey = () => me && cur && keyOf(cur.id);
const sceneVersion = () => xapi ? window.ExcalidrawLib.getSceneVersion(xapi.getSceneElementsIncludingDeleted()) : -1;
const paper = () => {
  const c = getComputedStyle(document.body).backgroundColor, m = c.match(/\d+/g);
  return m ? "#" + m.slice(0, 3).map((x) => (+x).toString(16).padStart(2, "0")).join("") : "#ffffff";
};
const pageById = (id) => tree.pages.find((p) => p.id === id);

/* ---- the AI layer: what tidying wrote; hidden on this device only ---- */
const isAI = (e) => !!(e && e.customData && e.customData.ai);
let aiShown = store.get(KEY_AI) !== "0";
const aiHidden = new Map();   // id -> element, while the layer is hidden: kept here, still saved
function keepHidden(e) { const c = aiHidden.get(e.id); if (!c || (e.version || 0) >= (c.version || 0)) aiHidden.set(e.id, e); }
/** What the editor shows: everything, or everything but the AI layer, which is kept aside. */
function visibleOnly(els) {
  if (aiShown) return els || [];
  const out = [];
  (els || []).forEach((e) => (isAI(e) ? keepHidden(e) : out.push(e)));
  return out;
}
/** Every element of the page, the hidden AI layer included: what is saved. */
function allElements() {
  const ed = xapi.getSceneElementsIncludingDeleted();
  if (!aiHidden.size) return ed;
  const ids = new Set(ed.map((e) => e.id));
  return [...ed, ...[...aiHidden.values()].filter((e) => !ids.has(e.id))];
}

/* ---- the view, kept per page on this device only ----
   Scroll and zoom as each page was left: saved shortly after the view
   stops moving, and at once on leaving the page, the tab or the site;
   never while a page loads or switches, never in the scene or on the
   server. A page with no saved view here, or whose saved view would show
   none of its content, opens centred at 100%. */
const VIEW_AFTER = 300;
const viewKey = (pageId) => `${KEY_VIEW}:${keyOf(pageId)}`;
let viewTimer = null, viewSeen = null;
let placed = true;   // false: centred while the board had no size, so not worth keeping until it is moved
function viewNow() {
  const s = xapi && xapi.getAppState();
  return !s || s.isLoading ? null : JSON.stringify({ x: s.scrollX, y: s.scrollY, z: s.zoom.value });
}
function viewMoved() {
  const v = viewNow();
  if (!v || v === viewSeen) return;
  const first = !viewSeen;
  viewSeen = v;
  if (first) return;
  placed = true;
  clearTimeout(viewTimer); viewTimer = setTimeout(keepView, VIEW_AFTER);
}
function keepView() {
  clearTimeout(viewTimer); viewTimer = null;
  if (!ready || switching || !placed || !me || !cur || !pageById(cur.id)) return;
  const v = viewNow();
  if (v) store.set(viewKey(cur.id), v);
}
/** The open page's saved view as appState, or null when it should open centred. */
function savedView(els) {
  let view = null;
  const { width, height } = board.getBoundingClientRect();
  try {
    const { x, y, z } = JSON.parse(store.get(viewKey(cur.id)));
    const sound = [x, y, z].every(Number.isFinite) && z > 0;
    const inView = (e) => {
      if (e.isDeleted) return false;
      const [a, b, c, d] = window.ExcalidrawLib.getCommonBounds([e]);
      return c > -x && a < -x + width / z && d > -y && b < -y + height / z;
    };
    if (sound && (!width || els.some(inView))) view = { scrollX: x, scrollY: y, zoom: { value: z } };
  } catch (e) {}
  placed = !!(view || width);
  return view;
}

let starting = null;
function start() {
  if (xapi) { refresh(); return; }
  if (starting) return;
  starting = (async () => {
    try {
      const [, t] = await Promise.all([lib(), api("GET", "/tree")]);
      me = { userId: t.userId }; tree = t;
      const last = store.get(KEY_PAGE) || "";
      const want = last.startsWith(me.userId + ":") ? Number(last.slice(me.userId.length + 1)) : null;
      cur = pageById(want) || tree.pages[0];
      store.set(KEY_PAGE, keyOf(cur.id));
      openTopic(cur.topic_id);
      renderList();
      const got = await loadScene(cur.id);
      mount(got.scene);
      loadSummary(cur.id); loadChat(cur.id);
      pushPending();
    } catch (e) {
      starting = null;
      showSaved(e.status === 404 ? "" : "Offline. Drawing is kept on this device.", true);
    }
  })();
}

/** A page's drawing: its unsent strokes on this device go up first; if
    the server cannot be reached they are drawn in with the server's copy
    and kept for the next save. */
async function loadScene(pageId) {
  const key = keyOf(pageId);
  const cached = await local(key);
  if (cached && cached.dirty) {
    try { await api("PUT", `/pages/${pageId}/scene`, { elements: cached.elements, appState: cached.appState, files: await refify(cached.files) }); await local(key, { ...cached, dirty: false }); }
    catch (e) { /* kept on the device; it goes up with the next save */ }
  }
  let scene, got = null;
  try { got = await api("GET", `/pages/${pageId}`); scene = got.scene; base = got.page.updated_at; }
  catch (e) {
    if (e.status === 404) throw e;
    /* Offline: this device's last copy of the page, if it has one. */
    scene = cached ? { elements: cached.elements, appState: cached.appState, files: cached.files } : { elements: [], appState: {}, files: {} };
    base = cached ? cached.base || 0 : 0;
    dirty = !!(cached && cached.dirty);
    return { scene };
  }
  const stillUnsent = (await local(key) || {}).dirty;
  dirty = !!stillUnsent;
  if (stillUnsent) scene = { ...scene, elements: mergeLocal(scene.elements, cached.elements), files: { ...(scene.files || {}), ...(cached.files || {}) } };
  return { scene };
}
/* The same rule as the server's: per element, the higher version. */
function mergeLocal(a, b) {
  const m = new Map((a || []).map((e) => [e.id, e]));
  (b || []).forEach((e) => { const c = m.get(e.id); if (!c || (e.version || 0) >= (c.version || 0)) m.set(e.id, e); });
  return [...m.values()];
}
/** Unsent work for pages other than the open one goes up too. */
let pushing = false;
async function pushPending() {
  if (!me || pushing) return;
  pushing = true;
  try {
    for (const [key, rec] of await localAll(me.userId)) {
      if (!rec || !rec.dirty || (cur && key === cacheKey())) continue;
      const pageId = Number(String(key).slice(me.userId.length + 1));
      try { await api("PUT", `/pages/${pageId}/scene`, { elements: rec.elements, appState: rec.appState, files: await refify(rec.files) }); await local(key, { ...rec, dirty: false }); }
      catch (e) { if (e.status === 404) await local(key, { ...rec, dirty: false, gone: true }); }
    }
  } finally { pushing = false; }
}

function mount(scene) {
  const X = window.ExcalidrawLib, h = window.React.createElement;
  knownFiles = new Set(Object.keys(scene.files || {}));
  const inline = {};
  Object.entries(scene.files || {}).forEach(([k, f]) => { if (f && !isRef(f) && f.dataURL) { inline[k] = f; loaded.add(k); } });
  const elements = visibleOnly(scene.elements), view = savedView(elements);
  const initialData = {
    elements,
    files: inline,
    appState: { viewBackgroundColor: (scene.appState && scene.appState.viewBackgroundColor) || paper(), activeTool: { type: "freedraw", customType: null, locked: false, lastActiveTool: null }, penMode: penOn, penDetected: penOn, currentItemFontFamily: NORMAL_FONT, ...view },
    scrollToContent: !view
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
    excalidrawAPI: (a) => { xapi = a; setTimeout(() => { if (!xapi) return; addSceneFiles(scene.files); xapi.setActiveTool({ type: "freedraw" }); keepPen(); if (tools) tools.sync(xapi.getAppState()); settle(); }, 0); },
    onChange,
    UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false, clearCanvas: true, toggleTheme: true, changeViewBackgroundColor: true }, tools: { image: true } }
  }, menu);
  if (unScribble) unScribble();
  unScribble = scribbleOff(board);
  window.ReactDOM.createRoot(board).render(app);
  if (!tools) { tools = window.ThoughtToolbar.mount({ main, board, api: () => xapi }); window.ThoughtAutoShape.attach({ board, api: () => xapi }); aiButton(); }
}
/* ---- pen mode, kept ----
   Excalidraw's own pen mode only stops a finger from starting a stroke;
   every touch still goes into its pointer and gesture tracking, so a palm
   that lands while the pencil draws joins the stroke as a second pointer.
   This guard sits ahead of it, on the window, once a pencil has been seen
   on this device: a touch that starts while the pen is down is never
   passed on, for as long as it lasts; a finger never reaches the tools
   that add an element on a tap (text, image); touch and gesture events
   are held back while the pen is down. The mouse is never touched.
   Excalidraw's pen mode ignores a single finger with the drawing tools
   (it neither draws nor pans) and still selects with it under select,
   so fingers on the paper never reach it here: one finger pans and two
   pinch-zoom about their midpoint, through scrollX, scrollY and zoom in
   appState, whatever tool is active, which stays as it is. */
/* ---- Scribble ----
   iPadOS Scribble takes a pencil touch for handwriting before the page
   sees it, so short and quick strokes never reached the canvas. A touch
   on the drawing itself is default-prevented at touchstart and touchmove,
   through a non-passive listener on the canvas container, which Scribble
   respects. Excalidraw's text editor and its own buttons in the container
   are left alone (typing and taps still work), and so is every field
   outside it: the chat dock, the topic list, other tabs. */
let unScribble = null;
const drawing = (e) => !!(e.target && e.target.tagName === "CANVAS");
function noScribble(e) { if ((e.type === "touchstart" || e.type === "touchmove") && e.cancelable && drawing(e)) e.preventDefault(); }
function scribbleOff(el) {
  const opt = { passive: false };
  el.addEventListener("touchstart", noScribble, opt); el.addEventListener("touchmove", noScribble, opt);
  return () => { el.removeEventListener("touchstart", noScribble, opt); el.removeEventListener("touchmove", noScribble, opt); };
}
let penDown = null;
const palms = new Set(), TAP_ADDS = new Set(["text", "image"]), fingers = new Map();
const onPaper = (e) => onCanvas(e) && e.target.tagName === "CANVAS";
/* The scene point under the old midpoint of the fingers moves to the new
   one; with one finger that is a pan, with two the zoom follows their spread. */
function fingerMove(e) {
  const prev = [...fingers.values()].slice(0, 2), was = fingers.get(e.pointerId);
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!xapi || !prev.some((p) => p === was)) return;
  const now = [...fingers.values()].slice(0, 2);
  const mid = (ps) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
  const gap = (ps) => (ps.length < 2 ? 1 : Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1);
  const st = xapi.getAppState(), z = st.zoom.value, m0 = mid(prev), m1 = mid(now);
  const z1 = Math.min(30, Math.max(0.1, now.length < 2 ? z : z * gap(now) / gap(prev)));
  const sx = (m0.x - st.offsetLeft) / z - st.scrollX, sy = (m0.y - st.offsetTop) / z - st.scrollY;
  xapi.updateScene({ appState: { scrollX: (m1.x - st.offsetLeft) / z1 - sx, scrollY: (m1.y - st.offsetTop) / z1 - sy, zoom: { value: z1 } } });
}
function keepPen() {
  if (!xapi || !penOn) return;
  const st = xapi.getAppState();
  if (!st.penMode || !st.penDetected) xapi.updateScene({ appState: { penMode: true, penDetected: true } });
}
function penSeen() {
  if (!penOn) { penOn = true; store.set(KEY_PEN, "1"); }
  keepPen();
}
const onCanvas = (e) => !!(e.target && e.target.closest && e.target.closest(".th-board")) && shown();
function penGuard(e) {
  const end = e.type === "pointerup" || e.type === "pointercancel";
  if (e.pointerType === "pen") {
    if (e.type === "pointerdown" && onCanvas(e)) {
      penDown = e.pointerId; penSeen();
      /* A hand already panning when the pen comes down is a palm from here on. */
      fingers.forEach((_, id) => palms.add(id)); fingers.clear();
    }
    else if (end && e.pointerId === penDown) penDown = null;
    return;
  }
  if (e.pointerType !== "touch") return;
  if (palms.has(e.pointerId)) { if (end) palms.delete(e.pointerId); e.stopImmediatePropagation(); return; }
  if (fingers.has(e.pointerId)) {
    e.stopImmediatePropagation();
    if (end) fingers.delete(e.pointerId);
    else if (e.type === "pointermove") fingerMove(e);
    return;
  }
  if (e.type !== "pointerdown" || !penOn || !onCanvas(e)) return;
  const tool = xapi && xapi.getAppState().activeTool.type;
  if (penDown != null || (TAP_ADDS.has(tool) && !onPaper(e))) { palms.add(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (onPaper(e)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); e.stopImmediatePropagation(); e.preventDefault(); }
}
function touchGuard(e) {
  if (!penOn || !onCanvas(e)) return;
  /* While the pen is down, the palm's touches and gestures go nowhere; with
     the pen up, a finger's taps are held back so they cannot add text. */
  const hand = !e.touches || [...(e.changedTouches || [])].every((t) => t.touchType !== "stylus");
  /* Fingers on the paper pan and zoom through penGuard alone: Excalidraw
     sees none of their touches (no double-tap text) nor Safari's gestures
     (no second zoom on top of ours). */
  if (penDown != null || (hand && onPaper(e)) || (hand && (e.type === "touchstart" || e.type === "touchend") && TAP_ADDS.has(xapi && xapi.getAppState().activeTool.type))) {
    /* Held back here, it never reaches the container's Scribble listener. */
    noScribble(e);
    e.stopImmediatePropagation();
    if (e.type.startsWith("gesture")) e.preventDefault();
  }
}
["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach((t) => window.addEventListener(t, penGuard, true));
["touchstart", "touchmove", "touchend"].forEach((t) => window.addEventListener(t, touchGuard, { capture: true, passive: false }));
["gesturestart", "gesturechange", "gestureend"].forEach((t) => window.addEventListener(t, touchGuard, { capture: true, passive: false }));

/* The drawing just loaded is not a change. */
function settle() {
  seenVersion = sceneVersion(); sentVersion = dirty ? -1 : seenVersion; ready = true;
  viewSeen = viewNow();
  if (dirty) schedule(0);
}

/* ---- another page ---- */
const idle = () => new Promise((res) => { const w = () => (saving ? setTimeout(w, 50) : res()); w(); });
async function openPage(pageId) {
  if (!xapi || switching || (cur && pageId === cur.id)) return;
  const next = pageById(pageId);
  if (!next) return;
  keepView();
  switching = true; ready = false;
  clearTimeout(timer); timer = null; clearTimeout(retry); clearTimeout(copyTimer);
  /* Leaving a page that changed: it is read once the next page is open. */
  const leaving = cur && sumWanted(cur.id) ? { pid: cur.id, ...pageCapture() } : null;
  clearTimeout(sumTimer);
  try {
    await idle();
    /* What this page still has unsent goes up now; if it cannot, it stays
       on this device and goes up from there later. */
    if (dirty) { await copy(); await save(); clearTimeout(retry); }
    dirty = false;
    let got;
    try { got = await loadScene(pageId); }
    catch (e) { if (e.status === 404) { await reloadTree(); return; } throw e; }
    cur = next; store.set(KEY_PAGE, keyOf(cur.id));
    openTopic(cur.topic_id); renderList();
    loadSummary(cur.id); loadChat(cur.id); renderChat();
    if (leaving) setTimeout(() => summarize(leaving.pid, leaving), 0);
    show(got.scene);
  } catch (e) {
    showSaved("Could not open that page. Try again.", true);
  } finally {
    switching = false;
    if (!ready) setTimeout(settle, 0);
  }
}
function show(scene) {
  knownFiles = new Set(Object.keys(scene.files || {}));
  addSceneFiles(scene.files);
  aiHidden.clear();
  /* Both steps are applied before anything is painted, so the page appears
     once, in place, and the last page's view is gone before saving resumes.
     scrollToContent runs even with a saved view: it also stops a scroll
     still animating from the last page. */
  const now = window.ReactDOM.flushSync;
  now(() => xapi.updateScene({ elements: visibleOnly(scene.elements), appState: { viewBackgroundColor: (scene.appState && scene.appState.viewBackgroundColor) || paper(), currentItemFontFamily: NORMAL_FONT, zoom: { value: 1 } } }));
  if (xapi.history && xapi.history.clear) xapi.history.clear();
  const els = xapi.getSceneElements(), view = savedView(els);
  now(() => {
    if (els.length) xapi.scrollToContent(els, { fitToContent: false });
    if (view || !els.length) xapi.updateScene({ appState: view || { scrollX: 0, scrollY: 0 } });
  });
  keepPen();
  setTimeout(settle, 0);
}

/* ---- saving ---- */
let copyTimer = null;
function onChange(elements, appState) {
  if (tools) tools.sync(appState);
  /* A pencil switches Excalidraw to pen mode: only the pen draws, and fingers
     and palms pan and pinch-zoom. Mouse drawing is untouched. Remembered on
     this device, so the next visit starts in pen mode. */
  if (appState && appState.penMode && !penOn) { penOn = true; store.set(KEY_PEN, "1"); }
  /* Once a pencil is seen here, pen mode stays on: nothing switches it off again. */
  if (penOn && appState && appState.penMode === false) setTimeout(keepPen, 0);
  if (!ready || switching || applying) return;   /* a drawing being loaded is not a change */
  viewMoved();   /* only the view: never dirty, never sent */
  /* Hidden here, but an undo brought some of the AI layer back: aside again. */
  if (!aiShown && elements && elements.some(isAI)) { setTimeout(() => setAi(false, true), 0); return; }
  const v = sceneVersion();
  if (v === seenVersion) return;
  seenVersion = v;
  if (v === sentVersion) return;
  dirty = true;
  sumChanged();
  clearTimeout(copyTimer); copyTimer = setTimeout(copy, 300);
  schedule(SAVE_AFTER);
}
/* The page's own pictures only: the editor keeps every page's it has seen.
   A stored picture is its reference; one not stored yet stays as data on
   this device until refify sends it. */
function snapshot() {
  const s = xapi.getAppState(), elements = allElements(), all = xapi.getFiles(), files = {};
  elements.forEach((e) => { if (!e.fileId) return; const r = refs.get(e.fileId); if (r) files[e.fileId] = r; else if (all[e.fileId]) files[e.fileId] = all[e.fileId]; });
  return { elements, appState: { viewBackgroundColor: s.viewBackgroundColor }, files };
}
async function copy() { if (xapi && cur && dirty) await local(cacheKey(), { ...snapshot(), dirty: true, base, at: Date.now() }); }
function schedule(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = null; save(); }, ms); }

async function save() {
  if (!xapi || !cur || !dirty) return;
  if (saving) { schedule(500); return; }
  saving = true; clearTimeout(retry);
  const pid = cur.id, key = cacheKey(), v = sceneVersion(), snap = snapshot();
  await local(key, { ...snap, dirty: true, base, at: Date.now() });
  /* Pictures go up once, as references; after that the server only needs their ids. */
  const fresh = {}; Object.entries(snap.files || {}).forEach(([k, f]) => { if (!knownFiles.has(k)) fresh[k] = f; });
  try {
    const files = await refify(fresh);
    const r = await api("PUT", `/pages/${pid}/scene`, { elements: snap.elements, appState: snap.appState, files, known_files: [...knownFiles] });
    if (!cur || cur.id !== pid) { await local(key, { ...snap, dirty: false, base: r.updated_at, at: Date.now() }); return; }
    Object.keys(files).forEach((k) => knownFiles.add(k));
    base = r.updated_at; sentVersion = v; backoff = 3000;
    if (r.scene) take(r.scene, v);
    if (sceneVersion() === v) { dirty = false; await local(key, { ...snapshot(), dirty: false, base, at: Date.now() }); }
    showSaved("Saved");
  } catch (e) {
    if (e.status === 404) { dirty = false; await local(key, { ...snap, dirty: false, gone: true, at: Date.now() }); reloadTree(); return; }
    /* Kept on this device; try again, a little later each time. */
    showSaved(e.status === 413 ? e.message : "Not saved yet. Kept on this device.", true);
    if (!switching) { retry = setTimeout(save, backoff); backoff = Math.min(backoff * 2, 60000); }
  } finally { saving = false; }
  if (dirty && !timer && !switching) schedule(SAVE_AFTER);
}
/* Bring in what the server has, unless this device drew since asking. */
function take(scene, askedAt) {
  if (!xapi) return;
  if (askedAt != null && sceneVersion() !== askedAt) return;
  addSceneFiles(scene.files); Object.keys(scene.files || {}).forEach((k) => knownFiles.add(k));
  xapi.updateScene({ elements: visibleOnly(scene.elements), appState: scene.appState && scene.appState.viewBackgroundColor ? { viewBackgroundColor: scene.appState.viewBackgroundColor } : undefined });
  sentVersion = seenVersion = sceneVersion();
}
/* Leaving: send now rather than in a second. */
function flush() { keepView(); if (dirty && !switching) { clearTimeout(timer); timer = null; copy(); save(); } }

/* ---- coming back: send what is unsent, then load anything newer ---- */
let refreshing = false;
async function refresh() {
  if (!shown() || !xapi || !cur || refreshing || switching) return;
  refreshing = true;
  try {
    if (dirty) { clearTimeout(timer); timer = null; await save(); }
    await pushPending();
    await reloadTree();
    if (dirty || switching) return;   /* could not send: keep what is here, the retry goes on */
    const v = sceneVersion(), pid = cur.id;
    const got = await api("GET", `/pages/${pid}?since=${base}`);
    if (got.fresh || !got.scene || !cur || cur.id !== pid) return;
    base = got.page.updated_at;
    take(got.scene, v);
    await local(cacheKey(), { ...snapshot(), dirty: false, base, at: Date.now() });
  } catch (e) {} finally { refreshing = false; }
}
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); else refresh(); });
window.addEventListener("focus", refresh);
window.addEventListener("pagehide", flush);
window.addEventListener("online", () => { if (dirty) schedule(0); else refresh(); });

/* ---- pulling another device's strokes, every few seconds ----
   While the tab is open and the page is visible, ask only for the open
   page's version; when the server's is newer, fetch the drawing and merge
   it in by element, the higher version winning (the server's own rule), so
   strokes not yet sent from here stay. Never in the middle of a stroke or
   while text is being typed: it waits until the pen or finger lifts.
   The same answer carries a version of the topic and page list; when it
   changes (another session added, renamed or deleted one), the list is
   fetched again and redrawn in place. */
let applying = false, pulling = false, pullWaiting = null, listSeen = null;
const downPointers = new Set();
board.addEventListener("pointerdown", (e) => downPointers.add(e.pointerId), true);
const lift = (e) => { downPointers.delete(e.pointerId); if (!downPointers.size && pullWaiting) { const w = pullWaiting; pullWaiting = null; setTimeout(() => applyPull(w), 60); } };
window.addEventListener("pointerup", lift, true);
window.addEventListener("pointercancel", lift, true);
const busy = () => {
  if (downPointers.size) return true;
  const a = xapi && xapi.getAppState();
  return !!(a && (a.draggingElement || a.editingElement || a.resizingElement || a.multiElement || a.isResizing || a.isRotating || a.selectedElementsAreBeingDragged));
};
async function pull() {
  if (!shown() || document.hidden || !xapi || !cur || !ready || switching || refreshing || saving || pulling) return;
  pulling = true;
  const pid = cur.id;
  try {
    const v = await api("GET", `/pages/${pid}/version`);
    if (v.list && v.list !== listSeen) { const was = listSeen; listSeen = v.list; if (!(await syncList())) listSeen = was; }
    if (v.chat != null && cur && cur.id === pid && v.chat !== chatSeen.get(pid)) await loadChat(pid);
    if (!cur || cur.id !== pid || !(v.updated_at > base)) return;
    const got = await api("GET", `/pages/${pid}`);
    if (!cur || cur.id !== pid || !got.scene) return;
    applyPull({ pid, scene: got.scene, at: got.page.updated_at });
  } catch (e) {} finally { pulling = false; }
}
function applyPull(w) {
  if (!xapi || !cur || cur.id !== w.pid || switching) return;
  if (busy()) { pullWaiting = w; return; }
  addSceneFiles(w.scene.files); Object.keys(w.scene.files || {}).forEach((k) => knownFiles.add(k));
  const merged = mergeLocal(xapi.getSceneElementsIncludingDeleted(), visibleOnly(w.scene.elements));
  applying = true;
  try { xapi.updateScene({ elements: merged }); } finally { applying = false; }
  base = Math.max(base, w.at);
  /* What this device had unsent stays unsent; otherwise it matches the server. */
  seenVersion = sceneVersion();
  if (!dirty) { sentVersion = seenVersion; local(cacheKey(), { ...snapshot(), dirty: false, base, at: Date.now() }); }
  else copy();
}
setInterval(pull, PULL_EVERY);

/* ---- the list of topics and pages ---- */
let shut = new Set();
try { shut = new Set(JSON.parse(store.get(KEY_SHUT) || "[]")); } catch (e) {}
const saveShut = () => store.set(KEY_SHUT, JSON.stringify([...shut]));
function openTopic(id) { if (shut.delete(id)) saveShut(); }
let renaming = null;     // { kind: "topic" | "page", id }

/* The server has the list; the open page follows it if it went away. */
async function reloadTree() {
  try {
    const t = await api("GET", "/tree");
    tree = { topics: t.topics, pages: t.pages };
    if (cur && !pageById(cur.id)) {
      dirty = false; clearTimeout(timer); timer = null; clearTimeout(retry);
      const same = tree.pages.find((p) => p.topic_id === cur.topic_id) || tree.pages[0];
      const was = cur; cur = null;
      if (same) { await openPageFrom(was, same.id); return; }
    } else if (cur) cur = pageById(cur.id);
    if (!renaming) renderList();
  } catch (e) {}
}
/* The list as the server has it, from the pull. The open page stays open:
   if the other session deleted it, it is still shown until another page is
   picked. Folded topics stay folded, and a rename being typed is left
   alone; the list is redrawn when it ends. */
async function syncList() {
  try {
    const t = await api("GET", "/tree");
    tree = { topics: t.topics, pages: t.pages };
    const p = cur && pageById(cur.id);
    if (p) cur = p;
    if (!renaming) renderList();
    if (cur) loadSummary(cur.id);
    return true;
  } catch (e) { return false; }
}
/* Open a page when the one that was open is gone (nothing left to save). */
async function openPageFrom(was, pageId) {
  cur = { ...was, id: -1 };
  await openPage(pageId);
}

function renderList() {
  const pagesOf = (tid) => tree.pages.filter((p) => p.topic_id === tid);
  const title = (kind, x) => renaming && renaming.kind === kind && renaming.id === x.id
    ? `<span class="th-edit"><input class="th-name" value="${esc(x.title)}" aria-label="Title" maxlength="200"><button type="button" class="th-del" data-del="${kind}:${x.id}">Delete</button></span>`
    : null;
  listEl.innerHTML = `<div class="th-lhead"><button type="button" class="th-add" data-add-topic>+ Topic</button><button type="button" class="th-fold" aria-label="Hide pages"><span></span></button></div>`
    + `<ul class="th-topics">${tree.topics.map((t) => {
      const open = !shut.has(t.id), ps = pagesOf(t.id);
      return `<li class="th-topic${open ? " th-open-topic" : ""}">`
        + `<div class="th-trow"><button type="button" class="th-caret" data-caret="${t.id}" aria-expanded="${open}" aria-label="${open ? "Fold" : "Unfold"} ${esc(t.title)}"></button>`
        + (title("topic", t) || `<button type="button" class="th-tname" data-rename="topic:${t.id}">${esc(t.title)}</button>`) + `</div>`
        + (open ? `<ul class="th-pages">${ps.map((p) => `<li>${title("page", p) || `<button type="button" class="th-page${cur && p.id === cur.id ? " th-on" : ""}" data-page="${p.id}"${cur && p.id === cur.id ? ' aria-current="page"' : ""}>${esc(p.title)}</button>`}</li>`).join("")}`
          + `<li class="th-addrow"><button type="button" class="th-addp" data-add-page="${t.id}">+ Page</button><button type="button" class="th-addp" data-add-photo="${t.id}">+ Photo</button></li></ul>` : "")
        + `</li>`;
    }).join("")}</ul>`;
  const inp = $(".th-name", listEl);
  if (inp) { inp.focus(); inp.select(); }
}

async function commitRename(inp) {
  if (!renaming) return;
  const { kind, id } = renaming, x = kind === "topic" ? tree.topics.find((t) => t.id === id) : pageById(id);
  renaming = null;
  const v = inp.value.replace(/\s+/g, " ").trim() || "Untitled";
  if (x && v !== x.title) {
    x.title = v;
    renderList();
    try { await api("PATCH", `/${kind === "topic" ? "topics" : "pages"}/${id}`, { title: v }); }
    catch (e) { await reloadTree(); }
  } else renderList();
}
async function remove(kind, id) {
  renaming = null;
  const hitsOpen = cur && (kind === "page" ? cur.id === id : cur.topic_id === id);
  if (hitsOpen) { dirty = false; clearTimeout(timer); timer = null; clearTimeout(retry); await idle(); }
  try { await api("DELETE", `/${kind === "topic" ? "topics" : "pages"}/${id}`); }
  catch (e) { if (e.status !== 404) { showSaved("Not deleted. Try again.", true); renderList(); return; } }
  await reloadTree();
}

/* Press Delete keeps the title box focused, so it is not taken as a save. */
listEl.addEventListener("pointerdown", (e) => { if (e.target.closest(".th-del")) e.preventDefault(); });
listEl.addEventListener("click", async (e) => {
  const del = e.target.closest("[data-del]");
  if (del) {
    if (!del.classList.contains("sure")) { del.classList.add("sure"); del.textContent = "Confirm delete"; return; }
    const [kind, id] = del.dataset.del.split(":");
    await remove(kind, Number(id));
    return;
  }
  if (e.target.closest(".th-edit")) return;
  if (e.target.closest(".th-fold")) { setList(false); return; }
  if (e.target.closest("[data-add-topic]")) {
    try { const r = await api("POST", "/topics"); tree.topics.push(r.topic); openTopic(r.topic.id); renderList(); } catch (err) { showSaved("Not added. Try again.", true); }
    return;
  }
  const addp = e.target.closest("[data-add-page]");
  if (addp) {
    try { const r = await api("POST", `/topics/${addp.dataset.addPage}/pages`); tree.pages.push(r.page); renderList(); await openPage(r.page.id); closeDrawer(); }
    catch (err) { showSaved("Not added. Try again.", true); }
    return;
  }
  const addph = e.target.closest("[data-add-photo]");
  if (addph) { pickTopic = Number(addph.dataset.addPhoto); pick.value = ""; pick.click(); return; }
  const caret = e.target.closest("[data-caret]");
  if (caret) { const id = Number(caret.dataset.caret); shut.has(id) ? shut.delete(id) : shut.add(id); saveShut(); renderList(); return; }
  const rn = e.target.closest("[data-rename]");
  if (rn) { const [kind, id] = rn.dataset.rename.split(":"); renaming = { kind, id: Number(id) }; renderList(); return; }
  const pg = e.target.closest("[data-page]");
  if (pg) {
    const id = Number(pg.dataset.page);
    /* The open page's title renames; any other page opens. */
    if (cur && id === cur.id) { renaming = { kind: "page", id }; renderList(); return; }
    await openPage(id); closeDrawer();
  }
});
listEl.addEventListener("keydown", (e) => {
  const inp = e.target.closest(".th-name");
  if (!inp) return;
  if (e.key === "Enter") { e.preventDefault(); commitRename(inp); }
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); renaming = null; renderList(); }
});
listEl.addEventListener("focusout", (e) => {
  const inp = e.target.closest(".th-name");
  if (inp && renaming && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(".th-del"))) commitRename(inp);
});

/* ---- the page's summary, in the background ----
   Read about 3 minutes after the last change made here, or on leaving a
   page that changed; never twice for the same drawing, and at most once
   per page in 3 minutes (the server holds the same line). Nothing here
   waits for it, and nothing shows it: it names Untitled pages and is kept
   for search. Asking for a summary in the chat dock reads it there. */
const summaries = new Map();   // page id -> its latest summary, or null for none
const sumInfo = new Map();     // page id -> { changed, lastTry }
const reading = new Set();
let sumTimer = null;
const info = (pid) => { if (!sumInfo.has(pid)) sumInfo.set(pid, { changed: false, lastTry: 0 }); return sumInfo.get(pid); };
const sumWanted = (pid) => info(pid).changed;
function sumChanged() {
  if (!cur) return;
  info(cur.id).changed = true;
  clearTimeout(sumTimer);
  const pid = cur.id;
  sumTimer = setTimeout(() => { if (cur && cur.id === pid && !switching) summarize(pid, pageCapture()); }, SUMMARY_AFTER);
}
/* What the page looks like now: its elements (deleted ones count toward
   the version) and the pictures the editor holds for them. */
function pageCapture() {
  const all = xapi.getSceneElementsIncludingDeleted(), files = xapi.getFiles();
  return { all, files, version: window.ExcalidrawLib.getSceneVersion(all), bg: xapi.getAppState().viewBackgroundColor };
}
/* What the reader sees: only the area with content, a small margin round
   it, on white, at twice its size so thin handwriting keeps its shape; a
   large page is scaled down so its longer side stays within READ_MAX. */
const READ_SCALE = 2, READ_MAX = 2048, READ_PAD = 16;
function readDims(w, h) {
  const scale = Math.min(READ_SCALE, READ_MAX / Math.max(w, h, 1));
  return { width: Math.round(w * scale), height: Math.round(h * scale), scale };
}
async function exportPng(cap) {
  const elements = cap.all.filter((e) => !e.isDeleted && !isAI(e));
  const blob = await window.ExcalidrawLib.exportToBlob({
    elements, files: cap.files, mimeType: "image/png", exportPadding: READ_PAD, getDimensions: readDims,
    appState: { exportBackground: true, viewBackgroundColor: "#ffffff", exportWithDarkMode: false, exportEmbedScene: false }
  });
  return dataURLOf(blob);
}
/** What the reader gets: the version, the typed text, and a PNG unless the page is empty. */
async function pageBody(cap) {
  /* The person's own page: the AI layer's tidy copy is not read again. */
  const live = cap.all.filter((e) => !e.isDeleted && !isAI(e));
  const texts = live.filter((e) => e.type === "text").map((e) => e.originalText || e.text || "").filter(Boolean);
  const body = { scene_version: cap.version, texts };
  if (live.length) body.image = await exportPng(cap); else body.empty = true;
  return body;
}
/* A page took a new title on the server (it was "Untitled"). */
function retitle(pid, page) {
  const p = pageById(pid);
  if (p && page && page.title !== p.title) { p.title = page.title; if (cur && cur.id === pid) cur.title = page.title; if (!renaming) renderList(); }
}
async function summarize(pid, cap) {
  if (!cap || reading.has(pid)) return;
  const i = info(pid), have = summaries.get(pid);
  if (have && have.scene_version === cap.version) { i.changed = false; return; }
  if (Date.now() - i.lastTry < SUMMARY_AFTER) {
    if (cur && cur.id === pid) { clearTimeout(sumTimer); sumTimer = setTimeout(() => { if (cur && cur.id === pid && !switching) summarize(pid, pageCapture()); }, SUMMARY_AFTER - (Date.now() - i.lastTry)); }
    return;
  }
  reading.add(pid); i.lastTry = Date.now();
  try {
    let r;
    try { r = await api("POST", `/pages/${pid}/summary`, await pageBody(cap)); }
    catch (e) {
      if (e.quota) { quotaNote = { pid, zh: chatZh(pid) }; if (cur && cur.id === pid && shown()) renderChat(); return; }
      if (e.status === 429) return;
      throw e;
    }
    summaries.set(pid, r.summary);
    if (!cur || cur.id !== pid || (xapi && sceneVersion() === cap.version)) i.changed = false;
    retitle(pid, r.page);
  } catch (e) {
    /* The old summary stays; the next change or page switch tries again. */
  } finally { reading.delete(pid); }
}
async function loadSummary(pid) {
  try {
    const r = await api("GET", `/pages/${pid}/summary`);
    if (!reading.has(pid)) summaries.set(pid, r.summary);
  } catch (e) {}
}

/* ---- the chat dock, about the open page ----
   The page's own dock is borrowed while this tab is open: window.paChatTab
   is the one hook it offers. render fills its message list; send takes a
   message instead of the page's own reply. Each page has its own
   conversation on the server; a question and its answer are stored
   together once the answer exists. While the model works a quiet
   "Reading…" turn shows; a failure shows one muted line, keeps the
   message on screen and puts it back in the box to send again. At most
   one request every 3 seconds from this session. */
const CHAT_GAP = 3000;
const chats = new Map();       // page id -> turns [{ id, role, text, created_at }]
const chatSeen = new Map();    // page id -> last turn id this session has
const waiting = new Map();     // page id -> { text, failed } : a message not answered (yet)
let asking = false, lastAsk = 0, placeholder = null;
let quotaNote = null;          // { pid, zh }: the background summary found the free allowance used up
const msgsEl = () => document.getElementById("msgs");
async function loadChat(pid) {
  try {
    const first = !chats.has(pid);
    const r = await api("GET", `/pages/${pid}/chat`);
    chats.set(pid, r.turns);
    chatSeen.set(pid, r.turns.length ? r.turns[r.turns.length - 1].id : 0);
    /* A page's history arriving for the first time opens at its end; later turns (another session's) are new replies. */
    if (cur && cur.id === pid) renderChat(first);
  } catch (e) {}
}
function addTurns(pid, turns) {
  const have = chats.get(pid) || [], ids = new Set(have.map((t) => t.id));
  const all = [...have, ...turns.filter((t) => !ids.has(t.id))];
  chats.set(pid, all);
  if (all.length) chatSeen.set(pid, Math.max(chatSeen.get(pid) || 0, all[all.length - 1].id));
}
/* An answer's simple formatting, laid flat to save height: a short
   heading ("要点", "Key points:") starts its line in medium weight with its
   content on the same line; a list's items follow one another on that line,
   parted by a muted middle dot, and wrap across the dock's full width; a
   new heading starts a new line; plain sentences stay plain wrapped text.
   Bold is kept. Everything is escaped first; nothing else becomes markup. */
const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/__(.+?)__/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, "");
const DOT = '&nbsp;<span class="th-dot" aria-hidden="true">·</span> ';
/* Text that already runs on with middle dots ("a · b · c") gets the same muted dot. */
const run = (t) => inline(t).replace(/\s+[·•]\s+/g, DOT);
function formatAnswer(text) {
  const out = [];
  let head = null, para = [], list = null;
  const line = (body) => { out.push(`<p class="th-line">${head != null ? `<span class="th-h">${head}</span> ` : ""}${body}</p>`); head = null; };
  const endPara = () => { if (para.length) line(para.join("<br>")); para = []; };
  const endList = () => { if (list) line(list.map((h) => `<span class="th-it">${h}</span>`).join(DOT)); list = null; };
  const endHead = () => { if (head != null) line(""); };
  const item = (html) => { endPara(); (list = list || []).push(html); };
  const heading = (t) => { endPara(); endList(); endHead(); head = inline(t); };
  const lines = String(text || "").replace(/\r/g, "").split("\n").map((x) => x.trim());
  const isItem = (t) => /^[-*•·]\s+|^\d{1,3}(?:[.)]\s+|、)/.test(t || "");
  /* A bare label on its own line ("要点", "标签", "Key points"), or a short
     line with no sentence punctuation that a list follows, is a heading. */
  const NAMES = "要点|重点|关键点|标签|标题|总结|小结|摘要|结论|关键词|key points|summary|tags|title|takeaways|notes|conclusion";
  const LABEL = new RegExp(`^(${NAMES})$`, "i");
  /* "标题：Budget", "Tags: a · b": the label opens the line, its content follows. */
  const LABELLED = new RegExp(`^\\**(${NAMES})\\**\\s*[:：]\\s*(.+)$`, "i");
  const bareHead = (t, i) => {
    if (t.length > 24 || /[。．.!！?？,，;；、]$/.test(t) || /[。！？.!?]\s/.test(t)) return false;
    if (LABEL.test(t)) return true;
    const next = lines.slice(i + 1).find(Boolean);
    return t.length <= 14 && isItem(next);
  };
  for (const [i, t] of lines.entries()) {
    let m;
    if (!t) { endPara(); endList(); continue; }   /* a blank line ends a block; a heading waits for its content */
    if ((m = t.match(/^[-*•·]\s+(.*)$/))) item(inline(m[1]));
    else if ((m = t.match(/^(\d{1,3})(?:[.)]\s+|、\s*)(.*)$/))) item(`<span class="th-n">${m[1]}.</span> ${inline(m[2])}`);   /* a numbered item keeps its number */
    else if ((m = t.match(LABELLED))) { heading(m[1]); para.push(run(m[2])); }
    else if ((m = t.match(/^#{1,6}\s+(.*?)\s*#*$/))) heading(m[1]);
    else if ((m = t.match(/^\*\*([^*]{1,40})\*\*[:：]?$/))) heading(m[1]);
    else if ((m = t.match(/^([^:：]{1,24})[:：]$/))) heading(m[1]);
    else if (bareHead(t, i)) heading(t);
    else { endList(); para.push(run(t)); }
  }
  endPara(); endList(); endHead();
  return out.join("");
}
const turnHtml = (cls, html, id) => `<div class="m ${cls}"${id != null ? ` data-turn="${id}"` : ""}>${html}</div>`;
/* Under an answer, the model that gave it, as one small muted line; turns from before it was kept show nothing. */
const modelLine = (t) => (t.model ? `<div class="th-model">${esc(t.model)}</div>` : "");
const turnOf = (t) => t.role === "user" ? turnHtml("me th-turn", esc(t.text), t.id) : turnHtml("ai th-ans", formatAnswer(t.text) + modelLine(t), t.id);

/* Scrolling: the conversation scrolls inside the dock, which keeps the
   size it was given. A new answer is shown from its start, unless the
   conversation was scrolled up to read older turns: then the view stays
   where it is and a small "New reply" pill jumps to it. */
const NEAR_END = 24;
let shownPid = null, shownLast = 0, pillFor = null;
const pill = document.createElement("button");
pill.type = "button"; pill.className = "th-newpill"; pill.textContent = "New reply"; pill.hidden = true;
const atEnd = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_END;
function toTurn(el, id) {
  const n = el.querySelector(`[data-turn="${id}"]`);
  if (n) el.scrollTop += n.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
}
function setPill(id) { pillFor = id; pill.hidden = id == null; }
pill.addEventListener("click", () => { const el = msgsEl(); const id = pillFor; setPill(null); if (el && id != null) toTurn(el, id); });
function renderChat(toEnd) {
  const el = msgsEl();
  if (!el || !shown()) return;
  watchMsgs();
  const pid = cur && cur.id, w = pid != null && waiting.get(pid);
  const turns = pid != null ? (chats.get(pid) || []).slice(-30) : [];
  const last = turns.length ? turns[turns.length - 1].id : 0;
  const samePage = pid === shownPid, was = el.scrollTop, end = atEnd(el);
  const fresh = samePage && last > shownLast ? turns.find((t) => t.id > shownLast && t.role === "assistant") : null;
  el.innerHTML = turns.map(turnOf).join("")
    + (w ? turnHtml("me th-turn", esc(w.text)) + (w.failed ? turnHtml("ai th-fail", esc(w.failed)) : turnHtml("ai wait", "Reading…")) : "")
    + (quotaNote && quotaNote.pid === pid && !(w && w.failed === quotaText(quotaNote.zh)) ? turnHtml("ai th-fail th-quota", esc(quotaText(quotaNote.zh))) : "");
  el.appendChild(pill);
  shownPid = pid; shownLast = last;
  queueMicrotask(() => notePlace(el));
  if (!samePage || toEnd) { setPill(null); el.scrollTop = el.scrollHeight; return; }
  if (fresh) {
    if (end && pillFor == null) toTurn(el, fresh.id);
    else { el.scrollTop = was; if (pillFor == null) setPill(fresh.id); }
    return;
  }
  el.scrollTop = end && pillFor == null ? el.scrollHeight : was;
}
/* The dock changed size (dragged, window resized, opened on a phone):
   the text rewraps; keep the turn at the top of the view where it was. */
let msgsWatched = null;
/* Where the reader is: the first turn in view and its offset, and whether at the end. Kept on scroll, so a resize can put it back after the text has rewrapped. */
let place = null;
function notePlace(el) {
  const top = el.getBoundingClientRect().top;
  const n = [...el.querySelectorAll("[data-turn]")].find((x) => x.getBoundingClientRect().bottom > top);
  place = { end: atEnd(el), id: n && n.dataset.turn, off: n ? n.getBoundingClientRect().top - top : 0 };
}
const sizes = new ResizeObserver(() => {
  const el = msgsEl();
  if (!el || !shown()) return;
  const p = place;
  if (!p || (p.end && pillFor == null)) el.scrollTop = el.scrollHeight;
  else {
    const n = p.id != null && el.querySelector(`[data-turn="${p.id}"]`);
    if (n) el.scrollTop += n.getBoundingClientRect().top - el.getBoundingClientRect().top - p.off;
  }
  notePlace(el);
});
function watchMsgs() { const el = msgsEl(); if (el && el !== msgsWatched) { sizes.observe(el); msgsWatched = el; } }
/* The pill goes once its reply has been reached. */
document.addEventListener("scroll", (e) => {
  const el = e.target;
  if (!shown() || !el || el.id !== "msgs") return;
  notePlace(el);
  if (pillFor == null) return;
  const n = el.querySelector(`[data-turn="${pillFor}"]`);
  if (atEnd(el) || (n && n.getBoundingClientRect().top < el.getBoundingClientRect().bottom - 16)) setPill(null);
}, true);
async function sendChat(text) {
  const q = document.getElementById("q");
  const back = () => { if (q && !q.value.trim()) q.value = text; };
  if (!cur || !xapi || switching || asking) { back(); return; }
  const pid = cur.id;
  asking = true;
  waiting.set(pid, { text });
  renderChat(true);
  try {
    const gap = lastAsk + CHAT_GAP - Date.now();
    if (gap > 0) await new Promise((r) => setTimeout(r, gap));
    lastAsk = Date.now();
    if (!xapi || !cur || cur.id !== pid) throw new Error("left the page");
    const r = await api("POST", `/pages/${pid}/chat`, { text, ...(await pageBody(pageCapture())) });
    waiting.delete(pid);
    if (quotaNote && quotaNote.pid === pid) quotaNote = null;
    addTurns(pid, r.turns);
    if (r.summary) summaries.set(pid, r.summary);
    retitle(pid, r.page);
    if (r.tidy && xapi && cur && cur.id === pid) await applyRun(r.tidy, "tidy");
    if (r.write && xapi && cur && cur.id === pid) await applyRun(r.write, "write");
  } catch (e) {
    /* The free daily allowance used up is said plainly, in the message's language; anything else stays short. */
    waiting.set(pid, { text, failed: e.quota ? quotaText(/[\u3400-\u9fff]/.test(text)) : "Not answered. Your message is back in the box to send again." });
    if (cur && cur.id === pid) back();
  } finally {
    asking = false;
    if (cur && cur.id === pid) renderChat();
  }
}
/* The dock follows the tab: this page's conversation while it is open,
   the page's own conversation, exactly as it was, once it closes. */
function dockMode() {
  /* The dock's size and fold: this tab's own here, the page's own elsewhere. */
  if (typeof window.paDockSwap === "function") window.paDockSwap();
  const q = document.getElementById("q");
  if (q) {
    if (placeholder == null) placeholder = q.getAttribute("placeholder") || "";
    q.setAttribute("placeholder", shown() ? "Ask about this page" : placeholder);
  }
  if (shown()) renderChat(true);
  else { shownPid = null; setPill(null); if (typeof window.renderMsgs === "function") window.renderMsgs(); }
}
window.paChatTab = { active: () => shown(), render: renderChat, send: sendChat };

/* ---- the free daily allowance, said plainly ---- */
const quotaText = (zh) => zh ? "今天的免费额度用完了，明天恢复" : "Today's free allowance is used up. It comes back tomorrow.";
/* The language I last wrote in on this page, else this device's. */
function chatZh(pid) {
  const mine = (chats.get(pid) || []).filter((t) => t.role === "user").pop();
  return mine ? /[\u3400-\u9fff]/.test(mine.text) : /^zh/i.test(navigator.language || "");
}

/* ---- the style panel's toggle, right before AI ----
   Excalidraw's properties panel (stroke, background, width, opacity,
   layers) is folded away by default, whatever the tool or selection, so
   it neither takes room nor catches a hand while writing. The toggle
   shows it as Excalidraw draws it, and hides it again; only a class on
   the canvas container changes, never the tool, the selection or an
   element. Kept on this device. */
let propsOpen = store.get(KEY_PROPS) === "1";
const SLIDERS = `<svg aria-hidden="true" focusable="false" role="img" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><g stroke-width="1.5"><path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h11M19 18h1"></path><circle cx="14" cy="6" r="2"></circle><circle cx="8" cy="12" r="2"></circle><circle cx="17" cy="18" r="2"></circle></g></svg>`;
function setProps(v) {
  propsOpen = v; store.set(KEY_PROPS, v ? "1" : "0");
  board.classList.toggle("th-props", v);
  const b = main.querySelector("[data-props]");
  if (b) {
    const t = v ? "Hide the style panel" : "Show the style panel";
    b.classList.toggle("th-active", v); b.setAttribute("aria-pressed", String(v));
    b.title = t; b.setAttribute("aria-label", t);
  }
}
function stylesButton() {
  const b = document.createElement("button");
  b.type = "button"; b.className = "th-tool th-props-btn"; b.dataset.props = "";
  b.innerHTML = SLIDERS;
  b.addEventListener("click", () => setProps(!propsOpen));
  setTimeout(() => setProps(propsOpen), 0);
  return b;
}
board.classList.toggle("th-props", propsOpen);

/* ---- the AI layer's toggle, at the end of our toolbar ---- */
let aiBtn = null;
function aiButton() {
  const bar = main.querySelector(".th-tools");
  if (!bar || aiBtn) return;
  const div = document.createElement("span");
  div.className = "th-div";
  aiBtn = document.createElement("button");
  aiBtn.type = "button"; aiBtn.className = "th-tool th-ai"; aiBtn.dataset.ai = "";
  aiBtn.innerHTML = `<span class="th-ait">AI</span>`;
  aiBtn.addEventListener("click", () => setAi(!aiShown));
  bar.append(div, stylesButton(), aiBtn);
  syncAiBtn();
  if (tools && tools.place) tools.place();
}
function syncAiBtn() {
  if (!aiBtn) return;
  const t = aiShown ? "Hide the AI layer" : "Show the AI layer";
  aiBtn.classList.toggle("th-off", !aiShown);
  aiBtn.setAttribute("aria-pressed", String(aiShown));
  aiBtn.title = t; aiBtn.setAttribute("aria-label", t);
}
/** Show or hide the AI layer on this device. Hiding keeps the elements aside, still saved; nothing is deleted. */
function setAi(v, quiet) {
  if (!quiet) { aiShown = v; store.set(KEY_AI, v ? "1" : "0"); syncAiBtn(); }
  if (!xapi) return;
  const ed = xapi.getSceneElementsIncludingDeleted();
  let next;
  if (!aiShown) next = visibleOnly(ed);
  else { next = mergeLocal(ed, [...aiHidden.values()]); aiHidden.clear(); }
  applying = true;
  try { xapi.updateScene({ elements: next }); } finally { applying = false; }
  seenVersion = sceneVersion();
  if (!dirty) sentVersion = seenVersion;
}

/* ---- writing a run onto the page: a tidy copy, or what the chat was asked to write ----
   To the right of everything already on the page, top-aligned with it, so
   nothing is moved, changed or covered; on an empty page, near the top left
   of the view. Text lines in the Normal font, one element per line; boxes
   below them in a row joined by arrows, in the default stroke. Everything
   goes on the AI layer. A tidy run replaces the page's previous tidy run in
   the same step; a write adds to what is there. Either is one entry in the
   undo history. */
const TIDY_GAP = 120, TIDY_FS = 20;
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
function labelW(t, fs) {
  const g = labelW.g || (labelW.g = document.createElement("canvas").getContext("2d"));
  g.font = `${fs}px Helvetica, Arial, sans-serif`;
  return g.measureText(t || "").width;
}
const VIEW_MARGIN = 48, CLEAR = 24;
/* The top left of the view that nothing floats over: below our toolbar and
   the menu button, right of the shape settings when they are open. In
   scene coordinates. */
function freeCorner(st, zoom) {
  const cv = main.querySelector("#thought-canvas canvas.interactive") || main.querySelector("#thought-canvas canvas");
  const c = cv ? cv.getBoundingClientRect() : { left: 0, top: 0 };
  const box = (sel) => [...main.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  let x = c.left + VIEW_MARGIN, y = c.top + VIEW_MARGIN;
  for (const r of box(".th-tools, #thought-canvas .main-menu-trigger")) y = Math.max(y, r.bottom + CLEAR);
  for (const r of box("#thought-canvas .App-menu__left, #thought-canvas .main-menu-trigger")) if (r.bottom > y) x = Math.max(x, r.right + CLEAR);
  return { x: Math.round((x - c.left) / zoom - st.scrollX), y: Math.round((y - c.top) / zoom - st.scrollY) };
}
async function applyRun(t, kind) {
  const X = window.ExcalidrawLib;
  if (!xapi || !X || !t || !Array.isArray(t.lines)) return;
  const tag = kind === "write" ? "writeRun" : "tidyRun";
  if (!aiShown) setAi(true);
  /* The step before, on record, so one undo goes back exactly there. */
  xapi.updateScene({ elements: xapi.getSceneElementsIncludingDeleted(), commitToHistory: true });
  await frame();
  const ed = xapi.getSceneElementsIncludingDeleted();
  /* A tidy run takes the place of the last one; a write keeps everything. */
  const goes = (e) => kind !== "write" && !e.isDeleted && e.customData && e.customData.tidyRun;
  const stays = ed.filter((e) => !e.isDeleted && !goes(e));
  const st = xapi.getAppState(), zoom = (st.zoom && st.zoom.value) || 1;
  let x0, y0;
  if (stays.length) { const [minX, minY, maxX] = X.getCommonBounds(stays); x0 = Math.ceil(maxX) + TIDY_GAP; y0 = Math.floor(minY); }
  else ({ x: x0, y: y0 } = freeCorner(st, zoom));
  const fs = TIDY_FS, step = Math.round(fs * 1.25 * 1.3), run = String(t.run || `${kind}-${Date.now()}`);
  const skel = [];
  let y = y0;
  t.lines.forEach((text, i) => {
    if (String(text).trim()) skel.push({ type: "text", id: `${run}-l${i}`, x: x0, y, text: String(text), fontSize: fs, fontFamily: NORMAL_FONT, strokeColor: "#1e1e1e" });
    y += step;
  });
  const boxes = Array.isArray(t.boxes) ? t.boxes : [], arrows = Array.isArray(t.arrows) ? t.arrows : [];
  if (boxes.length) {
    if (t.lines.length) y += fs;
    const H = 64, at = {};
    let bx = x0;
    boxes.forEach((b) => {
      const w = Math.max(140, Math.ceil(labelW(b.label, fs)) + 48);
      skel.push({ type: "rectangle", id: `${run}-b-${b.id}`, x: bx, y, width: w, height: H, roundness: { type: 3 }, strokeColor: "#1e1e1e",
        ...(b.label ? { label: { text: b.label, fontSize: fs, fontFamily: NORMAL_FONT } } : {}) });
      at[b.id] = { x: bx, w }; bx += w + 110;
    });
    arrows.forEach((a, i) => {
      const f = at[a.from], to = at[a.to];
      if (!f || !to) return;
      const fwd = to.x > f.x, sx = fwd ? f.x + f.w : f.x, ex = fwd ? to.x : to.x + to.w;
      skel.push({ type: "arrow", id: `${run}-a${i}`, x: sx, y: y + H / 2, width: ex - sx, height: 0, strokeColor: "#1e1e1e",
        start: { id: `${run}-b-${a.from}` }, end: { id: `${run}-b-${a.to}` },
        ...(a.label ? { label: { text: a.label, fontSize: 16, fontFamily: NORMAL_FONT } } : {}) });
    });
  }
  if (!skel.length) return;
  const made = X.convertToExcalidrawElements(skel, { regenerateIds: false })
    .map((e) => ({ ...e, customData: { ...(e.customData || {}), ai: true, [tag]: run } }));
  /* The page's previous tidy run goes in the same step. */
  const next = ed.map((e) => (goes(e) ? X.newElementWith(e, { isDeleted: true }) : e));
  xapi.updateScene({ elements: [...next, ...made], commitToHistory: true });
  await frame();
  const live = xapi.getSceneElements().filter((e) => e.customData && e.customData[tag] === run);
  if (!live.length) return;
  /* Brought into view only when it is not all there already. */
  const [a, b, c, d] = X.getCommonBounds(live), v = xapi.getAppState(), z = (v.zoom && v.zoom.value) || 1;
  const inView = a >= -v.scrollX && b >= -v.scrollY && c <= -v.scrollX + v.width / z && d <= -v.scrollY + v.height / z;
  if (!inView) xapi.scrollToContent(live, { fitToContent: false, animate: true });
}

/* ---- paper notes by photo: each picked picture becomes a page ----
   No capture attribute, so iPad and iPhone offer both the camera and the
   photo library. One at a time: resize, store the picture, make an
   "Untitled" page in that topic, put the picture on it, locked, at its
   own aspect and fitted to this view. A failure keeps the others and
   leaves a retry for that one; a retry picks up where it stopped. */
const pick = $(".th-pick", main), upEl = $(".th-up", main);
let pickTopic = null, upQueue = [], upFailed = [], upTotal = 0, upDone = 0, upRunning = false;
pick.addEventListener("change", () => {
  const files = [...(pick.files || [])];
  pick.value = "";
  if (!files.length || pickTopic == null) return;
  enqueue(files.map((file, i) => ({ topicId: pickTopic, file, name: file.name || `Photo ${i + 1}` })));
});
function enqueue(items) {
  upQueue.push(...items); upTotal += items.length;
  renderUp();
  if (!upRunning) drain();
}
async function drain() {
  upRunning = true;
  let first = null;
  while (upQueue.length) {
    const it = upQueue.shift();
    renderUp();
    try { const page = await photoPage(it); if (!first) first = page; upFailed = upFailed.filter((x) => x !== it); }
    catch (e) { it.error = e.message; if (!upFailed.includes(it)) upFailed.push(it); }
    upDone++;
  }
  upRunning = false; upTotal = upDone = 0;
  renderUp();
  if (first && xapi) { await openPage(first.id); closeDrawer(); }
}
function renderUp() {
  const line = upRunning && upTotal ? `<p class="th-upline">Uploading ${Math.min(upDone + 1, upTotal)} of ${upTotal}</p>` : "";
  const fails = upFailed.map((it, i) => `<p class="th-upfail">${esc(it.name)} did not upload. <button type="button" class="th-retry" data-retry="${i}">Retry</button></p>`).join("");
  upEl.innerHTML = line + fails;
  upEl.classList.toggle("on", !!(line || fails));
}
upEl.addEventListener("click", (e) => {
  const b = e.target.closest("[data-retry]");
  if (!b) return;
  const it = upFailed[Number(b.dataset.retry)];
  if (!it || upQueue.includes(it)) return;
  upFailed = upFailed.filter((x) => x !== it);
  enqueue([it]);
});
async function photoPage(it) {
  if (!it.blob) {
    let j;
    try { j = await toJpeg(it.file); } catch (e) { throw new Error("This picture could not be read."); }
    Object.assign(it, { blob: j.blob, width: j.width, height: j.height, fileId: newFileId() });
  }
  if (!it.ref) it.ref = await uploadImg(it.fileId, it.blob);
  if (!it.page) {
    const r = await api("POST", `/topics/${it.topicId}/pages`);
    it.page = r.page;
    if (!pageById(r.page.id)) tree.pages.push(r.page);
    openTopic(it.topicId);
    if (!renaming) renderList();
  }
  await api("PUT", `/pages/${it.page.id}/scene`, { elements: [photoElement(it)], appState: {}, files: { [it.fileId]: it.ref } });
  return it.page;
}
/* The picture as an image element: its natural aspect, fitted to this view
   with a margin, centred on the page's origin, locked. */
function photoElement(it) {
  const vw = board.clientWidth || 800, vh = board.clientHeight || 600;
  const k = Math.min((vw * 0.9) / it.width, (vh * 0.9) / it.height);
  const width = Math.round(it.width * k), height = Math.round(it.height * k);
  const rnd = () => Math.floor(Math.random() * 2 ** 31);
  const raw = {
    id: newFileId().slice(0, 20), type: "image", x: -width / 2, y: -height / 2, width, height, angle: 0,
    strokeColor: "transparent", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid",
    roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: rnd(), version: 1, versionNonce: rnd(),
    isDeleted: false, boundElements: null, updated: Date.now(), link: null, locked: true,
    status: "saved", fileId: it.fileId, scale: [1, 1]
  };
  const X = window.ExcalidrawLib;
  return X && X.restoreElements ? X.restoreElements([raw], null)[0] : raw;
}

/* ---- folding the list away; on a phone it is a drawer ---- */
const phone = window.matchMedia("(max-width:760px)");
function setList(open) {
  if (phone.matches) { main.classList.toggle("th-drawer", open); }
  else { main.classList.toggle("th-folded", !open); store.set(KEY_LIST, open ? "1" : "0"); }
  openBtn.setAttribute("aria-expanded", String(open));
  window.dispatchEvent(new Event("resize"));
}
function closeDrawer() { if (phone.matches && main.classList.contains("th-drawer")) setList(false); }
main.classList.toggle("th-folded", store.get(KEY_LIST) === "0");
openBtn.addEventListener("click", () => setList(true));
board.addEventListener("pointerdown", closeDrawer);

/* ---- "Saved", quietly ---- */
let savedTimer = null;
function showSaved(t, stay) {
  savedEl.textContent = t || "";
  savedEl.classList.toggle("on", !!t);
  clearTimeout(savedTimer);
  if (t && !stay) savedTimer = setTimeout(() => savedEl.classList.remove("on"), 1600);
}

/* ---- start: the tab appears only if the server says this link may use it ---- */
fetch("/api/thought/access", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => {
    admin = !!(b && b.admin); syncTab();
    if (admin && on) { on = false; nav.querySelector("[data-thought]").click(); }
  })
  .catch(() => {});
})();
