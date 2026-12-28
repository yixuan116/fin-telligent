/* 🪄 Gesture: the tab (every signed-in link, last on screen, the others as
   they were), the camera's life (live while the tab is open, every track
   stopped on leaving it or on the page going hidden, a denied permission
   said in the status line), the layout, Alex's link, and matching against
   the gesture library (gestures/, learned by scripts/gesture-enroll.mjs),
   fed the landmark fixtures of fixtures/gesture/ (see make.mjs: recorded
   from raccoon_paws.mov, derived from it, or made) instead of a live
   camera. The raccoon is a motion: both hands opening and closing by the
   face trigger it, again and again, and it fades 1.5s after they stop;
   one hand moving, hands held still never do. The cat is one too, told
   apart by the hands' direction: palms to the camera, fingers folding
   down; each fires on its own frames only, and on its own clip only.
   The squid (wriggling fingers) and the octopus (fingers up, held still a
   full second) are one-hand gestures, either hand, never with two hands
   in view, shown as their system emoji. A pose gesture beside it still holds 500ms, as in Step 83,
   and neither fires on the other's frames. With Calendar's holiday effect
   on 🪄 (holiday/fx.js): behind everything, dimmed with the animals, each
   animal still only on its own frames, detection as fast as without it.
   No camera and
   no CDN: getUserMedia gives a canvas stream, and window.__gestureLoader
   stands in for HandLandmarker and FaceDetector. */
