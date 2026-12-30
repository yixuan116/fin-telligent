/* MCP: the secret, its twenty-three tools, writes that race a device, the log's
   gate, and the daily backup. Local server and fixture state only; the
   secret is the local one run.sh writes to .dev.vars. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799",URL_=B+"/mcp/test-mcp-secret",KM="c1795812602618608";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,300))};
const post=(url,body)=>fetch(url,{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify(body)});
const rpc=async(method,params)=>(await post(URL_,{jsonrpc:"2.0",id:1,method,params})).json();
const tool=async(name,args={})=>{const r=await rpc("tools/call",{name,arguments:args});const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const join=async t=>(await fetch(`${B}/join?t=${t}`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const A=await join("ADMINTOKEN"),X=await join("ALEXTOKEN");
const get=async(ck,p)=>{const r=await fetch(B+p,{headers:{cookie:ck}});return [r.status,await r.json().catch(()=>null)]};
const state=async()=>(await get(A,"/api/state"))[1];
const put=(s,at,owner)=>fetch(B+"/api/state",{method:"PUT",headers:{cookie:A,"content-type":"application/json"},body:JSON.stringify({state:s,baseUpdatedAt:at,owner})});
const sql=q=>JSON.parse(execFileSync(W,["d1","execute","personal-agent-db","--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]}))[0].results;

const start=await state(),without=(s,...ks)=>{const o=structuredClone(s);ks.forEach(k=>delete o[k]);return JSON.stringify(o)};
for(const p of ["/mcp","/mcp/","/mcp/wrong","/mcp/test-mcp-secret/","/mcp/test-mcp-secret/x"]){const r=await post(B+p,{jsonrpc:"2.0",id:1,method:"tools/list"});check("404 "+p,r.status===404&&(await r.text())==="Not found",r.status)}
check("GET is 405, not a hanging stream",(await fetch(URL_)).status===405);
check("module not served",(await fetch(B+"/mcp/server/api.js")).status===404);
const ini=await rpc("initialize",{protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"t",version:"1"}});
check("initialize",ini.result?.serverInfo?.name==="ay-agent",ini);
check("initialized notification accepted",(await post(URL_,{jsonrpc:"2.0",method:"notifications/initialized"})).status===202);
const tl=await rpc("tools/list",{});
check("exactly the twenty-three tools",JSON.stringify(tl.result?.tools.map(t=>t.name))===JSON.stringify(["list_canvases","get_canvas","add_item","update_item","delete_item","restore_item","add_items","move_item","add_section","update_section","delete_section","restore_section","move_section","get_texts","add_texts","update_text","add_signal","delete_signal","add_email","update_email","delete_email","update_link","delete_link"]),tl);
check("list_canvases: id, name, type only",JSON.stringify((await tool("list_canvases")).v.canvases.map(c=>Object.keys(c).join()))===JSON.stringify(Array(6).fill("id,name,type")));
const cal=(await tool("get_canvas",{canvas_id:"cal"})).v;
check("get_canvas calendar, no settings or covers; plans, none in an old state",cal.items.length===4&&Object.keys(cal).join()==="id,name,type,items,plans"&&Array.isArray(cal.plans)&&cal.plans.length===0,cal);
const d=cal.items[1].date;
check("date range",(await tool("get_canvas",{canvas_id:"cal",from:d,to:d})).v.items.length===1);
check("get_canvas tasks",(await tool("get_canvas",{canvas_id:"launch"})).v.items.length===63);

/* refusals name the field and write nothing */
const at0=(await state()).updatedAt;
for(const [n,name,a,f] of [
 ["bad date","add_item",{canvas_id:"cal",title:"x",date:"2026-02-30"},"date"],["bad time","add_item",{canvas_id:"cal",title:"x",date:"2026-12-20",time:"25:00"},"time"],
 ["time and tmode","add_item",{canvas_id:"cal",title:"x",date:"2026-12-20",time:"10:00",tmode:"tbd"},"tmode"],["missing title","add_item",{canvas_id:"cal",date:"2026-12-20"},"title"],
 ["script link","add_item",{canvas_id:"cal",title:"x",date:"2026-12-20",link:"javascript:1"},"link"],["wrong canvas field","add_item",{canvas_id:"launch",text:"x",date:"2026-12-20"},"date"],
 ["unknown field","add_item",{canvas_id:"cal",title:"x",date:"2026-12-20",colour:"red"},"colour"],["own id refused","add_item",{canvas_id:"cal",title:"x",date:"2026-12-20",id:2},"id"],
 ["wrong type","add_item",{canvas_id:"launch",text:5},"text"],["unknown agent","add_item",{canvas_id:"launch",text:"x",agent:"nobody"},"agent: unknown; must be one of 📅 A&Y Calendar, 🏹 Sweet Spot, 🚂 Train of Thought"],
 ["Launch add without an agent","add_item",{canvas_id:"launch",text:"x"},"agent: required; must be one of 📅 A&Y Calendar, 🏹 Sweet Spot, 🚂 Train of Thought"],
 ["Launch add with an empty agent","add_item",{canvas_id:"launch",text:"x",agent:""},"agent: required"],
 ["clearing a Launch item's agent","update_item",{item_id:1796000000000040,agent:""},"agent: required; must be one of"],
 ["moving a Launch item to an unknown agent","update_item",{item_id:1796000000000040,agent:"nobody"},"agent: unknown; must be one of"],["no canvas","add_item",{canvas_id:"nope",text:"x"},"canvas_id"],
 ["shared id (event 1, block 1)","update_item",{item_id:1,title:"x"},"item_id"],["no such item","delete_item",{item_id:99999},"item_id"],["nothing to change","update_item",{item_id:2},"field"],["restore of a live item","restore_item",{item_id:2},"not deleted"]
]){const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)}
check("refusals wrote nothing",(await state()).updatedAt===at0&&sql("SELECT count(*) n FROM mcp_versions")[0].n===0);

