/**
 * MCP's reach into the pages that are not in the saved state: Targets,
 * Sweet Spot and Train of Thought. Each is a tab its own module draws, with
 * a D1 database of its own, so states.canvases never names them. Here they
 * are listed as canvases and their rows as items; nothing is copied or moved.
 *
 * Ids: every table counts from 1, so an item's id here is its row id plus
 * an offset per table. The offsets stand above any id the page makes
 * (Date.now() * 1000), and inside what a number holds exactly.
 *
 * Sections: Train of Thought's topics; on Targets, the values of a role's
 * verdict, which the app fixes, so items move between them but the
 * sections themselves cannot change. Sweet Spot's sections are its
 * companies, newest post first: an item moves to one by its company, and a
 * company's one fact, is_agency, is set on its section. Its role sections
 * (role:finance and the older role:hm, role:poster, role:recruiter) are
 * still taken by add_items and move_item, where they set role_type.
 *
 * Writes keep the modules' own rules for an agent: a field set by hand is
 * never overwritten, deletes are soft, and a deleted record is not made
 * again. Only what delete_item or delete_section removed can be restored.
 * Sweet Spot's signals are not items: add_signal and delete_signal write
 * them; nor are work emails, which add_email, update_email and delete_email
 * write through the page's own rules in pipeline/server/api.js; nor are a
 * person's own links, which update_link and delete_link write the same way,
 * and which link on add_item, add_items and update_item only ever adds to. A
 * post's link is a field of the post and stays apart from them. A person's
 * status is the one field set by the latest write: it goes through the
 * page's own setStatus, is never in by_hand and is never refused. A person's avatar is the photo the page shows: the same field and
 * the same place in R2 as one put in by hand.
 * A Train of Thought page's text boxes are the text elements of its
 * drawing: get_texts reads them, add_texts and update_text write them
 * through the module's own saveScene, which merges by element version, so
 * strokes drawn meanwhile on any device stay; update_text also moves a box. What an agent writes goes on
 * the page's AI layer, as the chat's own writes do (customData.ai and
 * writeRun); a text box typed on the page is by hand and never changed here.
 * The version kept in mcp_versions is in another database than the row, so
 * it is written first, and taken back if the write does not happen.
 */
import { z } from "zod";
import { Refused, check, day, webLink, words, secName } from "./common.js";
import { readScene, saveScene } from "../../thought/server/api.js";
import { roleIn, roleOut, roleOf, ROLES, liveSignals, companyList, SIGNAL_WEIGHT, addEmail, editEmail, deleteEmail, addLink, editLink, deleteLink, linkTwin, linkError, setStatus, statusOptions, STATUS_PRESETS, STATUS_MAX } from "../../pipeline/server/api.js";

const PAGES = [
  { id: "targets", name: "🎯 Targets", type: "targets" },
  { id: "sweet-spot", name: "🏹 Sweet Spot", type: "people" },
  { id: "thought", name: "🚂 Train of Thought", type: "drawings" }
];
const PAGE_CHARS = 60000;   // about what one get_canvas answer holds of a long page

/* ---- the tables ---- */
const line = (max) => z.string().transform((v) => v.replace(/\s+/g, " ").trim()).pipe(z.string().max(max));
const lineNull = (max) => line(max).nullable().transform((v) => v || null);
const linkNull = webLink.or(z.literal("")).nullable().transform((v) => v || null);
/* A link of a person's own: added beside the others, so empty means nothing here. */
const ownLink = z.string().nullable().transform((v) => String(v ?? "").trim()).superRefine((v, ctx) => {
  const why = v ? linkError(v) : "cannot be empty on a person; delete_link removes one link";
  if (why) ctx.addIssue({ code: "custom", message: why });
});
const name = line(200).pipe(words(200));
const ref = z.number().int().positive().nullable();
const CATEGORIES = ["R&D / Product", "GTM", "Ops / Supply Chain", "Corporate", "Accounting", "Non-finance"];   // as targets/server/api.js

const KINDS = {
  role: {
    page: "targets", db: "TARGETS_DB", table: "roles", base: 5e15, needs: ["company", "title"], label: (r) => `${r.title} · ${r.company}`,
    refs: { hm_person_id: "person" },
    input: z.strictObject({
      company: name, title: name, company_domain: z.string().trim().toLowerCase().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, "must be a domain, like example.com"),
      verdict: z.enum(["go", "hold", "pass"]), category: z.enum(CATEGORIES),
      received_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "must be a date or an ISO time").transform((v) => Date.parse(v)),
      source: lineNull(200), platform: lineNull(200), email_link: linkNull, posting_url: linkNull,
      jd: z.string().trim().max(50000).nullable().transform((v) => v || null), hm_person_id: ref,
      applied_at: day.nullable(), applied_match: z.enum(["exact", "maybe"]).nullable()
    }).partial()
  },
  person: {
    page: "sweet-spot", db: "PIPELINE_DB", table: "people", base: 6e15, needs: ["full_name"], label: (r) => r.full_name,
    refs: { reports_to: "person" },
    input: z.strictObject({
      full_name: name, title: line(200), company: line(200),
      role_type: z.enum([...ROLES, "", "hm", "poster", "signal"]).nullable().transform(roleOf), tag_label: lineNull(12),
      connection: z.enum(["1st", "follow", "none"]).nullable(), avatar: z.string().min(1).nullable(),
      reports_to: ref, reports_to_confidence: z.enum(["confirmed", "inferred"]),
      name_incomplete: z.boolean().transform(Number), found_via: lineNull(2000),
      status: line(STATUS_MAX), link: ownLink
    }).partial()
  },
  post: {
    page: "sweet-spot", db: "PIPELINE_DB", table: "posts", base: 7e15, needs: ["person_id", "hiring_for"], label: (r) => r.hiring_for,
    refs: { person_id: "person" },
    input: z.strictObject({ person_id: z.number().int().positive(), hiring_for: name, post_date: day.nullable(), link: linkNull }).partial()
  },
  sheet: {
    page: "thought", db: "THOUGHT_DB", table: "pages", base: 8e15, needs: ["title"], label: (r) => r.title, refs: {},
    input: z.strictObject({ title: name, s: z.string() }).partial()
  }
};
const SPAN = 1e15, SIGNAL = 4e15, EMAIL = 3e15, LINK = 2e15;
const idOut = (kind, rowId) => KINDS[kind].base + rowId;
const locate = (itemId) => {
  const hit = Object.entries(KINDS).find(([, k]) => itemId > k.base && itemId < k.base + SPAN);
  return hit ? { kind: hit[0], k: hit[1], rowId: itemId - hit[1].base } : null;
};

/* The fixed sections: the field, and its values with the page's own words. */
const FIXED = {
  targets: { kind: "role", field: "verdict", pre: "verdict:", names: { go: "冲 (go)", hold: "待定 (hold)", pass: "不冲 (pass)", "": "No verdict" } },
  "sweet-spot": { kind: "person", field: "role_type", pre: "role:", names: { finance: "Finance", recruiter: "Recruiter", business: "Business", none: "No role" },
    /* The roles before company became the main line, still taken. */
    also: { hm: "finance", poster: "finance", signal: "none" } }
};
const COMPANY = "company:", NO_COMPANY = "company:none";
const companyKey = (c) => String(c || "").trim().toLowerCase();
const companyId = (c) => (companyKey(c) ? COMPANY + companyKey(c) : NO_COMPANY);
const TOPIC = /^topic:([1-9]\d{0,14})$/;
const fixedIds = (f) => [...Object.keys(f.names), ...Object.keys(f.also || {})].filter(Boolean).map((v) => f.pre + v);
const pageOfSection = (sid) => /^topic:/.test(sid) ? "thought" : sid.startsWith(COMPANY) ? "sweet-spot"
  : Object.keys(FIXED).find((p) => sid.startsWith(FIXED[p].pre)) || null;

