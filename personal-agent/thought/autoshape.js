/**
 * Train of Thought: auto shape. Local and instant, no AI.
 *
 * With the freehand tool, a stroke that ends with the pen, finger or mouse
 * held still for about half a second before lifting is looked at: points
 * close to a straight line become a line, a closed round loop an ellipse,
 * a closed four-corner loop a rectangle. Colour, width, place and size are
 * kept. A stroke lifted without the hold is never touched, so handwriting
 * stays as written. The change is one step in the editor's history, so one
 * undo brings the hand-drawn stroke back.
 */
(() => {
const HOLD_MS = 450;     // still this long before lifting
const STILL_PX = 4;      // moving less than this (screen px) counts as still

/** What a stroke is close to: null, or { kind: "line" | "ellipse" | "rectangle", ... } in scene coordinates. */
function classify(el) {
  const P = (el.points || []).map(([x, y]) => [el.x + x, el.y + y]);
  if (P.length < 5) return null;
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity, len = 0;
  P.forEach(([x, y], i) => {
    minx = Math.min(minx, x); miny = Math.min(miny, y); maxx = Math.max(maxx, x); maxy = Math.max(maxy, y);
    if (i) len += Math.hypot(x - P[i - 1][0], y - P[i - 1][1]);
  });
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

function attach({ board, api }) {
  let s = null;   // the stroke being watched
  board.addEventListener("pointerdown", (e) => {
    const x = api();
    if (!x || !e.isPrimary || s) { s = null; return; }
    if (x.getAppState().activeTool.type !== "freedraw") return;
    s = { id: e.pointerId, ax: e.clientX, ay: e.clientY, at: performance.now(), before: new Set(x.getSceneElementsIncludingDeleted().map((el) => el.id)) };
  }, true);
  window.addEventListener("pointermove", (e) => {
    if (!s) return;
    if (e.pointerId !== s.id) { if (e.buttons) s = null; return; }   // a second finger: a gesture, not a stroke
    if (Math.hypot(e.clientX - s.ax, e.clientY - s.ay) > STILL_PX) { s.ax = e.clientX; s.ay = e.clientY; s.at = performance.now(); }
  }, true);
  const lift = (e) => {
    if (!s || e.pointerId !== s.id) return;
    const held = e.type === "pointerup" && performance.now() - s.at >= HOLD_MS, before = s.before;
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
      strokeColor: fd.strokeColor, backgroundColor: "transparent", fillStyle: fd.fillStyle, strokeWidth: fd.strokeWidth,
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
window.ThoughtAutoShape = { attach, classify };
})();