/* add, update, delete, restore */
const ev=(await tool("add_item",{canvas_id:"cal",title:"MCP <b>event</b>",date:"2026-12-20",time:"09:30",notes:"n"})).v.item;
check("event has the page's own shape",JSON.stringify(ev)===JSON.stringify({id:ev.id,date:"2026-12-20",time:"09:30",tmode:null,title:"MCP <b>event</b>",big:false,notes:"n"}),ev);
const up=(await tool("update_item",{item_id:ev.id,tmode:"tbd",notes:""})).v.item;
check("update: time to tbd, notes gone",up.time===null&&up.tmode==="tbd"&&!("notes" in up)&&up.title===ev.title,up);
check("earlier version kept whole",sql(`SELECT record FROM mcp_versions WHERE action='update'`)[0].record===JSON.stringify(ev));
/* Launch: an add names its group and lands in it; a move to another group is fine. */
const inSS=(await tool("add_item",{canvas_id:"launch",text:"MCP into Sweet Spot",agent:"🏹 Sweet Spot"})).v.item;
check("add with a valid group lands in that group",inSS&&inSS.agent==="🏹 Sweet Spot"&&(await state()).state.tasks.launch.find(t=>t.id===inSS.id)?.agent==="🏹 Sweet Spot",inSS);
const toTT=(await tool("update_item",{item_id:inSS.id,agent:"🚂 Train of Thought"})).v.item;
check("update to another valid group moves it",toTT&&toTT.agent==="🚂 Train of Thought",toTT);
check("the field says agent is required for Launch",/Required for Launch/.test(JSON.stringify(tl.result.tools.find(t=>t.name==="add_item").inputSchema.properties.agent)));
await tool("delete_item",{item_id:inSS.id});
const tk=(await state()).state.tasks.launch[5];
const dn=(await tool("update_item",{item_id:tk.id,done:true})).v.item;check("tick carries a day",/^\d{4}-\d\d-\d\d$/.test(dn.doneAt),dn);
const un=(await tool("update_item",{item_id:tk.id,done:false})).v.item;check("untick drops it",!("doneAt" in un)&&un.done===false,un);
const before=JSON.stringify((await state()).state.tasks.launch);
check("delete",!(await tool("delete_item",{item_id:tk.id})).err&&!(await state()).state.tasks.launch.some(t=>t.id===tk.id));
check("deleted item not listed",!(await tool("get_canvas",{canvas_id:"launch"})).v.items.some(t=>t.id===tk.id));
check("restore: same item, same place",!(await tool("restore_item",{item_id:tk.id})).err&&JSON.stringify((await state()).state.tasks.launch)===before);
check("restore twice refused",(await tool("restore_item",{item_id:tk.id})).err);
const bl=(await tool("add_item",{canvas_id:KM,text:"MCP block",t:"todo"})).v.item;check("page block",bl.t==="todo"&&bl.done===false,bl);