export const pageList = () => PAGES.map((p) => ({ ...p }));
export const hasPage = (canvasId) => PAGES.some((p) => p.id === canvasId);
export const hasItem = (itemId) => !!locate(itemId);
export const hasSection = (sectionId) => !!pageOfSection(sectionId);

/* ---- rows ---- */
const pageName = (id) => PAGES.find((p) => p.id === id).name;
const sourcesOf = (row) => { try { return JSON.parse(row.field_sources || "{}") || {}; } catch { return {}; } };
const listJson = (v) => { try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a : []; } catch { return []; } };
const empty = (v) => v == null || v === "";
const marks = (n, from = 1) => Array.from({ length: n }, (_, i) => "?" + (i + from)).join(", ");

/** One live row, or null. A post of a deleted person, or a sheet of a
    deleted topic, is not live either, as on the pages. */
async function liveRow(env, user, kind, rowId) {
  const db = env[KINDS[kind].db];
  if (kind === "post") return db.prepare("SELECT q.* FROM posts q JOIN people p ON p.id = q.person_id WHERE q.id = ?1 AND q.deleted_at IS NULL AND p.deleted_at IS NULL").bind(rowId).first();
  if (kind === "sheet") return db.prepare("SELECT p.* FROM pages p JOIN topics t ON t.id = p.topic_id WHERE p.id = ?1 AND p.user_id = ?2 AND p.deleted_at IS NULL AND t.deleted_at IS NULL").bind(rowId, user).first();
  const row = await db.prepare(`SELECT * FROM ${KINDS[kind].table} WHERE id = ?1 AND deleted_at IS NULL`).bind(rowId).first();
  return kind === "person" ? roleOut(row) : row;
}
async function needRow(env, user, itemId) {
  const at = locate(itemId), row = await liveRow(env, user, at.kind, at.rowId);
  if (!row) throw new Refused("item_id: no item with that id");
  return { ...at, row };
}
const liveTopics = async (env, user) =>
  (await env.THOUGHT_DB.prepare("SELECT * FROM topics WHERE user_id = ?1 AND deleted_at IS NULL ORDER BY id").bind(user).all()).results;
async function topicOf(env, user, sid, field) {
  const m = TOPIC.exec(sid), topics = await liveTopics(env, user), t = m && topics.find((x) => x.id === Number(m[1]));
  if (!t) throw new Refused(`${field}: must be one of ${topics.map((x) => `topic:${x.id} (${x.title})`).join(", ") || "(there are none)"}`);
  return t;
}

/* The page's photo is the tools' avatar. */
const asSent = (f) => (f === "photo" ? "avatar" : f);

/* ---- avatars ---- */
const AVATAR_BYTES = 100 * 1024;
/** The image in a caller's base64, or why it cannot be used. */
function avatarOf(v) {
  const no = (why) => { throw new Refused("Invalid input: avatar: " + why); };
  const b64 = v.replace(/^data:image\/(?:png|jpe?g);base64,/i, "").replace(/\s+/g, "");
  if (b64.length > Math.ceil(AVATAR_BYTES / 3) * 4) no("must be 100 KB at most");
  let bytes;
  try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { no("must be a base64 image"); }
  if (bytes.length > AVATAR_BYTES) no("must be 100 KB at most");
  const starts = (...sig) => sig.every((x, i) => bytes[i] === x);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { bytes, ext: "png", type: "image/png" };
  if (starts(0xff, 0xd8, 0xff)) return { bytes, ext: "jpg", type: "image/jpeg" };
  return no("must be a PNG or JPG");
}
/* Beside the photos the page uploads, under the owner's own prefix. */
async function storeAvatar(env, user, img) {
  const key = `${user}/pipeline/${crypto.randomUUID()}.${img.ext}`;
  await env.PHOTOS.put(key, img.bytes, { httpMetadata: { contentType: img.type } });
  return key;
}
/* The address needs the app's own sign-in, as every photo there does. */
const withAvatar = (item, row, origin) =>
  !row.photo ? item : { ...item, avatar: /^https:\/\//.test(row.photo) ? row.photo : `${origin}/api/photo/${encodeURIComponent(row.photo)}` };

/** A row as an item: its words only, with nothing that is empty. by_hand
    names the fields a person set, which no tool here changes. */
function itemOf(kind, row) {
  if (kind === "sheet") return { id: idOut(kind, row.id), title: row.title, s: "topic:" + row.topic_id, updated_at: new Date(row.updated_at).toISOString() };
  const k = KINDS[kind], o = { id: idOut(kind, row.id) };
  for (const f of Object.keys(k.input.shape)) if (!empty(row[f])) o[f] = k.refs[f] ? idOut(k.refs[f], row[f]) : row[f];
  if (o.received_at) o.received_at = new Date(o.received_at).toISOString();
  if (kind === "person") { if (row.name_incomplete) o.name_incomplete = true; else delete o.name_incomplete; }
  const hand = Object.entries(sourcesOf(row)).filter(([, by]) => by === "manual").map(([f]) => f);
  if (hand.length) o.by_hand = hand.map(asSent);
  return o;
}

/* ---- reading ---- */
const laDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date(ms));

async function itemsOf(env, user, pageId, origin) {
  if (pageId === "targets") {
    const { results } = await env.TARGETS_DB.prepare("SELECT * FROM roles WHERE deleted_at IS NULL ORDER BY COALESCE(received_at, created_at) DESC, id DESC").all();
    return results.map((r) => ({ at: r.received_at || r.created_at, item: itemOf("role", r) }));
  }
  if (pageId === "sweet-spot") {
    const db = env.PIPELINE_DB;
    const [people, posts, emails, links, values] = (await db.batch([
      db.prepare("SELECT * FROM people WHERE deleted_at IS NULL ORDER BY id"),
      db.prepare("SELECT * FROM posts WHERE deleted_at IS NULL ORDER BY id"),
      db.prepare("SELECT id, person_id, email, source, created_by FROM person_emails WHERE deleted_at IS NULL ORDER BY id"),
      db.prepare("SELECT id, person_id, url, created_by FROM person_links WHERE deleted_at IS NULL ORDER BY id"),
      db.prepare("SELECT v.person_id, c.name, v.value FROM custom_values v JOIN custom_columns c ON c.id = v.column_id WHERE c.deleted_at IS NULL AND v.value <> '' ORDER BY c.position, c.id")
    ])).map((r) => r.results);
    const by = (rows) => { const m = new Map(); for (const r of rows) m.set(r.person_id, [...(m.get(r.person_id) || []), r]); return m; };
    const q = by(posts), e = by(emails), l = by(links), v = by(values);
    return byCompany(people, posts).map((p) => ({ item: {
      ...withAvatar(itemOf("person", roleOut(p)), p, origin), s: companyId(p.company),
      ...(q.has(p.id) ? { posts: q.get(p.id).map((x) => { const { person_id, ...rest } = itemOf("post", x); return rest; }) } : {}),
      ...(e.has(p.id) ? { emails: e.get(p.id).map(emailOut) } : {}),
      links: (l.get(p.id) || []).map(linkOut),
      ...(v.has(p.id) ? { columns: v.get(p.id).map((x) => ({ name: x.name, value: x.value })) } : {})
    } }));
  }
  const { results } = await env.THOUGHT_DB.prepare(`SELECT p.*, s.title AS sum_title, s.points, s.tags,
      (SELECT x.text FROM page_transcripts x WHERE x.page_id = p.id ORDER BY x.id DESC LIMIT 1) AS words
    FROM pages p JOIN topics t ON t.id = p.topic_id LEFT JOIN page_summaries s ON s.page_id = p.id
    WHERE p.user_id = ?1 AND p.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY p.topic_id, p.id`).bind(user).all();
  return results.map((r) => ({ item: {
    ...itemOf("sheet", r),
    ...(r.sum_title != null ? { summary: { title: r.sum_title, points: listJson(r.points), tags: listJson(r.tags) } } : {}),
    ...(r.words ? { transcript: r.words } : {})
  } }));
}

