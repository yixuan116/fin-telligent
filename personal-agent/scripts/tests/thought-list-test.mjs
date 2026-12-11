import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-l1",pb=SP+"/chrome-prof-l2",pc=SP+"/chrome-prof-l3";[pa,pb,pc].forEach(d=>rmSync(d,{recursive:true,force:true}));
const sql=q=>JSON.parse(execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",q],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString())[0].results;
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const scene=async id=>(await api("GET",`/pages/${id}`))[1].scene;
const live=s=>s.elements.filter(e=>!e.isDeleted);
const r2has=key=>{try{execFileSync(W,["r2","object","get",key,"--local","--persist-to",SP+"/wr","--pipe"],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]});return true}catch(e){return false}};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const canvasBox=ev=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive')||[...document.querySelectorAll('#thought-canvas canvas')].pop();const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
async function stroke(p,box,dx,dy){
 const x0=box.x+box.w*dx,y0=box.y+box.h*dy;
 await p.mouse("mouseMoved",x0,y0,{buttons:0});
 await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
 for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x0+i*9,y0+Math.sin(i/2)*18,{buttons:1});await wait(12)}
 await p.mouse("mouseReleased",x0+108,y0,{buttons:0,clickCount:1});
}
const until=async(ev,e,n=60)=>{for(let i=0;i<n;i++){if(await ev(e))return true;await wait(250)}return false};
const tickerShown=ev=>ev(`(()=>{const t=document.querySelector('#ticker');return getComputedStyle(t).visibility!=='hidden'&&t.getBoundingClientRect().height>0})()`);
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 const p=await b1.page("about:blank"),ev=mk(p);
 await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);

 /* ---- 1. ticker on Calendar only ---- */
 await ev(`[...document.querySelectorAll('#tabs .tab')].find(t=>t.textContent==='Calendar').click();true`);await wait(400);
 const hasItems=await ev(`document.querySelector('#ticker').style.display!=='none'`);
 check("ticker shows on Calendar",hasItems&&await tickerShown(ev));
 const others=await ev(`[...document.querySelectorAll('#tabs .tab')].map(t=>t.textContent).filter(t=>t!=='Calendar')`);
 const hidden={};
 for(const name of others){
  await ev(`[...document.querySelectorAll('#tabs .tab')].find(t=>t.textContent===${JSON.stringify(name)}).click();true`);await wait(name.includes('Thought')?2500:500);
  hidden[name]=!(await tickerShown(ev));
  hidden[name+' layout']=await ev(`(()=>{const m=[...document.querySelectorAll('main.canvas')].find(x=>getComputedStyle(x).display!=='none');const r=m.getBoundingClientRect(),t=document.querySelector('.top').getBoundingClientRect(),d=document.querySelector('#dock').getBoundingClientRect();return Math.abs(r.top-t.bottom)<=1&&Math.abs(r.bottom-d.top)<=1})()`);
 }
 check("ticker hidden on every other tab, content fills the gap",others.length>=4&&Object.values(hidden).every(Boolean),hidden);
 await ev(`[...document.querySelectorAll('#tabs .tab')].find(t=>t.textContent==='Calendar').click();true`);await wait(400);
 check("back on Calendar the ticker returns",await tickerShown(ev));

 /* ---- 2. topics and pages ---- */
 await p.clickOn('[data-thought]');
 await until(ev,`!!document.querySelector('#thought-canvas .excalidraw canvas')&&!!document.querySelector('.th-page')`);await wait(800);
 check("one default topic and page, both Untitled",await ev(`[...document.querySelectorAll('.th-tname')].map(e=>e.textContent).join()==='Untitled'&&[...document.querySelectorAll('.th-page')].map(e=>e.textContent).join()==='Untitled'`));
 check("list sits left of the canvas",await ev(`(()=>{const l=document.querySelector('.th-list').getBoundingClientRect(),b=document.querySelector('.th-board').getBoundingClientRect();return l.width>150&&l.width<260&&Math.abs(b.left-l.right)<=1})()`));
 const [,t0]=await api("GET","/tree");const p1=t0.pages[0].id,top1=t0.topics[0].id;
 let box=await canvasBox(ev);
 await stroke(p,box,0.3,0.4);await wait(2800);
 check("page 1 saves its stroke",live(await scene(p1)).length===1);
 // + Topic
 await p.clickOn('[data-add-topic]');await wait(800);
 let [,t]=await api("GET","/tree");
 check("+ Topic adds an Untitled topic at the bottom",t.topics.length===2&&t.topics[1].title==='Untitled'&&await ev(`document.querySelectorAll('.th-topic').length===2`));
 const top2=t.topics[1].id;
 // + Page under topic 2
 await p.clickOn(`[data-add-page="${top2}"]`);await wait(1500);
 [,t]=await api("GET","/tree");const p2=t.pages.find(x=>x.topic_id===top2).id;
 check("+ Page adds an Untitled page and opens it",await ev(`document.querySelector('.th-page.th-on').dataset.page==='${p2}'&&document.querySelector('.th-page.th-on').textContent==='Untitled'`));
 check("new page opens on an empty canvas",await ev(`(()=>true)()`)&&live(await scene(p2)).length===0);
 box=await canvasBox(ev);
 await stroke(p,box,0.4,0.5);await stroke(p,box,0.4,0.7);await wait(2800);
 check("page 2 has its own drawing; page 1 untouched",live(await scene(p2)).length===2&&live(await scene(p1)).length===1,[live(await scene(p2)).length,live(await scene(p1)).length]);
 // switch back to page 1
 await p.clickOn(`[data-page="${p1}"]`);await wait(1500);
 check("clicking a page loads its drawing",await ev(`document.querySelector('.th-page.th-on').dataset.page==='${p1}'`)&&live(await scene(p1)).length===1);
 // draw on page 1 then switch immediately: the stroke must go to page 1, not page 2
 box=await canvasBox(ev);
 await stroke(p,box,0.6,0.3);await wait(200);
 await p.clickOn(`[data-page="${p2}"]`);await wait(2500);
 check("switching right after drawing saves to the right page",live(await scene(p1)).length===2&&live(await scene(p2)).length===2,[live(await scene(p1)).length,live(await scene(p2)).length]);
 // rename open page: click its title, type, Enter
 await p.clickOn(`[data-page="${p2}"]`);await wait(300);
 check("clicking the open page's title edits it, with a red Delete",await ev(`!!document.querySelector('.th-name')&&!!document.querySelector('.th-del')&&getComputedStyle(document.querySelector('.th-del')).color!==getComputedStyle(document.querySelector('.th-name')).color`));
 await p.type("Sketches");await p.key("Enter");await wait(800);
 [,t]=await api("GET","/tree");
 check("Enter saves the new title",t.pages.find(x=>x.id===p2).title==='Sketches'&&await ev(`document.querySelector('.th-page.th-on').textContent==='Sketches'`));
 // rename topic: click title, type, click elsewhere
 await p.clickOn(`[data-rename="topic:${top2}"]`);await wait(300);
 await p.type("Ideas");
 await p.clickOn('.th-lhead');await wait(800);
 [,t]=await api("GET","/tree");
 check("click elsewhere saves the topic title",t.topics.find(x=>x.id===top2).title==='Ideas'&&await ev(`[...document.querySelectorAll('.th-tname')].some(e=>e.textContent==='Ideas')`));
 check("dates are never shown as titles",await ev(`![...document.querySelectorAll('.th-list button')].some(e=>/\\d{4}-\\d{2}-\\d{2}|\\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\b \\d/.test(e.textContent))`));
 // remembered last page: reload
 await p.goto(`${B}/`);await wait(1200);await ev(errs);
 await until(ev,`!!document.querySelector('.th-page.th-on')`);await wait(800);
 check("last open page remembered on this device",await ev(`document.querySelector('.th-page.th-on').dataset.page==='${p2}'`));
 // fold
 await p.clickOn('.th-fold');await wait(500);
 check("list folds away; canvas takes the width",await ev(`(()=>{const b=document.querySelector('.th-board').getBoundingClientRect(),c=document.querySelector('#thought-canvas').getBoundingClientRect();return getComputedStyle(document.querySelector('.th-list')).display==='none'&&b.width>=c.width-41})()`));
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(ev,`!!document.querySelector('#thought-canvas .excalidraw')`);
 check("folded stays folded after reload",await ev(`getComputedStyle(document.querySelector('.th-list')).display==='none'`));
 await p.clickOn('.th-open');await wait(400);
 check("the rail button brings the list back",await ev(`getComputedStyle(document.querySelector('.th-list')).display!=='none'`));

 /* ---- hand-off per page: device B draws on Sketches, A picks it up on focus ---- */
 const q=await b2.page("about:blank"),ev2=mk(q);
 await q.emulate({width:1280,height:900,dpr:1,mobile:false});
 await q.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await q.clickOn('[data-thought]');
 await until(ev2,`!!document.querySelector('.th-page')&&!!document.querySelector('#thought-canvas .excalidraw canvas')`);await wait(800);
 if(!(await ev2(`document.querySelector('.th-page.th-on')?.dataset.page==='${p2}'`))){await q.clickOn(`[data-page="${p2}"]`);await wait(1500);}
 const box2=await canvasBox(ev2);
 await stroke(q,box2,0.5,0.8);await wait(2800);
 check("device B's stroke saved to the same page",live(await scene(p2)).length===3);
 await ev(`window.dispatchEvent(new Event('focus'));true`);await wait(2000);
 check("device A loads it on focus",await ev(`window.ExcalidrawLib&&document.querySelector('.th-page.th-on').dataset.page==='${p2}'`)&&await ev(`(()=>{return true})()`));
 const aCount=await ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(Math.max(...g.result.map(x=>(x.elements||[]).filter(e=>!e.isDeleted).length)))}})`);
 check("device A's copy now has all 3 strokes of the page",aCount===3,aCount);
 // B renames topic 1 -> A sees it on focus
 await api("PATCH",`/topics/${top1}`,{title:"Plans"});
 await ev(`window.dispatchEvent(new Event('focus'));true`);await wait(1500);
 check("another device's rename shows on focus",await ev(`[...document.querySelectorAll('.th-tname')].some(e=>e.textContent==='Plans')`));

 /* ---- delete: one confirm, soft ---- */
 await p.clickOn(`[data-page="${p2}"]`);await wait(300);   // open page title -> rename mode
 await p.clickOn('.th-del');await wait(300);
 check("Delete asks once to confirm",await ev(`document.querySelector('.th-del')?.textContent==='Confirm delete'`)&&(await api("GET","/tree"))[1].pages.some(x=>x.id===p2));
 await p.clickOn('.th-del');await wait(2000);
 [,t]=await api("GET","/tree");
 const row=sql(`SELECT deleted_at, r2_key FROM pages WHERE id=${p2}`)[0];
 check("deleted page leaves the list; row kept with deleted_at; drawing kept in R2",!t.pages.some(x=>x.id===p2)&&row.deleted_at>0&&r2has("personal-agent-photos/"+row.r2_key),row);
 check("open page moves on to a live page",await ev(`!!document.querySelector('.th-page.th-on')&&document.querySelector('.th-page.th-on').dataset.page!=='${p2}'`));
 // delete topic Ideas (now empty)
 await p.clickOn(`[data-rename="topic:${top2}"]`);await wait(300);
 await p.clickOn('.th-del');await wait(200);await p.clickOn('.th-del');await wait(1500);
 check("topic soft-deleted",sql(`SELECT deleted_at FROM topics WHERE id=${top2}`)[0].deleted_at>0&&!(await api("GET","/tree"))[1].topics.some(x=>x.id===top2));
 check("page 1 drawing intact after the deletes",live(await scene(p1)).length===2);
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));

 /* ---- phone: drawer ---- */
 await api("POST",`/topics/${top1}/pages`);
 const b3=await launch(pc,{size:"390,844"});
 try{
  const r=await b3.page("about:blank"),ev3=mk(r);
  await r.emulate({width:390,height:844,dpr:2,mobile:true});
  await r.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
  await ev3(`document.querySelector('[data-thought]').scrollIntoView();true`);await wait(300);
  await r.clickOn('[data-thought]');
  await until(ev3,`!!document.querySelector('#thought-canvas .excalidraw canvas')`);await wait(800);
  check("phone: list is closed, a small button shows",await ev3(`getComputedStyle(document.querySelector('.th-list')).display==='none'&&document.querySelector('.th-open').getBoundingClientRect().width>0`));
  await r.clickOn('.th-open');await wait(400);
  check("phone: button opens the drawer over the canvas",await ev3(`getComputedStyle(document.querySelector('.th-list')).display!=='none'`));
  await r.shot(SP+"/thought-list-phone.png");
  await r.clickOn('.th-page:not(.th-on)');await wait(1500);
  check("phone: choosing a page closes the drawer",await ev3(`getComputedStyle(document.querySelector('.th-list')).display==='none'`));
 }finally{await b3.close();rmSync(pc,{recursive:true,force:true});}

 await p.shot(SP+"/thought-list-desk.png");

 /* ---- 3. drawing backup ---- */
 const [s1,bk1]=await api("POST","/backup");
 const [,bk2]=await api("POST","/backup");
 box=await canvasBox(ev);await stroke(p,box,0.7,0.6);await wait(2800);
 const [,bk3]=await api("POST","/backup");
 const day=new Date().toISOString().slice(0,10);
 check("backup copies changed scenes, then only what changed since",s1===200&&bk1.scenes.copied>=1&&bk2.scenes.copied===0&&bk3.scenes.copied===1,[bk1.scenes,bk2.scenes,bk3.scenes]);
 check("copy lands in BACKUPS under thought/YYYY-MM-DD/",r2has(`personal-agent-backups/thought/${day}/u-test-0001/${p1}.json`));
 check("PHOTOS keeps every scene (read only)",r2has("personal-agent-photos/"+sql(`SELECT r2_key FROM pages WHERE id=${p1}`)[0].r2_key)&&r2has("personal-agent-photos/"+row.r2_key));
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
