/* Sweet Spot with the company as the main line: the table grouped by
   company, the role as a tag (Finance, Recruiter, Business with its own
   label), the Headhunter company type, the header filters, recruiters
   inside their company in every view, the one three-way view switch, the
   migration of the old roles, and MCP's side of all of it. Local server
   only; the rows made here are removed at the end. People go in by SQL as
   the version before wrote them, with no role column filled. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { rmSync, readFileSync } from "node:fs";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,500))};
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error("no answer: "+e)};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const P="a-y-pipeline",D="personal-agent-db",PERSON=6e15;
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
const ss=async()=>(await tool("get_canvas",{canvas_id:"sweet-spot",limit:500})).v;
const person=async id=>(await ss()).items.find(x=>x.id===id);
const counts=()=>sql(P,"SELECT (SELECT count(*) FROM people) people,(SELECT count(*) FROM posts) posts,(SELECT count(*) FROM people WHERE deleted_at IS NULL) live")[0];

/* ---- as the version before wrote them: role_type and is_signal only ---- */
const n0=counts(),p0=sql(P,"SELECT coalesce(max(id),0) n FROM people")[0].n,q0=sql(P,"SELECT coalesce(max(id),0) n FROM posts")[0].n,log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
const ID={hm:p0+1,poster:p0+2,rec:p0+3,sig:p0+4,hunt:p0+5};
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,is_signal,created_at,updated_at) VALUES
 (${ID.hm},'Rol Boss','Rolco','VP Finance','hm',0,1,1),(${ID.poster},'Rol Poster','Rolco','FP&A Manager','poster',0,1,1),
 (${ID.rec},'Rol Recruiter','Rolco','Talent Partner','recruiter',0,1,1),(${ID.sig},'Rol Signal','Rolco','Engineer','poster',1,1,1),
 (${ID.hunt},'Hunt Recruiter','Huntco Search','Partner','recruiter',0,1,1)`);
sql(P,`INSERT INTO posts (id,person_id,hiring_for,post_date,created_at,updated_at) VALUES (${q0+1},${ID.hm},'Rol Analyst','2030-01-05',1,1),(${q0+2},${ID.hunt},'Hunt Controller','2030-01-03',1,1)`);
const oldRows=()=>JSON.stringify([sql(P,`SELECT * FROM people WHERE id<=${p0} ORDER BY id`),sql(P,`SELECT * FROM posts WHERE id<=${q0} ORDER BY id`)]),old0=oldRows();

/* ---- before the migration: the old rows already read in the new roles ---- */
const pre=await ss(),of=(v,id)=>v.items.find(x=>x.id===PERSON+id);
check("not migrated yet: hm and poster read as finance, recruiter stays, signal has none",of(pre,ID.hm).role_type==="finance"&&of(pre,ID.poster).role_type==="finance"&&of(pre,ID.rec).role_type==="recruiter"&&!("role_type" in of(pre,ID.sig)),[ID,pre.items.slice(-5)]);
/* The migration's own UPDATE, from its file, as it ran on the live database. */
const mig=readFileSync(new URL("../../pipeline/server/migrations/0002-company-main-line.sql",import.meta.url),"utf8").match(/UPDATE people SET[\s\S]*?;/)[0];
sql(P,mig);
const after=sql(P,`SELECT id,role,legacy_role,role_type,is_signal FROM people WHERE id>${p0} ORDER BY id`);
check("migration: hm and poster to finance, recruiter stays, signal to none, the old value kept",after.map(r=>`${r.role}/${r.legacy_role}/${r.role_type}/${r.is_signal}`).join()==="finance/hm/hm/0,finance/poster/poster/0,recruiter/recruiter/recruiter/0,null/signal/poster/1,recruiter/recruiter/recruiter/0".replace(/null/g,"null"),after);
check("migration: rows from before it untouched (they were made after, with legacy_role '')",oldRows()===old0);
check("migration: no row added or taken",counts().people===n0.people+5&&counts().posts===n0.posts+2);

const prof=RUN+"/chrome-prof-roles";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1500,950"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(150);return _c(q,o)};
 const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
 const open=async()=>{await p.goto(`${B}/`);await wait(1600);await ev(p,errs)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 /* A device that last saw the network as a layer of the org chart. */
 await ev(p,`localStorage.setItem('shsf-pipe-view','org');localStorage.setItem('shsf-pipe-layer','signal');localStorage.removeItem('shsf-pipe-filt');localStorage.removeItem('shsf-pipe-order');localStorage.removeItem('shsf-pipe-cos');true`);
 await open();
 if(!(await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')`)))await p.clickOn('[data-pipe]');
 await wait(800);
 const views=`[...document.querySelectorAll('[data-pp=view]')].map(x=>x.textContent+':'+x.getAttribute('aria-pressed')).join()`;
 check("the old org chart + signal layer opens as Signal network",await ev(p,views)==="Table:false,Org chart:false,Signal network:true"&&await ev(p,`!!document.querySelector('.nnet')`),await ev(p,views));
 await p.clickOn('[data-pp=view][data-v=table]');await wait(500);
 check("top switch: three buttons, one bar",await ev(p,`document.querySelectorAll('[data-pp=view]').length===3&&document.querySelectorAll('.pp .seg').length===1&&!document.querySelector('[data-pp=layer]')`));
 check("the words Org chart appear once",await ev(p,`(document.querySelector('#pipe-canvas').innerText.match(/Org chart/g)||[]).length===1`),await ev(p,`document.querySelector('#pipe-canvas').innerText.match(/Org chart/g)`));

 /* ---- the table: companies, no role sections ---- */
 const groups=`[...document.querySelectorAll('.pt tr.pgrp')].map(t=>t.dataset.co)`;
 const under=(co)=>`(()=>{const out=[];let on=false;for(const t of document.querySelectorAll('.pt tbody tr')){if(t.classList.contains('pgrp')){on=t.dataset.co===${JSON.stringify(co)};continue}if(on)out.push(+t.dataset.row)}return out})()`;
 const g=await ev(p,groups);
 check("no role sections: every group is a company of its people",g.length>=2&&!g.some(x=>/^(hm|poster|recruiter|signal)$/i.test(x))&&await ev(p,`[...document.querySelectorAll('.pt tr.pgrp')].every(h=>{let r=h.nextElementSibling;while(r&&!r.classList.contains('pgrp')){if(r.querySelector('[data-pe$=":company"]').textContent.trim().toLowerCase()!==h.dataset.co)return false;r=r.nextElementSibling}return true})`),g);
 check("no group is headed HM, Poster, Recruiter or Signal",await ev(p,`![...document.querySelectorAll('.pt tr.pgrp .pgn')].some(n=>/^(HM|Poster|Recruiter|Signal)$/.test(n.textContent))`));
 check("the company with the newest post on top, Company TBD last",g[0]==="rolco"&&g[1]==="huntco search"&&(g.indexOf("")===-1||g.indexOf("")===g.length-1),g);
 const rol=await ev(p,under("rolco"));
 check("inside a company: newest post first, whatever the role",rol[0]===ID.hm&&rol.length===4&&rol.includes(ID.rec),rol);
 const tagOf=(id)=>ev(p,`(()=>{const t=document.querySelector('tr[data-row="${id}"] td.prl .rtag');return t&&{text:t.textContent,c:getComputedStyle(t).getPropertyValue('--c').trim().toUpperCase(),bg:getComputedStyle(t).backgroundColor,fg:getComputedStyle(t).color,unset:t.classList.contains('unset')}})()`);
 const rt=await tagOf(ID.rec);
 check("a recruiter under their own company, next to its HM, with a yellow Recruiter tag",rol.indexOf(ID.rec)>0&&rt.text==="Recruiter"&&rt.c==="#FFC94D"&&!/rgba\(0, 0, 0, 0\)|transparent/.test(rt.bg),rt);
 const ft=await tagOf(ID.hm);
 check("a finance person: a blue Finance tag",ft.text==="Finance"&&ft.c==="#7CB8FF",ft);
 check("after migration: no one shows HM, Poster or Signal as a role",await ev(p,`![...document.querySelectorAll('#pipe-canvas .rtag')].some(t=>/^(HM|Poster|Signal)$/.test(t.textContent.trim()))`)&&(await ss()).items.every(x=>!("role_type" in x)||["finance","recruiter","business"].includes(x.role_type)));
 const st=await tagOf(ID.sig);
 check("no role yet: no tag, only a quiet + Role in the Role column",st.unset&&st.text==="+ Role",st);
 check("tag text readable on the page: not the same colour as the page",await ev(p,`(()=>{const t=document.querySelector('tr[data-row="${ID.rec}"] td.prl .rtag');return getComputedStyle(t).color!==getComputedStyle(document.body).backgroundColor})()`));

 /* ---- the role tag picker ---- */
 const tag=`tr[data-row="${ID.poster}"] td.prl .rtag`;
 await p.clickOn(tag);await wait(250);
 const choices=await ev(p,`[...document.querySelectorAll('.ppick [data-v]')].map(x=>x.textContent).join()`);
 check("one tap: Finance, Recruiter, Business, No role, and a box for the business tag",choices==="Finance,Recruiter,Business,No role"&&await ev(p,`!!document.querySelector('.ppick [data-rlab]')`),choices);
 await p.clickOn('.ppick [data-v=recruiter]');await wait(900);
 check("the picker changes the tag",(await tagOf(ID.poster)).text==="Recruiter"&&!(await ev(p,`!!document.querySelector('.ppick')`)));
 await open();
 check("the change survives a reload",(await tagOf(ID.poster)).text==="Recruiter");
 const mp=await person(PERSON+ID.poster);
 check("a role set by hand is by_hand",mp.role_type==="recruiter"&&mp.by_hand?.includes("role_type"),mp);
 await refused("an agent changing a role set by hand","update_item",{item_id:PERSON+ID.poster,role_type:"finance"},"by hand");
 await p.clickOn(tag);await wait(250);
 await ev(p,`(()=>{const i=document.querySelector('.ppick [data-rlab]');i.focus();i.value='GTM';return true})()`);
 await p.key("Enter");await wait(900);
 const gt=await tagOf(ID.poster);
 check("a label typed in the picker makes a business tag that says it",gt.text==="GTM"&&gt.c==="#FF9F94",gt);
 await p.clickOn(tag);await wait(250);await p.clickOn('.ppick [data-v=none]');await wait(900);
 check("No role takes the tag away",(await tagOf(ID.poster)).unset);
 await p.clickOn(tag);await wait(250);await p.clickOn('.ppick [data-v=finance]');await wait(900);

 /* ---- MCP: business with tag_label, is_agency, sections by company ---- */
 const biz=(await tool("add_item",{canvas_id:"sweet-spot",full_name:"Biz Chief",company:"Rolco",title:"Chief Technology Officer",role_type:"business",tag_label:"CTO"})).v.item;
 check("MCP: a business person with tag_label",biz?.role_type==="business"&&biz.tag_label==="CTO",biz);
 await refused("a tag_label over 12 characters","update_item",{item_id:biz.id,tag_label:"Chief Technology"},"tag_label");
 await refused("a role that is not one of them","update_item",{item_id:biz.id,role_type:"boss"},"role_type");
 const v=await ss(),sec=v.sections.map(s=>s.id);
 check("get_canvas: sections are the companies, newest post first, Company TBD last",sec[0]==="company:rolco"&&sec[1]==="company:huntco search"&&(!sec.includes("company:none")||sec.at(-1)==="company:none")&&v.sections[0].name==="Rolco"&&v.sections[0].is_agency===false,v.sections.slice(0,3));
 check("get_canvas: people grouped by company, in that order",(()=>{const seen=[];for(const x of v.items){if(seen.at(-1)!==x.s){if(seen.includes(x.s))return false;seen.push(x.s)}}return seen.join()===sec.join()})());
 check("get_canvas: the old role ids still listed for reads",v.role_sections.map(s=>s.id).join()==="role:finance,role:recruiter,role:business,role:none");
 const two=(await tool("add_items",{section_id:"role:poster",items:[{full_name:"Old Caller",company:"Rolco"}]})).v;
 check("add_items to the old role:poster: a finance person",two.items?.[0]?.role_type==="finance",two);
 check("move_item to the old role:recruiter",(await tool("move_item",{item_id:two.items[0].id,to_section_id:"role:recruiter"})).v.item?.role_type==="recruiter");
 check("move_item to a company's section moves them there",(await tool("move_item",{item_id:two.items[0].id,to_section_id:"company:huntco search"})).v.item?.company==="Huntco Search");
 await refused("renaming a company's section","update_section",{section_id:"company:rolco",title:"X"},"title");
 await refused("is_agency on Company TBD","update_section",{section_id:"company:none",is_agency:true},"Company TBD");
 await refused("is_agency on a page section","update_section",{section_id:"role:hm",is_agency:true},"is_agency");
 const ag=await tool("update_section",{section_id:"company:huntco search",is_agency:true});
 check("update_section sets is_agency",ag.v.section?.is_agency===true&&(await ss()).sections.find(s=>s.id==="company:huntco search").is_agency===true,ag);
 check("is_agency kept in its own table, and logged",sql(P,"SELECT is_agency FROM companies WHERE key='huntco search'")[0]?.is_agency===1&&sql(D,`SELECT count(*) n FROM mcp_versions WHERE id>${log0} AND section_id='company:huntco search'`)[0].n===1);
 await open();
 const OC=two.items[0].id-PERSON,BIZ=biz.id-PERSON;
 check("a company with is_agency shows the purple Headhunter tag on its header",await ev(p,`(()=>{const h=document.querySelector('.pt tr.pgrp[data-co="huntco search"] .atag');return !!h&&h.textContent==='Headhunter'&&getComputedStyle(h).getPropertyValue('--c').trim().toUpperCase()==='#B79CFF'&&!document.querySelector('.pt tr.pgrp[data-co="rolco"] .atag')})()`));
 const bt=await tagOf(BIZ);
 check("a business person with tag_label CTO shows a coral CTO tag",bt.text==="CTO"&&bt.c==="#FF9F94",bt);

 /* ---- the header filters ---- */
 const rows=`[...document.querySelectorAll('.pt tbody tr[data-row]')].map(t=>+t.dataset.row)`;
 const all=(await ev(p,rows)).length,live=counts().live;
 check("no filter: everyone",all===live,{all,live});
 check("the filters sit in the Role and Company headers",await ev(p,`!!document.querySelector('.pt th[data-ck=role] [data-pp=filt][data-v=role]')&&!!document.querySelector('.pt th[data-ck=company] [data-pp=filt][data-v=type]')`));
 await p.clickOn('[data-pp=filt][data-v=type]');await wait(250);
 check("Company type: Company and Headhunter, with Select all",await ev(p,`[...document.querySelectorAll('.tg-pop .tg-fv')].map(x=>x.textContent).join()`)==="Select all,Company,Headhunter");
 await p.clickOn('[data-pf-k=type][value=agency]');await wait(400);
 const hh=await ev(p,rows);
 check("Headhunter only: every agency with its recruiters, nothing else",hh.length===2&&hh.includes(ID.hunt)&&hh.includes(OC)&&await ev(p,`[...document.querySelectorAll('.pt tr.pgrp')].map(t=>t.dataset.co).join()==='huntco search'`),hh);
 check("the funnel shows it is on, Select all a dash",await ev(p,`document.querySelector('[data-pp=filt][data-v=type]').classList.contains('on')&&document.querySelector('[data-pf-all=type]').indeterminate`));
 await open();
 check("the filter is remembered on this device",(await ev(p,rows)).length===2);
 await p.clickOn('[data-pp=filt][data-v=type]');await wait(250);await p.clickOn('[data-pf-all=type]');await wait(400);
 check("Select all restores everyone",(await ev(p,rows)).length===all&&await ev(p,`document.querySelector('[data-pf-all=type]').checked&&!document.querySelector('[data-pp=filt][data-v=type]').classList.contains('on')`));
 await ev(p,`document.dispatchEvent(new PointerEvent('pointerdown'));true`);await wait(150);
 await p.clickOn('[data-pp=filt][data-v=role]');await wait(250);
 check("Role: Finance, Recruiter, Business, No role",await ev(p,`[...document.querySelectorAll('.tg-pop .tg-fv')].map(x=>x.textContent).join()`)==="Select all,Finance,Recruiter,Business,No role");
 await p.clickOn('[data-pf-k=role][value=recruiter]');await wait(400);
 const rr=await ev(p,rows);
 check("Recruiter only: whose recruiters are active, under their companies",rr.includes(ID.rec)&&rr.includes(ID.hunt)&&!rr.includes(ID.hm)&&await ev(p,`[...document.querySelectorAll('.pt tbody tr[data-row] td.prl .rtag')].every(t=>t.textContent==='Recruiter')`),rr);
 await p.clickOn('[data-pf-all=role]');await wait(300);
 check("Select all on Role restores everyone",(await ev(p,rows)).length===all);
 await ev(p,`document.dispatchEvent(new PointerEvent('pointerdown'));true`);await wait(100);
 check("closed, the checklist leaves the page, so the Targets one is the only .tg-pop",await ev(p,`!document.querySelector('[data-pf-k]')&&[...document.querySelectorAll('.tg-pop')].every(x=>!x.querySelector('[data-pf-all]'))`));

 /* ---- the org chart and the network: recruiters inside their company ---- */
 await p.clickOn('[data-pp=view][data-v=org]');await wait(900);
 check("org chart: the recruiter in their company's tree, beside its finance people, with the tag",await ev(p,`(()=>{const t=document.querySelector('.otree[data-co="rolco"]');const r=t&&t.querySelector('[data-node="${ID.rec}"]');return !!r&&!!t.querySelector('[data-node="${ID.hm}"]')&&r.querySelector('.rtag').textContent==='Recruiter'&&!document.querySelector('.olane')})()`));
 check("org chart: a headhunter's tree has the tag on its heading",await ev(p,`!!document.querySelector('.otree[data-co="huntco search"] h3 .atag')`));
 check("org chart: the tag sits on the card",await ev(p,`(()=>{const c=document.querySelector('[data-node="${ID.rec}"] .oc').getBoundingClientRect(),t=document.querySelector('[data-node="${ID.rec}"] .ocx>.rtag').getBoundingClientRect();return t.top>=c.top&&t.bottom<=c.bottom&&t.left>=c.left&&t.right<=c.right})()`));
 await p.clickOn(`[data-node="${ID.rec}"] .ocx>.rtag`);await wait(250);
 check("org chart: one tap on the tag opens the picker",await ev(p,`document.querySelectorAll('.ppick [data-v]').length===4`));
 await ev(p,`document.dispatchEvent(new PointerEvent('pointerdown'));true`);
 await p.shot(RUN+"/roles-org.png");
 await p.clickOn('[data-pp=view][data-v=signal]');await wait(900);
 check("network: the recruiter inside their company, no recruiter lane",await ev(p,`(()=>{const g=document.querySelector('.ngrp[data-co="rolco"]');return !!g&&!!g.querySelector('[data-net="${ID.rec}"] .rtag')&&!!g.querySelector('[data-net="${ID.hm}"]')&&!document.querySelector('.olane')})()`));
 check("network: the agency's people under it, its heading tagged",await ev(p,`(()=>{const g=document.querySelector('.ngrp[data-co="huntco search"]');return !!g&&!!g.querySelector('[data-net="${ID.hunt}"]')&&!!g.querySelector('h3 .atag')})()`));
 await open();
 check("the view is remembered",await ev(p,views)==="Table:false,Org chart:false,Signal network:true");
 await p.clickOn('[data-pp=view][data-v=table]');await wait(500);
 await p.shot(RUN+"/roles-table.png");
 /* ---- phone: the filter is a bottom sheet ---- */
 await p.emulate({width:390,height:844});await wait(500);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(300);
 await p.clickOn('[data-pp=filt][data-v=role]');await wait(300);
 check("phone: the checklist opens as a sheet inside the screen",await ev(p,`(()=>{const s=document.querySelector('.tg-pop.sheet');if(!s||s.hidden)return false;const r=s.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})()`));
 await p.clickOn('[data-pf-close]');await wait(200);
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});
check("people and posts from before are untouched",oldRows()===old0);

/* ---- out again ---- */
sql(P,`DELETE FROM posts WHERE id>${q0}; UPDATE people SET reports_to=NULL WHERE id>${p0}; DELETE FROM people WHERE id>${p0}; DELETE FROM companies`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
const n1=counts();
check("people and post counts match before and after",n1.people===n0.people&&n1.posts===n0.posts,{n0,n1});
if(process.env.PA_KEEP)for(const f of ["roles-org.png","roles-table.png"])execFileSync("cp",[RUN+"/"+f,process.env.PA_KEEP+"/"+f]);
console.log(`${ok} passed, ${bad} failed`);
