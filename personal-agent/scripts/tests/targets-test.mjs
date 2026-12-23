/* Targets: the import endpoint (token, upsert, manual fields, soft
   deletes), the page (tab place, lines, logo fallback, verdict pill, mail
   icon, no HM column, the Date range on Time), Alex's 403, and Calendar
   and Sweet Spot left as they were. Starts from an empty a-y-targets.
   Screenshots go to PA_TEST_SHOTS when it is set, else into the run. */
import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799", TOKEN="test-targets-token";
const SHOTS=process.env.PA_TEST_SHOTS||SP;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
/* The local a-y-targets, for what only time can do: a role written days ago. */
const sql=(q)=>{const out=execFileSync(process.env.PA_WRANGLER,["d1","execute","a-y-targets","--local","--persist-to",SP+"/wr","--json","--command",q],{cwd:SP+"/dev",encoding:"utf8",stdio:["ignore","pipe","ignore"]});return JSON.parse(out.slice(out.indexOf("[")))[0].results};
const imp=(roles,auth=`Bearer ${TOKEN}`)=>fetch(`${B}/api/targets/import`,{method:"POST",headers:{"content-type":"application/json",...(auth?{authorization:auth}:{})},body:JSON.stringify({roles})}).then(async r=>({status:r.status,body:await r.json().catch(()=>null)}));
const now=Date.now(), DAY=86400000;
const ROLES=[
 {company:"Acme Robotics",company_domain:"acme.example",title:"Senior FP&A Manager",received_at:new Date(now-60000).toISOString(),source:"Gmail",platform:"LinkedIn",email_link:"https://mail.google.com/mail/u/0/#inbox/abc123",posting_url:"https://jobs.example.com/acme/1"},
 {company:"Globex",title:"Finance Business Partner",received_at:now-DAY,source:"Gmail",platform:"Greenhouse",email_link:"https://mail.google.com/mail/u/0/#inbox/def456"},
 {company:"Initech Labs",company_domain:"initech.example",title:"Strategic Finance Lead",received_at:now-3*DAY,source:"Gmail",platform:"Wellfound"}
];

// ---- before the migration: the table as it first shipped, with one row ----
sql(`DROP TABLE IF EXISTS roles; CREATE TABLE roles (id INTEGER PRIMARY KEY AUTOINCREMENT, company TEXT NOT NULL DEFAULT '', company_domain TEXT, title TEXT NOT NULL DEFAULT '', verdict TEXT NOT NULL DEFAULT '' CHECK (verdict IN ('go','hold','pass','')), received_at INTEGER, source TEXT, platform TEXT, email_link TEXT, posting_url TEXT, jd TEXT, hm_person_id INTEGER, field_sources TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER); CREATE UNIQUE INDEX IF NOT EXISTS roles_company_title ON roles (lower(trim(company)), lower(trim(title))); INSERT INTO roles (company, title, received_at, source, platform, field_sources, created_at, updated_at) VALUES ('Legacy Co', 'Old Role', ${Date.now()-10*86400000}, 'Gmail', 'LinkedIn', '{"company":"agent","title":"agent"}', ${Date.now()-10*86400000}, ${Date.now()-10*86400000})`);
for(const m of ["0001-applied.sql","0002-category.sql"])execFileSync(process.env.PA_WRANGLER,["d1","execute","a-y-targets","--local","--persist-to",SP+"/wr","--file",new URL("../../targets/server/migrations/"+m,import.meta.url).pathname],{cwd:SP+"/dev",stdio:"ignore"});
const colsNow=sql("PRAGMA table_info(roles)").map(c=>c.name);
const legacy=sql("SELECT * FROM roles WHERE company='Legacy Co'")[0];
check("migrations add applied_at, applied_match and category; the old row keeps everything, NULL in all three",colsNow.includes("applied_at")&&colsNow.includes("applied_match")&&colsNow.includes("category")&&legacy&&legacy.title==="Old Role"&&legacy.applied_at===null&&legacy.applied_match===null&&legacy.category===null,{colsNow,legacy});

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

