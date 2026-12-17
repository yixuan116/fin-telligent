/**
 * 🪄 gesture features: one module for the page and for
 * scripts/gesture-enroll.mjs, so a frame becomes the same numbers in both.
 * Pure functions, no DOM.
 *
 * A frame is what the two detectors saw, in this shape:
 *   { landmarks:      [[{x,y,z} x21], ...]   HandLandmarker image points, normalized
 *     worldLandmarks: [[{x,y,z} x21], ...]   the same points in metres
 *     faces:          [{x,y,w,h}, ...]       FaceDetector boxes, normalized to the frame
 *     aspect:         height / width of the frame }
 *
 * Two kinds of gesture (gestures/<id>.json, "kind"):
 *   pose:   a held shape, matched against templates (features below);
 *   motion: a movement, counted in swings of a signal, from the hands
 *           only: no face, no position. Two signals, per hand, each over
 *           wrist to middle MCP; a gesture's file names the one that swings
 *           most in its own clip:
 *             openness: the mean distance from the index, middle, ring and
 *                       pinky tips to the thumb tip;
 *             fold:     the mean distance from those four tips to the wrist.
 *           And a direction condition, set by enroll so that gestures that
 *           open and close alike are told apart: the wrist to middle-MCP
 *           unit vector, its angle from straight up in the image and its
 *           depth part (toward or away from the camera), must pass on a
 *           share of the frames in the window.
 *
 * One-hand gestures (hands: 1) count only with exactly one hand in view,
 * so they never compete with the two-hand ones, and read the same for a
 * left and a right hand (see "one hand" below).
 *
 * A two-hand pose counts only with exactly 2 hands and 1 face. Its features, per hand,
 * left to right by screen x:
 *   shape: the 20 joints in the hand's own frame (centred on the wrist,
 *          scaled by wrist to middle-finger MCP, rotated so wrist to middle
 *          MCP is one axis and the palm normal another), 60 numbers;
 *   tips:  the 10 distances between fingertips, scaled the same way;
 *   place: the wrist and the hand centre from the face box centre, in face
 *          widths, 4 numbers.
 */

export const CONFIG = {
  /* How much each kind of feature counts in a distance. */
  weights: { shape: 1, tips: 1, place: 1 },
  /* Compare a frame with its mirror image too, so a camera that mirrors
     and one that does not see the same gesture; a gesture and its mirror
     image are then one gesture. */
  mirror: true,
  /* A match must be this much closer to its own templates than to its
     nearest negative or any other gesture: own * (1 + margin) < other. */
  margin: 0.15,
  holdMs: 500,        // a match must last this long before it triggers
  graceMs: 250,       // failed frames for up to this long neither reset the hold nor end it
  fadeInMs: 200,
  lingerMs: 1500,     // the image stays this long after the gesture ends
  fadeOutMs: 400,
  /* Enrolling (scripts/gesture-enroll.mjs). */
  stillMs: 400,       // the held part: features barely change for at least this long
  still: 0.06,        // "barely": distance from one frame to the next, per frame at 30 fps
  looGapMs: 0,        // leave-one-out also leaves out the frames this close in time; 0: only the frame itself
  accept: 0.9,        // of held frames, at the threshold
  reject: 0.98,       // of negative frames, at the threshold
  maxNegatives: 150,  // kept in a gesture's file for the margin test
  /* The models, the same on the page and in the enroll script. */
  vision: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0",
  handModel: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  faceModel: "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
  numHands: 2,
  /* Motion gestures. */
  motion: {
    smoothMs: 100,      // the signal, smoothed
    keepMs: 1000,       // shown from a swing this recent; then kept while a hand moved by minAmplitude within this long
    probeAmp: 0.15,     // enrolling: the swing that counts while measuring
    ampShare: 0.4,      // enrolling: minAmplitude, as a share of the median swing
    otherSpanMs: 1000,  // enrolling: another gesture's windows count from this long on
    defaults: { signal: "openness", hands: 2, cycles: 2, window: 2500 }
  },
  /* One-hand gestures. */
  one: {
    wiggleMs: 400,      // wiggle: the fingertips' movement against each other over this long
    onMs: 1000,         // a one-hand motion shows after this long of it
    coverage: 0.9,      // of the frames in onMs, with exactly one hand
    share: 0.8,         // of those, with the wiggle at least minWiggle
    holdMs: 1000,       // a one-hand pose's hold, unless its file says otherwise
    ampShare: 0.4,      // enrolling with no other gesture to tell it from: minWiggle, of the median
    dirWeight: 1,       // a pose's direction, against its shape and tips, in a distance
    looGapMs: 300       // enrolling a pose: leave-one-out leaves out the frames this close too
  }
};

const WRIST = 0, MID_MCP = 9, IDX_MCP = 5, PINKY_MCP = 17;
const TIPS = [4, 8, 12, 16, 20];
const SHAPE = 60, TIPN = 10, PLACE = 4, HAND = SHAPE + TIPN + PLACE;
export const SIZE = 2 * HAND;

