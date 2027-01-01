/* 📅 Calendar's New Year countdown, 2026 into 2027: the engine.

   Each picture opens as one small firework; its sparks fall and build the
   picture from the ground up; then it holds still. Twenty seconds of
   countdown, shared evenly by the pictures before midnight, then 2027.

   To add a scene: a new file in this folder, one line in ORDER below, one
   line in sw.js's list. Nothing else.

   holiday/fx.js loads this file only when it is wanted (from 23:55 on Dec
   31, 2026, a tap on the star in January 2027, or ?fx=countdown), afresh
   each time, so a copy of the app already open gets scenes added since. It
   hands in window.paCountdownEnv: { midnight, open(), area(), hold(on),
   played }. This file answers with window.paCountdown,
   once its scenes have loaded (window.paCountdownLoading).

   The drawing, from here to "the app's side", is the approved one, as it
   was handed over; the few places the app needs are marked "app". */
(() => {
"use strict";
const ORDER = [
  "home",
  "cap",
  "stage",
  "desk",
  "north",
  "year"        // always last: it starts at midnight
];
let shown=-1;   /* app: the scene on screen */
/* ===== the engine: one firework, its sparks fall, the picture rises from the ground up, then it holds still ===== */
let seed=5;const R=(a=0,b=1)=>{seed=(seed*16807)%2147483647;return a+(seed/2147483647)*(b-a)},cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ss=v=>{v=cl(v);return v*v*(3-2*v)};
/* a smooth closed or open curve through points */
const curve=(p,shut=1)=>{const n=p.length,g=i=>shut?p[(i+n)%n]:p[cl(i,0,n-1)];let d=`M${p[0]}`;for(let i=0;i<(shut?n:n-1);i++){const a=g(i-1),b=g(i),c=g(i+1),e=g(i+2),t=.17;d+=`C${b[0]+(c[0]-a[0])*t} ${b[1]+(c[1]-a[1])*t} ${c[0]-(e[0]-b[0])*t} ${c[1]-(e[1]-b[1])*t} ${c}`}return new Path2D(d+(shut?'Z':''))};

const TEN=20,END=300,RATE=14/7.6,PRE=.35,FAST=1.8,LAG=.35;       /* the countdown is twenty seconds: a scene that names its secs gets RATE times as long and plays that much slower, the others share the rest evenly; 2027 stays until End, or END seconds after midnight; each firework opens PRE seconds early, over the picture before it, and runs FAST times its drawn speed; a scene's moving part is LAG seconds ahead to match */
const SCENES=[],scene=o=>SCENES.push(o);
/* a scene: {name, sky(c), paint(c), bloom:[x,y,r], phone:[zoom,cx,cy], ground, more:[[t,x,y,r],...]}. 1000 x 600 units.
   Every scene but the last (2027, which starts at midnight) comes before midnight, in order. */
let cv,W=0,H=0,D=1,k=1,X=0,Y=0,wipe=document.createElement('canvas'),MADE=new Map();
const mk=()=>{const e=document.createElement('canvas');e.width=cv.width;e.height=cv.height;const c=e.getContext('2d');c.setTransform(k*D,0,0,k*D,X*D,Y*D);return c};
const plain=(c,f)=>{c.save();c.setTransform(1,0,0,1,0,0);f();c.restore()};
const glow=(c,x,y,r,q,a,ry=r)=>{c.save();c.globalCompositeOperation='lighter';c.translate(x,y);c.scale(1,ry/r);const g=c.createRadialGradient(0,0,0,0,0,r);for(let i=0;i<=8;i++)g.addColorStop(i/8,`rgba(${q},${a*Math.pow(1-ss(i/8),1.4)})`);c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore()};
/* light along the edge of a shape that faces (dx,dy): the shape, minus itself pushed away from the light */
function edge(c,shape,dx,dy,soft,col,a,end){const m=mk(),far=20000;m.fillStyle='#fff';shape(m);const e=mk();plain(e,()=>e.drawImage(m.canvas,0,0));e.globalCompositeOperation='destination-out';plain(e,()=>{e.shadowColor='#000';e.shadowBlur=soft*k*D;e.shadowOffsetX=far+dx*k*D;e.shadowOffsetY=dy*k*D;e.drawImage(m.canvas,-far,0)});e.globalCompositeOperation='source-in';e.fillStyle=col;e.fillRect(-4000,-4000,9000,9000);if(end){e.globalCompositeOperation='destination-out';const g=e.createLinearGradient(0,end-70,0,end);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');e.fillStyle=g;e.fillRect(-4000,end-70,9000,9000)}c.save();c.globalCompositeOperation='lighter';c.globalAlpha=a;plain(c,()=>c.drawImage(e.canvas,0,0));c.restore()}
const dot=(c,x,y,r,col,a)=>{c.globalAlpha=cl(a);c.fillStyle=col;c.beginPath();c.arc(x,y,Math.max(r,.45/k),0,6.3);c.fill()};

const TAU=2.39996,rays=Array.from({length:150},(_,i)=>{const z=1-2*(i+.5)/150,q=Math.sqrt(1-z*z),a=i*TAU;return[q*Math.cos(a),z,.94+.06*Math.sin(i*5),q*Math.sin(a)]});
function view(o){const near=W<600,p=near&&o.phone||[1,500,300];k=Math.max(Math.min(W/1000,H/600),near?0:Math.min(H/600,W/(o.fit||1)))*p[0];X=W/2-p[1]*k;Y=H/2-p[2]*k}
/* paint a scene once per size: its sky, its picture, and the sparks, taken from the picture itself */
function made(o){if(MADE.has(o))return MADE.get(o);view(o);const S=mk(),P=mk();seed=5;o.sky(S);S.globalAlpha=1;seed=9;o.paint(P);seed=21;
 const sparks=[],q=document.createElement('canvas'),sw=q.width=420,sh=q.height=Math.round(420*cv.height/cv.width),z=q.getContext('2d',{willReadFrequently:true});z.drawImage(P.canvas,0,0,sw,sh);if(o.live){const L=mk();o.live(L,0);z.drawImage(L.canvas,0,0,sw,sh);L.canvas.width=0}const I=z.getImageData(0,0,sw,sh).data;
 for(let n=0;n<9e5&&sparks.length<2000;n++){const x=R(0,sw)|0,y=R(0,sh)|0,i=(y*sw+x)*4,l=(I[i]+I[i+1]+I[i+2])/765*I[i+3]/255;if(l<.09||R()>l*1.7)continue;sparks.push({x:(x+R())/sw*W,y:(y+R())/sh*H,c:['#FFC879','#FFC879','#FFDDA6','#FFB48C','#FFA7A0','#FFF0D2'][R(0,6)|0]})}
 const lo=o.ground||610,hi=lo-580;for(const p of sparks)p.o=cl((lo-(p.y-Y)/k)/(lo-hi))*.72+R(0,.07);
 /* where each spark waits in the bloom: the lowest leave first, and neighbours stay neighbours, so the falling lines never cross */
 const N=sparks.length,O=Array.from({length:N},(_,i)=>{const z=1-2*(i+.5)/N,q=Math.sqrt(1-z*z),a=i*TAU,e=.86+.14*((i*7919%97)/97);return[q*Math.cos(a)*e,z*e]}).sort((a,b)=>b[1]-a[1]);
 sparks.sort((a,b)=>a.o-b.o);for(let i=0;i<N;i+=130){const A=sparks.slice(i,i+130).sort((a,b)=>a.x-b.x),Q=O.slice(i,i+130).sort((a,b)=>a[0]-b[0]);A.forEach((p,j)=>{p.ox=Q[j][0];p.oy=Q[j][1]})}
 sparks.sort((a,b)=>a.c<b.c?-1:1);const m={S:S.canvas,P:P.canvas,sparks,lo};MADE.set(o,m);return m}
function fit(){const b=cv.getBoundingClientRect();if(b.width<2||(b.width===W&&b.height===H))return;W=b.width;H=b.height;D=ratio(W,H);/* app */cv.width=wipe.width=W*D;cv.height=wipe.height=H*D;free()/* app */}
/* the bloom: fine rays, pale at the heart, gold, then rose at the tips, each thinning toward its root */
const TONE=['#FFF3DA','#FFE2AE','#FFCB80','#FFB183','#FF9F98'];
function bloom(g,ox,oy,RR,u){const open=1-Math.exp(-8*u),gone=ss(1-(u-.42)/.62),px=Math.max(1,Math.min(k,2));if(u<0||gone<=0)return;
 const q=g.createRadialGradient(ox,oy,0,ox,oy,RR*1.7);q.addColorStop(0,`rgba(255,220,170,${.26*gone})`);q.addColorStop(.4,`rgba(255,170,130,${.09*gone})`);q.addColorStop(1,'rgba(255,160,130,0)');g.globalAlpha=1;g.fillStyle=q;g.fillRect(ox-RR*2,oy-RR*2,RR*4,RR*4);
 for(let j=0;j<5;j++){g.strokeStyle=TONE[j];g.lineWidth=(.35+j*.17)*px;for(let d=0;d<2;d++){g.globalAlpha=gone*(.16+j*.13)*(d?.55:1);g.beginPath();for(const[x,y,e,z]of rays){if((z<0)!==!!d)continue;const A=RR*open*e,a=.2+j*.16,b=a+.17,w=t=>oy+y*A*t+RR*.3*u*u*t*t;g.moveTo(ox+x*A*a,w(a));g.lineTo(ox+x*A*b,w(b))}g.stroke()}}
 g.fillStyle='#FFF6E4';for(const[x,y,e,z]of rays){const A=RR*open*e;g.globalAlpha=gone*(z<0?.45:.95);g.beginPath();g.arc(ox+x*A,oy+y*A+RR*.3*u*u,.85*px,0,6.3);g.fill()}}
/* a moving part's own clock: real time until its sparks have landed, then slowed so that it fills its turn */
const slow=(o,x)=>!o.secs||x<.62?x:.62+(x-.62)*(o.secs+LAG-.62)/(o.secs*RATE+LAG-.62);
/* the picture of a scene, T seconds into its turn; prev fades out under it */
function picture(g,o,T,prev,was){const m=made(o),u=(T+PRE)*FAST,full=(e,a)=>{if(a<=0)return;g.globalAlpha=a;g.drawImage(e,0,0)};
 g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';const a=prev?ss(T/.28):1;if(prev)full(made(prev).S,1);full(m.S,a);if(prev&&T<.22){let e=made(prev).P;if(prev.live){/* the picture before goes as it was left, moving part and all */const w=wipe.getContext('2d');w.setTransform(1,0,0,1,0,0);w.globalCompositeOperation='copy';w.drawImage(e,0,0);w.globalCompositeOperation='source-over';view(prev);w.setTransform(k*D,0,0,k*D,X*D,Y*D);prev.live(w,slow(prev,was+T+LAG));w.setTransform(1,0,0,1,0,0);e=wipe}full(e,1-ss(T/.22))}view(o);
 const up=cl(.197+(u-1.02)*1.467);if(up>=1)full(m.P,1);else if(up>0){const w=wipe.getContext('2d');w.globalCompositeOperation='copy';w.drawImage(m.P,0,0);w.globalCompositeOperation='destination-in';const y=(Y+(m.lo+30-up*760)*k)*D,q=w.createLinearGradient(0,y,0,y+120*k*D);q.addColorStop(0,'rgba(0,0,0,0)');q.addColorStop(1,'#000');w.fillStyle=q;w.fillRect(0,0,cv.width,cv.height);full(wipe,1)}/* the one part that moves, once its sparks have landed */if(o.live&&T+LAG>.62){g.save();g.beginPath();g.setTransform(k*D,0,0,k*D,X*D,Y*D);const a=ss((T+LAG-.62)/.2);if(a<1){const w=wipe.getContext('2d');w.setTransform(1,0,0,1,0,0);w.globalCompositeOperation='source-over';w.clearRect(0,0,cv.width,cv.height);w.setTransform(k*D,0,0,k*D,X*D,Y*D);o.live(w,slow(o,T+LAG));w.setTransform(1,0,0,1,0,0);g.setTransform(1,0,0,1,0,0);full(wipe,a)}else o.live(g,slow(o,T+LAG));g.restore()}g.globalAlpha=1}
/* its firework and its sparks; T is negative while the firework opens over the picture before */
function sparkle(g,o,T){const m=made(o),u=(T+PRE)*FAST;if(u<0)return;view(o);g.setTransform(D,0,0,D,0,0);g.globalCompositeOperation='lighter';g.lineCap='round';const[bx,by,br]=o.bloom,ox=X+bx*k,oy=Y+by*k,RR=br*k,px=Math.max(1,Math.min(k,2));
 for(const[t,x,y,r]of o.more||[])if(T>t&&T<t+2.2)bloom(g,X+x*k,Y+y*k,r*k,(T-t)*.5);
 if(u<1.8){bloom(g,ox,oy,RR,u);const open=1-Math.exp(-8*u);
  const at=(p,e)=>{const A=RR*open,x=ox+p.ox*A,y=oy+p.oy*A+RR*.3*Math.min(u,.9)**2,m=1-e,cy=y+(p.y-y)*.35,cx=x+(p.x-x)*.12;return[m*m*x+2*m*e*cx+e*e*p.x,m*m*y+2*m*e*cy+e*e*p.y]};
  for(let j=2;j>=0;j--){let col='';g.lineWidth=[.8,.55,.4][j]*.8*px;g.globalAlpha=[.75,.3,.12][j];for(const p of m.sparks){const q=(u-.4-p.o*.72)/.62;if(q<=0||q>1.12)continue;const a=at(p,ss(q-j*.03)),b=at(p,ss(q-(j+1)*.03));if(p.c!==col){if(col)g.stroke();col=p.c;g.strokeStyle=col;g.beginPath()}g.moveTo(b[0],b[1]);g.lineTo(a[0]+.01,a[1])}if(col)g.stroke()}
  g.fillStyle='#FFD9A0';m.sparks.forEach((p,i)=>{if((i%3)||(u-.4-p.o*.72)>0)return;const a=at(p,0);g.globalAlpha=cl(u/.2)*(.25+.4*Math.pow(.5+.5*Math.sin(u*9+i),3));g.fillRect(a[0]-.5*px,a[1]-.5*px,px*.95,px*.95)})}
 g.globalAlpha=1;g.globalCompositeOperation='source-over'}
/* t: seconds from midnight, negative before it. The night comes down in the second before the countdown */
const START=()=>-TEN;
function frame(g,t){const n=SCENES.length-1,s=START();if(t>=END+1||t<s-1){g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);return}
 const own=SCENES.slice(0,n).map(o=>(o.secs||0)*RATE),sum=own.reduce((a,b)=>a+b,0),open=own.filter(v=>!v).length,even=!open||sum>=TEN;let i=n,T=t,slot=even?TEN/n:own[n-1]||(TEN-sum)/open,was=slot;if(t<0){i=-1;T=t-s;do{if(++i)T-=slot;was=slot;slot=even?TEN/n:own[i]||(TEN-sum)/open}while(i<n-1&&T>=slot)}
 shown=i;/* app */picture(g,SCENES[i],T,i>0&&T<.28?SCENES[i-1]:null,was);sparkle(g,SCENES[i],T);if(i<n&&T>slot-PRE)sparkle(g,SCENES[i+1],T-slot);
 if(t<0&&t>=-TEN){const f=((t%1)+1)%1;g.setTransform(D,0,0,D,0,0);g.globalAlpha=1-f*.4;g.fillStyle='#FFEFD0';g.font=`400 ${Math.round(cl(W*.062,40,64))}px "Cormorant Garamond",Didot,Georgia,serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(String(Math.ceil(-t)),cl(W*.06,42,70),cl(H*.1,42,64));g.globalAlpha=1}
 const v=t<s?cl((t-s+1)/.5):cl(END+1-t);if(v<1){g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='destination-in';g.globalAlpha=v;g.fillRect(0,0,cv.width,cv.height);g.globalAlpha=1;g.globalCompositeOperation='source-over'}}

/* The progress bar, for a replay: one piece per picture, from the count of
   twenty to REST seconds after midnight. Dragging holds the picture at that
   moment (hold(t)); letting go plays on from there (go(t)). */
const REST=7;
function strip(hold,go){const e=document.createElement('input'),P=8,n=SCENES.length-1,own=SCENES.slice(0,n).map(o=>(o.secs||0)*RATE),each=(TEN-own.reduce((a,b)=>a+b,0))/Math.max(1,own.filter(v=>!v).length),at=[-TEN];for(const v of own)at.push(at[at.length-1]+(v||each));at[n]=0;at.push(REST);
 const x=t=>`calc(${P}px + (100% - ${2*P}px)*${((t+TEN)/(REST+TEN)).toFixed(4)})`,on='#FFD58A',off='rgba(255,239,208,.34)';let was=null,held=false;
 if(!document.getElementById('cd-bar-style')){const c=document.createElement('style');c.id='cd-bar-style';c.textContent=`.cd-bar{-webkit-appearance:none;appearance:none;box-sizing:border-box;height:44px;margin:0;padding:0;background:none;border:0;cursor:pointer;touch-action:none;outline:none}
.cd-bar::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:var(--b)}
.cd-bar::-moz-range-track{height:4px;border-radius:2px;background:var(--b)}
.cd-bar::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border:0;border-radius:50%;background:#FFEFD0;box-shadow:0 0 10px rgba(255,200,120,.7)}
.cd-bar::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#FFEFD0;box-shadow:0 0 10px rgba(255,200,120,.7)}
.cd-bar:focus-visible{outline:2px solid #FFEFD0;outline-offset:-6px;border-radius:12px}`;document.head.appendChild(c)}
 Object.assign(e,{type:'range',min:-TEN,max:REST,step:.05,value:-TEN,className:'cd-bar'});e.setAttribute('aria-label','Countdown position');
 const set=t=>{t=Math.round(cl(t,-TEN,REST)*20)/20;if(t===was)return;was=t;if(!held)e.value=t;const g=[];for(let i=0;i<=n;i++){const a=at[i],b=at[i+1],l=i?`calc(${x(a)} + 1.5px)`:'0%',q=i<n?`calc(${x(b)} - 1.5px)`:'100%',m=t<=a?l:t>=b?q:x(t);g.push(`transparent ${l}`,`${on} ${l}`,`${on} ${m}`,`${off} ${m}`,`${off} ${q}`,`transparent ${q}`)}e.style.setProperty('--b',`linear-gradient(90deg,${g.join()})`);let i=n;while(i&&t<at[i])i--;e.setAttribute('aria-valuetext',SCENES[i].name)};
 const free=()=>{if(held){held=false;go(+e.value)}};
 e.addEventListener('input',()=>{held=true;hold(+e.value)});for(const t of['change','pointerup','pointercancel','blur'])e.addEventListener(t,free);
 set(-TEN);return{e,set}}

/* ===== the app's side: the canvas, the clock, the ways in and out ===== */
const env = window.paCountdownEnv, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const STILL = 4;                 // s the still 2027 shows with reduced motion
const LAND = 3;                  // s after midnight the month turns behind the night
const BUDGET = 256e6;            // bytes the painted scenes may take: a big tablet with every scene stays inside its canvas limit
const SLOW = 34;                 // ms a frame: slower than this, the pixel ratio goes to 1
const FACE = '400 250px "Cormorant Garamond"';
let low = false, serif = false, run = null, g = null, raf = 0, timer = 0, seen = "", moved = 0, frames = 0, out = null, more = null, own = null, bar = null;

function ratio(w, h) {
  const d = Math.min(low ? 1 : 2, devicePixelRatio || 1);
  return Math.min(d, Math.sqrt(BUDGET / (8 * w * h * Math.max(1, SCENES.length))));
}
const drop = (o) => { const m = MADE.get(o); if (m) { m.S.width = m.P.width = 0; MADE.delete(o); } };
function free() { for (const o of [...MADE.keys()]) drop(o); MADE = new Map(); }
const last = () => SCENES[SCENES.length - 1];

/* The scenes' own files, in ORDER; one that fails to load is left out. */
const kit = { R, cl, ss, curve, glow, edge, dot, plain, mk, scene, px: () => k * D };
const query = (document.currentScript && document.currentScript.src.split("?")[1]) || "";
const loaded = (async () => {
  window.paCountdownScene = (f) => f(kit);
  /* The sound is an extra: without its file the countdown plays silent. */
  { const s = document.createElement("script"); s.src = "holiday/countdown-2027/sound.js" + (query ? "?" + query : ""); s.onload = s.onerror = () => s.remove(); document.head.appendChild(s); }
  const got = await Promise.all(ORDER.map((name) => new Promise((ok) => {
    const s = document.createElement("script");
    s.async = false;
    s.src = "holiday/countdown-2027/" + name + ".js" + (query ? "?" + query : "");
    s.onload = () => { s.remove(); ok(true); };
    s.onerror = () => { s.remove(); ok(false); };
    document.head.appendChild(s);
  })));
  if (!got[got.length - 1] || SCENES.length < 2) throw new Error("countdown: a scene is missing");
  return true;
})();
/* 2027 is lettered in the app's serif: painted before it came, it is painted again. */
const face = Promise.resolve().then(() => document.fonts.load(FACE, "2027")).catch(() => {})
  .then(() => { if (!serif) { serif = true; if (SCENES.length && MADE.has(last())) drop(last()); } });

/* Paint the scenes ahead, one at a time, when the page is idle. */
const idle = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 500 }) : setTimeout(ok, 30)));
async function ready() {
  const r = run;
  for (const o of calm ? [last()] : SCENES) {
    if (o === last() && !serif) await Promise.race([face, new Promise((ok) => setTimeout(ok, 4000))]);
    await idle();
    if (run !== r || !r) return;
    if (W > 1 && !(r.live && r.auto && SCENES.indexOf(o) < shown)) made(o);
  }
}

