/**
 * 🪄 Gesture, front end. Admin only, and nothing of it lives in the page's
 * own script or state.
 *
 * It adds its tab at the end of the tab bar, draws into a content area of
 * its own beside the page's #canvas. Like Calendar it is for every
 * signed-in link, Alex's included: /api/targets/access answers 200 for an
 * admin's and 403 for any other session, and either shows the tab; with
 * no session (401) it stays hidden.
 *
 * While the tab is open the front camera runs, mirrored, and every frame
 * goes through HandLandmarker (and FaceDetector, only when a pose gesture
 * is enrolled) in this browser only: no
 * frame is uploaded or stored. Leaving the tab, or the page going hidden,
 * stops every track. Each frame is matched against the gestures listed in
 * gestures/index.json, each learned from a clip by
 * scripts/gesture-enroll.mjs; features and matching are in features.js.
 * An entry with display: "only" has no rule yet: it drifts with the others
 * and is never matched. An entry with an emoji and no image shows the emoji
 * itself, in the system's emoji font, as its token and, large, when shown;
 * its motion, "still" or "alive", says whether it also sways.
 */
import { CONFIG, classify, tracker, motionTracker } from "./features.js";

/* Every size of the layout, in px unless said. The preview is a small
   window in the bottom right of the canvas area; the image takes the rest. */
const LAYOUT = {
  previewShare: 0.25,   // of the canvas width
  previewMin: 160,
  previewMax: 280,
  phoneMaxWidth: 760,   // at or below this window width, the phone share applies
  phoneShare: 0.35,     // of the screen width
  edge: 16,             // from the preview window to the canvas edges
  margin: 32,           // around the image, from the canvas edges
  gap: 16,              // between the image and the preview window
  aspect: 16 / 9,       // until the camera says otherwise
  /* The animals drifting in the background, one token per gesture. */
  token: 72,            // its diameter
  tokenPhone: 52,       // on a phone
  tokenOpacity: 0.5,
  dimOpacity: 0.2,      // the others, while one is shown
  driftSpeed: 20,       // px per second along its path, the same for every token
  emojiShare: 0.62,     // an emoji's size, of its token or of the large box
  swayDeg: 4,           // an "alive" animal sways this much either way,
  swayPx: 3,            // bobs this much (at token size; scaled when large),
  swayMs: 1200,         // once per this long, on top of the drift
  inset: 8,             // from the edges of the area a token drifts in
  flyMs: 500,           // a token to the centre, growing into the image
  shrinkMs: 400,        // the image back into its token, at the centre
  rejoinMs: 900,        // the token from the centre back onto its path
  /* The line that drifts with them: never a gesture, never comes forward. */
  line: "It\u2019s harder and harder to explain",
  lineSize: 18,         // px
  linePhone: 15,
  lineOpacity: 0.85
};

const $ = (s, r = document) => r.querySelector(s);

const css = document.createElement("link");
css.rel = "stylesheet"; css.href = "/gesture/ui.css";
document.head.appendChild(css);

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas gs-canvas";
main.id = "gs-canvas";
main.setAttribute("aria-label", "Gesture");
main.innerHTML = `<div class="gs-stage"><div class="gs-drift" aria-hidden="true"></div><img class="gs-img" alt=""><div class="gs-big" aria-hidden="true"></div></div><div class="gs-corner"><div class="gs-cam"><video class="gs-video" muted playsinline autoplay></video></div><p class="gs-status" role="status"><span class="gs-state">waiting</span><span class="gs-why"></span></p></div>`;
$("#canvas").after(main);
const video = $(".gs-video", main), img = $(".gs-img", main), stateEl = $(".gs-state", main), whyEl = $(".gs-why", main);
const corner = $(".gs-corner", main), cam = $(".gs-cam", main), big = $(".gs-big", main);
let pic = img;   // what shows the active animal large: the image, or the emoji box
main.style.setProperty("--gs-emo", LAYOUT.emojiShare);
main.style.setProperty("--gs-sway-deg", LAYOUT.swayDeg + "deg");
main.style.setProperty("--gs-sway-px", LAYOUT.swayPx + "px");
main.style.setProperty("--gs-sway-ms", LAYOUT.swayMs + "ms");
big.style.setProperty("--gs-in", CONFIG.fadeInMs + "ms");
big.style.setProperty("--gs-out", CONFIG.fadeOutMs + "ms");
/* An animal's face: its image, or its emoji as text in the system font. */
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const face = (g) => `<span class="gs-face">${g.image ? `<img alt="" src="${esc(g.image)}">` : `<span class="gs-emo">${esc(g.emoji || "")}</span>`}</span>`;
img.style.setProperty("--gs-in", CONFIG.fadeInMs + "ms");
img.style.setProperty("--gs-out", CONFIG.fadeOutMs + "ms");
/* The status line: the state, and beside it, for tuning, the live reason. */
const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const say = (t, why = "") => { put(stateEl, t); put(whyEl, why); };

