/* Sweet Spot: a person's own links (person_links), on the page and through
   MCP, beside their posts' links (posts.link), neither touching the other.
   Its own test people only, taken out again at the end; the test browser
   reaches nothing but the local server. PA_SHOTS keeps the screenshots. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,SH=process.env.PA_SHOTS||RUN,B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,500))};
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error("no answer: "+e)};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const d1=(...a)=>execFileSync(W,a,{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]});
/* A read opens the local database's file; a write goes through wrangler, which is slower. */
const DIR=RUN+"/wr/v3/d1/miniflare-D1DatabaseObject/";
const withFile=(f,fn)=>{const s=new DatabaseSync(DIR+f,{readOnly:true});try{return fn(s)}finally{s.close()}};
const fileOf=t=>readdirSync(DIR).filter(f=>f.endsWith(".sqlite")).find(f=>withFile(f,s=>s.prepare("SELECT 1 FROM sqlite_master WHERE name=?").get(t)));
const FILES={"a-y-pipeline":fileOf("person_links"),"personal-agent-db":fileOf("mcp_versions")};
const sql=(db,q)=>/^\s*SELECT/i.test(q)?withFile(FILES[db],s=>s.prepare(q).all().map(r=>({...r}))):JSON.parse(d1("d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q)).at(-1).results;
const P="a-y-pipeline",D="personal-agent-db",PERSON=6e15,POST=7e15,LINK=2e15;
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
const ck=(await fetch(`${B}/join?t=ADMINTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const alex=(await fetch(`${B}/join?t=ALEXTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const call=async(m,p,b,c=ck)=>{const r=await fetch(B+"/api/pipeline"+p,{method:m,headers:{cookie:c,"content-type":"application/json"},body:b&&JSON.stringify(b)});return {s:r.status,b:await r.json()}};
const load=async()=>(await call("GET","")).b;
const item=async id=>(await tool("get_canvas",{canvas_id:"sweet-spot",limit:500})).v.items.find(x=>x.id===PERSON+id);
const urls=async id=>(await item(id)).links.map(l=>l.url).join(" ");

/* ---- the migration, on a database as it was before it: the table schema.sql has, twice is harmless ---- */
{
 const dir=new URL("../../pipeline/server/",import.meta.url),now=readFileSync(new URL("schema.sql",dir),"utf8"),mig=readFileSync(new URL("migrations/0004-links.sql",dir),"utf8");
 const made=(...qs)=>{const m=new DatabaseSync(":memory:");qs.forEach(q=>m.exec(q));return JSON.stringify(m.prepare("SELECT name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all())};
 const before=now.replace(/CREATE TABLE IF NOT EXISTS person_links \([^;]*\);\nCREATE INDEX IF NOT EXISTS person_links_person[^;]*;/,"");
 check("migration 0004 only adds person_links, as schema.sql has it",!made(before).includes("person_links")&&made(before,mig,mig)===made(now));
}

const max=t=>sql(P,`SELECT coalesce(max(id),0) n FROM ${t}`)[0].n;
const p0=max("people"),q0=max("posts"),l0=max("person_links"),log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
const LI="https://www.linkedin.com/in/test-ada",ROLE="https://careers.linkco.example/roles/7";
const ada=p0+1,bo=p0+2;
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,role,created_at,updated_at) VALUES (${ada},'Ada Linktest','Linkco','Controller','hm','finance',1,1),(${bo},'Bo Linktest','Linkco','VP Finance','hm','finance',1,1);
 INSERT INTO posts (id,person_id,hiring_for,post_date,link,created_at,updated_at) VALUES (${q0+1},${bo},'FP&A Manager','2026-12-20','https://jobs.linkco.example/1',1,1),(${q0+2},${bo},'Treasury Analyst','2026-12-10','https://jobs.linkco.example/2',1,1),(${q0+3},${bo},'Tax Lead','2026-12-01',NULL,1,1)`);
const postRows=()=>JSON.stringify(sql(P,`SELECT id,person_id,link,deleted_at FROM posts ORDER BY id`)),posts0=postRows();
const nPosts=()=>sql(P,"SELECT count(*) n FROM posts")[0].n,np0=nPosts();

/* ---- MCP: a person with no post ---- */
let r=await tool("update_item",{item_id:PERSON+ada,link:LI});
check("update_item: a LinkedIn address on a person with no post",!r.err&&r.v.ok&&r.v.item.links?.length===1&&r.v.item.links[0].url===LI&&r.v.item.links[0].by_hand===false&&r.v.item.links[0].id===LINK+l0+1,r);
r=await tool("update_item",{item_id:PERSON+ada,link:ROLE,title:"Chief Accountant"});
check("update_item: a role address beside it, together with another field",!r.err&&r.v.item.title==="Chief Accountant"&&r.v.item.links.map(l=>l.url).join(" ")===LI+" "+ROLE,r);
check("get_canvas: both, and no post was created",(await urls(ada))===LI+" "+ROLE&&!(await item(ada)).posts&&nPosts()===np0);
r=await tool("update_item",{item_id:PERSON+ada,link:LI});
check("the same address again: ok, already there, kept once",!r.err&&r.v.ok&&/already there/.test(r.v.note)&&(await item(ada)).links.length===2,r);
check("each link on a person is logged like an email",sql(D,`SELECT action,title FROM mcp_versions WHERE id>${log0} AND item_id>${LINK} AND item_id<${LINK}+1e15`).map(x=>x.action).join()==="add,add");
const rowNow=()=>JSON.stringify([sql(P,`SELECT * FROM people WHERE id>${p0}`),sql(P,"SELECT * FROM person_links"),postRows()]);
let was=rowNow();
for(const [n,v] of [["javascript:","javascript:alert(1)"],["mailto:","mailto:a@b.example"],["plain text","ask Ada for it"],["one word","hello"]]){
 await refused(`update_item, ${n}, with another field`,"update_item",{item_id:PERSON+ada,title:"Changed",link:v},"http or https");
 await refused(`add_item, ${n}`,"add_item",{canvas_id:"sweet-spot",full_name:"Never Made",company:"Linkco",link:v},"http or https");
 const a=await call("POST","/links",{person_id:ada,url:v,by:"manual"});check(`refused: the page route, ${n}`,a.s===400&&/http or https/.test(a.b.error),a);
}
await refused("an empty link on a person names delete_link","update_item",{item_id:PERSON+ada,title:"Changed",link:""},"delete_link");
await refused("add_items: one bad link and nothing is added","add_items",{section_id:"company:linkco",items:[{full_name:"Fine One",link:LI},{full_name:"Bad One",link:"mailto:x@y.example"}]},"items.1.link");
check("the refusals wrote nothing",rowNow()===was);

/* ---- MCP: add_item, add_items ---- */
r=await tool("add_item",{canvas_id:"sweet-spot",full_name:"Cy Linktest",company:"Linkco",link:LI+"-cy"});
const cy=r.v.item?.id-PERSON;
check("add_item: link becomes the person's first link",!r.err&&(await urls(cy))===LI+"-cy"&&!(await item(cy)).posts,r);
r=await tool("add_items",{section_id:"company:linkco",items:[{full_name:"Di Linktest",link:LI+"-di"},{full_name:"Ed Linktest"},{full_name:"Fay Linktest",link:ROLE,status:"已发待回"}]});
const [di,ed,fay]=(r.v.items||[]).map(x=>x.id-PERSON);
check("add_items: each link on its own person",!r.err&&(await urls(di))===LI+"-di"&&(await urls(ed))===""&&(await urls(fay))===ROLE&&(await item(fay)).status==="已发待回",r);
r=await tool("add_item",{canvas_id:"sweet-spot",person_id:PERSON+cy,hiring_for:"Linked role",link:"https://jobs.linkco.example/cy"});
check("add_item: a post's link stays the post's",!r.err&&r.v.item.link==="https://jobs.linkco.example/cy"&&(await item(cy)).links.length===1&&(await item(cy)).posts[0].link==="https://jobs.linkco.example/cy",r);
const cyPost=r.v.item?.id;

/* ---- MCP: one link at a time ---- */
const [a1,a2]=(await item(ada)).links;
await refused("update_link to one already there","update_link",{link_id:a2.id,url:LI},"already has");
await refused("update_link, javascript:","update_link",{link_id:a2.id,url:"javascript:1"},"http or https");
r=await tool("update_link",{link_id:a2.id,url:ROLE+"?x=1"});
check("update_link: that one changes, the other stays",!r.err&&r.v.link.url===ROLE+"?x=1"&&(await urls(ada))===LI+" "+ROLE+"?x=1",r);
r=await tool("delete_link",{link_id:a2.id});
check("delete_link: that one goes, softly, the other stays",!r.err&&(await urls(ada))===LI&&sql(P,`SELECT deleted_by d FROM person_links WHERE id=${a2.id-LINK} AND deleted_at IS NOT NULL`)[0]?.d==="agent",r);
await refused("delete it twice","delete_link",{link_id:a2.id},"link_id");
r=await tool("update_item",{item_id:PERSON+ada,link:ROLE+"?x=1"});
check("one the connector removed can be added again",!r.err&&(await item(ada)).links.length===2,r);
check("update and delete logged with what was there",sql(D,`SELECT action,record FROM mcp_versions WHERE id>${log0} AND item_id=${a2.id} AND action<>'add' ORDER BY id`).map(x=>x.action+JSON.parse(x.record).url).join(" ")===`update${ROLE} delete${ROLE}?x=1`);

/* ---- by hand, then MCP ---- */
const h=(await call("POST","/links",{person_id:di,url:"https://hand.example/a",by:"manual"})).b.row;
const hid=LINK+h.id;
check("get_canvas: a link from the page is by_hand",(await item(di)).links.find(l=>l.id===hid)?.by_hand===true);
await refused("change a link added by hand","update_link",{link_id:hid,url:"https://x.example"},"by hand");
await refused("delete a link added by hand","delete_link",{link_id:hid},"by hand");
check("...and it is as it was",(await item(di)).links.find(l=>l.id===hid)?.url==="https://hand.example/a");
await call("DELETE","/links/"+h.id,{by:"manual"});
await refused("an address removed by hand, and the other field with it","update_item",{item_id:PERSON+di,title:"Changed",link:"https://hand.example/a"},"by hand");
await refused("...nor through update_link","update_link",{link_id:(await item(di)).links[0].id,url:"https://hand.example/a"},"by hand");
check("...nothing changed",(await item(di)).links.length===1&&!(await item(di)).title);
check("by hand it can be added again",(await call("POST","/links",{person_id:di,url:"https://hand.example/a",by:"manual"})).s===201);
check("Alex's link sees none of it",(await call("POST","/links",{person_id:di,url:LI},alex)).s===404);
check("no such person",(await call("POST","/links",{person_id:999999,url:LI,by:"manual"})).s===400);

/* ---- the same address on a person and on their post ---- */
const same="https://jobs.linkco.example/cy";
r=await tool("update_item",{item_id:PERSON+cy,link:same});
check("the post's address goes on the person too",!r.err&&!r.v.note&&(await urls(cy))===LI+"-cy "+same&&(await item(cy)).posts[0].link===same,r);
await tool("delete_item",{item_id:cyPost});
check("the post deleted: the person's links all stay",(await urls(cy))===LI+"-cy "+same&&!(await item(cy)).posts);
const cyGone=(await load()).links.filter(l=>l.person_id===cy).length;
await tool("restore_item",{item_id:cyPost});
check("the post restored: its link is back as it was",cyGone===2&&(await item(cy)).posts[0].link===same&&(await item(cy)).links.length===2);

/* ---- the page ---- */
const prof=RUN+"/chrome-prof-links";rmSync(prof,{recursive:true,force:true});
const OFF="--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1";
let b=await launch(prof,{size:"1440,1000",extra:[OFF]});
/* Whether act() opens a tab of its own on that address; the tab is closed
   again, as input to a page behind another one waits for ever. */
const dev=p=>fetch(`http://127.0.0.1:${readFileSync(prof+"/DevToolsActivePort","utf8").split("\n")[0]}/json/${p}`);
const opens=async(pg,u,act)=>{act().catch(()=>{});for(let i=0;i<30;i++){await wait(100);const t=(await (await dev("list")).json()).find(t=>t.type==="page"&&t.url===u);if(t){await dev("close/"+t.id);await dev("activate/"+pg.targetId);await wait(300);return true}}return false};
try{
 let p;
 const start=async view=>{
 p=await b.page("about:blank");
 for(const k of ["clickOn","tapOn"]){const f=p[k].bind(p);p[k]=async q=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(120);await f(q)}}
 await p.emulate(view);
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1000);
 await ev(p,`localStorage.setItem('shsf-pipe-view','table');localStorage.setItem('shsf-pipe','1');['colw','filt','cos'].forEach(k=>localStorage.removeItem('shsf-pipe-'+k));true`)};
 await start({width:1440,height:1000,dpr:1,mobile:false});
 const open=async()=>{await p.goto(`${B}/`);await p.eval(`new Promise(r=>{const t=setInterval(()=>{if(document.querySelector('.pt tr[data-row="${ada}"]')){clearInterval(t);r(true)}},50);setTimeout(()=>{clearInterval(t);r(false)},8000)})`);
  await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));window.__conf=[];window.confirm=t=>{__conf.push(t);return true};(()=>{const i=document.querySelector('.psq');i.value='linktest';i.dispatchEvent(new Event('input',{bubbles:true}))})();true`);await wait(200)};
 await open();
 const row=id=>`tr[data-row="${id}"]`,cell=id=>`${row(id)} td.plk`;
 const seen=id=>ev(p,`[...document.querySelectorAll('${cell(id)} .plink a')].map(a=>a.textContent+' '+a.getAttribute('href')+(a.title===a.getAttribute('href')&&a.target==='_blank'&&a.rel==='noopener'?'':' BAD'))`);
 const shut=async()=>{await p.clickOn("h1");await wait(350)};
 const isOpen=id=>ev(p,`document.querySelector('${row(id)}').classList.contains('open')`);
 const typeIn=async v=>{await ev(p,`document.activeElement.value=${JSON.stringify(v)};true`);await p.key("Enter");await wait(500)};
 const mine=async id=>(await load()).links.filter(l=>l.person_id===id).map(l=>l.url).join(" ");

 let s=await seen(ada);
 check("Link cell: LinkedIn, then the host without www, each its full address in the title",s.join("|")===`LinkedIn ${LI}|careers.linkco.example ${ROLE}?x=1`,s);
 const hs=await ev(p,`[...new Set([...document.querySelectorAll('.pt tr[data-row]')].map(r=>Math.round(r.getBoundingClientRect().height)))]`);
 check("closed rows: one height, the first link and +N, no Edit or ×",hs.length===1&&await ev(p,`(()=>{const c=document.querySelector('${cell(ada)}');return c.querySelector('.pn').textContent==='+1'&&c.querySelector('.pmore').getBoundingClientRect().height===0&&[...c.querySelectorAll('.plka')].every(e=>e.getBoundingClientRect().height===0)})()`),hs);
 check("a closed row's link opens in a new tab, the row stays closed",await opens(p,LI,()=>p.clickOn(`${cell(ada)} a`))&&!(await isOpen(ada)));

 s=await seen(bo);
 check("a person whose only links are their posts': shown, newest post first",s.join("|")==="Job post https://jobs.linkco.example/1|Job post https://jobs.linkco.example/2",s);
 /* by the page: own links on Bo, their posts' links untouched */
 await p.clickOn(cell(bo)+" .pn");await wait(350);
 check("open row: what each post is for after its link, + Add link, and + Job post link for the post with none",await ev(p,`(()=>{const c=document.querySelector('${cell(bo)}');return [...c.querySelectorAll('.plink')].map(e=>(e.querySelector('.pev')||e).textContent.trim()).join('|')})()`)==="Job post FP&A Manager|Job post Treasury Analyst|+ Add link|+ Job post link Tax Lead");
 await p.clickOn(`${cell(bo)} [data-pp=addlk]`);await wait(100);await typeIn("www.linkedin.com/in/test-bo");
 check("+ Add link: https:// put in front, on the person, by hand, no post made",(await mine(bo))==="https://www.linkedin.com/in/test-bo"&&(await load()).links.find(l=>l.person_id===bo).created_by==="manual"&&nPosts()===np0+1);
 await p.clickOn(`${cell(bo)} [data-pp=addlk]`);await wait(100);await typeIn("https://jobs.linkco.example/1");
 s=await seen(bo);
 check("the same address on the person and on their post: both show, own links first",s.map(x=>x.replace("https://","")).join("|")==="LinkedIn www.linkedin.com/in/test-bo|jobs.linkco.example jobs.linkco.example/1|Job post jobs.linkco.example/1|Job post jobs.linkco.example/2",s);
 await p.clickOn(`${cell(bo)} [data-pp=addlk]`);await wait(100);await typeIn("https://jobs.linkco.example/1");
 check("the same address twice is kept once",(await load()).links.filter(l=>l.person_id===bo).length===2);
 for(const v of ["javascript:alert(1)","mailto:a@b.example","just some words","hello","a@b.example"]){
  await p.clickOn(`${cell(bo)} [data-pp=addlk]`);await wait(100);await typeIn(v);
  const st=await ev(p,`({v:document.activeElement.value,why:document.activeElement.validationMessage,note:document.querySelector('.pnote').textContent})`);
  check(`refused on the page, with the reason: ${v}`,st.v===v&&/http or https/.test(st.why)&&/http or https/.test(st.note)&&(await load()).links.filter(l=>l.person_id===bo).length===2,st);
  await p.key("Escape");await wait(150);
 }
 check("open row: Edit and × stand on every link, wherever the pointer is",await ev(p,`[...document.querySelectorAll('${cell(bo)} .plka button')].filter(e=>getComputedStyle(e).visibility==='visible'&&e.getBoundingClientRect().height>0).length===8`));
 check("Hiring for and Date still level",await ev(p,`(()=>{const c=[...document.querySelectorAll('${row(bo)} td[data-stack=post]')];return c.length===2&&[0,1,2].every(i=>new Set(c.map(x=>Math.round(x.querySelector('[data-i="'+i+'"]').getBoundingClientRect().top))).size===1)})()`));
 const shots=async tag=>{
  await shut();await ev(p,`document.querySelector('${cell(bo)}').scrollIntoView({block:'center',inline:'center'});true`);await wait(200);await p.shot(`${SH}/links-${tag}-closed.png`);
  await p.clickOn(cell(bo)+" .pn");await wait(400);await p.shot(`${SH}/links-${tag}-open.png`);
  return ev(p,`(()=>{const c=document.querySelector('${cell(bo)}').getBoundingClientRect();return [...document.querySelectorAll('${cell(bo)} .plink>*')].filter(e=>e.getBoundingClientRect().width).every(e=>{const r=e.getBoundingClientRect();return r.left>=c.left-1&&r.right<=c.right+1})})()`)};
 check("1440px: nothing in the Link cell is cut off",await shots("1440"));

 const own=(await load()).links.filter(l=>l.person_id===bo);
 await p.clickOn(`${cell(bo)} [data-pp=edlk][data-k=own][data-id="${own[0].id}"]`);await wait(100);await typeIn("https://www.linkedin.com/in/test-bo-2");
 check("Edit changes one link, the other stays",(await mine(bo))==="https://www.linkedin.com/in/test-bo-2 https://jobs.linkco.example/1",await mine(bo));
 await p.clickOn(`${cell(bo)} [data-pp=dellk][data-k=own][data-id="${own[1].id}"]`);await wait(500);
 check("× removes one link, one confirm, the other stays",(await mine(bo))==="https://www.linkedin.com/in/test-bo-2"&&(await ev(p,`__conf.length`))===1);
 const keep=JSON.parse(posts0).filter(q=>q.person_id===bo),boPosts=()=>JSON.parse(postRows()).filter(q=>q.person_id===bo);
 check("adding, editing and deleting own links left posts.link alone",JSON.stringify(boPosts())===JSON.stringify(keep));

 /* a post's link, and the post */
 await p.clickOn(`${cell(bo)} [data-lk="post:${q0+3}"] button`);await wait(100);await typeIn("https://jobs.linkco.example/3");
 check("+ Job post link gives that post its link",boPosts()[2].link==="https://jobs.linkco.example/3");
 await p.clickOn(`${cell(bo)} [data-pp=edlk][data-k=post][data-id="${q0+3}"]`);await wait(100);await typeIn("https://jobs.linkco.example/3b");
 check("Edit on a post's link changes posts.link only",boPosts()[2].link==="https://jobs.linkco.example/3b"&&(await mine(bo))==="https://www.linkedin.com/in/test-bo-2");
 await ev(p,`__conf.length=0;true`);
 await p.clickOn(`${cell(bo)} [data-pp=dellk][data-k=post][data-id="${q0+3}"]`);await wait(500);
 check("× on a post's link: one confirm, the link goes, the post stays",(await ev(p,`__conf.length`))===1&&!boPosts()[2].link&&boPosts()[2].deleted_at===null&&!(await ev(p,`!!document.querySelector('td.plk [data-pp=delq]')`)));
 await ev(p,`__conf.length=0;true`);
 await p.clickOn(`${row(bo)} [data-pe="posts:${q0+2}:hiring_for"] [data-pp=delq]`);await wait(500);
 check("Delete post, on its Hiring for line: one confirm, that post only",(await ev(p,`__conf.join()`))==="Delete the post for Treasury Analyst?"&&boPosts().map(q=>q.deleted_at?1:0).join()==="0,1,0"&&(await mine(bo))==="https://www.linkedin.com/in/test-bo-2");
 sql(P,`UPDATE posts SET deleted_at=NULL WHERE id=${q0+2}`);

 /* a person with nothing: straight to the box; through the page, no post */
 await open();
 await p.clickOn(cell(ed));await wait(350);await typeIn("example.com/ed");
 check("no links: a click on the cell opens the box, and no post is made",(await mine(ed))==="https://example.com/ed"&&nPosts()===np0+1&&!(await load()).posts.some(q=>q.person_id===ed));
 check("MCP sees it, by hand",(await item(ed)).links[0]?.by_hand===true);
 await call("POST","/links",{person_id:bo,url:"https://careers.linkco.example/bo",by:"manual"});

 /* a phone, by touch: a browser with a finger and no mouse to hover with */
 check("no page errors",(await ev(p,`__errs`)).length===0,await ev(p,`__errs`));
 await b.close();
 b=await launch(prof,{extra:[OFF,"--blink-settings=primaryHoverType=1,availableHoverTypes=1,primaryPointerType=2,availablePointerTypes=2"]});
 await start({width:390,height:844});await open();
 check("phone: a touch screen, no page-wide overflow",await ev(p,`matchMedia('(hover:none)').matches&&document.documentElement.scrollWidth<=390`),await ev(p,`[matchMedia('(hover:none)').matches,matchMedia('(hover:hover)').matches,document.documentElement.scrollWidth]`));
 check("390px: two own links and two post links, nothing cut off",await shots("390")&&(await seen(bo)).length===4);
 await shut();
 check("phone: a tap on a closed row's link opens it",await opens(p,ROLE,()=>p.tapOn(`${cell(fay)} a`)));
 await p.tapOn(cell(bo)+" .pn");await wait(400);
 check("phone: a tap on +N opens the row, + Add link stands in it",await isOpen(bo)&&await ev(p,`getComputedStyle(document.querySelector('${cell(bo)} [data-pp=addlk]')).visibility==='visible'`));
 const c2=(await load()).links.find(l=>l.url==="https://careers.linkco.example/bo").id;
 await p.tapOn(`${cell(bo)} [data-pp=edlk][data-k=own][data-id="${c2}"]`);await wait(150);await typeIn("https://careers.linkco.example/bo2");
 check("phone: Edit by touch",(await mine(bo)).endsWith("/bo2"));
 await p.tapOn(`${cell(bo)} [data-pp=dellk][data-k=own][data-id="${c2}"]`);await wait(500);
 check("phone: × by touch",(await mine(bo))==="https://www.linkedin.com/in/test-bo-2");
 await p.tapOn(`${cell(bo)} [data-pp=addlk]`);await wait(150);await typeIn("example.org/bo");
 check("phone: + Add link by touch",(await mine(bo)).endsWith("https://example.org/bo"));
 check("phone: no page errors",(await ev(p,`__errs`)).length===0,await ev(p,`__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true})}

/* ---- the daily backup ---- */
const bk=(await call("POST","/backup")).b;
d1("r2","object","get","personal-agent-backups/"+bk.key,"--local","--persist-to",RUN+"/wr","--file",RUN+"/links-backup.json");
const bj=JSON.parse(readFileSync(RUN+"/links-backup.json","utf8"));
check("the backup file holds person_links, deleted ones too",JSON.stringify(bj.person_links)===JSON.stringify(sql(P,"SELECT * FROM person_links ORDER BY id"))&&bj.person_links.some(l=>l.deleted_at)&&bk.links===bj.person_links.length);

/* ---- out again ---- */
const oldPosts=JSON.parse(posts0).filter(q=>q.id<=q0);
check("every other post's link is as it was",JSON.stringify(JSON.parse(postRows()).filter(q=>q.id<=q0))===JSON.stringify(oldPosts));
sql(P,`DELETE FROM person_links WHERE id>${l0}; DELETE FROM posts WHERE id>${q0}; DELETE FROM people WHERE id>${p0}`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
check("the test people are gone again",max("people")===p0&&max("posts")===q0&&max("person_links")===l0);
console.log(`${ok} passed, ${bad} failed`);
