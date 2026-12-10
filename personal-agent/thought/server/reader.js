/**
 * Train of Thought: reading one page. The only place that knows which model
 * reads, and how to ask it. Swapping to another provider means changing
 * this file alone: it takes the page as a PNG data URL plus the text of its
 * text elements, and returns { readable, title, points, tags }.
 *
 * Workers AI, through the AI binding: it runs on Cloudflare's own network,
 * so it needs no key and no region.
 */

export const MODEL = "@cf/qwen/qwen3.8-27b";

const PROMPT = `You read one page of someone's notes: a picture of the page (handwriting, sketches, maybe a photo of paper notes) and the typed text on it, if any. Summarize only what is on the page.

Reply with JSON only, in this shape:
{"readable": true, "title": "...", "points": ["...", "..."], "tags": ["...", "..."]}

Rules:
- Invent nothing. Every point must come from what is written or drawn on the page.
- Write in the language the page is written in. If the page mixes Chinese and English, keep the mix as it is written; do not translate.
- title: short, at most 8 words or 16 Chinese characters, no quotes, no date.
- points: 3 to 5 key points, each one short line. If the page holds fewer ideas, give fewer rather than pad.
- tags: 2 to 5 short topic tags, no # sign.
- If the page is empty, only scribbles or doodles with no words, or you cannot read it, reply {"readable": false, "title": "", "points": [], "tags": []}.`;

/** The first JSON object in a reply, even if the model wrapped it in prose or a code fence. */
function firstObject(text) {
  const s = String(text || "");
  try { return JSON.parse(s); } catch (e) {}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {} }
  throw new Error("The model did not answer in JSON.");
}

export async function readPage(env, { image, texts }) {
  const typed = (texts || []).filter(Boolean).join("\n").slice(0, 4000);
  const r = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: PROMPT },
      { role: "user", content: [
        { type: "text", text: typed ? `Typed text on the page:\n${typed}` : "There is no typed text on this page." },
        { type: "image_url", image_url: { url: image } }
      ] }
    ],
    response_format: { type: "json_object" },
    reasoning_effort: "low",
    temperature: 0.2
  });
  const msg = r && r.choices && r.choices[0] && r.choices[0].message;
  const content = msg ? msg.content : r && r.response;
  return firstObject(typeof content === "string" ? content : JSON.stringify(content));
}
