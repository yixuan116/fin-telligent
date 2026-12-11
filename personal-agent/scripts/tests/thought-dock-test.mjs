import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-dock1";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
const d1=(sql)=>JSON.parse(execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",sql],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString())[0].results;
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
const b1=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const p1=t.pages[0].id;
 const A=await b1.page("about:blank"),ev=mk(A);await A.emulate({width:1280,height:900,dpr:1,mobile:false});
 await A.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);await ev(errs);
 await ev(`localStorage.removeItem('shsf-dockh');localStorage.removeItem('shsf-dockc');true`);
 await A.goto(`${B}/`);await wait(1200);await ev(errs);
 if(!(await ev(`document.body.classList.contains('thought-open')`)))await A.clickOn('[data-thought]');
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1200);
 const box=await ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 await A.clickOn('.th-tools [data-tool="text"]');await wait(250);await A.click(box.x+box.w*0.5,box.y+box.h*0.4);await wait(350);await A.type("Budget");await wait(200);await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(1500);
 let lastSend=0;
 const say=async text=>{const gap=lastSend+3200-Date.now();if(gap>0)await wait(gap);lastSend=Date.now();return ev(`(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`)};
 const nAi=()=>ev(`document.querySelectorAll('#msgs .m.th-ans').length`);
 const answered=async n=>until(async()=>(await nAi())>=n&&!(await ev(`!!document.querySelector('#msgs .wait')`)),10000);
 const dockH=()=>ev(`Math.round(document.getElementById('dock').getBoundingClientRect().height)`);
 /* The long answer: its start shows on arrival; its last line can be scrolled to, inside the dock, above the input. */
 const geo=`(()=>{const m=document.getElementById('msgs'),f=document.getElementById('form'),d=document.getElementById('dock');const ans=[...m.querySelectorAll('.m.th-ans')].pop();const lastEl=[...ans.querySelectorAll('p,li,.th-model')].pop();const R=x=>x.getBoundingClientRect();const mr=R(m),fr=R(f),dr=R(d),ar=R(ans);return {mt:mr.top,mb:mr.bottom,ft:fr.top,fb:fr.bottom,db:dr.bottom,vh:innerHeight,at:ar.top,sh:m.scrollHeight,ch:m.clientHeight,st:m.scrollTop,last:lastEl.textContent,lt:R(lastEl).top,lb:R(lastEl).bottom,sw:document.documentElement.scrollWidth,vw:innerWidth,aw:ar.width,mw:mr.width}})()`;
 async function fitCase(label,n){
  const h0=await dockH();
  await say("LONG answer please");
  await answered(n);await wait(400);
  const g1=await ev(geo);
  check(`${label}: dock height unchanged by the answer (${h0}px)`,(await dockH())===h0,[h0,await dockH()]);
  check(`${label}: the new answer's start is in view`,g1.at>=g1.mt-1&&g1.at<=g1.mt+24,g1);
  check(`${label}: the conversation scrolls inside the dock`,g1.sh>g1.ch&&g1.ch>0,g1);
  check(`${label}: input pinned at the bottom of the dock, inside the window`,Math.abs(g1.fb-g1.db)<=1&&g1.db<=g1.vh+1&&g1.mb<=g1.ft+1,g1);
  check(`${label}: answers wrap to the width, nothing sideways`,g1.sw<=g1.vw&&g1.aw<=g1.mw+1,g1);
  await ev(`(()=>{const m=document.getElementById('msgs');m.scrollTop=m.scrollHeight;return true})()`);await wait(200);
  const g2=await ev(geo);
  check(`${label}: the last line, the model under the answer, is reachable by scrolling and not under the input`,g2.last==="Stub Model · Test Bench"&&g2.lt>=g2.mt-1&&g2.lb<=g2.mb+1&&g2.lb<=g2.ft,g2);
  check(`${label}: dock height still unchanged after scrolling`,(await dockH())===h0,[h0,await dockH()]);
 }

 /* 1. formatting */
 await say("LIST please");await answered(1);await wait(300);
 const fm=await ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.th-ans')].pop();const ls=[...a.querySelectorAll('.th-line')].map(l=>l.querySelectorAll('.th-it').length);return {ul:ls[0],ol:ls[1],lists:a.querySelectorAll('ul,ol,li').length,strong:a.querySelector('.th-it strong')?.textContent,h:a.querySelector('.th-h')?.textContent,text:a.innerText,pre:getComputedStyle(a).whiteSpace,font:getComputedStyle(a).fontFamily,color:getComputedStyle(a).color,ink:getComputedStyle(document.querySelector('.m.me')).color}})()`);
 check("a list answer's items run on one line each, no list markup",fm.ul===3&&fm.ol===2&&fm.lists===0,fm);
 check("bold and a short heading render",fm.strong==="Budget"&&fm.h==="要点",fm);
 check("no raw - or ** on screen",!/\*\*/.test(fm.text)&&!/^\s*-\s/m.test(fm.text),fm.text);
 check("answer keeps the dock's font",/Jost/.test(fm.font),fm.font);
 check("my question stays a bubble on the right",await ev(`(()=>{const m=[...document.querySelectorAll('#msgs .m.me')].pop(),r=m.getBoundingClientRect(),c=document.getElementById('msgs').getBoundingClientRect();return {gap:c.right-r.right,w:r.width,cw:c.width,bg:getComputedStyle(m).backgroundColor}})()`).then(o=>(console.log(JSON.stringify(o)),o.gap<60&&o.w<o.cw*0.9&&o.bg!=="rgba(0, 0, 0, 0)")));

 /* 2. the smallest dock the grip allows, on a wide window */
 const grip=await A.at('#grip');
 await A.drag(grip,{x:grip.x,y:895});await wait(400);
 const minH=await dockH();
 check("dragged to the smallest height the dock allows",minH<=125&&minH>=115,minH);
 await fitCase("smallest dock",2);

 /* 3. a window about 600 px tall */
 await A.emulate({width:1280,height:600,dpr:1,mobile:false});await wait(600);
 const g3=await A.at('#grip');await A.drag(g3,{x:g3.x,y:g3.y-110});await wait(400);
 await fitCase("600 px window",3);

 /* 4. scrolled up: a new reply leaves the view and shows the pill */
 await say("LIST again");
 await until(()=>ev(`!!document.querySelector('#msgs .wait')`),3000);
 await ev(`document.getElementById('msgs').scrollTop=0;true`);await wait(150);
 await answered(4);await wait(400);
 const sp=await ev(`({st:document.getElementById('msgs').scrollTop,pill:!document.querySelector('#msgs .th-newpill').hidden,pt:document.querySelector('#msgs .th-newpill').textContent})`);
 check("scrolled up: the new reply does not move the view",sp.st===0,sp);
 check("scrolled up: a small New reply pill shows",sp.pill&&sp.pt==="New reply",sp);
 check("pill sits inside the conversation, above the input",await ev(`(()=>{const p=document.querySelector('#msgs .th-newpill').getBoundingClientRect(),m=document.getElementById('msgs').getBoundingClientRect(),f=document.getElementById('form').getBoundingClientRect();return p.bottom<=m.bottom+1&&p.bottom<=f.top&&p.top>=m.top&&p.height<34})()`));
 await A.clickOn('#msgs .th-newpill');await wait(300);
 const after=await ev(`(()=>{const m=document.getElementById('msgs'),a=[...m.querySelectorAll('.m.th-ans')].pop(),ar=a.getBoundingClientRect(),mr=m.getBoundingClientRect();return {gone:document.querySelector('#msgs .th-newpill').hidden,top:ar.top-mr.top,whole:ar.top>=mr.top-1&&ar.bottom<=mr.bottom+1}})()`);
 check("the pill jumps down to the reply's start (or the whole reply) and goes",after.gone&&after.top>=-1&&(after.top<=24||after.whole),after);
 /* …and the same for a reply from another session, picked up by the 5-second check */
 await ev(`document.getElementById('msgs').scrollTop=0;true`);await wait(150);
 await api("POST",`/pages/${p1}/chat`,{text:"LIST from elsewhere",scene_version:1,image:"data:image/png;base64,AAAA",texts:["Budget"]});
 await until(()=>ev(`document.querySelectorAll('#msgs .m.th-ans').length`).then(n=>n>=5),12000);await wait(300);
 const sp2=await ev(`({st:document.getElementById('msgs').scrollTop,pill:!document.querySelector('#msgs .th-newpill').hidden})`);
 check("another session's reply while scrolled up: view stays, pill shows",sp2.st===0&&sp2.pill,sp2);
 await ev(`(()=>{const m=document.getElementById('msgs');m.scrollTop=m.scrollHeight;return true})()`);await wait(300);
 check("scrolling down to it clears the pill",await ev(`document.querySelector('#msgs .th-newpill').hidden`));

 /* 5. phone width */
 await A.emulate({width:390,height:844,dpr:2,mobile:true});await wait(700);
 await ev(`document.getElementById('q').focus();true`);await wait(400);
 check("phone: the open dock shows the conversation",await ev(`document.getElementById('dock').classList.contains('open')&&getComputedStyle(document.getElementById('msgs')).display==='flex'`));
 await fitCase("phone width",6);

 /* 6. other tabs keep the dock exactly as it was */
 await A.emulate({width:1280,height:900,dpr:1,mobile:false});await wait(500);
 await A.clickOn('#tabs .tab[data-id="cal"]');await wait(700);
 const cal=await ev(`({rows:getComputedStyle(document.getElementById('dock')).gridTemplateRows.split(' ').length,mh:getComputedStyle(document.getElementById('msgs')).minHeight,pill:!!document.querySelector('#msgs .th-newpill'),ans:!!document.querySelector('#msgs .th-ans'),ph:document.getElementById('q').placeholder})`);
 check("Calendar: none of this tab's dock rules or turns",cal.mh==="auto"&&!cal.pill&&!cal.ans&&cal.ph==="Add a plan, or change the page",cal);
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
 await A.clickOn('[data-thought]');await wait(1200);
 await A.shot(SP+"/thought-dock-desk.png");
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