/** Latest post day of each person; "" when they have none. */
function latestPosts(posts) {
  const m = new Map();
  for (const q of posts) if (q.post_date && q.post_date > (m.get(q.person_id) || "")) m.set(q.person_id, q.post_date);
  return m;
}
/** People in their companies, as the page shows them: the company with
    the newest post first, the people with no company last, and in each
    company the person with the newest post first. */
function byCompany(people, posts) {
  const last = latestPosts(posts), of = (p) => last.get(p.id) || "", top = new Map();
  for (const p of people) { const k = companyKey(p.company); if (of(p) > (top.get(k) || "")) top.set(k, of(p)); }
  const rank = (p) => [companyKey(p.company) ? 0 : 1, top.get(companyKey(p.company)) || "", companyKey(p.company), of(p), p.id];
  return [...people].sort((a, b) => {
    const x = rank(a), y = rank(b);
    return x[0] - y[0] || y[1].localeCompare(x[1]) || x[2].localeCompare(y[2]) || y[3].localeCompare(x[3]) || x[4] - y[4];
  });
}
/** Sweet Spot's sections: its companies, in the order of their people. */
async function companySections(env, items) {
  const facts = new Map((await companyList(env)).map((c) => [c.key, c])), out = new Map();
  for (const { item } of items) if (!out.has(item.s)) {
    const k = item.s === NO_COMPANY ? "" : item.s.slice(COMPANY.length);
    out.set(item.s, { id: item.s, name: k ? item.company : "Company TBD", ...(k ? { is_agency: !!(facts.get(k) || {}).is_agency } : {}) });
  }
  return [...out.values()];
}

export async function getPage(env, user, { canvas_id, from, to, offset = 0, limit }, origin) {
  const page = PAGES.find((p) => p.id === canvas_id);
  if ((from || to) && canvas_id !== "targets") throw new Refused("Invalid input: from: a date range is for the calendar and Targets only");
  if (from && to && from > to) throw new Refused("Invalid input: to: is before from");
  let all = await itemsOf(env, user, canvas_id, origin);
  if (from || to) all = all.filter(({ at }) => { const d = laDay(at); return (!from || d >= from) && (!to || d <= to); });
  const items = [];
  let size = 0;
  for (const { item } of all.slice(offset, limit ? offset + limit : undefined)) {
    size += JSON.stringify(item).length;
    if (items.length && size > PAGE_CHARS) break;
    items.push(item);
  }
  const f = FIXED[canvas_id], next = offset + items.length;
  const people = canvas_id === "sweet-spot";
  const fixed = f && Object.entries(f.names).map(([v, n]) => ({ id: f.pre + (v || "none"), name: n }));
  const sections = people ? await companySections(env, all) : f ? fixed
    : (await liveTopics(env, user)).map((t) => ({ id: "topic:" + t.id, name: t.title }));
  return { ...page, sections, ...(people ? { role_sections: fixed } : {}), total: all.length, offset, ...(next < all.length ? { next_offset: next } : {}), items,
    ...(people ? { statuses: [...STATUS_PRESETS, ...(await statusOptions(env))], signals: (await liveSignals(env)).map(signalOut) } : {}) };
}

/* ---- writing ---- */
const logRow = (env, user, at, action, pageId, o) =>
  env.DB.prepare(`INSERT INTO mcp_versions (user_id, at, action, canvas_id, canvas_name, item_id, title, position, record, section_id)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, NULL, ?8, ?9) RETURNING id`)
    .bind(user, at, action, pageId, pageName(pageId), o.item_id || 0, String(o.title || "Untitled").slice(0, 120), o.before ? JSON.stringify(o.before) : null, o.section_id || null);

/** Keep the earlier version, then run(), which says whether it changed the
    row it was about; if it did not, the version goes again. */
async function logged(env, user, at, action, pageId, o, run) {
  const { id } = await logRow(env, user, at, action, pageId, o).first();
  let done = false;
  try { done = await run(); } finally {
    if (!done) await env.DB.prepare("DELETE FROM mcp_versions WHERE id = ?1").bind(id).run();
  }
  if (!done) throw new Refused("It changed in the meantime, so nothing was saved. Read the canvas again and retry.");
  return done;
}
const answer = (action, pageId, rest) => ({ ok: true, action, canvas_id: pageId, ...rest });

/** Ids in a caller's fields become row ids, each naming a live row. */
async function resolveRefs(env, user, kind, f, self) {
  const out = { ...f };
  for (const [field, to] of Object.entries(KINDS[kind].refs)) {
    if (out[field] == null) continue;
    const at = locate(out[field]);
    if (!at || at.kind !== to || !(await liveRow(env, user, to, at.rowId))) throw new Refused(`Invalid input: ${field}: must be the id of a person in Sweet Spot, from get_canvas`);
    out[field] = at.rowId;
  }
  /* A manager may not sit below the person, as on the page. */
  if (kind === "person" && out.reports_to != null && self != null) {
    for (let cur = out.reports_to, hops = 0; cur != null && hops < 100; hops++) {
      if (cur === self) throw new Refused("Invalid input: reports_to: that would make a loop");
      const r = await env.PIPELINE_DB.prepare("SELECT reports_to FROM people WHERE id = ?1").bind(cur).first();
      cur = r ? r.reports_to : null;
    }
  }
  return out;
}

/** The record these fields would double, deleted or not. */
function twin(env, kind, v) {
  if (kind === "role") return env.TARGETS_DB.prepare("SELECT * FROM roles WHERE lower(trim(company)) = lower(trim(?1)) AND lower(trim(title)) = lower(trim(?2))").bind(v.company, v.title).first();
  if (kind === "person") return env.PIPELINE_DB.prepare("SELECT * FROM people WHERE lower(trim(full_name)) = lower(trim(?1)) AND lower(trim(company)) = lower(trim(?2)) ORDER BY deleted_at IS NULL DESC, id LIMIT 1").bind(v.full_name, v.company || "").first();
  if (kind === "post") return env.PIPELINE_DB.prepare("SELECT * FROM posts WHERE person_id = ?1 AND lower(trim(hiring_for)) = lower(trim(?2)) ORDER BY deleted_at IS NULL DESC, id LIMIT 1").bind(v.person_id, v.hiring_for).first();
  return null;
}

