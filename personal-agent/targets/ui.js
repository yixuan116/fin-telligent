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
try { on = localStorage.getItem(KEY_ON) === "1"; } catch (e) {}
const remember = () => { try { localStorage.setItem(KEY_ON, on ? "1" : "0"); } catch (e) {} };
const shown = () => admin && on;

/* ---- its own content area, in the page's canvas slot ---- */
const main = document.createElement("main");
main.className = "canvas tg-canvas";
main.id = "tg-canvas";
main.setAttribute("aria-label", "Targets");
main.innerHTML = `<div class="tg"><h1 class="tg-title">Targets</h1><p class="tg-sub">先瞄准，再出手</p><div class="tg-list" role="list"></div></div>`;
$("#canvas").after(main);
const listEl = $(".tg-list", main);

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
  if (shown()) { draw(); load(); }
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
  if (!admin || loading) return;
  loading = true;
  try {
    const [t, p] = await Promise.all([
      api("GET", ""),
      /* Hiring managers' names, read from Sweet Spot. */
      fetch("/api/pipeline", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    ]);
    const next = JSON.stringify(t.roles || []), had = JSON.stringify(roles);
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
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function dayLabel(t) {
  const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(t) === dayKey(now)) return "Today";
  if (dayKey(t) === dayKey(y)) return "Yesterday";
  const d = new Date(t);
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }) });
}
const timeOf = (t) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const initials = (s) => (String(s || "").trim().split(/[\s&.,-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("") || "?").toUpperCase();
const MAIL = `<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.5" y="3.5" width="13" height="9" rx="1.5" fill="none" stroke="currentColor"/><path d="M2 4.5l6 4.5 6-4.5" fill="none" stroke="currentColor"/></svg>`;

function logo(r) {
  const ini = `<span class="tg-ini">${esc(initials(r.company))}</span>`;
  if (!r.company_domain) return `<span class="tg-logo" aria-hidden="true">${ini}</span>`;
  return `<span class="tg-logo" aria-hidden="true"><img src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(r.company_domain)}&amp;sz=64" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
}
function line(r) {
  const when = r.received_at || r.created_at;
  const title = r.posting_url
    ? `<a class="tg-role" href="${esc(r.posting_url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`
    : `<span class="tg-role">${esc(r.title)}</span>`;
  const v = r.verdict || "";
  const hm = r.hm_person_id && people[r.hm_person_id] != null
    ? `<button class="tg-hm" data-tg-hm="${r.hm_person_id}">${esc(people[r.hm_person_id])}</button>` : "";
  const mail = r.email_link
    ? `<a class="tg-mail" href="${esc(r.email_link)}" target="_blank" rel="noopener" aria-label="Open the email">${MAIL}</a>`
    : `<span class="tg-mail"></span>`;
  return `<div class="tg-row" role="listitem" data-tg="${r.id}">${logo(r)}
   <span class="tg-what"><span class="tg-co">${esc(r.company)}</span>${title}</span>
   <span class="tg-time">${r.received_at ? esc(timeOf(when)) : ""}</span>
   <button class="tg-v${v ? " " + v : ""}" data-tg-v="${r.id}" aria-label="Verdict${v ? ": " + VERDICT[v] : ""}">${v ? VERDICT[v] : ""}</button>
   <span class="tg-hmc">${hm}</span>${mail}</div>`;
}
function draw() {
  let out = "", last = null;
  for (const r of roles) {
    const t = r.received_at || r.created_at, k = dayKey(t);
    if (k !== last) { out += `<div class="tg-day" role="presentation">${esc(dayLabel(t))}</div>`; last = k; }
    out += line(r);
  }
  listEl.innerHTML = out;
  /* A logo that does not load is the initials. */
  listEl.querySelectorAll(".tg-logo img").forEach((img) => {
    const fall = () => { const s = img.parentNode; if (s) s.innerHTML = `<span class="tg-ini">${esc(initials(roles.find((x) => x.id === +s.closest(".tg-row").dataset.tg)?.company))}</span>`; };
    img.addEventListener("error", fall, { once: true });
    if (img.complete && !img.naturalWidth) fall();
  });
}

/* ---- clicks ---- */
main.addEventListener("click", async (ev) => {
  const v = ev.target.closest("[data-tg-v]");
  if (v) {
    const r = roles.find((x) => x.id === +v.dataset.tgV); if (!r) return;
    const was = r.verdict || "";
    r.verdict = NEXT[was]; draw();
    try {
      const b = await api("PATCH", `/roles/${r.id}`, { verdict: r.verdict, by: "manual" });
      if (b.row) Object.assign(r, b.row);
    } catch (e) { r.verdict = was; }
    draw();
    return;
  }
  const h = ev.target.closest("[data-tg-hm]");
  if (h) openPerson(+h.dataset.tgHm);
});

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
