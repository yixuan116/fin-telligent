/**
 * 📅 Calendar's seasonal effect: a soft layer that changes with the date,
 * shown on Calendar and on any area that asks for it (🪄 does, through
 * paHoliday.host(), see HOSTS below); one at a time, on whichever is open.
 *
 * Nothing of it lives in the page's own script or state, and it stores
 * nothing. The page calls paHoliday.sync(month) at the end of every render,
 * with the month Calendar has on screen; besides that it watches the body
 * (the tab, and the modules' *-open classes) and the page's visibility
 * itself. It never touches the data.
 *
 * Each month keeps its own look, for good: MONTH_LOOKS below, by year and
 * month. The month on screen decides, whatever today is: Month view the
 * month shown, Week and Day views the month of the open day, Year view and
 * 🪄 today's month. Paging to a month with another look fades from one to
 * the other; paging within the same look does not restart it.
 *
 *   a month in MONTH_LOOKS          its look (stars: twinkling stars, shooting stars on rainbow arcs)
 *   any month not in the table      nothing: no canvas, no greeting
 *
 * Special days win over the month's look (or its having none), only on
 * the real day and only while the month on screen is the one holding today:
 *
 *   Dec 24–25        christmas     (the stars' sky, with its greeting and a ribbon tree)
 *   Dec 31 – Jan 1   newyear       (thin fireworks, then gold dust)
 *   Jan 16           birthday      (champagne and pearl confetti, Yixuan)
 *   Mar 28           birthday-alex (the same birthday, Alex)
 *
 * Calendar's header also holds one small gold star where the tree's top
 * star goes: a button (Play Christmas) that plays Christmas on this page,
 * and folds it again; whenever December 2026 is on screen, and in other
 * Decembers on Dec 1–25 while that December is on screen. Never stored: a
 * reload is the normal day.
 *
 * A new look is its own file, holiday/looks/<name>.js, plus one line in
 * MONTH_LOOKS; sw.js reads the table and keeps every look in it offline.
 * A look that has shipped is never edited, renamed or removed: a
 * variation is a new file under a new name. The file hands itself in:
 *
 *   paHolidayLook("name", { start(env), draw(env, dt), greeting: "" })
 *
 * env: { ctx, w, h, t, dt, dark, pal, phone, count(n), rnd([a, b]) }, the
 * canvas's 2d context already cleared and scaled to CSS px. Both functions
 * are optional but draw; greeting, if any, shows beside the title.
 *
 * ?fx=stars|christmas|newyear|birthday|birthday-alex shows that effect on any day, on
 * Calendar and the other hosts only; it is read from the address, never
 * stored.
 *
 * New Year 2027 also has a countdown in fireworks, in files of its own
 * (countdown-2027/), loaded only when wanted; see "the countdown" below for
 * all this file does for it.
 *
 * One transparent canvas, pointer-events none and aria-hidden. On Calendar
 * it is fixed over #canvas only: never the tab bar or the chat dock, and
 * the phone's day sheet and every menu sit above it. On another host it is
 * the first child of the layer the host names, so everything else in that
 * layer draws over it. Movement is by elapsed time. With
 * prefers-reduced-motion only the greeting shows (and Christmas's tree, still).
 *
 * Christmas's ribbon tree: on Calendar its own small canvas in the header
 * (.hfx-tree), in the free space between the title and the arrows, so it
 * scrolls with the header; on 🪄 drawn into the effect's canvas beside the
 * greeting, so it dims with the rest (with reduced motion, where there is no
 * effect canvas, a small canvas inside the greeting instead).
 */