/** Check every record first, then insert them in one batch. */
async function insertAll(env, user, kind, list, origin, where = () => "") {
  const k = KINDS[kind], rows = [], seen = new Set(), images = new Map(), statuses = new Map(), links = new Map();
  for (const [i, raw] of list.entries()) {
    const at = where(i);
    let f;
    try { f = check(k.input, raw); } catch (e) { throw e instanceof Refused && at ? new Refused(e.message.replace("Invalid input: ", "Invalid input: " + at)) : e; }
    const missing = k.needs.filter((x) => f[x] === undefined);
    if (missing.length) throw new Refused(`Invalid input: ${at}${missing.join(", ")}: required`);
    if (kind === "sheet") {
      const topic = f.s !== undefined ? await topicOf(env, user, f.s, "Invalid input: s") : (await liveTopics(env, user))[0];
      if (!topic) throw new Refused("There is no topic to add it to; add_section makes one.");
      rows.push({ user_id: user, topic_id: topic.id, title: f.title });
      continue;
    }
    const { avatar, status, ...plain } = f;
    /* On a post link is a field of its own; on a person it is the first of their links. */
    if (kind === "person" && plain.link !== undefined) { links.set(rows.length, plain.link); delete plain.link; }
    const v = await resolveRefs(env, user, kind, plain);
    if (avatar != null) images.set(rows.length, avatarOf(avatar));
    if (status) statuses.set(rows.length, status);
    const key = k.needs.concat(kind === "person" ? ["company"] : []).map((x) => String(v[x] ?? "").toLowerCase()).join("\n");
    const same = await twin(env, kind, v);
    if (same && same.deleted_at) throw new Refused(`${at}that one was deleted before, so it is not made again; restore_item brings it back if it was deleted here (item_id ${idOut(kind, same.id)})`);
    if (same) throw new Refused(`${at}that one is already there (item_id ${idOut(kind, same.id)})`);
    if (seen.has(key)) throw new Refused(`${at}the same one is in this list twice`);
    seen.add(key);
    rows.push(v);
  }
  for (const [i, img] of images) rows[i].photo = await storeAvatar(env, user, img);
  if (kind !== "sheet") rows.forEach((v, i) => { rows[i] = { ...(kind === "person" ? roleIn(v, null) : v), field_sources: JSON.stringify(Object.fromEntries(Object.keys(v).map((x) => [x, "agent"]))) }; });
  const now = Date.now(), db = env[k.db];
  let made;
  try {
    /* A person's link goes in right behind them, in the same transaction. */
    const out = await db.batch(rows.flatMap((r, i) => {
      const all = { ...r, created_at: now, updated_at: now }, cols = Object.keys(all);
      return [db.prepare(`INSERT INTO ${k.table} (${cols.join(", ")}) VALUES (${marks(cols.length)}) RETURNING *`).bind(...Object.values(all)),
        ...(links.has(i) ? [db.prepare("INSERT INTO person_links (person_id, url, created_by, created_at, updated_at) VALUES (last_insert_rowid(), ?1, 'agent', ?2, ?2) RETURNING *").bind(links.get(i), now)] : [])];
    }));
    let at = 0;
    made = rows.map((_, i) => {
      const row = out[at++].results[0];
      if (links.has(i)) links.set(i, out[at++].results[0]);
      return kind === "person" ? roleOut(row) : row;
    });
  } catch (e) {
    if (/UNIQUE/i.test(String(e && e.message))) throw new Refused("One of these is already there, so nothing was added.");
    throw e;
  }
  /* A sheet's drawing has its place in R2 named by its id, as the module does. */
  if (kind === "sheet") await db.batch(made.map((r) => db.prepare("UPDATE pages SET r2_key = ?1 WHERE id = ?2").bind(`thought/${user}/${r.id}.json`, r.id)));
  await env.DB.batch(made.map((r) => logRow(env, user, now, "add", k.page, { item_id: idOut(kind, r.id), title: k.label(r) }))
    .concat([...links].map(([i, l]) => logRow(env, user, now, "add", k.page, linkLog(made[i], l)))));
  /* A status given with a new person, as the page sets one. */
  for (const [i, st] of statuses) made[i] = (await setStatus(env, made[i].id, st)) || made[i];
  return made.map((r, i) => ({ ...withAvatar(itemOf(kind, r), r, origin), ...(links.has(i) ? { links: [linkOut(links.get(i))] } : {}) }));
}

export async function addPageItem(env, user, { canvas_id, ...fields }, origin) {
  const kind = canvas_id === "targets" ? "role" : canvas_id === "thought" ? "sheet" : "person_id" in fields ? "post" : "person";
  const [item] = await insertAll(env, user, kind, [fields], origin);
  return answer("add", canvas_id, { item });
}

export async function addPageItems(env, user, { section_id, items }, origin) {
  const pageId = pageOfSection(section_id), f = FIXED[pageId], kind = f ? f.kind : "sheet";
  const given = f ? await sectionValue(env, f, section_id, "section_id") : { s: section_id };
  if (!f) await topicOf(env, user, section_id, "section_id");
  if (!Array.isArray(items) || !items.length || items.length > 50) throw new Refused("Invalid input: items: send 1 to 50");
  const own = Object.keys(given)[0];
  if (items.some((x) => x && own in x)) throw new Refused(`Invalid input: items: the section comes from section_id, so an item has no ${own}`);
  return answer("add", pageId, { items: await insertAll(env, user, kind, items.map((x) => ({ ...x, ...given })), origin, (i) => `items.${i}.`) });
}

function fixedValue(f, sid, field) {
  if (!fixedIds(f).includes(sid)) throw new Refused(`${field}: must be one of ${fixedIds(f).join(", ")}${f.kind === "person" ? ", or a company's section id from get_canvas" : ""}`);
  const v = sid.slice(f.pre.length), to = (f.also || {})[v] || v;
  return to === "none" ? "" : to;
}
/** The field a section sets: a role, or on Sweet Spot a company. */
async function sectionValue(env, f, sid, field) {
  if (f.kind !== "person" || !sid.startsWith(COMPANY)) return { [f.field]: fixedValue(f, sid, field) };
  if (sid === NO_COMPANY) return { company: "" };
  const hit = await env.PIPELINE_DB.prepare("SELECT company FROM people WHERE lower(trim(company)) = ?1 AND deleted_at IS NULL ORDER BY id LIMIT 1").bind(sid.slice(COMPANY.length)).first();
  if (!hit) throw new Refused(`${field}: no company has that section id; add_item or update_item with company puts someone in a new one`);
  return { company: hit.company.trim() };
}

/** A person's status goes through the page's setStatus, after any other
    field: the latest write wins, so it is never refused for by_hand. */
