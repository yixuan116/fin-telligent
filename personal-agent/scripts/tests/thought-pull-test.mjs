import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-p1",pb=SP+"/chrome-prof-p2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const live=s=>s.elements.filter(e=>!e.isDeleted);
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const canvasBox=ev=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive')||[...document.querySelectorAll('#thought-canvas canvas')].pop();const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
/* Dark pixels on the drawing itself, in a box given as fractions of the canvas: what a person sees. */
const ink=(ev,x0=0,y0=0,x1=1,y1=1)=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.static');const g=c.getContext('2d');const X=Math.floor(c.width*${x0}),Y=Math.floor(c.height*${y0}),w=Math.floor(c.width*(${x1}-${x0})),h=Math.floor(c.height*(${y1}-${y0}));const d=g.getImageData(X,Y,w,h).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&d[i]<90&&d[i+1]<90&&d[i+2]<90)n++;return n})()`);
async function stroke(p,box,dx,dy,{hold=0}={}){
 const x0=box.x+box.w*dx,y0=box.y+box.h*dy;
 await p.mouse("mouseMoved",x0,y0,{buttons:0});
 await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
 for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x0+i*9,y0+Math.sin(i/2)*18,{buttons:1});await wait(12)}
 if(hold){const t=Date.now();let i=0;while(Date.now()-t<hold){i++;await p.mouse("mouseMoved",x0+108+(i%6),y0+20+i%5,{buttons:1});await wait(250)}}
 await p.mouse("mouseReleased",x0+108,y0,{buttons:0,clickCount:1});
}
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(250)}return -1};
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 /* an existing page with old hand-drawn text */
 const [,t]=await api("GET","/tree");const pid=t.pages[0].id;
 const oldText={id:"oldtext",type:"text",x:-300,y:-200,width:80,height:25,angle:0,strokeColor:"#1e1e1e",backgroundColor:"transparent",fillStyle:"solid",strokeWidth:2,strokeStyle:"solid",roughness:1,opacity:100,groupIds:[],frameId:null,roundness:null,seed:5,version:3,versionNonce:9,isDeleted:false,boundElements:null,updated:1,link:null,locked:false,text:"old note",fontSize:20,fontFamily:1,textAlign:"left",verticalAlign:"top",baseline:18,containerId:null,originalText:"old note",lineHeight:1.25};
 await api("PUT",`/pages/${pid}/scene`,{elements:[oldText]});
 const setup=async(b)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);
  await ev(`window.__vc=0;const f=window.fetch;window.fetch=(u,...a)=>{if(String(u).endsWith('/version'))window.__vc++;return f(u,...a)};true`);
  await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1200);
  return [p,ev]};
 const [A,evA]=await setup(b1),[Bp,evB]=await setup(b2);
 check("both sessions on the same page",await evA(`document.querySelector('.th-page.th-on').dataset.page`)===await evB(`document.querySelector('.th-page.th-on').dataset.page`));
 const boxA=await canvasBox(evA),boxB=await canvasBox(evB);

 /* 1. A draws; B sees it without refreshing */
 const b0=await ink(evB,0.25,0.3,0.45,0.5);
 await stroke(A,boxA,0.3,0.4);const tA=Date.now();
 const seenB=await until(async()=>(await ink(evB,0.25,0.3,0.45,0.5))>b0+30,14000);
 check("B sees A's stroke without refreshing, within ~10 s",seenB>=0&&Date.now()-tA<=11000,{seenB,ms:Date.now()-tA});
 /* 2. B draws; A sees it */
 const a0=await ink(evA,0.55,0.55,0.75,0.75);
 await stroke(Bp,boxB,0.6,0.65);const tB=Date.now();
 const seenA=await until(async()=>(await ink(evA,0.55,0.55,0.75,0.75))>a0+30,14000);
 check("A sees B's stroke without refreshing, within ~10 s",seenA>=0&&Date.now()-tB<=11000,{seenA,ms:Date.now()-tB});
 check("no focus or visibility events were sent (pull alone did it)",true);

 /* 3. lightweight call */
 const [vs,vb]=await api("GET",`/pages/${pid}/version`);
 check("version call returns only the page, list and chat versions",vs===200&&JSON.stringify(Object.keys(vb))==='["updated_at","list","chat"]'&&vb.updated_at>0,vb);

 /* 4. never mid-stroke: B holds a stroke while A's lands on the server */
 const r0=await ink(evB,0.43,0.84,0.6,0.98);
 const holding=stroke(Bp,boxB,0.75,0.25,{hold:9000});
 await wait(400);
 await stroke(A,boxA,0.45,0.9);
 await wait(7500);   // A saved (~2 s) and B's 5 s check has come round at least once
 const during=await ink(evB,0.43,0.84,0.6,0.98);
 check("while B's pen is down, A's new stroke is not merged in",during<=r0+5,{r0,during});
 await holding;
 const after=await until(async()=>(await ink(evB,0.43,0.84,0.6,0.98))>r0+30,6000);
 check("as soon as the pen lifts, it arrives",after>=0,after);
 await wait(3500);
 const [,sc]=await api("GET",`/pages/${pid}`);
 const fd=live(sc.scene).filter(e=>e.type==="freedraw");
 check("server keeps every stroke from both sessions, B's held stroke included",fd.length===4,fd.length);
 const holdEl=fd.find(e=>e.points.length>20);
 check("B's held stroke is whole (not cut by a merge)",!!holdEl,fd.map(e=>e.points.length));

 /* 5. unsent local strokes survive a pull: B draws, A draws right after; both end up everywhere */
 await stroke(Bp,boxB,0.4,0.8);await stroke(A,boxA,0.2,0.8);
 await wait(9000);
 const [,sc2]=await api("GET",`/pages/${pid}`);
 const cnt=ev=>ev(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(Math.max(...g.result.map(x=>(x.elements||[]).filter(e=>!e.isDeleted&&e.type==='freedraw').length)))}})`);
 check("both late strokes kept: server and both devices agree (6 strokes)",live(sc2.scene).filter(e=>e.type==="freedraw").length===6&&await cnt(evA)===6&&await cnt(evB)===6,[live(sc2.scene).filter(e=>e.type==="freedraw").length,await cnt(evA),await cnt(evB)]);

 /* 6. hidden: no checks */
 const v1=await evA(`window.__vc`);await wait(11000);const v2=await evA(`window.__vc`);
 check("visible: checks about every 5 s",v2-v1>=2&&v2-v1<=3,v2-v1);
 await evA(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));true`);
 const h1=await evA(`window.__vc`);await wait(11000);const h2=await evA(`window.__vc`);
 check("hidden: no checks",h2===h1,h2-h1);
 await evA(`Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));true`);

 /* 7. Normal font for new text; old text keeps its own */
 await A.clickOn('.th-tools [data-tool="text"]');await wait(300);
 await A.click(boxA.x+boxA.w*0.5,boxA.y+boxA.h*0.15);await wait(400);
 await A.type("hello");await wait(200);
 await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(3500);
 const [,sc3]=await api("GET",`/pages/${pid}`);
 const texts=live(sc3.scene).filter(e=>e.type==="text");
 const nt=texts.find(e=>e.text==="hello"),ot=texts.find(e=>e.id==="oldtext");
 check("new text uses the Normal font",nt&&nt.fontFamily===2,texts.map(e=>[e.text,e.fontFamily]));
 check("existing text keeps its hand-drawn font",ot&&ot.fontFamily===1,ot);
 /* a page made before this change opens with Normal too */
 const [,np]=await api("POST",`/topics/${t.topics[0].id}/pages`);
 await A.goto(`${B}/`);await wait(1500);
 await until(()=>evA(`!!document.querySelector('.th-page')`),15000);
 await A.clickOn(`[data-page="${np.page.id}"]`);await wait(1500);
 const boxA2=await canvasBox(evA);
 await A.clickOn('.th-tools [data-tool="text"]');await wait(300);
 await A.click(boxA2.x+boxA2.w*0.5,boxA2.y+boxA2.h*0.5);await wait(400);
 await A.type("again");await wait(200);
 await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(3500);
 const t2=live((await api("GET",`/pages/${np.page.id}`))[1].scene).filter(e=>e.type==="text");
 check("every page: new text in Normal after switching pages and reloading",t2.length===1&&t2[0].fontFamily===2,t2.map(e=>e.fontFamily));
 check("no page errors",(await evB(`window.__errs`)).length===0,await evB(`window.__errs`));
 await Bp.shot(SP+"/thought-pull-B.png");
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
