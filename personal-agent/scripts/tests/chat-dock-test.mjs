/* Every chat dock on the app's one model (shared/model.js).
   Source: the model and the Workers AI call live in shared/model.js alone;
   worker.js's /api/chat and Train of Thought's reader both import it; no
   tab calls Workers AI itself, and nothing on the chat path names an
   Anthropic model, a Haiku setting or an API key.
   Page (fixture state, stub model): Calendar asks with its own context and
   tools; Key Materials, Targets and Sweet Spot are plain chat with no
   tools; Train of Thought still asks through its own route; the free
   allowance used up is one muted line that a reload drops. */
import { launch } from "../cdp.mjs";
import { rmSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const SP = process.env.PA_TEST_RUN, B = "http://127.0.0.1:8799";
const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0, bad = 0; const check = (n, c, x) => { c ? ok++ : bad++; console.log(c ? "PASS" : "FAIL", n, c ? "" : JSON.stringify(x)); };
const read = (p) => readFileSync(join(APP, p), "utf8");

/* ---- the source ---- */
const files = (d) => readdirSync(join(APP, d)).flatMap((f) => { const p = join(d, f); return statSync(join(APP, p)).isDirectory() ? (f === "vendor" ? [] : files(p)) : (/\.(js|html)$/.test(f) ? [p] : []); });
const app = ["index.html", "worker.js", ...files("shared"), ...files("thought"), ...files("targets"), ...files("pipeline")];
const shared = read("shared/model.js");
check("shared/model.js holds the model name and the Workers AI call", /export const MODEL = "@cf\/qwen\//.test(shared) && /env\.AI\.run\(MODEL,/.test(shared));
const direct = app.filter((f) => f !== "shared/model.js" && /\benv\.AI\b|\.AI\.run\(|["'`]@cf\//.test(read(f)));
check("no tab calls Workers AI or names a model itself", direct.length === 0, direct);
check("Train of Thought's reader imports the app's module", /from "\.\.\/\.\.\/shared\/model\.js"/.test(read("thought/server/reader.js")));
check("worker.js's /api/chat imports the app's module", /import \{[^}]*chatTurn[^}]*\} from "\.\/shared\/model\.js"/.test(read("worker.js")) && /\/api\/chat/.test(read("worker.js")));
check("the page's dock asks /api/chat and nothing else", /fetch\('\/api\/chat'/.test(read("index.html")) && !/use\('sample'\)|modelTier/.test(read("index.html")));
check("no tab front end asks a model of its own", ["targets/ui.js", "pipeline/ui.js"].every((f) => !/\/api\/chat|use\('sample'\)/.test(read(f))));
const chatPath = ["index.html", "worker.js", "shared/model.js", "thought/server/reader.js", "thought/server/api.js", "thought/ui.js", "targets/ui.js", "pipeline/ui.js", "wrangler.toml"];
const anth = chatPath.filter((f) => /anthropic|haiku|sonnet|\bopus\b|claude-[a-z0-9]|api[_-]?key|x-api-key/i.test(read(f)));
check("no Anthropic model, Haiku setting or API key on the chat path", anth.length === 0, anth);
check("shared/ stays out of the served files", /^shared\/$/m.test(read(".assetsignore")));

/* ---- the route ---- */
let ck; const cookie = async () => ck || (ck = (await fetch(B + "/join?t=ADMINTOKEN", { redirect: "manual" })).headers.get("set-cookie").split(";")[0]);
const post = async (body, auth = true) => { const r = await fetch(B + "/api/chat", { method: "POST", headers: { "content-type": "application/json", ...(auth ? { cookie: await cookie() } : {}) }, body: typeof body === "string" ? body : JSON.stringify(body) }); return [r.status, await r.json().catch(() => null)]; };
check("/api/chat needs a session", (await post({ messages: [{ role: "user", content: "hi" }] }, false))[0] === 401);
check("/api/chat refuses a bad body", (await post("not json"))[0] === 400 && (await post({ messages: [] }))[0] === 400 && (await post({ messages: [{ role: "x", content: "hi" }] }))[0] === 400);
const [q1, q2] = await post({ messages: [{ role: "user", content: "User: QUOTA" }] });
check("/api/chat: free allowance used up is 429 with the one line", q1 === 429 && q2.quota === true && q2.error === "Today's free allowance is used up", [q1, q2]);
const [a1, a2] = await post({ messages: [{ role: "system", content: "on its Test tab" }, { role: "user", content: "User: ping" }] });
check("/api/chat answers with the model it used", a1 === 200 && /Stub answer to "ping"/.test(a2.text) && a2.model && a2.model.name === "Stub Model", a2);

/* ---- the page ---- */
const prof = SP + "/chrome-prof-dock"; rmSync(prof, { recursive: true, force: true });
const b = await launch(prof, { size: "1280,900" });
let p;
try {
  p = await b.page("about:blank");
  const ev = async (e) => { await p.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`); for (let i = 0; i < 100; i++) { const v = await p.eval(`window.__r`); if (typeof v === "string") return JSON.parse(v); await wait(50); } throw new Error("no result: " + e.slice(0, 80)); };
  await p.goto(`${B}/join?t=ADMINTOKEN`); await wait(1200);
  await ev(`localStorage.setItem('shsf-pipe','0');localStorage.setItem('shsf-targets','0');localStorage.setItem('shsf-thought','0');true`);
  await p.goto(`${B}/`); await wait(2500);
  await ev(`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));
    window.__posts=[];const f0=window.fetch;window.fetch=(u,o)=>{const s=String(u);if(o&&o.method==='POST'&&(s.includes('/api/chat')||/\\/api\\/thought\\/pages\\/\\d+\\/chat/.test(s)))__posts.push({u:s,b:s.includes('/api/chat')?JSON.parse(o.body):null});return f0(u,o)};true`);
  const say = async (text, ms = 1800) => { await ev(`__posts=[];(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`); await wait(ms); };
  const last = () => ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')].pop();return a?{t:a.textContent,c:a.className,color:getComputedStyle(a).color}:null})()`);
  const posts = () => ev(`__posts.map(x=>({u:x.u,tools:x.b?(x.b.tools||[]).length:null,sys:x.b?((x.b.messages.find(m=>m.role==='system')||{}).content||''):null}))`);
  /* The page keeps its state inside its own block; what it saved is what counts. */
  const saved = async () => { await wait(2000); return ev(`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`); };
  const events = async () => (await saved()).events.length;
  const written = async () => { const s = await saved(); return JSON.stringify([s.events, s.pages, s.tasks, s.canvases]); };

  /* Calendar: its own context and tools */
  await p.clickOn('#tabs .tab[data-id="cal"]'); await wait(600);
  const n0 = await events();
  await say("hi");
  let ps = await posts(), l = await last();
  check("Calendar: asks /api/chat once, with its own tools", ps.length === 1 && ps[0].u.endsWith("/api/chat") && ps[0].tools >= 9, ps);
  check("Calendar: the shared model's answer shows", /^Stub answer to "hi" · tools \d+ · tab Calendar · image no$/.test(l.t), l);
  await say("Interview Dec 3 2pm", 3200);
  l = await last();
  check("Calendar: a plan is written by Calendar's own add_event", l.t === "Added Interview, Dec 3 at 2pm." && (await events()) === n0 + 1 && (await posts()).length === 2, [l, await events(), await posts()]);

  /* Key Materials, Targets, Sweet Spot: plain chat, no write actions */
  const plain = async (label, open) => {
    await open();
    const before = await written();
    await say("hello " + label);
    const ps = await posts(), l = await last();
    check(`${label}: plain chat on /api/chat, no tools`, ps.length === 1 && ps[0].u.endsWith("/api/chat") && ps[0].tools === 0 && ps[0].sys.includes(`on its ${label} tab`), ps);
    check(`${label}: the shared model answers, nothing written`, l.t === `Stub answer to "hello ${label}" · tools 0 · tab ${label} · image no` && (await written()) === before, l);
  };
  await plain("Key Materials", async () => { await p.clickOn('#tabs .tab[data-id="c1795812602618608"]'); await wait(700); });
  await plain("🎯 Targets", async () => { await p.clickOn("[data-targets]"); await wait(1500); });
  await plain("🏹 Sweet Spot", async () => { await p.clickOn("[data-pipe]"); await wait(1500); });

  /* the free allowance used up: one muted line, in place of an error */
  await p.clickOn('#tabs .tab[data-id="c1795812602618608"]'); await wait(700);
  await say("QUOTA now");
  l = await last();
  const soft = await ev(`(()=>{const d=document.createElement('div');d.style.color='var(--soft)';document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c})()`);
  check("allowance used up (Key Materials): the one muted line", l.t === "Today's free allowance is used up" && /\bquota\b/.test(l.c) && l.color === soft, [l, soft]);
  await p.clickOn('#tabs .tab[data-id="cal"]'); await wait(600);
  await say("QUOTA again");
  l = await last();
  check("allowance used up (Calendar): the same line, no error", l.t === "Today's free allowance is used up" && /\bquota\b/.test(l.c) && !(await ev(`/Something went wrong/.test(document.getElementById('msgs').textContent)`)), l);
  await say("FAIL now");
  check("any other failure keeps its own short line", /^Something went wrong on my side/.test((await last()).t));
  await wait(2500);
  await p.goto(`${B}/`); await wait(2500);
  check("a reload drops the allowance line; the chat itself stays", (await ev(`[...document.querySelectorAll('#msgs .m')].some(m=>/Stub answer to "hi"/.test(m.textContent))&&!document.querySelector('#msgs .m.quota')`)));

  /* Train of Thought: still its own route, which reads through the shared module (checked above) */
  await ev(`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.__posts=[];const f1=window.fetch;window.fetch=(u,o)=>{const s=String(u);if(o&&o.method==='POST'&&(s.includes('/api/chat')||/\\/api\\/thought\\/pages\\/\\d+\\/chat/.test(s)))__posts.push({u:s,b:null});return f1(u,o)};true`);
  await p.clickOn("[data-thought]"); await wait(3000);
  await say("What is on this page?", 3000);
  ps = await ev(`__posts.map(x=>x.u)`);
  check("Train of Thought: asks its own page route, never /api/chat", ps.length === 1 && /\/api\/thought\/pages\/\d+\/chat$/.test(ps[0]), ps);
  check("Train of Thought: its answer names the model", /Stub Model/.test(await ev(`document.getElementById('msgs').textContent`)));
  await p.clickOn('#tabs .tab[data-id="cal"]'); await wait(800);
  check("no page errors", (await ev(`window.__errs`)).length === 0, await ev(`window.__errs`));
  await p.shot(SP + "/chat-dock.png");
} catch (e) { console.log("FAIL crashed", e.stack); bad++; }
finally { await b.close(); rmSync(prof, { recursive: true, force: true }); }
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
