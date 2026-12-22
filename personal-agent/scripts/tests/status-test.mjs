/* Sweet Spot: a status per person. The migration, the 状态 column and its
   dropdown (the Found via box, with dots), a second session, MCP's
   get_canvas, add_item and update_item, and the bulk import. Status is the
   latest write: never by_hand, never refused, and the import leaves it
   alone. Local server only; the people and options made here go at the end.
   PA_SHOTS, when set, is where the screenshots are kept. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { rmSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799",SHOTS=process.env.PA_SHOTS||RUN;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,500))};
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error("no answer: "+e.slice(0,80))};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const join=async t=>{const r=await fetch(`${B}/join?t=${t}`,{redirect:"manual"});return r.headers.get("set-cookie").split(";")[0]};
const A=await join("ADMINTOKEN");
const call=(m,p,b)=>fetch(B+"/api/pipeline"+p,{method:m,headers:{cookie:A,"content-type":"application/json"},body:b&&JSON.stringify(b)}).then(async r=>[r.status,await r.json()]);
const list=async()=>(await call("GET",""))[1];
const who=async n=>(await list()).people.find(p=>p.full_name===n);
const P="a-y-pipeline",D="personal-agent-db",PERSON=6e15;
const counts=()=>sql(P,"SELECT (SELECT count(*) FROM people) people,(SELECT count(*) FROM posts) posts,(SELECT count(*) FROM person_emails) emails,(SELECT count(*) FROM custom_values) vals")[0];
const PRE=["未联系","已发待回","有来有回"],ME="等 12/28";

/* ---- the migration, on a database as it was before it ---- */
{
  const dir=new URL("../../pipeline/server/",import.meta.url);
  const now=readFileSync(new URL("schema.sql",dir),"utf8");
  const before=now.replace(/^\s*status\s+TEXT[^\n]*\n/m,"").replace(/CREATE TABLE IF NOT EXISTS status_options \([^;]*\);/,"");
  const m=new DatabaseSync(":memory:");
  m.exec(before);
  check("migration: the old schema has no status",!m.prepare("PRAGMA table_info(people)").all().some(c=>c.name==="status"));
  for(let i=1;i<=5;i++)m.prepare("INSERT INTO people (full_name,company,role,legacy_role,field_sources,created_at,updated_at) VALUES (?,?,?,?,?,1,1)").run("Old "+i,"Oldco","finance","hm",'{"found_via":"manual"}');
  m.exec(readFileSync(new URL("migrations/0003-status.sql",dir),"utf8"));
  const rows=m.prepare("SELECT status,field_sources FROM people").all();
  check("migration: every existing person is 未联系, nothing else changed",rows.length===5&&rows.every(r=>r.status==="未联系"&&r.field_sources==='{"found_via":"manual"}'),rows);
  m.prepare("INSERT INTO people (full_name,created_at,updated_at) VALUES ('New',1,1)").run();
  check("migration: a new row starts at 未联系",m.prepare("SELECT status FROM people WHERE full_name='New'").get().status==="未联系");
  check("migration: status_options is there and empty",m.prepare("SELECT count(*) n FROM status_options").get().n===0);
  let dup=false;m.prepare("INSERT INTO status_options (label,created_at) VALUES ('x',1)").run();try{m.prepare("INSERT INTO status_options (label,created_at) VALUES ('x',2)").run()}catch{dup=true}
  check("migration: a label is unique",dup);
  m.close();
}

