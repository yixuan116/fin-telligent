import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-sum1";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
/* LOCAL dev store only */
const d1=(sql)=>execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",sql],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString();
d1("DELETE FROM page_summaries");
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
const canvasBox=ev=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
const b1=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const topic=t.topics[0].id,p1=t.pages[0].id;
 const A=await b1.page("about:blank"),ev=mk(A);await A.emulate({width:1280,height:900,dpr:1,mobile:false});
 const boot=async()=>{await A.goto(`${B}/join?t=ADMINTOKEN`);await wait(1200);await ev(errs);
  await ev(`window.__posts=0;window.__lines=[];const f=window.fetch;window.fetch=(u,o)=>{if(String(u).endsWith('/summary')&&o&&o.method==='POST')window.__posts++;return f(u,o)};true`);
  /* the 3-minute quiet time, shortened to 2.5 s for this test only */
  await ev(`const st=window.setTimeout;window.setTimeout=(fn,ms,...a)=>st(fn,ms===180000?2500:ms,...a);true`);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await A.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(800);};
 await boot();
 const box=await canvasBox(ev);
 const write=async(word,fx=0.5,fy=0.4)=>{await A.clickOn('.th-tools [data-tool="text"]');await wait(250);await A.click(box.x+box.w*fx,box.y+box.h*fy);await wait(350);await A.type(word);await wait(200);await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(600)};
 const stroke=async(fx,fy)=>{const x0=box.x+box.w*fx,y0=box.y+box.h*fy;await A.mouse("mouseMoved",x0,y0,{buttons:0});await A.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});for(let i=1;i<=10;i++){await A.mouse("mouseMoved",x0+i*10,y0+Math.sin(i)*12,{buttons:1});await wait(12)}await A.mouse("mouseReleased",x0+100,y0,{buttons:0,clickCount:1});await wait(300)};
 const card=()=>ev(`document.querySelector('.th-sbody').textContent`);
 const title=id=>ev(`document.querySelector('[data-page="${id}"]')?.textContent`);
 const row=id=>{const r=JSON.parse(d1(`SELECT * FROM page_summaries WHERE page_id=${id}`))[0].results[0];return r};

 check("the summary card and its toggle are gone",await ev(`!document.querySelector('.th-sum,.th-sfold,.th-srun,.th-sbody')`));

 /* 1. an Untitled page takes the summary's title */
 await write("Budget");
 await until(async()=>(await title(p1))==="Budget",9000);
 check("Untitled page gets the summary title",(await title(p1))==="Budget",await title(p1));
 const r1=row(p1);
 check("stored in page_summaries: title, points JSON, tags JSON, scene_version",r1&&r1.title==="Budget"&&JSON.parse(r1.points).length>=2&&JSON.parse(r1.tags).length===2&&r1.scene_version>0,r1);
 check("a PNG of the page was sent",/^call /.test(JSON.parse(r1.points)[0]));
 const [,tr]=await api("GET","/tree");check("server's page title is the summary title",tr.pages.find(p=>p.id===p1).title==="Budget");

 /* 2. unchanged pages are not re-summarized */
 const [,np]=await api("POST",`/topics/${topic}/pages`);const p2=np.page.id;
 await ev(`(async()=>{await new Promise(r=>setTimeout(r,0));return true})()`);
 await A.goto(`${B}/`);await boot();
 await A.clickOn(`[data-page="${p2}"]`);await wait(1200);await A.clickOn(`[data-page="${p1}"]`);await wait(1200);await A.clickOn(`[data-page="${p2}"]`);await wait(1500);
 check("switching between unchanged pages sends nothing",(await ev(`__posts`))===0,await ev(`__posts`));
 const [us,ub]=await api("POST",`/pages/${p1}/summary`,{scene_version:r1.scene_version,image:"data:image/png;base64,AAAA",texts:["x"]});
 check("server: same scene_version is never read again",us===200&&ub.skipped==="unchanged"&&row(p1).created_at===r1.created_at,[us,ub]);

 /* 3. a page I renamed keeps its name; leaving a changed page reads it */
 await api("PATCH",`/pages/${p2}`,{title:"Mine"});await wait(5500);
 await write("Other",0.4,0.5);
 await A.clickOn(`[data-page="${p1}"]`);
 await until(async()=>!!row(p2),8000);
 const r2=row(p2);
 check("leaving a changed page reads it",r2&&r2.title==="Other",r2);
 await wait(800);
 check("a page I renamed keeps its name",(await title(p2))==="Mine"&&(await api("GET","/tree"))[1].pages.find(p=>p.id===p2).title==="Mine",await title(p2));

 /* 4. about 3 minutes after the last change (shortened here); unreadable stores no points */
 const [,n3]=await api("POST",`/topics/${topic}/pages`);const p3=n3.page.id;await wait(5500);
 await A.clickOn(`[data-page="${p3}"]`);await wait(1200);
 const before3=await ev(`__posts`);
 await stroke(0.3,0.3);await wait(1000);await stroke(0.35,0.4);
 check("not read while changes keep coming",(await ev(`__posts`))===before3);
 await until(async()=>!!row(p3),9000);
 const r3=row(p3);
 check("read after the quiet time following the last change",!!r3&&(await ev(`__posts`))===before3+1,[r3,await ev(`__posts`)]);
 check("nothing readable: no points, no tags, no title stored",r3&&r3.title===""&&r3.points==="[]"&&r3.tags==="[]",r3);
 await wait(600);
 check("…and the page stays Untitled",(await title(p3))==="Untitled",await title(p3));
 await stroke(0.5,0.6);await wait(4500);
 check("automatic reads keep 3 minutes apart per page",(await ev(`__posts`))===before3+1,await ev(`__posts`));

 /* 5. a failed call keeps the old summary */
 d1(`UPDATE page_summaries SET created_at = created_at - 200000 WHERE page_id=${p1}`);
 await A.goto(`${B}/`);await boot();
 await A.clickOn(`[data-page="${p1}"]`);await wait(1500);
 const old=row(p1);
 await ev(`window.__fails=0;const f2=window.fetch;window.fetch=async(u,o)=>{const r=await f2(u,o);if(String(u).endsWith('/summary')&&o&&o.method==='POST'&&r.status===502)window.__fails++;return r};true`);
 await write("FAIL",0.5,0.7);
 await until(async()=>(await ev(`__fails`))>0,9000);
 check("failed call: the background read failed, quietly",(await ev(`__fails`))===1&&(await ev(`document.querySelectorAll('#msgs .th-fail').length`))===0,await ev(`__fails`));
 check("failed call keeps the old summary stored",JSON.stringify(row(p1))===JSON.stringify(old),[row(p1),old]);
 check("drawing goes on: the text was saved",(await api("GET",`/pages/${p1}`))[1].scene.elements.some(e=>e.type==="text"&&e.text==="FAIL"));

 /* 7. server guards */
 const [,n4]=await api("POST",`/topics/${topic}/pages`);const p4=n4.page.id;
 const g1=await api("POST",`/pages/${p4}/summary`,{scene_version:10,image:"data:image/png;base64,AAAA",texts:["Alpha"]});
 const g2=await api("POST",`/pages/${p4}/summary`,{scene_version:11,image:"data:image/png;base64,AAAA",texts:["Beta"]});
 check("server: at most one summary per page per 3 minutes",g1[0]===200&&g2[0]===429&&g2[1].summary.title==="Alpha",[g1[0],g2[0]]);
 const [,n5]=await api("POST",`/topics/${topic}/pages`);
 const e5=await api("POST",`/pages/${n5.page.id}/summary`,{scene_version:0,empty:true,texts:[]});
 check("server: an empty page is stored as nothing to read, without a model call",e5[0]===200&&e5[1].summary.points.length===0&&e5[1].page.title==="Untitled",e5);
 check("server: only one row per page",JSON.parse(d1(`SELECT COUNT(*) n FROM page_summaries WHERE page_id=${p1}`))[0].results[0].n===1);
 const bk=await api("POST","/backup");
 check("daily backup carries the summaries and the chats",bk[0]===200&&bk[1].summaries>=4&&typeof bk[1].chats==="number",bk[1]);
 /* 8. what the reader is sent: the content area only, a small margin, white, at 2x */
 const [,n6]=await api("POST",`/topics/${topic}/pages`);const p6=n6.page.id;await wait(5500);
 await A.goto(`${B}/`);await boot();await A.clickOn(`[data-page="${p6}"]`);await wait(1200);
 await ev(`window.__img=null;const f3=window.fetch;window.fetch=(u,o)=>{if(String(u).endsWith('/summary')&&o&&o.method==='POST'){try{window.__img=JSON.parse(o.body).image||null}catch(e){}}return f3(u,o)};true`);
 await write("Crop",0.7,0.75);
 await A.clickOn(`[data-page="${p1}"]`);
 await until(()=>ev(`!!window.__img`),9000);
 await A.clickOn(`[data-page="${p6}"]`);await wait(1500);
 const ex=await ev(`(async()=>{const ed=${ED};const els=ed.getSceneElementsIncludingDeleted().filter(e=>!e.isDeleted);const [x1,y1,x2,y2]=ExcalidrawLib.getCommonBounds(els);
   const im=new Image();im.src=window.__img;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);
   const px=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);let dark=0;const d=g.getImageData(0,0,c.width,c.height).data;for(let i=0;i<d.length;i+=4)if(d[i]<128)dark++;
   const vp=document.querySelector('#thought-canvas canvas.static').getBoundingClientRect();
   return {w:im.width,h:im.height,cw:x2-x1,ch:y2-y1,corner:px(0,0),corner2:px(c.width-1,c.height-1),dark,vw:vp.width,vh:vp.height}})()`);
 check("export: PNG of the content area only, far smaller than the view",ex.w<ex.vw&&ex.h<ex.vh,ex);
 check("export: cropped to content plus a 16 px margin, at 2x",Math.abs(ex.w-2*(ex.cw+32))<=4&&Math.abs(ex.h-2*(ex.ch+32))<=4,ex);
 check("export: white background, ink present",JSON.stringify(ex.corner)==="[255,255,255,255]"&&JSON.stringify(ex.corner2)==="[255,255,255,255]"&&ex.dark>50,ex);
 const [,n7]=await api("POST",`/topics/${topic}/pages`);const p7=n7.page.id;await wait(5500);
 await A.clickOn(`[data-page="${p7}"]`);await wait(1200);
 await write("Wide",0.3,0.3);
 await ev(`(async()=>{const ed=${ED};const t=ed.getSceneElementsIncludingDeleted().find(e=>e.type==='text'&&!e.isDeleted);
   const far=ExcalidrawLib.convertToExcalidrawElements([{type:'rectangle',x:t.x+3000,y:t.y+1500,width:40,height:40}]);ed.updateScene({elements:[...ed.getSceneElementsIncludingDeleted(),...far]});
   await new Promise(r=>setTimeout(r,600));window.__img=null;return true})()`);
 await A.clickOn(`[data-page="${p1}"]`);
 await until(()=>ev(`!!window.__img`),9000);
 const cap=await ev(`(async()=>{if(!window.__img)return null;const im=new Image();im.src=window.__img;await im.decode();return {w:im.width,h:im.height}})()`);
 check("export: a large page is scaled down to 2048 px on its longer side",!!cap&&cap.w>=2044&&cap.w<=2048&&cap.h<cap.w,cap);
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
 await A.clickOn(`[data-page="${p1}"]`);await wait(1500);await A.shot(SP+"/thought-summary.png");
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b1.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
