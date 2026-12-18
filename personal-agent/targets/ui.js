/**
 * Targets, front end. Admin only, and nothing of it lives in the page's
 * own script or state.
 *
 * It adds its tab just before Sweet Spot's, draws into a content area of
 * its own beside the page's #canvas, and talks to /api/targets/*; it reads
 * /api/pipeline only for the names of hiring managers. Whether it is open
 * is this device's own, in localStorage. The server answers
 * /api/targets/access only for admin links; anyone else never sees the tab.
 */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY_ON = "shsf-targets";
const VERDICT = { go: "冲", hold: "待定", pass: "不冲" };
const NEXT = { go: "hold", hold: "pass", pass: "", "": "go" };

let admin = false, on = false, roles = [], people = {};
/* The role whose Delete is waiting for its confirm, or null. */
let asking = null;
/* Verdict saves still on their way; a refresh waits for them. */
let saving = 0;
try { on = localStorage.getItem(KEY_ON) === "1"; } catch (e) {}
const remember = () => { try { localStorage.setItem(KEY_ON, on ? "1" : "0"); } catch (e) {} };
const shown = () => admin && on;

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas tg-canvas";
main.id = "tg-canvas";
main.setAttribute("aria-label", "Targets");
main.innerHTML = `<div class="tg"><div class="tg-top"><h1 class="tg-title">Targets</h1><span class="tg-q"><input type="text" class="tg-qi" placeholder="Search company, role, verdict" aria-label="Search Targets" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="tg-qx" aria-label="Clear search" hidden>×</button></span><span class="tg-fl" hidden></span><button class="tg-fbtn" data-tg-fall-open>Filter</button></div><p class="tg-sub">先瞄准，再出手</p><div class="tg-list" role="list"></div></div>`;
$("#canvas").after(main);
const listEl = $(".tg-list", main);

/* ---- search ----
   One rule for the page's box and the checklists': every word typed must
   start a word of the text, in any case. A word starts after anything that
   is not a letter or a digit, so "a" finds FP&A, and 冲 does not find 不冲. */
const matcher = (q) => {
  const res = q.trim().split(/\s+/).filter(Boolean).map((w) =>
    new RegExp((/^[\p{L}\p{N}]/u.test(w) ? "(?:^|[^\\p{L}\\p{N}])" : "") + w.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"), "iu"));
  return (text) => res.every((re) => re.test(text));
};
/* Calls back with the box's text as it changes, but not with the half-typed
   letters of a Chinese input method. Escape empties a box that has text. */
function onSearch(inp, fn) {
  inp.addEventListener("input", (e) => { if (!e.isComposing) fn(inp.value); });
  inp.addEventListener("compositionend", () => fn(inp.value));
  inp.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.isComposing || !inp.value) return;
    e.preventDefault(); e.stopPropagation(); inp.value = ""; fn("");
  });
}
/* What the page's box holds; not saved, so a reload starts with every role. */
let query = "";
const qBox = $(".tg-qi", main), qClear = $(".tg-qx", main);
onSearch(qBox, (v) => { query = v; draw(); });
qClear.addEventListener("click", () => { qBox.value = query = ""; draw(); qBox.focus(); });

/* ---- the tab ----
   It carries a data-id, as Train of Thought's does, so that Sweet Spot
   closes on a click of it; its own handler stops the click there, so the
   page never takes it for a canvas of its own. */
