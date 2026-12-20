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
 check("empty link muted",await ev(p,`[...document.querySelectorAll('.plink .pph')].some(s=>s.textContent==='+ Add link'&&getComputedStyle(s).visibility==='hidden')`));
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
 const hs=await ev(p,`[...document.querySelectorAll('.pt [data-pe$=":hiring_for"]')].find(t=>t.textContent==='Controller').dataset.pe`);
 await p.clickOn(`[data-pe="${hs}"]`);await wait(150);await ev(p,`document.activeElement.value+=' (EMEA)';true`);await p.clickOn('h1');await wait(800);
 check("blur saves",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.posts.some(q=>q.hiring_for==='Controller (EMEA)'))`));
 // add link via cell
 const lk=await ev(p,`[...document.querySelectorAll('.plink[data-pe^="posts:"]')].find(t=>t.textContent.startsWith('+ Add link')&&t.getBoundingClientRect().height>0&&t.closest('td').querySelector('.pent')===t).dataset.pe`);
 await p.clickOn(`[data-pe="${lk}"]`);await wait(150);await ev(p,`document.activeElement.value='jobs.example.com/42';true`);await p.key("Enter");await wait(800);
 check("link added",await ev(p,`!!document.querySelector('[data-pe="${lk}"] a[href="https://jobs.example.com/42"]')`));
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
 const dq=await ev(p,`(()=>{const e=[...document.querySelectorAll('[data-pe$=":hiring_for"]')].find(t=>t.textContent==='Treasury Analyst');return e.dataset.pe.split(':')[1]})()`);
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
rmSync(prof,{recursive:true,force:true});rmSync(prof2,{recursive:true,force:true});
console.log(`${ok} passed, ${bad} failed`);
