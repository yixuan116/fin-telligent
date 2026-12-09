/**
 * Train of Thought: auto shape. Local and instant, no AI.
 *
 * With the freehand tool, a stroke that ends with the pen, finger or mouse
 * held still for about half a second before lifting is looked at: points
 * close to a straight line become a line, a closed round loop an ellipse,
 * a closed four-corner loop a rectangle. Colour, place and size are kept;
 * the width steps up one size, because a clean shape at the hand-drawn width
 * looks lighter than the stroke it replaces. A stroke lifted without the hold is never touched, so handwriting
 * stays as written. The change is one step in the editor's history, so one
 * undo brings the hand-drawn stroke back.
 *
 * Mouse clicks leave no dots: with the freehand tool, a mouse press is held
 * back from the editor until it moves CLICK_PX or lasts CLICK_MS, so a click
 * adds nothing to the page. Pen and touch go straight through, so dots
 * written with a pencil stay.
 */
(() => {
const HOLD_MS = 500;     // held this long within STILL_PX of one spot
const STILL_PX = 6;      // CSS px: jitter and pressure changes inside this are still a hold
const TAIL_PX = 8;       // scene px: the cluster a hold leaves at the end of the stroke
const SIZES = [1, 2, 4]; // the editor's stroke widths: thin, bold, extra bold
const CLICK_PX = 3;      // CSS px: a mouse press that moves less than this...
const CLICK_MS = 250;    // ...and lifts sooner than this is a click, not a stroke

/** One size up from a stroke width; the largest stays as it is. */
const widen = (w) => SIZES.find((s) => s > w) || w;

/** What a stroke is close to: null, or { kind: "line" | "ellipse" | "rectangle", ... } in scene coordinates. */
function classify(el) {
  let P = (el.points || []).map(([x, y]) => [el.x + x, el.y + y]);
  /* The hold leaves a cluster of tiny moves at the end (the "blob"):
     everything within TAIL_PX of the last point is one point. */
  const n = P.length - 1;
  let e = n;
  while (e > 1 && Math.hypot(P[e - 1][0] - P[n][0], P[e - 1][1] - P[n][1]) <= TAIL_PX) e--;
  P = P.slice(0, e + 1);
  if (P.length < 5) return null;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, len = 0;
  P.forEach(([x, y]) => {
    minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y);
  });
  /* Path length, with wobble under 2 px left out. */
  for (let i = 1, q = P[0]; i < P.length; i++) {
    const step = Math.hypot(P[i][0] - q[0], P[i][1] - q[1]);
    if (step >= 2 || i === P.length - 1) { len += step; q = P[i]; }
  }
  const w = maxx - minx, h = maxy - miny, big = Math.max(w, h);
  if (Math.hypot(w, h) < 16) return null;
  const [ax, ay] = P[0], [bx, by] = P[P.length - 1], d = Math.hypot(bx - ax, by - ay);

  /* A line: every point near the segment from first to last, and not a loop. */
  if (d >= 20 && d >= 0.8 * len) {
    let sum = 0, max = 0;
    for (const [x, y] of P) {
      const t = Math.abs((by - ay) * x - (bx - ax) * y + bx * ay - by * ax) / d;
      sum += t; max = Math.max(max, t);
    }
    if (sum / P.length <= Math.max(3, 0.035 * d) && max <= Math.max(6, 0.08 * d)) return { kind: "line", x: ax, y: ay, dx: bx - ax, dy: by - ay };
  }

  /* A loop: ends close together, sizeable both ways, and going all the way round. */
  if (d > Math.max(14, 0.25 * big) || Math.min(w, h) < 12) return null;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, rx = w / 2, ry = h / 2;
  const bins = new Set();
  let eE = 0, eR = 0;
  for (const [x, y] of P) {
    bins.add(Math.floor(((Math.atan2((y - cy) / ry, (x - cx) / rx) + Math.PI) / (2 * Math.PI)) * 8) % 8);
    eE += Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1);
    eR += Math.min(x - minx, maxx - x, y - miny, maxy - y) / Math.min(rx, ry);
  }
  if (bins.size < 7) return null;
  eE /= P.length; eR /= P.length;
  /* A true circle scores about 0.10 against a box and a true box about
     0.12 against a circle, so the closer fit wins when it is clearly close. */
  const box = { x: minx, y: miny, width: w, height: h };
  if (eE <= 0.09 && eE < eR) return { kind: "ellipse", ...box };
  if (eR <= 0.09 && eR < eE) return { kind: "rectangle", ...box };
  return null;
}

/* A mouse press on the canvas with the freehand tool waits here. Moving on
   or staying down replays it to the editor, which then draws as usual; a
   quick lift drops it, so the editor never sees the click. */
