/* Builds frames.json, the gesture suite's landmark fixtures, from a dump
 * of raccoon_paws.mov and one of cat_paws.mov, written by the enroll script:
 *
 *   node personal-agent/scripts/gesture-enroll.mjs --id raccoon --video \
 *     personal-agent/import/gesture/raccoon_paws.mov --dry --dump /tmp/raw.json
 *   node personal-agent/scripts/gesture-enroll.mjs --kind motion --id cat --video \
 *     personal-agent/import/gesture/cat_paws.mov --dry --dump /tmp/cat.json
 *   and the same --kind motion --dry --dump for squid_alive.mov and
 *   octopus_still.mov, each as recorded and flipped left to right
 *   (ffmpeg -vf hflip: the other hand), then
 *   node personal-agent/scripts/tests/fixtures/gesture/make.mjs /tmp/raw.json /tmp/cat.json \
 *     /tmp/squid.json /tmp/squid_mirror.json /tmp/octopus.json /tmp/octopus_mirror.json
 *
 * What each fixture is:
 *   held    recorded: the held paws, frames 91-103 (the part enrolled)
 *   still   recorded: the stillest closed paws, frames 96-100 and back to 97,
 *           looping without a jump: both hands held still, closed
 *   unseen  recorded: another paws hold of the clip, frames 68-74, not enrolled
 *   open    recorded: two open palms by the face, frames 58-64, 78-86, 106-114
 *   one     recorded: one hand in view, frames 10, 42, 43, 132
 *   noface  derived:  the held frames with the face box taken away
 *   away    derived:  the held frames, each hand moved 1.3 face widths out from the face
 *   below   derived:  the held frames, both hands moved 1.4 face widths down, under the chin
 *   fists   made:     open palms with every finger bent shut, held, a little jitter
 *   heart   made:     fingers curved, thumbs straight, the hands together under the face
 *   none    nothing in view
 *   motion  recorded: both hands opening and closing by the face, frames 44-131
 *   onehand derived:  the motion with the right hand held open (frame 82's)
 *   far     derived:  the motion, each hand moved 1.3 face widths out from the face
 *   cat     recorded: cat_paws.mov, frames 90-239 (3-8s): palms to the camera,
 *           fingers folding down at the knuckles and up again
 *   catStill recorded: cat_paws.mov frames 36-40 and back to 37: both palms
 *           to the camera, fingers spread and upright, held still
 *   catOneHand derived: the cat, with the right hand held still (frame 36's)
 *   squid   recorded: squid_alive.mov frames 30-150 (1-5s): one hand, the right,
 *           fingers drooping sideways and down, wriggling
 *   squidLeft recorded: the same frames of the clip flipped: a left hand
 *   octopus recorded: octopus_still.mov frames 135-194 (4.5-6.5s): one hand,
 *           the right, fingers up and together, held still
 *   octopusLeft recorded: the same frames of the clip flipped: a left hand
 * Each fixture plays at 30 frames a second, as recorded.
 * The clip itself stays out of the repo; these are points, not pictures.
 */
import { readFileSync, writeFileSync } from "node:fs";
const D = JSON.parse(readFileSync(process.argv[2], "utf8")).clip.map((x) => x.frame);
const K = JSON.parse(readFileSync(process.argv[3], "utf8")).clips[0].map((x) => x.frame);
const [SQ, SQM, OC, OCM] = process.argv.slice(4, 8).map((f) => JSON.parse(readFileSync(f, "utf8")).clips[0].map((x) => x.frame));
const R = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const C = (o) => JSON.parse(JSON.stringify(o));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const P = (p) => ({ x: r4(p.x), y: r4(p.y), z: r4(p.z) });
const clean = (f) => ({ aspect: r4(f.aspect), landmarks: f.landmarks.map((h) => h.map(P)), worldLandmarks: f.worldLandmarks.map((h) => h.map(P)), faces: f.faces.map((b) => ({ x: r4(b.x), y: r4(b.y), w: r4(b.w), h: r4(b.h) })) });
const cx = (h) => h.reduce((a, p) => a + p.x, 0) / h.length;

/* Move a hand's image points, in face widths. */
function shift(f, i, dxFw, dyFw) {
  const fw = f.faces[0].w;
  f.landmarks[i] = f.landmarks[i].map((p) => ({ ...p, x: p.x + dxFw * fw, y: p.y + (dyFw * fw) / f.aspect }));
}
const side = (f) => (cx(f.landmarks[0]) <= cx(f.landmarks[1]) ? [0, 1] : [1, 0]);

