/**
 * Pipeline, front end. Admin only, and nothing of it lives in the page's
 * own script or state.
 *
 * It adds its tab to the tab bar, draws into a content area of its own
 * beside the page's #canvas, and talks only to /api/pipeline/*. Photos go
 * through the page's existing /api/photo route. Whether it is open, which
 * view, and which companies are hidden are this device's own, in
 * localStorage. The server answers /api/pipeline/access only for admin
 * links; anyone else never sees the tab.
 *
 * The chart has two layers over the same people: Org chart, who reports to
 * whom, and Signal network, who put whose post in my feed. Signals are
 * written by Claude through MCP; this page only draws them.
 */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const THIS_YEAR = new Date().getFullYear();
const KEYS = { on: "shsf-pipe", view: "shsf-pipe-view", cos: "shsf-pipe-cos", src: "shsf-pipe-src", colw: "shsf-pipe-colw", order: "shsf-pipe-order", layer: "shsf-pipe-layer" };

let admin = false, on = false, view = "table", layer = "org", filter = "all", pick = [], order = "newest", query = "";
let P = { people: [], posts: [], columns: [], values: [], emails: [], signals: [] }, panel = null;
/* The one table row shown in full (all emails, all posts), or null. */
let openRow = null;
/* Column widths set by dragging a header edge, per device: {key: px}. */
let colw = {};
try { const w = JSON.parse(localStorage.getItem(KEYS.colw) || "{}"); if (w && typeof w === "object" && !Array.isArray(w)) colw = w; } catch (e) {}
const saveW = () => { try { localStorage.setItem(KEYS.colw, JSON.stringify(colw)); } catch (e) {} };
try {
  on = localStorage.getItem(KEYS.on) === "1";
  view = localStorage.getItem(KEYS.view) === "org" ? "org" : "table";
  layer = localStorage.getItem(KEYS.layer) === "signal" ? "signal" : "org";
  order = localStorage.getItem(KEYS.order) === "oldest" ? "oldest" : "newest";
  /* The companies picked in the dropdown; none picked means all. */
  const h = JSON.parse(localStorage.getItem(KEYS.cos) || "[]");
  if (Array.isArray(h)) pick = h.filter((x) => typeof x === "string");
} catch (e) {}
const remember = () => { try { localStorage.setItem(KEYS.on, on ? "1" : "0"); localStorage.setItem(KEYS.view, view); localStorage.setItem(KEYS.layer, layer); localStorage.setItem(KEYS.cos, JSON.stringify(pick)); localStorage.setItem(KEYS.order, order); } catch (e) {} };
const shown = () => admin && on;
const norm = (s) => String(s || "").trim().toLowerCase();

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas pipe-canvas";
main.id = "pipe-canvas";
main.setAttribute("aria-label", "Sweet Spot");
main.innerHTML = `<p class="pnote" role="status" hidden></p><div class="pbody"></div>`;
$("#canvas").after(main);
const body = $(".pbody", main);
let noteTimer = null;
const note = (t) => { const n = $(".pnote", main); n.textContent = t || ""; n.hidden = !t; clearTimeout(noteTimer); if (t) noteTimer = setTimeout(() => note(""), 5000); };

/* ---- the tab ---- */
const nav = $("#tabs");
function syncTab() {
  let b = nav.querySelector("[data-pipe]");
  if (!admin) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement("button");
    b.className = "tab"; b.setAttribute("role", "tab"); b.dataset.pipe = "1"; b.textContent = "🏹 Sweet Spot";
    /* Its own click, kept from the page's tab handler. */
    b.addEventListener("click", (e) => { e.stopPropagation(); setOn(true); });
    nav.appendChild(b);
  }
  b.setAttribute("aria-selected", String(shown()));
  if (shown()) {
    nav.querySelectorAll(".tab[data-id]").forEach((t) => t.setAttribute("aria-selected", "false"));
    nav.scrollLeft = nav.scrollWidth;
  }
}
/* The page redraws its tabs from scratch; put this one back each time. */
new MutationObserver(syncTab).observe(nav, { childList: true });
/* Any of the page's own tabs closes Pipeline before the page handles it. */
nav.addEventListener("click", (e) => { if (shown() && e.target.closest(".tab[data-id]")) setOn(false); }, true);

function setOn(v) {
  on = v; remember();
  document.body.classList.toggle("pipe-open", shown());
  syncTab();
  if (shown()) { draw(); load(true); } else { closePanel(); closePick(); }
}

/* ---- server ---- */
async function api(method, path, data) {
  const r = await fetch("/api/pipeline" + path, { method, cache: "no-store", headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b.error || "The server did not take that.");
  return b;
}
const busy = () => { const a = document.activeElement; return !!(a && (main.contains(a) || ($("#pppanel") && $("#pppanel").contains(a))) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== "file"); };
let loading = false;
async function load(force) {
  if (!admin || loading) return;
  loading = true;
  try {
    const b = await api("GET", "");
    const changed = !same(b, P); P = b;
    if (shown() && (force || changed) && !busy()) { draw(); renderPanel(); }
  } catch (e) {} finally { loading = false; }
}
setInterval(() => { if (shown() && !document.hidden) load(); }, 5000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && shown()) load(); });

/* manual writes: shown at once, then replaced by what the server kept */
async function set(table, id, fields) {
  const rec = P[table].find((x) => x.id === id); if (rec) Object.assign(rec, fields);
  draw();
  try {
    const b = await api("PATCH", `/${table}/${id}`, { ...fields, by: "manual" });
    const i = P[table].findIndex((x) => x.id === id); if (b.row && i >= 0) P[table][i] = b.row;
  } catch (e) { note(e.message); await load(true); return; }
  draw(); renderPanel();
}
async function addPerson() {
  try {
    const b = await api("POST", "/people", { by: "manual", role_type: filter === "recruiter" || filter === "signal" ? filter : "hm" });
    P.people.push(b.row); draw();
    if (view === "org") openPanel(b.row.id, "full_name"); else editCell(`people:${b.row.id}:full_name`);
  } catch (e) { note(e.message); }
}
async function addPost(personId, fields, edit) {
  try {
    const b = await api("POST", "/posts", { by: "manual", person_id: personId, ...(fields || {}) });
    P.posts.push(b.row); draw(); renderPanel();
    if (edit) editCell(`posts:${b.row.id}:hiring_for`);
  } catch (e) { note(e.message); }
}
async function del(table, id) {
  const p = table === "people" ? P.people.find((x) => x.id === id) : null;
  const q = table === "posts" ? P.posts.find((x) => x.id === id) : null;
  if (!confirm(p ? `Delete ${p.full_name || "this person"}?` : `Delete the post${q && q.hiring_for ? " for " + q.hiring_for : ""}?`)) return;
  try { await api("DELETE", `/${table}/${id}`); } catch (e) { note(e.message); return; }
  if (p) {
    P.people = P.people.filter((x) => x.id !== id); P.posts = P.posts.filter((x) => x.person_id !== id);
    P.people.forEach((x) => { if (x.reports_to === id) x.reports_to = null; });
    if (panel && panel.id === id) closePanel();
  } else P.posts = P.posts.filter((x) => x.id !== id);
  draw(); renderPanel();
}