async function changeRow(env, user, hit, f, origin) {
  if (hit.kind !== "person" || f.status === undefined) return changeFields(env, user, hit, f, origin);
  const { status, ...rest } = f;
  if (Object.keys(rest).length) await changeFields(env, user, hit, rest, origin);
  let row = await liveRow(env, user, "person", hit.rowId);
  if (!row) throw new Refused("item_id: no item with that id");
  if (status && status.toLowerCase() !== String(row.status).toLowerCase()) {
    const before = row;
    row = await logged(env, user, Date.now(), "update", hit.k.page, { item_id: idOut("person", hit.rowId), title: hit.k.label(row), before }, () => setStatus(env, hit.rowId, status));
  }
  return withAvatar(itemOf("person", row), row, origin);
}
async function changeFields(env, user, { kind, k, rowId, row }, f, origin) {
  if (!Object.keys(f).length) throw new Refused("Invalid input: send at least one field to change");
  const now = Math.max(Date.now(), row.updated_at + 1), db = env[k.db];
  const log = { item_id: idOut(kind, rowId), title: k.label({ ...row, ...f }), before: row };
  if (kind === "sheet") {
    const v = { title: f.title ?? row.title, topic_id: f.s !== undefined ? (await topicOf(env, user, f.s, "Invalid input: s")).id : row.topic_id };
    if (v.title === row.title && v.topic_id === row.topic_id) return itemOf(kind, row);
    /* updated_at is the drawing's version, so a title or a topic leaves it alone. */
    const out = await logged(env, user, now, "update", k.page, log, () => db
      .prepare("UPDATE pages SET title = ?1, topic_id = ?2 WHERE id = ?3 AND title = ?4 AND topic_id = ?5 AND deleted_at IS NULL RETURNING *")
      .bind(v.title, v.topic_id, rowId, row.title, row.topic_id).first());
    return itemOf(kind, out);
  }
  const { avatar, ...plain } = f, by = sourcesOf(row);
  const v = await resolveRefs(env, user, kind, plain, rowId), img = avatar == null ? null : avatarOf(avatar);
  /* Stands in for the new picture's key until nothing can refuse it. */
  if (avatar !== undefined) v.photo = img ? "new" : null;
  for (const x of Object.keys(v)) if (v[x] === row[x]) delete v[x];
  const keys = Object.keys(v);
  if (!keys.length) return withAvatar(itemOf(kind, row), row, origin);
  const hand = keys.filter((x) => by[x] === "manual");
  if (hand.length) throw new Refused(`${hand.map(asSent).join(", ")}: set by hand in the app, so it is only changed there; nothing was changed`);
  const blank = kind === "role" ? keys.filter((x) => empty(v[x]) && !empty(row[x])) : [];
  if (blank.length) throw new Refused(`${blank.join(", ")}: Targets keeps a value an agent would empty; nothing was changed`);
  if (kind === "role" && (v.company !== undefined || v.title !== undefined)) {
    const other = await twin(env, kind, { ...row, ...v });
    if (other && other.id !== rowId) throw new Refused("Invalid input: title: another role has that company and title");
  }
  for (const x of keys) by[x] = "agent";
  if (img) v.photo = await storeAvatar(env, user, img);
  const stored = kind === "person" ? roleIn(v, row) : v, cols = Object.keys(stored), n = cols.length;
  const out = await logged(env, user, now, "update", k.page, log, () => db
    .prepare(`UPDATE ${k.table} SET ${cols.map((x, i) => `${x} = ?${i + 1}`).join(", ")}, field_sources = ?${n + 1}, updated_at = ?${n + 2} WHERE id = ?${n + 3} AND updated_at = ?${n + 4} AND deleted_at IS NULL RETURNING *`)
    .bind(...Object.values(stored), JSON.stringify(by), now, rowId, row.updated_at).first());
  return withAvatar(itemOf(kind, kind === "person" ? roleOut(out) : out), out, origin);
}

export async function updatePageItem(env, user, { item_id, ...fields }, origin) {
  const hit = await needRow(env, user, item_id), f = check(hit.k.input, fields);
  if (hit.kind !== "person" || f.link === undefined) return answer("update", hit.k.page, { item: await changeRow(env, user, hit, f, origin) });
  /* A person's link is added beside the others, last: whatever could refuse
     it, or any other field, is known before the first write. */
  const { link, ...rest } = f, twinLink = await linkTwin(env, hit.rowId, link, "agent");
  if (twinLink && twinLink.deleted_at) throw new Refused("link: that address was removed by hand, so it is not added again; nothing was changed");
  const item = Object.keys(rest).length ? await changeRow(env, user, hit, rest, origin) : withAvatar(itemOf("person", hit.row), hit.row, origin);
  const made = twinLink ? null : (await addLink(env, { person_id: hit.rowId, url: link }, "agent")).body.row;
  if (made) await logRow(env, user, Date.now(), "add", hit.k.page, linkLog(hit.row, made)).run();
  const { results } = await env.PIPELINE_DB.prepare("SELECT * FROM person_links WHERE person_id = ?1 AND deleted_at IS NULL ORDER BY id").bind(hit.rowId).all();
  return answer("update", hit.k.page, { item: { ...item, links: results.map(linkOut) }, ...(made ? {} : { note: "That link is already there" }) });
}

export async function movePageItem(env, user, { item_id, to_section_id, after_item_id }) {
  const hit = await needRow(env, user, item_id), f = FIXED[hit.k.page];
  if (after_item_id !== undefined) throw new Refused("after_item_id: this page keeps its own order, so an item can only move to another section");
  if (hit.kind === "post") throw new Refused("item_id: a post stands under its person; update_item with person_id moves it");
  if (to_section_id === undefined) throw new Refused("to_section_id: required on this page");
  const change = f ? await sectionValue(env, f, to_section_id, "to_section_id") : { s: to_section_id };
  return answer("update", hit.k.page, { item: await changeRow(env, user, hit, change) });
}

export async function deletePageItem(env, user, { item_id }) {
  const { kind, k, rowId, row } = await needRow(env, user, item_id), db = env[k.db], now = Math.max(Date.now(), row.updated_at + 1);
  /* The log's time and the row's deleted_at are one moment: restore_item
     knows by it that this delete, and not a later one in the app, stands.
     A person's posts go with them at that same moment. */
  await logged(env, user, now, "delete", k.page, { item_id, title: k.label(row), before: row }, async () => {
    const stmts = [db.prepare(`UPDATE ${k.table} SET deleted_at = ?1${kind === "sheet" ? "" : ", updated_at = ?1"} WHERE id = ?2 AND deleted_at IS NULL`).bind(now, rowId)];
    if (kind === "person") stmts.push(db.prepare("UPDATE posts SET deleted_at = ?1, updated_at = ?1 WHERE person_id = ?2 AND deleted_at IS NULL").bind(now, rowId));
    return (await db.batch(stmts))[0].meta.changes === 1;
  });
  return answer("delete", k.page, { item: itemOf(kind, row) });
}

const lastDelete = (env, user, col, value) => env.DB
  .prepare(`SELECT at, record FROM mcp_versions WHERE user_id = ?1 AND ${col} = ?2 AND action = 'delete' ORDER BY id DESC LIMIT 1`).bind(user, value).first();

export async function restorePageItem(env, user, { item_id }) {
  const { kind, k, rowId } = locate(item_id), db = env[k.db];
  if (await liveRow(env, user, kind, rowId)) throw new Refused("item_id: that item is not deleted");
  const gone = await lastDelete(env, user, "item_id", item_id);
  const row = gone && await db.prepare(`SELECT * FROM ${k.table} WHERE id = ?1 AND deleted_at = ?2`).bind(rowId, gone.at).first();
  if (!row) throw new Refused("item_id: no item with that id was deleted here");
  if (kind === "post" && !(await liveRow(env, user, "person", row.person_id))) throw new Refused("item_id: the person it stands under is deleted; restore them first");
  if (kind === "sheet") await topicOf(env, user, "topic:" + row.topic_id, "item_id: its topic is deleted");
  const now = Math.max(Date.now(), gone.at + 1), set = kind === "sheet" ? "deleted_at = NULL" : "deleted_at = NULL, updated_at = ?3";
  const bind = (id) => (kind === "sheet" ? [id, gone.at] : [id, gone.at, now]);
  await logged(env, user, now, "restore", k.page, { item_id, title: k.label(row) }, async () => {
    const stmts = [db.prepare(`UPDATE ${k.table} SET ${set} WHERE id = ?1 AND deleted_at = ?2`).bind(...bind(rowId))];
    if (kind === "person") stmts.push(db.prepare(`UPDATE posts SET ${set} WHERE person_id = ?1 AND deleted_at = ?2`).bind(...bind(rowId)));
    return (await db.batch(stmts))[0].meta.changes === 1;
  });
  return answer("restore", k.page, { item: itemOf(kind, await liveRow(env, user, kind, rowId)) });
}

