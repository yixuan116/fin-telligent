/* 🪄 Enroll a gesture from a clip: one clip and one image make a new one.
 *
 * A motion (open and close, open and close):
 *   node personal-agent/scripts/gesture-enroll.mjs --kind motion --id raccoon --emoji 🦝 \
 *     --image raccoon_rose.jpg --video personal-agent/import/gesture/raccoon_paws.mov [--video clip2.mov] [--from 3]
 * reads each hand's openness (fingertips to thumb tip) and fold (fingertips
 * to wrist) in each clip, keeps the one that swings most, counts its
 * open-closed-open swings and sets minAmplitude to 40% of the median
 * swing. Then the direction (wrist to middle MCP): the bound on its angle
 * from up or its depth that best tells this clip from the other enrolled
 * motions' clips, from the direction trace each gesture's file keeps. So
 * enrolling one motion can call for re-enrolling another, to set its own
 * direction against the new one. --from (seconds) skips the clip's start.
 * Hands only: no face, no position.
 *
 * One hand (--hands 1), either hand: a gesture made with one hand only,
 * matched only with exactly one hand in view. --mirror reads every clip
 * also flipped left to right, as the other hand would make it, and checks
 * both. A motion is the wiggle: the fingertips moving against each other.
 *   node personal-agent/scripts/gesture-enroll.mjs --hands 1 --kind motion --id squid --emoji 🦑 \
 *     --video personal-agent/import/gesture/squid_alive.mov --mirror
 * A pose is held still, its fingers' direction part of its features:
 *   node personal-agent/scripts/gesture-enroll.mjs --hands 1 --id octopus --emoji 🐙 \
 *     --video personal-agent/import/gesture/octopus_still.mov --start 4.5 --end 6.5 --mirror \
 *     [--negatives personal-agent/import/gesture/squid_alive.mov]
 * Either kind is told from the other one-hand gestures by the traces their
 * files keep (finger direction and wiggle per frame), so enrolling one can
 * call for re-enrolling the other. With no --image the animal shows as
 * its emoji; an existing entry's motion ("still" or "alive") is kept, or
 * --motion sets it.
 *
 * A pose (held still), the default kind:
 *   node personal-agent/scripts/gesture-enroll.mjs --id raccoon --emoji 🦝 \
 *     --image raccoon_rose.jpg --video personal-agent/import/gesture/raccoon_paws.mov \
 *     [--start 2.55 --end 3.85] [--negatives personal-agent/import/gesture/not_raccoon.mov]
 *     [--dry] [--dump frames.json]
 *
 * --start and --end (seconds) take only that part of the clip: the held
 * part's surroundings become its negatives, so a clip that holds the pose
 * more than once must be cut to one hold.
 *
 * The clip's frames go through the page's own two models (HandLandmarker,
 * FaceDetector), in headless Chrome with a profile of its own, deleted
 * after; nothing leaves this machine but the model downloads. Features,
 * the held part and the threshold come from gesture/features.js, the
 * module the page uses. Writes gesture/gestures/<id>.json and lists it in
 * gesture/gestures/index.json, unless --dry. --dump writes every frame the
 * models saw, for test fixtures. Needs ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./cdp.mjs";
import { CONFIG, enroll, enrollMotion, enrollWiggle, trace1, quant } from "../gesture/features.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const GESTURE = resolve(HERE, "../gesture"), LIB = join(GESTURE, "gestures");

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith("--")) continue;
  const k = a.slice(2), v = process.argv[i + 1];
  const val = v === undefined || v.startsWith("--") ? true : (i++, v);
  if (k === "video") (args.videos = args.videos || []).push(val); else args[k] = val;
}
const fail = (m) => { console.error(m); process.exit(1); };
args.video = args.videos && args.videos[0];
const kind = args.kind || "pose";
if (!["pose", "motion"].includes(kind)) fail("--kind: pose or motion");
for (const k of ["id", "video"]) if (!args[k]) fail(`--${k} is needed`);
for (const v of args.videos) if (!existsSync(v)) fail(`no such clip: ${v}`);
const ONE = String(args.hands) === "1";
if (args.hands !== undefined && !ONE && String(args.hands) !== "2") fail("--hands: 1 or 2");
if (!args.dry && (!args.emoji || (!args.image && !ONE))) fail(ONE ? "--emoji is needed (or --dry)" : "--emoji and --image are needed (or --dry)");
if (!/^[a-z0-9-]+$/.test(args.id)) fail("--id: lower-case letters, digits and dashes");
if (!existsSync(args.video)) fail(`no such clip: ${args.video}`);
if (args.image && args.image !== true && !args.dry && !existsSync(join(GESTURE, args.image))) fail(`no such image in personal-agent/gesture/: ${args.image}`);
const negPath = args.negatives && existsSync(args.negatives) ? args.negatives : null;
if (args.negatives && !negPath) console.log(`no negatives clip at ${args.negatives}: going on without it`);

/* ---- the models over every frame of a clip ---- */
const PAGE = `<!DOCTYPE html><html><body><script type="module">
import { CONFIG } from "/gesture/features.js";
window.out = null;
try {
  const { FilesetResolver, HandLandmarker, FaceDetector } = await import(CONFIG.vision + "/vision_bundle.mjs");
  const files = await FilesetResolver.forVisionTasks(CONFIG.vision + "/wasm");
  const make = async (K, o) => { try { return await K.createFromOptions(files, { ...o, baseOptions: { ...o.baseOptions, delegate: "GPU" } }); } catch (e) { return await K.createFromOptions(files, { ...o, baseOptions: { ...o.baseOptions, delegate: "CPU" } }); } };
  const hands = await make(HandLandmarker, { baseOptions: { modelAssetPath: CONFIG.handModel }, runningMode: "VIDEO", numHands: CONFIG.numHands });
  const faces = await make(FaceDetector, { baseOptions: { modelAssetPath: CONFIG.faceModel }, runningMode: "VIDEO" });
  const { n, fps } = await (await fetch("/meta")).json();
  const frames = [];
  for (let i = 1; i <= n; i++) {
    const img = new Image(); img.src = "/f/" + String(i).padStart(4, "0") + ".jpg"; await img.decode();
    const t = (i - 1) * 1000 / fps, W = img.naturalWidth, H = img.naturalHeight;
    const h = hands.detectForVideo(img, t + 1), f = faces.detectForVideo(img, t + 1);
    const r4 = (v) => Math.round(v * 1e4) / 1e4, P = (p) => ({ x: r4(p.x), y: r4(p.y), z: r4(p.z) });
    frames.push({ t: Math.round(t), frame: { aspect: H / W, landmarks: h.landmarks.map((l) => l.map(P)), worldLandmarks: h.worldLandmarks.map((l) => l.map(P)),
      faces: f.detections.map((d) => ({ x: r4(d.boundingBox.originX / W), y: r4(d.boundingBox.originY / H), w: r4(d.boundingBox.width / W), h: r4(d.boundingBox.height / H) })) } });
  }
  window.out = JSON.stringify(frames);
} catch (e) { window.out = JSON.stringify({ error: String((e && e.stack) || e) }); }
</script></body></html>`;

