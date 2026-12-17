import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<200;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-tb";rmSync(pa,{recursive:true,force:true});
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return true;await wait(250)}return false};
const b=await launch(pa,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const pid=t.pages[0].id;
 const count=async(id=pid)=>(await api("GET",`/pages/${id}`))[1].scene.elements.length;
 const p=await b.page("about:blank"),ev=mk(p);
 await p.emulate({width:1280,height:900,dpr:1,mobile:false});
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);await ev(errs);
 await ev(`localStorage.removeItem('shsf-thought-toolbar');true`);
 await p.clickOn('[data-thought]');
 await until(()=>ev(`!!document.querySelector('.th-tools')&&!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(1200);
 const R=`(s)=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}}`;
 const rect=s=>ev(`(${R})(${JSON.stringify(s)})`);
 const visible=s=>ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});return !!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'})()`);

 /* built-in bar hidden; the rest kept */
 check("Excalidraw's top tool bar is hidden",!(await visible('#thought-canvas .shapes-section'))&&!(await visible('#thought-canvas .App-toolbar')));
 check("its menu, zoom and undo/redo stay",await visible('#thought-canvas .main-menu-trigger')&&await visible('#thought-canvas .zoom-actions, #thought-canvas [aria-label="Zoom in"]')&&await visible('#thought-canvas [aria-label="Undo"]')&&await visible('#thought-canvas [aria-label="Redo"]'));
 check("on load with freehand: the style panel is drawn by Excalidraw but folded away",await ev(`document.querySelector('.excalidraw').querySelector('.selected-shape-actions')!==null`)&&!(await visible('#thought-canvas .selected-shape-actions')));
 /* same tools, order, icons */
 const order=await ev(`[...document.querySelectorAll('.th-tools [data-lock],.th-tools [data-tool],.th-tools [data-more]')].map(b=>b.dataset.tool||(b.dataset.lock!=null?'lock':'more'))`);
 check("same tools in the same order",JSON.stringify(order)===JSON.stringify(["lock","hand","selection","rectangle","diamond","ellipse","arrow","line","freedraw","text","image","eraser","more"]),order);
 check("each tool has its icon",await ev(`[...document.querySelectorAll('.th-tools .th-tool:not([data-ai])')].every(b=>b.querySelector('svg'))&&!!document.querySelector('.th-tools [data-ai]')`));
 /* default: top centre */
 const bd=await rect('.th-board'),tb=await rect('.th-tools');
 check("default place: top centre",Math.abs((tb.l+tb.r)/2-(bd.l+bd.r)/2)<=2&&Math.abs(tb.t-(bd.t+8))<=2,{tb,bd});
 check("look: white card, hairline border, soft corners",await ev(`(()=>{const c=getComputedStyle(document.querySelector('.th-tools'));return c.backgroundColor==='rgb(255, 255, 255)'&&c.borderTopWidth==='1px'&&parseFloat(c.borderTopLeftRadius)>=8})()`));
 const active=()=>ev(`[...document.querySelectorAll('.th-tools .th-tool.th-active:not([data-props])')].map(b=>b.dataset.tool||(b.dataset.lock!=null?'lock':'more'))`);
 const real=tid=>ev(`document.querySelector('[data-testid="toolbar-${tid}"]')?.checked===true`);
 check("starts on freehand, shown as active",JSON.stringify(await active())==='["freedraw"]'&&await real('freedraw'));

 /* every tool selects */
 const res={};
 for(const tool of ["hand","selection","rectangle","diamond","ellipse","arrow","line","freedraw","text","eraser"]){
  await p.clickOn(`.th-tools [data-tool="${tool}"]`);await wait(200);
  res[tool]=JSON.stringify(await active())===JSON.stringify([tool])&&await real(tool);
 }
 check("every tool selects, in the editor too",Object.values(res).every(Boolean),res);
 // image: opens the picker; cancel it
 await ev(`window.__picked=0;window.showOpenFilePicker=()=>{window.__picked++;return new Promise(()=>{})};true`);
 await p.clickOn(`.th-tools [data-tool="image"]`);await wait(500);
 check("image tool selects and opens the picture picker",JSON.stringify(await active())==='["image"]'&&await real('image')&&await ev(`window.__picked`)===1,[await active(),await ev(`window.__picked`)]);
 await p.key("Escape");await wait(300);
 // lock
 await p.clickOn('.th-tools [data-tool="rectangle"]');await wait(150);
 await p.clickOn('.th-tools [data-lock]');await wait(200);
 check("lock turns on, tool kept",await ev(`document.querySelector('[data-lock]').getAttribute('aria-pressed')==='true'`)&&await real('lock')&&await real('rectangle'));
 await p.clickOn('.th-tools [data-lock]');await wait(200);
 check("lock turns off, back to selection (as Excalidraw does)",await ev(`document.querySelector('[data-lock]').getAttribute('aria-pressed')==='false'`)&&!(await real('lock'))&&await real('selection'));
 // more tools
 await p.clickOn('.th-tools [data-more]');await wait(250);
 const items=await ev(`[...document.querySelectorAll('.th-menu:not([hidden]) .th-mi .th-mt')].map(e=>e.textContent)`);
 check("more tools: the same four",JSON.stringify(items)===JSON.stringify(["Frame tool","Web Embed","Laser pointer","Mermaid to Excalidraw"]),items);
 await p.clickOn('.th-menu [data-extra="frame"]');await wait(250);
 check("frame tool selects; the more button shows it",await ev(`document.querySelector('[data-more]').classList.contains('th-active')&&document.querySelector('.th-menu').hidden`));
 await p.clickOn('.th-tools [data-more]');await wait(200);await p.clickOn('.th-menu [data-extra="laser"]');await wait(200);
 check("laser pointer selects",await ev(`document.querySelector('.th-menu [data-extra="laser"]').classList.contains('th-active')`));
 await p.clickOn('.th-tools [data-more]');await wait(200);await p.clickOn('.th-menu [data-extra="mermaid"]');await wait(800);
 check("Mermaid opens its dialog",await ev(`!!document.querySelector('.Modal.dialog-mermaid')`));
 await p.key("Escape");await wait(400);
 /* stays in step with keys and Escape */
 await p.clickOn('.th-tools [data-tool="rectangle"]');await wait(150);
 await p.key("p");await wait(250);
 check("keyboard shortcut (P) shows Draw as active",JSON.stringify(await active())==='["freedraw"]',await active());
 await p.key("Escape");await wait(250);
 check("Escape shows Selection as active",JSON.stringify(await active())==='["selection"]',await active());
 await p.key("q");await wait(250);
 check("Q (lock) shows on the toolbar",await ev(`document.querySelector('[data-lock]').getAttribute('aria-pressed')==='true'`));
 await p.key("q");await wait(150);
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(200);

 /* drag the grip to the bottom left: no stroke */
 const n0=await count();
 const g=await rect('.th-grip');
 const gx=g.l+g.w/2,gy=g.t+g.h/2;
 await p.mouse("mouseMoved",gx,gy,{buttons:0});await p.mouse("mousePressed",gx,gy,{buttons:1,clickCount:1});
 for(let i=1;i<=20;i++){await p.mouse("mouseMoved",gx-(gx-bd.l)*i/20-40,gy+(bd.b-gy)*i/20+60,{buttons:1});await wait(15)}
 await p.mouse("mouseReleased",bd.l-40,bd.b+60,{buttons:0,clickCount:1});await wait(3000);
 let tb2=await rect('.th-tools');
 check("dragged to the bottom left (held inside the canvas)",Math.abs(tb2.l-(bd.l+8))<=2&&Math.abs(tb2.b-(bd.b-8))<=2,{tb2,bd});
 check("a mouse drag on the grip leaves no stroke",await count()===n0,[n0,await count()]);
 // finger and pencil drags on the grip
 for(const kind of ["touch","pen"]){
  await ev(`(()=>{const g=document.querySelector('.th-grip'),r=g.getBoundingClientRect();const o={pointerId:${kind==="touch"?31:41},pointerType:'${kind}',isPrimary:true,bubbles:true,cancelable:true,pressure:0.5,button:0,buttons:1};let x=r.x+r.width/2,y=r.y+r.height/2;g.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));const sx=${kind==="touch"?30:-20},sy=${kind==="touch"?-20:15};for(let i=1;i<=10;i++)g.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x+i*sx,clientY:y+i*sy}));g.dispatchEvent(new PointerEvent('pointerup',{...o,buttons:0,clientX:x+10*sx,clientY:y+10*sy}));return true})()`);await wait(400);
  const tb3=await rect('.th-tools');
  const ex=kind==="touch"?[300,-200]:[-200,150];
  check(`${kind} drag on the grip moves the toolbar`,Math.abs(tb3.l-(tb2.l+ex[0]))<=3&&Math.abs(tb3.t-(tb2.t+ex[1]))<=3,{tb2,tb3});
  tb2=tb3;
 }
 await wait(3000);
 check("finger and pencil drags on the grip leave no stroke",await count()===n0,[n0,await count()]);
 // back to bottom left
 await ev(`(()=>{const g=document.querySelector('.th-grip'),r=g.getBoundingClientRect();const o={pointerId:51,pointerType:'mouse',isPrimary:true,bubbles:true,cancelable:true,button:0,buttons:1};let x=r.x+r.width/2,y=r.y+r.height/2;g.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:x,clientY:y}));g.dispatchEvent(new PointerEvent('pointermove',{...o,clientX:x-2000,clientY:y+2000}));g.dispatchEvent(new PointerEvent('pointerup',{...o,buttons:0,clientX:x-2000,clientY:y+2000}));return true})()`);await wait(300);
 /* tools still select after the move; drawing still draws */
 await p.clickOn('.th-tools [data-tool="ellipse"]');await wait(150);
 const okE=JSON.stringify(await active())==='["ellipse"]';
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(150);
 check("tools still select after moving",okE&&JSON.stringify(await active())==='["freedraw"]');
 const cb=await rect('#thought-canvas canvas.interactive');
 const x0=cb.l+cb.w*0.55,y0=cb.t+cb.h*0.4;
 await p.mouse("mouseMoved",x0,y0,{buttons:0});await p.mouse("mousePressed",x0,y0,{buttons:1,clickCount:1});
 for(let i=1;i<=10;i++){await p.mouse("mouseMoved",x0+i*9,y0+i*4,{buttons:1});await wait(12)}
 await p.mouse("mouseReleased",x0+90,y0+40,{buttons:0,clickCount:1});await wait(2800);
 check("drawing on the canvas still draws",await count()===n0+1,[n0,await count()]);

 /* reload: stays at the bottom left */
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('.th-tools')&&!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(800);
 const bd2=await rect('.th-board'),tb4=await rect('.th-tools');
 check("after reload it stays at the bottom left",Math.abs(tb4.l-(bd2.l+8))<=2&&Math.abs(tb4.b-(bd2.b-8))<=2,{tb4,bd2});
 /* same place on another page */
 const [,np]=await api("POST",`/topics/${t.topics[0].id}/pages`);
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('[data-page="${np.page.id}"]')`),15000);
 await p.clickOn(`[data-page="${np.page.id}"]`);await wait(1500);
 const tb5=await rect('.th-tools');
 check("the same place on every page",Math.abs(tb5.l-tb4.l)<=1&&Math.abs(tb5.t-tb4.t)<=1,{tb4,tb5});
 await p.shot(SP+"/toolbar-desk.png");

 /* the style panel: folded by default, a toggle right before AI */
 const ED=`(()=>{const b=document.querySelector('.th-board');const k=Object.keys(b).find(k=>k.startsWith('__reactContainer'));const st=[b[k]];while(st.length){const f=st.pop();if(!f)continue;const s=f.stateNode;if(s&&s.scene&&typeof s.getSceneElementsIncludingDeleted==='function')return s;if(f.child)st.push(f.child);if(f.sibling)st.push(f.sibling)}return null})()`;
 const ed=()=>ev(`(()=>{const a=${ED},s=a.state;return {tool:s.activeTool.type,sel:Object.keys(s.selectedElementIds).filter(k=>s.selectedElementIds[k]).sort().join(),els:a.scene.getNonDeletedElements().map(e=>[e.id,e.type,e.strokeColor,e.x,e.y,e.width,e.height,e.version].join()).join('|')}})()`);
 const panel=()=>visible('#thought-canvas .selected-shape-actions');
 const pBtn=()=>ev(`(()=>{const b=document.querySelector('.th-tools [data-props]');return b?{next:b.nextElementSibling&&b.nextElementSibling.hasAttribute('data-ai'),svg:!!b.querySelector('svg'),on:b.classList.contains('th-active'),pressed:b.getAttribute('aria-pressed')}:null})()`);
 {const b=await pBtn();check("style toggle: in our toolbar right before AI, an icon, shown off",b&&b.next&&b.svg&&!b.on&&b.pressed==="false",b);}
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(200);
 check("freehand: the style panel is hidden",!(await panel()));
 {const a=await ed();await p.clickOn('.th-tools [data-props]');await wait(300);const z=await ed();const b=await pBtn();
  check("a tap on the toggle shows the panel, the toggle shown active",await panel()&&b.on&&b.pressed==="true",b);
  check("…the tool, the selection and the elements unchanged",JSON.stringify(a)===JSON.stringify(z),[a,z]);}
 {const a=await ed();await p.clickOn('.th-tools [data-props]');await wait(300);const z=await ed();
  check("a second tap hides it again",!(await panel())&&!(await pBtn()).on);
  check("…the tool, the selection and the elements unchanged",JSON.stringify(a)===JSON.stringify(z)&&z.tool==="freedraw",[a,z]);}
 /* a rectangle, selected: the panel stays folded until asked for, then restyles it */
 await p.clickOn('.th-tools [data-tool="rectangle"]');await wait(150);
 {const c=await rect('#thought-canvas canvas.interactive'),x=c.l+c.w*0.5,y=c.t+c.h*0.45;
  await p.mouse("mouseMoved",x,y,{buttons:0});await p.mouse("mousePressed",x,y,{buttons:1,clickCount:1});
  for(let i=1;i<=8;i++){await p.mouse("mouseMoved",x+i*15,y+i*10,{buttons:1});await wait(16)}
  await p.mouse("mouseReleased",x+120,y+80,{buttons:0,clickCount:1});await wait(400);}
 {const a=await ed();
  check("a selected rectangle: the panel still folded",a.sel.length>0&&a.tool==="selection"&&!(await panel()),a);
  await p.clickOn('.th-tools [data-props]');await wait(300);const z=await ed();
  check("open with a selection: the panel shows; tool and selection unchanged",await panel()&&z.tool===a.tool&&z.sel===a.sel&&z.els===a.els,[a,z]);
  const before=await ev(`(${ED}).scene.getNonDeletedElements().find(e=>e.type==='rectangle').strokeColor`);
  const pick=await ev(`(()=>{const b=[...document.querySelectorAll('#thought-canvas .selected-shape-actions .color-picker__button')].find(b=>b.title&&!b.classList.contains('active')&&!b.classList.contains('active-color'));if(!b)return null;b.click();return b.title})()`);
  await wait(300);
  const after=await ev(`(${ED}).scene.getNonDeletedElements().find(e=>e.type==='rectangle').strokeColor`);
  check("…and a selected element can be restyled from it",pick&&after!==before,{pick,before,after});}
 /* remembered on this device */
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('.th-tools [data-props]')&&!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(800);
 await p.clickOn('.th-tools [data-tool="freedraw"]');await wait(200);
 check("reload: the panel is still open, the toggle active",await panel()&&(await pBtn()).on&&await ev(`localStorage.getItem('shsf-thought-props')==='1'`));
 await p.clickOn('.th-tools [data-props]');await wait(300);
 await p.goto(`${B}/`);await wait(1500);await ev(errs);
 await until(()=>ev(`!!document.querySelector('.th-tools [data-props]')&&!!document.querySelector('#thought-canvas canvas.static')`),20000);await wait(800);
 check("reload after closing: folded again",!(await panel())&&!(await pBtn()).on&&await ev(`localStorage.getItem('shsf-thought-props')==='0'`));

 /* phone width: fully on screen */
 await p.emulate({width:390,height:844,dpr:2,mobile:true});await wait(1200);
 const ph=await rect('.th-board'),tp=await rect('.th-tools');
 check("at phone width it stays fully on screen",tp.l>=ph.l-0.5&&tp.r<=ph.r+0.5&&tp.t>=ph.t-0.5&&tp.b<=ph.b+0.5&&tp.r<=390,{tp,ph});
 check("phone: Excalidraw's own top bar stays hidden",!(await visible('#thought-canvas .App-top-bar')));
 await p.shot(SP+"/toolbar-phone.png");
 await p.clickOn('.th-tools [data-tool="rectangle"]');await wait(200);
 check("phone: tools still select",JSON.stringify(await active())==='["rectangle"]');
 await p.emulate({width:1024,height:1366,dpr:2,mobile:true});await wait(900);
 const ip=await rect('.th-board'),ti=await rect('.th-tools');
 check("iPad portrait: on screen, still bottom left",ti.l>=ip.l&&ti.r<=ip.r&&ti.b<=ip.b+0.5&&Math.abs(ti.l-(ip.l+8))<=2&&Math.abs(ti.b-(ip.b-8))<=2,{ti,ip});
 check("no page errors",(await ev(`window.__errs`)).length===0,await ev(`window.__errs`));
}catch(e){console.log("FAIL crashed",e.message);bad++}
finally{await b.close();rmSync(pa,{recursive:true,force:true});}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
