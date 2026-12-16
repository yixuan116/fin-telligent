/**
 * Train of Thought, server side: hand-drawn pages in topics, for the links on THOUGHT_INVITES.
 *
 * worker.js routes /api/thought/* here with the signed-in user's id and
 * runs backupThought in the daily cron; nothing else of the app is touched.
 *
 * THOUGHT_DB (a-y-thought) holds only the index: topics, and the pages in
 * them. A page's scene, the Excalidraw JSON, is one object in R2 (the
 * PHOTOS bucket) under thought/<user>/<page>.json, because strokes get
 * large and D1 is no place for them.
 *
 * Saving merges rather than overwrites: every Excalidraw element carries a
 * version that rises with each edit, so the server keeps, per element, the
 * higher version of what it has and what arrives. Two devices drawing on
 * the same page both keep their strokes, and an erase (an element marked
 * deleted at a higher version) travels like any other edit. The write is
 * conditional on the object not having changed underneath it.
 *
 * Pictures (photos of paper notes, and anything from the image tool) are
 * never inside a scene: each is one JPEG in R2 under
 * thought/img/<user>/<file id>.jpg, resized in the browser before it comes
 * up, and the scene's files map keeps only a reference to it ({ id,
 * mimeType, created, ref }). The page fetches the picture by that id.
 *
 * Summaries: the page sends a PNG of itself and the text of its text
 * elements; reader.js asks the model; the latest summary per page is kept
 * in page_summaries. A page still called "Untitled" takes the summary's
 * title; a title someone typed is never touched.
 *
 * Chat: the dock below the canvas asks about the open page. The page sends
 * the question with the same PNG and texts; the last turns of that page's
 * chat come from page_chats here; reader.js answers. A question and its
 * answer are stored together, only once the answer exists, so a failure
 * stores nothing. Asking for a summary answers from page_summaries when it
 * was made from this very drawing, and otherwise reads the page again.
 *
 * Tidy: asking the chat to tidy the page ("整理一下", "tidy up") reads the
 * handwriting as lines in reading order plus any simple diagram. A reading
 * with any Chinese in it waits in page_tidy_pending and is listed in the
 * chat: "确认" writes it as read, any other reply is the corrected text and
 * is written exactly. An English-only reading is written directly. The
 * answer carries what to write; the page that asked adds it to the drawing
 * as its AI layer. What was written is kept in page_transcripts: manual
 * when confirmed or corrected, agent when written directly.
 *
 * When the account's free daily Workers AI allowance is used up, any
 * reading answers 429 with quota: true, so the page can say so plainly.
 */

import { readPage, askPage, readTidy, writeCanvas, isQuota, modelNow } from "./reader.js";
import { isClaude } from "../../server/claude.js";

const db = (env) => env.THOUGHT_DB;
const MAX_SCENE_BYTES = 25 * 1024 * 1024;
const MAX_IMG_BYTES = 8 * 1024 * 1024;
const FILE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const imgKey = (userId, fileId) => `thought/img/${userId}/${fileId}.jpg`;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

/* ---- who may use it ----
   Every link opens the same account, so access goes by the label of the
   link a session signed in with, read from the main database's sessions
   table and never written. This tab keeps its own list, apart from
   ADMIN_INVITES in wrangler.toml, so Alex can draw here while Sweet Spot
   stays admin only. */
const THOUGHT_INVITES = ["yixuan", "yixuan-mac", "yixuan-ipad", "alex-phone"];
const SESSION_COOKIE = "pa_session";
function cookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
async function sha256Hex(value) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function mayUse(request, env) {
  if (await isClaude(request, env)) return true;
  const raw = cookie(request, SESSION_COOKIE);
  if (!raw) return false;
  const row = await env.DB
    .prepare("SELECT invite FROM sessions WHERE token_hash = ?1 AND expires_at > ?2")
    .bind(await sha256Hex(raw), Date.now()).first();
  return !!(row && row.invite && THOUGHT_INVITES.includes(row.invite));
}

/* ---- the index ---- */
/** A short version of this account's topic and page list, deleted ones
    included: changes when one is added, renamed or deleted. Titles count,
    because a page's rename leaves its updated_at alone. */
async function listVersion(env, userId) {
  const [t, p] = await db(env).batch([
    db(env).prepare("SELECT id, title, deleted_at FROM topics WHERE user_id = ?1 ORDER BY id").bind(userId),
    db(env).prepare("SELECT id, topic_id, title, deleted_at FROM pages WHERE user_id = ?1 ORDER BY id").bind(userId)
  ]);
  const rows = [
    ...t.results.map((r) => `t${r.id}:${r.deleted_at || ""}:${r.title}`),
    ...p.results.map((r) => `p${r.id}:${r.topic_id}:${r.deleted_at || ""}:${r.title}`)
  ];
  return `${rows.length}:${(await sha256Hex(rows.join("\n"))).slice(0, 16)}`;
}

const pageOut = (p) => p && { id: p.id, topic_id: p.topic_id, title: p.title, created_at: p.created_at, updated_at: p.updated_at };

const topicOut = (t) => t && { id: t.id, title: t.title, created_at: t.created_at, updated_at: t.updated_at };
const cleanTitle = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 200) || "Untitled";

