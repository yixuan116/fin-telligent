/**
 * Targets, server side: roles from job alerts, in a D1 database of their
 * own (TARGETS_DB). worker.js routes /api/targets/* here and touches no
 * other data of it.
 *
 * Two ways in:
 *   - /api/targets/import, for Claude: a bearer token that must equal the
 *     Worker secret TARGETS_WRITE_TOKEN. This route alone has no session.
 *   - everything else: an admin session, as Sweet Spot (the label of the
 *     link the session signed in with is in ADMIN_INVITES). Anyone else
 *     gets 403.
 *
 * Every write says who made it: `by: "manual"` from the page, the import
 * is always the agent. For agent writes:
 *   a. a field whose field_sources value is "manual" is never overwritten;
 *   b. a soft-deleted role is never brought back or recreated.
 * Roles match on lower(trim(company)) + lower(trim(title)).
 */

const FIELDS = {
  company: "text", company_domain: "domain", title: "text",
  verdict: ["go", "hold", "pass", ""],
  received_at: "time", source: "textnull", platform: "textnull",
  email_link: "url", posting_url: "url", jd: "long", hm_person_id: "ref",
  applied_at: "date", applied_match: "match", category: "category"
};
/* A role's category, exactly one of these; Claude assigns it, no rule here does. */
const CATEGORIES = ["R&D / Product", "GTM", "Ops / Supply Chain", "Corporate", "Accounting", "Non-finance"];
const MAX_IMPORT = 500;
/* A role is soft-deleted this many days after its alert email arrived. */
const EXPIRE_DAYS = 30;

const db = (env) => env.TARGETS_DB;
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

class Bad extends Error {}

/** Keep only known fields, each in its own shape. Unknown keys are ignored. */
function clean(input) {
  const out = {};
  for (const [k, kind] of Object.entries(FIELDS)) {
    if (!(k in input)) continue;
    let v = input[k];
    if (Array.isArray(kind)) {
      v = v == null ? "" : String(v).trim().toLowerCase();
      if (!kind.includes(v)) throw new Bad(`${k} must be one of go, hold, pass or empty`);
    } else if (kind === "text") {
      v = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    } else if (kind === "textnull") {
      v = v == null || String(v).trim() === "" ? null : String(v).replace(/\s+/g, " ").trim().slice(0, 200);
    } else if (kind === "long") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim().slice(0, 50000);
    } else if (kind === "domain") {
      v = v == null ? "" : String(v).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
      if (v && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(v)) throw new Bad("company_domain must be a domain, like example.com");
      v = v || null;
    } else if (kind === "url") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim().slice(0, 2000);
      if (v !== null && !/^https?:\/\/\S+$/i.test(v)) throw new Bad(`${k} must be an http or https address`);
    } else if (kind === "time") {
      if (v == null || v === "") v = null;
      else if (typeof v === "number") v = Math.round(v < 1e12 ? v * 1000 : v);
      else { const t = Date.parse(String(v)); if (Number.isNaN(t)) throw new Bad("received_at must be a time"); v = t; }
    } else if (kind === "date") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim().slice(0, 10);
      if (v !== null && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Bad(`${k} must be YYYY-MM-DD`);
    } else if (kind === "match") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim().toLowerCase();
      if (v !== null && v !== "exact" && v !== "maybe") throw new Bad(`${k} must be exact, maybe or empty`);
    } else if (kind === "category") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim();
      if (v !== null && !CATEGORIES.includes(v)) throw new Bad(`${k} must be one of ${CATEGORIES.join(", ")}`);
    } else if (kind === "ref") {
      v = v == null || v === "" ? null : Number(v);
      if (v !== null && !Number.isInteger(v)) throw new Bad(`${k} must be an id`);
    }
    out[k] = v;
  }
  return out;
}

const sources = (row) => { try { return JSON.parse(row.field_sources || "{}"); } catch { return {}; } };
const shape = (row) => row && { ...row, field_sources: sources(row) };
const empty = (v) => v == null || v === "";
const getRow = (env, id) => db(env).prepare("SELECT * FROM roles WHERE id = ?1").bind(id).first();
const byKey = (env, company, title) => db(env)
  .prepare("SELECT * FROM roles WHERE lower(trim(company)) = lower(trim(?1)) AND lower(trim(title)) = lower(trim(?2))")
  .bind(company, title).first();

