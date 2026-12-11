import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-write1",pb=SP+"/chrome-prof-write2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
/* LOCAL dev store only */
const d1=(sql)=>JSON.parse(execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",sql],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString())[0].results;
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
/* Test-only, read-only: the editor as it is on this device, found through React's tree. */
const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
const editor=`(()=>{const a=${ED};return a.getSceneElementsIncludingDeleted().filter(e=>!e.isDeleted).map(e=>({bb:ExcalidrawLib.getCommonBounds([e]),id:e.id,type:e.type,x:e.x,y:e.y,w:e.width,h:e.height,v:e.version,text:e.text,ff:e.fontFamily,ai:!!(e.customData&&e.customData.ai),run:e.customData&&e.customData.writeRun,trun:e.customData&&e.customData.tidyRun,label:e.label||null,cont:e.containerId||null,pts:e.points?e.points.length:0}))})()`;
const serverEls=async pid=>(await api("GET",`/pages/${pid}`))[1].scene.elements;
const box=(e)=>({l:e.bb[0],t:e.bb[1],r:e.bb[2],b:e.bb[3]});
const overlap=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
const LABEL="Stub Model · Test Bench";
try{
 const [,t]=await api("GET","/tree");const topic=t.topics[0].id;
 const pE=t.pages[0].id;const pS=(await api("POST",`/topics/${topic}/pages`))[1].page.id;
 /* an old turn from before models were kept: no model */
 d1(`INSERT INTO page_chats (page_id, role, text, created_at) VALUES (${pE},'user','old question',1),(${pE},'assistant','OLD-ANSWER without a model',2)`);
 const setup=async(b,tok)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=${tok}`);await wait(1200);await ev(errs);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1000);
  return [p,ev]};
 const [A,ev]=await setup(b1,"ADMINTOKEN");
 const openOn=async(P,E,pid)=>{await until(()=>E(`!!document.querySelector('[data-page="${pid}"]')`),15000);if((await E(`document.querySelector('.th-page.th-on').dataset.page`))!==String(pid)){await P.clickOn(`[data-page="${pid}"]`);await wait(1500)}};
 const open=pid=>openOn(A,ev,pid);
 await open(pE);
 const cv=await ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const X=f=>cv.x+cv.w*f,Y=f=>cv.y+cv.h*f;
 const stroke=async(fx,fy)=>{const x=X(fx),y=Y(fy);await A.mouse("mouseMoved",x,y,{buttons:0});await A.mouse("mousePressed",x,y,{buttons:1,clickCount:1});for(let i=1;i<=14;i++){await A.mouse("mouseMoved",x+i*10,y+Math.sin(i/2)*20,{buttons:1});await wait(12)}await A.mouse("mouseReleased",x+140,y,{buttons:0,clickCount:1});await wait(300)};
 const say=async text=>{await wait(3200);await ev(`(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`)};
 const settled=()=>until(async()=>!(await ev(`!!document.querySelector('#msgs .wait')`)),12000);
 /* the answer's own text, without the model line; and the model line on its own */
 const lastAns=(E=ev)=>E(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')].pop();if(!a)return null;const c=a.cloneNode(true);c.querySelectorAll('.th-model').forEach(x=>x.remove());return {text:c.textContent,model:a.querySelector('.th-model')?.textContent||null}})()`);
 const ai=async(E=ev)=>(await E(editor)).filter(e=>e.ai);
 const mineNow=async()=>(await ev(editor)).filter(e=>!e.ai);
 const sig=els=>JSON.stringify(els.map(e=>[e.id,e.v,e.x,e.y,e.w,e.h,e.pts]).sort());
 const view=()=>ev(`(()=>{const s=${ED}.state;const z=s.zoom.value;return {l:-s.scrollX,t:-s.scrollY,r:-s.scrollX+s.width/z,b:-s.scrollY+s.height/z}})()`);
 const saved=()=>wait(2500);
 const lastRow=pid=>d1(`SELECT role,text,model FROM page_chats WHERE page_id=${pid} ORDER BY id DESC LIMIT 1`)[0];

 /* 1. the old turn without a model shows no label */
 const old=await ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')].find(m=>m.textContent.includes('OLD-ANSWER'));return a?{model:!!a.querySelector('.th-model')}:null})()`);
 check("an old turn without a model shows no label",old&&old.model===false,old);

 /* 2. empty page: a flow, inside the view */
 check("setup: the page is empty",(await ev(editor)).length===0);
 const v0=await view();
 await say("画一个 A → B → C 的流程");await settled();await wait(800);
 let L=await ai();const run1=L[0]&&L[0].run;
 const rects=L.filter(e=>e.type==="rectangle"),arrows=L.filter(e=>e.type==="arrow");
 check("empty page, 画一个 A → B → C 的流程: three boxes and two arrows",rects.length===3&&arrows.length===2,L.map(e=>e.type));
 check("…labelled A, B, C in the Normal font",JSON.stringify(L.filter(e=>e.type==="text"&&e.cont).map(e=>e.text).sort())==='["A","B","C"]'&&L.filter(e=>e.type==="text").every(e=>e.ff===2),L.filter(e=>e.type==="text").map(e=>[e.text,e.ff]));
 const v1=await view(),inV=L.every(e=>{const b=box(e);return b.l>=v1.l&&b.t>=v1.t&&b.r<=v1.r&&b.b<=v1.b});
 check("…all inside the view, near its top left (clear of the panels); the view did not move",inV&&Math.min(...L.map(e=>box(e).l))-v1.l<(v1.r-v1.l)/3&&Math.min(...L.map(e=>box(e).t))-v1.t<150&&JSON.stringify(v0)===JSON.stringify(v1),{v1,L:L.map(box)});
 const st=await ev(`(()=>{const els=${ED}.getSceneElements().filter(e=>e.customData&&e.customData.ai);const ids=new Set(els.filter(e=>e.type==='rectangle').map(e=>e.id));return {bound:els.filter(e=>e.type==='arrow').every(a=>a.startBinding&&a.endBinding&&ids.has(a.startBinding.elementId)&&ids.has(a.endBinding.elementId)),stroke:[...new Set(els.filter(e=>e.type!=='text').map(e=>e.strokeColor+'/'+e.strokeWidth+'/'+e.strokeStyle))]}})()`);
 const under=await ev(`(()=>{const s=${ED}.state,z=s.zoom.value,c=document.querySelector('#thought-canvas canvas.interactive').getBoundingClientRect();
   const els=${ED}.getSceneElements().filter(e=>e.customData&&e.customData.ai);const [x1,y1,x2,y2]=ExcalidrawLib.getCommonBounds(els);
   const r={l:c.left+(x1+s.scrollX)*z,t:c.top+(y1+s.scrollY)*z,r:c.left+(x2+s.scrollX)*z,b:c.top+(y2+s.scrollY)*z};
   const over=[...document.querySelectorAll('.th-tools, #thought-canvas .main-menu-trigger, #thought-canvas .App-menu__left')].map(e=>e.getBoundingClientRect()).filter(q=>q.width>0&&q.left<r.r&&r.l<q.right&&q.top<r.b&&r.t<q.bottom).length;
   return {r,over,panel:!!document.querySelector('#thought-canvas .App-menu__left')}})()`);
 check("…nothing of it under the toolbar, the menu or an open settings panel",under.over===0,under);
 check("…arrows bound to the boxes, default stroke",st.bound&&st.stroke.length===1&&st.stroke[0]==="#1e1e1e/2/solid",st);
 check("…all on the AI layer, one write run",L.length>0&&L.every(e=>e.ai&&e.run===run1)&&/^write-/.test(run1),L.map(e=>e.run));
 let a=await lastAns();
 check("chat confirms in one line, in Chinese",a&&a.text==="已写到画布：3 个步骤的流程",a);
 check("…with the model under it",a&&a.model===LABEL,a);
 check("…and stored with the answer",lastRow(pE).model===LABEL&&d1(`SELECT model FROM page_chats WHERE page_id=${pE} AND role='user' ORDER BY id DESC LIMIT 1`)[0].model===null,lastRow(pE));
 const ml=await ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')].pop();const m=a.querySelector('.th-model');const s=getComputedStyle(m);return {last:a.lastElementChild===m,fs:parseFloat(s.fontSize),lines:Math.round(m.getBoundingClientRect().height/parseFloat(s.lineHeight))}})()`);
 check("…the label is one small line at the end of the answer",ml.last&&ml.fs<=12&&ml.lines===1,ml);
 await saved();
 check("…saved to the server like any element",(await serverEls(pE)).filter(e=>!e.isDeleted&&e.customData&&e.customData.writeRun===run1).length===L.length);

 /* 3. one undo removes the whole write; redo brings it back */
 await ev(`document.querySelector('[aria-label="Undo"]').click();true`);await wait(800);
 check("one undo removes the whole write",(await ai()).length===0,(await ai()).length);
 await ev(`document.querySelector('[aria-label="Redo"]').click();true`);await wait(800);
 check("redo brings it back",(await ai()).length===L.length);
 await saved();

 /* 4. the AI toggle hides the written elements and shows them again */
 await A.clickOn('.th-tools [data-ai]');await wait(600);
 check("AI toggle hides the written elements",(await ai()).length===0);
 await wait(2500);
 check("…never deleted on the server",(await serverEls(pE)).filter(e=>!e.isDeleted&&e.customData&&e.customData.writeRun===run1).length===L.length);
 await A.clickOn('.th-tools [data-ai]');await wait(600);
 check("…and shows them again",(await ai()).length===L.length);

 /* 5. a plain question writes nothing */
 const n5=(await ev(editor)).length;
 await say("What is on this page?");await settled();await wait(1200);
 a=await lastAns();
 check("a plain question is answered in the chat only",(await ev(editor)).length===n5&&a.text&&!/^(已写到|Written)/.test(a.text),[n5,a]);
 check("…with the model under it",a.model===LABEL,a);

 /* 6. a second session: the elements, and the same labels */
 const [Bp,evB]=await setup(b2,"ADMINTOKEN");
 await openOn(Bp,evB,pE);await wait(800);
 const LB=await ai(evB);
 check("a second session sees the written elements",LB.length===L.length&&LB.every(e=>e.run===run1),[LB.length,L.length]);
 const labelsB=await evB(`[...document.querySelectorAll('#msgs .m.ai')].map(m=>m.querySelector('.th-model')?.textContent||'')`);
 check("…and the same labels: none on the old turn, the model on the new ones",labelsB.length===3&&labelsB[0]===""&&labelsB[1]===LABEL&&labelsB[2]===LABEL,labelsB);

 /* 7. a page with strokes: placed to the right, nothing of mine moved or covered */
 await open(pS);
 await stroke(0.3,0.35);await stroke(0.35,0.55);await saved();
 const mine0=await mineNow();
 await say("write this on the page");await settled();await wait(800);
 L=await ai();
 const mb=mine0.map(box),M={r:Math.max(...mb.map(b=>b.r)),t:Math.min(...mb.map(b=>b.t))};
 check("page with strokes: lines written, in English",L.length===2&&L.every(e=>e.type==="text"&&e.ff===2)&&/Written to the page: two lines/.test((await lastAns()).text),[L.map(e=>e.text),await lastAns()]);
 check("…to the right of everything, top-aligned, overlapping nothing",L.every(e=>box(e).l>M.r)&&Math.abs(Math.min(...L.map(e=>box(e).t))-M.t)<2&&!L.some(e=>mb.some(b=>overlap(box(e),b))),{M,L:L.map(box)});
 check("…my strokes unchanged",sig(await mineNow())===sig(mine0));
 const first=L.map(box);
 await say("draw a box for each step: A -> B");await settled();await wait(800);
 const L2=(await ai()).filter(e=>!L.some(x=>x.id===e.id));
 check("a second write adds to the first, overlapping nothing, the first kept",L2.filter(e=>e.type==="rectangle").length===2&&(await ai()).length===L.length+L2.length&&!L2.some(e=>[...mb,...first].some(b=>overlap(box(e),b))),{first,L2:L2.map(box)});
 check("…my strokes still unchanged",sig(await mineNow())===sig(mine0));

 /* 8. an unclear request: answered, offered in one line; a yes writes it */
 const n8=(await ev(editor)).length;
 await say("OFFER how would I note this?");await settled();await wait(800);
 a=await lastAns();
 check("unclear: answered in chat, ends with the one-line offer, nothing written",/Put this on the page\?$/.test(a.text)&&(await ev(editor)).length===n8,a);
 await say("yes");await settled();await wait(800);
 a=await lastAns();
 check("…a yes writes it",(await ev(editor)).length>n8&&/^Written to the page/.test(a.text)&&a.model===LABEL,a);

 /* 9. a tidy after writes keeps them */
 const writesBefore=(await ai()).length;
 await say("tidy up");await settled();await wait(800);
 const after=await ai();
 check("a tidy keeps the writes and adds its own run",after.filter(e=>e.run).length===writesBefore&&after.some(e=>e.trun),after.map(e=>e.run||e.trun));
 check("…the tidy answer carries the model too",(await lastAns()).model===LABEL&&lastRow(pS).model===LABEL);

 /* 10. quota and failure */
 const n10=(await ev(editor)).length;
 await say("draw a QUOTA box");await settled();await wait(500);
 const fail=await ev(`[...document.querySelectorAll('#msgs .th-fail')].pop()?.textContent`);
 check("quota used up: said plainly, nothing written",fail==="Today's free allowance is used up. It comes back tomorrow."&&(await ev(editor)).length===n10,fail);
 const [s0,nothing]=await api("POST",`/pages/${pE}/chat`,{text:"draw NOTHING here",scene_version:1,empty:true,texts:[]});
 check("server: nothing to write is said, and writes nothing",s0===200&&nothing.write===null&&/nothing was written/.test(nothing.turns[1].text)&&nothing.turns[1].model===LABEL,nothing);
 /* 11. declines: nothing placed, one line in chat, never "已写到画布" */
 const [,np]=await api("POST",`/topics/${(await api("GET","/tree"))[1].topics[0].id}/pages`);const pD=np.page.id;await wait(5500);
 await open(pD);
 await say("画一只浣熊");await settled();await wait(1000);
 a=await lastAns();
 check("decline: nothing written to the canvas",(await ev(editor)).length===0,(await ev(editor)).length);
 check("…the chat says in one line what it can do, without 已写到画布",a.text==="我现在只会写文字、画框和箭头，画不了图画"&&!/已写到画布/.test(a.text)&&a.model===LABEL,a);
 await say("draw DECLINE here");await settled();await wait(800);
 a=await lastAns();
 check("decline in English: one line in English, nothing written",a.text==="I can only write text and draw boxes and arrows, not pictures."&&(await ev(editor)).length===0,a);
 await say("画 APOLOGY");await settled();await wait(800);
 a=await lastAns();
 check("an apology returned as content is not placed; the chat declines instead",(await ev(editor)).length===0&&a.text==="我现在只会写文字、画框和箭头，画不了图画"&&!/已写到画布|抱歉/.test(a.text),a);
 await say("draw ASCII raccoon");await settled();await wait(800);
 a=await lastAns();
 check("ASCII art returned as content is not placed",(await ev(editor)).length===0&&a.text==="For now I can only write text and draw boxes and arrows, not pictures."&&!/Written/.test(a.text),a);
 await saved();
 check("…and nothing reached the server's copy of the page",(await serverEls(pD)).filter(e=>!e.isDeleted).length===0);
 await say("画一个 A → B → C 的流程");await settled();await wait(800);
 check("a normal A → B → C request still writes",(await ai()).filter(e=>e.type==="rectangle").length===3&&/^已写到画布/.test((await lastAns()).text),await lastAns());
 await A.shot(`${SP}/write-canvas.png`);
 check("no page errors",(await ev(`window.__errs`)).length===0&&(await evB(`window.__errs`)).length===0,[await ev(`window.__errs`),await evB(`window.__errs`)]);
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