const nav = $("#tabs");
function syncTab() {
  let b = nav.querySelector("[data-targets]");
  if (!admin) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement("button");
    b.className = "tab"; b.setAttribute("role", "tab");
    b.dataset.targets = "1"; b.dataset.id = "__targets";
    b.textContent = "🎯 Targets";
    b.addEventListener("click", (e) => { e.stopPropagation(); setOn(true); });
    nav.appendChild(b);
  }
  /* Right before Sweet Spot, whichever module adds its tab first. */
  const after = nav.querySelector("[data-pipe]") || nav.querySelector("[data-thought]");
  if (after && b.nextElementSibling !== after) after.before(b);
  b.setAttribute("aria-selected", String(shown()));
  if (shown()) nav.querySelectorAll(".tab").forEach((t) => { if (t !== b) t.setAttribute("aria-selected", "false"); });
}
new MutationObserver(syncTab).observe(nav, { childList: true });
/* Any other tab closes this one before its own handler runs. */
nav.addEventListener("click", (e) => { const t = e.target.closest(".tab"); if (shown() && t && !t.dataset.targets) setOn(false); }, true);
/* If another area opens anyway (one restoring itself), it wins. */
new MutationObserver(() => { const c = document.body.classList; if (shown() && (c.contains("pipe-open") || c.contains("thought-open"))) setOn(false); })
  .observe(document.body, { attributes: true, attributeFilter: ["class"] });

function setOn(v) {
  on = !!v; remember();
  document.body.classList.toggle("targets-open", shown());
  syncTab();
  if (shown()) { draw(); load(); } else closePop();
}

/* ---- server ---- */
async function api(method, path, data) {
  const r = await fetch("/api/targets" + path, { method, cache: "no-store", headers: data ? { "content-type": "application/json" } : {}, body: data ? JSON.stringify(data) : undefined });
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b.error || "The server did not take that.");
  return b;
}
let loading = false;
async function load() {
  if (!admin || loading || saving) return;
  loading = true;
  try {
    const [t, p] = await Promise.all([
      api("GET", ""),
      /* Hiring managers' names, read from Sweet Spot. */
      fetch("/api/pipeline", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    ]);
    if (saving) return;
    const plain = (k, v) => (k === "_n" || k === "_q" ? undefined : v);
    const next = JSON.stringify(t.roles || [], plain), had = JSON.stringify(roles, plain);
    roles = t.roles || [];
    const names = {};
    if (p && Array.isArray(p.people)) p.people.forEach((x) => { if (!x.deleted_at) names[x.id] = x.full_name || ""; });
    const pchanged = JSON.stringify(names) !== JSON.stringify(people); people = names;
    if (shown() && (next !== had || pchanged || !listEl.childElementCount)) draw();
  } catch (e) {} finally { loading = false; }
}
setInterval(() => { if (shown() && !document.hidden) load(); }, 10000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && shown()) load(); });

