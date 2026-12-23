/**
 * 📅 Calendar's seasonal effect: a soft layer that changes with the date,
 * shown on Calendar and on any area that asks for it (🪄 does, through
 * paHoliday.host(), see HOSTS below); one at a time, on whichever is open.
 *
 * Nothing of it lives in the page's own script or state, and it stores
 * nothing. The page calls paHoliday.sync() at the end of every render;
 * besides that it watches the body (the tab, and the modules' *-open
 * classes) and the page's visibility itself. It never touches the data.
 *
 *   Dec 1–23, Dec 26–30, Jan 2–5   stars       (twinkling stars, shooting stars on rainbow arcs)
 *   Dec 24–25                       christmas   (the same sky, with its greeting and a tree of stars)
 *   Dec 31 – Jan 1                  newyear     (thin fireworks, then gold dust)
 *   Jan 16                          birthday    (champagne and pearl confetti, Yixuan)
 *   Mar 28                          birthday-alex (the same birthday, Alex)
 *   any other date                  nothing: no canvas, no greeting
 *
 * ?fx=stars|christmas|newyear|birthday|birthday-alex shows that effect on any day, on
 * Calendar and the other hosts only; it is read from the address, never
 * stored.
 *
 * One transparent canvas, pointer-events none and aria-hidden. On Calendar
 * it is fixed over #canvas only: never the tab bar or the chat dock, and
 * the phone's day sheet and every menu sit above it. On another host it is
 * the first child of the layer the host names, so everything else in that
 * layer draws over it. Movement is by elapsed time. With
 * prefers-reduced-motion only the greeting shows.
 */
