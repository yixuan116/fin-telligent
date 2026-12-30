/**
 * Pipeline, server side: people and their job posts, in a D1 database of
 * their own (PIPELINE_DB). worker.js only routes /api/pipeline/* here; this
 * module decides who may use it and touches no other data.
 *
 * Admin: every link opens the same account, so admin is the label of the
 * link a session signed in with (ADMIN_INVITES in wrangler.toml). That one
 * label is looked up, read-only, in the main database's sessions table,
 * which is where sign-ins live; nothing of Pipeline's is stored there.
 *
 * Every write says who made it: `by: "manual"` from the page, anything else
 * counts as an agent. Two rules hold for agent writes:
 *   a. a field whose field_sources value is "manual" is never overwritten;
 *   b. a soft-deleted record is never brought back or recreated. People
 *      match on full_name + company, posts on source_screenshot (or, with
 *      none, on person + hiring_for).
 * Deletes are soft: deleted_at is set and the row stays.
 *
 * Status is the one field outside these rules: it changes over time, so
 * the latest write wins, from the page, an agent or MCP alike, and it is
 * never in field_sources. setStatus is its only writer; the bulk import
 * and a create never set it, so a person starts, and stays, at 未联系
 * until someone picks another.
 *
 * Signals (who put whose post in my feed) are only read here; they are
 * written through MCP (mcp/server/pages.js).
 */

const PEOPLE = {
  full_name: "text", title: "text", company: "text",
  role_type: "role", connection: "connection", tag_label: "label",
  photo: "textnull", reports_to: "ref",
  reports_to_confidence: ["confirmed", "inferred"],
  name_incomplete: "bool", email: "textnull", email_source: "textnull",
  found_via: "textnull"   // where the person was found: free text, no format check
};
const POSTS = {
  person_id: "ref", hiring_for: "text", post_date: "date",
  link: "textnull", source_screenshot: "textnull"
};
const TABLES = { people: PEOPLE, posts: POSTS };
const CONNECTIONS = ["1st", "follow", "none"];
/* How much one signal counts, by kind; signals of the same pair add up. */
export const SIGNAL_WEIGHT = { post: 3, repost: 2, comment: 1, like: 1 };

/* A person's role: finance, recruiter, business, or "" for not known.
   Posting, reposting and liking are actions (posts, signals), not roles.
   The older values still arrive from callers and mean the same as before. */
export const ROLES = ["finance", "recruiter", "business"];
const OLD_ROLE = { hm: "finance", poster: "finance", signal: "" };
export const roleOf = (v) => (v == null ? "" : v in OLD_ROLE ? OLD_ROLE[v] : v);

/* The role is stored in its own column, role; role_type and is_signal
   keep what they held before 0002, and legacy_role names it (see
   migrations/0002-company-main-line.sql). These two are the only way
   between the stored row and the role_type everyone else sees. A row the
   migration has not reached yet reads from its old columns. */
export function roleOut(row) {
  if (!row) return row;
  const legacy = row.legacy_role != null ? row.legacy_role : row.is_signal ? "signal" : row.role_type;
  const role = row.legacy_role != null ? row.role || "" : roleOf(legacy === "signal" ? "signal" : legacy);
  return { ...row, legacy_role: legacy, role, role_type: role };
}
/** The columns to write for these fields; before, the row as it stands, or null for a new one. */
export function roleIn(v, before) {
  if (!("role_type" in v)) return before ? v : { ...v, legacy_role: "" };
  const { role_type, ...rest } = v;
  return { ...rest, role: role_type || null, legacy_role: before ? before.legacy_role : "" };
}

const db = (env) => env.PIPELINE_DB;

/* ---- status: a preset, one typed before, or new text ----
   The presets are not stored; status_options holds the typed ones, oldest
   first, each label once. The page keeps the colours. */
export const STATUS_PRESETS = ["未联系", "已发待回", "有来有回"];
export const STATUS_MAX = 40;
export const statusText = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
/** The labels typed by hand, oldest first. */
export async function statusOptions(env) {
  const { results } = await db(env).prepare("SELECT label FROM status_options ORDER BY created_at, id").all();
  return results.map((r) => r.label);
}
/** Set a person's status, the latest write winning. New text becomes an
    option; one that is there already, in any case, is reused. Empty text
    changes nothing. The row as it stands after, or null for no live person. */