/* ---- signals: who put whose post in the feed ---- */
const signalOut = (s) => ({ id: SIGNAL + s.id, from_person_id: idOut("person", s.from_person_id), to_person_id: idOut("person", s.to_person_id),
  kind: s.kind, date: s.date, ...(s.post_id != null ? { post_id: idOut("post", s.post_id) } : {}), weight: SIGNAL_WEIGHT[s.kind] });

export async function addSignal(env, user, args) {
  const f = check(z.strictObject({ from_person_id: ref.unwrap(), to_person_id: ref.unwrap(), kind: z.enum(Object.keys(SIGNAL_WEIGHT)), date: day.optional(), post_id: ref.unwrap().optional() }), args);
  const rowOf = async (field, kind) => {
    const at = locate(f[field]), row = at && at.kind === kind && await liveRow(env, user, kind, at.rowId);
    if (!row) throw new Refused(`${field}: must be the id of a ${kind} in Sweet Spot, from get_canvas`);
    return row;
  };
  const from = await rowOf("from_person_id", "person"), to = await rowOf("to_person_id", "person");
  if (from.id === to.id) throw new Refused("to_person_id: a signal goes from one person to another");
  const post = f.post_id === undefined ? null : await rowOf("post_id", "post"), db = env.PIPELINE_DB;
  if (post && post.person_id !== to.id) throw new Refused("post_id: that post is not to_person_id's");
  /* One person likes one post once; without a post there is no telling. */
  const same = post && await db.prepare("SELECT id FROM signals WHERE from_person_id = ?1 AND post_id = ?2 AND kind = ?3 AND deleted_at IS NULL").bind(from.id, post.id, f.kind).first();
  if (same) throw new Refused(`That signal is already there (signal_id ${SIGNAL + same.id})`);
  const now = Date.now();
  const row = await db.prepare("INSERT INTO signals (from_person_id, to_person_id, kind, date, post_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING *")
    .bind(from.id, to.id, f.kind, f.date || laDay(now), post ? post.id : null, now).first();
  await logRow(env, user, now, "add", "sweet-spot", { item_id: SIGNAL + row.id, title: `Signal: ${from.full_name} · ${f.kind} · ${to.full_name}` }).run();
  return answer("add", "sweet-spot", { signal: signalOut(row) });
}

export async function deleteSignal(env, user, { signal_id }) {
  const db = env.PIPELINE_DB, row = signal_id > SIGNAL && signal_id < SIGNAL + SPAN
    && await db.prepare("SELECT * FROM signals WHERE id = ?1 AND deleted_at IS NULL").bind(signal_id - SIGNAL).first();
  if (!row) throw new Refused("signal_id: no signal with that id");
  const now = Date.now();
  await logged(env, user, now, "delete", "sweet-spot", { item_id: signal_id, title: "Signal: " + row.kind, before: row }, async () =>
    (await db.prepare("UPDATE signals SET deleted_at = ?1 WHERE id = ?2 AND deleted_at IS NULL").bind(now, row.id).run()).meta.changes === 1);
  return answer("delete", "sweet-spot", { signal: signalOut(row) });
}

/* ---- work emails: the page's own rules, from pipeline/server/api.js ---- */
const emailOut = (x) => ({ id: EMAIL + x.id, email: x.email, source: x.source, by_hand: x.created_by === "manual" });
const freeText = z.string().nullable().optional();
async function emailRow(env, email_id) {
  const row = email_id > EMAIL && email_id < EMAIL + SPAN
    && await env.PIPELINE_DB.prepare("SELECT e.* FROM person_emails e JOIN people p ON p.id = e.person_id WHERE e.id = ?1 AND e.deleted_at IS NULL AND p.deleted_at IS NULL").bind(email_id - EMAIL).first();
  if (!row) throw new Refused("email_id: no work email with that id, from get_canvas");
  if (row.created_by === "manual") throw new Refused("That work email was entered by hand, so it is kept as it is");
  return row;
}

export async function addPersonEmail(env, user, args) {
  const f = check(z.strictObject({ person_id: ref.unwrap(), email: z.string(), source: freeText }), args);
  const at = locate(f.person_id), person = at && at.kind === "person" && await liveRow(env, user, "person", at.rowId);
  if (!person) throw new Refused("person_id: must be the id of a person in Sweet Spot, from get_canvas");
  if (!f.email.trim()) throw new Refused("email: is required");
  const r = await addEmail(env, { person_id: person.id, email: f.email, source: f.source }, "agent");
  if (r.body.skipped) return { ok: true, action: "skip", canvas_id: "sweet-spot", skipped: r.body.skipped, email_id: EMAIL + r.body.id,
    note: r.body.skipped === "deleted" ? "That email was removed before, so it is not added again" : "That email is already there" };
  await logRow(env, user, Date.now(), "add", "sweet-spot", { item_id: EMAIL + r.body.row.id, title: `Email: ${person.full_name} · ${r.body.row.email}` }).run();
  return answer("add", "sweet-spot", { email: emailOut(r.body.row) });
}

export async function updatePersonEmail(env, user, args) {
  const f = check(z.strictObject({ email_id: ref.unwrap(), email: z.string().optional(), source: freeText }), args);
  const row = await emailRow(env, f.email_id);
  const body = {};
  if (f.email !== undefined) { if (!f.email.trim()) throw new Refused("email: cannot be empty; delete_email removes it"); body.email = f.email; }
  if (f.source !== undefined) body.source = f.source;
  if (!Object.keys(body).length) throw new Refused("Give email or source to change");
  let out;
  await logged(env, user, Date.now(), "update", "sweet-spot", { item_id: f.email_id, title: "Email: " + row.email, before: row }, async () => {
    const r = await editEmail(env, row.id, body, "agent");
    out = r.body.row;
    return !!out;
  });
  return answer("update", "sweet-spot", { email: emailOut(out) });
}

export async function deletePersonEmail(env, user, { email_id }) {
  const row = await emailRow(env, email_id);
  await logged(env, user, Date.now(), "delete", "sweet-spot", { item_id: email_id, title: "Email: " + row.email, before: row }, async () =>
    !!(await deleteEmail(env, row.id, "agent")).body.ok);
  return answer("delete", "sweet-spot", { email: emailOut(row) });
}

/* ---- a person's own links: the page's own rules, from pipeline/server/api.js ---- */
const linkOut = (x) => ({ id: LINK + x.id, url: x.url, by_hand: x.created_by === "manual" });
const linkLog = (person, x) => ({ item_id: LINK + x.id, title: `Link: ${person.full_name} · ${x.url}` });
async function linkRow(env, link_id) {
  const row = link_id > LINK && link_id < LINK + SPAN
    && await env.PIPELINE_DB.prepare("SELECT l.* FROM person_links l JOIN people p ON p.id = l.person_id WHERE l.id = ?1 AND l.deleted_at IS NULL AND p.deleted_at IS NULL").bind(link_id - LINK).first();
  if (!row) throw new Refused("link_id: no link of a person with that id, from get_canvas; a post's link is changed with update_item");
  if (row.created_by === "manual") throw new Refused("That link was added by hand, so it is kept as it is");
  return row;
}

