/* MCP on the pages outside the saved state: Targets, Sweet Spot and Train of
   Thought are listed and read whole, the item and section tools edit them by
   the pages' own rules, and the state and other rows stay as they were.
   Local server only; every row made here is removed at the end. */
import { execFileSync } from "node:child_process";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799";
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,400))};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const T="a-y-targets",P="a-y-pipeline",H="a-y-thought",D="personal-agent-db";
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
const read=async(id,a={})=>(await tool("get_canvas",{canvas_id:id,...a})).v;

/* ---- rows as the app leaves them ---- */
const user=sql(D,"SELECT user_id FROM states")[0].user_id,stateAt=()=>JSON.stringify(sql(D,"SELECT state, updated_at FROM states"));
const state0=stateAt(),log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
const p0=sql(P,"SELECT coalesce(max(id),0) n FROM people")[0].n,q0=sql(P,"SELECT coalesce(max(id),0) n FROM posts")[0].n;
const t0=sql(H,"SELECT coalesce(max(id),0) n FROM topics")[0].n,s0=sql(H,"SELECT coalesce(max(id),0) n FROM pages")[0].n;
sql(T,"DELETE FROM roles");
const DAY=86400000,at=Date.UTC(2026,11,10,20);   /* noon in California */
sql(T,`INSERT INTO roles (company,title,verdict,received_at,email_link,field_sources,created_at,updated_at)
 WITH RECURSIVE c(i) AS (SELECT 0 UNION ALL SELECT i+1 FROM c WHERE i<299)
 SELECT 'Corp '||i,'Role '||i,CASE i%3 WHEN 0 THEN 'go' WHEN 1 THEN 'hold' ELSE 'pass' END,${at}-(i%5)*${DAY},'https://mail.example.com/${"x".repeat(250)}'||i,CASE i WHEN 0 THEN '{"verdict":"manual"}' ELSE '{"verdict":"agent"}' END,1,1 FROM c`);
