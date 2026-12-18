/**
 * The app's one search box, for Sweet Spot, Targets and any page to come.
 *
 *   SearchBox.page(...)  a page's own box: a pill with × to empty it
 *   SearchBox.line(...)  the box atop a dropdown: a plain underlined line
 *   SearchBox.wire(...)  brings either to life
 *   SearchBox.starts / SearchBox.contains   the two matching rules
 *
 * A page passes its own class names for its layout; the look is in ui.css
 * here. Loaded before the pages that use it. This folder is served;
 * shared/ is the Worker's and is not.
 */
window.SearchBox = (() => {
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const input = (look, cls, placeholder, label) =>
  `<input type="text" class="sb-i ${look} ${esc(cls)}" placeholder="${esc(placeholder)}" aria-label="${esc(label || placeholder)}" autocomplete="off" autocapitalize="off" spellcheck="false">`;
const page = ({ box, cls, clear, placeholder, label }) =>
  `<span class="sb ${esc(box)}">${input("sb-pill", cls, placeholder, label)}<button type="button" class="sb-x ${esc(clear)}" aria-label="Clear search" hidden>×</button></span>`;
const line = ({ cls, placeholder, label }) => input("sb-line", cls, placeholder, label);

/* Calls onText with the box's text as it changes, but not with the
   half-typed letters of a Chinese input method. Escape runs onEscape if
   there is one (a dropdown closes), and otherwise empties a box with text. */
function wire(inp, { onText, onEscape }) {
  const x = inp.parentNode.querySelector(":scope > .sb-x");
  const sync = () => { if (x) x.hidden = !inp.value; };
  const tell = () => { sync(); onText(inp.value); };
  const empty = () => { inp.value = ""; tell(); inp.focus(); };
  inp.addEventListener("input", (e) => { if (e.isComposing) sync(); else tell(); });
  inp.addEventListener("compositionend", tell);
  inp.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.isComposing || (!onEscape && !inp.value)) return;
    e.preventDefault(); e.stopPropagation();
    if (onEscape) onEscape(); else empty();
  });
  if (x) x.addEventListener("click", empty);
  sync();
}

/* Each rule takes what was typed and gives a test for a text; nothing
   typed passes everything, and case never counts.
   contains: the typed text as a whole, anywhere.
   starts: every word typed must start a word of the text. A word starts
   after anything that is not a letter or a digit, so "a" finds FP&A, and
   冲 does not find 不冲. */
const contains = (q) => {
  const s = String(q || "").trim().toLowerCase();
  return (text) => !s || String(text || "").toLowerCase().includes(s);
};
const starts = (q) => {
  const res = String(q || "").trim().split(/\s+/).filter(Boolean).map((w) =>
    new RegExp((/^[\p{L}\p{N}]/u.test(w) ? "(?:^|[^\\p{L}\\p{N}])" : "") + w.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&"), "iu"));
  return (text) => res.every((re) => re.test(String(text || "")));
};
return { page, line, wire, contains, starts };
})();
