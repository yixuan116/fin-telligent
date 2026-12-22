/* Every Launch item under the page it is about, with nothing placed by
   default. Once, on the saved state:
   - Launch gains two groups, each linked to its tab through agentTabs so
     the name shown is the tab's label: Home Base (canvas
     c1795812602618608), right after 📅 A&Y Calendar, and Launch (its own
     tab), which the page shows under its title rather than as a card.
   - Each item with no agent gets one, and only the agent field changes:
     Launch's own work goes to Launch, an item starting "Home Base:" to Home
     Base, every other one to 📅 A&Y Calendar, the group it used to be shown
     under. "Every Launch item states its group, no default" may already say
     📅 A&Y Calendar; it moves to Launch. Every other item that names an
     agent stays where it is.
   Running it again changes nothing.

   As a module: assignAgents(state) changes the state in hand and returns
   what it moved. As a script, on the live row (back it up first):
     node scripts/launch-agents.mjs <states.json from wrangler --json> <out.sql>
   writes one UPDATE that only lands if nobody saved in between. */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const CAL = "📅 A&Y Calendar", HOME = "Home Base", SELF = "Launch";
export const HOME_TAB = "c1795812602618608", SELF_TAB = "launch";
const NO_DEFAULT = "Every Launch item states its group, no default";
export const SELF_ITEMS = [
  "Launch: Section / Status, Newest / Oldest, To do first / Done first toggles",
  "Launch grouped by agent, each group with its own progress bar",
  "Launch groups as cards, reflowing with window width",
  "⭐ Creative highlight mark on Launch items",
  "⭐ count on each Launch group card",
  NO_DEFAULT
];

export function assignAgents(state) {
  const c = (state.canvases || []).find((x) => x && x.id === SELF_TAB);
  if (!c || c.type !== "tasks" || !Array.isArray(c.agents) || !c.agents.includes(CAL)) throw new Error("no Launch canvas with a 📅 A&Y Calendar group");
  if (!c.agents.includes(HOME)) c.agents.splice(c.agents.indexOf(CAL) + 1, 0, HOME);
  if (!c.agents.includes(SELF)) c.agents.push(SELF);
  c.agentTabs = { ...(c.agentTabs && typeof c.agentTabs === "object" ? c.agentTabs : {}), [HOME]: HOME_TAB, [SELF]: SELF_TAB };
  const moved = [];
  for (const t of (state.tasks && state.tasks[SELF_TAB]) || []) {
    let to = null;
    if (SELF_ITEMS.includes(t.text) && (!t.agent || (t.text === NO_DEFAULT && t.agent === CAL))) to = SELF;
    else if (!t.agent) to = String(t.text || "").startsWith("Home Base:") ? HOME : CAL;
    if (to && to !== t.agent) { moved.push({ id: t.id, text: t.text, from: t.agent || null, to }); t.agent = to; }
  }
  return moved;
}

/* Items per group as the page shows them: under the agent named, an item
   with none (before this change) under the first group. */
export function perGroup(state, { firstDefault = false } = {}) {
  const c = state.canvases.find((x) => x.id === SELF_TAB), out = {};
  for (const t of state.tasks[SELF_TAB] || []) {
    const g = c.agents.includes(t.agent) ? t.agent : firstDefault ? c.agents[0] : "未归类";
    const o = out[g] = out[g] || { items: 0, done: 0, stars: 0 };
    o.items++; if (t.done) o.done++; if (t.star) o.stars++;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [src, dst] = process.argv.slice(2);
  const row = JSON.parse(readFileSync(src, "utf8"))[0].results[0];
  const state = JSON.parse(row.state), before = perGroup(state, { firstDefault: true });
  const moved = assignAgents(state);
  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  writeFileSync(dst, `UPDATE states SET state = ${q(JSON.stringify(state))}, updated_at = ${Math.max(Date.now(), row.updated_at + 1)} WHERE user_id = ${q(row.user_id)} AND updated_at = ${row.updated_at};\n`);
  console.log(JSON.stringify({ before, after: perGroup(state), moved }, null, 1));
}
