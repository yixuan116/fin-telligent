/**
 * 🪄 gesture rules: pure functions over a HandLandmarker result, with no
 * DOM and no camera, so the tests can feed them recorded landmarks.
 *
 * A result is what HandLandmarker.detectForVideo returns:
 *   { landmarks: [[{x,y,z} x21], ...], handedness: [[{categoryName}], ...] }
 */

/* Every threshold of every rule, in one place. */
export const CONFIG = {
  pipMaxAngle: 150,   // a finger is curled when MCP-PIP-TIP is below this, in degrees
  minCurled: 3,       // of index, middle, ring, pinky
  minWristGap: 0.15,  // horizontal distance between the two wrists, normalized
  holdMs: 500,        // the rule must hold this long before it triggers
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

/* The hands of a result, each with its side. */
function hands(res) {
  const L = (res && res.landmarks) || [];
  return L.map((lm, i) => ({ lm, side: res.handedness && res.handedness[i] && res.handedness[i][0] ? res.handedness[i][0].categoryName : "" }));
}

/* 🦝 raccoon paws, one frame: rules a to c. */
export function raccoonPaws(res, cfg = CONFIG) {
  const H = hands(res);
  if (H.length !== 2) return false;
  const sides = H.map((h) => h.side).sort().join();
  if (sides !== "Left,Right") return false;
  if (!H.every((h) => curledCount(h.lm, cfg) >= cfg.minCurled)) return false;
  return Math.abs(H[0].lm[WRIST].x - H[1].lm[WRIST].x) > cfg.minWristGap;
}

/* Gesture to image. More pairs go here; the first that is held wins. */
export const PAIRS = [
  { id: "raccoon-paws", emoji: "🦝", image: "/gesture/raccoon_rose.jpg", rule: raccoonPaws }
];

/* Rule d: a pair is active once its rule has held for holdMs without a
   break. step(result, t) returns the active pair, or null. */
export function tracker(pairs = PAIRS, cfg = CONFIG) {
  const since = new Map();
  return {
    step(res, t) {
      let active = null;
      for (const p of pairs) {
        if (p.rule(res, cfg)) {
          if (!since.has(p.id)) since.set(p.id, t);
          if (!active && t - since.get(p.id) >= cfg.holdMs) active = p;
        } else since.delete(p.id);
      }
      return active;
    },
    reset() { since.clear(); }
  };
}