const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const n = Math.hypot(...a) || 1; return a.map((v) => v / n); };

/* One hand's shape and tips, from its world points. */
function handShape(w) {
  const o = w[WRIST], s = Math.hypot(...sub(w[MID_MCP], o)) || 1;
  const y = norm(sub(w[MID_MCP], o));
  let n = cross(sub(w[IDX_MCP], o), sub(w[PINKY_MCP], o));
  const k = dot(n, y);
  n = norm([n[0] - k * y[0], n[1] - k * y[1], n[2] - k * y[2]]);
  const x = cross(y, n);
  const out = [];
  for (let i = 1; i < 21; i++) { const p = sub(w[i], o); out.push(dot(p, x) / s, dot(p, y) / s, dot(p, n) / s); }
  for (let i = 0; i < TIPS.length; i++) for (let j = i + 1; j < TIPS.length; j++) out.push(Math.hypot(...sub(w[TIPS[i]], w[TIPS[j]])) / s);
  return out;
}

/* One hand's place, from its image points and the face box. */
function handPlace(lm, face, aspect) {
  const cx = face.x + face.w / 2, cy = face.y + face.h / 2, fw = face.w || 1;
  const mx = lm.reduce((a, p) => a + p.x, 0) / lm.length, my = lm.reduce((a, p) => a + p.y, 0) / lm.length;
  return [(lm[WRIST].x - cx) / fw, ((lm[WRIST].y - cy) * aspect) / fw, (mx - cx) / fw, ((my - cy) * aspect) / fw];
}

/* The two hands, left to right by screen x, and the one face; or why not. */
function view(frame) {
  const L = (frame && frame.landmarks) || [], W = (frame && frame.worldLandmarks) || [], F = (frame && frame.faces) || [];
  if (L.length !== 2 || W.length !== 2) return { ok: false, why: L.length === 1 ? "1 hand" : `${L.length} hands` };
  if (F.length !== 1) return { ok: false, why: F.length ? `${F.length} faces` : "no face" };
  const cxOf = (lm) => lm.reduce((a, p) => a + p.x, 0) / lm.length;
  const order = cxOf(L[0]) <= cxOf(L[1]) ? [0, 1] : [1, 0];
  return { ok: true, hands: order.map((i) => ({ lm: L[i], w: W[i] })), face: F[0], aspect: frame.aspect || 1 };
}

/* A frame's features, or why it does not count. */
export function features(frame) {
  const v = view(frame);
  if (!v.ok) return v;
  const f = [];
  for (const h of v.hands) f.push(...handShape(h.w), ...handPlace(h.lm, v.face, v.aspect));
  return { ok: true, f };
}

/* Openness of one hand, from its world points: the mean distance from
   the four fingertips to the thumb tip, over wrist to middle MCP. About
   0.3 for fingers closed on the thumb, 1.5 for an open hand. */
export function openness(w) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  return [8, 12, 16, 20].reduce((s, t) => s + d(w[t], w[4]), 0) / 4 / (d(w[MID_MCP], w[WRIST]) || 1);
}

/* Fold of one hand, from its world points: the mean distance from the
   four fingertips to the wrist, over wrist to middle MCP. About 1.7 for
   fingers straight, 0.7 for fingers folded down at the knuckles. */
export function fold(w) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  return [8, 12, 16, 20].reduce((s, t) => s + d(w[t], w[WRIST]), 0) / 4 / (d(w[MID_MCP], w[WRIST]) || 1);
}
export const SIGNALS = { openness, fold };

/* Direction of one hand: the wrist to middle-MCP unit vector, from world
   points (y down, z depth). angle: degrees from straight up in the image;
   depth: its depth part, 0 in the image plane, 1 straight at the camera
   or away. */
export function direction(w) {
  const v = sub(w[MID_MCP], w[WRIST]), n = Math.hypot(...v) || 1;
  return { angle: (Math.acos(Math.max(-1, Math.min(1, -v[1] / n))) * 180) / Math.PI, depth: Math.abs(v[2]) / n };
}
/* A direction condition: one bound, with the share of frames it must hold on. */
export const DIRECTIONS = {
  maxAngleFromUp: (h, v) => h.angle <= v,
  minAngleFromUp: (h, v) => h.angle >= v,
  minDepth: (h, v) => h.depth >= v,
  maxDepth: (h, v) => h.depth <= v
};
export function dirOk(h, cond) {
  for (const k in cond) if (DIRECTIONS[k] && !DIRECTIONS[k](h, cond[k])) return false;
  return true;
}

/* The hands only, left to right by screen x: per hand every signal and
   its direction, or why the frame does not count. */
