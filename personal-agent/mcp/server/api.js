/**
 * MCP, server side: six tools over the same saved state the page uses
 * (personal-agent-db, states), so a change shows on every device at its
 * next pull. worker.js routes /mcp/<secret> and /api/mcp-log here.
 *
 * The secret is the last part of the path, because a connector takes only
 * a URL. Nothing here logs, and no error carries the path.
 *
 * A write reads the state, changes one item, checks the whole item, and
 * saves only if nobody wrote in between (updated_at); otherwise it reads
 * again and repeats. The row in mcp_versions, which holds the item as it
 * was, is written in the same transaction: both happen or neither does.
 *
 * Reach: calendar events, tasks, and page blocks. Covers, daily items,
 * settings and the chat are never returned or changed.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { isAdmin } from "../../pipeline/server/api.js";

const MAX_STATE_BYTES = 1024 * 1024;   // as in worker.js
const TRIES = 5;
const HEAD = { "cache-control": "no-store" };
const notFound = () => new Response("Not found", { status: 404, headers: HEAD });

/* ---- shapes ---- */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((v) => { const d = new Date(v + "T00:00:00Z"); return !isNaN(d) && d.toISOString().slice(0, 10) === v; }, "is not a real date");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM, 24 hour");
const webLink = z.string().max(2000).refine((v) => { try { return /^https?:$/.test(new URL(v).protocol); } catch { return false; } }, "must be an http or https address");
const id = z.number().int().positive();
const words = (max) => z.string().trim().min(1).max(max);

/* What a caller may send, by kind of canvas. Anything else is refused by name. */
const INPUT = {
  calendar: z.strictObject({
    title: words(120), date: day, time: clock.nullable(), tmode: z.enum(["tbd", "none"]),
    big: z.boolean(), link: webLink.or(z.literal("")), notes: z.string().max(4000)
  }).partial(),
  tasks: z.strictObject({
    text: words(160), group: z.string().trim().max(60), done: z.boolean(), doneAt: day, agent: z.string(), star: z.boolean()
  }).partial(),
  blank: z.strictObject({
    t: z.enum(["h", "p", "todo", "li"]), text: words(4000), s: z.string(), done: z.boolean()
  }).partial()
};
const NEEDS = { calendar: ["title", "date"], tasks: ["text"], blank: ["text"] };

/* The whole item as it is stored. Keys it does not name are kept as they are. */
const RECORD = {
  calendar: z.looseObject({
    id, date: day, time: clock.nullable(), tmode: z.enum(["tbd", "none"]).nullable(), title: z.string().min(1),
    big: z.boolean(), link: webLink.optional(), notes: z.string().optional()
  }).refine((e) => (e.time === null) !== (e.tmode === null), { path: ["tmode"], message: "an event has either a time or a tmode" }),
  tasks: z.looseObject({
    id, group: z.string(), text: z.string().min(1), done: z.boolean(), doneAt: day.optional(),
    agent: z.string().optional(), star: z.literal(true).optional()
  }).refine((t) => t.done || t.doneAt === undefined, { path: ["doneAt"], message: "only a done task has a doneAt" }),
  blank: z.looseObject({
    id, t: z.enum(["h", "p", "todo", "li", "img"]), text: z.string().optional(), s: z.string().optional(),
    done: z.boolean().optional(), photo: z.string().optional()
  })
};

/** A refusal the caller may read. */
class Refused extends Error {}
function check(schema, value) {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new Refused("Invalid input: " + r.error.issues.map((i) =>
    i.code === "unrecognized_keys" ? `${i.keys.join(", ")}: not a field of this canvas` : `${i.path.join(".") || "item"}: ${i.message}`).join("; "));
}