function gateClicks({ board, api }) {
  let g = null, replaying = false;
  const KEYS = ["pointerId", "pointerType", "isPrimary", "clientX", "clientY", "screenX", "screenY", "button", "buttons",
    "pressure", "width", "height", "tiltX", "tiltY", "ctrlKey", "shiftKey", "altKey", "metaKey"];
  const pass = () => {
    if (!g) return;
    const { target, init, timer } = g;
    clearTimeout(timer); g = null;
    replaying = true;
    try { target.dispatchEvent(new PointerEvent("pointerdown", init)); } finally { replaying = false; }
  };
  window.addEventListener("pointerdown", (e) => {
    if (replaying || e.pointerType !== "mouse" || e.button !== 0 || e.target.tagName !== "CANVAS" || !board.contains(e.target)) return;
    const x = api();
    if (!x || x.getAppState().activeTool.type !== "freedraw") return;
    pass();
    const init = { bubbles: true, cancelable: true, composed: true };
    KEYS.forEach((k) => { init[k] = e[k]; });
    e.stopPropagation();
    g = { target: e.target, init, timer: setTimeout(pass, CLICK_MS) };
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (g && e.pointerId === g.init.pointerId && Math.hypot(e.clientX - g.init.clientX, e.clientY - g.init.clientY) >= CLICK_PX) pass();
  }, true);
  const drop = (e) => {
    if (!g || e.pointerId !== g.init.pointerId) return;
    clearTimeout(g.timer); g = null;
    e.stopPropagation();
  };
  window.addEventListener("pointerup", drop, true);
  window.addEventListener("pointercancel", drop, true);
}

function attach({ board, api }) {
  gateClicks({ board, api });
  /* The stroke being watched. Real pens and fingers keep sending tiny moves
     and pressure changes while held, so a hold is the pointer staying
     within STILL_PX of one spot for HOLD_MS, whatever else it reports. The
     timer marks the hold while the pen is still down; lifting applies it.
     Moving on past STILL_PX after a hold (a pause mid-writing) unmarks it. */
  let s = null;
  const arm = () => { clearTimeout(s.timer); const me = s; s.timer = setTimeout(() => { if (s === me) s.held = true; }, HOLD_MS); };
  board.addEventListener("pointerdown", (e) => {
    const x = api();
    if (s) { clearTimeout(s.timer); s = null; }
    if (!x || !e.isPrimary) return;
    if (x.getAppState().activeTool.type !== "freedraw") return;
    s = { id: e.pointerId, ax: e.clientX, ay: e.clientY, held: false, timer: null, before: new Set(x.getSceneElementsIncludingDeleted().map((el) => el.id)) };
    arm();
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (!s) return;
    if (e.pointerId !== s.id) { if (e.buttons) { clearTimeout(s.timer); s = null; } return; }   // a second finger: a gesture, not a stroke
    if (Math.hypot(e.clientX - s.ax, e.clientY - s.ay) > STILL_PX) { s.ax = e.clientX; s.ay = e.clientY; s.held = false; arm(); }
  }, true);
  const lift = (e) => {
    if (!s || e.pointerId !== s.id) return;
    clearTimeout(s.timer);
    const held = s.held, before = s.before;
    s = null;
    /* After the editor has finished the stroke itself. */
    if (held) setTimeout(() => shape(before), 40);
  };
  window.addEventListener("pointerup", lift, true);
  window.addEventListener("pointercancel", lift, true);

  function shape(before) {
    const x = api();
    if (!x) return;
    const all = x.getSceneElementsIncludingDeleted();
    let i = all.length - 1;
    while (i >= 0 && !(all[i].type === "freedraw" && !all[i].isDeleted && !before.has(all[i].id))) i--;
    if (i < 0) return;
    const fd = all[i], f = classify(fd);
    if (!f) return;
    const keep = {
      strokeColor: fd.strokeColor, backgroundColor: "transparent", fillStyle: fd.fillStyle, strokeWidth: widen(fd.strokeWidth),
      strokeStyle: fd.strokeStyle || "solid", roughness: fd.roughness, opacity: fd.opacity, groupIds: fd.groupIds || [], frameId: fd.frameId || null
    };
    const skel = f.kind === "line"
      ? { type: "line", x: f.x, y: f.y, points: [[0, 0], [f.dx, f.dy]], ...keep }
      : { type: f.kind, x: f.x, y: f.y, width: f.width, height: f.height, ...keep };
    const [made] = window.ExcalidrawLib.convertToExcalidrawElements([skel]);
    if (!made) return;
    const gone = { ...fd, isDeleted: true, version: fd.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() };
    const next = all.slice(); next.splice(i, 1, gone, made);
    x.updateScene({ elements: next, commitToHistory: true });
  }
}
window.ThoughtAutoShape = { attach, classify, widen };
})();