export function handsOf(frame) {
  const L = (frame && frame.landmarks) || [], W = (frame && frame.worldLandmarks) || [];
  if (L.length !== 2 || W.length !== 2) return { ok: false, why: L.length === 1 ? "1 hand" : L.length ? `${L.length} hands` : "no hands" };
  const cx = (lm) => lm.reduce((a, p) => a + p.x, 0);
  const order = cx(L[0]) <= cx(L[1]) ? [0, 1] : [1, 0];
  return { ok: true, hands: order.map((i) => ({ openness: openness(W[i]), fold: fold(W[i]), ...direction(W[i]) })) };
}
export function opennessOf(frame) {
  const x = handsOf(frame);
  return x.ok ? { ok: true, open: x.hands.map((h) => h.openness) } : x;
}

/* The same frame seen in a mirror: the hands swap sides, each hand's
   palm-normal coordinate and each sideways offset change sign. */
export function mirror(f) {
  const m = [...f.slice(HAND), ...f.slice(0, HAND)];
  for (let h = 0; h < 2; h++) {
    const b = h * HAND;
    for (let i = 2; i < SHAPE; i += 3) m[b + i] = -m[b + i];
    m[b + SHAPE + TIPN] = -m[b + SHAPE + TIPN];
    m[b + SHAPE + TIPN + 2] = -m[b + SHAPE + TIPN + 2];
  }
  return m;
}

/* Weighted distance: each kind's mean squared difference, weighted. */
export function distance(a, b, cfg = CONFIG) {
  const w = cfg.weights;
  let s = 0, t = 0, p = 0;
  for (let h = 0; h < 2; h++) {
    const o = h * HAND;
    for (let i = 0; i < SHAPE; i++) { const d = a[o + i] - b[o + i]; s += d * d; }
    for (let i = SHAPE; i < SHAPE + TIPN; i++) { const d = a[o + i] - b[o + i]; t += d * d; }
    for (let i = SHAPE + TIPN; i < HAND; i++) { const d = a[o + i] - b[o + i]; p += d * d; }
  }
  const sum = w.shape * (s / (2 * SHAPE)) + w.tips * (t / (2 * TIPN)) + w.place * (p / (2 * PLACE));
  return Math.sqrt(sum / (w.shape + w.tips + w.place));
}

/* The nearest of a list, the mirror image counted when the config says so. */
export function nearest(f, list, cfg = CONFIG) {
  let best = Infinity;
  const fm = cfg.mirror ? mirror(f) : null;
  for (const t of list || []) {
    const d = distance(f, t, cfg);
    if (d < best) best = d;
    if (fm) { const e = distance(fm, t, cfg); if (e < best) best = e; }
  }
  return best;
}

/* Which gesture of a library a frame is, if any, and the closest one for
   the status line: { match: gesture|null, best: { g, d } | null, why }. */
export function classify(frame, all, cfg = CONFIG, ctx = {}) {
  const poses = all.filter((g) => (g.kind || "pose") === "pose"), ones = poses.filter((g) => g.hands === 1);
  if (ones.length && oneHand(frame).ok) return classifyOne(frame, ones, cfg, ctx);
  const gestures = poses.filter((g) => g.hands !== 1);
  const x = features(frame);
  if (!x.ok) return { match: null, best: null, why: x.why };
  const own = gestures.map((g) => nearest(x.f, g.templates, cfg));
  let match = null, best = null;
  gestures.forEach((g, i) => {
    const d = own[i];
    if (!best || d / g.threshold < best.d / best.g.threshold) best = { g, d };
    let other = nearest(x.f, g.negatives, cfg);
    own.forEach((e, j) => { if (j !== i && e < other) other = e; });
    if (d < g.threshold && d * (1 + cfg.margin) < other && (!match || d / g.threshold < match.d / match.g.threshold)) match = { g, d };
  });
  return { match: match && match.g, best, why: "" };
}

/* The hold: a gesture is active once it has matched for holdMs, and stays
   active until it has failed for longer than graceMs; a gap that short
   neither resets the hold nor ends it. step(matchedId, t) returns the
   active id, or null. */
export function tracker(cfg = CONFIG) {
  let run = null;   // { id, since, lastOk }
  return {
    step(id, t, holdMs) {
      if (id) {
        if (!run || run.id !== id || t - run.lastOk > cfg.graceMs) run = { id, since: t, lastOk: t, hold: holdMs || cfg.holdMs };
        else run.lastOk = t;
      } else if (run && t - run.lastOk > cfg.graceMs) run = null;
      return run && run.lastOk - run.since >= run.hold ? run.id : null;
    },
    reset() { run = null; }
  };
}

/* ---- one hand ----
   Nothing here depends on which hand it is, and the handedness label is
   never read: the wiggle is made of distances, the direction ignores
   left and right, and a pose is matched against the frame and its mirror
   image (the palm-normal coordinates negated), so a right hand's
   templates match a left hand. */
const FINGERS = [[5, 8], [9, 12], [13, 16], [17, 20]];
export const SIZE1 = SHAPE + TIPN + 1;
export function oneHand(frame) {
  const L = (frame && frame.landmarks) || [], W = (frame && frame.worldLandmarks) || [];
  if (L.length !== 1 || W.length !== 1) return { ok: false, why: L.length ? `${L.length} hands` : "no hands" };
  return { ok: true, lm: L[0], w: W[0], aspect: frame.aspect || 1 };
}
/* Where the fingers point, in the image: the mean of the four MCP to tip
   directions, in degrees from straight up (0 up, 90 sideways, 180 down). */