(() => {
"use strict";
try {

/* ---- the month table: each month's look, kept for good ----
   "YYYY-MM": the look's name. Only a month with a line shows a look; any
   other month shows none. December 2027 gets a line of its own, so
   December 2026 keeps this one. "stars" is drawn in this file; any other
   name is holiday/looks/<name>.js. sw.js reads these lines to keep every
   look offline, so keep one entry a line, in this form. */
const MONTH_LOOKS = {
  "2026-12": "stars",
  "2027-01": "stars"
};
/* Looks drawn here rather than from a file of their own. */
const BUILT_IN = ["stars"];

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
  /* Christmas only: one green ribbon winding up into a tree, drawn by
     ribbonTree() below exactly as designed, 160 by 196 units. Solid. */
  ribbon: {
    calendar: { desktop: 150, phone: 78, min: 36 },  // px tall in the header's free space, smaller when that is all there is
    gesture: { desktop: 110, phone: 70, min: 36, gap: 12, top: 6 },  // px tall beside 🪄's greeting; px from it, px from the top
    above: 40,              // px above the title's top it may reach, never above the area's content
    pad: 6,                 // px kept clear around every word, button and day cell
    step: 3,                // px between the places tried
    shrink: 0.94,           // tried again this much smaller while nothing fits
    draw: 2,                // s for the ribbon to wind up from the bottom
    starsAfter: 0.15,       // s after the ribbon before the first small star
    starStep: 0.07,         // s from one small star to the next
    starFade: 0.3,          // s each small star takes to appear
    goldAfter: 0.25,        // s after the last small star, the gold star
    goldFade: 0.4,
    twinkle: [2.4, 4.2],    // s per twinkle, each small star its own
    low: 0.55,              // a small star never below this share of full opacity
    pulse: 0.05, pulsePeriod: 4,  // the gold star's size, give or take this share, over this many s
    fold: 1,                // s for the ribbon to unwind downwards when the top star is tapped
    /* The small gold star in the header, Dec 1–25 (and all of `always`, on
       any date, while that month is on screen): it grows into the top star. */
    star: { from: 1, to: 25, always: "2026-12", width: 14, tap: 40, glow: 3.2, grow: 0.4,   // December days; px wide; px tap area; s per glow; s to grow
      /* Its label, still, beside it until the tree starts; px gap from the
         star, px font (desktop, phone), px padding of its tap area, and the
         px radius around the star kept clear of twinkles while it shows. */
      tip: { text: "Tap the star ✨", gap: 6, size: 13, phone: 12, min: 10, pad: 2, clear: 80 } }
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
  fade: 0.35,             // s for one month's look to fade out, and the next to fade in, when the month on screen changes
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

const pad2 = (n) => String(n).padStart(2, "0");
const monthKey = (d) => d.getFullYear() + "-" + pad2(d.getMonth() + 1);
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
/* A month's own look, or null: only a month with a line has one. */
function lookFor(mk) {
  if (!MONTH_RE.test(mk || "")) return null;
  return Object.prototype.hasOwnProperty.call(MONTH_LOOKS, mk) ? MONTH_LOOKS[mk] : null;
}
/* The special day a date is, or null. */
function specialFor(date) {
  const m = date.getMonth() + 1, d = date.getDate();
  if (m === 12 && (d === 24 || d === 25)) return "christmas";
  if ((m === 12 && d === 31) || (m === 1 && d === 1)) return "newyear";
  for (const [fx, b] of Object.entries(FX.birthdays)) if (m === b.month && d === b.day) return fx;
  return null;
}
/* What shows on this date with this month on screen (today's month when
   none is given): the day's special effect while its own month is on
   screen, else the month's look, or null. Pure. */
function effectFor(date, mk) {
  const here = monthKey(date);
  if (!mk || mk === here) { const s = specialFor(date); if (s) return s; }
  return lookFor(mk || here);
}

/* The line beside the title. New Year names the year it greets: in
   January this one, on Dec 31 the next. */
function greetingFor(effect, date) {
  if (effect === "christmas") return "Merry Christmas, A&Y";
  if (effect === "newyear") return "Happy New Year " + (date.getMonth() === 0 ? date.getFullYear() : date.getFullYear() + 1);
  if (kind(effect) === "birthday") return "Happy Birthday, " + FX.birthdays[effect].name;
  if (LOOKS[effect] && typeof LOOKS[effect].greeting === "string") return LOOKS[effect].greeting;
  return "";
}

/* ---- looks from their own files: holiday/looks/<name>.js ----
   Loaded the first time their month is on screen. Until it has come the
   look showing stays; a file that fails to load shows stars instead. */
const LOOKS = Object.create(null);     // name → the look its file handed in
const loading = Object.create(null);   // name → "loading" | "failed"
const LOOK_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
window.paHolidayLook = (name, look) => {
  try {
    if (!LOOK_NAME.test(name) || BUILT_IN.includes(name) || EFFECTS.includes(name) || !look || typeof look.draw !== "function") return;
    if (!LOOKS[name]) LOOKS[name] = look;   // the first one handed in stays
  } catch {}
};
/* The name to show for a look: itself once ready, stars if its file
   failed, undefined while it loads. */
function ready(fx) {
  if (!fx || EFFECTS.includes(fx) || LOOKS[fx]) return fx;
  if (!LOOK_NAME.test(fx) || loading[fx] === "failed") return "stars";
  if (!loading[fx]) {
    loading[fx] = "loading";
    const s = document.createElement("script");
    s.src = "holiday/looks/" + fx + ".js";
    s.onload = () => { if (!LOOKS[fx]) loading[fx] = "failed"; else delete loading[fx]; recheck(true); };
    s.onerror = () => { loading[fx] = "failed"; s.remove(); recheck(true); };
    document.head.appendChild(s);
  }
  return undefined;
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
let shot = null, trail = [], nextShot = 0, bag = [], lastDir = "", shots = 0, flown = [];
let midnight = 0;
/* Christmas's tree: its own canvas (Calendar, or 🪄 with reduced motion),
   its box in page px, its scale, where it is drawn, the small stars' clocks. */
let tcv = null, tctx = null, tbox = null, tk = 0, tdpr = 1, tWhere = "", twk = [];
/* The small gold star (a button), the star's own scale, whether the tap has
   Christmas on ("on") or folded ("off") on this page, and when a fold began. */
let star = null, sk = 0, forced = null, foldAt = null, starFull = false;
let greet = null, greetText = "";
let ro = null;
let held = false;        // the countdown is playing: paused and hidden until it ends
/* The month Calendar has on screen, as the page last said ("YYYY-MM"),
   or null (Year view): today's. The month the effect showing was chosen
   for, and a fade from one month's look to the next under way. */
let screenMonth = null, chosenFor = null, fadeT = 0;
const shownMonth = () => (host === CALENDAR && screenMonth) || monthKey(today());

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

function placeGreet() { placeGreetOnly(); placeTree(); placeStar(); }
function placeGreetOnly() {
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

/* ---- Christmas's ribbon tree ----
   ribbonTree() as designed, in three parts: the ribbon (as far up as it
   has wound), the small stars and the gold star. Finished, the three draw
   the very same picture. Its clock is the effect's own, so a sync or a
   re-render never winds it up again. */
const RT = { w: 160, h: 196, N: 900, stars: [.20, .29, .36, .45, .53, .61, .68, .77, .85, .92, .99],
  colors: ["#D9829B", "#7CB8FF", "#B79CFF", "#FF9F94", "#E0B030"], gold: "#E0B030" };
let ribbonP = null, ribbonCache = null;
function ribbonPts() {
  if (ribbonP) return ribbonP;
  const N = RT.N, P = [];
  for (let i = 0; i <= N; i++) { const t = i / N, w = 62 * Math.pow(t, .95), a = t * Math.PI * 2 * 6.2 + Math.PI * .1; P.push([80 + w * Math.sin(a), 32 + 142 * t + w * .17 * Math.cos(a), Math.cos(a)]); }
  return (ribbonP = P);
}
/* The ribbon's lowest `upto` segments (it starts at the tip, so these are
   the last ones): its back first, then its front. */
function ribbonPart(g, k, upto) {
  const N = RT.N, P = ribbonPts();
  g.save(); g.scale(k, k); g.lineCap = "round";
  for (const front of [false, true]) for (let i = Math.max(0, N - upto); i < N; i++) { const p = P[i], q = P[i + 1]; if ((p[2] > 0) !== front) continue;
    g.strokeStyle = front ? "#3E9C78" : "#BFE3D3"; g.lineWidth = front ? 1.6 + 4.2 * p[2] * Math.min(1, .35 + i / N) : 1.6;
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
  g.restore();
}
/* The whole ribbon, drawn once at this size and then stamped. */
function ribbonFull(g, k, d) {
  const key = k + "|" + d;
  if (!ribbonCache || ribbonCache.key !== key) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(RT.w * k * d); c.height = Math.ceil(RT.h * k * d);
    const gc = c.getContext("2d"); gc.setTransform(d, 0, 0, d, 0, 0); ribbonPart(gc, k, RT.N);
    ribbonCache = { key, c };
  }
  g.drawImage(ribbonCache.c, 0, 0, ribbonCache.c.width / d, ribbonCache.c.height / d);
}
function ribbonStar(g, k, j, alpha) {
  const p = ribbonPts()[Math.round(RT.stars[j] * RT.N)], x = p[0], y = p[1], r = 6.5;
  g.save(); g.scale(k, k); g.globalAlpha *= alpha; g.fillStyle = RT.colors[j % 5]; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, s = i % 2 ? r * .36 : r; g.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)); }
  g.fill(); g.restore();
}
function ribbonGold(g, k, alpha, size) {
  g.save(); g.scale(k, k); g.globalAlpha *= alpha;
  g.translate(80, 18); g.scale(size, size); g.translate(-80, -18);
  g.lineCap = "round"; g.fillStyle = g.strokeStyle = RT.gold; g.lineWidth = 2; g.lineJoin = "round"; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, s = i % 2 ? 5.9 : 13; g.lineTo(80 + s * Math.cos(a), 18 + s * Math.sin(a)); }
  g.closePath(); g.fill(); g.stroke(); g.restore();
}
/* When each part shows, in s of the effect's clock. */
const treeTimes = () => { const c = FX.ribbon, s0 = c.draw + c.starsAfter, g0 = s0 + (RT.stars.length - 1) * c.starStep + c.starFade + c.goldAfter; return { s0, g0, done: g0 + c.goldFade }; };
/* The tree at its top left (0,0) in g's px, k px a unit; still: finished, nothing moving. */
function drawRibbonTree(g, k, d, time, still, noGold) {
  const c = FX.ribbon, T = treeTimes(), clamp = (v) => Math.max(0, Math.min(1, v));
  g.globalAlpha = 1;
  /* Folding: the ribbon unwinds downwards, its stars gone. */
  if (foldAt !== null && !still) { ribbonPart(g, k, Math.floor((1 - clamp((time - foldAt) / c.fold)) * Math.min(1, foldAt / c.draw) * RT.N)); return; }
  const prog = still ? 1 : clamp(time / c.draw);
  if (prog < 1) { ribbonPart(g, k, Math.floor(prog * RT.N)); return; }
  ribbonFull(g, k, d);
  for (let j = 0; j < RT.stars.length; j++) {
    const a = still ? 1 : clamp((time - T.s0 - j * c.starStep) / c.starFade); if (!a) continue;
    const w = twk[j] || [3, 0], tw = still ? 1 : c.low + (1 - c.low) * (0.5 + 0.5 * Math.cos((2 * Math.PI * (time - T.s0)) / w[0] + w[1]));
    ribbonStar(g, k, j, a * tw);
  }
  const a = still ? 1 : clamp((time - T.g0) / c.goldFade); if (!a || noGold) return;
  ribbonGold(g, k, a, still ? 1 : 1 + c.pulse * Math.sin((2 * Math.PI * (time - T.g0)) / c.pulsePeriod));
}

/* Its own canvas: Calendar's header, or 🪄's greeting with reduced motion. */
function treeCanvas() {
  if (!tcv) {
    tcv = document.createElement("canvas");
    tcv.className = "hfx-tree";
    tcv.setAttribute("aria-hidden", "true");
    Object.assign(tcv.style, { position: "absolute", pointerEvents: "none", zIndex: "1", margin: "0", padding: "0", display: "block" });
    tctx = tcv.getContext("2d");
  }
  return tcv;
}
function sizeTree(h) {
  const k = h / RT.h, d = Math.min(FX.dprMax, devicePixelRatio || 1);
  tk = k; tdpr = d;
  if (!tcv) return;
  const W2 = Math.round(RT.w * k * d), H2 = Math.round(RT.h * k * d);
  if (tcv.width !== W2 || tcv.height !== H2) { tcv.width = W2; tcv.height = H2; }
  tcv.style.width = RT.w * k + "px"; tcv.style.height = RT.h * k + "px";
}
function dropTree() { if (tcv) tcv.remove(); tcv = tctx = null; tbox = null; tWhere = ""; }
function drawTreeCanvas() {
  if (!tcv || !tcv.isConnected) return;
  tctx.setTransform(tdpr, 0, 0, tdpr, 0, 0);
  tctx.clearRect(0, 0, tcv.width, tcv.height);
  drawRibbonTree(tctx, tk, tdpr, t, reduced(), !!star);
}
const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/* Every word, control, day cell and the ticker in Calendar's area, page
   px; the star and its label left out. */
function clearOf(area) {
  const obs = [], range = document.createRange(), walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue.trim() || n.parentElement.closest(".hfx-star")) continue;
    range.selectNodeContents(n);
    for (const q of range.getClientRects()) if (q.width && q.height) obs.push(q);
  }
  area.querySelectorAll("button,a,input,select,textarea,svg,img,[role=button],[data-day],[data-vw]").forEach((e) => { if (e.closest(".hfx-star")) return; const q = e.getBoundingClientRect(); if (q.width && q.height) obs.push(q); });
  const tick = $(".ticker"); if (tick) { const q = tick.getBoundingClientRect(); if (q.width && q.height) obs.push(q); }
  return obs;
}