const n0=counts(),p0=sql(P,"SELECT coalesce(max(id),0) n FROM people")[0].n,log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
const opt0=sql(P,"SELECT count(*) n FROM status_options")[0].n;
check("no status options to begin with",opt0===0,opt0);
/* People as they stood before: made without a status. */
const names=["Sia Alpha","Sia Beta","Sia Gamma","Sia Delta","Sia Eps","Sia Zeta"];
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,role,legacy_role,found_via,field_sources,created_at,updated_at) VALUES ${names.map((n,i)=>`(${p0+1+i},'${n}','Statusco','Controller','hm','finance','',${i===3?"'Referral'":"NULL"},'${i===3?'{"found_via":"manual"}':"{}"}',1,1)`).join(",")}`);
const id=n=>p0+1+names.indexOf(n);
let L=await list();
check("every person, old and new, reads 未联系",L.people.length>=6&&L.people.every(p=>p.status==="未联系"),L.people.filter(p=>p.status!=="未联系").map(p=>[p.full_name,p.status]));
check("the list carries status_options",Array.isArray(L.status_options)&&L.status_options.length===0,L.status_options);

/* ---- the page ---- */
const prof=RUN+"/chrome-prof-st",prof2=RUN+"/chrome-prof-st2";rmSync(prof,{recursive:true,force:true});rmSync(prof2,{recursive:true,force:true});
const b=await launch(prof,{size:"1400,950"});
const rowSel=n=>`tr[data-row="${id(n)}"] td.pst`;
const cellOf=(p,n)=>ev(p,`(()=>{const td=document.querySelector('${rowSel(n)}');if(!td)return null;const d=td.querySelector('.pdot'),l=td.querySelector('.pstl'),s=td.querySelector('.pstv');return {t:l&&l.textContent,hollow:d.classList.contains('hollow'),bg:getComputedStyle(d).backgroundColor,w:d.getBoundingClientRect().width,h:s.getBoundingClientRect().height,ink:getComputedStyle(l).color,pill:getComputedStyle(s).backgroundColor,br:getComputedStyle(s).borderTopWidth}})()`);
const opts=p=>ev(p,`[...document.querySelectorAll('.psrcl .psrco')].map(o=>({t:o.textContent,bg:getComputedStyle(o.querySelector('.pdot')).backgroundColor,hollow:o.querySelector('.pdot').classList.contains('hollow')}))`);
const open=async(p,n)=>{await ev(p,`document.querySelector('${rowSel(n)}').scrollIntoView({block:'center'});true`);await wait(150);await p.clickOn(rowSel(n));await wait(350)};
const enter=(p,v)=>ev(p,`(()=>{const i=document.querySelector('td.pst input.pin');i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true})()`);
const toTable=async p=>{
  if(!(await ev(p,`document.body.classList.contains('pipe-open')`)))await p.clickOn('[data-pipe]');await wait(1200);
  if(await ev(p,`!!document.querySelector('[data-pp=view][data-v=table][aria-pressed=false]')`)){await p.clickOn('[data-pp=view][data-v=table]');await wait(500);}
};
const rgb=h=>`rgb(${parseInt(h.slice(1,3),16)}, ${parseInt(h.slice(3,5),16)}, ${parseInt(h.slice(5,7),16)})`;
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 /* Widths saved before: another column's must stay as it was. */
 await ev(p,`localStorage.setItem('shsf-pipe-view','table');localStorage.setItem('shsf-pipe-on','1');localStorage.setItem('shsf-pipe-colw',JSON.stringify({found:222,title:205}));true`);
 await p.goto(`${B}/`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 await toTable(p);
 const heads=await ev(p,`[...document.querySelectorAll('.pt thead th')].map(t=>t.textContent.trim())`);
 check("状态 is the second column, after Full name, before Found via",heads[0]==="Full name"&&heads[1]==="状态"&&heads[2]==="Found via",heads.slice(0,4));
 check("状态 is resizable like the others",await ev(p,`!!document.querySelector('.pt thead th[data-ck=status] .pcr')`));
 const ws=await ev(p,`Object.fromEntries([...document.querySelectorAll('.pt col[data-ck]')].map(c=>[c.dataset.ck,parseInt(c.style.width)]))`);
 check("saved widths of the other columns stay; 状态 has its default",ws.found===222&&ws.title===205&&ws.status===120&&ws.name===210,ws);
 const shownAll=await ev(p,`[...document.querySelectorAll('.pt tbody tr[data-row]')].map(r=>r.querySelector('td.pst .pstl')?.textContent)`);
 check("every existing person shows 未联系 on the page",shownAll.length>=6&&shownAll.every(t=>t==="未联系"),shownAll);
 let c=await cellOf(p,"Sia Alpha");
 check("未联系: a hollow grey dot, then the label in ink, no pill",c&&c.hollow&&c.bg==="rgba(0, 0, 0, 0)"&&c.w<=10&&c.pill==="rgba(0, 0, 0, 0)"&&c.br==="0px"&&c.h<=22,c);
 const rh0=await ev(p,`document.querySelector('tr[data-row="${id("Sia Alpha")}"]').getBoundingClientRect().height`);
 /* the dropdown: presets in order */
 await open(p,"Sia Alpha");
 let o=await opts(p);
 check("one click opens the Found via box, here with the three presets in order",o.map(x=>x.t).join("|")===PRE.join("|"),o);
 check("the same dots in the dropdown",o[0].hollow&&o[1].bg===rgb("#FFC94D")&&o[2].bg===rgb("#6FD3A8"),o);
 check("the box is empty, the current status its hint, 40 characters at most",await ev(p,`(()=>{const i=document.querySelector('td.pst input.pin');return i.value===''&&i.placeholder==='未联系'&&i.maxLength===40})()`));
 await p.shot(SHOTS+"/status-desktop-open.png");
 /* pick one */
 await ev(p,`(()=>{const o=[...document.querySelectorAll('.psrcl .psrco')].find(o=>o.textContent==='已发待回');o.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));o.click();return true})()`);await wait(900);
 check("picking 已发待回 saves it on that person",(await who("Sia Alpha")).status==="已发待回");
 check("...and not as by_hand: status is never in field_sources",!("status" in (await who("Sia Alpha")).field_sources),(await who("Sia Alpha")).field_sources);
 await p.goto(`${B}/`);await wait(1500);await toTable(p);
 c=await cellOf(p,"Sia Alpha");
 check("已发待回 survives a reload, with its #FFC94D dot",c&&c.t==="已发待回"&&!c.hollow&&c.bg===rgb("#FFC94D"),c);
 const rh1=await ev(p,`document.querySelector('tr[data-row="${id("Sia Alpha")}"]').getBoundingClientRect().height`);
 check("row height stays as it was",rh0===rh1,{rh0,rh1});
 /* type a new one */
 await open(p,"Sia Beta");
 await enter(p,"  "+ME+"  ");await wait(900);
 check("typing 等 12/28 and Enter saves it, trimmed",(await who("Sia Beta")).status===ME,(await who("Sia Beta")).status);
 L=await list();
 check("...and it joins the options",JSON.stringify(L.status_options)===JSON.stringify([ME]),L.status_options);
 c=await cellOf(p,"Sia Beta");
 check("my first own status takes #7CB8FF",c&&c.t===ME&&c.bg===rgb("#7CB8FF"),c);
 await open(p,"Sia Gamma");
 o=await opts(p);
 check("offered on another person, after the presets",o.map(x=>x.t).join("|")===[...PRE,ME].join("|")&&o[3].bg===rgb("#7CB8FF"),o);
 /* typing it again: reused */
 await enter(p,ME);await wait(900);
 check("typing it again saves it on that person",(await who("Sia Gamma")).status===ME);
 check("...and adds no duplicate",sql(P,"SELECT count(*) n FROM status_options")[0].n===1&&(await list()).status_options.length===1);
 /* clearing changes nothing */
 await open(p,"Sia Gamma");
 await enter(p,"   ");await wait(700);
 check("clearing the input changes nothing",(await who("Sia Gamma")).status===ME);
 await open(p,"Sia Gamma");
 await ev(p,`(()=>{const i=document.querySelector('td.pst input.pin');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()`);await wait(400);
 check("Escape leaves it as it was",(await who("Sia Gamma")).status===ME);
 /* a second session sees it */
 const b2=await launch(prof2,{size:"1300,900"});
 try{
  const q=await b2.page("about:blank");
  await q.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
  await ev(q,`localStorage.setItem('shsf-pipe-view','table');localStorage.setItem('shsf-pipe-on','1');true`);
  await q.goto(`${B}/`);await wait(1500);await toTable(q);
  c=await cellOf(q,"Sia Beta");
  check("second session: the status shows, with its colour",c&&c.t===ME&&c.bg===rgb("#7CB8FF"),c);
  await open(q,"Sia Delta");
  o=await opts(q);
  check("second session: 等 12/28 is offered there too",o.map(x=>x.t).includes(ME),o);
  await enter(q,"等 12/28");await wait(900);
  check("second session: picking it adds no duplicate",(await who("Sia Delta")).status===ME&&sql(P,"SELECT count(*) n FROM status_options")[0].n===1);
 }finally{await b2.close();rmSync(prof2,{recursive:true,force:true})}
 /* a new person from the page */
 const before=(await list()).people.length;
 await p.clickOn('[data-pp=add]');await wait(900);
 await ev(p,`(()=>{const i=document.querySelector('.pt input.pin');if(i)i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()`);await wait(500);
 L=await list();
 const fresh=L.people.filter(x=>x.id>p0+names.length);
 check("a new person from the page starts at 未联系",L.people.length===before+1&&fresh.length===1&&fresh[0].status==="未联系",fresh);
 check("...and shows it",(await ev(p,`document.querySelector('tr[data-row="${fresh[0]?.id}"] td.pst .pstl')?.textContent`))==="未联系");
 /* custom colours keep their turn */
 for(const s of ["s2","s3","s4","s5"]) await call("PATCH",`/people/${id("Sia Eps")}`,{status:s,by:"manual"});
 await p.goto(`${B}/`);await wait(1500);await toTable(p);
 await open(p,"Sia Zeta");
 o=await opts(p);
 check("my own statuses: oldest first, each with the colour of its turn",o.map(x=>x.t).join("|")===[...PRE,ME,"s2","s3","s4","s5"].join("|")&&["#7CB8FF","#B79CFF","#FF9F94","#D9829B","#7CB8FF"].every((h,i)=>o[3+i].bg===rgb(h)),o.slice(3));
 await ev(p,`(()=>{const i=document.querySelector('td.pst input.pin');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()`);await wait(300);
 /* phone width */
 await p.emulate({width:390,height:844});await wait(700);
 await p.goto(`${B}/`);await wait(1500);await toTable(p);
 await ev(p,`(()=>{const td=document.querySelector('${rowSel("Sia Alpha")}');td.closest('.ptw')&&(td.closest('.ptw').scrollLeft=0);td.scrollIntoView({block:'center',inline:'nearest'});return true})()`);await wait(300);
 await p.clickOn(rowSel("Sia Alpha"));await wait(500);
 o=await opts(p);
 const fits=await ev(p,`(()=>{const l=document.querySelector('.psrcl').getBoundingClientRect();return l.left>=0&&l.right<=innerWidth})()`);
 check("phone: one tap opens the dropdown, inside the screen",o.length===8&&fits,{n:o.length,fits});
 await p.shot(SHOTS+"/status-phone-open.png");
 await ev(p,`(()=>{const i=document.querySelector('td.pst input.pin');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()`);await wait(300);
 check("phone: the status is still 已发待回",(await who("Sia Alpha")).status==="已发待回");
 check("no page errors",(await ev(p,`window.__errs||[]`)).length===0,await ev(p,`window.__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});

/* ---- the server ---- */
let r=await call("PATCH",`/people/${id("Sia Zeta")}`,{status:"x".repeat(41),by:"manual"});
check("more than 40 characters is refused",r[0]===400&&(await who("Sia Zeta")).status==="未联系",r);
r=await call("PATCH",`/people/${id("Sia Zeta")}`,{status:"已发待回"});
check("an agent write sets it too: the latest write wins",r[0]===200&&r[1].row.status==="已发待回",r);
r=await call("POST","/people",{full_name:"Sia Agent",company:"Statusco",status:"有来有回"});
check("a new person from an agent starts at 未联系",r[0]===201&&r[1].row.status==="未联系",r);
r=await call("POST","/backup",{});
check("the daily backup includes status_options",r[0]===200&&r[1].status_options===5,r);

/* ---- MCP ---- */
let g=await tool("get_canvas",{canvas_id:"sweet-spot",limit:500});
const items=g.v.items||[];
check("get_canvas: status on every person",items.length>=8&&items.every(x=>typeof x.status==="string"&&x.status),items.filter(x=>!x.status).map(x=>x.full_name));
check("get_canvas: a person's status as the page set it, not in by_hand",items.find(x=>x.id===PERSON+id("Sia Alpha"))?.status==="已发待回"&&!(items.find(x=>x.id===PERSON+id("Sia Alpha")).by_hand||[]).includes("status"));
check("get_canvas: statuses, presets first, then mine oldest first",JSON.stringify(g.v.statuses)===JSON.stringify([...PRE,ME,"s2","s3","s4","s5"]),g.v.statuses);
let u=await tool("update_item",{item_id:PERSON+id("Sia Gamma"),status:"有来有回"});
check("update_item sets a preset",!u.err&&u.v.item.status==="有来有回"&&(await who("Sia Gamma")).status==="有来有回",u);
u=await tool("update_item",{item_id:PERSON+id("Sia Zeta"),status:"  回电 1/3 "});
check("update_item sets a new custom status",!u.err&&u.v.item.status==="回电 1/3"&&(await who("Sia Zeta")).status==="回电 1/3",u);
check("...saved as an option, exactly as on the page",(await list()).status_options.at(-1)==="回电 1/3"&&sql(P,"SELECT count(*) n FROM status_options")[0].n===6);
u=await tool("update_item",{item_id:PERSON+id("Sia Zeta"),status:"回电 1/3"});
check("...and the same text again adds no duplicate",!u.err&&sql(P,"SELECT count(*) n FROM status_options")[0].n===6);
/* Sia Delta: status set on the page, found_via set by hand. */
u=await tool("update_item",{item_id:PERSON+id("Sia Delta"),status:"已发待回"});
check("update_item works on a status set on the page",!u.err&&(await who("Sia Delta")).status==="已发待回",u);
u=await tool("update_item",{item_id:PERSON+id("Sia Delta"),found_via:"X post"});
check("...while another by_hand field is still refused",u.err&&String(u.v).includes("found_via")&&(await who("Sia Delta")).found_via==="Referral",u);
u=await tool("update_item",{item_id:PERSON+id("Sia Delta"),status:""});
check("update_item with empty status changes nothing",!u.err&&(await who("Sia Delta")).status==="已发待回",u);
u=await tool("update_item",{item_id:PERSON+id("Sia Delta"),status:"y".repeat(41)});
check("update_item: more than 40 characters is refused",u.err&&String(u.v).includes("status"),u);
const v0=sql(D,`SELECT count(*) n FROM mcp_versions WHERE id>${log0} AND action='update'`)[0].n;
check("the earlier version is kept for each status change (a repeat is none)",v0===3,v0);
let a=await tool("add_item",{canvas_id:"sweet-spot",full_name:"Sia Mcp",company:"Statusco"});
check("add_item: a new person starts at 未联系",!a.err&&a.v.item.status==="未联系",a);
a=await tool("add_item",{canvas_id:"sweet-spot",full_name:"Sia Mcp2",company:"Statusco",status:"约 1/5"});
check("add_item takes a status, new text saved as an option",!a.err&&a.v.item.status==="约 1/5"&&(await list()).status_options.includes("约 1/5"),a);
a=await tool("add_item",{canvas_id:"sweet-spot",full_name:"Sia Mcp3",company:"Statusco",status:"有来有回"});
check("add_item takes a preset",!a.err&&a.v.item.status==="有来有回"&&!(await list()).status_options.includes("有来有回"),a);

/* ---- the bulk import ---- */
r=await call("POST","/import",{people:[{full_name:"Sia Alpha",company:"Statusco",title:"VP Finance",status:"未联系"},{full_name:"Sia Beta",company:"Statusco",title:"VP Finance"},{full_name:"Sia Import",company:"Statusco",status:"有来有回"}]});
check("import: ran",r[0]===200&&r[1].people.created===1&&r[1].people.errors.length===0,r);
check("a repeat import leaves an existing person's status alone",(await who("Sia Alpha")).status==="已发待回"&&(await who("Sia Beta")).status===ME&&(await who("Sia Alpha")).title==="VP Finance",[(await who("Sia Alpha")).status,(await who("Sia Beta")).status]);
check("a new person from the import starts at 未联系",(await who("Sia Import"))?.status==="未联系");
r=await call("POST","/import",{people:[{full_name:"Sia Alpha",company:"Statusco",title:"VP Finance"}]});
check("import again: still alone",(await who("Sia Alpha")).status==="已发待回");

/* ---- out again ---- */
sql(P,`DELETE FROM people WHERE id>${p0}; DELETE FROM status_options`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
const n1=counts();
check("people, post, email and value counts match before and after",JSON.stringify(n1)===JSON.stringify(n0),{n0,n1});
console.log(`${ok} passed, ${bad} failed`);
