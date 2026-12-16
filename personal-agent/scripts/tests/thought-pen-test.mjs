import { launch } from "../cdp.mjs";
import { rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-pen";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie()}});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const pdRec=`window.__pd=[];{const o=TouchEvent.prototype.preventDefault;TouchEvent.prototype.preventDefault=function(){o.call(this);__pd.push({t:this.type,tag:this.target&&this.target.tagName,id:this.target&&this.target.id,ok:this.defaultPrevented})}}true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await wait(250)}return false};
const b=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const pid=t.pages[0].id;
 const live=async()=>(await api("GET",`/pages/${pid}`))[1].scene.elements.filter(e=>!e.isDeleted);
 const p=await b.page("about:blank"),ev=mk(p);
 await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(`localStorage.removeItem('shsf-thought-pen');localStorage.setItem('shsf-thought-list','0');true`);
 const openUp=async()=>{await p.goto(`${B}/`);await wait(1500);await ev(errs);await ev(pdRec);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(1200);};
 await openUp();
 const cb=await ev(`(()=>{const r=document.querySelector('#thought-canvas canvas.interactive').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const X=f=>cb.x+cb.w*f,Y=f=>cb.y+cb.h*f;
 const port=readFileSync(pa+"/DevToolsActivePort","utf8").split("\n")[0];
 let tws,tid=0;const tw=new Map();
 const conn=async()=>{if(tws)tws.close();const tgt=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==="page"&&t.url.startsWith(B));
  tws=new WebSocket(tgt.webSocketDebuggerUrl);await new Promise(r=>tws.onopen=r);tws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&tw.has(d.id)){tw.get(d.id)(d);tw.delete(d.id)}}};
 const cdp=(method,params={})=>new Promise(r=>{const id=++tid;tw.set(id,r);tws.send(JSON.stringify({id,method,params}))});
 const touch=(type,pts)=>new Promise(r=>{const id=++tid;tw.set(id,r);tws.send(JSON.stringify({id,method:"Input.dispatchTouchEvent",params:{type,touchPoints:pts}}))});
 const finger=async(fx,fy)=>{const x=X(fx),y=Y(fy);await touch("touchStart",[{x,y,radiusX:8,radiusY:8,force:0.5,id:1}]);
  for(let i=1;i<=16;i++){await touch("touchMove",[{x:x+i*9,y:y+i*4,radiusX:8,radiusY:8,force:0.5,id:1}]);await wait(16)}await touch("touchEnd",[]);};
 const pinch=async()=>{const x=X(0.5),y=Y(0.5);await touch("touchStart",[{x:x-40,y,id:1},{x:x+40,y,id:2}]);
  for(let i=1;i<=12;i++){await touch("touchMove",[{x:x-40-i*8,y,id:1},{x:x+40+i*8,y,id:2}]);await wait(16)}await touch("touchEnd",[]);};
 const pen=async(fx,fy)=>{const x=X(fx),y=Y(fy),o={pointerType:"pen"};await p.mouse("mouseMoved",x,y,{buttons:0,...o});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:1,...o,force:0.4});
  for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x+i*9,y+Math.sin(i/2)*18,{buttons:1,...o,force:0.5});await wait(12)}await p.mouse("mouseReleased",x+108,y,{buttons:0,clickCount:1,...o});};
 const mouse=async(fx,fy)=>{const x=X(fx),y=Y(fy);await p.mouse("mouseMoved",x,y,{buttons:0});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:1});
  for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x+i*9,y+Math.sin(i/2)*18,{buttons:1});await wait(12)}await p.mouse("mouseReleased",x+108,y,{buttons:0,clickCount:1});};
 await conn();
 let n=(await live()).length;
 /* Scribble: the canvas container holds non-passive touchstart and touchmove listeners */
 {const o=(await cdp("Runtime.evaluate",{expression:"document.querySelector('.th-board')"})).result.result.objectId;
  const ls=(await cdp("DOMDebugger.getEventListeners",{objectId:o})).result.listeners;
  const has=t=>ls.some(l=>l.type===t&&l.passive===false);
  check("Scribble: the canvas container has non-passive touchstart and touchmove listeners",has("touchstart")&&has("touchmove"),ls.map(l=>l.type+":"+l.passive));}
 const prevented=()=>ev(`(()=>{const c=__pd.filter(x=>x.tag==='CANVAS'&&x.ok);__pd.length=0;return {s:c.some(x=>x.t==='touchstart'),m:c.some(x=>x.t==='touchmove')}})()`);
 const tapOn=async(sel)=>{const r=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  if(!r)return null;await ev(`__pd.length=0;true`);await touch("touchStart",[{x:r.x,y:r.y,radiusX:6,radiusY:6,force:0.5,id:9}]);await touch("touchMove",[{x:r.x+2,y:r.y,radiusX:6,radiusY:6,force:0.5,id:9}]);await touch("touchEnd",[]);await wait(200);
  return ev(`(()=>{const a=__pd.slice();__pd.length=0;return a})()`);};
 check("starts with pen mode off on a new device",await ev(`localStorage.getItem('shsf-thought-pen')===null`));
 /* mouse clicks leave no dots */
 const click=async(fx,fy,{dx=0,hold=0,cc=1}={})=>{const x=X(fx),y=Y(fy);await p.mouse("mouseMoved",x,y,{buttons:0});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:cc});
  if(dx)await p.mouse("mouseMoved",x+dx,y+dx/2,{buttons:1});if(hold)await wait(hold);await p.mouse("mouseReleased",x+dx,y+dx/2,{buttons:0,clickCount:cc});};
 await click(0.2,0.2);await wait(300);await click(0.22,0.2,{dx:2});await wait(300);
 await click(0.24,0.2);await click(0.24,0.2,{cc:2});await wait(2800);
 check("mouse clicks, a 2 px wobble and a double-click add nothing",(await live()).length===n,(await live()).length);
 check("...not even on this device's own copy",await ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(g.result.every(x=>!x.elements||x.elements.filter(e=>!e.isDeleted).length===${n}))}})`));
 await click(0.26,0.2,{hold:450});await wait(2800);
 check("a mouse press held still past 250 ms is kept as a dot",(await live()).length===n+1&&(await live()).pop().type==="freedraw");n++;
 await click(0.28,0.2,{dx:12});await wait(2800);
 check("a quick short mouse stroke (12 px) is kept",(await live()).length===n+1);n++;
 {const x=X(0.3),y=Y(0.2);await touch("touchStart",[{x,y,radiusX:8,radiusY:8,force:0.5,id:1}]);await touch("touchEnd",[]);}await wait(2800);
 check("a finger tap leaves its dot",(await live()).length===n+1);n++;
 await finger(0.3,0.3);await wait(2800);
 check("before any pencil: a finger draws",(await live()).length===n+1,(await live()).length);n++;
 {const c=await prevented();check("Scribble: a touch on the canvas is default-prevented at touchstart and touchmove",c.s&&c.m,c);}
 await mouse(0.3,0.5);await wait(2800);
 check("a mouse draws",(await live()).length===n+1);n++;
 {const x=X(0.45),y=Y(0.7),o={pointerType:"pen"};await p.mouse("mouseMoved",x,y,{buttons:0,...o});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:1,...o,force:0.5});await p.mouse("mouseReleased",x,y,{buttons:0,clickCount:1,...o});}await wait(2800);
 check("a pencil tap leaves its dot",(await live()).length===n+1);n++;
 await pen(0.3,0.7);await wait(2800);
 check("the pencil draws",(await live()).length===n+1);n++;
 check("the pencil turns pen mode on, remembered on this device",await ev(`localStorage.getItem('shsf-thought-pen')==='1'`));
 const bg0=await ev(`document.querySelector('#thought-canvas canvas.static').toDataURL().length`);
 await ev(`__pd.length=0;true`);await finger(0.55,0.3);await wait(2800);
 check("after the pencil: a finger drag draws nothing",(await live()).length===n,(await live()).length);
 {const c=await prevented();check("Scribble: in pen mode, a finger on the canvas is still default-prevented (touchstart and touchmove)",c.s&&c.m,c);}
 await pinch();await wait(2800);
 check("a two-finger pinch draws nothing",(await live()).length===n,(await live()).length);
 await pen(0.55,0.6);await wait(2800);
 check("the pencil still draws",(await live()).length===n+1);n++;
 await mouse(0.55,0.8);await wait(2800);
 check("a mouse still draws in pen mode",(await live()).length===n+1);n++;
 /* one finger pans with any tool; two fingers pinch-zoom; the tool stays */
 const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
 const view=()=>ev(`(()=>{const a=${ED},s=a.state,els=a.scene.getNonDeletedElements();return {sx:s.scrollX,sy:s.scrollY,z:s.zoom.value,tool:s.activeTool.type,sel:Object.keys(s.selectedElementIds||{}).length,n:els.length,geo:els.map(e=>[e.id,e.x,e.y,e.width,e.height].join()).join('|')}})()`);
 for(const tool of ["freedraw","eraser","selection","rectangle","text"]){
  await p.clickOn(`.th-tools [data-tool="${tool}"]`);await wait(300);
  const a=await view();
  /* the drag starts on the strokes drawn above, so an eraser or select would hit them */
  await finger(0.28,0.5);await wait(400);
  const z=await view();
  check(`${tool}: a one-finger drag pans (scrollX and scrollY change by the drag / zoom)`,Math.abs(z.sx-a.sx-144/a.z)<2&&Math.abs(z.sy-a.sy-64/a.z)<2,[a.sx,z.sx,a.sy,z.sy,a.z]);
  check(`${tool}: …adds, erases, moves and selects nothing`,z.n===a.n&&z.geo===a.geo&&z.sel===0,[a.n,z.n,z.sel]);
  check(`${tool}: …and the tool is still ${tool}`,z.tool===tool,z.tool);
  await p.key("Escape");
 }
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(300);
 {const a=await view();await pinch();await wait(400);const z=await view();
  check("a two-finger pinch zooms in",z.z>a.z*1.3,[a.z,z.z]);
  check("…adds nothing and keeps the tool",z.n===a.n&&z.tool==="freedraw",[a.n,z.n,z.tool]);
  await ev(`(${ED}).setState({zoom:{value:1}});true`);}
 await wait(2800);
 check("panning saved no element",(await live()).length===n,(await live()).length);
 await pen(0.4,0.4);await wait(2800);
 check("after panning, the pencil still draws",(await live()).length===n+1);n++;
 await mouse(0.4,0.6);await wait(2800);
 check("after panning, a mouse still draws",(await live()).length===n+1);n++;
 await openUp();await conn();
 check("reload: pen mode remembered",await ev(`localStorage.getItem('shsf-thought-pen')==='1'`));
 await finger(0.7,0.4);await wait(2800);
 check("reload: a finger pans straight away, draws nothing",(await live()).length===n,(await live()).length);
 await pen(0.7,0.6);await wait(2800);
 check("reload: the pencil draws",(await live()).length===n+1);n++;
 /* a palm lands and moves while the pen is down: no element of its own, and the pen's stroke is not pulled toward it */
 const strokes=()=>api("GET",`/pages/${pid}`).then(([,j])=>j.scene.elements.filter(e=>!e.isDeleted&&e.type==="freedraw"));
 {const x=X(0.25),y=Y(0.85),o={pointerType:"pen"};const px=X(0.8),py=Y(0.3);
  await p.mouse("mouseMoved",x,y,{buttons:0,...o});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:1,...o,force:0.4});
  for(let i=1;i<=5;i++){await p.mouse("mouseMoved",x+i*9,y,{buttons:1,...o,force:0.5});await wait(12)}
  await touch("touchStart",[{x:px,y:py,radiusX:30,radiusY:30,force:0.3,id:7}]);
  for(let i=1;i<=8;i++){await touch("touchMove",[{x:px+i*6,y:py+i*3,radiusX:30,radiusY:30,force:0.3,id:7}]);await p.mouse("mouseMoved",x+45+i*6,y,{buttons:1,...o,force:0.5});await wait(16)}
  await touch("touchEnd",[]);
  await p.mouse("mouseReleased",x+93,y,{buttons:0,clickCount:1,...o});}
 await wait(2800);
 const fd=await strokes(),lastPen=fd[fd.length-1];
 check("a palm landing while the pen is down adds no element",(await live()).length===n+1,(await live()).length);n++;
 check("…and does not stretch the pen's stroke toward it",lastPen&&lastPen.width<140&&lastPen.height<40,lastPen&&[lastPen.width,lastPen.height]);
 check("the canvas container has touch-action: none",await ev(`getComputedStyle(document.querySelector('.th-board')).touchAction==='none'`),await ev(`getComputedStyle(document.querySelector('.th-board')).touchAction`));
 /* pen mode survives a page switch and a Calendar round trip */
 const ck2=await cookie();const np=await (await fetch(B+"/api/thought/topics/"+t.topics[0].id+"/pages",{method:"POST",headers:{cookie:ck2}})).json();const pid2=np.page.id;
 await wait(5500);
 await until(()=>ev(`!!document.querySelector('[data-page="${pid2}"]')`),15000);
 await ev(`document.querySelector('[data-page="${pid2}"]').click();true`);await wait(2000);
 const live2=async()=>(await api("GET",`/pages/${pid2}`))[1].scene.elements.filter(e=>!e.isDeleted);
 await finger(0.4,0.4);await wait(2800);
 check("page switch: a finger still draws nothing",(await live2()).length===0,(await live2()).length);
 await ev(`[...document.querySelectorAll('nav .tab')].find(t=>/Calendar/.test(t.textContent)).click();true`);await wait(1200);
 await ev(`document.querySelector('[data-thought]').click();true`);await wait(2000);
 await finger(0.4,0.6);await wait(2800);
 check("Calendar round trip: a finger still draws nothing",(await live2()).length===0,(await live2()).length);
 await mouse(0.4,0.7);await wait(2800);
 check("…and the mouse still draws",(await live2()).length===1,(await live2()).length);
 await p.clickOn('.th-tools [data-tool="text"]');await wait(300);
 {const x=X(0.6),y=Y(0.5);await touch("touchStart",[{x,y,radiusX:8,radiusY:8,force:0.5,id:3}]);await touch("touchEnd",[]);await wait(150);await touch("touchStart",[{x,y,radiusX:8,radiusY:8,force:0.5,id:4}]);await touch("touchEnd",[]);}
 await wait(600);await p.key("Escape");await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(2800);
 check("text tool in pen mode: finger taps add no text",(await live2()).length===1,(await live2()).map(e=>e.type));
 /* Scribble keeps working off the drawing: the chat input and the canvas text editor are never default-prevented */
 {const a=await tapOn('#q');check("Scribble: a touch on the chat input is not default-prevented",Array.isArray(a)&&a.every(x=>!x.ok),a);}
 await p.clickOn('.th-tools [data-tool="text"]');await wait(300);
 await click(0.5,0.4);await wait(500);
 {const has=await ev(`!!document.querySelector('.th-board textarea')`);
  const a=has?await tapOn('.th-board textarea'):null;
  check("Scribble: a touch on the canvas text editor is not default-prevented",has&&Array.isArray(a)&&a.every(x=>!x.ok),[has,a]);
  check("…and the text editor can still be selected into",await ev(`(()=>{const t=document.querySelector('.th-board textarea');return !!t&&getComputedStyle(t).webkitUserSelect!=='none'})()`));}
 await p.key("Escape");await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(2800);
 check("…and the empty text editor left nothing behind",(await live2()).length===1,(await live2()).map(e=>e.type));
 check("the canvas container has -webkit-user-select and -webkit-touch-callout none",await ev(`(()=>{const s=getComputedStyle(document.querySelector('.th-board'));return s.webkitUserSelect==='none'&&(s.webkitTouchCallout===undefined||s.webkitTouchCallout==='none')})()`));
 await finger(0.3,0.3);await wait(400);
 await pen(0.3,0.6);await wait(2800);
 check("Scribble listener: after all this, the pencil still draws",(await live2()).length===2,(await live2()).length);
 tws.close();
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
