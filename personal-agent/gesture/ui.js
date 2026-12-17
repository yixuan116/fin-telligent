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
 * goes through HandLandmarker in this browser only: no frame is uploaded
 * or stored. Leaving the tab, or the page going hidden, stops every track.
 * The rules and their thresholds are in detect.js.
 */
import { CONFIG, PAIRS, tracker } from "./detect.js";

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
  aspect: 16 / 9        // until the camera says otherwise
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
main.innerHTML = `<div class="gs-stage"><img class="gs-img" alt=""></div><div class="gs-corner"><div class="gs-cam"><video class="gs-video" muted playsinline autoplay></video></div><p class="gs-status" role="status"><span class="gs-state">waiting</span><span class="gs-why"></span></p></div>`;
$("#canvas").after(main);
const video = $(".gs-video", main), img = $(".gs-img", main), stateEl = $(".gs-state", main), whyEl = $(".gs-why", main);
const corner = $(".gs-corner", main), cam = $(".gs-cam", main);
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
  cam.style.width = pw + "px";
  cam.style.height = Math.round(pw / aspect) + "px";
  corner.style.right = corner.style.bottom = LAYOUT.edge + "px";
  const iw = img.naturalWidth, ih = img.naturalHeight;
  if (!iw || !ih) return;
  const m = LAYOUT.margin, cx = W / 2, cy = H / 2;
  let k = Math.max(0, Math.min((W - 2 * m) / iw, (H - 2 * m) / ih));
  /* Into the preview's corner? Shrink about the centre until it clears
     the preview's left edge or its top, whichever costs less. */
  const left = W - LAYOUT.edge - corner.offsetWidth - LAYOUT.gap, top = H - LAYOUT.edge - corner.offsetHeight - LAYOUT.gap;
  if (cx + (k * iw) / 2 > left && cy + (k * ih) / 2 > top) k = Math.max(0, Math.min(k, Math.max((2 * (left - cx)) / iw, (2 * (top - cy)) / ih)));
  const w = Math.round(k * iw), h = Math.round(k * ih);
  Object.assign(img.style, { width: w + "px", height: h + "px", left: Math.round(cx - w / 2) + "px", top: Math.round(cy - h / 2) + "px" });
}
new ResizeObserver(layout).observe(main);
img.addEventListener("load", layout);
video.addEventListener("loadedmetadata", () => { if (video.videoWidth && video.videoHeight) { aspect = video.videoWidth / video.videoHeight; layout(); } });
video.addEventListener("resize", () => { if (video.videoWidth && video.videoHeight) { aspect = video.videoWidth / video.videoHeight; layout(); } });

let allowed = false, on = false;
const shown = () => allowed && on;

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
    b.textContent = "🪄";
    b.setAttribute("aria-label", "Gesture");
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

/* ---- the hand model: loaded once, on first open ----
   window.__gestureLoader, when a test sets it, stands in for the CDN. */
let landmarkerP = null;
async function loadLandmarker() {
  const { FilesetResolver, HandLandmarker } = await import(CONFIG.vision + "/vision_bundle.mjs");
  const files = await FilesetResolver.forVisionTasks(CONFIG.vision + "/wasm");
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: CONFIG.model, delegate }, runningMode: "VIDEO", numHands: CONFIG.numHands });
  try { return await HandLandmarker.createFromOptions(files, opts("GPU")); }
  catch (e) { return await HandLandmarker.createFromOptions(files, opts("CPU")); }
}
const landmarker = () => landmarkerP || (landmarkerP = (window.__gestureLoader || loadLandmarker)().catch((e) => { landmarkerP = null; throw e; }));

/* ---- camera and loop ---- */
let stream = null, run = 0, raf = 0, lastTs = -1, active = null, hideTimer = 0;
const track = tracker(PAIRS, CONFIG);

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
  let lm;
  try { lm = await landmarker(); }
  catch (e) { if (me === run) say("hand model did not load"); return; }
  if (me !== run) return;
  const tick = () => {
    if (me !== run) return;
    raf = requestAnimationFrame(tick);
    if (video.readyState < 2) return;
    const t = performance.now();
    if (t <= lastTs) return;
    lastTs = t;
    let res;
    /* A detector that throws says so, rather than a silent "waiting". */
    try { res = lm.detectForVideo(video, t); } catch (e) { say("waiting", "detector error: " + String((e && e.message) || e).slice(0, 60)); return; }
    show(track.step(res, t), res);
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
  clearTimeout(hideTimer);
  active = null;
  img.classList.remove("on");
  say("waiting");
}

/* ---- the image: in while held, out lingerMs after ----
   The tracker reports the end graceMs after the last good frame, so the
   wait from here is shorter by that much. */
function show(p, res) {
  if (p) {
    clearTimeout(hideTimer); hideTimer = 0;
    if (active !== p) { active = p; img.src = p.image; }
    img.classList.add("on");
    say(p.emoji + " detected");
  } else {
    if (active && !hideTimer) hideTimer = setTimeout(() => { hideTimer = 0; active = null; img.classList.remove("on"); }, Math.max(0, CONFIG.lingerMs - CONFIG.graceMs));
    say("waiting", PAIRS[0].why ? PAIRS[0].why(res, CONFIG) : "");
  }
}

/* ---- start: the tab appears only if the server says this link may use it ---- */
fetch("/api/targets/access", { cache: "no-store" })
  .then((r) => { allowed = r.status === 200 || r.status === 403; syncTab(); })
  .catch(() => {});