export async function setStatus(env, id, raw) {
  const v = statusText(raw);
  if (v.length > STATUS_MAX) throw new Bad(`status must be ${STATUS_MAX} characters at most`);
  const row = await getRow(env, "people", id);
  if (!row || row.deleted_at) return null;
  if (!v) return row;
  const same = (x) => x.toLowerCase() === v.toLowerCase();
  let label = STATUS_PRESETS.find(same);
  if (!label) {
    const hit = (await statusOptions(env)).find(same);
    label = hit || v;
  }
  if (label === row.status) return row;
  const stmts = [];
  if (!STATUS_PRESETS.includes(label)) {
    stmts.push(db(env).prepare("INSERT INTO status_options (label, created_at) VALUES (?1, ?2) ON CONFLICT(label) DO NOTHING").bind(label, Date.now()));
  }
  stmts.push(db(env).prepare("UPDATE people SET status = ?1, updated_at = ?2 WHERE id = ?3 AND deleted_at IS NULL RETURNING *").bind(label, Math.max(Date.now(), row.updated_at + 1), id));
  const out = (await db(env).batch(stmts)).at(-1).results[0];
  return out ? roleOut(out) : null;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });

class Bad extends Error {}

/** Keep only known fields, each in its own shape. Unknown keys are ignored. */
function clean(table, input) {
  const spec = TABLES[table], out = {};
  for (const [k, kind] of Object.entries(spec)) {
    if (!(k in input)) continue;
    let v = input[k];
    if (Array.isArray(kind)) {
      if (!kind.includes(v)) throw new Bad(`${k} must be one of ${kind.join(", ")}`);
    } else if (kind === "text") {
      v = String(v ?? "").trim().slice(0, 200);
    } else if (kind === "textnull") {
      v = v == null || String(v).trim() === "" ? null : String(v).trim().slice(0, 2000);
    } else if (kind === "bool") {
      v = v === true || v === 1 || v === "true" ? 1 : 0;
    } else if (kind === "date") {
      v = v == null || v === "" ? null : String(v).trim();
      if (v !== null && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Bad(`${k} must be YYYY-MM-DD`);
    } else if (kind === "role") {
      v = roleOf(v === "" ? null : v);
      if (v !== "" && !ROLES.includes(v)) throw new Bad(`${k} must be one of ${ROLES.join(", ")} or empty`);
    } else if (kind === "label") {
      v = v == null || String(v).trim() === "" ? null : String(v).replace(/\s+/g, " ").trim();
      if (v !== null && v.length > 12) throw new Bad(`${k} must be 12 characters at most`);
    } else if (kind === "connection") {
      v = v == null || v === "" ? null : v;
      if (v !== null && !CONNECTIONS.includes(v)) throw new Bad(`${k} must be one of ${CONNECTIONS.join(", ")}`);
    } else if (kind === "ref") {
      v = v == null || v === "" ? null : Number(v);
      if (v !== null && !Number.isInteger(v)) throw new Bad(`${k} must be an id`);
    }
    out[k] = v;
  }
  return out;
}

const shape = (row) => row && {
  ...roleOut(row),
  is_signal: undefined, role: undefined, legacy_role: undefined,
  name_incomplete: row.name_incomplete === undefined ? undefined : !!row.name_incomplete,
  field_sources: (() => { try { return JSON.parse(row.field_sources || "{}"); } catch { return {}; } })()
};

const getRow = async (env, table, id) =>
  roleOut(await db(env).prepare(`SELECT * FROM ${table} WHERE id = ?1`).bind(id).first());

const norm = (s) => String(s || "").trim().toLowerCase();

/** A post's person and a person's manager must be live people; a manager
    may not sit below the person in the chain. */
async function checkRefs(env, table, id, v) {
  if (table === "posts" && "person_id" in v) {
    const p = v.person_id && await getRow(env, "people", v.person_id);
    if (!p || p.deleted_at) throw new Bad("person_id must name a person");
  }
  if (table === "people" && v.reports_to != null) {
    if (v.reports_to === id) throw new Bad("a person cannot report to themselves");
    let cur = await getRow(env, "people", v.reports_to);
    if (!cur || cur.deleted_at) throw new Bad("reports_to must name a person");
    for (let hops = 0; cur && cur.reports_to != null && hops < 100; hops++) {
      if (cur.reports_to === id) throw new Bad("that would make a loop in reports_to");
      cur = await getRow(env, "people", cur.reports_to);
    }
  }
}

async function insert(env, table, v, by) {
  if (table === "posts" && v.person_id == null) throw new Bad("person_id is required");
  await checkRefs(env, table, null, v);
  const now = Date.now();
  const fs = Object.fromEntries(Object.keys(v).map((k) => [k, by]));
  const stored = table === "people" ? roleIn(v, null) : v;
  const cols = [...Object.keys(stored), "field_sources", "created_at", "updated_at"];
  const vals = [...Object.values(stored), JSON.stringify(fs), now, now];
  const row = await db(env)
    .prepare(`INSERT INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((_, i) => "?" + (i + 1)).join(", ")}) RETURNING *`)
    .bind(...vals).first();
  return row;
}

/** Update one record. Agent writes skip manual fields and deleted rows. */
async function update(env, table, id, input, by) {
  const row = await getRow(env, table, id);
  if (!row) return { status: 404, body: { error: "not found" } };
  if (row.deleted_at) {
    return by === "manual"
      ? { status: 404, body: { error: "deleted" } }
      : { status: 200, body: { skipped: "deleted", id } };
  }
  const v = clean(table, input);
  const fs = shape(row).field_sources;
  const kept = [];
  for (const k of Object.keys(v)) {
    if (by !== "manual" && fs[k] === "manual") { delete v[k]; kept.push(k); continue; }
    /* A tag or a photo confirmed by hand is the user's, even unchanged. */
    const claims = by === "manual" && fs[k] !== "manual" && (k === "connection" || k === "photo");
    if (v[k] === row[k] && !claims) { delete v[k]; continue; }
    fs[k] = by;
  }
  /* A name typed by hand is a whole name. */
  if (by === "manual" && "full_name" in v && !("name_incomplete" in v) && row.name_incomplete) {
    v.name_incomplete = 0; fs.name_incomplete = "manual";
  }
  if (!Object.keys(v).length) return { status: 200, body: { row: shape(row), kept } };
  await checkRefs(env, table, id, v);
  const stored = table === "people" ? roleIn(v, row) : v;
  const sets = Object.keys(stored).map((k, i) => `${k} = ?${i + 1}`);
  const n = Object.keys(stored).length;
  const out = await db(env)
    .prepare(`UPDATE ${table} SET ${sets.join(", ")}, field_sources = ?${n + 1}, updated_at = ?${n + 2} WHERE id = ?${n + 3} RETURNING *`)
    .bind(...Object.values(stored), JSON.stringify(fs), Date.now(), id).first();
  return { status: 200, body: { row: shape(out), kept } };
}

/** A person's PATCH: status through setStatus, every other field by update's rules. */
async function updatePerson(env, id, body, by) {
  const { status, ...rest } = body;
  if (status === undefined) return update(env, "people", id, body, by);
  const row = await setStatus(env, id, status);
  if (!row) return { status: 404, body: { error: "not found" } };
  if (!Object.keys(clean("people", rest)).length) return { status: 200, body: { row: shape(row), kept: [] } };
  return update(env, "people", id, rest, by);
}

/** The record an agent write is about, deleted or not. */
async function findExisting(env, table, v) {
  if (table === "people") {
    if (!v.full_name) return null;
    return db(env)
      .prepare("SELECT * FROM people WHERE lower(trim(full_name)) = ?1 AND lower(trim(company)) = ?2 ORDER BY deleted_at IS NULL DESC, id LIMIT 1")
      .bind(norm(v.full_name), norm(v.company)).first();
  }
  if (v.source_screenshot) {
    return db(env)
      .prepare("SELECT * FROM posts WHERE source_screenshot = ?1 ORDER BY deleted_at IS NULL DESC, id LIMIT 1")
      .bind(v.source_screenshot).first();
  }
  if (v.person_id != null && v.hiring_for) {
    return db(env)
      .prepare("SELECT * FROM posts WHERE person_id = ?1 AND lower(trim(hiring_for)) = ?2 ORDER BY deleted_at IS NULL DESC, id LIMIT 1")
      .bind(v.person_id, norm(v.hiring_for)).first();
  }
  return null;
}

/** Create, or for an agent, update the match instead; never revive one. */
async function create(env, table, input, by) {
  const v = clean(table, input);
  if (by !== "manual") {
    const hit = await findExisting(env, table, v);
    if (hit && hit.deleted_at) return { status: 200, body: { skipped: "deleted", id: hit.id } };
    if (hit) {
      const r = await update(env, table, hit.id, input, by);
      return { status: r.status, body: { ...r.body, matched: true } };
    }
  }
  const row = await insert(env, table, v, by);
  return { status: 201, body: { row: shape(row), created: true } };
}

async function softDelete(env, table, id) {
  const row = await getRow(env, table, id);
  if (!row) return { status: 404, body: { error: "not found" } };
  if (row.deleted_at) return { status: 200, body: { ok: true, already: true } };
  const now = Date.now();
  const stmts = [db(env).prepare(`UPDATE ${table} SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2`).bind(now, id)];
  /* A person's posts go with them, stamped the same moment. */
  if (table === "people") {
    stmts.push(db(env).prepare("UPDATE posts SET deleted_at = ?1, updated_at = ?1 WHERE person_id = ?2 AND deleted_at IS NULL").bind(now, id));
  }
  await db(env).batch(stmts);
  return { status: 200, body: { ok: true } };
}

async function list(env) {
  const [people, posts] = await db(env).batch([
    db(env).prepare("SELECT * FROM people WHERE deleted_at IS NULL ORDER BY id"),
    db(env).prepare("SELECT posts.* FROM posts JOIN people ON people.id = posts.person_id WHERE posts.deleted_at IS NULL AND people.deleted_at IS NULL ORDER BY posts.id")
  ]);
  const [cols, vals] = await db(env).batch([
    db(env).prepare("SELECT id, name, position FROM custom_columns WHERE deleted_at IS NULL ORDER BY position, id"),
    db(env).prepare("SELECT v.column_id, v.person_id, v.value FROM custom_values v JOIN custom_columns c ON c.id = v.column_id WHERE c.deleted_at IS NULL")
  ]);
  const emails = await db(env).prepare("SELECT e.id, e.person_id, e.email, e.source, e.created_by, e.created_at FROM person_emails e JOIN people p ON p.id = e.person_id WHERE e.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY e.id").all();
  const links = await db(env).prepare("SELECT l.id, l.person_id, l.url, l.created_by, l.created_at FROM person_links l JOIN people p ON p.id = l.person_id WHERE l.deleted_at IS NULL AND p.deleted_at IS NULL ORDER BY l.id").all();
  return { people: people.results.map(shape), posts: posts.results.map(shape), columns: cols.results, values: vals.results, emails: emails.results, links: links.results, signals: await liveSignals(env), companies: await companyList(env), status_options: await statusOptions(env) };
}
/** Companies with facts of their own: {key, name, is_agency}. */
export async function companyList(env) {
  const { results } = await db(env).prepare("SELECT key, name, is_agency FROM companies ORDER BY key").all();
  return results.map((c) => ({ ...c, is_agency: !!c.is_agency }));
}
/** Live signals between two live people, each with its weight. */
export async function liveSignals(env) {
  const { results } = await db(env).prepare(`SELECT s.id, s.from_person_id, s.to_person_id, s.kind, s.date, s.post_id FROM signals s
    JOIN people f ON f.id = s.from_person_id JOIN people t ON t.id = s.to_person_id
    WHERE s.deleted_at IS NULL AND f.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY s.id`).all();
  return results.map((s) => ({ ...s, weight: SIGNAL_WEIGHT[s.kind] }));
}

/* ---- work emails: any number per person, email + source, free text ----
   No format check and no length limit. Entries made by hand are manual;
   an agent may add entries (an exact repeat of a live or deleted one is
   skipped, so nothing removed comes back) but never edits or removes a
   manual one. Deletes are soft. */
const free = (v) => String(v ?? "").trim();
export async function addEmail(env, body, by) {
  const pid = Number(body.person_id);
  const person = Number.isInteger(pid) && await getRow(env, "people", pid);
  if (!person || person.deleted_at) throw new Bad("person_id must name a person");
  const email = free(body.email), source = free(body.source);
  if (by !== "manual") {
    if (!email) throw new Bad("email is required");
    const hit = await db(env).prepare("SELECT * FROM person_emails WHERE person_id = ?1 AND lower(email) = ?2 ORDER BY deleted_at IS NULL DESC, id LIMIT 1").bind(pid, email.toLowerCase()).first();
    if (hit) return { status: 200, body: { skipped: hit.deleted_at ? "deleted" : "exists", id: hit.id } };
  }
  const now = Date.now();
  const row = await db(env)
    .prepare("INSERT INTO person_emails (person_id, email, source, created_by, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?5) RETURNING id, person_id, email, source, created_by, created_at")
    .bind(pid, email, source, by, now).first();
  return { status: 201, body: { row, created: true } };
}
export async function editEmail(env, id, body, by) {
  const row = await db(env).prepare("SELECT * FROM person_emails WHERE id = ?1").bind(id).first();
  if (!row || row.deleted_at) return { status: 404, body: { error: "not found" } };
  if (by !== "manual" && row.created_by === "manual") return { status: 200, body: { kept: true, id } };
  const email = "email" in body ? free(body.email) : row.email;
  const source = "source" in body ? free(body.source) : row.source;
  /* Touched by hand, it is the user's from then on. */
  const out = await db(env)
    .prepare("UPDATE person_emails SET email = ?1, source = ?2, created_by = ?3, updated_at = ?4 WHERE id = ?5 RETURNING id, person_id, email, source, created_by, created_at")
    .bind(email, source, by === "manual" ? "manual" : row.created_by, Date.now(), id).first();
  return { status: 200, body: { row: out } };
}
export async function deleteEmail(env, id, by) {
  const row = await db(env).prepare("SELECT * FROM person_emails WHERE id = ?1").bind(id).first();
  if (!row) return { status: 404, body: { error: "not found" } };
  if (row.deleted_at) return { status: 200, body: { ok: true, already: true } };
  if (by !== "manual" && row.created_by === "manual") return { status: 200, body: { kept: true, id } };
  const now = Date.now();
  await db(env).prepare("UPDATE person_emails SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2").bind(now, id).run();
  return { status: 200, body: { ok: true } };
}

/* ---- a person's own links: any number, any http or https address ----
   As work emails, with three differences: the address is checked, the same
   one twice is kept once, and deleted_by tells an address removed by hand,
   which an agent never adds back, from one an agent removed itself. A
   post's link is the post's own (posts.link) and is never looked at here. */
const LINK_COLS = "id, person_id, url, created_by, created_at";
/** Why this cannot be a link, or "" when it can. */
export function linkError(v) {
  const s = free(v);
  try { if (!/\s/.test(s) && /^https?:\/\//i.test(s) && new URL(s).hostname) return ""; } catch {}
  return "must be one http or https address";
}
const goodLink = (v) => { const why = linkError(v); if (why) throw new Bad("A link " + why); return free(v); };
/** The person's link with exactly this address; for an agent, also one
    removed by hand (deleted_at is set). Null when there is none. */
export const linkTwin = (env, pid, url, by) => db(env)
  .prepare(`SELECT * FROM person_links WHERE person_id = ?1 AND url = ?2 AND (deleted_at IS NULL${by === "manual" ? "" : " OR deleted_by = 'manual'"}) ORDER BY deleted_at IS NULL DESC, id LIMIT 1`)
  .bind(pid, free(url)).first();
export async function addLink(env, body, by) {
  const pid = Number(body.person_id);
  const person = Number.isInteger(pid) && await getRow(env, "people", pid);
  if (!person || person.deleted_at) throw new Bad("person_id must name a person");
  const url = goodLink(body.url), hit = await linkTwin(env, pid, url, by);
  if (hit && hit.deleted_at) return { status: 200, body: { skipped: "deleted", id: hit.id } };
  if (hit) {
    /* Typed by hand too, it is the user's from then on. */
    const own = by === "manual" && hit.created_by !== "manual" ? (await editLink(env, hit.id, {}, by)).body : {};
    return { status: 200, body: { ...own, skipped: "exists", id: hit.id } };
  }
  const row = await db(env)
    .prepare(`INSERT INTO person_links (person_id, url, created_by, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4) RETURNING ${LINK_COLS}`)
    .bind(pid, url, by, Date.now()).first();
  return { status: 201, body: { row, created: true } };
}
export async function editLink(env, id, body, by) {
  const row = await db(env).prepare("SELECT * FROM person_links WHERE id = ?1").bind(id).first();
  if (!row || row.deleted_at) return { status: 404, body: { error: "not found" } };
  if (by !== "manual" && row.created_by === "manual") return { status: 200, body: { kept: true, id } };
  const url = "url" in body ? goodLink(body.url) : row.url;
  const hit = url === row.url ? null : await linkTwin(env, row.person_id, url, by);
  if (hit) throw new Bad(hit.deleted_at ? "That link was removed by hand, so it is not added again" : "That link is already there");
  const out = await db(env)
    .prepare(`UPDATE person_links SET url = ?1, created_by = ?2, updated_at = ?3 WHERE id = ?4 AND deleted_at IS NULL RETURNING ${LINK_COLS}`)
    .bind(url, by === "manual" ? "manual" : row.created_by, Date.now(), id).first();
  return out ? { status: 200, body: { row: out } } : { status: 404, body: { error: "not found" } };
}
export async function deleteLink(env, id, by) {
  const row = await db(env).prepare("SELECT * FROM person_links WHERE id = ?1").bind(id).first();
  if (!row) return { status: 404, body: { error: "not found" } };
  if (row.deleted_at) return { status: 200, body: { ok: true, already: true } };
  if (by !== "manual" && row.created_by === "manual") return { status: 200, body: { kept: true, id } };
  await db(env).prepare("UPDATE person_links SET deleted_at = ?1, updated_at = ?1, deleted_by = ?2 WHERE id = ?3 AND deleted_at IS NULL").bind(Date.now(), by, id).run();
  return { status: 200, body: { ok: true } };
}

/* ---- columns added by hand in the table ----
   A column is a name; its values are one per person and count as manual,
   so an agent write never replaces one. Deleting a column is soft. */
const colName = (v) => String(v ?? "").trim().slice(0, 60);
async function addColumn(env, body) {
  const name = colName(body.name);
  if (!name) throw new Bad("name is required");
  const now = Date.now();
  const row = await db(env)
    .prepare("INSERT INTO custom_columns (name, position, created_at, updated_at) VALUES (?1, (SELECT coalesce(max(position), 0) + 1 FROM custom_columns), ?2, ?2) RETURNING id, name, position")
    .bind(name, now).first();
  return { status: 201, body: { column: row } };
}
async function renameColumn(env, id, body) {
  const name = colName(body.name);
  if (!name) throw new Bad("name is required");
  const row = await db(env)
    .prepare("UPDATE custom_columns SET name = ?1, updated_at = ?2 WHERE id = ?3 AND deleted_at IS NULL RETURNING id, name, position")
    .bind(name, Date.now(), id).first();
  return row ? { status: 200, body: { column: row } } : { status: 404, body: { error: "not found" } };
}
async function deleteColumn(env, id) {
  const now = Date.now();
  const r = await db(env).prepare("UPDATE custom_columns SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2 AND deleted_at IS NULL").bind(now, id).run();
  return r.meta.changes ? { status: 200, body: { ok: true } } : { status: 404, body: { error: "not found" } };
}
async function setValue(env, body, by) {
  const cid = Number(body.column_id), pid = Number(body.person_id);
  if (!Number.isInteger(cid) || !Number.isInteger(pid)) throw new Bad("column_id and person_id are required");
  const col = await db(env).prepare("SELECT id FROM custom_columns WHERE id = ?1 AND deleted_at IS NULL").bind(cid).first();
  const person = await getRow(env, "people", pid);
  if (!col || !person || person.deleted_at) throw new Bad("no such column or person");
  const value = String(body.value ?? "").trim().slice(0, 2000);
  const cur = await db(env).prepare("SELECT source FROM custom_values WHERE column_id = ?1 AND person_id = ?2").bind(cid, pid).first();
  if (by !== "manual" && cur && cur.source === "manual") return { status: 200, body: { kept: true } };
  await db(env)
    .prepare("INSERT INTO custom_values (column_id, person_id, value, source, updated_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(column_id, person_id) DO UPDATE SET value = excluded.value, source = excluded.source, updated_at = excluded.updated_at")
    .bind(cid, pid, value, by, Date.now()).run();
  return { status: 200, body: { column_id: cid, person_id: pid, value } };
}

/**
 * Bulk import, always as the agent:
 *   { people: [{full_name, company, title, role_type, found_via?, reports_to_name?, ...}],
 *     posts:  [{full_name, company, hiring_for, post_date, link, source_screenshot}] }
 * A post names its person by person_id, or by full_name + company.
 */
async function importAll(env, body) {
  const people = Array.isArray(body.people) ? body.people : [];
  const posts = Array.isArray(body.posts) ? body.posts : [];
  const tally = () => ({ created: 0, updated: 0, skipped: 0, errors: [] });
  const out = { people: tally(), posts: tally() };
  const count = (t, r) => r.body.created ? t.created++ : r.body.skipped ? t.skipped++ : t.updated++;

  const ids = new Map();
  const idOf = async (name, company) => {
    const k = norm(name) + "|" + norm(company);
    if (ids.has(k)) return ids.get(k);
    const hit = await findExisting(env, "people", { full_name: name, company });
    return hit && !hit.deleted_at ? hit.id : null;
  };

  for (const [i, p] of people.entries()) {
    try {
      const { reports_to_name, ...rest } = p || {};
      const r = await create(env, "people", rest, "agent");
      count(out.people, r);
      const id = r.body.row ? r.body.row.id : null;
      if (id) ids.set(norm(rest.full_name) + "|" + norm(rest.company), id);
    } catch (e) { out.people.errors.push({ index: i, error: e.message }); }
  }
  /* Managers by name, once everyone named in this import exists. */
  for (const [i, p] of people.entries()) {
    if (!p || !p.reports_to_name) continue;
    try {
      const id = await idOf(p.full_name, p.company);
      const boss = await idOf(p.reports_to_name, p.company);
      if (id && boss) {
        const fields = { reports_to: boss };
        if (p.reports_to_confidence) fields.reports_to_confidence = p.reports_to_confidence;
        await update(env, "people", id, fields, "agent");
      }
    } catch (e) { out.people.errors.push({ index: i, error: e.message }); }
  }
  for (const [i, q] of posts.entries()) {
    try {
      const { full_name, company, ...rest } = q || {};
      if (rest.person_id == null) rest.person_id = await idOf(full_name, company);
      if (rest.person_id == null) throw new Bad("no live person for this post");
      count(out.posts, await create(env, "posts", rest, "agent"));
    } catch (e) { out.posts.errors.push({ index: i, error: e.message }); }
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
/* Unlabelled sessions predate link labels and are not admin. */
export async function isAdmin(request, env) {
  const raw = cookie(request, SESSION_COOKIE);
  if (!raw) return false;
  const row = await env.DB
    .prepare("SELECT invite FROM sessions WHERE token_hash = ?1 AND expires_at > ?2")
    .bind(await sha256Hex(raw), Date.now()).first();
  const allowed = String(env.ADMIN_INVITES || "").split(",").map((s) => s.trim()).filter(Boolean);
  return !!(row && row.invite && allowed.includes(row.invite));
}

/* ---- daily backup, its own file: pipeline/daily/YYYY-MM-DD.json ---- */
const KEEP_DAYS = 365;
export async function backupPipeline(env) {
  const [people, posts, columns, values, emails, links, signals, companies, statuses] = await db(env).batch([
    db(env).prepare("SELECT * FROM people ORDER BY id"),
    db(env).prepare("SELECT * FROM posts ORDER BY id"),
    db(env).prepare("SELECT * FROM custom_columns ORDER BY id"),
    db(env).prepare("SELECT * FROM custom_values ORDER BY column_id, person_id"),
    db(env).prepare("SELECT * FROM person_emails ORDER BY id"),
    db(env).prepare("SELECT * FROM person_links ORDER BY id"),
    db(env).prepare("SELECT * FROM signals ORDER BY id"),
    db(env).prepare("SELECT * FROM companies ORDER BY key"),
    db(env).prepare("SELECT * FROM status_options ORDER BY id")
  ]);
  const day = new Date().toISOString().slice(0, 10);
  const key = `pipeline/daily/${day}.json`;
  await env.BACKUPS.put(key, JSON.stringify({ takenAt: new Date().toISOString(), people: people.results, posts: posts.results, custom_columns: columns.results, custom_values: values.results, person_emails: emails.results, person_links: links.results, signals: signals.results, companies: companies.results, status_options: statuses.results }), {
    httpMetadata: { contentType: "application/json" }
  });
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  let cursor;
  do {
    const list = await env.BACKUPS.list({ prefix: "pipeline/daily/", cursor });
    const old = list.objects.map((o) => o.key).filter((k) => k.slice(15, 25) < cutoff);
    if (old.length) await env.BACKUPS.delete(old);
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
  return { key, people: people.results.length, posts: posts.results.length, emails: emails.results.length, links: links.results.length, status_options: statuses.results.length };
}

/** /api/pipeline... : to anyone but an admin session it does not exist. */
export async function pipeline(request, env, url) {
  if (!(await isAdmin(request, env))) return json({ error: "not found" }, 404);
  const parts = url.pathname.split("/").filter(Boolean).slice(2); // after api/pipeline
  const m = request.method;
  let body = {};
  /* A DELETE may carry a body too, for `by`. */
  if (m === "POST" || m === "PATCH" || m === "PUT" || m === "DELETE") {
    const raw = await request.text();
    try { body = raw.trim() ? JSON.parse(raw) : {}; } catch { return json({ error: "body must be JSON" }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "body must be an object" }, 400);
  }
  const by = body.by === "manual" ? "manual" : "agent";
  try {
    if (!parts.length && m === "GET") return json(await list(env));
    if (parts[0] === "access" && parts.length === 1 && m === "GET") return json({ admin: true });
    if (parts[0] === "backup" && parts.length === 1 && m === "POST") return json(await backupPipeline(env));
    if (parts[0] === "import" && parts.length === 1 && m === "POST") return json(await importAll(env, body));
    if (parts[0] === "columns") {
      const id = Number(parts[1]);
      let r;
      if (parts.length === 1 && m === "POST") r = await addColumn(env, body);
      else if (parts.length === 2 && Number.isInteger(id) && m === "PATCH") r = await renameColumn(env, id, body);
      else if (parts.length === 2 && Number.isInteger(id) && m === "DELETE") r = await deleteColumn(env, id);
      else return json({ error: "not found" }, 404);
      return json(r.body, r.status);
    }
    if (parts[0] === "emails") {
      const id = Number(parts[1]);
      let r;
      if (parts.length === 1 && m === "POST") r = await addEmail(env, body, by);
      else if (parts.length === 2 && Number.isInteger(id) && m === "PATCH") r = await editEmail(env, id, body, by);
      else if (parts.length === 2 && Number.isInteger(id) && m === "DELETE") r = await deleteEmail(env, id, by);
      else return json({ error: "not found" }, 404);
      return json(r.body, r.status);
    }
    if (parts[0] === "links") {
      const id = Number(parts[1]);
      let r;
      if (parts.length === 1 && m === "POST") r = await addLink(env, body, by);
      else if (parts.length === 2 && Number.isInteger(id) && m === "PATCH") r = await editLink(env, id, body, by);
      else if (parts.length === 2 && Number.isInteger(id) && m === "DELETE") r = await deleteLink(env, id, by);
      else return json({ error: "not found" }, 404);
      return json(r.body, r.status);
    }
    if (parts[0] === "values" && parts.length === 1 && m === "PUT") {
      const r = await setValue(env, body, by);
      return json(r.body, r.status);
    }
    const table = parts[0];
    if (!TABLES[table]) return json({ error: "not found" }, 404);
    if (parts.length === 1 && m === "POST") {
      const r = await create(env, table, body, by);
      return json(r.body, r.status);
    }
    const id = Number(parts[1]);
    if (parts.length === 2 && Number.isInteger(id)) {
      let r;
      if (m === "PATCH") r = table === "people" ? await updatePerson(env, id, body, by) : await update(env, table, id, body, by);
      else if (m === "DELETE") r = await softDelete(env, table, id);
      else return json({ error: "method not allowed" }, 405);
      return json(r.body, r.status);
    }
    return json({ error: "not found" }, 404);
  } catch (e) {
    if (e instanceof Bad) return json({ error: e.message }, 400);
    throw e;
  }
}
