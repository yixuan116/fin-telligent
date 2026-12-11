import { launch } from "../cdp.mjs";
import { rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-sh";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await wait(250)}return false};
const b=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const pid=t.pages[0].id;
 const scene=async()=>(await api("GET",`/pages/${pid}`))[1].scene.elements;
 const live=async()=>(await scene()).filter(e=>!e.isDeleted);
 const p=await b.page("about:blank"),ev=mk(p);
 await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);
 await ev(`localStorage.removeItem('shsf-thought-toolbar');localStorage.setItem('shsf-thought-list','1');true`);
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
 await until(()=>ev(`!!document.querySelector('.th-tools')&&!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(1200);

 /* the banner, in the ticker's slot */
 await ev(`localStorage.removeItem('shsf-thought-banner');document.querySelector('#tabs .tab[data-id=cal]').click();true`);await wait(600);
 const tk=await ev(`(()=>{const t=document.querySelector('#ticker'),r=t.getBoundingClientRect(),c=getComputedStyle(t);return {top:r.top,h:r.height,bg:c.backgroundColor,ink:c.color}})()`);
 await p.clickOn('[data-thought]');await wait(1500);
 const bn=await ev(`(()=>{const e=document.querySelector('.th-banner'),r=e.getBoundingClientRect(),c=getComputedStyle(e),t=document.querySelector('.th-btext'),tr=t.getBoundingClientRect(),tc=getComputedStyle(t);return {top:r.top,h:r.height,l:r.left,r:r.right,bg:c.backgroundColor,text:t.textContent,tmid:(tr.left+tr.right)/2,font:tc.fontFamily,style:tc.fontStyle,ink:tc.color,vw:innerWidth}})()`);
 check("banner shows both slogans, where the Calendar ticker sits",bn.text==='手写不丢失，想法不迷路·Free your brain CPU'&&Math.abs(bn.top-tk.top)<=0.5,{bn,tk});
 check("same height and light blue as the ticker",Math.abs(bn.h-tk.h)<=0.5&&bn.bg===tk.bg&&bn.ink===tk.ink,{bn,tk});
 check("full width, text centred, serif italic",bn.l===0&&Math.abs(bn.r-bn.vw)<=1&&Math.abs(bn.tmid-bn.vw/2)<=2&&bn.style==='italic'&&/Cormorant/.test(bn.font),bn);
 check("the ticker itself stays hidden on this tab",await ev(`document.querySelector('#ticker').getBoundingClientRect().height===0`));
 check("not in the topic list any more",await ev(`!document.querySelector('.th-list').textContent.includes('手写')`));
 check("list and canvas start under the banner",await ev(`(()=>{const b=document.querySelector('.th-banner').getBoundingClientRect().bottom;return Math.abs(document.querySelector('.th-board').getBoundingClientRect().top-b)<=0.5&&Math.abs(document.querySelector('.th-list').getBoundingClientRect().top-b)<=0.5})()`));
 check("a small muted chevron at its right end",await ev(`(()=>{const f=document.querySelector('.th-bfold'),r=f.getBoundingClientRect();return r.right>innerWidth-30&&r.width<=32&&parseFloat(getComputedStyle(f).opacity)<0.6})()`));
 await p.clickOn('.th-bfold');await wait(400);
 check("folds away; the canvas takes its place",await ev(`(()=>{const m=document.querySelector('#thought-canvas').getBoundingClientRect().top;return getComputedStyle(document.querySelector('.th-banner')).display==='none'&&Math.abs(document.querySelector('.th-board').getBoundingClientRect().top-m)<=0.5})()`));
 check("a slim tab at the top edge",await ev(`(()=>{const t=document.querySelector('.th-bshow'),r=t.getBoundingClientRect(),m=document.querySelector('#thought-canvas').getBoundingClientRect();return r.height>0&&r.height<=18&&Math.abs(r.top-m.top)<=0.5})()`));
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(600);
 check("stays folded after reload",await ev(`getComputedStyle(document.querySelector('.th-banner')).display==='none'&&getComputedStyle(document.querySelector('.th-bshow')).display!=='none'`));
 await p.clickOn('.th-bshow');await wait(400);
 check("the tab brings it back",await ev(`getComputedStyle(document.querySelector('.th-banner')).display!=='none'&&getComputedStyle(document.querySelector('.th-bshow')).display==='none'`));
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(800);
 check("stays open after reload",await ev(`getComputedStyle(document.querySelector('.th-banner')).display!=='none'&&document.querySelector('.th-banner').getBoundingClientRect().height>30`));
 /* both slogans: one line on a desktop, two lines on a narrow phone, never cut */
 {const d=await ev(`(()=>{const b=document.querySelector('.th-banner'),br=b.getBoundingClientRect(),L=[...b.querySelectorAll('.th-bline')].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {t:e.textContent,l:r.left,r:r.right,top:r.top,bot:r.bottom,w:r.width,sw:e.scrollWidth,font:c.fontFamily,style:c.fontStyle,size:c.fontSize,ink:c.color}});const sep=b.querySelector('.th-bsep'),sr=sep.getBoundingClientRect(),fold=b.querySelector('.th-bfold').getBoundingClientRect();return {L,two:b.classList.contains('th-b2'),sepShown:getComputedStyle(sep).display!=='none',sepGapL:sr.left-L[0].r,sepGapR:L[1].l-sr.right,mid:(Math.min(L[0].l,L[1].l)+Math.max(L[0].r,L[1].r))/2,bmid:(br.left+br.right)/2,inside:L.every(x=>x.l>=br.left&&x.r<=fold.left+1&&x.top>=br.top&&x.bot<=br.bottom&&x.sw<=Math.ceil(x.w)+1),bh:br.height,boardTop:document.querySelector('.th-board').getBoundingClientRect().top,bbot:br.bottom}})()`);
  check("desktop: both slogans on one line, dot between with space each side, centred",!d.two&&d.sepShown&&Math.abs(d.L[0].top-d.L[1].top)<=2&&d.sepGapL>=4&&d.sepGapR>=4&&Math.abs(d.mid-d.bmid)<=2&&d.L[1].t==='Free your brain CPU',d);
  check("desktop: same serif italic, size and ink for both",d.L[0].font===d.L[1].font&&d.L[0].style==='italic'&&d.L[1].style==='italic'&&d.L[0].size===d.L[1].size&&d.L[0].ink===d.L[1].ink,d.L);
  check("desktop: nothing cut off",d.inside,d);
  await p.emulate({width:360,height:780,dpr:2,mobile:true});await wait(900);
  const m=await ev(`(()=>{const b=document.querySelector('.th-banner'),br=b.getBoundingClientRect(),L=[...b.querySelectorAll('.th-bline')].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return {t:e.textContent,l:r.left,r:r.right,top:r.top,bot:r.bottom,w:r.width,sw:e.scrollWidth,font:c.fontFamily,style:c.fontStyle,size:c.fontSize,ink:c.color}});const sep=b.querySelector('.th-bsep'),sr=sep.getBoundingClientRect(),fold=b.querySelector('.th-bfold').getBoundingClientRect();return {L,two:b.classList.contains('th-b2'),sepShown:getComputedStyle(sep).display!=='none',sepGapL:sr.left-L[0].r,sepGapR:L[1].l-sr.right,mid:(Math.min(L[0].l,L[1].l)+Math.max(L[0].r,L[1].r))/2,bmid:(br.left+br.right)/2,inside:L.every(x=>x.l>=br.left&&x.r<=fold.left+1&&x.top>=br.top&&x.bot<=br.bottom&&x.sw<=Math.ceil(x.w)+1),bh:br.height,boardTop:document.querySelector('.th-board').getBoundingClientRect().top,bbot:br.bottom}})()`);
  check("phone (360 px): two lines inside the banner, no dot, both centred",m.two&&!m.sepShown&&m.L[1].top>=m.L[0].bot-1&&m.L.every(x=>Math.abs((x.l+x.r)/2-m.bmid)<=2),m);
  check("phone: nothing cut off; the canvas starts under the taller banner",m.inside&&Math.abs(m.boardTop-m.bbot)<=0.5&&m.bh>d.bh,m);
  await p.emulate({width:1280,height:900,dpr:1,mobile:false});await wait(900);
  check("back on desktop: one line again",!(await ev(`document.querySelector('.th-banner').classList.contains('th-b2')`)));
 }

 const cb=await ev(`(()=>{const r=document.querySelector('#thought-canvas canvas.interactive').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const X=f=>cb.x+cb.w*f,Y=f=>cb.y+cb.h*f;
 async function path(pts,{hold=0,jitter=0}={}){
  const [x0,y0]=pts[0];
  await p.mouse("mouseMoved",x0,y0,{buttons:0});await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
  for(const [i,[x,y]] of pts.slice(1).entries()){const j=jitter?Math.sin(i*1.7)*jitter:0;await p.mouse("mouseMoved",x+j,y-j,{buttons:1});await wait(8)}
  const [xl,yl]=pts[pts.length-1];
  if(hold){const t0=Date.now();let k=0;while(Date.now()-t0<hold){k++;await p.mouse("mouseMoved",xl+(k%2),yl,{buttons:1});await wait(100)}}
  await p.mouse("mouseReleased",xl,yl,{buttons:0,clickCount:1});
 }
 const lineP=(x1,y1,x2,y2,n=24)=>Array.from({length:n+1},(_,i)=>[x1+(x2-x1)*i/n,y1+(y2-y1)*i/n]);
 const circleP=(cx,cy,rx,ry,n=48)=>Array.from({length:n+3},(_,i)=>[cx+rx*Math.cos(-Math.PI/2+i*2*Math.PI/n),cy+ry*Math.sin(-Math.PI/2+i*2*Math.PI/n)]);
 const boxP=(x,y,w,h,k=10)=>{const c=[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y+3]];const o=[];for(let s=0;s<4;s++)for(let i=0;i<k;i++)o.push([c[s][0]+(c[s+1][0]-c[s][0])*i/k,c[s][1]+(c[s+1][1]-c[s][1])*i/k]);o.push(c[4]);return o};

 /* a different colour and width, to see them kept */
 await ev(`(()=>{const b=[...document.querySelectorAll('.excalidraw [title*="Red"], .excalidraw [aria-label*="Red"]')][0];b&&b.click();return true})()`);await wait(150);
 await ev(`(()=>{const b=document.querySelector('.excalidraw [title="Bold"], .excalidraw [aria-label="Bold"]');b&&b.click();return true})()`);await wait(150);

 /* held line */
 await path(lineP(X(0.42),Y(0.3),X(0.62),Y(0.36)),{hold:700,jitter:1.2});await wait(2800);
 let L=await live();
 const ln=L.find(e=>e.type==="line"),fd0=(await scene()).find(e=>e.type==="freedraw");
 check("a held line becomes a straight line",!!ln&&ln.points.length===2&&!L.some(e=>e.type==="freedraw"),L.map(e=>e.type));
 check("its colour and exact width are kept (bold stays bold)",ln&&fd0&&ln.strokeColor===fd0.strokeColor&&fd0.strokeWidth===2&&ln.strokeWidth===2,{ln:ln&&[ln.strokeColor,ln.strokeWidth],fd:fd0&&[fd0.strokeColor,fd0.strokeWidth]});
 check("its place and length are kept",ln&&Math.abs(Math.hypot(ln.points[1][0],ln.points[1][1])-Math.hypot(cb.w*0.2,cb.h*0.06))<=4&&fd0&&Math.abs(ln.x-fd0.x)<=1&&Math.abs(ln.y-fd0.y)<=1,ln&&{x:ln.x,y:ln.y,p:ln.points,fx:fd0&&fd0.x,fy:fd0&&fd0.y});
 /* one undo brings the stroke back */
 await p.clickOn('#thought-canvas [aria-label="Undo"]');await wait(2800);
 L=await live();
 check("one undo restores the hand-drawn stroke",L.length===1&&L[0].type==="freedraw",L.map(e=>e.type));
 await p.clickOn('#thought-canvas [aria-label="Redo"]');await wait(2800);
 check("redo gives the line again",(await live()).map(e=>e.type).join()==="line");

 /* held loop -> ellipse */
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(150);
 await path(circleP(X(0.55),Y(0.62),70,45),{hold:700,jitter:1.5});await wait(2800);
 L=await live();const el=L.find(e=>e.type==="ellipse");
 check("a held round loop becomes an ellipse",!!el&&!L.some(e=>e.type==="freedraw"),L.map(e=>e.type));
 check("ellipse keeps the stroke width",el&&el.strokeWidth===2,el&&el.strokeWidth);
 check("ellipse keeps the loop's size",el&&Math.abs(el.width-140)<=6&&Math.abs(el.height-90)<=6,el&&[el.width,el.height]);
 /* held box -> rectangle */
 await path(boxP(X(0.75),Y(0.25),150,100),{hold:700,jitter:1.2});await wait(2800);
 L=await live();const rc=L.find(e=>e.type==="rectangle");
 check("a held four-corner loop becomes a rectangle",!!rc&&!L.some(e=>e.type==="freedraw"),L.map(e=>e.type));
 check("rectangle keeps the stroke width",rc&&rc.strokeWidth===2,rc&&rc.strokeWidth);
 check("rectangle keeps the box's place and size",rc&&Math.abs(rc.width-150)<=6&&Math.abs(rc.height-100)<=6,rc&&[rc.x,rc.y,rc.width,rc.height]);
 /* lifted without the hold: untouched */
  const n0=(await live()).length;
 await path(circleP(X(0.45),Y(0.8),50,30),{jitter:1.5});await wait(1200);
 await path(lineP(X(0.7),Y(0.8),X(0.9),Y(0.82)),{jitter:1});await wait(2800);
 L=await live();
 check("strokes lifted without the hold stay freehand",L.length===n0+2&&L.filter(e=>e.type==="freedraw").length===2,L.map(e=>e.type));
 /* handwriting held at the end: not a shape, stays as written */
 const zig=Array.from({length:30},(_,i)=>[X(0.42)+i*5,Y(0.48)+(i%2?14:-14)]);
 await path(zig,{hold:700});await wait(2800);
 L=await live();
 check("a held scribble that is no shape stays freehand",L.filter(e=>e.type==="freedraw").length===3,L.map(e=>e.type));
 /* real devices: jitter of 1 to 3 px and changing pressure while held */
 const J=[[1,0],[-2,1],[3,-1],[0,2],[-1,-3],[2,2],[-3,0],[1,-2],[0,3],[-2,-1],[3,1],[-1,2]];
 async function penStroke(pts,{holdMs=0,after=null,kind="pen"}={}){
  const o={pointerType:kind};const [x0,y0]=pts[0];
  await p.mouse("mouseMoved",x0,y0,{buttons:0,...o});await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1,...o,force:0.4});
  for(const [x,y] of pts.slice(1)){await p.mouse("mouseMoved",x,y,{buttons:1,...o,force:0.5});await wait(8)}
  const [xl,yl]=pts[pts.length-1];
  if(holdMs){const t0=Date.now();let k=0;while(Date.now()-t0<holdMs){const [jx,jy]=J[k%J.length];await p.mouse("mouseMoved",xl+jx,yl+jy,{buttons:1,...o,force:0.3+0.5*Math.abs(Math.sin(k))});k++;await wait(16)}}
  let end=[xl,yl];
  if(after){for(const [x,y] of after){await p.mouse("mouseMoved",x,y,{buttons:1,...o,force:0.5});await wait(8)}end=after[after.length-1]}
  await p.mouse("mouseReleased",end[0],end[1],{buttons:0,clickCount:1,...o});
 }
 const before=async()=>(await live()).length;
 let k0=await before();
 await penStroke(lineP(X(0.42),Y(0.9),X(0.62),Y(0.93)),{holdMs:900});await wait(2800);
 L=await live();
 check("pen: jitter of 1-3 px and changing pressure while held still snaps to a line",L.length===k0+1&&L[L.length-1].type==="line",L.slice(k0).map(e=>e.type));
 k0=L.length;
 await penStroke(circleP(X(0.85),Y(0.62),45,35),{holdMs:560});await wait(2800);
 L=await live();
 check("a hold just past 500 ms, then lifting at once, snaps (the timer marks it before the lift)",L.length===k0+1&&L[L.length-1].type==="ellipse",L.slice(k0).map(e=>e.type));
 k0=L.length;
 await penStroke(lineP(X(0.42),Y(0.95),X(0.5),Y(0.95),8),{holdMs:900,after:lineP(X(0.5),Y(0.95),X(0.62),Y(0.97),10).slice(1)});await wait(2800);
 L=await live();
 check("a pause mid-stroke, then drawing on and lifting without a hold, stays freehand",L.length===k0+1&&L[L.length-1].type==="freedraw",L.slice(k0).map(e=>e.type));
 k0=L.length;
 /* the pen strokes above turned pen mode on; a device without a pencil lets the finger draw */
 await ev(`localStorage.removeItem('shsf-thought-pen');true`);await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(1200);
 /* a finger: real touch input from the browser (CDP), with jitter and changing force while held */
 const port=readFileSync(pa+"/DevToolsActivePort","utf8").split("\n")[0];
 const tgt=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==="page"&&t.url.startsWith(B));
 const tws=new WebSocket(tgt.webSocketDebuggerUrl);await new Promise(r=>tws.onopen=r);
 let tid=0;const tw=new Map();tws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&tw.has(d.id)){tw.get(d.id)(d);tw.delete(d.id)}};
 const touch=(type,pts)=>new Promise(r=>{const id=++tid;tw.set(id,r);tws.send(JSON.stringify({id,method:"Input.dispatchTouchEvent",params:{type,touchPoints:pts}}))});
 {const x=X(0.72),y=Y(0.85);
  await touch("touchStart",[{x,y,radiusX:8,radiusY:8,force:0.4,id:1}]);
  for(let i=1;i<=20;i++){await touch("touchMove",[{x:x+i*8,y:y+i*1.5,radiusX:8,radiusY:8,force:0.5,id:1}]);await wait(10)}
  const t0=Date.now();let k=0;
  while(Date.now()-t0<800){const [a,b2]=J[k%J.length];await touch("touchMove",[{x:x+160+a,y:y+30+b2,radiusX:8,radiusY:8,force:0.3+0.5*Math.abs(Math.sin(k)),id:1}]);k++;await wait(16)}
  await touch("touchEnd",[]);}
 tws.close();
 await wait(2800);
 L=await live();
 check("finger: jitter and pressure while held still snaps to a line",L.length===k0+1&&L[L.length-1].type==="line",L.slice(k0).map(e=>e.type));

 /* pull, save and the toolbar still fine */
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
 await p.shot(SP+"/shape-desk.png");
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