/* ---- drawing ---- */
/* Dates are California dates, wherever this device is, "YYYY-MM-DD". */
const TZ = "America/Los_Angeles";
const LA = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const laDay = (t) => LA.format(new Date(t));
/* "Dec 13", with the year when it is not this one. */
function keyLabel(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { timeZone: "UTC", month: "short", day: "numeric", ...(String(y) === laDay(Date.now()).slice(0, 4) ? {} : { year: "numeric" }) });
}
/* "Dec 13 · 10:14 PM": the date with the time, in Los Angeles time. */
const LA_DATE = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "short", day: "numeric" });
const LA_TIME = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" });
const timeOf = (t) => `${LA_DATE.format(new Date(t))} · ${LA_TIME.format(new Date(t))}`;
const initials = (s) => (String(s || "").trim().split(/[\s&.,-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
const MAIL = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5" fill="none" stroke="currentColor"/><path d="M2 4.5l6 4.5 6-4.5" fill="none" stroke="currentColor"/></svg>`;

function logo(r) {
  const ini = `<span class="tg-ini">${esc(initials(r.company))}</span>`;
  if (!r.company_domain) return `<span class="tg-logo" aria-hidden="true">${ini}</span>`;
  return `<span class="tg-logo" aria-hidden="true"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(r.company_domain)}&amp;sz=64" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
}
/* "Gmail · LinkedIn": where the alert came from, and through which board. */
const srcOf = (r) => [r.source, r.platform].filter((x) => x && String(x).trim()).join(" · ");
/* "已投 · Dec 3", or "可能已投 · Dec 3" with 是 / 不是 to settle it. */
function appliedDay(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? keyLabel(s) : s || "";
}
function appliedTag(r) {
  const maybe = r.applied_match === "maybe";
  return `<span class="tg-at${maybe ? " maybe" : ""}"><span class="tg-atl">${maybe ? "可能已投" : "已投"} · ${esc(appliedDay(r.applied_at))}</span>${maybe
    ? `<span class="tg-am"><button data-tg-am="yes" data-id="${r.id}">是</button><button data-tg-am="no" data-id="${r.id}">不是</button></span>` : ""}</span>`;
}
/* The pieces of a line, shared by both layouts. */
function parts(r) {
  const when = r.received_at || r.created_at;
  const v = r.verdict || "";
  return {
    src: srcOf(r), time: r.received_at ? timeOf(when) : "",
    title: r.posting_url
      ? `<a class="tg-role" href="${esc(r.posting_url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`
      : `<span class="tg-role">${esc(r.title)}</span>`,
    /* Applied already: a grey tag in place of the pill. */
    verdict: r.applied_at ? appliedTag(r)
      : `<button class="tg-v${v ? " " + v : ""}" data-tg-v="${r.id}" aria-label="Verdict${v ? ": " + VERDICT[v] : ""}">${v ? VERDICT[v] : ""}</button>`,
    hm: r.hm_person_id && people[r.hm_person_id] != null
      ? `<button class="tg-hm" data-tg-hm="${r.hm_person_id}">${esc(people[r.hm_person_id])}</button>` : "",
    mail: r.email_link
      ? `<a class="tg-mail" href="${esc(r.email_link)}" target="_blank" rel="noopener" aria-label="Open the email">${MAIL}</a>`
      : `<span class="tg-mail"></span>`,
    /* The category Claude gave it, a small muted tag; none, nothing. */
    cat: r.category ? `<span class="tg-cat">${esc(r.category)}</span>` : "",
    del: `<button class="tg-del" data-tg-del="${r.id}">Delete</button>`,
    ask: asking === r.id
      ? `<span class="tg-ask"><button class="tg-yes" data-tg-yes="${r.id}">Delete</button><button class="tg-no" data-tg-no="${r.id}">Keep it</button></span>` : ""
  };
}

/* ---- columns, on a wide screen ----
   The user's own order and widths, on this device. Every line and the
   header share one grid template, so they always line up; Delete is a
   fixed last column of its own. */
const COLS = {
  company: { label: "Company", w: 190 }, role: { label: "Role", w: null },   /* null: takes the room left */
  src: { label: "Source", w: 140 }, time: { label: "Time", w: 40 },   /* the minimum: widened to fit its text, below */
  verdict: { label: "Verdict", w: 64 }, hm: { label: "HM", w: 120 }, mail: { label: "Mail", w: 44 }
};
const DEFAULT_ORDER = ["company", "role", "src", "time", "verdict", "mail", "hm"];
/* The saved layout's key. -cols2 came with HM moving to the end: a layout
   saved under the old key gives up its order once, and keeps its widths
   except Verdict's, which now fits its tags by itself. */
const MIN_W = 40, DEL_W = 52, GAP = 14, KEY_COLS = "shsf-targets-cols2", OLD_KEY_COLS = "shsf-targets-cols";
/* ---- filters ----
   Verdict (with 已投 / 可能已投), Category, Company and Source platform,
   each a checklist of the values present. OR inside one, AND across them;
   none checked is no filter. Saved with the column layout. */
const CATS = ["R&D / Product", "GTM", "Ops / Supply Chain", "Corporate", "Accounting", "Non-finance"];
const FILTERS = {
  verdict: { label: "Verdict", of: (r) => (r.applied_at ? (r.applied_match === "maybe" ? "可能已投" : "已投") : VERDICT[r.verdict || ""] || ""), order: ["冲", "待定", "不冲", "已投", "可能已投", ""] },
  category: { label: "Category", of: (r) => r.category || "", order: [...CATS, ""] },
  company: { label: "Company", of: (r) => String(r.company || "").trim() },
  platform: { label: "Source platform", of: (r) => String(r.platform || "").trim() }
};
/* Which header carries which filters. Category has no column of its own:
   its tag sits in Verdict's, so Verdict's checklist holds both. */
const HEAD_F = { verdict: ["verdict", "category"], company: ["company"], src: ["platform"] };
let cols = { order: [...DEFAULT_ORDER], w: {}, f: {} };
try {
  const keepW = (c, skip) => { if (c && c.w && typeof c.w === "object") for (const k of DEFAULT_ORDER) if (k !== skip && Number.isFinite(c.w[k])) cols.w[k] = Math.max(MIN_W, Math.round(c.w[k])); };
  const c = JSON.parse(localStorage.getItem(KEY_COLS) || "null");
  if (c) {
    if (Array.isArray(c.order) && c.order.length === DEFAULT_ORDER.length && DEFAULT_ORDER.every((k) => c.order.includes(k))) cols.order = c.order;
    keepW(c);
    if (c.f && typeof c.f === "object") for (const k in FILTERS) if (Array.isArray(c.f[k])) cols.f[k] = c.f[k].filter((x) => typeof x === "string");
  } else {
    const old = JSON.parse(localStorage.getItem(OLD_KEY_COLS) || "null");
    if (old) { keepW(old, "verdict"); localStorage.setItem(KEY_COLS, JSON.stringify(cols)); localStorage.removeItem(OLD_KEY_COLS); }
  }
} catch (e) {}
const saveCols = () => { try { localStorage.setItem(KEY_COLS, JSON.stringify(cols)); } catch (e) {} };
const phone = matchMedia("(max-width:760px)");
/* HM stays narrow while no role has one. */
const hasHm = () => roles.some((r) => r.hm_person_id && people[r.hm_person_id] != null);
/* Verdict and Time never cut what they show: each is at least as wide as
   its widest entry (a pill, or 已投 / 可能已投 with the date and 是 / 不是;
   "Dec 13 · 10:14 PM"), measured on each draw. A narrower width, set or
   dragged, is raised to fit. */
const FIT = ["verdict", "time"];
const need = { verdict: 0, time: 0 };
const MIN_COL = (k) => Math.max(MIN_W, need[k] || 0);
const widthOf = (k) => {
  const w = k in cols.w ? cols.w[k] : k === "hm" ? (hasHm() ? COLS.hm.w : MIN_W) : COLS[k].w;
  return FIT.includes(k) && w != null ? Math.max(w, need[k]) : w;
};
function measureVerdict() {
  if (phone.matches || !main.offsetParent) return;
  let changed = false;
  for (const k of FIT) {
    let n = 0;
    listEl.querySelectorAll(`.tg-row.wide [data-col=${k}] > *`).forEach((e) => { n = Math.max(n, Math.ceil(e.getBoundingClientRect().width)); });
    if (n !== need[k]) { need[k] = n; changed = true; }
  }
  if (changed) applyCols();
}
/* The tags' width is known for sure once the fonts are in. */
if (document.fonts) document.fonts.ready.then(() => { if (shown()) measureVerdict(); });
function applyCols() {
  const ws = cols.order.map(widthOf);
  listEl.style.setProperty("--tg-cols", ws.map((w) => (w == null ? `minmax(${MIN_W}px,1fr)` : w + "px")).join(" ") + ` ${DEL_W}px`);
  /* Wider than the page: the page scrolls sideways rather than squeeze. */
  listEl.style.minWidth = phone.matches ? "" : ws.reduce((a, w) => a + (w == null ? MIN_W : w), 0) + DEL_W + GAP * cols.order.length + "px";
}
/* A column filters only if some role falls outside what is ticked: every
   value ticked (全选) is no filter, the same as none. */
const active = (k) => { const sel = cols.f[k] || []; return sel.length > 0 && roles.some((r) => !sel.includes(FILTERS[k].of(r))); };
const anyActive = () => Object.keys(FILTERS).some(active);
const passes = (r) => Object.keys(FILTERS).every((k) => !active(k) || cols.f[k].includes(FILTERS[k].of(r)));
/* The page's search reads what a line shows under Company, Role and
   Verdict: the verdict (or 已投 / 可能已投) and the category tag beside it. */
const searched = (r) => [r.company, r.title, FILTERS.verdict.of(r), r.category].filter(Boolean).join("\n");
const FUNNEL = `<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M1.5 2h9L7 6.3V10L5 9V6.3z" fill="var(--tg-fill,none)" stroke="currentColor" stroke-linejoin="round"/></svg>`;
const fIcon = (k) => (HEAD_F[k] ? `<button class="tg-fi${HEAD_F[k].some(active) ? " on" : ""}" data-tg-f="${k}" aria-label="Filter ${COLS[k].label}">${FUNNEL}</button>` : "");
function head() {
  return `<div class="tg-head" role="row">${cols.order.map((k) =>
    `<span class="tg-h${dragKey === k ? " dragging" : ""}" data-col="${k}"><span class="tg-hl" data-tg-drag="${k}">${COLS[k].label}</span>${fIcon(k)}<i class="tg-grip" data-tg-grip="${k}" aria-hidden="true"></i></span>`).join("")}<span class="tg-h"></span></div>`;
}
function wideLine(r) {
  const x = parts(r);
  const cell = {
    company: `<span class="tg-c tg-cc" data-col="company">${logo(r)}<span class="tg-co">${esc(r.company)}</span></span>`,
    role: `<span class="tg-c tg-rc" data-col="role">${x.title}</span>`,
    src: `<span class="tg-c tg-src" data-col="src">${esc(x.src)}</span>`,
    time: `<span class="tg-c tg-time" data-col="time"><span class="tg-tt">${esc(x.time)}</span></span>`,
    verdict: `<span class="tg-c tg-vc" data-col="verdict"><span class="tg-vw">${x.verdict}${x.cat}</span></span>`,
    hm: `<span class="tg-c tg-hmc" data-col="hm">${x.hm}</span>`,
    mail: `<span class="tg-c tg-mc" data-col="mail">${x.mail}</span>`
  };
  return `<div class="tg-row wide${x.ask ? " asking" : ""}${r.applied_at ? " applied" : ""}" role="listitem" data-tg="${r.id}">${cols.order.map((k) => cell[k]).join("")}${x.del}${x.ask}</div>`;
}
/* On a phone: the line as it was, time and source under the title. */
function line(r) {
  const { src, time, title, verdict, hm, mail, del, ask, cat } = parts(r);
  return `<div class="tg-row${ask ? " asking" : ""}${r.applied_at ? " applied" : ""}" role="listitem" data-tg="${r.id}">${logo(r)}
   <span class="tg-what"><span class="tg-co">${esc(r.company)}</span>${title}${src ? `<span class="tg-src">${esc(src)}</span>` : ""}</span>
   <span class="tg-time">${esc(time)}${src ? `<span class="tg-src2">${time ? " · " : ""}${esc(src)}</span>` : ""}${cat ? `<span class="tg-src2"> · ${esc(r.category)}</span>` : ""}</span>
   ${verdict}<span class="tg-hmc">${hm}</span>${mail}${del}${ask}</div>`;
}
/* One flat list, newest alert email first (received_at, or created_at
   when there is none); applied lines stay in their place, greyed. */
const at = (r) => r.received_at || r.created_at;
const ordered = () => [...roles].sort((a, b) => at(b) - at(a) || b.id - a.id);
function draw() {
  const wide = !phone.matches;
  let out = wide ? head() : "";
  const hit = matcher(query), list = ordered().filter((r) => passes(r) && hit(searched(r)));
  for (const r of list) out += wide ? wideLine(r) : line(r);
  const fl = $(".tg-fl", main);
  const filtered = anyActive(), searching = !!query.trim();
  qClear.hidden = !query;
  fl.hidden = !filtered && !searching;
  fl.innerHTML = fl.hidden ? "" : `Showing ${list.length} of ${roles.length}` + (filtered ? ` · <button class="tg-fclr" data-tg-fall>Clear filters</button>` : "");
  $(".tg-fbtn", main).classList.toggle("on", filtered);
  applyCols();
  listEl.innerHTML = out;
  measureVerdict();
  /* A logo that does not load is the initials. */
  listEl.querySelectorAll(".tg-logo img").forEach((img) => {
    const fall = () => { const s = img.parentNode; if (s) s.innerHTML = `<span class="tg-ini">${esc(initials(roles.find((x) => x.id === +s.closest(".tg-row").dataset.tg)?.company))}</span>`; };
    img.addEventListener("error", fall, { once: true });
    if (img.complete && !img.naturalWidth) fall();
  });
}

/* ---- moving and sizing columns, from the header ----
   A label dragged past the middle of its neighbour swaps with it, and
   every line follows at once. An edge dragged sets that column's width;
   a double click on it gives the column its own width back. */
let dragKey = null;
phone.addEventListener("change", () => { if (shown()) draw(); });
main.addEventListener("pointerdown", (ev) => {
  const grip = ev.target.closest("[data-tg-grip]");
  const lab = !grip && ev.target.closest("[data-tg-drag]");
  if ((!grip && !lab) || ev.button !== 0) return;
  ev.preventDefault();
  const x0 = ev.clientX;
  let move, moved = false;
  if (grip) {
    const k = grip.dataset.tgGrip, w0 = grip.parentNode.getBoundingClientRect().width;
    document.body.classList.add("tg-sizing");
    move = (e) => { cols.w[k] = Math.max(FIT.includes(k) ? MIN_COL(k) : MIN_W, Math.round(w0 + e.clientX - x0)); applyCols(); };
  } else {
    const k = lab.dataset.tgDrag;
    move = (e) => {
      if (!moved && Math.abs(e.clientX - x0) < 4) return;
      if (!moved) { moved = true; dragKey = k; document.body.classList.add("tg-moving"); draw(); }
      const i = cols.order.indexOf(k);
      const cell = (j) => listEl.querySelector(`.tg-head .tg-h[data-col="${cols.order[j]}"]`);
      const mid = (el) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2; };
      let j = i;
      if (i + 1 < cols.order.length && e.clientX > mid(cell(i + 1))) j = i + 1;
      else if (i > 0 && e.clientX < mid(cell(i - 1))) j = i - 1;
      if (j !== i) { cols.order.splice(i, 1); cols.order.splice(j, 0, k); draw(); }
    };
  }
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", up);
    document.body.classList.remove("tg-sizing", "tg-moving");
    if (dragKey) { dragKey = null; draw(); }
    saveCols();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
});
main.addEventListener("dblclick", (ev) => {
  const g = ev.target.closest("[data-tg-grip]"); if (!g) return;
  delete cols.w[g.dataset.tgGrip]; saveCols(); applyCols();
});

/* ---- the filter checklist: under its icon, or a bottom sheet on a phone ---- */
const pop = document.createElement("div");
pop.className = "tg-pop"; pop.hidden = true; pop.setAttribute("role", "dialog");
document.body.appendChild(pop);
let popFor = null;
function closePop() { pop.hidden = true; popFor = null; }
function section(k) {
  const F = FILTERS[k], sel = cols.f[k] || [], n = {};
  roles.forEach((r) => { const v = F.of(r); n[v] = (n[v] || 0) + 1; });
  sel.forEach((v) => { if (!(v in n)) n[v] = 0; });
  let vals = Object.keys(n);
  vals = F.order ? F.order.filter((v) => v in n).concat(vals.filter((v) => !F.order.includes(v)))
    : vals.sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  return `<div class="tg-fs"><div class="tg-fh">${F.label}</div><label class="tg-fo tg-fa"><input type="checkbox" data-tg-fa="${k}"><span class="tg-fv">全选</span></label>${vals.map((v) =>
    `<label class="tg-fo"><input type="checkbox" data-tg-fk="${k}" value="${esc(v)}"${sel.includes(v) ? " checked" : ""}><span class="tg-fv${v ? "" : " none"}">${v ? esc(v) : "none"}</span><span class="tg-fn">${n[v]}</span></label>`).join("")}</div>`;
}
function openPop(key, anchor) {
  popFor = key;
  const sheet = phone.matches;
  const keys = key === "all" ? ["verdict", "category", "company", "platform"] : HEAD_F[key];
  pop.className = "tg-pop" + (sheet ? " sheet" : "");
  pop.innerHTML = (sheet ? `<div class="tg-ph"><span>Filter</span><button data-tg-pclose>Done</button></div>` : "") + `<div class="tg-pb">${keys.map(section).join("")}<p class="tg-pe" hidden>No match</p></div>`;
  pop.hidden = false;
  pop.style.width = "";
  if (pop.querySelectorAll("[data-tg-fk]").length > SEARCH_OVER) addPopSearch(sheet);
  syncAll();
  pop.style.left = pop.style.top = "";
  if (!sheet && anchor) {
    const a = anchor.getBoundingClientRect(), w = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(a.left - 8, innerWidth - w - 8)) + "px";
    pop.style.top = a.bottom + 6 + "px";
  }
}
/* A checklist with more options than this gets a search box on top, kept
   in place above the scrolling list. It only hides options: what is ticked
   stays ticked. The size is held while typing, so nothing jumps. */
