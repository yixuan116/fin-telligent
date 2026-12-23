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
   - christmas: a tree of stars bottom left, Dec 24 and 25 only: 70 or 45
     pieces in the five aurora colours, 12 ornaments, a gold top star; it
     lights up once, wholly inside the area at 1440 and 390, after a
     resize too; on 🪄 clear of the preview and status line; a piece over
     calendar text is dimmed; a day cell under it opens and saves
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
const AURU=AUR.map(c=>c.toUpperCase());
/* The tree: every piece inside the area, its colours, its top star. */
const treeOk=(tr,phone)=>!!tr&&tr.pieces===(phone?45:70)&&tr.ornaments===12&&tr.box.left>=tr.area.left-0.5&&tr.box.right<=tr.area.right+0.5&&tr.box.top>=tr.area.top-0.5&&tr.box.bottom<=tr.area.bottom+0.5&&tr.box.left-tr.area.left<40&&tr.area.bottom-tr.box.bottom<40;
const treeColorsOk=tr=>!!tr&&tr.top.color.toUpperCase()==="#C9A24B"&&tr.colors.every(c=>AURU.includes(c.toUpperCase()))&&tr.colors.length===5;
/* Every piece that touches calendar text is dimmed. */
const dimOk=p=>ev(p,`(()=>{const tr=paHoliday.state().tree;if(!tr)return false;const R=[],w=document.createTreeWalker(document.querySelector('#canvas'),NodeFilter.SHOW_TEXT),g=document.createRange();for(let n=w.nextNode();n;n=w.nextNode()){if(!n.nodeValue.trim()||n.parentElement.closest('.hfx-greet'))continue;g.selectNodeContents(n);for(const q of g.getClientRects())if(q.width)R.push(q)}
 const over=tr.at.filter(([x,y,r])=>R.some(q=>x+r>q.left&&x-r<q.right&&y+r>q.top&&y-r<q.bottom));return {over:over.length,undimmed:over.filter(a=>!a[3]).length}})()`);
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
  check(`${day}: ${fx==="christmas"?"the tree of stars":"no tree"}`,fx==="christmas"?treeOk(s.tree,false)&&treeColorsOk(s.tree):s.tree===null,s.tree&&{...s.tree,at:undefined});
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
    let tq=await st(p);for(let k=0;k<60&&!(tq.tree&&tq.tree.topLit);k++){await wait(100);tq=await st(p)}
    check(`${w}px christmas: the tree fully lit, top star last, within about 2 s of the start`,tq.tree&&tq.tree.topLit&&tq.tree.lit===1&&tq.t<12,tq.tree&&{lit:tq.tree.lit,t:tq.t});
    check(`${w}px christmas: the whole tree inside the area, bottom left, ${phone?45:70} pieces and 12 ornaments`,treeOk(tq.tree,phone),tq.tree&&{...tq.tree,at:undefined});
    {const vis=tq.tree.area.bottom-tq.tree.area.top,hh=tq.tree.box.bottom-tq.tree.box.top;
     check(`${w}px christmas: about ${phone?30:45}% of the visible height${phone?"":", at most 380px"}`,hh>=vis*(phone?0.22:0.35)&&hh<=Math.min(vis*(phone?0.36:0.5),phone?1e9:400),{vis,hh});}
    check(`${w}px christmas: the top star gold, radius ${phone?10:14}px; the rest in the five aurora colours, mixed`,treeColorsOk(tq.tree)&&tq.tree.top.r===(phone?10:14),{colors:tq.tree.colors,top:tq.tree.top});
    {const d=await dimOk(p);check(`${w}px christmas: every piece over calendar text is dimmed (${d.over} over text)`,d&&d.undimmed===0,d);}
    /* A sync and a re-render do not light it up again. */
    const t0=tq.t;await ev(p,`paHoliday.sync();true`);if(!phone){await view(p,"week");await view(p,"month")}await wait(200);
    {const q=await st(p);check(`${w}px christmas: a sync${phone?"":" and a re-render"} leave the tree lit, no replay`,q.effect==="christmas"&&q.tree&&q.tree.lit===1&&q.tree.topLit&&q.t>=t0,{t0,t:q.t,lit:q.tree&&q.tree.lit});}
   }
   await p.shot(`${SHOTS}/holiday-${fx}-${w}.png`);
   if(fx==="christmas"){
    /* A day cell under the tree opens, and a plan saves. */
    const tq=await st(p),bx=tq.tree.box;
    const cell=await ev(p,`(()=>{const b=${JSON.stringify(bx)};for(const e of document.querySelectorAll('#canvas [data-day]')){const r=e.getBoundingClientRect();const L=Math.max(r.left,b.left),R=Math.min(r.right,b.right),T=Math.max(r.top,b.top),B=Math.min(r.bottom,b.bottom);if(r.height>0&&R-L>8&&B-T>8)return {x:(L+R)/2,y:(T+B)/2,day:e.dataset.day}}return null})()`);
    const hit=cell&&await ev(p,`(()=>{const e=document.elementFromPoint(${cell&&cell.x},${cell&&cell.y});return !!e&&!!e.closest('[data-day]')&&!e.closest('.hfx-canvas')})()`);
    let saved=false,opened=false;const tt=`Tree check ${w}`;
    if(hit){await p.click(cell.x,cell.y);await wait(400);opened=await ev(p,`!!document.querySelector('[data-act=new]')`);
     if(opened){await click(p,'[data-act=new]');await wait(200);await ev(p,`document.querySelector('#et').focus();true`);await p.type(tt);await click(p,'[data-act=save]');await wait(300)}
     for(let k=0;k<30&&!saved;k++){saved=await ev(p,`fetch('/api/state',{cache:'no-store'}).then(r=>r.json()).then(d=>JSON.stringify(d.state.events||[]).includes(${JSON.stringify(tt)}))`);if(!saved)await wait(250)}}
    check(`${w}px christmas: a day cell under the tree opens and a plan saves`,hit&&opened&&saved,{cell,hit,opened,saved});
    if(phone){await ev(p,`document.querySelector('.agenda.up .shut')?.click();true`);await wait(300)}
    if(!phone){
     /* A smaller window: still wholly inside. */
     await p.emulate({width:1000,height:640,dpr:1,mobile:false});await wait(700);
     const q=await st(p);check("1000x640 after a resize: the tree still wholly inside the area",treeOk(q.tree,false),q.tree&&{...q.tree,at:undefined});
     await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(500);
    }else{
     await p.emulate({width:844,height:390,dpr:3,mobile:true});await wait(700);
     const q=await st(p);check("390px phone turned sideways: the tree still wholly inside the area",!!q.tree&&q.tree.box.left>=q.tree.area.left-0.5&&q.tree.box.right<=q.tree.area.right+0.5&&q.tree.box.top>=q.tree.area.top-0.5&&q.tree.box.bottom<=q.tree.area.bottom+0.5,q.tree&&{...q.tree,at:undefined});
     await p.emulate({width:w,height:h,dpr:3,mobile:true});await wait(500);
    }
   }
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
    let q=await st(p);for(let k=0;k<60&&!(q.tree&&q.tree.topLit);k++){await wait(100);q=await st(p)}
    const g2=await gsGeo(p);
    check(`${w}px christmas on 🪄: the whole tree inside the 🪄 area, bottom left, all ${phone?45:70} pieces, fully lit`,q.host==="gesture"&&treeOk(q.tree,phone)&&q.tree.topLit&&Math.abs(q.tree.area.left-g2.area.left)<1&&Math.abs(q.tree.area.bottom-g2.area.bottom)<1,q.tree&&{...q.tree,at:undefined});
    check(`${w}px christmas on 🪄: clear of the camera preview and the status line`,!overlap(q.tree.box,g2.cam)&&!overlap(q.tree.box,g2.status),{box:q.tree.box,cam:g2.cam,status:g2.status});
    check(`${w}px christmas on 🪄: gold top star, aurora pieces`,treeColorsOk(q.tree),q.tree.colors);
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
  check("the tree has its own config: the sky's stays aurora only",await ev(p,`paHoliday.look('stars')===paHoliday.look('christmas')&&!JSON.stringify(paHoliday.look('stars')).includes('C9A24B')`));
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
  check("🪄 on Dec 24: christmas and its greeting, with the tree",s.effect==="christmas"&&s.greeting==="Merry Christmas, A&Y"&&s.greets===1&&!!s.tree,s);
  s=await gsDay("2026-12-25T12:00:00");
  check("🪄 on Dec 25: the tree too",s.effect==="christmas"&&!!s.tree&&s.tree.pieces===70,s.tree&&s.tree.pieces);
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
 const errs=await ev(p,`window.__errs||[]`);
 check("no page errors on the way",!errs.length,errs);
 await b.close();b=null;

 /* ---- reduced motion: the greeting alone ---- */
 const rprof=SP+"/chrome-prof-holiday-rm";rmSync(rprof,{recursive:true,force:true});
 const rb=await launch(rprof,{size:"1440,900",extra:["--force-prefers-reduced-motion"]});
 try{
  const r=await rb.page("about:blank");
  await r.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);
  for(const fx of ["christmas","stars","birthday-alex"]){
   await r.goto(`${B}/?fx=${fx}`);await wait(900);await setup(r);await click(r,CAL);await wait(500);
   const s=await st(r);
   check(`reduced motion, ${fx}: ${fx==="stars"?"nothing (stars have no greeting)":"the greeting"}, no canvas, no loop`,await ev(r,`matchMedia('(prefers-reduced-motion: reduce)').matches`)&&s.effect===fx&&!s.canvas&&s.dom===0&&!s.running&&s.greeting===({stars:"",christmas:"Merry Christmas, A&Y","birthday-alex":"Happy Birthday, Alex"}[fx]),s);
   if(fx==="christmas")await r.shot(`${SHOTS}/holiday-reduced-christmas-1440.png`);
   await click(r,GS);await wait(500);
   const g=await st(r);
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
  check("offline, the effect's file missing: 🪄 opens as today (no camera here: its status line says so), no effect",await ev(o,`document.body.classList.contains('gesture-open')&&getComputedStyle(document.querySelector('#gs-canvas')).display==='block'&&/^camera /.test(document.querySelector('.gs-state').textContent)&&!document.querySelector('.hfx-canvas')&&!document.querySelector('.hfx-greet')`),await ev(o,`[document.querySelectorAll('.gs-tok').length,document.querySelector('.gs-state')?.textContent]`));
 }finally{await ob.close();rmSync(oprof,{recursive:true,force:true})}
}catch(e){bad++;console.log("FAIL","threw",String(e&&e.stack||e).slice(0,600))}
finally{if(b)await b.close();rmSync(prof,{recursive:true,force:true})}
console.log(`${ok} passed, ${bad} failed`);