sql(T,"INSERT INTO roles (company,title,created_at,updated_at,deleted_at) VALUES ('Gone Inc','Old role',1,1,5)");
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,field_sources,created_at,updated_at) VALUES (${p0+1},'Mcp Boss','Mcp Co','VP','hm','{}',1,1),(${p0+2},'Mcp Report','Mcp Co','Manager','poster','{"title":"manual"}',1,1)`);
sql(P,`INSERT INTO posts (id,person_id,hiring_for,created_at,updated_at) VALUES (${q0+1},${p0+2},'Analyst',1,1)`);
sql(H,`INSERT INTO topics (id,user_id,title,created_at,updated_at) VALUES (${t0+1},'${user}','Mcp topic',1,1),(${t0+2},'someone-else','Not mine',1,1)`);
sql(H,`INSERT INTO pages (id,user_id,topic_id,title,r2_key,created_at,updated_at) VALUES (${s0+1},'${user}',${t0+1},'Sketch','thought/x.json',1,7),(${s0+2},'someone-else',${t0+2},'Not mine','thought/y.json',1,1)`);
sql(H,`INSERT INTO page_summaries (page_id,title,points,tags,scene_version,created_at) VALUES (${s0+1},'Sum','["one"]','["tag"]',7,1)`);
const ROLE=5e15,PERSON=6e15,POST=7e15,SHEET=8e15;
const roleId=n=>ROLE+sql(T,`SELECT id FROM roles WHERE company='Corp ${n}'`)[0].id;
const boss=PERSON+p0+1,rep=PERSON+p0+2,post=POST+q0+1,sheet=SHEET+s0+1,topic="topic:"+(t0+1);

/* ---- reading ---- */
const l=(await tool("list_canvases")).v.canvases;
check("list: the state's three, then the three pages, as the tab bar",l.map(c=>c.id).join()==="cal,launch,c1795812602618608,targets,sweet-spot,thought",l);
const all=[];let off=0,parts=0;
do{const r=await read("targets",{offset:off});all.push(...r.items);off=r.next_offset;parts++}while(off&&parts<20);
check("targets: in parts, every live role once",parts>1&&all.length===300&&new Set(all.map(r=>r.id)).size===300,{parts,n:all.length});
const first=await read("targets",{limit:2});
check("targets: limit, total and next_offset",first.items.length===2&&first.total===300&&first.next_offset===2,first);
check("targets: newest first, empty fields left out, received_at a time",first.items[0].received_at==="2026-12-10T20:00:00.000Z"&&!("jd" in first.items[0])&&!("deleted_at" in first.items[0]),first.items[0]);
check("targets: a day range",(await read("targets",{from:"2026-12-09",to:"2026-12-09"})).total===60);
check("targets: the verdicts are its sections",first.sections.map(s=>s.id).join()==="verdict:go,verdict:hold,verdict:pass,verdict:none",first.sections);
const ss=await read("sweet-spot",{limit:500}),rp=ss.items.find(x=>x.id===rep);
check("sweet-spot: every live person, posts under theirs",ss.total===sql(P,"SELECT count(*) n FROM people WHERE deleted_at IS NULL")[0].n&&rp.posts[0].id===post&&rp.posts[0].hiring_for==="Analyst"&&rp.by_hand.join()==="title",rp);
const th=await read("thought"),sh=th.items.find(x=>x.id===sheet);
check("thought: pages with topic and summary, this account's only",sh.s===topic&&sh.summary.points[0]==="one"&&!JSON.stringify(th).includes("Not mine"),th);
await refused("a range on Sweet Spot","get_canvas",{canvas_id:"sweet-spot",from:"2026-12-01"},"from");
await refused("offset on a canvas of the state","get_canvas",{canvas_id:"cal",offset:1},"offset");
check("reading changed nothing",stateAt()===state0&&sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n===log0);

/* ---- refusals write nothing ---- */
const rows=()=>JSON.stringify([sql(T,"SELECT * FROM roles"),sql(P,"SELECT * FROM people"),sql(P,"SELECT * FROM posts"),sql(H,"SELECT * FROM topics"),sql(H,"SELECT * FROM pages")]);
const R1=roleId(1),rows0=rows();
for(const [n,name,a,f] of [
 ["a verdict set by hand","update_item",{item_id:roleId(0),verdict:"pass"},"by hand"],["a bad verdict","update_item",{item_id:R1,verdict:"maybe"},"verdict"],
 ["emptying a role's field","update_item",{item_id:R1,email_link:""},"email_link"],["a field of another page","update_item",{item_id:R1,text:"x"},"text"],
 ["another role's name","update_item",{item_id:R1,company:"corp 2",title:"role 2"},"another role"],["a role already there","add_item",{canvas_id:"targets",company:"corp 5",title:"ROLE 5"},"already there"],
 ["a role deleted in the app, again","add_item",{canvas_id:"targets",company:"Gone Inc",title:"Old role"},"deleted before"],["a role without a title","add_item",{canvas_id:"targets",company:"x"},"title"],
 ["restoring what the app deleted","restore_item",{item_id:ROLE+sql(T,"SELECT id FROM roles WHERE company='Gone Inc'")[0].id},"deleted here"],
 ["a person's hand-typed title","update_item",{item_id:rep,title:"x"},"by hand"],["a loop of managers","update_item",{item_id:boss,reports_to:boss},"loop"],
 ["a manager who is a role","update_item",{item_id:rep,reports_to:R1},"reports_to"],["a script link","update_item",{item_id:post,link:"javascript:1"},"link"],
 ["no such person","delete_item",{item_id:PERSON+999999},"item_id"],["another account's page","update_item",{item_id:SHEET+s0+2,title:"x"},"item_id"],
 ["a place among roles","move_item",{item_id:R1,after_item_id:roleId(2)},"after_item_id"],["a move to no verdict","move_item",{item_id:R1,to_section_id:"verdict:none"},"to_section_id"],
 ["a new verdict","add_section",{canvas_id:"targets",title:"Later"},"fixed sections"],["renaming a role type","update_section",{section_id:"role:hm",title:"x"},"sections are its companies"],
 ["deleting a topic that holds pages","delete_section",{section_id:topic},"section_id"],["moving a topic","move_section",{section_id:topic,after_section_id:null},"order"],
 ["one bad item of several","add_items",{section_id:"verdict:go",items:[{company:"Fine",title:"Fine"},{company:"Half"}]},"items.1.title"]
])await refused(n,name,a,f);
check("refusals wrote nothing, and logged nothing",rows()===rows0&&sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n===log0);

/* ---- Targets ---- */
const before=JSON.stringify(sql(T,`SELECT * FROM roles WHERE id=${R1-ROLE}`)[0]);
const up=(await tool("update_item",{item_id:R1,applied_at:"2026-12-12",hm_person_id:boss})).v;
check("role: update, the hiring manager by MCP id",up.item?.applied_at==="2026-12-12"&&up.item.hm_person_id===boss&&sql(T,`SELECT hm_person_id h FROM roles WHERE id=${R1-ROLE}`)[0].h===p0+1,up);
check("role: the earlier version is kept whole",sql(D,`SELECT record FROM mcp_versions WHERE item_id=${R1} AND action='update'`)[0].record===before);
check("role: move_item sets the verdict, as the agent",(await tool("move_item",{item_id:R1,to_section_id:"verdict:pass"})).v.item.verdict==="pass"&&JSON.parse(sql(T,`SELECT field_sources f FROM roles WHERE id=${R1-ROLE}`)[0].f).verdict==="agent");
const nr=(await tool("add_item",{canvas_id:"targets",company:"New Co",title:"New role",verdict:"go",received_at:"2026-12-11T00:00:00Z"})).v.item;
check("role: add",nr?.verdict==="go"&&nr.id>ROLE,nr);
const two=(await tool("add_items",{section_id:"verdict:hold",items:[{company:"A1",title:"One"},{company:"A1",title:"Two"}]})).v;
check("role: add_items under a verdict",two.items?.map(x=>x.title+x.verdict).join()==="Onehold,Twohold",two);
const full=sql(T,`SELECT * FROM roles WHERE id=${nr.id-ROLE}`)[0];
check("role: delete is soft",!(await tool("delete_item",{item_id:nr.id})).err&&sql(T,`SELECT deleted_at d FROM roles WHERE id=${nr.id-ROLE}`)[0].d>0&&(await read("targets",{limit:1})).total===302);
const back=await tool("restore_item",{item_id:nr.id}),now=sql(T,`SELECT * FROM roles WHERE id=${nr.id-ROLE}`)[0];
check("role: restore, the same but for its time",!back.err&&JSON.stringify({...now,updated_at:0})===JSON.stringify({...full,updated_at:0}),now);
await refused("restore twice","restore_item",{item_id:nr.id},"not deleted");
await tool("delete_item",{item_id:nr.id});sql(T,`UPDATE roles SET deleted_at=deleted_at+1 WHERE id=${nr.id-ROLE}`);
await refused("restore after the app deleted it again","restore_item",{item_id:nr.id},"deleted here");

/* ---- Sweet Spot ---- */
check("person: update and manager",(await tool("update_item",{item_id:rep,reports_to:boss,found_via:"MCP"})).v.item?.reports_to===boss);
await refused("a loop through the manager","update_item",{item_id:boss,reports_to:rep},"loop");
check("person: move_item to the old role:hm sets finance",(await tool("move_item",{item_id:rep,to_section_id:"role:hm"})).v.item?.role_type==="finance");
const np=(await tool("add_item",{canvas_id:"sweet-spot",full_name:"Mcp New",company:"Mcp Co",role_type:"recruiter"})).v.item;
check("person: add",np?.role_type==="recruiter",np);
const nq=(await tool("add_item",{canvas_id:"sweet-spot",person_id:rep,hiring_for:"Controller",link:"https://example.com/p"})).v.item;
check("post: add under a person",nq?.id>POST&&nq.person_id===rep,nq);
check("post: update",(await tool("update_item",{item_id:nq.id,post_date:"2026-12-01"})).v.item?.post_date==="2026-12-01");
check("post: delete one",!(await tool("delete_item",{item_id:post})).err);
check("person: delete takes the live posts along",!(await tool("delete_item",{item_id:rep})).err&&sql(P,`SELECT count(*) n FROM posts WHERE person_id=${p0+2} AND deleted_at IS NULL`)[0].n===0);
await refused("a post whose person is deleted","restore_item",{item_id:post},"person");
check("person: restore brings back only the posts that went with them",!(await tool("restore_item",{item_id:rep})).err&&sql(P,`SELECT group_concat(id) i FROM posts WHERE person_id=${p0+2} AND deleted_at IS NULL`)[0].i===String(nq.id-POST));
check("post: restore",!(await tool("restore_item",{item_id:post})).err&&(await read("sweet-spot",{limit:500})).items.find(x=>x.id===rep).posts.length===2);

/* ---- Train of Thought ---- */
const nt=(await tool("add_section",{canvas_id:"thought",title:" Mcp \n second "})).v.section;
check("topic: add",nt?.name==="Mcp second"&&/^topic:\d+$/.test(nt.id),nt);
await refused("a topic's name twice","add_section",{canvas_id:"thought",title:"mcp SECOND"},"title");
check("topic: rename",(await tool("update_section",{section_id:nt.id,title:"Mcp 2"})).v.section?.name==="Mcp 2");
const ns=(await tool("add_item",{canvas_id:"thought",title:"Blank sheet",s:nt.id})).v.item;
check("sheet: add, with the module's own place for its drawing",ns?.s===nt.id&&sql(H,`SELECT r2_key k FROM pages WHERE id=${ns.id-SHEET}`)[0].k===`thought/${user}/${ns.id-SHEET}.json`,ns);
check("sheet: rename and move leave the drawing's version",(await tool("update_item",{item_id:sheet,title:"Renamed"})).v.item?.title==="Renamed"&&(await tool("move_item",{item_id:sheet,to_section_id:nt.id})).v.item?.s===nt.id&&sql(H,`SELECT updated_at u, r2_key k FROM pages WHERE id=${s0+1}`)[0].u===7);
check("topic: an empty one goes and comes back",!(await tool("delete_section",{section_id:topic})).err&&!(await read("thought")).sections.some(x=>x.id===topic)&&!(await tool("restore_section",{section_id:topic})).err&&(await read("thought")).sections.some(x=>x.id===topic));
check("sheet: delete and restore",!(await tool("delete_item",{item_id:ns.id})).err&&!(await read("thought")).items.some(x=>x.id===ns.id)&&!(await tool("restore_item",{item_id:ns.id})).err&&(await read("thought")).items.some(x=>x.id===ns.id));

/* ---- at once, and what was left alone ---- */
const race=await Promise.all(["LinkedIn","Indeed","Lever"].map(platform=>tool("update_item",{item_id:R1,platform})));
check("racing updates: one log row for each that was saved",sql(D,`SELECT count(*) n FROM mcp_versions WHERE item_id=${R1} AND title='Role 1 · Corp 1' AND action='update'`)[0].n===2+race.filter(r=>!r.err).length,race);
check("the saved state was never written",stateAt()===state0);

/* ---- out again ---- */
sql(T,"DELETE FROM roles; DELETE FROM sqlite_sequence");
sql(P,`DELETE FROM posts WHERE id>${q0}; UPDATE people SET reports_to=NULL WHERE id>${p0}; DELETE FROM people WHERE id>${p0}`);
sql(H,`DELETE FROM page_summaries WHERE page_id>${s0}; DELETE FROM pages WHERE id>${s0}; DELETE FROM topics WHERE id>${t0}`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
console.log(`${ok} passed, ${bad} failed`);
