/* 📅 Calendar's seasonal effect (holiday/fx.js), on Calendar and on 🪄, with the browser's date
   faked: a Date that runs from a chosen moment, set in the page and then
   Calendar opened again, the way the effect reads the date.

   - every range's first and last day gives its effect; Nov 30, Jan 6,
     Jan 15, Jan 17, Mar 27 and Mar 29 give nothing; Mar 28 is Alex's
     birthday, the same effect as Jan 16 with its own name, no canvas and no greeting; the pure
     function agrees for every day of a leap year; midnight turns it over
   - Dec 31, 2026 and Jan 1, 2027 both read Happy New Year 2027
   - ?fx= previews at 1440px and 390px on Calendar and on 🪄, on none of
     the other five pages; anything else is ignored and nothing is stored
   - on 🪄: the same effect, half the stars, at most 30 frames a second,
     its canvas the 🪄 area's box and first in its stage, the greeting at
     the top centre clear of the preview; eight shooting stars in a row fly
     all eight directions on arcs; a date with no effect shows nothing;
     switching between Calendar and 🪄 leaves one effect running; leaving
     🪄 removes it; reduced motion and offline as on Calendar (the
     animals, the dimming and the detection rate: gesture-test)
   - christmas: one ribbon tree on Dec 24 and 25 only, on its own canvas in
     Calendar's header (pointer-events none, aria-hidden): at 1440, 1100 and
     390 px, in Month, Week, Day and Year, it covers no word, button, day
     cell or the ticker; scrolled, it is never over the day cells; the
     layout is the same with and without it; a sync or a re-render neither
     removes, doubles nor replays it; it draws above the sky; on 🪄 it sits
     beside the greeting, clear of it, the preview and the status line;
     nothing of the old tree of stars is left
   - the small gold star (Dec 1–25, Calendar's header): on Dec 22 alone, no
     tree, no greeting; a tap plays Christmas, the star stays put (within
     2 px of the tree's top star) and grows into it, one gold star only; a
     second tap folds it back; quick taps never leave a half-drawn tree; a
     reload is the normal day; on Dec 24 a tap folds the tree; none on Nov
     30 or Dec 26; at 1440 and 390, in all four views, its tap area covers
     no word or control; Enter works it; 🪄 shows Christmas while it is on;
     reduced motion: no glow, the still tree at once
   - its label "Tap the star ✨": still, right beside it, part of the
     button, clear of everything in all four views at 1440 and 390; a tap
     on its words plays the tree; hidden while the tree is up, back once
     folded; no twinkle, shooting star or sparkle within 80px of the star
   - stars (and christmas, the same sky from one config, plus its greeting and tree):
     75 or 42 stars, a shooting star within 4 s, eight in a row fly all
     eight directions, every path an arc wholly inside the area; ?fx=snow
     is ignored; newyear and birthday keep the config they shipped with
   - during each effect a day opens, an edit saves, the area scrolls and the
     chat box takes text, on the local test account only
   - the layout is the same with and without the greeting, which covers
     nothing; the canvas covers #canvas only
   - leaving Calendar removes the canvas and stops the loop; a hidden page
     pauses it and the fireworks carry on, not again, when it returns
   - reduced motion shows the greeting and no canvas
   - after one online visit the app opens offline with the effect, and
     opens even when the effect's file cannot load

   Screenshots go to HOLIDAY_SHOTS when it is set (to be kept), else .run/. */
