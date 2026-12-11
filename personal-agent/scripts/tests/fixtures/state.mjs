/* The saved state the Launch and Calendar suites start from, made up: no
   real event, task or message. Its shape is the app's own, and its counts
   are what launch-test checks:
   - Launch: 39 Calendar items in 5 sections; 10 Sweet Spot items (6 done
     on Dec 8, then 4 to do, the first "Work email (multiple per person) and
     one row per person"); 14 Train of Thought items (1 done Dec 8, 5 done
     Dec 9, 8 to do). 63 in all.
   - Four events around the day of the run, two of them highlights.
   - A Key Materials page (canvas c1795812602618608) with one paragraph.
   - A Calendar chat of 29 messages, each reply the cat and raccoon one.
   Usage: node state.mjs <user id> > state.sql */
const user = process.argv[2] || "u-test-0001";
const SS = "🏹 Sweet Spot", TT = "🚂 Train of Thought", BUILD = "Build with Claude Code";
let id = 1796000000000000;
const launch = [];
const sections = ["Setup", "Calendar", "Chat", "Polish", "Ship"];
for (let i = 0; i < 39; i++) {
  const done = i % 3 !== 2;
  launch.push({ id: id++, group: sections[Math.floor(i / 8)], text: `Calendar item ${i + 1}`, done, ...(done ? { doneAt: "2026-12-0" + (1 + (i % 7)) } : {}) });
}
for (let i = 0; i < 6; i++) launch.push({ id: id++, group: BUILD, text: `Sweet Spot done ${i + 1}`, done: true, agent: SS, doneAt: "2026-12-08" });
["Work email (multiple per person) and one row per person", "Sweet Spot to do 2", "Sweet Spot to do 3", "Sweet Spot to do 4"]
  .forEach((text) => launch.push({ id: id++, group: BUILD, text, done: false, agent: SS }));
launch.push({ id: id++, group: BUILD, text: "Thought step 1.1", done: true, agent: TT, doneAt: "2026-12-08" });
for (let i = 2; i <= 6; i++) launch.push({ id: id++, group: BUILD, text: `Thought step 1.${i}`, done: true, agent: TT, doneAt: "2026-12-09" });
for (let i = 1; i <= 8; i++) launch.push({ id: id++, group: BUILD, text: `Thought step 2.${i}`, done: false, agent: TT });

const pair = `<span class="pair"><img class="av" src="cat.svg" alt="" width="64" height="64"><img class="av" src="raccoon.svg" alt="" width="64" height="64">Yixuan and Alex are getting closer soon</span><span class="soon">Chat opening soon. Stay tuned.</span>`;
const msgs = [{ who: "ai", text: "Tell me what is coming up, or what to change on this page. A sentence or a screenshot works." }];
for (let i = 1; i <= 14; i++) msgs.push({ who: "me", text: `Test message ${i}` }, { who: "ai", text: "Yixuan and Alex are getting closer soon. Chat opening soon. Stay tuned.", html: pair });

const state = {
  canvases: [{ id: "cal", name: "Calendar", type: "calendar" }, { id: "launch", name: "Launch", type: "tasks", agents: ["📅 A&Y Calendar", SS, TT] }, { id: "c1795812602618608", name: "Key Materials", type: "blank" }],
  active: "cal",
  /* Around the day of the run, so the Calendar ticker has highlights to show. */
  events: [-3, 2, 6, 12].map((d, i) => ({ id: i + 1, date: day(d), time: "", tmode: "none", title: `Test event ${i + 1}`, big: i % 2 === 1 })),
  msgs, seq: 100,
  settings: { name: "A&Y Agent", theme: "", themeLabel: "", weekStart: "mon", ticker: true, speed: "normal", shTime: false, showTheme: false, weekend: true },
  m3: true, m4: true, m10: true, m11: true, m12: true, m13: true, m14: true,
  fields: [], vals: {}, retired: [], iconlib: {}, iconsUsed: [], marks: [], period: {}, minds: {}, covers: [], covSeq: 0,
  tasks: { launch },
  pages: { c1795812602618608: [{ id: 1, t: "p", text: "Test page paragraph." }] }
};
function day(n) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
process.stdout.write(`DELETE FROM states; INSERT INTO states (user_id, state, updated_at) VALUES (${q(user)}, ${q(JSON.stringify(state))}, ${Date.now()});\n`);