/* ---- the state ---- */
const listOf = (state, c) => {
  const at = (o) => (o && Array.isArray(o[c.id]) ? o[c.id] : []);
  return c.type === "calendar" ? state.events || [] : c.type === "tasks" ? at(state.tasks) : at(state.pages);
};
function putList(state, c, list) {
  if (c.type === "calendar") { state.events = list; return; }
  const k = c.type === "tasks" ? "tasks" : "pages";
  state[k] = { ...(state[k] || {}), [c.id]: list };
}
function canvasOf(state, canvasId) {
  const c = (state.canvases || []).find((x) => x && x.id === canvasId);
  if (!c) throw new Refused("canvas_id: no canvas with that id");
  if (!INPUT[c.type]) throw new Refused("canvas_id: this kind of canvas is not supported");
  return c;
}
const sectionsOf = (state, c) => {
  const s = c.type === "blank" && state.secs && state.secs[c.id];
  return Array.isArray(s) && s.length ? s : null;
};
function find(state, itemId) {
  const hits = [];
  for (const c of state.canvases || []) {
    if (!c || !INPUT[c.type]) continue;
    const at = listOf(state, c).findIndex((x) => x && x.id === itemId);
    if (at >= 0) hits.push({ c, at, item: listOf(state, c)[at] });
  }
  if (hits.length > 1) throw new Refused("item_id: more than one item has that id, so nothing was changed");
  return hits[0] || null;
}
const need = (hit) => { if (!hit) throw new Refused("item_id: no item with that id"); return hit; };
const titleOf = (x) => String(x.title || x.text || (x.t === "img" ? "Image" : "Untitled")).slice(0, 120);

/* The fields laid over the item, by the page's own rules: an event has a
   time or a tmode, a tick carries its day, and an empty optional is absent. */
function apply(state, c, base, f) {
  const o = { ...base, ...f };
  if (c.type === "calendar") {
    if (f.time && f.tmode) throw new Refused("Invalid input: tmode: send a time or a tmode, not both");
    if (f.time) o.tmode = null;
    else if (f.tmode) o.time = null;
    else if (f.time === null) o.tmode = base.tmode || "none";
    for (const k of ["link", "notes"]) if (f[k] === "") delete o[k];
  } else if (c.type === "tasks") {
    if (f.done === true && !o.doneAt) o.doneAt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date());
    if (f.done === false && f.doneAt === undefined) delete o.doneAt;
    if (f.star === false) delete o.star;
    if (f.agent !== undefined && !(Array.isArray(c.agents) && c.agents.includes(f.agent)))
      throw new Refused(`Invalid input: agent: must be one of ${(c.agents || []).join(", ") || "(this canvas has none)"}`);
  } else {
    if (base.t === "img" && (f.t || f.text !== undefined || f.done !== undefined)) throw new Refused("Invalid input: t: a picture can only be moved to another section (s)");
    const secs = sectionsOf(state, c);
    if (f.s !== undefined && !(secs && secs.some((x) => x.id === f.s)))
      throw new Refused(`Invalid input: s: must be one of ${secs ? secs.map((x) => `${x.id} (${x.name})`).join(", ") : "(this page has no sections)"}`);
    if (f.done !== undefined && o.t !== "todo") throw new Refused("Invalid input: done: only a todo block has done");
    if (o.t !== "todo") delete o.done;
  }
  return check(RECORD[c.type], o);
}

async function ownerOf(env) {
  const admins = String(env.ADMIN_INVITES || "").split(",").map((s) => s.trim()).filter(Boolean);
  const row = admins.length && await env.DB
    .prepare(`SELECT user_id FROM invites WHERE label IN (${admins.map((_, i) => "?" + (i + 1)).join(",")}) LIMIT 1`)
    .bind(...admins).first();
  if (!row) throw new Refused("There is no account to use.");
  return row.user_id;
}
async function read(env) {
  const user = await ownerOf(env);
  const row = await env.DB.prepare("SELECT state, updated_at FROM states WHERE user_id = ?1").bind(user).first();
  if (!row) throw new Refused("Nothing is saved yet.");
  return { user, state: JSON.parse(row.state), base: row.updated_at };
}

/* change(state, user) edits the state in hand and returns what it did:
   {action, c, item, at, before}. It runs again on a fresh read whenever
   another device wrote first. */
async function write(env, change) {
  for (let i = 0; i < TRIES; i++) {
    const { user, state, base } = await read(env);
    const d = await change(state, user);
    const blob = JSON.stringify(state);
    if (blob.length > MAX_STATE_BYTES) throw new Refused("The saved state is full, so nothing was changed.");
    const now = Math.max(Date.now(), base + 1);
    const [, saved] = await env.DB.batch([
      env.DB.prepare(`INSERT INTO mcp_versions (user_id, at, action, canvas_id, canvas_name, item_id, title, position, record)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE EXISTS (SELECT 1 FROM states WHERE user_id = ?1 AND updated_at = ?10)`)
        .bind(user, now, d.action, d.c.id, String(d.c.name || ""), d.item.id, titleOf(d.item), d.at, d.before ? JSON.stringify(d.before) : null, base),
      env.DB.prepare("UPDATE states SET state = ?2, updated_at = ?3 WHERE user_id = ?1 AND updated_at = ?4").bind(user, blob, now, base)
    ]);
    if (saved.meta.changes === 1) return { ok: true, action: d.action, canvas_id: d.c.id, item: d.item };
  }
  throw new Refused("The page kept changing, so nothing was saved. Try again.");
}

