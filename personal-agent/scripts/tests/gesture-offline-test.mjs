/* 🪄 offline, the way Alex will meet it on a plane: one online visit,
   the browser shut, then the same profile opened again with no network at
   all (a proxy that is not there, for the page and the service worker
   alike). The app must open from its kept copy, 🪄 must appear and load
   its models from /gesture/vendor/, and the recorded raccoon and cat clips
   must still show their images. /api/ is never kept or answered from the
   kept copy, and online, Calendar and Targets still show fresh data.

   The clips are personal-agent/import/gesture/*.mov, not committed: when
   they are not on this machine those two checks are skipped, as in
   gesture-test. */
import { launch } from "../cdp.mjs";
import { rmSync, existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<600;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const prof=SP+"/chrome-prof-offline";rmSync(prof,{recursive:true,force:true});
const NO_NET=["--proxy-server=http://127.0.0.1:9","--proxy-bypass-list=<-loopback>"];
const CDN=/cdn\.jsdelivr\.net|storage\.googleapis\.com|unpkg\.com/;
const resources=p=>ev(p,`performance.getEntriesByType('resource').map(e=>e.name)`);
const errsOn=p=>ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message||''),true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);

/* A recorded clip as the camera; true once the clip's image has shown. */
async function clip(p,file,src){
 const CLIP=new URL("../../import/gesture/"+file,import.meta.url).pathname;
 if(!existsSync(CLIP)){console.log(`clip: personal-agent/import/gesture/${file} is not here: skipped`);return null}
 const webm=SP+"/offline_"+file.replace(/\W+/g,"_")+".webm";
 if(!existsSync(webm))execFileSync("ffmpeg",["-v","error","-y","-i",CLIP,"-an","-vf","scale=960:-2","-c:v","libvpx-vp9","-b:v","2M","-deadline","realtime",webm]);
 const b64=readFileSync(webm).toString("base64");
 /* A fresh page for each clip, as gesture-test does: when a clip's stream
    ends, the video has no picture (0×0), and that one empty frame puts
    MediaPipe's graph into an error it never leaves for that page. */
 await p.goto(`${B}/`);await wait(1500);await errsOn(p);
 for(let k=0;k<40&&!(await ev(p,`!!document.querySelector('[data-gesture]')`));k++)await wait(100);
 await ev(p,`(async()=>{const bin=Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0));
  const v=document.createElement('video');v.muted=true;v.playsInline=true;v.src=URL.createObjectURL(new Blob([bin],{type:'video/webm'}));
  await new Promise(r=>v.addEventListener('canplay',r,{once:true}));window.__clip=v;window.__shown=[];
  if(!window.__cons){window.__cons=[];['error','warn'].forEach(k=>{const f=console[k];console[k]=(...a)=>{__cons.push(k+': '+a.map(String).join(' ').slice(0,400));f.apply(console,a)}})}
  new MutationObserver(()=>{const i=document.querySelector('.gs-img');if(i&&i.classList.contains('on'))__shown.push(i.getAttribute('src'))}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','src']});
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{v.currentTime=0;await v.play();return v.captureStream()}}});
  return true})()`);
 const other='#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])';
 /* Once to load the models, stopped as soon as they answer, so this pass
    never reaches the clip's end; then again from the clip's start. */
 await p.clickOn('[data-gesture]');
 for(let k=0;k<160&&!(await ev(p,`/swings|hand|wiggle/.test(document.querySelector('.gs-why')?.textContent||'')||(document.querySelector('.gs-state')?.textContent||'waiting')!=='waiting'`));k++)await wait(250);
 await ev(p,`__clip.pause();true`);
 await p.clickOn(other);await wait(400);
 await ev(p,`__shown=[];__clip.pause();true`);
 await p.clickOn('[data-gesture]');
 for(let k=0;k<80&&!(await ev(p,`__clip.ended`));k++)await wait(250);
 await wait(300);
 const shown=await ev(p,`__shown`);
 const why=await ev(p,`[document.querySelector('.gs-state')?.textContent,document.querySelector('.gs-why')?.textContent,(window.__errs||[]).slice(-3),performance.getEntriesByType('resource').map(e=>e.name).filter(u=>/vendor/.test(u))]`);
 [...new Set(await ev(p,`__cons`))].slice(0,6).forEach(l=>console.log("console:",l.replace(/\n/g,' ⏎ ')));
 console.log(`clip: ${file}: images shown ${JSON.stringify(shown)}; status ${JSON.stringify(why[0])} / ${JSON.stringify(why[1])}; page errors ${JSON.stringify(why[2])}; vendor files ${why[3].length}`);
 await p.clickOn(other);await wait(300);
 return shown.length>0&&shown.every(s=>s===src)?true:{shown,why};
}

