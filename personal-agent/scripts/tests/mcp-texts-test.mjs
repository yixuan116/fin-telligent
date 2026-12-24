/* MCP on a Train of Thought page's text boxes: get_texts reads them,
   add_texts and update_text write them through the module's own scene save,
   so strokes and text typed on the page stay as they were, and a device
   saving an older copy afterwards keeps what MCP wrote. Local server only;
   its own topic and pages, taken out again at the end. */
import { execFileSync } from "node:child_process";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799";
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,400))};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const H="a-y-thought",D="personal-agent-db",SHEET=8e15;
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const scene=async pid=>(await api("GET",`/pages/${pid}`))[1];
const log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;

/* ---- a page as the app leaves it: a stroke and a text box typed by hand ---- */
const topic=(await tool("add_section",{canvas_id:"thought",title:"Mcp texts"})).v.section;
const sheet=(await tool("add_item",{canvas_id:"thought",title:"Unit Economics",s:topic.id})).v.item,pid=sheet.id-SHEET;
const stroke={id:"stroke-1",type:"freedraw",x:10,y:20,width:300,height:80,version:3,versionNonce:1,isDeleted:false,points:[[0,0],[300,80]]};
const typed={id:"typed-1",type:"text",x:40,y:200,width:120,height:25,version:2,versionNonce:2,isDeleted:false,text:"my note",originalText:"my note",fontSize:20,fontFamily:2,containerId:null};
const [st]=await api("PUT",`/pages/${pid}/scene`,{elements:[stroke,typed],appState:{viewBackgroundColor:"#fff"},files:{}});
check("setup: the page saves a stroke and a typed text",st===200,st);
const v0=sql(H,`SELECT updated_at u FROM pages WHERE id=${pid}`)[0].u;

/* ---- reading ---- */
const r0=(await tool("get_texts",{item_id:sheet.id})).v;
check("get_texts: the typed one, marked by hand, the stroke left out",r0.texts?.length===1&&r0.texts[0].id==="typed-1"&&r0.texts[0].text==="my note"&&r0.texts[0].by_hand===true&&r0.title==="Unit Economics",r0);
check("reading changed nothing",sql(H,`SELECT updated_at u FROM pages WHERE id=${pid}`)[0].u===v0&&sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n===log0+2);

/* ---- adding ---- */
const add=(await tool("add_texts",{item_id:sheet.id,texts:[{text:"1. 获客 CAC\n渠道 spend"},{text:"2. Retention"}]})).v;
check("add_texts: two boxes, not by hand",add.texts?.length===2&&add.texts.every(t=>!t.by_hand)&&add.texts[0].text==="1. 获客 CAC\n渠道 spend",add);
check("add_texts: right of everything, top-aligned, one below the other",add.texts[0].x>=310+120&&add.texts[0].y===20&&add.texts[1].x===add.texts[0].x&&add.texts[1].y>add.texts[0].y+50,add.texts);
const s1=await scene(pid),els=s1.scene.elements,byId=id=>els.find(e=>e.id===id);
check("the stroke and the typed text stay as they were",JSON.stringify(byId("stroke-1"))===JSON.stringify(stroke)&&JSON.stringify(byId("typed-1"))===JSON.stringify(typed),els);
const mine=byId(add.texts[0].id);
check("a whole text element on the AI layer",mine&&mine.type==="text"&&mine.customData?.ai===true&&/^mcp-/.test(mine.customData.writeRun)&&mine.fontFamily===2&&mine.lineHeight===1.25&&mine.originalText===mine.text&&mine.width>0&&mine.height===50&&mine.version===1&&mine.isDeleted===false,mine);
check("the drawing's version rose, so devices pull it",s1.page.updated_at>v0);
check("one log row, of the page",sql(D,`SELECT count(*) n FROM mcp_versions WHERE id>${log0} AND item_id=${sheet.id} AND action='update' AND canvas_id='thought'`)[0].n===1);
const at=(await tool("add_texts",{item_id:sheet.id,texts:[{text:"placed",x:5,y:600}]})).v.texts?.[0];
check("add_texts: at x and y when given",at?.x===5&&at?.y===600,at);

/* ---- a device that saves the copy it had before ---- */
const [st2]=await api("PUT",`/pages/${pid}/scene`,{elements:[stroke,{...typed,text:"my note, edited",originalText:"my note, edited",version:3}],appState:{},files:{}});
const after=(await tool("get_texts",{item_id:sheet.id})).v.texts;
check("a device's later save keeps what MCP wrote, and its own edit",st2===200&&after.length===4&&after.some(t=>t.id==="typed-1"&&t.text==="my note, edited")&&after.some(t=>t.id===add.texts[1].id),after);