/* Where it goes in Calendar's header: the largest free box up to its size,
   between the title (and the greeting beside it) and the arrows, nearest
   the middle of that gap; never over a word, a button, the ticker, the
   weekday names or a day cell. Page px, or null. */
function headerSpot(head) {
  const c = FX.ribbon, area = $("#canvas"), h1 = head.querySelector("h1"), nav = head.querySelector(".nav");
  if (!area || !h1) return null;
  const R = (e) => e && e.getBoundingClientRect(), ar = R(area), hr = R(head), tr = R(h1), nr = nav ? R(nav) : null;
  /* Everything that must stay clear: words, controls, day cells, the ticker. */
  const obs = [], range = document.createRange(), walk = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  obs.push(...clearOf(area));
  /* Below the header's controls: the first thing there is the floor. */
  const vw = area.querySelector("[data-vw]"), sw = vw && vw.parentElement;
  const ctrl = Math.max(tr.bottom, nr ? nr.bottom : 0, sw ? R(sw).bottom : 0);
  const left = hr.left, right = nr ? nr.right : hr.right;
  const below = obs.filter((q) => q.top >= ctrl - 1 && q.right > left && q.left < right).map((q) => q.top);
  const floor = (below.length ? Math.min(...below) : ctrl + 20) - c.pad;
  const top = Math.max(tr.top - c.above, ar.top + area.clientTop - area.scrollTop + 4);
  const gr = greet && greet.isConnected ? R(greet) : null;
  const L = Math.max(tr.right, gr && gr.bottom > tr.top + 2 ? gr.right : 0), Rt = nr ? nr.left : hr.right;
  const px = (L + Rt) / 2, py = (top + floor) / 2;
  const near = obs.filter((q) => q.bottom > top && q.top < floor && q.right > left && q.left < right)
    .map((q) => ({ left: q.left - c.pad, top: q.top - c.pad, right: q.right + c.pad, bottom: q.bottom + c.pad }));
  for (let h = Math.min(isPhone() ? c.calendar.phone : c.calendar.desktop, floor - top); h >= c.calendar.min; h *= c.shrink) {
    const w = (h * RT.w) / RT.h;
    let best = null, bd = Infinity;
    for (let y = top; y + h <= floor; y += c.step) {
      for (let x = left; x + w <= right; x += c.step) {
        const b = { left: x, top: y, right: x + w, bottom: y + h };
        const dd = (x + w / 2 - px) ** 2 + (y + h / 2 - py) ** 2;
        if (dd >= bd || near.some((q) => hits(b, q))) continue;
        best = b; bd = dd;
      }
    }
    if (best) return { ...best, h, band: top };
  }
  return null;
}
/* Beside 🪄's greeting, to its right (or its left, if that is where it
   fits), as tall as it may be and clear of what the host avoids. */