export async function updatePersonLink(env, user, args) {
  const f = check(z.strictObject({ link_id: ref.unwrap(), url: z.string() }), args), row = await linkRow(env, f.link_id);
  const url = f.url.trim(), why = url ? linkError(url) : "cannot be empty; delete_link removes it";
  if (why) throw new Refused("url: " + why);
  if (url === row.url) return answer("update", "sweet-spot", { link: linkOut(row) });
  const twinLink = await linkTwin(env, row.person_id, url, "agent");
  if (twinLink) throw new Refused(twinLink.deleted_at ? "url: that address was removed by hand, so it is not added again" : `url: the person already has that link (link_id ${LINK + twinLink.id})`);
  let out;
  await logged(env, user, Date.now(), "update", "sweet-spot", { item_id: f.link_id, title: "Link: " + row.url, before: row }, async () => {
    out = (await editLink(env, row.id, { url }, "agent")).body.row;
    return !!out;
  });
  return answer("update", "sweet-spot", { link: linkOut(out) });
}

export async function deletePersonLink(env, user, { link_id }) {
  const row = await linkRow(env, link_id);
  await logged(env, user, Date.now(), "delete", "sweet-spot", { item_id: link_id, title: "Link: " + row.url, before: row }, async () =>
    !!(await deleteLink(env, row.id, "agent")).body.ok);
  return answer("delete", "sweet-spot", { link: linkOut(row) });
}

/* ---- sections: topics, and the two pages whose sections are fixed ---- */
function onlyTopics(pageId) {
  const f = FIXED[pageId];
  if (pageId === "sweet-spot") throw new Refused("Sweet Spot's sections are its companies: one comes with the first person given that company, and goes with the last. update_section sets a company's is_agency; move_item puts a person in another company");
  if (f) throw new Refused(`${pageName(pageId)} has fixed sections, the values of ${f.field}: they cannot be added, renamed, moved or deleted. move_item puts an item in another one`);
}
const topicOut = (t) => ({ id: "topic:" + t.id, name: t.title });
const noTwin = (topics, title, self) => {
  if (topics.some((t) => t.id !== self && t.title.trim().toLowerCase() === title.toLowerCase())) throw new Refused("title: a section of this page already has that name");
};

export async function addPageSection(env, user, { canvas_id, title, after_section_id }) {
  onlyTopics(canvas_id);
  if (after_section_id !== undefined) throw new Refused("after_section_id: topics stand in the order they were made, so a new one goes last");
  const { title: t } = check(z.strictObject({ title: secName }), { title }), now = Date.now();
  noTwin(await liveTopics(env, user), t);
  const row = await env.THOUGHT_DB.prepare("INSERT INTO topics (user_id, title, created_at, updated_at) VALUES (?1, ?2, ?3, ?3) RETURNING *").bind(user, t, now).first();
  await logRow(env, user, now, "add", canvas_id, { section_id: "topic:" + row.id, title: "Section: " + t }).run();
  return answer("add", canvas_id, { section: topicOut(row) });
}

/* A company's section holds one fact of its own: is_agency, a search or
   staffing firm. Its name is its people's company, so it is not renamed. */
async function updateCompany(env, user, { section_id, title, is_agency }) {
  if (title !== undefined) throw new Refused("title: a company's section is named by its people's company; update_item with company moves a person to another");
  if (typeof is_agency !== "boolean") throw new Refused("is_agency: required, true or false, on a company's section");
  if (section_id === NO_COMPANY) throw new Refused("section_id: Company TBD is not a company");
  const db = env.PIPELINE_DB, key = section_id.slice(COMPANY.length);
  const hit = await db.prepare("SELECT company FROM people WHERE lower(trim(company)) = ?1 AND deleted_at IS NULL ORDER BY id LIMIT 1").bind(key).first();
  if (!hit) throw new Refused("section_id: no company has that section id");
  const before = await db.prepare("SELECT * FROM companies WHERE key = ?1").bind(key).first();
  const section = { id: section_id, name: hit.company.trim(), is_agency };
  if (before && !!before.is_agency === is_agency) return answer("update", "sweet-spot", { section });
  const now = Math.max(Date.now(), before ? before.updated_at + 1 : 0);
  await logged(env, user, now, "update", "sweet-spot", { section_id, title: "Section: " + section.name, before }, async () =>
    (await db.prepare(`INSERT INTO companies (key, name, is_agency, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?4)
      ON CONFLICT (key) DO UPDATE SET name = ?2, is_agency = ?3, updated_at = ?4 WHERE updated_at = ?5`)
      .bind(key, section.name, is_agency ? 1 : 0, now, before ? before.updated_at : -1).run()).meta.changes === 1);
  return answer("update", "sweet-spot", { section });
}

export async function updatePageSection(env, user, { section_id, title, is_agency }) {
  const pageId = pageOfSection(section_id);
  if (section_id.startsWith(COMPANY)) return updateCompany(env, user, { section_id, title, is_agency });
  if (is_agency !== undefined) throw new Refused("is_agency: only a company's section in Sweet Spot has it");
  onlyTopics(pageId);
  const row = await topicOf(env, user, section_id, "section_id"), { title: t } = check(z.strictObject({ title: secName }), { title });
  noTwin(await liveTopics(env, user), t, row.id);
  const now = Math.max(Date.now(), row.updated_at + 1);
  const out = await logged(env, user, now, "update", pageId, { section_id, title: "Section: " + t, before: row }, () => env.THOUGHT_DB
    .prepare("UPDATE topics SET title = ?1, updated_at = ?2 WHERE id = ?3 AND updated_at = ?4 AND deleted_at IS NULL RETURNING *").bind(t, now, row.id, row.updated_at).first());
  return answer("update", pageId, { section: topicOut(out) });
}

export async function deletePageSection(env, user, { section_id }) {
  const pageId = pageOfSection(section_id), db = env.THOUGHT_DB;
  onlyTopics(pageId);
  const row = await topicOf(env, user, section_id, "section_id");
  if ((await liveTopics(env, user)).length < 2) throw new Refused("section_id: a page keeps at least one section");
  if (await db.prepare("SELECT 1 FROM pages WHERE topic_id = ?1 AND deleted_at IS NULL LIMIT 1").bind(row.id).first())
    throw new Refused("section_id: this section still holds items; move or delete them first");
  const now = Date.now();
  await logged(env, user, now, "delete", pageId, { section_id, title: "Section: " + row.title, before: row }, async () =>
    (await db.prepare("UPDATE topics SET deleted_at = ?1 WHERE id = ?2 AND deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM pages WHERE topic_id = ?2 AND deleted_at IS NULL)").bind(now, row.id).run()).meta.changes === 1);
  return answer("delete", pageId, { section: topicOut(row) });
}

export async function restorePageSection(env, user, { section_id }) {
  const pageId = pageOfSection(section_id), m = TOPIC.exec(section_id), db = env.THOUGHT_DB;
  onlyTopics(pageId);
  const gone = m && await lastDelete(env, user, "section_id", section_id);
  const row = gone && await db.prepare("SELECT * FROM topics WHERE id = ?1 AND user_id = ?2 AND deleted_at = ?3").bind(Number(m[1]), user, gone.at).first();
  if (!row) throw new Refused("section_id: no section with that id was deleted here, or it is back already");
  await logged(env, user, Date.now(), "restore", pageId, { section_id, title: "Section: " + row.title }, async () =>
    (await db.prepare("UPDATE topics SET deleted_at = NULL WHERE id = ?1 AND deleted_at = ?2").bind(row.id, gone.at).run()).meta.changes === 1);
  return answer("restore", pageId, { section: topicOut(row) });
}