(() => {
"use strict";
try {

/* Every colour, count, speed and timing, in CSS px, seconds or ms. */
const FX = {
  /* Whose birthday, on which local date, every year: one entry each, all
     drawn by the one birthday effect below; only the date and name differ. */
  birthdays: {
    birthday: { month: 1, day: 16, name: "Yixuan" },
    "birthday-alex": { month: 3, day: 28, name: "Alex" }
  },
  phoneMaxWidth: 760,     // at or below this window width, the phone counts apply
  dprMax: 2,
  zIndex: 0,              // under the day numbers, chips and menus (z 1 and up), over the cells' paper
  rectEvery: 0.25,        // s between checks of where #canvas is
  maxStep: 0.1,           // s: a longer gap between frames (a stall) moves things this much at most
  /* Two palettes: white and pearl vanish on a light page, so there they
     take a soft grey blue or champagne tone, with an edge. */
  light: { gold: "#b48d3c", champagne: "#c6a86c",
           pearl: "#e9e3d6", silver: "#8f99a6", dust: "#b8954a" },
  dark:  { gold: "#d9b968", champagne: "#e8d6a8",
           pearl: "#f4efe6", silver: "#c8ccd2", dust: "#dcc184" },
  /* The starry sky: stars, and Christmas the same, only with its greeting. */
  stars: {
    phone: 42, desktop: 75,
    pointShare: 0.6,            // four-point stars; the rest are tiny round dots
    pointRadius: [3, 12],       // px
    sizeSkew: 2.6,              // > 1: mostly small, a few large
    waist: 0.12,                // how far in the sides curve (0 a cross, 1 a square)
    dotRadius: [0.8, 1.6],
    life: [2.5, 5],             // s: fade in, peak, fade out
    gap: [0.2, 1.2],            // s unseen before it appears somewhere else
    peak: 0.9,                  // opacity at its brightest
    largeFrom: 8,               // px: from this radius a star is large,
    largePeak: 0.6,             //   and peaks only this bright, so a number under it stays readable
    grow: 0.18,                 // larger by this share at its peak
    drift: 4,                   // px/s, down
    /* Aurora colours, equal shares: rose, sky, violet, mint, coral. */
    colors: [["#D9829B", 0.2], ["#7CB8FF", 0.2], ["#B79CFF", 0.2], ["#6FD3A8", 0.2], ["#FF9F94", 0.2]],
    shooting: {
      first: 1000,              // ms after Calendar opens
      every: [2000, 3500],      // ms from one to the next
      fly: 1.8,                 // s across the area
      radius: 8,
      /* One colour each, star, tail and glow together, taking turns. */
      colors: ["#B79CFF", "#7CB8FF", "#D9829B", "#6FD3A8"],
      alpha: 0.95,
      tail: 0.3,                // share of the path the tail covers, fading out
      tailWidth: 2.2, tailSteps: 20,
      edgeFade: 0.06,           // share of the flight it fades in and out over
      inset: 0.05,              // start and end this share in from the area's edges
      bend: [0.16, 0.26],       // the arc's control point off the chord, as a share of its length
      minBend: 0.08,            // never flatter than this: always an arc
      margin: 10,               // px: the whole arc, its top above all, stays this far inside
      sparkle: { every: 0.035, life: 1.6, radius: [1, 2.2], fall: [10, 26], spread: 5, alpha: 0.8, colors: ["#B79CFF", "#7CB8FF", "#D9829B", "#6FD3A8"] }
    }
  },
  /* Christmas only: a tree drawn in stars, bottom left, over the same sky.
     No lines or fill: pieces along its outline, ornaments inside, a gold
     star on top. Its own block, so the sky's config stays aurora only. */
  tree: {
    desktop: 70, phone: 45,         // pieces along the outline (never halved on another host)
    heightShare: { desktop: 0.45, phone: 0.3 },   // of the area's visible height
    maxHeight: 380, minHeight: 60,  // px
    margin: 16,                     // px from the area's left and bottom, and from what it must avoid
    shrink: 0.9,                    // a tree that would cover something to avoid shrinks by this, again and again
    /* The outline's right half, in units of the tree's height, y up, from
       the trunk's foot to the tip: trunk, then three tiers. Mirrored. */
    outline: [[0.05, 0], [0.05, 0.1], [0.36, 0.1], [0.14, 0.38], [0.29, 0.38], [0.09, 0.64], [0.21, 0.64], [0, 0.95]],
    width: 0.72,                    // of the height: twice the widest x above
    ornaments: [[-0.2, 0.17], [0.02, 0.19], [0.22, 0.16], [-0.09, 0.29], [0.13, 0.3], [-0.15, 0.45], [0.05, 0.47], [0.17, 0.43],
                [-0.03, 0.57], [-0.08, 0.71], [0.09, 0.73], [0.01, 0.84]],
    pointShare: 0.5,                // outline pieces that are four-point stars; the rest dots
    pointRadius: [2.6, 3.8], dotRadius: [1.6, 2.2], ornamentRadius: [4, 5.5],   // px, desktop; phone x phoneScale
    phoneScale: 1,
    skyDim: 0.15,                   // a sky star over the tree keeps this share of its opacity, so the outline reads clean
    peak: 0.9,                      // opacity at its brightest
    low: 0.5,                       // twinkles down to this share of its peak, never lower
    twinkle: [1.6, 3.4],            // s per twinkle, each piece its own
    lightUp: 2,                     // s from the trunk to the top star when it starts
    fadeIn: 0.35,                   // s each piece takes to light
    textDim: 0.3,                   // Calendar: a piece over a number or word keeps this share of its opacity
    textPad: 2,                     // px around the text that counts as over it
    top: { color: "#C9A24B", desktop: 14, phone: 10, y: 0.985, alpha: 0.95, pulse: 0.08, period: 3.2, glow: 0.28 }
  },
  newyear: {
    burstEvery: [4000, 6000],   // ms
    firstBurst: 900,            // ms after Calendar opens
    window: 30000,              // ms of fireworks, then dust
    top: [0.08, 0.36],          // where a burst blooms, as a share of the height
    particles: [46, 62],
    speed: [70, 145],           // px/s at the start
    drag: 1.6,                  // per s
    gravity: 22,                // px/s²
    life: [1.6, 2.4],           // s
    trail: 0.09,                // s of travel drawn as the line
    width: 1.2,
    alpha: 0.8,
    dust: { phone: 22, desktop: 44, radius: [0.7, 1.6], fall: [3, 9], alpha: [0.2, 0.5], twinkle: [2, 4], fadeIn: 3 }
  },
  birthday: {
    phone: 34, desktop: 66,
    size: [[3.5, 6.5], [1.6, 3]],   // width, height of a piece
    fall: [11, 24],
    sway: [8, 20], swayPeriod: [5, 10],
    spin: [0.4, 1.4],               // turns per s, flat
    flip: [0.3, 0.9],               // flips per s
    alpha: [0.45, 0.8],
    burst: { at: 400, particles: 70, speed: [50, 120], drag: 1.3, gravity: 10, life: [1.8, 2.8], alpha: 0.7, top: 0.22 }
  },
  greeting: {
    size: 19, phoneSize: 16, minSize: 11,  // px; it shrinks before it would crowd the title
    gap: 14,                                // px from the title and from the buttons
    opacity: 0.92,
    top: 16                                 // px from the area's top, where a host puts it "top"
  }
};

const EFFECTS = ["stars", "christmas", "newyear", ...Object.keys(FX.birthdays)];
/* What an effect draws: every birthday draws the one birthday. */
const kind = (fx) => (Object.prototype.hasOwnProperty.call(FX.birthdays, fx) ? "birthday" : fx);

/* The date's effect, or null. Pure: the same date gives the same answer. */
function effectFor(date) {
  const m = date.getMonth() + 1, d = date.getDate();
  if (m === 12) {
    if (d === 24 || d === 25) return "christmas";
    if (d === 31) return "newyear";
    return "stars";                      // 1–23 and 26–30
  }
  if (m === 1) {
    if (d === 1) return "newyear";
    if (d >= 2 && d <= 5) return "stars";
  }
  for (const [fx, b] of Object.entries(FX.birthdays)) if (m === b.month && d === b.day) return fx;
  return null;
}

/* The line beside the title. New Year names the year it greets: in
   January this one, on Dec 31 the next. */
function greetingFor(effect, date) {
  if (effect === "christmas") return "Merry Christmas, A&Y";
  if (effect === "newyear") return "Happy New Year " + (date.getMonth() === 0 ? date.getFullYear() : date.getFullYear() + 1);
  if (kind(effect) === "birthday") return "Happy Birthday, " + FX.birthdays[effect].name;
  return "";
}

/* ?fx= from the address, once, never stored. Anything else is ignored. */
const preview = (() => { try { const v = new URLSearchParams(location.search).get("fx"); return EFFECTS.includes(v) ? v : null; } catch { return null; } })();

const $ = (s) => document.querySelector(s);
const rnd = ([a, b]) => a + Math.random() * (b - a);
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPhone = () => innerWidth <= FX.phoneMaxWidth;

/* Calendar is open: its tab is the page's, no module's area is over it,
   and its area is on screen. */
function onCalendar() {
  const b = document.body, c = $("#canvas");
  if (!b || !c || b.dataset.tab !== "calendar") return false;
  if (/(^|\s)(pipe|thought|targets|gesture)-open(\s|$)/.test(b.className)) return false;
  if (!c.getClientRects().length) return false;
  const cs = getComputedStyle(c);
  return cs.display !== "none" && cs.visibility !== "hidden";
}

/* Is the page dark behind the calendar? From the body's own colour, so a
   chosen background counts too. */
function darkPage() {
  const m = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g);
  if (!m) return false;
  const [r, g, b] = m.map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.45;
}

/* ---- hosts: where the effect can show ----
   Calendar is built in. Another area hands in its own:
     { name, area, layer, open(), scale, fps, greet: "top", avoid() }
   area: the element whose box the effect fills; layer: where its canvas
   goes, as the first child; open(): is that area on screen now; scale:
   the share of Calendar's counts of stars, confetti and dust; fps: a cap
   on frames per second (0: none); avoid(): elements the greeting must
   never cover. Calendar is asked first, so only one ever shows. */
const CALENDAR = { name: "calendar", area: () => $("#canvas"), open: onCalendar, fixed: true, scale: 1, fps: 0, greet: "title" };
const HOSTS = [CALENDAR];
function addHost(h) {
  if (!h || !h.name || HOSTS.some((x) => x.name === h.name)) return;
  const el = h.area;
  HOSTS.push({ name: String(h.name), area: typeof el === "function" ? el : () => el, layer: h.layer || el, open: h.open, fixed: false,
    scale: h.scale > 0 ? h.scale : 1, fps: h.fps > 0 ? h.fps : 0, greet: "top", avoid: typeof h.avoid === "function" ? h.avoid : () => [] });
  sync();
}
function openHost() {
  for (const h of HOSTS) { try { if (h.open()) return h; } catch {} }
  return null;
}
const count = (n) => Math.max(1, Math.round(n * (host ? host.scale : 1)));

/* ---- state ---- */
let host = null;         // where it shows now
let effect = null;       // what is showing now
let cv = null, ctx = null, raf = 0, last = 0;
let t = 0;               // s the effect has run, hidden time not counted
let frames = 0, bursts = 0, nextBurst = 0, burstDone = false;
let W = 0, H = 0, dpr = 1, rectT = 0, rect = null;
let pal = FX.light, dark = false, palT = 0;
let stars = [], sparks = [], dust = [], confetti = [];
let tree = null;         // Christmas's tree: its pieces, in units, and where it stands now
let shot = null, trail = [], nextShot = 0, bag = [], lastDir = "", shots = 0, flown = [];
let midnight = 0;
let greet = null, greetText = "";
let ro = null;

/* ---- the greeting: on Calendar one line beside the title, on another
   host one line at the top centre; absolutely placed, so nothing in the
   layout moves ---- */
function makeGreet() {
  const el = document.createElement("span");
  el.className = "hfx-greet";
  el.setAttribute("aria-hidden", "false");
  Object.assign(el.style, {
    position: "absolute", whiteSpace: "nowrap", pointerEvents: "none", margin: "0", padding: "0",
    font: `italic 500 ${FX.greeting.size}px/1.15 var(--fd,"Cormorant Garamond"),serif`,
    letterSpacing: ".01em", color: "var(--gold,#a07c2a)", opacity: String(FX.greeting.opacity), zIndex: host && !host.fixed ? "auto" : "1"
  });
  return el;
}

function placeGreet() {
  if (!greetText) { if (greet) greet.remove(); return; }
  if (host && !host.fixed) { placeGreetTop(); return; }
  const head = document.querySelector("#canvas .mhead");
  if (!head) { if (greet) greet.remove(); return; }
  if (!greet) greet = makeGreet();
  if (greet.textContent !== greetText) greet.textContent = greetText;
  if (greet.parentNode !== head) head.appendChild(greet);
  if (getComputedStyle(head).position === "static") head.style.position = "relative";
  const h1 = head.querySelector("h1"), nav = head.querySelector(".nav");
  if (!h1) return;
  const hr = head.getBoundingClientRect(), tr = h1.getBoundingClientRect();
  const right = nav ? nav.getBoundingClientRect().left : hr.right;
  const g = FX.greeting, room = right - tr.right - 2 * g.gap;
  /* Beside the title, as large as fits. */
  for (let s = isPhone() ? g.phoneSize : g.size; s >= g.minSize; s--) {
    greet.style.fontSize = s + "px";
    if (greet.offsetWidth <= room) {
      greet.style.left = Math.round(tr.right - hr.left + g.gap) + "px";
      greet.style.top = Math.round(tr.top - hr.top + tr.height * 0.56 - greet.offsetHeight / 2) + "px";
      return;
    }
  }
  /* No room beside it (a phone): just above the title, in the area's top
     padding, small enough to fit there and never over the title. */
  const pad = parseFloat(getComputedStyle($("#canvas")).paddingTop) || 20;
  let s = Math.min(isPhone() ? g.phoneSize : g.size, 14);
  for (; s > 9; s--) { greet.style.fontSize = s + "px"; if (greet.offsetHeight + 3 <= pad && greet.offsetWidth <= hr.width) break; }
  greet.style.left = Math.round(tr.left - hr.left) + "px";
  greet.style.top = Math.round(tr.top - hr.top - greet.offsetHeight - 2) + "px";
}

/* Another host: one line at the top centre of its area, in its layer just
   above the canvas, so the rest of the layer draws over it; as large as
   fits, and hidden rather than over anything it must avoid. */
function placeGreetTop() {
  const layer = host.layer, area = host.area();
  if (!layer || !area) { if (greet) greet.remove(); return; }
  if (!greet) greet = makeGreet();
  if (greet.textContent !== greetText) greet.textContent = greetText;
  const after = cv && cv.parentNode === layer ? cv : null;
  if (greet.parentNode !== layer || greet.previousSibling !== after) after ? after.after(greet) : layer.prepend(greet);
  const g = FX.greeting, w = area.clientWidth, lr = layer.getBoundingClientRect();
  const avoid = host.avoid().filter(Boolean).map((e) => e.getBoundingClientRect());
  greet.style.visibility = "";
  for (let s = isPhone() ? g.phoneSize : g.size; s >= g.minSize; s--) {
    greet.style.fontSize = s + "px";
    const gw = greet.offsetWidth, gh = greet.offsetHeight;
    if (gw > w - 2 * g.gap) continue;
    const left = Math.round((w - gw) / 2), box = { left: lr.left + left, top: lr.top + g.top, right: lr.left + left + gw, bottom: lr.top + g.top + gh };
    if (avoid.some((r) => r.width && box.left < r.right && r.left < box.right && box.top < r.bottom && r.top < box.bottom)) continue;
    greet.style.left = left + "px";
    greet.style.top = g.top + "px";
    return;
  }
  greet.style.visibility = "hidden";
}

/* ---- the canvas ---- */
function makeCanvas() {
  cv = document.createElement("canvas");
  cv.className = "hfx-canvas";
  cv.setAttribute("aria-hidden", "true");
  if (host.fixed) {
    Object.assign(cv.style, { position: "fixed", pointerEvents: "none", zIndex: String(FX.zIndex), left: "0", top: "0", width: "0", height: "0" });
    document.body.appendChild(cv);
  } else {
    /* First in its layer: everything after it draws over it. */
    Object.assign(cv.style, { position: "absolute", pointerEvents: "none", left: "0", top: "0", width: "0", height: "0" });
    host.layer.prepend(cv);
  }
  ctx = cv.getContext("2d");
}

/* Fixed over #canvas, its exact box: resized with the window, the dock
   and a rotation. Things already falling keep their place, wrapped in. */
function fit() {
  const c = host && host.area();
  if (!cv || !c) return;
  const r = c.getBoundingClientRect();
  const nd = Math.min(FX.dprMax, devicePixelRatio || 1);
  if (rect && r.left === rect.left && r.top === rect.top && r.width === rect.width && r.height === rect.height && nd === dpr) return;
  rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  /* The area's own scrollbar stays clear. */
  const w = Math.max(0, c.clientWidth || r.width), h = Math.max(0, c.clientHeight || r.height);
  if (host.fixed) Object.assign(cv.style, { left: r.left + "px", top: r.top + "px", width: w + "px", height: h + "px" });
  else Object.assign(cv.style, { width: w + "px", height: h + "px" });
  const ow = W, oh = H;
  W = w; H = h; dpr = nd;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (ow && oh) for (const p of [...stars, ...confetti, ...dust]) { p.x = (p.x / ow) * W; p.y = (p.y / oh) * H; }
  placeTree();
}

/* ---- the pieces ---- */
function starColor() {
  let u = Math.random();
  for (const [c, w] of FX.stars.colors) { if ((u -= w) < 0) return c; }
  return FX.stars.colors[0][0];
}
/* A star somewhere in the area, part way through its life when the sky is
   first filled, so they never all fade together. */
function newStar(first) {
  const c = FX.stars, point = Math.random() < c.pointShare;
  const r = point ? c.pointRadius[0] + (c.pointRadius[1] - c.pointRadius[0]) * Math.pow(Math.random(), c.sizeSkew) : rnd(c.dotRadius);
  const life = rnd(c.life);
  return { x: Math.random() * W, y: Math.random() * H, r, point, color: starColor(), life,
    age: first ? Math.random() * life : -rnd(c.gap), peak: point && r >= c.largeFrom ? c.largePeak : c.peak };
}
function seedStars() { stars = Array.from({ length: count(isPhone() ? FX.stars.phone : FX.stars.desktop) }, () => newStar(true)); }
function newDust(anywhere) {
  const c = FX.newyear.dust;
  return { x: Math.random() * W, y: anywhere ? Math.random() * H : -4, r: rnd(c.radius), v: rnd(c.fall), a: rnd([4, 10]), per: rnd([6, 12]),
    ph: Math.random() * Math.PI * 2, alpha: rnd(c.alpha), tw: rnd(c.twinkle) };
}
function newConfetti(anywhere) {
  const c = FX.birthday;
  return { x: Math.random() * W, y: anywhere ? Math.random() * H : -8, w: rnd(c.size[0]), h: rnd(c.size[1]), v: rnd(c.fall), a: rnd(c.sway), per: rnd(c.swayPeriod),
    ph: Math.random() * Math.PI * 2, rot: Math.random() * Math.PI * 2, spin: rnd(c.spin) * (Math.random() < 0.5 ? -1 : 1), flip: rnd(c.flip),
    pearl: Math.random() < 0.4, alpha: rnd(c.alpha) };
}
function burst(x, y, o, colors) {
  const n = Math.round(Array.isArray(o.particles) ? rnd(o.particles) : o.particles);
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + Math.random() * 0.2, sp = rnd(o.speed) * (0.75 + Math.random() * 0.25);
    sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, life: rnd(o.life), c: colors[i % colors.length], drag: o.drag, g: o.gravity, alpha: o.alpha });
  }
  bursts++;
}