/* ---- layout: the preview in its corner, the image as large as fits,
   centred, never over the preview ---- */
let aspect = LAYOUT.aspect;
function layout() {
  const W = main.clientWidth, H = main.clientHeight;
  if (!W || !H) return;
  const pw = Math.round(innerWidth <= LAYOUT.phoneMaxWidth ? LAYOUT.phoneShare * innerWidth
    : Math.min(LAYOUT.previewMax, Math.max(LAYOUT.previewMin, LAYOUT.previewShare * W)));
  /* The status line is never wider than the preview, and its height is fixed
     (ui.css): the corner, and so every path, is the same whatever it says. */
  corner.style.width = cam.style.width = pw + "px";
  cam.style.height = Math.round(pw / aspect) + "px";
  corner.style.right = corner.style.bottom = LAYOUT.edge + "px";
  paths();
  /* The image keeps its own shape; the emoji box is square. Both are kept
     fitted, so neither is ever left larger than the area. */
  if (img.naturalWidth && img.naturalHeight) fit(img, img.naturalWidth, img.naturalHeight, W, H);
  const w = fit(big, 1, 1, W, H);
  big.style.fontSize = Math.round(w * LAYOUT.emojiShare) + "px";
  big.style.setProperty("--gs-sway-px", (LAYOUT.swayPx * w) / tokSize() + "px");
  /* The preview may have changed size: the holiday greeting checks it is still clear. */
  if (window.paHoliday) window.paHoliday.sync();
}
/* As large as the margins allow, centred; into the preview's corner?
   Shrunk about the centre until it clears the preview's left edge or its
   top, whichever costs less. Returns its width. */
function fit(el, iw, ih, W, H) {
  const m = LAYOUT.margin, cx = W / 2, cy = H / 2;
  let k = Math.max(0, Math.min((W - 2 * m) / iw, (H - 2 * m) / ih));
  const left = W - LAYOUT.edge - corner.offsetWidth - LAYOUT.gap, top = H - LAYOUT.edge - corner.offsetHeight - LAYOUT.gap;
  if (cx + (k * iw) / 2 > left && cy + (k * ih) / 2 > top) k = Math.max(0, Math.min(k, Math.max((2 * (left - cx)) / iw, (2 * (top - cy)) / ih)));
  const w = Math.round(k * iw), h = Math.round(k * ih);
  Object.assign(el.style, { width: w + "px", height: h + "px", left: Math.round(cx - w / 2) + "px", top: Math.round(cy - h / 2) + "px" });
  return w;
}
new ResizeObserver(layout).observe(main);
/* The line's width depends on its font: its path again once fonts are in. */
if (document.fonts) document.fonts.ready.then(() => paths());
img.addEventListener("load", layout);
video.addEventListener("loadedmetadata", () => { if (video.videoWidth && video.videoHeight) { aspect = video.videoWidth / video.videoHeight; layout(); } });
video.addEventListener("resize", () => { if (video.videoWidth && video.videoHeight) { aspect = video.videoWidth / video.videoHeight; layout(); } });

