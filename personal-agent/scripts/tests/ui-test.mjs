import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const prof=SP+"/chrome-prof";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1400,950"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 const tabs=await ev(p,`[...document.querySelectorAll('#tabs .tab')].map(t=>t.textContent)`);
 check("tab bar: existing first, Sweet Spot then Train of Thought",tabs[0]==="Calendar"&&tabs.at(-2)==="🏹 Sweet Spot"&&tabs.at(-1)==="🚂 Train of Thought",tabs);
 await p.clickOn('[data-pipe]');await wait(800);
 check("heading reads Sweet Spot, old name gone",await ev(p,`document.querySelector('#pipe-canvas h1').textContent==='Sweet Spot'&&!document.body.innerText.includes('Pipeline')`));
 check("table rows render",await ev(p,`document.querySelectorAll('.pt tbody tr[data-row]').length`)>=6);
 check("one row per person",await ev(p,`document.querySelectorAll('.pt tbody tr[data-row]').length===document.querySelectorAll('.pt td.pcn').length&&!document.querySelector('.pt td[rowspan]')`));
 check("recruiter: the title alone, a Recruiter tag beside it",await ev(p,`(()=>{const td=[...document.querySelectorAll('.pt td[data-pe$=":title"]')].find(td=>td.textContent==='Talent Partner');return !!td&&td.closest('tr').querySelector('.rtag').textContent==='Recruiter'&&![...document.querySelectorAll('.pt td')].some(td=>td.textContent.startsWith('Recruiter · '))})()`));
 check("link shows Job post",await ev(p,`[...document.querySelectorAll('.plink a')].some(a=>a.textContent==='Job post'&&a.target==='_blank'&&a.href.startsWith('https://example.com'))`));
 check("empty link muted",await ev(p,`[...document.querySelectorAll('.plink .paddl')].some(s=>s.textContent==='+ Add link'&&getComputedStyle(s).visibility==='hidden')`));
 await p.shot(SP+"/shot-table.png");
 // filter
 await p.clickOn('[data-pp=filt][data-v=role]');await wait(200);await p.clickOn('[data-pf-k=role][value=recruiter]');await wait(200);
 check("Role filter: Recruiter",await ev(p,`document.querySelectorAll('.pt tbody tr[data-row]').length===1`));
 await p.clickOn('[data-pf-k=role][value=recruiter]');await p.clickOn('[data-pf-k=role][value=finance]');await wait(200);
 check("Role filter: Finance has the posters too, not the recruiter",await ev(p,`![...document.querySelectorAll('.pt td')].some(td=>/Talent Partner/.test(td.textContent))&&[...document.querySelectorAll('.pt td')].some(td=>/FP&A Lead/.test(td.textContent))`));
 await p.clickOn('[data-pf-k=role][value=finance]');await wait(200);await ev(p,`document.dispatchEvent(new PointerEvent('pointerdown'));true`);
 // inline edit title of Jo Wu (Globex CFO)
 const sel=await ev(p,`(()=>{const td=[...document.querySelectorAll('.pt td[data-pe$=":title"]')].find(t=>t.textContent==='CFO');return td.dataset.pe})()`);
 await p.clickOn(`[data-pe="${sel}"]`);await wait(150);
 await ev(p,`document.activeElement.value='Chief Financial Officer';true`);await p.key("Enter");await wait(800);
 const jo=await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.people.find(x=>x.full_name==='Jo Wu'))`);
 check("inline edit saved as manual",jo.title==="Chief Financial Officer"&&jo.field_sources.title==="manual",jo);
 // click elsewhere saves: edit hiring for of Jo Wu's post
 const hs=await ev(p,`[...document.querySelectorAll('.pt [data-pe$=":hiring_for"]')].find(t=>t.querySelector('.pev')?.textContent==='Controller').dataset.pe`);
 await p.clickOn(`[data-pe="${hs}"]`);await wait(150);await ev(p,`document.activeElement.value+=' (EMEA)';true`);await p.clickOn('h1');await wait(800);
 check("blur saves",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.posts.some(q=>q.hiring_for==='Controller (EMEA)'))`));
 // add link via cell
 const lk=await ev(p,`(()=>{const e=document.querySelector('.plink[data-lk^="post:"] .paddl');return {row:e.closest('tr').dataset.row,key:e.closest('[data-lk]').dataset.lk}})()`);
 await p.clickOn(`tr[data-row="${lk.row}"] td.pact`);await wait(400);await p.clickOn(`[data-lk="${lk.key}"] .paddl`);await wait(150);await ev(p,`document.activeElement.value='jobs.example.com/42';true`);await p.key("Enter");await wait(800);
 check("link added",await ev(p,`!!document.querySelector('[data-lk="${lk.key}"] a[href="https://jobs.example.com/42"]')`));
 // add person
 await p.clickOn('[data-pp=add]');await wait(800);
 await ev(p,`document.activeElement.value='Pat Gray';true`);await p.key("Enter");await wait(800);
 check("add person",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.people.some(x=>x.full_name==='Pat Gray'&&x.field_sources.full_name==='manual'))`));
 // new post via empty hiring-for cell of Pat
 const np=await ev(p,`(()=>{const pid=(window.__pid=[...document.querySelectorAll('[data-pe$=":full_name"]')].find(e=>e.textContent==='Pat Gray').dataset.pe.split(':')[1]);return 'newpost:'+pid+':hiring_for'})()`);
 await p.clickOn(`[data-pe="${np}"]`);await wait(150);await ev(p,`document.activeElement.value='Treasury Analyst';true`);await p.key("Enter");await wait(900);
 check("post from empty cell",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.posts.some(q=>q.hiring_for==='Treasury Analyst'))`));
 // delete post with confirm
 await ev(p,`window.__conf=0;window.confirm=()=>{__conf++;return true};true`);
 const dq=await ev(p,`(()=>{const e=[...document.querySelectorAll('[data-pe$=":hiring_for"]')].find(t=>t.querySelector('.pev')?.textContent==='Treasury Analyst');return e.dataset.pe.split(':')[1]})()`);
 await p.clickOn(`[data-pp=delq][data-id="${dq}"]`);await wait(800);
 check("delete post (one confirm, soft)",await ev(p,`__conf===1&&!document.body.textContent.includes('Treasury Analyst')`));
 // org chart
 await p.clickOn('[data-pp=view][data-v=org]');await wait(900);
 check("org trees",await ev(p,`document.querySelectorAll('.otree').length`)>=3);
 check("edges drawn solid+dashed",await ev(p,`(()=>{const ps=[...document.querySelectorAll('.oedges path')];return ps.some(x=>x.classList.contains('inf'))&&ps.some(x=>!x.classList.contains('inf'))})()`));
 check("placeholder above root",await ev(p,`document.querySelectorAll('.oph').length`)>=2);
 check("no open-role cards in org",await ev(p,`!document.querySelector('.opost')&&!/Open · /.test(document.querySelector('.porg, #pipe-canvas').innerText)`));
 check("no recruiter lane: Kim Park in the Acme tree",await ev(p,`!document.querySelector('.olane')&&/Kim Park/.test([...document.querySelectorAll('.otree')].find(t=>t.querySelector('h3').textContent==='Acme').textContent)`));
 await p.shot(SP+"/shot-org.png");
 // chips toggle
 await p.clickOn('.pcob');await wait(250);await p.clickOn('.pcoi input[data-co="acme"]');await wait(300);await p.clickOn('h1');await wait(250);
 check("company pick hides other trees",await ev(p,`![...document.querySelectorAll('.otree h3')].some(h=>h.textContent==='Globex')`));
 await p.clickOn('.pcob');await wait(250);await p.clickOn('.pcoclr');await wait(300);await p.clickOn('h1');await wait(250);
 // panel: set Ana Ruiz reports_to = Sam, confirmed
 const ana=await ev(p,`[...document.querySelectorAll('.oc')].find(c=>/Ana Ruiz/.test(c.textContent)).dataset.id`);
 await p.clickOn(`.oc[data-id="${ana}"]`);await wait(500);
 check("panel open",await ev(p,`document.querySelector('#pppanel.open')!==null`));
 await ev(p,`(()=>{const s=document.querySelector('#pppanel [data-pf=reports_to]');const o=[...s.options].find(o=>/Sam Ortiz/.test(o.text));s.value=o.value;s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(800);
 await p.clickOn('#pppanel [data-pseg=reports_to_confidence] [data-v=confirmed]');await wait(800);
 const a2=await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>({a:d.people.find(x=>x.full_name==='Ana Ruiz'),s:d.people.find(x=>x.full_name==='Sam Ortiz')}))`);
 check("panel sets reports_to + confirmed",a2.a.reports_to===a2.s.id&&a2.a.reports_to_confidence==="confirmed",a2);
 check("picker excludes other companies",await ev(p,`![...document.querySelectorAll('#pppanel [data-pf=reports_to] option')].some(o=>/Jo Wu/.test(o.text))`));
 await p.shot(SP+"/shot-panel.png");
 await p.clickOn('#pppanel [data-pq=close]');await wait(400);
 check("org reflects edit (Ana under Sam)",await ev(p,`!!document.querySelector('.ocw[data-node="${ana}"][data-par="${a2.s.id}"][data-conf=confirmed]')`));
 // table reflects panel edit
 await p.clickOn('[data-pp=view][data-v=table]');await wait(400);
 // remembered view after reload
 await p.clickOn('[data-pp=view][data-v=org]');await wait(300);
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("remembers tab + view",await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')&&!!document.querySelector('.otrees')`));
 // switch back to Calendar works
 await p.clickOn('#tabs .tab[data-id]');await wait(500);
 check("calendar still renders",await ev(p,`getComputedStyle(document.querySelector('#pipe-canvas')).display==='none'&&getComputedStyle(document.querySelector('#canvas')).display!=='none'&&document.querySelectorAll('#canvas .day').length>=28`));
 check("shared state has no pipeline",await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>!JSON.stringify(d).includes('Pipeline')&&!JSON.stringify(d).includes('pipe'))`));
 await p.clickOn('[data-pipe]');await wait(800);
 // phone
 await p.emulate({width:390,height:844});await wait(600);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(400);
 await p.shot(SP+"/shot-phone-org.png");
 check("phone: no page-wide sideways overflow",await ev(p,`document.documentElement.scrollWidth<=390`));
 await p.clickOn('[data-pp=view][data-v=table]');await wait(400);
 await p.shot(SP+"/shot-phone-table.png");
 // delete person
 await ev(p,`window.__conf=0;window.confirm=()=>{__conf++;return true};window.__errs=window.__errs||[];true`);
 const pat=await ev(p,`[...document.querySelectorAll('[data-pe$=":full_name"]')].find(e=>e.textContent==='Pat Gray').dataset.pe.split(':')[1]`);
 await ev(p,`document.querySelector('[data-pp=delp][data-id="${pat}"]').click();true`);await wait(800);
 check("delete person soft",await ev(p,`!document.body.textContent.includes('Pat Gray')`));
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
// Alex, fresh profile
const prof2=SP+"/chrome-prof-alex";rmSync(prof2,{recursive:true,force:true});
const b2=await launch(prof2);
try{
 const p=await b2.page("about:blank");
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(2000);
 check("alex: no Pipeline tab",await ev(p,`!document.querySelector('[data-pipe]')&&!document.body.textContent.includes('Pipeline')`));
 check("alex: API 404",await ev(p,`fetch('/api/pipeline').then(r=>r.status)`)===404);
}finally{await b2.close()}

/* ---- 📅 Calendar: Now | Plan, and the Anytime list of plans with no day ----
   From an old saved state with no plans in it, on two profiles of the same
   account: the admin's (desktop, then a phone) and Alex's (a second session). */
const SHOTS=process.env.PA_SHOTS||SP;
const scrolled=pg=>{const c=pg.clickOn.bind(pg);pg.clickOn=async(q,o)=>{await pg.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(120);return c(q,o)};return pg};
/* As ev, with the page's state as the app last saved it (its cache), the
   open day and fromKey in reach; an exception in the page is a failure. */
const PRE="const S=JSON.parse(localStorage.getItem('shsf-proto')||'null');const sel=(document.querySelector('.day.sel')||document.querySelector('.wk.sel .wd')||{dataset:{}}).dataset.day;const fromKey=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};";
const evq=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{try{${PRE}window.__r=JSON.stringify(await eval(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({ERR:x.message})}})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
/* A check here passes only on true itself. */
const chk=(n,c,x)=>check(n,c===true,x===undefined?c:x);
const prof3=SP+"/chrome-prof-plan",prof4=SP+"/chrome-prof-plan2";rmSync(prof3,{recursive:true,force:true});rmSync(prof4,{recursive:true,force:true});
{
 const ck=(await fetch(`${B}/join?t=ADMINTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
 const cur=await (await fetch(B+"/api/state",{headers:{cookie:ck}})).json();
 const t=new Date(),ym=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}`,D=n=>`${ym}-${String(n).padStart(2,"0")}`;
 const MON=t.toLocaleDateString("en-US",{month:"short"});
 const old={canvases:[{id:"cal",name:"Calendar",type:"calendar"}],active:"cal",
  events:[{id:11,date:D(10),time:null,tmode:"none",title:"Old event A",big:false},{id:12,date:D(20),time:"09:00",tmode:null,title:"Old event B",big:false,notes:"kept\n"+"A long line of notes for this day, to push the panel down. ".repeat(14)+"\n"+"More notes, on their own line.\n".repeat(8)}],
  msgs:[],seq:100,settings:{name:"A&Y Agent",theme:"",themeLabel:"",weekStart:"mon",ticker:true,speed:"normal",shTime:false,showTheme:false,weekend:true},
  m3:true,m4:true,m10:true,m11:true,m12:true,m13:true,m14:true,fields:[{id:"f1",name:"Workout",type:"check",icon:"check",color:"c1"},{id:"f2",name:"Sleep",type:"text",icon:"moon",color:"c5"}],vals:{[D(20)]:{f1:true,f2:"7h"}},retired:[],iconlib:{},iconsUsed:[],marks:[],period:{},minds:{},covers:[],tasks:{},pages:{}};
 const pr=await fetch(B+"/api/state",{method:"PUT",headers:{cookie:ck,"content-type":"application/json"},body:JSON.stringify({state:old,baseUpdatedAt:cur.updatedAt,owner:cur.userId})});
 chk("plan: an old saved state with no plans is written",pr.status===200&&!("plans" in old),pr.status);
 const server=async()=>(await (await fetch(B+"/api/state",{headers:{cookie:ck}})).json()).state;
 const b3=await launch(prof3,{size:"1440,950"});
 try{
  const p=scrolled(await b3.page("about:blank"));
  const desk=async(w,h=950)=>{await p.emulate({width:w,height:h,dpr:1,mobile:false});await wait(400);await evq(p,`dispatchEvent(new Event('resize'));true`);await wait(500)};
  const phoneV=async()=>{await p.emulate({width:390,height:844});await wait(400);await evq(p,`dispatchEvent(new Event('resize'));true`);await wait(600)};
  await desk(1440);
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(2000);
  await evq(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
  await evq(p,`(()=>{const b=document.querySelector('[data-vw=month]');b&&b.click();return true})()`);await wait(300);
  chk("plan: the old state loads, its events untouched, plans empty",await evq(p,`Array.isArray(S.plans)&&S.plans.length===0&&S.events.length===2&&JSON.stringify(S.events.find(e=>e.id===12))===JSON.stringify(${JSON.stringify(old.events[1])})`),await evq(p,`S.events`));
  chk("plan: default is Now, and Now shows no list",await evq(p,`document.querySelector('.pmode [data-pm=now]').getAttribute('aria-pressed')==='true'&&!document.querySelector('#anytime')&&!document.body.innerText.includes('Anytime')`));
  /* The switch: on the view switch's row, at its right end, the row no taller than the view switch. */
  chk("plan: Now | Plan at the right end of the view switch's row",await evq(p,`(()=>{const r=document.querySelector('.vrow').getBoundingClientRect(),v=document.querySelector('.vsw').getBoundingClientRect(),m=document.querySelector('.pmode').getBoundingClientRect();return Math.abs(m.top-v.top)<1&&Math.abs(m.right-r.right)<1&&Math.abs(r.height-v.height)<1&&m.left>v.right})()`));
  const rect=sel=>evq(p,`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round).join()})()`);
  const mode=async m=>{await p.clickOn(`.pmode [data-pm=${m}]`);await wait(300)};
  const sameGrid=async(n,sel)=>{await mode("now");const a=await rect(sel);await mode("plan");const b=await rect(sel);chk(`plan: ${n}: the grid has the same place and size in Now and Plan`,a===b,{a,b});await mode("now")};
  /* What must stay clear of the switch: every control and word of the area, and the holiday header. */
  const clear=n=>evq(p,`(()=>{const m=document.querySelector('.pmode'),q=m.getBoundingClientRect(),hit=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
   const els=[...document.querySelectorAll('#canvas button,#canvas a,#canvas input,#canvas [role=button],#canvas h1,#canvas .nav,#canvas .dow,#canvas .grid,#canvas .wkl,.hfx-star,.hfx-greet,.hfx-tree,.ticker')].filter(e=>!m.contains(e)&&!e.contains(m)&&!e.closest('#agenda'));
   const bad=els.filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&hit(q,r)}).map(e=>e.className||e.tagName);
   return {bad,inside:q.left>=0&&q.right<=innerWidth,wide:document.documentElement.scrollWidth<=innerWidth,star:!!document.querySelector('.hfx-star,.hfx-greet,.hfx-tree')}})()`);
  for(const w of [1440,1100]){
   await desk(w);
   await sameGrid(`month at ${w}px`,".grid");
   const c=await clear();chk(`plan: at ${w}px the switch overlaps no control and no holiday header`,c.bad.length===0&&c.inside&&c.wide,c);
  }
  await desk(1440);
  await evq(p,`document.querySelector('[data-vw=week]').click();true`);await wait(300);
  await sameGrid("week at 1440px",".wkl");
  await evq(p,`document.querySelector('[data-vw=day]').click();true`);await wait(300);
  chk("plan: no switch in Day",await evq(p,`!document.querySelector('.pmode')`));
  await evq(p,`document.querySelector('[data-vw=year]').click();true`);await wait(300);
  chk("plan: no switch in Year",await evq(p,`!document.querySelector('.pmode')`));
  await evq(p,`document.querySelector('[data-vw=month]').click();true`);await wait(300);
  await p.shot(SHOTS+"/plan-now-1440.png");
  await mode("plan");
  chk("plan: Plan puts the list first in the day panel, above the weekday",await evq(p,`(()=>{const a=document.querySelector('#agenda'),l=document.querySelector('#anytime'),f=[...a.children].find(e=>getComputedStyle(e).display!=='none');return !!l&&f===l&&!!(l.compareDocumentPosition(a.querySelector('.dhd'))&Node.DOCUMENT_POSITION_FOLLOWING)&&l.querySelector('.plh b').textContent==='Anytime'&&l.querySelector('.plh i').textContent==='0'&&l.querySelector('.addev').textContent==='+ Add a plan'})()`));
  await p.goto(`${B}/`);await wait(1800);
  await evq(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
  chk("plan: the choice is remembered on this device",await evq(p,`document.querySelector('.pmode [data-pm=plan]').getAttribute('aria-pressed')==='true'&&!!document.querySelector('#anytime')`));
  /* add, edit, delete */
  const addPlan=async(title,notes,link)=>{await p.clickOn('[data-act=newplan]');await wait(200);
   await evq(p,`(()=>{document.querySelector('#et').value=${JSON.stringify(title)};document.querySelector('#en').value=${JSON.stringify(notes||"")};document.querySelector('#el').value=${JSON.stringify(link||"")};return true})()`);
   await p.clickOn('.anytime [data-act=save]');await wait(300)};
  await p.clickOn('[data-act=newplan]');await wait(200);
  chk("plan: + Add a plan opens the event form with an empty date, Save and Cancel",await evq(p,`(()=>{const f=document.querySelector('.anytime .edit');return !!f&&f.querySelector('#ed').value===''&&!!f.querySelector('[data-act=save]')&&!!f.querySelector('[data-act=cancel]')&&!f.querySelector('[data-act=del]')})()`));
  await p.clickOn('.anytime [data-act=cancel]');await wait(200);
  await addPlan("Visit the bakery","Sourdough, early","https://example.com/bakery");
  await addPlan("Call the plumber","");
  chk("plan: two plans added, newest first, none of them an event",await evq(p,`S.plans.map(x=>x.title).join('|')==='Call the plumber|Visit the bakery'&&S.events.length===2&&S.plans.every(x=>!('date' in x))`),await evq(p,`S.plans`));
  chk("plan: each row has its title, details muted, and Add to the open day",await evq(p,`(()=>{const r=[...document.querySelectorAll('.anytime .pl')];const want='Add to '+fromKey(sel).toLocaleDateString('en-US',{month:'short',day:'numeric'});
   return r.length===2&&r[1].querySelector('.ttl').textContent==='Visit the bakery'&&r[1].querySelector('.nts').textContent==='Sourdough, early'&&getComputedStyle(r[1].querySelector('.nts')).color!==getComputedStyle(r[1].querySelector('.ttl')).color&&r.every(x=>x.querySelector('.plput').textContent===want)&&document.querySelector('.plh i').textContent==='2'&&document.querySelector('.anytime').lastElementChild.matches('[data-act=newplan]')})()`));
  const bakery=await evq(p,`S.plans.find(x=>x.title==='Visit the bakery').id`);
  await p.clickOn(`[data-pl="${bakery}"]`);await wait(250);
  chk("plan: a row opens the form with Save, Delete and Cancel, its date empty",await evq(p,`(()=>{const f=document.querySelector('.anytime .edit');return !!f&&f.querySelector('#et').value==='Visit the bakery'&&f.querySelector('#el').value==='https://example.com/bakery'&&f.querySelector('#ed').value===''&&['save','del','cancel'].every(a=>f.querySelector('[data-act='+a+']'))})()`));
  await evq(p,`document.querySelector('#et').value='Visit the bakery on Main';true`);await p.clickOn('.anytime [data-act=save]');await wait(300);
  chk("plan: edited, still a plan, still in its place",await evq(p,`S.plans[1].id===${bakery}&&S.plans[1].title==='Visit the bakery on Main'&&S.plans[1].notes==='Sourdough, early'&&!S.events.some(e=>e.id===${bakery})`));
  await addPlan("Throwaway plan","");
  const gone=await evq(p,`S.plans[0].id`);
  await p.clickOn(`[data-pl="${gone}"]`);await wait(200);await p.clickOn('.anytime [data-act=del]');await wait(300);
  chk("plan: Delete takes it off the list",await evq(p,`!S.plans.some(x=>x.id===${gone})&&S.plans.length===2&&!document.body.innerText.includes('Throwaway plan')`));
  /* saving with a date puts it on that day */
  await addPlan("Dated from the form","");
  const dated=await evq(p,`S.plans[0].id`);
  await p.clickOn(`[data-pl="${dated}"]`);await wait(200);
  await evq(p,`document.querySelector('#ed').value='${D(25)}';true`);await p.clickOn('.anytime [data-act=save]');await wait(300);
  chk("plan: saving with a date makes it that day's event, same id",await evq(p,`!S.plans.some(x=>x.id===${dated})&&S.events.some(e=>e.id===${dated}&&e.date==='${D(25)}'&&e.title==='Dated from the form')&&sel==='${D(25)}'`));
  /* the button */
  await p.clickOn(`.day[data-day="${D(15)}"]`);await wait(300);
  chk("plan: the button names the day now open",await evq(p,`document.querySelector('.plput').textContent==='Add to ${MON} 15'`),await evq(p,`document.querySelector('.plput')?.textContent`));
  const plumber=await evq(p,`S.plans.find(x=>x.title==='Call the plumber').id`);
  await p.clickOn(`[data-plput="${bakery}"]`);await wait(400);
  chk("plan: Add to places it on the open day, No time, same id, title, details and link",await evq(p,`(()=>{const e=S.events.find(e=>e.id===${bakery});return !!e&&e.date==='${D(15)}'&&e.time===null&&e.tmode==='none'&&e.title==='Visit the bakery on Main'&&e.notes==='Sourdough, early'&&e.link==='https://example.com/bakery'&&!S.plans.some(x=>x.id===${bakery})})()`));
  chk("plan: the panel shows that day with the event, the list without it",await evq(p,`sel==='${D(15)}'&&[...document.querySelectorAll('#agenda .ev .ttl')].some(t=>t.textContent.includes('Visit the bakery on Main'))&&!document.querySelector('.anytime [data-pl="${bakery}"]')&&!!document.querySelector('.day[data-day="${D(15)}"] [data-drag="${bakery}"]')`));
  chk("plan: a quiet line with Undo",await evq(p,`!!document.querySelector('.plundo [data-plundo]')&&document.querySelector('.plundo').textContent.includes('${MON} 15')`));
  await p.clickOn('[data-plundo]');await wait(300);
  chk("plan: Undo puts it back in its old place and takes the event away",await evq(p,`S.plans.map(x=>x.id).join()==='${plumber},${bakery}'&&!S.events.some(e=>e.id===${bakery})&&!document.querySelector('.plundo')`),await evq(p,`S.plans.map(x=>x.id)`));
  await p.clickOn(`[data-plput="${plumber}"]`);await wait(300);
  await wait(8600);
  chk("plan: the Undo line goes after about 8 seconds",await evq(p,`!document.querySelector('.plundo')`));
  /* the drag, onto a month cell */
  const drag=(from,to)=>evq(p,`(()=>{const dt=new DataTransfer(),s=document.querySelector(${JSON.stringify(from)}),d=document.querySelector(${JSON.stringify(to)});
   s.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));d.dispatchEvent(new DragEvent('dragenter',{bubbles:true,dataTransfer:dt}));
   d.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));const lit=d.classList.contains('drop');
   d.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));document.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt}));
   s.isConnected&&s.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt}));return lit})()`);
  const lit=await drag(`.anytime .pl[data-drag="${bakery}"]`,`.day[data-day="${D(18)}"]`);await wait(300);
  chk("plan: dragging a row onto a day lights it with .day.drop and places it there",lit&&await evq(p,`S.events.some(e=>e.id===${bakery}&&e.date==='${D(18)}'&&e.time===null)&&!S.plans.some(x=>x.id===${bakery})&&sel==='${D(18)}'&&!!document.querySelector('.plundo')`));
  await p.clickOn('[data-plundo]');await wait(300);
  chk("plan: Undo after a drag brings it back",await evq(p,`S.plans.some(x=>x.id===${bakery})&&!S.events.some(e=>e.id===${bakery})`));
  /* the drag, onto a week day */
  await evq(p,`document.querySelector('[data-vw=week]').click();true`);await wait(300);
  const wd=await evq(p,`document.querySelector('.wd[data-day]').dataset.day`);
  await drag(`.anytime .pl[data-drag="${bakery}"]`,`.wd[data-day="${wd}"]`);await wait(300);
  chk("plan: dragging a row onto a day of the Week places it there",await evq(p,`S.events.some(e=>e.id===${bakery}&&e.date==='${wd}')&&!S.plans.some(x=>x.id===${bakery})`));
  await evq(p,`document.querySelector('[data-vw=month]').click();true`);await wait(300);
  /* an existing event drags as before */
  await drag(`.day [data-drag="11"]`,`.day[data-day="${D(12)}"]`);await wait(300);
  chk("plan: dragging an existing event to another day still works",await evq(p,`S.events.find(e=>e.id===11).date==='${D(12)}'&&S.events.length===5&&S.plans.length===0`),await evq(p,`[S.events,S.plans]`));
  await mode("now");
  await drag(`.day [data-drag="11"]`,`.day[data-day="${D(10)}"]`);await wait(300);
  chk("plan: and in Now",await evq(p,`S.events.find(e=>e.id===11).date==='${D(10)}'`));
  await mode("plan");
  await addPlan("Fold me","Folded details");await wait(1500);
  /* fold */
  await p.clickOn('.plh');await wait(200);
  chk("plan: the heading folds the list to one line",await evq(p,`!document.querySelector('.anytime .pl')&&!document.querySelector('.anytime [data-act=newplan]')&&document.querySelector('.plh i').textContent==='1'&&document.querySelector('.plh').getAttribute('aria-expanded')==='false'`));
  const errs1=await evq(p,`__errs`);
  await p.goto(`${B}/`);await wait(1800);
  await evq(p,`window.__errs=${JSON.stringify([])};addEventListener('error',e=>__errs.push(e.message));true`);
  chk("plan: no page errors before the reload",Array.isArray(errs1)&&errs1.length===0,errs1);
  chk("plan: folded is remembered on this device",await evq(p,`!!document.querySelector('.plh')&&!document.querySelector('.anytime .pl')`));
  await p.clickOn('.plh');await wait(200);
  chk("plan: and opens again",await evq(p,`!!document.querySelector('.anytime .pl')&&document.querySelector('.plh').getAttribute('aria-expanded')==='true'`));
  await p.clickOn(`.day[data-day="${D(15)}"]`);await wait(300);
  await p.shot(SHOTS+"/plan-plan-1440.png");
  /* saved and synced */
  let srv=null;for(let i=0;i<20;i++){srv=await server();if(srv&&Array.isArray(srv.plans)&&srv.plans.some(x=>x.title==='Fold me'))break;await wait(500)}
  chk("plan: the server holds plans next to events, and no event without a date",Array.isArray(srv.plans)&&srv.plans.length===1&&srv.plans[0].title==="Fold me"&&srv.plans[0].notes==="Folded details"&&srv.events.length===5&&srv.events.every(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)),srv&&{plans:srv.plans,events:srv.events});
  /* a second session of the same account */
  const b4=await launch(prof4,{size:"1300,950"});
  try{
   const q=scrolled(await b4.page("about:blank"));await q.goto(`${B}/join?t=ALEXTOKEN`);await wait(2200);
   chk("plan: a second session starts in Now and sees the plan and the placed events",await evq(q,`!document.querySelector('#anytime')&&S.plans.length===1&&S.plans[0].title==='Fold me'&&S.events.some(e=>e.id===${bakery})&&S.events.some(e=>e.id===${plumber}&&e.date==='${D(15)}')`));
   await evq(q,`document.querySelector('[data-vw=month]')?.click();true`);await wait(200);
   await q.clickOn('.pmode [data-pm=plan]');await wait(300);
   chk("plan: there, Plan lists it",await evq(q,`[...document.querySelectorAll('.anytime .pl .ttl')].map(t=>t.textContent).join()==='Fold me'`));
   await addPlan("From the Mac","");
   let seen=false;for(let i=0;i<30&&!seen;i++){await wait(500);seen=await evq(q,`S.plans.some(x=>x.title==='From the Mac')&&[...document.querySelectorAll('.anytime .pl .ttl')].some(t=>t.textContent==='From the Mac')`)}
   chk("plan: a plan added on one device shows on the other",seen);
   const fm=await evq(p,`S.plans.find(x=>x.title==='From the Mac').id`);
   await q.clickOn(`[data-plput="${fm}"]`);await wait(300);
   let moved=false;for(let i=0;i<30&&!moved;i++){await wait(500);moved=await evq(p,`!S.plans.some(x=>x.id===${fm})&&S.events.some(e=>e.id===${fm})`)}
   chk("plan: placed on the other device, it leaves this list too",moved);
  }finally{await b4.close()}
  /* A short desktop with the chat dock open, on a day with long notes:
     Plan shows the list without any scrolling, the check-ins go, and the
     grid stays where it was. */
  await desk(1376,732);
  await mode("now");await p.clickOn(`.day[data-day="${D(20)}"]`);await wait(300);
  await evq(p,`(()=>{document.querySelector('#canvas').scrollTop=0;return true})()`);await wait(200);
  chk("plan: 1376x732: the chat dock is open",await evq(p,`(()=>{const d=document.querySelector('#dock');return !!d&&!d.classList.contains('down')&&d.getBoundingClientRect().height>100})()`));
  const vals0=await evq(p,`JSON.stringify(S.vals)`);
  chk("plan: 1376x732, Now: the check-ins are there with their values",await evq(p,`!!document.querySelector('#agenda .daily')&&document.querySelector('#agenda [data-chk="f1"]').getAttribute('aria-pressed')==='true'&&[...document.querySelectorAll('#agenda .daily input')].some(i=>i.value==='7h')`));
  await p.shot(SHOTS+"/plan-now-1376.png");
  await sameGrid("month at 1376x732",".grid");
  await evq(p,`(()=>{document.querySelector('#canvas').scrollTop=0;return true})()`);
  await p.click(...Object.values(await evq(p,`(()=>{const r=document.querySelector('.pmode [data-pm=plan]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)));await wait(400);
  const seen=await evq(p,`(()=>{const c=document.querySelector('#canvas'),cr=c.getBoundingClientRect(),ok=e=>{if(!e)return false;const r=e.getBoundingClientRect();return r.height>0&&r.top>=cr.top&&r.bottom<=cr.bottom&&r.bottom<=innerHeight};
   return {top:c.scrollTop,head:ok(document.querySelector('.plh')),add:ok(document.querySelector('.anytime [data-act=newplan]')),level:Math.abs(document.querySelector('#anytime').getBoundingClientRect().top-document.querySelector('.mhead').getBoundingClientRect().top)<12}})()`);
  chk("plan: 1376x732: switching to Plan shows Anytime and + Add a plan without scrolling, level with the month title",seen.top===0&&seen.head&&seen.add&&seen.level,seen);
  chk("plan: 1376x732, Plan: the check-ins are hidden, the day's plans still there",await evq(p,`!document.querySelector('#agenda .daily')&&[...document.querySelectorAll('#agenda .ev .ttl')].some(t=>t.textContent.includes('Old event B'))&&!!document.querySelector('#agenda .dhd .cvadd')`));
  await p.shot(SHOTS+"/plan-plan-1376.png");
  await mode("now");
  chk("plan: back in Now the check-ins are there with the same values",await evq(p,`!!document.querySelector('#agenda .daily')&&document.querySelector('#agenda [data-chk="f1"]').getAttribute('aria-pressed')==='true'&&[...document.querySelectorAll('#agenda .daily input')].some(i=>i.value==='7h')&&JSON.stringify(S.vals)===${JSON.stringify(vals0)}`));
  chk("plan: in Now the list is not there",await evq(p,`!document.querySelector('#anytime')`));
  /* a row held at the bottom edge scrolls the area down to the month's last week */
  await mode("plan");await evq(p,`(()=>{document.querySelector('#canvas').scrollTop=0;return true})()`);await wait(200);
  const lastDay=await evq(p,`(()=>{const d=[...document.querySelectorAll('.day:not(.out)')].pop();return d.dataset.day})()`);
  const fold=await evq(p,`S.plans.find(x=>x.title==='Fold me').id`);
  const out=await evq(p,`(async()=>{const c=document.querySelector('#canvas'),cr=c.getBoundingClientRect(),d=document.querySelector('.day[data-day="${lastDay}"]'),below=d.getBoundingClientRect().top>cr.bottom-10;
   const dt=new DataTransfer(),s=document.querySelector('.anytime .pl[data-drag="${fold}"]');s.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));
   for(let i=0;i<60;i++){document.querySelector('#dock').dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,clientX:cr.left+200,clientY:cr.bottom-8,dataTransfer:dt}));await new Promise(r=>setTimeout(r,40));
    const q=d.getBoundingClientRect();if(q.bottom<cr.bottom-80)break}
   const q=d.getBoundingClientRect(),seen=q.top>=cr.top&&q.bottom<=cr.bottom;
   d.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));d.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));document.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:dt}));
   return {below,scrolled:c.scrollTop,seen}})()`);
  await wait(400);
  chk("plan: holding a row at the bottom edge scrolls to the last week, which was out of sight",out.below===true&&out.scrolled>0&&out.seen===true,out);
  chk("plan: and the row lands on the last day of the month",await evq(p,`S.events.some(e=>e.id===${fold}&&e.date==='${lastDay}')&&!S.plans.some(x=>x.id===${fold})`));
  await p.clickOn('[data-plundo]');await wait(300);
  chk("plan: Undo brings it back to the list",await evq(p,`S.plans.some(x=>x.id===${fold})&&!S.events.some(e=>e.id===${fold})`));
  /* a phone */
  await phoneV();
  for(const v of ["month","week"]){
   await evq(p,`document.querySelector('[data-vw=${v}]').click();true`);await wait(300);
   await sameGrid(`${v} at 390px`,v==="month"?".grid":".wkl");
   const c=await clear();chk(`plan: at 390px in ${v} the switch overlaps nothing and is not cut`,c.bad.length===0&&c.inside&&c.wide,c);
   chk(`plan: at 390px in ${v} the switch sits on or under the view switch's row`,await evq(p,`(()=>{const v=document.querySelector('.vsw').getBoundingClientRect(),m=document.querySelector('.pmode').getBoundingClientRect();return Math.abs(m.top-v.top)<1||m.top>=v.bottom})()`));
  }
  await evq(p,`document.querySelector('[data-vw=month]').click();true`);await wait(300);
  await mode("now");await p.clickOn(`.day[data-day="${D(15)}"]`);await wait(500);
  await evq(p,`(()=>{document.querySelector('#canvas').scrollTop=0;document.querySelector('#agenda').scrollTop=0;return true})()`);await wait(200);
  chk("plan: phone, Now: the sheet has no list",await evq(p,`document.querySelector('#agenda').classList.contains('up')&&!document.querySelector('#anytime')`));
  await p.shot(SHOTS+"/plan-now-390.png");
  await mode("plan");await p.clickOn(`.day[data-day="${D(15)}"]`);await wait(500);
  chk("plan: phone, Plan: the list is the first thing in the sheet, under Close",await evq(p,`(()=>{const a=document.querySelector('#agenda'),l=document.querySelector('#anytime'),r=l.getBoundingClientRect();return a.classList.contains('up')&&a.children[0].matches('.shut')&&a.children[1]===l&&a.scrollTop===0&&r.top>=a.getBoundingClientRect().top&&r.top<innerHeight&&document.documentElement.scrollWidth<=390})()`));
  chk("plan: phone, Plan: no check-ins in the sheet",await evq(p,`!document.querySelector('#agenda .daily')`));
  await p.shot(SHOTS+"/plan-plan-390.png");
  chk("plan: no page errors",await evq(p,`__errs.length===0`),await evq(p,`__errs`));
 }finally{await b3.close()}
}
rmSync(prof3,{recursive:true,force:true});rmSync(prof4,{recursive:true,force:true});
rmSync(prof,{recursive:true,force:true});rmSync(prof2,{recursive:true,force:true});
console.log(`${ok} passed, ${bad} failed`);