/* A soft round dot, drawn once per colour, then stamped. */
const sprites = new Map();
function softDot(color) {
  const key = color;
  if (sprites.has(key)) return sprites.get(key);
  const s = document.createElement("canvas"), R = 16;
  s.width = s.height = R * 2;
  const g = s.getContext("2d"), grad = g.createRadialGradient(R, R, 0, R, R, R);
  grad.addColorStop(0, color); grad.addColorStop(0.55, color); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.fill();
  sprites.set(key, s);
  return s;
}

/* ---- Christmas's tree ----
   Made once when the effect starts, in units of its height; placed (and
   placed again after a resize, a rotation or a host's corner moving) in
   the area's px. Its lighting runs on the effect's own clock, so a sync
   or a re-render never replays it. */
function makeTree() {
  const c = FX.tree, ph = isPhone(), k = ph ? c.phoneScale : 1;
  const half = c.outline, pts = [...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  pts.push(pts[0]);   // closed: the trunk's foot, left to right
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a, b, l]); total += l; }
  /* Even steps along the outline, from the tip, half a step off it: the top star sits there. */
  const tip = half.length - 1;
  let off = 0; for (let i = 0; i < tip; i++) off += segs[i][2];
  const n = ph ? c.phone : c.desktop, cols = FX.stars.colors.map(([x]) => x);
  const at = (d) => { d = ((d % total) + total) % total; for (const [a, b, l] of segs) { if (d <= l) { const u = l ? d / l : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; } d -= l; } return pts[0]; };
  const piece = (u, point, r) => ({ u: u[0], v: u[1], point, r: r * k, x: 0, y: 0, color: cols[Math.floor(Math.random() * cols.length)],
    per: rnd(c.twinkle), ph: Math.random() * Math.PI * 2, on: (Math.min(u[1], 0.95) / 0.95) * c.lightUp * 0.85, dim: false });
  const pieces = Array.from({ length: n }, (_, i) => { const point = Math.random() < c.pointShare; return piece(at(off + ((i + 0.5) * total) / n), point, point ? rnd(c.pointRadius) : rnd(c.dotRadius)); });
  /* Neighbours never share a colour, so the five always read mixed. */
  for (let i = 1; i < pieces.length; i++) while (pieces[i].color === pieces[i - 1].color || (i === pieces.length - 1 && pieces[i].color === pieces[0].color)) pieces[i].color = cols[Math.floor(Math.random() * cols.length)];
  const orns = c.ornaments.map((u, i) => { const o = piece(u, true, rnd(c.ornamentRadius)); o.color = cols[i % cols.length]; return o; });
  tree = { pieces, orns, top: { r: ph ? c.top.phone : c.top.desktop, dim: false }, h: 0, left: 0, bottom: 0, key: "" };
  placeTree();
}
/* Bottom left, its height a share of what shows of the area, inside it,
   and clear of what the host asks to avoid (🪄's preview and status line). */
