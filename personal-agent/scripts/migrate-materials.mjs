/* Key Materials into sections, on the live saved state. Runs the very
   function the page runs (libMigrate, cut out of index.html between its
   markers), so the server and every device agree on the result.

   node scripts/migrate-materials.mjs            # dry run: counts only
   node scripts/migrate-materials.mjs --write    # and write it

   It prints the page's block count before and after and refuses to write
   unless they match and every block's text is unchanged. The write only
   lands if nobody has saved since it read (the same version check the
   page uses). Back up the states table first. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

const HERE = new URL("..", import.meta.url).pathname;
const W = join(HERE, "node_modules/.bin/wrangler");
const html = readFileSync(join(HERE, "index.html"), "utf8");
const src = /\/\* @materials-migrate[\s\S]*?\*\/\s*(function libMigrate[\s\S]*?)\n\/\* @end materials-migrate \*\//.exec(html);
if (!src) throw new Error("libMigrate not found in index.html");
const libMigrate = new Function(src[1] + "\nreturn libMigrate;")();

const d1 = (args) => {
  const out = execFileSync(W, ["d1", "execute", "personal-agent-db", "--remote", "--json", ...args],
    { cwd: HERE, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26 });
  return JSON.parse(out.slice(out.indexOf("[")))[0];
};

const write = process.argv.includes("--write");
const rows = d1(["--command", "SELECT user_id, state, updated_at FROM states"]).results;
for (const row of rows) {
  const before = JSON.parse(row.state);
  const after = JSON.parse(row.state);
  libMigrate(after);
  /* The page is whichever one the migration gave sections to just now. */
  const had = (before.secs && typeof before.secs === "object") ? before.secs : {};
  const page = (after.canvases || []).find((c) => c && Array.isArray(after.secs[c.id]) && !Array.isArray(had[c.id]));
  if (!page) { console.log(`${row.user_id}: nothing to migrate (no Key Materials page, or already in sections)`); continue; }
  console.log(`${row.user_id}: page ${page.id} "${page.name}"`);
  const a = (before.pages || {})[page.id] || [], b = (after.pages || {})[page.id] || [];
  console.log(`${row.user_id}: Key Materials blocks before ${a.length}, after ${b.length}`);
  for (const s of after.secs[page.id]) {
    const L = b.filter((x) => x.s === s.id);
    console.log(`  ${s.name}: ${L.length} block(s)${L.length ? ", " + L.filter((x) => (x.text || "").trim()).length + " with text" : ""}`);
  }
  const same = a.length === b.length && a.every((x, i) => x.id === b[i].id && x.text === b[i].text && x.t === b[i].t);
  if (!same) throw new Error("block count or text changed: not writing");
  /* Nothing else in the state may move. */
  const rest = (s) => { const o = JSON.parse(JSON.stringify(s)); delete o.secs; delete o.pages[page.id]; return JSON.stringify(o); };
  if (rest(before) !== rest(after)) throw new Error("something outside Key Materials changed: not writing");
  if (!write) { console.log("  dry run: nothing written"); continue; }

  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const now = Math.max(Date.now(), row.updated_at + 1);
  const dir = mkdtempSync(join(tmpdir(), "pa-mig-"));
  const file = join(dir, "migrate.sql");
  writeFileSync(file, `UPDATE states SET state = ${q(JSON.stringify(after))}, updated_at = ${now} WHERE user_id = ${q(row.user_id)} AND updated_at = ${row.updated_at};`);
  try { d1(["--file", file, "--yes"]); } finally { rmSync(dir, { recursive: true, force: true }); }
  const back = d1(["--command", `SELECT state, updated_at FROM states WHERE user_id = ${q(row.user_id)}`]).results[0];
  const got = JSON.parse(back.state);
  if (back.updated_at !== now) { console.log("  someone saved in between: nothing written, run it again"); continue; }
  console.log(`  written; blocks now ${got.pages[page.id].length}, sections ${got.secs[page.id].map((s) => s.name).join(" · ")}`);
}