/* ---- the drift: one token per gesture, each on its own smooth loop, and
   the line among them ----
   A path is a Lissajous loop inside one of two strips that leave out the
   preview's corner: the strip left of it, or the strip above it, in turn
   by token. Each loop is sampled at equal steps along its length into the
   keyframes of a linear transform animation that lasts its length over
   driftSpeed: every token moves at the same px per second, whatever its
   path, and the page can tell where a token will be at any moment. */
const drift = $(".gs-drift", main);
let tokens = [];   // { g, el, n, dur, pts, anim }
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0) / 4294967296; };
const tokSize = () => (innerWidth <= LAYOUT.phoneMaxWidth ? LAYOUT.tokenPhone : LAYOUT.token);
const N = 128, FINE = 1024;
function buildTokens(library) {
  if (tokens.length) return;
  drift.style.setProperty("--gs-tok-op", LAYOUT.tokenOpacity);
  drift.style.setProperty("--gs-dim-op", LAYOUT.dimOpacity);
  tokens = library.map((g, i) => {
    const el = document.createElement("div");
    el.className = "gs-tok"; el.dataset.id = g.id; el.dataset.motion = g.motion || "still";
    el.innerHTML = face(g);
    drift.appendChild(el);
    const h = hash(g.id);
    return { g, el, n: i, dur: 1, phase: hash(g.id + "~"), kx: 1 + (i % 2), ky: 2 - (i % 2), fx: h * 6.283, fy: hash(g.id + "y") * 6.283, pts: [], anim: null };
  });
  /* The line: a text token, on the strip above the preview, never a gesture. */
  const el = document.createElement("div");
  el.className = "gs-tok gs-line"; el.dataset.id = "__line"; el.textContent = LAYOUT.line;
  drift.appendChild(el);
  tokens.push({ g: { id: "__line" }, el, n: 1, line: true, dur: 1, phase: hash("line~"), kx: 2, ky: 1, fx: hash("line") * 6.283, fy: hash("liney") * 6.283, pts: [], anim: null });
  paths();
}
function paths() {
  const W = main.clientWidth, H = main.clientHeight;
  if (!W || !H || !tokens.length) return;
  const size = tokSize(), m = LAYOUT.inset, still = reduced();
  drift.style.setProperty("--gs-tok", size + "px");
  drift.style.setProperty("--gs-line", (innerWidth <= LAYOUT.phoneMaxWidth ? LAYOUT.linePhone : LAYOUT.lineSize) + "px");
  drift.style.setProperty("--gs-line-op", LAYOUT.lineOpacity);
  main.classList.toggle("gs-still", still);
  const cl = W - LAYOUT.edge - corner.offsetWidth - LAYOUT.gap, ct = H - LAYOUT.edge - corner.offsetHeight - LAYOUT.gap;
  for (const t of tokens) {
    /* Its own box: a token's circle, or the line's width and height. */
    const bw = t.line ? t.el.offsetWidth : size, bh = t.line ? t.el.offsetHeight : size;
    /* Its strip, and the loop inside it; too low a strip above the preview
       (a phone on its side) gives way to the one left of it. */
    const [x0, y0, x1, y1] = t.n % 2 === 0 || ct - 2 * m < bh ? [m, m, cl - m, H - m] : [m, m, W - m, ct - m];
    const ax = Math.max(0, (x1 - x0 - bw) / 2), ay = Math.max(0, (y1 - y0 - bh) / 2), cx = x0 + ax, cy = y0 + ay;
    const raw = Array.from({ length: FINE + 1 }, (_, k) => { const u = (k / FINE) * 2 * Math.PI; return [cx + ax * Math.sin(t.kx * u + t.fx), cy + ay * Math.sin(t.ky * u + t.fy)]; });
    const cum = [0];
    for (let k = 1; k <= FINE; k++) cum.push(cum[k - 1] + Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1]));
    const len = cum[FINE];
    let k = 0;
    t.pts = Array.from({ length: N + 1 }, (_, j) => {
      const d = (j / N) * len;
      while (k < FINE - 1 && cum[k + 1] < d) k++;
      const e = cum[k + 1] > cum[k] ? (d - cum[k]) / (cum[k + 1] - cum[k]) : 0;
      return [raw[k][0] + (raw[k + 1][0] - raw[k][0]) * e, raw[k][1] + (raw[k + 1][1] - raw[k][1]) * e];
    });
    const was = t.anim ? (t.anim.currentTime % t.dur) / t.dur : t.phase;
    t.dur = Math.max(1000, (len / LAYOUT.driftSpeed) * 1000);
    if (t.anim) t.anim.cancel();
    t.anim = null;
    if (still) { const [x, y] = at(t, t.phase); t.el.style.transform = `translate(${x}px, ${y}px)`; continue; }
    t.el.style.transform = "";
    t.anim = t.el.animate(t.pts.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })), { duration: t.dur, iterations: Infinity, easing: "linear" });
    t.anim.currentTime = was * t.dur;
  }
}
/* Where a token is at progress u of its loop, as its keyframes put it. */
function at(t, u) {
  const f = (((u % 1) + 1) % 1) * N, k = Math.floor(f), a = t.pts[k], b = t.pts[Math.min(N, k + 1)], e = f - k;
  return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
}
/* ...and where it will be in ms from now. */
const ahead = (t, ms) => at(t, t.anim ? (t.anim.currentTime + ms) / t.dur : t.phase);