import { launch } from "../cdp.mjs";
import { rmSync, mkdirSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const SHOTS=process.env.HOLIDAY_SHOTS||SP;mkdirSync(SHOTS,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const NO_NET=["--proxy-server=http://127.0.0.1:9","--proxy-bypass-list=<-loopback>"];

const CAL='#tabs [data-id="cal"]';
/* Aurora: the stars' five, and the four the shooting stars take in turn. */
const AUR=["#D9829B","#7CB8FF","#B79CFF","#6FD3A8","#FF9F94"],SEQ=["#B79CFF","#7CB8FF","#D9829B","#6FD3A8"];
const OTHERS=[["Launch",'#tabs [data-id="launch"]'],["Home Base",'#tabs [data-id="c1795812602618608"]'],["Targets","#tabs [data-targets]"],["Sweet Spot","#tabs [data-pipe]"],["Train of Thought","#tabs [data-thought]"]];
const GS="#tabs [data-gesture]";
/* Where the effect sits on 🪄: the area, the stage, the preview, the status line. */
const gsGeo=p=>ev(p,`(()=>{const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
 const cv=document.querySelector('.hfx-canvas'),st=document.querySelector('.gs-stage');
 return {cv:R(cv),area:R(document.querySelector('#gs-canvas')),first:!!cv&&st.firstElementChild===cv,greet:R(document.querySelector('.hfx-greet')),gvis:document.querySelector('.hfx-greet')?getComputedStyle(document.querySelector('.hfx-greet')).visibility:'',
  cam:R(document.querySelector('.gs-cam')),status:R(document.querySelector('.gs-status')),top:R(document.querySelector('header.top')),dock:R(document.querySelector('#dock')),pe:cv&&getComputedStyle(cv).pointerEvents}})()`);
const st=p=>ev(p,`window.paHoliday?{...paHoliday.state(),dom:document.querySelectorAll('.hfx-canvas').length,greets:document.querySelectorAll('.hfx-greet').length}:null`);
/* A Date that starts at iso (local time) and runs on from there. */
const fake=(p,iso)=>ev(p,`(()=>{const R=window.__RealDate||Date;window.__RealDate=R;const off=new R(${JSON.stringify(iso)}).getTime()-R.now();
 class F extends R{constructor(...a){a.length?super(...a):super(R.now()+off)}static now(){return R.now()+off}}window.Date=F;return new Date().toString()})()`);
const realDate=p=>ev(p,`(()=>{if(window.__RealDate)window.Date=window.__RealDate;return true})()`);
const click=async(p,sel)=>{await p.eval(`document.querySelector(${JSON.stringify(sel)})?.scrollIntoView({block:'nearest',inline:'nearest'});true`);await wait(60);return p.clickOn(sel)};
/* Leave Calendar for Launch, and come back: Calendar opens, the date is read. */
const reopen=async p=>{await click(p,OTHERS[0][1]);await wait(250);await click(p,CAL);await wait(400)};
const setup=async p=>{
 await ev(p,`window.__errs=window.__errs||[];if(!window.__errOn){window.__errOn=1;addEventListener('error',e=>__errs.push(e.message||String(e)));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)))};
  /* 🪄 asks for the camera: here there is none. */
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{throw new Error('no camera in this test')}}});true`);
 for(let k=0;k<60&&!(await ev(p,`!!window.paHoliday&&!!document.querySelector('${CAL}')`));k++)await wait(100);
};
const view=async(p,v)=>{if(await ev(p,`!!document.querySelector('[data-vw=${v}]')&&document.querySelector('[data-vw=${v}]').getAttribute('aria-pressed')!=='true'`)){await click(p,`[data-vw=${v}]`);await wait(250)}};
const tree=p=>ev(p,`({t:paHoliday.state().tree,n:document.querySelectorAll('.hfx-tree').length})`);
/* Every word, control, day cell and the ticker on Calendar the tree overlaps, by name. */
const treeHits=p=>ev(p,`(()=>{const tr=paHoliday.state().tree;if(!tr)return ['no tree'];const b=tr.box,o=[],area=document.querySelector('#canvas'),g=document.createRange(),w=document.createTreeWalker(area,NodeFilter.SHOW_TEXT);
 const hit=(q,n)=>{if(q.width&&q.height&&q.left<b.right&&b.left<q.right&&q.top<b.bottom&&b.top<q.bottom)o.push(n)};
 for(let n=w.nextNode();n;n=w.nextNode()){if(!n.nodeValue.trim())continue;g.selectNodeContents(n);for(const q of g.getClientRects())hit(q,'text:'+n.nodeValue.trim().slice(0,20))}
 area.querySelectorAll('button,a,input,select,svg,img,[data-day],[data-vw],h1').forEach(e=>{if(!e.closest('.hfx-star'))hit(e.getBoundingClientRect(),e.tagName+(e.dataset.day?':'+e.dataset.day:''))});
 const t=document.querySelector('.ticker');if(t)hit(t.getBoundingClientRect(),'ticker');return o})()`);
const starS=p=>ev(p,`paHoliday.state().star`);
/* What the star's tap area (the star's 40px and the label's box) overlaps on Calendar: words, controls, day cells, the ticker. */
const starHits=p=>ev(p,`(()=>{const s=paHoliday.state().star;if(!s)return ['no star'];const bs=[s.btn].concat(s.tip?[s.tip.rect]:[]),o=[],area=document.querySelector('#canvas'),g=document.createRange(),w=document.createTreeWalker(area,NodeFilter.SHOW_TEXT);
 const hit=(q,n)=>{for(const b of bs)if(q.width&&q.height&&q.left<b.right&&b.left<q.right&&q.top<b.bottom&&b.top<q.bottom){o.push(n+(b===s.btn?'':' (label)'));break}};
 for(let n=w.nextNode();n;n=w.nextNode()){if(!n.nodeValue.trim()||n.parentElement.closest('.hfx-star'))continue;g.selectNodeContents(n);for(const q of g.getClientRects())hit(q,'text:'+n.nodeValue.trim().slice(0,20))}
 area.querySelectorAll('button,a,input,select,svg,img,[data-day],[data-vw],[role=button],h1').forEach(e=>{if(!e.closest('.hfx-star'))hit(e.getBoundingClientRect(),e.tagName+(e.dataset.day?':'+e.dataset.day:'')+(e.className?'.'+String(e.className).slice(0,20):''))});
 const t=document.querySelector('.ticker');if(t)hit(t.getBoundingClientRect(),'ticker');return o})()`);
const inBox=(a,b)=>!!a&&!!b&&a.left>=b.left-0.5&&a.top>=b.top-0.5&&a.right<=b.right+0.5&&a.bottom<=b.bottom+0.5;
/* Lit pixels of the sky canvas within the star's clear zone (its circle and the label's box): a few samples. */
const zoneLit=p=>ev(p,`(async()=>{const out=[];for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,150));const z=paHoliday.state().star?.zone,c=document.querySelector('.hfx-canvas');if(!z||!c){out.push(-1);continue}
 const k=c.width/c.getBoundingClientRect().width,g=c.getContext('2d'),x0=Math.max(0,Math.floor((Math.min(z.x-z.r,z.left))*k)),y0=Math.max(0,Math.floor((Math.min(z.y-z.r,z.top))*k)),x1=Math.min(c.width,Math.ceil(Math.max(z.x+z.r,z.right)*k)),y1=Math.min(c.height,Math.ceil(Math.max(z.y+z.r,z.bottom)*k));
 const d=g.getImageData(x0,y0,x1-x0,y1-y0).data;let n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const X=x/k,Y=y/k;if(Math.hypot(X-z.x,Y-z.y)>z.r&&!(X>=z.left&&X<=z.right&&Y>=z.top&&Y<=z.bottom))continue;if(d[((y-y0)*(x1-x0)+(x-x0))*4+3]>0)n++}out.push(n)}return out})()`);
const near=(a,b,d=2)=>!!a&&!!b&&Math.abs(a.x-b.x)<=d&&Math.abs(a.y-b.y)<=d;
const overlap=(a,b)=>a&&b&&a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5;

const prof=SP+"/chrome-prof-holiday";rmSync(prof,{recursive:true,force:true});
let b=await launch(prof,{size:"1440,900"});
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await setup(p);
 await click(p,CAL);await wait(300);await view(p,"month");

 /* ---- the pure function, every day of 2028 (a leap year) ---- */
 const table=await ev(p,`(()=>{const out=[];for(let d=new Date(2028,0,1);d.getFullYear()===2028;d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1))out.push([d.getMonth()+1,d.getDate(),paHoliday.effectFor(d)]);return out})()`);
 const expect=(m,d)=>m===12?(d===24||d===25?"christmas":d===31?"newyear":"stars"):m===1?(d===1?"newyear":d>=2&&d<=5?"stars":d===16?"birthday":null):m===3&&d===28?"birthday-alex":null;
 const wrong=table.filter(([m,d,f])=>f!==expect(m,d));
 check("effectFor: every day of 2028 maps to its effect, nothing outside the ranges",table.length===366&&!wrong.length,wrong.slice(0,5));

 /* ---- each range's first and last day, and the days just outside ---- */
 const DAYS=[["2026-12-01","stars"],["2026-12-23","stars"],["2026-12-24","christmas","Merry Christmas, A&Y"],["2026-12-25","christmas","Merry Christmas, A&Y"],
  ["2026-12-26","stars"],["2026-12-30","stars"],["2026-12-31","newyear","Happy New Year 2027"],["2027-01-01","newyear","Happy New Year 2027"],
  ["2027-01-02","stars"],["2027-01-05","stars"],["2027-01-16","birthday","Happy Birthday, Yixuan"],
  ["2027-03-28","birthday-alex","Happy Birthday, Alex"],["2028-03-28","birthday-alex","Happy Birthday, Alex"],
  ["2026-11-30",null],["2027-01-06",null],["2027-01-15",null],["2027-01-17",null],["2027-03-27",null],["2027-03-29",null]];
 for(const [day,fx,g] of DAYS){
  await fake(p,day+"T12:00:00");await reopen(p);await wait(150);
  const s=await st(p);
  if(fx)check(`${day}: ${fx}, its canvas running${g?`, "${g}"`:", no greeting"}`,s.effect===fx&&s.canvas&&s.dom===1&&s.running&&s.greeting===(g||"")&&s.greets===(g?1:0),s);
  {const tq=await tree(p);check(`${day}: ${fx==="christmas"?"the ribbon tree in the header":"no tree"}`,fx==="christmas"?!!tq.t&&tq.n===1&&tq.t.where==="header"&&tq.t.inHeader&&tq.t.pe==="none"&&tq.t.aria==="true":tq.t===null&&tq.n===0,tq);}
  if(!fx)check(`${day}: nothing, no canvas and no greeting`,s.effect===null&&!s.canvas&&s.dom===0&&s.greets===0&&!s.running,s);
 }
 check("New Year: Dec 31, 2026 and Jan 1, 2027 both read Happy New Year 2027",await(async()=>{const r=[];for(const d of["2026-12-31T20:00:00","2027-01-01T09:00:00"]){await fake(p,d);await reopen(p);r.push(await ev(p,`document.querySelector('.hfx-greet')?.textContent`))}return r.every(x=>x==="Happy New Year 2027")||r})());
 check("New Year in another year: Dec 31, 2030 reads Happy New Year 2031",(await fake(p,"2030-12-31T10:00:00"),await reopen(p),await ev(p,`document.querySelector('.hfx-greet')?.textContent`))==="Happy New Year 2031");
 /* Midnight while Calendar stays open. */
 await fake(p,"2026-12-23T23:59:57");await reopen(p);
 const before=(await st(p)).effect;await wait(4500);const after=await st(p);
 check("midnight, Calendar left open: Dec 23 stars turn into Christmas by itself",before==="stars"&&after.effect==="christmas"&&after.greeting==="Merry Christmas, A&Y"&&after.dom===1,[before,after]);
 await fake(p,"2027-01-16T23:59:58");await reopen(p);await wait(3500);
 check("midnight: the birthday ends, its canvas and greeting gone",(await st(p)).effect===null&&(await st(p)).dom===0&&(await st(p)).greets===0,await st(p));
 /* A sync or a re-render keeps the one greeting and the effect running on. */
 await fake(p,"2026-12-24T10:00:00");await reopen(p);await wait(500);
 const s0=await st(p);
 await ev(p,`render();render();window.paHoliday.sync();true`);await click(p,'[data-vw=week]');await wait(200);await click(p,'[data-vw=month]');await wait(300);
 await ev(p,`window.dispatchEvent(new Event('resize'));true`);await wait(200);
 const s1=await st(p);
 check("re-renders and view switches: one greeting, still there, the effect not restarted",s1.greets===1&&s1.dom===1&&s1.greeting==="Merry Christmas, A&Y"&&s1.t>s0.t&&s1.frames>s0.frames,[s0,s1]);
 check("christmas at 1440: 75 stars, about 60% four-point, a few large",s1.stars===75&&s1.points>=34&&s1.points<=56&&s1.large>=1&&s1.large<=s1.points/2,s1);
 await realDate(p);

 /* ---- the previews, at 1440 and 390 ---- */
 const PREV=["stars","christmas","newyear","birthday","birthday-alex"],isBday=fx=>fx==="birthday"||fx==="birthday-alex";
 for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
  if(phone)await p.emulate({width:w,height:h,dpr:3,mobile:true});
  for(const fx of PREV){
   await p.goto(`${B}/?fx=${fx}`);await wait(900);await setup(p);
   /* On a day with no effect of its own: the preview alone shows. */
   await fake(p,"2027-07-15T12:00:00");
   await click(p,CAL);await wait(200);await reopen(p);
   if(!phone)await view(p,"month");
   const s=await st(p);
   const greet={stars:"",christmas:"Merry Christmas, A&Y",newyear:"Happy New Year 2028",birthday:"Happy Birthday, Yixuan","birthday-alex":"Happy Birthday, Alex"}[fx];
   check(`${w}px ?fx=${fx}: runs on Calendar on any day${greet?`, "${greet}"`:""}`,s.effect===fx&&s.preview===fx&&s.canvas&&s.running&&s.greeting===greet,s);
   if(fx==="stars"||fx==="christmas"){
    check(`${w}px ${fx}: ${phone?42:75} stars`,s.stars===(phone?42:75),s);
    let k=0,sh=await st(p);for(;k<45&&!(sh.shots>=1);k++){await wait(100);sh=await st(p)}
    check(`${w}px ${fx}: a shooting star within 4 s of opening`,sh.shots>=1&&sh.t<=4,sh);
   }
   /* Where it sits: over #canvas only, never the tab bar, the ticker or the dock. */
   const g=await ev(p,`(()=>{const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
    const cv=document.querySelector('.hfx-canvas'),c=document.querySelector('#canvas');
    const css=cv&&getComputedStyle(cv);
    return {cv:R(cv),area:R(c),top:R(document.querySelector('header.top')),ticker:R(document.querySelector('#ticker')),dock:R(document.querySelector('#dock')),
     pe:css&&css.pointerEvents,hidden:cv&&cv.getAttribute('aria-hidden'),dpr:cv&&cv.width/cv.getBoundingClientRect().width,
     greet:R(document.querySelector('.hfx-greet')),h1:R(document.querySelector('#canvas .mhead h1')),
     buttons:[...document.querySelectorAll('#canvas .mhead button,#canvas .vsw button')].map(R)}})()`);
   check(`${w}px ${fx}: the canvas is #canvas's box, clear of the tab bar, ticker and dock; pointer-events none, aria-hidden, pixel ratio at most 2`,
    g.cv&&Math.abs(g.cv.left-g.area.left)<1&&Math.abs(g.cv.top-g.area.top)<1&&g.cv.right<=g.area.right+1&&g.cv.bottom<=g.area.bottom+1&&!overlap(g.cv,g.top)&&!overlap(g.cv,g.dock)&&(!g.ticker.height||!overlap(g.cv,g.ticker))&&g.pe==="none"&&g.hidden==="true"&&g.dpr<=2.01,g);
   if(greet)check(`${w}px ${fx}: the greeting is beside or above the title, inside the area, over no title, ticker or button`,
    g.greet&&!overlap(g.greet,g.h1)&&!g.buttons.some(x=>overlap(g.greet,x))&&(!g.ticker.height||!overlap(g.greet,g.ticker))&&g.greet.top>=g.area.top&&g.greet.right<=g.area.right&&g.greet.left>=g.area.left&&Math.abs((g.greet.top+g.greet.bottom)/2-(g.h1.top+g.h1.bottom)/2)<80,g);
   if(fx==="stars"||fx==="christmas"){
    /* With a shooting star part way across, its tail and sparkles out. */
    let q=await st(p);for(let k=0;k<60&&!q.shooting;k++){await wait(80);q=await st(p)}
    await wait(800);q=await st(p);
    check(`${w}px ${fx}: a shooting star in view, sparkles behind it, for the screenshot`,q.shooting&&q.sparkles>5,q);
    check(`${w}px ${fx}: the sky in aurora only: stars in the five, the shooting star one of the four, sparkles a mix of the four`,q.starColors.every(c=>AUR.includes(c))&&(phone||q.starColors.length===5)&&SEQ.includes(q.shotColor)&&q.sparkleColors.every(c=>SEQ.includes(c)),{stars:q.starColors,shot:q.shotColor,sparkles:q.sparkleColors});
   }else await wait(fx==="newyear"?700:900);
   if(fx==="christmas"){
    let tq=await tree(p);for(let k=0;k<60&&!(tq.t&&tq.t.done);k++){await wait(100);tq=await tree(p)}
    check(`${w}px christmas: the ribbon tree, wound up, its stars and gold star shown, about ${phone?78:150}px tall or smaller to fit`,tq.n===1&&tq.t&&tq.t.done&&tq.t.inHeader&&tq.t.h>=36&&tq.t.h<=(phone?78:150)+0.5,tq);
    {const o=await treeHits(p);check(`${w}px christmas: the tree covers no word, button, day cell or the ticker`,o.length===0,{o,box:tq.t&&tq.t.box});}
    {const g=await ev(p,`(()=>{const R=e=>e.getBoundingClientRect(),b=paHoliday.state().tree.box,h=R(document.querySelector('#canvas .mhead h1')),n=R(document.querySelector('#canvas .mhead .nav')),gr=document.querySelector('.hfx-greet');return {b,h:{right:h.right},n:{left:n.left},g:gr?{right:R(gr).right,bottom:R(gr).bottom,top:R(gr).top}:null,ht:h.top}})()`);
     check(`${w}px christmas: the tree sits between the title${phone?"":" and greeting"} and the arrows`,g.b.left>=(phone?Math.min(g.h.right,g.n.left):Math.max(g.h.right,g.g?g.g.right:0))-1&&g.b.right<=g.n.left+(phone?120:1),g);}
    /* Solid, and above the sky: the tree's canvas comes first at its centre. */
    check(`${w}px christmas: solid (opacity 1 up the tree), drawn above the sky's canvas`,await ev(p,`(()=>{const t=document.querySelector('.hfx-tree'),s=document.querySelector('.hfx-canvas');for(let e=t;e;e=e.parentElement)if(+getComputedStyle(e).opacity<1)return false;const b=t.getBoundingClientRect();t.style.pointerEvents=s.style.pointerEvents='auto';const l=document.elementsFromPoint(b.left+b.width/2,b.top+b.height/2);t.style.pointerEvents=s.style.pointerEvents='none';const i=l.indexOf(t),j=l.indexOf(s);return i>=0&&(j<0||i<j)})()`));
    /* A sync and a re-render: still one tree, finished, not wound again. */
    const t0=(await st(p)).t;await ev(p,`paHoliday.sync();paHoliday.sync();true`);if(!phone){await view(p,"week");await view(p,"month")}else{await view(p,"week");await view(p,"month")}await wait(150);
    {const q=await tree(p),s2=await st(p);check(`${w}px christmas: a sync and a re-render keep one tree, finished, not replayed`,q.n===1&&q.t&&q.t.done&&q.t.wound===1&&s2.t>=t0,{q,t0,t:s2.t});}
    /* The layout is the same without it. */
    {const L=`JSON.stringify([...document.querySelectorAll('#canvas .mhead > *:not(.hfx-tree):not(.hfx-greet), #canvas [data-vw], #canvas [data-day]')].slice(0,60).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}))`;
     const a=await ev(p,L);await ev(p,`document.querySelector('.hfx-tree').remove();true`);await wait(80);const b2=await ev(p,L);await ev(p,`paHoliday.sync();true`);await wait(80);
     check(`${w}px christmas: the layout is the same with and without the tree, and a sync brings it back`,a===b2&&(await tree(p)).n===1,{same:a===b2});}
    /* Every view, and 1100 px too. */
    const sizes=phone?[[390,844]]:[[1440,900],[1100,800]];
    for(const [vw2,vh2] of sizes){
     if(!phone&&vw2!==1440){await p.emulate({width:vw2,height:vh2,dpr:1,mobile:false});await wait(500)}
     for(const v of ["month","week","day","year"]){
      await view(p,v);await wait(250);
      const q=await tree(p),o=await treeHits(p);
      check(`${vw2}px ${v}: the tree in the header, covering nothing (${q.t?Math.round(q.t.h)+"px":"none"})`,q.n===1&&!!q.t&&q.t.inHeader&&q.t.h>=36&&o.length===0,{o,t:q.t});
     }
     await view(p,"month");
     if(!phone&&vw2!==1440){await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(500)}
    }
    /* Scrolled down: it goes up with the header, never over the day cells. */
    {await p.emulate(phone?{width:390,height:560,dpr:3,mobile:true}:{width:1440,height:620,dpr:1,mobile:false});await wait(400);await view(p,"month");
     const r0=await ev(p,`(()=>{const c=document.querySelector('#canvas');const sc=[c,...c.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+40&&(e===c||/auto|scroll/.test(getComputedStyle(e).overflowY)));if(!sc)return null;window.__tsc=sc;const b0=paHoliday.state().tree.box;sc.scrollTop=sc.scrollHeight;return {b0,top:sc.scrollTop}})()`);
     await wait(300);
     const r1=r0&&await ev(p,`(()=>{const t=paHoliday.state().tree,b=t.box,cells=[...document.querySelectorAll('#canvas [data-day]')].map(e=>e.getBoundingClientRect()).filter(q=>q.height>0);return {b,over:cells.filter(q=>q.left<b.right&&b.left<q.right&&q.top<b.bottom&&b.top<q.bottom).length}})()`);
     check(`${w}px christmas scrolled down: the tree went up with the header, over no day cell`,!!r0&&r1.over===0&&r1.b.top<r0.b0.top-10,{r0,r1});
     await ev(p,`window.__tsc&&(window.__tsc.scrollTop=0);true`);
     await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:1440,height:900,dpr:1,mobile:false});await wait(400);}
    await view(p,phone?"month":"month");
    tq=await tree(p);for(let k=0;k<30&&!(tq.t&&tq.t.done);k++){await wait(100);tq=await tree(p)}
   }
   await p.shot(`${SHOTS}/holiday-${fx}-${w}.png`);
   if(isBday(fx)){const s3=await st(p);check(`${w}px ${fx}: confetti and its one burst`,s3.confetti>0&&s3.bursts===1,s3)}
   const fontOk=await ev(p,`(()=>{const e=document.querySelector('.hfx-greet');if(!e)return true;const c=getComputedStyle(e);return /Cormorant|var|serif/.test(c.fontFamily)&&parseFloat(c.fontSize)>=9&&parseFloat(c.opacity)>0.8})()`);
   check(`${w}px ${fx}: the greeting is in the A&Y serif, readable size`,fontOk);
   /* While it runs: a day opens, an edit saves, the area scrolls, the chat takes text. */
   const title=`Seasonal check ${w}-${PREV.indexOf(fx)}`;
   const day=await ev(p,`(()=>{const d=[...document.querySelectorAll('#canvas [data-day]')].find(e=>e.getBoundingClientRect().height>0&&(e.classList.contains('day')||e.classList.contains('wd')));if(!d)return null;d.scrollIntoView({block:'center'});const r=d.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(r.height/2,14),k:d.dataset.day}})()`);
   const hit=await ev(p,`(()=>{const e=document.elementFromPoint(${day.x},${day.y});return !!e&&!!e.closest('[data-day]')&&!e.closest('.hfx-canvas')})()`);
   check(`${w}px ${fx}: a click on a day reaches the day, not the canvas`,hit);
   await p.click(day.x,day.y);await wait(400);
   const opened=await ev(p,`!!document.querySelector('[data-act=new]')`);
   if(opened){await click(p,'[data-act=new]');await wait(200);await ev(p,`document.querySelector('#et').focus();true`);await p.type(title);await click(p,'[data-act=save]');await wait(300)}
   let saved=false;for(let k=0;k<30&&!saved;k++){saved=await ev(p,`fetch('/api/state',{cache:'no-store'}).then(r=>r.json()).then(d=>JSON.stringify(d.state.events||[]).includes(${JSON.stringify(title)}))`);if(!saved)await wait(250)}
   check(`${w}px ${fx}: a day cell opens and a new plan saves to the (local) account`,opened&&saved,{opened,saved,day});
   const s2=await st(p);
   check(`${w}px ${fx}: the effect ran on through the edit and its re-renders`,s2.effect===fx&&s2.dom===1&&s2.running&&s2.greets===(greet?1:0),s2);
   if(phone)await ev(p,`document.querySelector('.agenda.up .shut')?.click();true`);await wait(300);
   const findSc=`(()=>{const c=document.querySelector('#canvas');const sc=[c,...c.querySelectorAll('*')].find(e=>!e.closest('.agenda:not(.up)')&&e.scrollHeight>e.clientHeight+20&&(e===c||/auto|scroll/.test(getComputedStyle(e).overflowY))&&e.getBoundingClientRect().height>100);if(!sc)return {none:true};sc.scrollTop=0;const r=sc.getBoundingClientRect(),a=c.getBoundingClientRect();window.__sc=sc;const top=Math.max(r.top,a.top,0),bot=Math.min(r.bottom,a.bottom,innerHeight);return {x:(Math.max(r.left,a.left)+Math.min(r.right,a.right))/2,y:(top+bot)/2,cls:String(sc.className),r:[r.top,r.bottom,a.top,a.bottom]}})()`;
   let scr=await ev(p,findSc);let sv='';
   if(scr.none){sv=await ev(p,`document.querySelector('[data-vw=month][aria-pressed=true]')?'month':document.querySelector('[data-vw=week][aria-pressed=true]')?'week':''`);await view(p,'day');scr=await ev(p,findSc);if(scr.none){await view(p,'year');scr=await ev(p,findSc)}}
   /* A phone with a short screen: the month no longer fits. */
   let shrunk=false;if(scr.none&&phone){shrunk=true;await view(p,sv||'month');sv='';await p.emulate({width:w,height:520,dpr:3,mobile:true});await wait(300);scr=await ev(p,findSc)}
   const cover=scr.none?'':await ev(p,`(()=>{const e=document.elementFromPoint(${scr.x},${scr.y});return e?String(e.className)+'|'+(e.closest('.agenda')?'agenda':'')+'|'+String(window.__sc&&window.__sc.className)+'|'+window.__sc.scrollHeight+'/'+window.__sc.clientHeight:''})()`);
   if(scr.none)check(`${w}px ${fx}: something to scroll on Calendar`,false,"nothing scrollable, Day view included");
   else{await p.mouse("mouseWheel",scr.x,scr.y,{deltaX:0,deltaY:400});await wait(400);
    check(`${w}px ${fx}: the wheel scrolls the calendar through the canvas`,await ev(p,`window.__sc.scrollTop>0`),cover);
    await ev(p,`window.__sc.scrollTop=0;true`);}
   if(sv)await view(p,sv);
   if(shrunk){await p.emulate({width:w,height:h,dpr:3,mobile:true});await wait(300)}
   await ev(p,`document.querySelector('#q').value='';true`);
   await click(p,'#q');await p.type("hello there");
   check(`${w}px ${fx}: the chat box takes text`,await ev(p,`document.activeElement===document.querySelector('#q')&&document.querySelector('#q').value==='hello there'`),await ev(p,`[document.activeElement&&document.activeElement.id,document.querySelector('#q').value]`));
   await ev(p,`document.querySelector('#q').value='';document.querySelector('#q').blur();true`);
   /* On 🪄: the same effect, in its own area, half the stars. */
   await click(p,GS);await wait(700);
   let gq=await st(p);
   const gg=await gsGeo(p);
   check(`${w}px ?fx=${fx}: runs on 🪄 too${greet?`, "${greet}" at the top centre, clear of the preview and status line`:", no greeting"}`,gq.host==="gesture"&&gq.effect===fx&&gq.running&&gq.dom===1&&gq.greeting===greet&&gq.greets===(greet?1:0)&&
    (!greet||gg.gvis==="visible"&&Math.abs((gg.greet.left+gg.greet.right)/2-(gg.area.left+gg.area.right)/2)<=1.5&&gg.greet.top>=gg.area.top&&!overlap(gg.greet,gg.cam)&&!overlap(gg.greet,gg.status)),{gq,gg});
   check(`${w}px ?fx=${fx} on 🪄: the canvas is the 🪄 area's box, first in its stage, clear of the tab bar and dock, pointer-events none`,gg.cv&&gg.first&&Math.abs(gg.cv.left-gg.area.left)<1&&Math.abs(gg.cv.top-gg.area.top)<1&&Math.abs(gg.cv.right-gg.area.right)<1&&gg.cv.bottom<=gg.area.bottom+1&&!overlap(gg.cv,gg.top)&&!overlap(gg.cv,gg.dock)&&gg.pe==="none",gg);
   if(fx==="stars"||fx==="christmas"){
    check(`${w}px ${fx} on 🪄: half Calendar's stars (${phone?21:38})`,gq.stars===(phone?21:38),gq);
    for(let k=0;k<60&&!gq.shooting;k++){await wait(80);gq=await st(p)}
    await wait(800);gq=await st(p);
    check(`${w}px ${fx} on 🪄: a shooting star in view in aurora colours, sparkles behind it`,gq.shooting&&gq.sparkles>2&&SEQ.includes(gq.shotColor)&&gq.starColors.every(c=>AUR.includes(c)),gq);
   }else if(isBday(fx))check(`${w}px ${fx} on 🪄: half the confetti (${phone?17:33})`,gq.confetti===(phone?17:33),gq);
   else await wait(1800);
   if(fx==="newyear")check(`${w}px newyear on 🪄: the fireworks burst`,(await st(p)).bursts>=1,await st(p));
   if(fx==="christmas"){
    let q=await tree(p);for(let k=0;k<60&&!(q.t&&q.t.done);k++){await wait(100);q=await tree(p)}
    const g2=await gsGeo(p);
    check(`${w}px christmas on 🪄: the tree drawn in the effect's canvas, about ${phone?70:110}px, no canvas of its own`,q.t&&q.t.where==="canvas"&&q.n===0&&q.t.done&&q.t.h>=36&&q.t.h<=(phone?70:110)+0.5,q);
    check(`${w}px christmas on 🪄: beside the greeting at the top, inside the area, clear of the greeting, the preview and the status line`,!!q.t&&!overlap(q.t.box,g2.greet)&&!overlap(q.t.box,g2.cam)&&!overlap(q.t.box,g2.status)&&q.t.box.top>=g2.area.top&&q.t.box.right<=g2.area.right+0.5&&Math.abs(q.t.box.left-g2.greet.right)<20,{box:q.t&&q.t.box,greet:g2.greet,cam:g2.cam,status:g2.status});
   }
   await p.shot(`${SHOTS}/holiday-gesture-${fx}-${w}.png`);
   /* On none of the other five pages. */
   const seen=[];
   for(const [name,sel] of OTHERS){
    if(!(await ev(p,`!!document.querySelector('${sel}')`))){seen.push(name+": no tab");continue}
    await click(p,sel);await wait(350);
    const o=await st(p);
    if(o.dom||o.greets||o.effect||o.running)seen.push({name,o});
   }
   check(`${w}px ?fx=${fx}: on none of Launch, Home Base, Targets, Sweet Spot, Train of Thought`,!seen.length,seen);
   await click(p,CAL);await wait(400);
   check(`${w}px ?fx=${fx}: back on Calendar, it shows again`,(await st(p)).effect===fx&&(await st(p)).dom===1);
   check(`${w}px ?fx=${fx}: nothing stored on this device`,await ev(p,`!JSON.stringify({...localStorage}).includes('${fx}')||!Object.keys(localStorage).some(k=>/fx|holiday/i.test(k)||/(^|\\W)(stars|christmas|newyear|birthday)(\\W|$)/.test(localStorage[k]))`));
   await realDate(p);
  }
  if(phone)await p.emulate({width:1440,height:900,dpr:1,mobile:false});
 }
 /* An unknown preview is ignored, and today's own date still counts. */
 await p.goto(`${B}/?fx=fireworks`);await wait(900);await setup(p);
 await fake(p,"2027-07-15T12:00:00");await reopen(p);
 check("?fx=fireworks is ignored: nothing on a plain July day",(await st(p)).effect===null&&(await st(p)).preview===null&&(await st(p)).dom===0);
 await fake(p,"2026-12-10T12:00:00");await reopen(p);
 check("?fx=fireworks: the date's own effect still shows (stars on Dec 10)",(await st(p)).effect==="stars");
 /* ?fx=snow is gone: the same as no value at all. */
 for(const q of ["?fx=snow",""]){
  await p.goto(`${B}/${q}`);await wait(900);await setup(p);
  await fake(p,"2027-07-15T12:00:00");await reopen(p);const a=await st(p);
  await fake(p,"2026-12-10T12:00:00");await reopen(p);const b2=await st(p);
  await fake(p,"2026-12-24T12:00:00");await reopen(p);const c2=await st(p);
  check(`${q||"no ?fx"}: nothing in July, stars on Dec 10, christmas on Dec 24, no preview`,a.preview===null&&a.effect===null&&a.dom===0&&b2.effect==="stars"&&b2.greets===0&&c2.effect==="christmas",{a,b2,c2});
 }
 /* Stars and christmas: one look, one config; only the greeting differs. */
 check("stars and christmas draw from one shared config",await ev(p,`paHoliday.look('stars')===paHoliday.look('christmas')&&!!paHoliday.look('stars').shooting`));
 {
  await fake(p,"2026-12-10T12:00:00");await reopen(p);await wait(300);const a=await st(p);
  await fake(p,"2026-12-24T12:00:00");await reopen(p);await wait(300);const c=await st(p);
  const keys=["stars","dom","running"];
  check("stars and christmas: the same sky (count, canvas, loop); they differ only by the greeting and the tree",keys.every(k=>a[k]===c[k])&&a.greeting===""&&c.greeting==="Merry Christmas, A&Y"&&a.greets===0&&c.greets===1&&a.tree===null&&!!c.tree,{a:{...a,tree:!!a.tree},c:{...c,tree:!!c.tree}});
  {await fake(p,"2026-12-24T12:00:00");await reopen(p);await wait(700);
   const half=await ev(p,`(()=>{const c=document.querySelector('.hfx-tree');if(!c)return null;const g=c.getContext('2d'),W=c.width,H=c.height,sum=(y0,y1)=>{const d=g.getImageData(0,y0,W,y1-y0).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>0;return n};return {top:sum(0,Math.floor(H*0.4)),bottom:sum(Math.floor(H*0.6),H),w:paHoliday.state().tree.wound}})()`);
   check("the ribbon winds up from the bottom: part way, its lower part drawn, its top not yet",!!half&&half.w>0&&half.w<1&&half.bottom>50&&half.top===0,half);
   await wait(3000);const full=await ev(p,`(()=>{const c=document.querySelector('.hfx-tree'),g=c.getContext('2d'),d=g.getImageData(0,0,c.width,Math.floor(c.height*0.15)).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>0;const s=paHoliday.state();return {n,done:s.tree.done,canvasGold:s.tree.canvasGold,star:!!s.star&&s.star.full}})()`);
   check("…then the stars and the gold star at the top (on Calendar the gold star is the star button, Dec 1–25)",full.done&&full.star&&full.canvasGold===false,full);}
  check("nothing of the old tree of stars is left: no skyDim, no star tree code or config",await ev(p,`fetch('/holiday/fx.js',{cache:'no-store'}).then(r=>r.text()).then(t=>!/skyDim|makeTree|dimTree|inTree|ornament|tree of stars|heightShare/.test(t))`));
 }
 /* New Year and the birthday: the very config that shipped before stars. */
 /* Colours: aurora for stars and christmas, no gold anywhere in them;
    New Year's and the birthday's palettes as they were. */
 {
  const lk=await ev(p,`paHoliday.look('stars')`);
  const hexes=[...new Set(JSON.stringify(lk).match(/#[0-9A-Fa-f]{6}/g))];
  check("stars and christmas: every colour in their config is aurora, no gold or champagne left",hexes.every(x=>AUR.includes(x.toUpperCase()))&&!hexes.some(x=>["#C9A24B","#E0B84F","#D9BC78","#A9B1BC"].includes(x.toUpperCase())),hexes);
  check("twinkling stars: the five colours in equal shares",JSON.stringify(lk.colors)===JSON.stringify(AUR.map(c=>[c,0.2])),lk.colors);
  check("shooting stars take turns: violet, sky, rose, mint; their sparkles mix the same four",JSON.stringify(lk.shooting.colors)===JSON.stringify(SEQ)&&JSON.stringify(lk.shooting.sparkle.colors)===JSON.stringify(SEQ),lk.shooting);
  const pal=await ev(p,`paHoliday.palettes()`);
  check("New Year and birthday palettes unchanged",JSON.stringify(pal)===JSON.stringify({light:{gold:"#b48d3c",champagne:"#c6a86c",pearl:"#e9e3d6",silver:"#8f99a6",dust:"#b8954a"},dark:{gold:"#d9b968",champagne:"#e8d6a8",pearl:"#f4efe6",silver:"#c8ccd2",dust:"#dcc184"}}),pal);
 }
 const OLD={newyear:{burstEvery:[4000,6000],firstBurst:900,window:30000,top:[0.08,0.36],particles:[46,62],speed:[70,145],drag:1.6,gravity:22,life:[1.6,2.4],trail:0.09,width:1.2,alpha:0.8,dust:{phone:22,desktop:44,radius:[0.7,1.6],fall:[3,9],alpha:[0.2,0.5],twinkle:[2,4],fadeIn:3}},
  birthday:{phone:34,desktop:66,size:[[3.5,6.5],[1.6,3]],fall:[11,24],sway:[8,20],swayPeriod:[5,10],spin:[0.4,1.4],flip:[0.3,0.9],alpha:[0.45,0.8],burst:{at:400,particles:70,speed:[50,120],drag:1.3,gravity:10,life:[1.8,2.8],alpha:0.7,top:0.22}}};
 for(const fx of ["newyear","birthday"])check(`${fx}: its config is unchanged`,JSON.stringify(await ev(p,`paHoliday.look('${fx}')`))===JSON.stringify(OLD[fx]),await ev(p,`paHoliday.look('${fx}')`));
 check("birthday-alex draws the very same birthday: one config, the same object",JSON.stringify(await ev(p,`paHoliday.look('birthday-alex')`))===JSON.stringify(OLD.birthday)&&await ev(p,`paHoliday.look('birthday-alex')===paHoliday.look('birthday')`));
 check("greetings: Jan 16 Yixuan, Mar 28 Alex",await ev(p,`paHoliday.greetingFor('birthday',new Date(2027,0,16))==='Happy Birthday, Yixuan'&&paHoliday.greetingFor('birthday-alex',new Date(2027,2,28))==='Happy Birthday, Alex'`));
 /* The planner, many times over, in the 1440 and 390 areas: every path an arc, all of it inside. */
 {
  const res=await ev(p,`(()=>{const bad=[];for(const [w,h] of [[1384,486],[354,760]])for(const d of ['lr','rl','tb','bt','dr','dl','ur','ul'])for(let i=0;i<150;i++){const q=paHoliday.planShot(d,w,h);
   const L=Math.hypot(q.p2[0]-q.p0[0],q.p2[1]-q.p0[1]),off=Math.abs((q.p2[0]-q.p0[0])*(q.p0[1]-q.p1[1])-(q.p0[0]-q.p1[0])*(q.p2[1]-q.p0[1]))/L;
   const mid=(q.p0[1]+q.p2[1])/2;
   if(off<0.08*L||q.box.top<0||q.box.left<0||q.box.right>w||q.box.bottom>h||((d==='lr'||d==='rl')&&!(q.p1[1]<mid)))bad.push({w,h,d,off,L,box:q.box})}return bad.slice(0,4)})()`);
  check("planner: 2,400 paths in both sizes, each a real arc, wholly inside, left/right ones rising",!res.length,res);
 }

 /* ---- the small gold star: Play Christmas, Dec 1–25 ----
    In a browser of its own, alongside the shooting stars below (they only
    wait), so the suite stays inside run.sh's time. */
 const starRun=(async()=>{
  const sprof=SP+"/chrome-prof-holiday-star";rmSync(sprof,{recursive:true,force:true});
  const sb=await launch(sprof,{size:"1440,900"});
  try{
   const p=await sb.page("about:blank");
   await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);

 for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
  await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:w,height:h,dpr:1,mobile:false});
  await p.goto(`${B}/`);await wait(1200);await setup(p);
  await fake(p,"2026-12-22T12:00:00");await click(p,CAL);await wait(200);await reopen(p);await view(p,"month");await wait(200);
  let s=await st(p),sv=await starS(p);
  check(`${w}px Dec 22: the small gold star alone, no tree, no greeting`,s.effect==="stars"&&!!sv&&!sv.full&&s.tree===null&&s.greeting===""&&s.greets===0&&(await ev(p,`document.querySelectorAll('.hfx-star').length`))===1,{s:{effect:s.effect,greeting:s.greeting,tree:s.tree},sv});
  check(`${w}px the star: a real button, Play Christmas, cursor pointer, a 40px tap area, about 14px wide, its only text the label`,!!sv&&sv.label==="Play Christmas"&&sv.cursor==="pointer"&&sv.btn.right-sv.btn.left>=40&&sv.btn.bottom-sv.btn.top>=40&&sv.w>=9&&sv.w<=15.5&&await ev(p,`(()=>{const b=document.querySelector('.hfx-star');return b.tagName==='BUTTON'&&b.textContent.trim()==='Tap the star ✨'&&b.tabIndex===0&&getComputedStyle(b).borderTopWidth==='0px'})()`),sv);
  {const gl=await ev(p,`(()=>{const a=getComputedStyle(document.querySelector('.hfx-star svg'));let k='';for(const x of document.styleSheets){try{for(const r of x.cssRules)if(r.name==='hfx-glow')k=r.cssText}catch(e){}}return {name:a.animationName,dur:a.animationDuration,k}})()`);
   check(`${w}px the star glows: a slow pulse of size and opacity, 70 to 100%`,gl.name==='hfx-glow'&&parseFloat(gl.dur)>=2&&/scale\(0?\.7\)/.test(gl.k)&&/opacity: 0?\.7/.test(gl.k)&&/scale\(1\)/.test(gl.k),gl);}
  /* The tap area covers nothing, in every view. */
  for(const v of ["month","week","day","year"]){await view(p,v);await wait(250);const o=await starHits(p),z=await starS(p);await p.shot(`${SHOTS}/holiday-star-${v}-${w}.png`);check(`${w}px ${v}: the star's tap area, and its label (tappable, part of the button), overlap no text or control`,o.length===0&&!!z&&!!z.tip&&await ev(p,`(()=>{const r=paHoliday.state().star.tip.rect,e=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);return !!e&&e.closest('.hfx-star')===document.querySelector('.hfx-star')})()`),{o,tip:z&&z.tip,btn:z&&z.btn,near:z&&!z.tip?await ev(p,`(()=>{const s=paHoliday.state().star,c=s.c,o=[],g=document.createRange(),w=document.createTreeWalker(document.querySelector('#canvas'),NodeFilter.SHOW_TEXT);const add=(q,n)=>{if(q.width&&q.height&&q.right>c.x-120&&q.left<c.x+120&&q.bottom>c.y-60&&q.top<c.y+60)o.push([n,Math.round(q.left),Math.round(q.top),Math.round(q.right),Math.round(q.bottom)])};for(let n=w.nextNode();n;n=w.nextNode()){if(!n.nodeValue.trim()||n.parentElement.closest('.hfx-star'))continue;g.selectNodeContents(n);for(const q of g.getClientRects())add(q,n.nodeValue.trim().slice(0,12))}document.querySelectorAll('#canvas button,#canvas [data-vw],#canvas svg,.ticker').forEach(e=>{if(!e.closest('.hfx-star'))add(e.getBoundingClientRect(),e.tagName)});return {c,o}})()`):null})}
  await view(p,"month");await wait(250);
  /* The label: still, beside the star, its own words; no twinkle near it. */
  {const z=await starS(p),sv0=z.c,R=z.tip&&z.tip.rect,gap=R?Math.max(R.left-sv0.x,sv0.x-R.right,R.top-sv0.y,sv0.y-R.bottom):99;
   check(`${w}px the label "Tap the star ✨" right beside the star, no animation or transition`,!!z.tip&&z.tip.text==="Tap the star ✨"&&z.tip.anim==="none"&&parseFloat(z.tip.trans)===0&&gap>=0&&gap<=16,{tip:z.tip,c:sv0,gap});
   const lit=await zoneLit(p);
   check(`${w}px no twinkle, shooting star or sparkle within 80px of the star, nor on the label, while the label shows`,lit.every(n=>n===0),lit);}
  /* The layout is the same with and without it. */
  {const L=`JSON.stringify([...document.querySelectorAll('#canvas .mhead > *:not(.hfx-star), #canvas [data-vw], #canvas [data-day]')].slice(0,60).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}))`;
   const a=await ev(p,L);await ev(p,`document.querySelector('.hfx-star').remove();true`);const b2=await ev(p,L);await ev(p,`paHoliday.sync();true`);await wait(100);
   check(`${w}px the star moves nothing in the layout`,a===b2&&!!(await starS(p)));}
  const c0=(await starS(p)).c;
  await p.shot(`${SHOTS}/holiday-star-before-${w}.png`);
  /* Tap: Christmas from its start. */
  await p.click(c0.x,c0.y);await wait(1000);
  s=await st(p);sv=await starS(p);
  check(`${w}px a tap: Christmas at once, its greeting, the ribbon winding, the star small in its place`,s.effect==="christmas"&&s.running&&s.greeting==="Merry Christmas, A&Y"&&!!s.tree&&s.tree.wound>0&&s.tree.wound<1&&!s.tree.done&&!!sv&&!sv.full&&near(sv.c,c0),{s:{e:s.effect,g:s.greeting,tree:s.tree},sv,c0});
  check(`${w}px halfway: the star sits on the tree's top star, within 2px; the tree draws no gold star of its own`,!!sv&&near(sv.c,sv.top)&&s.tree&&s.tree.canvasGold===false,{c:sv&&sv.c,top:sv&&sv.top});
  await p.shot(`${SHOTS}/holiday-star-half-${w}.png`);
  let q=await st(p);for(let k=0;k<60&&!(q.tree&&q.tree.done&&q.star&&q.star.full);k++){await wait(100);q=await st(p)}
  await wait(500);q=await st(p);
  check(`${w}px then the stars, and the gold star grows into the top star: one gold star, the same centre, never a jump`,q.tree&&q.tree.done&&q.star.full&&near(q.star.c,q.star.top)&&near(q.star.c,c0)&&q.tree.canvasGold===false&&await ev(p,`document.querySelectorAll('.hfx-star').length===1`),q.star);
  for(let k=0;k<40&&!(q.shots>0);k++){await wait(100);q=await st(p)}
  check(`${w}px exactly as on Dec 24: shooting stars too`,q.shots>0);
  await p.shot(`${SHOTS}/holiday-star-after-${w}.png`);
  /* 🪄 while it is on, and back. */
  await click(p,GS);await wait(700);
  {const g=await st(p);check(`${w}px 🪄 while it is on: Christmas there too, with its tree and greeting, no star button`,g.host==="gesture"&&g.effect==="christmas"&&!!g.tree&&g.tree.where==="canvas"&&g.greeting==="Merry Christmas, A&Y"&&g.star===null,g);}
  await click(p,CAL);await wait(500);
  q=await st(p);for(let k=0;k<60&&!(q.tree&&q.tree.done&&q.star&&q.star.full);k++){await wait(100);q=await st(p)}
  check(`${w}px back on Calendar: still Christmas, wound again`,q.effect==="christmas"&&q.tree&&q.tree.done&&q.star.full);
  /* Tap the top star: it folds. */
  const c1=(await starS(p)).c;await p.click(c1.x,c1.y);await wait(450);
  q=await st(p);
  check(`${w}px a tap on the top star: the ribbon unwinds, the star shrinks back`,q.effect==="christmas"&&q.tree&&q.tree.folding&&!q.star.full,q.tree);
  await wait(1100);q=await st(p);
  check(`${w}px folded: the normal day, the stars, no greeting, the small star in its place`,q.effect==="stars"&&q.tree===null&&q.greeting===""&&q.greets===0&&!!q.star&&!q.star.full&&near(q.star.c,c0),{e:q.effect,g:q.greeting,star:q.star});
  check(`${w}px folded: the label is back`,!!q.star&&!!q.star.tip&&q.star.tip.text==="Tap the star ✨",q.star&&q.star.tip);
  /* A tap on the label's words: the tree, as from the star. */
  {const R=q.star.tip.rect,lx=(R.left+R.right)/2,ly=(R.top+R.bottom)/2;
   await p.click(lx,ly);await wait(600);let z=await st(p);
   check(`${w}px a tap on the label starts the tree; the label hides`,z.effect==="christmas"&&!!z.tree&&!z.tree.done&&z.greeting==="Merry Christmas, A&Y"&&!!z.star&&z.star.tip===null&&near(z.star.c,c0)&&z.star.btn.right-z.star.btn.left<=41&&(await ev(p,`getComputedStyle(document.querySelector('.hfx-star>i')).display`))==='none',{e:z.effect,star:z.star});
   const sc=z.star.c;await p.click(sc.x,sc.y);await wait(1600);z=await st(p);
   check(`${w}px folded again: the normal day, the label back in its place`,z.effect==="stars"&&z.tree===null&&!!z.star&&!!z.star.tip&&Math.abs(z.star.tip.rect.left-R.left)<1&&Math.abs(z.star.tip.rect.top-R.top)<1,{e:z.effect,tip:z.star&&z.star.tip});}
  if(phone){await realDate(p);continue}   /* the rest once, at 1440 */
  /* Quick taps: never a half-drawn tree left. */
  for(let i=0;i<5;i++){const c=(await starS(p)).c;await p.click(c.x,c.y);await wait(130)}
  for(let k=0;k<45;k++){q=await st(p);if(q.tree===null||(q.tree.done&&!q.tree.folding&&q.star.full))break;await wait(100)}
  await wait(300);q=await st(p);
  check(`${w}px five quick taps: then a whole tree or none, never half`,(q.effect==="stars"&&q.tree===null)||(q.effect==="christmas"&&q.tree&&q.tree.done&&!q.tree.folding&&q.star.full),{e:q.effect,tree:q.tree});
  if(q.effect==="christmas"){const c=(await starS(p)).c;await p.click(c.x,c.y);await wait(1500)}
  /* The keyboard. */
  await ev(p,`document.querySelector('.hfx-star').focus();true`);await p.key("Enter",{text:"\r"});await wait(400);
  q=await st(p);
  check(`${w}px Enter on the focused star plays it, the focus stays on it`,q.effect==="christmas"&&await ev(p,`document.activeElement===document.querySelector('.hfx-star')`),{e:q.effect,active:await ev(p,`document.activeElement&&document.activeElement.className`)});
  for(let k=0;k<45&&!(await st(p)).star.full;k++)await wait(100);await p.key(" ",{text:" ",code:"Space"});await wait(1600);
  check(`${w}px Space folds it again`,(await st(p)).effect==="stars");
  /* Never stored. */
  await p.click(c0.x,c0.y);await wait(400);
  await p.goto(`${B}/`);await wait(1200);await setup(p);await fake(p,"2026-12-22T12:00:00");await click(p,CAL);await wait(200);await reopen(p);
  q=await st(p);
  check(`${w}px a reload: the normal day again, the small star`,q.effect==="stars"&&q.tree===null&&q.greeting===""&&!!q.star&&!q.star.full&&q.forced===null&&!(await ev(p,`JSON.stringify({...localStorage,...sessionStorage})`)).includes('hfx'),{e:q.effect,f:q.forced});
  /* Dec 24: up by itself; a tap on its top star folds it. */
  await fake(p,"2026-12-24T12:00:00");await reopen(p);
  q=await st(p);for(let k=0;k<60&&!(q.tree&&q.tree.done&&q.star&&q.star.full);k++){await wait(100);q=await st(p)}
  check(`${w}px Dec 24: the tree up by itself, its top star the star button`,q.effect==="christmas"&&q.tree&&q.tree.done&&q.star&&q.star.full&&near(q.star.c,q.star.top)&&q.tree.canvasGold===false,q.star);
  {const c=q.star.c;await p.click(c.x,c.y);await wait(1600);q=await st(p);
   check(`${w}px Dec 24, a tap on the top star: the tree folds, the greeting goes, the small star stays`,q.effect==="stars"&&q.tree===null&&q.greeting===""&&!!q.star&&!q.star.full,{e:q.effect,g:q.greeting});
   await p.click(c.x,c.y);await wait(500);check(`${w}px Dec 24, tapped again: Christmas again, wound from the start`,(await st(p)).effect==="christmas"&&!(await st(p)).tree.done);}
  /* Other dates: no star. */
  for(const d of ["2026-11-30","2026-12-26","2027-01-16"]){await fake(p,d+"T12:00:00");await reopen(p);check(`${w}px ${d}: no star`,(await starS(p))===null&&(await ev(p,`document.querySelectorAll('.hfx-star').length`))===0)}
  await fake(p,"2026-12-01T12:00:00");await reopen(p);check(`${w}px Dec 1: the star is there`,!!(await starS(p)));
  await fake(p,"2026-12-25T23:00:00");await reopen(p);check(`${w}px Dec 25: the star is there`,!!(await starS(p)));
  await realDate(p);
 }
   const errs=await ev(p,`window.__errs||[]`);
   check("the gold star: no page errors on the way",!errs.length,errs);
  }catch(e){bad++;console.log("FAIL","gold star threw",String(e&&e.stack||e).slice(0,600))}
  finally{await sb.close();rmSync(sprof,{recursive:true,force:true})}
 })();

 /* ---- eight shooting stars in a row, live, at 1440 and 390 ---- */
 for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
  if(phone)await p.emulate({width:w,height:h,dpr:3,mobile:true});
  await p.goto(`${B}/?fx=stars`);await wait(900);await setup(p);await click(p,CAL);await reopen(p);
  let s=await st(p);for(let k=0;k<340&&s.shots<9;k++){await wait(100);s=await st(p)}
  const f=s.flown.slice(0,8);
  const curved=f.every(q=>{const L=Math.hypot(q.p2[0]-q.p0[0],q.p2[1]-q.p0[1]);return Math.abs((q.p2[0]-q.p0[0])*(q.p0[1]-q.p1[1])-(q.p0[0]-q.p1[0])*(q.p2[1]-q.p0[1]))/L>=0.08*L});
  const inside=f.every(q=>q.box.top>=0&&q.box.left>=0&&q.box.right<=q.w&&q.box.bottom<=q.h&&Math.abs(q.w-s.w)<2);
  check(`${w}px: the first eight shooting stars fly all eight directions`,f.length===8&&new Set(f.map(q=>q.dir)).size===8,f.map(q=>q.dir));
  check(`${w}px: every one an arc whose top, and all the rest, stays inside the Calendar area`,f.length===8&&curved&&inside,f.map(q=>({d:q.dir,box:q.box,w:q.w,h:q.h})));
  check(`${w}px: shooting stars in a row take the four colours in order, then again`,s.flown.slice(0,8).every((q,i)=>q.color===SEQ[i%4]),s.flown.slice(0,8).map(q=>q.color));
  check(`${w}px: the ninth starts a new round, not the same as the eighth`,s.flown.length>=9&&s.flown[8].dir!==s.flown[7].dir,s.flown.map(q=>q.dir));
  check(`${w}px Calendar: uncapped, as before (over 40 frames a second here)`,s.host==="calendar"&&s.fps===0&&s.frames/s.t>40,{fps:s.frames/s.t});
  /* The same on 🪄, across its own area. */
  await click(p,GS);await wait(400);
  let g=await st(p);for(let k=0;k<340&&g.shots<9;k++){await wait(100);g=await st(p)}
  const gf=g.flown.slice(0,8),area=await ev(p,`(()=>{const m=document.querySelector('#gs-canvas');return [m.clientWidth,m.clientHeight]})()`);
  check(`${w}px 🪄: eight shooting stars in a row fly all eight directions, on arcs wholly inside the 🪄 area, the colours in turn`,g.host==="gesture"&&gf.length===8&&new Set(gf.map(q=>q.dir)).size===8&&gf.every((q,i)=>{const L=Math.hypot(q.p2[0]-q.p0[0],q.p2[1]-q.p0[1]);return Math.abs((q.p2[0]-q.p0[0])*(q.p0[1]-q.p1[1])-(q.p0[0]-q.p1[0])*(q.p2[1]-q.p0[1]))/L>=0.08*L&&q.box.top>=0&&q.box.left>=0&&q.box.right<=q.w&&q.box.bottom<=q.h&&Math.abs(q.w-area[0])<2&&Math.abs(q.h-area[1])<2&&q.color===SEQ[i%4]}),{flown:gf.map(q=>({d:q.dir,box:q.box,w:q.w,h:q.h,c:q.color})),area});
  check(`${w}px 🪄: the shooting stars as on Calendar: the arcs span the area`,gf.every(q=>Math.max(q.box.right-q.box.left,q.box.bottom-q.box.top)>=0.5*Math.min(q.w,q.h)),gf.map(q=>q.box));
  check(`${w}px 🪄: at most 30 frames a second`,g.fps===30&&g.frames/g.t<=31.5,{fps:g.frames/g.t});
  await click(p,CAL);await wait(300);
  if(phone)await p.emulate({width:1440,height:900,dpr:1,mobile:false});
 }

 /* ---- 🪄 by date, and one effect at a time ---- */
 {
  await p.goto(`${B}/`);await wait(900);await setup(p);await click(p,CAL);await wait(300);
  const gsDay=async iso=>{await fake(p,iso);await click(p,OTHERS[0][1]);await wait(200);await click(p,GS);await wait(500);return st(p)};
  let s=await gsDay("2027-07-15T12:00:00");
  check("🪄 on a day with no effect (Jul 15): no canvas, no greeting",s.effect===null&&s.dom===0&&s.greets===0&&!s.running,s);
  s=await gsDay("2027-01-06T12:00:00");
  check("🪄 on Jan 6: no canvas, no greeting",s.effect===null&&s.dom===0&&s.greets===0,s);
  s=await gsDay("2026-12-10T12:00:00");
  check("🪄 on Dec 10, a stars day: the stars, no greeting",s.host==="gesture"&&s.effect==="stars"&&s.dom===1&&s.greets===0&&s.running,s);
  s=await gsDay("2026-12-24T12:00:00");
  check("🪄 on Dec 24: christmas and its greeting, with the tree",s.effect==="christmas"&&s.greeting==="Merry Christmas, A&Y"&&s.greets===1&&!!s.tree&&s.tree.where==="canvas",s);
  s=await gsDay("2026-12-25T12:00:00");
  check("🪄 on Dec 25: the tree too",s.effect==="christmas"&&!!s.tree,s.tree);
  s=await gsDay("2026-12-26T12:00:00");
  check("🪄 on Dec 26: stars, no tree",s.effect==="stars"&&s.tree===null,s);
  s=await gsDay("2027-01-01T12:00:00");
  check("🪄 on Jan 1: New Year, Happy New Year 2027",s.effect==="newyear"&&s.greeting==="Happy New Year 2027",s);
  s=await gsDay("2027-01-16T12:00:00");
  check("🪄 on Jan 16: the birthday, Happy Birthday, Yixuan",s.effect==="birthday"&&s.greeting==="Happy Birthday, Yixuan",s);
  s=await gsDay("2027-03-28T12:00:00");
  check("🪄 on Mar 28: Alex's birthday by itself, Happy Birthday, Alex",s.host==="gesture"&&s.effect==="birthday-alex"&&s.greeting==="Happy Birthday, Alex"&&s.dom===1&&s.running&&s.confetti>0,s);
  s=await gsDay("2027-03-29T12:00:00");
  check("🪄 on Mar 29: nothing",s.effect===null&&s.dom===0&&s.greets===0,s);
  /* Back and forth, quickly: never two canvases, two greetings or two loops. */
  await fake(p,"2026-12-24T12:00:00");
  const seen=[];
  await ev(p,`window.__raf=0;if(!window.__rafW){window.__rafW=1;const r=requestAnimationFrame;window.requestAnimationFrame=f=>r(t=>{if(String(f).includes('host.fps'))__raf++;f(t)})}true`);
  for(let i=0;i<6;i++){await click(p,i%2?CAL:GS);await wait(i===5?500:120);seen.push(await st(p))}
  const last=seen.at(-1);
  check("switching between Calendar and 🪄 six times: one canvas and one greeting at most, on the one open",seen.every(x=>x.dom<=1&&x.greets<=1)&&last.host==="calendar"&&last.dom===1&&last.greets===1,seen.map(x=>[x.host,x.dom,x.greets]));
  const n0=await ev(p,`__raf`);await wait(1000);const n1=await ev(p,`__raf`);
  check("and one loop: about one frame per display frame, not two",n1-n0>=30&&n1-n0<=75,{frames:n1-n0});
  await click(p,GS);await wait(500);
  const g0=await st(p);
  await click(p,OTHERS[0][1]);await wait(400);const g1=await st(p);
  check("leaving 🪄 for Launch: canvas and greeting removed, the loop stopped",g0.host==="gesture"&&g0.dom===1&&g1.dom===0&&g1.greets===0&&!g1.running&&g1.effect===null,{g0,g1});
  await click(p,GS);await wait(500);
  await ev(p,`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));true`);
  await wait(150);const p1=await st(p);await wait(600);const p2=await st(p);
  check("🪄, the page hidden: paused, the canvas kept",!p1.running&&p1.frames===p2.frames&&p2.dom===1,{p1,p2});
  await ev(p,`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));true`);await wait(400);
  check("🪄, visible again: it runs on",(await st(p)).running&&(await st(p)).host==="gesture");
  await click(p,CAL);await wait(300);
  await realDate(p);
 }

 /* ---- the layout, with and without the greeting ---- */
 for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
  if(phone)await p.emulate({width:w,height:h,dpr:3,mobile:true});
  await p.goto(`${B}/`);await wait(900);await setup(p);
  const views=phone?["week","month","day","year"]:["month","week","day","year"];
  for(const v of views){
   await click(p,CAL);await view(p,v);
   const snap=`(()=>{const c=document.querySelector('#canvas');c.scrollTop=0;return [...c.querySelectorAll('.mhead,.mhead h1,.mhead .nav button,.vsw button,.dow span,[data-day],.ygrid > *')].slice(0,80).map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.left*10)/10,Math.round(r.top*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10].join(',')}).join(' ')})()`;
   await fake(p,"2027-07-15T12:00:00");await reopen(p);await view(p,v);
   const plain=await ev(p,snap);const n0=(await st(p)).greets;
   await fake(p,"2026-12-24T12:00:00");await reopen(p);await view(p,v);await wait(200);
   const withG=await ev(p,snap);const n1=(await st(p)).greets;
   check(`${w}px ${v}: every title, button and day sits where it does without the greeting`,n0===0&&n1===1&&plain===withG&&plain.length>20,{n0,n1,diff:plain===withG?"":[plain.slice(0,200),withG.slice(0,200)]});
  }
  await realDate(p);
  if(phone)await p.emulate({width:1440,height:900,dpr:1,mobile:false});
 }

 /* ---- leaving, hiding, coming back ---- */
 await p.goto(`${B}/?fx=newyear`);await wait(900);await setup(p);await click(p,CAL);await wait(300);
 await reopen(p);await wait(1800);
 const a=await st(p);
 await click(p,OTHERS[0][1]);await wait(300);
 const f1=await ev(p,`paHoliday.state().frames`);await wait(600);const left=await st(p);
 check("leaving Calendar: canvas and greeting removed, the loop stopped",a.running&&a.dom===1&&!left.running&&left.dom===0&&left.greets===0&&left.effect===null&&left.frames===f1,{a,left});
 await click(p,CAL);await wait(1800);
 const h0=await st(p);
 await ev(p,`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'));true`);
 await wait(150);const h1=await st(p);await wait(800);const h2=await st(p);
 check("a hidden page pauses: no frames, the clock stopped, the canvas kept",h0.running&&!h1.running&&h1.frames===h2.frames&&h1.t===h2.t&&h2.dom===1,{h0,h1,h2});
 await ev(p,`delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));true`);
 await wait(600);const h3=await st(p);
 check("back from hidden: it continues where it was, the fireworks not started again",h3.running&&h3.effect==="newyear"&&h3.frames>h2.frames&&h3.t>=h2.t&&h3.bursts>=h2.bursts&&h3.bursts>=1,{h2,h3});
 /* Past the 30 seconds: no more bursts, gold dust instead. */
 await ev(p,`paHoliday.state().t`);
 const tNow=(await st(p)).t;await wait(Math.max(0,(31.5-tNow)*1000));
 const late1=await st(p);await wait(5500);const late2=await st(p);
 check("New Year after 30 s: gold dust, no more bursts",late1.dust>0&&late2.bursts===late1.bursts,{late1,late2});
 await ev(p,`delete document.hidden;true`);

 await starRun;   /* the gold star's checks, run alongside in their own browser */
 const errs=await ev(p,`window.__errs||[]`);
 check("no page errors on the way",!errs.length,errs);
 await b.close();b=null;

 /* ---- reduced motion: the greeting alone ---- */
 const rprof=SP+"/chrome-prof-holiday-rm";rmSync(rprof,{recursive:true,force:true});
 const rb=await launch(rprof,{size:"1440,900",extra:["--force-prefers-reduced-motion"]});
 try{
  const r=await rb.page("about:blank");
  await r.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);
  {await r.goto(`${B}/`);await wait(900);await setup(r);await fake(r,"2026-12-22T12:00:00");await click(r,CAL);await wait(200);await reopen(r);
   const s0=await starS(r);
   check("reduced motion, Dec 22: the small star, still (no glow)",!!s0&&await ev(r,`getComputedStyle(document.querySelector('.hfx-star svg')).animationName==='none'`),s0);
   await r.click(s0.c.x,s0.c.y);await wait(300);
   const q=await st(r);
   check("reduced motion, a tap: the finished tree and the greeting at once, the star its top star",q.effect==="christmas"&&q.tree&&q.tree.done&&q.greeting==="Merry Christmas, A&Y"&&q.star.full&&near(q.star.c,q.star.top)&&!q.canvas,{tree:q.tree,star:q.star});
   await r.shot(`${SHOTS}/holiday-star-reduced-1440.png`);
   await r.click(s0.c.x,s0.c.y);await wait(300);
   check("reduced motion, a second tap: the normal day again",(await st(r)).effect==="stars"&&(await st(r)).tree===null);
   await realDate(r);}
  for(const fx of ["christmas","stars","birthday-alex"]){
   await r.goto(`${B}/?fx=${fx}`);await wait(900);await setup(r);await click(r,CAL);await wait(500);
   const s=await st(r);
   {const q=await tree(r);check(`reduced motion, ${fx}: ${fx==="christmas"?"the finished tree, still, in the header":"no tree"}`,fx==="christmas"?q.n===1&&q.t&&q.t.done&&q.t.where==="header":q.t===null&&q.n===0,q);}
   check(`reduced motion, ${fx}: ${fx==="stars"?"nothing (stars have no greeting)":"the greeting"}, no canvas, no loop`,await ev(r,`matchMedia('(prefers-reduced-motion: reduce)').matches`)&&s.effect===fx&&!s.canvas&&s.dom===0&&!s.running&&s.greeting===({stars:"",christmas:"Merry Christmas, A&Y","birthday-alex":"Happy Birthday, Alex"}[fx]),s);
   if(fx==="christmas")await r.shot(`${SHOTS}/holiday-reduced-christmas-1440.png`);
   await click(r,GS);await wait(500);
   const g=await st(r);
   {const q=await tree(r);check(`reduced motion on 🪄, ${fx}: ${fx==="christmas"?"the finished tree, still, beside the greeting":"no tree"}`,fx==="christmas"?q.t&&q.t.done&&q.t.where==="greet"&&q.n===1:q.t===null,q);}
   check(`reduced motion on 🪄, ${fx}: ${fx==="stars"?"nothing":"the greeting only"}, no canvas, no loop`,g.host==="gesture"&&g.effect===fx&&!g.canvas&&g.dom===0&&!g.running&&g.greeting===({stars:"",christmas:"Merry Christmas, A&Y","birthday-alex":"Happy Birthday, Alex"}[fx])&&g.greets===(fx==="stars"?0:1),g);
   await click(r,CAL);await wait(300);
  }
 }finally{await rb.close();rmSync(rprof,{recursive:true,force:true})}

 /* ---- offline: one online visit, then no network at all ---- */
 const oprof=SP+"/chrome-prof-holiday-off";rmSync(oprof,{recursive:true,force:true});
 let ob=await launch(oprof,{size:"1300,900"});
 try{
  let o=await ob.page("about:blank");
  await o.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  await ev(o,`navigator.serviceWorker.ready.then(()=>true)`);
  for(let k=0;k<80&&!(await ev(o,`(async()=>{for(const k of await caches.keys()){const c=await caches.open(k);if(await c.match('/holiday/fx.js'))return true}return false})()`));k++)await wait(250);
  /* 🪄's answer from the server, kept on this device for offline, given time to reach the disk. */
  for(let k=0;k<40&&!(await ev(o,`localStorage.getItem('gs-allowed')==='1'`));k++)await wait(100);
  await wait(3000);
  check("online visit: /holiday/fx.js is kept for offline",await ev(o,`(async()=>{for(const k of await caches.keys()){const c=await caches.open(k);if(await c.match('/holiday/fx.js'))return true}return false})()`));
  await wait(800);
  await ob.close();
  ob=await launch(oprof,{size:"1300,900",extra:NO_NET});
  o=await ob.page("about:blank");
  await o.goto(`${B}/?fx=stars`);await wait(2000);
  check("offline: the network really is off",await ev(o,`fetch('/api/state',{cache:'no-store'}).then(()=>false,()=>true)`));
  await setup(o);await click(o,CAL);await wait(600);
  const s=await st(o);
  check("offline: the app opens on Calendar and the effect runs",await ev(o,`!!document.querySelector('#canvas .mhead h1')&&document.querySelectorAll('#tabs .tab').length>0`)&&s&&s.effect==="stars"&&s.dom===1&&s.running,s);
  for(let k=0;k<30&&!(await ev(o,`!!document.querySelector('${GS}')`));k++)await wait(100);
  await click(o,GS);await wait(700);
  const og=await st(o);
  check("offline: 🪄 opens, with the effect running in its area",await ev(o,`document.body.classList.contains('gesture-open')&&getComputedStyle(document.querySelector('#gs-canvas')).display==='block'&&document.querySelector('.gs-stage').firstElementChild===document.querySelector('.hfx-canvas')`)&&og.host==="gesture"&&og.effect==="stars"&&og.running&&og.dom===1,og);
  await click(o,CAL);await wait(300);
  /* The effect's file gone from the kept copy: the app opens all the same. */
  await ev(o,`(async()=>{for(const k of await caches.keys())await (await caches.open(k)).delete('/holiday/fx.js');return true})()`);
  await o.goto(`${B}/`);await wait(2000);
  check("offline, the effect's file missing: the app still opens on Calendar, no effect",await ev(o,`!window.paHoliday&&!!document.querySelector('#canvas .mhead h1')&&document.querySelectorAll('#tabs .tab').length>0&&!document.querySelector('.hfx-canvas')`));
  for(let k=0;k<30&&!(await ev(o,`!!document.querySelector('${GS}')`));k++)await wait(100);
  await click(o,GS);await wait(700);
  for(let k=0;k<40&&!(await ev(o,`/^camera /.test(document.querySelector('.gs-state')?.textContent||'')`));k++)await wait(100);   /* offline, the status line can take a moment past "waiting" */
  check("offline, the effect's file missing: 🪄 opens as today (no camera here: its status line says so), no effect",await ev(o,`document.body.classList.contains('gesture-open')&&getComputedStyle(document.querySelector('#gs-canvas')).display==='block'&&/^camera /.test(document.querySelector('.gs-state').textContent)&&!document.querySelector('.hfx-canvas')&&!document.querySelector('.hfx-greet')`),await ev(o,`[document.querySelectorAll('.gs-tok').length,document.querySelector('.gs-state')?.textContent]`));
 }finally{await ob.close();rmSync(oprof,{recursive:true,force:true})}
}catch(e){bad++;console.log("FAIL","threw",String(e&&e.stack||e).slice(0,600))}
finally{if(b)await b.close();rmSync(prof,{recursive:true,force:true})}
console.log(`${ok} passed, ${bad} failed`);
