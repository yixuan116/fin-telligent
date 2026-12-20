import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN,B="http://127.0.0.1:8799",wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c||x===undefined?"":JSON.stringify(x))};
const prof=SP+"/chrome-table";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1400,950"});
try{
 const p=await b.page("about:blank");
 const into=async q=>{await p.eval(`document.querySelector(${JSON.stringify(q)})?.scrollIntoView({block:'center',inline:'center'});true`);await wait(150)};
 const _c=p.clickOn.bind(p),_a=p.at.bind(p);p.clickOn=async(q,o)=>{await into(q);return _c(q,o)};p.at=async q=>{await into(q);return _a(q)};
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`localStorage.setItem('shsf-pipe-view','table');localStorage.removeItem('shsf-pipe-colw');true`);
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));window.confirm=()=>true;true`);
 if(!(await ev(p,`!!document.querySelector('[data-pipe][aria-selected=true]')`))){await ev(p,`document.querySelector('[data-pipe]').click();true`);await wait(1200)}
 if(await ev(p,`!!document.querySelector(".otrees")`)){await ev(p,`document.querySelector("[data-pp=view][data-v=table]").click();true`);await wait(500)}
 check("display: recruiter title alone, the role a tag",await ev(p,`[...document.querySelectorAll('#pipe-canvas .pt td')].some(td=>td.textContent==='Talent Lead'&&td.closest('tr').querySelector('.rtag').textContent==='Recruiter')&&![...document.querySelectorAll('#pipe-canvas .pt td')].some(td=>td.textContent.startsWith('Recruiter · Recruiter · Talent'))`));
 // 1. sticky header
 const st=await ev(p,`(()=>{const c=document.querySelector('#pipe-canvas');c.scrollTop=900;return new Promise(r=>requestAnimationFrame(()=>{const th=document.querySelector('#pipe-canvas .pt thead th[data-ck=title]');const tr=th.getBoundingClientRect(),cr=c.getBoundingClientRect();const hit=document.elementFromPoint(tr.left+tr.width/2,tr.top+tr.height/2);r({scrolled:c.scrollTop,thTop:Math.round(tr.top),canvasTop:Math.round(cr.top),bg:getComputedStyle(th).backgroundColor,bodyBg:getComputedStyle(document.body).backgroundColor,hit:hit&&hit.closest('th')?'th':(hit&&hit.tagName)})}))})()`);
 {const bb=await ev(p,`document.querySelector(".ppbar").getBoundingClientRect().bottom`);check("sticky: header pinned right under the bar while scrolled",st.scrolled>500&&Math.abs(st.thTop-bb)<=1,{st,bb});}
 check("sticky: page background behind header, rows covered",st.bg===st.bodyBg&&st.hit==='th',st);
 await p.shot(SP+"/tbl-sticky.png");
 await ev(p,`document.querySelector('#pipe-canvas').scrollTop=0;true`);await wait(200);
 // 2. resize
 const w=async k=>ev(p,`Math.round(document.querySelector('#pipe-canvas .pt thead th[data-ck=${k}]').getBoundingClientRect().width)`);
 const g=await p.at('.pcr[data-ck=title]');const w0=await w('title');
 await p.drag(g,{x:g.x+120,y:g.y});await wait(300);
 const w1=await w('title');check("resize: drag wider",Math.abs(w1-(w0+120))<=4,{w0,w1});
 const g2=await p.at('.pcr[data-ck=title]');await p.drag(g2,{x:g2.x-1000,y:g2.y});await wait(300);
 check("resize: minimum 80px",await w('title')===80,await w('title'));
 check("resize: narrow column cuts text with an ellipsis, row height unchanged",await ev(p,`(()=>{const td=[...document.querySelectorAll('#pipe-canvas td[data-pe$=":title"]')].find(t=>t.textContent.length>14);const v=td&&td.querySelector('.pev');return td&&td.getBoundingClientRect().width<=81&&v.scrollWidth>v.clientWidth&&getComputedStyle(v).textOverflow==='ellipsis'&&Math.round(td.getBoundingClientRect().height)===Math.round(document.querySelector('.pt tbody tr[data-row]').getBoundingClientRect().height)})()`));
 await p.goto(`${B}/`);await wait(1800);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));true`);
 check("resize: width remembered after reload",await w('title')===80,await w('title'));
 const g3=await p.at('.pcr[data-ck=title]');await p.click(g3.x,g3.y,{count:2});await wait(300);
 check("resize: double-click resets",await w('title')===190&&await ev(p,`!JSON.parse(localStorage.getItem('shsf-pipe-colw')||'{}').title`),await w('title'));
 // 4. + Column
 await ev(p,`window.confirm=()=>true;true`);
 await p.clickOn('#pipe-canvas [data-pp=addcol]');await wait(200);
 await ev(p,`document.activeElement.value='Referral';true`);await p.key("Enter");await wait(900);
 const cid=await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>(d.columns.find(c=>c.name==='Referral')||{}).id||null)`);
 check("+ Column: created in PIPELINE_DB",!!cid);
 check("+ Column: header appears before + Column",await ev(p,`(()=>{const ths=[...document.querySelectorAll('#pipe-canvas .pt thead th')];const i=ths.findIndex(t=>t.textContent.includes('Referral'));return i>0&&ths[i-1].dataset.ck==='link'&&ths[ths.length-1].textContent.includes('+ Column')})()`));
 const pid=await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.people.find(x=>x.full_name==='Person 05').id)`);
 const sel=`#pipe-canvas [data-pe="cv:${pid}:${cid}"]`;
 check("custom cell spans the person's rows like the name",await ev(p,`(()=>{const c=document.querySelector(${JSON.stringify(sel)});const n=c.parentElement.querySelector('td.pcn');return (c.rowSpan||1)===(n.rowSpan||1)})()`));
 await p.clickOn(sel);await wait(200);await ev(p,`document.activeElement.value='Alumni intro';true`);await p.key("Enter");await wait(900);
 check("custom value saved",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.values.some(v=>v.column_id===${cid}&&v.person_id===${pid}&&v.value==='Alumni intro'))`));
 const agent=await ev(p,`fetch('/api/pipeline/values',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({column_id:${cid},person_id:${pid},value:'agent overwrite'})}).then(r=>r.json())`);
 check("custom value counts as manual (agent cannot overwrite)",agent.kept===true&&await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.values.find(v=>v.column_id===${cid}&&v.person_id===${pid}).value==='Alumni intro')`),agent);
 check("custom column has a resize grip",await ev(p,`!!document.querySelector('#pipe-canvas .pcr[data-ck=c${cid}]')`));
 const gc=await p.at(`.pcr[data-ck=c${cid}]`);const wc0=await w(`c${cid}`);await p.drag(gc,{x:gc.x+60,y:gc.y});await wait(300);
 check("custom column resizes",Math.abs(await w(`c${cid}`)-(wc0+60))<=4);
 await p.shot(SP+"/tbl-column.png");
 // rename
 await p.clickOn(`#pipe-canvas [data-pp=colname][data-id="${cid}"]`);await wait(200);
 check("rename shows red Delete beside the name",await ev(p,`(()=>{const d=document.querySelector('#pipe-canvas .pcdel');return !!d&&d.textContent==='Delete'&&getComputedStyle(d).color!==getComputedStyle(document.querySelector('#pipe-canvas th')).color})()`));
 await p.shot(SP+"/tbl-rename.png",{x:0,y:150,width:1400,height:200});
 await ev(p,`document.activeElement.value='Referred by';true`);await p.key("Enter");await wait(900);
 check("rename saved",await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>d.columns.some(c=>c.id===${cid}&&c.name==='Referred by'))`)&&await ev(p,`[...document.querySelectorAll('#pipe-canvas th')].some(t=>t.textContent==='Referred by')`));
 // delete with one confirm
 await ev(p,`window.__conf=0;window.confirm=()=>{__conf++;return true};true`);
 await p.clickOn(`#pipe-canvas [data-pp=colname][data-id="${cid}"]`);await wait(200);
 await p.clickOn('#pipe-canvas .pcdel');await wait(900);
 check("delete column (one confirm)",await ev(p,`__conf===1&&![...document.querySelectorAll('#pipe-canvas th')].some(t=>t.textContent.includes('Referred by'))`)&&await ev(p,`fetch('/api/pipeline').then(r=>r.json()).then(d=>!d.columns.some(c=>c.id===${cid}))`));
 check("built-in headers are not renamable",await ev(p,`!document.querySelector('#pipe-canvas th[data-ck=title] [data-pp]')`));
 // phone: current layout
 await p.emulate({width:390,height:844});await wait(700);
 const ph=await ev(p,`(()=>{const t=document.querySelector('#pipe-canvas .pt');return {layout:getComputedStyle(t).tableLayout,w:t.style.width,minw:getComputedStyle(t).minWidth,grip:getComputedStyle(document.querySelector('#pipe-canvas .pcr')).display,scroller:getComputedStyle(document.querySelector('#pipe-canvas .ptw')).overflowX}})()`);
 check("phone: fixed default widths, scrolls sideways, no grips",ph.layout==='fixed'&&parseInt(ph.w)>390&&ph.minw==='0px'&&ph.grip==='none'&&ph.scroller==='auto',ph);
 await p.shot(SP+"/tbl-phone.png");
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close();rmSync(prof,{recursive:true,force:true})}
console.log(`${ok} passed, ${bad} failed`);
