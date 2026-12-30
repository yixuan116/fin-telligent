/**
 * MCP, server side: twenty-three tools over the same saved state the page uses
 * (personal-agent-db, states), so a change shows on every device at its
 * next pull. worker.js routes /mcp/<secret> and /api/mcp-log here. Targets,
 * Sweet Spot and Train of Thought are not in that state but in databases of
 * their own: the same tools reach them through pages.js.
 *
 * The secret is the last part of the path, because a connector takes only
 * a URL. Nothing here logs, and no error carries the path.
 *
 * A write reads the state, changes what it was asked to, checks whatever
 * it touched, and saves only if nobody wrote in between (updated_at);
 * otherwise it reads again and repeats. The rows in mcp_versions, which
 * hold what was there before, are written in the same transaction: all of
 * them happen or none does.
 *
 * Reach: calendar events and the calendar's plans with no day yet (state.plans,
 * newest first), tasks, page blocks, a page's own sections, and what
 * pages.js names. A date of null makes a plan; a date makes an event.
 * Covers, daily items, settings and the chat are never returned or changed.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { isAdmin } from "../../pipeline/server/api.js";
import { Refused, check, day, webLink, words, secName } from "./common.js";
import * as pages from "./pages.js";

const MAX_STATE_BYTES = 1024 * 1024;   // as in worker.js
const TRIES = 5;
const HEAD = { "cache-control": "no-store" };
const notFound = () => new Response("Not found", { status: 404, headers: HEAD });

/* ---- shapes ---- */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM, 24 hour");
const id = z.number().int().positive();
const groupName = z.string().trim().max(60);