/* "+ Boss" puts a new person above this one (between it and any boss it
   had, so no line is lost); "+ Peer" puts one beside it, under the same
   boss. Both are manual, hm, in the same company, and open for editing. */
async function grow(id, kind) {
  const p = P.people.find((x) => x.id === id); if (!p) return;
  try {
    const fields = { by: "manual", role_type: "hm", company: p.company };
    if (p.reports_to != null) fields.reports_to = p.reports_to;
    const b = await api("POST", "/people", fields);
    P.people.push(b.row);
    if (kind === "boss") {
      const r = await api("PATCH", `/people/${p.id}`, { reports_to: b.row.id, by: "manual" });
      const i = P.people.findIndex((x) => x.id === p.id); if (r.row && i >= 0) P.people[i] = r.row;
    }
    draw(); openPanel(b.row.id, "full_name");
  } catch (e) { note(e.message); await load(true); }
}

/* ---- photos: shrunk here, stored through the page's /api/photo ---- */
const PHOTO_MAX = 1280, PHOTO_BYTES = 2 * 1024 * 1024;
async function shrink(file) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const sc = Math.min(1, PHOTO_MAX / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  const blob = (q) => new Promise((r) => c.toBlob(r, "image/jpeg", q));
  let b = await blob(0.72);
  if (b && b.size > PHOTO_BYTES) b = await blob(0.5);
  return b;
}
async function upload(file) {
  const b = await shrink(file);
  if (!b || b.size > PHOTO_BYTES) throw new Error("That image could not be used.");
  const r = await fetch("/api/photo?p=pipeline", { method: "POST", headers: { "content-type": "image/jpeg" }, body: b });
  if (!r.ok) throw new Error("The photo did not upload.");
  return (await r.json()).key;
}
async function photoChange(ev) {
  const el = ev.target.closest && ev.target.closest("[data-ppph]"); if (!el) return;
  const file = el.files && el.files[0]; if (!file) return;
  try { await set("people", +el.dataset.ppph, { photo: await upload(file) }); } catch (e) { note(e.message); }
  el.value = "";
}