/* The canvas over Calendar's area, its exact box: never the tab bar or the
   dock. While that box is changing the picture is stretched; once it has
   been still a moment the scenes are painted again at the new size. */
function place() {
  const r = env.area().getBoundingClientRect(), box = [r.left, r.top, r.width, r.height].join();
  if (box !== seen) {
    seen = box; moved = performance.now();
    Object.assign(cv.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    Object.assign(out.style, { left: "auto", right: innerWidth - r.right + 14 + "px", top: r.top + 14 + "px" });
    Object.assign(more.style, { left: "auto", right: innerWidth - r.right + 22 + out.offsetWidth + "px", top: r.top + 14 + "px" });
    Object.assign(bar.e.style, { left: r.left + 20 + "px", top: r.bottom - 54 + "px", width: Math.max(0, r.width - 40) + "px" });
  }
  if (W < 2) { fit(); return true; }
  if ((r.width !== W || r.height !== H) && performance.now() - moved > 200) { fit(); ready().catch(fail); return true; }
  return false;
}
const quiet = (e) => { e.stopPropagation(); if (e.type === "mousedown" || e.type === "click") e.preventDefault(); };   // mousedown: the focus stays where it is
function begin(auto) {
  end();
  cv = document.createElement("canvas");
  cv.className = "cd-canvas";
  cv.setAttribute("aria-hidden", "true");
  /* Above the phone's day sheet (8), and first in the body, so under the Appearance panel (9). */
  Object.assign(cv.style, { position: "fixed", zIndex: "9", visibility: "hidden", touchAction: "none", cursor: "default" });
  for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"]) cv.addEventListener(t, quiet, { passive: false });
  cv.addEventListener("click", quiet);   // a stray tap never ends it: End and Escape do
  document.body.prepend(cv);
  /* The way out, at any moment: quiet while it counts, plain from midnight on. */
  const button = (text, name, label, act) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = text; b.className = name; b.setAttribute("aria-label", label);
    Object.assign(b.style, { position: "fixed", zIndex: "9", visibility: "hidden", boxSizing: "border-box", minWidth: "64px", height: "44px", padding: "0 20px", margin: "0", borderRadius: "999px", border: "1px solid rgba(255,239,208,.55)", background: "rgba(8,10,28,.45)", color: "#FFEFD0", font: '400 17px "Cormorant Garamond",Didot,Georgia,serif', letterSpacing: ".04em", cursor: "pointer", opacity: ".55", transition: "opacity .6s" });
    for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"]) b.addEventListener(t, (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); act(); });
    return b;
  };
  out = button("End", "cd-end", "End the New Year countdown", end);
  more = button("Replay", "cd-replay", "Play the New Year countdown again", again);   // there from midnight on
  /* The bar holds the picture while it is dragged, and the music rests. */
  bar = strip((t) => { if (!run || run.auto || run.M === null) return; run.held = t; try { if (music) music.rest(); } catch {} },
    (t) => { if (!run || run.auto || run.M === null) return; run.held = null; run.M = Date.now() - t * 1000; });
  Object.assign(bar.e.style, { position: "fixed", zIndex: "9", visibility: "hidden" });
  for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click"]) bar.e.addEventListener(t, (e) => e.stopPropagation());
  cv.after(bar.e, more, out);
  g = cv.getContext("2d");
  W = H = 0; seen = ""; shown = -1; frames = 0;
  run = { auto, M: auto ? env.midnight : null, live: false, landed: false, held: null, slow: [], prev: 0 };
  place();
}
/* Over: everything as it was, the bitmaps released. */
function end() {
  cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0;
  const r = run; run = null;
  removeEventListener("keydown", key, true);
  if (cv) { cv.remove(); cv.width = cv.height = 0; }
  if (out) { out.remove(); more.remove(); bar.e.remove(); out = more = bar = null; }
  free(); wipe.width = wipe.height = 0; g = null; W = H = 0; shown = -1;
  if (r && r.live) { env.hold(false); hush(); }
}
/* Replay: from the count of twenty again, in the same place. The calendar
   stays covered, and the sound stays allowed: the page closes it only once
   the picture is gone. A first showing that had no tap before it, and so no
   sound, gets its own from this tap. */
