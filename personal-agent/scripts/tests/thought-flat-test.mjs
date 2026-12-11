import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-flat1";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
/* How an answer lies: one column (every line box starts at the answer's left, no CSS columns anywhere), headings opening their line, list items running on with dots. */
const LAYOUT=`(()=>{const m=document.getElementById('msgs'),a=[...m.querySelectorAll('.m.th-ans')].pop();const R=x=>x.getBoundingClientRect();const mr=R(m),ar=R(a),cs=getComputedStyle(m);
 const lines=[...a.querySelectorAll('.th-line')];
 const lefts=[...new Set(lines.map(l=>Math.round(R(l).left)))];
 const colsCss=[a,...a.querySelectorAll('*')].filter(n=>{const c=getComputedStyle(n);return (c.columnCount!=='auto'&&c.columnCount!=='1')||(c.columnWidth!=='auto')}).length;
 const lists=lines.filter(l=>l.querySelector('.th-it')).map(l=>{const its=[...l.querySelectorAll('.th-it')];const h=l.querySelector('.th-h');
  const tops=new Set(its.flatMap(i=>[...i.getClientRects()].map(r=>Math.round(r.top))));
  const dots=[...l.querySelectorAll('.th-dot')];const f=its[0].getClientRects()[0],hr=h&&h.getClientRects()[0];
  return {head:h?h.textContent:null,n:its.length,rows:tops.size,dots:dots.length,dotsBetween:dots.every(d=>d.previousElementSibling?.classList.contains('th-it')&&d.nextElementSibling?.classList.contains('th-it')),
   dotColor:dots[0]?getComputedStyle(dots[0]).color:null,ink:getComputedStyle(a).color,headSame:!h||Math.abs((hr.top+hr.bottom)/2-(f.top+f.bottom)/2)<4,headW:h?getComputedStyle(h).fontWeight:null}});
 const heads=lines.filter(l=>l.querySelector('.th-h')).map(l=>{const h=l.querySelector('.th-h'),hr=h.getClientRects()[0];const lr=R(l);
  const r=document.createRange();r.setStartAfter(h);r.setEnd(l,l.childNodes.length);const c=[...r.getClientRects()].filter(x=>x.width>1)[0];
  return {h:h.textContent,first:Math.abs(hr.left-lr.left)<2&&Math.abs(hr.top-lr.top)<4,same:!c||Math.abs((c.top+c.bottom)/2-(hr.top+hr.bottom)/2)<4}});
 const room=m.clientHeight-12-parseFloat(cs.paddingBottom);
 /* the answer's own text: the model line under it is not part of the fit */
 const textBottom=Math.max(...lines.map(l=>R(l).bottom));
 return {cols:lefts.length,colsCss,lists,heads,lineW:Math.round(Math.min(...lines.map(l=>R(l).width))),aw:Math.round(ar.width),mw:Math.round(mr.width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)),
  ah:Math.round(textBottom-ar.top),room,inView:ar.top>=mr.top-1&&textBottom<=mr.bottom+1,model:a.querySelector(".th-model")?.textContent||null,scroll:m.scrollHeight>m.clientHeight+1,hscroll:document.documentElement.scrollWidth>innerWidth||m.scrollWidth>m.clientWidth+1,uls:a.querySelectorAll('ul,ol,li').length}})()`;
