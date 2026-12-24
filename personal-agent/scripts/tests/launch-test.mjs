/* Launch: every item under the page it is about, nothing placed by default.
   Starts from the fixture state, the old shape (Calendar's items carry no
   agent), plus items shaped like the real ones: Launch's own six (one
   starred, one already marked 📅 A&Y Calendar), two "Home Base:" items and
   a starred Sweet Spot item. scripts/launch-agents.mjs then makes the
   one change it makes on the live state, and the page is read from there. */
import { launch } from "../cdp.mjs";
import { rmSync, readFileSync, writeFileSync } from "node:fs";
import { assignAgents, SELF_ITEMS, CAL, HOME, SELF } from "../launch-agents.mjs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799", SHOTS=process.env.PA_SHOTS||SP;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const prof=SP+"/chrome-prof-l";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
const SS="🏹 Sweet Spot",TT="🚂 Train of Thought";
/* The cards in order: Calendar, Home Base, Sweet Spot, Train of Thought. */
const lines=i=>ev(p,`[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('.tk span').length`);
const texts=i=>ev(p,`[...[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('.tk span')].map(s=>s.textContent)`);
const heads=i=>ev(p,`[...[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('h4')].map(s=>s.textContent)`);
const names=()=>ev(p,`[...document.querySelectorAll('.agrp .agn')].map(x=>x.textContent)`);
const agcs=()=>ev(p,`[...document.querySelectorAll('.agrp .agc')].map(x=>x.textContent)`);
const pc=()=>ev(p,`document.querySelector('.tasks > .pc').textContent`);
const tasksNow=()=>ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.tasks.launch)`);
const totals=L=>({items:L.length,done:L.filter(t=>t.done).length,stars:L.filter(t=>t.star).length});
let p;
const putState=async f=>ev(p,`(async()=>{const g=await (await fetch('/api/state')).json();const s=g.state;(${f})(s);const r=await fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({state:s,baseUpdatedAt:g.updatedAt,owner:g.userId})});return r.status})()`);
const putWhole=async st=>ev(p,`(async()=>{const g=await (await fetch('/api/state')).json();const r=await fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({state:${JSON.stringify(st)},baseUpdatedAt:g.updatedAt,owner:g.userId})});return r.status})()`);
const errs=`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const reopen=async()=>{await p.goto(`${B}/`);await wait(1700);await ev(p,errs);if(!(await ev(p,`!!document.querySelector('.tasks')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700)}};
try{
 p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 /* A fold kept the old way, by place: launch|0 was the Calendar group. */
 await ev(p,`localStorage.setItem('shsf-pipe','0');localStorage.setItem('shsf-tagent-shut',JSON.stringify({'launch|0':true}));localStorage.removeItem('shsf-tself-open');['shsf-tgroup','shsf-tsort','shsf-tfirst'].forEach(k=>localStorage.removeItem(k));true`);
 await p.goto(`${B}/`);await wait(1800);await ev(p,errs);

 /* ---- the old state, and the one change ---- */
 const add=[
  {text:SELF_ITEMS[0],done:true,doneAt:"2026-12-09"},{text:SELF_ITEMS[1],done:true,doneAt:"2026-12-09"},
  {text:SELF_ITEMS[2],done:true,doneAt:"2026-12-16",star:true},{text:SELF_ITEMS[3],done:true,doneAt:"2026-12-16"},
  {text:SELF_ITEMS[4],done:true,doneAt:"2026-12-21"},{text:SELF_ITEMS[5],done:false,agent:CAL},
  {text:"Home Base: sections, foldable",done:true,doneAt:"2026-12-17"},{text:"Home Base: search across all items",done:false}
 ].map((x,i)=>({id:1799100000000000+i,group:"",...x}));
 check("old state written",(await putState(`s=>{s.tasks.launch.push(...${JSON.stringify(add)});s.tasks.launch.find(t=>t.text==='Sweet Spot done 1').star=true}`))===200);
 const g0=await ev(p,`fetch('/api/state').then(r=>r.json())`);
 const L0=g0.state.tasks.launch,t0=totals(L0);
 const st1=structuredClone(g0.state),moved=assignAgents(st1);
 check("the change: every item without an agent gets one, plus the one marked Calendar",moved.length===L0.filter(t=>!t.agent).length+1&&moved.every(m=>m.to),moved.length);
 check("again: changes nothing",assignAgents(structuredClone(st1)).length===0);
 const same=st1.tasks.launch.every((t,i)=>{const a={...t},o={...L0[i]};delete a.agent;delete o.agent;return JSON.stringify(a)===JSON.stringify(o)});
 check("only the agent field changed: text, done, dates, stars and sections the same, in the same order",same&&st1.tasks.launch.length===L0.length);
 check("items naming another agent stay where they were",L0.filter(t=>t.agent&&t.agent!==CAL).every(t=>st1.tasks.launch.find(x=>x.id===t.id).agent===t.agent));
 check("saved",(await putWhole(st1))===200);
 await reopen();
 const L1=await tasksNow();
 check("items, done and stars: the same totals before and after",JSON.stringify(totals(L1))===JSON.stringify(t0),{before:t0,after:totals(L1)});
 const lc=(await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.canvases.find(c=>c.id==='launch'))`));
 check("no item is left without an agent, every one a group the page knows",L1.every(t=>t.agent&&lc.agents.includes(t.agent)),L1.filter(t=>!t.agent));
 check("two new groups, linked to their tabs, Home Base right after Calendar",JSON.stringify(lc.agents)===JSON.stringify([CAL,HOME,SS,TT,SELF])&&lc.agentTabs[HOME]==="c1795812602618608"&&lc.agentTabs[SELF]==="launch",lc);
 const by=a=>L1.filter(t=>t.agent===a);
 check("Launch's six, Home Base's two, Calendar's 39",by(SELF).length===6&&by(HOME).length===2&&by(CAL).length===39&&by(SELF).some(t=>t.text===SELF_ITEMS[5]),{s:by(SELF).length,h:by(HOME).length,c:by(CAL).length});

 /* ---- the page ---- */
 check("cards: Calendar, Home Base (the tab's label), Sweet Spot, Train of Thought; no Launch card",JSON.stringify(await names())===JSON.stringify([CAL,"Key Materials",SS,TT]),await names());
 check("the old fold by place is read once by name: Calendar stays folded",await ev(p,`document.querySelectorAll('.agrp')[0].classList.contains('agshut')&&JSON.stringify(JSON.parse(localStorage.getItem('shsf-tagent-shut')))===JSON.stringify({'launch|📅 A&Y Calendar':true})`),await ev(p,`localStorage.getItem('shsf-tagent-shut')`));
 await p.clickOn(`.agrp [data-agt="${CAL}"]`);await wait(300);
 const tsh=()=>ev(p,`(()=>{const h=document.querySelector('.tasks .tsh'),s=h.querySelector('.tsst'),t=h.querySelector('.tself'),a=t.getBoundingClientRect(),b=s&&s.getBoundingClientRect();return {title:t.textContent,star:s&&s.textContent,beside:!!b&&Math.abs(b.bottom-a.bottom)<12&&b.left>a.right,open:!!document.querySelector('.tselfb'),exp:t.getAttribute('aria-expanded'),own:[...document.querySelectorAll('.tselfb .tk span')].map(x=>x.textContent)}})()`);
 let ts=await tsh();
 check("⭐ 1 shows beside the Launch title, from Launch's own items",ts.title==="Launch"&&ts.star==="⭐ 1"&&ts.beside,ts);
 check("Launch's own items are folded by default",!ts.open&&ts.exp==="false",ts);
 const c0=await agcs();
 check("the Sweet Spot card shows ⭐ 1, Calendar and the others none",/ · ⭐ 1$/.test(c0[2])&&[0,1,3].every(i=>!/⭐/.test(c0[i])),c0);
 check("the line under the title covers every item: N of M done · ⭐ 2",(await pc())===`${t0.done} of ${t0.items} done · ⭐ 2`,await pc());
 check("Calendar holds its 39 and its sections, nothing else",(await lines(0))===39&&JSON.stringify(await heads(0))===JSON.stringify(["Setup","Calendar","Chat","Polish","Ship"])&&!(await texts(0)).includes(SELF_ITEMS[5]),await heads(0));
 check("Home Base holds its two",(await ev(p,`[...document.querySelectorAll('.agrp')][1].querySelector('.agc').textContent`))==="1 of 2 done"&&(await texts(1)).every(x=>x.startsWith("Home Base:")));
 check("Train of Thought: one section, 8 to do then 6 done, Dec 8 once, Dec 9 five times",JSON.stringify(await heads(3))===JSON.stringify(["Build with Claude Code"])&&(await ev(p,`[...document.querySelectorAll('.agrp')][3].querySelector('.agc').textContent`))==='6 of 14 done'&&JSON.stringify(await ev(p,`[...[...document.querySelectorAll('.agrp')][3].querySelectorAll('.tk.done .dd')].map(d=>d.textContent).sort()`))===JSON.stringify(["Dec 8","Dec 9","Dec 9","Dec 9","Dec 9","Dec 9"]));
 check("Sweet Spot: 4 to do first then 6 done, its own bar",(await texts(2))[0]==="Work email (multiple per person) and one row per person"&&await ev(p,`[...document.querySelectorAll('.agrp')][2].querySelector('.prog i').style.width==='60%'`));
 check("no 未归类 card while nothing is unfiled",!(await names()).includes("未归类"));
 /* the title unfolds Launch's own items, a second click folds them */
 await p.clickOn('.tasks .tsh .tself');await wait(300);ts=await tsh();
 const own=by(SELF).map(t=>t.text);
 check("clicking the title unfolds Launch's own items, under the count line, above the cards",ts.open&&ts.exp==="true"&&ts.own.length===6&&own.every(x=>ts.own.some(y=>y.startsWith(x)))&&await ev(p,`(()=>{const o=document.querySelector('.tselfb').getBoundingClientRect(),c=document.querySelector('.tasks > .pc').getBoundingClientRect(),g=document.querySelector('.aggrid').getBoundingClientRect();return o.top>=c.bottom-1&&o.bottom<=g.top+1})()`),ts);
 check("in the usual list: To do first, then Done, the ⭐ on its item",await ev(p,`(()=>{const l=[...document.querySelectorAll('.tselfb .tk')];return !l[0].classList.contains('done')&&l.slice(1).every(x=>x.classList.contains('done'))&&l.filter(x=>x.querySelector('.sm')).length===1})()`));
 await reopen();
 check("open stays open on a reload",(await tsh()).open);
 await p.clickOn('.tasks .tsh .tsst');await wait(300);
 check("a second click, here on the ⭐, folds them",!(await tsh()).open);
 await p.clickOn('.tasks .tsh .tself');await wait(300);
 /* + Task always saves its group */
 await p.clickOn(`.addtk[data-agent="${SELF}"]`);await ev(p,`document.activeElement.value='zz test self';true`);await p.key("Enter");await wait(400);
 await p.clickOn(`.addtk[data-agent="${SS}"]`);await ev(p,`document.activeElement.value='zz test ss';true`);await p.key("Enter");await wait(400);
 await p.clickOn(`.addtk[data-agent="${CAL}"]`);await ev(p,`document.activeElement.value='zz test cal';true`);await p.key("Enter");await wait(2500);
 let s2=await tasksNow();
 const zs=s2.find(t=>t.text==='zz test self'),za=s2.find(t=>t.text==='zz test ss'),zc=s2.find(t=>t.text==='zz test cal');
 check("+ Task saves the group it is typed in: Launch, Sweet Spot and Calendar alike",zs?.agent===SELF&&za?.agent===SS&&zc?.agent===CAL&&(await texts(0)).includes('zz test cal')&&(await texts(2)).includes('zz test ss')&&(await tsh()).own.includes('zz test self'),{zs,za,zc});
 for(const t of [zs,za,zc]){await p.clickOn(`[data-rmtk="${t.id}"]`);await wait(400)}
 await wait(2500);
 check("test items removed again",JSON.stringify(totals(await tasksNow()))===JSON.stringify(t0));
 await p.clickOn('.tasks .tsh .tself');await wait(300);
 /* toggles inside each group, and in Launch's own */
 await p.clickOn('[data-tg=status]');await wait(300);
 check("Status works in each group",JSON.stringify(await heads(0))==='["To do","Done"]'&&JSON.stringify(await heads(2))==='["To do","Done"]');
 await p.clickOn('[data-tf=done]');await wait(300);
 check("Done first works in each group",JSON.stringify(await heads(2))==='["Done","To do"]'&&JSON.stringify(await heads(0))==='["Done","To do"]');
 await p.clickOn('[data-tg=section]');await wait(300);
 const n1=await texts(2);await p.clickOn('[data-ts=oldest]');await wait(300);const o1=await texts(2);
 check("Oldest reverses within the group",JSON.stringify(o1)!==JSON.stringify(n1)&&o1.length===10,{n1,o1});
 await p.clickOn('[data-ts=newest]');await wait(200);await p.clickOn('[data-tf=todo]');await wait(200);
 /* collapse, by name */
 await p.clickOn(`.agrp [data-agt="${SS}"]`);await wait(300);
 check("a group collapses",await ev(p,`(()=>{const g=document.querySelectorAll('.agrp');return g[2].classList.contains('agshut')&&!g[2].querySelector('.tk')&&g[0].querySelectorAll('.tk').length===39})()`));
 await reopen();
 check("collapsed state remembered on reload",await ev(p,`document.querySelectorAll('.agrp')[2].classList.contains('agshut')&&!document.querySelectorAll('.agrp')[0].classList.contains('agshut')`));
 await p.clickOn(`.agrp [data-agt="${SS}"]`);await wait(300);

 /* ---- an item without a valid agent: a last card, 未归类 ---- */
 check("fixture: an item with no agent and one with an unknown agent",(await putState(`s=>{s.tasks.launch.push({id:1799200000000001,group:"",text:"zz no agent",done:false},{id:1799200000000002,group:"",text:"zz gone agent",done:true,doneAt:"2026-12-20",agent:"🧪 gone",star:true})}`))===200);
 await reopen();
 let nm=await names();
 check("they show in a last card named 未归类",nm.at(-1)==="未归类"&&nm.length===5&&JSON.stringify(await texts(4))===JSON.stringify(["zz no agent","zz gone agent⭐"]),{nm,t:await texts(4)});
 const cu=await agcs();
 check("and are counted there only: 未归类 1 of 2 done · ⭐ 1, Calendar unchanged with no ⭐",cu[4]==="1 of 2 done · ⭐ 1"&&cu[0]==="26 of 39 done"&&!(await texts(0)).some(x=>/^zz /.test(x)),cu);
 check("未归类 offers no + Task, since an add must name a group",await ev(p,`![...document.querySelectorAll('.agrp')][4].querySelector('.addtk')`));
 check("the line under the title still covers every item",(await pc())===`${t0.done+1} of ${t0.items+2} done · ⭐ 3`,await pc());
 check("fixture removed",(await putState(`s=>{s.tasks.launch=s.tasks.launch.filter(t=>!/^zz /.test(t.text))}`))===200);
 await reopen();
 check("an empty 未归类 is hidden",!(await names()).includes("未归类"));

 /* ---- a group's name is its tab's label ---- */
 check("fixture: the Home Base tab renamed",(await putState(`s=>{s.canvases.find(c=>c.id==='c1795812602618608').name='🏠 Renamed Home'}`))===200);
 await reopen();
 check("renaming a tab renames its group, and the stored group stays",(await names())[1]==="🏠 Renamed Home"&&await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.canvases.find(c=>c.id==='launch').agents.includes('Home Base')&&!JSON.stringify(d.state.canvases.find(c=>c.id==='launch')).includes('Renamed'))`),await names());
 check("Launch renamed: its title follows, and its own items are still its own",(await putState(`s=>{s.canvases.find(c=>c.id==='launch').name='Launch pad'}`))===200&&(await (async()=>{await reopen();const t=await tsh();return t.title==="Launch pad"&&t.star==="⭐ 1"&&!(await names()).includes("Launch pad")})()));
 await putState(`s=>{s.canvases.find(c=>c.id==='launch').name='Launch';s.canvases.find(c=>c.id==='c1795812602618608').name='Key Materials'}`);

 /* ---- other canvases ---- */
 await reopen();
 await p.clickOn('#tabs .tab[data-id="c1795812602618608"]');await wait(600);
 check("Key Materials page unaffected",await ev(p,`!!document.querySelector('#canvas .page')&&!document.querySelector('.agrp')`));
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(600);
 check("Calendar renders",await ev(p,`document.querySelectorAll('#canvas .day').length>=28`));

 /* ---- cards and widths ----
    One empty group added to this LOCAL test state for the run, so five
    folded cards can show one row at 1440px, then 3 + 2 at 900px. */
 const agents0=lc.agents;
 check("test group added",(await putState(`s=>{s.canvases.find(c=>c.id==='launch').agents.push('🧪 Test five')}`))===200);
 await ev(p,`localStorage.setItem('shsf-tagent-shut',JSON.stringify(Object.fromEntries(${JSON.stringify([CAL,HOME,SS,TT,"🧪 Test five"])}.map(a=>['launch|'+a,true]))));true`);
 const cards=()=>ev(p,`(()=>{const g=document.querySelector('.aggrid'),gr=g.getBoundingClientRect();const c=[...g.querySelectorAll('.agrp')].map(x=>{const r=x.getBoundingClientRect(),e=x.querySelector('.agc');return {shut:x.classList.contains('agshut'),top:Math.round(r.top),bottom:Math.round(r.bottom),left:Math.round(r.left),w:Math.round(r.width),h:Math.round(r.height),tk:x.querySelectorAll('.tk').length,name:x.querySelector('.agn').textContent,count:e.textContent,lh:Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight||16)),bar:!!x.querySelector('.prog i'),barColor:getComputedStyle(x.querySelector('.prog i')).backgroundColor,over:x.scrollWidth>x.clientWidth+1}});const h=document.querySelector('.tasks .tsh').getBoundingClientRect();return {gw:Math.round(gr.width),gl:Math.round(gr.left),c,sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,canvasOver:(()=>{const v=document.getElementById('canvas');return v.scrollWidth>v.clientWidth})(),titleRight:Math.round(h.right),ownOver:[...document.querySelectorAll('.tselfb .tk')].some(x=>x.getBoundingClientRect().right>document.documentElement.clientWidth+1)}})()`);
 const rows=c=>new Set(c.c.filter(x=>x.shut).map(x=>x.top)).size;
 const at=async(w,h,mobile)=>{await p.emulate({width:w,height:h,dpr:mobile?2:1,mobile});await reopen();return cards()};
 let k=await at(1440,900,false);
 check("1440px: five folded cards, each with name, bar and count, Calendar first",k.c.length===5&&k.c.every(x=>x.shut&&x.bar&&x.tk===0&&/^\d+ of \d+ done( · ⭐ \d+)?$/.test(x.count))&&k.c[0].name===CAL,k);
 check("1440px: all cards in one row, one height, counts on one line",rows(k)===1&&k.c.every(x=>x.h===k.c[0].h&&x.lh===1),k);
 check("1440px: the bar keeps the page's blue",k.c.every(x=>x.barColor===k.c[0].barColor)&&(await ev(p,`(()=>{const d=document.createElement('i');d.style.color='var(--blue)';document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c})()`))===k.c[0].barColor);
 check("1440px: the card stars and Launch's own add up to the total",k.c.reduce((a,x)=>a+(+(x.count.match(/⭐ (\d+)/)||[0,0])[1]),0)+1===2&&/ · ⭐ 2$/.test(await pc()));
 check("1440px: toggles and overall count as they were",await ev(p,`!!document.querySelector('.tasks [data-tg=section]')&&!!document.querySelector('.tasks [data-tf=todo]')&&!!document.querySelector('.tasks [data-ts=newest]')&&/^[0-9]+ of [0-9]+ done · ⭐ 2$/.test(document.querySelector('.tasks > .pc').textContent)`));
 check("1440px: nothing overflows",k.sw<=k.cw&&!k.canvasOver&&!k.c.some(x=>x.over),k);
 await p.shot(`${SHOTS}/launch-1440-folded.png`);
 await p.clickOn('.tasks .tsh .tself');await wait(400);k=await cards();
 check("1440px, Launch's own open: nothing overflows, the cards still one row",k.sw<=k.cw&&!k.canvasOver&&!k.ownOver&&rows(k)===1,k);
 await p.shot(`${SHOTS}/launch-1440-own.png`);
 await p.clickOn('.tasks .tsh .tself');await wait(300);
 k=await at(900,900,false);
 check("900px: the cards wrap, 3 then 2, nothing overflows",rows(k)===2&&k.c.filter(x=>x.top===k.c[0].top).length===3&&k.sw<=k.cw&&!k.canvasOver,k);
 k=await at(390,844,true);
 check("390px: one card per row, full width",rows(k)===5&&k.c.every(x=>x.w===k.gw),k);
 check("390px: nothing overflows sideways, the ⭐ beside the title",k.sw<=390&&!k.canvasOver&&!k.c.some(x=>x.over)&&k.titleRight<=390&&(await tsh()).star==="⭐ 1",k);
 await p.shot(`${SHOTS}/launch-390-folded.png`);
 await p.clickOn('.tasks .tsh .tself');await wait(400);k=await cards();
 check("390px, Launch's own open: nothing overflows",k.sw<=390&&!k.canvasOver&&!k.ownOver,k);
 await p.shot(`${SHOTS}/launch-390-own.png`);
 await p.clickOn('.tasks .tsh .tself');await wait(300);
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await reopen();
 await p.clickOn(`.agrp [data-agt="${TT}"]`);await wait(500);k=await cards();
 const open=k.c[3],rest=k.c.filter((_,i)=>i!==3);
 check("a click on a card opens its items, full width below the cards",!open.shut&&open.tk===14&&open.name===TT&&open.w===k.gw&&open.left===k.gl&&open.top>=Math.max(...rest.map(x=>x.bottom)),open);
 await p.clickOn(`.agrp [data-agt="${TT}"]`);await wait(500);k=await cards();
 check("a second click folds it back to a card",k.c.every(x=>x.shut&&x.tk===0)&&rows(k)===1,k);
 check("test group removed, the list as before",(await putState(`s=>{s.canvases.find(c=>c.id==='launch').agents=${JSON.stringify(agents0)}}`))===200);

 /* ---- a highlight: ⭐ on an item, the counts follow ---- */
 await ev(p,`localStorage.setItem('shsf-tagent-shut','{}');true`);await reopen();
 const SNAME="zz highlight in Calendar";
 await p.clickOn(`.addtk[data-agent="${CAL}"]`);await ev(p,`document.activeElement.value=${JSON.stringify(SNAME)};true`);await p.key("Enter");await wait(600);
 const sline=()=>ev(p,`(()=>{const x=[...[...document.querySelectorAll('.agrp')][0].querySelectorAll('.tk')].find(e=>e.querySelector('span').textContent.startsWith(${JSON.stringify(SNAME)}));if(!x)return null;const b=x.querySelector('.st');return {text:x.querySelector('span').textContent,star:!!x.querySelector('.sm'),pressed:b.getAttribute('aria-pressed'),glyph:b.textContent,op:getComputedStyle(b).opacity,id:b.dataset.sttk,next:!!(b.nextElementSibling&&b.nextElementSibling.classList.contains('x')),color:getComputedStyle(b).color}})()`);
 let sl=await sline();
 check("star: off by default, a muted toggle next to Remove, shown only on hover",sl&&!sl.star&&sl.pressed==="false"&&sl.glyph==="☆"&&sl.next&&await ev(p,`(()=>{const o=[...document.querySelectorAll('.tk:not(:hover) .st')];return o.length>30&&o.every(b=>getComputedStyle(b).opacity==='0')})()`),sl);
 check("star: toggle in the page's muted colour",sl.color===(await ev(p,`(()=>{const d=document.createElement('i');d.style.color='var(--soft)';document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c})()`)));
 await p.clickOn(`[data-sttk="${sl.id}"]`);await wait(400);sl=await sline();
 check("star: a click marks it; Calendar's card ⭐ 1, the total ⭐ 3, Launch's own still ⭐ 1",sl.star&&sl.text===SNAME+"⭐"&&sl.glyph==="★"&&/ · ⭐ 1$/.test((await agcs())[0])&&/ · ⭐ 3$/.test(await pc())&&(await tsh()).star==="⭐ 1",[await agcs(),await pc()]);
 await wait(2500);await reopen();
 sl=await sline();
 check("star: survives a reload",sl&&sl.star&&/ · ⭐ 3$/.test(await pc()));
 await p.emulate({width:390,height:844});await wait(500);sl=await sline();
 check("phone: the star toggle shows without hover",sl&&sl.op==="1",sl);
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(400);
 await p.clickOn(`[data-sttk="${sl.id}"]`);await wait(400);
 check("star: a second click takes it off, the counts drop back",!(await sline()).star&&!/⭐/.test((await agcs())[0])&&/ · ⭐ 2$/.test(await pc()));
 await p.clickOn(`[data-rmtk="${sl.id}"]`);await wait(2800);
 check("star: test item removed, totals as before",JSON.stringify(totals(await tasksNow()))===JSON.stringify(t0));

 /* ---- the total ⭐ under the bar opens every starred item, with its topic ----
    Three starred fixture items join Launch's own and Sweet Spot's: one in
    Calendar and one in Sweet Spot done the same day (the later one added
    second), and one in Home Base not done yet, its text long. */
 {
  const LONG="zz star home open, a long line that has to wrap rather than be cut: "+"wordwithoutanybreaksatall".repeat(4)+" and then some more words after it";
  const FX=[{id:1799300000000001,group:"",text:"zz star cal Dec 20",done:true,doneAt:"2026-12-20",star:true,agent:CAL},
   {id:1799300000000002,group:"",text:"zz star ss Dec 20, added later",done:true,doneAt:"2026-12-20",star:true,agent:SS},
   {id:1799300000000003,group:"",text:LONG,done:false,star:true,agent:HOME}];
  check("starred list: fixture written",(await putState(`s=>{s.tasks.launch.push(...${JSON.stringify(FX)})}`))===200);
  await ev(p,`localStorage.setItem('shsf-tagent-shut','{}');true`);await p.emulate({width:1440,height:900,dpr:1,mobile:false});await reopen();
  const stl=()=>ev(p,`(()=>{const b=document.querySelector('.tasks > .pc .pcst'),l=document.querySelector('.tasks > .stl');return {btn:!!b&&b.tagName==='BUTTON',exp:b&&b.getAttribute('aria-expanded'),n:b?+(b.textContent.match(/⭐ (\\d+)/)||[0,0])[1]:0,
   rows:l?[...l.querySelectorAll('.str')].map(r=>({star:r.firstElementChild.textContent,text:r.querySelector('.stt').textContent,topic:r.querySelector('.stg')?.textContent,date:r.querySelector('.std')?.textContent||''})):null,
   afterPc:!!l&&l.previousElementSibling===document.querySelector('.tasks > .pc'),beforeTsw:!!l&&!!(l.compareDocumentPosition(document.querySelector('.tasks > .tsw'))&Node.DOCUMENT_POSITION_FOLLOWING),own:!!document.querySelector('.tselfb'),pc:document.querySelector('.tasks > .pc').textContent}})()`);
  /* What the list should say, worked out here from the saved items. */
  const want=async()=>{const st=(await ev(p,`fetch('/api/state').then(r=>r.json())`)).state,L=st.tasks.launch,lc2=st.canvases.find(c=>c.id==='launch');
   const name=a=>{const id=(lc2.agentTabs||{})[a];const c=id&&st.canvases.find(x=>x.id===id);return c?c.name:a};
   const fmt=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',{month:'short',day:'numeric'})};
   return L.map((t,i)=>({t,i})).filter(x=>x.t.star).sort((a,b)=>{const x=a.t.done?(a.t.doneAt||''):'~',y=b.t.done?(b.t.doneAt||''):'~';return x!==y?(y>x?1:-1):b.i-a.i})
    .map(({t})=>({star:"⭐",text:t.text,topic:lc2.agents.includes(t.agent)?name(t.agent):"未归类",date:t.done&&t.doneAt?fmt(t.doneAt):""}))};
  let q=await stl(),w=await want();
  check("starred list: folded on load, the ⭐ N a real button, aria-expanded false, the line's words as they were",q.btn&&q.exp==="false"&&q.rows===null&&q.n===w.length&&w.length===5&&new RegExp(`^\\d+ of \\d+ done · ⭐ ${w.length}$`).test(q.pc),{q,w:w.length});
  const look=await ev(p,`(()=>{const b=document.querySelector('.tasks > .pc .pcst'),pc=b.parentElement,cs=getComputedStyle(b),ps=getComputedStyle(pc),r=b.getBoundingClientRect(),h0=pc.getBoundingClientRect().height,x=r.left+r.width/2,y=r.top+r.height/2;
   const hit=d=>document.elementFromPoint(x,y+d)===b;const cl=pc.cloneNode(true);cl.querySelector('.pcst').replaceWith(document.createTextNode(b.textContent));pc.after(cl);const h1=cl.getBoundingClientRect().height,w1=cl.textContent;cl.remove();
   b.focus();return {cursor:cs.cursor,font:cs.fontSize===ps.fontSize&&cs.fontFamily===ps.fontFamily&&cs.color===ps.color,bg:cs.backgroundColor,border:cs.borderTopWidth,tall:hit(-19)&&hit(19)&&hit(0),same:h0===h1,focus:document.activeElement===b,tab:b.tabIndex}})()`);
  check("starred list: the button looks as the words did (font, grey, no border or fill), cursor pointer, keyboard focus, a tap area 40px tall that moves nothing",look.cursor==="pointer"&&look.font&&look.border==="0px"&&/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg)&&look.tall&&look.same&&look.focus&&look.tab===0,look);
  await p.clickOn('.tasks > .pc .pcst');await wait(400);q=await stl();
  check("starred list: a click unfolds as many rows as the number says, directly under the line, above the Section / Status toggles, Launch's own items still folded",q.exp==="true"&&q.rows&&q.rows.length===q.n&&q.afterPc&&q.beforeTsw&&!q.own,q);
  check("starred list: each row ⭐, its text, its topic and its done date, newest first, the one not done yet on top with no date",JSON.stringify(q.rows)===JSON.stringify(w)&&q.rows[0].text===LONG&&q.rows[0].date===""&&q.rows[1].text==="zz star ss Dec 20, added later"&&q.rows[2].text==="zz star cal Dec 20"&&q.rows[1].date==="Dec 20",{rows:q.rows,w});
  check("starred list: topics from the group names, Launch's own as Launch, Calendar, Sweet Spot and the linked Home Base tab's label",["Launch",CAL,SS,"Key Materials"].every(t=>q.rows.some(r=>r.topic===t))&&q.rows.find(r=>r.text===SELF_ITEMS[2])?.topic==="Launch",q.rows.map(r=>[r.text.slice(0,24),r.topic]));
  await p.clickOn('.tasks > .pc .pcst');await wait(300);q=await stl();
  check("starred list: a second click folds it",q.exp==="false"&&q.rows===null,q);
  await ev(p,`document.querySelector('.tasks > .pc .pcst').focus();true`);await p.key("Enter",{text:"\r"});await wait(300);q=await stl();
  check("starred list: Enter on the focused button unfolds it, the focus stays on it",q.exp==="true"&&q.rows&&q.rows.length===5&&await ev(p,`document.activeElement===document.querySelector('.tasks > .pc .pcst')`),q.exp);
  /* Turning a star off in a card: its row goes, the number drops, the list stays open. */
  await p.clickOn(`[data-sttk="1799300000000002"]`);await wait(500);q=await stl();
  check("starred list: a star turned off removes its row and lowers the number at once",q.exp==="true"&&q.n===4&&q.rows.length===4&&!q.rows.some(r=>r.text.startsWith("zz star ss"))&&/ · ⭐ 4$/.test(q.pc),q);
  await p.clickOn(`[data-sttk="1799300000000002"]`);await wait(500);q=await stl();
  check("starred list: and turned on again, back in its place",q.n===5&&q.rows[1].text==="zz star ss Dec 20, added later",q.rows&&q.rows.map(r=>r.text.slice(0,20)));
  /* The ⭐ beside the title: still only Launch's own items. */
  await p.clickOn('.tasks > .pc .pcst');await wait(300);
  await p.clickOn('.tasks .tsh .tsst');await wait(400);q=await stl();
  check("the ⭐ beside the title still unfolds only Launch's own items, not the starred list",q.own&&q.rows===null&&q.exp==="false"&&(await tsh()).star==="⭐ 1",q);
  await p.clickOn('.tasks .tsh .tsst');await wait(300);
  /* Widths, with the list open. */
  const geo=()=>ev(p,`(()=>{const l=document.querySelector('.tasks > .stl'),c=document.querySelector('#canvas'),cr=c.getBoundingClientRect();const rs=[...l.querySelectorAll('.str')].map(r=>{const t=r.querySelector('.stt'),m=r.querySelector('.stg'),rr=r.getBoundingClientRect(),tr=t.getBoundingClientRect(),mr=m.getBoundingClientRect();
    return {over:rr.right>cr.right+0.5||rr.left<cr.left-0.5,cut:t.scrollWidth>t.clientWidth+1||getComputedStyle(t).textOverflow==='ellipsis',h:tr.height,under:mr.top>=tr.bottom-1,same:Math.abs(mr.top-tr.top)<8,msz:getComputedStyle(m).fontSize,tsz:getComputedStyle(t).fontSize}});
    return {sw:document.documentElement.scrollWidth,iw:innerWidth,rs}})()`);
  for(const [W,H,mob] of [[1440,900,false],[390,844,true]]){
   await p.emulate({width:W,height:H,dpr:mob?2:1,mobile:mob});await reopen();
   q=await stl();check(`${W}px starred list: folded on load again`,q.rows===null&&q.exp==="false");
   await p.clickOn('.tasks > .pc .pcst');await wait(400);
   const g=await geo();
   check(`${W}px starred list: nothing overflows, the long text wraps and is never cut`,g.sw<=g.iw&&!g.rs.some(r=>r.over||r.cut)&&g.rs[0].h>1.5*g.rs[1].h,g);
   check(`${W}px starred list: topic and date in small text, ${mob?"under the item's text":"on the item's line, after its text"}`,g.rs.every(r=>parseFloat(r.msz)<parseFloat(r.tsz))&&(mob?g.rs.every(r=>r.under):g.rs.slice(1).every(r=>r.same)),g.rs);
   await p.eval(`document.querySelector('.tasks > .stl').scrollIntoView({block:'start'});window.scrollBy(0,-120);document.querySelectorAll('#canvas,#canvas *').forEach(e=>{if(e.scrollHeight>e.clientHeight&&e.scrollTop>0&&e.contains(document.querySelector('.stl')))e.scrollTop=Math.max(0,e.scrollTop-140)});true`);await wait(200);
   await p.shot(`${SHOTS}/launch-starred-${W}.png`);
  }
  await p.emulate({width:1440,height:900,dpr:1,mobile:false});
  /* A tab renamed in the fixture: its topic follows. */
  check("starred list: fixture, the Home Base tab renamed",(await putState(`s=>{s.canvases.find(c=>c.id==='c1795812602618608').name='🏠 Starred Home'}`))===200);
  await reopen();await p.clickOn('.tasks > .pc .pcst');await wait(400);q=await stl();
  check("starred list: renaming a tab renames the topic",q.rows&&q.rows[0].topic==="🏠 Starred Home"&&JSON.stringify(q.rows)===JSON.stringify(await want()),q.rows&&q.rows.map(r=>r.topic));
  check("starred list: nothing of it stored",!JSON.stringify(await ev(p,`({...localStorage})`)).includes('pcst')&&!/starsOpen|stl/.test(JSON.stringify((await ev(p,`fetch('/api/state').then(r=>r.json())`)).state.canvases.find(c=>c.id==='launch'))));
  check("starred list: fixture removed, the tab named as before",(await putState(`s=>{s.tasks.launch=s.tasks.launch.filter(t=>!/^zz star/.test(t.text));s.canvases.find(c=>c.id==='c1795812602618608').name='Key Materials'}`))===200&&JSON.stringify(totals(await tasksNow()))===JSON.stringify(t0));
  await reopen();
 }

 /* ---- a module's tab: the 🪄 group reads that tab's label ----
    Train of Thought points at a tab that is not there and keeps its stored
    name; Sweet Spot has no link at all. */
 {
  const cur=await ev(p,`fetch('/api/state').then(r=>r.json())`);
  const st=cur.state,LC=st.canvases.find(c=>c.id==='launch');
  LC.agents=[...LC.agents,"🪄"];LC.agentTabs={...LC.agentTabs,"🪄":"__gesture","🚂 Train of Thought":"__gone"};
  st.tasks.launch.push({id:1799000000000001,group:"",text:"Gesture test step",done:true,agent:"🪄",doneAt:"2026-12-16"});
  check("link: test state written",(await putWhole(st))===200);
 }
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.__puts=0;const f0=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/state')&&o&&o.method==='PUT')__puts++;return f0(u,o)};true`);
 if(!(await ev(p,`!!document.querySelector('.tasks')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(900)}
 const GT="🪄 It’s hard to explain";
 nm=await names();
 check("link: the 🪄 group reads the 🪄 tab's label",nm[4]===GT&&await ev(p,`document.querySelector('[data-gesture]')?.textContent.replace(/\\s+/g,' ').trim()===${JSON.stringify(GT)}`),nm);
 check("link: no link, or a link to a tab that is gone, shows the stored name",JSON.stringify(nm.slice(0,4))===JSON.stringify([CAL,"Key Materials",SS,TT]),nm);
 check("link: the 🪄 group keeps its item and count",(await ev(p,`[...document.querySelectorAll('.agrp')][4].querySelector('.agc').textContent`))==='1 of 1 done');
 const GSRC=SP+"/dev/gesture/ui.js",gsrc=readFileSync(GSRC,"utf8");
 try{
  writeFileSync(GSRC,gsrc.replaceAll("It\\u2019s hard to explain","Renamed in a test"));await wait(2500);
  await p.goto(`${B}/`);await wait(1800);
  await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
  if(!(await ev(p,`!!document.querySelector('.tasks')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700)}
  await ev(p,`window.__puts=0;const f0=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/state')&&o&&o.method==='PUT')__puts++;return f0(u,o)};true`);
  const at1=(await ev(p,`fetch('/api/state').then(r=>r.json())`)).updatedAt;
  await wait(600);
  nm=await names();
  check("link: renaming the tab renames the group",nm[4]==="🪄 Renamed in a test"&&JSON.stringify(nm.slice(0,4))===JSON.stringify([CAL,"Key Materials",SS,TT]),nm);
  await wait(2500);
  check("link: showing the new name wrote nothing to the saved state",(await ev(p,`__puts`))===0&&(await ev(p,`fetch('/api/state').then(r=>r.json())`)).updatedAt===at1);
  const after=await ev(p,`fetch('/api/state').then(r=>r.json())`);
  check("link: no label text in the saved state",!/Renamed in a test|hard to explain/.test(JSON.stringify(after.state)));
  check("link: only the links are stored",JSON.stringify(after.state.canvases.find(c=>c.id==='launch').agentTabs)===JSON.stringify({[HOME]:"c1795812602618608",[SELF]:"launch","🪄":"__gesture","🚂 Train of Thought":"__gone"}),after.state.canvases.find(c=>c.id==='launch').agentTabs);
 }finally{writeFileSync(GSRC,gsrc)}
 await ev(p,`document.querySelector('[data-gesture]')?.remove();true`);await wait(300);
 check("no page errors",(await ev(p,`window.__errs`)).length===0,await ev(p,`window.__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
