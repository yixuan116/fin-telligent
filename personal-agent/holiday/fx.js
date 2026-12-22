/**
 * 📅 Calendar's seasonal effect: a soft layer that changes with the date.
 *
 * Nothing of it lives in the page's own script or state, and it stores
 * nothing. The page calls paHoliday.sync() at the end of every render;
 * besides that it watches the body (the tab, and the modules' *-open
 * classes) and the page's visibility itself. It never touches the data.
 *
 *   Dec 1–23, Dec 26–30, Jan 2–5   snow
 *   Dec 24–25                       christmas   (snow with gold sparkles)
 *   Dec 31 – Jan 1                  newyear     (thin fireworks, then gold dust)
 *   Jan 16                          birthday    (champagne and pearl confetti)
 *   any other date                  nothing: no canvas, no greeting
 *
 * ?fx=snow|christmas|newyear|birthday shows that effect on any day, on
 * Calendar only; it is read from the address, never stored.
 *
 * One transparent canvas, pointer-events none and aria-hidden, fixed over
 * #canvas only: never the tab bar or the chat dock, and the phone's day
 * sheet and every menu sit above it. Movement is by elapsed time. With
 * prefers-reduced-motion only the greeting shows.
 */
(() => {
"use strict";
try {

/* Every colour, count, speed and timing, in CSS px, seconds or ms. */
const FX = {
  phoneMaxWidth: 760,     // at or below this window width, the phone counts apply
  dprMax: 2,
  zIndex: 0,              // under the day numbers, chips and menus (z 1 and up), over the cells' paper
  rectEvery: 0.25,        // s between checks of where #canvas is
  maxStep: 0.1,           // s: a longer gap between frames (a stall) moves things this much at most
  /* Two palettes: white and pearl vanish on a light page, so there they
     take a soft grey blue or champagne tone, with an edge. */
  light: { snow: ["#9fb0c4", "#aebcce", "#c3b28c"], edge: "#8797ab", gold: "#b48d3c", champagne: "#c6a86c",
           pearl: "#e9e3d6", silver: "#8f99a6", dust: "#b8954a" },
  dark:  { snow: ["#ffffff", "#f4efe6", "#dfe5ee"], edge: "#cfd6e0", gold: "#d9b968", champagne: "#e8d6a8",
           pearl: "#f4efe6", silver: "#c8ccd2", dust: "#dcc184" },
  snow: {
    phone: 40, desktop: 80,
    radius: [1.1, 2.6],
    fall: [12, 30],             // px/s
    sway: [6, 18],              // px either way
    swayPeriod: [5, 11],        // s
    wind: 3,                    // px/s, the slight sideways drift
    alphaLight: [0.4, 0.7],
    alphaDark: [0.3, 0.6]
  },
  christmas: {
    sparkleShare: 1 / 6,
    sparkleSize: [2.4, 4.2],    // half the star's span
    twinkle: [1.6, 3.2],        // s per twinkle
    alpha: [0.35, 0.75]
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
    opacity: 0.92
  }
};

const EFFECTS = ["snow", "christmas", "newyear", "birthday"];

/* The date's effect, or null. Pure: the same date gives the same answer. */
function effectFor(date) {
  const m = date.getMonth() + 1, d = date.getDate();
  if (m === 12) {
    if (d === 24 || d === 25) return "christmas";
    if (d === 31) return "newyear";
    return "snow";                       // 1–23 and 26–30
  }
  if (m === 1) {
    if (d === 1) return "newyear";
    if (d >= 2 && d <= 5) return "snow";
    if (d === 16) return "birthday";
  }
  return null;
}

/* The line beside the title. New Year names the year it greets: in
   January this one, on Dec 31 the next. */
function greetingFor(effect, date) {
  if (effect === "christmas") return "Merry Christmas, A&Y";
  if (effect === "newyear") return "Happy New Year " + (date.getMonth() === 0 ? date.getFullYear() : date.getFullYear() + 1);
  if (effect === "birthday") return "Happy Birthday, Yixuan";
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

/* ---- state ---- */
let effect = null;       // what is showing now
let cv = null, ctx = null, raf = 0, last = 0;
let t = 0;               // s the effect has run, hidden time not counted
let frames = 0, bursts = 0, nextBurst = 0, burstDone = false;
let W = 0, H = 0, dpr = 1, rectT = 0, rect = null;
let pal = FX.light, dark = false, palT = 0;
let flakes = [], sparks = [], dust = [], confetti = [];
let midnight = 0;
let greet = null, greetText = "";
let ro = null;

/* ---- the greeting: one line beside the title, absolutely placed, so
   nothing in the layout moves ---- */
function makeGreet() {
  const el = document.createElement("span");
  el.className = "hfx-greet";
  el.setAttribute("aria-hidden", "false");
  Object.assign(el.style, {
    position: "absolute", whiteSpace: "nowrap", pointerEvents: "none", margin: "0", padding: "0",
    font: `italic 500 ${FX.greeting.size}px/1.15 var(--fd,"Cormorant Garamond"),serif`,
    letterSpacing: ".01em", color: "var(--gold,#a07c2a)", opacity: String(FX.greeting.opacity), zIndex: "1"
  });
  return el;
}

function placeGreet() {
  if (!greetText) { if (greet) greet.remove(); return; }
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

/* ---- the canvas ---- */
function makeCanvas() {
  cv = document.createElement("canvas");
  cv.className = "hfx-canvas";
  cv.setAttribute("aria-hidden", "true");
  Object.assign(cv.style, { position: "fixed", pointerEvents: "none", zIndex: String(FX.zIndex), left: "0", top: "0", width: "0", height: "0" });
  document.body.appendChild(cv);
  ctx = cv.getContext("2d");
}

/* Fixed over #canvas, its exact box: resized with the window, the dock
   and a rotation. Things already falling keep their place, wrapped in. */
function fit() {
  const c = $("#canvas");
  if (!cv || !c) return;
  const r = c.getBoundingClientRect();
  const nd = Math.min(FX.dprMax, devicePixelRatio || 1);
  if (rect && r.left === rect.left && r.top === rect.top && r.width === rect.width && r.height === rect.height && nd === dpr) return;
  rect = { left: r.left, top: r.top, width: r.width, height: r.height };
  /* The area's own scrollbar stays clear. */
  const w = Math.max(0, c.clientWidth || r.width), h = Math.max(0, c.clientHeight || r.height);
  Object.assign(cv.style, { left: r.left + "px", top: r.top + "px", width: w + "px", height: h + "px" });
  const ow = W, oh = H;
  W = w; H = h; dpr = nd;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (ow && oh) for (const p of [...flakes, ...confetti, ...dust]) { p.x = (p.x / ow) * W; p.y = (p.y / oh) * H; }
}

/* ---- the pieces ---- */
function newFlake(anywhere) {
  const c = FX.snow, x = Math.random() * W;
  return { x, y: anywhere ? Math.random() * H : -6, r: rnd(c.radius), v: rnd(c.fall), a: rnd(c.sway), per: rnd(c.swayPeriod),
    ph: Math.random() * Math.PI * 2, k: Math.random(), alpha: Math.random(), sparkle: false, tw: rnd(FX.christmas.twinkle), size: rnd(FX.christmas.sparkleSize) };
}
function seedSnow(withSparkles) {
  const n = isPhone() ? FX.snow.phone : FX.snow.desktop;
  flakes = Array.from({ length: n }, () => newFlake(true));
  if (withSparkles) {
    const k = Math.round(n * FX.christmas.sparkleShare);
    for (let i = 0; i < k; i++) flakes[Math.floor((i * n) / k)].sparkle = true;
  }
}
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

/* A soft round flake, drawn once per colour and size class, then stamped. */
const sprites = new Map();
function flakeSprite(color, edge) {
  const key = color + (edge || "");
  if (sprites.has(key)) return sprites.get(key);
  const s = document.createElement("canvas"), R = 16;
  s.width = s.height = R * 2;
  const g = s.getContext("2d"), grad = g.createRadialGradient(R, R, 0, R, R, R);
  grad.addColorStop(0, color); grad.addColorStop(0.55, color); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.fill();
  if (edge) { g.strokeStyle = edge; g.globalAlpha = 0.55; g.lineWidth = 2; g.beginPath(); g.arc(R, R, R * 0.6, 0, Math.PI * 2); g.stroke(); }
  sprites.set(key, s);
  return s;
}

/* ---- each frame ---- */
function drawSnow(dt, withSparkles) {
  const c = FX.snow, al = dark ? c.alphaDark : c.alphaLight;
  for (let i = 0; i < flakes.length; i++) {
    const f = flakes[i];
    f.y += f.v * dt;
    f.x += c.wind * dt;
    const sx = f.x + Math.sin((t / f.per) * Math.PI * 2 + f.ph) * f.a;
    if (f.y > H + 8) { const sp = f.sparkle; flakes[i] = newFlake(false); flakes[i].sparkle = sp; continue; }
    if (f.x > W + 24) f.x -= W + 48;
    if (f.sparkle && withSparkles) {
      /* A small four-pointed star in warm gold that gently twinkles. */
      const tw = 0.5 + 0.5 * Math.sin((t / f.tw) * Math.PI * 2 + f.ph);
      const a = FX.christmas.alpha[0] + (FX.christmas.alpha[1] - FX.christmas.alpha[0]) * tw, s = f.size * (0.8 + 0.25 * tw);
      ctx.globalAlpha = a;
      ctx.fillStyle = pal.gold;
      ctx.beginPath();
      ctx.moveTo(sx, f.y - s); ctx.lineTo(sx + s * 0.22, f.y - s * 0.22); ctx.lineTo(sx + s, f.y); ctx.lineTo(sx + s * 0.22, f.y + s * 0.22);
      ctx.lineTo(sx, f.y + s); ctx.lineTo(sx - s * 0.22, f.y + s * 0.22); ctx.lineTo(sx - s, f.y); ctx.lineTo(sx - s * 0.22, f.y - s * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = a * 0.25;
      ctx.drawImage(flakeSprite(pal.champagne), sx - s * 1.3, f.y - s * 1.3, s * 2.6, s * 2.6);
      continue;
    }
    const col = pal.snow[Math.floor(f.k * pal.snow.length)];
    ctx.globalAlpha = al[0] + (al[1] - al[0]) * f.alpha;
    ctx.drawImage(flakeSprite(col, dark ? null : pal.edge), sx - f.r * 1.5, f.y - f.r * 1.5, f.r * 3, f.r * 3);
  }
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
    if (!dust.length) dust = Array.from({ length: isPhone() ? d.phone : d.desktop }, () => newDust(true));
    const fin = Math.min(1, (ms - o.window) / 1000 / d.fadeIn);
    for (let i = 0; i < dust.length; i++) {
      const p = dust[i];
      p.y += p.v * dt;
      if (p.y > H + 4) { dust[i] = newDust(false); continue; }
      const sx = p.x + Math.sin((t / p.per) * Math.PI * 2 + p.ph) * p.a;
      const tw = 0.55 + 0.45 * Math.sin((t / p.tw) * Math.PI * 2 + p.ph);
      ctx.globalAlpha = p.alpha * tw * fin;
      ctx.drawImage(flakeSprite(pal.dust), sx - p.r * 1.5, p.y - p.r * 1.5, p.r * 3, p.r * 3);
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
  const dt = last ? Math.min(FX.maxStep, Math.max(0, (now - last) / 1000)) : 0;
  last = now;
  t += dt; frames++;
  rectT += dt; palT += dt;
  if (rectT >= FX.rectEvery) { rectT = 0; fit(); }
  if (palT >= 1) { palT = 0; setPalette(); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  if (effect === "snow") drawSnow(dt, false);
  else if (effect === "christmas") drawSnow(dt, true);
  else if (effect === "newyear") drawNewYear(dt);
  else if (effect === "birthday") drawBirthday(dt);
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
  sparks = []; dust = []; confetti = []; flakes = [];
  nextBurst = FX.newyear.firstBurst; burstDone = false;
  if (fx === "snow" || fx === "christmas") seedSnow(fx === "christmas");
  if (fx === "birthday") confetti = Array.from({ length: isPhone() ? FX.birthday.phone : FX.birthday.desktop }, () => newConfetti(true));
  if (!ro && window.ResizeObserver) { ro = new ResizeObserver(() => { fit(); placeGreet(); }); ro.observe($("#canvas")); }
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
  greetText = "";
  effect = null;
  sparks = []; dust = []; confetti = []; flakes = [];
  if (ro) { ro.disconnect(); ro = null; }
  clearTimeout(midnight); midnight = 0;
}

/* At local midnight, while Calendar stays open, the date is read again. */
function armMidnight() {
  clearTimeout(midnight);
  const n = today(), next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1);
  midnight = setTimeout(() => { midnight = 0; recheck(); }, Math.max(1000, next - n));
}

/* What should show now, against what does. An effect already showing is
   left alone: a sync or a re-render never restarts it. */
let wasOn = false;
function sync() {
  const on = onCalendar();
  if (!on) { if (wasOn || effect || cv || greet) stop(); wasOn = false; return; }
  if (!wasOn) { wasOn = true; recheck(); return; }   // Calendar just opened: read the date
  placeGreet();
}
function recheck() {
  if (!onCalendar()) { stop(); wasOn = false; return; }
  const fx = wanted();
  if (!fx) { stop(); wasOn = true; return; }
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
  if (onCalendar()) { wasOn = true; recheck(); } else sync();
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

/* What the page calls after each render, and what a test reads. */
window.paHoliday = {
  sync: () => { try { sync(); } catch {} },
  effectFor, greetingFor,
  state: () => ({ effect, running: !!raf, canvas: !!cv && cv.isConnected, greeting: greet && greet.isConnected ? greet.textContent : "",
    t, frames, bursts, preview, sparkles: flakes.filter((f) => f.sparkle).length, flakes: flakes.length, confetti: confetti.length, dust: dust.length, dark })
};

} catch (e) {
  /* The effect is decoration: whatever goes wrong here, the page runs on. */
  try { console.warn("holiday effect off:", e); } catch {}
}
})();