async function list(env) {
  const { results } = await db(env)
    .prepare("SELECT * FROM roles WHERE deleted_at IS NULL ORDER BY COALESCE(received_at, created_at) DESC, id DESC").all();
  return { roles: results.map(shape) };
}

async function insert(env, v, by) {
  const now = Date.now();
  const fs = Object.fromEntries(Object.keys(v).map((k) => [k, by]));
  const cols = [...Object.keys(v), "field_sources", "created_at", "updated_at"];
  const vals = [...Object.values(v), JSON.stringify(fs), now, now];
  return db(env)
    .prepare(`INSERT INTO roles (${cols.join(", ")}) VALUES (${cols.map((_, i) => "?" + (i + 1)).join(", ")}) RETURNING *`)
    .bind(...vals).first();
}

/** Write the fields that may change; returns the new row, or null if none did. */
async function write(env, row, v, by) {
  const fs = sources(row), sets = {};
  for (const k of Object.keys(v)) {
    /* A value confirmed by hand is the user's, even unchanged. */
    if (v[k] === row[k]) { if (by === "manual" && fs[k] !== "manual") { sets[k] = v[k]; fs[k] = by; } continue; }
    if (by !== "manual") {
      if (fs[k] === "manual") continue;
      if (empty(v[k]) && !empty(row[k])) continue;   /* the agent never blanks a field */
    }
    sets[k] = v[k]; fs[k] = by;
  }
  /* The key may not move onto another role's. */
  if ("company" in sets || "title" in sets) {
    const c = sets.company ?? row.company, t = sets.title ?? row.title;
    if (!c || !t) throw new Bad("company and title cannot be empty");
    const other = await byKey(env, c, t);
    if (other && other.id !== row.id) throw new Bad("another role has that company and title");
  }
  const keys = Object.keys(sets);
  if (!keys.length) return null;
  return db(env)
    .prepare(`UPDATE roles SET ${keys.map((k, i) => `${k} = ?${i + 1}`).join(", ")}, field_sources = ?${keys.length + 1}, updated_at = ?${keys.length + 2} WHERE id = ?${keys.length + 3} RETURNING *`)
    .bind(...keys.map((k) => sets[k]), JSON.stringify(fs), Date.now(), row.id).first();
}

async function update(env, id, input, by) {
  const row = await getRow(env, id);
  if (!row || row.deleted_at) return { status: 404, body: { error: "not found" } };
  const out = await write(env, row, clean(input), by);
  return { status: 200, body: { row: shape(out || row) } };
}

async function softDelete(env, id) {
  const row = await getRow(env, id);
  if (!row) return { status: 404, body: { error: "not found" } };
  if (!row.deleted_at) await db(env).prepare("UPDATE roles SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2").bind(Date.now(), id).run();
  return { status: 200, body: { ok: true } };
}

/** Soft-delete many roles at once (Clear, for a whole day). Live ones
    only; deleted ones stay as they are. */
async function softDeleteMany(env, body) {
  const ids = body && body.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every((x) => Number.isInteger(x))) throw new Bad("ids must be a list of role ids");
  const now = Date.now();
  const r = await db(env)
    .prepare(`UPDATE roles SET deleted_at = ?1, updated_at = ?1 WHERE deleted_at IS NULL AND id IN (SELECT value FROM json_each(?2))`)
    .bind(now, JSON.stringify(ids)).run();
  return { deleted: (r.meta && r.meta.changes) || 0 };
}

/** Roles whose alert email arrived more than EXPIRE_DAYS ago (received_at,
    or created_at when there is none) are soft-deleted, as Clear does; an
    import never brings them back. */
export async function expireTargets(env) {
  const now = Date.now();
  const r = await db(env)
    .prepare("UPDATE roles SET deleted_at = ?1, updated_at = ?1 WHERE deleted_at IS NULL AND COALESCE(received_at, created_at) < ?2")
    .bind(now, now - EXPIRE_DAYS * 86400000).run();
  const n = (r.meta && r.meta.changes) || 0;
  console.log(`targets: expired ${n} role(s) older than ${EXPIRE_DAYS} days`);
  return n;
}