/* ---- a match: its token to the centre, growing into the image ---- */
let flyer = null;
const tokenOf = (g) => tokens.find((t) => t.g.id === g.id);
function newFlyer(t) {
  if (flyer) flyer.remove();
  flyer = document.createElement("div");
  flyer.className = "gs-tok gs-fly"; flyer.dataset.motion = t.g.motion || "still";
  flyer.innerHTML = face(t.g);
  drift.appendChild(flyer);
  return flyer;
}
/* The image's box, and the transform that puts it where a token is. */
function imgBox() { return { x: pic.offsetLeft, y: pic.offsetTop, w: pic.offsetWidth, h: pic.offsetHeight }; }
const asToken = (b, [x, y], size) => { const k = size / Math.max(b.w, b.h); return `translate(${x + size / 2 - (b.x + b.w / 2)}px, ${y + size / 2 - (b.y + b.h / 2)}px) scale(${k})`; };
function comeForward(g) {
  drift.classList.add("dim");
  const t = tokenOf(g);
  pic.classList.add("on");
  if (!t || reduced() || !pic.offsetWidth) return;
  const size = tokSize(), b = imgBox(), from = ahead(t, 0), mid = [b.x + b.w / 2 - size / 2, b.y + b.h / 2 - size / 2], k = Math.max(b.w, b.h) / size;
  t.el.classList.add("away");
  const f = newFlyer(t);
  f.animate([{ transform: `translate(${from[0]}px, ${from[1]}px)`, opacity: LAYOUT.tokenOpacity }, { transform: `translate(${mid[0]}px, ${mid[1]}px) scale(${k})`, opacity: 0 }], { duration: LAYOUT.flyMs, easing: "ease-in-out", fill: "forwards" });
  pic.animate([{ transform: asToken(b, from, size), opacity: 0 }, { transform: "none", opacity: 1 }], { duration: LAYOUT.flyMs, easing: "ease-in-out" });
}
/* ...and back: the image shrinks into its token at the centre, which
   rejoins its path where the path will be by then. */
