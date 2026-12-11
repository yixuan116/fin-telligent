import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-sa",pb=SP+"/chrome-prof-sb";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
const canvasBox=ev=>ev(`(()=>{const r=document.querySelector('#thought-canvas canvas.interactive').getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
async function stroke(p,box,dx,dy){const x0=box.x+box.w*dx,y0=box.y+box.h*dy;
 await p.mouse("mouseMoved",x0,y0,{buttons:0});await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
 for(let i=1;i<=12;i++){await p.mouse("mouseMoved",x0+i*9,y0+Math.sin(i/2)*18,{buttons:1});await wait(12)}
 await p.mouse("mouseReleased",x0+108,y0,{buttons:0,clickCount:1});}
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 /* two topics: the default one, and a second with a page of its own */
 const [,t0]=await api("GET","/tree");const T1=t0.topics[0].id,P1=t0.pages[0].id;
 const [,nt]=await api("POST","/topics");const T2=nt.topic.id;await api("PATCH",`/topics/${T2}`,{title:"Second"});
 await api("POST",`/topics/${T2}/pages`);
 const setup=async(b)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
  await ev(`localStorage.setItem('shsf-thought-list','1');localStorage.setItem('shsf-thought-shut','[]');localStorage.removeItem('shsf-thought-page');true`);
  await p.goto(`${B}/`);await wait(1500);await ev(errs);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page.th-on')`),20000);await wait(1200);
  return [p,ev]};
 const [A,evA]=await setup(b1),[Bp,evB]=await setup(b2);
 const onB=()=>evB(`document.querySelector('.th-page.th-on')?.dataset.page`);
 check("both sessions open on the first page",await evA(`document.querySelector('.th-page.th-on')?.dataset.page`)===String(P1)&&await onB()===String(P1));
 /* B folds the second topic; that must stay folded */
 await Bp.clickOn(`[data-caret="${T2}"]`);await wait(300);
 const folded=()=>evB(`document.querySelector('[data-caret="${T2}"]').getAttribute('aria-expanded')==='false'&&document.querySelector('[data-caret="${T1}"]').getAttribute('aria-expanded')==='true'`);
 check("B: second topic folded, first open",await folded());

 /* 1. autosave about a second after the pen lifts */
 const live=async()=>(await api("GET",`/pages/${P1}`))[1].scene.elements.filter(e=>!e.isDeleted).length;
 const n0=await live();const boxA=await canvasBox(evA);
 await stroke(A,boxA,0.3,0.4);const tl=Date.now();
 let saved=-1;while(Date.now()-tl<4000){if((await live())>n0){saved=Date.now()-tl;break}await wait(60)}
 check("a stroke saves about 1 s after the pen lifts (0.7 to 1.8 s)",saved>=700&&saved<=1800,saved);

 /* 2. A adds a page: B sees it without a reload, stays where it was */
 const pagesB=()=>evB(`[...document.querySelectorAll('.th-page')].map(b=>b.dataset.page+':'+b.textContent)`);
 await A.clickOn(`[data-add-page="${T1}"]`);await wait(600);
 const NP=Number(await evA(`document.querySelector('.th-page.th-on')?.dataset.page`));
 check("A: new page created and opened",NP>0&&NP!==P1,NP);
 let tB=await until(async()=>(await pagesB()).some(x=>x.startsWith(NP+":")),11000);
 check("B: the new page appears within ~10 s, no reload",tB>=0&&tB<=10500,{tB,list:await pagesB()});
 check("B: still on its own page, second topic still folded",await onB()===String(P1)&&await folded());

 /* 3. B is typing a rename while A renames the new page: B is not interrupted */
 await Bp.clickOn(`[data-rename="topic:${T2}"]`);await wait(300);
 await evB(`(()=>{const i=document.querySelector('.th-name');i.value='Half typ';return true})()`);
 await A.clickOn(`[data-page="${NP}"]`);await wait(300);
 await evA(`(()=>{const i=document.querySelector('.th-name');i.value='Renamed elsewhere';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true})()`);await wait(500);
 const [,trA]=await api("GET","/tree");
 check("A: page renamed on the server",trA.pages.find(p=>p.id===NP)?.title==="Renamed elsewhere",trA.pages.map(p=>p.title));
 await wait(11000);
 check("B: the rename being typed is untouched (box, text, focus)",await evB(`(()=>{const i=document.querySelector('.th-name');return !!i&&i.value==='Half typ'&&document.activeElement===i})()`));
 await evB(`(()=>{const i=document.querySelector('.th-name');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));return true})()`);await wait(400);
 check("B: after the rename box closes, the list shows A's new title",(await pagesB()).includes(NP+":Renamed elsewhere"),await pagesB());
 /* and one more rename while B is idle */
 await A.clickOn(`[data-page="${NP}"]`);await wait(300);
 await evA(`(()=>{const i=document.querySelector('.th-name');i.value='Renamed twice';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return true})()`);
 tB=await until(async()=>(await pagesB()).includes(NP+":Renamed twice"),11000);
 check("B: a rename shows within ~10 s, no reload",tB>=0&&tB<=10500,{tB,list:await pagesB()});

 /* 4. A deletes it: gone from B's list; B's page and folds unchanged */
 await A.clickOn(`[data-page="${NP}"]`);await wait(300);
 await A.clickOn('.th-del');await wait(200);await A.clickOn('.th-del');await wait(800);
 tB=await until(async()=>!(await pagesB()).some(x=>x.startsWith(NP+":")),11000);
 check("B: the deleted page disappears within ~10 s",tB>=0&&tB<=10500,{tB,list:await pagesB()});
 check("B: still on its own page, second topic still folded, first open",await onB()===String(P1)&&await folded());

 /* 5. A deletes the page B has open: B keeps showing it until it switches */
 const inkB=()=>evB(`(()=>{const c=document.querySelector('#thought-canvas canvas.static');const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i+3]>200&&d[i]<90&&d[i+1]<90&&d[i+2]<90)n++;return n})()`);
 const ink0=await inkB();
 const [ds]=await api("DELETE",`/pages/${P1}`);
 tB=await until(async()=>!(await pagesB()).some(x=>x.startsWith(P1+":")),11000);
 check("B: its open page, deleted elsewhere, leaves the list",ds===200&&tB>=0,{ds,tB});
 await wait(5500);
 check("B: the deleted page is still shown, drawing and all",ink0>30&&await inkB()>=ink0-5&&(await evB(`localStorage.getItem("shsf-thought-page")`)||"").endsWith(":"+P1),{ink0,ink:await inkB()});
 /* B switches away: to a page in the folded topic, by unfolding it */
 await Bp.clickOn(`[data-caret="${T2}"]`);await wait(300);
 const P2=Number(await evB(`document.querySelector('[data-caret="${T2}"]').closest('.th-topic').querySelector('.th-page').dataset.page`));
 await Bp.clickOn(`[data-page="${P2}"]`);await wait(1500);
 check("B: switching away opens the other page",await onB()===String(P2));
 check("no page errors",(await evA(`window.__errs`)).length===0&&(await evB(`window.__errs`)).length===0,[await evA(`window.__errs`),await evB(`window.__errs`)]);
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
