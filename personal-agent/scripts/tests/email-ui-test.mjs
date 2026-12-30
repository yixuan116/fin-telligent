import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
// data: a few more people, emails, a third long post for Sam
const ck=(await fetch(`${B}/join?t=ADMINTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const H={cookie:ck,"content-type":"application/json"};
const post=(p,b)=>fetch(B+"/api/pipeline"+p,{method:"POST",headers:H,body:JSON.stringify(b)}).then(r=>r.json());
await post("/import",{people:[
 {full_name:"Priya Natarajan",company:"Initrode",title:"Vice President, Financial Planning & Analysis and Strategic Finance",role_type:"hm"},
 {full_name:"Marcus Bell",company:"Initrode",title:"Senior Director, FP&A",role_type:"hm",reports_to_name:"Priya Natarajan"},
 {full_name:"Hana Sato",company:"Umbrella",title:"Head of Finance",role_type:"hm"},
 {full_name:"Leo Grant",company:"Umbrella",title:"Talent Acquisition Lead",role_type:"recruiter"}],
 posts:[{full_name:"Priya Natarajan",company:"Initrode",hiring_for:"Manager, FP&A",post_date:"2026-12-05",link:"example.com/p1",source_screenshot:"e1"},
 {full_name:"Marcus Bell",company:"Initrode",hiring_for:"Senior Financial Analyst",post_date:"2026-11-28",source_screenshot:"e2"},
 {full_name:"Hana Sato",company:"Umbrella",hiring_for:"Controller",post_date:"2026-11-02",link:"example.com/h",source_screenshot:"e3"},
 {full_name:"Sam Ortiz",company:"Acme",hiring_for:"Director of Financial Planning and Analysis, Global Commercial Operations and Pricing",post_date:"2026-11-15",link:"example.com/long",source_screenshot:"e4"}]});
let L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
const id=n=>L.people.find(p=>p.full_name===n).id;
const SAM=id("Sam Ortiz"),JO=id("Jo Wu"),HANA=id("Hana Sato");
await post("/emails",{person_id:SAM,email:"sam.ortiz@acme.example",source:"CareerShift",by:"manual"});
await post("/emails",{person_id:SAM,email:"sortiz@acme.example",source:"Hunter"});
await post("/emails",{person_id:SAM,email:"s.ortiz.personal.long.address@mail.example.com",source:"Apollo"});
await post("/emails",{person_id:id("Priya Natarajan"),email:"priya.natarajan@initrode.example",source:"Apollo"});
await post("/emails",{person_id:JO,email:"jo@globex.example",source:"Hunter"});

const prof=SP+"/chrome-prof-e";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1440,1000"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(q,o)};
 await p.emulate({width:1440,height:1000,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));localStorage.removeItem('shsf-pipe-colw');true`);
 if(!(await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')`))) await p.clickOn('[data-pipe]');
 await wait(600);
 if(await ev(p,`!!document.querySelector('.otrees')`)){await p.clickOn('[data-pp=view][data-v=table]');await wait(500);}
 const row=(pid)=>`tr[data-row="${pid}"]`;
 check("Work email column after Company",await ev(p,`[...document.querySelectorAll('.pt thead th')].map(t=>t.textContent).slice(0,8).join('|')==='Full name|状态|Found via|Title|Role|Company|Work email|Hiring for'`));
 check("one row per person",await ev(p,`document.querySelectorAll('.pt tbody tr[data-row]').length===new Set([...document.querySelectorAll('.pt tbody tr[data-row]')].map(r=>r.dataset.row)).size`));
 const hs=await ev(p,`[...new Set([...document.querySelectorAll('.pt tbody tr[data-row]')].map(r=>Math.round(r.getBoundingClientRect().height)))]`);
 check("every closed row the same height",hs.length===1,hs);
 check("first email, grey source tag, +2",await ev(p,`(()=>{const c=document.querySelector('${row(SAM)} td.pem');const f=c.querySelector('.pent');return f.querySelector('.pev').textContent==='sam.ortiz@acme.example'&&f.querySelector('.ptag').textContent==='CareerShift'&&f.querySelector('.pn').textContent==='+2'&&c.querySelector('.pmore').getBoundingClientRect().height===0})()`));
 check("hiring shows newest post +2",await ev(p,`(()=>{const f=document.querySelector('${row(SAM)} td[data-stack=post] .pent');return f.querySelector('.pev').textContent==='FP&A Manager'&&f.querySelector('.pn').textContent==='+2'})()`));
 check("+N pills one size",await ev(p,`new Set([...document.querySelectorAll('.pt .pn')].map(n=>getComputedStyle(n).fontSize+getComputedStyle(n).lineHeight+getComputedStyle(n).paddingLeft)).size===1`));
 check("long title cut with ellipsis",await ev(p,`(()=>{const v=[...document.querySelectorAll('.pt [data-pe$=":title"] .pev')].find(v=>/Strategic/.test(v.textContent));return v.scrollWidth>v.clientWidth})()`));
 check("cells share a vertical centre",await ev(p,`(()=>{const r=document.querySelector('${row(SAM)}');const ys=[r.querySelector('.pnm .pe'),r.querySelector('[data-pe$=":title"] .pev'),r.querySelector('td.pem .pev'),r.querySelector('.pdt .pev')].map(e=>{const b=e.getBoundingClientRect();return Math.round(b.top+b.height/2)});return Math.max(...ys)-Math.min(...ys)<=1})()`));
 // resting: no controls
 await p.eval(`(()=>{})()`);
 await ev(p,`true`);
 const rest=async()=>ev(p,`[...document.querySelectorAll('.pt :is(.pxx,.pact button,.paddl,.pph)')].every(e=>getComputedStyle(e).visibility==='hidden')`);
 await p.clickOn('h1');await wait(200);
 check("resting rows show no controls",await rest());
 await p.shot(SP+"/em-collapsed-view.png");
 // hover shows them
 const box=await ev(p,`(()=>{const r=document.querySelector('${row(JO)} td[data-pe$=":company"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await p.clickOn(`${row(JO)} td.pcn .pav`).catch(()=>{});
 // (that opened a file chooser label? no: label click opens nothing in headless) – use hover via mouse move instead
 check("row hover shows controls",await ev(p,`(()=>{const r=document.querySelector('${row(JO)}');return r.matches(':hover')&&getComputedStyle(r.querySelector('.pact button')).visibility==='visible'})()`));
 // expand Sam via email cell
 const before=await ev(p,`({next:document.querySelector('${row(SAM)}').nextElementSibling.getBoundingClientRect().top,head:document.querySelector('.pt thead th').getBoundingClientRect().left+','+document.querySelector('.pt thead th').getBoundingClientRect().width})`);
 await p.clickOn(`${row(SAM)} td.pem`);await wait(450);
 const after=await ev(p,`({open:document.querySelector('${row(SAM)}').classList.contains('open'),next:document.querySelector('${row(SAM)}').nextElementSibling.getBoundingClientRect().top,head:document.querySelector('.pt thead th').getBoundingClientRect().left+','+document.querySelector('.pt thead th').getBoundingClientRect().width,editing:!!document.querySelector('.pemed')})`);
 check("click email cell with +N opens the row (no editor yet)",after.open&&!after.editing,after);
 check("rows below pushed down, header unmoved",after.next>before.next+40&&after.head===before.head,{before,after});
 check("all emails shown in full, + Add email there",await ev(p,`(()=>{const c=document.querySelector('${row(SAM)} td.pem');const es=[...c.querySelectorAll('[data-em]')];return es.length===3&&es.every(e=>e.getBoundingClientRect().height>0)&&!!c.querySelector('.paddl')&&getComputedStyle(c.querySelector('.pn')).display==='none'&&es.every(e=>{const v=e.querySelector('.pev');return v.scrollWidth<=v.clientWidth+1})})()`));
 check("all posts shown, entries level across Hiring/Date",await ev(p,`(()=>{const cs=[...document.querySelectorAll('${row(SAM)} td[data-stack=post]')];return cs.length===2&&[0,1,2].every(i=>{const t=cs.map(c=>Math.round(c.querySelector('.pent[data-i="'+i+'"]').getBoundingClientRect().top));return t.every(x=>x===t[0])})})()`));
 check("long post text in full when open",await ev(p,`(()=>{const v=[...document.querySelectorAll('${row(SAM)} [data-pe$=":hiring_for"] .pev')].find(v=>/Pricing/.test(v.textContent));return v.scrollWidth<=v.clientWidth+1&&v.getBoundingClientRect().height>30})()`));
 // full-page screenshots
 const full=async(f)=>{await ev(p,`(()=>{const s=document.createElement('style');s.id='__shot';s.textContent='#dock{display:none!important}';document.head.append(s);return true})()`);const h=await ev(p,`Math.ceil(document.querySelector('.pt').getBoundingClientRect().bottom+document.querySelector('#pipe-canvas').scrollTop+60)`);await p.emulate({width:1440,height:Math.max(1000,h),dpr:1,mobile:false});await wait(500);await ev(p,`document.querySelector('#pipe-canvas').scrollTop=0;true`);await wait(200);await p.shot(f);await ev(p,`document.getElementById('__shot').remove();true`);await p.emulate({width:1440,height:1000,dpr:1,mobile:false});await wait(300);};
 await full(SP+"/em-expanded.png");
 // edit an entry: source
 await p.clickOn(`${row(SAM)} [data-em] .ptag`);await wait(300);
 check("click entry edits email + source",await ev(p,`(()=>{const e=document.querySelector('.pemed');return !!e&&e.querySelector('.pemi').value==='sam.ortiz@acme.example'&&e.querySelector('.psrc').value==='CareerShift'&&document.activeElement===e.querySelector('.pemi')})()`));
 await ev(p,`(()=>{const s=document.querySelector('.pemed .psrc');s.focus();s.value='CareerShift (Dec)';return true})()`);await p.key("Enter");await wait(700);
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("edit saved, row still open",L.emails.some(e=>e.source==="CareerShift (Dec)"&&e.created_by==="manual")&&await ev(p,`document.querySelector('${row(SAM)}').classList.contains('open')`));
 // add one
 await p.clickOn(`${row(SAM)} .paddl`);await wait(300);
 await ev(p,`(()=>{const e=document.querySelector('.pemed');e.querySelector('.pemi').value='not-an-email at all';e.querySelector('.psrc').value='typed by me';e.querySelector('.psrc').focus();return true})()`);await p.key("Enter");await wait(700);
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("+ Add email saves free text as manual",L.emails.some(e=>e.person_id===SAM&&e.email==="not-an-email at all"&&e.source==="typed by me"&&e.created_by==="manual"));
 // remove one with one confirm
 await ev(p,`window.__conf=0;window.confirm=()=>{__conf++;return true};true`);
 const hid=L.emails.find(e=>e.email==="sortiz@acme.example").id;
 await p.clickOn(`[data-pp=delem][data-id="${hid}"]`);await wait(700);
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("× removes with one confirm",(await ev(p,`__conf`))===1&&!L.emails.some(e=>e.id===hid));
 // edit second post in place, delete third
 const q2=await ev(p,`document.querySelector('${row(SAM)} td[data-stack=post] .pent[data-i="1"]').dataset.pe`);
 await p.clickOn(`${row(SAM)} [data-pe="${q2}"]`);await wait(200);
 await ev(p,`document.activeElement.value='Senior FP&A Analyst III';true`);await p.key("Enter");await wait(700);
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("expanded post editable in place",L.posts.some(q=>q.hiring_for==="Senior FP&A Analyst III"));
 // collapse by clicking elsewhere
 await p.clickOn('h1');await wait(450);
 check("click elsewhere closes the row, height back",await ev(p,`(()=>{const r=document.querySelector('${row(SAM)}');return !r.classList.contains('open')&&Math.round(r.getBoundingClientRect().height)===${hs[0]}})()`));
 check("closed again: +N back",await ev(p,`document.querySelector('${row(SAM)} td.pem .pn').textContent==='+2'`));
 // person with no emails: click goes straight to adding
 await p.clickOn(`${row(HANA)} td.pem`);await wait(300);
 check("no emails: click opens an empty editor",await ev(p,`!!document.querySelector('${row(HANA)} .pemed')&&document.activeElement.classList.contains('pemi')`));
 await ev(p,`(()=>{const e=document.querySelector('.pemed');e.querySelector('.pemi').value='hana@umbrella.example';e.querySelector('.psrc').value='Apollo';return true})()`);await p.key("Enter");await wait(700);
 check("saved first email",await ev(p,`document.querySelector('${row(HANA)} td.pem .pev').textContent==='hana@umbrella.example'`));
 // opening another row closes the first
 await p.clickOn(`${row(SAM)} td[data-stack=post]`);await wait(400);
 check("only one row open at a time",await ev(p,`document.querySelectorAll('.pt tr.open').length===1&&document.querySelector('${row(SAM)}').classList.contains('open')`));
 await p.clickOn('h1');await wait(400);
 // search by email and by source
 await ev(p,`(()=>{const i=document.querySelector('.psq');i.value='umbrella.example';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(300);
 check("search finds by email",await ev(p,`[...document.querySelectorAll('.pt tbody tr[data-row]')].map(r=>+r.dataset.row).join()==='${HANA}'`));
 await ev(p,`(()=>{const i=document.querySelector('.psq');i.value='careershift';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(300);
 {const got=await ev(p,`[...document.querySelectorAll(".pt tbody tr[data-row]")].map(r=>+r.dataset.row).join()`);check("search finds by source",got.split(",").includes(String(SAM))&&!got.split(",").includes(String(HANA)),{got,SAM});}
 await p.clickOn('.psx');await wait(300);
 // resize email column
 const g=await p.at('.pcr[data-ck=email]');const w0=await ev(p,`document.querySelector('th[data-ck=email]').getBoundingClientRect().width`);
 await p.drag(g,{x:g.x+60,y:g.y});await wait(300);
 check("Work email column resizes",Math.abs((await ev(p,`document.querySelector('th[data-ck=email]').getBoundingClientRect().width`))-(w0+60))<=4);
 await ev(p,`localStorage.removeItem('shsf-pipe-colw');true`);await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];true`);
 await full(SP+"/em-collapsed.png");
 // one email from several sources: one line, its tags side by side
 const SH=process.env.PA_SHOTS||SP;
 await post("/emails",{person_id:JO,email:"  JO@Globex.example ",source:"Apollo",by:"manual"});
 await ev(p,`window.__errs=[];true`);await p.goto(`${B}/`);await wait(1800);
 const jo=()=>ev(p,`(()=>{const c=document.querySelector('${row(JO)} td.pem');const ls=[...c.querySelectorAll(':scope>.pent, .pmore .pent[data-em]')];const f=ls[0];return {lines:ls.length,email:f.querySelector('.pev').textContent,tags:[...f.querySelectorAll('.ptag')].map(t=>t.textContent),pn:f.querySelector('.pn')?.textContent||'',top:[...f.querySelectorAll('.ptag')].map(t=>Math.round(t.getBoundingClientRect().top)),h:Math.round(document.querySelector('${row(JO)}').getBoundingClientRect().height)}})()`);
 let J=await jo();
 check("one email from two sources: one line, two tags in the order added, no +N",J.lines===1&&J.email==="jo@globex.example"&&J.tags.join("|")==="Hunter|Apollo"&&J.pn===""&&J.top[0]===J.top[1],J);
 check("...and the row height stays as it was",J.h===hs[0],{J,hs});
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("...stored as two entries, as before",L.emails.filter(e=>e.person_id===JO).length===2);
 await post("/emails",{person_id:JO,email:"jwu@globex.example",source:"Hunter",by:"manual"});
 await p.goto(`${B}/`);await wait(1800);
 J=await jo();
 check("two different emails still show +1",J.pn==="+1"&&J.tags.join("|")==="Hunter|Apollo"&&J.h===hs[0],J);
 await p.clickOn(`${row(JO)} td.pem`);await wait(450);
 J=await jo();
 check("open row: the grouped line, then the other email",await ev(p,`document.querySelector('${row(JO)}').classList.contains('open')&&!document.querySelector('.pemed')`)&&J.lines===2,J);
 check("open row: each source its own ×",await ev(p,`document.querySelectorAll('${row(JO)} td.pem .pemg .pes .pxx').length===2&&[...document.querySelectorAll('${row(JO)} td.pem .pemg .pxx')].every(x=>getComputedStyle(x).visibility==='visible')`));
 await p.shot(SH+"/email-group-desktop.png");
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 const ap=L.emails.find(e=>e.person_id===JO&&e.source==="Apollo"),hu=L.emails.find(e=>e.person_id===JO&&e.source==="Hunter"&&/^jo@/.test(e.email));
 await p.clickOn(`${row(JO)} .pes[data-em="${ap.id}"] .ptag`);await wait(300);
 check("a source tag opens its own entry's edit",await ev(p,`(()=>{const e=document.querySelector('.pemed');return !!e&&e.querySelector('.psrc').value==='Apollo'})()`));
 await p.key("Escape");await wait(400);
 await ev(p,`window.__conf=0;window.confirm=()=>{__conf++;return true};true`);
 if(!(await ev(p,`document.querySelector('${row(JO)}').classList.contains('open')`))){await p.clickOn(`${row(JO)} td.pem`);await wait(450);}
 await p.clickOn(`${row(JO)} [data-pp=delem][data-id="${ap.id}"]`);await wait(700);
 L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
 check("removing one source: one confirm, only that entry goes",(await ev(p,`__conf`))===1&&!L.emails.some(e=>e.id===ap.id)&&L.emails.some(e=>e.id===hu.id));
 J=await jo();
 check("...the email stays with its other source",J.email==="jo@globex.example"&&J.tags.join("|")==="Hunter",J);
 await ev(p,`(()=>{const i=document.querySelector('.psq');i.value='jo@globex';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(300);
 check("search still finds the email",(await ev(p,`[...document.querySelectorAll('.pt tbody tr[data-row]')].map(r=>+r.dataset.row).join()`))===String(JO));
 await p.clickOn('.psx');await wait(300);
 await post("/emails",{person_id:JO,email:"jo@globex.example",source:"Apollo",by:"manual"});
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 // phone: the grouped line, open
 await p.emulate({width:390,height:844});await wait(500);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(300);
 await ev(p,`(()=>{const c=document.querySelector('${row(JO)} td.pem');c.scrollIntoView({block:'center',inline:'center'});return true})()`);await wait(300);
 await p.clickOn(`${row(JO)} td.pem`);await wait(500);
 check("phone: the grouped line opens with its tags",await ev(p,`document.querySelector('${row(JO)}').classList.contains('open')&&document.querySelectorAll('${row(JO)} .pemg .pes').length===2`));
 await p.shot(SH+"/email-group-phone.png");
 await p.clickOn('h1');await wait(400);
 await p.emulate({width:1440,height:1000,dpr:1,mobile:false});await wait(400);
 // phone: controls only when open
 await p.emulate({width:390,height:844});await wait(500);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(300);
 check("phone: no page-wide sideways overflow",await ev(p,`document.documentElement.scrollWidth<=390`));
 await p.shot(SP+"/em-phone.png");
 check("no page errors",(await ev(p,`window.__errs`)).length===0,await ev(p,`window.__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
