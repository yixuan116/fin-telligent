/**
 * Train of Thought, server side: hand-drawn pages, admin only.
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
 */

const db = (env) => env.THOUGHT_DB;
const MAX_SCENE_BYTES = 25 * 1024 * 1024;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

/* ---- who may use it ----
   Every link opens the same account, so admin is the label of the link a
   session signed in with (ADMIN_INVITES in wrangler.toml), read from the
   main database's sessions table and never written. */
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
async function isAdmin(request, env) {
  const raw = cookie(request, SESSION_COOKIE);
  if (!raw) return false;
  const row = await env.DB
    .prepare("SELECT invite FROM sessions WHERE token_hash = ?1 AND expires_at > ?2")
    .bind(await sha256Hex(raw), Date.now()).first();
  const allowed = String(env.ADMIN_INVITES || "").split(",").map((s) => s.trim()).filter(Boolean);
  return !!(row && row.invite && allowed.includes(row.invite));
}

/* ---- the index ---- */
const pageOut = (p) => p && { id: p.id, topic_id: p.topic_id, title: p.title, created_at: p.created_at, updated_at: p.updated_at };

/** The first live topic and its first live page, made on first use. */
async function home(env, userId) {
  const now = Date.now();
  let topic = await db(env).prepare("SELECT * FROM topics WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY id LIMIT 1").bind(userId).first();
  if (!topic) {
    topic = await db(env).prepare("INSERT INTO topics (user_id, title, created_at, updated_at) VALUES (?1, 'Untitled', ?2, ?2) RETURNING *").bind(userId, now).first();
  }
  let page = await db(env).prepare("SELECT * FROM pages WHERE user_id = ?1 AND topic_id = ?2 AND deleted_at IS NULL ORDER BY id LIMIT 1").bind(userId, topic.id).first();
  if (!page) {
    page = await db(env).prepare("INSERT INTO pages (user_id, topic_id, title, created_at, updated_at) VALUES (?1, ?2, 'Untitled', ?3, ?3) RETURNING *").bind(userId, topic.id, now).first();
    page = await db(env).prepare("UPDATE pages SET r2_key = ?1 WHERE id = ?2 RETURNING *").bind(`thought/${userId}/${page.id}.json`, page.id).first();
  }
  return { topic: { id: topic.id, title: topic.title }, page: pageOut(page) };
}
const livePage = (env, userId, id) =>
  db(env).prepare("SELECT * FROM pages WHERE id = ?1 AND user_id = ?2 AND deleted_at IS NULL").bind(id, userId).first();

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
      files: { ...(scene.files || {}), ...(body.files && typeof body.files === "object" ? body.files : {}) }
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

/* ---- daily backup of the index, its own file: thought/daily/YYYY-MM-DD.json ----
   Scenes stay where they are in R2. */
const KEEP_DAYS = 365;
export async function backupThought(env) {
  const [topics, pages] = await db(env).batch([
    db(env).prepare("SELECT * FROM topics ORDER BY id"),
    db(env).prepare("SELECT * FROM pages ORDER BY id")
  ]);
  const day = new Date().toISOString().slice(0, 10);
  const key = `thought/daily/${day}.json`;
  await env.BACKUPS.put(key, JSON.stringify({ takenAt: new Date().toISOString(), topics: topics.results, pages: pages.results }), {
    httpMetadata: { contentType: "application/json" }
  });
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  let cursor;
  do {
    const list = await env.BACKUPS.list({ prefix: "thought/daily/", cursor });
    const old = list.objects.map((o) => o.key).filter((k) => k.slice(14, 24) < cutoff);
    if (old.length) await env.BACKUPS.delete(old);
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return { key, topics: topics.results.length, pages: pages.results.length };
}

/** /api/thought... : to anyone but an admin session it does not exist. */
export async function thought(request, env, url, userId) {
  if (!(await isAdmin(request, env))) return json({ error: "not found" }, 404);
  const parts = url.pathname.split("/").filter(Boolean).slice(2); // after api/thought
  const m = request.method;
  if (!parts.length && m === "GET") return json({ userId, ...(await home(env, userId)) });
  if (parts[0] === "access" && parts.length === 1 && m === "GET") return json({ admin: true });
  if (parts[0] === "backup" && parts.length === 1 && m === "POST") return json(await backupThought(env));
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