/* ---- small pieces ---- */
const emailsOf = (id) => (P.emails || []).filter((e) => e.person_id === id).sort((a, b) => a.id - b.id);
const postsOf = (id) => P.posts.filter((q) => q.person_id === id).sort((a, b) => String(b.post_date || "").localeCompare(String(a.post_date || "")) || a.id - b.id);
const initials = (n) => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase() : ""; };
const photoSrc = (k) => !k ? "" : /^(https:\/\/|data:image\/)/.test(k) ? k : "/api/photo/" + encodeURIComponent(k);
const avatar = (p, cls) => { const s = photoSrc(p.photo); return `<span class="pav ${cls || ""}">${s ? `<img src="${esc(s)}" alt="" loading="lazy">` : esc(initials(p.full_name))}</span>`; };
const fmtDate = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return ""; const [y, m, dd] = d.split("-").map(Number); return `${MONTHS[m - 1]} ${dd}${y !== THIS_YEAR ? ", " + y : ""}`; };
const safeUrl = (u) => { u = String(u || "").trim(); if (!u) return ""; if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u; return /^https?:\/\//i.test(u) ? u : ""; };
const ROLE = { hm: "HM", poster: "Poster", recruiter: "Recruiter", signal: "Signal" };
const CONN = { "1st": "1st", follow: "Follow", none: "None" };
/* The Targets category tag, as a button; tapping it opens the three choices. */
const connTag = (p) => `<button type="button" class="tg-cat ctag${p.connection ? " c-" + p.connection : " unset"}" data-pp="conn" data-id="${p.id}" aria-haspopup="true" aria-label="Connection: ${CONN[p.connection] || "not set"}">${CONN[p.connection] || "+ Tag"}</button>`;
const titleOf = (p) => (p.role_type === "recruiter" ? "Recruiter · " : "") + (p.title || "");
const bySort = (a, b) => norm(a.company).localeCompare(norm(b.company)) || norm(a.full_name).localeCompare(norm(b.full_name)) || a.id - b.id;

/* The heading and the search box are drawn once and kept, so typing never
   loses its place; only the view below them is redrawn. */
function draw() {
  if (!shown()) return;
  let pp = body.querySelector(".pp");
  if (!pp) {
    /* The title scrolls away. One line stays pinned: search, companies,
       the view and + Add person. The table's own pills scroll with it. */
    body.innerHTML = `<div class="pp"><h1 class="pptitle">Sweet Spot</h1>
      <div class="ppbar"><div class="ppbar1">${SearchBox.page({ box: "psearch", cls: "psq", clear: "psx", placeholder: "Search name, company, title", label: "Search" })}<div class="pcos"><button type="button" class="pcob" data-pp="cos" aria-haspopup="true" aria-expanded="false"><span class="pcol-l">All companies</span><span class="pcav" aria-hidden="true"></span></button><div class="pcop" hidden>${SearchBox.line({ cls: "pcoq", placeholder: "Find a company" })}<div class="pcolist" role="group" aria-label="Companies"></div><button type="button" class="pcoclr" data-pp="cosclear">Clear</button></div></div><div class="ppctl"><div class="seg" role="group" aria-label="View"><button data-pp="view" data-v="table">Table</button><button data-pp="view" data-v="org">Org chart</button></div><button class="ppadd" data-pp="add">+ Add person</button></div></div></div><div class="pslot"></div><div class="pview"></div></div>`;
    pp = body.querySelector(".pp");
    const inp = pp.querySelector(".psq");
    inp.value = query;
    SearchBox.wire(inp, { onText: (v) => { query = v; drawView(); } });
    /* The table header pins right under the bar, at its height. */
    const bar = pp.querySelector(".ppbar");
    const fit = () => pp.style.setProperty("--pbar-h", bar.getBoundingClientRect().height + "px");
    if (window.ResizeObserver) new ResizeObserver(fit).observe(bar);
    fit(); stuck();
    const pop = pp.querySelector(".pcop");
    SearchBox.wire(pp.querySelector(".pcoq"), { onText: coList, onEscape: () => coOpen(false) });
    pop.addEventListener("change", (e) => {
      const k = e.target.dataset && e.target.dataset.co; if (k == null) return;
      const set = new Set(pick); e.target.checked ? set.add(k) : set.delete(k); pick = [...set];
      remember(); coLabel(); drawView();
    });
  }
  coLabel();
  pp.querySelectorAll("[data-pp=view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === view)));
  drawView();
}
function drawView() {
  const v = body.querySelector(".pview"); if (!v) return;
  const [tools, html] = view !== "org" ? table() : layer === "signal" ? network() : org();
  body.querySelector(".pslot").innerHTML = tools;
  v.innerHTML = html;
  if (view === "org") requestAnimationFrame(chartLines); else { applyWidths(); const tr = openTr(); if (tr) align(tr); }
}
/* ---- the company dropdown: tick any number; none ticked means all ---- */
function allCompanies() {
  const m = new Map();
  P.people.forEach((p) => { const k = norm(p.company); if (!m.has(k)) m.set(k, String(p.company || "").trim()); });
  return [...m.entries()].sort((a, b) => (a[0] === "") - (b[0] === "") || a[0].localeCompare(b[0]));
}
const picked = (p) => !pick.length || pick.includes(norm(p.company));
function coLabel() {
  const l = body.querySelector(".pcol-l"); if (!l) return;
  l.textContent = !pick.length ? "All companies" : pick.length === 1 ? "1 company" : `${pick.length} companies`;
  body.querySelector(".pcob").classList.toggle("on", !!pick.length);
}
function coList() {
  const box = body.querySelector(".pcolist"); if (!box) return;
  const hit = SearchBox.contains(body.querySelector(".pcoq").value), set = new Set(pick);
  const list = allCompanies().filter(([k]) => hit(k || "no company"));
  box.innerHTML = list.length ? list.map(([k, n]) => `<label class="pcoi"><input type="checkbox" data-co="${esc(k)}"${set.has(k) ? " checked" : ""}><span>${esc(n || "No company")}</span></label>`).join("") : '<p class="pcoe">No company matches.</p>';
}
function coOpen(open) {
  const pop = body.querySelector(".pcop"), btn = body.querySelector(".pcob"); if (!pop) return;
  if (open === undefined) open = pop.hidden;
  pop.hidden = !open; btn.setAttribute("aria-expanded", String(open));
  if (open) { body.querySelector(".pcoq").value = ""; coList(); body.querySelector(".pcoq").focus(); }
}
document.addEventListener("pointerdown", (e) => { const w = body.querySelector(".pcos"); if (w && !w.contains(e.target) && !body.querySelector(".pcop").hidden) coOpen(false); }, true);

/* A hairline under the bar only while it is pinned. */
function stuck() {
  const bar = body.querySelector(".ppbar"); if (!bar) return;
  bar.classList.toggle("stuck", main.scrollTop > 0 && bar.getBoundingClientRect().top - main.getBoundingClientRect().top < 1);
}
main.addEventListener("scroll", stuck, { passive: true });
/* Case-insensitive, on name, title, company, found via, work emails and what they are hiring for. */
function matches(p) {
  if (!query.trim()) return true;
  const has = SearchBox.contains(query);
  return has(p.full_name) || has(p.title) || has(p.company) || has(p.found_via) || P.posts.some((x) => x.person_id === p.id && has(x.hiring_for))
    || emailsOf(p.id).some((e) => has(e.email) || has(e.source));
}

/* ---- table: one row per post, the person's cells spanning them ---- */
const valOf = (cid, pid) => { const v = (P.values || []).find((x) => x.column_id === cid && x.person_id === pid); return v ? v.value : ""; };
function table() {
  const pills = [["all", "All"], ["hm", "HM"], ["recruiter", "Recruiter"], ["signal", "Signal"]].map(([v, n]) => `<button data-pp="filter" data-v="${v}" aria-pressed="${filter === v}">${n}</button>`).join("");
  const cols = P.columns || [];
  const order2 = `<div class="pills" role="group" aria-label="Order"><button data-pp="order" data-v="newest" aria-pressed="${order === "newest"}">Newest</button><button data-pp="order" data-v="oldest" aria-pressed="${order === "oldest"}">Oldest</button></div>`;
  /* Each person by their latest post date; no date goes last either way. */
  const latest = new Map();
  P.posts.forEach((x) => { if (x.post_date && x.post_date > (latest.get(x.person_id) || "")) latest.set(x.person_id, x.post_date); });
  const byDate = (a, b) => {
    const da = latest.get(a.id) || "", db = latest.get(b.id) || "";
    if (!da || !db) return (!da) - (!db) || bySort(a, b);
    return (order === "oldest" ? da.localeCompare(db) : db.localeCompare(da)) || bySort(a, b);
  };
  const ppl = P.people.filter((p) => (filter === "all" || p.role_type === filter) && picked(p) && matches(p)).sort(byDate);
  /* One row per person. Emails and posts show their first entry, with a
     quiet +N for the rest; the open row shows them all (see setOpen). */
  const more = (n) => n > 1 ? `<span class="pn">+${n - 1}</span>` : "";
  const val = (html) => `<span class="pev">${html}</span>`;
  const rows = ppl.map((p) => {
    const ps = postsOf(p.id), es = emailsOf(p.id);
    const who = `<td class="pcn"><div class="pnm"><label class="pav-wrap" title="Photo">${avatar(p)}<input type="file" accept="image/*" data-ppph="${p.id}" hidden></label><span class="pe pev${p.name_incomplete ? " inc" : ""}" data-pe="people:${p.id}:full_name">${p.full_name ? esc(p.full_name) : '<span class="mut">Name</span>'}</span></div></td>
      <td class="pfv" data-pe="people:${p.id}:found_via">${p.found_via ? `<span class="ptag">${esc(p.found_via)}</span>` : ""}</td>
      <td data-pe="people:${p.id}:title">${val(esc(titleOf(p)))}</td><td data-pe="people:${p.id}:company">${val(esc(p.company))}</td>`;
    const em = (e, i) => `<div class="pent" data-em="${e.id}">${val(e.email ? esc(e.email) : '<span class="mut">Email</span>')}${e.source ? `<span class="ptag">${esc(e.source)}</span>` : ""}${i === 0 ? more(es.length) : ""}<button class="pxx" data-pp="delem" data-id="${e.id}" aria-label="Remove email" title="Remove">×</button></div>`;
    const email = `<td class="pem" data-stack="email">${es.length ? em(es[0], 0) : '<div class="pent pnone"></div>'}<div class="pmore"><div>${es.slice(1).map((e) => em(e, 1)).join("")}<div class="pent"><button class="paddl" data-pp="addem" data-id="${p.id}">+ Add email</button></div></div></div></td>`;
    /* Posts, newest first, spread over three cells whose entries line up. */
    const cell = (cls, f, render) => {
      const ent = (q, i) => `<div class="pent${cls}" data-i="${i}" data-pe="posts:${q.id}:${f}">${render(q, i)}</div>`;
      const first = ps.length ? ent(ps[0], 0) : `<div class="pent${cls}" data-i="0" data-pe="newpost:${p.id}:${f}">${render(null, 0)}</div>`;
      return `<td data-stack="post">${first}<div class="pmore"><div>${ps.slice(1).map((q, i) => ent(q, i + 1)).join("")}</div></div></td>`;
    };
    const hiring = cell("", "hiring_for", (q, i) => q ? val(esc(q.hiring_for)) + (i === 0 ? more(ps.length) : "") : "");
    const date = cell(" pdt", "post_date", (q) => q ? val(esc(fmtDate(q.post_date))) : "");
    const link = cell(" plink", "link", (q) => (q && safeUrl(q.link) ? val(`<a href="${esc(safeUrl(q.link))}" target="_blank" rel="noopener">Job post</a>`) : '<span class="pph">+ Add link</span>')
      + (q ? `<button class="pxx" data-pp="delq" data-id="${q.id}" aria-label="Delete post" title="Delete post">×</button>` : ""));
    /* Columns added by hand hold one value per person. */
    const mine = cols.map((c) => `<td data-pe="cv:${p.id}:${c.id}">${val(esc(valOf(c.id, p.id)))}</td>`).join("");
    const act = `<td class="pact"><button data-pp="addpost" data-id="${p.id}">+ Post</button><button data-pp="delp" data-id="${p.id}">Delete</button></td>`;
    return `<tr data-row="${p.id}"${openRow === p.id ? ' class="open"' : ""}>${who}${email}${hiring}${date}${link}${mine}<td class="pcx">${connTag(p)}</td>${act}</tr>`;
  }).join("");
  const grip = (k) => `<span class="pcr" data-ck="${k}" aria-hidden="true"></span>`;
  const th = (k, label) => `<th data-ck="${k}">${label}${grip(k)}</th>`;
  const keys = ["name", "found", "title", "company", "email", "hiring", "date", "link", ...cols.map((c) => "c" + c.id), "conn", "act"];
  const head = th("name", "Full name") + th("found", "Found via") + th("title", "Title") + th("company", "Company") + th("email", "Work email") + th("hiring", "Hiring for") + th("date", "Date") + th("link", "Link")
    + cols.map((c) => `<th data-ck="c${c.id}"><span class="pch" data-pp="colname" data-id="${c.id}">${esc(c.name)}</span>${grip("c" + c.id)}</th>`).join("") + th("conn", "Connection")
    + `<th class="pxh" data-ck="act"><button class="padc" data-pp="addcol">+ Column</button></th>`;
  return [`<div class="ptools"><div class="pills" role="group" aria-label="Filter">${pills}</div>${order2}</div>`, `<div class="ptw"><table class="pt"><colgroup>${keys.map((k) => `<col data-ck="${k}">`).join("")}</colgroup><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`];
}

/* ---- column widths: drag a header edge, double-click it to reset ----
   Desktop only; on a phone the table keeps its own layout. "Hiring for"
   takes whatever room is left until it is given a width of its own. */
const narrow = window.matchMedia("(max-width:760px)");
const MIN_W = 80;
const DEFAULT_W = { name: 210, found: 130, title: 190, company: 140, email: 220, hiring: 0, date: 92, link: 124, conn: 104, act: 112 };
const widthOf = (k) => colw[k] || (k in DEFAULT_W ? DEFAULT_W[k] : 160);
function applyWidths() {
  const t = main.querySelector(".pt"); if (!t) return;
  const cols = [...t.querySelectorAll("col[data-ck]")];
  /* A phone keeps the default widths, fixed, so opening a row never moves a column. */
  const wOf = (k) => narrow.matches ? (k === "hiring" ? 190 : k in DEFAULT_W ? DEFAULT_W[k] : 150) : widthOf(k);
  let sum = 0, flexible = false;
  cols.forEach((c) => { const w = wOf(c.dataset.ck); c.style.width = w ? w + "px" : ""; if (w) sum += w; else flexible = true; });
  if (flexible) { t.style.width = "100%"; t.style.minWidth = sum + 200 + "px"; }
  else { t.style.width = sum + "px"; t.style.minWidth = ""; }
}
if (narrow.addEventListener) narrow.addEventListener("change", () => { if (shown() && view === "table") draw(); });
main.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".pcr"); if (!h || e.button !== 0 || narrow.matches) return;
  e.preventDefault(); e.stopPropagation();
  const k = h.dataset.ck, x0 = e.clientX, w0 = h.closest("th").getBoundingClientRect().width;
  h.setPointerCapture(e.pointerId); document.body.classList.add("pcr-drag");
  const move = (ev) => { colw[k] = Math.max(MIN_W, Math.round(w0 + ev.clientX - x0)); applyWidths(); };
  const up = () => { h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); document.body.classList.remove("pcr-drag"); saveW(); };
  h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
});
main.addEventListener("dblclick", (e) => { const h = e.target.closest(".pcr"); if (!h) return; delete colw[h.dataset.ck]; saveW(); applyWidths(); });