/* ---- changing ---- */
const up=(await tool("update_text",{item_id:sheet.id,text_id:add.texts[1].id,text:"2. Retention M1/M3/M6"})).v;
const e2=(await scene(pid)).scene.elements.find(e=>e.id===add.texts[1].id);
check("update_text: the words, a higher version, same place",up.text?.text==="2. Retention M1/M3/M6"&&e2.text==="2. Retention M1/M3/M6"&&e2.originalText===e2.text&&e2.version===2&&e2.x===add.texts[1].x,{up,e2});
check("update_text: the earlier words are kept in the log",JSON.parse(sql(D,`SELECT record r FROM mcp_versions WHERE id>${log0} AND item_id=${sheet.id} ORDER BY id DESC LIMIT 1`)[0].r).texts[0].text==="2. Retention");

/* ---- moving ---- */
const mv=(await tool("update_text",{item_id:sheet.id,text_id:add.texts[1].id,x:30,y:900})).v;
const e3=(await scene(pid)).scene.elements.find(e=>e.id===add.texts[1].id);
check("update_text: x and y move a box, the words stay",mv.text?.x===30&&mv.text?.y===900&&e3.x===30&&e3.y===900&&e3.text==="2. Retention M1/M3/M6"&&e3.version===3,{mv,e3});
check("update_text: the earlier place is kept in the log",JSON.parse(sql(D,`SELECT record r FROM mcp_versions WHERE id>${log0} AND item_id=${sheet.id} ORDER BY id DESC LIMIT 1`)[0].r).texts[0].y===e2.y);
const both=(await tool("update_text",{item_id:sheet.id,text_id:add.texts[1].id,text:"2. Retention",x:40,y:920})).v.text;
check("update_text: words and place at once",both?.text==="2. Retention"&&both?.x===40&&both?.y===920,both);
const n0=sql(D,"SELECT count(*) n FROM mcp_versions")[0].n;
check("update_text: the same place again changes nothing",!(await tool("update_text",{item_id:sheet.id,text_id:add.texts[1].id,x:40,y:920})).err&&sql(D,"SELECT count(*) n FROM mcp_versions")[0].n===n0);

/* ---- refusals write nothing ---- */
const before=JSON.stringify((await scene(pid)).scene),logN=sql(D,"SELECT count(*) n FROM mcp_versions")[0].n;
await refused("a text typed by hand","update_text",{item_id:sheet.id,text_id:"typed-1",text:"x"},"by hand");
await refused("moving a text typed by hand","update_text",{item_id:sheet.id,text_id:"typed-1",x:1,y:1},"by hand");
await refused("a move with x only","update_text",{item_id:sheet.id,text_id:add.texts[1].id,x:1},"x");
await refused("neither words nor a place","update_text",{item_id:sheet.id,text_id:add.texts[1].id},"send text");
await refused("a text that is not there","update_text",{item_id:sheet.id,text_id:"nope",text:"x"},"text_id");
await refused("empty words","add_texts",{item_id:sheet.id,texts:[{text:"  \n "}]},"texts.0.text");
await refused("x without y","add_texts",{item_id:sheet.id,texts:[{text:"a",x:1}]},"x");
await refused("a field it does not have","add_texts",{item_id:sheet.id,texts:[{text:"a",color:"red"}]},"color");
await refused("no texts","add_texts",{item_id:sheet.id,texts:[]},"1 to 50");
await refused("not a Train of Thought page","get_texts",{item_id:5e15+1},"Train of Thought");
await refused("a deleted page","get_texts",{item_id:SHEET+999999},"no item");
check("refusals changed nothing",JSON.stringify((await scene(pid)).scene)===before&&sql(D,"SELECT count(*) n FROM mcp_versions")[0].n===logN);

/* ---- a page with nothing drawn yet ---- */
const blank=(await tool("add_item",{canvas_id:"thought",title:"Blank",s:topic.id})).v.item;
const bt=(await tool("add_texts",{item_id:blank.id,texts:[{text:"first"}]})).v.texts?.[0];
check("an empty page: at the top left",bt?.x===0&&bt?.y===0&&(await scene(blank.id-SHEET)).scene.elements.length===1,bt);

/* ---- out again ---- */
const keys=sql(H,`SELECT r2_key k FROM pages WHERE topic_id=${topic.id.slice(6)}`).map(r=>r.k).filter(k=>/^thought\//.test(k));
for(const k of keys)try{execFileSync(W,["r2","object","delete","personal-agent-photos/"+k,"--local","--persist-to",RUN+"/wr"],{cwd:RUN+"/dev",stdio:"ignore"})}catch{}
sql(H,`DELETE FROM pages WHERE topic_id=${topic.id.slice(6)}; DELETE FROM topics WHERE id=${topic.id.slice(6)}`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
console.log(`${ok} passed, ${bad} failed`);
