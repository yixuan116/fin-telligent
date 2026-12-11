import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN,B="http://127.0.0.1:8799",wait=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{await fetch(B+"/");break}catch{await wait(500)}}
// seed: one highlight this month, so the ticker has something to show on Calendar
const ck=(await fetch(`${B}/join?t=ADMINTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const d=new Date(),dk=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-15`;
const st={canvases:[{id:"cal",name:"Calendar",type:"calendar"}],active:"cal",events:[{id:1,date:dk,time:null,tmode:"none",title:"Test highlight",big:true}],msgs:[],seq:10,settings:{ticker:true}};
const me=await (await fetch(B+"/api/state",{headers:{cookie:ck}})).json();
const put=await fetch(B+"/api/state",{method:"PUT",headers:{cookie:ck,"content-type":"application/json"},body:JSON.stringify({state:st,baseUpdatedAt:me.updatedAt||0,owner:me.userId})});
if(false)await fetch(B+"/api/pipeline/import",{method:"POST",headers:{cookie:ck,"content-type":"application/json"},body:JSON.stringify({people:[{full_name:"Dana Lee",company:"Acme",title:"VP Finance"}],posts:[{full_name:"Dana Lee",company:"Acme",hiring_for:"FP&A Manager",source_screenshot:"t1"}]})});
let ok=0,bad=0;const check=(n,c)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n)};
check("seed state",put.ok);
const prof=SP+"/chrome-ticker";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,900"});
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(2000);
 const vis=()=>p.eval(`getComputedStyle(document.querySelector('#ticker')).display!=='none'&&document.querySelector('#ticker').offsetHeight>0`);
 const txt=()=>p.eval(`document.querySelector('#track').textContent.includes('Test highlight')`);
 check("Calendar: ticker shows the highlight",await vis()&&await txt());
 await p.shot(SP+"/tk-calendar.png",{x:0,y:0,width:1300,height:200});
 await p.eval(`document.querySelector('[data-pipe]').click();true`);await wait(800);
 check("Pipeline: ticker hidden",!(await vis()));
 check("Pipeline: content renders",await p.eval(`document.querySelectorAll('.pt tbody tr').length>0`));
 await p.eval(`document.querySelector('[data-pp=view][data-v=org]').click();true`);await wait(600);
 check("Pipeline org chart: ticker hidden",!(await vis())&&await p.eval(`document.querySelectorAll('.oc').length>0`));
 await p.shot(SP+"/tk-pipeline.png",{x:0,y:0,width:1300,height:200});
 await p.goto(`${B}/`);await wait(1800);
 check("reload on Pipeline: still hidden",!(await vis())&&await p.eval(`!!document.querySelector('[data-pipe][aria-selected=true]')`));
 await p.eval(`document.querySelector('#tabs .tab[data-id=cal]').click();true`);await wait(600);
 check("back on Calendar: ticker back, unchanged",await vis()&&await txt()&&await p.eval(`!document.body.classList.contains('pipe-open')`));
 check("Calendar month grid renders",await p.eval(`getComputedStyle(document.querySelector('#pipe-canvas')).display==='none'&&getComputedStyle(document.querySelector('#canvas')).display!=='none'&&document.querySelectorAll('#canvas .day').length>=28`));
 check("state untouched by Pipeline",await p.eval(`window.__s=null;fetch('/api/state').then(r=>r.json()).then(d=>{window.__s=JSON.stringify(d.state.events)});true`)&&(await wait(500),await p.eval(`window.__s`)).includes("Test highlight"));
}finally{await b.close();rmSync(prof,{recursive:true,force:true})}
// Alex: no tab, ticker as normal
const prof2=SP+"/chrome-ticker-alex";rmSync(prof2,{recursive:true,force:true});
const b2=await launch(prof2);
try{const p=await b2.page("about:blank");await p.goto(`${B}/join?t=ALEXTOKEN`);await wait(2000);
 check("Alex: no Pipeline tab, ticker visible",await p.eval(`!document.querySelector('[data-pipe]')&&getComputedStyle(document.querySelector('#ticker')).display!=='none'`));
}finally{await b2.close();rmSync(prof2,{recursive:true,force:true})}
console.log(`${ok} passed, ${bad} failed`);