async function framesOf(video, cut = [], vf = null) {
  const dir = mkdtempSync(join(tmpdir(), "gesture-enroll-"));
  try {
    const probe = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=r_frame_rate", "-of", "csv=p=0", video], { encoding: "utf8" }).trim();
    const [a, b] = probe.split("/").map(Number), fps = b ? a / b : a || 30;
    execFileSync("ffmpeg", ["-v", "error", ...cut, "-i", video, ...(vf ? ["-vf", vf] : []), "-vsync", "0", "-q:v", "2", join(dir, "%04d.jpg")]);
    const n = readdirSync(dir).filter((f) => f.endsWith(".jpg")).length;
    const types = { ".js": "text/javascript", ".mjs": "text/javascript", ".jpg": "image/jpeg", ".wasm": "application/wasm" };
    const server = createServer((req, res) => {
      const u = new URL(req.url, "http://x");
      let file = null;
      if (u.pathname === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(PAGE); }
      if (u.pathname === "/meta") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ n, fps })); }
      if (/^\/f\/\d{4}\.jpg$/.test(u.pathname)) file = join(dir, u.pathname.slice(3));
      if (u.pathname === "/gesture/features.js") file = join(GESTURE, "features.js");
      /* The models, from the page's own copy of them. */
      if (/^\/gesture\/vendor\/[\w.\/-]+$/.test(u.pathname) && !u.pathname.includes("..")) file = join(GESTURE, u.pathname.slice("/gesture/".length));
      if (!file || !existsSync(file)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
      res.end(readFileSync(file));
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const prof = mkdtempSync(join(tmpdir(), "gesture-enroll-chrome-"));
    const b2 = await launch(prof);
    try {
      const p = await b2.page(`http://127.0.0.1:${server.address().port}/`);
      for (let i = 0; i < 1200; i++) {
        const o = await p.eval("window.out");
        if (o) { const v = JSON.parse(o); if (v.error) throw new Error(v.error); return { fps, frames: v }; }
        await new Promise((r) => setTimeout(r, 250));
      }
      throw new Error("the models did not finish in 5 minutes");
    } finally { await b2.close(); rmSync(prof, { recursive: true, force: true }); server.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/* ---- one hand ---- */
if (ONE) {
  const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
  for (const k of ["start", "end"]) if (args[k] !== undefined && !(+args[k] >= 0)) fail(`--${k}: seconds`);
  const cut = [...(args.start !== undefined ? ["-ss", String(+args.start)] : []), ...(args.end !== undefined ? ["-to", String(+args.end)] : [])];
  const span = cut.length ? ` ${args.start ?? 0}-${args.end ?? "end"}s` : "";
  /* Every clip as recorded and, with --mirror, flipped. */
  const read = async (list, cut = []) => {
    const out = [];
    for (const v of list) for (const flip of args.mirror ? [false, true] : [false]) {
      const name = v.split("/").pop() + (cut.length ? span : "") + (flip ? " mirrored" : "");
      console.log(`reading ${name}`);
      out.push({ name, ...(await framesOf(v, cut, flip ? "hflip" : null)) });
    }
    return out;
  };
  const clips = await read(args.videos, cut);
  if (args.dump) writeFileSync(args.dump, JSON.stringify({ clips: clips.map((c) => c.frames) }));
  const index = existsSync(join(LIB, "index.json")) ? JSON.parse(readFileSync(join(LIB, "index.json"), "utf8")) : [];
  const old = existsSync(join(LIB, `${args.id}.json`)) ? JSON.parse(readFileSync(join(LIB, `${args.id}.json`), "utf8")) : {};
  const others = index.filter((f) => f !== `${args.id}.json`).map((f) => JSON.parse(readFileSync(join(LIB, f), "utf8")))
    .filter((g) => g.hands === 1 && g.enrolled && g.enrolled.trace1).map((g) => ({ id: g.id, emoji: g.emoji, from: g.enrolled.from, trace: g.enrolled.trace1 }));
  const q3 = (a) => a.length ? `${r2(quant(a, 0.05))} / ${r2(quant(a, 0.5))} / ${r2(quant(a, 0.95))}` : "none";
  const show = (name, tr) => console.log(`  ${name}: ${tr.length} frames with exactly one hand; wiggle (p5 / median / p95) ${q3(tr.map((x) => x[2]).filter((v) => v !== null))}; finger direction from up ${q3(tr.map((x) => x[1]))}°`);
  const base = { id: args.id, emoji: args.emoji, ...(args.image && args.image !== true ? { image: args.image } : {}), motion: args.motion || old.motion || "still" };
  let g;
  if (kind === "motion") {
    const r = enrollWiggle({ clips: clips.map((c) => c.frames), others });
    clips.forEach((c, i) => { console.log(`${c.name}: ${c.frames.length} frames`); show("this clip", r.traces[i]); });
    others.forEach((o) => show(`${o.emoji} ${[].concat(o.from).join(", ")}`, o.trace));
    if (r.median !== undefined) console.log(`wiggle measured: median ${r2(r.median)}, 10th percentile ${r2(r.p10)}` + (r.op95 !== null ? `; the others' 95th percentile ${r2(r.op95)}` : ""));
    if (r.minWiggle !== undefined) console.log(`chosen: minWiggle ${r.minWiggle} (${r.op95 !== null ? "halfway between the others' 95th percentile and its 10th" : Math.round(CONFIG.one.ampShare * 100) + "% of the median"}); shows after ${CONFIG.one.onMs}ms with it on ${Math.round(CONFIG.one.share * 100)}% of frames`);
    if (r.dirPick) { const [k] = Object.keys(r.dirPick.cond); console.log(`direction chosen: ${k} ${r.dirPick.cond[k]}°: ≥ ${Math.round(r.dirPick.ownMin * 100)}% of frames in each of its ${r.windows} windows, ≤ ${Math.round(r.dirPick.otherMax * 100)}% in any of the others'; needs ${Math.round(r.direction.share * 100)}%`); }
    else console.log("direction: no other one-hand gesture with a trace to tell it from; no direction condition");
    if (r.error) fail("not enrolled: " + r.error);
    g = { ...base, kind: "motion", hands: 1, signal: "wiggle", onMs: CONFIG.one.onMs, minWiggle: r.minWiggle, ...(r.direction ? { direction: r.direction } : {}),
      enrolled: { from: clips.map((c) => c.name), oneHandFrames: r.per.map((p) => p.one), medianWiggle: r2(r.median), trace1: r.traces.flatMap((t, i) => t.map((x) => [x[0] + i * 1e6, x[1], x[2]])) } };
  } else {
    const neg = args.negatives ? await read([args.negatives].filter((v) => existsSync(v))) : [];
    /* The clips one after another, far apart in time, so no hold runs across two. */
    const frames = clips.flatMap((c, i) => c.frames.map((x) => ({ t: x.t + i * 1e6, frame: x.frame })));
    const negFrames = neg.flatMap((c) => c.frames.map((x) => x.frame));
    const r = enroll({ frames, negFrames, one: true });
    const tr = clips.map((c) => trace1(c.frames));
    clips.forEach((c, i) => {
      const own = r.heldRuns ? r.heldRuns.filter(([a]) => a >= i * 1e6 && a < (i + 1) * 1e6).map(([a, b]) => `${((a - i * 1e6) / 1000).toFixed(2)}-${((b - i * 1e6) / 1000).toFixed(2)}s`) : [];
      console.log(`${c.name}: ${c.frames.length} frames; hold stretch ${own.join(", ") || "none"} (from the cut's start: the cut is the hold)`);
      show("this clip", tr[i]);
    });
    others.forEach((o) => show(`${o.emoji} ${[].concat(o.from).join(", ")}`, o.trace));
    if (neg.length) console.log(`negatives: ${neg.map((c) => c.name).join(", ")}`);
    console.log(`held part: ${r.held || 0} frames`);
    if (r.threshold !== undefined) console.log(`threshold ${r.threshold.toFixed(3)}: accepts ${(r.acc * 100).toFixed(1)}% of held frames (leave-one-out), rejects ${(r.rej * 100).toFixed(1)}% of ${r.negCount} negative frames; room up to ${Number.isFinite(r.most) ? r.most.toFixed(3) : "any"}`);
    if (r.error) fail("not enrolled: " + r.error);
    /* Its wiggle while held, and the others': maxWiggle halfway between. */
    const heldT = new Set(r.heldRuns.flatMap(([a, b]) => frames.filter((x) => x.t >= a && x.t <= b).map((x) => x.t)));
    const heldW = tr.flatMap((t, i) => t.filter((x) => heldT.has(x[0] + i * 1e6) && x[2] !== null).map((x) => x[2]));
    const othW = others.flatMap((o) => o.trace.map((x) => x[2]).filter((v) => v !== null));
    const hp95 = quant(heldW, 0.95), op10 = othW.length ? quant(othW, 0.1) : null;
    const maxWiggle = r2(op10 !== null ? (hp95 + op10) / 2 : hp95 * 2);
    console.log(`wiggle while held: p95 ${r2(hp95)}` + (op10 !== null ? `; the others' 10th percentile ${r2(op10)}` : "") + `; chosen: maxWiggle ${maxWiggle}; hold ${old.holdMs || CONFIG.one.holdMs}ms`);
    if (op10 !== null && hp95 >= op10) fail("not enrolled: the wiggle cannot tell its hold from the others");
    g = { ...base, kind: "pose", hands: 1, holdMs: old.holdMs || CONFIG.one.holdMs, threshold: r3(r.threshold), maxWiggle, templates: r.templates.map((f) => f.map(r3)), negatives: r.negatives.map((f) => f.map(r3)),
      enrolled: { from: clips.map((c) => c.name), negatives: neg.map((c) => c.name), held: r.held, accept: r3(r.acc), reject: r3(r.rej), oneHandFrames: tr.map((t) => t.length), trace1: tr.flatMap((t, i) => t.map((x) => [x[0] + i * 1e6, x[1], x[2]])) } };
  }
  if (args.dry) { console.log("--dry: nothing written"); process.exit(0); }
  writeFileSync(join(LIB, `${args.id}.json`), JSON.stringify(g) + "\n");
  if (!index.includes(`${args.id}.json`)) index.push(`${args.id}.json`);
  writeFileSync(join(LIB, "index.json"), JSON.stringify(index, null, 1) + "\n");
  console.log(`wrote personal-agent/gesture/gestures/${args.id}.json`);
  process.exit(0);
}

/* ---- enroll a motion ---- */
if (kind === "motion") {
  if (args.from !== undefined && !(+args.from >= 0)) fail("--from: seconds");
  const from = args.from !== undefined ? +args.from * 1000 : 0;
  const clips = [];
  for (const v of args.videos) { console.log(`reading ${v}` + (from ? ` from ${args.from}s` : "")); const c = await framesOf(v); clips.push({ ...c, frames: c.frames.filter((x) => x.t >= from) }); }
  if (args.dump) writeFileSync(args.dump, JSON.stringify({ clips: clips.map((c) => c.frames) }));
  const index = existsSync(join(LIB, "index.json")) ? JSON.parse(readFileSync(join(LIB, "index.json"), "utf8")) : [];
  const others = index.filter((f) => f !== `${args.id}.json`).map((f) => JSON.parse(readFileSync(join(LIB, f), "utf8")))
    .filter((g) => g.kind === "motion" && g.enrolled && g.enrolled.trace).map((g) => ({ id: g.id, emoji: g.emoji, from: g.enrolled.from, trace: g.enrolled.trace }));
  const r = enrollMotion({ clips: clips.map((c) => c.frames), others });
  const r2 = (v) => Math.round(v * 100) / 100, sec = (c) => (c.t / 1000).toFixed(2) + "s";
  console.log(`median swing per signal: ${Object.entries(r.medians).map(([k, v]) => `${k} ${r2(v)}`).join(", ")}; chosen signal: ${r.signal}`);
  r.per.forEach((p, i) => {
    console.log(`${args.videos[i].split("/").pop()}: ${p.frames} frames, ${p.valid} with 2 hands`);
    if (p.cycles) ["left", "right"].forEach((h, k) => console.log(`  ${h} hand: ${p.cycles[k].length} swings of ${r.signal} (${p.cycles[k].map((c) => `${r2(c.swing)} ending ${sec(c)}`).join(", ")})`));
  });
  if (r.error && !r.per[0].cycles) fail("not enrolled: " + r.error);
  console.log(`swing sizes measured: ${r.swings.map(r2).join(", ")}; median ${r2(r.median)}`);
  console.log(`chosen: signal ${r.signal}, minAmplitude ${r2(r.minAmplitude)} (${Math.round(CONFIG.motion.ampShare * 100)}% of the median)`);
  const few = r.per.filter((p) => Math.min(...p.cycles.map((c) => c.length)) < CONFIG.motion.defaults.cycles);
  if (few.length) console.log(`note: ${few.length} clip(s) show fewer than ${CONFIG.motion.defaults.cycles} swings in a hand at that size`);
  /* Direction values, this clip and the others', per hand: p5 / median / p95. */
  const q = (a) => { const s = [...a].sort((x, y) => x - y), at = (p) => s[Math.floor(p * (s.length - 1))]; return `${r2(at(0.05))} / ${r2(at(0.5))} / ${r2(at(0.95))}`; };
  const dirLine = (name, tr) => console.log(`direction, ${name} (${tr.length} frames; p5 / median / p95): angle from up L ${q(tr.map((x) => x[1]))}°, R ${q(tr.map((x) => x[3]))}°; depth L ${q(tr.map((x) => x[2]))}, R ${q(tr.map((x) => x[4]))}`);
  r.traces.forEach((tr, i) => dirLine(`${args.emoji || args.id} ${args.videos[i].split("/").pop()}`, tr));
  others.forEach((o) => dirLine(`${o.emoji} ${[].concat(o.from).join(", ")}`, o.trace));
  if (!others.length) console.log("direction: no other motion with a trace to tell it from; no direction condition");
  else if (r.dirPick) {
    const [k] = Object.keys(r.dirPick.cond);
    console.log(`direction chosen: ${k} ${r.dirPick.cond[k]}: passes on ≥ ${Math.round(r.dirPick.ownMin * 100)}% of frames at each of its ${r.triggers} trigger moments, ≤ ${Math.round(r.dirPick.otherMax * 100)}% in any window of ${r.dirPick.byOther.map((b) => `${b.id} (${Math.round(b.max * 100)}%)`).join(", ")}; needs ${Math.round(r.direction.share * 100)}%`);
  }
  if (r.error) fail("not enrolled: " + r.error);
  if (args.dry) { console.log("--dry: nothing written"); process.exit(0); }
  const g = { id: args.id, emoji: args.emoji, image: args.image, kind: "motion", ...CONFIG.motion.defaults, signal: r.signal, minAmplitude: r2(r.minAmplitude), ...(r.direction ? { direction: r.direction } : {}),
    enrolled: { from: args.videos.map((v) => v.split("/").pop() + (from ? ` from ${args.from}s` : "")), swings: r.per.map((p) => p.cycles.map((c) => c.length)), medianSwing: r2(r.median),
      medians: Object.fromEntries(Object.entries(r.medians).map(([k, v]) => [k, r2(v)])), trace: r.traces.flat() } };
  writeFileSync(join(LIB, `${args.id}.json`), JSON.stringify(g, null, 1).replace(/\[\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+),\n\s+(-?[\d.]+)\n\s+\]/g, "[$1,$2,$3,$4,$5]") + "\n");
  if (!index.includes(`${args.id}.json`)) index.push(`${args.id}.json`);
  writeFileSync(join(LIB, "index.json"), JSON.stringify(index, null, 1) + "\n");
  console.log(`wrote personal-agent/gesture/gestures/${args.id}.json`);
  process.exit(0);
}

/* ---- enroll a pose ---- */
console.log(`reading ${args.video}`);
for (const k of ["start", "end"]) if (args[k] !== undefined && !(+args[k] >= 0)) fail(`--${k}: seconds`);
const cut = [...(args.start !== undefined ? ["-ss", String(+args.start)] : []), ...(args.end !== undefined ? ["-to", String(+args.end)] : [])];
const clip = await framesOf(args.video, cut);
const neg = negPath ? (console.log(`reading ${negPath}`), await framesOf(negPath)) : null;
if (args.dump) writeFileSync(args.dump, JSON.stringify({ clip: clip.frames, negatives: neg ? neg.frames : [] }));
const index = existsSync(join(LIB, "index.json")) ? JSON.parse(readFileSync(join(LIB, "index.json"), "utf8")) : [];
const others = index.filter((f) => f !== `${args.id}.json`).flatMap((f) => JSON.parse(readFileSync(join(LIB, f), "utf8")).templates);
const r = enroll({ frames: clip.frames, negFrames: neg ? neg.frames.map((x) => x.frame) : [], others });
const counted = clip.frames.filter((x) => x.frame.landmarks.length === 2 && x.frame.faces.length === 1).length;
console.log(`${clip.frames.length} frames, ${counted} with 2 hands and 1 face; held part: ${r.held || 0} frames` + (r.heldRuns ? ` (${r.heldRuns.map(([a, b]) => `${(a / 1000).toFixed(2)}-${(b / 1000).toFixed(2)}s`).join(", ")})` : ""));
if (r.threshold !== undefined) {
  console.log(`threshold ${r.threshold.toFixed(3)}: accepts ${(r.acc * 100).toFixed(1)}% of held frames (leave-one-out), rejects ${(r.rej * 100).toFixed(1)}% of ${r.negCount} negative frames`);
  console.log(`room: thresholds up to ${Number.isFinite(r.most) ? r.most.toFixed(3) : "any"} still reject ${Math.round(CONFIG.reject * 100)}% of negatives`);
}
if (r.error) fail("not enrolled: " + r.error);
if (args.dry) { console.log("--dry: nothing written"); process.exit(0); }
const r3 = (v) => Math.round(v * 1000) / 1000;
const g = { id: args.id, emoji: args.emoji, image: args.image, kind: "pose", threshold: r3(r.threshold), templates: r.templates.map((f) => f.map(r3)), negatives: r.negatives.map((f) => f.map(r3)),
  enrolled: { from: args.video.split("/").pop() + (cut.length ? ` ${args.start ?? 0}-${args.end ?? "end"}s` : ""), negatives: negPath ? negPath.split("/").pop() : null, held: r.held, accept: r3(r.acc), reject: r3(r.rej) } };
writeFileSync(join(LIB, `${args.id}.json`), JSON.stringify(g) + "\n");
if (!index.includes(`${args.id}.json`)) index.push(`${args.id}.json`);
writeFileSync(join(LIB, "index.json"), JSON.stringify(index, null, 1) + "\n");
console.log(`wrote personal-agent/gesture/gestures/${args.id}.json`);
