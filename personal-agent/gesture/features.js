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
 * It counts only with exactly 2 hands and 1 face. Its features, per hand,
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
  numHands: 2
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

/* A frame's features, or why it does not count. */
export function features(frame) {
  const L = (frame && frame.landmarks) || [], W = (frame && frame.worldLandmarks) || [], F = (frame && frame.faces) || [];
  if (L.length !== 2 || W.length !== 2) return { ok: false, why: L.length === 1 ? "1 hand" : `${L.length} hands` };
  if (F.length !== 1) return { ok: false, why: F.length ? `${F.length} faces` : "no face" };
  const cxOf = (lm) => lm.reduce((a, p) => a + p.x, 0) / lm.length;
  const order = cxOf(L[0]) <= cxOf(L[1]) ? [0, 1] : [1, 0];
  const f = [];
  for (const i of order) f.push(...handShape(W[i]), ...handPlace(L[i], F[0], frame.aspect || 1));
  return { ok: true, f };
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
export function classify(frame, gestures, cfg = CONFIG) {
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
    step(id, t) {
      if (id) {
        if (!run || run.id !== id || t - run.lastOk > cfg.graceMs) run = { id, since: t, lastOk: t };
        else run.lastOk = t;
      } else if (run && t - run.lastOk > cfg.graceMs) run = null;
      return run && run.lastOk - run.since >= cfg.holdMs ? run.id : null;
    },
    reset() { run = null; }
  };
}

/* ---- enrolling: pure, so the tests can enroll from fixtures ----
   frames: [{ t (ms), frame }] of the gesture's clip, in order; negFrames:
   frames of a negatives clip; others: the templates of every other
   gesture. Returns the gesture's templates, negatives and threshold, or
   { error } when no threshold meets both rates. */
export function enroll({ frames, negFrames = [], others = [] }, cfg = CONFIG) {
  const X = frames.map(({ t, frame }) => ({ t, ...features(frame) }));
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
  const H = X.filter((x) => held.has(x));
  if (H.length < 3) return { error: `no held part: no ${cfg.stillMs}ms of 2 hands and a face that barely change`, held: H.length };
  const templates = H.map((x) => x.f);
  const negatives = [
    ...X.filter((x) => x.ok && !held.has(x)).map((x) => x.f),
    ...negFrames.map((fr) => features(fr)).filter((x) => x.ok).map((x) => x.f),
    ...others
  ];
  /* Leave-one-out, leaving out the frames within looGapMs too. */
  const loo = H.map((x) => nearest(x.f, H.filter((y) => Math.abs(y.t - x.t) > cfg.looGapMs).map((y) => y.f), cfg)).filter(Number.isFinite);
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
const pct = (v) => Math.round(v * 100) + "%";
const pick = (L, n) => (L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.floor((i * L.length) / n)]));
const runsOf = (H) => { const o = []; for (const x of H) { const r = o[o.length - 1]; if (r && x.t - r[1] < 60) r[1] = x.t; else o.push([x.t, x.t]); } return o; };
