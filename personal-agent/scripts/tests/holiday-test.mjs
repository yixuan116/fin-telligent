/* 📅 Calendar's seasonal effect (holiday/fx.js), on Calendar and on 🪄, with the browser's date
   faked: a Date that runs from a chosen moment, set in the page and then
   Calendar opened again, the way the effect reads the date.

   - the month on screen decides (each month its own look, MONTH_LOOKS):
     every special day's first and last day gives its effect; every other
     day shows its month's look: stars in Dec 2026 and Jan 2027 (Jan 6, Jan
     15 too), nothing in a month with no line (Nov 30 and Jul 15, 2026, Mar
     27, Mar 29 and Jul 15, 2027); Mar 28 is Alex's birthday, the same
     effect as Jan 16 with its own name; the pure function agrees for every
     day of 2026 and of a leap year; midnight turns it over
   - with the date faked to Feb 10, 2027 and Mar 5, 2028: paged to Dec 2026,
     stars and the gold star, whose tap winds the tree and folds it; their
     own months, Nov 2026 and Feb 2027 nothing; Jan 2027 stars; paging
     within one look never restarts it, to and from no look it fades; a test-only line for Dec 2027 (its own file
     in holiday/looks/) shows there and leaves Dec 2026 as it is; Dec 24,
     2026 Christmas in December, stars in January; Jan 16, 2027 the
     birthday in January, stars in Dec 2026; Week and Day views follow the
     open day across a month's edge, Year view today's month; the stars'
     config and drawing code are the very ones that shipped; a day cell
     opens and saves; screenshots of Dec 2026 seen from Feb 2027
   - Dec 31, 2026 and Jan 1, 2027 both read Happy New Year 2027
   - ?fx= previews at 1440px and 390px on Calendar and on 🪄, on none of
     the other five pages; anything else is ignored and nothing is stored
   - on 🪄: the same effect, half the stars, at most 30 frames a second,
     its canvas the 🪄 area's box and first in its stage, the greeting at
     the top centre clear of the preview; eight shooting stars in a row fly
     all eight directions on arcs; a date with no effect shows nothing;
     switching between Calendar and 🪄 leaves one effect running; leaving
     🪄 removes it; 🪄 takes today's month; reduced motion and offline as on Calendar (the
     animals, the dimming and the detection rate: gesture-test)
   - christmas: one ribbon tree on Dec 24 and 25 only, on its own canvas in
     Calendar's header (pointer-events none, aria-hidden): at 1440, 1100 and
     390 px, in Month, Week, Day and Year, it covers no word, button, day
     cell or the ticker; scrolled, it is never over the day cells; the
     layout is the same with and without it; a sync or a re-render neither
     removes, doubles nor replays it; it draws above the sky; on 🪄 it sits
     beside the greeting, clear of it, the preview and the status line;
     nothing of the old tree of stars is left
   - the small gold star (Dec 2026 on any date, other Decembers Dec 1–25, Calendar's header): on Dec 22 alone, no
     tree, no greeting; a tap plays Christmas, the star stays put (within
     2 px of the tree's top star) and grows into it, one gold star only; a
     second tap folds it back; quick taps never leave a half-drawn tree; a
     reload is the normal day; on Dec 24 a tap folds the tree; none on Nov
     30, 2026 or Dec 26, 2027, there on Dec 26, 2026 and Dec 10, 2027; at 1440 and 390, in all four views, its tap area covers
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
   - the countdown to 2027 (countdown-2027/): by itself with the page open,
     joined halfway, nothing after midnight, the star in January 2027 only,
     the End and Replay buttons, the replay's progress bar and Escape, a stray tap, typing through it, five scenes, ?fx=countdown,
     reduced motion, offline, its files missing, the cap and its moving
     tassel, the stage, the desk, the road north, the music against the clock; run first, on its own

   Screenshots go to HOLIDAY_SHOTS when it is set (to be kept), else .run/. */
import { launch } from "../cdp.mjs";
import { rmSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const SHOTS=process.env.HOLIDAY_SHOTS||SP;mkdirSync(SHOTS,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})().catch(x=>{window.__r=JSON.stringify({__evErr:String(x&&x.stack||x)})})`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string'){const o=JSON.parse(v);if(o&&typeof o==='object'&&o.__evErr)throw new Error('page threw: '+o.__evErr.slice(0,300)+' in: '+e.slice(0,80));return o}await wait(50)}throw new Error('no result: '+e.slice(0,80))};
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
/* The page's calendar script sits in a block, so its state is out of a
   test's reach: Calendar is moved with its own controls. The month Month
   view shows, from its title ("December 2026"), as "YYYY-MM". */
const MK_JS=`(()=>{const t=(document.querySelector('#canvas .mhead h1')||{}).textContent||'',m=t.match(/^([A-Za-z]+)\\s+(\\d{4})$/);if(!m)return null;return m[2]+'-'+String(new Date(m[1]+' 1, 2000').getMonth()+1).padStart(2,'0')})()`;
const shownMk=p=>ev(p,MK_JS);
const curView=p=>ev(p,`['month','week','day','year'].find(v=>document.querySelector('[data-vw='+v+']')?.getAttribute('aria-pressed')==='true')||'month'`);
/* Calendar at the faked today, as the page opens on that date: its month,
   its open day and its year, in the view it was in. */
const toToday=async p=>{
 await click(p,CAL);await wait(150);
 const mode=await curView(p);
 if(mode!=='month')await view(p,'month');
 await ev(p,`(()=>{const d=new Date(),want=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
  for(let i=0;i<240;i++){const cur=${MK_JS};if(!cur||cur===want)break;document.querySelector('[data-nav="'+(cur<want?1:-1)+'"]').click()}
  const k=want+'-'+String(d.getDate()).padStart(2,'0'),c=document.querySelector('#canvas [data-day="'+k+'"]');if(c)c.click();
  document.querySelector('#canvas [data-act=shut]')?.click();return true})()`);
 if(mode!=='month')await view(p,mode);
 if(mode==='year')await ev(p,`(()=>{const y=new Date().getFullYear();for(let i=0;i<40;i++){const t=+((document.querySelector('#canvas .mhead h1')||{}).textContent||0);if(!t||t===y)break;document.querySelector('[data-ynav="'+(t<y?1:-1)+'"]').click()}return true})()`);
};
/* Leave Calendar for Launch, and come back: Calendar opens on today, the date is read. */
const reopen=async p=>{await toToday(p);await click(p,OTHERS[0][1]);await wait(250);await click(p,CAL);await wait(400)};
/* Month view's arrows, one month at a time, to the month mk ("YYYY-MM"); then the fade's time. */
const goMonth=async(p,mk,settle=650)=>{for(let i=0;i<40;i++){const cur=await shownMk(p);if(!cur||cur===mk)break;await click(p,`[data-nav="${cur<mk?1:-1}"]`);await wait(60)}await wait(settle);return shownMk(p)};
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
 const d=g.getImageData(x0,y0,x1-x0,y1-y0).data;let n=0,deep=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const X=(x+0.5)/k,Y=(y+0.5)/k,dc=z.r-Math.hypot(X-z.x,Y-z.y),dr=Math.min(X-z.left,z.right-X,Y-z.top,z.bottom-Y),depth=Math.max(dc,dr);if(depth<=0)continue;if(d[((y-y0)*(x1-x0)+(x-x0))*4+3]>0){n++;if(depth>2)deep++}}out.push({n,deep})}return out})()`);
const near=(a,b,d=2)=>!!a&&!!b&&Math.abs(a.x-b.x)<=d&&Math.abs(a.y-b.y)<=d;
const overlap=(a,b)=>a&&b&&a.left<b.right-0.5&&b.left<a.right-0.5&&a.top<b.bottom-0.5&&b.top<a.bottom-0.5;

/* ---- the countdown to 2027 (holiday/countdown-2027/) ----
   Independent parts, each its own browser, four at a time. Every moment is read in the page:
   a sampler notes, at each frame, what is on screen against the clock.
   HOLIDAY_PART=countdown runs these alone; HOLIDAY_ONLY names some of them;
   HOLIDAY_PART=looks runs everything else. */
const NIGHT=".cd-canvas",STAR27='#canvas [data-day="2027-01-01"] .cd-star';
const QUIET=["--mute-audio"];   // the music is played, never heard, on the computer running the tests
const cd=p=>ev(p,`(()=>{const s=window.paCountdown?paCountdown.state():null,c=document.querySelectorAll('${NIGHT}');return {...(s||{}),loaded:!!s,dom:c.length,vis:c.length?getComputedStyle(c[0]).visibility:null,held:document.documentElement.hasAttribute('data-hfx-held')}})()`);
const nCd=p=>ev(p,`document.querySelectorAll('.cd-star').length`);
const sample=p=>ev(p,`(()=>{window.__cs=[];const M=+new Date(2027,0,1);clearInterval(window.__csT);const f=()=>{const s=window.paCountdown&&paCountdown.state(),n=document.querySelector('${NIGHT}'),fx=document.querySelector('.hfx-canvas'),g=document.querySelector('.hfx-greet');
 __cs.push({c:(Date.now()-M)/1000,t:s?s.t:null,live:!!s&&s.live,shown:s&&s.live?s.shown:null,made:s?s.made:0,night:!!n&&getComputedStyle(n).visibility==='visible',mk:${MK_JS},run:paHoliday.state().running,fr:paHoliday.state().frames,fxv:fx?getComputedStyle(fx).visibility:null,gv:g?getComputedStyle(g).visibility:null})};window.__csT=setInterval(f,30);return true})()`);
const samples=p=>ev(p,`(clearInterval(window.__csT),window.__cs)`);
const until=async(p,f,ms=60000)=>{let s;for(const end=Date.now()+ms;Date.now()<end;){s=await cd(p);if(f(s))return s;await wait(40)}return s};
const untilT=(p,t)=>until(p,s=>s.live&&s.t>=t);
const over=(p,ms)=>until(p,s=>!s.dom&&!s.busy,ms);
/* Twenty seconds: Home and the cap 3 s each, the stage, the desk and the friends their own, slowed to fit. */
const RATE=14/7.6,AT={Home:-20,Graduation:-17,Interviews:-14,Building:-14+2.7*RATE,North:-2.2*RATE,2027:0},ALL=Object.keys({Home:1,Graduation:1,Interviews:1,Building:1,North:1}).concat("2027"),sceneAt=t=>ALL.filter(n=>AT[n]<=t).at(-1);
/* The clock, seconds from midnight, when a scene's moving part stands at x seconds of its drawing. */
const drawn=(n,x)=>{const o={Interviews:2.7,Building:2.7,North:2.2}[n];return AT[n]-.35+(x<.62?x:.62+(x-.62)*(o*RATE-.27)/(o-.27))};
const END=".cd-end",RE=".cd-replay",BAR=".cd-bar",noEnd=p=>ev(p,`!document.querySelector('${END}, ${RE}, ${BAR}')`);
/* When each scene came on, on the countdown's own clock. */
const runsOf=a=>{const o=[];for(const x of a)if(x.shown&&(!o.length||o.at(-1).s!==x.shown))o.push({s:x.shown,at:x.t});return o};
const midOf=(p,sel)=>ev(p,`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,l:r.left,t:r.top}})()`);
const tapStar=async p=>{await ev(p,`document.querySelector('${STAR27}').scrollIntoView({block:'nearest'});true`);const m=await midOf(p,STAR27);await p.click(m.x,m.y)};
const fresh=async(p,q="")=>{await p.goto(`${B}/${q}`);await wait(700);await setup(p)};
const dayHead=p=>ev(p,`document.querySelector('#agenda .sub')?.textContent||''`);

