/* Sweet Spot's signal network: the connection tag, people with no role
   yet, signal lines and avatars, on the page and through MCP, with the org
   chart left as it was. People here go in by SQL as an older version wrote
   them (no role column yet), so they also show the old rows still read. Local server only; the rows made here are removed at the end. */
import { launch } from "../cdp.mjs";
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
const RUN=process.env.PA_TEST_RUN,W=process.env.PA_WRANGLER,B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x)?.slice(0,500))};
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error("no answer: "+e)};
const tool=async(name,args={})=>{const r=await (await fetch(B+"/mcp/test-mcp-secret",{method:"POST",headers:{"content-type":"application/json",accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})})).json();const t=r.result?.content?.[0]?.text??r.error?.message;let v=t;try{v=JSON.parse(t)}catch{}return {err:!!(r.error||r.result?.isError),v}};
const sql=(db,q)=>JSON.parse(execFileSync(W,["d1","execute",db,"--local","--persist-to",RUN+"/wr","--json","--command",q],{cwd:RUN+"/dev",stdio:["ignore","pipe","ignore"]})).at(-1).results;
const P="a-y-pipeline",D="personal-agent-db",PERSON=6e15,POST=7e15;
const refused=async(n,name,a,f)=>{const r=await tool(name,a);check("refused: "+n,r.err&&String(r.v).includes(f),r)};
const ss=async()=>(await tool("get_canvas",{canvas_id:"sweet-spot",limit:500})).v;
const person=async id=>(await ss()).items.find(x=>x.id===id);
/* A plain 8x8 PNG of one colour. */
const png=(r,g,b)=>{const c=(t,d)=>{const x=Buffer.concat([Buffer.from(t),d]),o=Buffer.alloc(8);o.writeUInt32BE(d.length);const e=Buffer.alloc(4);e.writeUInt32BE(crc32(x));return Buffer.concat([o.subarray(0,4),x,e])};
 const h=Buffer.alloc(13);h.writeUInt32BE(8,0);h.writeUInt32BE(8,4);h[8]=8;h[9]=2;const row=Buffer.from([0,...Array(8).fill([r,g,b]).flat()]);
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),c("IHDR",h),c("IDAT",deflateSync(Buffer.concat(Array(8).fill(row)))),c("IEND",Buffer.alloc(0))])};
const red=png(220,30,30),blue=png(30,30,220);

