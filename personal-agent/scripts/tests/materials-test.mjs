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
 /* The Yale OCS line is "name: link", so it shows as a button carrying the
    name; the match is marked in that name, and the link is on the button. */
 check("the match is highlighted, on the button that carries the link",marks.join()==="Yale"&&await ev(p,`document.querySelector('[data-bt="106"] a.kbtn mark')?.textContent==='Yale'`),marks);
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
 await p.clickOn('[data-kqfold="b|102"]');await wait(200);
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
 const diag=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>({server:d.updatedAt,base:JSON.parse(localStorage.getItem('shsf-base')).at,dirty:JSON.parse(localStorage.getItem('shsf-base')).dirty,active:document.activeElement.tagName+'#'+document.activeElement.id+'.'+document.activeElement.className,hidden:document.hidden,sync:document.querySelector('#sync').textContent}))`);
 check("the page shows Claude's section and blocks without a reload",secs.length===4&&secs[3].name==="Reading list"&&secs[3].blocks.length===2&&secs[2].count==="3",{secs,diag});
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

 /* ---- layout: vertical / horizontal ---- */
 const reopen=async()=>{await p.goto(`${B}/`);await wait(1500);await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);if(!(await ev(p,`!!document.querySelector('.ksec')`))){await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(500)}};
 const texts0=await ev(p,`Object.fromEntries(JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].map(b=>[b.id,b.text]))`);
 await p.emulate({width:1440,height:900,mobile:false,dpr:1});await reopen();
 check("a Vertical / Horizontal toggle under the title, Vertical by default",await ev(p,`(()=>{const g=document.querySelector('.seg.ksw');const t=document.querySelector('.ptitle').getBoundingClientRect(),r=g&&g.getBoundingClientRect();return !!g&&[...g.querySelectorAll('button')].map(b=>b.textContent+':'+b.getAttribute('aria-pressed')).join()==='Vertical:true,Horizontal:false'&&r.top>=t.bottom-1&&r.top<document.querySelector('.ktool').getBoundingClientRect().top})()`));
 check("styled like the Launch toggles",await ev(p,`(()=>{const a=getComputedStyle(document.querySelector('.ksw')),b=document.querySelector('.ksw button[aria-pressed=true]');return a.borderRadius==='20px'&&getComputedStyle(b).backgroundColor!=='rgba(0, 0, 0, 0)'})()`));
 const rows=()=>ev(p,`[...document.querySelectorAll('.ksec')].map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.sec,l:Math.round(r.left),t:Math.round(r.top),w:Math.round(r.width)}})`);
 let rs=await rows();
 check("vertical: one column",rs.every(r=>r.l===rs[0].l)&&rs.every((r,i)=>!i||r.t>rs[i-1].t),rs);
 await p.shot(SHOTS+"/materials-1440-vertical.png");
 await p.clickOn('[data-klay="h"]');await wait(300);
 rs=await rows();
 check("horizontal at 1440px: sections side by side as cards",await ev(p,`document.querySelector('#blocks').classList.contains('kgrid')&&getComputedStyle(document.querySelector('.ksec')).borderRadius==='12px'`)&&rs[0].t===rs[1].t&&rs[1].l>rs[0].l+rs[0].w-1&&rs[0].w>=260,rs);
 await p.shot(SHOTS+"/materials-1440-horizontal.png");
 await reopen();
 check("the layout survives a reload",await ev(p,`document.querySelector('[data-klay="h"]').getAttribute('aria-pressed')==='true'&&document.querySelector('#blocks').classList.contains('kgrid')`));
 await p.clickOn('[data-kfold="k2"]');await wait(200);
 check("folding works the same in cards",(await sections()).find(x=>x.id==='k2').shut&&(await sections()).find(x=>x.id==='k2').blocks.length===0);
 await p.clickOn('[data-kfold="k2"]');await wait(200);
 await search("yale");
 check("search works in cards",JSON.stringify((await sections()).map(x=>x.blocks))===JSON.stringify([[106]]));
 await search("");
 await ev(p,`(()=>{const s=document.querySelector('#kcsec');s.value='k2';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await p.clickOn('#kcap');await p.type("Captured in cards");await p.key("Enter");await wait(300);
 const cc=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.text==='Captured in cards')`);
 check("quick capture works in cards",cc&&cc.s==='k2'&&(await sections()).find(x=>x.id==='k2').blocks[0]===cc.id,cc);
 texts0[cc.id]=cc.text;
 await p.emulate({width:390,height:844});await wait(400);
 rs=await rows();
 check("horizontal at 390px: one card per row, no horizontal scroll",rs.every(r=>r.l===rs[0].l)&&rs.every((r,i)=>!i||r.t>rs[i-1].t)&&await ev(p,`(()=>{const c=document.querySelector('#canvas');return c.scrollWidth<=c.clientWidth+1&&[...document.querySelectorAll('.ksec')].every(e=>e.getBoundingClientRect().right<=390)})()`),rs);
 check("on a phone the handles show without hover",await ev(p,`+getComputedStyle(document.querySelector('.kgh')).opacity>0&&+getComputedStyle(document.querySelector('.bl .bh')).opacity>0`));
 await ev(p,`document.querySelector('#canvas').scrollTop=0;true`);
 await p.shot(SHOTS+"/materials-390-horizontal.png");
 await p.clickOn('[data-klay="v"]');await wait(300);
 check("back to vertical",await ev(p,`!document.querySelector('#blocks').classList.contains('kgrid')`));
 await ev(p,`document.querySelector('#canvas').scrollTop=0;true`);
 await p.shot(SHOTS+"/materials-390-vertical.png");
 await p.emulate({width:1440,height:900,mobile:false,dpr:1});await wait(400);

 /* ---- drag to reorder ---- */
 const order=()=>ev(p,`(()=>{const st=JSON.parse(localStorage.getItem('shsf-proto'));return {secs:st.secs['${CID}'].map(x=>x.id),blocks:st.pages['${CID}'].map(b=>[b.id,b.s])}})()`);
 const handle=async sel=>{await p.eval(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center'});true`);await wait(100);return p.at(sel)};
 const o0=await order();
 // a section, in one column: 生活 · Hiking to the top
 let from=await handle('[data-kgh="k3"]'),to=await p.at('.ksec[data-sec="k1"] .ksh');
 await p.drag(from,{x:to.x,y:to.y-12});await wait(300);
 let o1=await order();
 check("dragging a section heading moves the whole section",JSON.stringify(o1.secs)===JSON.stringify(["k3",...o0.secs.filter(x=>x!=="k3")])&&JSON.stringify((await sections()).map(x=>x.id))===JSON.stringify(o1.secs),{o0:o0.secs,o1:o1.secs});
 check("and its blocks go with it, unchanged",JSON.stringify(o1.blocks)===JSON.stringify(o0.blocks));
 // a block within its section: 109 above 101
 from=await handle('[data-bh="109"]');to=await p.at('[data-b="101"]');
 await p.drag(from,{x:to.x,y:to.y-6});await wait(300);
 let o2=await order();const ix=id=>o2.blocks.findIndex(b=>b[0]===id);
 check("dragging a block moves it within its section",ix(109)===ix(101)-1&&o2.blocks[ix(109)][1]==="k1",o2.blocks);
 // a block into another section: 106 (求职材料) above 101 (基本信息)
 from=await handle('[data-bh="106"]');to=await p.at('[data-b="101"]');
 await p.drag(from,{x:to.x,y:to.y-6});await wait(300);
 o2=await order();
 check("dragging a block into another section moves it there",o2.blocks[ix(106)][1]==="k1"&&ix(106)===ix(101)-1&&(await sections()).find(x=>x.id==='k1').blocks.includes(106),o2.blocks);
 // in cards: a section and a block across cards
 await p.clickOn('[data-klay="h"]');await wait(300);
 const cardsBefore=(await sections()).map(x=>x.id);
 from=await handle(`[data-kgh="${cardsBefore[2]}"]`);to=await p.at(`.ksec[data-sec="${cardsBefore[0]}"]`);
 const r0=await ev(p,`(()=>{const r=document.querySelector('.ksec[data-sec="${cardsBefore[0]}"]').getBoundingClientRect();return {x:r.left+10,y:r.top+30}})()`);
 await p.drag(from,r0);await wait(300);
 let o3=await order();
 check("in cards, a section dropped on the first card goes first",JSON.stringify(o3.secs)===JSON.stringify([cardsBefore[2],...cardsBefore.filter(x=>x!==cardsBefore[2])]),{was:cardsBefore,now:o3.secs});
 from=await handle('[data-bh="108"]');to=await p.at('.ksec[data-sec="k2"] .ksh');
 const k2r=await ev(p,`(()=>{const r=document.querySelector('.ksec[data-sec="k2"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.bottom-4}})()`);
 await p.drag(from,k2r);await wait(300);
 o3=await order();
 const k2b=o3.blocks.filter(b=>b[1]==="k2").map(b=>b[0]);
 check("in cards, a block dragged into another card lands last in it",k2b[k2b.length-1]===108&&(await sections()).find(x=>x.id==='k2').blocks.slice(-1)[0]===108,{k2b});
 const texts1=await ev(p,`Object.fromEntries(JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].map(b=>[b.id,b.text]))`);
 const same=Object.keys(texts0).length===Object.keys(texts1).length&&Object.keys(texts0).every(k=>texts1[k]===texts0[k]);
 check("dragging never changed a block's text, nor the count",same,{texts0,texts1});
 await p.clickOn('[data-klay="v"]');await wait(300);
 await wait(2500);
 srv=await server();
 const want=await order();
 check("the new order is saved on the server",JSON.stringify(srv.secs[CID].map(x=>x.id))===JSON.stringify(want.secs)&&JSON.stringify(srv.pages[CID].map(b=>[b.id,b.s]))===JSON.stringify(want.blocks));
 {
  const prof3=SP+"/chrome-prof-materials-other";rmSync(prof3,{recursive:true,force:true});
  const b3=await launch(prof3,{size:"1300,950"});
  try{
   const q3=await b3.page("about:blank");
   await q3.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
   await q3.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(600);
   const seen=await ev(q3,`[...document.querySelectorAll('.ksec')].map(s=>[s.dataset.sec,[...s.querySelectorAll('.bl')].map(x=>+x.dataset.b)])`);
   const exp=want.secs.map(id=>[id,want.blocks.filter(b=>(b[1]||'k1')===id).map(b=>b[0])]);
   check("another session sees the same order after a reload",JSON.stringify(seen.map(x=>x[0]))===JSON.stringify(exp.map(x=>x[0]))&&seen.every((x,i)=>exp[i][1].length===0||JSON.stringify(x[1])===JSON.stringify(exp[i][1])),{seen,exp});
   await q3.shot(SHOTS+"/materials-other-session.png");
  }finally{await b3.close()}
  rmSync(prof3,{recursive:true,force:true});
 }

 /* ---- other tabs ---- */
 srv=await server();
 check("other tabs' data unchanged",others(srv)===others(st0));
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(500);
 /* Since Launch places every item under its own page (29cb67f), the
    fixture's items with no known group add a card: at least the three. */
 check("Launch still draws its groups",(await ev(p,`document.querySelectorAll('.agrp').length`))>=3&&!(await ev(p,`!!document.querySelector('.ktool')`)),await ev(p,`[...document.querySelectorAll('.agrp .agn')].map(x=>x.textContent)`));
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(500);
 check("Calendar still draws",await ev(p,`!document.querySelector('.ktool')&&document.body.dataset.tab==='calendar'`));
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});

