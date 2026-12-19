/**
 * Personal Agent, server side.
 *
 * It hands out a session when someone opens a private link, reads and
 * writes one JSON state per user without ever overwriting a newer write,
 * backs every state up to R2 once a day, and leaves everything else to
 * the static assets.
 *
 * There are no passwords. A link carries a token; D1 holds only that
 * token's SHA-256, so the table is useless to anyone who reads it, and a
 * link is revoked by deleting its row.
 */

import { pipeline, backupPipeline } from "./pipeline/server/api.js";
import { thought, backupThought } from "./thought/server/api.js";
import { targets, targetsImport, backupTargets } from "./targets/server/api.js";
import { mcp, mcpLog } from "./mcp/server/api.js";
import { chatTurn, isQuota, QUOTA_LINE } from "./shared/model.js";

const YEAR_SECONDS = 31536000;
const MAX_STATE_BYTES = 1024 * 1024;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const SESSION_COOKIE = "pa_session";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

const text = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
  });

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The user this request belongs to, or null. Expired rows never match. */
async function userFor(request, env) {
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) return null;
  const row = await env.DB
    .prepare("SELECT user_id FROM sessions WHERE token_hash = ?1 AND expires_at > ?2")
    .bind(await sha256Hex(raw), Date.now())
    .first();
  return row ? row.user_id : null;
}

/** /join?t=... : trade a private link for a session cookie. */
async function join(request, env, url) {
  const token = url.searchParams.get("t") || "";
  if (!token) return text("This link is missing its token.", 400);

  const invite = await env.DB
    .prepare("SELECT user_id, label FROM invites WHERE token_hash = ?1")
    .bind(await sha256Hex(token))
    .first();
  if (!invite) return text("This link is not valid. Ask for a new one.", 403);

  /* The session remembers which link opened it, so one link's devices can
     be signed out without touching the others. */
  const session = newToken();
  await env.DB
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at, invite) VALUES (?1, ?2, ?3, ?4)")
    .bind(await sha256Hex(session), invite.user_id, Date.now() + YEAR_SECONDS * 1000, invite.label || "")
    .run();

  /* Old sessions for this user are left alone on purpose: the same person
     signs in from a phone and a laptop on the same link. */
  return new Response(null, {
    status: 302,
    headers: {
      location: "/",
      "cache-control": "no-store",
      "set-cookie":
        `${SESSION_COOKIE}=${session}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${YEAR_SECONDS}`
    }
  });
}

/* The reply names the account it belongs to. The page keeps that name
   beside its cache, so a cache from another account can be recognised
   and dropped instead of being merged into this one. */
async function getState(userId, env) {
  const row = await env.DB
    .prepare("SELECT state, updated_at FROM states WHERE user_id = ?1")
    .bind(userId)
    .first();
  return json({
    userId,
    state: row ? JSON.parse(row.state) : null,
    updatedAt: row ? row.updated_at : 0
  });
}

/* A write names the version it was built on. If someone else wrote in the
   meantime, nothing is overwritten: the caller gets the current state back
   (409), merges item by item, and tries again. */
async function putState(request, userId, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "body must be JSON" }, 400);
  }
  const state = body && body.state;
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return json({ error: "state must be an object" }, 400);
  }
  const base = body.baseUpdatedAt;
  if (typeof base !== "number") return json({ error: "baseUpdatedAt required, reload the page" }, 409);

  /* A write says which account it was written for. If that is not this
     one, it is a cache left on the device by someone else and it is
     refused: the current state goes back instead, and the page starts
     again from it. */
  if (body.owner !== userId) {
    const cur = await getState(userId, env);
    return new Response(cur.body, { status: 409, headers: cur.headers });
  }

  const blob = JSON.stringify(state);
  if (blob.length > MAX_STATE_BYTES) return json({ error: "state too large" }, 413);

  const now = Date.now();
  const res = base === 0
    ? await env.DB
        .prepare("INSERT INTO states (user_id, state, updated_at) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO NOTHING")
        .bind(userId, blob, now).run()
    : await env.DB
        .prepare("UPDATE states SET state = ?2, updated_at = ?3 WHERE user_id = ?1 AND updated_at = ?4")
        .bind(userId, blob, now, base).run();

  if (!res.meta || res.meta.changes !== 1) {
    const cur = await getState(userId, env);
    return new Response(cur.body, { status: 409, headers: cur.headers });
  }
  return json({ ok: true, userId, updatedAt: now });
}