function placeTree() {
  if (!tree || !W || !H || !cv) return;
  const c = FX.tree, ph = isPhone(), m = c.margin, topR = tree.top.r;
  const cr = cv.getBoundingClientRect();
  const avoid = host && !host.fixed ? host.avoid().filter(Boolean).map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height)
    .map((b) => ({ left: b.left - cr.left - m, top: b.top - cr.top - m, right: b.right - cr.left + m, bottom: b.bottom - cr.top + m })) : [];
  let h = Math.min(c.maxHeight, H * c.heightShare[ph ? "phone" : "desktop"], (H - 2 * m - topR) / c.top.y, (W - 2 * m) / c.width);
  const box = (h) => ({ left: m, right: m + h * c.width, bottom: H - m, top: H - m - h * c.top.y - topR });
  while (h > c.minHeight && avoid.some((a) => { const b = box(h); return b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom; })) h *= c.shrink;
  h = Math.max(0, h);
  const key = [W, H, Math.round(h * 10)].join();
  tree.h = h; tree.left = m + (h * c.width) / 2; tree.bottom = H - m; tree.box = box(h);
  for (const p of [...tree.pieces, ...tree.orns]) { p.x = tree.left + p.u * h; p.y = tree.bottom - p.v * h; }
  tree.top.x = tree.left; tree.top.y = tree.bottom - c.top.y * h;
  if (key !== tree.key) { tree.key = key; dimTree(); }
}
/* Calendar: a piece over a day number or a word is drawn fainter, so the
   text over it stays easy to read. */