export function fingerAngle(lm, aspect = 1) {
  let s = 0;
  for (const [m, t] of FINGERS) {
    const dx = lm[t].x - lm[m].x, dy = (lm[t].y - lm[m].y) * aspect;
    s += Math.acos(Math.max(-1, Math.min(1, -dy / (Math.hypot(dx, dy) || 1))));
  }
  return ((s / 4) * 180) / Math.PI;
}
/* The fingertips against each other, from world points, over wrist to
   middle MCP: the 6 distances between the four tips, and each tip's
   distance to the wrist less their mean (so the fingers bending together
   barely counts; out of step, it does). */
export function wiggleVec(w) {
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), s = d(w[MID_MCP], w[WRIST]) || 1, T = [8, 12, 16, 20], out = [];
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) out.push(d(w[T[i]], w[T[j]]) / s);
  const tw = T.map((t) => d(w[t], w[WRIST]) / s), m = tw.reduce((a, b) => a + b, 0) / 4;
  return out.concat(tw.map((v) => v - m));
}
/* Wiggle: how much those numbers move over the last wiggleMs, their
   spread over time (root mean square of each one's standard deviation).
   About 0.03 for a hand held still, 0.2 for fingers wriggling one after
   another. step(frame, t) returns it, or null while too little is in. */
export function wiggleMeter(cfg = CONFIG) {
  let buf = [], last = -Infinity;
  return {
    step(frame, t) {
      const o = oneHand(frame);
      if (!o.ok) { if (t - last > cfg.graceMs) buf = []; return null; }
      if (t - last > cfg.graceMs) buf = [];
      last = t;
      buf.push({ t, v: wiggleVec(o.w) });
      while (buf.length && buf[0].t < t - cfg.one.wiggleMs) buf.shift();
      if (buf.length < 4 || t - buf[0].t < cfg.one.wiggleMs * 0.6) return null;
      const n = buf[0].v.length;
      let s = 0;
      for (let k = 0; k < n; k++) {
        const m = buf.reduce((a, b) => a + b.v[k], 0) / buf.length;
        s += buf.reduce((a, b) => a + (b.v[k] - m) ** 2, 0) / buf.length;
      }
      return Math.sqrt(s / n);
    },
    reset() { buf = []; last = -Infinity; }
  };
}
/* A one-hand pose's features: the hand's shape and tips (as for two
   hands), and where its fingers point, over 90 degrees. */
export function features1(frame) {
  const o = oneHand(frame);
  if (!o.ok) return o;
  return { ok: true, f: [...handShape(o.w), fingerAngle(o.lm, o.aspect) / 90] };
}
export function mirror1(f) {
  const m = f.slice();
  for (let i = 2; i < SHAPE; i += 3) m[i] = -m[i];
  return m;
}
export function distance1(a, b, cfg = CONFIG) {
  const w = cfg.weights, wd = cfg.one.dirWeight;
  let s = 0, t = 0;
  for (let i = 0; i < SHAPE; i++) { const d = a[i] - b[i]; s += d * d; }
  for (let i = SHAPE; i < SHAPE + TIPN; i++) { const d = a[i] - b[i]; t += d * d; }
  const r = a[SIZE1 - 1] - b[SIZE1 - 1];
  return Math.sqrt((w.shape * (s / SHAPE) + w.tips * (t / TIPN) + wd * r * r) / (w.shape + w.tips + wd));
}
export function nearest1(f, list, cfg = CONFIG) {
  let best = Infinity;
  const fm = mirror1(f);
  for (const t of list || []) best = Math.min(best, distance1(f, t, cfg), distance1(fm, t, cfg));
  return best;
}
/* The one-hand poses, as classify does the two-hand ones; and the
   wiggle, when given (ctx.wiggle), must be at most the gesture's
   maxWiggle: a hand held still. */
function classifyOne(frame, gestures, cfg, ctx) {
  const x = features1(frame);
  if (!x.ok) return { match: null, best: null, why: x.why };
  const wig = ctx && ctx.wiggle, still = (g) => wig == null || g.maxWiggle == null || wig <= g.maxWiggle;
  const own = gestures.map((g) => nearest1(x.f, g.templates, cfg));
  let match = null, best = null;
  gestures.forEach((g, i) => {
    const d = own[i];
    if (!best || d / g.threshold < best.d / best.g.threshold) best = { g, d };
    let other = nearest1(x.f, g.negatives, cfg);
    own.forEach((e, j) => { if (j !== i && e < other) other = e; });
    if (still(g) && d < g.threshold && d * (1 + cfg.margin) < other && (!match || d / g.threshold < match.d / match.g.threshold)) match = { g, d };
  });
  return { match: match && match.g, best, why: "" };
}

/* ---- motion ---- */