/* ---- a page's sections ---- */
/* The app gives a page its first sections itself, so a tool is turned away
   from a page kept as one list; the suite seeds them the way the app does. */
check("no sections yet: add_section refused",(await tool("add_section",{canvas_id:KM,title:"Later"})).err);
check("no sections yet: move_item to a section refused",(await tool("move_item",{item_id:bl.id,to_section_id:"k1"})).err);
const s0=await state(),seeded=structuredClone(s0.state);
seeded.secs={[KM]:[{id:"k1",name:"Basics"},{id:"k2",name:"Papers"}]};
seeded.pages[KM]=seeded.pages[KM].map(b=>({...b,s:"k1"}));
check("sections seeded",(await put(seeded,s0.updatedAt,s0.userId)).status===200);
const secsOf=async()=>(await tool("get_canvas",{canvas_id:KM})).v.sections;
const ids=async()=>(await secsOf()).map(x=>x.id).join();
const page=async()=>(await state()).state.pages[KM];
const textsIn=async sid=>(await page()).filter(b=>b.s===sid).map(b=>b.text).join("|");
check("get_canvas names the sections",JSON.stringify(await secsOf())===JSON.stringify([{id:"k1",name:"Basics"},{id:"k2",name:"Papers"}]));

const ns=(await tool("add_section",{canvas_id:KM,title:"  Trips \n  north ",after_section_id:"k1"})).v;
const SID=ns.section&&ns.section.id;
check("add_section: a new id, a name on one line, after the one named",/^s\d+$/.test(SID)&&ns.section.name==="Trips north"&&await ids()==="k1,"+SID+",k2",ns);
check("add_section: last when none is named",(await tool("add_section",{canvas_id:KM,title:"Spare"})).v.section&&(await secsOf()).at(-1).name==="Spare");
const SPARE=(await secsOf()).at(-1).id;
for(const [n,a,f] of [["a name already there",{canvas_id:KM,title:"basics"},"name"],["an empty name",{canvas_id:KM,title:"   "},"title"],
 ["41 characters",{canvas_id:KM,title:"x".repeat(41)},"title"],["an unknown after_section_id",{canvas_id:KM,title:"Nope",after_section_id:"zz"},"after_section_id"],
 ["a page kept as one list",{canvas_id:"launch",title:"Nope"},"canvas_id"]])
 {const r=await tool("add_section",a);check("add_section refused: "+n,r.err&&String(r.v).includes(f),r)}
check("update_section renames",(await tool("update_section",{section_id:SID,title:"Trips"})).v.section.name==="Trips");
check("update_section: a name already there is refused",(await tool("update_section",{section_id:SID,title:"papers"})).err);
check("update_section: no such section",(await tool("update_section",{section_id:"zz",title:"x"})).err);

/* add_items: several at once, in order, where add_item puts one */
const many=(await tool("add_items",{section_id:SID,items:[{text:"Trip one"},{text:"Trip two",t:"todo"},{text:"Trip three"}]})).v;
check("add_items: three blocks, in the order given",many.items?.length===3&&many.items.map(b=>b.text).join("|")==="Trip one|Trip two|Trip three"&&many.items[1].t==="todo"&&many.items[1].done===false,many);
check("add_items: they sit in their section, in that order",await textsIn(SID)==="Trip one|Trip two|Trip three");
check("add_items: one log row each",sql("SELECT count(*) n FROM mcp_versions WHERE title LIKE 'Trip %'")[0].n===3);
for(const [n,a,f] of [["an item naming its own section",{section_id:SID,items:[{text:"x",s:"k1"}]},"section_id"],["one of them without text",{section_id:SID,items:[{text:"ok"},{t:"p"}]},"items.1"],
 ["nothing to add",{section_id:SID,items:[]},"items"],["an unknown section",{section_id:"zz",items:[{text:"x"}]},"section_id"],["more than 50",{section_id:SID,items:Array(51).fill({text:"x"})},"items"]])
 {const r=await tool("add_items",a);check("add_items refused: "+n,r.err&&String(r.v).includes(f),r)}
check("add_items: those refusals wrote nothing",await textsIn(SID)==="Trip one|Trip two|Trip three");