async function again() {
  const r = run;
  if (!r || !r.live || r.M === null) return;
  cancelAnimationFrame(raf); clearTimeout(timer); raf = timer = 0;
  r.M = null; r.auto = false; r.held = null; r.slow = []; r.prev = 0; shown = -1;
  more.style.visibility = "hidden"; setTimeout(() => { if (run === r && [document.body, more].includes(document.activeElement)) out.focus({ preventScroll: true }); }, 1000);   // on to End, but not at once: a second quick Enter must not close it
  try {
    if (music) music.stop();
    music = null; tune();
    const A = window.AudioContext || window.webkitAudioContext;
    if (!audio && A && window.paCountdownSound) { audio = own = own || new A(); audio.resume(); music = window.paCountdownSound(audio); }
  } catch { music = null; }
  try {
    await ready();
    if (run !== r) return;
    if (r.M === null) r.M = Date.now() + (TEN + .4) * 1000;
    step();
  } catch (e) { fail(e); }
}
function fail(e) { try { end(); } catch {} try { console.warn("countdown off:", e); } catch {} }
function key(e) {
  if (e.key !== "Escape" || !run || !run.live) return;
  e.preventDefault(); e.stopImmediatePropagation(); end();
}
function next(ms) { if (ms) { clearTimeout(timer); timer = setTimeout(step, ms); } else { cancelAnimationFrame(raf); raf = requestAnimationFrame(step); } }