/* Cycles in a signal: open (low) to closed (high) to open again, each
   swing at least amp. A cycle completes when the signal has come back down
   by amp from its peak. samples: [{t, v}] in order. */
export function cycles(samples, amp) {
  const out = [];
  if (!samples.length) return out;
  let lo = samples[0], hi = null;
  for (const s of samples) {
    if (!hi) { if (s.v < lo.v) lo = s; else if (s.v - lo.v >= amp) hi = s; }
    else if (s.v > hi.v) hi = s;
    else if (hi.v - s.v >= amp) { out.push({ t: s.t, peakT: hi.t, swing: hi.v - lo.v }); lo = s; hi = null; }
  }
  return out;
}

/* The share of buffered frames, both hands, whose direction passes. */
function share(bufs, from) {
  let n = 0, k = 0;
  for (const b of bufs) for (const p of b) if (p.t >= from) { n++; if (p.d) k++; }
  return n ? k / n : 0;
}

/* The motion gestures of a library, followed frame by frame. A motion
   matches when each hand completes at least its cycles of its signal
   (open, closed, open) within the window, each swing at least
   minAmplitude, and its direction condition, if any, holds on its share
   of the frames in the window. Shown at once, kept while either hand
   still moves by minAmplitude within keepMs and the direction still
   holds. When two would show, the closer one does: the larger direction
   share over what it needs, and one already shown stays. step(frame, t)
   returns { active: id|null, status }, the status being the tuning line
   for the leading animal: "🐱 swings L 1/2 · R 2/2", or "1 hand".
   One-hand motions (hands: 1), with exactly one hand in view only: shown
   once, over the last onMs, nearly every frame has one hand, most have
   the wiggle at least minWiggle and the direction holds on its share;
   kept while the wiggle stays at minWiggle within keepMs. Their tuning
   line: "🦑 wiggle 0.21 / 0.09". */
export function motionTracker(gestures, cfg = CONFIG) {
  const G = gestures.filter((g) => g.kind === "motion" && g.hands !== 1).map((g) => ({ ...cfg.motion.defaults, ...g }));
  const G1 = gestures.filter((g) => g.kind === "motion" && g.hands === 1).map((g) => ({ onMs: cfg.one.onMs, ...g }));
  const st1 = new Map(G1.map((g) => [g.id, { hist: [], on: false, lastWig: -Infinity }]));
  /* The wiggle, for one-hand motions here and for one-hand poses (classify's ctx.wiggle). */
  const meter = wiggleMeter(cfg), anyOne = gestures.some((g) => g.hands === 1);
  const st = new Map(G.map((g) => [g.id, { buf: [[], []], ema: [null, null], lastT: -Infinity, on: false }]));
  const clear = (s) => { s.buf = [[], []]; s.ema = [null, null]; s.on = false; };
  const range = (b, from) => { let lo = Infinity, hi = -Infinity; for (const p of b) if (p.t >= from) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; } return hi > lo ? hi - lo : 0; };
  let shown = null;
  return {
    kinds: G.length + G1.length,
    step(frame, t) {
      const x = handsOf(frame);
      const rows = [];
      const o = oneHand(frame), wig = anyOne ? meter.step(frame, t) : null, ang = o.ok ? fingerAngle(o.lm, o.aspect) : null;
      const rows1 = G1.map((g) => {
        const s = st1.get(g.id);
        const wOk = o.ok && wig !== null && wig >= g.minWiggle, dOk = o.ok && (!g.direction || dirOk({ angle: ang }, g.direction));
        s.hist.push({ t, one: o.ok, w: wOk, d: dOk });
        while (s.hist.length && s.hist[0].t < t - g.onMs) s.hist.shift();
        if (wOk) s.lastWig = t;
        const h = s.hist, n1 = h.filter((q) => q.one).length, nw = h.filter((q) => q.w).length, nd = h.filter((q) => q.d).length;
        const need = g.direction ? g.direction.share : 0, have = n1 ? nd / n1 : 0;
        if (s.on) s.on = t - s.lastWig <= cfg.motion.keepMs;
        else s.on = t - h[0].t >= g.onMs * 0.9 && n1 >= cfg.one.coverage * h.length && nw >= cfg.one.share * n1 && have >= need;
        return { g, on: s.on, close: have - need, status: `${g.emoji} wiggle ${wig === null ? "–" : wig.toFixed(2)} / ${g.minWiggle}` };
      });
      for (const g of G) {
        const s = st.get(g.id), sig = SIGNALS[g.signal] ? g.signal : "openness";
        if (t - s.lastT > cfg.graceMs) clear(s);
        if (x.ok) {
          const a = s.lastT > -Infinity ? 1 - Math.exp(-(t - s.lastT) / cfg.motion.smoothMs) : 1;
          s.lastT = t;
          /* Closedness, so that a cycle reads open, closed, open. */
          x.hands.forEach((h, i) => {
            s.ema[i] = s.ema[i] === null ? -h[sig] : s.ema[i] + a * (-h[sig] - s.ema[i]);
            s.buf[i].push({ t, v: s.ema[i], d: !g.direction || dirOk(h, g.direction) });
            while (s.buf[i].length && s.buf[i][0].t < t - g.window) s.buf[i].shift();
          });
        }
        const cyc = s.buf.map((b) => cycles(b, g.minAmplitude));
        const newest = Math.max(-Infinity, ...cyc.flat().map((c) => c.t));
        const need = g.direction ? g.direction.share : 0, have = g.direction ? share(s.buf, t - g.window) : 1, dir = have >= need;
        if (s.on) s.on = dir && s.buf.some((b) => range(b, t - cfg.motion.keepMs) >= g.minAmplitude);
        else s.on = dir && cyc.every((c) => c.length >= g.cycles) && t - newest <= cfg.motion.keepMs;
        const n = cyc.map((c) => Math.min(c.length, g.cycles));
        rows.push({ g, on: s.on, close: have - need, lead: n[0] + n[1] + (dir ? 0.5 : 0), n });
      }
      const on = [...rows, ...rows1].filter((r) => r.on);
      let act = on.find((r) => r.g.id === shown) || on.reduce((m, r) => (!m || r.close > m.close ? r : m), null);
      shown = act ? act.g.id : null;
      const lead = act && !act.status ? act : rows.reduce((m, r) => (!m || r.lead > m.lead ? r : m), null);
      const lead1 = (act && act.status && act) || rows1.reduce((m, r) => (!m || r.close > m.close ? r : m), null);
      const status = o.ok && lead1 ? lead1.status : !x.ok ? x.why : lead ? `${lead.g.emoji} swings L ${lead.n[0]}/${lead.g.cycles} · R ${lead.n[1]}/${lead.g.cycles}` : "";
      return { active: shown, status, wiggle: wig };
    },
    reset() { shown = null; meter.reset(); for (const s of st1.values()) { s.hist = []; s.on = false; s.lastWig = -Infinity; } for (const s of st.values()) { clear(s); s.lastT = -Infinity; } }
  };
}