/* ---- the open row: one at a time, opened in place, shut by a click elsewhere ----
   Opening only toggles a class, so the extra entries slide in (CSS) and
   the rows below move down with them; nothing is redrawn. */
const openTr = () => openRow != null ? main.querySelector(`tr[data-row="${openRow}"]`) : null;
function setOpen(pid) {
  if (openRow === pid) return;
  const prev = openTr();
  if (prev) { prev.classList.remove("open"); prev.querySelectorAll(".pent[data-i]").forEach((e) => (e.style.minHeight = "")); }
  openRow = pid;
  const tr = openTr();
  if (tr) { tr.classList.add("open"); align(tr); }
}
/* A post's entries in Hiring for, Date and Link share a height, so they stay level when text wraps. */
function align(tr) {
  const g = new Map();
  tr.querySelectorAll("td[data-stack=post] .pent[data-i]").forEach((e) => { e.style.minHeight = ""; const k = e.dataset.i; if (!g.has(k)) g.set(k, []); g.get(k).push(e); });
  g.forEach((es) => { const h = Math.max(...es.map((e) => e.getBoundingClientRect().height)); es.forEach((e) => (e.style.minHeight = h + "px")); });
}
document.addEventListener("pointerdown", (e) => {
  if (openRow == null || !shown()) return;
  const tr = openTr();
  if (tr && tr.contains(e.target)) return;
  setOpen(null);
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openRow != null && !main.querySelector("input.pin") && !panel) setOpen(null); });
window.addEventListener("resize", () => { const tr = shown() && view === "table" && openTr(); if (tr) align(tr); });

/* ---- work emails: email + source, both free text ---- */
function emailEdit(pid, id) {
  const tr = main.querySelector(`tr[data-row="${pid}"]`); if (!tr || tr.querySelector(".pemed")) return;
  const e = id != null ? (P.emails || []).find((x) => x.id === id) : null;
  let host;
  if (e) host = tr.querySelector(`[data-em="${id}"]`);
  else {
    host = tr.querySelector("td.pem .pnone");
    if (!host) { host = document.createElement("div"); host.className = "pent"; const add = tr.querySelector("td.pem .paddl").parentElement; add.before(host); }
  }
  if (!host) return;
  host.classList.add("pemed");
  host.innerHTML = `<input class="pin pemi" placeholder="Email" aria-label="Email" spellcheck="false" autocomplete="off"><input class="pin psrc" placeholder="Source" aria-label="Source" autocomplete="off">`;
  const [a, b] = host.querySelectorAll("input");
  /* A new entry starts with the source used last. */
  let last = ""; try { last = localStorage.getItem(KEYS.src) || ""; } catch (x) {}
  a.value = e ? e.email : ""; b.value = e ? e.source : last;
  a.focus();
  const combo = sourceCombo(b);
  let done = false;
  const finish = async (keep) => {
    if (done) return; done = true;
    combo.close();
    const email = a.value.trim(), source = b.value.trim();
    if (keep && source) { try { localStorage.setItem(KEYS.src, source); } catch (x) {} }
    if (!keep || (e ? email === e.email && source === e.source : !email && !source)) { drawView(); return; }
    try {
      if (e) {
        Object.assign(e, { email, source }); drawView();
        const r = await api("PATCH", `/emails/${e.id}`, { email, source, by: "manual" });
        if (r.row) Object.assign(e, r.row);
      } else {
        const r = await api("POST", "/emails", { person_id: pid, email, source, by: "manual" });
        (P.emails = P.emails || []).push(r.row);
      }
    } catch (err) { note(err.message); await load(true); return; }
    drawView();
  };
  host.addEventListener("keydown", (ev) => {
    if (combo.key(ev)) return;
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); } else if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); finish(false); }
  });
  host.addEventListener("focusout", (ev) => { if (!host.contains(ev.relatedTarget)) finish(true); });
}
/* Values to offer: the usual ones and every value already used, most used
   first. Work email sources, and where a person was found. */