async function newPage(env, userId, topicId) {
  const now = Date.now();
  const p = await db(env).prepare("INSERT INTO pages (user_id, topic_id, title, created_at, updated_at) VALUES (?1, ?2, 'Untitled', ?3, ?3) RETURNING *").bind(userId, topicId, now).first();
  return db(env).prepare("UPDATE pages SET r2_key = ?1 WHERE id = ?2 RETURNING *").bind(`thought/${userId}/${p.id}.json`, p.id).first();
}
const newTopic = (env, userId) =>
  db(env).prepare("INSERT INTO topics (user_id, title, created_at, updated_at) VALUES (?1, 'Untitled', ?2, ?2) RETURNING *").bind(userId, Date.now()).first();

/** There is always a page to draw on: if none is left, one "Untitled"
    page in the first topic (or in a new "Untitled" topic). */
async function ensurePage(env, userId) {
  const any = await db(env).prepare("SELECT p.* FROM pages p JOIN topics t ON t.id = p.topic_id WHERE p.user_id = ?1 AND p.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY t.id, p.id LIMIT 1").bind(userId).first();
  if (any) return any;
  const topic = await db(env).prepare("SELECT * FROM topics WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY id LIMIT 1").bind(userId).first() || await newTopic(env, userId);
  return newPage(env, userId, topic.id);
}
/** The first page to draw on and its topic, made on first use. */
async function home(env, userId) {
  const page = await ensurePage(env, userId);
  const topic = await db(env).prepare("SELECT * FROM topics WHERE id = ?1").bind(page.topic_id).first();
  return { topic: { id: topic.id, title: topic.title }, page: pageOut(page) };
}
/** Every live topic and page, oldest first, so new ones land at the bottom. */
async function tree(env, userId) {
  await ensurePage(env, userId);
  const [t, p] = await db(env).batch([
    db(env).prepare("SELECT * FROM topics WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY id").bind(userId),
    db(env).prepare("SELECT p.* FROM pages p JOIN topics t ON t.id = p.topic_id WHERE p.user_id = ?1 AND p.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY p.id").bind(userId)
  ]);
  return { topics: t.results.map(topicOut), pages: p.results.map(pageOut) };
}
const liveTopic = (env, userId, id) =>
  db(env).prepare("SELECT * FROM topics WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL").bind(id, userId).first();
const livePage = (env, userId, id) =>
  db(env).prepare("SELECT p.* FROM pages p JOIN topics t ON t.id = p.topic_id WHERE p.id = ?1 AND p.user_id = ?2 AND p.deleted_at IS NULL AND t.deleted_at IS NULL").bind(id, userId).first();

/* ---- the scene ---- */
const emptyScene = () => ({ type: "excalidraw", version: 2, elements: [], appState: {}, files: {} });
async function readScene(env, key) {
  const obj = key && await env.PHOTOS.get(key);
  if (!obj) return { scene: emptyScene(), etag: null };
  try { return { scene: { ...emptyScene(), ...JSON.parse(await obj.text()) }, etag: obj.etag }; }
  catch { return { scene: emptyScene(), etag: obj.etag }; }
}
/** Per element, the higher version wins; on a tie the arriving copy. */
export function mergeElements(have, incoming) {
  const out = new Map();
  for (const e of have || []) if (e && e.id != null) out.set(e.id, e);
  const order = [];
  for (const e of incoming || []) {
    if (!e || e.id == null) continue;
    order.push(e.id);
    const cur = out.get(e.id);
    if (!cur || (e.version || 0) >= (cur.version || 0)) out.set(e.id, e);
  }
  /* Drawing order follows the arriving list; anything only the server had
     (another device's strokes) keeps its place after it. */
  const seen = new Set(order);
  return [...order.map((id) => out.get(id)), ...[...out.values()].filter((e) => !seen.has(e.id))];
}
/* A picture's entry in the files map: a reference, never its bytes.
   Entries from before pictures moved to R2 (with their data inline) are
   kept as they are, so old pages still show theirs. */
const fileEntry = (f) => (f && typeof f.ref === "string"
  ? { id: f.id, mimeType: f.mimeType || "image/jpeg", created: f.created || Date.now(), ref: f.ref }
  : f);
const cleanFiles = (files) => {
  const o = {};
  if (files && typeof files === "object") for (const [k, f] of Object.entries(files)) o[k] = fileEntry(f);
  return o;
};
/* Only what belongs to the drawing; the viewer's own scroll and zoom stay on each device. */
const keepState = (a) => {
  const o = {};
  if (a && typeof a.viewBackgroundColor === "string") o.viewBackgroundColor = a.viewBackgroundColor;
  return o;
};

async function saveScene(env, userId, id, body) {
  const page = await livePage(env, userId, id);
  if (!page) return { status: 404, body: { error: "not found" } };
  if (!Array.isArray(body.elements)) return { status: 400, body: { error: "elements must be a list" } };
  for (let attempt = 0; attempt < 5; attempt++) {
    const { scene, etag } = await readScene(env, page.r2_key);
    const next = {
      type: "excalidraw", version: 2, source: "a-y-thought",
      elements: mergeElements(scene.elements, body.elements),
      appState: { ...keepState(scene.appState), ...keepState(body.appState) },
      files: { ...(scene.files || {}), ...cleanFiles(body.files) }
    };
    const blob = JSON.stringify(next);
    if (blob.length > MAX_SCENE_BYTES) return { status: 413, body: { error: "This page is too large to save." } };
    const put = await env.PHOTOS.put(page.r2_key, blob, {
      httpMetadata: { contentType: "application/json" },
      onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" }
    });
    if (!put) continue;   /* someone saved in between: read again and merge again */
    const cur = await livePage(env, userId, id);
    const at = Math.max(Date.now(), (cur ? cur.updated_at : 0) + 1);
    await db(env).prepare("UPDATE pages SET updated_at = ?1 WHERE id = ?2").bind(at, id).run();
    /* The merged scene goes back only when the server held something this
       device did not (another device's strokes, or newer edits). */
    const sent = new Set(body.elements);
    const extra = next.elements.some((e) => !sent.has(e)) || Object.keys(next.files).some((k) => !(body.files && k in body.files) && !(Array.isArray(body.known_files) && body.known_files.includes(k)));
    return { status: 200, body: extra ? { updated_at: at, scene: next } : { updated_at: at } };
  }
  return { status: 409, body: { error: "busy, try again" } };
}