/* ---- people as they were before this step: a boss, a report, a post ---- */
const p0=sql(P,"SELECT coalesce(max(id),0) n FROM people")[0].n,q0=sql(P,"SELECT coalesce(max(id),0) n FROM posts")[0].n,g0=sql(P,"SELECT coalesce(max(id),0) n FROM signals")[0].n,log0=sql(D,"SELECT coalesce(max(id),0) n FROM mcp_versions")[0].n;
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,created_at,updated_at) VALUES (${p0+1},'Sig Boss','Sigco','VP Finance','hm',1,1),(${p0+3},'Sig Recruiter','Sigco','Talent','recruiter',1,1)`);
sql(P,`INSERT INTO people (id,full_name,company,title,role_type,reports_to,created_at,updated_at) VALUES (${p0+2},'Sig Report','Sigco','Manager','hm',${p0+1},1,1)`);
sql(P,`INSERT INTO posts (id,person_id,hiring_for,post_date,created_at,updated_at) VALUES (${q0+1},${p0+1},'Sig Analyst','2026-12-01',1,1)`);
const boss=PERSON+p0+1,rep=PERSON+p0+2,post=POST+q0+1;
const oldRows=()=>JSON.stringify([sql(P,`SELECT * FROM people WHERE id<=${p0} ORDER BY id`),sql(P,`SELECT * FROM posts WHERE id<=${q0} ORDER BY id`)]),old0=oldRows();

const prof=RUN+"/chrome-prof-signal";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1400,950"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(150);return _c(q,o)};
 const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
 const open=async()=>{await p.goto(`${B}/`);await wait(1600);await ev(p,errs)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(p,errs);
 await p.clickOn('[data-pipe]');await wait(800);
 if(await ev(p,`!!document.querySelector('.otrees,.nnet')`)){await p.clickOn('[data-pp=view][data-v=table]');await wait(400)}
 const org=`document.querySelector('#pipe-canvas .pview').innerHTML.replace(/<svg class="oedges"[\\s\\S]*?<\\/svg>/g,'')`;
 const tree=`[...document.querySelectorAll('.otree')].find(t=>t.querySelector('h3').textContent==='Sigco')`;
 const row=`tr[data-row="${p0+1}"]`;
 check("existing person and post in the table as before",await ev(p,`(()=>{const t=document.querySelector('${row}');return !!t&&/Sig Boss/.test(t.textContent)&&/VP Finance/.test(t.textContent)&&/Sig Analyst/.test(t.textContent)&&/Dec 1/.test(t.textContent)})()`));
 await p.clickOn('[data-pp=view][data-v=org]');await wait(800);
 check("view switch: three buttons, Org chart on",await ev(p,`[...document.querySelectorAll('[data-pp=view]')].map(x=>x.textContent+x.getAttribute('aria-pressed')).join()==='Tablefalse,Org charttrue,Signal networkfalse'`));
 const org0=await ev(p,org);
 check("org chart: the tree, its line, and none of the new layer",await ev(p,`(()=>{const t=${tree};return t.querySelectorAll('.oc').length===3&&!!t.querySelector('[data-node="${p0+3}"]')&&!!t.querySelector('[data-par="${p0+1}"]')&&t.querySelectorAll('.oedges path').length===3&&!document.querySelector('.pview .ctag,.pview .ncn,.pview .nca')})()`));

 /* ---- the connection tag ---- */
 await p.clickOn('[data-pp=view][data-v=table]');await wait(400);
 const tag=`${row} [data-pp=conn]`,label=()=>ev(p,`document.querySelector('${tag}').textContent`);
 check("tag: not set yet",await label()==="+ Tag");
 for(const [v,n] of [["1st","1st"],["follow","Follow"],["none","None"],["follow","Follow"]]){
  await p.clickOn(tag);await wait(200);
  const three=await ev(p,`[...document.querySelectorAll('.ppick button')].map(x=>x.textContent).join()`);
  await p.clickOn(`.ppick [data-v="${v}"]`);await wait(700);
  check("tag: one tap, three choices, now "+n,three==="1st,Follow,None"&&await label()===n&&!(await ev(p,`!!document.querySelector('.ppick')`)),three);
 }
 await open();
 check("tag: survives a reload",await label()==="Follow");
 check("tag: by_hand",(await person(boss)).by_hand?.join()==="connection"&&(await person(boss)).connection==="follow",await person(boss));
 await refused("a tag set by hand","update_item",{item_id:boss,connection:"1st"},"by hand");
 check("tag: still the one set by hand",(await person(boss)).connection==="follow");
 check("tag: MCP sets one nobody has touched",(await tool("update_item",{item_id:rep,connection:"1st"})).v.item?.connection==="1st");
 await refused("a tag that is not one of three","update_item",{item_id:rep,connection:"2nd"},"connection");
 await wait(5500);
 await p.clickOn(`tr[data-row="${p0+2}"] [data-pp=conn]`);await wait(200);await p.clickOn('.ppick [data-v="1st"]');await wait(700);
 check("tag: the same one confirmed by hand is by_hand too",(await person(rep)).by_hand?.join()==="connection");

 /* ---- Signal people ---- */
 const sig=(await tool("add_item",{canvas_id:"sweet-spot",full_name:"Sig Surfacer",role_type:"signal"})).v.item;
 const near=(await tool("add_item",{canvas_id:"sweet-spot",full_name:"Sig Near",company:"Sigco",role_type:"signal",connection:"follow"})).v.item;
 check("signal person (role_type signal, as before): added through MCP with no role",!!sig&&!("role_type" in sig)&&!("role_type" in near)&&near?.company==="Sigco"&&near.connection==="follow",{sig,near});
 const sv=await ss();
 check("role sections: Finance, Recruiter, Business, No role",sv.role_sections.map(s=>s.id).join()==="role:finance,role:recruiter,role:business,role:none",sv.role_sections);
 check("move_item: to the old role:signal (no role) and back by role:hm (finance)",!("role_type" in (await tool("move_item",{item_id:rep,to_section_id:"role:signal"})).v.item)&&!("role_type" in await person(rep))&&(await tool("move_item",{item_id:rep,to_section_id:"role:hm"})).v.item?.role_type==="finance");
 const S=sig.id-PERSON;
 await open();
 await p.clickOn('[data-pp=filt][data-v=role]');await wait(300);await p.clickOn('[data-pf-k=role][value=none]');await wait(300);
 check("table: Role filter, No role",await ev(p,`[...document.querySelectorAll('.pt tbody tr[data-row]')].map(t=>+t.dataset.row).sort().join()==='${[S,near.id-PERSON].sort().join()}'`));
 await p.clickOn('[data-pf-k=role][value=none]');await wait(200);await ev(p,`document.dispatchEvent(new PointerEvent('pointerdown'));true`);
 await p.clickOn('[data-pp=view][data-v=org]');await wait(800);
 check("org chart: the same, with Signal people added",await ev(p,org)===org0);
 await p.clickOn('[data-pp=view][data-v=signal]');await wait(500);
 const grp=n=>`[...document.querySelectorAll('.ngrp')].find(g=>g.querySelector('h3').textContent==='${n}')`;
 check("network: no company yet, so under Company TBD",await ev(p,`!!${grp("Company TBD")}?.querySelector('[data-net="${S}"]')`));
 check("network: by company, finance, then the recruiter inside it, then no role",await ev(p,`[...${grp("Sigco")}.querySelectorAll('.nc')].map(c=>c.dataset.net).join()==='${[p0+1,p0+2,p0+3,near.id-PERSON].join()}'`));
 check("network: the tag is on the card, and opens the same choices",await ev(p,`(()=>{const t=document.querySelector('[data-net="${p0+1}"] .ctag');t.click();const n=document.querySelectorAll('.ppick button').length;document.dispatchEvent(new PointerEvent('pointerdown'));return t.textContent==='Follow'&&n===3&&!document.querySelector('.ppick')})()`));
 check("network: initials where there is no avatar",await ev(p,`document.querySelector('[data-net="${S}"] .pav').textContent==='SS'`));

 /* ---- signal lines ---- */
 const line=`.nlines path[data-sig="${S}>${p0+1}"]`,cnt=id=>ev(p,`document.querySelector('[data-net="${id}"] .ncn').textContent`),thick=()=>ev(p,`+(document.querySelector('${line}')?.getAttribute('stroke-width')||0)`);
 check("no signal, no line",await thick()===0&&await cnt(S)==="0 signals");
 const s1=(await tool("add_signal",{from_person_id:sig.id,to_person_id:boss,kind:"like",date:"2026-12-02",post_id:post})).v.signal;
 check("add_signal: a like, weight 1",s1?.weight===1&&s1.post_id===post&&s1.date==="2026-12-02",s1);
 await wait(5600);
 const one=await thick();
 check("the open page draws the line, and both counts are 1",one>0&&await cnt(S)==="1 signal"&&await cnt(p0+1)==="1 signal",one);
 const s2=(await tool("add_signal",{from_person_id:sig.id,to_person_id:boss,kind:"like"})).v.signal,s3=(await tool("add_signal",{from_person_id:sig.id,to_person_id:boss,kind:"repost"})).v.signal;
 check("add_signal: dated today when no date is sent",/^\d{4}-\d\d-\d\d$/.test(s2?.date)&&s3?.weight===2,{s2,s3});
 await wait(5600);
 check("two likes and a repost: one line, thicker than one like",await thick()>one&&await ev(p,`document.querySelectorAll('${line}').length===1`)&&await cnt(S)==="3 signals"&&await cnt(p0+1)==="3 signals",await thick());
 for(const [n,a,f] of [["the same like of the same post",{from_person_id:sig.id,to_person_id:boss,kind:"like",post_id:post},"already there"],["to oneself",{from_person_id:boss,to_person_id:boss,kind:"like"},"to_person_id"],
  ["an unknown kind",{from_person_id:sig.id,to_person_id:boss,kind:"view"},"kind"],["nobody there",{from_person_id:PERSON+999999,to_person_id:boss,kind:"like"},"from_person_id"],["someone else's post",{from_person_id:sig.id,to_person_id:rep,kind:"like",post_id:post},"post_id"]])await refused("add_signal, "+n,"add_signal",a,f);
 check("get_canvas: the signals",(await ss()).signals.filter(s=>s.from_person_id===sig.id).map(s=>s.kind+s.weight).join()==="like1,like1,repost2");
 await p.shot(RUN+"/signal-network.png");
 check("delete_signal",!(await tool("delete_signal",{signal_id:s3.id})).err&&(await ss()).signals.filter(s=>s.from_person_id===sig.id).length===2);
 await refused("delete_signal twice","delete_signal",{signal_id:s3.id},"signal_id");
 await wait(5600);
 check("deleted: thinner again, counts down",await cnt(S)==="2 signals"&&await thick()===one+1,await thick());

 /* ---- avatars ---- */
 const up=await tool("update_item",{item_id:sig.id,avatar:red.toString("base64")});
 check("avatar: up through MCP, its address back",/^http.*\/api\/photo\/.+\.png$/.test(up.v.item?.avatar)&&(await person(sig.id)).avatar===up.v.item.avatar,up);
 await wait(5600);
 const pic=`document.querySelector('[data-net="${S}"] .pav img')`;
 const colour=()=>ev(p,`(async()=>{const i=${pic};if(!i)return null;i.scrollIntoView({block:'center'});for(let n=0;n<40&&!i.naturalWidth;n++)await new Promise(r=>setTimeout(r,50));const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(i,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3)})()`);
 const c1=await colour();
 check("avatar: on the card, round and at the left",c1&&c1[0]>150&&c1[2]<90&&await ev(p,`(()=>{const a=document.querySelector('[data-net="${S}"] .pav'),n=document.querySelector('[data-net="${S}"] .ocn');return getComputedStyle(a).borderRadius==='50%'&&a.getBoundingClientRect().right<=n.getBoundingClientRect().left})()`),c1);
 await refused("an avatar over 100 KB","update_item",{item_id:sig.id,avatar:Buffer.concat([red,Buffer.alloc(101*1024)]).toString("base64")},"100 KB");
 await refused("an avatar that is no PNG or JPG","update_item",{item_id:sig.id,avatar:Buffer.from("GIF89a....").toString("base64")},"PNG or JPG");
 check("avatar: the button on it is visible",await ev(p,`(()=>{const r=document.querySelector('[data-net="${S}"] [data-pp=ava]').getBoundingClientRect();return r.width>=20&&r.height>=20})()`));
 await p.clickOn(`[data-net="${S}"] [data-pp=ava]`);await wait(200);
 check("avatar: replace or remove",await ev(p,`document.querySelector('.ppick').innerText.replace(/\\s*\\n\\s*/g,'|')==='Replace photo|Remove photo'`));
 await ev(p,`(()=>{const i=document.querySelector('.ppick input'),d=new DataTransfer(),u=Uint8Array.from(atob('${blue.toString("base64")}'),c=>c.charCodeAt(0));d.items.add(new File([u],'b.png',{type:'image/png'}));i.files=d.files;i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(1500);
 const c2=await colour();check("avatar: replaced on the page",c2&&c2[2]>150&&c2[0]<90,c2);
 const mine=(await person(sig.id));
 check("avatar: by_hand",mine.by_hand?.join()==="avatar",mine);
 await refused("an avatar put in by hand","update_item",{item_id:sig.id,avatar:red.toString("base64")},"by hand");
 check("avatar: the one from the page is kept",(await person(sig.id)).avatar===mine.avatar);
 await p.clickOn(`[data-net="${S}"] [data-pp=ava]`);await wait(200);await p.clickOn('.ppick [data-rm]');await wait(800);
 check("avatar: removed on the page, initials again, still by_hand",await ev(p,`document.querySelector('[data-net="${S}"] .pav').textContent==='SS'`)&&!("avatar" in await person(sig.id))&&(await person(sig.id)).by_hand?.join()==="avatar");

 /* ---- company and title on the page; the org chart to the end ---- */
 await p.clickOn(`[data-net="${S}"] [data-pp=open]`);await wait(500);
 await ev(p,`(()=>{const i=document.querySelector('#pppanel [data-pf=company]');i.value='Sigco';i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(800);
 await p.clickOn('#pppanel [data-pq=close]');await wait(400);
 check("a company typed on the page moves the card under it",await ev(p,`!!${grp("Sigco")}.querySelector('[data-net="${S}"]')`));
 await open();
 check("the view is remembered on this device",await ev(p,`!!document.querySelector('.nnet')&&document.querySelector('[data-pp=view][data-v=signal]').getAttribute('aria-pressed')==='true'`));
 await p.clickOn('[data-pp=view][data-v=org]');await wait(600);
 check("org chart: unchanged to the letter",await ev(p,org)===org0);
 check("org chart: its lines too",await ev(p,`${tree}.querySelectorAll('.oedges path').length===3`));

 /* ---- phone ---- */
 await p.clickOn('[data-pp=view][data-v=signal]');await wait(300);
 await p.emulate({width:390,height:844});await wait(500);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(400);
 check("phone: the network scrolls in its own area, not the page",await ev(p,`(()=>{const n=document.querySelector('.nscroll');return n.scrollWidth>n.clientWidth&&document.documentElement.scrollWidth<=390})()`));
 await p.clickOn(`[data-net="${p0+1}"] [data-pp=conn]`);await wait(300);
 check("phone: the choices open inside the screen",await ev(p,`(()=>{const r=document.querySelector('.ppick')?.getBoundingClientRect();return !!r&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()`));
 await p.shot(RUN+"/signal-phone.png");
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});
check("people and posts from before are untouched",oldRows()===old0);

/* ---- out again ---- */
sql(P,`DELETE FROM signals WHERE id>${g0}; DELETE FROM posts WHERE id>${q0}; UPDATE people SET reports_to=NULL WHERE id>${p0}; DELETE FROM people WHERE id>${p0}`);
sql(D,`DELETE FROM mcp_versions WHERE id>${log0}`);
if(process.env.PA_KEEP)for(const f of ["signal-network.png","signal-phone.png"])execFileSync("cp",[RUN+"/"+f,process.env.PA_KEEP+"/"+f]);
console.log(`${ok} passed, ${bad} failed`);
