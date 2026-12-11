import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-tidy1",pb=SP+"/chrome-prof-tidy2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
/* LOCAL dev store only */
const d1=(sql)=>JSON.parse(execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",sql],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString())[0].results;
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
/* Test-only, read-only: the editor as it is on this device, found through React's tree. */
const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
const editor=`(()=>{const a=${ED};return a.getSceneElementsIncludingDeleted().filter(e=>!e.isDeleted).map(e=>({bb:ExcalidrawLib.getCommonBounds([e]),id:e.id,type:e.type,x:e.x,y:e.y,w:e.width,h:e.height,v:e.version,text:e.text,ff:e.fontFamily,ai:!!(e.customData&&e.customData.ai),run:e.customData&&e.customData.tidyRun,cont:e.containerId||null,pts:e.points?e.points.length:0}))})()`;
const serverEls=async pid=>(await api("GET",`/pages/${pid}`))[1].scene.elements;
const box=(e)=>({l:e.bb[0],t:e.bb[1],r:e.bb[2],b:e.bb[3]});
const overlap=(a,b)=>a.l<b.r&&b.l<a.r&&a.t<b.b&&b.t<a.b;
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const topic=t.topics[0].id;
 const pZH=t.pages[0].id;const pEN=(await api("POST",`/topics/${topic}/pages`))[1].page.id;const pQ=(await api("POST",`/topics/${topic}/pages`))[1].page.id;
 const setup=async(b,tok)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=${tok}`);await wait(1200);await ev(errs);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1000);
  return [p,ev]};
 const [A,ev]=await setup(b1,"ADMINTOKEN");
 const open=async(pid)=>{await until(()=>ev(`!!document.querySelector('[data-page="${pid}"]')`),15000);if((await ev(`document.querySelector('.th-page.th-on').dataset.page`))!==String(pid)){await A.clickOn(`[data-page="${pid}"]`);await wait(1500)}};
 await open(pZH);
 const cv=await ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const X=f=>cv.x+cv.w*f,Y=f=>cv.y+cv.h*f;
 const write=async(word,fx,fy)=>{await A.clickOn('.th-tools [data-tool="text"]');await wait(250);await A.click(X(fx),Y(fy));await wait(350);await A.type(word);await wait(200);await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(800)};
 const stroke=async(fx,fy)=>{const x=X(fx),y=Y(fy);await A.mouse("mouseMoved",x,y,{buttons:0});await A.mouse("mousePressed",x,y,{buttons:1,clickCount:1});for(let i=1;i<=14;i++){await A.mouse("mouseMoved",x+i*10,y+Math.sin(i/2)*20,{buttons:1});await wait(12)}await A.mouse("mouseReleased",x+140,y,{buttons:0,clickCount:1});await wait(300)};
 const say=async text=>{await wait(3200);await ev(`(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`)};
 const settled=()=>until(async()=>!(await ev(`!!document.querySelector('#msgs .wait')`)),12000);
 const lastAi=()=>ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')];return a.length?a[a.length-1].textContent:''})()`);
 const ai=async()=>(await ev(editor)).filter(e=>e.ai);
 const mineNow=async()=>(await ev(editor)).filter(e=>!e.ai);
 const sig=els=>JSON.stringify(els.map(e=>[e.id,e.v,e.x,e.y,e.w,e.h,e.pts]).sort());
 const shape=els=>JSON.stringify(els.map(e=>[e.id,e.x,e.y,e.w,e.h,e.pts,e.text||""]).sort());
 const saved=()=>wait(2500);

 /* 1. a Chinese reading: listed, numbered, nothing written until 确认 */
 await stroke(0.25,0.35);await stroke(0.3,0.5);await write("ZH",0.35,0.65);await saved();
 const mine0=await mineNow();
 check("setup: my strokes and text are on the page",mine0.filter(e=>e.type==="freedraw").length===2&&mine0.some(e=>e.type==="text"),mine0.map(e=>e.type));
 await say("整理一下");await settled();
 let a=await lastAi();
 check("整理一下: the reading is listed, numbered, an unreadable line marked, with the 确认 hint",/1\. 预算会议 第\d+次/.test(a)&&/2\. （看不清）/.test(a)&&/3\. 下周 review budget/.test(a)&&/确认/.test(a)&&/改正/.test(a),a);
 check("…typed text the model read back (ZH) is not listed as handwriting",!/4\./.test(a)&&!/\bZH\b/.test(a),a);
 await wait(1500);
 check("…nothing written to the canvas yet",(await ai()).length===0,await ai());
 check("…nor on the server",(await serverEls(pZH)).filter(e=>e.customData&&e.customData.ai).length===0);
 check("…the reading waits on the server, no transcript yet",d1(`SELECT COUNT(*) n FROM page_tidy_pending WHERE page_id=${pZH}`)[0].n===1&&d1(`SELECT COUNT(*) n FROM page_transcripts`)[0].n===0);

 /* 2. 确认 writes it as read */
 await say("确认");await settled();await wait(800);
 let L=await ai();const run1=L[0]&&L[0].run;
 check("确认: written as read, unreadable as [看不清], in the Normal font",/^预算会议 第\d+次$/.test(L.filter(e=>e.type==="text")[0]?.text)&&JSON.stringify(L.filter(e=>e.type==="text").slice(1).map(e=>e.text))===JSON.stringify(["[看不清]","下周 review budget"])&&L.every(e=>e.ff===2),L);
 check("…every added element tagged AI and with one tidy run",L.length>0&&L.every(e=>e.ai&&e.run===run1),L.map(e=>e.run));
 let mine=await mineNow();
 check("…my strokes and text are unchanged (same ids, versions, places)",sig(mine)===sig(mine0),[sig(mine0),sig(mine)]);
 const mb=mine.map(box),M={l:Math.min(...mb.map(b=>b.l)),r:Math.max(...mb.map(b=>b.r)),t:Math.min(...mb.map(b=>b.t))};
 check("…placed to the right of everything, top-aligned, overlapping nothing of mine",L.every(e=>box(e).l>M.r)&&Math.abs(Math.min(...L.map(e=>box(e).t))-M.t)<2&&!L.some(e=>mb.some(b=>overlap(box(e),b))),{M,L:L.map(box)});
 check("…the chat says what was written",/已写入/.test(await lastAi()),await lastAi());
 const tr1=d1(`SELECT text,source FROM page_transcripts WHERE page_id=${pZH} ORDER BY id`);
 check("…kept as the page's transcript, source manual; nothing waits any more",tr1.length===1&&tr1[0].source==="manual"&&/预算会议 第\d+次/.test(tr1[0].text)&&d1(`SELECT COUNT(*) n FROM page_tidy_pending`)[0].n===0,tr1);
 await saved();
 check("…saved to the server like any element",(await serverEls(pZH)).filter(e=>!e.isDeleted&&e.customData&&e.customData.ai).length===L.length);

 /* 3. a second tidy, answered with corrected text: replaces the first, my text exactly */
 await say("整理一下");await settled();
 check("second tidy: asks again before writing",/1\. 预算会议 第\d+次/.test(await lastAi())&&(await ai()).every(e=>e.run===run1),await lastAi());
 const mine2=sig(await mineNow());
 const MYTEXT="1. 我的标题：预算  会议 2. Second line, exactly  as typed!";const MYLINES=["我的标题：预算  会议","Second line, exactly  as typed!"];
 await say(MYTEXT);await settled();await wait(800);
 L=await ai();const run2=L[0]&&L[0].run;
 check("corrected reply: my text written exactly, line for line",JSON.stringify(L.filter(e=>e.type==="text").map(e=>e.text))===JSON.stringify(MYLINES),L.map(e=>e.text));
 check("…it replaced the first run (only the new run is on the page)",run2&&run2!==run1&&L.every(e=>e.run===run2),L.map(e=>e.run));
 check("…my strokes still unchanged",sig(await mineNow())===mine2);
 const tr2=d1(`SELECT text,source FROM page_transcripts WHERE page_id=${pZH} ORDER BY id DESC LIMIT 1`)[0];
 check("…transcript is my text, source manual",tr2.text===MYLINES.join("\n")&&tr2.source==="manual",tr2);

 /* 4. one undo removes the whole run */
 await ev(`document.querySelector('[aria-label="Undo"]').click();true`);await wait(800);
 L=await ai();
 check("one undo: the whole second run is gone",!L.some(e=>e.run===run2),L.map(e=>e.run));
 const mU=await mineNow();
 check("…and the page is as before it (the first run back, my strokes where and as they were)",L.length>0&&L.every(e=>e.run===run1)&&shape(mU)===shape(mine0),[shape(mU),shape(mine0)]);
 console.log("INFO undo version bump on my elements:",sig(mU)!==mine2);
 await ev(`document.querySelector('[aria-label="Redo"]').click();true`);await wait(800);
 check("redo brings the second run back",(await ai()).every(e=>e.run===run2)&&(await ai()).length>0);
 await saved();

 /* 5. the AI layer toggle: hides and shows, never deletes, remembered here */
 check("the toolbar has the AI toggle, shown",await ev(`(()=>{const b=document.querySelector('.th-tools [data-ai]');return !!b&&b.getAttribute('aria-pressed')==='true'})()`));
 await A.clickOn('.th-tools [data-ai]');await wait(600);
 check("hide: the AI layer leaves the canvas",(await ai()).length===0&&(await mineNow()).length===mine0.length);
 check("…remembered on this device",await ev(`localStorage.getItem('shsf-thought-ai')==='0'`));
 await wait(2500);
 const sAfterHide=(await serverEls(pZH)).filter(e=>!e.isDeleted&&e.customData&&e.customData.tidyRun===run2);
 check("…never deleted: the server still has the run",sAfterHide.length>0,sAfterHide.length);
 await A.goto(`${B}/`);await wait(1500);await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')`),15000);await wait(1500);await ev(errs);
 check("after a reload it stays hidden, toggle shows it off",(await ai()).length===0&&await ev(`document.querySelector('.th-tools [data-ai]').getAttribute('aria-pressed')==='false'`));
 const [Bp,evB]=await setup(b2,"ADMINTOKEN");
 if((await evB(`document.querySelector('.th-page.th-on').dataset.page`))!==String(pZH)){await Bp.clickOn(`[data-page="${pZH}"]`);await wait(1500)}
 const LB=(await evB(editor)).filter(e=>e.ai);
 check("a second session sees the same AI elements",LB.length===sAfterHide.length&&LB.every(e=>e.run===run2),[LB.length,sAfterHide.length]);
 await A.clickOn('.th-tools [data-ai]');await wait(600);
 L=await ai();
 check("show: the AI layer is back, the same elements",L.length===sAfterHide.length&&L.every(e=>e.run===run2),L.length);
 check("…my strokes unchanged through hide and show",shape(await mineNow())===shape(mine0));

 /* 6. English only: written directly, then listed */
 await open(pEN);await stroke(0.25,0.3);await write("EN",0.3,0.5);await saved();
 const mineE=await mineNow();
 await say("tidy up");await settled();await wait(800);
 a=await lastAi();L=await ai();
 check("tidy up (English reading): written directly, then listed",/^Written to the page/.test(a)&&/1\. Budget meeting run/.test(a)&&/2\. Ship the draft/.test(a)&&/Box: Plan/.test(a)&&/Arrow: Plan → Ship \(then\)/.test(a),a);
 check("…typed text read back in another case (en) is left out",!/\d\. en\b/.test(a),a);
 check("…two lines, two boxes, one arrow, all AI",L.filter(e=>e.type==="text"&&!e.cont).length===2&&L.filter(e=>e.type==="rectangle").length===2&&L.filter(e=>e.type==="arrow").length===1&&L.every(e=>e.ai),L.map(e=>e.type+":"+(e.text||"")));
 const me=mineE.map(box),ME=Math.max(...me.map(b=>b.r));
 check("…to the right of my work, overlapping nothing",L.every(e=>box(e).l>ME)&&!L.some(e=>me.some(b=>overlap(box(e),b))),{ME,L:L.map(box)});
 await A.shot(`${SP}/tidy-en-canvas.png`);console.log("SHOT",`${SP}/tidy-en-canvas.png`);
 check("…nothing waits for confirmation; transcript source agent",d1(`SELECT COUNT(*) n FROM page_tidy_pending WHERE page_id=${pEN}`)[0].n===0&&d1(`SELECT source FROM page_transcripts WHERE page_id=${pEN}`)[0]?.source==="agent");

 /* 7. the free daily allowance used up: said plainly, in my language */
 const lastFail=()=>ev(`[...document.querySelectorAll('#msgs .th-fail')].pop()?.textContent`);
 await open(pQ);await write("QUOTA",0.4,0.4);await saved();
 await say("tidy up");await settled();
 check("tidy, quota used up (English): plain message",(await lastFail())==="Today's free allowance is used up. It comes back tomorrow.",await lastFail());
 await ev(`document.getElementById('q').value='';true`);
 await say("整理一下");await settled();
 check("tidy, quota used up (Chinese): 今天的免费额度用完了，明天恢复",(await lastFail())==="今天的免费额度用完了，明天恢复",await lastFail());
 await ev(`document.getElementById('q').value='';true`);
 await say("What does QUOTA mean?");await settled();
 check("chat answer, quota used up: plain message in English",(await lastFail())==="Today's free allowance is used up. It comes back tomorrow.",await lastFail());
 await ev(`document.getElementById('q').value='';true`);
 await say("this will FAIL");await settled();
 check("other failures keep the short message",(await lastFail())==="Not answered. Your message is back in the box to send again.",await lastFail());
 await ev(`document.getElementById('q').value='';true`);
 /* background summary: leaving a changed page reads it; the quota line shows on that page (a fresh one, no chat yet) */
 const pQ2=(await api("POST",`/topics/${topic}/pages`))[1].page.id;
 await open(pQ2);await write("QUOTA",0.4,0.4);await stroke(0.5,0.6);await wait(1500);
 await ev(`window.__sumRes=[];const f0=window.fetch;window.fetch=async(u,o)=>{const r=await f0(u,o);if(String(u).includes('/summary')&&o&&o.method==='POST')window.__sumRes.push(r.status);return r};true`);
 await open(pZH);await until(async()=>(await ev(`window.__sumRes.length`))>0,8000);await wait(500);await open(pQ2);await wait(1500);
 const qn=await ev(`[...document.querySelectorAll('#msgs .th-quota')].map(m=>m.textContent)`);
 check("background summary, quota used up: said in the chat (no chat yet, so this device's language: English)",qn.length===1&&qn[0]==="Today's free allowance is used up. It comes back tomorrow.",qn);
 check("no page errors",(await ev(`window.__errs`)).length===0&&(await evB(`window.__errs`)).length===0,[await ev(`window.__errs`),await evB(`window.__errs`)]);
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