const offer = (usual, used) => {
  const n = new Map(usual.map((s) => [s, 0]));
  used.forEach((v) => {
    const s = String(v || "").trim(); if (!s) return;
    const k = [...n.keys()].find((x) => x.toLowerCase() === s.toLowerCase()) || s;
    n.set(k, (n.get(k) || 0) + 1);
  });
  return [...n.entries()].map(([s, c], i) => [s, c, i]).sort((x, y) => y[1] - x[1] || x[2] - y[2]).map((x) => x[0]);
};
const sourceList = () => offer(["CareerShift", "Hunter", "Apollo"], (P.emails || []).map((e) => e.source));
const foundList = () => offer(["LinkedIn post", "LinkedIn suggested", "X post"], P.people.map((p) => p.found_via));
/* The Source box is a box you type in with a short list under it: click
   or arrow + Enter to pick; anything else typed is kept as typed. The list
   floats over the page, because table cells clip what spills out. */
function sourceCombo(inp, list = sourceList, whole = false) {
  /* whole: the full list on opening, narrowed only once something is typed. */
  let el = null, items = [], at = -1, typed = !whole;
  const close = () => { if (el) { el.remove(); el = null; } at = -1; };
  /* A pick is a change, as if typed (a box that saves on change saves it). */
  const choose = (v) => { inp.value = v; close(); inp.dispatchEvent(new Event("change", { bubbles: true })); };
  const paint = () => {
    const q = typed ? inp.value.trim().toLowerCase() : "";
    items = list().filter((s) => !q || s.toLowerCase().includes(q)).filter((s) => s !== inp.value.trim()).slice(0, 8);
    if (!items.length) { close(); return; }
    if (!el) { el = document.createElement("div"); el.className = "psrcl"; el.setAttribute("role", "listbox"); document.body.appendChild(el);
      el.addEventListener("pointerdown", (e) => e.preventDefault());
      el.addEventListener("click", (e) => { const o = e.target.closest("[data-i]"); if (o) { choose(items[+o.dataset.i]); inp.focus(); } }); }
    if (at >= items.length) at = items.length - 1;
    el.innerHTML = items.map((s, i) => `<div class="psrco${i === at ? " on" : ""}" role="option" data-i="${i}" aria-selected="${i === at}">${esc(s)}</div>`).join("");
    const r = inp.getBoundingClientRect();
    el.style.left = Math.round(r.left) + "px"; el.style.top = Math.round(r.bottom + 4) + "px"; el.style.minWidth = Math.max(160, Math.round(r.width)) + "px";
  };
  inp.addEventListener("focus", () => { at = -1; typed = !whole; paint(); });
  inp.addEventListener("click", () => { if (!el) paint(); });
  inp.addEventListener("input", () => { at = -1; typed = true; paint(); });
  inp.addEventListener("blur", close);
  main.addEventListener("scroll", close, { passive: true, once: true });
  return {
    close,
    /* Arrow keys move, Enter picks, Escape shuts the list first. */
    key(ev) {
      if (ev.target !== inp) return false;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { if (!el) { paint(); if (!el) return true; } at = ev.key === "ArrowDown" ? Math.min(items.length - 1, at + 1) : Math.max(-1, at - 1); paint(); ev.preventDefault(); return true; }
      if (ev.key === "Enter" && el && at >= 0) { ev.preventDefault(); choose(items[at]); return true; }
      if (ev.key === "Escape" && el) { ev.preventDefault(); ev.stopPropagation(); close(); return true; }
      return false;
    }
  };
}
async function delEmail(id) {
  const e = (P.emails || []).find((x) => x.id === id); if (!e) return;
  if (!confirm(`Remove ${e.email || "this email"}?`)) return;
  try { await api("DELETE", `/emails/${id}`, { by: "manual" }); } catch (err) { note(err.message); return; }
  P.emails = P.emails.filter((x) => x.id !== id);
  drawView();
}

/* ---- columns added by hand: name in the header, values per person ---- */
function headEdit(cell, col) {
  if (cell.querySelector("input")) return;
  const inp = document.createElement("input");
  inp.className = "pin"; inp.value = col ? col.name : ""; inp.setAttribute("aria-label", col ? "Column name" : "New column name");
  const box = document.createElement("span"); box.className = "phedit"; box.append(inp);
  let done = false;
  if (col) {
    const del = document.createElement("button");
    del.type = "button"; del.className = "pcdel"; del.textContent = "Delete";
    /* Keep the focus in the name, so pressing Delete is not read as finishing. */
    del.addEventListener("pointerdown", (e) => e.preventDefault());
    del.addEventListener("click", (e) => { e.stopPropagation(); done = true; delColumn(col); });
    box.append(del);
  }
  cell.replaceChildren(box); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
  const finish = async (keep) => {
    if (done) return; done = true;
    const v = inp.value.trim().slice(0, 60);
    if (!keep || !v || (col && v === col.name)) { draw(); return; }
    try {
      if (col) Object.assign(col, (await api("PATCH", `/columns/${col.id}`, { name: v, by: "manual" })).column);
      else P.columns.push((await api("POST", "/columns", { name: v, by: "manual" })).column);
    } catch (e) { note(e.message); }
    draw();
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } });
  inp.addEventListener("blur", () => finish(true));
}
async function delColumn(col) {
  if (!confirm(`Delete the column "${col.name}"?`)) { draw(); return; }
  try { await api("DELETE", `/columns/${col.id}`); } catch (e) { note(e.message); draw(); return; }
  P.columns = P.columns.filter((c) => c.id !== col.id);
  P.values = P.values.filter((v) => v.column_id !== col.id);
  delete colw["c" + col.id]; saveW();
  draw();
}
async function setVal(cid, pid, value) {
  const v = P.values.find((x) => x.column_id === cid && x.person_id === pid);
  if (v) v.value = value; else P.values.push({ column_id: cid, person_id: pid, value });
  draw();
  try { await api("PUT", "/values", { column_id: cid, person_id: pid, value, by: "manual" }); }
  catch (e) { note(e.message); await load(true); }
}
/* A cell becomes its own input; Enter or a click elsewhere keeps it, Escape puts it back. */
function editCell(spec, el) {
  el = el || main.querySelector(`[data-pe="${spec}"]`); if (!el || el.querySelector("input.pin")) return;
  const [t, ids, f] = spec.split(":"), id = +ids;
  const rec = t === "people" ? P.people.find((x) => x.id === id) : t === "posts" ? P.posts.find((x) => x.id === id) : t === "cv" ? { [f]: valOf(+f, id) } : {};
  if (!rec) return;
  const cur = String(rec[f] ?? "");
  const inp = document.createElement("input");
  inp.className = "pin"; inp.type = f === "post_date" ? "date" : "text"; inp.value = cur;
  inp.setAttribute("aria-label", t === "cv" ? ((P.columns.find((c) => c.id === +f) || {}).name || "Value") : f.replace("_", " "));
  el.replaceChildren(inp);
  /* Found via: the same box with a short list as a work email's source. */
  const combo = f === "found_via" ? sourceCombo(inp, foundList, true) : null;
  inp.focus();
  if (inp.type === "text") inp.setSelectionRange(inp.value.length, inp.value.length);
  let done = false;
  const finish = (keep) => {
    if (done) return; done = true;
    if (combo) combo.close();
    const v = inp.value.trim();
    if (!keep || v === cur) { draw(); return; }
    if (t === "newpost") { if (v) addPost(id, { [f]: v }); else draw(); return; }
    if (t === "cv") { setVal(+f, id, v); return; }
    set(t, id, { [f]: v });
  };
  inp.addEventListener("keydown", (e) => { if (combo && combo.key(e)) return; if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } });
  inp.addEventListener("blur", () => finish(true));
}

