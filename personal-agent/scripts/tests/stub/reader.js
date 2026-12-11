/* Test stub for thought/server/reader.js: run.sh puts it in the test copy of
   the app in place of the real reader, so no test ever calls the model.

   readPage: typed "FAIL" throws, "QUOTA" is the free allowance used up, no
   typed text reads as unreadable; otherwise the first typed line is the title.
   askPage: a question with FAIL throws, with QUOTA is the free allowance used
   up; TYPICAL, LIST and LONG get a long, a formatted and a very long answer;
   anything else echoes what it was given, so tests can see it.
   readTidy: typed "ZH" reads Chinese lines (one unreadable) and, as a model
   might, the typed "ZH" itself; "EN" reads English lines, a two-box diagram
   and the typed "en"; "QUOTA" is the allowance used up; "BLANK" reads nothing.
   writeCanvas: "QUOTA" is the allowance used up; 浣熊 or "DECLINE" is
   declined; "APOLOGY" and "ASCII" return a refusal and ASCII art as content; a flow like "A → B → C"
   gives one box per letter joined by arrows; "NOTHING" writes nothing;
   anything else writes two lines.
   Every result carries the stub's model, "Stub Model · Test Bench".
   Slow enough to see "Reading…". */
export const MODEL = "stub";
export const WHO = { name: "Stub Model", provider: "Test Bench" };
export const modelNow = () => ({ ...WHO });
const QUOTA_ERR = () => new Error("InferenceUpstreamError: 3036: You have used up your daily free allocation of 10,000 neurons. Please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage.");
let calls = 0, asks = 0, tidies = 0;

export async function readPage(env, { image, texts }) {
  calls++;
  await new Promise((r) => setTimeout(r, 900));
  if (!image || !image.startsWith("data:image/png;base64,")) throw new Error("no png");
  if ((texts || []).some((t) => t.includes("FAIL"))) throw new Error("stub failure");
  if ((texts || []).some((t) => t.includes("QUOTA"))) throw QUOTA_ERR();
  if (!texts || !texts.length) return { readable: false, title: "", points: [], tags: [], model: modelNow() };
  return { readable: true, title: texts[0], points: [`call ${calls}`, ...texts.slice(0, 3).map((t) => "about " + t)], tags: ["stub", "test"], png_bytes: image.length, model: modelNow() };
}

export async function askPage(env, args) {
  const text = await askText(env, args);
  return { text, model: modelNow() };
}
async function askText(env, { image, texts, summary, history, question }) {
  asks++;
  await new Promise((r) => setTimeout(r, 900));
  if (!image || !image.startsWith("data:image/png;base64,")) throw new Error("no png");
  if (question.includes("FAIL")) throw new Error("stub failure");
  if (question.includes("QUOTA")) throw QUOTA_ERR();
  if (question.includes("TYPICAL")) return "这一页的内容：\n\n要点\n- 标题（打字）：budget managment\n- 左侧一个手绘草图，像一张人脸，带一个箭头指向右侧\n- 右侧手写中文“手写”两个字\n- 中间手写数字 50 和 32\n- 底部手写“半写自动改”，旁边有一个像勾的笔画\n- 散布的打字标签：test、test2、test3\n\n标签\nbudget · 手写 · sketch · auto-correct\n\n关于那两个数字 50 和 32：页面上没有任何文字说明它们的含义，所以从这一页看不出它们代表什么。";
  if (question.includes("LIST")) return "要点：\n- **Budget** is on the page\n- second point\n- third point\n\n1. step one\n2. step two\nThat is all.";
  if (question.includes("OFFER")) return /[㐀-鿿]/.test(question) ? "可以这样写：先计划，再执行。\n要写到画布上吗？" : "It could say: plan, then ship.\nPut this on the page?";
  if (question.includes("LONG")) return "LONG-START heading line\n" + Array.from({ length: 40 }, (_, i) => "- line " + (i + 1) + ": a fairly long line of text so that it wraps on a narrow phone screen and takes room").join("\n") + "\nEND-LINE";
  const zh = /[㐀-鿿]/.test(question);
  return `${zh ? "页面上写着" : "The page says"}: ${(texts || []).join(" / ") || "(drawing only)"} | ask ${asks} | png ${image.length > 200 ? "yes" : "no"} | summary ${summary ? summary.title : "none"} | history ${history.length}`;
}

export async function readTidy(env, { image, texts }) {
  tidies++;
  await new Promise((r) => setTimeout(r, 700));
  if (!image || !image.startsWith("data:image/png;base64,")) throw new Error("no png");
  const t = (texts || []).join(" ");
  if (t.includes("QUOTA")) throw QUOTA_ERR();
  if (t.includes("BLANK")) return { lines: [], boxes: [], arrows: [], model: modelNow() };
  if (t.includes("ZH")) return { lines: [{ text: "预算会议 第" + tidies + "次", unreadable: false }, { text: "", unreadable: true }, { text: "下周 review budget", unreadable: false }, { text: "ZH" }], boxes: [], arrows: [], model: modelNow() };
  return { lines: [{ text: "Budget meeting run " + tidies }, { text: "Ship the draft" }, { text: "en" }], boxes: [{ id: "b1", label: "Plan" }, { id: "b2", label: "Ship" }], arrows: [{ from: "b1", to: "b2", label: "then" }], model: modelNow() };
}

let writes = 0;
export async function writeCanvas(env, { image, texts, history, question }) {
  writes++;
  await new Promise((r) => setTimeout(r, 700));
  if (image != null && !image.startsWith("data:image/png;base64,")) throw new Error("bad png");
  if (question.includes("QUOTA")) throw QUOTA_ERR();
  /* a picture it cannot draw: declined; and two models that misbehave, an apology and ASCII art written as content */
  if (question.includes("浣熊") || question.includes("DECLINE")) return { decline: /[㐀-鿿]/.test(question) ? "我现在只会写文字、画框和箭头，画不了图画" : "I can only write text and draw boxes and arrows, not pictures.", model: modelNow() };
  if (question.includes("APOLOGY")) return { say: "1 行文字", lines: ["抱歉，我只能写文字，没法画图片哦"], boxes: [], arrows: [], model: modelNow() };
  if (question.includes("ASCII")) return { say: "a raccoon", lines: [" /\\_/\\ ", "( o.o )", " > ^ < "], boxes: [], arrows: [], model: modelNow() };
  if (question.includes("NOTHING")) return { say: "", lines: [], boxes: [], arrows: [], model: modelNow() };
  const flow = question.match(/([A-Z])\s*(?:→|->)\s*([A-Z])(?:\s*(?:→|->)\s*([A-Z]))?/);
  const zh = /[㐀-鿿]/.test(question);
  if (flow) {
    const ids = flow.slice(1).filter(Boolean);
    return { say: zh ? `${ids.length} 个步骤的流程` : `a ${ids.length}-step flow`, lines: [],
      boxes: ids.map((l, i) => ({ id: "b" + i, label: l })), arrows: ids.slice(1).map((_, i) => ({ from: "b" + i, to: "b" + (i + 1), label: "" })), model: modelNow() };
  }
  return { say: zh ? "2 行文字" : "two lines", lines: [`Write ${writes}: ${question.slice(0, 40)}`, `empty page: ${image == null ? "yes" : "no"}`], boxes: [], arrows: [], model: modelNow() };
}

export function isQuota(e) { return /\b3036\b|daily free allocation/i.test(String(e && e.message)); }
