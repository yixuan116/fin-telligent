/* Sweet Spot work emails through MCP: add_email, update_email and
   delete_email go through the page's own rules (pipeline/server/api.js).
   An added email shows in the Work email column with its source; a repeat
   of a live or deleted entry is skipped; an entry made by hand is never
   edited or removed. Local server only; the rows made here go at the end. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,500))};
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error("no answer: "+e)};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const P="a-y-pipeline",D="personal-agent-db",PERSON=6e15,EMAIL=3e15;
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
const emailsOf=async id=>((await tool("get_canvas",{canvas_id:"sweet-spot",limit:500})).v.items.find(x=>x.id===id)?.emails)||[];
const counts=()=>sql(P,"SELECT (SELECT count(*) FROM people) people,(SELECT count(*) FROM posts) posts,(SELECT count(*) FROM person_emails) emails")[0];

const n0=counts(),p0=sql(P,"SELECT coalesce(max(id),0) n FROM people")[0].n,e0=sql(P,"SELECT coalesce(max(id),0) n FROM person_emails")[0].n,log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
const old=()=>JSON.stringify(sql(P,`SELECT * FROM person_emails WHERE id<=${e0} ORDER BY id`)),old0=old();
const pid=p0+1;
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,role,created_at,updated_at) VALUES (${pid},'Mail Person','Mailco','Controller','hm','finance',1,1)`);
/* An entry made by hand, as the page writes it. */
sql(P,`INSERT INTO person_emails (id,person_id,email,source,created_by,created_at,updated_at) VALUES (${e0+1},${pid},'hand@mailco.com','typed','manual',1,1)`);
const ID=PERSON+pid,HAND=EMAIL+e0+1;

/* ---- add ---- */
const a=await tool("add_email",{person_id:ID,email:"mail.person@mailco.com",source:"Apollo"});
check("add_email: added, created_by agent",!a.err&&a.v.email?.email==="mail.person@mailco.com"&&a.v.email.source==="Apollo"&&a.v.email.by_hand===false,a);
const AG=a.v.email?.id;
check("add_email: the row says agent",sql(P,`SELECT created_by FROM person_emails WHERE id=${AG-EMAIL}`)[0]?.created_by==="agent");
const free=await tool("add_email",{person_id:ID,email:"not an email, just text",source:"a note · 2030"});
check("add_email: free text, no format check",!free.err&&free.v.email?.email==="not an email, just text",free);
check("add_email: no source is fine",!(await tool("add_email",{person_id:ID,email:"nosrc@mailco.com"})).err);
let es=await emailsOf(ID);
check("get_canvas: each entry has its id, and by_hand",es.length===4&&es.every(e=>Number.isInteger(e.id)&&e.id>EMAIL&&"by_hand" in e)&&es.find(e=>e.id===HAND)?.by_hand===true,es);

/* ---- a repeat is skipped ---- */
const rep=await tool("add_email",{person_id:ID,email:"MAIL.PERSON@mailco.com ",source:"other"});
check("a repeat of a live entry is skipped",!rep.err&&rep.v.skipped==="exists"&&rep.v.email_id===AG,rep);
const repH=await tool("add_email",{person_id:ID,email:"hand@mailco.com"});
check("a repeat of a hand entry is skipped",!repH.err&&repH.v.skipped==="exists",repH);
check("nothing added by the repeats",(await emailsOf(ID)).length===4);

/* ---- edit and delete an agent entry ---- */
const up=await tool("update_email",{email_id:AG,source:"Apollo, checked"});
check("update_email: source changed, email kept",!up.err&&up.v.email?.source==="Apollo, checked"&&up.v.email.email==="mail.person@mailco.com",up);
check("update_email: still the agent's",sql(P,`SELECT created_by FROM person_emails WHERE id=${AG-EMAIL}`)[0].created_by==="agent");
const FREE=free.v.email.id;
const del=await tool("delete_email",{email_id:FREE});
check("delete_email: soft",!del.err&&sql(P,`SELECT deleted_at FROM person_emails WHERE id=${FREE-EMAIL}`)[0].deleted_at>0,del);
const back=await tool("add_email",{person_id:ID,email:"not an email, just text"});
check("a repeat of a deleted entry is skipped, it does not come back",!back.err&&back.v.skipped==="deleted"&&!(await emailsOf(ID)).some(e=>e.id===FREE),back);
await refused("delete a deleted one","delete_email",{email_id:FREE},"email_id");

/* ---- a hand entry is never edited or removed ---- */
const h0=JSON.stringify(sql(P,`SELECT * FROM person_emails WHERE id=${e0+1}`));
await refused("edit a hand entry","update_email",{email_id:HAND,email:"x@y.z"},"by hand");
await refused("edit a hand entry's source","update_email",{email_id:HAND,source:"agent"},"by hand");
await refused("remove a hand entry","delete_email",{email_id:HAND},"by hand");
check("the hand entry is as it was",JSON.stringify(sql(P,`SELECT * FROM person_emails WHERE id=${e0+1}`))===h0);

/* ---- refusals ---- */
await refused("no such person","add_email",{person_id:PERSON+999999,email:"a@b.c"},"person_id");
await refused("not a person","add_email",{person_id:7e15+1,email:"a@b.c"},"person_id");
await refused("empty email","add_email",{person_id:ID,email:"  "},"email");
await refused("no such entry","update_email",{email_id:EMAIL+999999,source:"x"},"email_id");
await refused("nothing to change","update_email",{email_id:AG},"email or source");
await refused("empty email on edit","update_email",{email_id:AG,email:""},"email");
const logs=sql(D,`SELECT action,item_id,title FROM mcp_versions WHERE id>${log0} ORDER BY id`);
check("each write logged once: 3 adds, 1 update, 1 delete",logs.map(l=>l.action).join()==="add,add,add,update,delete",logs);

/* ---- the page shows it ---- */
const prof=RUN+"/chrome-prof-email-mcp";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1700,950"});
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`localStorage.setItem('shsf-pipe-view','table');localStorage.removeItem('shsf-pipe-filt');true`);
 await p.goto(`${B}/`);await wait(1600);
 if(!(await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')`)))await p.clickOn('[data-pipe]');
 await wait(1000);
 const cell=`(()=>{const td=document.querySelector('tr[data-row="${pid}"] td.pem');return td&&[...td.querySelectorAll('.pent[data-em]')].map(e=>e.childNodes[0].textContent.trim()+'|'+(e.querySelector('.ptag')?.textContent||''))})()`;
 const shown=await ev(p,cell);
 check("the MCP email shows in the Work email column with its source",shown&&shown.includes("mail.person@mailco.com|Apollo, checked"),shown);
 check("the deleted one is not shown, the hand one is",shown&&!shown.some(s=>s.startsWith("not an email"))&&shown.includes("hand@mailco.com|typed"),shown);
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});
check("emails from before are untouched",old()===old0);

/* ---- out again ---- */
sql(P,`DELETE FROM person_emails WHERE id>${e0}; DELETE FROM people WHERE id=${pid}`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
const n1=counts();
check("people, post and email counts match before and after",JSON.stringify(n1)===JSON.stringify(n0),{n0,n1});
console.log(`${ok} passed, ${bad} failed`);