function gestureSpot() {
  const c = FX.ribbon, g = c.gesture, area = host.area();
  if (!area) return null;
  const ar = area.getBoundingClientRect(), gr = greet && greet.isConnected && greet.style.visibility !== "hidden" ? greet.getBoundingClientRect() : null;
  const avoid = host.avoid().filter(Boolean).map((e) => e.getBoundingClientRect()).filter((q) => q.width && q.height)
    .map((q) => ({ left: q.left - c.pad, top: q.top - c.pad, right: q.right + c.pad, bottom: q.bottom + c.pad }));
  if (gr) avoid.push({ left: gr.left - g.gap + 1, top: gr.top, right: gr.right + g.gap - 1, bottom: gr.bottom });
  for (let h = isPhone() ? g.phone : g.desktop; h >= g.min; h *= c.shrink) {
    const w = (h * RT.w) / RT.h, top = ar.top + g.top;
    const xs = gr ? [gr.right + g.gap, gr.left - g.gap - w] : [ar.left + (ar.width - w) / 2];
    for (const x of xs) {
      const b = { left: x, top, right: x + w, bottom: top + h };
      if (b.left < ar.left || b.right > ar.right || b.bottom > ar.bottom || avoid.some((q) => hits(b, q))) continue;
      return { ...b, h };
    }
  }
  return null;
}
function placeTree() {
  if (effect !== "christmas" || !host) { if (tcv || tbox) dropTree(); return; }
  if (!host.fixed) {
    const sp = gestureSpot();
    if (!sp) { dropTree(); return; }
    if (cv) {
      /* Into the effect's canvas, after the sky: solid, and dims with it. */
      if (tcv) { tcv.remove(); tcv = tctx = null; }
      const cr = cv.getBoundingClientRect();
      sizeTree(sp.h); tbox = { ...sp, x: Math.round(sp.left - cr.left), y: Math.round(sp.top - cr.top) }; tWhere = "canvas";
      return;
    }
    /* Reduced motion: no effect canvas, so a small one in the greeting. */
    if (!greet || !greet.isConnected) { dropTree(); return; }
    treeCanvas(); sizeTree(sp.h);
    if (tcv.parentNode !== greet) greet.appendChild(tcv);
    const gr = greet.getBoundingClientRect();
    tcv.style.left = Math.round(sp.left - gr.left) + "px"; tcv.style.top = Math.round(sp.top - gr.top) + "px";
    tbox = sp; tWhere = "greet"; drawTreeCanvas();
    return;
  }
  const head = $("#canvas .mhead");
  if (!head) { if (tcv) tcv.remove(); tbox = null; return; }
  if (tcv && tcv.parentNode) tcv.remove();   // not counted as something to keep clear of
  const sp = headerSpot(head);
  if (!sp) { tbox = null; return; }
  treeCanvas(); sizeTree(sp.h);
  if (getComputedStyle(head).position === "static") head.style.position = "relative";
  head.appendChild(tcv);
  const hr = head.getBoundingClientRect();
  tcv.style.left = Math.round(sp.left - hr.left) + "px"; tcv.style.top = Math.round(sp.top - hr.top) + "px";
  tbox = sp; tWhere = "header";
  drawTreeCanvas();
}

/* ---- the small gold star: Play Christmas ----
   One button in Calendar's header, Dec 1–25, its star where the tree's top
   star lands with the greeting showing. On Christmas it is the top star
   itself (the tree draws none of its own), small while the ribbon winds,
   grown once the coloured stars are out, small again as it folds. */
const starDay = (d) => d.getMonth() === 11 && d.getDate() >= FX.ribbon.star.from && d.getDate() <= FX.ribbon.star.to;
/* With this month on screen today: December 2026 on any date; another
   December on Dec 1–25 while it is the month holding today. */
const starOn = (mk, d) => mk === FX.ribbon.star.always || (mk === monthKey(d) && starDay(d));
const STAR_CSS = `.hfx-star{position:absolute;z-index:2;margin:0;padding:0;border:0;background:none;cursor:pointer;display:block;-webkit-tap-highlight-color:transparent}
.hfx-star:focus{outline:none}.hfx-star:focus-visible{outline:1px solid #E0B030;outline-offset:-4px;border-radius:50%}
.hfx-star>span{position:absolute;display:block;pointer-events:none;transition:transform var(--hfx-grow,.4s) ease}
.hfx-star>span>svg{display:block;animation:hfx-glow var(--hfx-glow,3.2s) ease-in-out infinite}
.hfx-star.full>span>svg{animation:hfx-top var(--hfx-pulse,4s) ease-in-out infinite}
.hfx-star>i{position:absolute;display:none;white-space:nowrap;pointer-events:auto;box-sizing:border-box;padding:var(--hfx-pad,4px);font:italic 500 13px/1.2 var(--fd,"Cormorant Garamond"),serif;letter-spacing:.01em;color:var(--gold,#a07c2a);animation:none;transition:none}
.hfx-star.tip>i{display:block}
@keyframes hfx-glow{0%,100%{transform:scale(.7);opacity:.7}50%{transform:scale(1);opacity:1}}
@keyframes hfx-top{0%,100%{transform:scale(1)}25%{transform:scale(1.05)}75%{transform:scale(.95)}}
@media (prefers-reduced-motion:reduce){.hfx-star>span{transition:none}.hfx-star>span>svg,.hfx-star.full>span>svg{animation:none}}`;
/* The tree's gold star, the same ten points, in the same units. */
const STAR_PTS = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5 - Math.PI / 2, s = i % 2 ? 5.9 : 13; return (80 + s * Math.cos(a)).toFixed(3) + "," + (18 + s * Math.sin(a)).toFixed(3); }).join(" ");
const STAR_U = 2 * 13 * Math.cos(Math.PI / 10) + 2;   // its width in units, the stroke included
function makeStar() {
  if (!document.getElementById("hfx-star-css")) { const st = document.createElement("style"); st.id = "hfx-star-css"; st.textContent = STAR_CSS; document.head.appendChild(st); }
  const b = document.createElement("button");
  b.type = "button"; b.className = "hfx-star"; b.setAttribute("aria-label", "Play Christmas");
  b.innerHTML = `<span><svg viewBox="66 4 28 28" aria-hidden="true" focusable="false"><polygon points="${STAR_PTS}" fill="${RT.gold}" stroke="${RT.gold}" stroke-width="2" stroke-linejoin="round"/></svg></span><i aria-hidden="true"></i>`;
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); tapStar(); });
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  return b;
}
function dropStar() { if (star) star.remove(); star = null; starFull = false; }
/* Where the tree would stand with Christmas's greeting showing: the
   greeting placed for a moment, hidden, then put back as it was. */
