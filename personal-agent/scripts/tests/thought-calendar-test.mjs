import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-cal1";rmSync(pa,{recursive:true,force:true});
/* LOCAL dev store only: a Calendar history (the fixture state) and a fresh Train of Thought. */
execFileSync(W,["d1","execute","personal-agent-db","--local","--persist-to",SP+"/wr","--file",SP+"/state.sql"],{cwd:SP+"/dev",stdio:"ignore"});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
const b1=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const p1=t.pages[0].id;
 await api("POST",`/pages/${p1}/chat`,{text:"Thought question",scene_version:1,image:"data:image/png;base64,AAAA",texts:["Budget"]});
 const A=await b1.page("about:blank");await A.emulate({width:1280,height:900,dpr:1,mobile:false});
 const ev=e=>A.eval(e);
 await A.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);
 /* The device as it was after the last change: one shared size, dragged to the smallest, and Calendar open. */
 await ev(`localStorage.setItem('shsf-dockh','120');localStorage.setItem('shsf-dockc','0');localStorage.removeItem('shsf-dock-split');localStorage.setItem('shsf-thought','0');true`);
 await A.goto(`${B}/`);await wait(2500);
 await ev(`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
 /* What a person sees: the dock, and whether the last turns are in view inside it. */
 const cal=()=>ev(`JSON.stringify((()=>{const m=document.getElementById('msgs'),mr=m.getBoundingClientRect(),d=document.getElementById('dock');const all=[...m.querySelectorAll('.m')];const vis=x=>{const r=x.getBoundingClientRect();return r.bottom>mr.top+1&&r.top<mr.bottom-1};const pair=[...m.querySelectorAll('.pair')].pop();const pr=pair&&pair.getBoundingClientRect();
  return {tab:document.body.dataset.tab,thought:document.body.classList.contains('thought-open'),n:all.length,visible:all.filter(vis).length,pairSeen:!!pr&&pr.top>=mr.top-1&&pr.bottom<=mr.bottom+1,soon:!!m.querySelector('.m:last-child .soon'),dock:Math.round(d.getBoundingClientRect().height),down:d.classList.contains('down'),ph:document.getElementById('q').placeholder,thoughtTurns:!!m.querySelector('.th-turn,.th-ans'),last:(all[all.length-1]||{}).textContent||'',lastSeen:(()=>{const x=all[all.length-1];if(!x)return false;const r=x.getBoundingClientRect();return r.top>=mr.top-1&&r.bottom<=mr.bottom+1})()}})())`).then(JSON.parse);

 let c=await cal();
 check("Calendar after a reload: the earlier conversation shows",c.tab==="calendar"&&!c.thought&&c.n>=27&&c.visible>=2,c);
 check("Calendar after a reload: the cat and raccoon reply shows, whole",c.pairSeen&&c.soon,c);
 check("Calendar dock back at its own default size, not the size dragged on Train of Thought",c.dock>=190&&c.dock<=300,c);
 check("the old shared size moved to Train of Thought, once",(await ev(`localStorage.getItem('shsf-dockh-thought')`))==="120"&&(await ev(`localStorage.getItem('shsf-dock-split')`))==="1");

 await ev(`(()=>{const q=document.getElementById('q');q.value='hi';document.getElementById('form').requestSubmit();return true})()`);await wait(1500);
 c=await cal();
 check("sending hi on Calendar gets the shared model's answer, with Calendar's tools, in view",/^Stub answer to "hi" · tools \d+ · tab Calendar/.test(c.last)&&!/tools 0/.test(c.last)&&c.lastSeen&&!c.soon,c);
 const calDock=c.dock,calN=c.n;

 /* Calendar -> Train of Thought */
 await A.clickOn('[data-thought]');
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('#msgs .th-turn')`),20000);await wait(800);
 c=await cal();
 check("Train of Thought shows the open page's own chat",c.thought&&c.thoughtTurns&&!c.pairSeen&&c.ph==="Ask about this page"&&await ev(`/Thought question/.test(document.getElementById('msgs').textContent)&&!/getting closer soon/.test(document.getElementById('msgs').textContent)`),c);
 check("Train of Thought keeps its own dock size",c.dock===120,c);
 const g=await A.at('#grip');await A.drag(g,{x:g.x,y:g.y-200});await wait(500);
 const tDock=(await cal()).dock;
 await A.clickOn('#grip');await wait(400);
 check("resizing and folding on Train of Thought",tDock>300&&(await cal()).down,[tDock,await cal()]);

 /* -> Calendar */
 await A.clickOn('#tabs .tab[data-id="cal"]');await wait(1000);
 c=await cal();
 check("back on Calendar: Calendar's own dock, same size, not folded",!c.thought&&c.dock===calDock&&!c.down,[c,calDock]);
 check("back on Calendar: the same conversation and the model's last answer",c.n===calN&&c.lastSeen&&/^Stub answer to "hi"/.test(c.last)&&!c.thoughtTurns&&c.ph==="Add a plan, or change the page",c);
 await ev(`(()=>{const q=document.getElementById('q');q.value='hi';document.getElementById('form').requestSubmit();return true})()`);await wait(1500);
 c=await cal();
 check("back on Calendar: hi still gets the shared model's answer",c.n===Math.min(30,calN+2)&&c.lastSeen&&/^Stub answer to "hi" · tools \d+ · tab Calendar/.test(c.last),c);

 /* reloads */
 await A.goto(`${B}/`);await wait(2500);
 c=await cal();
 check("reload on Calendar: own size, conversation and the last answer in view",!c.thought&&c.dock===calDock&&c.n===Math.min(30,calN+2)&&c.lastSeen&&/^Stub answer to "hi"/.test(c.last),c);
 await A.clickOn('[data-thought]');await wait(2500);
 c=await cal();
 check("Train of Thought again: its own folded dock, as left",c.thought&&c.down,c);
 await A.goto(`${B}/`);await until(()=>ev(`document.body.classList.contains('thought-open')`),15000);await wait(2000);
 check("reload while Train of Thought was open: its own dock",(await cal()).down,await cal());
 await ev(`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
 await A.clickOn('#tabs .tab[data-id="cal"]');await wait(1000);
 c=await cal();
 check("then Calendar: Calendar's own dock and conversation",!c.thought&&!c.down&&c.dock===calDock&&c.lastSeen&&/^Stub answer to "hi"/.test(c.last),c);
 check("no page errors",(await ev(`JSON.stringify(window.__errs||null)`))==="[]",await ev(`JSON.stringify(window.__errs||null)`));
 await A.shot(SP+"/calendar-dock.png");
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