/** Upsert by company + title, as the agent. */
async function importRoles(env, body) {
  const roles = body && body.roles;
  if (!Array.isArray(roles)) throw new Bad("body must be {roles: [...]}");
  if (roles.length > MAX_IMPORT) throw new Bad(`at most ${MAX_IMPORT} roles at a time`);
  const out = { added: 0, updated: 0, skipped: 0, errors: [] };
  for (let i = 0; i < roles.length; i++) {
    try {
      const r = roles[i];
      if (!r || typeof r !== "object" || Array.isArray(r)) throw new Bad("each role must be an object");
      const v = clean(r);
      if (!v.company || !v.title) throw new Bad("company and title are required");
      const row = await byKey(env, v.company, v.title);
      if (!row) { await insert(env, v, "agent"); out.added++; continue; }
      if (row.deleted_at) { out.skipped++; continue; }
      /* The key fields stay as first written. */
      delete v.company; delete v.title;
      (await write(env, row, v, "agent")) ? out.updated++ : out.skipped++;
    } catch (e) {
      if (!(e instanceof Bad)) throw e;
      out.skipped++; out.errors.push({ index: i, error: e.message });
    }
  }
  return out;
}

/* ---- who may use it ---- */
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
/* Compared as hashes, so the time taken says nothing about the token. */
async function tokenOk(request, env) {
  const want = String(env.TARGETS_WRITE_TOKEN || "");
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") || "");
  if (!want || !m) return false;
  const [a, b] = await Promise.all([sha256Hex(m[1]), sha256Hex(want)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readBody(request) {
  const raw = await request.text();
  let body;
  try { body = raw.trim() ? JSON.parse(raw) : {}; } catch { throw new Bad("body must be JSON"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Bad("body must be an object");
  return body;
}

/* ---- daily backup, its own file: targets/daily/YYYY-MM-DD.json ----
   The daily job (worker.js's cron) calls this, and expiry runs right
   after the backup is written. A backup asked for by hand skips expiry. */
const KEEP_DAYS = 365;
export async function backupTargets(env, { expire = true } = {}) {
  const { results } = await db(env).prepare("SELECT * FROM roles ORDER BY id").all();
  const day = new Date().toISOString().slice(0, 10);
  const key = `targets/daily/${day}.json`;
  await env.BACKUPS.put(key, JSON.stringify({ takenAt: new Date().toISOString(), roles: results }), {
    httpMetadata: { contentType: "application/json" }
  });
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  let cursor;
  do {
    const listed = await env.BACKUPS.list({ prefix: "targets/daily/", cursor });
    const old = listed.objects.map((o) => o.key).filter((k) => k.slice(14, 24) < cutoff);
    if (old.length) await env.BACKUPS.delete(old);
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
  const expired = expire ? await expireTargets(env) : 0;
  return { key, roles: results.length, expired };
}

/** POST /api/targets/import : the bearer token, no session. */
export async function targetsImport(request, env) {
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!(await tokenOk(request, env))) return json({ error: "unauthorized" }, 401);
  try {
    return json(await importRoles(env, await readBody(request)));
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, 400);
    throw e;
  }
}

/** /api/targets... : admin sessions only; anyone else gets 403. */
export async function targets(request, env, url) {
  if (!(await isAdmin(request, env))) return json({ error: "forbidden" }, 403);
  const parts = url.pathname.split("/").filter(Boolean).slice(2); // after api/targets
  const m = request.method;
  try {
    if (!parts.length && m === "GET") return json(await list(env));
    if (parts[0] === "access" && parts.length === 1 && m === "GET") return json({ admin: true });
    if (parts[0] === "backup" && parts.length === 1 && m === "POST") return json(await backupTargets(env, { expire: false }));
    if (parts[0] === "clear" && parts.length === 1 && m === "POST") return json(await softDeleteMany(env, await readBody(request)));
    const id = Number(parts[1]);
    if (parts[0] === "roles" && parts.length === 2 && Number.isInteger(id)) {
      let r;
      if (m === "PATCH") { const body = await readBody(request); r = await update(env, id, body, body.by === "manual" ? "manual" : "agent"); }
      else if (m === "DELETE") r = await softDelete(env, id);
      else return json({ error: "method not allowed" }, 405);
      return json(r.body, r.status);
    }
    return json({ error: "not found" }, 404);
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, 400);
    throw e;
  }
}
