import { launch } from "../cdp.mjs";
import { rmSync, readFileSync, writeFileSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const prof=SP+"/chrome-prof-l";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
const grp=i=>`.agrp:nth-of-type(${i+1})`;
const lines=i=>ev(p,`[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('.tk span').length`);
const texts=i=>ev(p,`[...[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('.tk span')].map(s=>s.textContent)`);
const heads=i=>ev(p,`[...[...document.querySelectorAll('.agrp')][${i}].querySelectorAll('h4')].map(s=>s.textContent)`);
let p;
try{
 p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`localStorage.setItem('shsf-pipe','0');localStorage.removeItem('shsf-tagent-shut');['shsf-tgroup','shsf-tsort','shsf-tfirst'].forEach(k=>localStorage.removeItem(k));true`);
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 const st=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state)`);
 const old=st.tasks.launch.filter(t=>!t.agent), ss=st.tasks.launch.filter(t=>t.agent==="🏹 Sweet Spot");
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700);
 check("three agent groups, in order",JSON.stringify(await ev(p,`[...document.querySelectorAll('.agrp .agn')].map(x=>x.textContent)`))===JSON.stringify(["📅 A&Y Calendar","🏹 Sweet Spot","🚂 Train of Thought"]));
 check("Train of Thought: one section, 8 to do then 6 done",JSON.stringify(await heads(2))===JSON.stringify(["Build with Claude Code"])&&(await ev(p,`[...document.querySelectorAll('.agrp')][2].querySelectorAll('.tk:not(.done)').length`))===8&&(await ev(p,`[...document.querySelectorAll('.agrp')][2].querySelectorAll('.tk.done').length`))===6&&(await ev(p,`[...document.querySelectorAll('.agrp')][2].querySelector('.agc').textContent`))==='6 of 14 done');
 check("Train of Thought done dates: Dec 8 once, Dec 9 five times",JSON.stringify(await ev(p,`[...[...document.querySelectorAll('.agrp')][2].querySelectorAll('.tk.done .dd')].map(d=>d.textContent).sort()`))===JSON.stringify(["Dec 8","Dec 9","Dec 9","Dec 9","Dec 9","Dec 9"]));
 check("each group has its own bar and count",await ev(p,`(()=>{const g=[...document.querySelectorAll('.agrp')];return g.length===3&&g.every(x=>x.querySelector('.prog i'))&&g[0].querySelector('.agc').textContent==='${old.filter(t=>t.done).length} of ${old.length} done'&&g[1].querySelector('.agc').textContent==='6 of 10 done'&&g[1].querySelector('.prog i').style.width==='60%'})()`));
 check("Calendar group holds every existing item",(await lines(0))===old.length&&old.length===39,await lines(0));
 const secOld=[...new Set(old.map(t=>t.group||''))].filter(Boolean);
 check("Calendar group sections as before",JSON.stringify(await heads(0))===JSON.stringify(secOld),await heads(0));
 check("Sweet Spot: one section, 4 to do first then 6 done",JSON.stringify(await heads(1))===JSON.stringify(["Build with Claude Code"])&&(await texts(1))[0]==="Work email (multiple per person) and one row per person"&&(await ev(p,`[...document.querySelectorAll('.agrp')][1].querySelectorAll('.tk.done').length`))===6);
 check("done items dated Dec 8",await ev(p,`[...[...document.querySelectorAll('.agrp')][1].querySelectorAll('.tk.done .dd')].every(d=>d.textContent==='Dec 8')`));
 await p.shot(SP+"/launch-groups.png");
 // toggles inside each group
 await p.clickOn('[data-tg=status]');await wait(300);
 check("Status works in each group",JSON.stringify(await heads(0))==='["To do","Done"]'&&JSON.stringify(await heads(1))==='["To do","Done"]');
 await p.clickOn('[data-tf=done]');await wait(300);
 check("Done first works in each group",JSON.stringify(await heads(1))==='["Done","To do"]'&&JSON.stringify(await heads(0))==='["Done","To do"]');
 await p.clickOn('[data-tg=section]');await wait(300);
 const n1=await texts(1);
 await p.clickOn('[data-ts=oldest]');await wait(300);
 const o1=await texts(1);
 check("Oldest reverses within the group",JSON.stringify(o1)!==JSON.stringify(n1)&&o1.length===10,{n1,o1});
 await p.clickOn('[data-ts=newest]');await wait(200);await p.clickOn('[data-tf=todo]');await wait(200);
 // collapse
 await p.clickOn('.agrp [data-agt="0"]');await wait(300);
 check("group collapses",await ev(p,`(()=>{const g=document.querySelectorAll('.agrp');return g[0].classList.contains('agshut')&&!g[0].querySelector('.tk')&&g[1].querySelectorAll('.tk').length===10&&g[0].querySelector('.agh').getAttribute('aria-expanded')==='false'})()`));
 await p.goto(`${B}/`);await wait(1800);await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
 check("collapsed state remembered on reload",await ev(p,`document.querySelectorAll('.agrp')[0].classList.contains('agshut')&&!document.querySelectorAll('.agrp')[1].classList.contains('agshut')`));
 await p.clickOn('.agrp [data-agt="0"]');await wait(300);
 check("reopens",(await lines(0))===39);
 // add in Sweet Spot group, then in Calendar group
 await p.clickOn('.addtk[data-agent="1"]');await ev(p,`document.activeElement.value='zz test ss';true`);await p.key("Enter");await wait(500);
 await p.clickOn('.addtk[data-agent="0"]');await ev(p,`document.activeElement.value='zz test cal';true`);await p.key("Enter");await wait(2500);
 let s2=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.tasks.launch)`);
 const a=s2.find(t=>t.text==='zz test ss'),c=s2.find(t=>t.text==='zz test cal');
 check("+ Task in a group lands in that group",a&&a.agent==="🏹 Sweet Spot"&&c&&!('agent' in c)&&(await texts(1)).includes('zz test ss')&&(await texts(0)).includes('zz test cal'),{a,c});
 // tick one in Sweet Spot, then undo
 await ev(p,`window.confirm=()=>true;true`);
 for(const id of [a.id,c.id]){await p.clickOn(`[data-rmtk="${id}"]`);await wait(400);}
 await wait(2500);
 s2=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.tasks.launch)`);
 check("test items removed again, 63 left",s2.length===63&&!s2.some(t=>/^zz test/.test(t.text)),s2.length);
 // other canvases
 await p.clickOn('#tabs .tab[data-id="c1795812602618608"]');await wait(600);
 check("Key Materials page unaffected",await ev(p,`!!document.querySelector('#canvas .page')&&!document.querySelector('.agrp')`));
 await p.clickOn('#tabs .tab[data-id="cal"]');await wait(600);
 check("Calendar renders",await ev(p,`document.querySelectorAll('#canvas .day').length>=28`));
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(500);
 await p.emulate({width:390,height:844});await wait(500);
 check("phone: no sideways overflow",await ev(p,`document.documentElement.scrollWidth<=390`));
 await p.shot(SP+"/launch-phone.png");
 // folded groups as cards, in a grid that reflows with the width. Two empty groups are added
 // to this LOCAL test state for the run, so five groups can show one row, then 3 + 2.
 const putState=async f=>ev(p,`(async()=>{const g=await (await fetch('/api/state')).json();const s=g.state;(${f})(s);const r=await fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({state:s,baseUpdatedAt:g.updatedAt,owner:g.userId})});return r.status})()`);
 const agents0=(await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.canvases.find(c=>c.id==='launch').agents)`));
 check("test groups added",(await putState(`s=>{s.canvases.find(c=>c.id==='launch').agents.push('🧪 Test four','🧪 Test five')}`))===200);
 await ev(p,`localStorage.setItem('shsf-tagent-shut',JSON.stringify(Object.fromEntries([0,1,2,3,4].map(i=>['launch|'+i,true]))));true`);
 const cards=()=>ev(p,`(()=>{const g=document.querySelector('.aggrid'),gr=g.getBoundingClientRect();const c=[...g.querySelectorAll('.agrp')].map(x=>{const r=x.getBoundingClientRect();return {shut:x.classList.contains('agshut'),top:Math.round(r.top),bottom:Math.round(r.bottom),left:Math.round(r.left),w:Math.round(r.width),tk:x.querySelectorAll('.tk').length,name:x.querySelector('.agn').textContent,count:x.querySelector('.agc').textContent,bar:!!x.querySelector('.prog i'),barColor:getComputedStyle(x.querySelector('.prog i')).backgroundColor}});return {gw:Math.round(gr.width),gl:Math.round(gr.left),c,sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,canvasOver:(()=>{const v=document.getElementById('canvas');return v.scrollWidth>v.clientWidth})()}})()`);
 const rows=c=>new Set(c.c.filter(x=>x.shut).map(x=>x.top)).size;
 const at=async(w,h,mobile)=>{await p.emulate({width:w,height:h,dpr:mobile?2:1,mobile});await p.goto(`${B}/`);await wait(1600);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700);return cards()};
 let k=await at(1440,900,false);
 check("1440px: five folded groups, each a card with name, bar and count",k.c.length===5&&k.c.every(x=>x.shut&&x.bar&&x.tk===0&&/^\d+ of \d+ done$/.test(x.count))&&k.c[0].name==="📅 A&Y Calendar",k);
 check("1440px: all groups fit in one row",rows(k)===1,k);
 check("1440px: the bar keeps the page's blue",k.c.every(x=>x.barColor===k.c[0].barColor)&&(await ev(p,`(()=>{const d=document.createElement('i');d.style.color='var(--blue)';document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c})()`))===k.c[0].barColor,k.c[0].barColor);
 check("1440px: toggles and overall count as they were",await ev(p,`!!document.querySelector('.tasks [data-tg=section]')&&!!document.querySelector('.tasks [data-tf=todo]')&&!!document.querySelector('.tasks [data-ts=newest]')&&/^[0-9]+ of [0-9]+ done$/.test(document.querySelector('.tasks > .pc').textContent)`));
 await p.shot(SP+"/launch-cards-1440.png");
 k=await at(900,900,false);
 check("900px: the cards wrap, 3 then 2",rows(k)===2&&k.c.filter(x=>x.top===k.c[0].top).length===3,k);
 check("900px: nothing overflows",k.sw<=k.cw&&!k.canvasOver,k);
 k=await at(390,844,true);
 check("390px: one card per row, full width",rows(k)===5&&k.c.every(x=>x.w===k.gw),k);
 check("390px: nothing overflows sideways",k.sw<=390&&!k.canvasOver,k);
 await p.shot(SP+"/launch-cards-390.png");
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(400);
 await p.clickOn('.agrp [data-agt="2"]');await wait(500);k=await cards();
 const open=k.c[2],rest=k.c.filter((_,i)=>i!==2);
 check("a click on a card opens its items",!open.shut&&open.tk===14&&open.name==="🚂 Train of Thought",open);
 check("the open group spans the full width, below the cards",open.w===k.gw&&open.left===k.gl&&open.top>=Math.max(...rest.map(x=>x.bottom)),k);
 check("the other groups stay cards",rest.every(x=>x.shut&&x.tk===0)&&rows({c:rest})===1,rest);
 await p.shot(SP+"/launch-cards-open.png");
 await p.clickOn('.agrp [data-agt="2"]');await wait(500);k=await cards();
 check("a second click folds it back to a card",k.c.every(x=>x.shut&&x.tk===0)&&rows(k)===1,k);
 check("test groups removed, the list as before",(await putState(`s=>{s.canvases.find(c=>c.id==='launch').agents=${JSON.stringify(agents0)}}`))===200&&(await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>JSON.stringify(d.state.canvases.find(c=>c.id==='launch').agents)+'|'+d.state.tasks.launch.length)`))===JSON.stringify(agents0)+'|63');
 // a creative highlight: ⭐ on an item, a muted toggle beside Remove, the count under the title.
 // The item is added to this LOCAL test state for the run and removed again.
 const SNAME="Launch groups as cards, reflowing with window width";
 const sline=()=>ev(p,`(()=>{const l=[...document.querySelectorAll('.agrp')][0].querySelectorAll('.tk');const x=[...l].find(e=>e.querySelector('span').textContent.startsWith(${JSON.stringify(SNAME)}));if(!x)return null;const b=x.querySelector('.st');return {text:x.querySelector('span').textContent,star:!!x.querySelector('.sm'),pressed:b&&b.getAttribute('aria-pressed'),glyph:b&&b.textContent,op:b&&getComputedStyle(b).opacity,id:b&&b.dataset.sttk,next:b&&b.nextElementSibling&&b.nextElementSibling.classList.contains('x'),color:b&&getComputedStyle(b).color}})()`);
 const pc=()=>ev(p,`document.querySelector('.tasks > .pc').textContent`);
 const savedStar=()=>ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>{const t=d.state.tasks.launch.find(t=>t.text===${JSON.stringify(SNAME)});return t?('star' in t?t.star:'none'):'missing'})`);
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await p.goto(`${B}/`);await wait(1600);
 await ev(p,`localStorage.setItem('shsf-tagent-shut','{}');true`);await p.goto(`${B}/`);await wait(1600);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700);
 await p.clickOn('.addtk[data-agent="0"]');await ev(p,`document.activeElement.value=${JSON.stringify(SNAME)};true`);await p.key("Enter");await wait(600);
 let sl=await sline();
 check("star: off by default, a muted toggle next to Remove",sl&&!sl.star&&sl.pressed==="false"&&sl.glyph==="☆"&&sl.next&&!/⭐/.test(await pc()),sl);
 check("star: on a computer the toggle shows only on hover",await ev(p,`(()=>{const o=[...document.querySelectorAll('.tk:not(:hover) .st')];return o.length>30&&o.every(b=>getComputedStyle(b).opacity==='0')})()`));
 check("star: toggle in the page's muted colour",sl.color===(await ev(p,`(()=>{const d=document.createElement('i');d.style.color='var(--soft)';document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c})()`)),sl.color);
 await p.clickOn(`[data-sttk="${sl.id}"]`);await wait(400);sl=await sline();
 check("star: a click marks it, ⭐ after the text",sl.star&&sl.text===SNAME+"⭐"&&sl.pressed==="true"&&sl.glyph==="★",sl);
 check("star: the count line shows ⭐ 1",/^\d+ of \d+ done · ⭐ 1$/.test(await pc()),await pc());
 const agcs=()=>ev(p,`[...document.querySelectorAll('.agrp .agc')].map(x=>x.textContent)`);
 check("star: the open group's count shows ⭐ 1 right away, the others nothing",await (async()=>{const c=await agcs();return /^\d+ of \d+ done · ⭐ 1$/.test(c[0])&&c.slice(1).every(x=>!/⭐/.test(x))})(),await agcs());
 await wait(2500);
 check("star: saved as star true",(await savedStar())===true);
 await p.goto(`${B}/`);await wait(1800);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700);
 sl=await sline();
 check("star: survives a reload",sl&&sl.star&&sl.pressed==="true"&&/ · ⭐ 1$/.test(await pc()),[sl,await pc()]);
 await p.clickOn('.agrp [data-agt="0"]');await wait(400);
 const fold=()=>ev(p,`(()=>{const g=[...document.querySelectorAll('.agrp')];return {shut:g.map(x=>x.classList.contains('agshut')),c:g.map(x=>x.querySelector('.agc').textContent),h:g.map(x=>Math.round(x.getBoundingClientRect().height)),lh:g.map(x=>{const e=x.querySelector('.agc');return Math.round(e.getBoundingClientRect().height/parseFloat(getComputedStyle(e).lineHeight||16))}),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,over:(()=>{const v=document.getElementById('canvas');return v.scrollWidth>v.clientWidth})(),cardOver:g.some(x=>x.scrollWidth>x.clientWidth+1),pc:document.querySelector('.tasks > .pc').textContent}})()`);
 const starSum=k=>k.c.reduce((a,x)=>a+(+(x.match(/⭐ (\d+)/)||[0,0])[1]),0);
 const totalStars=k=>+(k.pc.match(/⭐ (\d+)/)||[0,0])[1];
 await ev(p,`localStorage.setItem('shsf-tagent-shut',JSON.stringify({'launch|0':1,'launch|1':1,'launch|2':1}));true`);await p.goto(`${B}/`);await wait(1600);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);
 if(!(await ev(p,`!!document.querySelector('.agrp')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700)}
 let fk=await fold();
 check("star card: the folded Calendar card shows ⭐ 1 after its count",fk.shut.every(Boolean)&&/^\d+ of \d+ done · ⭐ 1$/.test(fk.c[0]),fk);
 check("star card: a folded group with no star shows no star",fk.c.slice(1).every(x=>/^\d+ of \d+ done$/.test(x)),fk);
 check("star card: the card counts add up to the total under the title",starSum(fk)===totalStars(fk)&&totalStars(fk)===1,fk);
 check("star card: the count stays on one line, cards keep one height",fk.lh.every(n=>n===1)&&fk.h.every(h=>h===fk.h[0]),fk);
 check("star card: 1440px, nothing overflows",fk.sw<=fk.cw&&!fk.over&&!fk.cardOver,fk);
 await p.shot((process.env.PA_SHOTS||SP)+"/launch-star-cards-1440.png");
 await p.emulate({width:390,height:844});await wait(500);fk=await fold();
 check("star card: 390px, ⭐ 1 on the folded card, one line, nothing overflows",/ · ⭐ 1$/.test(fk.c[0])&&fk.lh[0]===1&&fk.sw<=390&&!fk.over&&!fk.cardOver,fk);
 await p.shot((process.env.PA_SHOTS||SP)+"/launch-star-cards-390.png");
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(400);
 await ev(p,`localStorage.setItem('shsf-tagent-shut','{}');true`);await p.goto(`${B}/`);await wait(1600);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);
 if(!(await ev(p,`!!document.querySelector('.agrp:not(.agshut)')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700)}
 await p.emulate({width:390,height:844});await wait(500);
 sl=await sline();
 check("phone: the star toggle shows without hover",sl&&sl.op==="1",sl);
 check("phone: nothing overflows sideways",await ev(p,`document.documentElement.scrollWidth<=390`));
 await p.shot(SP+"/launch-star-phone.png");
 await p.emulate({width:1440,height:900,dpr:1,mobile:false});await wait(400);
 await p.clickOn(`[data-sttk="${sl.id}"]`);await wait(400);sl=await sline();
 check("star: a second click takes it off",!sl.star&&sl.text===SNAME&&sl.pressed==="false"&&!/⭐/.test(await pc()),[sl,await pc()]);
 check("star: the group's count drops the ⭐ right away",(await agcs()).every(x=>!/⭐/.test(x)),await agcs());
 await wait(2500);
 await p.goto(`${B}/`);await wait(1800);await ev(p,`window.__errs=window.__errs||[];addEventListener('error',e=>__errs.push(e.message));true`);await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700);
 check("star: off survives a reload, the field taken away",!(await sline()).star&&(await savedStar())==='none');
 await p.clickOn(`[data-rmtk="${sl.id}"]`);await wait(2800);
 check("star: test item removed, 63 left, no star anywhere",(await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.tasks.launch.length+'|'+d.state.tasks.launch.filter(t=>'star' in t).length)`))==='63|0');
 /* ---- a group's name linked to a tab ----
    The 🪄 group points at the 🪄 tab (agentTabs), so it reads the tab's
    label as the bar has it; Train of Thought points at a tab that is not
    there and keeps its stored name; Sweet Spot has no link at all. */
 {
  const cur=await ev(p,`fetch('/api/state').then(r=>r.json())`);
  const st=cur.state,L0=st.canvases.find(c=>c.id==='launch');
  L0.agents=[...L0.agents,"🪄"];L0.agentTabs={"🪄":"__gesture","🚂 Train of Thought":"__gone"};
  st.tasks.launch.push({id:1799000000000001,group:"",text:"Gesture test step",done:true,agent:"🪄",doneAt:"2026-12-16"});
  const put=await ev(p,`fetch('/api/state',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({state:${JSON.stringify(JSON.stringify(st))}===undefined?null:JSON.parse(${JSON.stringify(JSON.stringify(st))}),baseUpdatedAt:${cur.updatedAt},owner:${JSON.stringify(cur.userId)}})}).then(r=>r.status)`);
  check("link: test state written",put===200,put);
 }
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.__puts=0;const f0=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/state')&&o&&o.method==='PUT')__puts++;return f0(u,o)};true`);
 await p.clickOn('#tabs .tab[data-id="launch"]');await wait(900);
 const names=()=>ev(p,`[...document.querySelectorAll('.agrp .agn')].map(x=>x.textContent)`);
 const GT="🪄 It’s hard to explain";
 let nm=await names();
 check("link: the 🪄 group reads the 🪄 tab's label",nm[3]===GT&&await ev(p,`document.querySelector('[data-gesture]')?.textContent.replace(/\\s+/g,' ').trim()===${JSON.stringify(GT)}`),nm);
 check("link: a group without a link shows its stored name; one linked to a tab that is gone falls back to its stored name",JSON.stringify(nm.slice(0,3))===JSON.stringify(["📅 A&Y Calendar","🏹 Sweet Spot","🚂 Train of Thought"]),nm);
 check("link: the 🪄 group keeps its item and count",(await ev(p,`[...document.querySelectorAll('.agrp')][3].querySelector('.agc').textContent`))==='1 of 1 done');
 await ev(p,`(()=>{const g=[...document.querySelectorAll('.agrp .agh')][3];if(g.getAttribute('aria-expanded')!=='true')g.click();return true})()`);await wait(400);
 check("link: expanded, it still reads the tab's label",(await names())[3]===GT&&await ev(p,`[...document.querySelectorAll('.agrp')][3].getAttribute('class').indexOf('agshut')<0`));
 /* The label lives in the 🪄 module's source; the suite's copy of the app
    (.run/dev) is renamed there, the way a real rename would be, and put
    back afterwards. */
 const GSRC=SP+"/dev/gesture/ui.js",gsrc=readFileSync(GSRC,"utf8");
 try{
  writeFileSync(GSRC,gsrc.replaceAll("It\\u2019s hard to explain","Renamed in a test"));await wait(2500);
  await p.goto(`${B}/`);await wait(1800);
  await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
  if(!(await ev(p,`!!document.querySelector('.agrp')`))){await p.clickOn('#tabs .tab[data-id="launch"]');await wait(700)}
  await ev(p,`window.__puts=0;const f0=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/state')&&o&&o.method==='PUT')__puts++;return f0(u,o)};true`);
  const at1=(await ev(p,`fetch('/api/state').then(r=>r.json())`)).updatedAt;
  await wait(600);
  nm=await names();
  check("link: renaming the tab renames the group",nm[3]==="🪄 Renamed in a test"&&await ev(p,`document.querySelector('[data-gesture]').textContent.replace(/\\s+/g,' ').trim()==='🪄 Renamed in a test'`)&&JSON.stringify(nm.slice(0,3))===JSON.stringify(["📅 A&Y Calendar","🏹 Sweet Spot","🚂 Train of Thought"]),nm);
  await wait(2500);
  check("link: showing the new name wrote nothing to the saved state",(await ev(p,`__puts`))===0&&(await ev(p,`fetch('/api/state').then(r=>r.json())`)).updatedAt===at1,{puts:await ev(p,`__puts`),at1});
  await p.clickOn('#tabs .tab[data-id="cal"]');await wait(400);await ev(p,`__puts=0;true`);
  await p.clickOn('#tabs .tab[data-id="launch"]');await wait(600);
  check("link: drawn again after a tab switch, still the tab's label",(await names())[3]==="🪄 Renamed in a test",await names());
  await wait(2500);
  const after=await ev(p,`fetch('/api/state').then(r=>r.json())`);
  check("link: no label text in the saved state",!/Renamed in a test|hard to explain/.test(JSON.stringify(after.state)));
  check("link: only the link is stored, no label text",JSON.stringify(after.state.canvases.find(c=>c.id==='launch').agentTabs)===JSON.stringify({"🪄":"__gesture","🚂 Train of Thought":"__gone"}));
  check("link: the tasks still point at the stored name",after.state.tasks.launch.filter(t=>t.agent==="🪄").length===1);
  const bodies=await ev(p,`__puts`);
  check("link: switching back to Launch saves only the open tab, never a name",bodies<=1,bodies);
 }finally{writeFileSync(GSRC,gsrc)}
 await ev(p,`document.querySelector('[data-gesture]')?.remove();true`);await wait(300);
 check("no page errors",(await ev(p,`window.__errs`)).length===0,await ev(p,`window.__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