function ghostSpot(head) {
  const keep = greetText;
  greetText = greetingFor("christmas", today());
  placeGreetOnly();
  if (greet) greet.style.visibility = "hidden";
  const sp = headerSpot(head);
  if (greet) greet.style.visibility = "";
  greetText = keep;
  placeGreetOnly();
  return sp;
}
function placeStar() {
  const head = $("#canvas .mhead");
  if (!host || !host.fixed || preview || !starOn(shownMonth(), today()) || !head) { dropStar(); return; }
  const sp = effect === "christmas" && tWhere === "header" && tbox ? tbox : ghostSpot(head);
  if (!sp) { if (star) star.remove(); return; }
  const c = FX.ribbon.star, k = sp.h / RT.h, cx = sp.left + 80 * k, cy = sp.top + 18 * k;
  if (!star) star = makeStar();
  if (star.parentNode !== head) head.appendChild(star);   // moved only when the header is new, so focus stays
  if (getComputedStyle(head).position === "static") head.style.position = "relative";
  const hr = head.getBoundingClientRect();
  /* Its tap area: centred on the star, never above the area's content. */
  const band = (sp.band || sp.top) - 4;
  const box = { left: cx - c.tap / 2, top: Math.max(cy - c.tap / 2, band) };
  /* The label, until the tree starts: on the first side that is clear. It
     stands out of the button but is part of it, so a tap on it is a tap
     on the star; its own box (padded) is its tap area. */
  const lab = star.lastChild, tip = c.tip;
  lab.textContent = tip.text;
  lab.style.setProperty("--hfx-pad", tip.pad + "px");
  star.classList.add("tip");
  let at = null;
  if (effect !== "christmas") {
    const area = $("#canvas"), ar = area.getBoundingClientRect(), obs = clearOf(area), half = c.width / 2 + tip.gap - tip.pad;
    area.querySelectorAll("h1").forEach((e) => obs.push(e.getBoundingClientRect()));   // the title's whole box, not just its words
    /* Right of it, then under, left, over (each slid a little along the
       star's side), as large as fits. */
    find: for (let f = isPhone() ? tip.phone : tip.size; f >= tip.min; f--) {
      lab.style.fontSize = f + "px";
      const lw = lab.offsetWidth, lh = lab.offsetHeight, slide = [0], lift = [0];
      for (let d = 4; d <= lw / 2; d += 4) slide.push(-d, d);
      for (let d = 2; d <= lh / 2; d += 2) lift.push(-d, d);
      const sides = [...lift.map((d) => [cx + half, cy - lh / 2 + d]), ...slide.map((d) => [cx - lw / 2 + d, cy + half - 2]),
        ...lift.map((d) => [cx - half - lw, cy - lh / 2 + d]), ...slide.map((d) => [cx - lw / 2 + d, cy - half - lh + 2])];
      for (const [x, y] of sides) {
        const q = { left: x, top: y, right: x + lw, bottom: y + lh };
        if (q.top < band || q.left < ar.left + 2 || q.right > ar.left + area.clientWidth - 2) continue;
        if (obs.some((o) => hits(q, o))) continue;
        at = q; break find;
      }
    }
  }
  star.classList.toggle("tip", !!at);
  const L = Math.round(box.left - hr.left), Tp = Math.round(box.top - hr.top);
  Object.assign(star.style, { left: L + "px", top: Tp + "px", width: c.tap + "px", height: c.tap + "px" });
  const bl = hr.left + L, bt = hr.top + Tp;
  if (at) { lab.style.left = at.left - bl + "px"; lab.style.top = at.top - bt + "px"; }
  star.style.setProperty("--hfx-glow", c.glow + "s");
  star.style.setProperty("--hfx-pulse", FX.ribbon.pulsePeriod + "s");
  const sp2 = star.firstChild, svg = sp2.firstChild, px = 28 * k;
  sk = k;
  svg.style.width = svg.style.height = px + "px";
  sp2.style.left = cx - bl + "px"; sp2.style.top = cy - bt + "px";
  setStarSize();
  if (reduced()) syncStar();
}
/* Small (its glow), or grown into the top star. */
function setStarSize(dur) {
  if (!star) return;
  const sp2 = star.firstChild, small = FX.ribbon.star.width / (STAR_U * sk);
  sp2.style.setProperty("--hfx-grow", (dur || FX.ribbon.star.grow) + "s");
  sp2.style.transform = `translate(-50%,-50%) scale(${starFull ? 1 : small})`;
  star.classList.toggle("full", starFull);
  star.setAttribute("aria-pressed", String(effect === "christmas" && foldAt === null));
}
/* Each frame on Christmas: grown once the coloured stars are out. */
function syncStar() {
  if (!star) return;
  const want = effect === "christmas" && foldAt === null && (reduced() || t >= treeTimes().g0);
  if (want !== starFull) { starFull = want; setStarSize(want ? FX.ribbon.star.grow : FX.ribbon.fold); }
}
function tapStar() {
  if (effect === "christmas" && foldAt === null) {
    /* Fold: the ribbon unwinds, the greeting goes, the star shrinks back. */
    if (reduced() || !cv) { forced = "off"; recheck(); return; }
    foldAt = t; starFull = false; setStarSize(FX.ribbon.fold);
    if (greet) { greet.style.transition = `opacity ${FX.ribbon.fold}s ease`; greet.style.opacity = "0"; }
    return;
  }
  /* Play: Christmas from its start, as on Dec 24. */
  forced = "on"; foldAt = null;
  if (effect === "christmas") start("christmas"); else recheck();
}
/* At the end of a fold: the day as it normally is. */
function endFold() { foldAt = null; forced = "off"; recheck(); }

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