/* ---- org chart: one tree per chosen company, recruiters in a lane ----
   Signal people are not in it: they are the other layer's. */
const inTree = (p) => p.role_type !== "recruiter" && p.role_type !== "signal";
/* The layer's toggle, over either chart. */
const layers = () => `<div class="seg" role="group" aria-label="Layer"><button data-pp="layer" data-v="org" aria-pressed="${layer === "org"}">Org chart</button><button data-pp="layer" data-v="signal" aria-pressed="${layer === "signal"}">Signal network</button></div>`;
function companies() {
  const m = new Map();
  P.people.filter(inTree).forEach((p) => { const k = norm(p.company); if (!m.has(k)) m.set(k, p.company.trim()); });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}
/* A manager outside the company, gone, or part of a loop leaves the person at the top. */
function parents(members) {
  const ids = new Set(members.map((p) => p.id)), par = new Map();
  members.forEach((p) => { if (p.reports_to != null && ids.has(p.reports_to)) par.set(p.id, p.reports_to); });
  members.forEach((p) => { let c = par.get(p.id), hops = 0; while (c != null && hops++ < 200) { if (c === p.id) { par.delete(p.id); break; } c = par.get(c); } });
  return par;
}
function org() {
  const cos = companies();
  const searching = !!query.trim();
  const face = (p) => `<button class="oc${searching && matches(p) ? " hit" : ""}" data-pp="open" data-id="${p.id}">${avatar(p, "md")}<span class="ocn${p.name_incomplete ? " inc" : ""}">${esc(p.full_name) || "&nbsp;"}</span>${p.title ? `<span class="oct">${esc(p.title)}</span>` : ""}<span class="obadge ${p.role_type}">${ROLE[p.role_type] || ""}</span></button>`;
  /* A card in a tree can grow it: a boss above, or a peer beside. */
  const card = (p, par) => `<div class="ocw" data-node="${p.id}"${par != null ? ` data-par="${par}" data-conf="${esc(p.reports_to_confidence)}"` : ""}>${face(p)}<div class="ogrow"><button data-pp="boss" data-id="${p.id}">+ Boss</button><button data-pp="peer" data-id="${p.id}">+ Peer</button></div></div>`;
  const trees = cos.filter(([k]) => !pick.length || pick.includes(k)).map(([k, n]) => {
    const members = P.people.filter((p) => inTree(p) && norm(p.company) === k);
    if (searching && !members.some(matches)) return "";
    const par = parents(members);
    const kids = (id) => members.filter((p) => par.get(p.id) === id).sort(bySort);
    const node = (p) => {
      const ch = kids(p.id), top = !par.has(p.id);
      return `<div class="on">${top && p.reports_to == null ? `<button class="oph" data-pp="boss" data-id="${p.id}" data-ph-for="${p.id}">Reports to</button>` : ""}${card(p, par.get(p.id))}${ch.length ? `<div class="okids">${ch.map(node).join("")}</div>` : ""}</div>`;
    };
    const roots = members.filter((p) => !par.has(p.id)).sort(bySort);
    return `<section class="otree"><h3>${esc(n || "No company")}</h3><div class="oin">${roots.map(node).join("")}</div></section>`;
  }).join("");
  const recs = P.people.filter((p) => p.role_type === "recruiter" && picked(p) && matches(p)).sort(bySort);
  const lane = recs.length ? `<section class="olane"><h3>Recruiters</h3><div class="orow2">${recs.map(face).join("")}</div></section>` : "";
  return [layers(), `<div class="otrees">${trees}</div>${lane}`];
}
/* ---- signal network: the same people by company, a line per pair ---- */
const pencil = '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><path d="M3 13l.6-2.8L10.8 3 13 5.2 5.8 12.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
function network() {
  const searching = !!query.trim(), count = new Map(), rank = Object.keys(ROLE);
  const bump = (id) => count.set(id, (count.get(id) || 0) + 1);
  (P.signals || []).forEach((s) => { bump(s.from_person_id); bump(s.to_person_id); });
  const card = (p) => { const n = count.get(p.id) || 0; return `<div class="nc${searching && matches(p) ? " hit" : ""}" data-net="${p.id}">
    <span class="nca">${avatar(p, "md")}<button type="button" data-pp="ava" data-id="${p.id}" aria-haspopup="true" aria-label="${p.photo ? "Change" : "Add"} photo of ${esc(p.full_name || "this person")}">${pencil}</button></span>
    <button type="button" class="ncb" data-pp="open" data-id="${p.id}"><span class="ocn${p.name_incomplete ? " inc" : ""}">${esc(p.full_name) || "&nbsp;"}</span>${p.title ? `<span class="oct">${esc(p.title)}</span>` : ""}</button>
    <span class="ncf"><span class="obadge ${p.role_type}">${ROLE[p.role_type] || ""}</span>${connTag(p)}<span class="ncn">${n} signal${n === 1 ? "" : "s"}</span></span></div>`; };
  const byRole = (a, b) => rank.indexOf(a.role_type) - rank.indexOf(b.role_type) || bySort(a, b);
  const groups = allCompanies().filter(([k]) => !pick.length || pick.includes(k)).map(([k, n]) => {
    const members = P.people.filter((p) => p.role_type !== "recruiter" && norm(p.company) === k).sort(byRole);
    if (!members.length || (searching && !members.some(matches))) return "";
    return `<section class="ngrp"><h3>${esc(n || "Company TBD")}</h3><div class="ncs">${members.map(card).join("")}</div></section>`;
  }).join("");
  const recs = P.people.filter((p) => p.role_type === "recruiter" && picked(p) && matches(p)).sort(bySort);
  const lane = recs.length ? `<section class="olane"><h3>Recruiters</h3><div class="orow2">${recs.map(card).join("")}</div></section>` : "";
  return [layers(), `<div class="nscroll"><div class="nnet"><div class="ngrps">${groups}</div>${lane}</div></div>`];
}
/* One line from each from-person to each to-person, as thick as their
   signals' weights together. It bends to one side, so the line back, if
   there is one, does not lie on it. It runs from card edge to card edge,
   see-through over any card between, with a dot at each end, so whom it
   joins is plain. */