export async function movePageSection(env, user, { section_id }) {
  onlyTopics(pageOfSection(section_id));
  throw new Refused("section_id: topics stand in the order they were made, in the app too, so they cannot be moved");
}

/* ---- Train of Thought: the text boxes of a page ---- */
const TEXT_FS = 20, TEXT_GAP = 120, NORMAL_FONT = 2, LINE_H = 1.25;   // as thought/ui.js writes a run
const WIDE = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/;
const isAI = (e) => !!(e && e.customData && e.customData.ai);
const seed = () => Math.floor(Math.random() * 2 ** 31);
/* About the size the editor measures; it measures again once the text is touched. */
function measure(text, fs) {
  const lines = text.split("\n");
  const width = Math.max(1, ...lines.map((l) => [...l].reduce((w, c) => w + (WIDE.test(c) ? fs : fs * 0.55), 0)));
  const height = Math.round(lines.length * fs * LINE_H);
  return { width: Math.ceil(width), height, baseline: Math.round(height - fs * 0.3) };
}
const textBody = z.string().transform((v) => v.replace(/\r\n?/g, "\n").replace(/[ \t]+$/gm, "").replace(/^\n+|\n+$/g, "")).pipe(z.string().min(1).max(4000));
const TEXT_IN = z.strictObject({ text: textBody, x: z.number().finite().optional(), y: z.number().finite().optional() })
  .refine((t) => (t.x === undefined) === (t.y === undefined), { path: ["x"], message: "send both x and y, or neither" });

async function sheetOf(env, user, item_id) {
  const at = locate(item_id);
  if (!at || at.kind !== "sheet") throw new Refused("item_id: must be a Train of Thought page's id, from get_canvas");
  const row = await liveRow(env, user, "sheet", at.rowId);
  if (!row) throw new Refused("item_id: no item with that id");
  return { ...at, row, scene: (await readScene(env, row.r2_key)).scene };
}
const liveTexts = (scene) => (scene.elements || []).filter((e) => e && e.type === "text" && !e.isDeleted);
const textOut = (e) => ({ id: e.id, text: e.originalText || e.text || "", x: Math.round(e.x), y: Math.round(e.y),
  by_hand: !isAI(e), ...(e.containerId ? { in_shape: true } : {}) });

/** Save the page with these elements, logging what the texts were before. */
async function saveTexts(env, user, sheet, elements, before) {
  const pageId = "thought", now = Date.now();
  let saved;
  await logged(env, user, now, "update", pageId, { item_id: idOut("sheet", sheet.rowId), title: sheet.row.title, before: { texts: before } }, async () => {
    saved = await saveScene(env, user, sheet.rowId, { elements, appState: sheet.scene.appState, files: {}, known_files: Object.keys(sheet.scene.files || {}) });
    if (saved.status === 413) throw new Refused("This page is too large to save; nothing was saved.");
    return saved.status === 200;
  });
}

export async function getTexts(env, user, { item_id }) {
  const sheet = await sheetOf(env, user, item_id);
  const texts = liveTexts(sheet.scene).sort((a, b) => a.y - b.y || a.x - b.x).map(textOut);
  return { canvas_id: "thought", item_id, title: sheet.row.title, texts };
}

export async function addTexts(env, user, { item_id, texts }) {
  if (!Array.isArray(texts) || !texts.length || texts.length > 50) throw new Refused("Invalid input: texts: send 1 to 50");
  const list = texts.map((t, i) => { try { return check(TEXT_IN, t); } catch (e) { throw new Refused(e.message.replace("Invalid input: ", `Invalid input: texts.${i}.`)); } });
  const sheet = await sheetOf(env, user, item_id), els = sheet.scene.elements || [];
  /* As the page writes a run: right of everything, top-aligned with it; on an empty page, the top left. */
  const live = els.filter((e) => e && !e.isDeleted && Number.isFinite(e.x) && Number.isFinite(e.y));
  let x0 = 0, y0 = 0;
  if (live.length) {
    x0 = Math.ceil(Math.max(...live.map((e) => e.x + Math.max(0, e.width || 0)))) + TEXT_GAP;
    y0 = Math.floor(Math.min(...live.map((e) => e.y)));
  }
  const now = Date.now(), run = `mcp-${now}`;
  let y = y0;
  const made = list.map((t, i) => {
    const m = measure(t.text, TEXT_FS), at = t.x !== undefined ? { x: t.x, y: t.y } : { x: x0, y };
    if (t.x === undefined) y += m.height + TEXT_FS;
    return {
      id: `${run}-${i}-${crypto.randomUUID().slice(0, 8)}`, type: "text", x: at.x, y: at.y, width: m.width, height: m.height, angle: 0,
      strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100,
      groupIds: [], frameId: null, roundness: null, seed: seed(), version: 1, versionNonce: seed(), isDeleted: false, boundElements: null,
      updated: now, link: null, locked: false, text: t.text, fontSize: TEXT_FS, fontFamily: NORMAL_FONT, textAlign: "left", verticalAlign: "top",
      baseline: m.baseline, containerId: null, originalText: t.text, lineHeight: LINE_H, customData: { ai: true, writeRun: run }
    };
  });
  await saveTexts(env, user, sheet, [...els, ...made], made.map((e) => ({ id: e.id, absent: true })));
  return answer("update", "thought", { item_id, texts: made.map(textOut) });
}

export async function updateText(env, user, { item_id, text_id, ...rest }) {
  const t = check(z.strictObject({ text_id: z.string().min(1), text: textBody.optional(), x: z.number().finite().optional(), y: z.number().finite().optional() })
    .refine((v) => (v.x === undefined) === (v.y === undefined), { path: ["x"], message: "send both x and y, or neither" })
    .refine((v) => v.text !== undefined || v.x !== undefined, { path: ["text"], message: "send text, or x and y, or both" }), { text_id, ...rest });
  const sheet = await sheetOf(env, user, item_id), els = sheet.scene.elements || [];
  const el = liveTexts(sheet.scene).find((e) => e.id === t.text_id);
  if (!el) throw new Refused("text_id: no text box with that id on this page; get_texts lists them");
  if (!isAI(el)) throw new Refused("text_id: typed by hand on the page, so it is only changed there; nothing was changed");
  if (el.containerId) throw new Refused("text_id: a label inside a shape, which is changed on the page; nothing was changed");
  const words = t.text !== undefined && (el.originalText || el.text) !== t.text, moved = t.x !== undefined && (t.x !== el.x || t.y !== el.y);
  if (!words && !moved) return answer("update", "thought", { item_id, text: textOut(el) });
  const m = words ? measure(t.text, el.fontSize || TEXT_FS) : null;
  const next = { ...el, ...(words ? { text: t.text, originalText: t.text, width: m.width, height: m.height, baseline: m.baseline } : {}),
    ...(moved ? { x: t.x, y: t.y } : {}), version: (el.version || 0) + 1, versionNonce: seed(), updated: Date.now() };
  await saveTexts(env, user, sheet, els.map((e) => (e === el ? next : e)), [el]);
  return answer("update", "thought", { item_id, text: textOut(next) });
}