/* While the star's label shows: the star's centre and the label's box, in
   the canvas's px, where no twinkle is drawn. */
function tipZone() {
  if (!star || !star.isConnected || !star.classList.contains("tip") || !cv) return null;
  const r = cv.getBoundingClientRect(), s2 = star.firstChild.firstChild.getBoundingClientRect(), l = star.lastChild.getBoundingClientRect(), p = 8;
  return { x: s2.left + s2.width / 2 - r.left, y: s2.top + s2.height / 2 - r.top, r: FX.ribbon.star.tip.clear,
    left: l.left - r.left - p, top: l.top - r.top - p, right: l.right - r.left + p, bottom: l.bottom - r.top + p };
}
const inZone = (z, x, y, m) => Math.hypot(x - z.x, y - z.y) <= z.r + m || (x >= z.left - m && x <= z.right + m && y >= z.top - m && y <= z.bottom + m);
function drawStars(dt) {
  const zone = tipZone();
  if (!zone) { drawSky(dt, null); return; }
  /* Nothing drawn in the zone: not a twinkle, a shooting star or its sparkles. */
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(zone.x, zone.y, zone.r, 0, Math.PI * 2); ctx.clip("evenodd");
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(zone.left, zone.top, zone.right - zone.left, zone.bottom - zone.top); ctx.clip("evenodd");
  try { drawSky(dt, zone); } finally { ctx.restore(); }
}
function drawSky(dt, zone) {
  const c = FX.stars, o = c.shooting;

  /* The sky: each star its own clock. */
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    s.age += dt;
    s.y += c.drift * dt;
    if (s.age >= s.life) { stars[i] = newStar(false); continue; }
    if (s.y > H + s.r) s.y -= H + 2 * s.r;
    if (s.age <= 0) continue;
    if (zone && inZone(zone, s.x, s.y, s.r * 2)) continue;
    const k = Math.sin(Math.PI * (s.age / s.life));
    ctx.globalAlpha = s.peak * Math.pow(k, 1.4);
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
  if (palT >= 1) { palT = 0; setPalette(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  if (effect === "stars" || effect === "christmas") drawStars(dt);
  if (effect === "christmas") {
    if (tWhere === "canvas" && tbox) { ctx.save(); ctx.translate(tbox.x, tbox.y); drawRibbonTree(ctx, tk, dpr, t, false); ctx.restore(); }
    else if (tWhere === "header") drawTreeCanvas();
    syncStar();
    if (foldAt !== null && t - foldAt >= FX.ribbon.fold) { endFold(); return; }
  }
  else if (effect === "newyear") drawNewYear(dt);
  else if (kind(effect) === "birthday") drawBirthday(dt);
  else if (LOOKS[effect]) { try { LOOKS[effect].draw(env(dt), dt); } catch {} }
  raf = requestAnimationFrame(frame);
}

/* What a look from its own file draws with. */
const env = (dt) => ({ ctx, w: W, h: H, t, dt, dark, pal, phone: isPhone(), count, rnd });

function setPalette() {
  dark = darkPage();
  pal = dark ? FX.dark : FX.light;
}

/* ---- start, stop, pause ---- */
function today() { return new Date(); }
/* What shows for the month on screen today, or what the small star has
   asked for on this page; undefined while a look's file loads. */
function wanted() {
  if (preview) return preview;
  const d = today(), mk = shownMonth(), fx = effectFor(d, mk);
  if (!starOn(mk, d)) forced = null;
  if (forced === "on") return "christmas";
  if (forced === "off" && fx === "christmas") return ready(lookFor(mk));
  return ready(fx);
}

function start(fx, fadeIn) {
  stop();
  effect = fx; foldAt = null; starFull = false; t = 0;
  greetText = greetingFor(fx, today());
  twk = RT.stars.map(() => [rnd(FX.ribbon.twinkle), Math.random() * Math.PI * 2]);
  placeGreet();
  armMidnight();
  if (reduced()) return;           // the greeting only (and Christmas's tree, still)
  makeCanvas();
  setPalette();
  rect = null; W = H = 0; fit(); placeTree();
  t = 0; frames = 0; bursts = 0; last = 0; rectT = palT = 0;
  sparks = []; dust = []; confetti = []; stars = []; trail = []; shot = null; shots = 0; flown = []; bag = []; lastDir = "";
  nextBurst = FX.newyear.firstBurst; burstDone = false; nextShot = FX.stars.shooting.first;
  if (fx === "stars" || fx === "christmas") seedStars();
  if (kind(fx) === "birthday") confetti = Array.from({ length: count(isPhone() ? FX.birthday.phone : FX.birthday.desktop) }, () => newConfetti(true));
  if (LOOKS[fx] && typeof LOOKS[fx].start === "function") { try { LOOKS[fx].start(env(0)); } catch {} }
  if (fadeIn) fadeInAll();
  if (!ro && window.ResizeObserver) { ro = new ResizeObserver(() => { fit(); placeGreet(); }); ro.observe(host.area()); }
  resume();
}

function resume() {
  if (!cv || raf || held || document.hidden) return;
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
  dropTree();
  effect = null;
  sparks = []; dust = []; confetti = []; stars = []; trail = []; shot = null;
  if (ro) { ro.disconnect(); ro = null; }
  clearTimeout(midnight); midnight = 0;
  clearTimeout(fadeT); fadeT = 0;
}

/* ---- from one month's look to the next: out, then in ---- */
const fadeEls = () => [cv, greet, tcv].filter(Boolean);
const restOpacity = (e) => (e === greet ? String(FX.greeting.opacity) : "");
function fadeInAll() {
  if (reduced()) return;
  const els = fadeEls(), ms = FX.fade * 1000;
  for (const e of els) { e.style.transition = "none"; e.style.opacity = "0"; void e.offsetWidth; e.style.transition = `opacity ${FX.fade}s ease`; e.style.opacity = e === greet ? String(FX.greeting.opacity) : "1"; }
  /* Then as they were, so a host's own dimming applies again. */
  setTimeout(() => { for (const e of els) if (e.style.opacity !== "0") { e.style.transition = ""; e.style.opacity = restOpacity(e); } }, ms + 50);
}
function fadeOut() {
  for (const e of fadeEls()) { e.style.transition = `opacity ${FX.fade}s ease`; e.style.opacity = "0"; }
  fadeT = setTimeout(() => {
    fadeT = 0;
    if (openHost() !== host) { recheck(); return; }
    const fx = wanted();
    chosenFor = shownMonth();
    if (fx === undefined) { stop(); placeStar(); return; }   // its file still loading: it fades in when it comes
    if (fx && fx === effect) { fadeInAll(); placeGreet(); return; }   // paged back to the same look: not restarted
    if (!fx) { stop(); placeStar(); return; }
    start(fx, true);
  }, FX.fade * 1000);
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
  countdown();
  const h = openHost();
  if (!h) { if (host || effect || cv || greet) stop(); dropStar(); host = null; return; }
  if (h !== host) { stop(); dropStar(); host = h; recheck(); return; }   // a host just opened: read the date
  if (shownMonth() !== chosenFor) recheck(true);   // another month on screen
  placeGreet();
}
/* fade: the month on screen changed, so a change of look fades. */
function recheck(fade) {
  const h = openHost();
  if (!h) { stop(); dropStar(); host = null; return; }
  if (h !== host) { stop(); dropStar(); host = h; fade = false; }
  if (fadeT) return;   // a fade under way: at its end it reads the month then on screen
  const fx = wanted();
  if (fx === undefined) return;   // its file is loading: recheck comes again when it has
  chosenFor = shownMonth();
  if (!fx) { if (fade && fadeEls().length && !reduced()) fadeOut(); else { stop(); placeStar(); } return; }
  if (fx !== effect) { if (fade && fadeEls().length && !reduced()) fadeOut(); else start(fx, !!fade && !reduced()); return; }
  /* Same effect, maybe a new date (Dec 31 to Jan 1): the greeting follows. */
  const g = greetingFor(fx, today());
  if (g !== greetText) { greetText = g; placeGreet(); }
  armMidnight();
  /* Reduced motion turned on or off since: start again the other way. */
  if (reduced() === !!cv) start(fx); else resume();
}

/* ---- the countdown to 2027 (countdown-2027/engine.js) ----
   Here only: one small gold star in January 2027's Jan 1 cell that plays
   it, and when to load it: from 23:55 on Dec 31, 2026 with Calendar open,
   on a tap of the star, or once with ?fx=countdown. Loaded afresh each
   time, so a copy long open has the scenes added since. The clock is read
   once a second until that midnight, and never after it. */
const CD = { midnight: +new Date(2027, 0, 1), played: false, open: onCalendar, area: CALENDAR.area, hold, audio: () => { cdWant = !!cdOk; return cdOk ? cdAc : null; } };
const CD_LEAD = 5 * 60 * 1000, CD_PATIENCE = 2500;   // ms before midnight it loads; ms to wait for a fresh copy when one is loaded already
let cdPreview = (() => { try { return new URLSearchParams(location.search).get("fx") === "countdown"; } catch { return false; } })();
let cdTimer = 0, cdLoading = null, cdFresh = false, cdRetry = 0, cdNow = null;   // cdNow: the engine in use, one at a time
function hold(on) {
  held = on;
  document.documentElement.toggleAttribute("data-hfx-held", on);
  if (on) pause(); else { resume(); cdWant = false; setTimeout(cdRest); }   // cdRest: once the engine has silenced it
}
/* Sound for its music. A browser allows it only from inside a tap or a key:
   the star's own click, or, on Dec 31, 2026 from noon, the first tap or key
   anywhere in the app, which allows it and suspends it again until the
   countdown. One context; closed when the countdown is over, except that
   evening, when it is kept, suspended, for midnight. No sound: silent. */
const CD_NOON = +new Date(2026, 11, 31, 12);
let cdAc = null, cdOk = false, cdWant = false, cdEar = false;   // cdOk: a tap allowed it; cdWant: it is, or is about to be, played
const cdEve = () => Date.now() >= CD_NOON && Date.now() < CD.midnight;
const cdMute = (ac) => { try { ac.suspend().catch(() => {}); } catch {} };
function cdAllow() {
  try {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!cdAc && A) cdAc = new A();
    return cdAc ? cdAc.resume().catch(() => {}) : null;
  } catch { return null; }
}
function cdFirst() {
  if (!cdEve()) return;
  const p = cdAllow(), ac = cdAc;
  if (p) p.then(() => {
    if (ac !== cdAc || ac.state !== "running") return;   // not allowed by this one: the next is tried
    cdOk = true; cdListen(false);
    if (!cdWant) cdMute(ac);
  });
}
function cdListen(on) {
  if (on === cdEar) return;
  cdEar = on;
  for (const t of ["pointerup", "keydown"]) (on ? addEventListener : removeEventListener)(t, cdFirst, true);
}
function cdRest() {
  const ac = cdAc;
  if (!ac || held || cdWant) return;
  if (cdEve()) { cdMute(ac); return; }
  cdAc = null; cdOk = false;
  try { ac.close().catch(() => {}); } catch {}
}
function cdLoad() {
  if (cdLoading) return cdLoading;
  if (cdNow && cdNow.playing()) return Promise.resolve(cdNow);
  const old = window.paCountdown;   // the last one that loaded whole
  window.paCountdownEnv = CD;
  const fresh = new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = "holiday/countdown-2027/engine.js?" + Date.now();
    s.onload = () => { s.remove(); ok(); };
    s.onerror = () => { s.remove(); no(new Error("countdown: not loaded")); };
    document.head.appendChild(s);
  }).then(() => window.paCountdownLoading);
  const either = old ? Promise.race([fresh, new Promise((ok) => setTimeout(ok, CD_PATIENCE, old))]).catch(() => old) : fresh;
  cdLoading = either.then((e) => {
    if (cdNow && cdNow !== e) { if (cdNow.playing()) return cdNow; cdNow.stop(); }
    return (cdNow = e);
  }).finally(() => { cdLoading = null; });
  return cdLoading;
}
const cdOff = (e) => { try { console.warn("countdown off:", e); } catch {} };
function cdPlay() {
  const over = () => { cdWant = false; cdRest(); };
  cdLoad().then(async (e) => { await e.play(); if (!e.playing()) over(); }).catch((e) => { over(); cdOff(e); });
}
const CD_CSS = `[data-hfx-held] :is(.hfx-canvas,.hfx-greet){visibility:hidden!important}
.cd-star{position:absolute;z-index:2;left:24px;top:1px;width:32px;height:32px;margin:0;padding:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.cd-star:focus{outline:none}.cd-star:focus-visible{outline:1px solid #E0B030;outline-offset:-4px;border-radius:50%}
.cd-star svg{position:absolute;left:8px;top:8px;width:17px;height:17px;display:block;pointer-events:none}
.day:has(.n .rec)>.cd-star{left:37px}
@media(max-width:760px){.cd-star,.day:has(.n .rec)>.cd-star{left:auto;right:0;top:0}.cd-star svg{left:auto;right:0;top:3px}}`;
/* In the January grid only: elsewhere Jan 1 is a trailing cell (.out). */
function cdStar() {
  const day = document.querySelector('#canvas .grid>.day[data-day="2027-01-01"]:not(.out)');
  if (!day || day.querySelector(".cd-star")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "cd-star"; b.setAttribute("aria-label", "Play the 2027 countdown");
  b.innerHTML = `<svg viewBox="66 4 28 28" aria-hidden="true" focusable="false"><polygon points="${STAR_PTS}" fill="${RT.gold}" stroke="${RT.gold}" stroke-width="2" stroke-linejoin="round"/></svg>`;
  /* Its own: neither a tap nor a key on it opens the day. */
  b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (cdAllow()) cdOk = cdWant = true; cdPlay(); });
  for (const t of ["pointerdown", "mousedown", "touchstart"]) b.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
  b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") e.stopPropagation(); });
  day.appendChild(b);
}
function countdown() {
  try {
    if (!document.getElementById("cd-css")) { const st = document.createElement("style"); st.id = "cd-css"; st.textContent = CD_CSS; document.head.appendChild(st); }
    cdStar();
    const left = CD.midnight - Date.now(), open = onCalendar();
    cdListen(cdEve() && !cdOk);
    if (left <= 0) cdRest();
    if (left <= 0) { clearInterval(cdTimer); cdTimer = 0; }
    else if (!cdTimer) cdTimer = setInterval(countdown, 1000);
    if (open && cdPreview) { cdPreview = false; cdPlay(); return; }
    if (!open || left <= 0 || left > CD_LEAD || CD.played) return;
    if (cdNow && (cdFresh || cdNow.playing())) { cdNow.arm(); return; }
    if (Date.now() < cdRetry) return;
    cdRetry = Date.now() + 5000;
    const old = window.paCountdown;
    cdLoad().then((e) => { cdFresh = e !== old; e.arm(); }).catch(cdOff);
  } catch (e) { cdOff(e); }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) { pause(); if (cdAc) cdMute(cdAc); return; }
  if (held && cdOk) cdAllow();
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
  /* month: the month Calendar has on screen, "YYYY-MM", or null for today's. */
  sync: (...a) => { try { if (a.length) screenMonth = MONTH_RE.test(a[0] || "") ? a[0] : null; sync(); } catch {} },
  host: (h) => { try { addHost(h); } catch {} },
  effectFor, greetingFor, lookFor, specialFor, monthKey,
  /* The month table itself (a test adds a line to it). */
  months: MONTH_LOOKS,
  state: () => ({ host: host ? host.name : null, fps: host ? host.fps : 0, effect, running: !!raf, canvas: !!cv && cv.isConnected, greeting: greet && greet.isConnected ? greet.textContent : "",
    t, frames, bursts, preview, confetti: confetti.length, dust: dust.length, dark,
    stars: stars.length, points: stars.filter((s) => s.point).length, large: stars.filter((s) => s.point && s.r >= FX.stars.largeFrom).length,
    shots, shooting: !!shot, shotColor: shot ? shot.color : "", sparkles: trail.length, sparkleColors: [...new Set(trail.map((p) => p.c))],
    starColors: [...new Set(stars.map((s) => s.color))], flown: flown.slice(), w: W, h: H, tree: treeState(), star: starState(), forced,
    month: chosenFor, screen: screenMonth, fading: !!fadeT, opacity: cv ? cv.style.opacity : null, looks: Object.keys(LOOKS) }),
  /* Which look an effect draws: stars and christmas share one. */
  look: (fx) => (fx === "stars" || fx === "christmas" ? FX.stars : fx === "newyear" ? FX.newyear : kind(fx) === "birthday" ? FX.birthday : null),
  planShot: (dir, w, h) => planShot(dir, w, h),
  /* The light and dark palettes New Year and the birthday draw from. */
  palettes: () => ({ light: FX.light, dark: FX.dark })
};
/* Christmas's tree, for a test: where it is drawn, its box in page px,
   how far it has come, and whether it sits in the header. */
