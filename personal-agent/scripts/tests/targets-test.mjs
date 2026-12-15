/* Targets: the import endpoint (token, upsert, manual fields, soft
   deletes), the page (tab place, lines, logo fallback, verdict pill, mail
   icon, HM name into Sweet Spot), Alex's 403, and Calendar and Sweet Spot
   left as they were. Starts from an empty a-y-targets. */
import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799", TOKEN="test-targets-token";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const imp=(roles,auth=`Bearer ${TOKEN}`)=>fetch(`${B}/api/targets/import`,{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:auth}:{})},body:JSON.stringify({roles})}).then(async r=>({status:r.status,body:await r.json().catch(()=>null)}));
const now=Date.now(), DAY=86400000;
const ROLES=[
 {company:"Acme Robotics",company_domain:"acme.example",title:"Senior FP&A Manager",received_at:new Date(now-60000).toISOString(),source:"Gmail",platform:"LinkedIn",email_link:"https://mail.google.com/mail/u/0/#inbox/abc123",posting_url:"https://jobs.example.com/acme/1"},
 {company:"Globex",title:"Finance Business Partner",received_at:now-DAY,source:"Gmail",platform:"Greenhouse",email_link:"https://mail.google.com/mail/u/0/#inbox/def456"},
 {company:"Initech Labs",company_domain:"initech.example",title:"Strategic Finance Lead",received_at:now-3*DAY,source:"Gmail",platform:"Wellfound"}
];

// ---- the endpoint, no browser ----
check("import without the token: 401",(await imp(ROLES,null)).status===401);
check("import with a wrong token: 401",(await imp(ROLES,"Bearer nope")).status===401);
const r1=await imp(ROLES);
check("import with the token adds the roles",r1.status===200&&r1.body.added===3&&r1.body.updated===0,r1);
const r2=await imp(ROLES.map(r=>({...r,company:"  "+r.company.toUpperCase()+" ",jd:"Owns the forecast."})));
check("the same roles again update instead of duplicating",r2.status===200&&r2.body.added===0&&r2.body.updated===3,r2);
const r3=await imp(ROLES);
check("nothing new: skipped, still no duplicate",r3.body.added===0&&r3.body.updated===0&&r3.body.skipped===3,r3);
check("a role without company or title is refused, the rest go on",(await imp([{company:"X"}])).body.errors.length===1);
check("only http and https links are taken",(await imp([{company:"Bad Co",title:"T",email_link:"javascript:alert(1)"}])).body.errors.length===1);
check("no session: the other routes stay closed",(await fetch(`${B}/api/targets`)).status===401);