function dimTree() {
  if (!tree || !cv) return;
  const all = [...tree.pieces, ...tree.orns, tree.top];
  all.forEach((p) => (p.dim = false));
  if (!host || !host.fixed) return;
  const area = host.area(), cr = cv.getBoundingClientRect(), b = tree.box, pad = FX.tree.textPad;
  if (!area || !b) return;
  const rects = [], walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue.trim() || (n.parentElement && n.parentElement.closest(".hfx-greet"))) continue;
    range.selectNodeContents(n);
    for (const q of range.getClientRects()) {
      const x = { left: q.left - cr.left - pad, top: q.top - cr.top - pad, right: q.right - cr.left + pad, bottom: q.bottom - cr.top + pad };
      if (q.width && x.left < b.right && b.left < x.right && x.top < b.bottom && b.top < x.bottom) rects.push(x);
    }
  }
  for (const p of all) p.dim = rects.some((x) => p.x + p.r > x.left && p.x - p.r < x.right && p.y + p.r > x.top && p.y - p.r < x.bottom);
}
/* Is a sky star over the tree's box? */
const inTree = (s) => { const b = tree.box; return s.x + s.r > b.left && s.x - s.r < b.right && s.y + s.r > b.top && s.y - s.r < b.bottom; };
function drawTree() {
  const c = FX.tree, T = c.top, lit = (on) => Math.max(0, Math.min(1, (t - on) / c.fadeIn));
  for (const p of [...tree.pieces, ...tree.orns]) {
    const l = lit(p.on); if (!l) continue;
    const tw = c.low + (1 - c.low) * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / p.per + p.ph));
    ctx.globalAlpha = c.peak * tw * l * (p.dim ? c.textDim : 1);
    ctx.fillStyle = p.color;
    if (p.point) { starPath(p.x, p.y, p.r * (1 + FX.stars.grow * Math.pow(tw, 6))); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  }
  /* The top star, last to light, always lit after, a slow pulse. */
  const l = lit(c.lightUp); if (!l) return;
  const s = tree.top, pulse = 1 + T.pulse * Math.sin((2 * Math.PI * t) / T.period), a = l * (s.dim ? c.textDim : 1);
  ctx.globalAlpha = T.glow * a;
  ctx.drawImage(softDot(T.color), s.x - s.r * 1.8, s.y - s.r * 1.8, s.r * 3.6, s.r * 3.6);
  ctx.globalAlpha = T.alpha * a;
  ctx.fillStyle = T.color;
  starPath(s.x, s.y, s.r * pulse); ctx.fill();
}

/* ---- each frame ---- */
/* A four-point star: four quadratic sides, each pulled in towards the centre. */
function starPath(x, y, r) {
  const k = r * FX.stars.waist;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + k, y - k, x + r, y);
  ctx.quadraticCurveTo(x + k, y + k, x, y + r);
  ctx.quadraticCurveTo(x - k, y + k, x - r, y);
  ctx.quadraticCurveTo(x - k, y - k, x, y - r);
  ctx.closePath();
}

/* ---- shooting stars: one quadratic arc each, eight directions in a
   shuffled round before any repeats ---- */
