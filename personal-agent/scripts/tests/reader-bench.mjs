/*
 * Train of Thought reader benchmark: which image model reads the handwriting
 * best. Read-only against the live account: it fetches three pages' drawings
 * from R2, renders each the way the app now sends it to the reader (cropped
 * to content, small margin, white, 2x, capped; settings read from ui.js), and
 * sends it with the tidy prompt from reader.js to each model below through
 * the Workers AI REST API. Claude models run too when ANTHROPIC_API_KEY is set.
 *
 *   node personal-agent/scripts/tests/reader-bench.mjs [--keep DIR] [--old]
 *
 * --models a,b runs only the Workers AI models named (full ids or a part of them).
 * --old also runs the current model on the old export (1x, 1600 px cap, 24 px
 * margin) for comparison. --keep DIR keeps the rendered PNGs and raw replies;
 * otherwise everything goes to scripts/tests/.run/bench and is deleted.
 *
 * Every call counts against the account's Workers AI allowance (10,000
 * neurons a day free; $0.011 per 1,000 neurons beyond it on Workers Paid).
 */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { TIDY, MODEL as CURRENT } from "../../thought/server/reader.js";

const HERE = dirname(fileURLToPath(import.meta.url)), APP = join(HERE, "../..");
const args = process.argv.slice(2), keepAt = args.includes("--keep") ? args[args.indexOf("--keep") + 1] : null;
const OUT = keepAt || join(HERE, ".run/bench");
mkdirSync(OUT, { recursive: true });

/* The pages and what is written on them, as confirmed by their owner. */
const PAGES = [
  { title: "Second Test Page", truth: ["Hello Again"] },
  { title: "Alex's Doodle Pad", truth: ["Hello World!"] },
  { title: "finance", truth: ["手写", "50", "32"] }
];
const WORKERS = [
  CURRENT,
  "@cf/google/gemma-4-26b-a4b-it",
  "@cf/meta/llama-4-scout-17b-16e-instruct",
  "@cf/mistralai/mistral-small-3.1-24b-instruct"
  /* Left out (December 2026): @cf/deepseek-ai/deepseek-v4.1-flash-1017 and
     @cf/thinkingmachines/inkling-2-small are not on the Workers Free plan;
     @cf/cloudflare/clef and clairic take their own input shapes, not chat;
     @cf/meta/llama-3.2-11b-vision-instruct needs its licence accepted first. */
];
const CLAUDE = ["claude-haiku-5-5", "claude-sonnet-5-5"];
const NEURON_USD = 0.011 / 1000, FREE_NEURONS = 10000;

const W = join(APP, "node_modules/.bin/wrangler");
const wr = (a) => execFileSync(existsSync(W) ? W : "npx", existsSync(W) ? a : ["wrangler", ...a], { cwd: APP, stdio: ["ignore", "pipe", "pipe"] }).toString();

/* ---- the pages, read-only ---- */
const rows = JSON.parse(wr(["d1", "execute", "a-y-thought", "--remote", "--json", "--command", "SELECT id, title, r2_key FROM pages"]))[0].results;
for (const p of PAGES) {
  const r = rows.find((x) => x.title === p.title);
  if (!r || !r.r2_key) throw new Error("no page titled " + p.title);
  const f = join(OUT, `page-${r.id}.json`);
  wr(["r2", "object", "get", `personal-agent-photos/${r.r2_key}`, "--remote", "--file", f]);
  p.id = r.id; p.scene = JSON.parse(readFileSync(f, "utf8"));
}