/* move_item: within a section, to another section, and on a task list */
const [t1,t2,t3]=(await page()).filter(b=>b.s===SID);
check("move_item: behind another block of the section",!(await tool("move_item",{item_id:t1.id,after_item_id:t3.id})).err&&await textsIn(SID)==="Trip two|Trip three|Trip one");
check("move_item: to another section, at its top",(await tool("move_item",{item_id:t1.id,to_section_id:"k2"})).v.item.s==="k2"&&(await textsIn("k2")).startsWith("Trip one"));
for(const [n,a,f] of [["behind an item of another section",{item_id:t2.id,to_section_id:SID,after_item_id:t1.id},"another section"],
 ["behind itself",{item_id:t2.id,after_item_id:t2.id},"itself"],["an unknown section",{item_id:t2.id,to_section_id:"zz"},"to_section_id"],
 ["an event",{item_id:2,after_item_id:3},"date order"],["an item that is not there",{item_id:t2.id,after_item_id:424242},"after_item_id"]])
 {const r=await tool("move_item",a);check("move_item refused: "+n,r.err&&String(r.v).includes(f),r)}
const tasks=async()=>(await state()).state.tasks.launch;
const pick=(await tasks())[20];
const moved=(await tool("move_item",{item_id:pick.id,to_section_id:"Ship"})).v.item;
const nowT=await tasks();
check("move_item: a task to another section, at its top",moved.group==="Ship"&&nowT.findIndex(t=>t.id===pick.id)===nowT.findIndex(t=>t.group==="Ship"),moved);
check("move_item: a section a task list does not have yet is made at its end",
 !(await tool("move_item",{item_id:pick.id,to_section_id:"Later"})).err&&(await tasks()).at(-1).id===pick.id);

/* delete_section and restore_section */
check("delete_section: one still holding something is refused",(await tool("delete_section",{section_id:SID})).err);
for(const b of (await page()).filter(b=>b.s===SID)) await tool("move_item",{item_id:b.id,to_section_id:"k2"});
check("delete_section",!(await tool("delete_section",{section_id:SID})).err&&await ids()==="k1,k2,"+SPARE);
check("restore_section: in its place again",!(await tool("restore_section",{section_id:SID})).err&&await ids()==="k1,"+SID+",k2,"+SPARE);
check("restore_section twice refused",(await tool("restore_section",{section_id:SID})).err);
check("restore_section: one that was never deleted",(await tool("restore_section",{section_id:"zz"})).err);
/* A line with nothing written on it goes with the section and comes back. */
const sb=await state(),withBlank=structuredClone(sb.state);
withBlank.pages[KM]=[...withBlank.pages[KM],{id:424243,t:"p",text:"",s:SID}];
await put(withBlank,sb.updatedAt,sb.userId);
check("delete_section takes a blank line with it",!(await tool("delete_section",{section_id:SID})).err&&!(await page()).some(b=>b.id===424243));
check("restore_section brings it back",!(await tool("restore_section",{section_id:SID})).err&&(await page()).some(b=>b.id===424243&&b.s===SID));

/* move_section */
check("move_section: to the front",!(await tool("move_section",{section_id:SID,after_section_id:null})).err&&await ids()===SID+",k1,k2,"+SPARE);
check("move_section: behind another",!(await tool("move_section",{section_id:SID,after_section_id:"k2"})).err&&await ids()==="k1,k2,"+SID+","+SPARE);
check("move_section: behind itself refused",(await tool("move_section",{section_id:SID,after_section_id:SID})).err);
check("move_section: an unknown section refused",(await tool("move_section",{section_id:SID,after_section_id:"zz"})).err);

/* the last one stays, as on the page */
for(const x of [SID,SPARE]) await tool("delete_section",{section_id:x});
check("delete_section: the empty ones went, the others stayed",await ids()==="k1,k2"&&!(await page()).some(b=>b.id===424243));
const sl=await state(),one=structuredClone(sl.state);
one.secs={[KM]:[{id:"k1",name:"Basics"}]};
await put(one,sl.updatedAt,sl.userId);
const last=await tool("delete_section",{section_id:"k1"});
check("delete_section: a page keeps its last section",await ids()==="k1"&&last.err&&String(last.v).includes("at least one"),last);