const DIRS = ["lr", "rl", "tb", "bt", "dr", "dl", "ur", "ul"];
function nextDir() {
  if (!bag.length) {
    bag = DIRS.slice();
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    if (bag[bag.length - 1] === lastDir) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
  }
  return (lastDir = bag.pop());
}
const qb = (a, b, c, u) => (1 - u) * (1 - u) * a + 2 * u * (1 - u) * b + u * u * c;
/* The arc for one direction in a w by h area: start, control, end. Left
   and right rise like a rainbow; up and down bow to either side; the
   diagonals too. Then it is moved, or flattened a little, until all of it,
   its top above all, is inside. */
function planShot(dir, w, h) {
  const o = FX.stars.shooting, i = o.inset, j = (a, b) => rnd([a, b]);
  let a, b, up = false;
  if (dir === "lr" || dir === "rl") { a = [i, j(0.5, 0.8)]; b = [1 - i, j(0.5, 0.8)]; up = true; }
  else if (dir === "tb" || dir === "bt") { a = [j(0.25, 0.75), i]; b = [j(0.25, 0.75), 1 - i]; }
  else if (dir === "dr" || dir === "ul") { a = [i + j(0, 0.15), i + j(0, 0.15)]; b = [1 - i - j(0, 0.15), 1 - i - j(0, 0.15)]; }
  else { a = [1 - i - j(0, 0.15), i + j(0, 0.15)]; b = [i + j(0, 0.15), 1 - i - j(0, 0.15)]; }
  if (dir === "rl" || dir === "bt" || dir === "ul" || dir === "ur") [a, b] = [b, a];
  let p0 = [a[0] * w, a[1] * h], p2 = [b[0] * w, b[1] * h];
  const dx = p2[0] - p0[0], dy = p2[1] - p0[1], len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (up ? ny > 0 : Math.random() < 0.5) { nx = -nx; ny = -ny; }
  let bend = rnd(o.bend), p1, box;
  const m = o.margin;
  for (let k = 0; k < 8; k++) {
    p1 = [(p0[0] + p2[0]) / 2 + nx * bend * len, (p0[1] + p2[1]) / 2 + ny * bend * len];
    box = arcBox(p0, p1, p2);
    if (box.right - box.left <= w - 2 * m && box.bottom - box.top <= h - 2 * m) break;
    bend = Math.max(o.minBend, bend * 0.8);
  }
  const sx = box.left < m ? m - box.left : box.right > w - m ? w - m - box.right : 0;
  const sy = box.top < m ? m - box.top : box.bottom > h - m ? h - m - box.bottom : 0;
  for (const p of [p0, p1, p2]) { p[0] += sx; p[1] += sy; }
  return { dir, p0, p1, p2, bend, box: arcBox(p0, p1, p2) };
}
function arcBox(p0, p1, p2) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (let k = 0; k <= 48; k++) {
    const u = k / 48, x = qb(p0[0], p1[0], p2[0], u), y = qb(p0[1], p1[1], p2[1], u);
    if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
  }
  return { left, right, top, bottom };
}

function drawStars(dt) {
  const c = FX.stars, o = c.shooting;
  /* The sky: each star its own clock. */
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    s.age += dt;
    s.y += c.drift * dt;
    if (s.age >= s.life) { stars[i] = newStar(false); continue; }
    if (s.y > H + s.r) s.y -= H + 2 * s.r;
    if (s.age <= 0) continue;
    const k = Math.sin(Math.PI * (s.age / s.life));
    ctx.globalAlpha = s.peak * Math.pow(k, 1.4) * (tree && tree.box && inTree(s) ? FX.tree.skyDim : 1);
    ctx.fillStyle = s.color;
    if (s.point) { starPath(s.x, s.y, s.r * (1 + c.grow * Math.pow(k, 6))); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
  }
  /* A shooting star, now and then. */
  if (!shot && t * 1000 >= nextShot) {
    shot = planShot(nextDir(), W, H); shot.age = 0; shot.emit = 0; shot.color = o.colors[shots % o.colors.length];
    shots++; flown.push({ dir: shot.dir, p0: shot.p0, p1: shot.p1, p2: shot.p2, bend: shot.bend, box: shot.box, w: W, h: H, color: shot.color });
    if (flown.length > 16) flown.shift();
    nextShot += rnd(o.every);
  }
  if (shot) {
    shot.age += dt;
    const u = Math.min(1, shot.age / o.fly), at = (v) => [qb(shot.p0[0], shot.p1[0], shot.p2[0], v), qb(shot.p0[1], shot.p1[1], shot.p2[1], v)];
    const fade = Math.min(1, u / o.edgeFade, (1 - u) / o.edgeFade);
    /* The tail follows the curve back, thinning and fading. */
    const from = Math.max(0, u - o.tail), n = o.tailSteps;
    ctx.lineCap = "round"; ctx.strokeStyle = shot.color;
    for (let k = 0; k < n; k++) {
      const v0 = from + ((u - from) * k) / n, v1 = from + ((u - from) * (k + 1)) / n, q = (k + 1) / n;
      const A = at(v0), B = at(v1);
      ctx.globalAlpha = o.alpha * fade * q * q;
      ctx.lineWidth = o.tailWidth * (0.25 + 0.75 * q);
      ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    }
    const h = at(u);
    ctx.globalAlpha = o.alpha * fade * 0.35;
    ctx.drawImage(softDot(shot.color), h[0] - o.radius * 1.6, h[1] - o.radius * 1.6, o.radius * 3.2, o.radius * 3.2);
    ctx.globalAlpha = o.alpha * fade;
    ctx.fillStyle = shot.color;
    starPath(h[0], h[1], o.radius); ctx.fill();
    /* Sparkles left behind, falling, in a mix of the four. */
    const sp = o.sparkle;
    shot.emit += dt;
    while (shot.emit >= sp.every && u < 1) {
      shot.emit -= sp.every;
      trail.push({ x: h[0] + (Math.random() - 0.5) * 2 * sp.spread, y: h[1] + (Math.random() - 0.5) * 2 * sp.spread, v: rnd(sp.fall), r: rnd(sp.radius), age: 0, c: sp.colors[Math.floor(Math.random() * sp.colors.length)] });
    }
    if (u >= 1) shot = null;
  }
  const keep = [], sp = o.sparkle;
  for (const p of trail) {
    p.age += dt;
    if (p.age >= sp.life) continue;
    p.y += p.v * dt;
    ctx.globalAlpha = sp.alpha * (1 - p.age / sp.life);
    ctx.fillStyle = p.c;
    starPath(p.x, p.y, p.r); ctx.fill();
    keep.push(p);
  }
  trail = keep;
}