/* ---- rendering, with the app's own settings ---- */
const ui = readFileSync(join(APP, "thought/ui.js"), "utf8");
const m = ui.match(/const READ_SCALE = ([\d.]+), READ_MAX = (\d+), READ_PAD = (\d+);/);
if (!m) throw new Error("ui.js export settings not found");
const NEW = { scale: +m[1], max: +m[2], pad: +m[3] }, OLD = { scale: 1, max: 1600, pad: 24, old: true };
const MIME = { ".js": "text/javascript; charset=utf-8", ".woff2": "font/woff2", ".html": "text/html" };
const srv = createServer((q, s) => {
  const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/") { s.writeHead(200, { "content-type": "text/html" }); return s.end("<!doctype html><body></body>"); }
  const f = join(APP, u);
  if (!f.startsWith(join(APP, "thought/vendor")) || !existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { "content-type": MIME[extname(f)] || "application/octet-stream" }); s.end(readFileSync(f));
});
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${srv.address().port}`;
const prof = join(OUT, "chrome-prof-bench"); rmSync(prof, { recursive: true, force: true });
const br = await launch(prof);
/* cdp eval does not hand back a promise's value, so the result is parked on window and polled. */
const run = async (pg, expr) => {
  await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await ${expr})}catch(x){window.__r=JSON.stringify({__err:String(x)})}})();true`);
  for (let i = 0; i < 600; i++) { const v = await pg.eval("window.__r"); if (typeof v === "string") { const r = JSON.parse(v); if (r && r.__err) throw new Error(r.__err); return r; } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error("no result");
};
async function render(scene, o) {
  const pg = await br.page(base + "/");
  await run(pg, `(async()=>{window.EXCALIDRAW_ASSET_PATH=location.origin+"/thought/vendor/";
    for(const s of ["react.production.min.js","react-dom.production.min.js","excalidraw.production.min.js"])
      await new Promise((res,rej)=>{const e=document.createElement("script");e.src="/thought/vendor/"+s;e.onload=res;e.onerror=rej;document.head.appendChild(e)});return true})()`);
  return run(pg, `(async()=>{const sc=${JSON.stringify(scene)},o=${JSON.stringify(o)};
    const elements=sc.elements.filter(e=>!e.isDeleted&&!(e.customData&&e.customData.ai));
    const opts={elements,files:sc.files||{},mimeType:"image/png",exportPadding:o.pad,
      appState:{exportBackground:true,viewBackgroundColor:"#ffffff",exportWithDarkMode:false,exportEmbedScene:false}};
    if(o.old)opts.maxWidthOrHeight=o.max;else opts.getDimensions=(w,h)=>{const s=Math.min(o.scale,o.max/Math.max(w,h,1));return {width:Math.round(w*s),height:Math.round(h*s),scale:s}};
    const b=await ExcalidrawLib.exportToBlob(opts);
    const url=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});
    const im=new Image();im.src=url;await im.decode();
    return {url,w:im.width,h:im.height,texts:elements.filter(e=>e.type==="text").map(e=>e.originalText||e.text||"").filter(Boolean)}})()`);
}
try { for (const p of PAGES) {
  p.img = await render(p.scene, NEW); if (!p.img || !p.img.url) throw new Error("render failed: " + JSON.stringify(p.img).slice(0, 300));
  writeFileSync(join(OUT, `page-${p.id}.png`), Buffer.from(p.img.url.split(",")[1], "base64"));
  if (args.includes("--old")) { p.oldImg = await render(p.scene, OLD); writeFileSync(join(OUT, `page-${p.id}-old.png`), Buffer.from(p.oldImg.url.split(",")[1], "base64")); }
} } finally { await br.close(); srv.close(); await new Promise((r) => setTimeout(r, 500)); rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); }