/* ---- the six tools ---- */
async function listCanvases(env) {
  const { state } = await read(env);
  return { canvases: (state.canvases || []).filter(Boolean).map((c) => ({ id: c.id, name: c.name, type: c.type })) };
}

async function getCanvas(env, { canvas_id, from, to }) {
  const { state } = await read(env);
  const c = canvasOf(state, canvas_id);
  if ((from || to) && c.type !== "calendar") throw new Refused("Invalid input: from: a date range is for the calendar only");
  if (from && to && from > to) throw new Refused("Invalid input: to: is before from");
  let items = listOf(state, c);
  if (c.type === "calendar") items = items.filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
  const secs = sectionsOf(state, c);
  return { id: c.id, name: c.name, type: c.type, ...(c.agents ? { agents: c.agents } : {}), ...(secs ? { sections: secs } : {}), items };
}

function addItem(env, { canvas_id, ...fields }) {
  return write(env, (state) => {
    const c = canvasOf(state, canvas_id), f = check(INPUT[c.type], fields), list = listOf(state, c).slice();
    const missing = NEEDS[c.type].filter((k) => f[k] === undefined);
    if (missing.length) throw new Refused(`Invalid input: ${missing.join(", ")}: required`);
    let newId;
    do newId = Date.now() * 1000 + Math.floor(Math.random() * 1000); while (find(state, newId));
    const secs = sectionsOf(state, c), first = secs && secs[0].id;
    const blank = c.type === "calendar" ? { id: newId, date: "", time: null, tmode: "none", title: "", big: false }
      : c.type === "tasks" ? { id: newId, group: "", text: "", done: false }
      : { id: newId, t: "p", text: "", ...(f.t === "todo" ? { done: false } : {}), ...(secs ? { s: first } : {}) };
    const item = apply(state, c, blank, f);
    /* Into a library section at its top, as the page's own capture does. */
    let at = list.length;
    if (secs) {
      const top = list.findIndex((b) => (secs.some((x) => x.id === b.s) ? b.s : first) === item.s);
      if (top >= 0) at = top;
    }
    list.splice(at, 0, item);
    putList(state, c, list);
    return { action: "add", c, item, at };
  });
}

function updateItem(env, { item_id, ...fields }) {
  return write(env, (state) => {
    const { c, at, item: before } = need(find(state, item_id));
    const f = check(INPUT[c.type], fields);
    if (!Object.keys(f).length) throw new Refused("Invalid input: send at least one field to change");
    const item = apply(state, c, before, f), list = listOf(state, c).slice();
    list[at] = item;
    putList(state, c, list);
    return { action: "update", c, item, at, before };
  });
}

function deleteItem(env, { item_id }) {
  return write(env, (state) => {
    const { c, at, item } = need(find(state, item_id)), list = listOf(state, c).slice();
    list.splice(at, 1);
    putList(state, c, list);
    return { action: "delete", c, item, at, before: item };
  });
}

function restoreItem(env, { item_id }) {
  return write(env, async (state, user) => {
    if (find(state, item_id)) throw new Refused("item_id: that item is not deleted");
    const row = await env.DB
      .prepare("SELECT canvas_id, position, record FROM mcp_versions WHERE user_id = ?1 AND item_id = ?2 AND action = 'delete' ORDER BY id DESC LIMIT 1")
      .bind(user, item_id).first();
    if (!row) throw new Refused("item_id: no item with that id was deleted here");
    const c = canvasOf(state, row.canvas_id), item = check(RECORD[c.type], JSON.parse(row.record)), list = listOf(state, c).slice();
    const at = Math.min(row.position, list.length);
    list.splice(at, 0, item);
    putList(state, c, list);
    return { action: "restore", c, item, at };
  });
}