function drawSparks(dt) {
  const keep = [];
  ctx.lineCap = "round";
  for (const p of sparks) {
    p.age += dt;
    if (p.age >= p.life) continue;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k + p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const fade = Math.pow(1 - p.age / p.life, 1.5);
    ctx.globalAlpha = p.alpha * fade;
    ctx.strokeStyle = p.c;
    ctx.lineWidth = FX.newyear.width;
    ctx.beginPath();
    ctx.moveTo(p.x - p.vx * FX.newyear.trail, p.y - p.vy * FX.newyear.trail);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    keep.push(p);
  }
  sparks = keep;
}

function drawNewYear(dt) {
  const o = FX.newyear, ms = t * 1000;
  if (ms < o.window && ms >= nextBurst) {
    burst(W * rnd([0.15, 0.85]), H * rnd(o.top), o, [pal.gold, pal.silver, pal.champagne, pal.gold]);
    nextBurst += rnd(o.burstEvery);
  }
  drawSparks(dt);
  /* After the fireworks, light gold dust, faded in. */
  if (ms >= o.window) {
    const d = o.dust;
    if (!dust.length) dust = Array.from({ length: count(isPhone() ? d.phone : d.desktop) }, () => newDust(true));
    const fin = Math.min(1, (ms - o.window) / 1000 / d.fadeIn);
    for (let i = 0; i < dust.length; i++) {
      const p = dust[i];
      p.y += p.v * dt;
      if (p.y > H + 4) { dust[i] = newDust(false); continue; }
      const sx = p.x + Math.sin((t / p.per) * Math.PI * 2 + p.ph) * p.a;
      const tw = 0.55 + 0.45 * Math.sin((t / p.tw) * Math.PI * 2 + p.ph);
      ctx.globalAlpha = p.alpha * tw * fin;
      ctx.drawImage(softDot(pal.dust), sx - p.r * 1.5, p.y - p.r * 1.5, p.r * 3, p.r * 3);
    }
  }
}

function drawBirthday(dt) {
  const o = FX.birthday;
  if (!burstDone && t * 1000 >= o.burst.at) {
    burstDone = true;
    burst(W * 0.5, H * o.burst.top, o.burst, [pal.gold, pal.champagne, pal.gold, pal.pearl]);
  }
  drawSparks(dt);
  for (let i = 0; i < confetti.length; i++) {
    const p = confetti[i];
    p.y += p.v * dt;
    p.rot += p.spin * Math.PI * 2 * dt;
    if (p.y > H + 10) { confetti[i] = newConfetti(false); continue; }
    const sx = p.x + Math.sin((t / p.per) * Math.PI * 2 + p.ph) * p.a;
    const fl = Math.cos(t * p.flip * Math.PI * 2 + p.ph);
    ctx.save();
    ctx.translate(sx, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.max(0.15, Math.abs(fl)));
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.pearl ? pal.pearl : (fl > 0 ? pal.champagne : pal.gold);
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    /* Pearl on a light page: a champagne edge so it shows. */
    if (p.pearl && !dark) { ctx.strokeStyle = pal.champagne; ctx.lineWidth = 0.8; ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h); }
    ctx.restore();
  }
}

function frame(now) {
  raf = 0;
  if (!cv || !effect || document.hidden) return;
  /* A host's cap: a frame too soon is skipped, the next one asked for. */
  if (host && host.fps && last && now - last < 1000 / host.fps - 2) { raf = requestAnimationFrame(frame); return; }
  const dt = last ? Math.min(FX.maxStep, Math.max(0, (now - last) / 1000)) : 0;
  last = now;
  t += dt; frames++;
  rectT += dt; palT += dt;
  if (rectT >= FX.rectEvery) { rectT = 0; fit(); }
  if (palT >= 1) { palT = 0; setPalette(); if (tree) { tree.key = ""; placeTree(); } }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  if (effect === "stars" || effect === "christmas") drawStars(dt);
  if (effect === "christmas" && tree) drawTree();
  else if (effect === "newyear") drawNewYear(dt);
  else if (kind(effect) === "birthday") drawBirthday(dt);
  raf = requestAnimationFrame(frame);
}

function setPalette() {
  dark = darkPage();
  pal = dark ? FX.dark : FX.light;
}

/* ---- start, stop, pause ---- */
function today() { return new Date(); }
function wanted() { return preview || effectFor(today()); }

function start(fx) {
  stop();
  effect = fx;
  greetText = greetingFor(fx, today());
  placeGreet();
  armMidnight();
  if (reduced()) return;           // the greeting only
  makeCanvas();
  setPalette();
  rect = null; W = H = 0; fit();
  t = 0; frames = 0; bursts = 0; last = 0; rectT = palT = 0;
  sparks = []; dust = []; confetti = []; stars = []; trail = []; shot = null; shots = 0; flown = []; bag = []; lastDir = "";
  nextBurst = FX.newyear.firstBurst; burstDone = false; nextShot = FX.stars.shooting.first;
  if (fx === "stars" || fx === "christmas") seedStars();
  if (fx === "christmas") makeTree();
  if (kind(fx) === "birthday") confetti = Array.from({ length: count(isPhone() ? FX.birthday.phone : FX.birthday.desktop) }, () => newConfetti(true));
  if (!ro && window.ResizeObserver) { ro = new ResizeObserver(() => { fit(); placeGreet(); }); ro.observe(host.area()); }
  resume();
}