/* ---- day photos ----
   One object per photo under the owner's own prefix, which is also how a
   read is authorised: a key that does not start with your id is not yours
   to fetch. The page sends an already compressed JPEG. */
function photoKey(userId, name) {
  return `${userId}/${name}`;
}

/* An optional ?p= groups a picture under the page it belongs to, so a
   page taken away can take its pictures with it. It is checked against a
   narrow shape, never passed through: a key is always below the owner's
   own prefix. */
const PREFIX_OK = /^[A-Za-z0-9_-]{1,40}$/;

async function putPhoto(request, userId, env, url) {
  const group = url.searchParams.get("p") || "";
  if (group && !PREFIX_OK.test(group)) return json({ error: "bad prefix" }, 400);

  const body = await request.arrayBuffer();
  if (!body.byteLength) return json({ error: "empty" }, 400);
  if (body.byteLength > MAX_PHOTO_BYTES) return json({ error: "photo too large" }, 413);

  const key = photoKey(userId, (group ? group + "/" : "") + crypto.randomUUID() + ".jpg");
  await env.PHOTOS.put(key, body, { httpMetadata: { contentType: "image/jpeg" } });
  return json({ key });
}

async function getPhoto(key, userId, env) {
  if (!key.startsWith(userId + "/")) return json({ error: "not found" }, 404);
  const obj = await env.PHOTOS.get(key);
  if (!obj) return json({ error: "not found" }, 404);
  return new Response(obj.body, {
    headers: {
      "content-type": obj.httpMetadata?.contentType || "image/jpeg",
      /* Private to one person and immutable once written. */
      "cache-control": "private, max-age=31536000, immutable"
    }
  });
}

async function deletePhoto(key, userId, env) {
  if (!key.startsWith(userId + "/")) return json({ error: "not found" }, 404);
  await env.PHOTOS.delete(key);
  return json({ ok: true });
}

/* ---- the chat dock ----
   The Calendar, Key Materials, Targets and Sweet Spot docks ask the app's
   one model here (shared/model.js); Train of Thought asks it through its
   own reader. Each dock sends its own context and, only if it may write,
   its own tools; tool calls go back to the page, which carries them out
   by its own rules and asks again with the results. Nothing is stored. */
const MAX_CHAT_BYTES = 2 * 1024 * 1024;
const ROLES = new Set(["system", "user", "assistant", "tool"]);