const SEARCH_OVER = 8;
function addPopSearch(sheet) {
  const pb = $(".tg-pb", pop);
  pb.insertAdjacentHTML("beforebegin", `<div class="tg-pq"><input type="text" class="tg-pqi" placeholder="Search" aria-label="Search options" autocomplete="off" autocapitalize="off" spellcheck="false"></div>`);
  if (sheet) pb.style.height = pb.offsetHeight + "px"; else pop.style.width = pop.offsetWidth + "px";
  onSearch($(".tg-pqi", pop), (q) => {
    const hit = matcher(q);
    let any = false;
    pop.querySelectorAll(".tg-fs").forEach((s) => {
      let n = 0;
      s.querySelectorAll("[data-tg-fk]").forEach((i) => { const l = i.closest("label"); l.hidden = !hit($(".tg-fv", l).textContent); if (!l.hidden) n++; });
      s.hidden = !n; any = any || n > 0;
    });
    $(".tg-pe", pop).hidden = any;
    pb.scrollTop = 0;
    syncAll();
  });
}
/* 全选 acts on the values its checklist shows right now (all of them,
   or what a search leaves): any unticked, it ticks them all; all
   ticked, it unticks them all. Its box mirrors them: ticked, empty, or
   a dash when only some are. */
const shownBoxes = (k) => [...pop.querySelectorAll(`input[data-tg-fk="${k}"]`)].filter((i) => !i.closest("label").hidden && i.closest("label").offsetParent !== null);
function syncAll() {
  pop.querySelectorAll("[data-tg-fa]").forEach((a) => {
    const bs = shownBoxes(a.dataset.tgFa), on = bs.filter((b) => b.checked).length;
    a.checked = bs.length > 0 && on === bs.length;
    a.indeterminate = on > 0 && on < bs.length;
  });
}
pop.addEventListener("change", (ev) => {
  const a = ev.target.closest("[data-tg-fa]"), c = ev.target.closest("[data-tg-fk]");
  if (!a && !c) return;
  const k = a ? a.dataset.tgFa : c.dataset.tgFk, sel = new Set(cols.f[k] || []);
  if (a) {
    const bs = shownBoxes(k), tick = bs.some((b) => !b.checked);
    bs.forEach((b) => { b.checked = tick; tick ? sel.add(b.value) : sel.delete(b.value); });
  } else c.checked ? sel.add(c.value) : sel.delete(c.value);
  if (sel.size) cols.f[k] = [...sel]; else delete cols.f[k];
  syncAll(); saveCols(); draw();
});
pop.addEventListener("click", (ev) => { if (ev.target.closest("[data-tg-pclose]")) closePop(); });
document.addEventListener("pointerdown", (ev) => {
  if (!pop.hidden && !pop.contains(ev.target) && !ev.target.closest("[data-tg-f],[data-tg-fall-open]")) closePop();
});
addEventListener("resize", () => { if (!pop.hidden && !phone.matches) closePop(); });
main.addEventListener("scroll", () => { if (!pop.hidden && !phone.matches) closePop(); }, { passive: true });

