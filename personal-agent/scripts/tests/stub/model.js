/* Test stub for shared/model.js: run.sh puts it in the test copy of the
   app in place of the real module, so no test ever calls the model. It
   keeps the real module's exports.

   chatTurn (the docks' /api/chat): the user's words are the text after the
   last "User: " in the last user message. QUOTA is the free allowance used
   up, FAIL throws. With tools (Calendar), "Interview Dec 3 2pm" asks for
   add_event, and the turn after a tool result says what was added.
   Anything else gets
     Stub answer to "<words>" · tools <n> · tab <tab> · image <yes|no>
   where tab is Calendar when tools were given, else the tab the system
   prompt names. Slow enough to see "Thinking…". */
export const MODEL = "stub";
export const WHO = { name: "Stub Model", provider: "Test Bench" };
export const modelNow = () => ({ ...WHO });
export const QUOTA_LINE = "Today's free allowance is used up";
const QUOTA_ERR = () => new Error("InferenceUpstreamError: 3036: You have used up your daily free allocation of 10,000 neurons. Please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage.");
export function isQuota(e) { return /\b3036\b|daily free allocation/i.test(String(e && e.message)); }
export function run() { throw new Error("the stub never runs the model"); }
export function messageOf(r) { return { content: r && r.response, tool_calls: [] }; }
export const stripThinking = (s) => String(s || "").trim();

const textOf = (c) => typeof c === "string" ? c : (Array.isArray(c) ? c.filter((p) => p.type === "text").map((p) => p.text).join("\n") : "");
const hasImage = (c) => Array.isArray(c) && c.some((p) => p.type === "image_url");

export async function chatTurn(env, { messages, tools }) {
  await new Promise((r) => setTimeout(r, 600));
  const last = messages[messages.length - 1];
  const users = messages.filter((m) => m.role === "user");
  const u = users[users.length - 1] || { content: "" };
  const all = textOf(u.content), at = all.lastIndexOf("User: ");
  const words = (at >= 0 ? all.slice(at + 6) : all).trim();
  if (words.includes("QUOTA")) throw QUOTA_ERR();
  if (words.includes("FAIL")) throw new Error("stub failure");
  const n = (tools || []).length;
  if (n && last.role === "tool") {
    const r = JSON.parse(last.content || "{}");
    return { text: r.ok ? "Added Interview, Dec 3 at 2pm." : "Could not add it: " + (r.error || "?"), tool_calls: [], model: modelNow() };
  }
  if (n && /Interview Dec 3 2pm/.test(words))
    return { text: "", tool_calls: [{ id: "call-1", type: "function", function: { name: "add_event", arguments: JSON.stringify({ title: "Interview", date: `${new Date().getFullYear()}-12-03`, time: "14:00" }) } }], model: modelNow() };
  const sys = messages.find((m) => m.role === "system");
  const tab = n ? "Calendar" : ((textOf(sys && sys.content).match(/on its (.+?) tab/) || [])[1] || "?");
  return { text: `Stub answer to "${words}" · tools ${n} · tab ${tab} · image ${hasImage(u.content) ? "yes" : "no"}`, tool_calls: [], model: modelNow() };
}
