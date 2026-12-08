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
 */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const THIS_YEAR = new Date().getFullYear();
const KEYS = { on: "shsf-pipe", view: "shsf-pipe-view", hide: "shsf-pipe-hide", colw: "shsf-pipe-colw" };

let admin = false, on = false, view = "table", filter = "all", hide = [];
let P = { people: [], posts: [], columns: [], values: [] }, panel = null;
/* Column widths set by dragging a header edge, per device: {key: px}. */
let colw = {};
try { const w = JSON.parse(localStorage.getItem(KEYS.colw) || "{}"); if (w && typeof w === "object" && !Array.isArray(w)) colw = w; } catch (e) {}
const saveW = () => { try { localStorage.setItem(KEYS.colw, JSON.stringify(colw)); } catch (e) {} };
try {
  on = localStorage.getItem(KEYS.on) === "1";
  view = localStorage.getItem(KEYS.view) === "org" ? "org" : "table";
  const h = JSON.parse(localStorage.getItem(KEYS.hide) || "[]");
  if (Array.isArray(h)) hide = h;
} catch (e) {}
const remember = () => { try { localStorage.setItem(KEYS.on, on ? "1" : "0"); localStorage.setItem(KEYS.view, view); localStorage.setItem(KEYS.hide, JSON.stringify(hide)); } catch (e) {} };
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
  if (shown()) { draw(); load(true); } else closePanel();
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
    const b = await api("POST", "/people", { by: "manual", role_type: filter === "recruiter" ? "recruiter" : "hm" });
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
const postsOf = (id) => P.posts.filter((q) => q.person_id === id).sort((a, b) => String(b.post_date || "").localeCompare(String(a.post_date || "")) || a.id - b.id);
const initials = (n) => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return w.length ? (w[0][0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase() : ""; };
const photoSrc = (k) => !k ? "" : /^(https:\/\/|data:image\/)/.test(k) ? k : "/api/photo/" + encodeURIComponent(k);
const avatar = (p, cls) => { const s = photoSrc(p.photo); return `<span class="pav ${cls || ""}">${s ? `<img src="${esc(s)}" alt="" loading="lazy">` : esc(initials(p.full_name))}</span>`; };
const fmtDate = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return ""; const [y, m, dd] = d.split("-").map(Number); return `${MONTHS[m - 1]} ${dd}${y !== THIS_YEAR ? ", " + y : ""}`; };
const safeUrl = (u) => { u = String(u || "").trim(); if (!u) return ""; if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u; return /^https?:\/\//i.test(u) ? u : ""; };
const ROLE = { hm: "HM", poster: "Poster", recruiter: "Recruiter" };
const titleOf = (p) => (p.role_type === "recruiter" ? "Recruiter · " : "") + (p.title || "");
const bySort = (a, b) => norm(a.company).localeCompare(norm(b.company)) || norm(a.full_name).localeCompare(norm(b.full_name)) || a.id - b.id;

function draw() {
  if (!shown()) return;
  const seg = `<div class="seg" role="group" aria-label="View"><button data-pp="view" data-v="table" aria-pressed="${view === "table"}">Table</button><button data-pp="view" data-v="org" aria-pressed="${view === "org"}">Org chart</button></div>`;
  body.innerHTML = `<div class="pp"><div class="pphead"><h1>Sweet Spot</h1><div class="ppctl">${seg}<button class="ppadd" data-pp="add">+ Add person</button></div></div>${view === "org" ? org() : table()}</div>`;
  if (view === "org") requestAnimationFrame(edges); else applyWidths();
}

/* ---- table: one row per post, the person's cells spanning them ---- */
const valOf = (cid, pid) => { const v = (P.values || []).find((x) => x.column_id === cid && x.person_id === pid); return v ? v.value : ""; };
function table() {
  const pills = [["all", "All"], ["hm", "HM"], ["recruiter", "Recruiter"]].map(([v, n]) => `<button data-pp="filter" data-v="${v}" aria-pressed="${filter === v}">${n}</button>`).join("");
  const cols = P.columns || [];
  const ppl = P.people.filter((p) => filter === "all" || p.role_type === filter).sort(bySort);
  const rows = ppl.map((p) => {
    const ps = postsOf(p.id), n = Math.max(1, ps.length), rs = n > 1 ? ` rowspan="${n}"` : "";
    const who = `<td class="pcn"${rs}><div class="pnm"><label class="pav-wrap" title="Photo">${avatar(p)}<input type="file" accept="image/*" data-ppph="${p.id}" hidden></label><span class="pe${p.name_incomplete ? " inc" : ""}" data-pe="people:${p.id}:full_name">${p.full_name ? esc(p.full_name) : '<span class="mut">Name</span>'}</span></div><div class="pact"><button data-pp="addpost" data-id="${p.id}">+ Post</button><button data-pp="delp" data-id="${p.id}">Delete</button></div></td>
      <td${rs} data-pe="people:${p.id}:title">${esc(titleOf(p))}</td><td${rs} data-pe="people:${p.id}:company">${esc(p.company)}</td>`;
    /* Columns added by hand hold one value per person, so they span like the name. */
    const mine = cols.map((c) => `<td${rs} data-pe="cv:${p.id}:${c.id}">${esc(valOf(c.id, p.id))}</td>`).join("");
    const post = (q) => q
      ? `<td data-pe="posts:${q.id}:hiring_for">${esc(q.hiring_for)}</td><td data-pe="posts:${q.id}:post_date">${esc(fmtDate(q.post_date))}</td><td class="plink" data-pe="posts:${q.id}:link">${safeUrl(q.link) ? `<a href="${esc(safeUrl(q.link))}" target="_blank" rel="noopener">Job post</a>` : '<span class="mut">+ Add link</span>'}</td>`
      : `<td data-pe="newpost:${p.id}:hiring_for"></td><td data-pe="newpost:${p.id}:post_date"></td><td class="plink" data-pe="newpost:${p.id}:link"><span class="mut">+ Add link</span></td>`;
    const x = (q) => `<td class="px">${q ? `<button data-pp="delq" data-id="${q.id}" aria-label="Delete post" title="Delete post">×</button>` : ""}</td>`;
    if (!ps.length) return `<tr class="pg">${who}${post(null)}${mine}${x(null)}</tr>`;
    return ps.map((q, i) => i === 0 ? `<tr class="pg">${who}${post(q)}${mine}${x(q)}</tr>` : `<tr>${post(q)}${x(q)}</tr>`).join("");
  }).join("");
  const grip = (k) => `<span class="pcr" data-ck="${k}" aria-hidden="true"></span>`;
  const th = (k, label) => `<th data-ck="${k}">${label}${grip(k)}</th>`;
  const keys = ["name", "title", "company", "hiring", "date", "link", ...cols.map((c) => "c" + c.id), "act"];
  const head = th("name", "Full name") + th("title", "Title") + th("company", "Company") + th("hiring", "Hiring for") + th("date", "Date") + th("link", "Link")
    + cols.map((c) => `<th data-ck="c${c.id}"><span class="pch" data-pp="colname" data-id="${c.id}">${esc(c.name)}</span>${grip("c" + c.id)}</th>`).join("")
    + `<th class="pxh" data-ck="act"><button class="padc" data-pp="addcol">+ Column</button></th>`;
  return `<div class="pills" role="group" aria-label="Filter">${pills}</div><div class="ptw"><table class="pt"><colgroup>${keys.map((k) => `<col data-ck="${k}">`).join("")}</colgroup><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/* ---- column widths: drag a header edge, double-click it to reset ----
   Desktop only; on a phone the table keeps its own layout. "Hiring for"
   takes whatever room is left until it is given a width of its own. */
const narrow = window.matchMedia("(max-width:760px)");
const MIN_W = 80;
const DEFAULT_W = { name: 230, title: 230, company: 150, hiring: 0, date: 100, link: 110, act: 96 };
const widthOf = (k) => colw[k] || (k in DEFAULT_W ? DEFAULT_W[k] : 160);
function applyWidths() {
  const t = main.querySelector(".pt"); if (!t) return;
  const cols = [...t.querySelectorAll("col[data-ck]")];
  if (narrow.matches) { cols.forEach((c) => (c.style.width = "")); t.style.width = t.style.minWidth = ""; return; }
  let sum = 0, flexible = false;
  cols.forEach((c) => { const w = widthOf(c.dataset.ck); c.style.width = w ? w + "px" : ""; if (w) sum += w; else flexible = true; });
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
  el.replaceChildren(inp); inp.focus();
  if (inp.type === "text") inp.setSelectionRange(inp.value.length, inp.value.length);
  let done = false;
  const finish = (keep) => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (!keep || v === cur) { draw(); return; }
    if (t === "newpost") { if (v) addPost(id, { [f]: v }); else draw(); return; }
    if (t === "cv") { setVal(+f, id, v); return; }
    set(t, id, { [f]: v });
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } });
  inp.addEventListener("blur", () => finish(true));
}

/* ---- org chart: one tree per chosen company, recruiters in a lane ---- */
function companies() {
  const m = new Map();
  P.people.filter((p) => p.role_type !== "recruiter").forEach((p) => { const k = norm(p.company); if (!m.has(k)) m.set(k, p.company.trim()); });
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
  const cos = companies(), hidden = new Set(hide);
  const chips = cos.map(([k, n]) => `<button data-pp="co" data-co="${esc(k)}" aria-pressed="${!hidden.has(k)}">${esc(n || "No company")}</button>`).join("");
  const card = (p, par) => `<button class="oc" data-pp="open" data-id="${p.id}" data-node="${p.id}"${par != null ? ` data-par="${par}" data-conf="${esc(p.reports_to_confidence)}"` : ""}>${avatar(p, "md")}<span class="ocn${p.name_incomplete ? " inc" : ""}">${esc(p.full_name) || "&nbsp;"}</span>${p.title ? `<span class="oct">${esc(p.title)}</span>` : ""}<span class="obadge ${p.role_type}">${ROLE[p.role_type] || ""}</span></button>`;
  const seat = (q, p) => `<button class="opost" data-pp="open" data-id="${p.id}" data-seat="${p.id}"><b>${esc(q.hiring_for) || "&nbsp;"}</b><span>Open${q.post_date ? " · " + esc(fmtDate(q.post_date)) : ""}</span></button>`;
  const trees = cos.filter(([k]) => !hidden.has(k)).map(([k, n]) => {
    const members = P.people.filter((p) => p.role_type !== "recruiter" && norm(p.company) === k);
    const par = parents(members);
    const kids = (id) => members.filter((p) => par.get(p.id) === id).sort(bySort);
    const node = (p) => {
      const ch = kids(p.id), ps = postsOf(p.id), top = !par.has(p.id);
      return `<div class="on">${top && p.reports_to == null ? `<button class="oph" data-pp="open" data-id="${p.id}" data-focus="reports_to" data-ph-for="${p.id}">Reports to</button>` : ""}${card(p, par.get(p.id))}${ch.length || ps.length ? `<div class="okids">${ch.map(node).join("")}${ps.map((q) => seat(q, p)).join("")}</div>` : ""}</div>`;
    };
    const roots = members.filter((p) => !par.has(p.id)).sort(bySort);
    return `<section class="otree"><h3>${esc(n || "No company")}</h3><div class="oin">${roots.map(node).join("")}</div></section>`;
  }).join("");
  const shownCos = new Set(cos.map((c) => c[0]).filter((k) => !hidden.has(k)));
  const recs = P.people.filter((p) => p.role_type === "recruiter" && (shownCos.has(norm(p.company)) || !cos.some((c) => c[0] === norm(p.company)))).sort(bySort);
  const lane = recs.length ? `<section class="olane"><h3>Recruiters</h3><div class="orow2">${recs.map((p) => card(p)).join("")}</div></section>` : "";
  return `${chips ? `<div class="pills" role="group" aria-label="Companies">${chips}</div>` : ""}<div class="otrees">${trees}</div>${lane}`;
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
    box.querySelectorAll("[data-seat]").forEach((s) => { const p = box.querySelector(`[data-node="${s.dataset.seat}"]`); if (p) line(at(p), at(s), "seat"); });
    box.insertAdjacentHTML("afterbegin", `<svg class="oedges" width="${box.scrollWidth}" height="${box.scrollHeight}" aria-hidden="true">${paths.join("")}</svg>`);
  });
}
window.addEventListener("resize", () => { if (!shown()) return; syncTab(); if (view === "org") edges(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (shown() && view === "org") edges(); });

/* ---- the edit panel, for a node in the chart ---- */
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
  const bosses = P.people.filter((x) => !under.has(x.id) && x.role_type !== "recruiter" && norm(x.company) === norm(p.company)).sort(bySort);
  const seg = (k, opts) => `<div class="seg" data-pseg="${k}">${opts.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${p[k] === v}">${n}</button>`).join("")}</div>`;
  const txt = (k, n) => `<label class="pf"><span>${n}</span><input type="text" data-pf="${k}" value="${esc(p[k] || "")}"></label>`;
  el.innerHTML = `<h3>${esc(p.full_name || "Person")} <button data-pq="close">Close</button></h3>
    <div class="pf"><span>Photo</span><label class="pav-wrap" style="cursor:pointer;width:max-content">${avatar(p, "lg")}<input type="file" accept="image/*" data-ppph="${p.id}" hidden></label></div>
    ${txt("full_name", "Full name")}${txt("title", "Title")}${txt("company", "Company")}
    <div class="pf"><span>Role</span>${seg("role_type", [["hm", "HM"], ["poster", "Poster"], ["recruiter", "Recruiter"]])}</div>
    <label class="pf"><span>Reports to</span><select data-pf="reports_to"><option value="">None</option>${bosses.map((b) => `<option value="${b.id}"${b.id === p.reports_to ? " selected" : ""}>${esc(b.full_name || "(no name)")}${b.title ? " · " + esc(b.title) : ""}</option>`).join("")}</select></label>
    <div class="pf"><span>Reporting line</span>${seg("reports_to_confidence", [["confirmed", "Confirmed"], ["inferred", "Inferred"]])}</div>
    ${txt("email", "Email")}
    <div class="pf"><span>Posts</span>${postsOf(p.id).map((q) => `<div class="ppost" data-q="${q.id}"><input type="text" data-qf="hiring_for" value="${esc(q.hiring_for || "")}" placeholder="Hiring for" aria-label="Hiring for"><button type="button" data-pq="delq" data-id="${q.id}">Delete</button><input type="date" data-qf="post_date" value="${esc(q.post_date || "")}" aria-label="Date"><input type="text" data-qf="link" value="${esc(q.link || "")}" placeholder="Link" aria-label="Link"></div>`).join("")}
     <button type="button" class="ppnew" data-pq="addpost">+ Add post</button></div>
    <button class="reset" data-pq="delp">Delete person</button>`;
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
  el.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && ev.target.tagName === "INPUT" && ev.target.type !== "file") ev.target.blur(); });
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
    else if (a === "filter") { filter = b.dataset.v; draw(); }
    else if (a === "co") { const k = b.dataset.co, h = new Set(hide); h.has(k) ? h.delete(k) : h.add(k); hide = [...h]; remember(); draw(); }
    else if (a === "add") addPerson();
    else if (a === "addpost") addPost(id, {}, view === "table");
    else if (a === "delp") del("people", id);
    else if (a === "delq") del("posts", id);
    else if (a === "open") openPanel(id, b.dataset.focus);
    else if (a === "addcol") headEdit(b.closest("th"), null);
    else if (a === "colname") { const col = P.columns.find((c) => c.id === id); if (col) headEdit(b.closest("th"), col); }
    return;
  }
  const c = t.closest("[data-pe]"); if (c) editCell(c.dataset.pe, c);
});
main.addEventListener("change", photoChange);

/* ---- start: the tab appears only if the server says this link is admin ---- */
fetch("/api/pipeline/access", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => { admin = !!(b && b.admin); syncTab(); if (admin) setOn(on); })
  .catch(() => {});
})();