// Three more today, each with a verdict: the order ignores it.
const TODAY=[
 {company:"Pied Piper",title:"FP&A Manager",received_at:now-5*60000,verdict:"go",source:"Gmail",platform:"Wellfound"},
 {company:"Hooli",title:"Finance Manager",received_at:now-4*60000,verdict:"pass",source:"Gmail"},
 {company:"Umbrella",title:"Controller",received_at:now-3*60000,verdict:"hold",source:"Gmail",platform:"Greenhouse"}
];
check("three more roles today",(await imp(TODAY)).body.added===3);
sql("UPDATE roles SET created_at = received_at WHERE received_at IS NOT NULL");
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
 const flat=()=>ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].map(e=>e.querySelector('.tg-co').textContent)`);
 const lines=await flat();
 check("one flat list: no day headers, no Clear",await ev(p,`!document.querySelector('.tg-day, .tg-clear, .tg-cask')&&[...document.querySelector('.tg-list').children].every(e=>e.classList.contains('tg-head')||e.classList.contains('tg-row'))`));
 check("newest email first, verdicts ignored",JSON.stringify(lines)==='["Acme Robotics","Umbrella","Hooli","Pied Piper","Globex","Initech Labs","Legacy Co"]',lines);
 check("company stored as first written, not re-cased",lines.includes("Acme Robotics"));
 // the header and its columns, by default
 const order=()=>ev(p,`[...document.querySelectorAll('.tg-head .tg-h[data-col]')].map(h=>h.textContent)`);
 check("a header above the first line, default columns in order",JSON.stringify(await order())==='["Company","Role","Source","Time","Verdict","Mail"]'&&await ev(p,`document.querySelector('.tg-list').firstElementChild.classList.contains('tg-head')&&document.querySelector('.tg-head').nextElementSibling.classList.contains('tg-row')`),await order());
 const bgc=await ev(p,`(()=>{const s=document.createElement('span');s.style.color='var(--bg)';document.body.appendChild(s);const c=getComputedStyle(s).color;s.remove();return c})()`);
 check("header pinned, on the page background, small muted labels",await ev(p,`(()=>{const h=document.querySelector('.tg-head'),cs=getComputedStyle(h),l=getComputedStyle(h.querySelector('.tg-hl')),t=getComputedStyle(document.querySelector('.tg-row .tg-time'));return cs.position==='sticky'&&cs.top==='0px'&&cs.backgroundColor==='${bgc}'&&l.color===t.color&&l.fontSize===t.fontSize})()`));
 const aligned=()=>ev(p,`(()=>{const H={};document.querySelectorAll('.tg-head .tg-h[data-col]').forEach(h=>{const r=h.getBoundingClientRect();H[h.dataset.col]=[r.left,r.width]});return [...document.querySelectorAll('.tg-row')].every(r=>[...r.querySelectorAll('[data-col]')].every(c=>{const b=c.getBoundingClientRect();return Math.abs(b.left-H[c.dataset.col][0])<1&&Math.abs(b.width-H[c.dataset.col][1])<1}))})()`);
 check("every line lines up with the header",await aligned());
 const noHm=()=>ev(p,`!document.querySelector('.tg-hm,.tg-hmc,[data-col=hm],[data-tg-hm]')&&![...document.querySelectorAll('.tg-head .tg-h')].some(h=>/\bHM\b/.test(h.textContent))`);
 check("no HM column in the header or any line",await noHm());
 const sorted=()=>ev(p,`(()=>{const at=Object.fromEntries(__tgRoles.map(r=>[r.id,r.received_at||r.created_at]));const t=[...document.querySelectorAll('.tg-list > .tg-row')].map(e=>at[e.dataset.tg]);return t.length>0&&t.every((x,i)=>i===0||t[i-1]>=x)})()`);
 await ev(p,`fetch('/api/targets').then(r=>r.json()).then(j=>{window.__tgRoles=j.roles;return true})`);
 check("every line newer than the one below it",await sorted());
 // a verdict click does not move the line
 const ap=()=>`.tg-row[data-tg="${ids["Acme Robotics"]}"] .tg-v`;
 await p.clickOn(ap());await wait(150);
 check("clicking 冲 leaves the line where it is",JSON.stringify(await flat())===JSON.stringify(lines),await flat());
 await wait(700);await p.clickOn(ap());await wait(150);
 check("and 待定 too",JSON.stringify(await flat())===JSON.stringify(lines),await flat());
 await wait(700);await p.clickOn(ap());await wait(700);await p.clickOn(ap());await wait(900);
 check("back to none, same place",JSON.stringify(await flat())===JSON.stringify(lines),await flat());
 // the source tag
 const tags=await ev(p,`Object.fromEntries([...document.querySelectorAll('.tg-row')].map(r=>[r.querySelector('.tg-co').textContent,r.querySelector('.tg-src')?.textContent??null]))`);
 check("each line shows its source tag",tags["Acme Robotics"]==="Gmail · LinkedIn"&&tags["Pied Piper"]==="Gmail · Wellfound"&&tags["Umbrella"]==="Gmail · Greenhouse"&&tags["Globex"]==="Gmail · Greenhouse"&&tags["Initech Labs"]==="Gmail · Wellfound",tags);
 check("no platform: the source alone",tags["Hooli"]==="Gmail",tags);
 check("tag right after the title, in the time's grey and size",await ev(p,`(()=>{const r=document.querySelector('.tg-row');const s=r.querySelector('.tg-src'),t=r.querySelector('.tg-time'),cs=getComputedStyle(s),ct=getComputedStyle(t);return s.previousElementSibling.classList.contains('tg-rc')&&cs.color===ct.color&&cs.fontSize===ct.fontSize})()`));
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
 // quick clicks: each one counts, and a late answer never undoes a newer click
 const pp=`.tg-row[data-tg="${ids["Pied Piper"]}"] .tg-v`;
 const ppc=await ev(p,`(()=>{const e=document.querySelector('${pp}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 for(let i=0;i<3;i++){const c=await ev(p,`(()=>{const r=document.querySelector('${pp}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await p.click(c.x,c.y);}
 await wait(1500);
 const pps=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.id===ids["Pied Piper"]);
 check("three quick clicks: 冲 → 待定 → 不冲 → none, on screen and stored",await ev(p,`document.querySelector('${pp}').textContent===''`)&&pps.verdict===""&&pps.field_sources.verdict==="manual",pps);
 // soft delete, then the same role again
 check("delete is soft",(await ev(p,`fetch('/api/targets/roles/${ids["Initech Labs"]}',{method:'DELETE'}).then(r=>r.status)`))===200);
 const r5=await imp([ROLES[2]]);
 const all=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles;
 check("a soft-deleted role is not recreated",r5.body.added===0&&r5.body.skipped===1&&!all.some(r=>r.company==="Initech Labs"),{r5,n:all.length});
 // Delete, from the page: hover shows it, one confirm in the line
 const hrow=`.tg-row[data-tg="${ids.Hooli}"]`;
 await p.mouse("mouseMoved",5,5);await wait(100);
 check("Delete hidden until the row is hovered",await ev(p,`getComputedStyle(document.querySelector('${hrow} .tg-del')).opacity==='0'`));
 const hb=await ev(p,`(()=>{const e=document.querySelector('${hrow}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/3,y:r.y+r.height/2}})()`);
 await p.mouse("mouseMoved",hb.x,hb.y);await wait(150);
 const coral=await ev(p,`(()=>{const s=document.createElement('span');s.style.color='var(--f-coral)';document.body.appendChild(s);const c=getComputedStyle(s).color;s.remove();return c})()`);
 check("hovering the row shows a red Delete at the end",await ev(p,`(()=>{const d=document.querySelector('${hrow} .tg-del'),cs=getComputedStyle(d);return cs.opacity==='1'&&cs.color==='${coral}'&&d.textContent==='Delete'&&!d.nextElementSibling&&!!d.parentNode.querySelector('.tg-mc .tg-mail')})()`));
 await ev(p,`window.__dlg=0;window.confirm=window.alert=window.prompt=()=>{__dlg++;return true};true`);
 await p.clickOn(`${hrow} .tg-del`);await wait(200);
 check("Delete asks once, in the page",await ev(p,`!!document.querySelector('${hrow} .tg-ask .tg-yes')&&!!document.querySelector('${hrow} .tg-ask .tg-no')&&__dlg===0`));
 await p.clickOn(`${hrow} .tg-no`);await wait(300);
 check("Keep it keeps the role",await ev(p,`!!document.querySelector('${hrow}')&&!document.querySelector('${hrow} .tg-ask')`)&&(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.some(r=>r.id===ids.Hooli));
 await p.clickOn(`${hrow} .tg-del`);await wait(200);await p.clickOn(`${hrow} .tg-yes`);await wait(800);
 check("confirm removes the line in place",await ev(p,`!document.querySelector('${hrow}')&&!!document.querySelector('.tg-row[data-tg="${ids.Globex}"]')`));
 check("and the role is gone from the list",!(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.some(r=>r.id===ids.Hooli));
 const r6=await imp([TODAY[1]]);
 check("a re-import does not bring it back",r6.body.added===0&&r6.body.skipped===1&&!(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.some(r=>r.company==="Hooli"),r6);
 check("no browser dialog anywhere",await ev(p,`__dlg===0`));
 // HM is gone from the page; the field stays in the data
 const person=before[1].people.find(x=>!x.deleted_at&&x.full_name);
 await imp([{company:"Acme Robotics",title:"Senior FP&A Manager",hm_person_id:person.id}]);
 await p.clickOn('[data-pipe]');await wait(600);await p.clickOn('[data-targets]');await wait(1500);
 check("a role with an HM: no HM shown in its line or the header",await noHm()&&!(await ev(p,`document.querySelector('${row(ids["Acme Robotics"])}').textContent.includes(${JSON.stringify(person.full_name)})`)));
 check("…and the API still keeps hm_person_id",(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.id===ids["Acme Robotics"]).hm_person_id===person.id);
 // columns: move Source before Role, size Company, reload, reset
 const hc=k=>ev(p,`(()=>{const r=document.querySelector('.tg-head .tg-h[data-col="${k}"] .tg-hl').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,l:r.x}})()`);
 const srcAt=await hc("src"),roleAt=await hc("role");
 await p.drag({x:srcAt.x,y:srcAt.y},{x:roleAt.l+4,y:roleAt.y});await wait(400);
 check("dragging Source before Role moves the header",JSON.stringify(await order())==='["Company","Source","Role","Time","Verdict","Mail"]',await order());
 check("and the column in every line",await ev(p,`[...document.querySelectorAll('.tg-row')].every(r=>JSON.stringify([...r.querySelectorAll('[data-col]')].map(c=>c.dataset.col))==='["company","src","role","time","verdict","mail"]')`)&&await aligned());
 check("Delete still last, not a header column",await ev(p,`[...document.querySelectorAll('.tg-row')].every(r=>r.querySelector('.tg-del')===r.lastElementChild||r.querySelector('.tg-del').nextElementSibling.classList.contains('tg-ask'))&&!document.querySelector('.tg-head [data-tg-drag=del]')`));
 const cw=()=>ev(p,`Math.round(document.querySelector('.tg-head .tg-h[data-col=company]').getBoundingClientRect().width)`);
 const w0=await cw();
 const grip=await ev(p,`(()=>{const r=document.querySelector('[data-tg-grip=company]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.drag(grip,{x:grip.x+70,y:grip.y});await wait(300);
 const w1=await cw();
 check("dragging the edge widens the column",w0===190&&Math.abs(w1-260)<=2,{w0,w1});
 check("every line follows the new width",await aligned());
 await p.drag({x:grip.x+70,y:grip.y},{x:grip.x-400,y:grip.y});await wait(300);
 check("narrowest is about 40px, text cut with an ellipsis",(await cw())===40&&await ev(p,`(()=>{const c=document.querySelector('.tg-row [data-col=company] .tg-co'),cs=getComputedStyle(c);return cs.textOverflow==='ellipsis'&&c.scrollWidth>c.clientWidth})()`));
 const gn=await ev(p,`(()=>{const r=document.querySelector('[data-tg-grip=company]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.drag(gn,{x:gn.x+220,y:gn.y});await wait(300);
 const w2=await cw();
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("order and width survive a reload",JSON.stringify(await order())==='["Company","Source","Role","Time","Verdict","Mail"]'&&(await cw())===w2&&w2>190,{o:await order(),w2,now:await cw()});
 const gr2=await ev(p,`(()=>{const r=document.querySelector('[data-tg-grip=company]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.click(gr2.x,gr2.y,{count:2});await wait(300);
 check("a double click on the edge resets that column",(await cw())===190&&await aligned());
 check("every line the same height, with the header",await ev(p,`new Set([...document.querySelectorAll('.tg-row')].map(r=>r.getBoundingClientRect().height)).size===1`));
 await p.shot(SP+"/targets-desk.png");
 // the header stays at the top while the list scrolls
 const OLD=Array.from({length:30},(_,i)=>({company:`Old Co ${i}`,title:`Analyst ${i}`,received_at:now-(10+(i%15))*DAY,source:"Gmail",platform:"LinkedIn"}));
 await imp(OLD);await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 await ev(p,`document.querySelector('#tg-canvas').scrollTop=600;true`);await wait(200);
 check("the header stays pinned while the list scrolls",await ev(p,`(()=>{const m=document.querySelector('#tg-canvas'),h=document.querySelector('.tg-head').getBoundingClientRect(),c=m.getBoundingClientRect();return m.scrollTop>0&&Math.abs(h.top-c.top)<2&&document.elementFromPoint(h.left+60,h.top+h.height/2).closest('.tg-head')!==null})()`));
 await ev(p,`document.querySelector('#tg-canvas').scrollTop=0;true`);
 const pos=co=>ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].findIndex(e=>e.querySelector('.tg-co').textContent===${JSON.stringify(co)})`);
 // a backfill: written now, its email from yesterday, sits by its email time
 await imp([{company:"Backfill Co",title:"Analyst",received_at:now-DAY+60000,source:"Gmail"}]);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 check("a backfilled role sits by the time its email arrived, not when it was written",(await pos("Backfill Co"))===(await pos("Globex"))-1&&(await pos("Backfill Co"))>(await pos("Pied Piper")),[await pos("Backfill Co"),await pos("Globex")]);
 // no received_at: created_at stands in
 await imp([{company:"No Recv Co",title:"Analyst",source:"Gmail"}]);
 sql(`UPDATE roles SET created_at = ${now-2*DAY} WHERE company = 'No Recv Co'`);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 check("no received_at: placed by created_at",(await pos("No Recv Co"))>(await pos("Globex"))&&(await pos("No Recv Co"))<(await pos("Old Co 0")),[await pos("No Recv Co"),await pos("Globex"),await pos("Old Co 0")]);
 await ev(p,`fetch('/api/targets').then(r=>r.json()).then(j=>{window.__tgRoles=j.roles;return true})`);
 check("the whole list in time order, every role shown",await sorted()&&(await flat()).length===await ev(p,`__tgRoles.length`),await flat());
 check("Clear by hand is gone from the page; the route still answers only an admin",!(await ev(p,`!!document.querySelector('.tg-clear')`))&&(await fetch(`${B}/api/targets/clear`,{method:"POST",headers:{"content-type":"application/json"},body:'{"ids":[1]}'})).status===401);
 // the daily job: expiry after the backup
 await imp([{company:"Expire Old",title:"T31",source:"Gmail"},{company:"Expire Young",title:"T29",source:"Gmail"},{company:"Expire Recv",title:"R31",received_at:now-31*DAY,source:"Gmail"},{company:"Expire Keep",title:"R29",received_at:now-29*DAY,source:"Gmail"}]);
 sql(`UPDATE roles SET created_at = ${Date.now()-31*DAY} WHERE company = 'Expire Old'; UPDATE roles SET created_at = ${Date.now()-29*DAY} WHERE company = 'Expire Young'`);
 const before31=sql("SELECT COUNT(*) n FROM roles WHERE deleted_at IS NULL")[0].n;
 const sch=await fetch(`${B}/__scheduled?cron=17+11+*+*+*`);await wait(2500);
 const ex=Object.fromEntries(sql("SELECT company, deleted_at FROM roles WHERE company LIKE 'Expire%'").map(r=>[r.company,r.deleted_at]));
 check("the daily job soft-deletes a role written 31 days ago, keeps one from 29",sch.ok&&ex["Expire Old"]!==null&&ex["Expire Young"]===null,ex);
 check("expiry counts from the email: received 31 days ago goes, 29 stays, both written today",ex["Expire Recv"]!==null&&ex["Expire Recv"]!==undefined&&ex["Expire Keep"]===null,ex);
 check("and nothing else",sql("SELECT COUNT(*) n FROM roles WHERE deleted_at IS NULL")[0].n===before31-2);
 const r8=await imp([{company:"Expire Old",title:"T31"}]);
 check("an expired role is not recreated",r8.body.added===0&&r8.body.skipped===1,r8);
 check("a backup by hand does not expire",(await ev(p,`fetch('/api/targets/backup',{method:'POST'}).then(r=>r.json())`)).expired===0);
 // applied already: greyed, a tag in place of the pill, in its time place
 const day3=new Date(2026,11,3).toLocaleDateString(undefined,{month:"short",day:"numeric"});
 const AP=[
  {company:"Applied Co",title:"FP&A Lead",received_at:now-2*60000,applied_at:"2026-12-03",applied_match:"exact",source:"Gmail",platform:"LinkedIn",email_link:"https://mail.google.com/mail/u/0/#inbox/ap1"},
  {company:"Maybe Co",title:"Analyst",received_at:now-60000,applied_at:"2026-12-03",applied_match:"maybe",source:"Gmail"},
  {company:"Maybe Two",title:"Planner",received_at:now-3*60000,applied_at:"2026-12-03",applied_match:"maybe",source:"Gmail"}
 ];
 check("import takes applied_at and applied_match",(await imp(AP)).body.added===3);
 check("bad applied values are refused",(await imp([{company:"Bad Apply",title:"X",applied_match:"sure"}])).body.errors.length===1&&(await imp([{company:"Bad Apply",title:"Y",applied_at:"Dec 3"}])).body.errors.length===1);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 const ids2=Object.fromEntries((await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.map(r=>[r.company,r.id]));
 const rw=co=>`.tg-row[data-tg="${ids2[co]}"]`;
 const soft=await ev(p,`getComputedStyle(document.querySelector('.tg-row .tg-time')).color`);
 check("an applied role is greyed with 已投 · date in place of the pill",await ev(p,`(()=>{const r=document.querySelector('${rw("Applied Co")}');return r.classList.contains('applied')&&!r.querySelector('.tg-v')&&r.querySelector('[data-col=verdict] .tg-at').textContent==='已投 · ${day3}'&&getComputedStyle(r.querySelector('.tg-co')).color==='${soft}'&&getComputedStyle(r.querySelector('.tg-role')).color==='${soft}'})()`));
 const flatA=()=>ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].map(e=>[e.querySelector('.tg-co').textContent,e.classList.contains('applied')])`);
 const t1=await flatA();
 await ev(p,`fetch('/api/targets').then(r=>r.json()).then(j=>{window.__tgRoles=j.roles;return true})`);
 check("applied lines stay in their time place, not sunk to the bottom",JSON.stringify(t1.slice(0,5).map(x=>x[0]))==='["Maybe Co","Acme Robotics","Applied Co","Maybe Two","Umbrella"]'&&t1.filter(x=>x[1]).length===3&&!t1.at(-1)[1]&&await sorted(),t1.slice(0,6));
 check("mail and Delete stay on an applied line",await ev(p,`!!document.querySelector('${rw("Applied Co")} a.tg-mail[href*="ap1"]')&&!!document.querySelector('${rw("Applied Co")} .tg-del')`));
 check("可能已投 · date for a maybe",await ev(p,`document.querySelector('${rw("Maybe Co")} .tg-atl').textContent==='可能已投 · ${day3}'`));
 await p.mouse("mouseMoved",5,5);await wait(100);
 check("是 / 不是 hidden until hover",await ev(p,`getComputedStyle(document.querySelector('${rw("Maybe Co")} .tg-am')).opacity==='0'`));
 const mb=await ev(p,`(()=>{const e=document.querySelector('${rw("Maybe Co")}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+40,y:r.y+r.height/2}})()`);
 await p.mouse("mouseMoved",mb.x,mb.y);await wait(150);
 check("hovering shows 是 and 不是",await ev(p,`(()=>{const a=document.querySelector('${rw("Maybe Co")} .tg-am');return getComputedStyle(a).opacity==='1'&&a.textContent==='是不是'})()`));
 await p.clickOn(`${rw("Maybe Co")} [data-tg-am=yes]`);await wait(800);
 check("是 makes it 已投",await ev(p,`(()=>{const r=document.querySelector('${rw("Maybe Co")}');return r.querySelector('.tg-atl').textContent==='已投 · ${day3}'&&!r.querySelector('.tg-am')})()`));
 const m2=await ev(p,`(()=>{const e=document.querySelector('${rw("Maybe Two")}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+40,y:r.y+r.height/2}})()`);
 await p.mouse("mouseMoved",m2.x,m2.y);await wait(150);
 await p.clickOn(`${rw("Maybe Two")} [data-tg-am=no]`);await wait(800);
 check("不是 clears it: a normal line with its pill, back among the others",await ev(p,`(()=>{const r=document.querySelector('${rw("Maybe Two")}');return !r.classList.contains('applied')&&!!r.querySelector('.tg-v')&&!r.querySelector('.tg-at')})()`)&&(await flatA()).findIndex(x=>x[0]==="Maybe Two")===3);
 const st2=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles;
 const mc=st2.find(r=>r.company==="Maybe Co"),mt=st2.find(r=>r.company==="Maybe Two");
 check("both stored by hand",mc.applied_match==="exact"&&mc.field_sources.applied_match==="manual"&&mc.field_sources.applied_at==="manual"&&mt.applied_at===null&&mt.applied_match===null&&mt.field_sources.applied_at==="manual"&&mt.field_sources.applied_match==="manual",{mc,mt});
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("是 and 不是 survive a reload",await ev(p,`(()=>{const a=document.querySelector('${rw("Maybe Co")}'),b=document.querySelector('${rw("Maybe Two")}');return a.querySelector('.tg-atl').textContent==='已投 · ${day3}'&&!b.classList.contains('applied')&&!!b.querySelector('.tg-v')})()`));
 const r9=await imp([{company:"Maybe Co",title:"Analyst",applied_match:"maybe",applied_at:"2026-12-04"},{company:"Maybe Two",title:"Planner",applied_at:"2026-12-05",applied_match:"maybe"}]);
 const st3=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles;
 const mc3=st3.find(r=>r.company==="Maybe Co"),mt3=st3.find(r=>r.company==="Maybe Two");
 check("a later import does not override a manual choice",mc3.applied_match==="exact"&&mc3.applied_at==="2026-12-03"&&mt3.applied_at===null&&mt3.applied_match===null,{r9,mc3,mt3});
 check("rows from before the migration still render",await ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row')].find(x=>x.querySelector('.tg-co').textContent==='Legacy Co');return !!r&&!r.classList.contains('applied')&&!!r.querySelector('.tg-v')&&r.querySelector('.tg-src').textContent==='Gmail · LinkedIn'})()`));
 // category: one of six, a muted tag beside the verdict
 const CATS=["R&D / Product","GTM","Ops / Supply Chain","Corporate","Accounting","Non-finance"];
 const rc=await imp(CATS.map((c,i)=>({company:`Cat Co ${i}`,title:"Finance Manager",received_at:now-(i+1)*1000,source:"Gmail",category:c})));
 check("import takes each of the six categories",rc.body.added===6&&rc.body.errors.length===0,rc.body);
 const bad=await imp([{company:"Cat Bad",title:"A",category:"Finance"},{company:"Cat Bad",title:"B",category:"gtm"},{company:"Cat Bad",title:"C",category:"R&D/Product"}]);
 check("any other value is refused",bad.body.added===0&&bad.body.errors.length===3&&/must be one of/.test(bad.body.errors[0].error),bad.body);
 const gb=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.company==="Globex");
 const rg=await imp([{company:"Globex",title:"Finance Business Partner",category:"Corporate"}]);
 const ga=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.company==="Globex");
 const diff=Object.keys(ga).filter(k=>JSON.stringify(ga[k])!==JSON.stringify(gb[k]));
 check("an existing role gets its category and nothing else changes",rg.body.updated===1&&ga.category==="Corporate"&&ga.verdict===gb.verdict&&JSON.stringify(diff.sort())==='["category","field_sources","updated_at"]'&&JSON.stringify({...ga.field_sources,category:undefined})===JSON.stringify({...gb.field_sources,category:undefined}),{diff,gb,ga});
 await imp([{company:"Globex",title:"Finance Business Partner",category:"GTM"}]);
 check("a later import can set another category",(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.company==="Globex").category==="GTM");
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 const catOf=co=>ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row.wide')].find(x=>x.querySelector('.tg-co').textContent===${JSON.stringify(co)});if(!r)return 'no row';const t=r.querySelector('.tg-cat');return t?{text:t.textContent,nextToVerdict:!!t.closest('[data-col=verdict]')&&(t.previousElementSibling?.classList.contains('tg-v')||t.previousElementSibling?.classList.contains('tg-at')),color:getComputedStyle(t).color,size:getComputedStyle(t).fontSize}:null})()`);
 const cg=await catOf("Globex"),cn=await catOf("Pied Piper");
 check("the tag shows beside the verdict, small and muted",cg&&cg.text==="GTM"&&cg.nextToVerdict&&cg.color===soft&&parseFloat(cg.size)<=12,cg);
 check("no category: nothing shown",cn===null,cn);
 const six=[];for(let i=0;i<CATS.length;i++){const x=await catOf(`Cat Co ${i}`);six.push(x&&x.text)}check("all six show as given",JSON.stringify(six)===JSON.stringify(CATS),six);
 check("the tag is never cut: Verdict widens for it",await ev(p,`[...document.querySelectorAll('.tg-row.wide [data-col=verdict]')].every(c=>c.scrollWidth<=c.clientWidth+0.5)`));
 // Verdict never cuts a tag
 const Y=new Date().getFullYear(),nov28=new Date(Y,10,28).toLocaleDateString(undefined,{month:"short",day:"numeric"}),aug15=new Date(Y,7,15).toLocaleDateString(undefined,{month:"short",day:"numeric"});
 await imp([{company:"Nov Co",title:"Controller",received_at:now-30000,applied_at:`${Y}-11-28`,applied_match:"exact",source:"Gmail"},{company:"Adyen",title:"Finance Manager",received_at:now-20000,applied_at:`${Y}-08-15`,applied_match:"maybe",source:"Gmail",platform:"LinkedIn"}]);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 const full=co=>ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row')].find(x=>x.querySelector('.tg-co').textContent===${JSON.stringify(co)});if(!r)return null;const c=r.querySelector('[data-col=verdict]').getBoundingClientRect(),t=r.querySelector('.tg-at'),tb=t.getBoundingClientRect(),l=t.querySelector('.tg-atl'),am=t.querySelector('.tg-am');const inside=b=>b.left>=c.left-0.5&&b.right<=c.right+0.5&&b.width>0;return {text:l.textContent,cut:l.scrollWidth>l.clientWidth,inside:inside(tb)&&(!am||inside(am.getBoundingClientRect()))}})()`);
 const nv=await full("Nov Co"),ad=await full("Adyen");
 check(`"已投 · ${nov28}" shows in full, no ellipsis`,nv&&nv.text===`已投 · ${nov28}`&&!nv.cut&&nv.inside,nv);
 check(`"可能已投 · ${aug15}" with 是 / 不是 shows in full`,ad&&ad.text===`可能已投 · ${aug15}`&&!ad.cut&&ad.inside,ad);
 const widest=()=>ev(p,`Math.max(...[...document.querySelectorAll('.tg-row.wide [data-col=verdict] > *')].map(e=>Math.ceil(e.getBoundingClientRect().width)))`);
 const vw=()=>ev(p,`Math.round(document.querySelector('.tg-head .tg-h[data-col=verdict]').getBoundingClientRect().width)`);
 const vg=await ev(p,`(()=>{const r=document.querySelector('[data-tg-grip=verdict]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.drag(vg,{x:vg.x-300,y:vg.y});await wait(300);
 const wv=await widest(),vNow=await vw();
 check("dragging Verdict narrower stops at the widest tag",Math.abs(vNow-wv)<=1&&wv>=100&&!(await full("Adyen")).cut&&(await full("Adyen")).inside&&(await full("Nov Co")).inside,{vNow,wv});
 // Time: date and time together, Los Angeles, never cut
 const laTime=t=>`${new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric"}).format(new Date(t))} · ${new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"}).format(new Date(t))}`;
 const allR=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles;
 const shownT=await ev(p,`Object.fromEntries([...document.querySelectorAll('.tg-row.wide')].map(r=>[r.dataset.tg,r.querySelector('[data-col=time]').textContent]))`);
 const withR=allR.filter(r=>r.received_at&&shownT[r.id]!==undefined);
 check("every line's Time is its own Los Angeles date and time",withR.length>5&&withR.every(r=>shownT[r.id]===laTime(r.received_at)),withR.filter(r=>shownT[r.id]!==laTime(r.received_at)).slice(0,3).map(r=>[r.company,shownT[r.id],laTime(r.received_at)]));
 const gT=allR.find(r=>r.company==="Globex"),tT=allR.find(r=>r.company==="Pied Piper");
 check("same format on Today and Yesterday lines",/^[A-Z][a-z]{2} \d{1,2} · \d{1,2}:\d{2} [AP]M$/.test(shownT[tT.id])&&/^[A-Z][a-z]{2} \d{1,2} · \d{1,2}:\d{2} [AP]M$/.test(shownT[gT.id]),[shownT[tT.id],shownT[gT.id]]);
 const tcut=()=>ev(p,`[...document.querySelectorAll('.tg-row.wide [data-col=time]')].some(c=>c.scrollWidth>c.clientWidth+0.5)`);
 const twid=()=>ev(p,`({col:Math.round(document.querySelector('.tg-head .tg-h[data-col=time]').getBoundingClientRect().width),text:Math.max(...[...document.querySelectorAll('.tg-row.wide [data-col=time] > *')].map(e=>Math.ceil(e.getBoundingClientRect().width)))})`);
 const tw0=await twid();
 check("Time is as wide as its text needs, no more, nothing cut",!(await tcut())&&Math.abs(tw0.col-tw0.text)<=1,tw0);
 const tg=await ev(p,`(()=>{const r=document.querySelector('[data-tg-grip=time]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.drag(tg,{x:tg.x-200,y:tg.y});await wait(300);
 check("dragging Time narrower stops at its text",!(await tcut())&&Math.abs((await twid()).col-tw0.text)<=1,await twid());
 check("default order ends with Mail, then Delete",(await order()).at(-1)==='Mail'&&await ev(p,`[...document.querySelectorAll('.tg-row.wide')].every(r=>{const c=[...r.querySelectorAll('[data-col]')].map(x=>x.dataset.col);return c.at(-1)==='mail'&&r.querySelector('[data-col=mail]').nextElementSibling===r.querySelector('.tg-del')})`));
 await ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row')].find(x=>x.querySelector('.tg-co').textContent==='Adyen');r.scrollIntoView({block:'center'});return true})()`);
 const adb=await ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row')].find(x=>x.querySelector('.tg-co').textContent==='Adyen').getBoundingClientRect();return {x:r.x+40,y:r.y+r.height/2}})()`);
 await p.mouse("mouseMoved",adb.x,adb.y);await wait(150);
 await p.shot(SP+"/targets-applied.png");
 // a layout saved under the old key gives way once to the new default
 await ev(p,`localStorage.removeItem('shsf-targets-cols2');localStorage.setItem('shsf-targets-cols',JSON.stringify({order:["hm","company","role","src","time","verdict","mail"],w:{company:222,verdict:41}}));true`);
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 const mig=await ev(p,`({o:[...document.querySelectorAll('.tg-head .tg-h[data-col]')].map(h=>h.dataset.col),cw:Math.round(document.querySelector('.tg-head .tg-h[data-col=company]').getBoundingClientRect().width),old:localStorage.getItem('shsf-targets-cols'),neu:JSON.parse(localStorage.getItem('shsf-targets-cols2')||'null')})`);
 check("an old saved order is replaced by the new default, its widths kept but Verdict's",JSON.stringify(mig.o)==='["company","role","src","time","verdict","mail"]'&&mig.cw===222&&mig.old===null&&mig.neu&&!('verdict' in mig.neu.w)&&(await vw())>=(await widest())-1,mig);
 await ev(p,`localStorage.setItem('shsf-targets-cols2',JSON.stringify({order:["role","hm","verdict","company","src","time","mail"],w:{company:205,hm:130}}));localStorage.setItem('shsf-targets-cols',JSON.stringify({order:["hm","company","role","src","time","verdict","mail"],w:{}}));true`);
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("only once: an order saved after that stays; a saved hm is dropped, the rest keep their order and width",JSON.stringify(await ev(p,`[...document.querySelectorAll('.tg-head .tg-h[data-col]')].map(h=>h.dataset.col)`))==='["role","verdict","company","src","time","mail"]'&&(await cw())===205&&await noHm(),await ev(p,`[...document.querySelectorAll('.tg-head .tg-h[data-col]')].map(h=>h.dataset.col)`));
 check("a saved layout without dates: no date filter",await ev(p,`document.querySelector('.tg-fl').hidden&&!document.querySelector('[data-tg-f=time].on')&&document.querySelectorAll('.tg-list > .tg-row').length`)===(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.length);
 await ev(p,`localStorage.removeItem('shsf-targets-cols2');localStorage.removeItem('shsf-targets-cols');true`);
 await imp([{company:"Maybe Three",title:"Lead",applied_at:"2026-12-03",applied_match:"maybe",source:"Gmail"}]);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 const id3=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.find(r=>r.company==="Maybe Three").id;
 // column filters: Verdict (+ Category), Company, Source platform
 await imp([{company:"Night Owl",title:"Night Analyst",received_at:Date.parse("2026-12-10T06:30:00Z"),source:"Gmail",platform:"Lever"},{company:"Filter Go GTM",title:"FP&A",verdict:"go",category:"GTM",received_at:now-7*60000,source:"Gmail",platform:"LinkedIn"},{company:"Filter Go Acct",title:"Accountant",verdict:"go",category:"Accounting",received_at:now-8*60000,source:"Gmail",platform:"Greenhouse"},{company:"Filter Hold GTM",title:"Analyst",verdict:"hold",category:"GTM",received_at:now-9*60000,source:"Gmail",platform:"LinkedIn"}]);
 await p.clickOn('[data-pipe]');await wait(500);await p.clickOn('[data-targets]');await wait(1500);
 const fr=(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles,N=fr.length;
 await ev(p,`fetch('/api/targets').then(r=>r.json()).then(j=>{window.__tgRoles=j.roles;return true})`);
 const vOf=r=>r.applied_at?(r.applied_match==="maybe"?"可能已投":"已投"):({go:"冲",hold:"待定",pass:"不冲"})[r.verdict]||"";
 const shownIds=()=>ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].map(e=>+e.dataset.tg)`);
 const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
 const fstate=()=>ev(p,`({line:document.querySelector('.tg-fl').hidden?null:document.querySelector('.tg-fl').textContent,on:[...document.querySelectorAll('.tg-fi.on')].map(b=>b.dataset.tgF),pop:!document.querySelector('.tg-pop').hidden})`);
 check("no filter by default: every role, no Showing line, no icon filled",(await shownIds()).length===N&&(await fstate()).line===null&&(await fstate()).on.length===0,await fstate());
 check("a small filter icon on Company, Source, Time and Verdict only",JSON.stringify(await ev(p,`[...document.querySelectorAll('.tg-head [data-tg-f]')].map(b=>b.dataset.tgF).sort()`))==='["company","src","time","verdict"]');
 await p.clickOn('[data-tg-f=verdict]');await wait(200);
 const pv=await ev(p,`({heads:[...document.querySelectorAll('.tg-pop .tg-fh')].map(h=>h.textContent),opts:[...document.querySelectorAll('.tg-pop input[data-tg-fk=verdict]')].map(i=>[i.value,+i.closest('label').querySelector('.tg-fn').textContent]),cats:[...document.querySelectorAll('.tg-pop input[data-tg-fk=category]')].map(i=>i.value)})`);
 const vCount={};fr.forEach(r=>{const v=vOf(r);vCount[v]=(vCount[v]||0)+1});
 check("Verdict's checklist: the values present with their counts, then Category",JSON.stringify(pv.heads)==='["Verdict","Category"]'&&pv.opts.every(([v,n])=>vCount[v]===n)&&pv.opts.length===Object.keys(vCount).length&&pv.opts[0][0]==="冲"&&pv.cats.includes("GTM")&&pv.cats.at(-1)==="",pv);
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="冲"]');await wait(300);
 const goIds=fr.filter(r=>vOf(r)==="冲").map(r=>r.id);
 check("Verdict = 冲 shows only 冲 rows",same(await shownIds(),goIds)&&goIds.length>=2&&await ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].every(r=>r.querySelector('.tg-v')?.textContent==='冲')`),{shown:(await shownIds()).length,goIds:goIds.length});
 const fs1=await fstate();
 check("the Verdict icon filled, Showing N of total by the title",fs1.on.join()==="verdict"&&fs1.line===`Showing ${goIds.length} of ${N} · Clear filters`&&fs1.pop,fs1);
 check("still newest first",await sorted());
 await p.clickOn('.tg-pop input[data-tg-fk=category][value="GTM"]');await wait(300);
 const goGtm=fr.filter(r=>vOf(r)==="冲"&&r.category==="GTM").map(r=>r.id);
 check("冲 + GTM combine with AND",same(await shownIds(),goGtm)&&goGtm.length>=1&&goGtm.length<goIds.length&&(await fstate()).line.startsWith(`Showing ${goGtm.length} of ${N}`),{shown:await shownIds(),goGtm});
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="待定"]');await wait(300);
 const orIds=fr.filter(r=>["冲","待定"].includes(vOf(r))&&r.category==="GTM").map(r=>r.id);
 check("inside one column OR: 冲 or 待定, still GTM",same(await shownIds(),orIds)&&orIds.length>goGtm.length,{shown:await shownIds(),orIds});
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="待定"]');await wait(300);
 await ev(p,`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));true`);await wait(100);
 check("Escape closes the checklist, the filter stays",!(await fstate()).pop&&same(await shownIds(),goGtm));
 // Source platform, and an outside click closes
 await p.clickOn('[data-tg-f=src]');await wait(200);
 check("Source's checklist lists platforms",await ev(p,`[...document.querySelectorAll('.tg-pop input[data-tg-fk=platform]')].map(i=>i.value).includes('LinkedIn')`));
 await p.clickOn('.tg-pop input[data-tg-fk=platform][value="Greenhouse"]');await wait(300);
 check("a third column ANDs too: nothing left",(await shownIds()).length===0&&(await fstate()).line.startsWith(`Showing 0 of ${N}`));
 await p.clickOn('.tg-pop input[data-tg-fk=platform][value="Greenhouse"]');await wait(300);
 await p.mouse("mousePressed",600,30);await p.mouse("mouseReleased",600,30);await wait(150);
 check("a click outside closes it",!(await fstate()).pop);
 // remembered on this device, with the layout
 const saved=await ev(p,`JSON.parse(localStorage.getItem('shsf-targets-cols2')).f`);
 check("saved with the column layout",JSON.stringify(saved)==='{"verdict":["冲"],"category":["GTM"]}',saved);
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("filters survive a reload",same(await shownIds(),goGtm)&&(await fstate()).line.startsWith(`Showing ${goGtm.length} of ${N}`)&&(await fstate()).on.join()==="verdict",await fstate());
 await p.clickOn('[data-tg-f=company]');await wait(200);
 check("Company's checklist, every company once with its count",await ev(p,`(()=>{const o=[...document.querySelectorAll('.tg-pop input[data-tg-fk=company]')];return o.length===new Set(o.map(i=>i.value)).size&&o.some(i=>i.value==='Filter Go GTM'&&i.closest('label').querySelector('.tg-fn').textContent==='1')})()`));
 await p.clickOn('.tg-fclr');await wait(300);
 const fs2=await fstate();
 check("Clear filters restores every role, the line and the filled icons go",(await shownIds()).length===N&&fs2.line===null&&fs2.on.length===0&&!fs2.pop&&JSON.stringify(await ev(p,`JSON.parse(localStorage.getItem('shsf-targets-cols2')).f`))==='{}',fs2);
 // Date: a From / To range on Time, by the California day of received_at (or created_at)
 {const LAF=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"});
  const dayOf=r=>LAF.format(new Date(r.received_at||r.created_at)),ids_=f=>fr.filter(f).map(r=>r.id);
  const setD=(b,v)=>ev(p,`(()=>{const i=document.querySelector('.tg-pop input[data-tg-fd=${b}]');i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));return i.value})()`);
  const escP=()=>ev(p,`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));true`);
  const savedD=()=>ev(p,`JSON.parse(localStorage.getItem('shsf-targets-cols2')).d||{}`);
  const night=fr.find(r=>r.company==="Night Owl");
  check("Night Owl's email: Dec 10 in UTC, Dec 9 in California",new Date(night.received_at).toISOString().slice(0,10)==="2026-12-10"&&dayOf(night)==="2026-12-09");
  await p.clickOn('[data-tg-f=time]');await wait(200);
  check("Time's funnel opens the same popover: one Date section, From and To date inputs",await ev(p,`(()=>{const s=document.querySelectorAll('.tg-pop');const i=[...document.querySelectorAll('.tg-pop input[data-tg-fd]')];return s.length===1&&!s[0].hidden&&[...s[0].querySelectorAll('.tg-fh')].map(h=>h.textContent).join()==='Date'&&i.map(x=>x.dataset.tgFd+':'+x.type).join()==='from:date,to:date'&&[...s[0].querySelectorAll('.tg-fdl > span')].map(x=>x.textContent).join()==='From,To'})()`));
  await setD('from','2026-12-10');await wait(200);
  {const want=ids_(r=>dayOf(r)>="2026-12-10"),st=await fstate();
   check("From only: that California day and later",same(await shownIds(),want)&&!want.includes(night.id)&&want.length>0&&want.length<N&&st.line===`Showing ${want.length} of ${N} · Clear filters`,{st,n:want.length});
   check("…the Time funnel shows filled",st.on.join()==="time"&&await ev(p,`getComputedStyle(document.querySelector('[data-tg-f=time] path')).fill!=='none'`),st);}
  await p.shot(SHOTS+"/targets-date-desk.png");
  await setD('from','');await wait(150);
  check("clearing From removes that bound: no filter",(await shownIds()).length===N&&(await fstate()).line===null&&(await fstate()).on.length===0&&JSON.stringify(await savedD())==='{}');
  await setD('to','2026-12-09');await wait(200);
  {const want=ids_(r=>dayOf(r)<="2026-12-09");check("To only: that California day and earlier",same(await shownIds(),want)&&want.includes(night.id)&&want.length<N,{got:await shownIds(),want});}
  await setD('from','2026-12-09');await wait(200);
  check("the same day in both: only that day",same(await shownIds(),ids_(r=>dayOf(r)==="2026-12-09"))&&(await shownIds()).includes(night.id),await shownIds());
  await setD('to','2026-12-10');await wait(200);
  check("a UTC Dec 10 that is Dec 9 in California stays in a Dec 9 range, out of Dec 10 alone",(await shownIds()).includes(night.id)&&(await setD('from','2026-12-10'),await wait(200),!(await shownIds()).includes(night.id)));
  // AND with the others, and the Filter button's panel: Date first
  const d0=dayOf(fr.find(r=>r.company==="Filter Go GTM"));
  await setD('to','');await setD('from',d0);await wait(150);await escP();await wait(100);
  await p.clickOn('[data-tg-f=verdict]');await wait(200);await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="冲"]');await wait(300);
  check("Date ANDs with Verdict",same(await shownIds(),ids_(r=>vOf(r)==="冲"&&dayOf(r)>=d0))&&JSON.stringify((await fstate()).on.sort())==='["time","verdict"]',await fstate());
  await escP();await wait(100);
  await ev(p,`document.querySelector('.tg-fbtn').click();true`);await wait(200);
  check("the Filter button's panel: Date first, above Verdict, with its bound",await ev(p,`[...document.querySelectorAll('.tg-pop .tg-fh')].map(h=>h.textContent).join()==='Date,Verdict,Category,Company,Source platform'&&document.querySelector('.tg-pop input[data-tg-fd=from]').value===${JSON.stringify(d0)}`));
  await escP();await wait(100);
  check("the range is saved with the column layout",JSON.stringify(await savedD())===JSON.stringify({from:d0}),await savedD());
  await p.goto(`${B}/`);await wait(2500);
  await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
  check("the range survives a reload",same(await shownIds(),ids_(r=>vOf(r)==="冲"&&dayOf(r)>=d0))&&(await fstate()).on.includes("time"),await fstate());
  await p.clickOn('[data-tg-f=time]');await wait(200);
  check("…its From shown in the popover",await ev(p,`document.querySelector('.tg-pop input[data-tg-fd=from]').value===${JSON.stringify(d0)}&&document.querySelector('.tg-pop input[data-tg-fd=to]').value===''`));
  await escP();await wait(100);
  await p.clickOn('.tg-fclr');await wait(300);
  check("Clear filters clears the dates too",(await shownIds()).length===N&&(await fstate()).line===null&&(await fstate()).on.length===0&&JSON.stringify(await savedD())==='{}');
  await p.clickOn('[data-tg-f=time]');await wait(200);
  check("…and the inputs are empty",await ev(p,`[...document.querySelectorAll('.tg-pop input[data-tg-fd]')].every(i=>i.value==='')`));
  await escP();await wait(100);}
 // 全选: a select-all row atop every checklist
 const fa=(k)=>ev(p,`(()=>{const a=document.querySelector('.tg-pop input[data-tg-fa=${k}]'),b=[...document.querySelectorAll('.tg-pop input[data-tg-fk=${k}]')];return a?{checked:a.checked,dash:a.indeterminate,on:b.filter(i=>i.checked).length,all:b.length}:null})()`);
 await p.clickOn('[data-tg-f=verdict]');await wait(200);
 check("全选 is the first row of each checklist, a hairline below it",await ev(p,`[...document.querySelectorAll('.tg-pop .tg-fs')].every(s=>{const r=s.children[1];return r&&r.classList.contains('tg-fa')&&r.textContent==='全选'&&r.querySelector('input[type=checkbox][data-tg-fa]')&&getComputedStyle(r).borderBottomStyle==='solid'&&getComputedStyle(r).borderBottomWidth==='1px'})&&document.querySelectorAll('.tg-pop .tg-fa').length===2`));
 {const f=await fa("verdict");check("nothing ticked: 全选 empty, no dash",f&&!f.checked&&!f.dash&&f.on===0,f);}
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="冲"]');await wait(300);
 {const f=await fa("verdict");check("some ticked: 全选 shows the dash",f.dash&&!f.checked&&f.on===1,f);}
 await p.clickOn('.tg-pop input[data-tg-fa=verdict]');await wait(300);
 {const f=await fa("verdict"),st=await fstate();
  check("全选 with some unticked ticks them all",f.on===f.all&&f.checked&&!f.dash,f);
  check("…every value ticked is no filter: every role, no Showing line, icon not filled",(await shownIds()).length===N&&st.line===null&&st.on.length===0,st);}
 await p.clickOn('.tg-pop input[data-tg-fa=verdict]');await wait(300);
 {const f=await fa("verdict"),st=await fstate();
  check("全选 with all ticked unticks them all",f.on===0&&!f.checked&&!f.dash,f);
  check("…still every role, no Showing line",(await shownIds()).length===N&&st.line===null,st);}
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="冲"]');await wait(300);
 await p.clickOn('.tg-pop input[data-tg-fa=category]');await wait(300);
 {const f=await fa("category");check("全选 on Category ticks every category",f.on===f.all&&f.checked,f);}
 check("…冲 AND every category: the 冲 rows",same(await shownIds(),goIds)&&(await fstate()).line.startsWith(`Showing ${goIds.length} of ${N}`));
 await p.clickOn('.tg-pop input[data-tg-fk=category][value="GTM"]');await wait(300);
 const goNoGtm=fr.filter(r=>vOf(r)==="冲"&&r.category!=="GTM").map(r=>r.id);
 {const f=await fa("category");check("one category unticked: the dash, and the rows and the Showing line follow",f.dash&&same(await shownIds(),goNoGtm)&&(await fstate()).line===`Showing ${goNoGtm.length} of ${N} · Clear filters`&&(await fstate()).on.join()==="verdict",{f,st:await fstate(),goNoGtm});}
 await p.goto(`${B}/`);await wait(2500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>{if(!(e.target instanceof HTMLImageElement))__errs.push(e.message)},true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 check("全选 state survives a reload: the rows and the Showing line",same(await shownIds(),goNoGtm)&&(await fstate()).line.startsWith(`Showing ${goNoGtm.length} of ${N}`));
 await p.clickOn('[data-tg-f=verdict]');await wait(200);
 {const v=await fa("verdict"),c=await fa("category");check("…and the boxes: Verdict's 全选 dashed for 冲, Category's dashed with GTM off",v.dash&&v.on===1&&c.dash&&c.on===c.all-1,{v,c});}
 await p.clickOn('[data-tg-f=company]');await wait(200);
 {const f=await fa("company");check("Company has its 全选 too",f&&!f.checked&&f.all>3,f);}
 await p.clickOn('.tg-fclr');await wait(300);
 check("Clear filters again: every role",(await shownIds()).length===N&&(await fstate()).line===null);
 // the search box by the title: Company, Role and Verdict's tags, at the start of a word
 const type=(q,v)=>ev(p,`(()=>{const i=document.querySelector(${JSON.stringify(q)});i.focus();i.value=${JSON.stringify(v)};i.dispatchEvent(new InputEvent('input',{bubbles:true}));return document.activeElement===i})()`);
 const esc=(q)=>ev(p,`document.querySelector(${JSON.stringify(q)}).dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));true`);
 const cos=()=>ev(p,`[...document.querySelectorAll('.tg-list > .tg-row')].map(e=>e.querySelector('.tg-co').textContent)`);
 check("search sits right beside the title",await ev(p,`(()=>{const t=document.querySelector('.tg-title').getBoundingClientRect(),q=document.querySelector('.tg-qi').getBoundingClientRect();return q.left>t.right&&q.left-t.right<40&&q.top<t.bottom&&q.bottom>t.top})()`));
 check("typing keeps the focus; company by the start of a word, any case",await type('.tg-qi','ROBO')&&JSON.stringify(await cos())==='["Acme Robotics"]',await cos());
 check("…with the Showing line, no Clear filters",(await fstate()).line===`Showing 1 of ${N}`,await fstate());
 await type('.tg-qi','obotics');check("the middle of a word does not match",(await cos()).length===0);
 await type('.tg-qi','business');check("Role is searched",JSON.stringify(await cos())==='["Globex"]',await cos());
 await type('.tg-qi','acme fp&a');check("several words: each must start a word, across the columns",JSON.stringify(await cos())==='["Acme Robotics"]',await cos());
 await type('.tg-qi','(');check("punctuation is plain text, no error",Array.isArray(await cos()));
 await type('.tg-qi','冲');check("冲 finds 冲 and not 不冲",same(await shownIds(),goIds),await cos());
 const maybeIds=fr.filter(r=>vOf(r)==="可能已投").map(r=>r.id);
 await type('.tg-qi','可能');check("可能 finds the 可能已投 tags",same(await shownIds(),maybeIds)&&maybeIds.length>0);
 await type('.tg-qi','gtm');check("the category tag in Verdict is searched too",same(await shownIds(),fr.filter(r=>/(^|[^a-z0-9])gtm/i.test([r.company,r.title,r.category].join("\n"))).map(r=>r.id)));
 await type('.tg-qi','wellfound');check("Source is not searched",(await cos()).length===0);
 await ev(p,`(()=>{const i=document.querySelector('.tg-qi');i.value='';i.dispatchEvent(new InputEvent('input',{bubbles:true}));i.value='chong';i.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}));return true})()`);
 check("half-typed pinyin does not filter",(await cos()).length===N);
 await ev(p,`(()=>{const i=document.querySelector('.tg-qi');i.value='冲';i.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));return true})()`);
 check("…the finished word does",same(await shownIds(),goIds));
 // on top of a filter, and back
 await p.clickOn('[data-tg-f=verdict]');await wait(200);await p.clickOn('.tg-pop input[data-tg-fk=category][value="GTM"]');await wait(300);
 check("search and filter combine with AND",same(await shownIds(),goGtm)&&(await fstate()).line===`Showing ${goGtm.length} of ${N} · Clear filters`,await fstate());
 await p.clickOn('.tg-qx');await wait(200);
 check("× empties the search, the filter stays",same(await shownIds(),fr.filter(r=>r.category==="GTM").map(r=>r.id))&&await ev(p,`document.querySelector('.tg-qi').value===''&&document.querySelector('.tg-qx').hidden`));
 await type('.tg-qi','冲');await p.clickOn('.tg-fclr');await wait(200);
 check("Clear filters leaves the search",same(await shownIds(),goIds)&&(await fstate()).line===`Showing ${goIds.length} of ${N}`);
 await esc('.tg-qi');check("emptied: every role again, no Showing line",(await shownIds()).length===N&&(await fstate()).line===null);
 // a search box atop a checklist, only over 8 options
 const opts=()=>ev(p,`[...document.querySelectorAll('.tg-pop [data-tg-fk]')].filter(i=>i.offsetParent).map(i=>i.value)`);
 for(const k of ["company","src","verdict"]){await p.clickOn(`[data-tg-f=${k}]`);await wait(200);
  const n=(await opts()).length,has=await ev(p,`!!document.querySelector('.tg-pop .tg-pqi')`);
  check(`${k}: the box shows only with more than 8 options (${n})`,has===(n>8),{n,has});
  await esc('.tg-pop');await wait(100);}
 await p.clickOn('[data-tg-f=company]');await wait(200);
 const allCo=await opts();
 check("the company box is on top, above the list",allCo.length>8&&await ev(p,`document.querySelector('.tg-pop').firstElementChild.classList.contains('tg-pqi')`));
 await p.clickOn('.tg-pop input[data-tg-fk=company][value="Globex"]');await wait(200);
 await type('.tg-pqi','FILTER go');
 check("options by the start of a word, any case",same(await opts(),["Filter Go GTM","Filter Go Acct"]),await opts());
 await p.shot(SP+"/targets-search.png");
 await p.clickOn('.tg-pop input[data-tg-fa=company]');await wait(300);
 check("全选 ticks only what the search shows; a hidden tick is kept",same(await cos(),["Globex","Filter Go GTM","Filter Go Acct"]),await cos());
 await type('.tg-pqi','ilter');check("no option: No match",(await opts()).length===0&&await ev(p,`!document.querySelector('.tg-pe').hidden&&!document.querySelector('.tg-pop .tg-fa').offsetParent`));
 await type('.tg-pqi','');check("emptied: every option back",same(await opts(),allCo));
 await type('.tg-pqi','fil');await esc('.tg-pqi');await wait(100);check("Escape in the box closes the checklist, as in Sweet Spot",!(await fstate()).pop);
 const look=(q)=>ev(p,`(()=>{const e=document.querySelector(${JSON.stringify(q)}),c=getComputedStyle(e);return [e.classList.contains('sb-i'),...['borderRadius','borderBottomWidth','borderBottomColor','backgroundColor','fontSize','paddingLeft','paddingRight'].map(k=>c[k])].join()})()`);
 const lookT=await look('.tg-qi');await p.clickOn('[data-pipe]');await wait(1200);const lookS=await look('.psq');
 check("both pages use the one search box, with the same look",lookT.startsWith('true')&&lookT===lookS&&await ev(p,`document.querySelector('.pcoq').classList.contains('sb-line')`),{lookT,lookS});
 await p.clickOn('[data-targets]');await wait(1200);
 await p.clickOn('.tg-fclr');await wait(300);
 check("after the searches: every role",(await shownIds()).length===N&&(await fstate()).line===null);
 // phone: one column, time under the title
 await p.emulate({width:390,height:844});await p.clickOn('[data-targets]');await wait(900);
 check("phone: the time sits under the title",await ev(p,`(()=>{const r=document.querySelector('${row(ids["Acme Robotics"])}');const a=r.querySelector('.tg-what').getBoundingClientRect(),t=r.querySelector('.tg-time').getBoundingClientRect();return document.body.classList.contains('targets-open')&&a.height>0&&t.height>0&&t.top>=a.bottom-1&&Math.abs(t.left-a.left)<2&&r.getBoundingClientRect().right<=391})()`));
 check("phone: the source tag sits with the time",await ev(p,`(()=>{const r=document.querySelector('${row(ids["Acme Robotics"])}');const s2=r.querySelector('.tg-time .tg-src2');return getComputedStyle(r.querySelector('.tg-what .tg-src')).display==='none'&&getComputedStyle(s2).display!=='none'&&r.querySelector('.tg-time').textContent.endsWith('Gmail · LinkedIn')})()`));
 check("phone: Delete always shown",await ev(p,`[...document.querySelectorAll('.tg-row .tg-del')].every(d=>getComputedStyle(d).opacity==='1'&&d.getBoundingClientRect().right<=391&&d.getBoundingClientRect().width>0)`));
 check("phone: the applied tag shows, 是 / 不是 always visible",await ev(p,`(()=>{const r=document.querySelector('.tg-row[data-tg="${id3}"]'),a=r.querySelector('.tg-at'),b=a.getBoundingClientRect(),rb=r.getBoundingClientRect();return getComputedStyle(r.querySelector('.tg-am')).opacity==='1'&&b.width>0&&b.right<=rb.right&&b.bottom<=rb.bottom+1&&a.querySelector('.tg-atl').textContent.startsWith('可能已投')})()`));
 check("phone: the category rides the second line with time and source",await ev(p,`(()=>{const r=[...document.querySelectorAll('.tg-row')].find(x=>x.querySelector('.tg-co').textContent==='Globex');return r.querySelector('.tg-time').textContent.endsWith(' · GTM')&&!r.querySelector('.tg-cat')})()`));
 check("phone: no header, no dragging",await ev(p,`!document.querySelector('.tg-head')&&!document.querySelector('[data-tg-grip],[data-tg-drag]')`));
 check("phone: a Filter link by the title, no header icons",await ev(p,`getComputedStyle(document.querySelector('.tg-fbtn')).display!=='none'&&!document.querySelector('[data-tg-f]')`));
 await p.clickOn('.tg-fbtn');await wait(250);
 check("phone: the bottom sheet: Date first, then all four filters",await ev(p,`(()=>{const s=document.querySelector('.tg-pop'),r=s.getBoundingClientRect();return !s.hidden&&s.classList.contains('sheet')&&Math.abs(r.bottom-innerHeight)<1&&r.left===0&&Math.abs(r.width-innerWidth)<1&&[...s.querySelectorAll('.tg-fh')].map(h=>h.textContent).join()==='Date,Verdict,Category,Company,Source platform'})()`));
 check("phone: the Date section shows From and To, inside the sheet",await ev(p,`(()=>{const i=[...document.querySelectorAll('.tg-pop.sheet .tg-fd input[type=date]')];return i.length===2&&i.every(x=>{const b=x.getBoundingClientRect();return b.width>100&&b.height>0&&b.left>=0&&b.right<=innerWidth})})()`));
 check("phone: no HM in any line",await noHm()&&await ev(p,`[...document.querySelectorAll('.tg-row')].every(r=>!/\bHM\b/.test(r.textContent))`));
 check("phone: 全选 heads all four checklists in the sheet",await ev(p,`[...document.querySelectorAll('.tg-pop.sheet .tg-fs:not(.tg-fd)')].map(s=>s.children[1]&&s.children[1].classList.contains('tg-fa')&&s.children[1].textContent==='全选'&&s.children[1].getBoundingClientRect().height>=30).join()==='true,true,true,true'`));
 await ev(p,`(()=>{const i=document.querySelector('.tg-pop input[data-tg-fd=from]');i.value='2026-12-09';i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(250);
 check("phone: a From date in the sheet filters the lines",(await fstate()).line.startsWith("Showing ")&&(await fstate()).pop);
 await p.shot(SHOTS+"/targets-date-phone.png");
 await ev(p,`(()=>{const i=document.querySelector('.tg-pop input[data-tg-fd=from]');i.value='';i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(200);
 check("phone: one search box atop the sheet",await ev(p,`document.querySelectorAll('.tg-pop.sheet .tg-pqi').length===1`));
 {const h0=await ev(p,`document.querySelector('.tg-pop').offsetHeight`);await type('.tg-pqi','green');
  check("phone: it searches all four, the sheet keeps its height",same(await opts(),["Greenhouse"])&&await ev(p,`document.querySelector('.tg-pop').offsetHeight`)===h0,await opts());
  await p.shot(SHOTS+"/targets-phone-sheet.png");await type('.tg-pqi','');}
 check("phone: title, search and Filter share one line",await ev(p,`(()=>{const [t,q,f]=['.tg-title','.tg-q','.tg-fbtn'].map(s=>document.querySelector(s).getBoundingClientRect());return q.left>t.right&&f.left>q.right&&f.right<=390&&q.width>90&&f.top<t.bottom})()`));
 await p.clickOn('.tg-pop input[data-tg-fa=platform]');await wait(300);
 {const f=await fa("platform");check("phone: 全选 ticks every platform, no filter",f.on===f.all&&f.checked&&(await fstate()).line===null,f);}
 await p.clickOn('.tg-pop input[data-tg-fa=platform]');await wait(300);
 {const f=await fa("platform");check("phone: 全选 again unticks them all",f.on===0&&!f.checked,f);}
 await p.clickOn('.tg-pop input[data-tg-fk=verdict][value="冲"]');await wait(300);
 check("phone: 冲 filters the lines too",(await shownIds()).length===goIds.length&&(await fstate()).line.startsWith(`Showing ${goIds.length} of`));
 await p.clickOn('[data-tg-pclose]');await wait(150);
 check("phone: Done closes the sheet",!(await fstate()).pop);
 await p.clickOn('.tg-fclr');await wait(300);
 check("phone: Clear filters, every line back",(await fstate()).line===null&&(await shownIds()).length===(await ev(p,`fetch('/api/targets').then(r=>r.json())`)).roles.length);
 check("phone: every line the same height",await ev(p,`new Set([...document.querySelectorAll('.tg-row')].map(r=>r.getBoundingClientRect().height)).size===1`));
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