/* ---- the protocol ---- */
const ITEM_FIELDS = {
  title: z.string().describe("Calendar: the event's title, up to 120 characters"),
  date: z.string().describe("Calendar: YYYY-MM-DD"),
  time: z.string().nullable().describe("Calendar: HH:MM, 24 hour; null removes it"),
  tmode: z.string().describe("Calendar, when there is no time: tbd (to be decided) or none"),
  big: z.boolean().describe("Calendar: true makes it a highlight of the month"),
  link: z.string().describe("Calendar: an http or https address; empty removes it"),
  notes: z.string().describe("Calendar: up to 4000 characters; empty removes them"),
  text: z.string().describe("Tasks (up to 160 characters) and pages (up to 4000): the words"),
  group: z.string().describe("Tasks: the section heading it sits under"),
  done: z.boolean().describe("Tasks, and todo blocks on a page: true or false"),
  doneAt: z.string().describe("Tasks: the day it was done, YYYY-MM-DD; today if left out"),
  agent: z.string().describe("Tasks: one of the canvas's agents, from get_canvas"),
  star: z.boolean().describe("Tasks: true highlights it"),
  t: z.string().describe("Pages: h (heading), p (text), todo or li (bullet)"),
  s: z.string().describe("Pages with sections: a section id, from get_canvas")
};
const fields = Object.fromEntries(Object.entries(ITEM_FIELDS).map(([k, v]) => [k, v.optional()]));
const itemId = z.strictObject({ item_id: id.describe("The item's id, from get_canvas") });

function serverFor(env) {
  const server = new McpServer({ name: "ay-agent", version: "1.0.0" });
  const tool = (name, description, inputSchema, annotations, run) =>
    server.registerTool(name, { description, inputSchema, annotations: { openWorldHint: false, ...annotations } }, async (args) => {
      try {
        return { content: [{ type: "text", text: JSON.stringify(await run(env, args)) }] };
      } catch (e) {
        /* Only a refusal says why; anything else stays general. */
        return { isError: true, content: [{ type: "text", text: e instanceof Refused ? e.message : "Something went wrong. Read the canvas again before retrying." }] };
      }
    });
  tool("list_canvases", "List the canvases: id, name and type (calendar, tasks, or blank for a page).",
    z.strictObject({}), { readOnlyHint: true }, listCanvases);
  tool("get_canvas", "Read one canvas and its items. from and to (YYYY-MM-DD, inclusive) narrow the calendar to a date range.",
    z.strictObject({ canvas_id: z.string(), from: day.optional(), to: day.optional() }), { readOnlyHint: true }, getCanvas);
  tool("add_item", "Add one new item to a canvas. Calendar needs title and date; tasks and pages need text. Send only fields that belong to that kind of canvas.",
    z.strictObject({ canvas_id: z.string(), ...fields }), { destructiveHint: false }, addItem);
  tool("update_item", "Change one item, by id. Send only the fields to change. The earlier version is kept.",
    z.strictObject({ item_id: id, ...fields }), { destructiveHint: true }, updateItem);
  tool("delete_item", "Delete one item, by id. restore_item brings it back.", itemId, { destructiveHint: true }, deleteItem);
  tool("restore_item", "Bring back an item that delete_item removed, by its id.", itemId, { destructiveHint: false }, restoreItem);
  return server;
}

/* Compared as hashes, in constant time, so the answer's timing says nothing. */
async function secretOk(given, want) {
  if (!want) return false;
  const hash = (v) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  const [a, b] = await Promise.all([hash(given), hash(String(want))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/** /mcp/<secret> : without the right secret, nothing is here. */
export async function mcp(request, env, url) {
  if (!(await secretOk(url.pathname.slice("/mcp/".length), env.MCP_SECRET))) return notFound();
  /* No sessions and no server-sent stream: each POST is answered whole. */
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...HEAD, allow: "POST" } });
  try {
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await serverFor(env).connect(transport);
    const res = await transport.handleRequest(request);
    const out = new Response(res.body, res);
    out.headers.set("cache-control", "no-store");
    return out;
  } catch {
    return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null }),
      { status: 500, headers: { ...HEAD, "content-type": "application/json" } });
  }
}

/** GET /api/mcp-log : the last 50 writes, for the admin links only. */
export async function mcpLog(request, env, userId) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...HEAD, "content-type": "application/json; charset=utf-8" } });
  if (!(await isAdmin(request, env))) return json({ error: "not found" }, 404);
  if (request.method !== "GET") return json({ error: "method not allowed" }, 405);
  const { results } = await env.DB
    .prepare("SELECT at, action, canvas_name AS canvas, title FROM mcp_versions WHERE user_id = ?1 ORDER BY id DESC LIMIT 50")
    .bind(userId).all();
  return json({ log: results });
}
