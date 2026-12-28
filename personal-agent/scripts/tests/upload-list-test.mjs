/* What `wrangler deploy` would publish from the real personal-agent/ folder,
   not the test copy: the whole folder less .assetsignore. Fails if the list
   holds a database dump, a backup, an import, a secret or a log. Names and
   reasons only are printed, never a file's contents.

   Wrangler reads .assetsignore by gitignore's rules, so git does the
   matching here: an empty repository with this folder as its work tree lists
   every file .assetsignore does not leave out. */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
const P = new URL("../../", import.meta.url).pathname;
const SP = process.env.PA_TEST_RUN;
let ok = 0, bad = 0; const check = (n, c, x) => { c ? ok++ : bad++; console.log(c ? "PASS" : "FAIL", n, c ? "" : JSON.stringify(x)) };

const GIT = join(SP, "upload-list.git");
rmSync(GIT, { recursive: true, force: true });
execFileSync("git", ["init", "-q", "--bare", GIT]);
const uploads = dir => execFileSync("git", ["--git-dir=" + GIT, "--work-tree=" + dir, "-c", "core.ignorecase=true",
  "ls-files", "--others", "-z", "--exclude-from=" + join(dir, ".assetsignore")], { cwd: dir, maxBuffer: 1 << 26 })
  .toString().split("\0").filter(f => f && !/^(\.assetsignore|_redirects|_headers)$/.test(f));

/* Each kind by its name, then by what is inside, for one saved under a harmless name. */
const NAMES = {
  "database dump": f => /\.(sql|sqlite3?|db|dump)(\.gz|\.zip)?(-wal|-shm)?$/i.test(f) || /(^|\/)(d1|states|dump)-[^/]*$/i.test(f),
  "backup": f => /(^|\/)backups?([-_./]|$)/i.test(f) || /\.(bak|old|orig)$/i.test(f),
  "import": f => /(^|\/)import\//i.test(f) || /-import\.[^/]*$/i.test(f),
  "secret": f => /(^|\/)\.(dev\.vars|env|npmrc|wrangler)([./]|$)/i.test(f) || /\.(pem|key|p12|pfx)$/i.test(f) || /(^|\/)(credentials|secrets?)\.[^/]*$/i.test(f),
  "log": f => /\.log(\.\d+)?$/i.test(f) || /(^|\/)(tests-[^/]*|[^/]*\.txt)$/i.test(f),
};
const INSIDE = {
  "database dump": s => /^(SQLite format 3\0|\s*(PRAGMA |CREATE TABLE |INSERT INTO |BEGIN TRANSACTION))/.test(s),
  "secret": s => /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-ant-[\w-]{20}|\bgh[pousr]_[A-Za-z0-9]{36}|\bAKIA[A-Z0-9]{16}\b|^[A-Z_]*(TOKEN|SECRET|PASSWORD)=\S/m.test(s),
};
const named = (kind, f) => NAMES[kind](f);
const inside = (kind, s) => !!INSIDE[kind] && INSIDE[kind](s);

const list = uploads(P);
console.log(`upload list: ${list.length} files`);
check("the list is the app: index.html, sw.js and the tabs' files are in it",
  ["index.html", "sw.js", "manifest.json", "thought/ui.js", "gesture/ui.js"].every(f => list.includes(f)), list.slice(0, 20));
const text = new Map(list.map(f => [f, readFileSync(join(P, f)).toString("latin1")]));
for (const kind of Object.keys(NAMES)) {
  const hits = list.filter(f => named(kind, f) || inside(kind, text.get(f)));
  check(`no ${kind} in the upload list`, !hits.length, hits);
}

/* The same lists and rules on made-up stray files, so a check that can no longer fail shows. */
const BOX = join(SP, "upload-box");
rmSync(BOX, { recursive: true, force: true }); mkdirSync(BOX, { recursive: true });
copyFileSync(join(P, ".assetsignore"), join(BOX, ".assetsignore"));
const put = (f, s = "x") => { mkdirSync(dirname(join(BOX, f)), { recursive: true }); writeFileSync(join(BOX, f), s) };
const stray = ["backup-agent-2026-12-23.sql", "thought/copy.sql", "backup-states.json", "notes.txt", "backups/a.json", "import/pipeline/a.json", ".dev.vars"];
stray.forEach(f => put(f)); put("index.html");
const left = uploads(BOX);
check("a stray dump, backup, import, secret or text file is left out by .assetsignore", left.length === 1 && left[0] === "index.html", left);
const kinds = { "database dump": "x/states-before.json", "backup": "x/backup-agent.json", "import": "import/a.json", "secret": "x/.dev.vars", "log": "x/server.log" };
const missed = Object.entries(kinds).filter(([k, f]) => !named(k, f)).map(([k]) => k);
if (!inside("database dump", "PRAGMA defer_foreign_keys=TRUE;\n")) missed.push("dump by contents");
if (!inside("secret", "A=1\nMCP_SECRET=abc\n")) missed.push("secret by contents");
check("the rules catch one of each kind, and a dump or secret under a harmless name", !missed.length, missed);

console.log(`${ok} passed, ${bad} failed`);