/* ---- summaries ---- */
const SUMMARY_EVERY = 3 * 60 * 1000;      /* at most one per page per 3 minutes */
const MAX_SUMMARY_BYTES = 12 * 1024 * 1024;
const parseList = (v) => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const summaryOut = (r) => r ? { page_id: r.page_id, title: r.title, points: parseList(r.points), tags: parseList(r.tags), scene_version: r.scene_version, created_at: r.created_at } : null;
const latestSummary = (env, pageId) => db(env).prepare("SELECT * FROM page_summaries WHERE page_id = ?1").bind(pageId).first();
const line = (v, max) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max);
/** Only what the shape allows: a short title, up to 5 points, up to 5 tags.
    Not readable means no title, points or tags at all. */
function cleanSummary(out) {
  const o = out && typeof out === "object" ? out : {};
  const points = (Array.isArray(o.points) ? o.points : []).map((p) => line(p, 300)).filter(Boolean).slice(0, 5);
  const tags = [...new Set((Array.isArray(o.tags) ? o.tags : []).map((t) => line(t, 40).replace(/^#+/, "")).filter(Boolean))].slice(0, 5);
  if (o.readable === false || !points.length) return { title: "", points: [], tags: [] };
  return { title: line(o.title, 80), points, tags };
}

async function summarize(env, userId, id, request) {
  const page = await livePage(env, userId, id);
  if (!page) return json({ error: "not found" }, 404);
  const raw = await request.text();
  if (raw.length > MAX_SUMMARY_BYTES) return json({ error: "This page is too large to read." }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ error: "body must be JSON" }, 400); }
  const version = Number(b && b.scene_version);
  if (!Number.isInteger(version) || version < 0) return json({ error: "scene_version must be a whole number" }, 400);
  /* An empty page needs no reading: it is stored as nothing to read. */
  const empty = b.empty === true;
  if (!empty && (typeof b.image !== "string" || !b.image.startsWith("data:image/png;base64,"))) return json({ error: "image must be a PNG data URL" }, 400);
  const have = await latestSummary(env, id);
  /* The cost guard: never twice for one version, never more than once in 3 minutes. */
  if (have && have.scene_version === version) return json({ summary: summaryOut(have), page: pageOut(page), skipped: "unchanged" });
  const wait = have ? have.created_at + SUMMARY_EVERY - Date.now() : 0;
  if (wait > 0) return json({ summary: summaryOut(have), page: pageOut(page), skipped: "recent", retry_in: wait }, 429);
  let s;
  try { s = empty ? cleanSummary(null) : cleanSummary(await readPage(env, { image: b.image, texts: (Array.isArray(b.texts) ? b.texts : []).map((t) => line(t, 1000)) })); }
  catch (e) {
    if (isQuota(e)) return json({ error: QUOTA_EN, quota: true, summary: summaryOut(have) }, 429);
    return json({ error: "Could not read this page right now.", summary: summaryOut(have) }, 502);
  }
  const { row, named } = await storeSummary(env, page, s, version);
  return json({ summary: summaryOut(row), page: pageOut(named) });
}
/** The page's one summary row, replaced; an "Untitled" page takes its title. */
async function storeSummary(env, page, s, version) {
  const row = await db(env).prepare(
    "INSERT INTO page_summaries (page_id, title, points, tags, scene_version, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) "
    + "ON CONFLICT(page_id) DO UPDATE SET title = excluded.title, points = excluded.points, tags = excluded.tags, scene_version = excluded.scene_version, created_at = excluded.created_at RETURNING *"
  ).bind(page.id, s.title, JSON.stringify(s.points), JSON.stringify(s.tags), version, Date.now()).first();
  /* Only a page nobody named yet: the condition is in the write itself. */
  let named = page;
  if (s.title) named = await db(env).prepare("UPDATE pages SET title = ?1 WHERE id = ?2 AND title = 'Untitled' RETURNING *").bind(cleanTitle(s.title), page.id).first() || page;
  return { row, named };
}

/* ---- chat about the page ---- */
const MAX_QUESTION = 2000, MAX_ANSWER = 4000, HISTORY_TURNS = 6, SHOWN_TURNS = 100;
const chatOut = (r) => ({ id: r.id, role: r.role, text: r.text, created_at: r.created_at, model: r.model || null });
/** The model as the chat shows it: "Qwen 3.8 27B · Workers AI". */
const modelLabel = (m) => (m && m.name ? line([m.name, m.provider].filter(Boolean).join(" · "), 80) : "");
const lastChat = async (env, pageId) => {
  const r = await db(env).prepare("SELECT MAX(id) AS m FROM page_chats WHERE page_id = ?1").bind(pageId).first();
  return (r && r.m) || 0;
};
async function chatTurns(env, pageId, n) {
  const { results } = await db(env).prepare("SELECT * FROM page_chats WHERE page_id = ?1 ORDER BY id DESC LIMIT ?2").bind(pageId, n).all();
  return results.reverse().map(chatOut);
}
const ASKS_SUMMARY = /summar|sum up|recap|tl;?dr|总结|概括|摘要|归纳|小结|总括/i;
const isZh = (t) => /[\u3400-\u9fff]/.test(t);
/** A summary as a chat answer, in the question's language; the page's own words as written. */
function summaryAnswer(s, zh) {
  if (!s || !s.points.length) return zh ? "这一页上还没有能读出的内容。" : "There is nothing readable on this page yet.";
  const L = zh ? ["标题：", "要点：", "标签："] : ["Title: ", "Key points:", "Tags: "];
  return [L[0] + (s.title || "-"), L[1], ...s.points.map((p) => "- " + p), ...(s.tags.length ? [L[2] + s.tags.join(" · ")] : [])].join("\n");
}

/* ---- tidying the page ---- */
const QUOTA_ZH = "今天的免费额度用完了，明天恢复", QUOTA_EN = "Today's free allowance is used up. It comes back tomorrow.";
const ASKS_TIDY = /整理|tidy|clean\s*(?:this|it|the page)?\s*up|clean ?up/i;
const CONFIRM = /^(?:确认|確認|confirm|confirmed)$/i;
const CANCEL = /^(?:取消|cancel)$/i;
const bare = (t) => t.replace(/[\s。．.!！~～"“”'‘’]+/g, "");
const MAX_LINES = 80, MAX_BOXES = 24;
/** Only the shape we write: lines (unreadable ones kept as unreadable), boxes with labels, arrows between known boxes. */
function cleanReading(o) {
  o = o && typeof o === "object" ? o : {};
  const lines = [];
  for (const l of (Array.isArray(o.lines) ? o.lines : []).slice(0, MAX_LINES)) {
    const text = line(typeof l === "string" ? l : l && l.text, 500);
    /* Marked unreadable: shown as unreadable, whatever guess came with it. A blank line is no line. */
    if (l && typeof l === "object" && l.unreadable === true) lines.push({ text: "", unreadable: true });
    else if (text) lines.push({ text, unreadable: false });
  }
  const boxes = [], ids = new Set();
  for (const b of (Array.isArray(o.boxes) ? o.boxes : []).slice(0, MAX_BOXES)) {
    const id = line(b && b.id, 20);
    if (!id || ids.has(id)) continue;
    ids.add(id); boxes.push({ id, label: line(b.label, 200) });
  }
  const arrows = (Array.isArray(o.arrows) ? o.arrows : []).slice(0, MAX_BOXES * 2)
    .filter((a) => a && ids.has(line(a.from, 20)) && ids.has(line(a.to, 20)) && line(a.from, 20) !== line(a.to, 20))
    .map((a) => ({ from: line(a.from, 20), to: line(a.to, 20), label: line(a.label, 200) }));
  if (lines.every((l) => l.unreadable)) lines.length = 0;   /* nothing at all could be read */
  return { lines, boxes, arrows };
}
const readingZh = (r) => [...r.lines.map((l) => l.text), ...r.boxes.map((b) => b.label), ...r.arrows.map((a) => a.label)].some(isZh);
const hasContent = (r) => r.lines.length || r.boxes.length;
/** The reading as numbered lines, for the chat and for the page's transcript. */
function readingList(r, zh) {
  const u = zh ? "（看不清）" : "(unreadable)";
  const label = (id) => (r.boxes.find((b) => b.id === id) || {}).label || id;
  return [
    ...r.lines.map((l) => (l.unreadable ? u : l.text)),
    ...r.boxes.map((b) => (zh ? "框：" : "Box: ") + (b.label || "-")),
    ...r.arrows.map((a) => (zh ? "箭头：" : "Arrow: ") + `${label(a.from)} → ${label(a.to)}${a.label ? (zh ? `（${a.label}）` : ` (${a.label})`) : ""}`)
  ];
}
const numbered = (items) => items.map((t, i) => `${i + 1}. ${t}`).join("\n");
/** What goes onto the page: unreadable lines say so, never a guess. */
function toWrite(r, zh, run) {
  return { run, lines: r.lines.map((l) => (l.unreadable ? (zh ? "[看不清]" : "[unreadable]") : l.text)), boxes: r.boxes, arrows: r.arrows };
}
async function storeTranscript(env, pageId, text, source) {
  await db(env).prepare("INSERT INTO page_transcripts (page_id, text, source, created_at) VALUES (?1, ?2, ?3, ?4)").bind(pageId, text, source, Date.now()).run();
}
const pendingOf = async (env, pageId) => {
  const r = await db(env).prepare("SELECT * FROM page_tidy_pending WHERE page_id = ?1").bind(pageId).first();
  if (!r) return null;
  try { return cleanReading(JSON.parse(r.reading)); } catch (e) { return null; }
};
const dropPending = (env, pageId) => db(env).prepare("DELETE FROM page_tidy_pending WHERE page_id = ?1").bind(pageId).run();
/** A corrected text as lines, each exactly as typed. Line breaks split it;
    so does numbering like the reading's own ("1. … 2. …", 1, 2, 3 in order),
    since the chat box is one line. Nothing else is changed. */
function correctedLines(text) {
  const t = String(text).replace(/\r/g, "");
  let lines = t.split("\n");
  if (lines.length === 1) {
    const marks = [];
    const re = /(?:^|\s)(\d{1,2})[.、．]\s*/g;
    let m, want = 1;
    while ((m = re.exec(t))) if (Number(m[1]) === want) { marks.push({ at: m.index + (m[0].length - m[0].trimStart().length), end: re.lastIndex }); want++; }
    if (marks.length >= 2 && marks[0].at === 0) lines = marks.map((k, i) => t.slice(k.end, i + 1 < marks.length ? marks[i + 1].at : t.length).trim());
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return lines;
}
/** A tidy request, or a reply to a reading that waits: what to say, and what to write (if anything). */
async function tidyTurn(env, page, b, question, zh) {
  const id = page.id, run = `tidy-${id}-${Date.now().toString(36)}`;
  if (ASKS_TIDY.test(question) && question.length <= 80) {
    if (b.empty === true) return { answer: zh ? "这一页还是空的，没有可以整理的内容。" : "This page is empty, so there is nothing to tidy yet." };
    const typed = (Array.isArray(b.texts) ? b.texts : []).map((t) => line(t, 1000));
    const read = await readTidy(env, { image: b.image, texts: typed });
    const r = cleanReading(read);
    /* Typed text is already text: a line that only repeats it is not handwriting. */
    const known = new Set(typed.map((t) => t.toLowerCase()));
    r.lines = r.lines.filter((l) => l.unreadable || !known.has(l.text.toLowerCase()));
    if (!hasContent(r)) return { model: read.model, answer: zh ? "这一页上没有能读出的手写内容，所以没有写入任何东西。" : "I could not read any handwriting on this page, so nothing was written." };
    if (readingZh(r)) {
      await db(env).prepare("INSERT INTO page_tidy_pending (page_id, reading, created_at) VALUES (?1, ?2, ?3) ON CONFLICT(page_id) DO UPDATE SET reading = excluded.reading, created_at = excluded.created_at")
        .bind(id, JSON.stringify(r), Date.now()).run();
      return { model: read.model, answer: `我读到的是：\n${numbered(readingList(r, true))}\n\n回复“确认”按原样写入；或直接回复改正后的文字，我会一字不改地写入（多行可写成“1. … 2. …”）。回复“取消”则不写入。` };
    }
    await dropPending(env, id);
    await storeTranscript(env, id, readingList(r, false).join("\n"), "agent");
    return { model: read.model, answer: `${zh ? "已写入这一页：" : "Written to the page:"}\n${numbered(readingList(r, zh))}`, tidy: toWrite(r, false, run) };
  }
  const pending = await pendingOf(env, id);
  if (!pending || ASKS_SUMMARY.test(question)) return null;
  if (CANCEL.test(bare(question))) { await dropPending(env, id); return { answer: zh ? "好的，没有写入。" : "OK, nothing was written." }; }
  if (CONFIRM.test(bare(question))) {
    await dropPending(env, id);
    await storeTranscript(env, id, readingList(pending, true).join("\n"), "manual");
    return { answer: `已写入这一页：\n${numbered(readingList(pending, true))}`, tidy: toWrite(pending, true, run) };
  }
  /* Anything else answers the reading: the corrected text, written exactly as typed. */
  const lines = correctedLines(question);
  await dropPending(env, id);
  await storeTranscript(env, id, lines.join("\n"), "manual");
  return { answer: `${zh ? "已按你的文字写入：" : "Written as you typed it:"}\n${numbered(lines)}`, tidy: { run, lines, boxes: [], arrows: [] } };
}

/* ---- writing onto the page from the chat ----
   A message that clearly asks to write or draw on the page gets lines,
   boxes and arrows back, which the app adds to the AI layer. An answer that
   ended by asking whether to put it on the page, followed by a yes, writes
   what the question before it asked for. */
const ASKS_WRITE = new RegExp([
  "写下|写上|写出|写到|写在|记下|画一?[个張张幅下]|画出|画成|^\\s*画",
  "(?:放|加|写|画)(?:到|在|进)(?:画布|页面|这一?页|页上)|(?:画布|页面)上(?:写|画|加|放)",
  "\\b(?:write|draw|sketch|put|add|place|jot)\\b[^?]{0,60}\\b(?:on|onto|to|in)\\s+(?:the|this)\\s+(?:page|canvas|board)\\b",
  "^\\s*(?:please\\s+)?(?:draw|sketch|write down)\\b|\\bdraw\\s+(?:a|an|the|me|one|two|three|\\d+)\\b"
].join("|"), "i");
const OFFER_ZH = "要写到画布上吗？", OFFER_EN = "Put this on the page?";
const YES = /^(?:好|好的|好啊|是|是的|要|可以|行|嗯|写吧|写上|放上去|yes|yep|yeah|sure|ok|okay|please|please do|do it|go ahead)$/i;
const DECLINE_ZH = "我现在只会写文字、画框和箭头，画不了图画", DECLINE_EN = "For now I can only write text and draw boxes and arrows, not pictures.";
/* Never onto the page: the model saying what it cannot do, or drawing with characters. */
const REFUSAL = /抱歉|对不起|不好意思|(?:无法|没法|不能|不会)(?:画|绘)|画不了|画不出|只能写|只会写|sorry|apolog|i can(?:not|'t) draw|i can only|unable to draw|not able to draw|as an ai/i;
function asciiArt(t) {
  const s = String(t).replace(/\s+/g, "");
  if (s.length < 4) return false;
  const words = (s.match(/[\p{L}\p{N}]/gu) || []).length;
  const marks = (s.match(/[\/\\|_()^~=*#<>'`.,:;\-+\[\]{}@o0]/g) || []).length;
  return marks / s.length > 0.5 && words <= 3;
}
/** What to place, or why not. A decline, or content that holds a refusal or ASCII art, places nothing. */
function cleanWrite(o, zh) {
  o = o && typeof o === "object" ? o : {};
  const fallback = zh ? DECLINE_ZH : DECLINE_EN;
  const said = line(o.decline, 120);
  const decline = (why) => ({ decline: why && isZh(why) === zh && why.length <= 80 ? why : fallback, lines: [], boxes: [], arrows: [] });
  if (said) return decline(said);
  const lines = (Array.isArray(o.lines) ? o.lines : []).slice(0, MAX_LINES).map((l) => line(typeof l === "string" ? l : l && l.text, 500)).filter(Boolean);
  const r = cleanReading({ lines: [], boxes: o.boxes, arrows: o.arrows });
  const all = [...lines, ...r.boxes.map((b) => b.label), ...r.arrows.map((a) => a.label)].filter(Boolean);
  if (all.some((t) => REFUSAL.test(t) || asciiArt(t))) return decline("");
  return { decline: "", say: line(o.say, 60), lines, boxes: r.boxes, arrows: r.arrows };
}
function writtenSay(w, zh) {
  if (w.say) return w.say;
  const n = [];
  if (w.lines.length) n.push(zh ? `${w.lines.length} 行文字` : `${w.lines.length} line${w.lines.length > 1 ? "s" : ""}`);
  if (w.boxes.length) n.push(zh ? `${w.boxes.length} 个框` : `${w.boxes.length} box${w.boxes.length > 1 ? "es" : ""}`);
  if (w.arrows.length) n.push(zh ? `${w.arrows.length} 个箭头` : `${w.arrows.length} arrow${w.arrows.length > 1 ? "s" : ""}`);
  return n.join(zh ? "、" : ", ");
}
/** A message that asks to write on the page, or a yes to the offer: what to say and what to write. Null when it is neither. */
async function writeTurn(env, page, b, question, zh, texts) {
  let ask = question, history = await chatTurns(env, page.id, HISTORY_TURNS);
  if (!ASKS_WRITE.test(question)) {
    const last = history[history.length - 1], before = history[history.length - 2];
    const offered = last && last.role === "assistant" && (last.text.trim().endsWith(OFFER_ZH) || last.text.trim().endsWith(OFFER_EN));
    if (!offered || !YES.test(bare(question)) || !before || before.role !== "user") return null;
    ask = before.text; zh = isZh(before.text);
  }
  const out = await writeCanvas(env, { image: b.empty === true ? null : b.image, texts, history, question: ask });
  const w = cleanWrite(out, zh);
  if (w.decline) return { model: out.model, answer: w.decline };
  if (!w.lines.length && !w.boxes.length) return { model: out.model, answer: zh ? "没有想到可以写到画布上的内容，所以没有写入。" : "I found nothing to write on the page, so nothing was written." };
  return { model: out.model, answer: `${zh ? "已写到画布：" : "Written to the page: "}${writtenSay(w, zh)}`, write: { run: `write-${page.id}-${Date.now().toString(36)}`, lines: w.lines, boxes: w.boxes, arrows: w.arrows } };
}

async function chat(env, userId, id, request) {
  const page = await livePage(env, userId, id);
  if (!page) return json({ error: "not found" }, 404);
  const raw = await request.text();
  if (raw.length > MAX_SUMMARY_BYTES) return json({ error: "This page is too large to read." }, 413);
  let b;
  try { b = JSON.parse(raw); } catch (e) { return json({ error: "body must be JSON" }, 400); }
  const question = String((b && b.text) || "").trim();
  if (!question) return json({ error: "Say something first." }, 400);
  if (question.length > MAX_QUESTION) return json({ error: "That message is too long." }, 413);
  const version = Number(b.scene_version);
  if (!Number.isInteger(version) || version < 0) return json({ error: "scene_version must be a whole number" }, 400);
  const empty = b.empty === true;
  if (!empty && (typeof b.image !== "string" || !b.image.startsWith("data:image/png;base64,"))) return json({ error: "image must be a PNG data URL" }, 400);
  const texts = (Array.isArray(b.texts) ? b.texts : []).map((t) => line(t, 1000));
  const zh = isZh(question);
  const have = await latestSummary(env, id);
  let answer, summary = null, named = page, tidy = null, write = null, model = null;
  try {
    const t = ASKS_TIDY.test(question) && question.length <= 80 ? null : await writeTurn(env, page, b, question, zh, texts);
    const t2 = t || await tidyTurn(env, page, b, question, zh);
    if (t2) { answer = t2.answer; tidy = t2.tidy || null; write = t2.write || null; model = t2.model || modelNow(); }
    else if (ASKS_SUMMARY.test(question)) {
      /* The stored summary when it was made from this very drawing; otherwise read the page now. */
      if (have && have.scene_version === version) summary = summaryOut(have);
      else {
        const read = empty ? null : await readPage(env, { image: b.image, texts });
        const s = cleanSummary(read);
        if (read) model = read.model;
        const out = await storeSummary(env, page, s, version);
        summary = summaryOut(out.row); named = out.named;
      }
      answer = summaryAnswer(summary, zh);
      if (!model) model = modelNow();
    } else if (empty) {
      answer = zh ? "这一页还是空的，没有可以读的内容。" : "This page is empty, so there is nothing to read yet.";
      model = modelNow();
    } else {
      const got = await askPage(env, {
        image: b.image, texts, question,
        summary: summaryOut(have),
        history: await chatTurns(env, id, HISTORY_TURNS)
      });
      answer = typeof got === "string" ? got : got.text;
      model = (got && got.model) || modelNow();
    }
  } catch (e) {
    if (isQuota(e)) return json({ error: zh ? QUOTA_ZH : QUOTA_EN, quota: true }, 429);
    return json({ error: "Could not read this page right now." }, 502);
  }
  const now = Date.now();
  const ins = "INSERT INTO page_chats (page_id, role, text, created_at, model) VALUES (?1, ?2, ?3, ?4, ?5) RETURNING *";
  const [q, a] = await db(env).batch([
    db(env).prepare(ins).bind(id, "user", question, now, null),
    db(env).prepare(ins).bind(id, "assistant", String(answer).slice(0, MAX_ANSWER), now, modelLabel(model) || null)
  ]);
  return json({ turns: [chatOut(q.results[0]), chatOut(a.results[0])], summary, page: pageOut(named), tidy, write });
}

/* ---- daily backup ----
   The index goes to BACKUPS as its own file, thought/daily/YYYY-MM-DD.json.
   Drawings: every scene under thought/ in PHOTOS that changed since the
   last run is copied to BACKUPS under thought/YYYY-MM-DD/, so each day
   holds the drawings as they were that day. PHOTOS is only ever read.
   Both are kept 365 days; old copies are removed from BACKUPS only. */
const KEEP_DAYS = 365;
const SCENES_MARK = "thought/scenes-last-run.json";
const DAY_DIR = /^thought\/(\d{4}-\d{2}-\d{2})\//;

async function backupScenes(env, day) {
  const startedAt = Date.now();
  const mark = await env.BACKUPS.get(SCENES_MARK);
  let since = 0;
  if (mark) { try { since = Number(JSON.parse(await mark.text()).startedAt) || 0; } catch (e) { since = 0; } }
  let copied = 0, seen = 0, cursor;
  do {
    const list = await env.PHOTOS.list({ prefix: "thought/", cursor });
    for (const o of list.objects) {
      seen++;
      if (new Date(o.uploaded).getTime() < since) continue;
      const obj = await env.PHOTOS.get(o.key);
      if (!obj) continue;
      await env.BACKUPS.put(`thought/${day}/${o.key.slice("thought/".length)}`, await obj.arrayBuffer(), {
        httpMetadata: { contentType: (obj.httpMetadata && obj.httpMetadata.contentType) || "application/json" }
      });
      copied++;
    }
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  /* Only a run that finished moves the mark, so a failed one is redone. */
  await env.BACKUPS.put(SCENES_MARK, JSON.stringify({ startedAt, day, copied }), { httpMetadata: { contentType: "application/json" } });
  return { copied, seen };
}

export async function backupThought(env) {
  const [topics, pages, summaries, chats, transcripts, pending] = await db(env).batch([
    db(env).prepare("SELECT * FROM topics ORDER BY id"),
    db(env).prepare("SELECT * FROM pages ORDER BY id"),
    db(env).prepare("SELECT * FROM page_summaries ORDER BY page_id"),
    db(env).prepare("SELECT * FROM page_chats ORDER BY id"),
    db(env).prepare("SELECT * FROM page_transcripts ORDER BY id"),
    db(env).prepare("SELECT * FROM page_tidy_pending ORDER BY page_id")
  ]);
  const day = new Date().toISOString().slice(0, 10);
  const key = `thought/daily/${day}.json`;
  await env.BACKUPS.put(key, JSON.stringify({ takenAt: new Date().toISOString(), topics: topics.results, pages: pages.results, page_summaries: summaries.results, page_chats: chats.results, page_transcripts: transcripts.results, page_tidy_pending: pending.results }), {
    httpMetadata: { contentType: "application/json" }
  });
  const scenes = await backupScenes(env, day);
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  let cursor;
  do {
    const list = await env.BACKUPS.list({ prefix: "thought/", cursor });
    const old = list.objects.map((o) => o.key).filter((k) => {
      if (k.startsWith("thought/daily/")) return k.slice(14, 24) < cutoff;
      const m = k.match(DAY_DIR);
      return !!m && m[1] < cutoff;
    });
    if (old.length) await env.BACKUPS.delete(old);
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return { key, topics: topics.results.length, pages: pages.results.length, summaries: summaries.results.length, chats: chats.results.length, transcripts: transcripts.results.length, pending: pending.results.length, scenes };
}

/** /api/thought... : to a session from any other link it does not exist. */
export async function thought(request, env, url, userId) {
  if (!(await mayUse(request, env))) return json({ error: "not found" }, 404);
  const parts = url.pathname.split("/").filter(Boolean).slice(2); // after api/thought
  const m = request.method;
  if (!parts.length && m === "GET") return json({ userId, ...(await home(env, userId)) });
  if (parts[0] === "access" && parts.length === 1 && m === "GET") return json({ admin: true });
  if (parts[0] === "backup" && parts.length === 1 && m === "POST") return json(await backupThought(env));
  if (parts[0] === "tree" && parts.length === 1 && m === "GET") return json({ userId, ...(await tree(env, userId)) });
  /* Pictures: PUT the resized JPEG under its file id, GET it back. The
     id is the scene's, so sending the same picture again overwrites it
     with itself. */
  if (parts[0] === "img" && parts.length === 2 && FILE_ID.test(parts[1])) {
    const key = imgKey(userId, parts[1]);
    if (m === "PUT") {
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > MAX_IMG_BYTES) return json({ error: "That picture is too large." }, 413);
      const b = new Uint8Array(bytes, 0, Math.min(3, bytes.byteLength));
      if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return json({ error: "Pictures go up as JPEG." }, 400);
      await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });
      return json({ file: { id: parts[1], mimeType: "image/jpeg", created: Date.now(), ref: key } });
    }
    if (m === "GET") {
      const obj = await env.PHOTOS.get(key);
      if (!obj) return json({ error: "not found" }, 404);
      return new Response(obj.body, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable", etag: obj.httpEtag } });
    }
  }
  const body = async () => { try { const b = await request.json(); return b && typeof b === "object" ? b : {}; } catch (e) { return {}; } };
  if (parts[0] === "topics") {
    if (parts.length === 1 && m === "POST") return json({ topic: topicOut(await newTopic(env, userId)) });
    const id = Number(parts[1]);
    const topic = Number.isInteger(id) && await liveTopic(env, userId, id);
    if (!topic) return json({ error: "not found" }, 404);
    if (parts.length === 2 && m === "PATCH") {
      const t = await db(env).prepare("UPDATE topics SET title = ?1, updated_at = ?2 WHERE id = ?3 RETURNING *").bind(cleanTitle((await body()).title), Date.now(), id).first();
      return json({ topic: topicOut(t) });
    }
    /* Soft: the topic and its pages are marked deleted; their drawings stay in R2. */
    if (parts.length === 2 && m === "DELETE") {
      const now = Date.now();
      await db(env).batch([
        db(env).prepare("UPDATE pages SET deleted_at = ?1 WHERE topic_id = ?2 AND user_id = ?3 AND deleted_at IS NULL").bind(now, id, userId),
        db(env).prepare("UPDATE topics SET deleted_at = ?1 WHERE id = ?2 AND user_id = ?3").bind(now, id, userId)
      ]);
      return json({ ok: true });
    }
    if (parts.length === 3 && parts[2] === "pages" && m === "POST") return json({ page: pageOut(await newPage(env, userId, id)) });
    return json({ error: "not found" }, 404);
  }
  if (parts[0] === "pages" && parts.length === 2 && (m === "PATCH" || m === "DELETE")) {
    const id = Number(parts[1]);
    const page = Number.isInteger(id) && await livePage(env, userId, id);
    if (!page) return json({ error: "not found" }, 404);
    /* A new title is not a new drawing: updated_at stays the scene's version. */
    if (m === "PATCH") {
      const p = await db(env).prepare("UPDATE pages SET title = ?1 WHERE id = ?2 RETURNING *").bind(cleanTitle((await body()).title), id).first();
      return json({ page: pageOut(p) });
    }
    await db(env).prepare("UPDATE pages SET deleted_at = ?1 WHERE id = ?2 AND user_id = ?3").bind(Date.now(), id, userId).run();
    return json({ ok: true });
  }
  if (parts[0] === "pages" && parts.length >= 2) {
    const id = Number(parts[1]);
    if (!Number.isInteger(id)) return json({ error: "not found" }, 404);
    if (parts.length === 2 && m === "GET") {
      const page = await livePage(env, userId, id);
      if (!page) return json({ error: "not found" }, 404);
      /* ?since=<updated_at>: only say whether there is something newer. */
      const since = Number(url.searchParams.get("since"));
      if (Number.isFinite(since) && since >= page.updated_at) return json({ page: pageOut(page), fresh: true });
      const { scene } = await readScene(env, page.r2_key);
      return json({ page: pageOut(page), scene });
    }
    /* Only the versions, for devices checking every few seconds: the page's,
       and the list's. A deleted page still gets the list's, with gone. */
    if (parts.length === 3 && parts[2] === "version" && m === "GET") {
      const [page, list, chat] = await Promise.all([livePage(env, userId, id), listVersion(env, userId), lastChat(env, id)]);
      return json(page ? { updated_at: page.updated_at, list, chat } : { updated_at: 0, gone: true, list });
    }
    if (parts.length === 3 && parts[2] === "summary" && m === "GET") {
      if (!(await livePage(env, userId, id))) return json({ error: "not found" }, 404);
      return json({ summary: summaryOut(await latestSummary(env, id)) });
    }
    if (parts.length === 3 && parts[2] === "summary" && m === "POST") return summarize(env, userId, id, request);
    if (parts.length === 3 && parts[2] === "chat" && m === "GET") {
      if (!(await livePage(env, userId, id))) return json({ error: "not found" }, 404);
      return json({ turns: await chatTurns(env, id, SHOWN_TURNS) });
    }
    if (parts.length === 3 && parts[2] === "chat" && m === "POST") return chat(env, userId, id, request);
    if (parts.length === 3 && parts[2] === "scene" && m === "PUT") {
      const raw = await request.text();
      if (raw.length > MAX_SCENE_BYTES) return json({ error: "This page is too large to save." }, 413);
      let body;
      try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
      if (!body || typeof body !== "object") return json({ error: "body must be an object" }, 400);
      const r = await saveScene(env, userId, id, body);
      return json(r.body, r.status);
    }
  }
  return json({ error: "not found" }, 404);
}