import { launch } from "../cdp.mjs";
import { rmSync, readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { enroll } from "../../gesture/features.js";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const FRAMES=readFileSync(new URL("./fixtures/gesture/frames.json",import.meta.url),"utf8");

/* The stand-ins, installed after load and before the tab opens. */
const STUBS=`(()=>{
 window.__FR=${FRAMES};window.__frame='none';window.__tracks=[];window.__deny=false;window.__ext=[];
 const gum=async()=>{if(window.__deny)throw new DOMException('denied','NotAllowedError');
  const c=document.createElement('canvas');c.width=480;c.height=320;const g=c.getContext('2d');let i=0;
  const iv=setInterval(()=>{g.fillStyle=i++%2?'#888':'#999';g.fillRect(0,0,480,320)},40);
  const s=c.captureStream(30);s.getTracks().forEach(t=>{__tracks.push(t);const st=t.stop.bind(t);t.stop=()=>{clearInterval(iv);st()}});return s};
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:gum}});
 /* Both detectors, from one recorded frame per tick: hands first, then the face. */
 window.__ts=[];window.__fi=0;window.__cur=null;window.__seen=new Set();
 window.__gestureLoader=async()=>({hands:{detectForVideo:(v,t)=>{if(window.__throw)throw new Error(window.__throw);__ts.push(t);const q=window.__FR[window.__frame];if(window.__frame!==window.__lf){window.__lf=window.__frame;window.__t0=t}__fi++;__cur=q[Math.floor((t-__t0)/(1000/30))%q.length];return {landmarks:__cur.landmarks,worldLandmarks:__cur.worldLandmarks}}},
  faces:{detectForVideo:(v)=>({detections:__cur.faces.map(b=>({boundingBox:{originX:b.x*v.videoWidth,originY:b.y*v.videoHeight,width:b.w*v.videoWidth,height:b.h*v.videoHeight}}))})}});
 new MutationObserver(()=>{const e=document.querySelector('.gs-state');if(e)__seen.add(e.textContent)}).observe(document.body,{subtree:true,childList:true,characterData:true});
 window.__everOn=false;window.__emoOn=new Set();new MutationObserver(()=>{if(document.querySelector('.gs-img.on,.gs-big.on'))window.__everOn=true;const e=document.querySelector('.gs-big.on');if(e)__emoOn.add(e.textContent)}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
 new PerformanceObserver(l=>l.getEntries().forEach(e=>{if(!e.name.startsWith(location.origin))__ext.push(e.name)})).observe({type:'resource',buffered:true});
 window.__errs=[];addEventListener('error',e=>__errs.push(e.message||String(e.target&&e.target.src)),true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));
 return true})()`;
const live=p=>ev(p,`__tracks.filter(t=>t.readyState==='live').length`);
const bigNow=p=>ev(p,`(()=>{const b=document.querySelector('.gs-big');return {on:b.classList.contains('on'),op:+getComputedStyle(b).opacity,text:b.textContent,motion:b.dataset.motion||'',w:b.getBoundingClientRect().width,status:document.querySelector('.gs-state').textContent,why:document.querySelector('.gs-why').textContent}})()`);
const onNow=p=>ev(p,`(()=>{const i=document.querySelector('.gs-img');return {on:i.classList.contains('on'),op:+getComputedStyle(i).opacity,status:document.querySelector('.gs-state').textContent,why:document.querySelector('.gs-why').textContent}})()`);

/* The layout, measured: the canvas area, the preview card, the status line, the image. */
const SHOTS=process.env.GS_SHOTS||SP;
const geo=p=>ev(p,`(()=>{const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
 const m=R(document.querySelector('#gs-canvas')),c=R(document.querySelector('.gs-cam')),k=R(document.querySelector('.gs-corner')),s=R(document.querySelector('.gs-status')),im=document.querySelector('.gs-img'),i=R(im),cs=getComputedStyle(document.querySelector('.gs-cam'));
 const on=im.classList.contains('on')&&+getComputedStyle(im).opacity>0.9;
 return {main:m,cam:c,corner:k,st:s,img:i,on,border:cs.borderTopWidth,radius:cs.borderTopLeftRadius,stFont:parseFloat(getComputedStyle(document.querySelector('.gs-state')).fontSize),stageBg:getComputedStyle(document.querySelector('.gs-stage')).backgroundColor,
  centred:Math.abs((i.l+i.r)/2-(m.l+m.r)/2)<=1.5&&Math.abs((i.t+i.b)/2-(m.t+m.b)/2)<=1.5,bigger:i.w>c.w&&i.h>c.h,clear:i.r<=k.l||i.b<=k.t}})()`);
const prof=SP+"/chrome-prof-gs";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(2000);
 await ev(p,STUBS);

 // ---- the tab ----
 const bar=await ev(p,`(()=>{const T=[...document.querySelectorAll('#tabs .tab')];return {dom:T.map(t=>t.textContent),screen:[...T].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).map(t=>t.textContent)}})()`);
 const GT="🪄 It\u2019s hard to explain";
 check("admin: one 🪄 tab, last on screen, its label \"🪄 It’s hard to explain\" with a real apostrophe",bar.dom.filter(t=>t===GT).length===1&&bar.screen.at(-1)===GT&&await ev(p,`document.querySelector('[data-gesture]').getAttribute('aria-label')==='It\u2019s hard to explain'`),bar);
 const others=bar.dom.filter(t=>t!==GT), ti=others.indexOf("🎯 Targets");
 check("the other tabs' labels as they were",JSON.stringify(others)===JSON.stringify(["Calendar","Launch","Key Materials","🎯 Targets","🏹 Sweet Spot","🚂 Train of Thought"]),others);
 check("the other tabs as they were: Targets before Sweet Spot, Thought last of them",ti>0&&others[ti+1]==="🏹 Sweet Spot"&&others.at(-1)==="🚂 Train of Thought"&&JSON.stringify(bar.screen.slice(0,-1))===JSON.stringify(others),bar);
 check("served from its own folder: the modules, the library and the image",await ev(p,`Promise.all(['/gesture/features.js','/gesture/ui.js','/gesture/ui.css','/gesture/raccoon_rose.jpg','/gesture/gestures/index.json','/gesture/gestures/raccoon.json','/gesture/gestures/cat.json','/gesture/cat.png'].map(u=>fetch(u).then(r=>r.status+' '+(r.headers.get('content-type')||'').split(';')[0]))).then(a=>a.join())`).then(s=>/^200 .*javascript,200 .*javascript,200 text\/css,200 image\/jpeg,200 application\/json,200 application\/json,200 application\/json,200 image\/png$/.test(s)));
 check("closed: nothing of it on screen, no camera asked for",await ev(p,`getComputedStyle(document.querySelector('#gs-canvas')).display==='none'`)&&await ev(p,`__tracks.length`)===0);

 // ---- open ----
 await p.clickOn('[data-gesture]');await wait(600);
 check("open: its own area only, the page's canvas hidden",await ev(p,`document.body.classList.contains('gesture-open')&&getComputedStyle(document.querySelector('#gs-canvas')).display==='block'&&getComputedStyle(document.querySelector('#canvas')).display==='none'&&document.querySelector('[data-gesture]').getAttribute('aria-selected')==='true'&&[...document.querySelectorAll('#tabs .tab:not([data-gesture])')].every(t=>t.getAttribute('aria-selected')==='false')`));
 for(let k=0;k<40&&!(await ev(p,`document.querySelector('.gs-video').videoWidth>0`));k++)await wait(50);await wait(100);
 const INDEX=JSON.parse(readFileSync(new URL("../../gesture/gestures/index.json",import.meta.url),"utf8"));
 check("the shipped library: one drifting token per gesture in gestures/index.json",await ev(p,`document.querySelectorAll('.gs-tok:not(.gs-fly):not(.gs-line)').length`)===INDEX.length&&await ev(p,`[...document.querySelectorAll('.gs-tok:not(.gs-line)')].map(e=>e.dataset.id).join()`)===INDEX.map(f=>f.replace(/\.json$/,"")).join(),INDEX);
 check("one live camera track, shown mirrored in the preview window, at the camera's aspect ratio",await live(p)===1&&await ev(p,`(()=>{const v=document.querySelector('.gs-video'),c=document.querySelector('.gs-cam').getBoundingClientRect(),r=v.getBoundingClientRect();return !!v.srcObject&&getComputedStyle(v).transform.startsWith('matrix(-1')&&Math.abs(c.width/c.height-v.videoWidth/v.videoHeight)<0.03&&r.width<=c.width})()`),await ev(p,`(()=>{const v=document.querySelector('.gs-video'),c=document.querySelector('.gs-cam').getBoundingClientRect();return {cw:c.width,ch:c.height,vw:v.videoWidth,vh:v.videoHeight,src:!!v.srcObject,live:__tracks.filter(t=>t.readyState==='live').length,errs:__errs}})()`));
 check("nothing else on the page: the stage and one muted status line",await ev(p,`(()=>{const m=document.querySelector('#gs-canvas'),st=m.querySelector('.gs-status');return m.children.length===2&&!m.querySelector('h1,h2,button,input,select')&&getComputedStyle(m.querySelector('.gs-stage')).backgroundColor==='rgba(0, 0, 0, 0)'&&st.querySelector('.gs-state').textContent==='waiting'&&st.children.length===2&&getComputedStyle(st).color===getComputedStyle(document.querySelector('.tab:not([aria-selected=true])')).color})()`));

 // ---- the raccoon, a motion, on recorded frames (30 a second, as recorded) ----
 const MOT=/^(🦝|🐱) swings L \d\/2 · R \d\/2$/;
 /* The motion moved about the frame, and with no face in view: hands only. */
 await ev(p,`__FR.noFaceMotion=__FR.motion.map(f=>({...f,faces:[]}));__FR.lowMotion=__FR.motion.map(f=>({...f,faces:[],landmarks:f.landmarks.map(h=>h.map(q=>({...q,y:q.y+0.3})))}));true`);
 let s=await onNow(p);
 const watch=async(ms)=>{const out=[];for(let k=0;k<ms/100;k++){await wait(100);out.push(await onNow(p))}return out};
 await ev(p,`__everOn=false;__seen.clear();__frame='motion';true`);
 let w=await watch(2200);
 const firstOn=w.findIndex(x=>x.on);
 check("both hands opening and closing twice by the face: the image, and 🦝 detected",firstOn>=0&&w.at(-1).on&&w.at(-1).status==="🦝 detected",w.map(x=>x.status+' '+x.why));
 check("shown once the 2nd swing completes, before 2.2s, the swings counting up before it",firstOn>3&&w.slice(0,firstOn).some(x=>/L 1\/2|R 1\/2/.test(x.why))&&!w.slice(0,firstOn).some(x=>x.on),w.map(x=>x.why));
 for(let k=0;k<10&&(s=await onNow(p)).op<1;k++)await wait(50);
 check("raccoon frames: the cat never shows",!(await ev(p,`__seen.has('🐱 detected')`)),await ev(p,`[...__seen]`));
 check("faded in, centred and fitted without cropping",s.op===1&&await ev(p,`(()=>{const i=document.querySelector('.gs-img'),cs=getComputedStyle(i);return i.naturalWidth>0&&cs.objectFit==='contain'&&cs.objectPosition==='50% 50%'&&cs.transitionDuration==='0.2s'&&i.getAttribute('src')==='/gesture/raccoon_rose.jpg'})()`),s);
 w=await watch(3000);
 check("stays the whole time the hands keep opening and closing (3s more)",w.every(x=>x.on),w.map(x=>x.on?1:0).join(''));
 await ev(p,`__frame='still';true`);
 w=await watch(2400);
 const offAt=w.findIndex(x=>!x.on);
 check("the motion stops, hands still by the face: it fades about 1.5s after",offAt>=11&&offAt<=22&&!w.at(-1).on&&w.at(-1).op===0,w.map(x=>x.on?1:0).join(''));
 check("then the status line shows the swings per hand, nothing about a face",MOT.test(w.at(-1).why)&&w.at(-1).status==="waiting",w.at(-1));
 const calls0=await ev(p,`__ts.length`);
 for(const n of ["second","third"]){
  await ev(p,`__everOn=false;__frame='motion';true`);w=await watch(2200);
  check(`the motion triggers a ${n} time`,w.at(-1).on,w.map(x=>x.why));
  await ev(p,`__frame='none';true`);await wait(2400);
  check(`and fades again after the ${n}`,!(await onNow(p)).on);
 }
 check("the loop kept running throughout, timestamps strictly increasing",await ev(p,`__ts.length`)>calls0+60&&await ev(p,`__ts.every((t,i)=>!i||t>__ts[i-1])`));
 for(const [k,name] of [["far","with the hands far out to the sides (recorded, moved out)"],["noFaceMotion","with no face in view (recorded, face taken away)"],["lowMotion","with the hands low in the frame and no face (recorded, moved down)"]]){
  await ev(p,`__everOn=false;__frame='${k}';true`);w=await watch(2400);
  check(`triggers ${name}`,w.some(x=>x.on),w.map(x=>x.why));
  await ev(p,`__frame='none';true`);await wait(2400);
 }
 for(const [k,name,why] of [["onehand","one hand opening and closing, the other held open (recorded, one hand held)",MOT],["still","both hands held still, closed (recorded)",MOT],["open","both hands held still, open (recorded)",MOT],["one","one hand in view (recorded): the status line leads with the squid's wiggle",/^🦑 wiggle (\d\.\d\d|–) \/ [\d.]+$/],["none","no hands",/^no hands$/]]){
  await ev(p,`__everOn=false;__frame='${k}';true`);w=await watch(3000);
  check(`never triggers: ${name}`,!(await ev(p,`__everOn`))&&w.every(x=>x.status==="waiting")&&why.test(w.at(-1).why),w.at(-1));
 }
 await ev(p,`__frame='none';true`);await wait(2400);

 // ---- the cat: palms to the camera, fingers folding down, recorded ----
 const CATW=/^🐱 swings L \d\/2 · R \d\/2$/;
 await ev(p,`__everOn=false;__seen.clear();__frame='cat';true`);
 w=await watch(2600);
 check("the cat's frames: 🐱 detected, the cat's image",w.at(-1).on&&w.at(-1).status==="🐱 detected"&&await ev(p,`document.querySelector('.gs-img').getAttribute('src')==='/gesture/cat.png'`),w.map(x=>x.status+' '+x.why));
 check("the status line led with the cat as its swings counted up",w.slice(0,w.findIndex(x=>x.on)).some(x=>/^🐱 swings L \d\/2 · R \d\/2$/.test(x.why)&&/[12]\/2/.test(x.why)),w.map(x=>x.why));
 w=await watch(3000);
 check("raccoon and cat frames: the octopus and the squid never show, and nothing larger than a token ever shows an emoji",await ev(p,`__emoOn.size===0&&!__seen.has('🐙 detected')&&!__seen.has('🦑 detected')`),await ev(p,`[...__emoOn,...__seen]`));
 check("cat frames: the raccoon never shows, the cat stays while they paw",!(await ev(p,`__seen.has('🦝 detected')`))&&w.every(x=>x.on),await ev(p,`[...__seen]`));
 await ev(p,`__frame='catStill';true`);w=await watch(2400);
 check("the cat fades about 1.5s after the pawing stops",!w.at(-1).on&&w.at(-1).op===0&&w.findIndex(x=>!x.on)>=8,w.map(x=>x.on?1:0).join(''));
 for(const n of ["second","third"]){
  await ev(p,`__frame='cat';true`);w=await watch(2600);
  check(`the cat shows a ${n} time`,w.at(-1).on&&w.at(-1).status==="🐱 detected",w.map(x=>x.why));
  await ev(p,`__frame='none';true`);await wait(2400);
  check(`and fades again after the ${n}`,!(await onNow(p)).on);
 }
 for(const [k,name] of [["catStill","both hands still, palms to the camera, fingers upright (recorded)"],["catOneHand","one hand pawing, the other held still, palm out (recorded, one hand held)"]]){
  await ev(p,`__everOn=false;__seen.clear();__frame='${k}';true`);w=await watch(3000);
  check(`never triggers: ${name}`,!(await ev(p,`__everOn`))&&w.every(x=>x.status==="waiting")&&MOT.test(w.at(-1).why),w.at(-1));
 }
 await ev(p,`__frame='none';true`);await wait(2400);

 // ---- one hand: the squid and the octopus, right hand and left ----
 await ev(p,`__FR.squidTwo=__FR.squid.map(f=>({...f,landmarks:[...f.landmarks,__FR.cat[10].landmarks[0]],worldLandmarks:[...f.worldLandmarks,__FR.cat[10].worldLandmarks[0]]}));__FR.squidPause=[...__FR.squid.slice(0,60),...Array(15).fill(__FR.squid[60]),...__FR.squid.slice(60)];true`);
 const others1=e=>["🦝","🐱","🦑","🐙"].filter(x=>x!==e).map(x=>x+" detected");
 for(const [k,emoji,hand] of [["squid","🦑","right"],["squidLeft","🦑","left (the clip mirrored)"],["octopus","🐙","right"],["octopusLeft","🐙","left (the clip mirrored)"]]){
  await ev(p,`__everOn=false;__seen.clear();__frame='${k}';true`);
  let bw=[];for(let i=0;i<20;i++){await wait(100);bw.push(await bigNow(p))}
  const seen=await ev(p,`[...__seen]`);
  check(`${emoji} fires with the ${hand} hand: its emoji shown large, ${emoji==="🦑"?"alive (it sways)":"still"}`,bw.at(-1).on&&bw.at(-1).text===emoji&&bw.at(-1).status===emoji+" detected"&&bw.at(-1).motion===(emoji==="🦑"?"alive":"still")&&bw.at(-1).w>200,bw.map(x=>x.status+' '+x.why));
  check(`${hand} hand ${emoji}: nothing else ever shows, the raccoon and the cat included`,!seen.some(x=>others1(emoji).includes(x)),seen);
  await ev(p,`__frame='none';true`);await wait(2400);
 }
 check("the squid's emoji sways when shown, as in the background",await ev(p,`(async()=>{window.__frame='squid';for(let i=0;i<25&&!document.querySelector('.gs-big.on');i++)await new Promise(r=>setTimeout(r,100));const f=document.querySelector('.gs-big .gs-face');const a=getComputedStyle(f).transform;await new Promise(r=>setTimeout(r,350));return f.getAnimations().length>0&&getComputedStyle(f).transform!==a})()`));
 let bw=[];for(let i=0;i<30;i++){await wait(100);bw.push(await bigNow(p))}
 check("the squid stays while the fingers keep wriggling (3s more)",bw.every(x=>x.on&&x.text==="🦑"),bw.map(x=>x.on?1:0).join(''));
 await ev(p,`__frame='none';true`);bw=[];for(let i=0;i<26;i++){await wait(100);bw.push(await bigNow(p))}
 const sOff=bw.findIndex(x=>!x.on);
 check("the squid fades about 1.5s after the wriggling stops",sOff>=11&&sOff<=22&&!bw.at(-1).on,bw.map(x=>x.on?1:0).join(''));
 await ev(p,`__everOn=false;__seen.clear();__frame='octopus';true`);await wait(750);
 check("the octopus held 750ms: not yet (its 1000ms hold)",!(await ev(p,`__everOn`)),await bigNow(p));
 await wait(650);
 check("the octopus held 1.4s: 🐙 detected",(await bigNow(p)).status==="🐙 detected");
 await ev(p,`__frame='none';true`);bw=[];for(let i=0;i<26;i++){await wait(100);bw.push(await bigNow(p))}
 const oOff=bw.findIndex(x=>!x.on);
 check("the octopus fades about 1.5s after release",oOff>=10&&oOff<=20&&!bw.at(-1).on,bw.map(x=>x.on?1:0).join(''));
 await ev(p,`__everOn=false;__seen.clear();__frame='squidTwo';true`);w=await watch(3000);
 check("the squid never fires with two hands in view (its frames, a second hand added)",!(await ev(p,`__everOn`))&&!(await ev(p,`__seen.has('🦑 detected')`)),await ev(p,`[...__seen]`));
 await ev(p,`__frame='none';true`);await wait(1500);
 await ev(p,`__everOn=false;__seen.clear();__frame='squidPause';true`);await wait(4500);
 check("a 500ms pause in the wriggling never shows the octopus; the squid shows",!(await ev(p,`__seen.has('🐙 detected')`))&&await ev(p,`__seen.has('🦑 detected')`),await ev(p,`[...__seen]`));
 await ev(p,`__frame='none';true`);await wait(2400);
 for(const k of ["motion","cat"]){
  await ev(p,`__seen.clear();__frame='${k}';true`);await wait(2600);
  check(`${k==="motion"?"🦝":"🐱"} still fires as before, and neither one-hand animal does on its frames`,await ev(p,`__seen.has('${k==="motion"?"🦝":"🐱"} detected')&&!__seen.has('🦑 detected')&&!__seen.has('🐙 detected')`),await ev(p,`[...__seen]`));
  await ev(p,`__frame='none';true`);await wait(2400);
 }

 // ---- leaving ----
 await ev(p,`__frame='motion';true`);await wait(2000);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(500);
 check("leaving the tab stops every camera track and clears the view",await ev(p,`__tracks.length>0&&__tracks.every(t=>t.readyState==='ended')&&!document.querySelector('.gs-video').srcObject&&!document.body.classList.contains('gesture-open')&&getComputedStyle(document.querySelector('#gs-canvas')).display==='none'&&!document.querySelector('.gs-img.on')`));
 check("the page's own canvas is back",await ev(p,`getComputedStyle(document.querySelector('#canvas')).display!=='none'&&document.querySelector('[data-gesture]').getAttribute('aria-selected')==='false'`));
 await ev(p,`__frame='none';true`);
 await p.clickOn('[data-gesture]');await wait(500);
 check("open again: a new live track",await live(p)===1);
 await ev(p,`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));true`);await wait(200);
 check("page hidden: every track stopped",await live(p)===0);
 await ev(p,`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));true`);await wait(500);
 check("page visible again, tab still open: the camera comes back",await live(p)===1);
 await p.clickOn('[data-targets]');await wait(800);
 check("another module's tab (Targets) closes it, tracks stopped",await live(p)===0&&await ev(p,`document.body.classList.contains('targets-open')&&!document.body.classList.contains('gesture-open')`));
 await p.clickOn('[data-gesture]');await wait(500);
 check("and 🪄 closes Targets",await ev(p,`!document.body.classList.contains('targets-open')&&document.body.classList.contains('gesture-open')`)&&await live(p)===1);
 await p.clickOn('[data-thought]');await wait(800);
 check("Train of Thought closes it too",await live(p)===0&&await ev(p,`document.body.classList.contains('thought-open')&&!document.body.classList.contains('gesture-open')`));
 await p.clickOn('[data-pipe]');await wait(600);
 await p.clickOn('[data-gesture]');await wait(500);
 check("and 🪄 closes Sweet Spot",await ev(p,`!document.body.classList.contains('pipe-open')&&document.body.classList.contains('gesture-open')`));
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(400);

 // ---- denied ----
 await ev(p,`__deny=true;true`);
 await p.clickOn('[data-gesture]');await wait(500);
 check("camera permission denied: the status line says so",(await onNow(p)).status==="camera permission denied");
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);

 // ---- layout at 1440px ----
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await ev(p,`__deny=false;true`);
 await p.clickOn('[data-gesture]');await wait(700);
 let g=await geo(p);
 check("1440px: the preview in the bottom right, 160 to 280px wide, a hairline card",g.cam.w>=160&&g.cam.w<=280&&g.main.r-g.cam.r<=24&&g.main.b-g.corner.b<=24&&g.cam.l>g.main.l+g.main.w/2&&g.cam.t>g.main.t+g.main.h/2&&g.border==='1px'&&g.radius==='12px',g);
 check("1440px: the status line right under the preview, small and muted",g.st.t>=g.cam.b&&g.st.t-g.cam.b<=12&&Math.abs(g.st.r-g.cam.r)<=1&&g.stFont<=12,g);
 check("1440px, waiting: no image, the rest page background",!g.on&&g.stageBg==='rgba(0, 0, 0, 0)',g);
 /* The five animals behind: raccoon, cat and spaniel as images, octopus and
    squid as system emoji (text), the squid alive, all at one drift speed. */
 const four=await ev(p,`[...document.querySelectorAll('.gs-tok:not(.gs-fly):not(.gs-line)')].map(e=>{const f=e.querySelector('.gs-face'),m=e.querySelector('.gs-emo');return {id:e.dataset.id,img:!!e.querySelector('img'),emo:m?m.textContent:null,font:m?getComputedStyle(m).fontFamily:'',size:m?parseFloat(getComputedStyle(m).fontSize):0,w:e.getBoundingClientRect().width,anims:f.getAnimations().length,tf:getComputedStyle(f).transform}})`);
 check("the background: one token each for raccoon, cat, octopus, squid and spaniel",four.map(x=>x.id).sort().join()==="cat,octopus,raccoon,spaniel,squid",four);
 const T=Object.fromEntries(four.map(x=>[x.id,x]));
 check("octopus and squid are text emoji in the system emoji font, not images; raccoon and cat keep their images",T.octopus.emo==="🐙"&&T.squid.emo==="🦑"&&!T.octopus.img&&!T.squid.img&&/emoji/i.test(T.squid.font)&&T.raccoon.img&&T.cat.img&&!T.raccoon.emo&&Math.abs(T.squid.w-72)<1.5&&T.squid.size>30,four);
 const sp=await ev(p,`(()=>{const e=document.querySelector('.gs-tok[data-id="spaniel"]'),i=e.querySelector('img');return {src:i&&i.getAttribute('src'),nat:i&&i.complete?[i.naturalWidth,i.naturalHeight]:null,emo:!!e.querySelector('.gs-emo'),text:e.textContent,fit:i&&getComputedStyle(i).objectFit,op:+getComputedStyle(e).opacity,w:e.getBoundingClientRect().width}})()`);
 check("the spaniel's token shows its image, not the emoji, the same circle and opacity as the rest, no sway",sp.src==="/gesture/spaniel.jpg"&&sp.nat&&sp.nat[0]===1000&&sp.nat[1]===1000&&!sp.emo&&sp.text===""&&sp.fit==="cover"&&Math.abs(sp.w-72)<1.5&&Math.abs(sp.op-0.5)<0.02&&T.spaniel.anims===0,sp);
 const tf2=await ev(p,`new Promise(r=>setTimeout(()=>r(Object.fromEntries([...document.querySelectorAll('.gs-tok:not(.gs-fly):not(.gs-line)')].map(e=>[e.dataset.id,getComputedStyle(e.querySelector('.gs-face')).transform]))),400))`);
 check("the squid sways and bobs on top of its drift; the octopus does not",T.squid.anims>0&&tf2.squid!==T.squid.tf&&T.octopus.anims===0&&T.octopus.tf==="none"&&tf2.octopus==="none",{before:four.map(x=>[x.id,x.tf]),after:tf2});
 const ln=await ev(p,`(()=>{const e=document.querySelector('.gs-drift .gs-line'),cs=getComputedStyle(e),b=e.getBoundingClientRect();return {text:e.textContent,italic:cs.fontStyle,family:cs.fontFamily,size:parseFloat(cs.fontSize),h:b.height,w:b.width,color:cs.color,soft:getComputedStyle(document.body).getPropertyValue('--soft').trim(),op:+cs.opacity,img:!!e.querySelector('img'),inDrift:!!e.closest('.gs-drift'),moving:e.getAnimations().length>0}})()`);
 check("1440px: one line in the background, \"It’s harder and harder to explain\", the serif italic at 18px, muted, on one line, drifting",ln.text==="It\u2019s harder and harder to explain"&&ln.italic==="italic"&&/Cormorant/.test(ln.family)&&ln.size===18&&ln.h<30&&ln.inDrift&&ln.moving&&!ln.img&&ln.op>0.5&&ln.op<1,ln);
 const speeds=await ev(p,`new Promise(r=>{const E=[...document.querySelectorAll('.gs-tok:not(.gs-fly)')],pos=()=>E.map(e=>{const b=e.getBoundingClientRect();return [b.left,b.top]});let last=pos(),d=E.map(()=>0);const t0=performance.now();const f=()=>{const p=pos();p.forEach((q,i)=>d[i]+=Math.hypot(q[0]-last[i][0],q[1]-last[i][1]));last=p;const el=performance.now()-t0;if(el<3000)requestAnimationFrame(f);else r(Object.fromEntries(E.map((e,i)=>[e.dataset.id,+(d[i]/el*1000).toFixed(2)])))};requestAnimationFrame(f)})`);
 const sv=Object.values(speeds);
 check("all five, and the line, drift at the same speed along their paths, about 20px a second, within 10%",sv.length===6&&speeds.__line&&speeds.spaniel&&sv.every(v=>Math.abs(v-20)<=2)&&Math.max(...sv)<=Math.min(...sv)*1.1,speeds);
 console.log("drift speeds, px/s: "+JSON.stringify(speeds));
 await p.shot(SHOTS+"/gesture-1440-five.png");
 await ev(p,`__frame='motion';true`);await wait(2000);
 g=await geo(p);
 check("1440px, triggered: image centred, as large as the margins allow, larger than the preview, never over it",g.on&&g.centred&&g.bigger&&g.clear&&(g.img.h>=g.main.h-64-1||g.img.w>=g.main.w-64-1),g);
 check("1440px: a margin around the image",g.img.l-g.main.l>=31&&g.img.t-g.main.t>=31&&g.main.r-g.img.r>=31&&g.main.b-g.img.b>=31,g);
 await p.shot(SHOTS+"/gesture-1440.png");
 await ev(p,`__frame='none';true`);await wait(2300);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);

 // ---- narrow window ----
 await p.emulate({width:390,height:844});await ev(p,`__deny=false;true`);
 await p.clickOn('[data-gesture]');await wait(600);
 check("390px: the preview about 35% of the screen width, it and the status line on screen",await ev(p,`(()=>{const c=document.querySelector('.gs-cam').getBoundingClientRect(),t=document.querySelector('.gs-status').getBoundingClientRect();return Math.abs(c.width-0.35*innerWidth)<2&&c.right<=innerWidth&&t.bottom<=innerHeight&&t.top>=c.bottom})()`),await geo(p));
 await ev(p,`__frame='motion';true`);await wait(2000);
 const g390=await geo(p);
 check("390px, triggered: image centred, larger than the preview, clear of it",g390.on&&g390.centred&&g390.bigger&&g390.clear,g390);
 check("390px: the tab shortens to 🪄, its words hidden, its name kept for screen readers",await ev(p,`(()=>{const t=document.querySelector('[data-gesture]');return getComputedStyle(t.querySelector('.gs-tab-t')).display==='none'&&t.getAttribute('aria-label')==='It\u2019s hard to explain'&&t.getBoundingClientRect().width<40})()`));
 check("390px: nothing scrolls horizontally",await ev(p,`document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#gs-canvas').scrollWidth<=document.querySelector('#gs-canvas').clientWidth`));
 await p.shot(SHOTS+"/gesture-390.png");
 await ev(p,`__frame='none';true`);await wait(2300);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);

 // ---- the status text: as wide as the preview at most, all of it readable, and never under anything that drifts ----
 /* Every message: the literals ui.js says, and the longest tuning lines. */
 const SAID=[...readFileSync(new URL("../../gesture/ui.js",import.meta.url),"utf8").matchAll(/.*\bsay\(.*/g)].flatMap(m=>[...m[0].matchAll(/"([a-z][a-z ,]+)"/g)].map(x=>x[1])).filter(t=>t!=="waiting");
 check("the messages found in ui.js include the camera's, the model's and the detector's",["camera permission denied","no camera found","camera unavailable","hand model did not load","detector error, reload the page"].every(t=>SAID.includes(t)),SAID);
 const MSGS=[["waiting",""],["🦝 detected",""],...SAID.flatMap(t=>[[t,""],["waiting",t]]),["waiting","🦝 swings L 12/2 · R 12/2"],["waiting","🦑 wiggle 0.88 / 0.15"],["waiting","🐙 0.888 / 0.070"],["waiting","no hands"]];
 const PATHS=`[...document.querySelectorAll('.gs-tok:not(.gs-fly)')].map(e=>{const a=e.getAnimations()[0];return {id:e.dataset.id,w:e.offsetWidth,h:e.offsetHeight,same:!!a&&a===(window.__an||{})[e.dataset.id],pts:a?a.effect.getKeyframes().map(k=>k.transform.match(/-?[\\d.]+/g).map(Number)):[]}})`;
 /* Over one whole loop, four steps between keyframes: what comes over the preview or the reserved status area, or leaves the canvas. */
 const loops=(P,g)=>{const out=[];for(const t of P)for(let i=0;i<t.pts.length-1;i++)for(let s=0;s<4;s++){const x=g.main.l+t.pts[i][0]+(t.pts[i+1][0]-t.pts[i][0])*s/4,y=g.main.t+t.pts[i][1]+(t.pts[i+1][1]-t.pts[i][1])*s/4;
  if([g.cam,g.st].some(c=>x<c.r&&x+t.w>c.l&&y<c.b&&y+t.h>c.t)||x<g.main.l-1||y<g.main.t-1||x+t.w>g.main.r+1||y+t.h>g.main.b+1){out.push([t.id,Math.round(x),Math.round(y)]);i=t.pts.length}}return out};
 for(const [W,H] of [[1440,900],[390,844],[844,390]]){
  await p.emulate({width:W,height:H,dpr:W===1440?1:2,mobile:W!==1440});await ev(p,`__deny=false;__throw='';__frame='none';true`);
  await p.clickOn('[data-gesture]');await wait(900);
  await ev(p,`window.__an=Object.fromEntries([...document.querySelectorAll('.gs-tok:not(.gs-fly)')].map(e=>[e.dataset.id,e.getAnimations()[0]]));true`);
  const g0=await geo(p),P0=await ev(p,PATHS),hit=loops(P0,g0);
  check(`${W}px wide, ${H}px high: over one full loop of every path, no animal and not the line is over the preview or the status area`,P0.length===6&&P0.every(t=>t.pts.length>100)&&hit.length===0,{hit,main:g0.main,cam:g0.cam,st:g0.st});
  if(W!==844){
   const read=await ev(p,`(()=>{const s=document.querySelector('.gs-state'),y=document.querySelector('.gs-why'),st=document.querySelector('.gs-status'),c=document.querySelector('.gs-cam').getBoundingClientRect(),was=[s.textContent,y.textContent];const out=${JSON.stringify(MSGS)}.map(([a,b])=>{s.textContent=a;y.textContent=b;const r=st.getBoundingClientRect(),g=document.createRange();g.selectNodeContents(st);const q=[...g.getClientRects()].filter(x=>x.width);return {t:(a+' '+b).trim(),lines:new Set(q.map(x=>Math.round((x.top+x.bottom)/2/8))).size,h:r.height,l:Math.abs(r.left-c.left),r:Math.abs(r.right-c.right),fits:q.length>0&&q.every(x=>x.left>=c.left-1&&x.right<=c.right+1&&x.top>=r.top-3&&x.bottom<=r.bottom+3)&&st.scrollHeight<=st.clientHeight+1&&st.scrollWidth<=st.clientWidth}});s.textContent=was[0];y.textContent=was[1];return out})()`);
   check(`${W}px: every message is fully readable in the three lines, no wider than the preview, lined up with its edges`,read.every(x=>x.fits&&x.l<=1&&x.r<=1&&Math.abs(x.h-48)<1),read.filter(x=>!x.fits||x.l>1||x.r>1||Math.abs(x.h-48)>=1));
   check(`${W}px: ...and the area is on screen, above the dock`,g0.st.b<=g0.main.b&&g0.st.l>=0&&g0.st.r<=W,g0);
   /* The real thing: the detector throws a long error. */
   await ev(p,`__throw='Encountered multiple errors: INTERNAL: Graph has errors: Calculator::Process() for node failed: RET_CHECK failure';true`);await wait(500);
   const said=await ev(p,`document.querySelector('.gs-status').innerText.replace(/\\s+/g,' ')`),P1=await ev(p,PATHS),g1=await geo(p);
   check(`${W}px: a detector error says so in its short wording`,/detector error, reload the page$/.test(said),said);
   await p.shot(SHOTS+`/gesture-status-${W}-longest.png`);
   await ev(p,`__throw='';true`);await wait(400);const P2=await ev(p,PATHS);
   check(`${W}px: changing the status text moves no animal: the same animations on the same paths, the preview where it was`,[P1,P2].every(P=>P.every((t,i)=>t.same&&JSON.stringify(t.pts)===JSON.stringify(P0[i].pts)))&&JSON.stringify(g1.cam)===JSON.stringify(g0.cam)&&JSON.stringify(g1.corner)===JSON.stringify(g0.corner),{same:P1.map(t=>t.same),g0:g0.corner,g1:g1.corner});
   for(const [k,emoji] of [["motion","🦝"],["cat","🐱"],["squid","🦑"],["octopus","🐙"]]){
    await ev(p,`__seen.clear();__frame='${k}';true`);let on=false;for(let i=0;i<40&&!on;i++){await wait(100);on=await ev(p,`!!document.querySelector('.gs-img.on,.gs-big.on')`)}
    await wait(600);const seen=await ev(p,`[...__seen]`),c=await ev(p,`(()=>{const e=document.querySelector('.gs-img.on,.gs-big.on');if(!e)return null;const a=e.getBoundingClientRect(),k=document.querySelector('.gs-corner').getBoundingClientRect();return a.right<=k.left||a.bottom<=k.top})()`);
    check(`${W}px: ${emoji}'s frames trigger ${emoji} only, shown clear of the preview and the status area`,on&&c===true&&seen.includes(emoji+" detected")&&!seen.some(x=>/detected/.test(x)&&x!==emoji+" detected"),{seen,c});
    await ev(p,`__frame='none';true`);for(let i=0;i<40&&(await ev(p,`!!document.querySelector('.gs-img.on,.gs-big.on,.gs-fly')`));i++)await wait(100);
   }
  }
  await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 }

 check("no frame left the browser: no request outside this origin",JSON.stringify(await ev(p,`__ext.filter(u=>!/fonts\\.(googleapis|gstatic)\\.com/.test(u))`))==="[]",await ev(p,`__ext`));
 check("no page errors",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));

 // ---- a pose gesture still works as in Step 83, beside the motion ----
 const FX=JSON.parse(FRAMES), raccoon=JSON.parse(readFileSync(new URL("../../gesture/gestures/raccoon.json",import.meta.url),"utf8"));
 const cat=JSON.parse(readFileSync(new URL("../../gesture/gestures/cat.json",import.meta.url),"utf8"));
 const dirOf=g=>g.direction&&Object.keys(g.direction).filter(k=>k!=="share");
 check("the shipped raccoon is a motion: openness, and a direction bound set by enroll",raccoon.kind==="motion"&&raccoon.signal==="openness"&&raccoon.hands===2&&raccoon.cycles===2&&raccoon.window===2500&&raccoon.minAmplitude>0&&!raccoon.placement&&!raccoon.templates&&dirOf(raccoon).length===1&&raccoon.direction.share>0.5,{...raccoon,enrolled:undefined});
 const sq=JSON.parse(readFileSync(new URL("../../gesture/gestures/squid.json",import.meta.url),"utf8")),oc=JSON.parse(readFileSync(new URL("../../gesture/gestures/octopus.json",import.meta.url),"utf8"));
 check("the shipped squid: one hand, the wiggle, a direction bound, still its emoji and alive",sq.kind==="motion"&&sq.hands===1&&sq.signal==="wiggle"&&sq.minWiggle>0&&sq.direction&&sq.emoji==="🦑"&&!sq.image&&sq.motion==="alive"&&!sq.display,{...sq,enrolled:undefined});
 check("the shipped octopus: one hand, a pose held 1000ms, still, its emoji",oc.kind==="pose"&&oc.hands===1&&oc.holdMs===1000&&oc.maxWiggle>0&&oc.templates.length>0&&oc.emoji==="🐙"&&!oc.image&&oc.motion==="still"&&!oc.display,{...oc,templates:oc.templates.length,negatives:undefined,enrolled:undefined});
 check("the shipped cat is a motion too: fold, the same rule, its own direction bound, its own image",cat.kind==="motion"&&cat.signal==="fold"&&cat.hands===2&&cat.cycles===2&&cat.window===2500&&cat.minAmplitude>0&&dirOf(cat).length===1&&cat.direction.share>0&&cat.image==="cat.png"&&cat.emoji==="🐱",{...cat,enrolled:undefined});
 const dseq=[...FX.open.slice(0,8),...FX.fists,...FX.open.slice(8,16)].map((frame,i)=>({t:Math.round(i*1000/30),frame}));
 const dummy=enroll({frames:dseq,others:raccoon.templates||[]});
 check("a pose (two fists) enrolls from its fixtures",!dummy.error&&dummy.acc>=0.9&&dummy.rej>=0.98,dummy.error);
 const CAT=existsSync(new URL("../../gesture/cat.png",import.meta.url))?"/gesture/cat.png":"/gesture/raccoon_rose.jpg";
 const SPANIEL=JSON.parse(readFileSync(new URL("../../gesture/gestures/spaniel.json",import.meta.url),"utf8"));
 check("the shipped spaniel: display only, still, its image, nothing to match",JSON.stringify(SPANIEL)===JSON.stringify({id:"spaniel",emoji:"🐶",image:"spaniel.jpg",motion:"still",display:"only"}),SPANIEL);
 const LIB=[{...raccoon,image:"/gesture/"+raccoon.image},{id:"dummy",kind:"pose",emoji:"🐻",image:CAT,threshold:dummy.threshold,templates:dummy.templates,negatives:dummy.negatives},{id:"octopus",emoji:"🐙",motion:"still",display:"only",image:null},{id:"squid",emoji:"🦑",motion:"alive",display:"only",image:null},{...SPANIEL,image:"/gesture/"+SPANIEL.image}];
 await p.goto(`${B}/`);await wait(1800);await ev(p,STUBS);await ev(p,`window.__gestureLibrary=${JSON.stringify(LIB)};true`);
 await p.clickOn('[data-gesture]');await wait(600);
 await ev(p,`__everOn=false;__seen.clear();__frame='fists';true`);await wait(300);
 check("pose held 300ms: not yet (the 500ms hold)",!(await ev(p,`__everOn`)));
 await wait(400);
 check("pose held 700ms: 🐻 detected",(await onNow(p)).status==="🐻 detected");
 await ev(p,`__frame='none';true`);await wait(2400);
 check("pose gone: faded",!(await onNow(p)).on);
 await ev(p,`__everOn=false;__frame='fists';true`);await wait(250);await ev(p,`__frame='none';true`);await wait(200);await ev(p,`__frame='fists';true`);await wait(200);
 check("pose: a 200ms dropout inside the hold does not reset it",(await onNow(p)).status==="🐻 detected");
 await ev(p,`__frame='none';true`);await wait(2400);
 check("pose frames: the raccoon never fires",!(await ev(p,`__seen.has('🦝 detected')`)),await ev(p,`[...__seen]`));
 await ev(p,`__seen.clear();__frame='motion';true`);await wait(2500);
 check("motion frames: the raccoon fires, the pose never",(await onNow(p)).status==="🦝 detected"&&!(await ev(p,`__seen.has('🐻 detected')`)),await ev(p,`[...__seen]`));
 await ev(p,`__frame='none';true`);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 // ---- the animals drifting behind (two gestures here; the shipped library has one) ----
 const toks=()=>ev(p,`(()=>{const R=e=>{const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width}};const k=R(document.querySelector('.gs-corner')),m=R(document.querySelector('#gs-canvas'));
  const le=document.querySelector('.gs-line'),lc=getComputedStyle(le);return {corner:k,main:m,fly:!!document.querySelector('.gs-fly'),line:{...R(le),op:+lc.opacity,size:parseFloat(lc.fontSize),moving:le.getAnimations().length>0},t:[...document.querySelectorAll('.gs-tok:not(.gs-fly):not(.gs-line)')].map(e=>{const cs=getComputedStyle(e);return {id:e.dataset.id,...R(e),op:+cs.opacity,away:e.classList.contains('away'),border:cs.borderTopWidth,round:cs.borderTopLeftRadius,fit:e.querySelector('img')?getComputedStyle(e.querySelector('img')).objectFit:e.querySelector('.gs-emo')?'emoji':'none',sway:e.querySelector('.gs-face').getAnimations().length,moving:e.getAnimations().length>0}})}})()`);
 const clearOf=(x,c)=>x.r<=c.l||x.b<=c.t||x.l>=c.r||x.t>=c.b;
 for(const [W,H,size,label] of [[1440,900,72,"1440px"],[390,844,52,"390px"]]){
  await p.emulate(W===1440?{width:1440,height:900,dpr:1,mobile:false}:{width:390,height:844});
  await p.clickOn('[data-gesture]');await wait(900);await ev(p,`__frame='none';true`);
  let a=await toks();
  check(`${label}: one token per gesture, ${size}px circles, hairline border, the image cropped to cover, about 50% opacity`,a.t.length===LIB.length&&a.t.every(x=>Math.abs(x.w-size)<1.5&&x.border==="1px"&&x.round==="50%"&&(x.fit==="cover"||x.fit==="emoji"&&!["raccoon","dummy"].includes(x.id))&&Math.abs(x.op-0.5)<0.02&&x.moving),a.t);
  const seen=[];let clear=true,lineClear=true;for(let k=0;k<25;k++){a=await toks();seen.push(a.t.map(x=>[x.l,x.t]));if(!a.t.every(x=>clearOf(x,a.corner)&&x.l>=a.main.l-1&&x.r<=a.main.r+1&&x.t>=a.main.t-1&&x.b<=a.main.b+1))clear=false;if(!clearOf(a.line,a.corner))lineClear=false;await wait(100)}
  check(`${label}: the tokens drift, each on its own path`,a.t.every((x,i)=>Math.hypot(seen[0][i][0]-seen.at(-1)[i][0],seen[0][i][1]-seen.at(-1)[i][1])>10)&&Math.hypot(seen.at(-1)[0][0]-seen.at(-1)[1][0],seen.at(-1)[0][1]-seen.at(-1)[1][1])>1,seen.at(-1));
  check(`${label}: no two tokens on the same path`,a.t.every((x,i)=>a.t.every((y,j)=>j<=i||seen.some(s=>Math.hypot(s[i][0]-s[j][0],s[i][1]-s[j][1])>10))),seen.at(-1));
  check(`${label}: no token ever under the preview window or the status line, none outside the canvas area`,clear);
  check(`${label}: the line never under the preview window or the status line, ${size===72?18:15}px, on one line, drifting`,lineClear&&a.line.size===(size===72?18:15)&&a.line.b-a.line.t<26&&a.line.moving,a.line);
  await p.shot(SHOTS+`/gesture-drift-${W}-waiting.png`);
  await ev(p,`__frame='motion';true`);
  let fl=false;for(let k=0;k<30&&!(await ev(p,`!!document.querySelector('.gs-img.on')`));k++)await wait(100);
  fl=await ev(p,`!!document.querySelector('.gs-fly')`);
  await wait(700);
  const g=await geo(p);a=await toks();
  const fc=await ev(p,`(()=>{const f=document.querySelector('.gs-fly');if(!f)return null;const r=f.getBoundingClientRect();return [(r.left+r.right)/2,(r.top+r.bottom)/2]})()`);
  check(`${label}: a match sends its token to the centre, growing into the full image`,fl&&fc&&Math.abs(fc[0]-(g.img.l+g.img.r)/2)<3&&Math.abs(fc[1]-(g.img.t+g.img.b)/2)<3&&g.on&&g.centred&&g.clear,{fl,fc,img:g.img});
  check(`${label}: its own token has left the drift; the others dim to about 20% and keep drifting`,a.t.find(x=>x.id==="raccoon").away&&a.t.filter(x=>x.id!=="raccoon").every(x=>Math.abs(x.op-0.2)<0.02&&x.moving),a.t);
  check(`${label}: the line dims to 20% with them and keeps drifting; it never comes forward`,Math.abs(a.line.op-0.2)<0.02&&a.line.moving&&!(await ev(p,`!!document.querySelector('.gs-fly.gs-line')`)),a.line);
  await p.shot(SHOTS+`/gesture-drift-${W}-triggered.png`);
  await ev(p,`__frame='still';true`);
  for(let k=0;k<40&&(await ev(p,`!!document.querySelector('.gs-img.on')||!!document.querySelector('.gs-fly')`));k++)await wait(100);
  await wait(500);a=await toks();
  check(`${label}: after the fade-out every token drifts again, at full opacity, the image gone`,!a.fly&&a.t.every(x=>!x.away&&x.moving&&Math.abs(x.op-0.5)<0.02)&&!(await onNow(p)).on,a);
  check(`${label}: and the line is back to its own opacity`,Math.abs(a.line.op-0.85)<0.02,a.line);
  await ev(p,`__frame='none';true`);
  await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 }
 // reduced motion: still tokens in a scatter, a plain fade
 await ev(p,`window.__mm=matchMedia;window.matchMedia=q=>/prefers-reduced-motion/.test(q)?{matches:true,media:q,addEventListener(){},removeEventListener(){}}:__mm(q);true`);
 await p.emulate({width:1400,height:900,dpr:1,mobile:false});await p.clickOn('[data-gesture]');await wait(500);
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(500);
 let r1=await toks();await wait(1200);let r2=await toks();
 check("reduced motion: the line stands still too, clear of the preview",!r1.line.moving&&Math.abs(r1.line.l-r2.line.l)<0.5&&Math.abs(r1.line.t-r2.line.t)<0.5&&clearOf(r1.line,r1.corner),r1.line);
 check("reduced motion: no sway either, the squid as still as the rest",r1.t.every(x=>x.sway===0)&&r1.t.some(x=>x.id==="squid"),r1.t);
 check("reduced motion: the tokens stand still, apart, clear of the preview",r1.t.every((x,i)=>!x.moving&&Math.abs(x.l-r2.t[i].l)<0.5&&Math.abs(x.t-r2.t[i].t)<0.5&&clearOf(x,r1.corner))&&Math.hypot(r1.t[0].l-r1.t[1].l,r1.t[0].t-r1.t[1].t)>72,r1.t);
 await ev(p,`__frame='motion';true`);for(let k=0;k<30&&!(await ev(p,`!!document.querySelector('.gs-img.on')`));k++)await wait(100);
 check("reduced motion: a match is a plain fade, no token flies",(await onNow(p)).on&&!(await ev(p,`!!document.querySelector('.gs-fly')`)));
 await ev(p,`__frame='none';true`);await wait(2400);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 await ev(p,`window.matchMedia=__mm;true`);
 check("no page errors with both kinds",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));

 // ---- the recorded clip through the page's own pipeline: the real camera
 // path (getUserMedia), ui.js, the shipped library, MediaPipe from the CDN.
 // Only when the clip is on this machine (it is not committed). ----
 const CLIPS=[["raccoon_paws.mov","🦝","/gesture/raccoon_rose.jpg"],["cat_paws.mov","🐱","/gesture/cat.png"],
  ["squid_alive.mov","🦑","emoji 🦑"],["squid_alive.mov","🦑","emoji 🦑",[],"hflip"],["octopus_still.mov","🐙","emoji 🐙",["-ss","4.5","-to","6.5"]],["octopus_still.mov","🐙","emoji 🐙",["-ss","4.5","-to","6.5"],"hflip"]];
 for(const [file,emoji,src,cut=[],flip=null] of CLIPS){
  const name=file+(cut.length?` ${cut[1]}-${cut[3]}s`:"")+(flip?" mirrored":"");
  const CLIP=new URL("../../import/gesture/"+file,import.meta.url).pathname;
  if(!existsSync(CLIP)){console.log(`clip: personal-agent/import/gesture/${file} is not here: its pipeline check is skipped`);continue}
  const webm=SP+"/"+name.replace(/[^a-z0-9.]+/gi,"_")+".webm";
  execFileSync("ffmpeg",["-v","error","-y",...cut,"-i",CLIP,"-an","-vf",(flip?"hflip,":"")+"scale=960:-2","-c:v","libvpx-vp9","-b:v","2M","-deadline","realtime",webm]);
  const b64=readFileSync(webm).toString("base64");
  await p.goto(`${B}/`);await wait(1800);
  await ev(p,`(async()=>{window.__errs=[];addEventListener('error',e=>__errs.push(e.message||''),true);addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));
   const bin=Uint8Array.from(atob(${JSON.stringify(b64)}),c=>c.charCodeAt(0));
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.src=URL.createObjectURL(new Blob([bin],{type:'video/webm'}));
   await new Promise(r=>v.addEventListener('canplay',r,{once:true}));window.__clip=v;window.__shows=[];window.__tracks=[];window.__said=[];
   new MutationObserver(()=>{const e=document.querySelector('.gs-state');if(e&&__said.at(-1)!==e.textContent)__said.push(e.textContent)}).observe(document.body,{subtree:true,childList:true,characterData:true});
   new MutationObserver(()=>{const i=document.querySelector('.gs-img'),bg=document.querySelector('.gs-big'),io=!!(i&&i.classList.contains('on')),bo=!!(bg&&bg.classList.contains('on')),on=io||bo;if(on!==window.__lastOn){window.__lastOn=on;__shows.push([on,+v.currentTime.toFixed(2),io?i.getAttribute('src'):bo?'emoji '+bg.textContent:''])}}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{v.currentTime=0;await v.play();const st=v.captureStream();st.getTracks().forEach(t=>__tracks.push(t));return st}}});
   return true})()`);
  /* Once to load the models from the CDN, then again from the clip's start. */
  await p.clickOn('[data-gesture]');
  for(let k=0;k<120&&!(await ev(p,`/swings|hand|wiggle/.test(document.querySelector('.gs-why').textContent)||document.querySelector('.gs-state').textContent!=='waiting'`));k++)await wait(250);
  await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(400);
  await ev(p,`__shows=[];__lastOn=false;__clip.pause();true`);
  await p.clickOn('[data-gesture]');
  for(let k=0;k<60&&!(await ev(p,`__clip.ended`));k++)await wait(250);
  await wait(300);
  const shows=await ev(p,`__shows`), errs=await ev(p,`__errs`), ons=shows.filter(([on])=>on);
  console.log(`clip: ${name} through the page's own pipeline: image on/off at clip seconds ${JSON.stringify(shows)}`);
  check(`${name}, through the page's own pipeline: shows ${emoji} only (never the octopus or the squid), first at ${ons.length?ons[0][1]+"s":"never"}`,ons.length>0&&ons.every(x=>x[2]===src),{shows,errs,status:await onNow(p)});
  const spOn=await ev(p,`({drifting:document.querySelector('.gs-tok[data-id="spaniel"]')?.getAnimations().length>0,away:document.querySelector('.gs-tok[data-id="spaniel"]')?.classList.contains('away'),said:__said.filter(t=>t.includes('🐶'))})`);
  check(`${name}: the spaniel never triggers, it only drifts`,!shows.some(x=>/spaniel|🐶/.test(x[2]))&&spOn.drifting&&!spOn.away&&spOn.said.length===0,{shows,spOn});
  const models=await ev(p,`performance.getEntriesByType('resource').map(e=>e.name).filter(u=>/\\.(task|tflite)$/.test(u))`);
  check("only the hand model is loaded, no face model, for a library of motions",models.length===1&&/hand_landmarker/.test(models[0]),models);
  await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300);
 }

 // ---- the holiday effect on 🪄 (holiday/fx.js, Calendar's own): behind
 // everything, dimmed with the animals, never in the hands' way ----
 {
  const FAKE=iso=>`(()=>{const R=window.__RealDate||Date;window.__RealDate=R;const off=new R(${JSON.stringify(iso)}).getTime()-R.now();class F extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}window.Date=F;return true})()`;
  const hs=()=>ev(p,`window.paHoliday?{...paHoliday.state(),dom:document.querySelectorAll('.hfx-canvas').length,greets:document.querySelectorAll('.hfx-greet').length}:null`);
  const leave=async()=>{await p.clickOn('#tabs .tab[data-id]:not([data-gesture]):not([data-thought]):not([data-targets])');await wait(300)};
  /* Detection calls a second, with the four animals drifting, no hands. */
  const rate=async()=>{await ev(p,`__frame='none';true`);await wait(800);const a=await ev(p,`[__ts.length,performance.now()]`);await wait(4000);const z=await ev(p,`[__ts.length,performance.now()]`);return (z[0]-a[0])/((z[1]-a[1])/1000)};
  await p.emulate({width:1440,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/`);await wait(1800);await ev(p,STUBS);await ev(p,FAKE("2026-07-15T12:00:00"));
  await p.clickOn('[data-gesture]');await wait(900);
  let h=await hs();
  check("🪄 on a day with no effect (Jul 15, 2026, a month with no line): no canvas, no greeting",h&&h.effect===null&&h.dom===0&&h.greets===0&&!h.running,h);
  const r0=await rate();
  await leave();
  await p.goto(`${B}/?fx=christmas`);await wait(1800);await ev(p,STUBS);
  await p.clickOn('[data-gesture]');await wait(900);
  h=await hs();
  check("🪄 ?fx=christmas: the effect runs on 🪄, its greeting at the top",h.host==="gesture"&&h.effect==="christmas"&&h.running&&h.dom===1&&h.greets===1&&h.greeting==="Merry Christmas, A&Y",h);
  const r1=await rate();
  console.log(`detection frame rate on 🪄, 1440px: ${r0.toFixed(1)}/s without the effect, ${r1.toFixed(1)}/s with it`);
  check("the detection frame rate with the effect is within 10% of the rate without it",r0>10&&Math.abs(r1-r0)<=0.1*r0,{without:r0,with:r1});
  h=await hs();
  check("🪄: the effect draws at most 30 frames a second",h.fps===30&&h.frames/h.t<=31.5&&h.frames/h.t>=15,{fps:h.frames/h.t});
  const order=await ev(p,`(()=>{const s=document.querySelector('.gs-stage'),k=[...s.children],i=c=>k.findIndex(e=>e.matches(c));const cv=document.querySelector('.hfx-canvas'),cs=getComputedStyle(cv);
   return {canvas:i('.hfx-canvas'),greet:i('.hfx-greet'),drift:i('.gs-drift'),img:i('.gs-img'),big:i('.gs-big'),inStage:cv.parentNode===s,cornerOut:!s.contains(document.querySelector('.gs-corner')),pe:cs.pointerEvents,gpe:getComputedStyle(document.querySelector('.hfx-greet')).pointerEvents,z:cs.zIndex,gz:getComputedStyle(document.querySelector('.hfx-greet')).zIndex}})()`);
  check("🪄: the effect is first in the stage, behind the drifting animals and line, the image and the emoji, with the preview and status line above the stage; pointer-events none",order.inStage&&order.canvas===0&&order.greet===1&&order.drift>order.greet&&order.img>order.drift&&order.big>order.drift&&order.cornerOut&&order.pe==="none"&&order.gpe==="none"&&order.z==="auto"&&order.gz==="auto",order);
  const op=()=>ev(p,`[+getComputedStyle(document.querySelector('.hfx-canvas')).opacity,+getComputedStyle(document.querySelector('.hfx-greet')).opacity]`);
  await p.shot(SHOTS+"/gesture-holiday-1440-waiting.png");
  /* Each animal's own frames, with the effect running: only its own animal. */
  const ALL=["🦝","🐱","🦑","🐙"];
  for(const [k,emoji] of [["motion","🦝"],["cat","🐱"],["squid","🦑"],["octopus","🐙"]]){
   await ev(p,`__everOn=false;__seen.clear();__frame='${k}';true`);
   let on=false;for(let i=0;i<40&&!on;i++){await wait(100);on=await ev(p,`!!document.querySelector('.gs-img.on,.gs-big.on')`)}
   await wait(700);
   const seen=await ev(p,`[...__seen]`),o=await op(),s=await hs();
   check(`with the effect running, ${emoji}'s frames trigger ${emoji} only`,on&&seen.includes(emoji+" detected")&&!ALL.filter(x=>x!==emoji).some(x=>seen.includes(x+" detected")),seen);
   check(`${emoji} shown: the effect dims to 20% with the animals, and keeps running`,Math.abs(o[0]-0.2)<0.02&&Math.abs(o[1]-0.2)<0.02&&s.running&&s.dom===1,{o,s});
   if(k==="motion")await p.shot(SHOTS+"/gesture-holiday-1440-triggered.png");
   await ev(p,`__frame='none';true`);
   for(let i=0;i<40&&(await ev(p,`!!document.querySelector('.gs-img.on,.gs-big.on')`));i++)await wait(100);
   await wait(600);
   const back=await op();
   check(`${emoji} faded out: the effect is back to full`,back[0]===1&&back[1]>0.9,back);
  }
  /* The greeting at the top centre, clear of the preview and the status line. */
  for(const [W,H] of [[1440,900],[390,844]]){
   if(W===390){await leave();await p.emulate({width:390,height:844});await p.clickOn('[data-gesture]');await wait(900)}
   const g=await ev(p,`(()=>{const R=e=>{const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width}};const m=R(document.querySelector('#gs-canvas')),gr=R(document.querySelector('.hfx-greet')),c=R(document.querySelector('.gs-cam')),s=R(document.querySelector('.gs-status')),cv=R(document.querySelector('.hfx-canvas'));const e=document.querySelector('.hfx-greet'),cs=getComputedStyle(e);
    return {m,gr,c,s,cv,font:cs.fontFamily,italic:cs.fontStyle,color:cs.color,vis:cs.visibility,top:R(document.querySelector('header.top')),dock:R(document.querySelector('#dock'))}})()`);
   const ov=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
   check(`${W}px 🪄: the greeting one line at the top centre, the A&Y serif italic in muted gold, over neither the preview nor the status line`,g.vis==="visible"&&Math.abs((g.gr.left+g.gr.right)/2-(g.m.left+g.m.right)/2)<=1.5&&g.gr.top-g.m.top>=8&&g.gr.top-g.m.top<=24&&g.gr.bottom-g.gr.top<32&&/Cormorant/.test(g.font)&&g.italic==="italic"&&!ov(g.gr,g.c)&&!ov(g.gr,g.s),g);
   check(`${W}px 🪄: the canvas is the 🪄 area's box, over neither the tab bar nor the dock`,Math.abs(g.cv.left-g.m.left)<1&&Math.abs(g.cv.top-g.m.top)<1&&Math.abs(g.cv.right-g.m.right)<1&&g.cv.bottom<=g.m.bottom+1&&!ov(g.cv,g.top)&&!ov(g.cv,g.dock),g);
   if(W===390){
    await p.shot(SHOTS+"/gesture-holiday-390-waiting.png");
    await ev(p,`__frame='motion';true`);for(let i=0;i<30&&!(await ev(p,`!!document.querySelector('.gs-img.on')`));i++)await wait(100);await wait(700);
    const o=await op();
    check("390px 🪄: 🦝 shown, the effect dimmed to 20%",Math.abs(o[0]-0.2)<0.02,o);
    await p.shot(SHOTS+"/gesture-holiday-390-triggered.png");
    await ev(p,`__frame='none';true`);await wait(2400);
   }
  }
  await leave();
  h=await hs();
  check("leaving 🪄 for Calendar: nothing of the effect left in 🪄's stage; Calendar's own, one canvas, takes over",h.host==="calendar"&&h.dom===1&&h.greets<=1&&await ev(p,`!document.querySelector('.gs-stage .hfx-canvas,.gs-stage .hfx-greet')`),h);
  await p.clickOn('#tabs [data-id="launch"]');await wait(400);h=await hs();
  check("then on Launch: no canvas, no greeting, the loop stopped",h.effect===null&&h.dom===0&&h.greets===0&&!h.running,h);
  check("no page errors with the effect",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));
  await p.emulate({width:1300,height:950,dpr:1,mobile:false});
 }

 // ---- Alex ----
 await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);for(let k=0;k<40&&!(await ev(p,`!!document.querySelector('[data-gesture]')`));k++)await wait(100);await wait(300);
 check("alex-phone: one 🪄 tab, last on screen; no Targets or Sweet Spot; Train of Thought as before, shared",await ev(p,`(()=>{const T=[...document.querySelectorAll('#tabs .tab')];const last=[...T].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).at(-1);return T.filter(t=>t.dataset.gesture).length===1&&last.dataset.gesture==='1'&&!document.querySelector('[data-targets],[data-pipe]')&&!!document.querySelector('[data-thought]')})()`));
 await ev(p,STUBS);
 await p.clickOn('[data-gesture]');await wait(600);
 check("alex-phone: 🪄 opens, the camera runs",await ev(p,`document.body.classList.contains('gesture-open')`)&&await live(p)===1);
 await ev(p,`__frame='motion';true`);await wait(2000);
 check("alex-phone: the motion shows the image",(await onNow(p)).on);
 await ev(p,`__frame='none';true`);
 await p.clickOn('#tabs .tab[data-id]:not([data-gesture])');await wait(400);
 check("alex-phone: leaving stops every track",await ev(p,`__tracks.length>0&&__tracks.every(t=>t.readyState==='ended')`));
 const st=await ev(p,`Promise.all(['/api/targets','/api/targets/access','/api/pipeline','/api/thought'].map(u=>fetch(u).then(r=>r.status)))`);
 check("alex-phone: the APIs answer as before (targets 403, pipeline 404, thought shared 200)",st[0]===403&&st[1]===403&&st[2]===404&&st[3]===200,st);
 check("no page errors on Alex's link",JSON.stringify(await ev(p,`__errs`))==="[]",await ev(p,`__errs`));
}catch(e){bad++;console.log("FAIL threw",e.message)}
finally{await b.close();rmSync(prof,{recursive:true,force:true})}
console.log(`${ok} passed, ${bad} failed`);
