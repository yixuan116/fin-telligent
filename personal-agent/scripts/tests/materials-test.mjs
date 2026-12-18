/* Key Materials as a library: three sections made from the old free page,
   folding that survives a reload, one search across every section, quick
   capture into a section, and Claude's write path (POST
   /api/materials/items with the bearer token). Runs on the fixture state,
   with the Key Materials page replaced by made-up blocks shaped like the
   real ones (a LinkedIn line, school dates, the Yale OCS link, two text
   replacement lines, blank lines) and written the way the old page wrote
   them: no sections. */
import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN,SHOTS=process.env.PA_SHOTS||SP, B="http://127.0.0.1:8799", TOKEN="test-materials-token";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const sql=(args)=>{const out=execFileSync(process.env.PA_WRANGLER,["d1","execute","personal-agent-db","--local","--persist-to",SP+"/wr","--json",...args],{cwd:SP+"/dev",encoding:"utf8",stdio:["ignore","pipe","ignore"],maxBuffer:1<<26});return JSON.parse(out.slice(out.indexOf("[")))[0].results};
const CID="c1795812602618608";

/* ---- the old page, as the old app saved it ---- */
const SEED=[
 {id:101,t:"p",text:"Linkedin: "},
 {id:102,t:"p",text:"School\tDate\tSource\nExample College: May 1 2026"},
 {id:103,t:"p",text:"Example University BS\tJune 1, 2009\tdegree certificate\nAnother School MSc\tNovember 1, 2010\ttranscript"},
 {id:104,t:"p",text:""},
 {id:105,t:"p",text:""},
 {id:106,t:"p",text:"Yale OCS · How to Find Email Addresses for Networking: https://ocs.yale.edu/resources/how-to-find-email-addresses-for-networking/"},
 {id:107,t:"p",text:"文本替换快捷键 mylinked → LinkedIn: https://www.linkedin.com/in/example"},
 {id:108,t:"p",text:"文本替换快捷键 mygit → GitHub: https://github.com/example/example"},
 {id:109,t:"p",text:"Hayward hills trailhead, parking on Garin Ave"},
 {id:110,t:"p",text:""},
 {id:111,t:"p",text:"⛰️ Example ridge trail\n📍 1 Example Rd"}
];
const row=sql(["--command","SELECT user_id, state FROM states"])[0];
const st0=JSON.parse(row.state);
st0.pages[CID]=SEED;delete st0.secs;
/* Renamed since, as the real page was: it is known by its id. */
st0.canvases.find(c=>c.id===CID).name="🏠 Home Base";
const q=s=>"'"+String(s).replace(/'/g,"''")+"'";
const seedSql=SP+"/materials-seed.sql";
(await import("node:fs")).writeFileSync(seedSql,`UPDATE states SET state=${q(JSON.stringify(st0))}, updated_at=${Date.now()} WHERE user_id=${q(row.user_id)};`);
sql(["--file",seedSql]);
const others=s=>{const o=JSON.parse(JSON.stringify(s));delete o.pages[CID];delete o.secs;delete o.active;delete o.seq;return JSON.stringify({canvases:o.canvases,events:o.events,tasks:o.tasks,pages:o.pages,fields:o.fields,vals:o.vals,settings:o.settings,msgs:o.msgs})};

const prof=SP+"/chrome-prof-materials";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
let p;
const sections=()=>ev(p,`[...document.querySelectorAll('.ksec')].map(s=>({id:s.dataset.sec,name:s.querySelector('.ksn').textContent,count:s.querySelector('.ksc')?.textContent,shut:s.classList.contains('kshut'),blocks:[...s.querySelectorAll('.bl')].map(x=>+x.dataset.b)}))`);
const server=()=>ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
const search=async v=>{await ev(p,`(()=>{const i=document.querySelector('#ksearch');i.focus();i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(150)};
const post=(body,headers={})=>fetch(B+"/api/materials/items",{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)}).then(async r=>({status:r.status,body:await r.json().catch(()=>null)}));
try{
 p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(s,o)=>{await p.eval(`document.querySelector(${JSON.stringify(s)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(s,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`localStorage.removeItem('shsf-kfold');localStorage.removeItem('shsf-klast');true`);
 await p.goto(`${B}/`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(600);

 /* ---- the migration ---- */
 let secs=await sections();
 check("three sections, in order",JSON.stringify(secs.map(s=>s.name))===JSON.stringify(["基本信息","求职材料","生活 · Hiking"]),secs);
 const k1=SEED.filter(x=>x.id!==106&&x.id!==111).map(x=>x.id);
 check("基本信息 holds LinkedIn, schools, text replacements and the rest, in their order",JSON.stringify(secs[0].blocks)===JSON.stringify(k1),secs[0].blocks);
 check("求职材料 holds the Yale OCS line",JSON.stringify(secs[1].blocks)===JSON.stringify([106]),secs[1].blocks);
 check("生活 · Hiking holds the place (the line with 📍)",JSON.stringify(secs[2].blocks)===JSON.stringify([111]),secs[2]);
 check("each heading shows its item count",secs.map(s=>s.count).join()==="6,1,1",secs.map(s=>s.count));
 const mig=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}']`);
 check("block count unchanged, every text unchanged",mig.length===SEED.length&&SEED.every((x,i)=>mig[i].id===x.id&&mig[i].text===x.text),mig);
 check("the heading is a small serif",await ev(p,`(()=>{const c=getComputedStyle(document.querySelector('.ksn'));return /Cormorant/.test(c.fontFamily)&&parseFloat(c.fontSize)<=22})()`));
 check("links stay clickable",await ev(p,`document.querySelector('[data-bt="106"] a.blink')?.getAttribute('href')==='https://ocs.yale.edu/resources/how-to-find-email-addresses-for-networking/'`));

 /* ---- folding, remembered on this device ---- */
 await p.clickOn('[data-kfold="k2"]');await wait(200);
 secs=await sections();
 check("a click on the heading folds the section",secs[1].shut&&secs[1].blocks.length===0&&!secs[0].shut,secs);
 await p.goto(`${B}/`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
 if(!(await ev(p,`!!document.querySelector('.ksec')`))){await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(500)}
 secs=await sections();
 check("the fold survives a reload",secs[1].shut&&!secs[0].shut&&!secs[2].shut,secs);

 /* ---- search ---- */
 await search("Yale");
 secs=await sections();
 check("search Yale shows only that block, under its heading",secs.length===1&&secs[0].name==="求职材料"&&JSON.stringify(secs[0].blocks)===JSON.stringify([106]),secs);
 check("and unfolds the folded section that has it",!secs[0].shut);
 const marks=await ev(p,`[...document.querySelectorAll('[data-bt="106"] mark')].map(m=>m.textContent)`);
 check("the match is highlighted, in the text and in the link",marks.join()==="Yale,yale",marks);
 check("the search box keeps focus while typing",await ev(p,`document.activeElement.id==='ksearch'`));
 await search("yale");
 check("case does not matter",JSON.stringify((await sections()).map(s=>s.blocks))===JSON.stringify([[106]]));
 await search("文本替换");
 secs=await sections();
 check("Chinese finds both text replacement lines",secs.length===1&&JSON.stringify(secs[0].blocks)===JSON.stringify([107,108]),secs);
 await search("linkedin");
 secs=await sections();
 check("a match inside a link is found and marked, the link still a link",JSON.stringify(secs[0].blocks)===JSON.stringify([101,107])&&await ev(p,`!!document.querySelector('[data-bt="107"] a.blink mark')`),secs);
 await search("zzz-nothing");
 check("no match says so",await ev(p,`!document.querySelector('.ksec')&&/Nothing matches/.test(document.querySelector('.knone')?.textContent||'')`));
 await search("Yale");
 await p.key("Escape");await wait(150);
 secs=await sections();
 check("Esc restores the page, the fold as it was",await ev(p,`document.querySelector('#ksearch').value===''`)&&secs.length===3&&secs[1].shut&&secs[0].blocks.length===k1.length,secs);
 await p.clickOn('[data-kfold="k2"]');await wait(150);
 check("a second click unfolds it",!(await sections())[1].shut,await sections());

 /* ---- quick capture ---- */
 check("capture offers the three sections",JSON.stringify(await ev(p,`[...document.querySelectorAll('#kcsec option')].map(o=>o.textContent)`))===JSON.stringify(["基本信息","求职材料","生活 · Hiking"]));
 await ev(p,`(()=>{const s=document.querySelector('#kcsec');s.value='k3';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await p.clickOn('#kcap');await p.type("Hayward Regional Shoreline loop");await p.key("Enter");await wait(300);
 secs=await sections();
 const hay=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.text==='Hayward Regional Shoreline loop')`);
 check("Enter adds the text as a block in the chosen section",hay&&hay.s==="k3"&&JSON.stringify(secs[2].blocks)===JSON.stringify([hay.id,111])&&secs[2].count==="2",{secs,hay});
 check("and the line is cleared, ready for the next",await ev(p,`document.querySelector('#kcap').value===''&&document.activeElement.id==='kcap'`));
 await p.type("Example capture for the top");await ev(p,`(()=>{const s=document.querySelector('#kcsec');s.value='k1';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await p.clickOn('#kcap');await p.key("Enter");await wait(300);
 secs=await sections();
 const top=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.text==='Example capture for the top')`);
 check("a capture goes to the top of its section",top&&secs[0].blocks[0]===top.id&&secs[0].blocks.length===k1.length+1,secs[0]);
 await wait(2500);
 let srv=await server();
 check("captures are saved, with their sections",srv.pages[CID].length===SEED.length+2&&srv.secs[CID].length===3&&srv.pages[CID].find(x=>x.id===hay.id)?.s==="k3",srv.pages[CID].length);
 await p.goto(`${B}/`);await wait(1500);
 if(!(await ev(p,`!!document.querySelector('.ksec')`))){await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(500)}
 check("the section picker defaults to the last one used",await ev(p,`document.querySelector('#kcsec').value==='k1'`));
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);

 /* ---- search across sections ---- */
 await search("hayward");
 secs=await sections();
 check("search Hayward finds a block in any section",JSON.stringify(secs.map(s=>[s.name,s.blocks]))===JSON.stringify([["基本信息",[109]],["生活 · Hiking",[hay.id]]]),secs);
 await search("");
 secs=await sections();
 check("clearing the box restores every block",secs.length===3&&secs.reduce((n,s)=>n+s.blocks.length,0)===SEED.length+2&&await ev(p,`!document.querySelector('.bt mark')`),secs);

 /* ---- the page still edits as a page ---- */
 await p.clickOn('[data-bp="106"]');await wait(250);
 const after106=await ev(p,`(()=>{const L=JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'],i=L.findIndex(x=>x.id===106);return L[i+1]})()`);
 check("the + under a block adds one below it, in the same section",after106&&after106.s==="k2"&&await ev(p,`document.activeElement.dataset.bt==='${after106.id}'`),after106);
 await p.type("Cover letter notes");await wait(200);
 check("typing writes that block",await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.id===${after106.id}).text==='Cover letter notes'`));
 await p.clickOn('[data-bt="102"]');await p.key("End");await wait(100);
 await ev(p,`(()=>{const el=document.querySelector('[data-bt="102"]');const r=document.createRange();r.selectNodeContents(el);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('insertText',false,' (edited)');return true})()`);await wait(200);
 check("an existing block edits in place",await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.id===102).text.endsWith(' (edited)')`));
 await p.clickOn('.ptitle');await wait(300);

 /* ---- sections: add, rename, delete ---- */
 await p.clickOn('[data-kadd]');await wait(250);
 check("+ Section adds one, its name ready to type",await ev(p,`document.activeElement.dataset.kren!==undefined&&document.activeElement.textContent==='New section'`));
 await p.type("Temp");await p.key("Enter");await wait(300);
 secs=await sections();
 const tmp=secs[secs.length-1];
 check("renamed in place",tmp.name==="Temp"&&secs.length===4,secs.map(s=>s.name));
 await p.clickOn(`.ksec[data-sec="${tmp.id}"] [data-bt]`);await p.type("x");await wait(200);
 const tb=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.s==='${tmp.id}')`);
 check("typing on an empty section's line makes a block in that section",tb&&tb.text==="x",tb);
 await p.clickOn(`[data-kopt="${tmp.id}"]`);await wait(150);
 check("a section with something in it offers no Delete",await ev(p,`!document.querySelector('[data-kdel]')`));
 await p.clickOn(`[data-kopt="${tmp.id}"]`);await wait(100);
 await p.clickOn(`[data-bt="${tb.id}"]`);await p.key("End");await p.key("Backspace");await wait(200);
 await p.clickOn('.ptitle');await wait(200);
 await p.clickOn(`[data-kopt="${tmp.id}"]`);await wait(150);
 check("an empty section offers a red Delete",await ev(p,`(()=>{const d=document.querySelector('[data-kdel="${tmp.id}"]');return !!d&&/rgb\\(19[0-9], 5[0-9], 4[0-9]\\)/.test(getComputedStyle(d).color)})()`),await ev(p,`getComputedStyle(document.querySelector('[data-kdel]')||document.body).color`));
 await p.clickOn(`[data-kdel="${tmp.id}"]`);await wait(150);
 check("Delete asks once, in the page",await ev(p,`!!document.querySelector('[data-kdelok="${tmp.id}"]')&&/Delete Temp\\?/.test(document.querySelector('.kact').textContent)`)&&(await sections()).length===4);
 await p.clickOn(`[data-kdelok="${tmp.id}"]`);await wait(200);
 check("and then the section is gone, its blank line with it",(await sections()).length===3&&!(await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].some(x=>x.s==='${tmp.id}')`)));
 await p.clickOn('[data-kopt="k1"]');await wait(150);
 check("a section with items offers no Delete",await ev(p,`!document.querySelector('[data-kdel]')&&!!document.querySelector('[data-krename="k1"]')`));
 await p.clickOn('[data-krename="k1"]');await wait(150);
 await ev(p,`(()=>{const el=document.activeElement;const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('insertText',false,'基本信息 ');return true})()`);
 await p.key("Escape");await wait(150);
 check("Esc leaves a rename unchanged",(await sections())[0].name==="基本信息");

 /* ---- Claude's write path ---- */
 await wait(2500);
 let r=await post({section:"生活 · Hiking",text:"Mission Peak at sunrise"},{authorization:`Bearer ${TOKEN}`});
 srv=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
 const hk=srv.pages[CID].filter(x=>x.s==="k3").map(x=>x.text);
 check("POST with the token adds a block at the top of that section",r.status===201&&r.body.sectionCreated===false&&hk[0]==="Mission Peak at sunrise"&&hk[1]==="Hayward Regional Shoreline loop",{r,hk});
 r=await post({section:"Reading list",text:"https://example.com/a-good-read"},{authorization:`Bearer ${TOKEN}`});
 srv=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
 const rl=srv.secs[CID].find(s=>s.name==="Reading list");
 check("a new section name creates that section, with the block in it",r.status===201&&r.body.sectionCreated===true&&rl&&srv.pages[CID].filter(x=>x.s===rl.id).length===1,{r,secs:srv.secs[CID]});
 r=await post({section:"reading LIST",text:"Second read"},{authorization:`Bearer ${TOKEN}`});
 srv=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
 check("a name already there is reused, whatever its case",r.status===201&&r.body.sectionCreated===false&&srv.secs[CID].length===4,{r,n:srv.secs[CID].length});
 const before=srv.pages[CID].length;
 r=await post({section:"生活 · Hiking",text:"no token"});
 check("without the token: 401",r.status===401,r);
 r=await post({section:"生活 · Hiking",text:"wrong token"},{authorization:"Bearer nope"});
 check("with a wrong token: 401",r.status===401,r);
 r=await post({section:"",text:"x"},{authorization:`Bearer ${TOKEN}`});
 check("a section name is required",r.status===400,r);
 r=await ev(p,`fetch('/api/materials/items',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({section:'生活 · Hiking',text:'admin cookie only'})}).then(r=>r.status)`);
 check("an app session alone cannot write there",r===401,r);
 srv=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
 check("nothing was added by the refused writes",srv.pages[CID].length===before);
 /* The page picks Claude's blocks up on its next pull. */
 await p.clickOn('.ptitle');await p.eval(`document.activeElement.blur();true`);
 for(let i=0;i<40&&!(await ev(p,`[...document.querySelectorAll('.ksn')].some(x=>x.textContent==='Reading list')`));i++)await wait(500);
 secs=await sections();
 check("the page shows Claude's section and blocks without a reload",secs.length===4&&secs[3].name==="Reading list"&&secs[3].blocks.length===2&&secs[2].count==="3",secs);
 await wait(2500);
 srv=await server();
 check("after the page has synced, the server still has Claude's section and blocks",srv.secs[CID].some(x=>x.name==="Reading list")&&srv.pages[CID].filter(x=>x.text==="Mission Peak at sunrise"||x.text==="Second read").length===2,{secs:srv.secs[CID],n:srv.pages[CID].length});
 check("a link Claude wrote is clickable",await ev(p,`!!document.querySelector('.ksec[data-sec="${rl.id}"] a.blink[href="https://example.com/a-good-read"]')`));

 await p.shot(SHOTS+"/materials-desktop.png");
 await search("hayward");await p.shot(SHOTS+"/materials-search.png");await search("");
 /* ---- phone width ---- */
 await p.emulate({width:390,height:844});await wait(500);
 check("on a phone: one column, nothing wider than the screen",await ev(p,`(()=>{const c=document.querySelector('#canvas');return c.scrollWidth<=c.clientWidth+1&&document.querySelector('#ksearch').getBoundingClientRect().right<=390&&document.querySelector('#kcsec').getBoundingClientRect().right<=390})()`));
 await ev(p,`document.querySelector('#canvas').scrollTop=400;true`);await wait(200);
 check("search stays pinned while scrolling",await ev(p,`(()=>{const c=document.querySelector('#canvas').getBoundingClientRect(),t=document.querySelector('.ktool').getBoundingClientRect();return document.querySelector('#canvas').scrollTop>0&&Math.abs(t.top-c.top)<2})()`),await ev(p,`[document.querySelector('#canvas').scrollTop,document.querySelector('#canvas').getBoundingClientRect().top,document.querySelector('.ktool').getBoundingClientRect().top]`));
 await p.shot(SHOTS+"/materials-phone.png");
 await p.emulate({width:1300,height:950,mobile:false,dpr:1});await wait(300);

 /* ---- other tabs ---- */
 srv=await server();
 check("other tabs' data unchanged",others(srv)===others(st0));
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(500);
 check("Launch still draws its groups",(await ev(p,`document.querySelectorAll('.agrp').length`))===3&&!(await ev(p,`!!document.querySelector('.ktool')`)));
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(500);
 check("Calendar still draws",await ev(p,`!document.querySelector('.ktool')&&document.body.dataset.tab==='calendar'`));
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});

/* ---- Alex's link ---- */
const prof2=SP+"/chrome-prof-materials-alex";rmSync(prof2,{recursive:true,force:true});
const b2=await launch(prof2,{size:"1000,800"});
try{
 p=await b2.page("about:blank");
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
 const n0=(await server()).pages[CID].length;
 const r=await ev(p,`fetch('/api/materials/items',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({section:'生活 · Hiking',text:'from alex'})}).then(r=>r.status)`);
 const n1=(await server()).pages[CID].length;
 check("alex-phone cannot write there",r===401&&n0===n1,{r,n0,n1});
}finally{await b2.close()}
rmSync(prof2,{recursive:true,force:true});
console.log(`${ok} passed, ${bad} failed`);