/* Enrolling a motion: clips is a list of [{ t, frame }] lists; others,
   the direction traces of the other enrolled motions ({ id, trace }). For
   each signal it measures every swing at a small probe size, and takes
   the signal whose median swing is larger; minAmplitude is ampShare of
   that median. Smoothing as on the page. Then the direction: of every
   bound on angle or depth, the one whose share of passing frames is
   furthest apart between this gesture's windows (each moment it would
   trigger) and every other's (any window of otherSpanMs or more); the
   share it needs is halfway. With no others, no direction condition. */
const r2 = (v) => Math.round(v * 100) / 100;
export function enrollMotion({ clips, others = [] }, cfg = CONFIG) {
  const g0 = cfg.motion.defaults;
  const signalOf = (frames, key) => {
    const sig = [[], []];
    let ema = [null, null], last = null, valid = 0;
    for (const { t, frame } of frames) {
      const x = handsOf(frame);
      if (!x.ok) { if (last !== null && t - last > cfg.graceMs) ema = [null, null]; continue; }
      const a = last === null ? 1 : 1 - Math.exp(-(t - last) / cfg.motion.smoothMs);
      last = t; valid++;
      x.hands.forEach((h, i) => { ema[i] = ema[i] === null ? -h[key] : ema[i] + a * (-h[key] - ema[i]); sig[i].push({ t, v: ema[i] }); });
    }
    return { valid, sig };
  };
  const bySignal = {};
  for (const key of Object.keys(SIGNALS)) {
    const per = clips.map((frames) => { const o = signalOf(frames, key); return { frames: frames.length, ...o, probe: o.sig.map((s) => cycles(s, cfg.motion.probeAmp)) }; });
    const swings = per.flatMap((p) => p.probe.flat().map((c) => c.swing)).sort((a, b) => a - b);
    bySignal[key] = { per, swings, median: swings.length ? swings[Math.floor(swings.length / 2)] : 0 };
  }
  const signal = Object.keys(bySignal).reduce((m, k) => (bySignal[k].median > bySignal[m].median ? k : m), "openness");
  const { per, swings, median } = bySignal[signal];
  const medians = Object.fromEntries(Object.entries(bySignal).map(([k, v]) => [k, v.median]));
  if (!swings.length) return { error: "no open-close swing found in any clip", per, medians };
  const minAmplitude = median * cfg.motion.ampShare;
  per.forEach((p) => { p.cycles = p.sig.map((s) => cycles(s, minAmplitude)); });
  /* Direction traces: [t, angle L, depth L, angle R, depth R] per frame with 2 hands. */
  const traces = clips.map((frames) => frames.map(({ t, frame }) => ({ t, x: handsOf(frame) })).filter((r) => r.x.ok)
    .map(({ t, x }) => [t, ...x.hands.flatMap((h) => [Math.round(h.angle), r2(h.depth)])]));
  const hands = (row) => [{ angle: row[1], depth: row[2] }, { angle: row[3], depth: row[4] }];
  const winShare = (tr, i, cond) => { let n = 0, k = 0; for (let j = i; j >= 0 && tr[j][0] > tr[i][0] - g0.window; j--) for (const h of hands(tr[j])) { n++; if (dirOk(h, cond)) k++; } return n ? k / n : 0; };
  /* Own windows: each moment both hands have their cycles within the window. */
  const own = [];
  per.forEach((p, c) => traces[c].forEach((row, i) => {
    const t = row[0], n = p.sig.map((s) => cycles(s.filter((q) => q.t > t - g0.window && q.t <= t), minAmplitude).length);
    if (n.every((k) => k >= g0.cycles)) own.push([c, i]);
  }));
  const otherWins = others.flatMap((o) => o.trace.map((row, i) => [o, i, row]).filter(([, , row]) => row[0] - o.trace.find((r) => r[0] > row[0] - g0.window)[0] >= cfg.motion.otherSpanMs).map(([x, i]) => [x, i]));
  let direction = null, dirPick = null;
  if (others.length && own.length && otherWins.length) {
    const cands = [];
    for (let v = 5; v <= 85; v += 5) cands.push({ maxAngleFromUp: v }, { minAngleFromUp: v });
    for (let v = 0.05; v < 0.96; v += 0.05) cands.push({ minDepth: r2(v) }, { maxDepth: r2(v) });
    for (const cond of cands) {
      const ownMin = Math.min(...own.map(([c, i]) => winShare(traces[c], i, cond)));
      const byOther = others.map((o) => ({ id: o.id, max: Math.max(0, ...otherWins.filter(([x]) => x === o).map(([, i]) => winShare(o.trace, i, cond))) }));
      const otherMax = Math.max(...byOther.map((b) => b.max));
      if (!dirPick || ownMin - otherMax > dirPick.gap) dirPick = { cond, ownMin, otherMax, byOther, gap: ownMin - otherMax };
    }
    direction = { ...dirPick.cond, share: r2((dirPick.ownMin + dirPick.otherMax) / 2) };
  }
  const out = { signal, medians, minAmplitude, median, swings, per, traces, direction, dirPick, triggers: own.length };
  if (dirPick && dirPick.gap <= 0) out.error = "the direction cannot tell it from " + dirPick.byOther.filter((b) => b.max >= dirPick.ownMin).map((b) => b.id).join(", ");
  return out;
}