/* ---- bending fingers, in a hand's world points ---- */
const v = (a, b) => [b.x - a.x, b.y - a.y, b.z - a.z];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function rot(p, c, k, ang) {   // Rodrigues, about axis k through c
  const q = [p.x - c.x, p.y - c.y, p.z - c.z], co = Math.cos(ang), si = Math.sin(ang), kq = crs(k, q), kd = dt(k, q);
  return { x: c.x + q[0] * co + kq[0] * si + k[0] * kd * (1 - co), y: c.y + q[1] * co + kq[1] * si + k[1] * kd * (1 - co), z: c.z + q[2] * co + kq[2] * si + k[2] * kd * (1 - co) };
}
/* The palm side of a hand: where its fingertips go in a real paws frame. */
function palmSide(w, pawsW) {
  const n = nrm(crs(v(w[0], w[5]), v(w[0], w[17])));
  const pn = nrm(crs(v(pawsW[0], pawsW[5]), v(pawsW[0], pawsW[17])));
  const s = [8, 12, 16, 20].reduce((a, t) => a + dt(v(pawsW[t - 3], pawsW[t]), pn), 0) > 0 ? 1 : -1;
  return n.map((x) => x * s);
}
/* Bend one finger chain [mcp, pip, dip, tip] by three angles, toward the palm. */
function bend(w, chain, angs, palm) {
  for (let j = 0; j < 3; j++) {
    const c = w[chain[j]], seg = v(c, w[chain[j + 1]]);
    const k = nrm(crs(seg, palm));
    for (let q = j + 1; q < 4; q++) w[chain[q]] = rot(w[chain[q]], c, k, angs[j]);
  }
}
/* Image points again from the bent world points, about the wrist. */
function reimage(f, i) {
  const lm = f.landmarks[i], w = f.worldLandmarks[i];
  const k = Math.hypot(lm[9].x - lm[0].x, (lm[9].y - lm[0].y) * f.aspect) / Math.hypot(w[9].x - w[0].x, w[9].y - w[0].y);
  f.landmarks[i] = w.map((p, j) => ({ x: lm[0].x + (p.x - w[0].x) * k, y: lm[0].y + ((p.y - w[0].y) * k) / f.aspect, z: lm[j].z }));
}
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]], THUMB = [1, 2, 3, 4];
const deg = (d) => (d * Math.PI) / 180;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const jitter = (f, a) => { f.worldLandmarks = f.worldLandmarks.map((h) => h.map((p) => ({ x: p.x + a * rnd(), y: p.y + a * rnd(), z: p.z + a * rnd() }))); f.landmarks = f.landmarks.map((h) => h.map((p) => ({ ...p, x: p.x + a * rnd(), y: p.y + a * rnd() }))); return f; };

const paws = D[95];
function made(base, fingerAngs, thumbAngs, after) {
  const f = C(base), ps = side(paws);
  side(f).forEach((i, s) => {
    const palm = palmSide(f.worldLandmarks[i], paws.worldLandmarks[ps[s]]);
    for (const ch of FINGERS) bend(f.worldLandmarks[i], ch, fingerAngs.map(deg), palm);
    if (thumbAngs) bend(f.worldLandmarks[i], THUMB, thumbAngs.map(deg), palm);
    reimage(f, i);
  });
  if (after) after(f);
  return f;
}
const fist = made(D[82], [85, 100, 60], [10, 40, 30]);
const heart = made(D[82], [55, 60, 30], null, (f) => {
  /* The two hands meet under the face: index tips together, a face width down. */
  const fc = f.faces[0].x + f.faces[0].w / 2, [l, r] = side(f);
  shift(f, l, (fc - 0.01 - f.landmarks[l][8].x) / f.faces[0].w, 1.6);
  shift(f, r, (fc + 0.01 - f.landmarks[r][8].x) / f.faces[0].w, 1.6);
});

const held = R(91, 103).map((i) => D[i]);
const out = {
  note: "See make.mjs: recorded, derived and made fixtures, from raccoon_paws.mov, cat_paws.mov, squid_alive.mov and octopus_still.mov (Dec 16, not committed).",
  held: held.map(clean),
  still: [...R(96, 100), ...R(97, 99).reverse()].map((i) => clean(D[i])),
  unseen: R(68, 74).map((i) => clean(D[i])),
  open: [...R(58, 64), ...R(78, 86), ...R(106, 114)].map((i) => clean(D[i])),
  one: [10, 42, 43, 132].map((i) => clean(D[i])),
  noface: held.map((f) => clean({ ...f, faces: [] })),
  away: held.map((f) => { const g = C(f), [l, r] = side(g); shift(g, l, -1.3, 0); shift(g, r, 1.3, 0); return clean(g); }),
  below: held.map((f) => { const g = C(f); shift(g, 0, 0, 1.4); shift(g, 1, 0, 1.4); return clean(g); }),
  fists: R(1, 20).map(() => clean(jitter(C(fist), 0.002))),
  heart: R(1, 13).map(() => clean(jitter(C(heart), 0.002))),
  motion: R(44, 131).map((i) => clean(D[i])),
  onehand: R(44, 131).map((i) => { const g = C(D[i]), [, r] = side(g), [, r0] = side(D[82]); g.worldLandmarks[r] = C(D[82].worldLandmarks[r0]); g.landmarks[r] = C(D[82].landmarks[r0]); return clean(g); }),
  far: R(44, 131).map((i) => { const g = C(D[i]), [l, r] = side(g); shift(g, l, -1.3, 0); shift(g, r, 1.3, 0); return clean(g); }),
  cat: R(90, 239).map((i) => clean(K[i])),
  catStill: [...R(36, 40), ...R(37, 39).reverse()].map((i) => clean(K[i])),
  catOneHand: R(90, 239).map((i) => { const g = C(K[i]); if (g.landmarks.length !== 2) return clean(g); const [, r] = side(g), [, r0] = side(K[36]); g.worldLandmarks[r] = C(K[36].worldLandmarks[r0]); g.landmarks[r] = C(K[36].landmarks[r0]); return clean(g); }),
  squid: R(30, 150).map((i) => clean(SQ[i])),
  squidLeft: R(30, 150).map((i) => clean(SQM[i])),
  octopus: R(135, 194).map((i) => clean(OC[i])),
  octopusLeft: R(135, 194).map((i) => clean(OCM[i])),
  none: [{ aspect: r4(D[0].aspect), landmarks: [], worldLandmarks: [], faces: D[20].faces.map((b) => ({ x: r4(b.x), y: r4(b.y), w: r4(b.w), h: r4(b.h) })) }]
};
writeFileSync(new URL("./frames.json", import.meta.url), JSON.stringify(out));
console.log(Object.entries(out).filter(([k]) => k !== "note").map(([k, a]) => `${k} ${a.length}`).join(", "));