async function dockChat(request, env) {
  const raw = await request.text();
  if (raw.length > MAX_CHAT_BYTES) return json({ error: "message too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: "body must be JSON" }, 400); }
  const messages = body && body.messages, tools = (body && body.tools) || [];
  if (!Array.isArray(messages) || !messages.length || messages.length > 40 || !messages.every((m) => m && ROLES.has(m.role)))
    return json({ error: "messages required" }, 400);
  if (!Array.isArray(tools) || tools.length > 20) return json({ error: "bad tools" }, 400);
  try {
    return json(await chatTurn(env, { messages, tools }));
  } catch (e) {
    if (isQuota(e)) return json({ error: QUOTA_LINE, quota: true }, 429);
    return json({ error: "The model did not answer." }, 502);
  }
}

/* ---- Key Materials: Claude's write path ----
   POST /api/materials/items {section, text}, with the MATERIALS_WRITE_TOKEN
   secret as a bearer token in place of a session. Append only: it puts
   one new block at the top of the named section, making the section when
   there is none by that name, and never edits or removes anything. It
   writes through the same version check as the page, so a device that
   wrote in between is never overwritten; the devices pick the block up on
   their next pull. The account is the admin's, the one the admin links
   (ADMIN_INVITES) open. */
const MAX_ITEM_CHARS = 4000;

async function bearerOk(request, want) {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
  if (!want || !m) return false;
  /* Compared as hashes, so the time taken says nothing about the token. */
  const [a, b] = await Promise.all([sha256Hex(m[1]), sha256Hex(String(want))]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function materialsItem(request, env) {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!(await bearerOk(request, env.MATERIALS_WRITE_TOKEN))) return json({ error: "unauthorized" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "body must be JSON" }, 400); }
  const name = typeof body?.section === "string" ? body.section.replace(/\s+/g, " ").trim() : "";
  const item = typeof body?.text === "string" ? body.text.trim() : "";
  if (!name || !item) return json({ error: "section and text are both required" }, 400);
  if (name.length > 40) return json({ error: "section name is at most 40 characters" }, 400);
  if (item.length > MAX_ITEM_CHARS) return json({ error: `text is at most ${MAX_ITEM_CHARS} characters` }, 413);

  const admins = String(env.ADMIN_INVITES || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!admins.length) return json({ error: "no account to write to" }, 404);
  const owner = await env.DB
    .prepare(`SELECT user_id FROM invites WHERE label IN (${admins.map((_, i) => "?" + (i + 1)).join(",")}) LIMIT 1`)
    .bind(...admins).first();
  if (!owner) return json({ error: "no account to write to" }, 404);

  /* Someone else may write between the read and the write: read again and
     add the block to what is there now. */
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await env.DB
      .prepare("SELECT state, updated_at FROM states WHERE user_id = ?1").bind(owner.user_id).first();
    if (!row) return json({ error: "nothing saved yet" }, 404);
    const state = JSON.parse(row.state);
    const secsAll = state.secs && typeof state.secs === "object" && !Array.isArray(state.secs) ? state.secs : null;
    const canvas = (state.canvases || []).find((c) => c && secsAll && Array.isArray(secsAll[c.id]))
      || (state.canvases || []).find((c) => c && c.type === "blank" && (c.id === "c1795812602618608" || c.name === "Key Materials"));
    if (!canvas) return json({ error: "there is no Key Materials page" }, 404);
    /* The page makes its first sections itself, the first time it opens. */
    if (!secsAll || !Array.isArray(secsAll[canvas.id]))
      return json({ error: "Key Materials has no sections yet: open it in the app once" }, 409);
    const secs = secsAll[canvas.id];
    const want = name.toLowerCase();
    let sec = secs.find((s) => s && String(s.name).trim().toLowerCase() === want);
    const created = !sec;
    if (!sec) { sec = { id: "s" + newId(), name }; secs.push(sec); }
    state.pages = state.pages && typeof state.pages === "object" && !Array.isArray(state.pages) ? state.pages : {};
    const blocks = Array.isArray(state.pages[canvas.id]) ? state.pages[canvas.id] : (state.pages[canvas.id] = []);
    const first = secs[0] && secs[0].id;
    const sectionOf = (b) => (secs.some((s) => s && s.id === b.s) ? b.s : first);
    const at = blocks.findIndex((b) => b && sectionOf(b) === sec.id);
    const block = { id: newId(), t: "p", text: item, s: sec.id };
    blocks.splice(at < 0 ? blocks.length : at, 0, block);

    const blob = JSON.stringify(state);
    if (blob.length > MAX_STATE_BYTES) return json({ error: "state too large" }, 413);
    const now = Math.max(Date.now(), row.updated_at + 1);
    const res = await env.DB
      .prepare("UPDATE states SET state = ?2, updated_at = ?3 WHERE user_id = ?1 AND updated_at = ?4")
      .bind(owner.user_id, blob, now, row.updated_at).run();
    if (res.meta && res.meta.changes === 1)
      return json({ ok: true, section: sec.name, sectionCreated: created, id: block.id, updatedAt: now }, 201);
  }
  return json({ error: "the page kept changing, try again" }, 409);
}
/* The page's own kind of id: milliseconds and a random tail. */
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

/* ---- daily backup ----
   Every user's full state goes to R2 as daily/YYYY-MM-DD.json. Anything
   older than 365 days is removed in the same run. */
const KEEP_DAYS = 365;

async function backup(env) {
  const [{ results }, versions] = await env.DB.batch([
    env.DB.prepare("SELECT user_id, state, updated_at FROM states"),
    env.DB.prepare("SELECT * FROM mcp_versions ORDER BY id")
  ]);
  const day = new Date().toISOString().slice(0, 10);
  const doc = {
    takenAt: new Date().toISOString(),
    users: results.map((r) => ({ user_id: r.user_id, updated_at: r.updated_at, state: JSON.parse(r.state) })),
    mcp_versions: versions.results
  };
  await env.BACKUPS.put(`daily/${day}.json`, JSON.stringify(doc), {
    httpMetadata: { contentType: "application/json" }
  });

  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  let cursor;
  do {
    const list = await env.BACKUPS.list({ prefix: "daily/", cursor });
    const old = list.objects.map((o) => o.key).filter((k) => k.slice(6, 16) < cutoff);
    if (old.length) await env.BACKUPS.delete(old);
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);

  return { key: `daily/${day}.json`, users: results.length };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/join") return join(request, env, url);

    /* Claude's connector: the secret in the path is checked there. */
    if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) return mcp(request, env, url);

    /* Claude's write path for Targets: a bearer token, checked there, in
       place of a session. Only this one route. */
    if (url.pathname === "/api/targets/import") return targetsImport(request, env);
    /* And for Key Materials, the same way: Claude adds a block. */
    if (url.pathname === "/api/materials/items") return materialsItem(request, env);

    if (url.pathname.startsWith("/api/")) {
      const userId = await userFor(request, env);
      if (!userId) return json({ error: "no session" }, 401);
      if (url.pathname === "/api/pipeline" || url.pathname.startsWith("/api/pipeline/")) return pipeline(request, env, url);
      if (url.pathname === "/api/thought" || url.pathname.startsWith("/api/thought/")) return thought(request, env, url, userId);
      if (url.pathname === "/api/targets" || url.pathname.startsWith("/api/targets/")) return targets(request, env, url);

      if (url.pathname === "/api/mcp-log") return mcpLog(request, env, userId);

      if (url.pathname === "/api/state") {
        if (request.method === "GET") return getState(userId, env);
        if (request.method === "PUT") return putState(request, userId, env);
        return json({ error: "method not allowed" }, 405);
      }
      if (url.pathname === "/api/chat") return request.method === "POST" ? dockChat(request, env) : json({ error: "method not allowed" }, 405);
      /* Run today's backup now, e.g. before a risky change. */
      if (url.pathname === "/api/backup" && request.method === "POST") return json(await backup(env));

      if (url.pathname === "/api/photo" && request.method === "POST") {
        return putPhoto(request, userId, env, url);
      }
      if (url.pathname.startsWith("/api/photo/")) {
        const key = decodeURIComponent(url.pathname.slice("/api/photo/".length));
        if (request.method === "GET") return getPhoto(key, userId, env);
        if (request.method === "DELETE") return deletePhoto(key, userId, env);
        return json({ error: "method not allowed" }, 405);
      }
      return json({ error: "not found" }, 404);
    }

    /* Anything else is a file. Assets that exist are served before this
       Worker runs at all; this catches the rest. */
    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(backup(env));
    ctx.waitUntil(backupPipeline(env));
    ctx.waitUntil(backupThought(env));
    ctx.waitUntil(backupTargets(env));
  }
};
