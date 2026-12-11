import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-ph1",pb=SP+"/chrome-prof-ph2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const live=s=>s.elements.filter(e=>!e.isDeleted);
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(250)}return -1};
const canvasBox=ev=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive')||[...document.querySelectorAll('#thought-canvas canvas')].pop();const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
/* Reddish pixels drawn on the static canvas, in a box given as fractions: the photo as a person sees it. */
const red=(ev,x0=0.3,y0=0.3,x1=0.7,y1=0.7)=>ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.static');const g=c.getContext('2d');const X=Math.floor(c.width*${x0}),Y=Math.floor(c.height*${y0}),w=Math.floor(c.width*(${x1}-${x0})),h=Math.floor(c.height*(${y1}-${y0}));const d=g.getImageData(X,Y,w,h).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>170&&d[i+1]<90&&d[i+2]<90)n++;return n})()`);
/* A picture made in the page: a solid colour with a dark block in its corner. */
const MKFILE=`window.__mkFile=async(w,h,color,name)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle=color;g.fillRect(0,0,w,h);g.fillStyle='#111';g.fillRect(w*.05,h*.05,w*.1,h*.1);const b=await new Promise(r=>c.toBlob(r,'image/png'));return new File([b],name,{type:'image/png'})};true`;
async function stroke(p,x0,y0,len=160){
 await p.mouse("mouseMoved",x0,y0,{buttons:0});
 await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
 for(let i=1;i<=16;i++){await p.mouse("mouseMoved",x0+i*len/16,y0+Math.sin(i/2)*20,{buttons:1});await wait(12)}
 await p.mouse("mouseReleased",x0+len,y0,{buttons:0,clickCount:1});
}
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const topic=t.topics[0].id,firstPage=t.pages[0].id;
 const setup=async(b)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);await ev(MKFILE);
  await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1200);
  return [p,ev]};
 const [A,evA]=await setup(b1);

 /* the button */
 check("+ Photo sits next to + Page under the topic",await evA(`(()=>{const r=document.querySelector('.th-addrow');return !!r&&r.querySelector('[data-add-page]')&&r.querySelector('[data-add-photo]')?.textContent==='+ Photo'})()`));
 check("picker takes several images, with no capture attribute (camera and library on iOS)",await evA(`(()=>{const i=document.querySelector('.th-pick');return i.type==='file'&&i.multiple&&i.accept==='image/*'&&!i.hasAttribute('capture')})()`));

 /* 1. three photos at once, one 4000 px wide; each image upload slowed so the progress line can be seen */
 await evA(`window.__lines=[];new MutationObserver(()=>{const t=document.querySelector('.th-up').textContent;if(t)__lines.push(t)}).observe(document.querySelector('.th-up'),{childList:true,subtree:true,characterData:true});const f=window.fetch;window.__imgPuts=0;window.fetch=async(u,o)=>{if(String(u).includes('/api/thought/img/')&&o&&o.method==='PUT'){__imgPuts++;await new Promise(r=>setTimeout(r,500))}return f(u,o)};true`);
 const pagesBefore=(await api("GET","/tree"))[1].pages.length;
 await A.clickOn(`[data-add-photo="${topic}"]`);await wait(300);
 await evA(`(async()=>{const fs=[await __mkFile(4000,3000,'#d02020','big.png'),await __mkFile(900,1600,'#d02020','tall.png'),await __mkFile(1200,800,'#d02020','wide.png')];const dt=new DataTransfer();fs.forEach(f=>dt.items.add(f));const i=document.querySelector('.th-pick');i.files=dt.files;i.dispatchEvent(new Event('change'));return true})()`);
 await until(async()=>(await api("GET","/tree"))[1].pages.length>=pagesBefore+3&&!(await evA(`document.querySelector('.th-upline')?1:0`)),30000);
 await wait(1500);
 const tr=(await api("GET","/tree"))[1];const newPages=tr.pages.slice(pagesBefore);
 check("three photos make three new pages in that topic, titled Untitled",newPages.length===3&&newPages.every(p=>p.topic_id===topic&&p.title==="Untitled"),newPages);
 const lines=await evA(`window.__lines`);
 check("quiet progress line: Uploading 1 of 3 … 3 of 3",["Uploading 1 of 3","Uploading 2 of 3","Uploading 3 of 3"].every(s=>lines.includes(s)),lines);
 check("progress line gone when done",await evA(`!document.querySelector('.th-up').classList.contains('on')`));
 check("the first new page is opened",Number(await evA(`document.querySelector('.th-page.th-on').dataset.page`))===newPages[0].id);

 /* 2. scene JSON: a reference, never image data */
 const scenes=[];for(const p of newPages)scenes.push((await api("GET",`/pages/${p.id}`))[1].scene);
 const raw=JSON.stringify(scenes);
 const els=scenes.map(s=>live(s));
 check("each page holds one image element",els.every(e=>e.length===1&&e[0].type==="image"),els.map(e=>e.map(x=>x.type)));
 check("each scene's file is a reference to thought/img/",scenes.every((s,i)=>{const f=s.files[els[i][0].fileId];return f&&/^thought\/img\/[^/]+\/[A-Za-z0-9_-]+\.jpg$/.test(f.ref)&&!("dataURL" in f)}),scenes.map(s=>s.files));
 check("no image data anywhere in the scene JSON",!/data:image|base64/.test(raw),raw.slice(0,200));
 check("scene stays small (under 4 KB each)",scenes.every(s=>JSON.stringify(s).length<4096),scenes.map(s=>JSON.stringify(s).length));
 check("photo is locked",els.every(e=>e[0].locked===true));
 const ratio=e=>e.width/e.height;
 check("natural aspect kept (4:3, 9:16, 3:2)",[4/3,900/1600,1.5].every((r,i)=>Math.abs(ratio(els[i][0])-r)<0.01),els.map(e=>ratio(e[0])));
 const box=await canvasBox(evA);
 check("fitted to the view",els.every(e=>e[0].width<=box.w*0.92&&e[0].height<=box.h*0.92&&(e[0].width>=box.w*0.85||e[0].height>=box.h*0.85)),els.map(e=>[e[0].width,e[0].height,box.w,box.h]));

 /* 3. a 4000 px photo is stored at 2000 px, as JPEG */
 const dims=await evA(`(async()=>{const out=[];for(const id of ${JSON.stringify(els.map(e=>e[0].fileId))}){const r=await fetch('/api/thought/img/'+id);const b=await r.blob();const bm=await createImageBitmap(b);out.push([bm.width,bm.height,b.type,b.size])}return out})()`);
 check("4000×3000 stored at 2000×1500",dims[0][0]===2000&&dims[0][1]===1500,dims);
 check("smaller ones keep their size (900×1600, 1200×800)",dims[1][0]===900&&dims[1][1]===1600&&dims[2][0]===1200&&dims[2][1]===800,dims);
 check("stored as JPEG",dims.every(d=>d[2]==="image/jpeg"),dims);
 check("the photo shows on the open page",await until(async()=>(await red(evA))>5000,8000)>=0,await red(evA));

 /* 4. a stroke over the photo does not move it; neither does a drag with the selection tool */
 const img0=els[0][0];
 await stroke(A,box.x+box.w*0.4,box.y+box.h*0.5);await wait(400);
 await A.clickOn('.th-tools [data-tool="selection"]');await wait(200);
 await A.drag({x:box.x+box.w*0.5,y:box.y+box.h*0.45},{x:box.x+box.w*0.5+140,y:box.y+box.h*0.45+90});await wait(300);
 await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(3000);
 const sc4=(await api("GET",`/pages/${newPages[0].id}`))[1].scene;
 const img1=live(sc4).find(e=>e.type==="image"),fd=live(sc4).filter(e=>e.type==="freedraw");
 check("the stroke over the photo is saved",fd.length===1,live(sc4).map(e=>e.type));
 check("the photo did not move (x, y, size, version)",img1&&img1.x===img0.x&&img1.y===img0.y&&img1.width===img0.width&&img1.version===img0.version,[img0,img1].map(e=>e&&[e.x,e.y,e.width,e.version]));
 check("still a reference after editing",!/data:image|base64/.test(JSON.stringify(sc4)));

 /* 5. a failed upload keeps the others and leaves a retry */
 await evA(`window.__failNext=1;const f2=window.fetch;window.fetch=async(u,o)=>{if(String(u).includes('/api/thought/img/')&&o&&o.method==='PUT'&&window.__failNext>0&&__imgPuts===4){window.__failNext--;__imgPuts++;throw new TypeError('Failed to fetch')}return f2(u,o)};true`);
 const before5=(await api("GET","/tree"))[1].pages.length;
 await A.clickOn(`[data-add-photo="${topic}"]`);await wait(300);
 await evA(`(async()=>{const fs=[await __mkFile(800,600,'#d02020','one.png'),await __mkFile(800,600,'#d02020','two.png'),await __mkFile(800,600,'#d02020','three.png')];const dt=new DataTransfer();fs.forEach(f=>dt.items.add(f));const i=document.querySelector('.th-pick');i.files=dt.files;i.dispatchEvent(new Event('change'));return true})()`);
 await until(async()=>!!(await evA(`document.querySelector('.th-retry')?1:0`))&&!(await evA(`document.querySelector('.th-upline')?1:0`)),20000);
 const after5=(await api("GET","/tree"))[1].pages.length;
 check("one failed: the other two still made pages",after5===before5+2,[before5,after5]);
 check("the failed one shows a retry, by name",/two\.png did not upload/.test(await evA(`document.querySelector('.th-up').textContent`)),await evA(`document.querySelector('.th-up').textContent`));
 await A.clickOn('.th-retry');
 await until(async()=>(await api("GET","/tree"))[1].pages.length===before5+3,15000);await wait(800);
 check("retry makes its page",(await api("GET","/tree"))[1].pages.length===before5+3);
 check("retry line gone",!(await evA(`document.querySelector('.th-retry')?1:0`)));

 /* 6. the image tool's route (a dropped picture, the same insertion): resized, stored in R2, only a reference in the scene;
       and the auto pull on another session shows it */
 await A.clickOn(`[data-page="${firstPage}"]`);await wait(1500);
 const [Bp,evB]=await setup(b2);
 if(Number(await evB(`document.querySelector('.th-page.th-on').dataset.page`))!==firstPage){await Bp.clickOn(`[data-page="${firstPage}"]`);await wait(1500);}
 check("both sessions on the same page",Number(await evB(`document.querySelector('.th-page.th-on').dataset.page`))===firstPage&&Number(await evA(`document.querySelector('.th-page.th-on').dataset.page`))===firstPage);
 const r0=await red(evB,0.2,0.2,0.8,0.8);
 await evA(`(async()=>{const f=await __mkFile(3000,2000,'#d02020','tool.png');const dt=new DataTransfer();dt.items.add(f);const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();const o={bubbles:true,cancelable:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2,dataTransfer:dt};c.dispatchEvent(new DragEvent('dragover',o));c.dispatchEvent(new DragEvent('drop',o));return true})()`);
 const tA=Date.now();
 const seen=await until(async()=>(await red(evB,0.2,0.2,0.8,0.8))>r0+3000,20000);
 check("the auto pull on the other session shows the picture, no refresh",seen>=0,{r0,now:await red(evB,0.2,0.2,0.8,0.8),ms:Date.now()-tA});
 const sc6=(await api("GET",`/pages/${firstPage}`))[1].scene;
 const im=live(sc6).filter(e=>e.type==="image");
 check("image tool's picture is in the scene as an element",im.length===1,live(sc6).map(e=>e.type));
 const f6=im[0]&&sc6.files[im[0].fileId];
 check("…with only a reference in the files map",f6&&/^thought\/img\//.test(f6.ref)&&!("dataURL" in f6),f6);
 check("…and no image data in the scene JSON",!/data:image|base64/.test(JSON.stringify(sc6)));
 const d6=im[0]&&await evA(`(async()=>{const b=await (await fetch('/api/thought/img/${im[0]&&im[0].fileId}')).blob();const bm=await createImageBitmap(b);return [bm.width,bm.height,b.type]})()`);
 check("…stored as JPEG, long edge at most 2000 px",d6&&Math.max(d6[0],d6[1])<=2000&&d6[2]==="image/jpeg",d6);
 /* a fresh load on B fetches it by reference */
 await Bp.goto(`${B}/`);await until(()=>evB(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);
 check("reloading shows the picture, loaded by its reference",await until(async()=>(await red(evB,0.2,0.2,0.8,0.8))>3000,10000)>=0);
 check("this device keeps no picture data in its copy once stored",await evB(`new Promise(r=>{const q=indexedDB.open('a-y-thought');q.onsuccess=()=>{const g=q.result.transaction('pages').objectStore('pages').getAll();g.onsuccess=()=>r(!/data:image/.test(JSON.stringify(g.result)))}})`));
 check("no page errors",(await evA(`window.__errs`)).length===0&&(await evB(`window.__errs||[]`)).length===0,[await evA(`window.__errs`),await evB(`window.__errs||[]`)]);
 await A.shot(SP+"/thought-photo-A.png");
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