function signalLines() {
  const box = main.querySelector(".nnet"); if (!box) return;
  box.querySelector(":scope>.nlines")?.remove();
  const o = box.getBoundingClientRect(), pairs = new Map();
  (P.signals || []).forEach((s) => { const k = s.from_person_id + ">" + s.to_person_id; pairs.set(k, (pairs.get(k) || 0) + s.weight); });
  const at = (id) => { const el = box.querySelector(`[data-net="${id}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w: r.width / 2, h: r.height / 2 }; };
  /* Where the way from a card's middle towards a point leaves the card. */
  const edge = (c, x, y) => { const dx = x - c.x, dy = y - c.y, t = Math.min(c.w / (Math.abs(dx) || 1e-6), c.h / (Math.abs(dy) || 1e-6), 1); return { x: c.x + dx * t, y: c.y + dy * t }; };
  const paths = [...pairs].map(([k, w]) => {
    const a = at(k.split(">")[0]), b = at(k.split(">")[1]); if (!a || !b) return "";
    const dx = b.x - a.x, dy = b.y - a.y, mx = a.x + dx / 2 - dy * 0.12, my = a.y + dy / 2 + dx * 0.12, s = edge(a, mx, my), e = edge(b, mx, my);
    return `<path data-sig="${k}" d="M${s.x} ${s.y}Q${mx} ${my} ${e.x} ${e.y}" stroke-width="${Math.min(10, 0.5 + w)}"/><circle cx="${s.x}" cy="${s.y}" r="4"/><circle cx="${e.x}" cy="${e.y}" r="4"/>`;
  }).join("");
  box.insertAdjacentHTML("afterbegin", `<svg class="nlines" aria-hidden="true">${paths}</svg>`);
}
const chartLines = () => (layer === "signal" ? signalLines() : edges());

/* ---- a small list of choices under what was tapped ---- */
let pickEl = null;
function closePick() { if (pickEl) { pickEl.remove(); pickEl = null; } }
function openPick(anchor, label, html) {
  closePick();
  const el = pickEl = document.createElement("div");
  el.className = "psrcl ppick"; el.setAttribute("role", "group"); el.setAttribute("aria-label", label); el.innerHTML = html;
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect(), b = el.getBoundingClientRect();
  el.style.left = Math.max(8, Math.min(r.left, innerWidth - b.width - 8)) + "px";
  el.style.top = (r.bottom + 4 + b.height > innerHeight ? Math.max(8, r.top - b.height - 4) : r.bottom + 4) + "px";
  return el;
}
document.addEventListener("pointerdown", (e) => { if (pickEl && !pickEl.contains(e.target)) closePick(); }, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePick(); });
document.addEventListener("scroll", closePick, { passive: true, capture: true });
function pickConnection(anchor, id) {
  const p = P.people.find((x) => x.id === id); if (!p) return;
  openPick(anchor, "Connection", Object.entries(CONN).map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${p.connection === v}">${n}</button>`).join(""))
    .addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { closePick(); set("people", id, { connection: b.dataset.v }); } });
}
function pickPhoto(anchor, id) {
  const p = P.people.find((x) => x.id === id); if (!p) return;
  const el = openPick(anchor, "Photo", `<label>${p.photo ? "Replace photo" : "Add photo"}<input type="file" accept="image/*" data-ppph="${id}"></label>${p.photo ? '<button type="button" data-rm>Remove photo</button>' : ""}`);
  el.addEventListener("change", (e) => { photoChange(e); closePick(); });
  el.addEventListener("click", (e) => { if (e.target.closest("[data-rm]")) { closePick(); set("people", id, { photo: null }); } });
}
/* Lines are drawn after layout, from where the cards actually landed. */
function edges() {
  main.querySelectorAll(".oin").forEach((box) => {
    box.querySelector(":scope>.oedges")?.remove();
    const o = box.getBoundingClientRect(), paths = [];
    const at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - o.left + r.width / 2, top: r.top - o.top, bot: r.bottom - o.top }; };
    const line = (a, b, cls) => { const ym = b.top - 15; paths.push(`<path class="${cls}" d="M${a.x} ${a.bot}V${Math.max(a.bot, ym)}H${b.x}V${b.top}"/>`); };
    box.querySelectorAll("[data-par]").forEach((c) => { const p = box.querySelector(`[data-node="${c.dataset.par}"]`); if (p) line(at(p), at(c), c.dataset.conf === "confirmed" ? "" : "inf"); });
    box.querySelectorAll("[data-ph-for]").forEach((h) => { const c = box.querySelector(`[data-node="${h.dataset.phFor}"]`); if (c) line(at(h), at(c), "inf"); });
    box.insertAdjacentHTML("afterbegin", `<svg class="oedges" width="${box.scrollWidth}" height="${box.scrollHeight}" aria-hidden="true">${paths.join("")}</svg>`);
  });
}
window.addEventListener("resize", () => { if (!shown()) return; syncTab(); if (view === "org") chartLines(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (shown() && view === "org") chartLines(); });

/* ---- the edit panel, for a node in the chart ---- */
let panelCombo = null;
function openPanel(id, focus) { panel = { id, focus }; renderPanel(true); }
function closePanel() { panel = null; const el = $("#pppanel"); if (el) { el.classList.remove("open"); el.setAttribute("aria-hidden", "true"); } }
function renderPanel(force) {
  if (!panel) return;
  const p = P.people.find((x) => x.id === panel.id); if (!p) { closePanel(); return; }
  let el = $("#pppanel");
  if (!el) { el = document.createElement("aside"); el.className = "panel pp-panel"; el.id = "pppanel"; el.setAttribute("aria-label", "Person"); document.body.appendChild(el); bindPanel(el); }
  /* Leave it alone while a box in it is being typed in. */
  const a = document.activeElement;
  if (!force && a && el.contains(a) && /^(INPUT|SELECT)$/.test(a.tagName) && a.type !== "file") return;
  const under = new Set([p.id]); let grew = true;
  while (grew) { grew = false; P.people.forEach((x) => { if (x.reports_to != null && under.has(x.reports_to) && !under.has(x.id)) { under.add(x.id); grew = true; } }); }
  const bosses = P.people.filter((x) => !under.has(x.id) && inTree(x) && norm(x.company) === norm(p.company)).sort(bySort);
  const seg = (k, opts) => `<div class="seg" data-pseg="${k}">${opts.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${p[k] === v}">${n}</button>`).join("")}</div>`;
  const txt = (k, n) => `<label class="pf"><span>${n}</span><input type="text" data-pf="${k}" value="${esc(p[k] || "")}"></label>`;
  el.innerHTML = `<h3>${esc(p.full_name || "Person")} <button data-pq="close">Close</button></h3>
    <div class="pf"><span>Photo</span><label class="pav-wrap" style="cursor:pointer;width:max-content">${avatar(p, "lg")}<input type="file" accept="image/*" data-ppph="${p.id}" hidden></label></div>
    ${txt("full_name", "Full name")}${txt("found_via", "Found via")}${txt("title", "Title")}${txt("company", "Company")}
    <div class="pf"><span>Role</span>${seg("role_type", [["hm", "HM"], ["poster", "Poster"], ["recruiter", "Recruiter"], ["signal", "Signal"]])}</div>
    <label class="pf"><span>Reports to</span><select data-pf="reports_to"><option value="">None</option>${bosses.map((b) => `<option value="${b.id}"${b.id === p.reports_to ? " selected" : ""}>${esc(b.full_name || "(no name)")}${b.title ? " · " + esc(b.title) : ""}</option>`).join("")}</select></label>
    <div class="pf"><span>Reporting line</span>${seg("reports_to_confidence", [["confirmed", "Confirmed"], ["inferred", "Inferred"]])}</div>
    ${txt("email", "Email")}
    <div class="pf"><span>Posts</span>${postsOf(p.id).map((q) => `<div class="ppost" data-q="${q.id}"><input type="text" data-qf="hiring_for" value="${esc(q.hiring_for || "")}" placeholder="Hiring for" aria-label="Hiring for"><button type="button" data-pq="delq" data-id="${q.id}">Delete</button><input type="date" data-qf="post_date" value="${esc(q.post_date || "")}" aria-label="Date"><input type="text" data-qf="link" value="${esc(q.link || "")}" placeholder="Link" aria-label="Link"></div>`).join("")}
     <button type="button" class="ppnew" data-pq="addpost">+ Add post</button></div>
    <button class="reset" data-pq="delp">Delete person</button>`;
  const fv = el.querySelector('[data-pf="found_via"]');
  panelCombo = fv ? sourceCombo(fv, foundList, true) : null;
  el.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => el.classList.add("open"));
  if (panel.focus) { const f = el.querySelector(`[data-pf="${panel.focus}"]`); panel.focus = null; if (f) setTimeout(() => f.focus(), 60); }
}
function bindPanel(el) {
  el.addEventListener("change", (ev) => {
    const t = ev.target, p = panel && P.people.find((x) => x.id === panel.id); if (!p) return;
    if (t.dataset.ppph) { photoChange(ev); return; }
    if (t.dataset.pf) { const k = t.dataset.pf; const v = k === "reports_to" ? (t.value ? +t.value : null) : t.value.trim(); if (v !== (p[k] ?? (k === "reports_to" ? null : ""))) set("people", p.id, { [k]: v }); return; }
    if (t.dataset.qf) { const id = +t.closest("[data-q]").dataset.q, q = P.posts.find((x) => x.id === id); const v = t.value.trim(); if (q && v !== String(q[t.dataset.qf] ?? "")) set("posts", id, { [t.dataset.qf]: v }); }
  });
  el.addEventListener("keydown", (ev) => { if (panelCombo && panelCombo.key(ev)) return; if (ev.key === "Enter" && ev.target.tagName === "INPUT" && ev.target.type !== "file") ev.target.blur(); });
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b || !panel) return;
    const id = panel.id;
    if (b.dataset.pq === "close") { closePanel(); return; }
    if (b.dataset.pq === "addpost") { addPost(id, {}); return; }
    if (b.dataset.pq === "delq") { del("posts", +b.dataset.id); return; }
    if (b.dataset.pq === "delp") { del("people", id); return; }
    const sg = b.closest("[data-pseg]"); if (sg) { set("people", id, { [sg.dataset.pseg]: b.dataset.v }); renderPanel(true); }
  });
}
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && panel && !main.querySelector("input.pin")) closePanel(); });

/* ---- clicks, edits and photos in its own area ---- */
main.addEventListener("click", (ev) => {
  const t = ev.target;
  if (t.closest("a[href]") || t.closest("label.pav-wrap") || t.closest("input") || t.closest(".pcr")) return;
  const b = t.closest("[data-pp]");
  if (b) {
    const a = b.dataset.pp, id = +b.dataset.id;
    if (a === "view") { view = b.dataset.v; remember(); if (view === "table") closePanel(); draw(); }
    else if (a === "layer") { layer = b.dataset.v; remember(); drawView(); }
    else if (a === "conn") pickConnection(b, id);
    else if (a === "ava") pickPhoto(b, id);
    else if (a === "filter") { filter = b.dataset.v; draw(); }
    else if (a === "cos") coOpen();
    else if (a === "cosclear") { pick = []; remember(); coLabel(); coList(); drawView(); }
    else if (a === "add") addPerson();
    else if (a === "addpost") { if (view === "table") setOpen(id); addPost(id, {}, view === "table"); }
    else if (a === "addem") emailEdit(id, null);
    else if (a === "delem") delEmail(id);
    else if (a === "delp") del("people", id);
    else if (a === "delq") del("posts", id);
    else if (a === "open") openPanel(id, b.dataset.focus);
    else if (a === "boss" || a === "peer") grow(id, a);
    else if (a === "order") { order = b.dataset.v; remember(); drawView(); }
    else if (a === "addcol") headEdit(b.closest("th"), null);
    else if (a === "colname") { const col = P.columns.find((c) => c.id === id); if (col) headEdit(b.closest("th"), col); }
    return;
  }
  /* In a closed row, a click on emails, posts or the row's end opens it;
     where there is nothing hidden it goes straight on to editing. */
  const tr = t.closest("tr[data-row]"), td = t.closest("td");
  if (tr && td && (td.dataset.stack || td.classList.contains("pact")) && !tr.classList.contains("open")) {
    setOpen(+tr.dataset.row);
    if (td.querySelector(".pn") || td.classList.contains("pact")) return;
    if (td.classList.contains("pem")) { const f = td.querySelector("[data-em]"); emailEdit(+tr.dataset.row, f ? +f.dataset.em : null); return; }
    const f = td.querySelector("[data-pe]"); if (f) editCell(f.dataset.pe, f);
    return;
  }
  const m = t.closest("[data-em]"); if (m && tr) { emailEdit(+tr.dataset.row, +m.dataset.em); return; }
  if (td && td.classList.contains("pem") && tr && !(P.emails || []).some((e) => e.person_id === +tr.dataset.row)) { emailEdit(+tr.dataset.row, null); return; }
  const c = t.closest("[data-pe]"); if (c) editCell(c.dataset.pe, c);
});
main.addEventListener("change", photoChange);

/* ---- start: the tab appears only if the server says this link is admin ---- */
fetch("/api/pipeline/access", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => { admin = !!(b && b.admin); syncTab(); if (admin) setOn(on); })
  .catch(() => {});
})();