/* ---- enrolling: pure, so the tests can enroll from fixtures ----
   frames: [{ t (ms), frame }] of the gesture's clip, in order; negFrames:
   frames of a negatives clip; others: the templates of every other
   gesture. Returns the gesture's templates, negatives and threshold, or
   { error } when no threshold meets both rates. */
export function enroll({ frames, negFrames = [], others = [], one = false }, cfg = CONFIG) {
  /* one: a one-hand pose, its own features and mirror-blind distance; the
     clip given is cut to the hold, so every frame of it is held, and
     leave-one-out leaves out its neighbours within one.looGapMs. */
  const featuresOf = one ? features1 : features, distance = one ? distance1 : distanceTwo, nearest = one ? nearest1 : nearestTwo;
  const X = frames.map(({ t, frame }) => ({ t, ...featuresOf(frame) }));
  /* The held part: runs of counted frames, each close to the one before,
     lasting at least stillMs. */
  const held = new Set();
  let run = [];
  const flush = () => { if (run.length > 1 && run[run.length - 1].t - run[0].t >= cfg.stillMs) run.forEach((r) => held.add(r)); run = []; };
  for (let i = 0; i < X.length; i++) {
    const x = X[i], prev = X[i - 1];
    if (!x.ok) { flush(); continue; }
    const step = prev && prev.ok ? distance(x.f, prev.f, cfg) * (1000 / 30) / Math.max(1, x.t - prev.t) : Infinity;
    if (run.length && step < cfg.still) run.push(x);
    else { flush(); run = [x]; }
  }
  flush();
  if (one) X.forEach((x) => { if (x.ok) held.add(x); });
  const H = X.filter((x) => held.has(x));
  if (H.length < 3) return { error: `no held part: no ${cfg.stillMs}ms of ${one ? "one hand" : "2 hands and a face"} that barely change`, held: H.length };
  const templates = H.map((x) => x.f);
  const negatives = [
    ...X.filter((x) => x.ok && !held.has(x)).map((x) => x.f),
    ...negFrames.map((fr) => featuresOf(fr)).filter((x) => x.ok).map((x) => x.f),
    ...others
  ];
  /* Leave-one-out, leaving out the frames within looGapMs too. */
  const gap = one ? cfg.one.looGapMs : cfg.looGapMs;
  const loo = H.map((x) => nearest(x.f, H.filter((y) => Math.abs(y.t - x.t) > gap).map((y) => y.f), cfg)).filter(Number.isFinite);
  if (loo.length < 3) return { error: "the held part is too short for leave-one-out", held: H.length };
  const neg = negatives.map((f) => nearest(f, templates, cfg));
  const sorted = [...loo].sort((a, b) => a - b);
  /* The smallest threshold that accepts the share asked for. */
  const k = Math.ceil(cfg.accept * sorted.length) - 1;
  const threshold = sorted[k] * 1.0001;
  const acc = loo.filter((d) => d < threshold).length / loo.length;
  const rej = neg.length ? neg.filter((d) => d >= threshold).length / neg.length : 1;
  /* The largest threshold that still rejects the share asked for, to show the room. */
  const ns = [...neg].sort((a, b) => a - b);
  const most = ns.length ? ns[Math.floor((1 - cfg.reject) * ns.length)] : Infinity;
  const out = { templates, negatives: pick(negatives, cfg.maxNegatives), threshold, acc, rej, most, held: H.length, heldRuns: runsOf(H), negCount: neg.length };
  if (acc < cfg.accept || rej < cfg.reject) out.error = `cannot meet both: accepts ${pct(acc)} of held frames but rejects only ${pct(rej)} of negatives (asked ${pct(cfg.accept)} and ${pct(cfg.reject)})`;
  return out;
}
const distanceTwo = distance, nearestTwo = nearest;
const pct = (v) => Math.round(v * 100) + "%";