function resume() {
  if (!cv || raf || document.hidden) return;
  last = 0;
  raf = requestAnimationFrame(frame);
}

function pause() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }

/* Fully off: the loop, the canvas and the greeting. */
function stop() {
  pause();
  if (cv) cv.remove();
  cv = ctx = null;
  if (greet) greet.remove();
  greet = null;   // made again for the next host, in its own layer
  greetText = "";
  effect = null;
  sparks = []; dust = []; confetti = []; stars = []; trail = []; shot = null; tree = null;
  if (ro) { ro.disconnect(); ro = null; }
  clearTimeout(midnight); midnight = 0;
}

/* At local midnight, while the host stays open, the date is read again. */
function armMidnight() {
  clearTimeout(midnight);
  const n = today(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1);
  midnight = setTimeout(() => { midnight = 0; recheck(); }, Math.max(1000, next - n));
}

/* What should show now, against what does. An effect already showing is
   left alone: a sync or a re-render never restarts it. */
function sync() {
  const h = openHost();
  if (!h) { if (host || effect || cv || greet) stop(); host = null; return; }
  if (h !== host) { stop(); host = h; recheck(); return; }   // a host just opened: read the date
  placeGreet();
}
function recheck() {
  const h = openHost();
  if (!h) { stop(); host = null; return; }
  if (h !== host) { stop(); host = h; }
  const fx = wanted();
  if (!fx) { stop(); return; }
  if (fx !== effect) { start(fx); return; }
  /* Same effect, maybe a new date (Dec 31 to Jan 1): the greeting follows. */
  const g = greetingFor(fx, today());
  if (g !== greetText) { greetText = g; placeGreet(); }
  armMidnight();
  /* Reduced motion turned on or off since: start again the other way. */
  if (reduced() === !!cv) start(fx); else resume();
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { pause(); return; }
  if (openHost()) recheck(); else sync();
});
addEventListener("pagehide", pause);
addEventListener("resize", () => { if (effect) { fit(); placeGreet(); } });
addEventListener("orientationchange", () => setTimeout(() => { if (effect) { fit(); placeGreet(); } }, 250));
try { matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", () => { if (effect) start(effect); }); } catch {}
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => placeGreet()).catch(() => {});

/* The page's tab, Sweet Spot, Train of Thought, Targets and 🪄 change the
   body; the calendar's re-render replaces the title. */
const watch = () => {
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class", "data-tab"] });
  const c = $("#canvas");
  if (c) new MutationObserver(() => { if (greetText) placeGreet(); }).observe(c, { childList: true });
  sync();
};
if (document.body) watch(); else document.addEventListener("DOMContentLoaded", watch);

/* What the page calls after each render, what a host hands itself in
   with, and what a test reads. */
window.paHoliday = {
  sync: () => { try { sync(); } catch {} },
  host: (h) => { try { addHost(h); } catch {} },
  effectFor, greetingFor,
  state: () => ({ host: host ? host.name : null, fps: host ? host.fps : 0, effect, running: !!raf, canvas: !!cv && cv.isConnected, greeting: greet && greet.isConnected ? greet.textContent : "",
    t, frames, bursts, preview, confetti: confetti.length, dust: dust.length, dark,
    stars: stars.length, points: stars.filter((s) => s.point).length, large: stars.filter((s) => s.point && s.r >= FX.stars.largeFrom).length,
    shots, shooting: !!shot, shotColor: shot ? shot.color : "", sparkles: trail.length, sparkleColors: [...new Set(trail.map((p) => p.c))],
    starColors: [...new Set(stars.map((s) => s.color))], flown: flown.slice(), w: W, h: H, tree: treeState() }),
  /* Which look an effect draws: stars and christmas share one. */
  look: (fx) => (fx === "stars" || fx === "christmas" ? FX.stars : fx === "newyear" ? FX.newyear : kind(fx) === "birthday" ? FX.birthday : null),
  planShot: (dir, w, h) => planShot(dir, w, h),
  /* The light and dark palettes New Year and the birthday draw from. */
  palettes: () => ({ light: FX.light, dark: FX.dark })
};
/* The tree, for a test: its pieces and their box in page px, and how lit it is. */
function treeState() {
  if (!tree || !cv) return null;
  const cr = cv.getBoundingClientRect(), all = [...tree.pieces, ...tree.orns], c = FX.tree;
  const xs = [...all.map((p) => [p.x - p.r, p.x + p.r]).flat(), tree.top.x - tree.top.r, tree.top.x + tree.top.r];
  const ys = [...all.map((p) => [p.y - p.r, p.y + p.r]).flat(), tree.top.y - tree.top.r, tree.top.y + tree.top.r];
  return { pieces: tree.pieces.length, ornaments: tree.orns.length, h: tree.h,
    box: { left: cr.left + Math.min(...xs), right: cr.left + Math.max(...xs), top: cr.top + Math.min(...ys), bottom: cr.top + Math.max(...ys) },
    area: { left: cr.left, top: cr.top, right: cr.left + W, bottom: cr.top + H },
    colors: [...new Set(all.map((p) => p.color))], top: { color: c.top.color, r: tree.top.r, x: cr.left + tree.top.x, y: cr.top + tree.top.y },
    lit: all.filter((p) => t >= p.on + c.fadeIn).length / all.length, topLit: t >= c.lightUp + c.fadeIn,
    dimmed: [...all, tree.top].filter((p) => p.dim).length,
    at: all.map((p) => [cr.left + p.x, cr.top + p.y, p.r, p.dim]) };
}
/* Hosts handed in before this file ran. */
try { for (const h of window.paHolidayHosts || []) addHost(h); } catch {}

} catch (e) {
  /* The effect is decoration: whatever goes wrong here, the page runs on. */
  try { console.warn("holiday effect off:", e); } catch {}
}
})();