/* Every moment is read from the clock: run.M is midnight, the real one or,
   for a replay, its own. */
function step() {
  if (!run) return;
  try {
    if (!env.open()) { end(); return; }
    if (run.held !== null) run.M = Date.now() - run.held * 1000;   // held by the bar
    const t = (Date.now() - run.M) / 1000, from = calm ? 0 : -TEN - 1, to = calm ? STILL : END + 1;
    if (t >= to) { end(); return; }
    if (document.hidden) { run.prev = 0; next(250); return; }
    const fresh = place();
    if (t < from) { next(Math.max(1, Math.min(250, (from - t) * 1000))); return; }
    if (!run.live) {
      if (run.auto && t >= (calm ? 1.5 : 0)) { end(); return; }   // first seen after midnight: not played
      run.live = true;
      if (run.auto) env.played = true;
      env.hold(true);
      tune();
      addEventListener("keydown", key, true);
      cv.style.visibility = out.style.visibility = "";
    }
    if (W > 1) {
      if (!calm) { frame(g, t); if (run.held === null) hear(t); }
      else if (fresh || !frames) { g.setTransform(1, 0, 0, 1, 0, 0); picture(g, last(), END, null); shown = SCENES.length - 1; }
      frames++;
      if (run.auto) for (let i = 0; i < shown - 1; i++) drop(SCENES[i]);   // a replay keeps them: the bar can go back
    }
    { const up = t >= 0 || calm; out.style.opacity = up ? "1" : ".55"; more.style.opacity = up ? "1" : "0"; more.style.visibility = t >= 0 && !calm ? "" : "hidden"; bar.e.style.visibility = run.auto || calm ? "hidden" : ""; bar.set(t); }
    if (t >= LAND && !run.landed) { run.landed = true; land(); }
    pace();
    next(0);
  } catch (e) { fail(e); }
}
/* Frames running long: the pixel ratio goes to 1, once. Single long frames
   (a scene being painted) do not count, the middle of the last 15 does. */