let b=await launch(prof,{size:"1300,950"}),p;
let precache=0;
try{
 /* ---- one online visit ---- */
 p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
 await errsOn(p);
 const reg=await ev(p,`navigator.serviceWorker.ready.then(r=>r.active.scriptURL)`);
 for(let k=0;k<60&&!(await ev(p,`!!navigator.serviceWorker.controller`));k++)await wait(250);
 check("online: the service worker is registered at /sw.js and controls the page",/\/sw\.js$/.test(reg)&&await ev(p,`!!navigator.serviceWorker.controller&&navigator.serviceWorker.controller.scriptURL.endsWith('/sw.js')`),reg);
 const kept=await ev(p,`(async()=>{const out=[];for(const k of await caches.keys()){const c=await caches.open(k);for(const r of await c.keys()){const b=await (await c.match(r)).blob();out.push({cache:k,url:r.url,size:b.size})}}return out})()`);
 precache=kept.reduce((n,x)=>n+x.size,0);
 console.log(`precache: ${kept.length} files, ${(precache/1048576).toFixed(2)} MiB in ${[...new Set(kept.map(x=>x.cache))].join(", ")}`);
 const has=u=>kept.some(x=>x.url===u||x.url===B+u);
 const need=["/","/gesture/ui.js","/gesture/ui.css","/gesture/features.js","/gesture/gestures/index.json","/gesture/gestures/raccoon.json","/gesture/gestures/cat.json","/gesture/gestures/octopus.json","/gesture/gestures/squid.json","/gesture/gestures/spaniel.json","/gesture/spaniel.jpg","/gesture/raccoon_rose.jpg","/gesture/cat.png","/gesture/vendor/tasks-vision-1.4.0/vision_bundle.mjs","/gesture/vendor/tasks-vision-1.4.0/wasm/vision_wasm_internal.js","/gesture/vendor/tasks-vision-1.4.0/wasm/vision_wasm_internal.wasm","/gesture/vendor/models/hand_landmarker.task","/gesture/vendor/models/blaze_face_short_range.tflite"];
 check("installed: the shell and every file 🪄 needs are kept",need.every(has),need.filter(u=>!has(u)));
 check("installed: the fonts are kept",kept.some(x=>/fonts\.googleapis\.com\/css2/.test(x.url))&&kept.some(x=>/fonts\.gstatic\.com\/.*\.woff2$/.test(x.url)),kept.filter(x=>/fonts/.test(x.url)).map(x=>x.url));
 check("installed: one cache, named with its version",new Set(kept.map(x=>x.cache)).size===1&&/^pa-offline-\S+$/.test(kept[0].cache));
 check("no /api/ response is ever kept",!kept.some(x=>/\/api\//.test(x.url)));
 check("Alex's link: the 🪄 tab, from the server's answer",await ev(p,`!!document.querySelector('[data-gesture]')&&localStorage.getItem('gs-allowed')==='1'`));
 const r1=await clip(p,"raccoon_paws.mov","/gesture/raccoon_rose.jpg");
 if(r1!==null)check("online: the raccoon clip shows the rose",r1===true,r1);
 const res=await resources(p);
 check("online: the model files load from /gesture/vendor/, never from a CDN",(r1===null||res.some(u=>u.includes("/gesture/vendor/models/hand_landmarker.task"))&&res.some(u=>u.includes("/gesture/vendor/tasks-vision-1.4.0/wasm/vision_wasm_internal.wasm")))&&!res.some(u=>CDN.test(u)),res.filter(u=>/vendor|task|wasm|cdn|googleapis/.test(u)));
 check("online: no page errors",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));
}finally{await b.close()}

/* ---- the plane: the same profile, no network ---- */
b=await launch(prof,{size:"1300,950",extra:NO_NET});
try{
 p=await b.page("about:blank");
 await p.goto(`${B}/`);await wait(2500);
 await errsOn(p);
 const net=await ev(p,`fetch('/api/state',{cache:'no-store'}).then(r=>'answered '+r.status,e=>'no network')`);
 check("offline: there is really no network (/api/state does not answer)",net==="no network",net);
 const acc=await ev(p,`fetch('/api/targets/access').then(r=>'answered '+r.status,e=>'no network')`);
 check("offline: /api/ is never answered from the kept copy",acc==="no network",acc);
 check("offline: the app opens from its kept copy",await ev(p,`!!document.querySelector('#tabs .tab')&&!!document.querySelector('.mark')`));
 for(let k=0;k<40&&!(await ev(p,`!!document.querySelector('[data-gesture]')`));k++)await wait(100);
 check("offline: the 🪄 tab is there, from the last answer on this device",await ev(p,`!!document.querySelector('[data-gesture]')`));
 await p.clickOn('[data-gesture]');await wait(1500);
 check("offline: 🪄 opens",await ev(p,`document.body.classList.contains('gesture-open')`));
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 const r1=await clip(p,"raccoon_paws.mov","/gesture/raccoon_rose.jpg");
 if(r1!==null)check("offline: the raccoon clip still shows the rose",r1===true,r1);
 await p.clickOn('[data-gesture]');for(let k=0;k<40&&!(await ev(p,`!!document.querySelector('.gs-tok[data-id="spaniel"] img')?.naturalWidth`));k++)await wait(100);
 const dog=await ev(p,`(()=>{const i=document.querySelector('.gs-tok[data-id="spaniel"] img');return i&&{src:i.getAttribute('src'),w:i.naturalWidth,h:i.naturalHeight,seen:i.getBoundingClientRect().width>0}})()`);
 check("offline: the spaniel still drifts in the background, its image shown",!!dog&&dog.src==="/gesture/spaniel.jpg"&&dog.w===1000&&dog.h===1000&&dog.seen,dog);
 await p.shot((process.env.GS_SHOTS||SP)+"/offline-spaniel.png");
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 const r2=await clip(p,"cat_paws.mov","/gesture/cat.png");
 if(r2!==null)check("offline: the cat clip still shows the cat",r2===true,r2);
 const res=await resources(p);
 check("offline: the models came from /gesture/vendor/, never a CDN",(r1===null||res.some(u=>u.includes("/gesture/vendor/models/hand_landmarker.task")))&&!res.some(u=>CDN.test(u)),res.filter(u=>/vendor|task|wasm|cdn/.test(u)));
 const errs=(await ev(p,`__errs`)).filter(e=>!/Failed to fetch|NetworkError|net::/.test(e));
 check("offline: no page errors beyond the network being down",errs.length===0,errs);
 await p.shot(SP+"/offline-gesture.png");
}finally{await b.close()}

/* ---- back online: every tab as today, fresh from the server ---- */
b=await launch(prof,{size:"1300,950"});
try{
 p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1800);
 await errsOn(p);
 const TITLE="Fresh event "+Date.now();
 {
  const cur=await ev(p,`fetch('/api/state').then(r=>r.json())`);
  const st=cur.state;const d=new Date();const k=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  st.events.push({id:999001,date:k,time:"",tmode:"none",title:TITLE,big:false});
  /* A new event written to the server, as another device would. */
  const put=await ev(p,`fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({state:JSON.parse(${JSON.stringify(JSON.stringify(st))}),baseUpdatedAt:${cur.updatedAt},owner:${JSON.stringify(cur.userId)}})}).then(r=>r.status)`);
  check("online: a new event written to the server",put===200,put);
 }
 await p.goto(`${B}/`);await wait(2000);await errsOn(p);
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(700);
 check("online: Calendar shows fresh data from the server",await ev(p,`document.querySelector('#canvas').textContent.includes(${JSON.stringify(TITLE)})`));
 const CO="Fresh Co "+Date.now();
 const imp=await fetch(`${B}/api/targets/import`,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer test-targets-token"},body:JSON.stringify({roles:[{company:CO,title:"Offline check role"}]})}).then(r=>r.status);
 await p.clickOn('[data-targets]');await wait(1500);
 check("online: Targets shows fresh data from the server",imp===200&&await ev(p,`[...document.querySelectorAll('.tg-co')].some(e=>e.textContent===${JSON.stringify(CO)})`),imp);
 const kept=await ev(p,`(async()=>{const out=[];for(const k of await caches.keys()){const c=await caches.open(k);for(const r of await c.keys())out.push(r.url)}return out})()`);
 check("still no /api/ response kept after a day of use",!kept.some(u=>/\/api\//.test(u)));
 check("online: no page errors",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true})}
console.log(`precache total: ${precache} bytes (${(precache/1048576).toFixed(2)} MiB)`);
console.log(`${ok} passed, ${bad} failed`);
