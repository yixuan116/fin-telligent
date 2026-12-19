/* MCP: the secret, the six tools, writes that race a device, the log's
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
check("exactly six tools",JSON.stringify(tl.result?.tools.map(t=>t.name))===JSON.stringify(["list_canvases","get_canvas","add_item","update_item","delete_item","restore_item"]),tl);
check("list_canvases: id, name, type only",JSON.stringify((await tool("list_canvases")).v.canvases.map(c=>Object.keys(c).join()))===JSON.stringify(Array(3).fill("id,name,type")));
const cal=(await tool("get_canvas",{canvas_id:"cal"})).v;
check("get_canvas calendar, no settings or covers",cal.items.length===4&&Object.keys(cal).join()==="id,name,type,items",cal);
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
 ["wrong type","add_item",{canvas_id:"launch",text:5},"text"],["unknown agent","add_item",{canvas_id:"launch",text:"x",agent:"nobody"},"agent"],["no canvas","add_item",{canvas_id:"nope",text:"x"},"canvas_id"],
 ["shared id (event 1, block 1)","update_item",{item_id:1,title:"x"},"item_id"],["no such item","delete_item",{item_id:99999},"item_id"],["nothing to change","update_item",{item_id:2},"field"],["restore of a live item","restore_item",{item_id:2},"not deleted"]
]){const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)}
check("refusals wrote nothing",(await state()).updatedAt===at0&&sql("SELECT count(*) n FROM mcp_versions")[0].n===0);

/* add, update, delete, restore */
const ev=(await tool("add_item",{canvas_id:"cal",title:"MCP <b>event</b>",date:"2026-12-20",time:"09:30",notes:"n"})).v.item;
check("event has the page's own shape",JSON.stringify(ev)===JSON.stringify({id:ev.id,date:"2026-12-20",time:"09:30",tmode:null,title:"MCP <b>event</b>",big:false,notes:"n"}),ev);
const up=(await tool("update_item",{item_id:ev.id,tmode:"tbd",notes:""})).v.item;
check("update: time to tbd, notes gone",up.time===null&&up.tmode==="tbd"&&!("notes" in up)&&up.title===ev.title,up);
check("earlier version kept whole",sql(`SELECT record FROM mcp_versions WHERE action='update'`)[0].record===JSON.stringify(ev));
const tk=(await state()).state.tasks.launch[5];
const dn=(await tool("update_item",{item_id:tk.id,done:true})).v.item;check("tick carries a day",/^\d{4}-\d\d-\d\d$/.test(dn.doneAt),dn);
const un=(await tool("update_item",{item_id:tk.id,done:false})).v.item;check("untick drops it",!("doneAt" in un)&&un.done===false,un);
const before=JSON.stringify((await state()).state.tasks.launch);
check("delete",!(await tool("delete_item",{item_id:tk.id})).err&&!(await state()).state.tasks.launch.some(t=>t.id===tk.id));
check("deleted item not listed",!(await tool("get_canvas",{canvas_id:"launch"})).v.items.some(t=>t.id===tk.id));
check("restore: same item, same place",!(await tool("restore_item",{item_id:tk.id})).err&&JSON.stringify((await state()).state.tasks.launch)===before);
check("restore twice refused",(await tool("restore_item",{item_id:tk.id})).err);
const bl=(await tool("add_item",{canvas_id:KM,text:"MCP block",t:"todo"})).v.item;check("page block",bl.t==="todo"&&bl.done===false,bl);

/* several writers at once */
const race=await Promise.all([1,2,3,4].map(i=>tool("add_item",{canvas_id:"launch",text:"race "+i})));
const rs=(await state()).state.tasks.launch.filter(t=>/^race/.test(t.text)).length,rw=race.filter(r=>!r.err).length;
check("racing adds: every one reported saved is there",rs===rw&&rw>=1,{rs,rw});
check("log rows match saved writes",sql("SELECT count(*) n FROM mcp_versions WHERE title LIKE 'race%'")[0].n===rw);
/* a device built on an older copy is turned away, so it merges */
const old=await state();await tool("add_item",{canvas_id:"cal",title:"while away",date:"2026-12-21"});
check("stale device write gets 409",(await put(old.state,old.updatedAt,old.userId)).status===409);
const end=await state();
check("nothing else in the state changed",without(start.state,"events","tasks","pages")===without(end.state,"events","tasks","pages"));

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