function pace() {
  const now = performance.now(), s = run.slow;
  if (run.prev) s.push(now - run.prev);
  run.prev = now;
  if (s.length > 15) s.shift();
  if (low || calm || D <= 1 || s.length < 15 || [...s].sort((a, b) => a - b)[7] <= SLOW) return;
  low = true; W = H = 0; fit(); run.prev = 0; ready().catch(fail);
}
/* Behind the night: December 2026 in Month view turns to January 2027, with
   the page's own arrow. Not while something is being typed or a day is
   open. The arrow draws the month anew, so a focused button gets its focus
   back on the new one. */
function land() {
  const area = env.area(), a = document.activeElement, q = (s) => area.querySelector(s);
  if (!q('[data-vw="month"][aria-pressed="true"]') || !q('.grid>.day[data-day="2026-12-15"]:not(.out)')) return;
  if (a && a !== bar.e && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
  if (q(".edit,.addfield input,#addfield input,.cov.on")) return;
  if (matchMedia("(max-width:760px)").matches && q(".agenda.up")) return;   // on a wide screen the day column is always there
  let back = null;
  if (a && area.contains(a)) {
    const at = ["data-nav", "data-vw", "data-pm", "data-act"].find((n) => a.hasAttribute(n));
    if (at) back = `[${at}="${a.getAttribute(at)}"]`;
  }
  const dock = document.querySelector("#dock"), up = !!dock && dock.classList.contains("open");
  q('[data-nav="1"]').click();
  if (up) dock.classList.add("open");   // on a phone a tap on Calendar folds the messages; this is not a tap
  if (back) { const e = q(back); if (e) e.focus({ preventScroll: true }); }
}
document.addEventListener("visibilitychange", () => { if (run && run.M !== null && !document.hidden) step(); });

/* Music: only if a tap let the page make sound (env.audio). It follows t,
   the clock, so it always agrees with the picture. */
let audio = null, music = null;
function tune() {
  try {
    audio = !calm && env.audio && window.paCountdownSound ? env.audio() : null;
    if (audio) { music = window.paCountdownSound(audio); audio.resume(); }
  } catch { audio = music = null; }
}
function hear(t) { try { if (music && audio.state === "running") music.at(t); } catch { music = null; } }
const hush = () => { try { if (music) music.stop(); if (audio) audio.suspend(); if (own) own.close(); } catch {} music = own = null; };

const api = {
  /* The real one: painted ahead, then played as the clock reaches it. */
  arm() {
    if (env.played) return;
    if (run) {
      /* A replay on screen as the real one starts: the real one takes over. */
      if (!calm && !run.auto && run.live && env.midnight - Date.now() <= (TEN + 1) * 1000) { run.auto = true; run.held = null; run.M = env.midnight; env.played = true; }
      return;
    }
    try { begin(true); ready().catch(fail); step(); } catch (e) { fail(e); }
  },
  /* From the start, now: the star, and ?fx=countdown. */
  async play() {
    if (run && (run.live || !run.auto)) return;
    try {
      begin(false);
      const r = run;
      await ready();
      if (run !== r) return;
      r.M = Date.now() + (calm ? 0 : (TEN + 1) * 1000);
      step();
    } catch (e) { fail(e); }
  },
  stop: end,
  /* On screen, or a replay about to be. */
  playing: () => !!run && (run.live || !run.auto),
  state: () => ({ busy: !!run, live: !!run && run.live, auto: !!run && run.auto, t: run && run.M !== null ? (Date.now() - run.M) / 1000 : null, shown: shown < 0 ? null : SCENES[shown].name,
    scenes: SCENES.map((o) => o.name), made: MADE.size, frames, D, low, serif, w: W, h: H, calm })
};
/* Handed over only once every scene it needs has loaded. */
window.paCountdownLoading = loaded.then(() => (window.paCountdown = api));
})();
