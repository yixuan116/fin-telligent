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
 *   motion: a movement, counted in cycles of a signal. The one signal so
 *           far is curl: per hand, 0 open to 1 closed, from the 3D angle at
 *           the PIP joint, mean over index, middle, ring and pinky.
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
  numHands: 2,
  /* Motion gestures. */
  curl: { openDeg: 175, closedDeg: 125, smoothMs: 100 },   // MCP-PIP-TIP angle at curl 0 and at curl 1
  motion: {
    inStepMs: 300,      // each hand's cycles within this long of the other's
    keepMs: 1000,       // shown from a cycle this recent; then kept while a hand's curl moved by minAmplitude within this long
    probeAmp: 0.05,     // enrolling: the swing that counts as a cycle while measuring
    widen: 0.25,        // enrolling: the placement box, wider than seen by this share
    defaults: { signal: "curl", hands: 2, cycles: 2, window: 2500 }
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

/* Curl of one hand, 0 open to 1 closed, from its world points. */
const CURL_FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
function angleAt(a, b, c) {
  const u = sub(a, b), v = sub(c, b), n = Math.hypot(...u) * Math.hypot(...v);
  return n ? (Math.acos(Math.max(-1, Math.min(1, dot(u, v) / n))) * 180) / Math.PI : 180;
}
export function curlOf(w, cfg = CONFIG) {
  const a = CURL_FINGERS.reduce((s, [m, p, t]) => s + angleAt(w[m], w[p], w[t]), 0) / CURL_FINGERS.length;
  return Math.max(0, Math.min(1, (cfg.curl.openDeg - a) / (cfg.curl.openDeg - cfg.curl.closedDeg)));
}

/* Per hand, left to right: curl and where its centre is from the face
   centre, in face widths; or why the frame does not count. */
export function curls(frame, cfg = CONFIG) {
  const v = view(frame);
  if (!v.ok) return v;
  return { ok: true, hands: v.hands.map((h) => { const p = handPlace(h.lm, v.face, v.aspect); return { curl: curlOf(h.w, cfg), x: p[2], y: p[3] }; }) };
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
export function classify(frame, all, cfg = CONFIG) {
  const gestures = all.filter((g) => (g.kind || "pose") === "pose");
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

/* Is a hand inside a gesture's placement box? */
const inBox = (h, box) => Math.abs(h.x) <= box.x && h.y >= box.yMin && h.y <= box.yMax;

/* The motion gestures of a library, followed frame by frame. step(frame,
   t) returns { active: id|null, status } where status is the tuning line:
   "🦝 cycles 1/2 · swing 0.31 / 0.20", or why the frame does not count. */
export function motionTracker(gestures, cfg = CONFIG) {
  const G = gestures.filter((g) => g.kind === "motion").map((g) => ({ ...cfg.motion.defaults, ...g }));
  const st = new Map(G.map((g) => [g.id, { buf: [[], []], ema: [null, null], lastT: -Infinity, on: false }]));
  const clear = (s) => { s.buf = [[], []]; s.ema = [null, null]; s.on = false; };
  const range = (b, from) => { let lo = Infinity, hi = -Infinity; for (const p of b) if (p.t >= from) { if (p.v < lo) lo = p.v; if (p.v > hi) hi = p.v; } return hi > lo ? hi - lo : 0; };
  return {
    kinds: G.length,
    step(frame, t) {
      const x = curls(frame, cfg);
      let active = null, status = "";
      for (const g of G) {
        const s = st.get(g.id);
        if (t - s.lastT > cfg.graceMs) clear(s);
        let why = x.ok ? "" : x.why;
        if (x.ok && !x.hands.every((h) => inBox(h, g.placement))) why = "hands away from face";
        if (!why) {
          const a = s.lastT > -Infinity ? 1 - Math.exp(-(t - s.lastT) / cfg.curl.smoothMs) : 1;
          s.lastT = t;
          x.hands.forEach((h, i) => {
            s.ema[i] = s.ema[i] === null ? h.curl : s.ema[i] + a * (h.curl - s.ema[i]);
            s.buf[i].push({ t, v: s.ema[i] });
            while (s.buf[i].length && s.buf[i][0].t < t - g.window) s.buf[i].shift();
          });
        }
        const cyc = s.buf.map((b) => cycles(b, g.minAmplitude));
        const n = Math.min(...cyc.map((c) => c.length));
        let inStep = n >= g.cycles;
        for (let k = 1; inStep && k <= g.cycles; k++) inStep = Math.abs(cyc[0][cyc[0].length - k].peakT - cyc[1][cyc[1].length - k].peakT) <= cfg.motion.inStepMs;
        /* On: the cycles just counted. Kept: while a hand still opens and
           closes, so a slow kneading pace does not blink it off. */
        const newest = Math.max(-Infinity, ...cyc.flat().map((c) => c.t));
        if (s.on) s.on = s.buf.some((b) => range(b, t - cfg.motion.keepMs) >= g.minAmplitude);
        else s.on = inStep && t - newest <= cfg.motion.keepMs;
        if (!active && s.on) active = g.id;
        const swing = Math.min(...s.buf.map((b) => (b.length ? Math.max(...b.map((p) => p.v)) - Math.min(...b.map((p) => p.v)) : 0)));
        if (!status) status = why || `${g.emoji} cycles ${n}/${g.cycles} · swing ${swing.toFixed(2)} / ${g.minAmplitude.toFixed(2)}`;
      }
      return { active, status };
    },
    reset() { for (const s of st.values()) { clear(s); s.lastT = -Infinity; } }
  };
}

/* Enrolling a motion: clips is a list of [{ t, frame }] lists. It measures
   every cycle at a small probe swing, sets minAmplitude to half the median
   swing, counts the cycles again at that, and takes the placement box from
   where the hands were, widened. Smoothing as on the page. */
export function enrollMotion({ clips }, cfg = CONFIG) {
  const per = clips.map((frames) => {
    const sig = [[], []], pos = [];
    let ema = [null, null], last = null, valid = 0;
    for (const { t, frame } of frames) {
      const x = curls(frame, cfg);
      if (!x.ok) { if (last !== null && t - last > cfg.graceMs) ema = [null, null]; continue; }
      const a = last === null ? 1 : 1 - Math.exp(-(t - last) / cfg.curl.smoothMs);
      last = t; valid++;
      x.hands.forEach((h, i) => { ema[i] = ema[i] === null ? h.curl : ema[i] + a * (h.curl - ema[i]); sig[i].push({ t, v: ema[i] }); pos.push(h); });
    }
    return { frames: frames.length, valid, sig, pos, probe: sig.map((s) => cycles(s, cfg.motion.probeAmp)) };
  });
  const swings = per.flatMap((p) => p.probe.flat().map((c) => c.swing)).sort((a, b) => a - b);
  if (!swings.length) return { error: "no open-close cycle found in any clip", per };
  const median = swings[Math.floor(swings.length / 2)];
  const minAmplitude = median / 2;
  per.forEach((p) => { p.cycles = p.sig.map((s) => cycles(s, minAmplitude)); });
  const P = per.flatMap((p) => p.pos);
  const w = cfg.motion.widen, xs = Math.max(...P.map((h) => Math.abs(h.x))), y0 = Math.min(...P.map((h) => h.y)), y1 = Math.max(...P.map((h) => h.y));
  const placement = { x: xs * (1 + w), yMin: y0 - ((y1 - y0) * w) / 2, yMax: y1 + ((y1 - y0) * w) / 2 };
  return { minAmplitude, median, swings, placement, per };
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