function goBack(g) {
  const t = g && tokenOf(g), el = pic;
  const done = () => { el.classList.remove("on"); drift.classList.remove("dim"); if (t) t.el.classList.remove("away"); if (flyer) { flyer.remove(); flyer = null; } };
  if (!t || reduced() || !el.offsetWidth) { done(); return; }
  const size = tokSize(), b = imgBox(), mid = [b.x + b.w / 2 - size / 2, b.y + b.h / 2 - size / 2], total = LAYOUT.shrinkMs + LAYOUT.rejoinMs;
  const to = ahead(t, total);
  el.animate([{ transform: "none", opacity: 1 }, { transform: asToken(b, mid, size), opacity: 0 }], { duration: LAYOUT.shrinkMs, easing: "ease-in", fill: "forwards" })
    .finished.then(() => { el.classList.remove("on"); el.getAnimations().forEach((a) => { if (!(a instanceof CSSAnimation)) a.cancel(); }); }, () => {});
  drift.classList.remove("dim");
  const f = newFlyer(t), p = LAYOUT.shrinkMs / total;
  const a = f.animate([{ transform: `translate(${mid[0]}px, ${mid[1]}px)`, opacity: 0, offset: 0 }, { transform: `translate(${mid[0]}px, ${mid[1]}px)`, opacity: LAYOUT.tokenOpacity, offset: p },
    { transform: `translate(${to[0]}px, ${to[1]}px)`, opacity: LAYOUT.tokenOpacity, offset: 1 }], { duration: total, easing: "linear", fill: "forwards" });
  a.finished.then(() => { if (flyer === f) done(); }, () => {});
}

let allowed = false, on = false;
const shown = () => allowed && on;

/* ---- the holiday effect: Calendar's, from holiday/fx.js, on the same
   dates. Its canvas goes first in the stage, behind the drift, the image
   and the preview; its greeting at the top centre, clear of the preview
   and the status line. Half Calendar's stars, confetti and dust, at most
   30 frames a second, so the hands come first; it dims with the animals
   (ui.css). If the file never loads, this is all there is of it. */
const HOLIDAY = { name: "gesture", area: main, layer: $(".gs-stage", main), scale: 0.5, fps: 30, greet: "top",
  open: () => shown() && main.getClientRects().length > 0, avoid: () => [corner] };
main.style.setProperty("--gs-fx-dim", LAYOUT.dimOpacity);
try { if (window.paHoliday && window.paHoliday.host) window.paHoliday.host(HOLIDAY); else (window.paHolidayHosts = window.paHolidayHosts || []).push(HOLIDAY); } catch {}

/* ---- the tab ----
   Last on screen. Train of Thought keeps itself last in the bar's DOM, so
   this one takes the end through CSS order instead; the two never move
   each other. It carries a data-id so Sweet Spot closes on
   a click of it; its own handler stops the click there, so the page never
   takes it for a canvas of its own. */
const nav = $("#tabs");
function syncTab() {
  let b = nav.querySelector("[data-gesture]");
  if (!allowed) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement("button");
    b.className = "tab gs-tab"; b.setAttribute("role", "tab");
    b.dataset.gesture = "1"; b.dataset.id = "__gesture";
    /* Its name; on a phone the words give way and 🪄 stays. */
    b.innerHTML = `🪄<span class="gs-tab-t"> It\u2019s hard to explain</span>`;
    b.setAttribute("aria-label", "It\u2019s hard to explain");
    b.addEventListener("click", (e) => { e.stopPropagation(); setOn(true); });
  }
  /* In the DOM: right after the page's own tabs, before every module's,
     so no module that keeps its own place ever has to move for it. */
  const own = [...nav.querySelectorAll(".tab")].filter((t) => !t.dataset.gesture && !t.dataset.targets && !t.dataset.pipe && !t.dataset.thought);
  const last = own[own.length - 1];
  if (last ? last.nextElementSibling !== b : nav.firstElementChild !== b) last ? last.after(b) : nav.prepend(b);
  b.setAttribute("aria-selected", String(shown()));
  if (shown()) nav.querySelectorAll(".tab").forEach((t) => { if (t !== b && t.getAttribute("aria-selected") !== "false") t.setAttribute("aria-selected", "false"); });
}
new MutationObserver(syncTab).observe(nav, { childList: true });
/* Any other tab closes this one before its own handler runs. */
nav.addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (shown() && t && !t.dataset.gesture) setOn(false); }, true);
/* If another area opens anyway (one restoring itself), it wins. */
new MutationObserver(() => { const c = document.body.classList; if (shown() && (c.contains("pipe-open") || c.contains("thought-open") || c.contains("targets-open"))) setOn(false); })
  .observe(document.body, { attributes: true, attributeFilter: ["class"] });

