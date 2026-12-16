/**
 * A&Y, the one model. Every chat dock and every reading in the app goes
 * through this file, and nothing else in the app calls a model: the
 * Calendar, Key Materials, Targets and Sweet Spot docks through
 * /api/chat (worker.js), Train of Thought through its reader
 * (thought/server/reader.js). No tab owns it. Swapping the model is one
 * change here: MODEL, and WHO with it.
 *
 * Workers AI, through the AI binding: it runs on Cloudflare's own network
 * on the account's free daily allowance, so it needs no key and no region.
 */

export const MODEL = "@cf/qwen/qwen3.8-27b";
/** The model as the app shows it, under each answer: change it with MODEL. */
export const WHO = { name: "Qwen 3.8 27B", provider: "Workers AI" };
/** The model behind a turn, as { name, provider }. */
export const modelNow = () => ({ ...WHO });

/** One call to the model, with the request as Workers AI takes it (messages, tools, response_format and so on). */
export function run(env, input) {
  return env.AI.run(MODEL, input);
}

/** The assistant message of a reply, as { content, tool_calls }. */
export function messageOf(r) {
  const msg = r && r.choices && r.choices[0] && r.choices[0].message;
  if (msg) return { content: msg.content, tool_calls: msg.tool_calls || [] };
  return { content: r && r.response, tool_calls: (r && r.tool_calls) || [] };
}

/** Only the answer, without any working a reasoning model shows. */
export const stripThinking = (s) => String(s || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();

/**
 * One turn of a chat dock: the dock's own messages, and its own tools if it
 * has any (OpenAI shape). Returns { text, tool_calls, model }; tool_calls
 * is empty unless the dock gave tools and the model chose to use them.
 */
export async function chatTurn(env, { messages, tools }) {
  const r = await run(env, {
    messages,
    ...(tools && tools.length ? { tools } : {}),
    reasoning_effort: "low",
    temperature: 0.3,
    max_tokens: 1200
  });
  const m = messageOf(r);
  const calls = (m.tool_calls || []).filter((c) => c && c.function && c.function.name)
    .map((c) => ({ id: String(c.id || ""), type: "function", function: { name: c.function.name, arguments: typeof c.function.arguments === "string" ? c.function.arguments : JSON.stringify(c.function.arguments || {}) } }));
  return { text: stripThinking(typeof m.content === "string" ? m.content : ""), tool_calls: calls, model: modelNow() };
}

/** What a dock shows, in one muted line, when the free allowance is used up. */
export const QUOTA_LINE = "Today's free allowance is used up";

/** The account's free daily Workers AI allowance is used up (error 3036, "daily free allocation"). */
export function isQuota(e) {
  const s = String((e && (e.message || e)) || "") + " " + String((e && e.code) || "");
  return /\b3036\b|\b4006\b|daily free allocation|used up your daily|neurons? (?:limit|allocation)/i.test(s);
}