/* ---- the calendar's plans, with no day yet ---- */
const pa=(await tool("add_item",{canvas_id:"cal",title:"Someday hike",date:null,notes:"Mt Tam",link:"https://example.com/tam"})).v.item;
check("plans: add_item with date null makes a plan of id, title, link and notes",pa&&JSON.stringify(pa)===JSON.stringify({id:pa.id,title:"Someday hike",link:"https://example.com/tam",notes:"Mt Tam"}),pa);
const st1=(await state()).state;
check("plans: it is in plans, not in events",st1.plans.some(x=>x.id===pa.id)&&!st1.events.some(e=>e.id===pa.id)&&st1.events.every(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)));
const pb=(await tool("add_item",{canvas_id:"cal",title:"Second plan",date:null})).v.item;
check("plans: newest first",(await state()).state.plans.map(x=>x.id).join()===[pb.id,pa.id].join());
const far=(await tool("get_canvas",{canvas_id:"cal",from:"2031-01-01",to:"2031-01-02"})).v;
check("plans: a date range narrows the events, never the plans",far.items.length===0&&far.plans.map(x=>x.id).join()===[pb.id,pa.id].join(),far);
for(const [n,a,f] of [["a time",{canvas_id:"cal",title:"x",date:null,time:"10:00"},"time"],["a highlight",{canvas_id:"cal",title:"x",date:null,big:true},"big"],["no title",{canvas_id:"cal",date:null},"title"]])
 {const r=await tool("add_item",a);check("plans: refused, "+n,r.err&&String(r.v).includes(f),r)}
check("plans: update_item edits a plan and keeps it one",(await tool("update_item",{item_id:pb.id,title:"Second plan, renamed",notes:"later"})).v.item?.title==="Second plan, renamed"&&(await state()).state.plans[0].notes==="later");
const pe=(await tool("update_item",{item_id:pa.id,date:"2026-12-28"})).v.item;
check("plans: update_item with a date makes the plan an event, no time, same id, title, notes, link",pe&&pe.id===pa.id&&pe.date==="2026-12-28"&&pe.time===null&&pe.tmode==="none"&&pe.title==="Someday hike"&&pe.notes==="Mt Tam"&&pe.link==="https://example.com/tam",pe);
const st2=(await state()).state;
check("plans: and it left plans, standing once in events",!st2.plans.some(x=>x.id===pa.id)&&st2.events.filter(e=>e.id===pa.id).length===1);
const timed=(await tool("add_item",{canvas_id:"cal",title:"Timed one",date:"2026-12-29",time:"10:15",notes:"nn",link:"https://example.com/x",big:true})).v.item;
const tp=(await tool("update_item",{item_id:timed.id,date:null})).v.item;
check("plans: update_item with date null makes an event a plan, its time gone, same id, title, notes, link",tp&&JSON.stringify(tp)===JSON.stringify({id:timed.id,title:"Timed one",link:"https://example.com/x",notes:"nn"}),tp);
const st3=(await state()).state;
check("plans: off events, at the top of plans",!st3.events.some(e=>e.id===timed.id)&&st3.plans[0].id===timed.id);
const tb=(await tool("update_item",{item_id:timed.id,date:"2026-12-30"})).v.item;
check("plans: and back again, the same id, title, notes and link, no time",tb&&tb.id===timed.id&&tb.date==="2026-12-30"&&tb.time===null&&tb.tmode==="none"&&tb.title==="Timed one"&&tb.notes==="nn"&&tb.link==="https://example.com/x",tb);
await tool("update_item",{item_id:timed.id,date:null});
check("plans: a time sent with date null is refused",(await tool("update_item",{item_id:pb.id,date:null,time:"10:00"})).err);
check("plans: move_item turns a plan away",(await tool("move_item",{item_id:pb.id,after_item_id:timed.id})).err);
const order=(await state()).state.plans.map(x=>x.id).join();
check("plans: delete_item takes a plan away",!(await tool("delete_item",{item_id:pb.id})).err&&!(await state()).state.plans.some(x=>x.id===pb.id)&&!(await tool("get_canvas",{canvas_id:"cal"})).v.plans.some(x=>x.id===pb.id));
check("plans: restore_item puts it back in its place, as it was",!(await tool("restore_item",{item_id:pb.id})).err&&(await state()).state.plans.map(x=>x.id).join()===order&&(await state()).state.plans.find(x=>x.id===pb.id).title==="Second plan, renamed");
check("plans: restore twice refused",(await tool("restore_item",{item_id:pb.id})).err);
check("plans: the tool descriptions say so",["get_canvas","add_item","update_item","delete_item","restore_item"].every(n=>/plan/.test(tl.result.tools.find(t=>t.name===n).description)));