/* ---- Home Base: M7 Earnings Calls by calendar quarter, "name: link"
   buttons, and the search box pinned at the top ----
   Its own page, shaped like the real one: the seven M7 calls, a fixture
   call dated 2027-01-28, an item with no date, a plain "name: text" line
   and a to-do with a link. A fresh profile, so no fold is remembered yet. */
{
 const M7="s1797716631276665";
 const CALLS=[
  {id:201,text:"Meta · Q3 2026 · 2026-10-21\nTranscript: https://s21.q4cdn.com/399680738/files/content_files/META-Q3-2026-Earnings-Call-Transcript.pdf\nReplay: https://events.q4inc.com/attendee/132342320"},
  {id:202,text:"Alphabet · Q3 2026 · 2026-10-28\nTranscript: https://s206.q4cdn.com/479360582/files/doc_events/2026/Oct/28/2026_Q3_Earnings_Transcript.pdf\nReplay: https://abc.xyz/investor/events/event-details/2026/2026-Q3-Earnings-Call-2026-Ujou16CTw9/default.aspx"},
  {id:203,text:"Nvidia · FY27 Q3 · 2026-11-17\nTranscript: https://s201.q4cdn.com/141608511/files/content_files/NVDA-3Q27-Earnings-Transcript.pdf\nReplay: https://events.q4inc.com/attendee/902213296"},
  {id:204,text:"Microsoft · FY27 Q1 · 2026-10-28\nTranscript + Replay: https://www.microsoft.com/en-us/investor/events/fy-2027/earnings-fy-2027-q1"},
  {id:205,text:"Apple · FY26 Q4 · 2026-11-02\nTranscript (Six Colors): https://sixcolors.com/post/2026/11/hello-everyone-its-john-apples-q4-2026-earnings-call-transcript/\nReplay: https://www.apple.com/investor/earnings-call"},
  {id:206,text:"Amazon · Q3 2026 · 2026-10-29\nTranscript (Motley Fool): https://www.fool.com/earnings/call-transcripts/2026/10/30/amazon-amzn-q3-2026-earnings-call-transcript/\nReplay: https://s2.q4cdn.com/299287126/files/doc_earnings/2026/q3/Q3-2026-Amazon-Earnings-Conference-Call.mp3"},
  {id:207,text:"Tesla · Q3 2026 · 2026-10-21\nTranscript (Motley Fool): https://www.fool.com/earnings/call-transcripts/2026/10/22/tesla-tsla-q3-2026-earnings-call-transcript/\nReplay: https://ir.tesla.com/webcast-2026-10-21"}
 ].map(x=>({...x,t:"p",s:M7}));
 /* A long email template: its first line the title, the rest a long body. */
 const HM=["HM email template","Subject: Strategic finance at {Company}","","Hi {Name},",...Array.from({length:34},(_,i)=>`Line ${i+1} of the note about planning, ${i===19?"forecastingsentinel ":""}budgets and the team.`),"","Best,","Yixuan"].join("\n");
 const FIRST={201:"Meta · Q3 2026 · 2026-10-21",202:"Alphabet · Q3 2026 · 2026-10-28",203:"Nvidia · FY27 Q3 · 2026-11-17",204:"Microsoft · FY27 Q1 · 2026-10-28",205:"Apple · FY26 Q4 · 2026-11-02",206:"Amazon · Q3 2026 · 2026-10-29",207:"Tesla · Q3 2026 · 2026-10-21"};
 const HB=[
  {id:301,t:"p",text:"Linkedin: ",s:"k1"},
  {id:302,t:"p",text:"linkedin search: hiring AND (\"FP&A\" OR \"strategic finance\") AND (\"Bay Area\" OR \"San Francisco\") NOT India",s:"k2"},
  {id:303,t:"p",text:"Yale OCS · How to Find Email Addresses for Networking: https://ocs.yale.edu/resources/how-to-find-email-addresses-for-networking/",s:"k2"},
  {id:304,t:"p",text:"⛰️ Example ridge trail\n📍 1 Example Rd\nBay Trail · free parking\n\n🌊 Example shoreline\n📍 2 Example Dr",s:"k3"},
  ...CALLS,
  {id:208,t:"p",text:"Example Co · FY27 Q2 · 2027-01-28\nTranscript: https://example.com/q4-transcript",s:M7},
  {id:209,t:"p",text:"Calls to add next quarter",s:M7},
  {id:401,t:"todo",text:"CareerBuilder: https://www.careerbuilder.com",s:"s1797886265926077",done:false},
  {id:402,t:"todo",text:"Register on Dice\nwith the work email",s:"s1797886265926077",done:false},
  {id:305,t:"p",text:HM,s:"k2"},
  {id:501,t:"p",text:"Extra one",s:"x1"},{id:502,t:"p",text:"Extra two",s:"x2"},{id:503,t:"p",text:"Extra three",s:"x3"}
 ];
 const st1=JSON.parse(sql(["--command","SELECT state FROM states"])[0].state);
 st1.pages[CID]=HB;
 st1.secs=st1.secs||{};
 st1.secs[CID]=[{id:"k1",name:"基本信息"},{id:"k2",name:"求职材料"},{id:"k3",name:"生活 · Hiking"},{id:M7,name:"M7 Earnings Calls"},{id:"s1797886265926077",name:"Job Alerts 注册"},{id:"x1",name:"Extra A"},{id:"x2",name:"Extra B"},{id:"x3",name:"Extra C"}];
 const hbSql=SP+"/materials-homebase.sql";
 (await import("node:fs")).writeFileSync(hbSql,`UPDATE states SET state=${q(JSON.stringify(st1))}, updated_at=${Date.now()} WHERE user_id=${q(row.user_id)};`);
 sql(["--file",hbSql]);
 const profH=SP+"/chrome-prof-materials-home";rmSync(profH,{recursive:true,force:true});
 const bh=await launch(profH,{size:"1440,900"});
 try{
  p=await bh.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(s,o)=>{await p.eval(`document.querySelector(${JSON.stringify(s)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(s,o)};
  await p.emulate({width:1440,height:900,mobile:false,dpr:1});
  const open=async()=>{await p.goto(`${B}/`);await wait(1500);
   await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
   if(!(await ev(p,`!!document.querySelector('.ksec')`))){await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(600)}};
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
  await ev(p,`localStorage.setItem('shsf-klay','v');true`);
  await open();
  const quarters=()=>ev(p,`[...document.querySelectorAll('.ksec[data-sec="${M7}"] .kq')].map(e=>({q:e.dataset.kq,count:e.querySelector('.ksc').textContent,shut:e.classList.contains('kqshut'),blocks:[...e.querySelectorAll('.bl')].map(x=>+x.dataset.b)}))`);
  const firsts=ids=>ev(p,`${JSON.stringify(ids)}.map(id=>document.querySelector('[data-bt="'+id+'"]').innerText.split('\\n')[0])`);

  /* ---- quarters ---- */
  let qs=await quarters();
  check("M7: quarters newest first, 2026 Q4 above 2026 Q3, each with its count",JSON.stringify(qs.map(x=>[x.q,x.count]))===JSON.stringify([["2026 Q4","1"],["2026 Q3","7"]]),qs);
  check("by default the newest quarter is open and the older one folded",!qs[0].shut&&qs[1].shut&&JSON.stringify(qs[0].blocks)===JSON.stringify([208])&&qs[1].blocks.length===0,qs);
  check("the fixture dated 2027-01-28 sits under 2026 Q4",JSON.stringify(qs[0].blocks)===JSON.stringify([208]));
  check("the quarter heading folds with the same arrow as the sections",await ev(p,`(()=>{const a=document.querySelector('.kq .agv');return !!a&&getComputedStyle(a).borderRightStyle==='solid'&&!!document.querySelector('.kq .kqt[aria-expanded]')})()`));
  const below=await ev(p,`(()=>{const ksb=document.querySelector('.ksec[data-sec="${M7}"] .ksb'),last=ksb.lastElementChild;return {cls:last.className,id:last.dataset.b,inQ:!!last.closest('.kq')}})()`);
  check("an item with no date on its first line sits below the quarters",below.id==="209"&&!below.inQ,below);
  await p.clickOn(`[data-kqfold="${M7}|2026 Q3"]`);await wait(200);
  qs=await quarters();
  check("all seven M7 calls sit under 2026 Q3, in their page order",JSON.stringify(qs[1].blocks)===JSON.stringify([201,202,203,204,205,206,207]),qs);
  const f=await firsts([201,202,203,204,205,206,207]);
  check("each keeps its own fiscal label: Microsoft FY27 Q1, Apple FY26 Q4, Nvidia FY27 Q3",JSON.stringify(f)===JSON.stringify(Object.values(FIRST)),f);
  /* fold the newest, reload: both choices are kept on this device */
  await p.clickOn(`[data-kqfold="${M7}|2026 Q4"]`);await wait(200);
  await open();
  qs=await quarters();
  check("folding a quarter survives a reload",qs[0].shut&&!qs[1].shut&&qs[1].blocks.length===7,qs);
  const st2=await server();
  check("nothing about quarters is stored with the items",JSON.stringify(st2.pages[CID].map(b=>Object.keys(b).sort().join()))===JSON.stringify(HB.map(b=>Object.keys(b).sort().join()))&&st2.pages[CID].every((b,i)=>b.text===HB[i].text),st2.pages[CID]);

  /* ---- buttons ---- */
  const btns=id=>ev(p,`[...document.querySelectorAll('[data-bt="${id}"] a.kbtn')].map(a=>({name:a.textContent,href:a.getAttribute('href'),target:a.target,rel:a.rel,row:a.parentElement.className}))`);
  const mb=await btns(201);
  check("Meta shows two buttons, Transcript and Replay, with their links, target _blank, rel noopener",mb.length===2&&mb[0].name==="Transcript"&&mb[0].href==="https://s21.q4cdn.com/399680738/files/content_files/META-Q3-2026-Earnings-Call-Transcript.pdf"&&mb[1].name==="Replay"&&mb[1].href==="https://events.q4inc.com/attendee/132342320"&&mb.every(x=>x.target==="_blank"&&x.rel==="noopener"&&x.row==="kbtns"),mb);
  check("the first line reads as written, no raw link left on screen",await ev(p,`(()=>{const el=document.querySelector('[data-bt="201"]');return el.innerText.split('\\n')[0]==='Meta · Q3 2026 · 2026-10-21'&&!/https?:/.test(el.innerText)})()`));
  const pos=await ev(p,`[...document.querySelectorAll('[data-bt="201"] a.kbtn')].map(a=>{const r=a.getBoundingClientRect();return {t:Math.round(r.top),l:Math.round(r.left),r:Math.round(r.right)}})`);
  check("consecutive buttons sit side by side",pos.length===2&&pos[0].t===pos[1].t&&pos[1].l>pos[0].r,pos);
  const names=[...(await btns(204)),...(await btns(206)),...(await btns(205))].map(x=>x.name);
  check("names carry over: Transcript + Replay, Transcript (Motley Fool), Transcript (Six Colors)",JSON.stringify(names)===JSON.stringify(["Transcript + Replay","Transcript (Motley Fool)","Replay","Transcript (Six Colors)","Replay"]),names);
  check("a name: text line with no link stays plain text",await ev(p,`(()=>{const el=document.querySelector('[data-bt="302"]');return !el.querySelector('a')&&el.textContent===${JSON.stringify(HB[1].text)}})()`));
  check("Linkedin: with nothing after it stays plain text",await ev(p,`(()=>{const el=document.querySelector('[data-bt="301"]');return !el.querySelector('a')&&el.textContent==='Linkedin: '})()`));
  check("a name: link line in any other section is a button too",(await btns(303)).length===1&&(await btns(303))[0].name==="Yale OCS · How to Find Email Addresses for Networking");
  await p.clickOn('[data-kqfold="b|304"]');await wait(200);
  check("every other line shows exactly as before, blank line included: the title, then the rest when open",await ev(p,`document.querySelector('[data-b="304"] .kbn').textContent+'\\n'+document.querySelector('[data-bt="304"]').innerText===${JSON.stringify(HB[3].text)}`),await ev(p,`[document.querySelector('[data-b="304"] .kbn')?.textContent,document.querySelector('[data-bt="304"]')?.innerText]`));
  await p.clickOn('[data-kqfold="b|304"]');await wait(200);
  check("a to-do stays as it is: its link a link, not a button",await ev(p,`(()=>{const el=document.querySelector('[data-bt="401"]');return !el.querySelector('.kbtn')&&el.querySelector('a.blink')?.getAttribute('href')==='https://www.careerbuilder.com'&&el.innerText==='CareerBuilder: https://www.careerbuilder.com'})()`));
  /* a click on a button opens the link and never the editor */
  await ev(p,`window.__opened=[];window.open=(...x)=>{__opened.push(x);return null};true`);
  await p.clickOn(`[data-bt="201"] a.kbtn:last-child`);await wait(300);
  const op=await ev(p,`__opened`);
  check("clicking Replay opens it in a new tab",op.length===1&&op[0][0]==="https://events.q4inc.com/attendee/132342320"&&op[0][1]==="_blank"&&/noopener/.test(op[0][2]||''),op);
  check("and does not open the editor",await ev(p,`document.activeElement!==document.querySelector('[data-bt="201"]')&&!!document.querySelector('[data-bt="201"] a.kbtn')`));
  /* editing the Meta block shows its raw text */
  const at=await ev(p,`(()=>{const t=document.querySelector('[data-bt="201"]').firstChild;const rg=document.createRange();rg.setStart(t,2);rg.setEnd(t,3);const q=rg.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
  await p.click(at.x,at.y);await wait(300);
  check("editing the Meta block shows the raw text, links and all",await ev(p,`document.activeElement===document.querySelector('[data-bt="201"]')&&!document.querySelector('[data-bt="201"] a')&&document.querySelector('[data-bt="201"]').innerText===${JSON.stringify(CALLS[0].text)}`),await ev(p,`document.querySelector('[data-bt="201"]').innerText`));
  check("no link opened by that click",(await ev(p,`__opened.length`))===1);
  await p.clickOn('.ptitle');await wait(300);
  check("leaving it draws the buttons again",(await btns(201)).length===2);
  await wait(2500);
  let st3=await server();
  check("the stored Meta text is unchanged",st3.pages[CID].find(b=>b.id===201).text===CALLS[0].text&&st3.pages[CID].every((b,i)=>b.text===HB[i].text));

  /* ---- search ---- */
  await p.clickOn(`[data-kqfold="${M7}|2026 Q3"]`);await wait(200);
  check("2026 Q3 folded again before searching",(await quarters())[1].shut);
  await search("Nvidia");
  qs=await quarters();
  check("searching Nvidia opens the folded quarter with the match",qs.length===1&&qs[0].q==="2026 Q3"&&!qs[0].shut&&JSON.stringify(qs[0].blocks)===JSON.stringify([203]),qs);
  await search("events.q4inc.com/attendee/9022");
  qs=await quarters();
  check("search still matches the raw text, links included",qs.length===1&&JSON.stringify(qs[0].blocks)===JSON.stringify([203])&&await ev(p,`!!document.querySelector('[data-bt="203"] a.kbtn mark')`),qs);
  await search("");
  qs=await quarters();
  check("clearing the search restores the folds",qs.length===2&&qs[0].shut&&qs[1].shut,qs);
  await p.clickOn(`[data-kqfold="${M7}|2026 Q3"]`);await wait(200);

  /* ---- drag, capture and editing still work ---- */
  let from=await (async()=>{await p.eval(`document.querySelector('[data-bh="207"]').scrollIntoView({block:'center'});true`);await wait(100);return p.at('[data-bh="207"]')})();
  let to=await p.at('[data-b="201"]');
  await p.drag(from,{x:to.x,y:to.y-6});await wait(300);
  const ord=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].filter(b=>b.s==='${M7}').map(b=>b.id)`);
  check("dragging Tesla above Meta reorders it inside its quarter",ord[0]===207&&ord[1]===201&&JSON.stringify((await quarters())[1].blocks.slice(0,2))===JSON.stringify([207,201]),{ord,qs:await quarters()});
  await ev(p,`(()=>{const s=document.querySelector('#kcsec');s.value='${M7}';s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await p.clickOn('#kcap');await p.type("Netflix · Q4 2026 · 2027-01-20");await p.key("Enter");await wait(300);
  qs=await quarters();
  const nf=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.text==='Netflix · Q4 2026 · 2027-01-20')`);
  check("quick capture into M7 lands under its quarter",nf&&nf.s===M7&&qs[0].q==="2026 Q4"&&qs[0].count==="2",{nf,qs});
  await p.clickOn('[data-bt="302"]');
  await ev(p,`(()=>{const el=document.querySelector('[data-bt="302"]');const r=document.createRange();r.selectNodeContents(el);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('insertText',false,' x');return true})()`);await wait(200);
  check("a block still edits in place",await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).pages['${CID}'].find(x=>x.id===302).text===${JSON.stringify(HB[1].text+" x")}`));
  await ev(p,`document.execCommand('delete');document.execCommand('delete');true`);await p.clickOn('.ptitle');await wait(300);

  /* ---- titles first: a block of several lines folds to its first ---- */
  {
   await p.emulate({width:1440,height:900,mobile:false,dpr:1});
   await ev(p,`localStorage.setItem('shsf-klay','v');true`);await open();
   const hm=()=>ev(p,`(()=>{const bl=document.querySelector('[data-b="305"]'),n=bl&&bl.querySelector('.kbn'),bt=document.querySelector('[data-bt="305"]'),c=n&&getComputedStyle(n);
    return bl?{shut:bl.classList.contains('kbshut'),box:!!bt,title:n&&n.textContent,h:Math.round(bl.getBoundingClientRect().height),weight:c&&c.fontWeight,nowrap:c&&c.whiteSpace==='nowrap',ellipsis:c&&c.textOverflow==='ellipsis',
     arrow:!!bl.querySelector('.kqt .agv'),text:bt&&bt.innerText,marks:bt?bt.querySelectorAll('mark').length:0,editing:!!bt&&document.activeElement===bt}:null})()`);
   let h=await hm();
   check("a long multi-line block shows only its title on load, one medium line with the quarters' arrow",h&&h.shut&&!h.box&&h.title==="HM email template"&&h.h<48&&h.weight==="500"&&h.nowrap&&h.ellipsis&&h.arrow,h);
   const notEditing=()=>ev(p,`!document.activeElement||!document.activeElement.isContentEditable`);
   await p.clickOn('[data-kqfold="b|305"]');await wait(200);h=await hm();
   check("clicking the title opens it: the rest of the lines show, the title not repeated",!h.shut&&h.box&&h.text.startsWith("Subject: Strategic finance")&&h.text.endsWith("Yixuan")&&!h.text.includes("HM email template"),h);
   check("clicking the title never starts editing",await notEditing()&&!h.editing,await ev(p,`document.activeElement&&document.activeElement.outerHTML.slice(0,80)`));
   await p.clickOn('[data-kqfold="b|305"]');await wait(200);h=await hm();
   check("a second click folds it",h.shut&&!h.box&&await notEditing(),h);
   await p.clickOn('[data-kqfold="b|305"]');await wait(200);
   await open();h=await hm();
   check("open survives a reload",!h.shut&&h.box,h);
   const lineAt=await ev(p,`(()=>{const el=document.querySelector('[data-bt="305"]');el.scrollIntoView({block:'center'});const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while((n=w.nextNode())&&!n.textContent.includes('Line 3 '));const i=n.textContent.indexOf('Line 3 ');const r=document.createRange();r.setStart(n,i+2);r.setEnd(n,i+3);const cv=document.querySelector('#canvas'),cr=cv.getBoundingClientRect();cv.scrollTop+=r.getBoundingClientRect().top-(cr.top+cr.height/2);const q=r.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
   const under=await ev(p,`(()=>{const e=document.elementFromPoint(${lineAt.x},${lineAt.y});return e?e.tagName+'.'+e.className+'#'+(e.dataset.bt||''):null})()`);
   await p.click(lineAt.x,lineAt.y);await wait(250);h=await hm();
   const act=await ev(p,`(()=>{const a=document.activeElement;return a?a.tagName+'.'+a.className+'#'+(a.dataset&&a.dataset.bt||''):null})()`);
   check("clicking the open text edits it and shows the raw text, title line included",h.editing&&h.text===HM,{editing:h.editing,head:(h.text||'').slice(0,60),under,act,lineAt});
   check("the caret lands where the click was, in the line clicked",await ev(p,`(()=>{const s=getSelection(),el=document.querySelector('[data-bt="305"]');if(!s.rangeCount||!el.contains(s.anchorNode))return false;const pre=document.createRange();pre.selectNodeContents(el);pre.setEnd(s.anchorNode,s.anchorOffset);const o=pre.toString().length,at=${JSON.stringify(HM)}.indexOf('Line 3 ');return o>=at&&o<=at+8})()`));
   await p.clickOn('.ptitle');await wait(300);h=await hm();
   check("leaving it draws it open again, as its fold says",!h.shut&&h.box&&!h.editing&&!h.text.includes("HM email template"),h);
   await wait(2500);
   const sv=await server();
   check("stored text is unchanged, nothing about folds stored with the items",sv.pages[CID].find(b=>b.id===305).text===HM&&sv.pages[CID].every(b=>{const o=HB.find(x=>x.id===b.id);return !o||Object.keys(b).sort().join()===Object.keys(o).sort().join()}),sv.pages[CID].find(b=>b.id===305));
   await p.clickOn('[data-kqfold="b|305"]');await wait(200);
   await open();h=await hm();
   check("folded again, that survives a reload too",h.shut&&!h.box,h);
   check("the fold is kept in the quarters' own store on this device",await ev(p,`(()=>{const k=JSON.parse(localStorage.getItem('shsf-kqfold')||'{}');return k['b|305']==='shut'&&!localStorage.getItem('shsf-bfold')})()`));
   /* What does not fold. */
   const plain=await ev(p,`[201,203,302,401,402,501].map(id=>{const bl=document.querySelector('[data-b="'+id+'"]'),bt=document.querySelector('[data-bt="'+id+'"]');return {id,fold:!!bl&&(bl.classList.contains('kfb')||!!bl.querySelector('.kbt')),box:!!bt,btns:bt?bt.querySelectorAll('a.kbtn').length:0,todo:!!bl&&bl.classList.contains('todo')&&!!bl.querySelector('input[type=checkbox]'),text:bt&&bt.innerText}})`);
   const P=Object.fromEntries(plain.map(x=>[x.id,x]));
   check("a company block with two link buttons does not fold",!P[201].fold&&P[201].box&&P[201].btns===2&&!P[203].fold&&P[203].btns===2,[P[201],P[203]]);
   check("single-line blocks look as before: no title button, the line itself, normal weight",!P[302].fold&&P[302].text===HB[1].text&&!P[501].fold&&P[501].text==="Extra one"&&await ev(p,`getComputedStyle(document.querySelector('[data-bt="302"]')).fontWeight==='300'`),[P[302],P[501]]);
   check("to-dos look as before, a two-line one included: checkbox and every line",!P[401].fold&&P[401].todo&&!P[402].fold&&P[402].todo&&P[402].text==="Register on Dice\nwith the work email",[P[401],P[402]]);
   /* Search opens a folded block with the match, and clearing folds it again. */
   await search("forecastingsentinel");h=await hm();
   check("searching a word inside a folded block opens it and highlights the word",!h.shut&&h.box&&h.marks===1&&await ev(p,`document.querySelector('[data-bt="305"] mark').textContent==='forecastingsentinel'`),h);
   await search("");h=await hm();
   check("clearing the search folds it again",h.shut&&!h.box,h);
   /* Horizontal at 1440px, one very tall open section: every heading stays near the top. */
   await p.clickOn('[data-klay="h"]');await wait(300);
   await p.clickOn('[data-kqfold="b|305"]');await wait(300);
   const lay=await ev(p,`(()=>{const c=document.querySelector('#canvas'),g=document.querySelector('#blocks');c.scrollTop+=g.getBoundingClientRect().top-c.getBoundingClientRect().top-4;
    const cr=c.getBoundingClientRect(),secs=[...g.querySelectorAll(':scope>.ksec')];
    const R=e=>{const r=e.getBoundingClientRect();return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom)}};
    return {bottom:Math.round(cr.bottom),order:secs.map(e=>e.dataset.sec),secs:secs.map(R),heads:secs.map(e=>R(e.querySelector('.ksh'))),tall:R(g.querySelector('.ksec[data-sec="k2"]'))}})()`);
   const saved=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).secs['${CID}'].map(x=>x.id)`);
   const lefts=[...new Set(lay.secs.map(x=>x.l))].sort((a,b)=>a-b);
   const overlapping=lay.secs.some((a,i)=>lay.secs.some((b,j)=>j>i&&a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1));
   check("1440px horizontal: the open section is taller than the screen",lay.tall.b>lay.bottom,lay.tall);
   check("1440px horizontal: every section heading is on screen without scrolling past it",lay.heads.every(x=>x.b<=lay.bottom),{heads:lay.heads,bottom:lay.bottom});
   check("sections stack under the shortest column: four columns, none overlapping, the later ones under the short ones",lefts.length===4&&!overlapping&&lay.secs.slice(4).every(x=>x.l!==lay.tall.l),{lefts,secs:lay.secs});
   check("reading order is the saved section order",JSON.stringify(lay.order)===JSON.stringify(saved)&&lay.secs.slice(0,4).every(x=>x.t===lay.secs[0].t),{order:lay.order,saved});
   await ev(p,`document.querySelector('#canvas').scrollTop=0;true`);await wait(150);
   await p.shot(`${SHOTS}/homebase-titles-1440-horizontal-open.png`);
   /* Drag to reorder still works with the stacked cards: Extra C before the first card. */
   const before=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).secs['${CID}'].map(x=>x.id)`);
   let fr=await (async()=>{await p.eval(`document.querySelector('[data-kgh="x3"]').scrollIntoView({block:'center'});true`);await wait(100);return p.at('[data-kgh="x3"]')})();
   const first=await ev(p,`(()=>{const r=document.querySelector('.ksec[data-sec="${before[0]}"]').getBoundingClientRect();return {x:r.left+10,y:Math.max(r.top+20,document.querySelector('#canvas').getBoundingClientRect().top+20)}})()`);
   await p.drag(fr,first);await wait(400);
   const after=await ev(p,`JSON.parse(localStorage.getItem('shsf-proto')).secs['${CID}'].map(x=>x.id)`);
   check("drag to reorder still works: Extra C dropped on the first card goes first, and is drawn first",JSON.stringify(after)===JSON.stringify(["x3",...before.filter(x=>x!=="x3")])&&await ev(p,`document.querySelector('#blocks>.ksec').dataset.sec==='x3'`),{before,after});
   await p.clickOn('[data-kqfold="b|305"]');await wait(200);
   /* Nothing overflows, and screenshots, in both layouts at both widths. */
   for(const [w,hh] of [[1440,900],[390,844]]){
    if(w===390)await p.emulate({width:390,height:844});else await p.emulate({width:1440,height:900,mobile:false,dpr:1});
    for(const ly of ["v","h"]){
     await p.clickOn(`[data-klay="${ly}"]`);await wait(300);
     const ov=await ev(p,`(()=>{const c=document.querySelector('#canvas'),cr=c.getBoundingClientRect();const bad=[...document.querySelectorAll('.ksec,.kbt,.kbn,.bl,.bt')].filter(e=>{const r=e.getBoundingClientRect();if(!r.width)return false;const s=e.closest('.ksec'),sr=s&&s.getBoundingClientRect();return r.right>Math.min(${w},cr.right)+1||(sr&&e!==s&&r.right>sr.right+1)}).map(e=>e.className);return {ok:c.scrollWidth<=c.clientWidth+1&&!bad.length,bad:bad.slice(0,5),sw:c.scrollWidth,cw:c.clientWidth}})()`);
     check(`${w}px ${ly==="v"?"vertical":"horizontal"}, titles folded: nothing overflows`,ov.ok,ov);
     if(w===390&&ly==="h")check("390px horizontal stays one column",await ev(p,`(()=>{const s=[...document.querySelectorAll('#blocks>.ksec')].map(e=>Math.round(e.getBoundingClientRect().left));return s.every(x=>x===s[0])&&!document.querySelector('#blocks').style.height})()`));
     await ev(p,`document.querySelector('#canvas').scrollTop=0;true`);await wait(200);
     await p.shot(`${SHOTS}/homebase-titles-${w}-${ly==="v"?"vertical":"horizontal"}.png`);
    }
   }
   await p.emulate({width:1440,height:900,mobile:false,dpr:1});await p.clickOn('[data-klay="v"]');await wait(200);
  }

  /* ---- pinned search, overflow and screenshots ---- */
  const pinned=async()=>{await ev(p,`document.querySelector('#canvas').scrollTop=0;true`);await wait(100);
   await ev(p,`(()=>{const c=document.querySelector('#canvas');c.scrollTop=c.scrollHeight;return true})()`);await wait(250);
   return ev(p,`(()=>{const cv=document.querySelector('#canvas'),c=cv.getBoundingClientRect(),t=document.querySelector('.ktool').getBoundingClientRect(),i=document.querySelector('#ksearch').getBoundingClientRect();return {scroll:cv.scrollTop,ok:cv.scrollTop>0&&Math.abs(t.top-c.top)<2&&i.top>=c.top-1&&i.bottom<=c.bottom,ct:c.top,tt:t.top}})()`)};
  const fits=w=>ev(p,`(()=>{const c=document.querySelector('#canvas');const over=[...document.querySelectorAll('.ksec,.kq,.kqt,.kbtns,a.kbtn,.bt')].filter(e=>e.getBoundingClientRect().right>Math.min(${w},c.getBoundingClientRect().right)+1).map(e=>e.className);return {ok:c.scrollWidth<=c.clientWidth+1&&!over.length,over:over.slice(0,5),sw:c.scrollWidth,cw:c.clientWidth}})()`);
  for(const [w,h] of [[1440,900],[390,844]]){
   if(w===390)await p.emulate({width:390,height:844});else await p.emulate({width:1440,height:900,mobile:false,dpr:1});
   for(const lay of ["v","h"]){
    await p.clickOn(`[data-klay="${lay}"]`);await wait(300);
    const pn=await pinned();
    check(`${w}px ${lay==="v"?"vertical":"horizontal"}: the search box stays at the top after scrolling`,pn.ok,pn);
    const ft=await fits(w);
    check(`${w}px ${lay==="v"?"vertical":"horizontal"}: nothing overflows`,ft.ok,ft);
    await ev(p,`(()=>{const s=document.querySelector('.ksec[data-sec="${M7}"]');document.querySelector('#canvas').scrollTop=0;s.scrollIntoView({block:'start'});return true})()`);await wait(250);
    await p.shot(`${SHOTS}/homebase-${w}-${lay==="v"?"vertical":"horizontal"}.png`);
   }
  }
  await p.emulate({width:390,height:844});await wait(200);
  const narrowBtns=await ev(p,`(()=>{const r=[...document.querySelectorAll('[data-bt="205"] a.kbtn')].map(a=>a.getBoundingClientRect());const row=document.querySelector('[data-bt="205"] .kbtns').getBoundingClientRect();return {ok:r.every(x=>x.right<=row.right+1),tops:r.map(x=>Math.round(x.top))}})()`);
  check("on a phone, buttons wrap inside their block",narrowBtns.ok,narrowBtns);
  await p.clickOn('[data-klay="v"]');await wait(200);
  check("no page errors on Home Base",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
 }finally{await bh.close()}
 rmSync(profH,{recursive:true,force:true});
}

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