async function countdownClock(){
 const prof=SP+"/chrome-prof-cd-a";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");

  /* By itself, the page already open. */
  await fresh(p);await fake(p,"2026-12-31T12:00:00");await reopen(p);
  check("countdown: an ordinary Dec 31, noon: nothing loaded, nothing painted",(await cd(p)).loaded===false&&(await cd(p)).dom===0);
  await fake(p,"2026-12-31T23:54:40");await wait(1500);
  check("countdown: 23:54:40: still nothing loaded",(await cd(p)).loaded===false);
  await fake(p,"2026-12-31T23:59:30");
  let s=await until(p,s=>s.made===6,7000);
  check("countdown: before 23:59:39 the scenes are painted ahead, nothing on screen yet",s.made===6&&!s.live&&s.vis==="hidden"&&s.serif&&!s.held,s);
  await sample(p);
  s=await untilT(p,-20.5);
  const geo=await ev(p,`(()=>{const R=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)};const c=R(document.querySelector('${NIGHT}')),a=R(document.querySelector('#canvas')),t=R(document.querySelector('header.top')),d=R(document.querySelector('#dock'));
   const at=(x,y)=>{const e=document.elementFromPoint(x,y);return !!e&&e.matches('${NIGHT}')};return {c,a,t,d,mid:at((a[0]+a[2])/2,(a[1]+a[3])/2),tab:at(200,(t[1]+t[3])/2),dock:at((d[0]+d[2])/2,(d[1]+d[3])/2),n:document.querySelectorAll('${NIGHT}').length}})()`);
  check("countdown: one canvas, exactly the Calendar area, never the tab bar or the dock",geo.n===1&&JSON.stringify(geo.c)===JSON.stringify(geo.a)&&geo.mid&&!geo.tab&&!geo.dock,geo);
  /* 30 s into the year: 2027, and sparks moving in the sky above it. */
  s=await untilT(p,30);const grab=()=>lookAt(p,"[1.02,500,300]",`(()=>{const d=g.getImageData(0,Math.max(0,Math.round(Y*s.D)),Math.round(W*s.D),Math.round(115*k*s.D)).data,o=new Uint16Array(d.length/4);for(let i=0;i<o.length;i++)o[i]=d[i*4]+d[i*4+1]+d[i*4+2];const was=window.__sky;window.__sky=o;let n=0;if(was)for(let i=0;i<o.length;i++)if(Math.abs(o[i]-was[i])>120)n++;let gold=0;for(let x=345;x<780;x+=4)for(let v=150;v<290;v+=6){const c=px(x,v);if(c[0]>190&&c[1]>130&&c[0]>c[2])gold++}return {n,gold}})()`,900);
  const sky=[];for(let i=0;i<12;i++){sky.push(await grab());await wait(150)}
  check("countdown: 30 s after midnight 2027 and a firework are still on screen",s.live&&s.shown==="2027"&&s.t>=30&&sky.every(x=>x.gold>150)&&sky.slice(1).some(x=>x.n>200),{s,sky});
  await p.shot(`${SHOTS}/countdown-2027-30s-1440.png`);
  await fake(p,"2027-01-01T00:04:58");await wait(1500);s=await cd(p);
  check("countdown: still there just before 00:05",s.live&&s.shown==="2027"&&s.t>299&&s.t<300.2,s);
  await over(p,30000);await wait(500);check("countdown: it closes by itself, its button too",await noEnd(p),await cd(p));
  const a=await samples(p),live=a.filter(x=>x.live),runs=runsOf(a);
  check("countdown: it starts by itself for 23:59:40 (its night fades in the second before), the page already open",live.length>50&&live[0].c>=-21.01&&live[0].c<=-20.7,live[0]);
  check("countdown: its clock is the device's, throughout",live.every(x=>Math.abs(x.t-x.c)<0.05));
  check("countdown: Home at 23:59:40, the cap at 43, the stage at 46, the desk at 50.97, the friends at 55.95, 2027 from midnight itself",JSON.stringify(runs.map(x=>x.s))==='["Home","Graduation","Interviews","Building","North","2027"]'&&ALL.slice(1).map(n=>AT[n]).every((t,i)=>runs[i+1].at>=t-0.001&&runs[i+1].at<t+0.15),runs);
  check("countdown: over 5 minutes after midnight (then a second's fade)",Math.abs(live.at(-1).c-301)<0.25,live.at(-1));
  const turn=a.find(x=>x.mk==="2027-01");
  check("countdown: December turns to January 2027 about 3 s after midnight, behind the night",!!turn&&turn.c>=3&&turn.c<3.4&&turn.night&&a.filter(x=>x.c<3).every(x=>x.mk==="2026-12"),turn);
  const on=live.slice(3);
  check("countdown: the New Year effect is paused and hidden while it plays",on.every(x=>!x.run&&x.fr===on[0].fr&&x.fxv!=="visible"&&x.gv!=="visible"),on.find(x=>x.run||x.fxv==="visible"||x.gv==="visible"));
  {const q=await st(p),c=await cd(p);
   check("countdown: afterwards the New Year effect is back, running, its greeting too",q.effect==="newyear"&&q.running&&q.dom===1&&q.greeting==="Happy New Year 2027"&&await ev(p,`getComputedStyle(document.querySelector('.hfx-canvas')).visibility==='visible'&&getComputedStyle(document.querySelector('.hfx-greet')).visibility==='visible'`),q);
   check("countdown: at the end January 2027 is on screen with its star, the canvas gone, the bitmaps released",await shownMk(p)==="2027-01"&&await nCd(p)===1&&c.dom===0&&c.made===0&&!c.held,c);}
  await fake(p,"2026-12-31T23:59:45");await reopen(p);await wait(6000);
  check("countdown: once per page load: the clock there again, it does not play again",(await cd(p)).dom===0,await cd(p));

  /* Opened halfway. */
  await fresh(p);await click(p,OTHERS[0][1]);await wait(200);await fake(p,"2026-12-31T23:59:49.500");await wait(300);
  check("countdown: on another tab nothing plays",(await cd(p)).dom===0);
  await click(p,CAL);s=await until(p,s=>s.live&&s.frames>2,4000);
  check("countdown: opened at 23:59:50 it joins in the middle, at the clock's moment",s.live&&s.t>-10.5&&s.t<-6&&s.shown===sceneAt(s.t),s);
  /* Hidden for a moment, then back. */
  await ev(p,`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));true`);await wait(150);
  const f0=(await cd(p)).frames;await wait(700);const f1=(await cd(p)).frames;
  await untilT(p,0.5);await ev(p,`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));true`);await wait(300);s=await cd(p);
  check("countdown: a hidden page draws nothing; back, it is at the right moment (2027)",f0===f1&&s.live&&s.frames>f1&&s.shown==="2027"&&s.t>0.5,{f0,f1,s});
  await click(p,OTHERS[0][1]);await wait(200);s=await cd(p);
  check("countdown: leaving Calendar stops it and removes the canvas",s.dom===0&&!s.busy&&!s.held&&s.made===0,s);

  /* Opened after midnight. */
  await fresh(p);await click(p,OTHERS[0][1]);await fake(p,"2027-01-01T00:00:30");await toToday(p);await wait(2500);s=await cd(p);
  check("countdown: opened at 00:00:30 nothing plays, the star is there",s.dom===0&&!s.loaded&&await shownMk(p)==="2027-01"&&await nCd(p)===1,s);
  await fresh(p);await click(p,OTHERS[0][1]);await fake(p,"2027-01-01T00:00:03");await click(p,CAL);await wait(2500);
  check("countdown: opened 3 s after midnight: nothing plays either",(await cd(p)).dom===0,await cd(p));

  const errs=await ev(p,`window.__errs||[]`);check("countdown, by the clock: no page errors on the way",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, by the clock, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

async function countdownScenes(){
 const prof=SP+"/chrome-prof-cd-s";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");let s;
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");
  /* A field being typed in, all the way through. */
  await fresh(p);await fake(p,"2026-12-31T12:00:00");await reopen(p);
  /* The other parts save to the same account: a save that meets theirs makes
     the app redraw the form (push, then adopt), so this page is kept from
     the server while it types. */
  await ev(p,`(()=>{const f=window.fetch;window.fetch=(u,...a)=>String(u).startsWith('/api/state')?Promise.reject(new TypeError('kept offline by the test')):f(u,...a);return true})()`);
  /* What draws Calendar anew from here on, and when: none of it may be the countdown. */
  await ev(p,`(()=>{window.__rr=[];const d=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');Object.defineProperty(Element.prototype,'innerHTML',{configurable:true,get:d.get,set(v){if(this.id==='canvas')__rr.push([(Date.now()-new Date(2027,0,1))/1000,(new Error().stack||'').split('\\n').slice(4,7).map(x=>x.trim().replace(/http.*?8799\\//,'').slice(3,40)).join('<')]);d.set.call(this,v)}});return true})()`);
  await click(p,'[data-act=new]');await wait(200);await p.type("Before");await fake(p,"2026-12-31T23:59:35");
  await untilT(p,-6);await p.type("During");await untilT(p,1);await p.type("After");
  {const m=await midOf(p,"#canvas");await untilT(p,4);const mk=await shownMk(p);
   await p.click(m.x,m.y);await wait(300);
   const q=await ev(p,`({v:document.querySelector('#et')?.value,f:document.activeElement?.id})`);
   check("countdown: typing through it keeps the text, the focus and the page as it is (December, the form open)",q.v==="BeforeDuringAfter"&&q.f==="et"&&mk==="2026-12"&&(await cd(p)).live,{drawn:(await ev(p,`__rr`)).slice(1),q,mk});
   await p.clickOn(END);await wait(300);check("countdown: End while a form is open: the picture is gone, the form and its text stay",(await cd(p)).dom===0&&await noEnd(p)&&await ev(p,`document.querySelector('#et')?.value`)==="BeforeDuringAfter",await cd(p));}
  await click(p,'[data-act=cancel]');

  /* More scenes: three test-only files, one line each in ORDER, in a copy of
     the folder that this page alone is pointed at. */
  {const dir=SP+"/dev/holiday/countdown-test/",names=["t1","t2","t3"];mkdirSync(dir,{recursive:true});
   for(const n of ["engine","home","cap","stage","desk","north","sound","year"])writeFileSync(dir+n+".js",readFileSync(SP+"/dev/holiday/countdown-2027/"+n+".js"));
   await fresh(p);await fake(p,"2026-12-31T12:00:00");await reopen(p);
   await ev(p,`(()=>{const P=HTMLScriptElement.prototype,d=Object.getOwnPropertyDescriptor(P,'src');Object.defineProperty(P,'src',{configurable:true,get:d.get,set(v){d.set.call(this,String(v).replace('countdown-2027/','countdown-test/'))}});return true})()`);
   /* The page has been open, and has played it, before the scenes come. */
   await goMonth(p,"2027-01",300);await tapStar(p);s=await until(p,s=>s.live,8000);const had=s.scenes;await p.key("Escape");await wait(100);
   for(const n of names)writeFileSync(dir+n+".js",`/* test only */\npaCountdownScene(({dot,scene})=>{scene({name:"${n}",bloom:[500,150,100],ground:600,sky(c){c.fillStyle="#081026";c.fillRect(-4000,-4000,9000,9000)},paint(c){for(let i=0;i<40;i++)dot(c,300+i*10,400,6,"#FFD08A",1)}})});\n`);
   writeFileSync(dir+"engine.js",readFileSync(dir+"engine.js","utf8").replace('  "home",\n','  "home",\n'+names.map(n=>`  "${n}",\n`).join("")));
   for(let k=0;k<60;k++){if(await ev(p,`Promise.all(['engine','t3'].map(n=>fetch('/holiday/countdown-test/'+n+'.js',{cache:'no-store'}).then(r=>r.text()))).then(a=>a[0].includes('"t3"')&&a[1].includes('test only'))`))break;await wait(250)}
   await fake(p,"2026-12-31T23:59:32");await sample(p);await untilT(p,0.3);await wait(500);
   await p.key("Escape");await wait(200);
   const r=runsOf(await samples(p)),want=["Home",...names,"Graduation","Interviews","Building","North","2027"],at=[1,2,3,4].map(i=>-20+1.2*i).concat(AT.Interviews,AT.Building,AT.North,0);
   check("countdown: with three test-only scenes, all in order, the stage, the desk and the friends their own seconds, the rest shared evenly, and 2027 at exactly midnight",JSON.stringify(r.map(x=>x.s))===JSON.stringify(want)&&r.slice(1).every((x,i)=>x.at>=at[i]-0.001&&x.at<at[i]+0.2),r);
   check("countdown: a page already open has the scenes added after it loaded; Escape ended it",JSON.stringify(had)==='["Home","Graduation","Interviews","Building","North","2027"]'&&(await cd(p)).dom===0&&r.length===9,{had,s:await cd(p)});}
  {const read=f=>readFileSync(new URL("../../"+f,import.meta.url),"utf8"),order=(read("holiday/countdown-2027/engine.js").match(/const ORDER = \[([^\]]*)\]/)||[])[1].match(/"[a-z0-9-]+"/g).map(x=>x.slice(1,-1)),sw=read("sw.js");
   check("countdown: the order is home, cap, stage, desk, north, 2027; every file is in sw.js's list, the music and its recording too",order.join()==="home,cap,stage,desk,north,year"&&sw.includes(`"/holiday/countdown-2027/jazz-20.mp3"`)&&!/jazz(-long)?\.mp3/.test(sw)&&["engine","sound",...order].every(n=>sw.includes(`"/holiday/countdown-2027/${n}.js"`)),order);}
  const errs=await ev(p,`window.__errs||[]`);check("countdown: no page errors on the way",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the scenes, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

async function countdownStar(w,h,phone){
 const prof=SP+"/chrome-prof-cd-"+w;rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");
  await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);await setup(p);
  {
   await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:w,height:h,dpr:1,mobile:false});
   await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");
   await fake(p,"2026-12-31T12:00:00");await reopen(p);await ev(p,`document.querySelector('.agenda.up .shut')?.click();true`);await wait(300);
   const xmas=()=>ev(p,`document.querySelectorAll('.hfx-star').length`);
   check(`${w}px countdown: Dec 31, noon, December 2026 on screen: no star on its trailing Jan 1, only the Christmas star`,await ev(p,`!!document.querySelector('#canvas [data-day="2027-01-01"].out')`)&&await nCd(p)===0&&await xmas()===1);
   await goMonth(p,"2027-01");
   const g=await ev(p,`(()=>{const b=document.querySelector('${STAR27}');if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),v=b.querySelector('polygon').getBoundingClientRect(),d=b.closest('.day'),n=d.querySelector('.n'),c=d.getBoundingClientRect(),q=n.getBoundingClientRect(),t=document.createRange();t.selectNodeContents(n.firstChild);const x=t.getBoundingClientRect();
    const hit=(a,e)=>document.elementFromPoint(a,e)===b,i=2;return {tag:b.tagName,label:b.getAttribute('aria-label'),w:r.width,h:r.height,sw:v.width,fill:b.querySelector('polygon').getAttribute('fill'),same:b.querySelector('polygon').getAttribute('points'),inside:r.left>=c.left-0.5&&r.top>=c.top-0.5&&r.right<=c.right+0.5&&r.bottom<=c.bottom+0.5,hits:[hit(r.left+i,r.top+i),hit(r.right-i,r.top+i),hit(r.left+i,r.bottom-i),hit(r.right-i,r.bottom-i)],gap:v.left-x.right,dy:Math.abs((v.top+v.bottom-x.top-x.bottom)/2),q:q.width}})()`);
   check(`${w}px countdown: Dec 31, noon: January 2027 already has the star, a real button beside the 1, about 16px, #E0B030, tap area 32px, all of it in the cell`,!!g&&g.tag==="BUTTON"&&g.label==="Play the 2027 countdown"&&g.w>=32&&g.h>=32&&g.sw>=14&&g.sw<=18&&g.fill==="#E0B030"&&g.inside&&g.hits.every(Boolean)&&g.gap>=0&&g.gap<16&&g.dy<8,g);
   const snap=`(()=>[...document.querySelectorAll('#canvas .mhead,#canvas .day,#canvas .day>*:not(.cd-star),#canvas .dow span')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(x=>Math.round(x*10)/10).join()}).join(' '))()`;
   const l1=await ev(p,snap),l2=await ev(p,`(()=>{const b=document.querySelector('${STAR27}'),d=b.parentNode;b.remove();const s=${snap};d.appendChild(b);return s})()`);
   check(`${w}px countdown: the star moves nothing in the layout`,l1===l2&&l1.length>200);
   await p.shot(`${SHOTS}/countdown-january-star-${w}.png`);
   /* The star plays all of it. */
   await sample(p);const t0=Date.now(),was=await dayHead(p);await tapStar(p);
   let s=await until(p,s=>s.live,8000);const lag=Date.now()-t0;
   check(`${w}px countdown: a tap on the star plays it from the start, and does not open the day`,s.live&&s.t<-20&&await dayHead(p)===was,{s,lag});
   console.log(`${w}px countdown: tap to night ${lag} ms`);
   await untilT(p,-19.85);await p.shot(`${SHOTS}/countdown-home-forming-${w}.png`);
   await untilT(p,-18.5);await p.shot(`${SHOTS}/countdown-home-${w}.png`);
   await untilT(p,-16.85);await p.shot(`${SHOTS}/countdown-cap-forming-${w}.png`);
   await untilT(p,-15);await p.shot(`${SHOTS}/countdown-235945-${w}.png`);
   await untilT(p,-10);await p.shot(`${SHOTS}/countdown-235950-${w}.png`);
   await untilT(p,-3);await p.shot(`${SHOTS}/countdown-235957-${w}.png`);
   await untilT(p,3);await p.shot(`${SHOTS}/countdown-000003-${w}.png`);
   if(phone)await p.tapOn(END);else await p.clickOn(END);await wait(150);
   {const q=await cd(p);check(`${w}px countdown: after midnight ${phone?"a finger's tap":"a click"} on End closes it at once, the button too`,q.dom===0&&!q.busy&&!q.held&&await noEnd(p),q);}
   await wait(400);
   const a=await samples(p),r=runsOf(a),lv=a.filter(x=>x.live);
   const fr=(await cd(p)).frames;
   check(`${w}px countdown: replayed: Home, the cap, the stage, the desk, the friends, then 2027 twenty seconds after 20 came up`,JSON.stringify(r.map(x=>x.s))==='["Home","Graduation","Interviews","Building","North","2027"]'&&lv[0].t<-20.6&&r[5].at>=0&&r[5].at<0.2&&lv.at(-1).t>3,{r,last:lv.at(-1)});
   {const q=await st(p);check(`${w}px countdown: afterwards January as it was: its stars running, the star there`,q.effect==="stars"&&q.running&&await shownMk(p)==="2027-01"&&await nCd(p)===1&&(await cd(p)).dom===0,q);}
   /* The rest of the cell opens the day. */
   await ev(p,`document.querySelector('.agenda.up .shut')?.click();true`);
   {const m=await midOf(p,'#canvas .day[data-day="2027-01-01"]');await p.click(m.l+8,m.t+m.h-8);await wait(400);
    check(`${w}px countdown: a tap on the rest of the cell opens Jan 1`,/January 1$/.test(await dayHead(p))&&await ev(p,`!!document.querySelector('#agenda.up')`)&&(await cd(p)).dom===0,await dayHead(p));
    await ev(p,`document.querySelector('.agenda.up .shut')?.click();true`);await wait(350);}
   /* A tap on the night does nothing at all; End ends it. */
   {const m=await midOf(p,'#canvas .day[data-day="2027-01-14"]'),was2=await dayHead(p);
    await tapStar(p);await untilT(p,-19.5);
    if(phone){await ev(p,`window.__tapAt=0;document.querySelector('#canvas').addEventListener('click',()=>__tapAt++,true);true`);await p.tapOn('#canvas .day[data-day="2027-01-14"]')}else await p.click(m.x,m.y);
    await wait(500);s=await cd(p);
    check(`${w}px countdown: a ${phone?"finger's tap":"click"} on the night does not close it and does not reach the day under it`,s.dom===1&&s.live&&s.held&&await dayHead(p)===was2&&(!phone||await ev(p,`__tapAt===0`))&&await ev(p,`!document.querySelector('#agenda.up')`),s);
    if(phone)await p.tapOn(END);else await p.clickOn(END);await wait(200);s=await cd(p);
    check(`${w}px countdown: before midnight ${phone?"a finger's tap":"a click"} on End closes it at once, no day opened`,s.dom===0&&!s.busy&&!s.held&&await noEnd(p)&&await dayHead(p)===was2&&await ev(p,`!document.querySelector('#agenda.up')`),s);}
   await tapStar(p);await untilT(p,-20.5);await p.key("Escape");await wait(200);s=await cd(p);
   check(`${w}px countdown: Escape ends it at once`,s.dom===0&&!s.busy&&(await st(p)).running,s);
   if(!phone){await ev(p,`document.querySelector('${STAR27}').focus();true`);const w3=await dayHead(p);await p.key("Enter",{text:"\r"});s=await until(p,s=>s.live,6000);
    check("countdown: Enter on the star plays it, the day not opened",s.live&&await dayHead(p)===w3,s);await p.key("Escape");await wait(200)}
   await goMonth(p,"2028-01",500);
   check(`${w}px countdown: never a star on January 2028`,await shownMk(p)==="2028-01"&&await nCd(p)===0);
   await goMonth(p,"2026-12",500);check(`${w}px countdown: nor on December 2026`,await nCd(p)===0&&await xmas()===1);
   for(const v of ["week","day","year"]){await view(p,v);if(await nCd(p))check(`${w}px countdown: no star in ${v} view`,false)}
   await view(p,"month");
   if(phone){
    /* The day's sheet open: the picture only, the page as it is. */
    await fresh(p);await fake(p,"2026-12-31T12:00:00");await reopen(p);
    await click(p,'#canvas .day[data-day="2026-12-31"]');await wait(400);await fake(p,"2026-12-31T23:59:47");
    s=await untilT(p,4);await p.key("Escape");await wait(200);
    check("390px countdown: a day's sheet open: the picture plays over it, the month and the sheet stay",s.live&&await shownMk(p)==="2026-12"&&await ev(p,`!!document.querySelector('#agenda.up')`),s);
   }
  }
  const errs=await ev(p,`window.__errs||[]`);check(`${w}px countdown, the star: no page errors`,!errs.length,errs);
 }catch(e){bad++;console.log("FAIL",w+"px countdown, the star, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* ?fx=countdown, on any day, once. */
async function countdownPreview(){
 const prof=SP+"/chrome-prof-cd-fx";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");
  await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");
  const keys=await ev(p,`JSON.stringify(Object.keys({...localStorage,...sessionStorage}).sort())`);
  await p.goto(`${B}/?fx=countdown`);await setup(p);await click(p,CAL);
  let s=await until(p,s=>s.live,8000);const q=await st(p);
  check("?fx=countdown plays it on opening Calendar, from the start",s.live&&s.t<-18&&q.preview===null,s);
  await untilT(p,3.6);const mk=await shownMk(p);await p.key("Escape");await over(p,5000);await wait(1500);s=await cd(p);
  check("?fx=countdown: once, then the calendar; nothing stored",s.dom===0&&!s.busy&&mk!=="2026-12"&&await ev(p,`JSON.stringify(Object.keys({...localStorage,...sessionStorage}).sort())`)===keys,{s,mk});
  const errs=await ev(p,`window.__errs||[]`);check("?fx=countdown: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","?fx=countdown threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* Reduced motion: the finished 2027, still, 4 s. */
async function countdownStill(){
 const prof=SP+"/chrome-prof-cd-rm";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:[...QUIET,"--force-prefers-reduced-motion"]});
 try{
  const p=await b.page("about:blank");
  await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1200);
  const hash=()=>ev(p,`document.querySelector('${NIGHT}').toDataURL().length+':'+document.querySelector('${NIGHT}').toDataURL().slice(-400)`);
  await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");await fake(p,"2026-12-31T23:59:50");await reopen(p);await sample(p);
  let s=await until(p,s=>s.busy&&s.t>-5,9000);
  check("reduced motion, the countdown: nothing on screen before midnight",!s.live&&s.vis!=="visible",s);
  s=await untilT(p,0.4);const h1=await hash();await p.shot(`${SHOTS}/countdown-reduced-1440.png`);await untilT(p,2);const h2=await hash();
  await over(p,8000);const a=(await samples(p)).filter(x=>x.live);
  check("reduced motion: the finished 2027, still, for 4 seconds from midnight",h1===h2&&a[0].shown==="2027"&&a[0].c>=0&&a[0].c<0.4&&Math.abs(a.at(-1).c-4)<0.3,{first:a[0],last:a.at(-1),same:h1===h2});
  await p.goto(`${B}/?fx=countdown`);await setup(p);await click(p,CAL);s=await until(p,s=>s.live&&s.frames>0,8000);
  check("reduced motion, ?fx=countdown: the still 2027 at once",s.live&&s.shown==="2027"&&s.calm&&s.t<1,s);
  check("reduced motion: End is there, Replay is not",await ev(p,`getComputedStyle(document.querySelector('${END}')).visibility==="visible"&&getComputedStyle(document.querySelector('${RE}')).visibility==="hidden"`));
  s=await over(p,6000);check("reduced motion: gone after its 4 seconds",s.dom===0,s);
 }catch(e){bad++;console.log("FAIL","countdown, reduced motion, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* Offline after one online visit; and its files missing altogether. */
async function countdownOffline(){
 const prof=SP+"/chrome-prof-cd-off";rmSync(prof,{recursive:true,force:true});
 let b=await launch(prof,{size:"1300,900",extra:QUIET});
 const has=`(async()=>{const o=[];for(const n of ['engine','home','cap','stage','desk','north','sound','year','jazz'])o.push(!!(await caches.match('/holiday/countdown-2027/'+(n==='jazz'?'jazz-20.mp3':n+'.js'))));return o.every(Boolean)})()`;
 try{
  let p=await b.page("about:blank");
  await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);await ev(p,`navigator.serviceWorker.ready.then(()=>true)`);
  let kept=false;for(let k=0;k<80&&!kept;k++){kept=await ev(p,has);if(!kept)await wait(250)}
  check("countdown: its nine files are kept, the recording too for offline after one visit",kept);
  await wait(3000);await b.close();
  b=await launch(prof,{size:"1300,900",extra:[...QUIET,...NO_NET]});p=await b.page("about:blank");
  await p.goto(`${B}/?fx=countdown`);await wait(500);await setup(p);await click(p,CAL);
  let s=await until(p,s=>s.live&&s.frames>0,12000);
  check("countdown: offline it plays",s.live&&s.frames>0,s);
  {const n=await ev(p,`fetch('holiday/countdown-2027/jazz-20.mp3').then(r=>r.ok?r.arrayBuffer():null).then(b=>b&&new OfflineAudioContext(2,44100,44100).decodeAudioData(b)).then(b=>b?b.duration:0)`);check("countdown: offline the recording is there and whole",n>26.9&&n<27.2,n);}
  await ev(p,`(async()=>{for(const k of await caches.keys()){const c=await caches.open(k);for(const n of ['engine','home','cap','stage','desk','north','sound','year','jazz'])await c.delete('/holiday/countdown-2027/'+(n==='jazz'?'jazz-20.mp3':n+'.js'))}return true})()`);
  await p.goto(`${B}/?fx=countdown`);await wait(1500);await setup(p);await click(p,CAL);await view(p,"month");await fake(p,"2026-12-31T23:59:44");await reopen(p);await wait(6500);
  s=await cd(p);const q=await st(p),errs=await ev(p,`window.__errs||[]`);
  check("countdown: its files missing: the app and the New Year effect run on, no error",s.dom===0&&!s.held&&q.effect==="newyear"&&q.running&&await ev(p,`!!document.querySelector('#canvas .mhead h1')&&document.querySelectorAll('#tabs .tab').length>0`)&&!errs.length,{s,e:q.effect,errs});
 }catch(e){bad++;console.log("FAIL","countdown, offline, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}
/* The page's clock stopped at t seconds from midnight. */
const holdAt=async(p,t)=>{await ev(p,`(()=>{const F=window.__D=window.__D||Date,at=+new F(2027,0,1)+(${t})*1000;window.Date=class extends F{constructor(...a){a.length?super(...a):super(at)}static now(){return at}};return true})()`);const f=(await cd(p)).frames;return until(p,s=>s.live&&s.frames>f+2,6000)};
/* px(x,y): the picture's colour there, in the scene's units (phone: its zoom on a phone), a mean of 3 x 3. */
const lookAt=(p,phone,q,fit=1)=>ev(p,`(()=>{const s=paCountdown.state(),W=s.w,H=s.h,near=W<600,f=near?${phone}:[1,500,300],k=Math.max(Math.min(W/1000,H/600),near?0:Math.min(H/600,W/${fit}))*f[0],X=W/2-f[1]*k,Y=H/2-f[2]*k,g=document.querySelector('${NIGHT}').getContext('2d'),
 px=(x,y)=>{const d=g.getImageData(Math.round((x*k+X)*s.D)-1,Math.round((y*k+Y)*s.D)-1,3,3).data,o=[0,0,0];for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)o[j]+=d[i+j]/9;return o.map(Math.round)},sum=c=>c[0]+c[1]+c[2],red=c=>c[0]>c[2]*1.5&&c[0]>40;return (${q})})()`);
/* Scene 2: the picture itself, and what of it moves. Pixels are read from
   the canvas and placed in the scene's own units (engine.js, view()). */
async function countdownCap(){
 const prof=SP+"/chrome-prof-cd-cap";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
   await p.emulate(phone?{width:w,height:h,dpr:2,mobile:true}:{width:w,height:h,dpr:1,mobile:false});
   await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");await fake(p,"2026-12-31T23:59:33");await reopen(p);
   const grab=n=>ev(p,`(()=>{const c=document.querySelector('${NIGHT}');window.__g${n}={w:c.width,h:c.height,t:paCountdown.state().t,d:c.getContext('2d').getImageData(0,0,c.width,c.height).data};return __g${n}.t})()`);
   const s=await holdAt(p,-16.2);
   check(`${w}px countdown: at 23:59:43.8 the cap is on screen`,s.live&&s.shown==="Graduation"&&s.t===-16.2,s);
   await holdAt(p,-16.34);const t1=await grab(1);await holdAt(p,-16.16);const t2=await grab(2);await ev(p,`(window.Date=__D,true)`);
   const q=await ev(p,`(()=>{const s=paCountdown.state(),W=s.w,H=s.h,near=W<600,f=near?[1.45,505,330]:[1,500,300],k=Math.max(Math.min(W/1000,H/600),near?0:H/600)*f[0],X=W/2-f[1]*k,Y=H/2-f[2]*k,A=__g1.d,Z=__g2.d,o={tassel:0,rest:0,lit:0,at:[]};
    for(let y=0;y<__g1.h;y++)for(let x=0;x<__g1.w;x++){const i=(y*__g1.w+x)*4,u=(x/s.D-X)/k,v=(y/s.D-Y)/k;if(u<240||u>880||v<180||v>600)continue;
     const cord=(u>485&&u<700&&v>250&&v<316)||(u>640&&v>290),d=Math.abs(A[i]-Z[i])+Math.abs(A[i+1]-Z[i+1])+Math.abs(A[i+2]-Z[i+2]);
     if(!cord&&A[i]+A[i+1]+A[i+2]>200)o.lit++;if(d>12){if(cord)o.tassel++;else{o.rest++;if(o.at.length<5)o.at.push([u|0,v|0,d])}}}
    window.__g1=window.__g2=null;return o})()`);
   check(`${w}px countdown: from one moment to the next the tassel has moved and the rest of the cap has not`,q.tassel>300&&q.rest===0&&q.lit>500&&t2-t1<0.8,{...q,t1,t2});
   await p.key("Escape");await wait(200);
  }
  const errs=await ev(p,`window.__errs||[]`);check("countdown, the cap: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the cap, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* The music. Every AudioContext the page makes and every start of the
   recording are noted; while it plays, where the recording is against the
   countdown's clock is read every 50 ms (the file begins 20.5 s before
   midnight). */
const EAR=`(()=>{const A=window.AudioContext;window.__ac=[];window.__notes=[];window.__peak=0;window.__worst=0;window.__reads=0;window.__most=0;let on=null;const all=new Set(),gone=n=>all.delete(n);window.__playing=()=>all.size;
 window.AudioContext=class extends A{constructor(...a){super(...a);__ac.push(this)}};
 const c0=AudioNode.prototype.connect;AudioNode.prototype.connect=function(to,...a){if(to===this.context.destination&&this.context instanceof A&&!this.__an){const n=this.__an=this.context.createAnalyser();c0.call(this,n);window.__an=n}return c0.call(this,to,...a)};
 const B=AudioBufferSourceNode.prototype,s0=B.start,e0=B.stop;B.start=function(w,pos){const t=paCountdown.state().t;on={n:this,ac:this.context,cur:this.context.currentTime,pos};__notes.push({t,pos});all.add(this);this.addEventListener('ended',()=>gone(this));window.__most=Math.max(__most,all.size);return s0.call(this,w,pos)};B.stop=function(){gone(this);if(on&&on.n===this)on=null;return e0.apply(this,arguments)};
 setInterval(()=>{if(on&&on.ac.state==='running'&&!document.hidden){const t=paCountdown.state().t;if(t!==null&&on.ac.currentTime>on.cur+.1){const d=on.ac.currentTime-on.cur+on.pos-(t+20.5);__reads++;if(Math.abs(d)>Math.abs(__worst))__worst=d}}
  if(!window.__an)return;const d=new Float32Array(__an.fftSize);__an.getFloatTimeDomainData(d);for(const v of d)__peak=Math.max(__peak,Math.abs(v))},50);return true})()`;
const ears=p=>ev(p,`({ac:__ac.map(a=>a.state),notes:__notes.length,most:__most,peak:__peak,worst:__worst,reads:__reads,first:__notes[0]||null})`);
/* Started where the clock was, and never far from it since. */
const inTime=e=>!!e.first&&Math.abs(e.first.pos-e.first.t-20.5)<0.05&&e.reads>5&&Math.abs(e.worst)<0.05;
const jsCal=p=>ev(p,`document.querySelector(${JSON.stringify(CAL)}).click(),true`);
/* A tap that means nothing: on the title. */
const tapTitle=async p=>{const m=await midOf(p,'#canvas .mhead h1');await p.click(m.x,m.y);await wait(400)};
async function countdownMusic(){
 const prof=SP+"/chrome-prof-cd-mu";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");let s,e,q;
  await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");
  /* From the star, on an ordinary day. */
  await fresh(p);await fake(p,"2027-03-05T12:00:00");await ev(p,EAR);await reopen(p);await tapTitle(p);
  check("countdown music: on any other day taps make no AudioContext",(await ears(p)).ac.length===0,await ears(p));
  await goMonth(p,"2027-01",300);await tapStar(p);await untilT(p,1.6);e=await ears(p);const mid=e;
  check("countdown music: a tap on the star starts the recording once, from its beginning, within 50 ms of the clock past midnight",e.ac.length===1&&e.ac[0]==="running"&&e.notes===1&&e.first.t>=-20.5&&e.first.t<-20&&e.peak>0.01&&e.reads>100&&inTime(e),e);
  console.log("countdown music, from the star: started at",e.first.t.toFixed(2),"s, furthest from the clock",Math.round(e.worst*1000),"ms; peak",e.peak.toFixed(2));
  /* Its last chord, on midnight, rings out for some 6 s: still the one start; the pictures go on. */
  await untilT(p,5);e=await ears(p);check("countdown music: 5 s after midnight still the one start, within 50 ms of the clock",e.notes===1&&inTime(e)&&e.reads>mid.reads+30,{e,mid});
  console.log("countdown music, 5 s after midnight: furthest from the clock",Math.round(e.worst*1000),"ms");
  s=await untilT(p,7.5);await ev(p,"(window.__peak=0,true)");await wait(1000);e=await ears(p);check("countdown music: after its ending it is quiet and does not start again; 2027 stays",e.notes===1&&e.peak<0.001&&s.live&&s.shown==="2027",{e,s});
  await p.key("Escape");await goMonth(p,"2027-01",300);await ev(p,"(window.__ac=[],window.__notes=[],true)");await tapStar(p);await untilT(p,-18);
  await p.key("Escape");const st0=await ev(p,`__ac[0].state`);await wait(300);const n1=(await ears(p)).notes;await wait(600);e=await ears(p);
  check("countdown music: Escape silences it at once, and the context is closed",st0!=="running"&&e.ac[0]==="closed"&&e.notes===n1,{st0,e});
  /* ?fx=countdown with nothing allowed: silent, the pictures play. */
  await p.goto(`${B}/?fx=countdown`);await ev(p,EAR);await setup(p);await jsCal(p);s=await untilT(p,-19);e=await ears(p);
  check("countdown music: ?fx=countdown with no tap: silent, the pictures play",s.live&&s.frames>3&&!e.ac.length&&!e.notes,{s,e});
  await p.key("Escape");
  /* Tonight: before noon nothing, from noon the first tap allows it. */
  await fresh(p);await fake(p,"2026-12-31T11:00:00");await ev(p,EAR);await reopen(p);await tapTitle(p);const am=await ears(p);
  await fake(p,"2026-12-31T12:30:00");await wait(1300);await tapTitle(p);e=await ears(p);await tapTitle(p);const e2=await ears(p);
  check("countdown music: Dec 31: before noon a tap makes nothing; from noon the first tap makes one context, suspended",!am.ac.length&&e.ac.length===1&&e.ac[0]==="suspended"&&e2.ac.length===1&&e2.ac[0]==="suspended"&&!e2.notes,{am,e,e2});
  /* Joining halfway. */
  await fake(p,"2026-12-31T23:59:50");s=await until(p,s=>s.live,6000);const joined=s.t;await untilT(p,-2.5);e=await ears(p);
  check("countdown music: joined halfway the recording starts from that moment, once, within 50 ms",joined>-10.2&&joined<-6.5&&e.ac[0]==="running"&&e.notes===1&&e.first.t>=joined-0.05&&e.first.t<joined+1.5&&inTime(e),{joined,e});
  /* Hidden, then back. */
  await ev(p,`Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));true`);await wait(150);const h1=await ears(p);await wait(1300);const h2=await ears(p);
  await ev(p,`delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));true`);await wait(700);e=await ears(p);
  check("countdown music: a hidden page makes no sound; back, it goes on",h1.ac[0]==="suspended"&&h2.ac[0]==="suspended"&&h1.notes===h2.notes&&e.ac[0]==="running"&&e.notes>h2.notes,{h1,h2,e});
  await click(p,OTHERS[0][1]);await wait(150);e=await ears(p);await wait(1500);const e3=await ears(p);
  check("countdown music: leaving Calendar silences it",e.ac[0]!=="running"&&e3.notes===e.notes,{e,e3});
  /* A star replay that evening keeps the context for midnight; after midnight it is closed. */
  await fake(p,"2026-12-31T20:00:00");await click(p,CAL);await goMonth(p,"2027-01",300);await tapStar(p);await untilT(p,-19);const r1=await ears(p);await p.key("Escape");await wait(300);const r2=await ears(p);
  await fake(p,"2027-01-01T00:00:20");await wait(1500);const r3=await ears(p);
  check("countdown music: a replay that evening plays it and keeps the one context, suspended; after midnight it is closed",r1.ac.at(-1)==="running"&&r2.ac.length===r1.ac.length&&r2.ac.at(-1)==="suspended"&&r3.ac.length===r1.ac.length&&r3.ac.every(x=>x==="closed"),{r1,r2,r3});
  /* No tap at all. */
  await fresh(p);await fake(p,"2026-12-31T23:59:46");await ev(p,EAR);await jsCal(p);s=await untilT(p,0.4);e=await ears(p);
  check("countdown music: tonight without any tap nothing sounds and the pictures play",s.live&&s.shown==="2027"&&!e.ac.length&&!e.notes,{s,e});
  await p.key("Escape");
  const errs=await ev(p,`window.__errs||[]`);check("countdown music: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the music, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* cap.js or sound.js gone, or the music throwing: everything else plays. */
/* Scene 3, its clock held still at a moment: the curtains, her, the screen.
   Pixels are read in the scene's own units (engine.js, view()). */
async function countdownStage(){
 const prof=SP+"/chrome-prof-cd-st";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  const hold=t=>holdAt(p,t),look=q=>lookAt(p,"[1.3,500,322]",q);
  /* On the drawing's line, a third, half and two thirds along: the darkest within a few units. */
  const LINE=`[.33,.5,.66].map(t=>{const x=444+t*262,y=322-128*Math.pow(t,1.75)-9*Math.sin(t*8.2)*(1-t)-4*t;let m=999;for(let e=-3;e<=3;e+=.5)m=Math.min(m,sum(px(x,y+e)));return m})`;
  for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
   await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:w,height:h,dpr:1,mobile:false});
   await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");await fake(p,"2026-12-31T23:59:33");await reopen(p);await until(p,s=>s.made===6,8000);
   await hold(drawn("Interviews",.85));const shut=await look(`({left:px(405,420),right:px(595,420)})`);   // the curtains have just begun to part
   let s=await hold(drawn("Interviews",1.2));await p.shot(`${SHOTS}/countdown-stage-open-${w}.png`);
   const a=await look(`({left:px(405,420),right:px(595,420),far:px(660,420),her:px(371,415),by:[px(345,415),px(400,415)],screen:px(575,166)})`);
   check(`${w}px countdown: 23:59:47.4: the curtains are open (velvet before, the stage now)`,s.shown==="Interviews"&&[shut.left,shut.right].every(c=>c[0]>c[2])&&[a.left,a.right,a.far].every(c=>c[2]>c[0]),{s,shut,a});
   check(`${w}px countdown: 23:59:47.4: she is on stage, dark against it; the screen still dark`,a.by.every(c=>c[2]>a.her[2]+15)&&a.screen.reduce((x,y)=>x+y)<200,a);
   s=await hold(drawn("Interviews",2.85));await p.shot(`${SHOTS}/countdown-stage-lit-${w}.png`);
   const c=await look(`({paper:[px(575,166),px(470,200),px(700,166)].map(sum),line:${LINE}})`);
   check(`${w}px countdown: 23:59:50.6: the screen behind her is lit, the line drawn across it`,s.shown==="Interviews"&&c.paper.every(v=>v>620)&&c.line.every(v=>v<520),c);
   await ev(p,`(window.Date=__D,true)`);await p.key("Escape");await wait(200);
  }
  const errs=await ev(p,`window.__errs||[]`);check("countdown, the stage: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the stage, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* Scene 4, its clock held still: the sun across the window, the calendar on the laptop, and how scene 3 gives way to it. */
async function countdownDesk(){
 const prof=SP+"/chrome-prof-cd-dk";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  const hold=t=>holdAt(p,t),STAGE="[1.3,500,322]",DESK="[1.3,500,300]";
  for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
   await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:w,height:h,dpr:1,mobile:false});
   await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");await fake(p,"2026-12-31T23:59:33");await reopen(p);await until(p,s=>s.made===6,8000);
   /* The stage as it ends, then under the desk's first moments: the lit paper (right of the bars) and the middle, where closed velvet would be. */
   const give=`({paper:sum(px(712,260)),mid:[px(405,420),px(595,420)]})`,red=c=>c[0]>c[2]*1.5&&c[0]>60;
   await hold(AT.Building-.02);const end=await lookAt(p,STAGE,give),f=[];for(const t of [.03,.06,.1].map(x=>AT.Building+x)){const s=await hold(t);f.push({t,shown:s.shown,...await lookAt(p,STAGE,give)})}
   check(`${w}px countdown: as the desk begins, the stage fades with its curtains open and its screen lit, never closed again`,end.paper>550&&f[0].paper>end.paper*0.6&&f.every((x,i)=>x.shown==="Building"&&!x.mid.some(red)&&x.paper<(i?f[i-1].paper:end.paper)),{end,f});
   /* The sun where the drawing puts it: 243 of 1000 across, then 757. */
   const suns=`({l:sum(px(243,192)),r:sum(px(757,192))})`;
   let s=await hold(drawn("Building",.95));await p.shot(`${SHOTS}/countdown-desk-early-${w}.png`);const am=await lookAt(p,DESK,suns);
   check(`${w}px countdown: 23:59:51.9: the sun is on the left of the window`,s.shown==="Building"&&am.l>690&&am.r<am.l-60,am);
   s=await hold(drawn("Building",1.95));const pm=await lookAt(p,DESK,suns);
   check(`${w}px countdown: 23:59:53.8: the sun is on the right`,s.shown==="Building"&&pm.r>690&&pm.l<pm.r-60,pm);
   await ev(p,`(()=>{const C=CanvasRenderingContext2D.prototype,f=C.fillText;window.__said=[];C.fillText=function(s,x,y){if(this.canvas.isConnected)__said.push([String(s),x,y,this.font]);return f.apply(this,arguments)};return true})()`);
   s=await hold(-4.5);await p.shot(`${SHOTS}/countdown-desk-555-${w}.png`);
   /* The star on the 25th: the sixth column, the fourth row. */
   const c=await lookAt(p,DESK,`({paper:sum(px(330,160)),star:px(598.3,334),name:__said.filter(x=>x[0]==="A&Y Agent").at(-1),month:__said.some(x=>x[0]==="December 2026"),old:__said.some(x=>/January/.test(x[0]))})`);
   check(`${w}px countdown: 23:59:55.5: the laptop shows A&Y Agent, large, over December 2026, the star on the 25th`,s.shown==="Building"&&!!c.name&&/52px/.test(c.name[3])&&c.month&&!c.old&&c.paper>690&&c.star[0]>170&&c.star[0]-c.star[2]>80,c);
   await ev(p,`(window.Date=__D,true)`);await p.key("Escape");await wait(200);
  }
  const errs=await ev(p,`window.__errs||[]`);check("countdown, the desk: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the desk, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* Scene 5 and midnight, the clock held still, at three sizes: the five
   friends and their hands, the road, 2027 over the bridge. */
async function countdownNorth(){
 const prof=SP+"/chrome-prof-cd-no";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  const hold=t=>holdAt(p,t),NORTH="[1,500,330]",YEAR="[1.02,500,300]";
  /* Each friend's hand, then each face, where the drawing puts them: north.js, WHO; its group is drawn in to fit the window. */
  const src=readFileSync(new URL("../../holiday/countdown-2027/north.js",import.meta.url),"utf8");
  const WHO=[...src.matchAll(/^ \{x:(\d+),.*?y:(\d+),wave:(-?1),ph:([\d.]+),s:([\d.]+),.*$/gm)].map(m=>({x:+m[1],y:+m[2],k:+m[3],s:+m[5],lady:/lady:1/.test(m[0]),pack:/pack:1/.test(m[0])}));
  const PALMS=JSON.parse((src.match(/const PALMS=(\[\[.*?\]\])/)||[])[1].replace(/([[,-])\./g,"$10."));
  check("countdown: the drawing has five friends and eight palms",WHO.length===5&&PALMS.length===8,{WHO,PALMS});
  /* The shoulder's own round lies under the body, unseen: its joint, and the sleeve above and beside it, are what shows. */
  /* In the friend's own units: the wrist, and the shoulder the arm grows out of. */
  const on=(w,[x,y])=>[w.x+x*w.s,w.y+y*w.s],HANDS=WHO.map(w=>[...on(w,[w.k*(w.lady?90:86),w.lady?36:30]),w.s]),SHO=WHO.map(w=>[...on(w,[w.k*(w.pack?w.lady?88:91:w.lady?78:86),w.lady?127:126]),w.s]),FACES=WHO.map(w=>[w.x,w.y,w.s]);
  const spots=`(()=>{const f=Math.min(1,W/k/1100),at=([x,y])=>[500+(x-500)*f,640+(y-640)*f],box=([x,y,z],l,t,r,b)=>{const[a,c]=at([x-l*z,y-t*z]),[d,e]=at([x+r*z,y+b*z]),i=[a*k+X,c*k+Y,d*k+X,e*k+Y];return i};return {hands:${JSON.stringify(HANDS)}.map(h=>box(h,42,80,42,10)),shoulders:${JSON.stringify(SHO)}.map(h=>box(h,23,23,23,0)),faces:${JSON.stringify(FACES)}.map(h=>box(h,24,28,24,34)),crowns:${JSON.stringify(PALMS)}.map(([x,y,h,z])=>[(500+(x-500)*f+(x<500?-22:22)*z)*k+X,(y-h*(.8+.2*f))*k+Y]),W,H,D:s.D}})()`;
  const keep=n=>ev(p,`(()=>{const c=document.querySelector('${NIGHT}');(window.__n=window.__n||{})[${n}]=c.getContext('2d').getImageData(0,0,c.width,c.height);return true})()`);
  /* How much of each box differs, clearly, between two kept frames. */
  const moved=(a,z,boxes,D)=>ev(p,`(()=>{const A=__n[${a}],Z=__n[${z}];return ${JSON.stringify(boxes)}.map(b=>{let n=0,all=0;const y1=b[3];for(let y=Math.max(0,Math.ceil(b[1]*${D}));y<y1*${D}&&y<A.height;y++)for(let x=Math.max(0,Math.ceil(b[0]*${D}));x<b[2]*${D}&&x<A.width;x++){const i=(y*A.width+x)*4;all++;if(Math.abs(A.data[i]-Z.data[i])+Math.abs(A.data[i+1]-Z.data[i+1])+Math.abs(A.data[i+2]-Z.data[i+2])>100)n++}return all?n/all:0})})()`);
  for(const [name,w,h,phone] of [["1440px",1440,900,false],["390px",390,844,true],["690x610",690,900,false]]){
   const size=(x,y)=>p.emulate(phone?{width:x,height:y,dpr:3,mobile:true}:{width:x,height:y,dpr:1,mobile:false});
   await size(w,h);await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");
   /* The calendar's own area at exactly that size, whatever the page around it does. */
   if(name==="690x610")await ev(p,`(()=>{const e=document.createElement('style');e.textContent='#canvas{flex:none!important;box-sizing:border-box!important;width:690px!important;height:610px!important;min-height:0!important;max-height:none!important}';document.head.append(e);return true})()`);
   await fake(p,"2026-12-31T23:59:33");await reopen(p);await until(p,s=>s.made===6,9000);
   let s=await hold(-4.5);if(name==="690x610"){check("690x610 countdown: the calendar is 690 by 610",s.w===690&&Math.abs(s.h-610)<1,{w:s.w,h:s.h});await p.shot(`${SHOTS}/countdown-desk-555-${name}.png`)}
   /* Each row of palms is drawn on a canvas of its own, as large as the picture: a leaf cut off would touch its edge. */
   await ev(p,`(()=>{const C=CanvasRenderingContext2D.prototype,f=C.drawImage;window.__rows=new Set();C.drawImage=function(e){if(this.canvas.isConnected&&e.tagName==='CANVAS'&&/north\\.js/.test(new Error().stack.split('\\n')[2]||''))__rows.add(e);return f.apply(this,arguments)};return true})()`);
   s=await hold(-3);await p.shot(`${SHOTS}/countdown-north-570-${name}.png`);await keep(1);
   const g=await lookAt(p,NORTH,spots);
   const rows=await ev(p,`[...__rows].map(c=>{const g=c.getContext('2d'),n=(x,y,w,h)=>{const d=g.getImageData(x,y,w,h).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>8)n++;return n};return {w:c.width,h:c.height,left:n(0,0,1,c.height),right:n(c.width-1,0,1,c.height),top:n(0,0,c.width,1),all:n(0,0,c.width,c.height)}})`);
   check(`${name} countdown: 23:59:57: every palm crown is whole inside the picture, no leaf touching its edge`,rows.length===2&&rows.every(x=>x.all>500&&!x.left&&!x.right&&!x.top)&&g.crowns.length===8&&g.crowns.every(([x,y])=>x>0&&x<g.W&&y>0&&y<g.H),{rows,c:g.crowns});
   check(`${name} countdown: 23:59:57: all five friends' faces, hands and shoulders are inside the picture`,s.shown==="North"&&[...g.hands,...g.shoulders,...g.faces].every(b=>b[0]>=0&&b[1]>=0&&b[2]<=g.W&&b[3]<=g.H),g);
   /* Two frames 0.2 s apart, at a moment when no hand is at the turn of its swing. */
   await hold(drawn("North",.936));await keep(4);await hold(drawn("North",.936)+.2);await keep(2);const wave=await moved(4,2,g.hands,g.D);
   check(`${name} countdown: 23:59:56.9: every hand has moved 0.2 s later`,wave.length===5&&wave.every(v=>v>0.04),wave);
   await ev(p,`(()=>{const C=CanvasRenderingContext2D.prototype,f=C.fillText;window.__said=[];C.fillText=function(s,x,y){if(this.canvas.isConnected)__said.push([String(s),x,y,this.font]);return f.apply(this,arguments)};return true})()`);
   s=await hold(-1);await p.shot(`${SHOTS}/countdown-north-590-${name}.png`);await keep(3);
   const gone=await moved(1,3,g.faces,g.D),sign=await ev(p,`__said.some(x=>x[0]==="1"&&/62px/.test(x[3])&&x[1]===0)`);
   check(`${name} countdown: 23:59:59: the road and the sign for the 1, where the friends stood`,s.shown==="North"&&sign&&gone.every(v=>v>0.5),{gone,sign});
   /* Midnight itself, and 3 s on. */
   const a=await hold(-0.01),z=await hold(0);await hold(3);await wait(700);s=await hold(3);await p.shot(`${SHOTS}/countdown-2027-3s-${name}.png`);
   /* year.js: the towers stand at 180 to 205 and 696 to 713 across, 243 to 528 and 400 to 507 down; 2027 within 330 to 790, 120 to 295. */
   const y=await lookAt(p,YEAR,`({near:[px(200,440),px(203,330)],far:[px(711,470),px(709,440)],in:[[180,236],[205,528],[696,394],[713,507],[330,120],[790,295]].every(([x,v])=>x*k+X>=0&&x*k+X<=W&&v*k+Y>=0&&v*k+Y<=H),gold:(()=>{let n=0;for(let x=345;x<780;x+=4)for(let v=150;v<290;v+=6){const c=px(x,v);if(c[0]>190&&c[1]>130&&c[0]>c[2])n++}return n})()})`,900);
   check(`${name} countdown: 2027 and the bridge from exactly midnight, both towers and the year whole`,a.shown==="North"&&z.shown==="2027"&&y.in&&y.gold>150&&y.near.every(c=>c[0]>90&&c[0]>c[2]+30)&&y.far.every(c=>c[0]>90&&c[0]>c[2]+12),{a:a.shown,z:z.shown,y});
   await ev(p,`(window.__n=null,window.Date=__D,true)`);await p.key("Escape");await wait(200);
  }
  const errs=await ev(p,`window.__errs||[]`);check("countdown, the road north: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the road north, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

async function countdownBroken(){
 const prof=SP+"/chrome-prof-cd-br";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  const bent=(from,to)=>`(()=>{const P=HTMLScriptElement.prototype,d=Object.getOwnPropertyDescriptor(P,'src');Object.defineProperty(P,'src',{configurable:true,get:d.get,set(v){v=String(v);d.set.call(this,v.includes(${JSON.stringify(from)})?${JSON.stringify(to)}:v)}});const f=window.fetch;window.fetch=(u,...a)=>f(String(u).includes(${JSON.stringify(from)})?${JSON.stringify(to)}:u,...a);return true})()`;
  const all='["Home","Graduation","Interviews","Building","North","2027"]',js=x=>"data:text/javascript,"+encodeURIComponent(x);
  for(const [name,from,to,want,sound] of [
   ["cap.js does not load: the others, then 2027, with the music","/cap.js","/holiday/countdown-2027/none.js",'["Home","Interviews","Building","North","2027"]',true],
   ["stage.js does not load: the others, then 2027, with the music","/stage.js","/holiday/countdown-2027/none.js",'["Home","Graduation","Building","North","2027"]',true],
   ["desk.js does not load: the others, then 2027, with the music","/desk.js","/holiday/countdown-2027/none.js",'["Home","Graduation","Interviews","North","2027"]',true],
   ["sound.js does not load: every picture plays, silent","/sound.js","/holiday/countdown-2027/none.js",all,false],
   ["north.js does not load: the others, then 2027, with the music","/north.js","/holiday/countdown-2027/none.js",'["Home","Graduation","Interviews","Building","2027"]',true],
   ["jazz-20.mp3 does not load: every picture plays, silent","/jazz-20.mp3","/holiday/countdown-2027/none.mp3",all,false],
   ["jazz-20.mp3 is not a recording: every picture plays, silent","/jazz-20.mp3","/holiday/countdown-2027/home.js",all,false],
   ["the music fails as it starts: every picture plays, silent","/sound.js",js("window.paCountdownSound=()=>{throw new Error('test')}"),all,false],
   ["the music fails while it plays: every picture plays, silent","/sound.js",js("window.paCountdownSound=()=>({at(){throw new Error('test')},stop(){throw new Error('test')}})"),all,false]]){
   await fresh(p);await click(p,CAL);await wait(200);await view(p,"month");await fake(p,"2027-03-05T12:00:00");await reopen(p);await ev(p,EAR);await ev(p,bent(from,to));
   await goMonth(p,"2027-01",300);await sample(p);await tapStar(p);await untilT(p,0.5);await p.key("Escape");await wait(300);
   const r=runsOf(await samples(p)),e=await ears(p),s=await cd(p),errs=await ev(p,`window.__errs||[]`);
   check("countdown: "+name,JSON.stringify(r.map(x=>x.s))===want&&r.at(-1).at>=0&&r.at(-1).at<0.2&&(e.notes>0)===sound&&!s.dom&&!s.held&&e.ac[0]==="closed"&&!errs.filter(x=>!(to.endsWith("home.js")&&/decode audio/i.test(x))).length,{errs,r,e,s});   // the browser itself logs a recording it cannot decode
  }
 }catch(e){bad++;console.log("FAIL","countdown, broken files, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* The way out: the End button by keyboard, with the music, where it stands
   on every screen and when the screen is turned. */
async function countdownEnd(){
 const prof=SP+"/chrome-prof-cd-en";rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET});
 try{
  const p=await b.page("about:blank");let s;await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");
  const begin=async(at)=>{await p.goto(B+"/");await wait(700);await setup(p);await fake(p,"2026-12-31T23:30:00");await ev(p,EAR);await jsCal(p);await wait(1200);
   await p.key("Shift");await wait(300);   // a key, no tap: it allows the sound and leaves the focus alone
   await fake(p,at);return until(p,s=>s.live&&s.frames>3,9000)};
  const gone=async()=>{const q=await cd(p),e=await ears(p);return {ok:q.dom===0&&!q.busy&&!q.held&&q.made===0&&await noEnd(p)&&e.ac.every(x=>x!=="running"),q,e}};
  /* The calendar after it: the arrow turns the month, a day opens. */
  const usual=async()=>{const m0=await shownMk(p);await click(p,'[data-nav="1"]');await wait(300);const m1=await shownMk(p);await click(p,'#canvas .day:not(.out)[data-day$="-15"]');await wait(300);return m1>m0&&/15$/.test(await dayHead(p))&&await ev(p,`!!document.querySelector('#canvas .mhead h1')`)};
  for(const [when,at,t] of [["before midnight","2026-12-31T23:59:50",-8],["after midnight","2026-12-31T23:59:56",2]])for(const way of ["Tab then Enter","Escape"]){
   await begin(at);s=await untilT(p,t);await wait(700);const e0=await ears(p),was=await dayHead(p);let on=true;
   if(way==="Escape")await p.key("Escape");else{await p.key("Tab");if(t>0){on=await ev(p,`document.activeElement.matches('${RE}')`);await p.key("Tab")}on=on&&await ev(p,`document.activeElement.matches('${END}')`);await p.key("Enter",{text:"\r"})}
   await wait(200);const g=await gone(),n=(await ears(p)).notes;await wait(700);
   check(`countdown: ${way} ${when}: the picture, the button and the music are gone, no day opened`,s.live&&e0.ac.includes("running")&&e0.notes===1&&on&&g.ok&&(await ears(p)).notes===n&&await dayHead(p)===was,{s,e0,on,g});
   check(`countdown: ${way} ${when}: the calendar works as usual`,await usual());
  }
  /* How far Tab has to go when something in the app was tapped or focused before. */
  await begin("2026-12-31T23:59:50");await untilT(p,-9);{const m=await midOf(p,"#canvas");await p.click(m.x,m.y);let n=0,hit=false;while(n<60&&!hit){await p.key("Tab");n++;hit=await ev(p,`document.activeElement.matches('${END}')`)}console.log("countdown: Tab presses to reach End after a tap on the picture:",hit?n:"more than "+n)}await p.key("Escape");
  /* Its place: in the picture's top right, over nothing else, never on the number, the screen turned or not. */
  await ev(p,"true");
  /* Both buttons from midnight on, and the year: year.js, 330 to 790 across, 120 to 295 down. */
  const pair=()=>lookAt(p,"[1.02,500,300]",`(()=>{const c=document.querySelector('${NIGHT}').getBoundingClientRect(),R=q=>{const e=document.querySelector(q),r=e.getBoundingClientRect();return {l:r.left-c.left,t:r.top-c.top,r:r.right-c.left,b:r.bottom-c.top,on:getComputedStyle(e).visibility==='visible',hit:document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)===e}},y={l:330*k+X,t:120*k+Y,r:790*k+X,b:295*k+Y},e=R('${END}'),m=R('${RE}'),n=window.__num,off=(a,b)=>a.r<=b.l||a.l>=b.r||a.b<=b.t||a.t>=b.b,ins=a=>a.l>=0&&a.t>=0&&a.r<=c.width&&a.b<=c.height;return {e,m,y,n,both:e.on&&m.on&&e.hit&&m.hit,apart:off(e,m),year:off(e,y)&&off(m,y),num:!!n&&off(e,n)&&off(m,n),inside:ins(e)&&ins(m)}})()`,900);
  const place=()=>ev(p,`(()=>{const e=document.querySelector('${END}'),c=document.querySelector('${NIGHT}');if(!e||!c)return null;const R=x=>{const r=x.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom}},b=R(e),n=R(c),top=document.elementFromPoint((b.l+b.r)/2,(b.t+b.b)/2)===e,num=window.__num,o=num&&{l:n.l+num.l,t:n.t+num.t,r:n.l+num.r,b:n.t+num.b};return {b,n,o,top,op:+getComputedStyle(e).opacity,tag:e.tagName,text:e.textContent,inside:b.l>=n.l&&b.t>=n.t&&b.r<=n.r&&b.b<=n.b,right:n.r-b.r<20&&b.t-n.t<20,clear:!o||o.r<=b.l||o.l>=b.r||o.b<=b.t||o.t>=b.b}})()`);
  for(const [name,w,h,dpr,mobile] of [["window",1440,900,1,false],["narrow window",690,760,1,false],["iPad",1024,1366,2,true],["iPhone",390,844,2,true]]){
   const size=(x,y)=>p.emulate({width:x,height:y,dpr,mobile});
   await size(w,h);await begin("2026-12-31T23:59:37");
   await ev(p,`(()=>{const C=CanvasRenderingContext2D.prototype,f=C.fillText;C.fillText=function(s,x,y){if(this.canvas.isConnected&&/^\\d+$/.test(s)&&+s<=20&&this.textAlign==='center'&&x<=71){const m=this.measureText(s),q={l:x-m.actualBoundingBoxLeft,r:x+m.actualBoundingBoxRight,t:y-m.actualBoundingBoxAscent,b:y+m.actualBoundingBoxDescent};window.__num=q}return f.apply(this,arguments)};return true})()`);
   await untilT(p,-19);const a=await place();await size(h,w);await wait(900);const t=await place();await size(w,h);await wait(900);const z=await place();
   const fine=x=>!!x&&x.inside&&x.right&&x.top&&x.clear&&!!x.o;
   check(`${name} countdown: End, a quiet button at the top right, inside the picture and clear of the number, the screen turned and turned back`,[a,t,z].every(fine)&&a.tag==="BUTTON"&&a.text==="End"&&a.op<0.7,{a,t,z});
   await fake(p,"2026-12-31T23:59:59");await untilT(p,1);await wait(700);const two=await pair();await size(h,w);await wait(900);const y=await place(),two2=await pair();
   check(`${name} countdown: from midnight on it is plain, and still inside the picture when turned`,!!y&&y.inside&&y.right&&y.top&&y.op===1,y);
   check(`${name} countdown: End and Replay beside each other, neither on the other, on 2027 or where the number was; both inside the picture, turned too`,two.both&&two.apart&&two.year&&two.num&&two.inside&&two2.both&&two2.apart&&two2.inside,{two,two2});
   await p.key("Escape");await wait(200);
  }
  const errs=await ev(p,`window.__errs||[]`);check("countdown, the way out: no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL","countdown, the way out, threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* Replay, pressed after the real midnight, and again: by mouse and by key
   with the sound allowed before it, by a finger with no tap before it. */
async function countdownReplay(way){
 const prof=SP+"/chrome-prof-cd-re-"+way;rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET}),phone=way==="finger",w=phone?390:1440,T="countdown, Replay by "+way+": ";
 try{
  const p=await b.page("about:blank");let s,e;await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  await p.emulate(phone?{width:390,height:844,dpr:3,mobile:true}:{width:1440,height:900,dpr:1,mobile:false});
  await fresh(p);await jsCal(p);await wait(300);await view(p,"month");await fresh(p);await fake(p,"2026-12-31T23:30:00");await ev(p,EAR);await jsCal(p);await wait(1300);
  if(!phone){await p.key("Shift");await wait(300)}
  await fake(p,"2026-12-31T23:59:35");
  const seen=()=>ev(p,`(()=>{const e=document.querySelector('${RE}');if(!e)return null;const r=e.getBoundingClientRect();return getComputedStyle(e).visibility==='visible'&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===e})()`);
  /* Every 100 ms: is the calendar covered, by a canvas as large as it is and painted all through? */
  const cover=()=>ev(p,`(()=>{window.__cv=[];clearInterval(window.__cvT);window.__p0=0;if(!window.__cl){window.__cl=1;addEventListener('click',e=>{if(!__p0&&e.target.matches&&e.target.matches('${RE}'))__p0=Date.now()},true)}
   window.__cvT=setInterval(()=>{const c=document.querySelector('${NIGHT}');if(!c){__cv.push('gone');return}const a=c.getBoundingClientRect(),z=document.querySelector('#canvas').getBoundingClientRect(),q=getComputedStyle(c),n=__cv.length,near=paCountdown.state().t;
    /* Painted all through: looked at in a tiny copy, never read from the picture itself (that would slow its drawing). Every time around the press, every half second after. */
    let solid=true;if(near===null||near<-18||near>0||n%5===0){const m=window.__tiny=window.__tiny||new OffscreenCanvas(3,1).getContext('2d',{willReadFrequently:true});m.clearRect(0,0,3,1);[[.1,.9],[.5,.5],[.9,.4]].forEach(([x,y],i)=>m.drawImage(c,c.width*x|0,c.height*y|0,1,1,i,0,1,1));const d=m.getImageData(0,0,3,1).data;solid=d[3]===255&&d[7]===255&&d[11]===255}
    __cv.push(q.visibility==='visible'&&q.opacity==='1'&&['left','top','width','height'].every(k=>Math.abs(a[k]-z[k])<1)&&solid?1:'bare')},100);return true})()`);
  const press=async()=>{if(way==="mouse")await p.clickOn(RE);else if(phone)await p.tapOn(RE);else{/* Replay stands before End: Tab the first time, Shift+Tab from End, where a replay leaves the focus. */await p.key("Tab",await ev(p,`document.activeElement.matches('${END}')`)?{mods:8}:{});await p.key("Enter",{text:"\r"})}};
  s=await untilT(p,-3);check(T+"hidden while it counts",await seen()===false,s);
  await untilT(p,0.3);check(T+"there from midnight on",await seen()===true);
  e=await ears(p);check(T+(phone?"no tap yet: silent":"the real one has its music, once, in time"),phone?!e.ac.length&&!e.notes:e.notes===1&&inTime(e),e);
  await untilT(p,3.5);
  for(const round of [1,2]){
   await cover();await sample(p);await ev(p,"(window.__notes=[],window.__worst=0,window.__reads=0,window.__most=0,true)");
   if(round===2&&way==="mouse")await ev(p,`(()=>{const e=document.querySelector('${RE}');e.click();e.click();return true})()`);else{await press();if(round===2&&phone)await p.tapOn(RE)}
   s=await until(p,s=>s.live&&s.t!==null&&s.t<-10,5000);const hid=await seen();
   if(round===1){await untilT(p,-15);await p.shot(`${SHOTS}/countdown-replay5s-${w}${way==="key"?"-key":""}.png`)}
   await untilT(p,1.5);e=await ears(p);
   const q=await ev(p,"(clearInterval(__cvT),{cv:__cv,p0:(__p0-new Date(2027,0,1))/1000})"),a=(await samples(p)).filter(x=>x.c>=q.p0&&x.t!==null&&!(x.t>0&&x.c<q.p0+5)),rn=runsOf(a),z=a.find(x=>x.shown==="2027"),from=a[0].c-a[0].t-20;
   check(`${T}round ${round}: from 20 again within 2 s, the same order, 2027 twenty seconds later; Replay hidden meanwhile`,from-q.p0<2&&a[0].t<-19.5&&JSON.stringify(rn.map(x=>x.s))===JSON.stringify(ALL)&&!!z&&z.t>=0&&z.t<0.2&&Math.abs(z.c-from-20)<0.2&&ALL.every((n,i)=>!i||rn[i].at>=AT[n]-0.001&&rn[i].at<AT[n]+0.2)&&hid===false,{wait:from-q.p0,rn,z,hid});
   check(`${T}round ${round}: the calendar never shows in between`,q.cv.length>60&&q.cv.every(x=>x===1),{n:q.cv.length,bad:q.cv.map((x,i)=>x===1?0:[i,x]).filter(Boolean).slice(0,8)});
   check(`${T}round ${round}: ${round===2&&way!=="key"?"two quick presses, one replay; ":""}the recording starts once, from its beginning, in time, never two at once`,e.notes===1&&e.first.t<-18.5&&inTime(e)&&e.reads>100&&e.most===1&&e.ac.filter(x=>x==="running").length===1,e);
   console.log(T+"round",round,"counting",(from-q.p0).toFixed(2),"s after the press; music from",e.first&&e.first.t.toFixed(2),"furthest",Math.round(e.worst*1000),"ms");
  }
  /* The way out of a replay, and the calendar after it. */
  await press();await until(p,s=>s.live&&s.t!==null&&s.t<-10,5000);await untilT(p,-17);const e1=await ears(p);
  if(way==="mouse")await p.clickOn(END);else if(phone)await p.tapOn(END);else await p.key("Escape");
  await wait(250);const c=await cd(p),e2=await ears(p);await wait(700);const e3=await ears(p);
  check(`${T}${way==="key"?"Escape":"End"} during a replay: the picture, both buttons and the music are gone, every context closed or suspended`,e1.ac.includes("running")&&c.dom===0&&!c.busy&&!c.held&&c.made===0&&await noEnd(p)&&e2.ac.every(x=>x!=="running")&&e3.ac.every(x=>x!=="running")&&e3.notes===e2.notes,{c,e1,e2,e3});
  const m0=await shownMk(p);await click(p,'[data-nav="1"]');await wait(300);const m1=await shownMk(p);await click(p,'#canvas .day:not(.out)[data-day$="-15"]');await wait(400);
  check(T+"the calendar works as usual after",m0==="2027-01"&&m1==="2027-02"&&/15$/.test(await dayHead(p)),{m0,m1,d:await dayHead(p)});
  if(way==="key"){
   await fresh(p);await fake(p,"2026-12-31T23:59:56");await jsCal(p);await untilT(p,1);await ev(p,`document.querySelector('${RE}').focus(),true`);
   await p.key("Enter",{text:"\r"});await p.key("Enter",{text:"\r"});await wait(2500);s=await cd(p);check(T+"two quick presses of Enter start one replay",s.live&&s.t<-15,{dom:s.dom,live:s.live,t:s.t});
   check(T+"a moment later the focus is on End",await ev(p,`document.activeElement.matches('${END}')`));await p.key("Escape");
  }
  const errs=await ev(p,`window.__errs||[]`);check(T+"no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL",T+"threw",String(e&&e.stack||e).slice(0,600))}
 finally{await b.close();rmSync(prof,{recursive:true,force:true})}
}

/* The progress bar: in a replay only. Dragged by mouse, and by a finger on the phone. */
async function countdownBar(w){
 const prof=SP+"/chrome-prof-cd-bar-"+w;rmSync(prof,{recursive:true,force:true});
 const b=await launch(prof,{size:"1440,900",extra:QUIET}),phone=w<600,T=w+"px countdown bar: ";let ws;
 try{
  const p=await b.page("about:blank");let s,e;await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(1500);
  await p.emulate(phone?{width:390,height:844,dpr:3,mobile:true}:{width:1440,height:900,dpr:1,mobile:false});
  /* A finger that moves: cdp.mjs has only a tap, so the touches go to the page's own socket. */
  const port=readFileSync(prof+"/DevToolsActivePort","utf8").split("\n")[0];ws=new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${p.targetId}`);await new Promise((ok,no)=>{ws.onopen=ok;ws.onerror=no});
  let id=0;const send=(method,params)=>new Promise(ok=>{const n=++id,f=m=>{if(JSON.parse(m.data).id===n){ws.removeEventListener("message",f);ok()}};ws.addEventListener("message",f);ws.send(JSON.stringify({id:n,method,params}))});
  const point=(kind,x,y)=>phone?send("Input.dispatchTouchEvent",{type:{down:"touchStart",move:"touchMove",up:"touchEnd"}[kind],touchPoints:kind==="up"?[]:[{x,y}]}):send("Input.dispatchMouseEvent",{type:{down:"mousePressed",move:"mouseMoved",up:"mouseReleased"}[kind],x,y,button:"left",buttons:kind==="up"?0:1,clickCount:1});
  const spot=t=>ev(p,`(()=>{const r=document.querySelector('${BAR}').getBoundingClientRect();return {x:r.left+8+(r.width-16)*(${t}+20)/27,y:r.top+r.height/2}})()`);
  const bar=()=>ev(p,`(()=>{const e=document.querySelector('${BAR}');if(!e)return null;const r=e.getBoundingClientRect(),c=document.querySelector('${NIGHT}').getBoundingClientRect(),off=q=>{const z=document.querySelector(q).getBoundingClientRect();return z.bottom<=r.top||z.top>=r.bottom};return {on:getComputedStyle(e).visibility==='visible',v:+e.value,t:paCountdown.state().t,inside:r.left>=c.left&&r.right<=c.right&&r.top>=c.top&&r.bottom<=c.bottom,clear:off('${END}')&&off('${RE}')}})()`);
  const jump=async t=>{const q=await spot(t);await point("down",q.x,q.y);await point("up",q.x,q.y)},reset=()=>ev(p,"(window.__notes=[],window.__worst=0,window.__reads=0,window.__most=0,true)"),near=e=>!!e.first&&Math.abs(e.first.pos-e.first.t-20.5)<0.1&&Math.abs(e.worst)<0.1;
  const day=()=>ev(p,`(document.querySelector('#agenda .sub')?.textContent||'')+'|'+!!document.querySelector('#agenda.up')`);
  /* From the star. */
  await fresh(p);await fake(p,"2027-03-05T12:00:00");await ev(p,EAR);await jsCal(p);await wait(300);await view(p,"month");await goMonth(p,"2027-01",300);const was=await day();
  await tapStar(p);await untilT(p,-18);await until(p,()=>true);let q=await bar();
  check(T+"there in a replay from the star, inside the picture, clear of the buttons, at the clock's moment",!!q&&q.on&&q.inside&&q.clear&&Math.abs(q.v-q.t)<0.2,q);
  /* Drag to the friends, and hold. */
  {const a=await spot((await cd(p)).t),z=await spot(-3);await point("down",a.x,a.y);for(let i=1;i<=10;i++){await point("move",a.x+(z.x-a.x)*i/10,a.y-i*4);await wait(30)}await wait(300);
   const h1=await cd(p),n1=await ev(p,"__playing()");await ev(p,"(window.__peak=0,true)");await p.shot(`${SHOTS}/countdown-bar-scene5-${w}.png`);await wait(900);const h2=await cd(p),n2=await ev(p,"__playing()"),quietly=(await ears(p)).peak;
   check(T+"dragged to scene 5 and held: the picture stays there, no music",h1.shown==="North"&&h2.shown==="North"&&Math.abs(h1.t+3)<0.15&&Math.abs(h2.t-h1.t)<0.03&&!n1&&!n2&&quietly<0.001,{h1,h2,n1,n2,quietly});
   await reset();const t0=h2.t;await point("up",z.x,a.y-40);await wait(900);s=await cd(p);e=await ears(p);
   check(T+"let go: the picture and the music go on from there, within 0.1 s of each other",s.t>t0+0.6&&s.t<t0+2&&e.notes===1&&e.first.t>=t0-0.01&&e.first.t<t0+0.1&&near(e),{t0,t:s.t,e});
   console.log(T+"let go at",t0.toFixed(2),"music from",e.first&&e.first.t.toFixed(2),"furthest",Math.round(e.worst*1000),"ms");}
  /* Click back to the stage, then on to 2027. */
  await reset();await jump(-12);await wait(500);const c1=await cd(p);await jump(2);await wait(500);const c2=await cd(p);e=await ears(p);
  check(T+"a click back to scene 3, then on to 2027: the right scene each time, never two recordings at once",c1.shown==="Interviews"&&c1.t>-12.1&&c1.t<-10.5&&c2.shown==="2027"&&c2.t>1.9&&c2.t<3.5&&e.notes===2&&e.most===1&&near(e),{c1,c2,e});
  /* The music over, then back. */
  await untilT(p,7.6);await ev(p,"(window.__peak=0,true)");await wait(400);const done=await ears(p);await reset();await jump(-10);await wait(900);s=await cd(p);e=await ears(p);
  check(T+"the music over, a jump back plays it again from there",done.peak<0.001&&s.shown==="Interviews"&&s.t>-10.1&&s.t<-8.5&&e.notes===1&&e.most===1&&near(e),{done,s,e});
  /* The arrow keys. */
  {await ev(p,`document.querySelector('${BAR}').focus(),true`);const a=(await cd(p)).t;for(let i=0;i<60;i++)await p.key("ArrowLeft");const z=(await cd(p)).t;await wait(400);const y=(await cd(p)).t;check(T+"the arrow keys move it, and it plays on",z<a-0.5&&y>z+0.2,{a,z,y});}
  /* Replay: from 20, the bar too. */
  await jump(1);await wait(400);await reset();if(phone)await p.tapOn(RE);else await p.clickOn(RE);s=await until(p,s=>s.live&&s.t!==null&&s.t<-15,5000);await wait(700);q=await bar();e=await ears(p);
  check(T+"Replay starts from 20, the bar with it, the recording once",!!q&&q.on&&s.t<-19&&q.t<-18&&Math.abs(q.v-q.t)<0.2&&e.notes===1&&e.most===1&&near(e),{s,q,e});
  check(T+"no day was opened underneath",await day()===was,{was,now:await day()});
  if(phone)await p.tapOn(END);else await p.clickOn(END);await wait(250);const g1=await noEnd(p),k1=await cd(p);
  await tapStar(p);await untilT(p,-19.5);await p.key("Escape");await wait(250);const g2=await noEnd(p),k2=await cd(p);
  check(T+"End and Escape take the bar away too, the music with it",g1&&g2&&!k1.dom&&!k2.dom&&(await ears(p)).ac.every(x=>x!=="running")&&await ev(p,"__playing()")===0,{g1,g2,k1,k2});
  /* The real one, by the clock: never; after Replay it is there. */
  await fresh(p);await fake(p,"2026-12-31T23:59:34");await jsCal(p);await ev(p,`(()=>{window.__bar=[];window.__barT=setInterval(()=>{const s=window.paCountdown&&paCountdown.state(),e=document.querySelector('${BAR}');if(s&&s.live&&s.auto)__bar.push([s.t,!!e&&getComputedStyle(e).visibility==='visible'])},50);return true})()`);
  await untilT(p,3);const seen=await ev(p,"(clearInterval(__barT),__bar)");
  check(T+"the real countdown, by the clock: no bar, before or after midnight",seen.length>200&&seen[0][0]<-20&&seen.at(-1)[0]>2&&seen.every(x=>!x[1]),{n:seen.length,on:seen.filter(x=>x[1]).slice(0,3)});
  if(phone)await p.tapOn(RE);else await p.clickOn(RE);await until(p,s=>s.live&&s.t!==null&&s.t<-15,5000);await wait(200);q=await bar();check(T+"after Replay it is there",!!q&&q.on,q);await p.key("Escape");
  const errs=await ev(p,`window.__errs||[]`);check(T+"no page errors",!errs.length,errs);
 }catch(e){bad++;console.log("FAIL",T+"threw",String(e&&e.stack||e).slice(0,600))}
 finally{try{ws.close()}catch{}await b.close();rmSync(prof,{recursive:true,force:true})}
}

const countdownRun=async()=>{
 const only=(process.env.HOLIDAY_ONLY||"").split(",").filter(Boolean),pick=a=>a.filter(f=>!only.length||only.some(n=>String(f).includes(n)||f.name.includes(n))),parts=pick([()=>countdownStar(390,844,true),()=>countdownStar(1440,900,false),countdownClock,countdownScenes,countdownCap,countdownStage,countdownDesk,countdownNorth,countdownEnd,countdownBroken,countdownPreview,countdownOffline,countdownStill]);
 await Promise.all([0,1,2,3].map(async()=>{for(let f;(f=parts.shift());)await f()}));
 for(const f of pick([()=>countdownBar(1440),()=>countdownBar(390),()=>countdownReplay("mouse"),()=>countdownReplay("finger"),()=>countdownReplay("key"),countdownMusic]))await f();   // measured in milliseconds: with the computer to itself
};
if(process.env.HOLIDAY_PART==="countdown"){await countdownRun();console.log(`${ok} passed, ${bad} failed`);process.exit(0)}

const prof=SP+"/chrome-prof-holiday";rmSync(prof,{recursive:true,force:true});
if(process.env.HOLIDAY_PART!=="looks")await countdownRun();
let b=await launch(prof,{size:"1440,900"});
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await setup(p);
 await click(p,CAL);await wait(300);await view(p,"month");

 /* ---- the pure function, every day of 2028 (a leap year) ---- */
 const table=await ev(p,`(()=>{const out=[];for(let d=new Date(2028,0,1);d.getFullYear()===2028;d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1))out.push([d.getMonth()+1,d.getDate(),paHoliday.effectFor(d)]);return out})()`);
 const special=(m,d)=>m===12&&(d===24||d===25)?"christmas":(m===12&&d===31)||(m===1&&d===1)?"newyear":m===1&&d===16?"birthday":m===3&&d===28?"birthday-alex":null;
 const wrong=table.filter(([m,d,f])=>f!==special(m,d));
 check("effectFor: every day of 2028 gives its special day, else nothing (no month of 2028 has a line)",table.length===366&&!wrong.length,wrong.slice(0,5));
 {const t26=await ev(p,`(()=>{const out=[];for(let d=new Date(2026,0,1);d.getFullYear()===2026;d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1))out.push([d.getMonth()+1,d.getDate(),paHoliday.effectFor(d)]);return out})()`);
  const w26=t26.filter(([m,d,f])=>f!==(special(m,d)||(m===12?"stars":null)));
  check("effectFor: every day of 2026: Jan to Nov nothing but the special days, December stars",t26.length===365&&!w26.length,w26.slice(0,5));}
 check("effectFor with a month on screen: Feb 10, 2027 sees Dec 2026 stars, Nov 2026 nothing, Jan 2027 stars; Dec 24, 2026 in January stars; Jan 16, 2027 in Dec 2026 stars; Dec 24, 2026 in its own month christmas",
  JSON.stringify(await ev(p,`[paHoliday.effectFor(new Date(2027,1,10),'2026-12'),paHoliday.effectFor(new Date(2027,1,10),'2026-11'),paHoliday.effectFor(new Date(2027,1,10),'2027-01'),paHoliday.effectFor(new Date(2026,11,24),'2027-01'),paHoliday.effectFor(new Date(2027,0,16),'2026-12'),paHoliday.effectFor(new Date(2026,11,24),'2026-12'),paHoliday.effectFor(new Date(2028,2,5),'2026-12'),paHoliday.effectFor(new Date(2027,1,10),'2027-02'),paHoliday.effectFor(new Date(2027,2,28),'2027-03'),paHoliday.effectFor(new Date(2027,2,29),'2027-03')]`))===JSON.stringify(["stars",null,"stars","stars","stars","christmas","stars",null,"birthday-alex",null]));
 check("the month table: Dec 2026 and Jan 2027 are stars, any other month (no line) nothing",
  JSON.stringify(await ev(p,`[paHoliday.months['2026-12'],paHoliday.months['2027-01'],paHoliday.lookFor('2026-12'),paHoliday.lookFor('2027-01'),paHoliday.lookFor('2027-02'),paHoliday.lookFor('2031-08'),paHoliday.lookFor('2026-11'),paHoliday.lookFor('2025-12'),paHoliday.lookFor('nonsense')]`))===JSON.stringify(["stars","stars","stars","stars",null,null,null,null,null]));

 /* ---- each range's first and last day, and the days just outside ---- */
 const DAYS=[["2026-12-01","stars"],["2026-12-23","stars"],["2026-12-24","christmas","Merry Christmas, A&Y"],["2026-12-25","christmas","Merry Christmas, A&Y"],
  ["2026-12-26","stars"],["2026-12-30","stars"],["2026-12-31","newyear","Happy New Year 2027"],["2027-01-01","newyear","Happy New Year 2027"],
  ["2027-01-02","stars"],["2027-01-05","stars"],["2027-01-16","birthday","Happy Birthday, Yixuan"],
  ["2027-03-28","birthday-alex","Happy Birthday, Alex"],["2028-03-28","birthday-alex","Happy Birthday, Alex"],
  ["2027-01-06","stars"],["2027-01-15","stars"],["2027-01-17","stars"],
  ["2027-03-27",null],["2027-03-29",null],["2027-07-15",null],["2026-11-30",null],["2026-07-15",null]];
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
 check("midnight: the birthday ends, January's stars instead, its greeting gone",(await st(p)).effect==="stars"&&(await st(p)).dom===1&&(await st(p)).greets===0,await st(p));
 /* A sync or a re-render keeps the one greeting and the effect running on. */
 await fake(p,"2026-12-24T10:00:00");await reopen(p);await wait(500);
 const s0=await st(p);
 await ev(p,`render();render();window.paHoliday.sync();true`);await click(p,'[data-vw=week]');await wait(200);await click(p,'[data-vw=month]');await wait(300);
 await ev(p,`window.dispatchEvent(new Event('resize'));true`);await wait(200);
 const s1=await st(p);
 check("re-renders and view switches: one greeting, still there, the effect not restarted",s1.greets===1&&s1.dom===1&&s1.greeting==="Merry Christmas, A&Y"&&s1.t>s0.t&&s1.frames>s0.frames,[s0,s1]);
 check("christmas at 1440: 75 stars, about 60% four-point, a few large",s1.stars===75&&s1.points>=34&&s1.points<=56&&s1.large>=1&&s1.large<=s1.points/2,s1);
 await realDate(p);

 /* ---- the month on screen decides, whatever today is ----
    In a browser of its own, alongside the rest, so the suite stays inside
    run.sh's time. */
 const monthRun=(async()=>{
  const mprof=SP+"/chrome-prof-holiday-months";rmSync(mprof,{recursive:true,force:true});
  const mb=await launch(mprof,{size:"1440,900"});
  try{
  const p=await mb.page("about:blank");
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);
  await p.goto(`${B}/`);await wait(1200);await setup(p);await click(p,CAL);await wait(300);await view(p,"month");
  const nStar=()=>ev(p,`document.querySelectorAll('.hfx-star').length`);
  for(const today of ["2027-02-10","2028-03-05"]){
   await fake(p,today+"T12:00:00");await reopen(p);await view(p,"month");
   let s=await st(p);
   check(`${today}: its own month (${today.slice(0,7)}) has no line, so nothing: no canvas, no greeting, no gold star`,s.effect===null&&s.month===today.slice(0,7)&&s.dom===0&&!s.running&&s.greets===0&&(await nStar())===0,s);
   /* Paging back to Jan 2027: the stars fade in; on to Dec 2026, the same look, never restarted. */
   await goMonth(p,"2027-01",0);
   const fin0=await ev(p,`(()=>{const c=document.querySelector('.hfx-canvas');return c?{o:+getComputedStyle(c).opacity,tr:c.style.transition}:null})()`);
   await wait(650);s=await st(p);
   check(`${today}, paged back to Jan 2027: the stars fade in`,!!fin0&&fin0.o<0.95&&/opacity/.test(fin0.tr)&&s.effect==="stars"&&s.month==="2027-01"&&s.dom===1,{fin0,e:s.effect});
   await ev(p,`document.querySelector('.hfx-canvas').__mark=1;true`);const t0=s.t;
   const at=await goMonth(p,"2026-12");s=await st(p);
   check(`${today}, on to Dec 2026: the same stars, the same canvas and clock, never restarted`,at==="2026-12"&&s.effect==="stars"&&s.month==="2026-12"&&s.t>t0+0.3&&s.dom===1&&await ev(p,`document.querySelector('.hfx-canvas').__mark===1`),{at,s,t0});
   const sv=await starS(p);
   check(`${today}, Dec 2026 on screen: the small gold star and its label, no greeting, no tree`,!!sv&&!sv.full&&!!sv.tip&&sv.tip.text==="Tap the star ✨"&&s.greeting===""&&s.tree===null&&(await nStar())===1,{sv,g:s.greeting});
   /* A tap: the ribbon tree with Merry Christmas, A&Y; a second tap folds it. */
   await p.click(sv.c.x,sv.c.y);await wait(700);
   let q=await st(p);
   check(`${today}, Dec 2026, a tap on the star: Christmas, its greeting, the ribbon winding`,q.effect==="christmas"&&q.greeting==="Merry Christmas, A&Y"&&!!q.tree&&q.tree.wound>0&&q.tree.where==="header",{e:q.effect,g:q.greeting,tree:q.tree});
   for(let k=0;k<60&&!(q.tree&&q.tree.done&&q.star&&q.star.full);k++){await wait(100);q=await st(p)}
   check(`${today}, Dec 2026: the tree wound up, the star grown into its top star`,!!q.tree&&q.tree.done&&q.star.full&&near(q.star.c,q.star.top),q.star);
   await p.click(q.star.c.x,q.star.c.y);await wait(1600);q=await st(p);
   check(`${today}, Dec 2026, tapped again: folded, the stars, the small star back with its label`,q.effect==="stars"&&q.tree===null&&q.greeting===""&&!!q.star&&!q.star.full&&!!q.star.tip,{e:q.effect,star:q.star});
   /* Nov 2026: a look before the first, so nothing; with a fade on the way out. */
   await click(p,`[data-nav="-1"]`);
   const mid=await st(p);await wait(650);q=await st(p);
   check(`${today}, paged to Nov 2026: the stars fade out, then nothing (no canvas, no star, no greeting)`,mid.fading&&mid.opacity==="0"&&mid.dom===1&&q.effect===null&&q.dom===0&&q.greets===0&&!q.running&&(await nStar())===0&&q.month==="2026-11",{mid:{f:mid.fading,o:mid.opacity,dom:mid.dom},q});
   /* Back to Dec 2026: the stars fade in. */
   await click(p,`[data-nav="1"]`);
   const fin=await ev(p,`(()=>{const c=document.querySelector('.hfx-canvas');return c?{o:+getComputedStyle(c).opacity,tr:c.style.transition}:null})()`);
   await wait(650);q=await st(p);
   const after=await ev(p,`(()=>{const c=document.querySelector('.hfx-canvas');return c?{o:+getComputedStyle(c).opacity,inline:c.style.opacity}:null})()`);
   check(`${today}, back to Dec 2026: the stars fade in, then full, the gold star there`,!!fin&&fin.o<0.95&&/opacity/.test(fin.tr)&&q.effect==="stars"&&q.dom===1&&!!after&&after.o===1&&after.inline===""&&(await nStar())===1,{fin,after,e:q.effect});
   /* Jan 2027: stars too, its own line in the table; not restarted, no gold star. */
   const t1=q.t;await goMonth(p,"2027-01");q=await st(p);
   check(`${today}, Jan 2027: stars, the same sky running on, no gold star`,q.effect==="stars"&&q.month==="2027-01"&&q.t>t1&&q.dom===1&&!q.fading&&(await nStar())===0,q);
   /* Feb 2027, no line: the stars fade out over the same 0.35 s, then nothing; back to January, they fade in. */
   await click(p,`[data-nav="1"]`);
   const m2=await st(p);await wait(650);q=await st(p);
   check(`${today}, paged to Feb 2027 (no line): the stars fade out, then nothing`,m2.fading&&m2.opacity==="0"&&m2.dom===1&&q.effect===null&&q.dom===0&&q.greets===0&&!q.running&&q.month==="2027-02",{m2:{f:m2.fading,o:m2.opacity},q});
   await click(p,`[data-nav="-1"]`);
   const f2=await ev(p,`(()=>{const c=document.querySelector('.hfx-canvas');return c?{o:+getComputedStyle(c).opacity,tr:c.style.transition}:null})()`);
   await wait(650);q=await st(p);
   check(`${today}, back to Jan 2027: the stars fade in again`,!!f2&&f2.o<0.95&&/opacity/.test(f2.tr)&&q.effect==="stars"&&q.dom===1,{f2,e:q.effect});
  }
  /* The stars on Dec 2026 seen from Feb 2027: as they shipped, in count, pieces and timing. */
  await fake(p,"2027-02-10T12:00:00");await reopen(p);await view(p,"month");await goMonth(p,"2026-11");await click(p,`[data-nav="1"]`);
  {let q=await st(p);const t0=q.t;for(let k=0;k<50&&!(q.shots>=1);k++){await wait(100);q=await st(p)}
   check("Dec 2026 from Feb 2027 at 1440: 75 stars, about 60% four-point, a few large, a shooting star within 4 s of the look starting",q.effect==="stars"&&q.stars===75&&q.points>=34&&q.points<=56&&q.large>=1&&q.large<=q.points/2&&q.shots>=1&&q.t-t0<=4.2,q);
   for(let k=0;k<60&&!q.shooting;k++){await wait(80);q=await st(p)}await wait(800);q=await st(p);
   check("Dec 2026 from Feb 2027: the aurora colours, the shooting star one of the four in turn, sparkles a mix of the four",q.starColors.every(c=>AUR.includes(c))&&q.starColors.length===5&&SEQ.includes(q.shotColor)&&q.sparkleColors.every(c=>SEQ.includes(c)),{s:q.starColors,c:q.shotColor,k:q.sparkleColors});}
  const OLDSTARS='{"phone":42,"desktop":75,"pointShare":0.6,"pointRadius":[3,12],"sizeSkew":2.6,"waist":0.12,"dotRadius":[0.8,1.6],"life":[2.5,5],"gap":[0.2,1.2],"peak":0.9,"largeFrom":8,"largePeak":0.6,"grow":0.18,"drift":4,"colors":[["#D9829B",0.2],["#7CB8FF",0.2],["#B79CFF",0.2],["#6FD3A8",0.2],["#FF9F94",0.2]],"shooting":{"first":1000,"every":[2000,3500],"fly":1.8,"radius":8,"colors":["#B79CFF","#7CB8FF","#D9829B","#6FD3A8"],"alpha":0.95,"tail":0.3,"tailWidth":2.2,"tailSteps":20,"edgeFade":0.06,"inset":0.05,"bend":[0.16,0.26],"minBend":0.08,"margin":10,"sparkle":{"every":0.035,"life":1.6,"radius":[1,2.2],"fall":[10,26],"spread":5,"alpha":0.8,"colors":["#B79CFF","#7CB8FF","#D9829B","#6FD3A8"]}}}';
  check("stars: every colour, count, size, arc and timing in its config is the one that shipped",JSON.stringify(await ev(p,`paHoliday.look('stars')`))===OLDSTARS,await ev(p,`paHoliday.look('stars')`));
  {/* The code that makes and draws the stars, the shooting stars and their sparkles, byte for byte as shipped. */
   const src=await ev(p,`fetch('/holiday/fx.js',{cache:'no-store'}).then(r=>r.text())`),h=x=>createHash("sha256").update(x).digest("hex");
   const cut=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);return i<0||j<0?"":src.slice(i,j)};
   const a=h(cut('/* ---- the pieces ---- */','function newDust(')),b2=h(cut('/* A four-point star:','function drawSparks('));
   check("stars: the code of its pieces (stars, four-point paths, shooting-star arcs, sparkles) is byte for byte the shipped code",a==="7872fb8a1fcca5b1052b3f410635ea42fb82a8f07f412c3d7668b32762e9c8ae"&&b2==="31d83bbae746613cd1eb32ff876a4cfc53a1f9c0e1ae09fe5cc3cbc7fce8ed3d",{a,b:b2});}
  /* Offline: sw.js keeps every look in the month table that has a file of its own. */
  {const swSrc=readFileSync(new URL("../../sw.js",import.meta.url),"utf8"),fxSrc=readFileSync(new URL("../../holiday/fx.js",import.meta.url),"utf8");
   const lf=new Function((swSrc.match(/function lookFiles[\s\S]*?\n}\n/)||[""])[0]+";return lookFiles")();
   const now=lf(fxSrc),more=lf(fxSrc.replace('"2027-01": "stars"','"2027-01": "stars",\n  "2027-12": "snow",\n  "2028-12": "snow"'));
   check("offline: sw.js reads the month table and keeps holiday/looks/<name>.js for each look with a file (none yet: stars is drawn in fx.js)",JSON.stringify(now)==="[]"&&JSON.stringify(more)==='["/holiday/looks/snow.js"]'&&/startsWith\("\/holiday\/looks\/"\)/.test(swSrc),{now,more});}
  /* A day cell opens and saves, on Dec 2026 seen from Feb 2027. */
  {const title="Months check Dec 2026";
   const day=await ev(p,`(()=>{const d=document.querySelector('#canvas [data-day="2026-12-14"]');if(!d)return null;d.scrollIntoView({block:'center'});const r=d.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(r.height/2,14)}})()`);
   await p.click(day.x,day.y);await wait(400);
   const opened=await ev(p,`!!document.querySelector('[data-act=new]')`);
   if(opened){await click(p,'[data-act=new]');await wait(200);await ev(p,`document.querySelector('#et').focus();true`);await p.type(title);await click(p,'[data-act=save]');await wait(300)}
   let saved=false;for(let k=0;k<30&&!saved;k++){saved=await ev(p,`fetch('/api/state',{cache:'no-store'}).then(r=>r.json()).then(d=>(d.state.events||[]).some(e=>e.title===${JSON.stringify(title)}&&e.date==='2026-12-14'))`);if(!saved)await wait(250)}
   const s=await st(p);
   check("Dec 2026 from Feb 2027: a day cell opens and a new plan saves on that day; the stars run on",opened&&saved&&s.effect==="stars"&&s.dom===1&&s.running,{opened,saved,e:s.effect});}
  /* The screenshots: Dec 2026 seen from Feb 2027, at 1440 and 390. */
  for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
   await p.emulate(phone?{width:w,height:h,dpr:3,mobile:true}:{width:w,height:h,dpr:1,mobile:false});await wait(400);
   await fake(p,"2027-02-10T12:00:00");await reopen(p);await view(p,"month");await goMonth(p,"2026-12",400);
   await ev(p,`document.querySelector('.agenda.up .shut')?.click();document.querySelectorAll('#canvas,#canvas *').forEach(e=>{if(e.scrollTop)e.scrollTop=0});true`);await wait(400);
   let q=await st(p);for(let k=0;k<60&&!(q.shooting&&q.sparkles>5);k++){await wait(80);q=await st(p)}
   const hd=await ev(p,`document.querySelector('#canvas .mhead h1')?.textContent`);
   const o=await starHits(p);
   check(`${w}px Dec 2026 from Feb 2027: "December 2026" on screen, stars running, the gold star and its label covering nothing`,/December\s*2026/.test(hd)&&q.effect==="stars"&&q.running&&q.dom===1&&!!q.star&&!!q.star.tip&&o.length===0,{hd,o,e:q.effect,star:!!q.star});
   await p.shot(`${SHOTS}/holiday-dec2026-from-feb2027-${w}.png`);
  }
  await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(400);
  /* A test-only line for Dec 2027, its look a file of its own in holiday/looks/. */
  {const dir=SP+"/dev/holiday/looks";mkdirSync(dir,{recursive:true});
   writeFileSync(dir+"/testlook.js",`/* test only: written by holiday-test into the run's copy, never the app */
paHolidayLook("testlook",{start(e){window.__tl={starts:((window.__tl||{}).starts||0)+1,draws:0,w:e.w}},draw(e){window.__tl.draws++;e.ctx.globalAlpha=1;e.ctx.fillStyle="#123456";e.ctx.fillRect(4,4,24,24)}});\n`);
   let served=false;for(let k=0;k<60&&!served;k++){served=await ev(p,`fetch('/holiday/looks/testlook.js',{cache:'no-store'}).then(r=>r.ok&&r.text()).then(t=>!!t&&t.includes('testlook'),()=>false)`);if(!served)await wait(250)}
   check("test look: its file is served from holiday/looks/",served);
   await fake(p,"2028-03-05T12:00:00");await reopen(p);await view(p,"month");
   await ev(p,`paHoliday.months['2027-12']='testlook';true`);
   await goMonth(p,"2027-12",1200);
   let q=await st(p);for(let k=0;k<30&&q.effect!=="testlook";k++){await wait(100);q=await st(p)}await wait(300);
   const tl=await ev(p,`window.__tl||null`);
   check("Dec 2027 with its test-only line: its own look, loaded from its file, drawing; no gold star (Dec 1–25 of 2027 only)",q.effect==="testlook"&&q.month==="2027-12"&&q.looks.includes("testlook")&&!!tl&&tl.starts===1&&tl.draws>5&&q.dom===1&&(await nStar())===0&&await ev(p,`!!document.querySelector('script[src="holiday/looks/testlook.js"]')`),{q,tl});
   await goMonth(p,"2026-12");q=await st(p);
   check("…and Dec 2026 as it is: stars, the gold star",q.effect==="stars"&&q.month==="2026-12"&&(await nStar())===1&&await ev(p,`paHoliday.lookFor('2026-12')==='stars'&&paHoliday.effectFor(new Date(2028,2,5),'2026-12')==='stars'`),q);
   await goMonth(p,"2027-12");q=await st(p);
   check("back to Dec 2027: its look again, its file loaded once",q.effect==="testlook"&&await ev(p,`document.querySelectorAll('script[src="holiday/looks/testlook.js"]').length===1`),q);
   await goMonth(p,"2027-11");q=await st(p);
   check("Nov 2027, no line: nothing",q.effect===null&&q.dom===0,q);
   /* A line whose file is missing: stars, and nothing breaks. */
   await ev(p,`paHoliday.months['2028-02']='nosuchlook';true`);await goMonth(p,"2028-02",1500);q=await st(p);
   check("a month whose look's file is missing: stars instead",q.effect==="stars"&&q.dom===1&&q.running,q);
   await ev(p,`delete paHoliday.months['2027-12'];delete paHoliday.months['2028-02'];true`);
   rmSync(dir+"/testlook.js",{force:true});}
  /* Special days: only on the real day, only while their month is on screen. */
  await fake(p,"2026-12-24T12:00:00");await reopen(p);await view(p,"month");
  {let q=await st(p);
   check("Dec 24, 2026, December on screen: Christmas, its greeting and tree",q.effect==="christmas"&&q.greeting==="Merry Christmas, A&Y"&&!!q.tree,q);
   await goMonth(p,"2027-01");q=await st(p);
   check("Dec 24, 2026, paged to January 2027: stars, no greeting, no tree, no gold star",q.effect==="stars"&&q.greeting===""&&q.greets===0&&q.tree===null&&(await nStar())===0,q);
   await goMonth(p,"2026-12");q=await st(p);
   check("…and back to December: Christmas again",q.effect==="christmas"&&q.greeting==="Merry Christmas, A&Y",q);}
  await fake(p,"2027-01-16T12:00:00");await reopen(p);await view(p,"month");
  {let q=await st(p);
   check("Jan 16, 2027, January on screen: the birthday, Happy Birthday, Yixuan",q.effect==="birthday"&&q.greeting==="Happy Birthday, Yixuan",q);
   await goMonth(p,"2026-12");q=await st(p);
   check("Jan 16, 2027, paged back to Dec 2026: stars and the gold star, no greeting",q.effect==="stars"&&q.greeting===""&&q.greets===0&&(await nStar())===1,q);}
  /* Week and Day: the open day's month, across a month's edge. */
  await fake(p,"2026-12-01T12:00:00");await reopen(p);
  for(const [v,nav,step] of [["day","dnav",1],["week","wnav",7]]){
   await view(p,v);await wait(200);
   let q=await st(p);const a=q.effect,am=q.month;
   await click(p,`[data-${nav}="-${step}"]`);await wait(650);q=await st(p);const b2=q.effect,bm=q.month,bs=q.screen;
   await click(p,`[data-${nav}="${step}"]`);await wait(650);q=await st(p);
   check(`${v} view across Nov 30 / Dec 1, 2026: Dec 1 stars, ${bs} (November) nothing, back to Dec 1 stars`,a==="stars"&&am==="2026-12"&&b2===null&&bm==="2026-11"&&q.effect==="stars"&&q.month==="2026-12",{a,am,b2,bm,bs,c:q.effect});
  }
  await fake(p,"2027-01-16T12:00:00");await reopen(p);await view(p,"day");
  {let q=await st(p);const a=q.effect;await click(p,`[data-dnav="-1"]`);await wait(650);q=await st(p);
   check("day view on Jan 16, 2027: the birthday; the day before, still January (the month holding today), the birthday still",a==="birthday"&&q.effect==="birthday"&&q.month==="2027-01",{a,q:q.effect});
   for(let i=0;i<15;i++){await click(p,`[data-dnav="-1"]`);await wait(40)}await wait(650);q=await st(p);
   const h1=await ev(p,`document.querySelector('#canvas .mhead h1')?.textContent`);
   check("…on to Dec 31, 2026 (not the real day): December 2026's stars and its gold star, not New Year",/December 31/.test(h1)&&q.screen==="2026-12"&&q.effect==="stars"&&q.month==="2026-12"&&(await nStar())===1,{h1,e:q.effect});}
  await view(p,"week");
  {const q=await st(p);check("week view holding Dec 31, 2026 (open day): December 2026's stars",q.screen==="2026-12"&&q.effect==="stars"&&q.month==="2026-12",q);}
  /* Year view: today's month, whatever year is shown. */
  await fake(p,"2026-11-15T12:00:00");await reopen(p);await view(p,"year");
  {let q=await st(p);const a=q.effect;await click(p,`[data-ynav="1"]`);await wait(400);q=await st(p);
   check("year view on Nov 15, 2026: today's month, nothing, also with 2027 shown",a===null&&q.effect===null&&q.month==="2026-11",{a,q});}
  await fake(p,"2027-02-10T12:00:00");await reopen(p);await view(p,"year");
  {const q=await st(p);check("year view on Feb 10, 2027: today's month (no line), nothing, no gold star",q.effect===null&&q.month==="2027-02"&&q.dom===0&&(await nStar())===0,q);}
  await fake(p,"2027-01-10T12:00:00");await reopen(p);
  {const q=await st(p);check("year view on Jan 10, 2027: today's month, stars",q.effect==="stars"&&q.month==="2027-01",q);}
  await view(p,"month");
  await realDate(p);
  const errs=await ev(p,`window.__errs||[]`);
  check("months on screen: no page errors on the way",!errs.length,errs);
  }catch(e){bad++;console.log("FAIL","months on screen threw",String(e&&e.stack||e).slice(0,600))}
  finally{await mb.close();rmSync(mprof,{recursive:true,force:true})}
 })();

 /* ---- the previews, at 1440 and 390 ---- */
 const PREV=["stars","christmas","newyear","birthday","birthday-alex"],isBday=fx=>fx==="birthday"||fx==="birthday-alex";
 for(const [w,h,phone] of [[1440,900,false],[390,844,true]]){
  if(phone)await p.emulate({width:w,height:h,dpr:3,mobile:true});
  for(const fx of PREV){
   await p.goto(`${B}/?fx=${fx}`);await wait(900);await setup(p);
   /* On a day with no effect of its own: the preview alone shows. */
   await fake(p,"2026-07-15T12:00:00");
   await click(p,CAL);await wait(200);await reopen(p);
   if(!phone)await view(p,"month");
   const s=await st(p);
   const greet={stars:"",christmas:"Merry Christmas, A&Y",newyear:"Happy New Year 2027",birthday:"Happy Birthday, Yixuan","birthday-alex":"Happy Birthday, Alex"}[fx];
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
 await fake(p,"2026-07-15T12:00:00");await reopen(p);
 check("?fx=fireworks is ignored: nothing on a plain July day before Dec 2026",(await st(p)).effect===null&&(await st(p)).preview===null&&(await st(p)).dom===0);
 await fake(p,"2026-12-10T12:00:00");await reopen(p);
 check("?fx=fireworks: the date's own effect still shows (stars on Dec 10)",(await st(p)).effect==="stars");
 /* ?fx=snow is gone: the same as no value at all. */
 for(const q of ["?fx=snow",""]){
  await p.goto(`${B}/${q}`);await wait(900);await setup(p);
  await fake(p,"2026-07-15T12:00:00");await reopen(p);const a=await st(p);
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
   console.log(`${w}px lit pixels in the star's zone, per sample (all, more than 2px in): ${JSON.stringify(lit)}`);
   /* Lit pixels more than 2px inside the zone; on its very edge the clip's antialiasing may leave a faint one. */
   check(`${w}px no twinkle, shooting star or sparkle within 80px of the star, nor on the label, while the label shows`,lit.every(q=>q!==-1&&q.deep===0),lit);}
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
  for(const d of ["2026-11-30","2027-01-16","2027-12-26"]){await fake(p,d+"T12:00:00");await reopen(p);check(`${w}px ${d}: no star`,(await starS(p))===null&&(await ev(p,`document.querySelectorAll('.hfx-star').length`))===0)}
  for(const d of ["2026-12-26","2026-12-30","2027-12-10"]){await fake(p,d+"T12:00:00");await reopen(p);check(`${w}px ${d}: the star is there (${d<"2027"?"December 2026, any date":"another December, Dec 1–25"})`,!!(await starS(p)))}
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
  let s=await gsDay("2026-07-15T12:00:00");
  check("🪄 on a day with no effect (Jul 15, 2026, a month with no line): no canvas, no greeting",s.effect===null&&s.dom===0&&s.greets===0&&!s.running,s);
  s=await gsDay("2026-11-30T12:00:00");
  check("🪄 on Nov 30, 2026: no canvas, no greeting",s.effect===null&&s.dom===0&&s.greets===0,s);
  s=await gsDay("2027-01-06T12:00:00");
  check("🪄 on Jan 6, 2027: today's month, January's stars, no greeting",s.host==="gesture"&&s.effect==="stars"&&s.month==="2027-01"&&s.dom===1&&s.greets===0,s);
  s=await gsDay("2027-07-15T12:00:00");
  check("🪄 on Jul 15, 2027: a month with no line, nothing",s.effect===null&&s.month==="2027-07"&&s.dom===0&&s.greets===0,s);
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
  check("🪄 on Mar 29, 2027: no line, nothing",s.effect===null&&s.dom===0&&s.greets===0,s);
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
   /* The same month both times (its ticker the same): Dec 22 has no greeting. */
   await fake(p,"2026-12-22T12:00:00");await reopen(p);await view(p,v);
   if(v==="day"){await click(p,'[data-dnav="1"]');await wait(100);await click(p,'[data-dnav="1"]');await wait(300)}   /* Dec 24 open, the title the same */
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
 await monthRun;  /* and the months' */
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
