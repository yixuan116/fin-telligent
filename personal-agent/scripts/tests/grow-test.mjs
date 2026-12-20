import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const prof=SP+"/chrome-prof-g";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1400,950"});
const data=(p)=>ev(p,`fetch('/api/pipeline').then(r=>r.json())`);
const names=(p)=>ev(p,`[...document.querySelectorAll('.pt [data-pe$=":full_name"]')].map(t=>t.textContent)`);
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
try{
 const p=await b.page("about:blank");const _c=p.clickOn.bind(p);p.clickOn=async(q,o)=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center'});true`);await wait(120);return _c(q,o)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(p,errs);
 await ev(p,`localStorage.removeItem('shsf-pipe-order');true`);
 if(!(await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')`))) await p.clickOn('[data-pipe]');
 await wait(600);
 if(await ev(p,`!!document.querySelector('.otrees')`)){await p.clickOn('[data-pp=view][data-v=table]');await wait(400);}
 // 1. order
 let n=await names(p);
 const groups=()=>ev(p,`[...document.querySelectorAll('.pt tr.pgrp')].map(t=>t.dataset.co)`);
 check("newest default: Acme (Sam, Dec 3) first, Globex (Jo, Nov 20) next",n[0]==="Sam Ortiz"&&(await groups()).slice(0,2).join()==="acme,globex",{n,g:await groups()});
 check("no-date people last in their company",n.indexOf("Lee M.")>n.indexOf("Jo Wu")&&n.indexOf("Dana Lee")>n.indexOf("Sam Ortiz"),n);
 check("toggle shows Newest pressed",await ev(p,`document.querySelector('[data-pp=order][data-v=newest]').getAttribute('aria-pressed')==='true'&&!!document.querySelector('.pt thead [data-pp=filt]')`));
 check("own posts newest first",await ev(p,`(()=>{const t=[...document.querySelectorAll('.pt [data-pe$=":hiring_for"] .pev')].map(x=>x.textContent);return t.indexOf('FP&A Manager')>-1&&t.indexOf('FP&A Manager')<t.indexOf('Senior FP&A Analyst II')})()`));
 await p.clickOn('[data-pp=order][data-v=oldest]');await wait(300);
 n=await names(p);
 check("oldest: Globex (Jo) first, then Acme (Sam), no-date still last in each",n[0]==="Jo Wu"&&n.indexOf("Lee M.")===1&&n[2]==="Sam Ortiz"&&n.indexOf("Dana Lee")>2,n);
 await p.goto(`${B}/`);await wait(1600);await ev(p,errs);
 check("order remembered after reload",(await names(p))[0]==="Jo Wu"&&await ev(p,`localStorage.getItem('shsf-pipe-order')==='oldest'`));
 await p.clickOn('[data-pp=order][data-v=newest]');await wait(300);
 // 2. search
 check("search box placeholder",await ev(p,`document.querySelector('.psq').placeholder==='Search name, company, title'&&document.querySelector('.psx').hidden`));
 await p.clickOn('.psq');await p.type("globex");await wait(300);
 check("typing keeps focus and value",await ev(p,`document.activeElement===document.querySelector('.psq')&&document.activeElement.value==='globex'`));
 n=await names(p);
 check("table shows only matches (company, any case)",n.length===2&&n.includes("Jo Wu")&&n.includes("Lee M."),n);
 check("x visible while searching",await ev(p,`!document.querySelector('.psx').hidden`));
 await ev(p,`(()=>{const i=document.querySelector('.psq');i.value='CONTROLLER';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(300);
 n=await names(p);
 check("matches title and hiring for",n.length===2&&n.includes("Ana Ruiz")&&n.includes("Jo Wu"),n);
 await p.clickOn('[data-pp=view][data-v=org]');await wait(700);
 check("search kept across views",await ev(p,`document.querySelector('.psq').value==='CONTROLLER'`));
 let t=await ev(p,`[...document.querySelectorAll('.otree h3')].map(h=>h.textContent)`);
 check("org: only trees with a match",t.length===2&&t.includes("Acme")&&t.includes("Globex"),t);
 check("org: matches highlighted, others not",await ev(p,`(()=>{const h=[...document.querySelectorAll('.oc.hit')].map(c=>c.querySelector('.ocn').textContent);return h.length===2&&h.includes('Ana Ruiz')&&h.includes('Jo Wu')})()`));
 await p.clickOn('.pcob');await wait(250);await p.clickOn('.pcoi input[data-co="acme"]');await wait(300);await p.clickOn('h1');await wait(250);
 t=await ev(p,`[...document.querySelectorAll('.otree h3')].map(h=>h.textContent)`);
 check("company pick works with search",t.length===1&&t[0]==="Acme",t);
 await p.clickOn('.pcob');await wait(250);await p.clickOn('.pcoclr');await wait(300);await p.clickOn('h1');await wait(250);
 await ev(p,`(()=>{const i=document.querySelector('.psq');i.value='zzzz';i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);await wait(300);
 check("no match: no trees",await ev(p,`document.querySelectorAll('.otree').length===0`));
 await p.clickOn('.psx');await wait(400);
 check("x clears search",await ev(p,`document.querySelector('.psq').value===''&&document.querySelector('.psx').hidden&&document.querySelectorAll('.otree').length>=2&&!document.querySelector('.oc.hit')`));
 // 4. people only
 check("org has no role cards",await ev(p,`!document.querySelector('.opost,[data-seat]')&&!/Open · /.test(document.querySelector('#pipe-canvas').innerText)`));
 check("every tree card has + Boss and + Peer",await ev(p,`[...document.querySelectorAll('.otree .ocw')].every(w=>w.querySelector('[data-pp=boss]')&&w.querySelector('[data-pp=peer]'))`));
 await p.shot(SP+"/grow-org.png");
 // 5. + Boss on Ana (under Sam)
 let d=await data(p);const ana=d.people.find(x=>x.full_name==="Ana Ruiz"),sam=d.people.find(x=>x.full_name==="Sam Ortiz");
 const before=d.people.length;
 await p.clickOn(`[data-pp=boss][data-id="${ana.id}"]`);await wait(1000);
 d=await data(p);let nb=d.people.find(x=>x.id===Math.max(...d.people.map(y=>y.id)));let a2=d.people.find(x=>x.id===ana.id);
 check("+ Boss creates person in same company, finance, manual",d.people.length===before+1&&nb.company==="Acme"&&nb.role_type==="finance"&&nb.field_sources.company==="manual",nb);
 check("+ Boss: card now reports to new person, who takes the old boss",a2.reports_to===nb.id&&a2.field_sources.reports_to==="manual"&&nb.reports_to===sam.id,{a2,nb});
 check("+ Boss opens panel on new person, name focused",await ev(p,`!!document.querySelector('#pppanel.open')&&document.activeElement===document.querySelector('#pppanel [data-pf=full_name]')`));
 await ev(p,`(()=>{const i=document.querySelector('#pppanel [data-pf=full_name]');i.value='Boss Added';i.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await wait(800);
 await p.clickOn('#pppanel [data-pq=close]');await wait(400);
 check("tree shows Ana under new boss",await ev(p,`!!document.querySelector('.ocw[data-node="${ana.id}"][data-par="${nb.id}"]')&&!!document.querySelector('.ocw[data-node="${nb.id}"][data-par="${sam.id}"]')`));
 // + Peer on Jo (no boss)
 const jo=d.people.find(x=>x.full_name==="Jo Wu");
 await p.clickOn(`[data-pp=peer][data-id="${jo.id}"]`);await wait(1000);
 d=await data(p);let np=d.people.find(x=>x.id===Math.max(...d.people.map(y=>y.id)));
 check("+ Peer: same company, no boss, finance",np.company==="Globex"&&np.reports_to==null&&np.role_type==="finance"&&d.people.find(x=>x.id===jo.id).reports_to==null,np);
 check("+ Peer opens panel",await ev(p,`!!document.querySelector('#pppanel.open')&&document.activeElement===document.querySelector('#pppanel [data-pf=full_name]')`));
 await p.clickOn('#pppanel [data-pq=close]');await wait(300);
 // + Peer on Ana -> same boss
 await p.clickOn(`[data-pp=peer][data-id="${ana.id}"]`);await wait(1000);
 d=await data(p);np=d.people.find(x=>x.id===Math.max(...d.people.map(y=>y.id)));
 check("+ Peer copies reports_to",np.reports_to===nb.id&&np.company==="Acme",np);
 await p.clickOn('#pppanel [data-pq=close]');await wait(300);
 // placeholder on a root (Dana) = + Boss
 const dana=d.people.find(x=>x.full_name==="Dana Lee");
 await p.clickOn(`.oph[data-ph-for="${dana.id}"]`);await wait(1000);
 d=await data(p);const nb2=d.people.find(x=>x.id===Math.max(...d.people.map(y=>y.id)));
 check("dashed Reports to box adds a boss",d.people.find(x=>x.id===dana.id).reports_to===nb2.id&&nb2.company==="Acme"&&nb2.reports_to==null,nb2);
 await p.clickOn('#pppanel [data-pq=close]');await wait(400);
 check("edges still drawn",await ev(p,`document.querySelectorAll('.oedges path').length`)>=4);
 await p.shot(SP+"/grow-org2.png");
 await p.emulate({width:390,height:844});await wait(500);await ev(p,`dispatchEvent(new Event('resize'));true`);await wait(400);
 check("phone: no page-wide sideways overflow",await ev(p,`document.documentElement.scrollWidth<=390`));
 await p.shot(SP+"/grow-phone.png");
 check("no page errors",(await ev(p,`window.__errs`)).length===0,await ev(p,`window.__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
