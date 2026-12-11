/**
 * Train of Thought: reading one page. The only place that knows which model
 * reads, and how to ask it. Swapping to another provider means changing
 * this file alone. readPage takes the page as a PNG data URL plus the text
 * of its text elements, and returns { readable, title, points, tags };
 * askPage takes the same page, its stored summary and the last turns of its
 * chat, and answers one question about it in plain text.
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

const ASK = `You answer questions about one page of someone's notes, in the chat box below that page. You get a picture of the page as it is now (handwriting, sketches, maybe photos of paper notes), the typed text on it if any, an earlier summary of the page if there is one, and the last few turns of this page's chat.

Rules:
- Answer only from what is on the page. Invent nothing: no facts, names, numbers or ideas that are not written or drawn there. If the page does not say, say that it does not.
- The picture is the page now; an earlier summary may be out of date, and the picture wins.
- Reply in the language of the question: a question in Chinese gets a Chinese answer, a question in English an English one. Quote the page's own words as they are written.
- If the page is empty, only scribbles with no words, or you cannot read it, say so in one sentence.
- Plain text, short: a few sentences or a short list with "- ". No preamble, no headings, no markdown.`;

/** One answer about the page, in plain text. */
export async function askPage(env, { image, texts, summary, history, question }) {
  const typed = (texts || []).filter(Boolean).join("\n").slice(0, 4000);
  const known = summary && summary.points && summary.points.length
    ? `Earlier summary of this page (may be out of date):\nTitle: ${summary.title}\n${summary.points.map((p) => "- " + p).join("\n")}\nTags: ${summary.tags.join(", ")}`
    : "There is no earlier summary of this page.";
  const r = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: ASK },
      ...(history || []).map((t) => ({ role: t.role === "assistant" ? "assistant" : "user", content: t.text })),
      { role: "user", content: [
        { type: "text", text: `${typed ? `Typed text on the page:\n${typed}` : "There is no typed text on this page."}\n\n${known}` },
        { type: "image_url", image_url: { url: image } },
        { type: "text", text: `Question: ${question}` }
      ] }
    ],
    reasoning_effort: "low",
    temperature: 0.2,
    max_tokens: 900
  });
  const msg = r && r.choices && r.choices[0] && r.choices[0].message;
  const content = msg ? msg.content : r && r.response;
  /* A reasoning model may still show its working; only the answer is kept. */
  const text = String(typeof content === "string" ? content : "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!text) throw new Error("The model gave no answer.");
  return text;
}

export const TIDY = `You transcribe one page of someone's handwritten notes so it can be written out neatly beside the handwriting. You get a picture of the page.

Reply with JSON only, in this shape:
{"lines": [{"text": "...", "unreadable": false}], "boxes": [{"id": "b1", "label": "..."}], "arrows": [{"from": "b1", "to": "b2", "label": ""}]}

Rules:
- lines: the handwritten text, one entry per written line, in reading order (top to bottom, left to right). Copy the words exactly as written, in the language they are written in; never translate, correct, complete or summarize.
- Only handwriting. Typed text on the page (listed with the picture) is not handwriting: leave it out. Drawings that are not writing (faces, doodles, scribbles, loose strokes and dots) are not lines either; never turn a shape into letters.
- If a line or part of a line cannot be read with confidence, do not guess: give {"text": "", "unreadable": true} for a whole line, or put [?] where an unreadable word stands.
- boxes and arrows: only for a simple diagram that is actually drawn (boxes or circles joined by arrows). Each box once, with the words written in it as its label; each arrow from one box id to another, with any words written on it as its label. Text that belongs to a box or an arrow goes there, not in lines.
- No diagram: "boxes": [] and "arrows": []. Nothing written: "lines": [].
- Invent nothing.`;

/** The page's handwriting, transcribed: lines in reading order, and any simple diagram. */
export async function readTidy(env, { image, texts }) {
  const typed = (texts || []).filter(Boolean).join("\n").slice(0, 4000);
  const r = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: TIDY },
      { role: "user", content: [
        { type: "text", text: typed ? `Typed text on the page (not handwriting, leave it out):\n${typed}` : "There is no typed text on this page." },
        { type: "image_url", image_url: { url: image } }
      ] }
    ],
    response_format: { type: "json_object" },
    reasoning_effort: "low",
    temperature: 0.1,
    max_tokens: 2000
  });
  const msg = r && r.choices && r.choices[0] && r.choices[0].message;
  const content = msg ? msg.content : r && r.response;
  return firstObject(typeof content === "string" ? content.replace(/<think>[\s\S]*?<\/think>/g, "") : JSON.stringify(content));
}

/** The account's free daily Workers AI allowance is used up (error 3036, "daily free allocation"). */
export function isQuota(e) {
  const s = String((e && (e.message || e)) || "") + " " + String((e && e.code) || "");
  return /\b3036\b|\b4006\b|daily free allocation|used up your daily|neurons? (?:limit|allocation)/i.test(s);
}