function treeState() {
  if (!tbox || !tWhere) return null;
  const T = treeTimes(), still = reduced(), b = tWhere === "canvas" && cv ? (() => { const cr = cv.getBoundingClientRect(); return { left: cr.left + tbox.x, top: cr.top + tbox.y, right: cr.left + tbox.x + RT.w * tk, bottom: cr.top + tbox.y + RT.h * tk }; })()
    : tcv && tcv.isConnected ? tcv.getBoundingClientRect() : null;
  if (!b) return null;
  return { where: tWhere, box: { left: b.left, top: b.top, right: b.right, bottom: b.bottom }, h: RT.h * tk, k: tk,
    wound: still ? 1 : Math.min(1, t / FX.ribbon.draw), stars: still || t >= T.s0, gold: still || t >= T.g0, done: still || t >= T.done, canvasGold: !(star && tWhere === "header"), folding: foldAt !== null,
    inHeader: !!tcv && !!tcv.parentNode && tcv.parentNode.matches(".mhead"), pe: tcv ? tcv.style.pointerEvents : "", aria: tcv ? tcv.getAttribute("aria-hidden") : "" };
}
/* The small gold star, for a test: its tap area, its star's centre and
   size, whether it is grown, and the tree's top star's centre. */
function starState() {
  if (!star || !star.isConnected) return null;
  const b = star.getBoundingClientRect(), s2 = star.firstChild.firstChild.getBoundingClientRect(), sc = star.firstChild.style.transform;
  return { btn: { left: b.left, top: b.top, right: b.right, bottom: b.bottom }, c: { x: s2.left + s2.width / 2, y: s2.top + s2.height / 2 }, w: s2.width,
    full: starFull, folding: foldAt !== null, label: star.getAttribute("aria-label"), cursor: getComputedStyle(star).cursor, scale: sc,
    tip: star.classList.contains("tip") ? (() => { const l = star.lastChild, q = l.getBoundingClientRect(), cs = getComputedStyle(l);
      return { text: l.textContent, rect: { left: q.left, top: q.top, right: q.right, bottom: q.bottom }, anim: cs.animationName, trans: cs.transitionDuration }; })() : null,
    zone: tipZone(),
    top: tbox && tWhere === "header" ? { x: tbox.left + 80 * tk, y: tbox.top + 18 * tk } : null };
}
/* Hosts handed in before this file ran. */
try { for (const h of window.paHolidayHosts || []) addHost(h); } catch {}

} catch (e) {
  /* The effect is decoration: whatever goes wrong here, the page runs on. */
  try { console.warn("holiday effect off:", e); } catch {}
}
})();