const b1=await launch(pa,{size:"1280,900"});
try{
 const A=await b1.page("about:blank"),ev=mk(A);await A.emulate({width:1280,height:900,dpr:1,mobile:false});
 await A.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);
 await ev(`Object.keys(localStorage).filter(k=>k.startsWith('shsf-dock')).forEach(k=>localStorage.removeItem(k));true`);
 await A.goto(`${B}/`);await wait(1200);await ev(errs);
 if(!(await ev(`document.body.classList.contains('thought-open')`)))await A.clickOn('[data-thought]');
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1200);
 const box=await ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 await A.clickOn('.th-tools [data-tool="text"]');await wait(250);await A.click(box.x+box.w*0.5,box.y+box.h*0.4);await wait(350);await A.type("Budget");await wait(200);await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(1500);
 let lastSend=0;
 const say=async text=>{const gap=lastSend+3200-Date.now();if(gap>0)await wait(gap);lastSend=Date.now();await ev(`(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`);};
 const answered=async n=>until(async()=>(await ev(`document.querySelectorAll('#msgs .m.th-ans').length`))>=n&&!(await ev(`!!document.querySelector('#msgs .wait')`)),10000);
 const dockH=()=>ev(`Math.round(document.getElementById('dock').getBoundingClientRect().height)`);
 const toAnswer=()=>ev(`(()=>{const m=document.getElementById('msgs'),a=[...m.querySelectorAll('.m.th-ans')].pop();m.scrollTop+=a.getBoundingClientRect().top-m.getBoundingClientRect().top-8;return true})()`);
 const rules=(label,L)=>{
  check(`${label}: exactly one column`,L.cols===1&&L.colsCss===0,[L.cols,L.colsCss]);
  check(`${label}: every line spans the dock's full width, no sideways scroll`,L.lineW>=L.mw-2&&!L.hscroll,[L.lineW,L.mw,L.hscroll]);
  check(`${label}: no list markup, one item per line is gone`,L.uls===0,L.uls);
  const k=L.lists.find(x=>x.head==="要点");
  check(`${label}: the 要点 items share lines (${k&&k.n} items on ${k&&k.rows} lines)`,!!k&&k.rows<k.n,k);
  check(`${label}: items separated by muted middle dots`,L.lists.every(x=>x.dots===x.n-1&&x.dotsBetween&&x.dotColor!==x.ink),L.lists);
  check(`${label}: each heading opens its line in medium weight, its first item on the same line`,L.heads.length>=2&&L.heads.every(h=>h.first&&h.same)&&L.lists.every(x=>x.headSame&&(!x.head||x.headW==="500")),[L.heads,L.lists]);
 };
 const shot=async(name)=>{await toAnswer();await wait(300);await A.shot(`${SP}/${name}.png`);return `${SP}/${name}.png`};

 /* 1. desktop, the dock as it opens */
 const h0=await dockH();
 await say("TYPICAL long answer please");await answered(1);await wait(500);
 let L=await ev(LAYOUT);
 rules(`desktop default dock (${h0}px)`,L);
 check("desktop: the answer fits in view without scrolling",L.inView&&L.ah<=L.room,L);
 check("dock height unchanged by itself",(await dockH())===h0,[h0,await dockH()]);
 check("my question stays a bubble on the right",await ev(`(()=>{const m=[...document.querySelectorAll('#msgs .m.me')].pop(),r=m.getBoundingClientRect(),c=document.getElementById('msgs').getBoundingClientRect();return c.right-r.right<60&&r.width<c.width*0.9&&getComputedStyle(m).backgroundColor!=="rgba(0, 0, 0, 0)"})()`));
 console.log("SHOT",await shot("flat-desk"),JSON.stringify(L));

 /* 2. an answer too long for the dock: it scrolls inside, the input stays, the last line is reachable */
 await say("LONG answer please");await answered(2);await wait(500);
 L=await ev(LAYOUT);
 check("desktop long: one column, items run on",L.cols===1&&L.colsCss===0&&L.lists[0].rows<L.lists[0].n,L);
 check("desktop long: scrolls inside the dock only, last line above the input",await ev(`(()=>{const m=document.getElementById('msgs');m.scrollTop=m.scrollHeight;const a=[...m.querySelectorAll('.m.th-ans')].pop();const last=[...a.querySelectorAll('.th-line')].pop();const lr=last.getBoundingClientRect();const f=document.getElementById('form').getBoundingClientRect(),mr=m.getBoundingClientRect();return last.textContent==='END-LINE'&&m.scrollHeight>m.clientHeight&&lr.bottom<=mr.bottom+1&&lr.bottom<=f.top&&document.scrollingElement.scrollTop===0})()`));
 check("dock height still unchanged",(await dockH())===h0,[h0,await dockH()]);

 /* 3. iPad */
 await A.emulate({width:820,height:1180,dpr:2,mobile:true});await wait(800);
 await ev(`document.getElementById('q').focus();true`);await wait(500);
 await say("TYPICAL again");await answered(3);await wait(600);
 L=await ev(LAYOUT);
 rules("iPad",L);
 console.log("SHOT",await shot("flat-ipad"),JSON.stringify(L));

 /* 4. phone */
 await A.emulate({width:390,height:844,dpr:2,mobile:true});await wait(800);
 await ev(`document.getElementById('q').focus();true`);await wait(500);
 await say("TYPICAL on the phone");await answered(4);await wait(600);
 L=await ev(LAYOUT);
 rules("phone",L);
 console.log("SHOT",await shot("flat-phone"),JSON.stringify(L));

 /* 5. a very wide window fits more items per line than the phone did */
 const phoneRows=L.lists.find(x=>x.head==="要点").rows;
 await A.emulate({width:1680,height:1000,dpr:1,mobile:false});await wait(800);
 L=await ev(LAYOUT);
 rules("wide 1680",L);
 check("wider window: fewer lines for the same items",L.lists.find(x=>x.head==="要点").rows<phoneRows,[L.lists,phoneRows]);
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