/* several writers at once */
const race=await Promise.all([1,2,3,4].map(i=>tool("add_item",{canvas_id:"launch",text:"race "+i,agent:"📅 A&Y Calendar"})));
const rs=(await state()).state.tasks.launch.filter(t=>/^race/.test(t.text)).length,rw=race.filter(r=>!r.err).length;
check("racing adds: every one reported saved is there",rs===rw&&rw>=1,{rs,rw});
check("log rows match saved writes",sql("SELECT count(*) n FROM mcp_versions WHERE title LIKE 'race%'")[0].n===rw);
/* a device built on an older copy is turned away, so it merges */
const old=await state();await tool("add_item",{canvas_id:"cal",title:"while away",date:"2026-12-21"});
check("stale device write gets 409",(await put(old.state,old.updatedAt,old.userId)).status===409);
const end=await state();
/* secs too: the sections above are the suite's own. */
check("nothing else in the state changed",without(start.state,"events","tasks","pages","secs","plans")===without(end.state,"events","tasks","pages","secs","plans"));

/* the log's gate */
const lg=await get(A,"/api/mcp-log");
check("log: newest first, four fields",lg[0]===200&&lg[1].log[0].title==="while away"&&Object.keys(lg[1].log[0]).join()==="at,action,canvas,title",lg);
check("log: Alex 404",(await get(X,"/api/mcp-log"))[0]===404);check("log: no session 401",(await get("","/api/mcp-log"))[0]===401);
for(let i=0;i<46;i++)await tool("update_item",{item_id:ev.id,title:"MCP <b>event</b>",big:i%2===0});
check("log: last 50",(await get(A,"/api/mcp-log"))[1].log.length===50&&sql("SELECT count(*) n FROM mcp_versions")[0].n>50);

/* the backup */
const r=await fetch(B+"/api/backup",{method:"POST",headers:{cookie:A}}),key=(await r.json()).key;
execFileSync(W,["r2","object","get","personal-agent-backups/"+key,"--local","--persist-to",RUN+"/wr","--file",RUN+"/bk.json"],{cwd:RUN+"/dev",stdio:"ignore"});
const bk=JSON.parse(readFileSync(RUN+"/bk.json","utf8"));
check("daily backup holds states and mcp_versions",bk.users.length===1&&bk.users[0].state.canvases.length===3&&bk.mcp_versions.length===sql("SELECT count(*) n FROM mcp_versions")[0].n);

/* on the page */
const b=await launch(RUN+"/chrome-prof-mcp",{size:"1300,950"});
try{
 for(const [who,tok] of [["admin","ADMINTOKEN"],["alex","ALEXTOKEN"]]){
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=${tok}`);await wait(2000);
  await p.eval(`document.querySelector('#gear').click()`);await wait(900);
  const v=await p.eval(`({hid:getComputedStyle(document.querySelector('#mlog')).display==='none',n:document.querySelectorAll('#mlist>div').length,btn:document.querySelectorAll('#mlog button,#mlog input,#mlog a').length,html:!!document.querySelector('#mlist b b'),wide:document.querySelector('#panel').scrollWidth<=document.querySelector('#panel').clientWidth})`);
  if(who==="admin"){check("page: 50 rows, no controls, text escaped, fits",!v.hid&&v.n===50&&v.btn===0&&!v.html&&v.wide,v);
   await p.eval(`document.querySelector('#mlog').scrollIntoView({block:'center'})`);await wait(400);await p.shot(process.env.PA_SHOT||RUN+"/mcp-log.png");
   const t=(await tool("add_item",{canvas_id:"cal",title:"live sync",date:"2026-12-22"})).v.item;let seen=false;
   for(let i=0;i<24&&!seen;i++){await wait(500);seen=await p.eval(`(JSON.parse(localStorage.getItem('shsf-base')||'{}').state?.events||[]).some(e=>e.id===${t.id})`)}
   check("an open page picks an MCP event up",seen)}
  else check("page: Alex sees no log",v.hid&&v.n===0,v);
 }
}finally{await b.close()}
console.log(`${ok} passed, ${bad} failed`);
