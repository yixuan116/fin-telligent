/**
 * 🪄 gesture rules: pure functions over a HandLandmarker result, with no
 * DOM and no camera, so the tests can feed them recorded landmarks.
 *
 * A result is what HandLandmarker.detectForVideo returns:
 *   { landmarks: [[{x,y,z} x21], ...], worldLandmarks: [[{x,y,z} x21], ...], handedness }
 * landmarks are image points, normalized; worldLandmarks are the same
 * points in metres around the hand. Handedness is not used: a mirrored
 * front camera can label both hands alike, so the two are told apart by
 * where their wrists are in the image.
 */

/* Every threshold of every rule, in one place. */
export const CONFIG = {
  /* A finger is curled when MCP-PIP-TIP, in 3D (worldLandmarks), is below
     this, in degrees. On personal-agent/import/gesture/raccoon_paws.mov
     (Dec 16): 164 passes 87% of the paws frames, 166 97%, 168 100%; open
     palms start to pass at 169. */
  pipMaxAngle: 166,
  minCurled: 3,       // of index, middle, ring, pinky
  minWristGap: 0.15,  // horizontal distance between the two wrists, normalized
  holdMs: 500,        // the rule must hold this long before it triggers
  graceMs: 250,       // failed frames for up to this long neither reset the hold nor end it
  fadeInMs: 200,
  lingerMs: 1500,     // the image stays this long after the gesture ends
  fadeOutMs: 400,
  numHands: 2,
  vision: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0",
  model: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
};

/* MCP, PIP, TIP of index, middle, ring, pinky. */
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const WRIST = 0;

/* The angle at b, in degrees, of a-b-c. */
export function angle(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
  const v = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const n = Math.hypot(...u) * Math.hypot(...v);
  if (!n) return 180;
  return (Math.acos(Math.max(-1, Math.min(1, dot / n))) * 180) / Math.PI;
}

export function curledCount(hand, cfg = CONFIG) {
  return FINGERS.filter(([m, p, t]) => angle(hand[m], hand[p], hand[t]) < cfg.pipMaxAngle).length;
}

/* The hands of a result, left to right in the image by wrist x, each
   with its image points and its 3D points. */
function hands(res) {
  const L = (res && res.landmarks) || [], W = (res && res.worldLandmarks) || [];
  return L.map((lm, i) => ({ lm, world: W[i] && W[i].length ? W[i] : lm })).sort((a, b) => a.lm[WRIST].x - b.lm[WRIST].x);
}

/* 🦝 raccoon paws, one frame: rules a to c, and what each found. */
export function pawsCheck(res, cfg = CONFIG) {
  const H = hands(res);
  const out = { hands: H.length, curl: [], gap: null, ok: false };
  if (H.length !== 2) return out;
  out.curl = H.map((h) => curledCount(h.world, cfg));
  out.gap = H[1].lm[WRIST].x - H[0].lm[WRIST].x;
  out.ok = out.curl.every((c) => c >= cfg.minCurled) && out.gap > cfg.minWristGap;
  return out;
}
export const raccoonPaws = (res, cfg = CONFIG) => pawsCheck(res, cfg).ok;

/* The live reason, for tuning: "2 hands · curl 3/4, 1/4". */
export function pawsWhy(res, cfg = CONFIG) {
  const c = pawsCheck(res, cfg);
  if (c.hands !== 2) return c.hands === 1 ? "1 hand" : `${c.hands} hands`;
  return `2 hands · curl ${c.curl.map((n) => n + "/4").join(", ")}` + (c.gap > cfg.minWristGap ? "" : ` · wrists ${c.gap.toFixed(2)}`);
}

/* Gesture to image. More pairs go here; the first that is held wins. */
export const PAIRS = [
  { id: "raccoon-paws", emoji: "🦝", image: "/gesture/raccoon_rose.jpg", rule: raccoonPaws, why: pawsWhy }
];

/* Rule d: a pair is active once its rule has held for holdMs, and stays
   active until it has failed for longer than graceMs; a gap that short
   neither resets the hold nor ends it. step(result, t) returns the active
   pair, or null. */
export function tracker(pairs = PAIRS, cfg = CONFIG) {
  const runs = new Map();   // pair id -> { since, lastOk }
  return {
    step(res, t) {
      let active = null;
      for (const p of pairs) {
        let r = runs.get(p.id);
        if (p.rule(res, cfg)) {
          if (!r || t - r.lastOk > cfg.graceMs) runs.set(p.id, (r = { since: t, lastOk: t }));
          else r.lastOk = t;
        } else if (r && t - r.lastOk > cfg.graceMs) { runs.delete(p.id); r = null; }
        if (!active && r && r.lastOk - r.since >= cfg.holdMs) active = p;
      }
      return active;
    },
    reset() { runs.clear(); }
  };
}