/* ---- the models ---- */
const userMsg = (img) => [
  { type: "text", text: img.texts.length ? `Typed text on the page (not handwriting, leave it out):\n${img.texts.join("\n")}` : "There is no typed text on this page." },
  { type: "image_url", image_url: { url: img.url } }
];
function cfAuth() {
  wr(["whoami"]); /* refreshes the OAuth token if it expired */
  const t = readFileSync(join(homedir(), "Library/Preferences/.wrangler/config/default.toml"), "utf8").match(/oauth_token = "([^"]+)"/);
  return process.env.CLOUDFLARE_API_TOKEN || (t && t[1]);
}
const token = cfAuth();
const acct = process.env.CLOUDFLARE_ACCOUNT_ID || (await (await fetch("https://api.cloudflare.com/client/v4/accounts", { headers: { authorization: `Bearer ${token}` } })).json()).result[0].id;
const catalog = (await (await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/models/search?per_page=500`, { headers: { authorization: `Bearer ${token}` } })).json()).result;
const price = (model) => {
  const p = (catalog.find((x) => x.name === model)?.properties || []).find((x) => x.property_id === "price")?.value || [];
  const at = (u) => (p.find((x) => x.unit === u) || {}).price || 0;
  return { in: at("per M input tokens"), out: at("per M output tokens") };
};

async function workers(model, img) {
  const body = { messages: [{ role: "system", content: TIDY }, { role: "user", content: userMsg(img) }], temperature: 0.1, max_tokens: 2000 };
  if (model === CURRENT) Object.assign(body, { response_format: { type: "json_object" }, reasoning_effort: "low" });
  const t0 = Date.now();
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${model}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const ms = Date.now() - t0, j = await r.json().catch(() => ({}));
  if (!j.success) return { ms, error: JSON.stringify(j.errors || j).slice(0, 160) };
  const res = j.result, msg = res.choices && res.choices[0] && res.choices[0].message;
  const text = msg ? msg.content : res.response;
  const u = res.usage || {}, pr = price(model);
  /* Workers AI reports the neurons it charged; the catalogue price is the fallback. */
  const usd = u.neurons != null ? u.neurons * NEURON_USD : ((u.prompt_tokens || 0) * pr.in + (u.completion_tokens || 0) * pr.out) / 1e6;
  return { ms, text: typeof text === "string" ? text : JSON.stringify(text), usage: u, usd, neurons: usd / NEURON_USD };
}
/* $ per million input / output tokens, prompts under 100K. */
const CLAUDE_USD = { "claude-haiku-5-5": [0.1, 0.5], "claude-sonnet-5-5": [2, 10] };
async function claude(model, img) {
  const t0 = Date.now();
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 4000, output_config: { effort: "low" }, system: TIDY, messages: [{ role: "user", content: [
      { type: "text", text: userMsg(img)[0].text },
      { type: "image", source: { type: "base64", media_type: "image/png", data: img.url.split(",")[1] } }] }] }) });
  const ms = Date.now() - t0, j = await r.json().catch(() => ({}));
  if (!r.ok) return { ms, error: JSON.stringify(j.error || j).slice(0, 160) };
  const [pi, po] = CLAUDE_USD[model];
  return { ms, text: j.content.filter((c) => c.type === "text").map((c) => c.text).join(""), usage: j.usage, usd: (j.usage.input_tokens * pi + j.usage.output_tokens * po) / 1e6 };
}

/* ---- scoring: the lines as read, and how many of the true characters they hold, in order ---- */
function lines(text) {
  const s = String(text || "").replace(/<think>[\s\S]*?<\/think>/g, "");
  let o = null;
  try { o = JSON.parse(s); } catch (e) { const a = s.indexOf("{"), b = s.lastIndexOf("}"); try { o = JSON.parse(s.slice(a, b + 1)); } catch (e2) {} }
  if (!o) return null;
  const out = (o.lines || []).map((l) => (l.unreadable ? "[unreadable]" : String(l.text || "")));
  for (const b of o.boxes || []) out.push(`[box: ${b.label || ""}]`);
  return out;
}
const bare = (s) => [...String(s).replace(/[\s,，、;；]/g, "")];
function lcs(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
  return d[a.length][b.length];
}

const runs = [];
const only = args.includes("--models") ? args[args.indexOf("--models") + 1].split(",") : null;
for (const model of WORKERS.filter((x) => !only || only.some((o) => x.includes(o)))) runs.push({ model, call: (img) => workers(model, img) });
if (args.includes("--old")) runs.splice(1, 0, { model: CURRENT + " (old export)", old: true, call: (img) => workers(CURRENT, img) });
const haveClaude = !!process.env.ANTHROPIC_API_KEY;
if (haveClaude) for (const model of CLAUDE) runs.push({ model, call: (img) => claude(model, img) });

const results = [];
for (const run of runs) {
  const row = { model: run.model, pages: [] };
  for (const p of PAGES) {
    const r = await run.call(run.old ? p.oldImg : p.img);
    const ls = r.error ? null : lines(r.text);
    const truth = bare(p.truth.join(""));
    const got = ls ? lcs(truth, bare(ls.join(""))) : 0;
    row.pages.push({ title: p.title, read: r.error ? `error: ${r.error}` : ls ? ls.join(" / ") : `not JSON: ${String(r.text).slice(0, 80)}`, correct: got, of: truth.length, ms: r.ms, usd: r.usd, neurons: r.neurons, usage: r.usage });
    console.error(`${run.model} · ${p.title}: ${row.pages.at(-1).read} (${got}/${truth.length}, ${r.ms} ms)`);
  }
  results.push(row);
}
writeFileSync(join(OUT, "results.json"), JSON.stringify({ when: new Date().toISOString(), export: NEW, sizes: PAGES.map((p) => [p.title, p.img.w, p.img.h]), results }, null, 1));

/* ---- the table ---- */
const cell = (s) => String(s).replace(/\|/g, "\\|");
const head = `| Model | ${PAGES.map((p) => cell(p.title)).join(" | ")} | Characters correct | Time per call | Cost per call |`;
console.log(`Export: ${PAGES.map((p) => `${p.title} ${p.img.w}×${p.img.h}`).join(", ")}\n`);
console.log(head + "\n|" + "---|".repeat(PAGES.length + 4));
for (const r of results) {
  const c = r.pages.reduce((a, x) => a + x.correct, 0), n = r.pages.reduce((a, x) => a + x.of, 0);
  const ms = Math.round(r.pages.reduce((a, x) => a + x.ms, 0) / r.pages.length);
  const ok = r.pages.filter((x) => x.usd != null);
  const usd = ok.length ? ok.reduce((a, x) => a + x.usd, 0) / ok.length : null;
  const cost = usd == null ? "–" : r.model.startsWith("claude") ? `$${usd.toFixed(4)}` : `${Math.round(usd / NEURON_USD)} neurons (${(usd / NEURON_USD / FREE_NEURONS * 100).toFixed(1)}% of the free day)`;
  console.log(`| ${r.model} | ${r.pages.map((x) => cell(x.read) + ` (${x.correct}/${x.of})`).join(" | ")} | ${c}/${n} | ${(ms / 1000).toFixed(1)} s | ${cost} |`);
}
if (!haveClaude) console.log("\nClaude Haiku and Sonnet skipped: no ANTHROPIC_API_KEY is set.");
if (!keepAt) rmSync(OUT, { recursive: true, force: true });