const prof=SP+"/chrome-prof-tg";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(2000);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 const before=await ev(p,`Promise.all([fetch('/api/state').then(r=>r.json()),fetch('/api/pipeline').then(r=>r.json())])`);
 const tabs=await ev(p,`[...document.querySelectorAll('#tabs .tab')].map(t=>t.textContent)`);
 const ti=tabs.indexOf("🎯 Targets");
 check("tab right before Sweet Spot, Thought still last",ti>0&&tabs[ti+1]==="🏹 Sweet Spot"&&tabs.at(-1)==="🚂 Train of Thought"&&tabs.filter(t=>t==="🎯 Targets").length===1,tabs);
 const api0=await ev(p,`fetch('/api/targets').then(r=>r.json())`);
 const ids=Object.fromEntries(api0.roles.map(r=>[r.company,r.id]));
 // a verdict clicked by hand, and one soft delete, before the page draws
 await p.clickOn('[data-targets]');await wait(1200);
 check("Targets open, its own area only",await ev(p,`document.body.classList.contains('targets-open')&&getComputedStyle(document.querySelector('#tg-canvas')).display==='block'&&getComputedStyle(document.querySelector('#canvas')).display==='none'`));
 check("title and the serif-italic line",await ev(p,`document.querySelector('.tg-title').textContent==='Targets'&&document.querySelector('.tg-sub').textContent==='先瞄准，再出手'&&getComputedStyle(document.querySelector('.tg-sub')).fontStyle==='italic'`));
 const lines=await ev(p,`[...document.querySelectorAll('.tg-list > *')].map(e=>e.classList.contains('tg-day')?'#'+e.textContent:e.querySelector('.tg-co').textContent)`);
 check("newest first, with Today and Yesterday dividers",lines[0]==="#Today"&&lines[1]==="Acme Robotics"&&lines[2]==="#Yesterday"&&lines[3]==="Globex"&&lines[4].startsWith("#")&&lines[5]==="Initech Labs",lines);
 check("company stored as first written, not re-cased",lines[1]==="Acme Robotics");
 check("every line the same height",await ev(p,`new Set([...document.querySelectorAll('.tg-row')].map(r=>r.getBoundingClientRect().height)).size===1`));
 const row=id=>`.tg-row[data-tg="${id}"]`;
 check("no domain: initials on a grey tile",await ev(p,`(()=>{const l=document.querySelector('${row(ids.Globex)} .tg-logo');return !l.querySelector('img')&&l.querySelector('.tg-ini').textContent==='G'})()`));
 check("with a domain: the favicon service at 64",await ev(p,`document.querySelector('${row(ids["Acme Robotics"])} .tg-logo img')?.getAttribute('src')==='https://www.google.com/s2/favicons?domain=acme.example&sz=64'`));
 await ev(p,`(()=>{const i=document.querySelector('${row(ids["Initech Labs"])} .tg-logo img');if(i)i.dispatchEvent(new Event('error'));return true})()`);await wait(100);
 check("a logo that fails falls back to initials",await ev(p,`(()=>{const l=document.querySelector('${row(ids["Initech Labs"])} .tg-logo');return !l.querySelector('img')&&l.querySelector('.tg-ini').textContent==='IL'})()`));
 check("title opens posting_url in a new tab",await ev(p,`(()=>{const a=document.querySelector('${row(ids["Acme Robotics"])} a.tg-role');return a&&a.getAttribute('href')==='https://jobs.example.com/acme/1'&&a.target==='_blank'})()`));
 check("no posting_url: the title is plain text",await ev(p,`!document.querySelector('${row(ids.Globex)} a.tg-role')`));
 await ev(p,`window.__mail=null;document.addEventListener('click',e=>{const a=e.target.closest('a.tg-mail');if(a){__mail={href:a.getAttribute('href'),target:a.target,prevented:e.defaultPrevented};e.preventDefault()}});true`);
 await p.clickOn(`${row(ids["Acme Robotics"])} a.tg-mail`);await wait(200);
 const mail=await ev(p,`__mail`);
 check("the mail icon opens email_link in a new tab",mail&&mail.href===ROLES[0].email_link&&mail.target==="_blank"&&!mail.prevented,mail);
 // verdict pill: cycles, stays manual through an import
 const pill=`${row(ids.Globex)} .tg-v`;
 await p.clickOn(pill);await wait(700);
 check("pill: empty, then 冲",await ev(p,`document.querySelector('${pill}').textContent==='冲'`));
 await p.clickOn(pill);await wait(700);await p.clickOn(pill);await wait(700);
 check("冲 → 待定 → 不冲",await ev(p,`document.querySelector('${pill}').textContent==='不冲'`));
 await p.clickOn(pill);await wait(700);await p.clickOn(pill);await wait(700);await p.clickOn(pill);await wait(900);
 const g=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.id===ids.Globex);
 check("clicked verdict stored as manual",g.verdict==="hold"&&g.field_sources.verdict==="manual",g);
 const r4=await imp([{company:"Globex",title:"Finance Business Partner",verdict:"pass",platform:"LinkedIn"}]);
 const g2=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.id===ids.Globex);
 check("an import does not overwrite the clicked verdict",g2.verdict==="hold"&&g2.platform==="LinkedIn"&&r4.body.updated===1,{g2,r4});
 // soft delete, then the same role again
 check("delete is soft",(await ev(p,`fetch('/api/targets/roles/${ids["Initech Labs"]}',{method:'DELETE'}).then(r=>r.status)`))===200);
 const r5=await imp([ROLES[2]]);
 const all=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles;
 check("a soft-deleted role is not recreated",r5.body.added===0&&r5.body.skipped===1&&!all.some(r=>r.company==="Initech Labs"),{r5,n:all.length});
 // HM: a Sweet Spot person's name, which opens Sweet Spot's org chart on them
 const person=before[1].people.find(x=>!x.deleted_at&&x.full_name);
 await imp([{company:"Acme Robotics",title:"Senior FP&A Manager",hm_person_id:person.id}]);
 await p.clickOn('[data-pipe]');await wait(600);await p.clickOn('[data-targets]');await wait(1500);
 check("HM cell shows the Sweet Spot name",await ev(p,`document.querySelector('${row(ids["Acme Robotics"])} .tg-hm')?.textContent===${JSON.stringify(person.full_name)}`));
 check("HM empty when not set",await ev(p,`document.querySelector('${row(ids.Globex)} .tg-hmc').textContent===''`));
 await p.clickOn(`${row(ids["Acme Robotics"])} .tg-hm`);await wait(2500);
 check("clicking the HM opens Sweet Spot, Org chart, that person",await ev(p,`document.body.classList.contains('pipe-open')&&!document.body.classList.contains('targets-open')&&!!document.querySelector('#pipe-canvas .otree,#pipe-canvas .olane')&&document.querySelector('#pppanel')?.classList.contains('open')&&document.querySelector('[data-pipe]').getAttribute('aria-selected')==='true'&&document.querySelector('[data-targets]').getAttribute('aria-selected')==='false'`));
 await p.key("Escape");await wait(300);await p.clickOn('[data-pp=view][data-v=table]');await wait(400);
 // phone: one column, time under the title
 await p.emulate({width:390,height:844});await p.clickOn('[data-targets]');await wait(900);
 check("phone: the time sits under the title",await ev(p,`(()=>{const r=document.querySelector('${row(ids["Acme Robotics"])}');const a=r.querySelector('.tg-what').getBoundingClientRect(),t=r.querySelector('.tg-time').getBoundingClientRect();return document.body.classList.contains('targets-open')&&a.height>0&&t.height>0&&t.top>=a.bottom-1&&Math.abs(t.left-a.left)<2&&r.getBoundingClientRect().right<=391})()`));
 await p.shot(SP+"/targets-phone.png");
 // Calendar and Sweet Spot as they were
 const after=await ev(p,`Promise.all([fetch('/api/state').then(r=>r.json()),fetch('/api/pipeline').then(r=>r.json())])`);
 check("Calendar state unchanged",JSON.stringify(after[0].state)===JSON.stringify(before[0].state)&&after[0].updatedAt===before[0].updatedAt,Object.keys(after[0].state||{}).filter(k=>JSON.stringify(after[0].state[k])!==JSON.stringify((before[0].state||{})[k])));
 check("Sweet Spot data unchanged",JSON.stringify(after[1])===JSON.stringify(before[1]));
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
// Alex
const prof2=SP+"/chrome-prof-tg-alex";rmSync(prof2,{recursive:true,force:true});
const b2=await launch(prof2);
try{
 const p=await b2.page("about:blank");
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(2000);
 check("alex: no Targets tab",await ev(p,`!document.querySelector('[data-targets]')&&![...document.querySelectorAll('#tabs .tab')].some(t=>t.textContent.includes('Targets'))`));
 check("alex: /api/targets is 403",(await ev(p,`Promise.all(['/api/targets','/api/targets/access'].map(u=>fetch(u).then(r=>r.status)))`)).every(s=>s===403));
 check("alex: cannot write by PATCH either",(await ev(p,`fetch('/api/targets/roles/1',{method:'PATCH',headers:{'content-type':'application/json'},body:'{"verdict":"go","by":"manual"}'}).then(r=>r.status)`))===403);
}finally{await b2.close()}
rmSync(prof,{recursive:true,force:true});rmSync(prof2,{recursive:true,force:true});
console.log(`${ok} passed, ${bad} failed`);