function setOn(v) {
  on = !!v;
  document.body.classList.toggle("gesture-open", shown());
  syncTab();
  if (shown() && !document.hidden) start(); else stop();
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); else if (shown()) start(); });
addEventListener("pagehide", stop);

/* ---- the models and the gestures: loaded once, on first open ----
   window.__gestureLoader and window.__gestureLibrary, when a test sets
   them, stand in for the CDN and for gestures/. */
/* The face model only when a pose gesture needs it: motions read the hands alone. */
async function loadModels({ faces: needFaces }) {
  const { FilesetResolver, HandLandmarker, FaceDetector } = await import(CONFIG.vision + "/vision_bundle.mjs");
  const files = await FilesetResolver.forVisionTasks(CONFIG.vision + "/wasm");
  const make = async (K, o) => {
    try { return await K.createFromOptions(files, { ...o, baseOptions: { ...o.baseOptions, delegate: "GPU" } }); }
    catch (e) { return await K.createFromOptions(files, { ...o, baseOptions: { ...o.baseOptions, delegate: "CPU" } }); }
  };
  return {
    hands: await make(HandLandmarker, { baseOptions: { modelAssetPath: CONFIG.handModel }, runningMode: "VIDEO", numHands: CONFIG.numHands }),
    faces: needFaces ? await make(FaceDetector, { baseOptions: { modelAssetPath: CONFIG.faceModel }, runningMode: "VIDEO" }) : null
  };
}
async function loadLibrary() {
  const get = (u) => fetch(u, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
  const list = await get("/gesture/gestures/index.json");
  const all = await Promise.all(list.map((f) => get("/gesture/gestures/" + f)));
  return all.map((g) => ({ ...g, image: g.image ? "/gesture/" + g.image : null }));
}
let modelsP = null;
const ready = () => modelsP || (modelsP = (window.__gestureLibrary ? Promise.resolve(window.__gestureLibrary) : loadLibrary())
  .then(async (library) => {
    buildTokens(library);
    /* Only entries with a rule are matched; display-only ones just drift. */
    const rules = library.filter((g) => g.display !== "only");
    /* The face model only for two-hand poses; one-hand gestures read the hand alone. */
    const faces = rules.some((g) => (g.kind || "pose") === "pose" && g.hands !== 1);
    return { models: await (window.__gestureLoader || loadModels)({ faces }), library: rules, faces };
  }).catch((e) => { modelsP = null; throw e; }));

/* ---- camera and loop ---- */
let stream = null, run = 0, raf = 0, lastTs = -1, active = null, hideTimer = 0;
const track = tracker(CONFIG);
let warned = "";     // the last detector error put in the console
let motion = null;   // the motion gestures' tracker, once the library is in

async function start() {
  if (stream || run) return;
  const me = ++run;
  say("waiting");
  let s;
  try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false }); }
  catch (e) {
    if (me !== run) return;
    run = 0;
    say(e && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "camera permission denied" : e && e.name === "NotFoundError" ? "no camera found" : "camera unavailable");
    return;
  }
  /* Closed while the camera was being asked for: give it straight back. */
  if (me !== run || !shown() || document.hidden) { s.getTracks().forEach((t) => t.stop()); if (me === run) run = 0; return; }
  stream = s;
  video.srcObject = s;
  video.play().catch(() => {});
  let models, library, needFaces;
  try { ({ models, library, faces: needFaces } = await ready()); }
  catch (e) { if (me === run) say("hand model did not load"); return; }
  if (me !== run) return;
  const tick = () => {
    if (me !== run) return;
    raf = requestAnimationFrame(tick);
    if (video.readyState < 2) return;
    const t = performance.now();
    if (t <= lastTs) return;
    lastTs = t;
    /* A detector that throws says so, rather than a silent "waiting". */
    let frame;
    try {
      const h = models.hands.detectForVideo(video, t), f = needFaces && models.faces ? models.faces.detectForVideo(video, t) : { detections: [] };
      const W = video.videoWidth || 1, H = video.videoHeight || 1;
      frame = { aspect: H / W, landmarks: h.landmarks, worldLandmarks: h.worldLandmarks,
        faces: f.detections.map((d) => ({ x: d.boundingBox.originX / W, y: d.boundingBox.originY / H, w: d.boundingBox.width / W, h: d.boundingBox.height / H })) };
    } catch (e) {
      /* Short enough for the status line on a phone; the whole of it in the console, once. */
      const full = String((e && e.message) || e);
      if (full !== warned) { warned = full; console.warn("detector error: " + full); }
      say("waiting", "detector error, reload the page"); return;
    }
    /* Pose gestures: a match held for holdMs. Motion gestures: shown as
       soon as their cycles are counted, no hold. */
    if (!motion) motion = motionTracker(library, CONFIG);
    const m = motion.step(frame, t);
    /* A one-hand pose must be still: the wiggle the motion tracker measured. */
    const c = classify(frame, library, CONFIG, { wiggle: m.wiggle });
    const id = m.active || track.step(c.match && c.match.id, t, c.match && c.match.holdMs);
    show(id ? library.find((g) => g.id === id) : null, c, m);
  };
  tick();
}

