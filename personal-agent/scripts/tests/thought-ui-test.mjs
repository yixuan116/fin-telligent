import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-t1",pb=SP+"/chrome-prof-t2",px=SP+"/chrome-prof-t3";[pa,pb,px].forEach(d=>rmSync(d,{recursive:true,force:true}));
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
const server=async()=>{const r=await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"});const ck=r.headers.get("set-cookie").split(";")[0];const h=await (await fetch(B+"/api/thought",{headers:{cookie:ck}})).json();return (await (await fetch(B+`/api/thought/pages/${h.page.id}`,{headers:{cookie:ck}})).json()).scene};
const live=s=>s.elements.filter(e=>!e.isDeleted);
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
async function open(p,ev){
 await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);
}
const canvasBox=ev=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive')||[...document.querySelectorAll('#thought-canvas canvas')].pop();const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
async function stroke(p,box,dx,dy,extra={}){
 const x0=box.x+box.w*dx,y0=box.y+box.h*dy;
 await p.mouse("mouseMoved",x0,y0,{buttons:0,...extra});
 await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1,...extra});
 for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x0+i*9,y0+Math.sin(i/2)*18,{buttons:1,...extra,...(extra.force!=null?{force:Math.min(1,0.2+i*0.06)}:{})});await wait(12)}
 await p.mouse("mouseReleased",x0+108,y0,{buttons:0,clickCount:1,...extra});
}
try{
 const p=await b1.page("about:blank"),ev=mk(p);
 await open(p,ev);
 const tabs=await ev(`[...document.querySelectorAll('#tabs .tab')].map(t=>t.textContent)`);
 check("tab added last; existing tabs keep their order",tabs[tabs.length-1]==="🚂 Train of Thought"&&tabs[tabs.length-2]==="🏹 Sweet Spot"&&tabs[0]==="Calendar",tabs);
 check("Excalidraw not loaded until opened",await ev(`!window.ExcalidrawLib`));
 await p.clickOn('[data-thought]');
 for(let i=0;i<60&&!(await ev(`!!document.querySelector('#thought-canvas .excalidraw canvas')`));i++)await wait(250);
 await wait(800);
 check("canvas opens: Excalidraw mounted",await ev(`!!document.querySelector('#thought-canvas .excalidraw')`));
 check("fills the area above the dock; dock unchanged",await ev(`(()=>{const b=document.querySelector('#thought-canvas').getBoundingClientRect(),d=document.querySelector('#dock').getBoundingClientRect(),t=document.querySelector('.top').getBoundingClientRect();const tk=document.querySelector('#ticker');const above=tk&&getComputedStyle(tk).display!=='none'?tk.getBoundingClientRect().bottom:t.bottom;return Math.abs(b.bottom-d.top)<=1&&Math.abs(b.top-above)<=1&&b.height>300&&getComputedStyle(document.querySelector('#dock')).display!=='none'})()`));
 check("default tool: freehand draw",await ev(`!!document.querySelector('[data-testid="toolbar-freedraw"]:checked, [data-testid="toolbar-freedraw"] input:checked, input[data-testid="toolbar-freedraw"][checked]')||document.querySelector('.ToolIcon_type_radio[data-testid="toolbar-freedraw"]')?.checked===true`));
 check("kept: tools, undo/redo, zoom, eraser",await ev(`!!document.querySelector('[data-testid="toolbar-eraser"]')&&!!document.querySelector('[aria-label="Undo"],[data-testid="button-undo"]')&&!!document.querySelector('[aria-label="Redo"],[data-testid="button-redo"]')&&!!document.querySelector('[aria-label="Zoom in"],.zoom-in-button')`));
 check("hidden: library and help buttons, hints, welcome",await ev(`(()=>{const vis=s=>[...document.querySelectorAll('#thought-canvas '+s)].some(e=>e.getClientRects().length&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden');return !vis('.default-sidebar-trigger')&&!vis('.sidebar-trigger')&&!vis('.help-icon')&&!vis('.HintViewer')&&!vis('.welcome-screen-center')})()`));
 await p.clickOn('[data-testid="main-menu-trigger"]');await wait(400);
 const menu=await ev(`[...document.querySelectorAll('.dropdown-menu-item, .dropdown-menu .dropdown-menu-item-base')].map(e=>e.textContent.trim()).filter(Boolean)`);
 check("menu: no library, collaboration, export, socials or help",menu.length>0&&!menu.some(t=>/library|collab|export|save|open|github|twitter|discord|help|follow/i.test(t)),menu);
 await p.clickOn('[data-testid="main-menu-trigger"]');await wait(300);
 check("menu closed, still on freehand",await ev(`!document.querySelector('.dropdown-menu')&&document.querySelector('[data-testid="toolbar-freedraw"]').checked===true`));
 const before=live(await server()).length;
 // mouse stroke
 const box=await canvasBox(ev);
 await stroke(p,box,0.3,0.4);await wait(300);
 check("drawing keeps the change on this device at once (IndexedDB)",await ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(g.result.some(x=>x.elements&&x.elements.filter(e=>!e.isDeleted).length>=${before+1}))}})`));
 await wait(1100);
 check("autosave ~1s later; quiet Saved appears",await ev(`document.querySelector('.th-saved').textContent==='Saved'&&document.querySelector('.th-saved').classList.contains('on')`));
 let s=await server();
 check("server has the stroke",live(s).length===before+1&&live(s).some(e=>e.type==="freedraw"),live(s).length);
 await wait(2200);
 check("Saved fades",await ev(`!document.querySelector('.th-saved').classList.contains('on')`));
 // pen stroke with pressure
 await stroke(p,box,0.3,0.6,{pointerType:"pen",force:0.3});await wait(2800);
 s=await server();
 const pen=live(s).filter(e=>e.type==="freedraw").pop();
 check("Pencil draws with real pressure",live(s).length===before+2&&pen.simulatePressure===false&&new Set(pen.pressures.map(x=>x.toFixed(2))).size>2,{n:live(s).length,sim:pen&&pen.simulatePressure,pr:pen&&pen.pressures.slice(0,6)});
 check("the Pencil turns pen mode on and it is remembered here",await ev(`localStorage.getItem('shsf-thought-pen')==='1'`));
 await stroke(p,box,0.55,0.35);await wait(2800);
 check("a mouse still draws after the Pencil",live(await server()).length===before+3,live(await server()).length);
 await p.shot(SP+"/thought-desk.png");
 // save fails: kept and retried
 await ev(`(()=>{const of=window.fetch;window.__fail=true;window.fetch=(u,o)=>window.__fail&&String(u).includes('/api/thought/pages')&&o&&o.method==='PUT'?Promise.reject(new TypeError('offline')):of(u,o);return true})()`);
 await stroke(p,box,0.6,0.6);await wait(2800);
 check("failed save: quiet note, copy kept on device",await ev(`document.querySelector('.th-saved').textContent.startsWith('Not saved yet')`)&&live(await server()).length===before+3);
 await ev(`window.__fail=false;true`);await wait(4500);
 check("retry saves it once the server answers",live(await server()).length===before+4);
 // hand-off: device B draws, A comes back
 const q=await b2.page("about:blank"),ev2=mk(q);
 await open(q,ev2);await q.clickOn('[data-thought]');
 for(let i=0;i<60&&!(await ev2(`!!document.querySelector('#thought-canvas .excalidraw canvas')`));i++)await wait(250);
 await wait(1200);
 check("device B opens the server's page",(await ev2(`document.querySelectorAll('#thought-canvas canvas').length>0`)));
 const box2=await canvasBox(ev2);
 await stroke(q,box2,0.5,0.75);await wait(2800);
 check("device B's stroke saved",live(await server()).length===before+5);
 // A draws (unsaved) and immediately regains focus: push first, then load B's
 await stroke(p,box,0.7,0.3);
 await ev(`document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));true`);await wait(2500);
 s=await server();
 check("focus: A's unsaved stroke pushed first, both kept",live(s).length===before+6,live(s).length);
 const cntA=await ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(g.result[0].elements.filter(e=>!e.isDeleted).length)}})`);
 check("...then A loads the newer server copy (has B's stroke)",cntA===before+6,cntA);
 await ev2(`window.dispatchEvent(new Event('focus'));true`);await wait(2000);
 await q.shot(SP+"/thought-deviceB.png");
 // reload keeps everything
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 for(let i=0;i<60&&!(await ev(`!!document.querySelector('#thought-canvas .excalidraw canvas')`));i++)await wait(250);
 await wait(800);
 check("reload: opens on Train of Thought again",await ev(`document.body.classList.contains('thought-open')&&document.querySelector('[data-thought]').getAttribute('aria-selected')==='true'`));
 // switching tabs
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(600);
 check("Calendar closes it and renders",await ev(`!document.body.classList.contains('thought-open')&&document.querySelectorAll('#canvas .day').length>=28&&document.querySelector('[data-thought]').getAttribute('aria-selected')==='false'`));
 await p.clickOn('[data-pipe]');await wait(900);
 check("Sweet Spot opens normally",await ev(`document.body.classList.contains('pipe-open')&&!document.body.classList.contains('thought-open')&&!!document.querySelector('#pipe-canvas .pp')`));
 await p.clickOn('[data-thought]');await wait(900);
 check("Train of Thought closes Sweet Spot",await ev(`document.body.classList.contains('thought-open')&&!document.body.classList.contains('pipe-open')&&getComputedStyle(document.querySelector('#pipe-canvas')).display==='none'`));
 check("shared state untouched by drawing",await ev(`fetch('/api/state').then(r=>r.json()).then(d=>!JSON.stringify(d.state).includes('freedraw'))`));
 await p.emulate({width:820,height:1180,dpr:2,mobile:true});await wait(800);await ev(`dispatchEvent(new Event('resize'));true`);await wait(500);
 check("iPad size: canvas fills above dock, no sideways overflow",await ev(`(()=>{const b=document.querySelector('#thought-canvas').getBoundingClientRect(),d=document.querySelector('#dock').getBoundingClientRect();return Math.abs(b.bottom-d.top)<=1&&b.height>300&&document.documentElement.scrollWidth<=820})()`));
 await p.shot(SP+"/thought-ipad.png");
 check("no page errors (A)",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
 check("no page errors (B)",(await ev2(`window.__errs`)).length===0,await ev2(`window.__errs`));
}finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
// alex-phone: the tab is open to Alex; Sweet Spot is not
const b3=await launch(px,{size:"1280,900"}),b4=await launch(pa,{size:"1280,900"});
try{const p=await b3.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(2000);await ev(errs);
 check("alex-phone: sees the 🚂 tab, not Sweet Spot",await ev(`!!document.querySelector('[data-thought]')&&!document.querySelector('[data-pipe]')&&!document.querySelector('#pipe-canvas .pp')`));
 check("alex-phone: API from the page: /api/thought 200, /api/pipeline blocked (404)",JSON.stringify(await ev(`Promise.all([fetch('/api/thought').then(r=>r.status),fetch('/api/pipeline').then(r=>r.status)])`))==="[200,404]");
 const q=await b4.page("about:blank"),evq=mk(q);await q.emulate({width:1280,height:900,dpr:1,mobile:false});
 await q.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await evq(errs);
 for(const [pg,e] of [[p,ev],[q,evq]]){if(!(await e(`document.body.classList.contains('thought-open')`)))await pg.clickOn('[data-thought]');for(let i=0;i<60&&!(await e(`!!document.querySelector('#thought-canvas canvas.static')`));i++)await wait(250);}
 await wait(1500);
 check("alex-phone: Excalidraw opens on the same page",await ev(`!!document.querySelector('#thought-canvas .excalidraw')`));
 const ink=e=>e(`(()=>{const c=document.querySelector('#thought-canvas canvas.static');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&d[i]<90&&d[i+1]<90&&d[i+2]<90)n++;return n})()`);
 const count=ink;const seen0=await ink(evq);
 const box=await canvasBox(ev);
 await stroke(p,box,0.4,0.5);
 const t0=Date.now();let seenAt=0;
 while(Date.now()-t0<12000){if((await count(evq))>seen0+30){seenAt=Date.now()-t0;break}await wait(250)}
 check("a stroke from alex-phone shows in the yixuan session within ~10 s",seenAt>0&&seenAt<=10500,{seenAt,seen0});
 check("no page errors (alex-phone, yixuan)",(await ev(`window.__errs`)).length===0&&(await evq(`window.__errs`)).length===0,[await ev(`window.__errs`),await evq(`window.__errs`)]);
}finally{await b3.close();await b4.close();[px,pa].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