/* What a caller may send, by kind of canvas. Anything else is refused by name. */
const INPUT = {
  calendar: z.strictObject({
    title: words(120), date: day.nullable(), time: clock.nullable(), tmode: z.enum(["tbd", "none"]),
    big: z.boolean(), link: webLink.or(z.literal("")), notes: z.string().max(4000)
  }).partial(),
  tasks: z.strictObject({
    text: words(160), group: groupName, done: z.boolean(), doneAt: day, agent: z.string(), star: z.boolean()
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
  /* A plan, on the calendar with no day yet. */
  plan: z.looseObject({ id, title: z.string().min(1), link: webLink.optional(), notes: z.string().optional() }),
  tasks: z.looseObject({
    id, group: z.string(), text: z.string().min(1), done: z.boolean(), doneAt: day.optional(),
    agent: z.string().optional(), star: z.literal(true).optional()
  }).refine((t) => t.done || t.doneAt === undefined, { path: ["doneAt"], message: "only a done task has a doneAt" }),
  blank: z.looseObject({
    id, t: z.enum(["h", "p", "todo", "li", "img"]), text: z.string().optional(), s: z.string().optional(),
    done: z.boolean().optional(), photo: z.string().optional()
  })
};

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
const plansOf = (state) => (Array.isArray(state.plans) ? state.plans : []);
/* What an item keeps when it moves between events and plans. */
const carry = (x) => ({ id: x.id, title: x.title, ...(x.link ? { link: x.link } : {}), ...(x.notes ? { notes: x.notes } : {}) });
/* The fields laid over a plan: a title, a link and notes, nothing of a day. */
function asPlan(base, f) {
  const bad = ["time", "tmode", "big"].filter((k) => f[k] !== undefined && f[k] !== null);
  if (bad.length) throw new Refused(`Invalid input: ${bad.join(", ")}: a plan has no date, so it has no time and no highlight; send a date to put it on a day`);
  const o = { ...base };
  if (f.title !== undefined) o.title = f.title;
  for (const k of ["link", "notes"]) if (f[k] !== undefined) { if (f[k] === "") delete o[k]; else o[k] = f[k]; }
  return check(RECORD.plan, o);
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
const putSecs = (state, c, secs) => { state.secs = { ...(state.secs || {}), [c.id]: secs }; };
/* The sections of a page kept as a library. The app gives a page its first
   ones itself, and a page without any is an ordinary page, so a tool only
   ever changes sections a page already has. */
function libOf(state, c) {
  const secs = sectionsOf(state, c);
  if (!secs) throw new Refused(c.type === "blank"
    ? "canvas_id: this page is kept as one list, not in sections"
    : "canvas_id: only a page has sections");
  return secs;
}
function find(state, itemId) {
  const hits = [];
  for (const c of state.canvases || []) {
    if (!c || !INPUT[c.type]) continue;
    const at = listOf(state, c).findIndex((x) => x && x.id === itemId);
    if (at >= 0) hits.push({ c, at, item: listOf(state, c)[at] });
    if (c.type === "calendar") {
      const k = plansOf(state).findIndex((x) => x && x.id === itemId);
      if (k >= 0) hits.push({ c, at: k, item: plansOf(state)[k], plan: true });
    }
  }
  if (hits.length > 1) throw new Refused("item_id: more than one item has that id, so nothing was changed");
  return hits[0] || null;
}
const need = (hit) => { if (!hit) throw new Refused("item_id: no item with that id"); return hit; };
function findSection(state, sectionId) {
  for (const c of state.canvases || []) {
    if (!c || c.type !== "blank") continue;
    const secs = sectionsOf(state, c);
    const at = secs ? secs.findIndex((s) => s && s.id === sectionId) : -1;
    if (at >= 0) return { c, secs, at, sec: secs[at] };
  }
  return null;
}
const needSec = (hit) => { if (!hit) throw new Refused("section_id: no section with that id"); return hit; };
/* A section as it is stored, for one coming back from mcp_versions. */
const SECTION = z.looseObject({ id: z.string().min(1), name: words(40) });
const sameName = (secs, name, self) => secs.some((s) =>
  s && s.id !== self && String(s.name).replace(/\s+/g, " ").trim().toLowerCase() === name.toLowerCase());
/* What stands for a section in a list of items: on a page the block's own
   section (one whose section is gone sits under the first, as the page
   draws it), on a task list the group's name. A calendar has neither. */
const keyOf = (c, secs) => c.type === "tasks" ? (x) => String(x.group || "")
  : secs ? (x) => (secs.some((s) => s && s.id === x.s) ? x.s : secs[0].id) : null;
/* Where an item goes in its section: at the top of that section's run, as
   the page's own capture puts it, or at the end when nothing is there yet. */
const topOf = (list, key, target) => { const i = key ? list.findIndex((x) => key(x) === target) : 0; return i >= 0 ? i : list.length; };
const filled = (b) => !!(b.photo || String(b.text || "").trim());
/* The page's own kind of id, one no item in this state already has. */
const freshId = (state, more = []) => {
  let v;
  do v = Date.now() * 1000 + Math.floor(Math.random() * 1000); while (find(state, v) || more.includes(v));
  return v;
};
const titleOf = (x) => String(x.title || x.text || (x.t === "img" ? "Image" : "Untitled")).slice(0, 120);

/* A task list that names agents (Launch) files every task under one of
   them: there is no default group, so an add must name one, and an update
   may move a task to another but never leave it without. A list with no
   agents takes none, as before. */
const hasAgents = (c) => Array.isArray(c.agents) && c.agents.length > 0;
function agentOk(c, v) {
  if (hasAgents(c) && typeof v === "string" && c.agents.includes(v)) return;
  throw new Refused(hasAgents(c)
    ? `Invalid input: agent: ${v === undefined || v === null || v === "" ? "required" : "unknown"}; must be one of ${c.agents.join(", ")}`
    : "Invalid input: agent: must be one of (this canvas has none)");
}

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
    if (f.agent !== undefined) agentOk(c, f.agent);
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
   {action, c, item, at, before}, a section's {action, c, section, at,
   before}, or an array of those when one call made several items. It runs
   again on a fresh read whenever another device wrote first. */
async function write(env, change) {
  for (let i = 0; i < TRIES; i++) {
    const { user, state, base } = await read(env);
    const out = await change(state, user);
    const ds = Array.isArray(out) ? out : [out];
    const blob = JSON.stringify(state);
    if (blob.length > MAX_STATE_BYTES) throw new Refused("The saved state is full, so nothing was changed.");
    const now = Math.max(Date.now(), base + 1);
    const res = await env.DB.batch([
      ...ds.map((d) => env.DB.prepare(`INSERT INTO mcp_versions (user_id, at, action, canvas_id, canvas_name, item_id, title, position, record, section_id)
        SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10 WHERE EXISTS (SELECT 1 FROM states WHERE user_id = ?1 AND updated_at = ?11)`)
        .bind(user, now, d.action, d.c.id, String(d.c.name || ""), d.section ? 0 : d.item.id,
          d.section ? "Section: " + d.section.name : titleOf(d.item), d.at,
          d.before ? JSON.stringify(d.before) : null, d.section ? d.section.id : null, base)),
      env.DB.prepare("UPDATE states SET state = ?2, updated_at = ?3 WHERE user_id = ?1 AND updated_at = ?4").bind(user, blob, now, base)
    ]);
    if (res[res.length - 1].meta.changes !== 1) continue;
    const d = ds[0];
    return {
      ok: true, action: d.action, canvas_id: d.c.id,
      ...(d.section ? { section: d.section } : Array.isArray(out) ? { items: ds.map((x) => x.item) } : { item: d.item })
    };
  }
  throw new Refused("The page kept changing, so nothing was saved. Try again.");
}

/* ---- the tools ---- */
async function listCanvases(env) {
  const { state } = await read(env);
  return { canvases: (state.canvases || []).filter(Boolean).map((c) => ({ id: c.id, name: c.name, type: c.type })).concat(pages.pageList()) };
}

async function getCanvas(env, { canvas_id, from, to, offset, limit }) {
  const { state } = await read(env);
  const c = canvasOf(state, canvas_id);
  if (offset !== undefined || limit !== undefined) throw new Refused("Invalid input: offset, limit: this canvas is always returned whole");
  if ((from || to) && c.type !== "calendar") throw new Refused("Invalid input: from: a date range is for the calendar only");
  if (from && to && from > to) throw new Refused("Invalid input: to: is before from");
  let items = listOf(state, c);
  if (c.type === "calendar") items = items.filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
  const secs = sectionsOf(state, c);
  /* The plans have no day, so a date range never narrows them. */
  return { id: c.id, name: c.name, type: c.type, ...(c.agents ? { agents: c.agents } : {}), ...(secs ? { sections: secs } : {}), items,
    ...(c.type === "calendar" ? { plans: plansOf(state) } : {}) };
}

function addItem(env, { canvas_id, ...fields }) {
  return write(env, (state) => {
    const c = canvasOf(state, canvas_id), f = check(INPUT[c.type], fields), list = listOf(state, c).slice();
    const missing = NEEDS[c.type].filter((k) => f[k] === undefined);
    if (missing.length) throw new Refused(`Invalid input: ${missing.join(", ")}: required`);
    if (c.type === "tasks" && hasAgents(c)) agentOk(c, f.agent);
    const newId = freshId(state);
    /* No date: a plan, at the top of the list, newest first. */
    if (c.type === "calendar" && f.date === null) {
      const item = asPlan({ id: newId, title: "" }, f), plans = plansOf(state).slice();
      plans.unshift(item);
      state.plans = plans;
      return { action: "add", c, item, at: 0 };
    }
    const secs = sectionsOf(state, c);
    const blank = c.type === "calendar" ? { id: newId, date: "", time: null, tmode: "none", title: "", big: false }
      : c.type === "tasks" ? { id: newId, group: "", text: "", done: false }
      : { id: newId, t: "p", text: "", ...(f.t === "todo" ? { done: false } : {}), ...(secs ? { s: secs[0].id } : {}) };
    const item = apply(state, c, blank, f);
    /* Into a library section at its top, as the page's own capture does. */
    const at = secs ? topOf(list, keyOf(c, secs), item.s) : list.length;
    list.splice(at, 0, item);
    putList(state, c, list);
    return { action: "add", c, item, at };
  });
}

function updateItem(env, { item_id, ...fields }) {
  return write(env, (state) => {
    const hit = need(find(state, item_id)), { c, at, item: before } = hit;
    if (c.type === "tasks" && "agent" in fields) agentOk(c, fields.agent);
    const f = check(INPUT[c.type], fields);
    if (!Object.keys(f).length) throw new Refused("Invalid input: send at least one field to change");
    /* Between events and plans: a date puts a plan on that day with no
       time unless one is sent; null takes an event off its day, time and
       all. The id, title, notes and link go with it either way. */
    if (c.type === "calendar" && (hit.plan || f.date === null)) {
      const plans = plansOf(state).slice(), events = (state.events || []).slice();
      let item;
      if (hit.plan && typeof f.date === "string") {
        item = apply(state, c, { ...carry(before), date: "", time: null, tmode: "none", big: false }, f);
        plans.splice(at, 1); events.push(item);
      } else if (hit.plan) {
        item = asPlan(before, f); plans[at] = item;
      } else {
        item = asPlan(carry(before), f);
        events.splice(at, 1); plans.unshift(item);
      }
      state.plans = plans; state.events = events;
      return { action: "update", c, item, at, before };
    }
    const item = apply(state, c, before, f), list = listOf(state, c).slice();
    list[at] = item;
    putList(state, c, list);
    return { action: "update", c, item, at, before };
  });
}

function deleteItem(env, { item_id }) {
  return write(env, (state) => {
    const hit = need(find(state, item_id));
    if (hit.plan) {
      const plans = plansOf(state).slice();
      plans.splice(hit.at, 1);
      state.plans = plans;
      return { action: "delete", c: hit.c, item: hit.item, at: hit.at, before: hit.item };
    }
    const { c, at, item } = hit, list = listOf(state, c).slice();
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
    const c = canvasOf(state, row.canvas_id), saved = JSON.parse(row.record);
    /* A deleted plan is the calendar's record with no date: back into the plans. */
    if (c.type === "calendar" && saved && !("date" in saved)) {
      const item = check(RECORD.plan, saved), plans = plansOf(state).slice(), at = Math.min(row.position, plans.length);
      plans.splice(at, 0, item);
      state.plans = plans;
      return { action: "restore", c, item, at };
    }
    const item = check(RECORD[c.type], saved), list = listOf(state, c).slice();
    const at = Math.min(row.position, list.length);
    list.splice(at, 0, item);
    putList(state, c, list);
    return { action: "restore", c, item, at };
  });
}

/* Several blocks into one section of a page, in the order given, where
   add_item would have put one. Each gets its own row in mcp_versions. */
function addItems(env, { section_id, items }) {
  return write(env, (state) => {
    const { c, secs, sec } = needSec(findSection(state, section_id));
    if (Array.isArray(items) && items.some((x) => x && typeof x === "object" && "s" in x))
      throw new Refused("Invalid input: items: the section comes from section_id, so an item has no s");
    const { items: fs } = check(z.strictObject({ items: z.array(INPUT.blank.omit({ s: true })).min(1).max(50) }), { items });
    const list = listOf(state, c).slice(), made = [];
    const at = topOf(list, keyOf(c, secs), sec.id);
    fs.forEach((f, i) => {
      const missing = NEEDS.blank.filter((k) => f[k] === undefined);
      if (missing.length) throw new Refused(`Invalid input: items.${i}.${missing.join(", ")}: required`);
      const blank = { id: freshId(state, made.map((m) => m.item.id)), t: "p", text: "", ...(f.t === "todo" ? { done: false } : {}), s: sec.id };
      const item = apply(state, c, blank, f);
      list.splice(at + i, 0, item);
      made.push({ action: "add", c, item, at: at + i });
    });
    putList(state, c, list);
    return made;
  });
}

/* An item to another place in its section, or to another section of the
   same canvas: on a page a section id, on a task list the group's name. */
function moveItem(env, { item_id, to_section_id, after_item_id }) {
  return write(env, (state) => {
    const { c, at, item: before } = need(find(state, item_id));
    if (c.type === "calendar") throw new Refused("item_id: the calendar stands in date order, so an event is moved by its date");
    if (after_item_id === item_id) throw new Refused("after_item_id: an item cannot follow itself");
    const secs = sectionsOf(state, c), key = keyOf(c, secs);
    let item = before, target = key ? key(before) : null;
    if (to_section_id !== undefined) {
      if (!key) throw new Refused("to_section_id: this page is kept as one list, not in sections");
      if (c.type === "tasks") target = check(z.strictObject({ to_section_id: groupName }), { to_section_id }).to_section_id;
      else if (!secs.some((x) => x.id === to_section_id))
        throw new Refused(`to_section_id: must be one of ${secs.map((x) => `${x.id} (${x.name})`).join(", ")}`);
      else target = to_section_id;
      item = check(RECORD[c.type], c.type === "tasks" ? { ...before, group: target } : { ...before, s: target });
    }
    const list = listOf(state, c).slice();
    list.splice(at, 1);
    let to;
    if (after_item_id !== undefined) {
      const k = list.findIndex((x) => x && x.id === after_item_id);
      if (k < 0) throw new Refused("after_item_id: no item with that id is on this canvas");
      if (key && key(list[k]) !== target) throw new Refused("after_item_id: that item is in another section");
      to = k + 1;
    } else to = topOf(list, key, target);
    list.splice(to, 0, item);
    putList(state, c, list);
    return { action: "update", c, item, at, before };
  });
}

function addSection(env, { canvas_id, title, after_section_id }) {
  return write(env, (state) => {
    const c = canvasOf(state, canvas_id), secs = libOf(state, c).slice();
    const { title: name } = check(z.strictObject({ title: secName }), { title });
    if (sameName(secs, name)) throw new Refused("title: a section of this page already has that name");
    let at = secs.length;
    if (after_section_id !== undefined) {
      const k = secs.findIndex((s) => s.id === after_section_id);
      if (k < 0) throw new Refused("after_section_id: no section of this page has that id");
      at = k + 1;
    }
    let sid;
    do sid = "s" + freshId(state); while (secs.some((s) => s.id === sid));
    const sec = { id: sid, name };
    secs.splice(at, 0, sec);
    putSecs(state, c, secs);
    return { action: "add", c, section: sec, at };
  });
}

function updateSection(env, { section_id, title }) {
  return write(env, (state) => {
    const { c, secs, at, sec } = needSec(findSection(state, section_id));
    const { title: name } = check(z.strictObject({ title: secName }), { title });
    if (sameName(secs, name, sec.id)) throw new Refused("title: a section of this page already has that name");
    const next = secs.slice();
    next[at] = { ...sec, name };
    putSecs(state, c, next);
    return { action: "update", c, section: next[at], at, before: sec };
  });
}

/* As on the page: only a section with nothing written in it can go, and
   never the last one. The blank lines standing in it go with it, and
   restore_section brings both back. */
function deleteSection(env, { section_id }) {
  return write(env, (state) => {
    const { c, secs, at, sec } = needSec(findSection(state, section_id));
    if (secs.length < 2) throw new Refused("section_id: a page keeps at least one section");
    const key = keyOf(c, secs), list = listOf(state, c);
    const mine = list.filter((b) => key(b) === sec.id);
    if (mine.some(filled)) throw new Refused("section_id: this section still holds items; move or delete them first");
    putList(state, c, list.filter((b) => key(b) !== sec.id));
    putSecs(state, c, secs.filter((s) => s.id !== sec.id));
    return { action: "delete", c, section: sec, at, before: { section: sec, blocks: mine } };
  });
}

function restoreSection(env, { section_id }) {
  return write(env, async (state, user) => {
    if (findSection(state, section_id)) throw new Refused("section_id: that section is not deleted");
    const row = await env.DB
      .prepare("SELECT canvas_id, position, record FROM mcp_versions WHERE user_id = ?1 AND section_id = ?2 AND action = 'delete' ORDER BY id DESC LIMIT 1")
      .bind(user, section_id).first();
    if (!row) throw new Refused("section_id: no section with that id was deleted here");
    const c = canvasOf(state, row.canvas_id), secs = libOf(state, c).slice();
    const saved = JSON.parse(row.record), sec = check(SECTION, saved.section);
    secs.splice(Math.min(row.position, secs.length), 0, sec);
    putSecs(state, c, secs);
    const back = (saved.blocks || []).filter((b) => b && !find(state, b.id)).map((b) => check(RECORD.blank, { ...b, s: sec.id }));
    if (back.length) putList(state, c, [...listOf(state, c), ...back]);
    return { action: "restore", c, section: sec, at: row.position };
  });
}

function moveSection(env, { section_id, after_section_id }) {
  return write(env, (state) => {
    const { c, secs, at, sec } = needSec(findSection(state, section_id));
    if (after_section_id === section_id) throw new Refused("after_section_id: a section cannot follow itself");
    if (after_section_id != null && !secs.some((s) => s.id === after_section_id))
      throw new Refused("after_section_id: no section of this page has that id");
    const next = secs.slice();
    next.splice(at, 1);
    /* null is the front; otherwise just behind the one named. */
    next.splice(after_section_id == null ? 0 : next.findIndex((s) => s.id === after_section_id) + 1, 0, sec);
    putSecs(state, c, next);
    return { action: "update", c, section: sec, at, before: { section: sec, order: secs.map((s) => s.id) } };
  });
}

/* ---- which store a call is about ---- */
/* Ids and section ids of pages.js never look like the state's own. */
const either = (key, isPage, onPage, onState) => async (env, args, origin) =>
  isPage(args[key]) ? onPage(env, await ownerOf(env), args, origin) : onState(env, args);
const byCanvas = (p, s) => either("canvas_id", pages.hasPage, p, s);
const byItem = (p, s) => either("item_id", pages.hasItem, p, s);
const bySection = (p, s) => either("section_id", pages.hasSection, p, s);

/* ---- the protocol ---- */
const ITEM_FIELDS = {
  title: z.string().describe("Calendar: the event's title, up to 120 characters. Targets: the role. Sweet Spot: the person's job title. Train of Thought: the page's title"),
  date: z.string().nullable().describe("Calendar: YYYY-MM-DD. null means a plan with no day yet: add_item with null adds one to plans, update_item with a date puts a plan on that day as an event, and with null takes an event off its day into plans, its time cleared; the id, title, notes and link stay the same both ways"),
  time: z.string().nullable().describe("Calendar: HH:MM, 24 hour; null removes it"),
  tmode: z.string().describe("Calendar, when there is no time: tbd (to be decided) or none"),
  big: z.boolean().describe("Calendar: true makes it a highlight of the month"),
  link: z.string().describe("An http or https address, whatever it points to. Calendar, and a post in Sweet Spot: the item's one link; empty removes it. A person in Sweet Spot, with or without a post: a link of their own, such as their LinkedIn; they may have any number, so it is added beside the ones they have and never replaces one (update_link changes one, delete_link removes one). An address they already have is not added twice, one removed by hand is refused, and empty is refused"),
  notes: z.string().describe("Calendar: up to 4000 characters; empty removes them"),
  text: z.string().describe("Tasks (up to 160 characters) and pages (up to 4000): the words"),
  group: z.string().describe("Tasks: the section heading it sits under"),
  done: z.boolean().describe("Tasks, and todo blocks on a page: true or false"),
  doneAt: z.string().describe("Tasks: the day it was done, YYYY-MM-DD; today if left out"),
  agent: z.string().describe("Tasks: one of the canvas's agents, from get_canvas. Required for Launch: every Launch item names its group, there is no default, and it can be moved to another group but never left without one"),
  star: z.boolean().describe("Tasks: true highlights it"),
  t: z.string().describe("Pages: h (heading), p (text), todo or li (bullet)"),
  s: z.string().describe("Pages with sections, and Train of Thought: a section id, from get_canvas"),
  company: z.string().describe("Targets and Sweet Spot: the company"),
  company_domain: z.string().describe("Targets: the company's domain, like example.com"),
  verdict: z.string().describe("Targets: go, hold or pass"),
  category: z.string().describe("Targets: R&D / Product, GTM, Ops / Supply Chain, Corporate, Accounting or Non-finance"),
  received_at: z.string().describe("Targets: when the alert arrived, an ISO time"),
  source: z.string().describe("Targets: where the alert came from, e.g. Gmail"),
  platform: z.string().describe("Targets: the job site, e.g. LinkedIn"),
  email_link: z.string().describe("Targets: the address of the alert email"),
  posting_url: z.string().describe("Targets: the address of the posting"),
  jd: z.string().describe("Targets: the job description"),
  hm_person_id: z.number().describe("Targets: the hiring manager, a person's id in Sweet Spot"),
  applied_at: z.string().describe("Targets: the day applied, YYYY-MM-DD"),
  applied_match: z.string().describe("Targets: exact or maybe, how sure the application is this role's"),
  full_name: z.string().describe("Sweet Spot: the person's name"),
  role_type: z.string().nullable().describe("Sweet Spot: the person's role, a tag: finance (anyone on the company's finance team), recruiter (in-house, or at a search firm), business (CTO, GTM, Product and the like), or empty when not known. Posting, liking or reposting is not a role: add_signal records it. hm and poster are taken as finance"),
  tag_label: z.string().nullable().describe("Sweet Spot: a business person's own short function, shown in place of the word Business, such as CTO or GTM; up to 12 characters, from their title; null removes it"),
  connection: z.string().nullable().describe("Sweet Spot: how I am connected to the person: 1st, follow or none; null is not set"),
  avatar: z.string().max(140000).nullable().describe("Sweet Spot: the person's picture, a PNG or JPG as base64, 100 KB at most; null removes it. get_canvas gives its address"),
  reports_to: z.number().nullable().describe("Sweet Spot: the manager, another person's id; null removes it"),
  reports_to_confidence: z.string().describe("Sweet Spot: confirmed or inferred"),
  name_incomplete: z.boolean().describe("Sweet Spot: true while only part of the name is known"),
  found_via: z.string().describe("Sweet Spot: where the person was found"),
  status: z.string().describe("Sweet Spot: where things stand with the person. One of the presets, 未联系 (not contacted yet; every new person starts there), 已发待回 (sent, waiting for a reply) or 有来有回 (talking), one of my own from get_canvas's statuses, or new text up to 40 characters, which is saved as a new option exactly as when typed on the page. The latest write wins: it is never in by_hand and update_item never refuses it. Empty text changes nothing"),
  person_id: z.number().describe("Sweet Spot, a post: the id of the person it stands under"),
  hiring_for: z.string().describe("Sweet Spot, a post: the role it is hiring for"),
  post_date: z.string().nullable().describe("Sweet Spot, a post: YYYY-MM-DD; null removes it")
};
const fields = Object.fromEntries(Object.entries(ITEM_FIELDS).map(([k, v]) => [k, v.optional()]));
const itemId = z.strictObject({ item_id: id.describe("The item's id, from get_canvas") });
const sectionId = z.string().describe("The section's id, from get_canvas");
/* Loose, so a field a page does not have reaches add_items and is refused
   there by name rather than being dropped on the way in. */
const BLOCK = z.looseObject({ t: ITEM_FIELDS.t.optional(), text: ITEM_FIELDS.text.optional(), done: ITEM_FIELDS.done.optional() });

function serverFor(env, origin) {
  const server = new McpServer({ name: "ay-agent", version: "1.0.0" });
  const tool = (name, description, inputSchema, annotations, run) =>
    server.registerTool(name, { description, inputSchema, annotations: { openWorldHint: false, ...annotations } }, async (args) => {
      try {
        return { content: [{ type: "text", text: JSON.stringify(await run(env, args, origin)) }] };
      } catch (e) {
        /* Only a refusal says why; anything else stays general. */
        return { isError: true, content: [{ type: "text", text: e instanceof Refused ? e.message : "Something went wrong. Read the canvas again before retrying." }] };
      }
    });
  tool("list_canvases", "List the canvases: id, name and type (calendar, tasks, blank for a page, targets for job roles, people for Sweet Spot, drawings for Train of Thought).",
    z.strictObject({}), { readOnlyHint: true }, listCanvases);
  tool("get_canvas", "Read one canvas and its items. The calendar also returns plans: the ones with no day yet, newest first, each with id, title and maybe notes and link; from and to never narrow them. from and to (YYYY-MM-DD, inclusive) narrow the calendar's items, or Targets by the day a role arrived. Targets, Sweet Spot and Train of Thought come in parts: total counts every item, and next_offset, when there, is the offset to ask for next. Sweet Spot's sections are its companies, the newest post first, each with is_agency, and its items stand in that order, each with its company's section as s; role_sections lists the role ids add_items and move_item also take. A person's emails each carry an id for update_email and delete_email, and by_hand when entered on the page. Every person has links, their own, oldest first: each with an id for update_link and delete_link, its url, and by_hand true when added on the page; a post's link is not among them but in the post's own link field. Every person has a status; statuses lists the ones to pick from, the presets first, then mine, oldest first. Sweet Spot also has signals: who (from) liked, commented on, reposted or posted what put whose (to) post in the feed, with each one's weight.",
    z.strictObject({ canvas_id: z.string(), from: day.optional(), to: day.optional(),
      offset: z.number().int().min(0).optional().describe("Targets, Sweet Spot, Train of Thought: how many items to skip"),
      limit: z.number().int().min(1).max(500).optional().describe("Targets, Sweet Spot, Train of Thought: at most this many items") }), { readOnlyHint: true }, byCanvas(pages.getPage, getCanvas));
  tool("add_item", "Add one new item to a canvas. Calendar needs title and date, where a date of null adds a plan with no day yet (title, notes and link only); tasks and pages need text; Targets needs company and title; Sweet Spot needs full_name for a person, or person_id and hiring_for for a post under one, and a link sent with a person becomes their first link; Train of Thought needs title and gets an empty drawing. Send only fields that belong to that kind of canvas.",
    z.strictObject({ canvas_id: z.string(), ...fields }), { destructiveHint: false }, byCanvas(pages.addPageItem, addItem));
  tool("update_item", "Change one item, by id. Send only the fields to change. The earlier version is kept. On the calendar a date moves a plan onto that day as an event, and a date of null moves an event into plans with its time cleared, keeping its id, title, notes and link. In Targets and Sweet Spot a field in an item's by_hand list was set by a person and is refused, except a Sweet Spot person's status, where the latest write wins. link on a Sweet Spot person adds a link beside the ones they have, never replacing one, alone or with other fields; if they already have that address the answer is ok and says so. On a post, link sets the post's one link. In Train of Thought only the title and the topic change here; a page's text boxes go through get_texts, add_texts and update_text.",
    z.strictObject({ item_id: id, ...fields }), { destructiveHint: true }, byItem(pages.updatePageItem, updateItem));
  tool("delete_item", "Delete one item, by id, a calendar plan included. restore_item brings it back.", itemId, { destructiveHint: true }, byItem(pages.deletePageItem, deleteItem));
  tool("restore_item", "Bring back an item that delete_item removed, by its id; a plan goes back into plans.", itemId, { destructiveHint: false }, byItem(pages.restorePageItem, restoreItem));
  tool("add_items", "Add several items to one section at once, up to 50. On a page they go at the top of the section in the order given, each needing text; in Targets, Sweet Spot and Train of Thought each has the fields add_item takes there, link on a person included. If any item, or its link, is not valid, nothing is added.",
    z.strictObject({ section_id: sectionId, items: z.array(BLOCK).describe("The blocks to add, in the order they should read") }),
    { destructiveHint: false }, bySection(pages.addPageItems, addItems));
  tool("move_item", "Move one item within its canvas: to another place in its section, to another section, or both. Not for the calendar, which stands in date order. Targets (a section is a verdict), Sweet Spot (a company; a role section such as role:recruiter sets role_type) and Train of Thought (a topic) keep their own order, so there it only changes the section.",
    z.strictObject({
      item_id: id,
      to_section_id: z.string().optional().describe("Where it should end up: on a page a section id, from get_canvas; on a task list the section heading, which may be a new one. Left out, it stays in the one it is in."),
      after_item_id: id.optional().describe("The item it should follow, in that same section; left out it goes to the top of the section")
    }), { destructiveHint: true }, byItem(pages.movePageItem, moveItem));
  tool("add_section", "Add a section to a page that is kept in sections, or a topic to Train of Thought, and answer with its new id. Targets and Sweet Spot have fixed sections. Names are one line, up to 40 characters, and no two sections of a page share one.",
    z.strictObject({
      canvas_id: z.string(), title: z.string().describe("The section's name"),
      after_section_id: z.string().optional().describe("The section it should follow; left out it goes last")
    }), { destructiveHint: false }, byCanvas(pages.addPageSection, addSection));
  tool("update_section", "Rename one section, by id. A Sweet Spot company's section is not renamed; send is_agency there instead.",
    z.strictObject({ section_id: sectionId, title: z.string().optional().describe("The new name"),
      is_agency: z.boolean().optional().describe("Sweet Spot, a company's section: true for a search or staffing firm (a headhunter), whose people are its recruiters") }),
    { destructiveHint: true }, bySection(pages.updatePageSection, (e, args) => {
      if (args.is_agency !== undefined) throw new Refused("is_agency: only a company's section in Sweet Spot has it");
      return updateSection(e, args);
    }));
  tool("delete_section", "Delete one section, by id; restore_section brings it back. Only a section with nothing written in it can go, and never a page's last one, so move or delete its items first.",
    z.strictObject({ section_id: sectionId }), { destructiveHint: true }, bySection(pages.deletePageSection, deleteSection));
  tool("restore_section", "Bring back a section that delete_section removed, by its id.",
    z.strictObject({ section_id: sectionId }), { destructiveHint: false }, bySection(pages.restorePageSection, restoreSection));
  tool("move_section", "Move one section of a page behind another.",
    z.strictObject({ section_id: sectionId, after_section_id: z.string().nullable().describe("The section it should follow; null puts it first") }),
    { destructiveHint: true }, bySection(pages.movePageSection, moveSection));
  tool("get_texts", "Train of Thought: read the text boxes on one page, by the page's item id from get_canvas, top to bottom. Each has its id, text and position; by_hand marks one typed on the page, which only the page changes; in_shape marks a label inside a shape.",
    itemId, { readOnlyHint: true }, async (e, args) => pages.getTexts(e, await ownerOf(e), args));
  tool("add_texts", "Train of Thought: add text boxes to one page, up to 50, each one text that may run to several lines. Without x and y they go one below another, to the right of everything on the page, so nothing there is moved or covered. They go on the page's AI layer, as the page's own chat writes do. The earlier version is kept.",
    z.strictObject({ item_id: id.describe("The page's id, from get_canvas"),
      texts: z.array(z.looseObject({ text: z.string().describe("The words; line breaks start new lines in the same box"),
        x: z.number().optional().describe("Left edge on the page; send with y, or leave both out"), y: z.number().optional().describe("Top edge on the page") })).describe("The text boxes, in reading order") }),
    { destructiveHint: false }, async (e, args) => pages.addTexts(e, await ownerOf(e), args));
  tool("update_text", "Train of Thought: change the words of one text box that an agent wrote, move it, or both, by its id from get_texts. One typed by hand on the page, or a label inside a shape, is refused. The earlier version is kept.",
    z.strictObject({ item_id: id.describe("The page's id, from get_canvas"), text_id: z.string().describe("The text box's id, from get_texts"),
      text: z.string().optional().describe("The new words; left out, the words stay"),
      x: z.number().optional().describe("New left edge on the page; send with y, or leave both out to keep it in place"), y: z.number().optional().describe("New top edge on the page") }),
    { destructiveHint: true }, async (e, args) => pages.updateText(e, await ownerOf(e), args));
  tool("add_signal", "Sweet Spot: record that one person put another's post in my feed. from is who liked, commented on, reposted or posted it; to is the post's author. Both must be people in Sweet Spot already; add_item adds one, with no role_type if they have no role.",
    z.strictObject({
      from_person_id: id.describe("Who surfaced the post, a person's id from get_canvas"), to_person_id: id.describe("The post's author, a person's id from get_canvas"),
      kind: z.string().describe("post, repost, comment or like"), date: z.string().optional().describe("YYYY-MM-DD; today if left out"),
      post_id: id.optional().describe("The post, if it is one under to_person_id in get_canvas")
    }), { destructiveHint: false }, async (e, args) => pages.addSignal(e, await ownerOf(e), args));
  tool("delete_signal", "Sweet Spot: delete one signal, by its id from get_canvas. add_signal records it again.",
    z.strictObject({ signal_id: id.describe("The signal's id, from get_canvas") }), { destructiveHint: true }, async (e, args) => pages.deleteSignal(e, await ownerOf(e), args));
  tool("add_email", "Sweet Spot: add a work email to a person. Free text, no format check. An exact repeat of one the person has, or had and was deleted, is skipped, so nothing removed comes back.",
    z.strictObject({
      person_id: id.describe("The person's id, from get_canvas"), email: z.string().describe("The work email"),
      source: z.string().nullable().optional().describe("Where it came from, free text, e.g. Apollo or their LinkedIn")
    }), { destructiveHint: false }, async (e, args) => pages.addPersonEmail(e, await ownerOf(e), args));
  tool("update_email", "Sweet Spot: change a work email or its source, by the entry's id from get_canvas. One entered by hand (by_hand) is never changed.",
    z.strictObject({
      email_id: id.describe("The entry's id, from a person's emails in get_canvas"), email: z.string().optional().describe("The new email"),
      source: z.string().nullable().optional().describe("The new source, free text")
    }), { destructiveHint: true }, async (e, args) => pages.updatePersonEmail(e, await ownerOf(e), args));
  tool("delete_email", "Sweet Spot: delete a work email, by the entry's id from get_canvas. One entered by hand (by_hand) is never removed, and add_email will not bring a deleted one back.",
    z.strictObject({ email_id: id.describe("The entry's id, from a person's emails in get_canvas") }), { destructiveHint: true }, async (e, args) => pages.deletePersonEmail(e, await ownerOf(e), args));
  tool("update_link", "Sweet Spot: change the address of one of a person's own links, by the link's id from get_canvas; their other links stay. One added by hand (by_hand) is never changed. update_item with link adds another one; a post's link is changed with update_item on the post.",
    z.strictObject({ link_id: id.describe("The link's id, from a person's links in get_canvas"), url: z.string().describe("The new address, http or https") }),
    { destructiveHint: true }, async (e, args) => pages.updatePersonLink(e, await ownerOf(e), args));
  tool("delete_link", "Sweet Spot: delete one of a person's own links, by the link's id from get_canvas; their other links and their posts stay. One added by hand (by_hand) is never removed. An address deleted here can be added again with update_item; one removed by hand on the page cannot.",
    z.strictObject({ link_id: id.describe("The link's id, from a person's links in get_canvas") }), { destructiveHint: true }, async (e, args) => pages.deletePersonLink(e, await ownerOf(e), args));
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
    await serverFor(env, url.origin).connect(transport);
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
