/* Each page reopens where it was left: scroll and zoom, kept per page on this device only. */
import { launch } from "../cdp.mjs";
import { rmSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))??'null'}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-view1",pb=SP+"/chrome-prof-view2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(150)}return -1};
const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
/* The red picture as a person sees it: its box in canvas pixels, read off the drawn canvas. */
const REDBOX=`(()=>{const c=document.querySelector('#thought-canvas canvas.static');if(!c||!c.width)return null;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let l=1e9,t=1e9,r=-1,b=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(d[i]>170&&d[i+1]<90&&d[i+2]<90){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y}}return r<0?null:{l,t,r,b,w:c.width,h:c.height}})()`;
/* Every frame from here on: where the picture is painted, so a jump would show as a second place. */
const WATCH=`(()=>{window.__seen=[];const f=()=>{let b=null;try{b=${REDBOX}}catch(e){}const k=b?[b.l,b.t,b.r,b.b].join():'none';if(__seen[__seen.length-1]!==k)__seen.push(k);window.__raf=requestAnimationFrame(f)};cancelAnimationFrame(window.__raf||0);f();return true})()`;
const HOOK=`(()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));window.__calls=[];const f=window.fetch;window.fetch=(u,o)=>{__calls.push(((o&&o.method)||'GET')+' '+u+' '+((o&&typeof o.body==='string'&&o.body)||''));return f(u,o)};return true})()`;
const MKFILE=`window.__mkFile=async(w,h,color,name)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,w,h);const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],name,{type:'image/png'})};true`;
const near=(a,b,d=2)=>!!a&&!!b&&Math.abs(a.l-b.l)<=d&&Math.abs(a.t-b.t)<=d&&Math.abs(a.r-b.r)<=d&&Math.abs(a.b-b.b)<=d;
const centred=b=>!!b&&Math.abs((b.l+b.r)/2-b.w/2)<=3&&Math.abs((b.t+b.b)/2-b.h/2)<=3;
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 const open=async(b)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(HOOK);await ev(MKFILE);
  await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1200);
  return [p,ev]};
 const [A,ev]=await open(b1);
 const tool=t=>A.clickOn(`.th-tools [data-tool="${t}"]`);
 const box=(e=ev)=>e(REDBOX);
 const st=(e=ev)=>e(`(()=>{const s=${ED}.state;return {x:s.scrollX,y:s.scrollY,z:s.zoom.value}})()`);
 const canvas=(e=ev)=>e(`(()=>{const r=document.querySelector('#thought-canvas canvas.interactive').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const stored=(pid,e=ev)=>e(`(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('shsf-thought-view:')&&k.endsWith(':${pid}'));return k?JSON.parse(localStorage.getItem(k)):null})()`);
 const painted=(e=ev)=>until(async()=>!!(await e(REDBOX)),15000);
 const reload=async(p=A,e=ev)=>{await p.goto(`${B}/`);await e(HOOK);await e(MKFILE);await e(WATCH);await painted(e);await wait(900)};
 const go=async(pid,p=A,e=ev)=>{await p.clickOn(`[data-page="${pid}"]`);await until(()=>e(`document.querySelector('.th-page.th-on')?.dataset.page==='${pid}'`),8000);await wait(900)};
 const drop=async()=>{await ev(`(async()=>{const f=await __mkFile(400,300,'#d02020','p.png');const dt=new DataTransfer();dt.items.add(f);const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();const o={bubbles:true,cancelable:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,dataTransfer:dt};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return true})()`);await painted();await wait(3500)};
 /* pan with the hand tool, from an empty spot, by dx,dy */
 const pan=async(dx,dy)=>{await tool("hand");await wait(200);const c=await canvas();const from={x:c.x+c.w*0.62,y:c.y+c.h*0.6};await A.drag(from,{x:from.x+dx,y:from.y+dy})};
 const topLeft=async()=>{const b=await box();await pan(70-b.l,90-b.t)};
 const live=async pid=>(await api("GET",`/pages/${pid}`))[1].scene.elements.filter(e=>!e.isDeleted);

 const [,t]=await api("GET","/tree");const P1=t.pages[0].id,topic=t.topics[0].id;
 const P2=(await api("POST",`/topics/${topic}/pages`))[1].page.id,P3=(await api("POST",`/topics/${topic}/pages`))[1].page.id;
 await reload().catch(()=>{});await wait(500);
 await go(P1);await drop();
 check("setup: one picture on the page, stored",(await live(P1)).length===1&&(await live(P1))[0].type==="image",await live(P1));

 /* 1. hand tool to the top left, and panning sends nothing */
 const at0=(await api("GET",`/pages/${P1}/version`))[1].updated_at;
 await ev(`__calls.length=0;true`);
 await topLeft();await wait(2500);
 const moved=await box();
 check("the hand tool moved the picture to the top left",moved&&Math.abs(moved.l-70)<=3&&Math.abs(moved.t-90)<=3,moved);
 const calls=await ev(`__calls`);
 check("panning alone sends no scene save and starts no summary",!calls.some(c=>/^(PUT|POST|PATCH) /.test(c)),calls.filter(c=>!c.startsWith("GET")));
 check("...the stored drawing keeps its version",(await api("GET",`/pages/${P1}/version`))[1].updated_at===at0);
 check("...and this device's copy is not marked unsent",await ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(g.result.every(x=>!x.dirty))}})`));
 await reload();
 check("after a reload it is still at the top left, within 2px",near(await box(),moved),[moved,await box()]);
 {const seen=(await ev(`__seen`)).filter(s=>s!=="none");check("no jump on reload: the picture is painted in one place only",seen.length===1,await ev(`__seen`));}

 /* 2. a reload right after panning */
 await pan(130,60);const quick=await st();await reload();
 {const s=await st();check("a reload right after panning still keeps the view",Math.abs(s.x-quick.x)<=2&&Math.abs(s.y-quick.y)<=2,[quick,s]);}
 check("...and the picture shows where it was left",Math.abs((await box()).l-moved.l-130)<=3&&Math.abs((await box()).t-moved.t-60)<=3,[moved,await box()]);

 /* 3. zoom with the zoom buttons */
 for(let i=0;i<5;i++){await A.clickOn('#thought-canvas .zoom-in-button');await wait(120)}
 await wait(700);const z1=await st(),zb=await box();
 check("the zoom buttons reach 150 percent",Math.abs(z1.z-1.5)<0.001,z1);
 await reload();
 check("after a reload it is still 150 percent",Math.abs((await st()).z-1.5)<0.001&&/150/.test(await ev(`document.querySelector('#thought-canvas .reset-zoom-button')?.textContent||''`)),[await st(),await ev(`document.querySelector('#thought-canvas .reset-zoom-button')?.textContent||''`)]);
 check("...and in the same place",near(await box(),zb),[zb,await box()]);

 /* 4. a page never opened here is centred; two pages keep their own views */
 const el=(id,x,y)=>({id,type:"rectangle",x,y,width:200,height:120,angle:0,strokeColor:"#d02020",backgroundColor:"#d02020",fillStyle:"solid",strokeWidth:1,strokeStyle:"solid",roughness:0,opacity:100,groupIds:[],frameId:null,roundness:null,seed:5,version:3,versionNonce:9,isDeleted:false,boundElements:null,updated:1,link:null,locked:false});
 await api("PUT",`/pages/${P2}/scene`,{elements:[el("r2",3000,2000)]});await api("PUT",`/pages/${P3}/scene`,{elements:[el("r3",-900,700)]});
 await ev(WATCH);await go(P2);
 check("a page never opened here is centred",centred(await box()),await box());
 check("...at 100 percent, not the last page's zoom",(await st()).z===1,await st());
 {const c=await canvas();for(let i=0;i<6;i++){await A.mouse("mouseWheel",c.x+c.w/2,c.y+c.h/2,{button:"none",deltaX:30,deltaY:20});await wait(30)}}
 await wait(700);const v2=await st(),bx2=await box();
 check("a trackpad or wheel scroll is saved shortly after it stops",Math.abs((await stored(P2)).x-v2.x)<0.01&&Math.abs((await stored(P2)).y-v2.y)<0.01&&!centred(bx2),[await stored(P2),v2]);
 await ev(WATCH);await go(P1);
 check("back on the first page: its own view",near(await box(),zb)&&Math.abs((await st()).z-1.5)<0.001,[zb,await box(),await st()]);
 {const s=await ev(`__seen`);check("no jump on switching: from one page's place straight to the other's",s.filter(x=>x!=="none").length===2,s);}
 await go(P2);
 check("back on the second page: its own view",near(await box(),bx2)&&(await st()).z===1,[bx2,await box(),await st()]);
 /* pan and switch at once, with no pause for the save timer */
 await pan(-40,-70);const last2=await st();await A.clickOn(`[data-page="${P1}"]`);await wait(1500);
 check("panning, then switching at once: the page left keeps its last view",Math.abs((await stored(P2)).x-last2.x)<0.01&&Math.abs((await stored(P2)).y-last2.y)<0.01,[await stored(P2),last2]);
 check("...and it did not land on the page opened",near(await box(),zb),[zb,await box()]);
 await reload();
 check("after a reload the open page keeps its own view",near(await box(),zb)&&Math.abs((await st()).z-1.5)<0.001,[zb,await box()]);
 await go(P2);{const s=await st();check("...and so does the other page",Math.abs(s.x-last2.x)<=2&&Math.abs(s.y-last2.y)<=2&&s.z===1,[last2,s]);}
 /* leaving the tab saves at once */
 await pan(25,35);const tab=await st();await A.clickOn('#tabs .tab:not([data-thought])');
 {const s=await stored(P2);check("leaving the tab saves at once",Math.abs(s.x-tab.x)<0.01&&Math.abs(s.y-tab.y)<0.01,[s,tab]);}
 await A.clickOn('[data-thought]');await wait(800);
 {const s=await st();check("coming back to the tab: the view is as it was",Math.abs(s.x-tab.x)<=1&&Math.abs(s.y-tab.y)<=1,[s,tab]);}

 /* 5. a saved view with nothing in it falls back to centred */
 await go(P3);check("a third page, never opened here, is centred",centred(await box()),await box());
 await go(P1);
 await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('shsf-thought-view:')&&k.endsWith(':${P3}'));localStorage.setItem(k,JSON.stringify({x:90000,y:90000,z:1}));return true})()`);
 await go(P3);check("a saved view that shows none of the content opens centred (from the list)",centred(await box()),await box());
 await A.clickOn('#tabs .tab:not([data-thought])');await A.clickOn('[data-thought]');await wait(500);
 await ev(`(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('shsf-thought-view:')&&k.endsWith(':${P3}'));const v=JSON.stringify({x:90000,y:90000,z:2});localStorage.setItem(k,v);const set=Storage.prototype.setItem;Storage.prototype.setItem=function(a,b){return a===k?undefined:set.call(this,a,b)};return true})()`);
 await reload();check("...and on a reload",centred(await box())&&(await st()).z===1,[await box(),await st()]);

 /* 6. a picture dragged with the select tool */
 await go(P1);const e0=(await live(P1))[0],p0=await box();
 await tool("selection");await wait(200);
 {const c=await canvas(),x=c.x+(p0.l+p0.r)/2,y=c.y+(p0.t+p0.b)/2;await A.drag({x,y},{x:x+150,y:y+75});}
 await A.key("Escape");await wait(3000);
 const e1=(await live(P1))[0],p1=await box();
 check("a picture dragged with the select tool has its new coordinates on the server",Math.abs(e1.x-e0.x-100)<=3&&Math.abs(e1.y-e0.y-50)<=3,[e0.x,e0.y,e1.x,e1.y]);
 await reload();
 check("...and shows in the same place after a reload",near(await box(),p1)&&Math.abs(p1.l-p0.l-150)<=3,[p0,p1,await box()]);
 {const e2=(await live(P1))[0];check("...with the same coordinates",e2.x===e1.x&&e2.y===e1.y,[e1.x,e2.x]);}

 /* 7. a second session keeps its own view, and a stroke from the first does not move it */
 const [Bp,evB]=await open(b2);await go(P1,Bp,evB);await painted(evB);
 check("a second device opens the page centred, not at the first one's view",centred(await box(evB)),await box(evB));
 {const c=await canvas(evB);for(let i=0;i<5;i++){await Bp.mouse("mouseWheel",c.x+c.w/2,c.y+c.h/2,{button:"none",deltaX:-22,deltaY:-14});await wait(30)}}
 await wait(700);const vb=await st(evB),va=await st();
 await tool("freedraw");await wait(200);const n0=(await live(P1)).length;
 {const c=await canvas();await A.drag({x:c.x+c.w*0.7,y:c.y+c.h*0.75},{x:c.x+c.w*0.85,y:c.y+c.h*0.8})}
 const got=await until(async()=>(await evB(`${ED}.scene.getNonDeletedElements().length`))===n0+1,15000);
 check("the first session's stroke arrives in the second",got>=0,got);
 {const s=await st(evB);check("...without moving its view",s.x===vb.x&&s.y===vb.y&&s.z===vb.z,[vb,s]);}
 {const s=await st();check("...and the first session's view is its own",s.x===va.x&&s.y===va.y&&s.z===va.z&&(s.x!==vb.x||s.y!==vb.y),[va,s,vb]);}
 await reload(Bp,evB);
 {const s=await st(evB);check("the second session reopens at its own view",Math.abs(s.x-vb.x)<=2&&Math.abs(s.y-vb.y)<=2&&s.z===vb.z,[vb,s]);}

 /* 8. fingers in pen mode: one pans, two pinch */
 const port=readFileSync(pb+"/DevToolsActivePort","utf8").split("\n")[0].trim();
 const target=(await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x=>x.id===Bp.targetId);
 const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(r=>{ws.onopen=r});let id=0;const w=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);w.get(m.id)?.()};
 const touch=(type,touchPoints)=>new Promise(r=>{w.set(++id,r);ws.send(JSON.stringify({id,method:"Input.dispatchTouchEvent",params:{type,touchPoints}}))});
 await evB(`localStorage.setItem('shsf-thought-pen','1');true`);await reload(Bp,evB);
 {const c=await canvas(evB),x=c.x+c.w*0.5,y=c.y+c.h*0.5,f0=await st(evB);
  await touch("touchStart",[{x,y,id:1}]);for(let i=1;i<=8;i++){await touch("touchMove",[{x:x+i*8,y:y+i*5,id:1}]);await wait(16)}await touch("touchEnd",[]);await wait(700);
  const f1=await st(evB),s1=await stored(P1,evB);
  check("a one-finger pan is saved",Math.abs(f1.x-f0.x)>20&&Math.abs(s1.x-f1.x)<0.01&&Math.abs(s1.y-f1.y)<0.01,[f0,f1,s1]);
  await touch("touchStart",[{x:x-40,y,id:1},{x:x+40,y,id:2}]);for(let i=1;i<=8;i++){await touch("touchMove",[{x:x-40-i*4,y,id:1},{x:x+40+i*4,y,id:2}]);await wait(16)}await touch("touchEnd",[]);await wait(700);
  const f2=await st(evB);
  check("a pinch changes the zoom",f2.z>f1.z*1.2,[f1,f2]);
  await reload(Bp,evB);const f3=await st(evB);
  check("...and it is kept after a reload",Math.abs(f3.z-f2.z)<0.001&&Math.abs(f3.x-f2.x)<=2&&Math.abs(f3.y-f2.y)<=2,[f2,f3]);}
 ws.close();
 const sc=JSON.stringify((await api("GET",`/pages/${P1}`))[1].scene.appState);
 check("no view in the stored drawing",!/scroll|zoom/i.test(sc),sc);
 const errs=[...(await ev(`__errs`)),...(await evB(`__errs`))];check("no page errors",errs.length===0,errs);
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