function stop() {
  run = 0;
  cancelAnimationFrame(raf);
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
  track.reset();
  if (motion) motion.reset();
  clearTimeout(hideTimer);
  active = null;
  for (const el of [img, big]) { el.getAnimations().forEach((a) => { if (!(a instanceof CSSAnimation)) a.cancel(); }); el.classList.remove("on"); }
  drift.classList.remove("dim");
  tokens.forEach((t) => t.el.classList.remove("away"));
  if (flyer) { flyer.remove(); flyer = null; }
  say("waiting");
}

/* ---- the image: in while held, out lingerMs after ----
   The pose tracker reports the end graceMs after the last good frame, the
   motion tracker keepMs after the last cycle, so the wait from here is
   shorter by that much. */
function show(p, c, m) {
  if (p) {
    clearTimeout(hideTimer); hideTimer = 0;
    if (active !== p) {
      active = p;
      for (const el of [img, big]) { el.getAnimations().forEach((a) => { if (!(a instanceof CSSAnimation)) a.cancel(); }); el.classList.remove("on"); }
      if (p.image) {
        pic = img;
        img.src = p.image;
        /* Its token comes forward once the image's size is known. */
        img.decode().catch(() => {}).then(() => { if (active === p) { layout(); comeForward(p); } });
      } else {
        pic = big;
        big.dataset.motion = p.motion || "still";
        big.innerHTML = face(p);
        layout(); comeForward(p);
      }
    }
    say(p.emoji + " detected");
  } else {
    if (active && !hideTimer) hideTimer = setTimeout(() => { hideTimer = 0; const g = active; active = null; goBack(g); }, Math.max(0, CONFIG.lingerMs - (active.kind === "motion" ? CONFIG.motion.keepMs : CONFIG.graceMs)));
    /* For tuning: a motion's "🦝 swings L 1/2 · R 2/2", else the
       closest pose's "🐻 0.042 / 0.044", or why none counts. */
    say("waiting", m.status && (motion.kinds || !c.best) ? m.status : c.best ? `${c.best.g.emoji} ${c.best.d.toFixed(3)} / ${c.best.g.threshold.toFixed(3)}` : c.why);
  }
}

/* ---- start: the tab appears only if the server says this link may use it ----
   The answer is remembered on this device, and with no network the last
   answer stands, so 🪄 still opens offline (sw.js keeps the files). */
const ACCESS = "gs-allowed";
fetch("/api/targets/access", { cache: "no-store" })
  .then((r) => { allowed = r.status === 200 || r.status === 403; try { localStorage.setItem(ACCESS, allowed ? "1" : "0"); } catch {} syncTab(); })
  .catch(() => { try { allowed = localStorage.getItem(ACCESS) === "1"; } catch {} syncTab(); });