/* One-hand traces, for enrolling: per frame with exactly one hand,
   [t, finger angle, wiggle or null], the wiggle as on the page. */
export function trace1(frames, cfg = CONFIG) {
  const m = wiggleMeter(cfg), out = [];
  for (const { t, frame } of frames) {
    const w = m.step(frame, t), o = oneHand(frame);
    if (o.ok) out.push([t, Math.round(fingerAngle(o.lm, o.aspect)), w === null ? null : Math.round(w * 1000) / 1000]);
  }
  return out;
}
const quant = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(p * (s.length - 1))] : NaN; };
export { quant };

/* Enrolling a one-hand motion (the wiggle): clips, lists of [{ t, frame }];
   others, the traces of the other one-hand gestures ({ id, trace }).
   minWiggle sits halfway between the others' 95th percentile and this
   clip's 10th (with no others, ampShare of its median). The direction:
   of every bound on the finger angle, the one whose passing share is
   furthest apart between this clip's onMs windows and the others'; the
   share it needs is halfway. */
export function enrollWiggle({ clips, others = [] }, cfg = CONFIG) {
  const traces = clips.map((f) => trace1(f, cfg));
  const per = clips.map((f, i) => ({ frames: f.length, one: traces[i].length }));
  const own = traces.flat().map((r) => r[2]).filter((v) => v !== null);
  if (!own.length) return { error: "no wiggle measured: too few frames with exactly one hand", per };
  const oth = others.flatMap((o) => o.trace.map((r) => r[2]).filter((v) => v !== null));
  const median = quant(own, 0.5), p10 = quant(own, 0.1), op95 = oth.length ? quant(oth, 0.95) : null;
  const minWiggle = r2(oth.length ? (op95 + p10) / 2 : median * cfg.one.ampShare);
  /* Windows of onMs, as the page sees them: the rows of a trace in (t - onMs, t]. */
  const wins = (tr) => tr.map((r, i) => { let j = i; while (j > 0 && tr[j - 1][0] > r[0] - cfg.one.onMs) j--; return tr.slice(j, i + 1); }).filter((w) => w.length > 1 && w.at(-1)[0] - w[0][0] >= cfg.one.onMs * 0.8);
  const ownW = traces.flatMap(wins).filter((w) => w.filter((r) => r[2] !== null && r[2] >= minWiggle).length >= cfg.one.share * w.length);
  const othW = others.flatMap((o) => wins(o.trace));
  const shareOf = (w, cond) => w.filter((r) => dirOk({ angle: r[1] }, cond)).length / w.length;
  let direction = null, dirPick = null;
  if (othW.length && ownW.length) {
    for (let v = 5; v <= 175; v += 5) for (const cond of [{ maxAngleFromUp: v }, { minAngleFromUp: v }]) {
      const ownMin = Math.min(...ownW.map((w) => shareOf(w, cond))), otherMax = Math.max(...othW.map((w) => shareOf(w, cond)));
      if (!dirPick || ownMin - otherMax > dirPick.gap) dirPick = { cond, ownMin, otherMax, gap: ownMin - otherMax };
    }
    direction = { ...dirPick.cond, share: r2((dirPick.ownMin + dirPick.otherMax) / 2) };
  }
  const out = { per, traces, median, p10, op95, minWiggle, direction, dirPick, windows: ownW.length };
  if (op95 !== null && op95 >= p10) out.error = `the wiggle cannot tell it from the others: their 95th percentile ${r2(op95)} is not below its 10th ${r2(p10)}`;
  else if (dirPick && dirPick.gap <= 0) out.error = "the direction cannot tell it from the others";
  return out;
}
const pick = (L, n) => (L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.floor((i * L.length) / n)]));
const runsOf = (H) => { const o = []; for (const x of H) { const r = o[o.length - 1]; if (r && x.t - r[1] < 60) r[1] = x.t; else o.push([x.t, x.t]); } return o; };