/* ---- clicks ---- */
main.addEventListener("click", async (ev) => {
  const fi = ev.target.closest("[data-tg-f],[data-tg-fall-open]");
  if (fi) {
    const k = fi.dataset.tgF || "all";
    if (popFor === k) closePop(); else openPop(k, fi);
    return;
  }
  if (ev.target.closest("[data-tg-fall]")) { cols.f = {}; saveCols(); closePop(); draw(); return; }
  const v = ev.target.closest("[data-tg-v]");
  if (v) {
    const r = roles.find((x) => x.id === +v.dataset.tgV); if (!r) return;
    /* Shown at once. Clicks can outrun the server: only the answer to
       the latest one counts, and the line is redrawn only if it differs. */
    const was = r.verdict || "", want = NEXT[was], n = (r._n = (r._n || 0) + 1);
    r.verdict = want; draw();
    let back = null;
    saving++;
    /* One role's saves go one after another, so the server keeps the
       last click, not whichever request happened to land last. */
    const save = (r._q || Promise.resolve()).then(() => api("PATCH", `/roles/${r.id}`, { verdict: want, by: "manual" }));
    r._q = save.catch(() => {});
    try { back = (await save).row; } catch (e) {} finally { saving--; }
    if (r._n !== n) return;
    const got = back ? back.verdict || "" : was;
    if (back) Object.assign(r, back, { _n: n });
    if (got !== want) { r.verdict = got; draw(); }
    return;
  }
  const h = ev.target.closest("[data-tg-hm]");
  if (h) { openPerson(+h.dataset.tgHm); return; }
  /* 是: the match is right. 不是: not applied after all. Both by hand, so
     an import never changes them back. */
  const am = ev.target.closest("[data-tg-am]");
  if (am) {
    const r = roles.find((x) => x.id === +am.dataset.id); if (!r) return;
    const was = { applied_at: r.applied_at, applied_match: r.applied_match };
    const want = am.dataset.tgAm === "yes" ? { applied_at: r.applied_at, applied_match: "exact" } : { applied_at: null, applied_match: null };
    Object.assign(r, want); draw();
    saving++;
    try { const b = await api("PATCH", `/roles/${r.id}`, { ...want, by: "manual" }); if (b.row) Object.assign(r, b.row); }
    catch (e) { Object.assign(r, was); }
    finally { saving--; }
    draw();
    return;
  }
  /* Delete asks once, in the line itself; Keep it puts the line back. */
  const d = ev.target.closest("[data-tg-del]");
  if (d) { asking = +d.dataset.tgDel; draw(); return; }
  if (ev.target.closest("[data-tg-no]")) { asking = null; draw(); return; }
  const y = ev.target.closest("[data-tg-yes]");
  if (y) {
    const id = +y.dataset.tgYes;
    try { await api("DELETE", `/roles/${id}`); roles = roles.filter((x) => x.id !== id); } catch (e) {}
    asking = null; draw();
  }
});
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !pop.hidden) { closePop(); return; } if (ev.key === "Escape" && asking !== null && shown()) { asking = null; draw(); } });

/* Sweet Spot, in Org chart, with that person open: through its own tab
   and buttons, as a click would. */
function openPerson(id) {
  const tab = nav.querySelector("[data-pipe]"); if (!tab) return;
  tab.click();
  let tries = 0, org = false;
  const step = () => {
    const pc = $("#pipe-canvas");
    const seg = pc && pc.querySelector('[data-pp="view"][data-v="org"]');
    if (seg && !org) { seg.click(); org = true; }
    const card = pc && pc.querySelector(`.oc[data-pp="open"][data-id="${id}"]`);
    if (card) { card.scrollIntoView({ block: "center", inline: "center" }); card.click(); return; }
    if (++tries < 40) setTimeout(step, 100);
  };
  setTimeout(step, 50);
}

/* ---- start: the tab appears only if the server says this link may use it ---- */
fetch("/api/targets/access", { cache: "no-store" })
  .then((r) => (r.ok ? r.json() : null))
  .then((b) => {
    admin = !!(b && b.admin); syncTab();
    if (admin && on) { on = false; nav.querySelector("[data-targets]").click(); }
  })
  .catch(() => {});
})();
