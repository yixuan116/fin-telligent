/* Web addresses in page blocks: a link while the block is not being
   edited, plain text while it is, and the stored text never changes. Runs
   on the fixture state's Key Materials page. */
import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const ev=async(pg,e)=>{await pg.eval(`window.__r=undefined;(async()=>{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))})()`);for(let i=0;i<100;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const CID="c1795812602618608", URL="https://ocs.yale.edu/resources/how-to-find-email-addresses-for-networking/";
const TEXT=`Networking tips: ${URL} and ftp://example.com/x stays text.`;
const prof=SP+"/chrome-prof-link";rmSync(prof,{recursive:true,force:true});
const b=await launch(prof,{size:"1300,950"});
try{
 const p=await b.page("about:blank");
 await p.goto(`${B}/join?t=ADMINTOKEN`);await wait(1500);
 await ev(p,`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`);
 await p.clickOn(`#tabs .tab[data-id="${CID}"]`);await wait(600);
 const box=`[data-bt="1"]`;
 await p.clickOn(box);await wait(200);
 await ev(p,`(()=>{const el=document.querySelector('${box}');const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);document.execCommand('insertText',false,${JSON.stringify(TEXT)});return true})()`);
 await wait(300);await p.clickOn(`.ptitle`);await wait(1500);
 const a=await ev(p,`(()=>{const a=[...document.querySelectorAll('${box} a')];return a.map(x=>({cls:x.className,href:x.getAttribute('href'),text:x.textContent,target:x.target,color:getComputedStyle(x).color,deco:getComputedStyle(x).textDecorationLine}))})()`);
 check("the address shows as one link, same text, new tab",a.length===1&&a[0].cls==="blink"&&a[0].href===URL&&a[0].text===URL&&a[0].target==="_blank",a);
 const blue=await ev(p,`(()=>{const s=document.createElement('span');s.style.color='var(--blue)';document.body.appendChild(s);const c=getComputedStyle(s).color;s.remove();return c})()`);
 check("in the app's link colour, not underlined at rest",a[0]&&a[0].color===blue&&a[0].deco==="none",{a:a[0],blue});
 check("text around it unchanged, ftp stays text",await ev(p,`document.querySelector('${box}').innerText===${JSON.stringify(TEXT)}`));
 // a click on the link opens it and does not start editing
 await ev(p,`window.__opened=[];window.open=(...x)=>{__opened.push(x);return null};true`);
 await p.clickOn(`${box} a.blink`);await wait(300);
 const op=await ev(p,`__opened`);
 check("clicking the link opens it in a new tab",op.length===1&&op[0][0]===URL&&op[0][1]==="_blank",op);
 check("and the block is not being edited",await ev(p,`document.activeElement!==document.querySelector('${box}')&&!!document.querySelector('${box} a.blink')`));
 // a click on the plain text before it starts editing, with plain text
 const r=await ev(p,`(()=>{const t=document.querySelector('${box}').firstChild;const rg=document.createRange();rg.setStart(t,3);rg.setEnd(t,4);const q=rg.getBoundingClientRect();return {x:q.left+q.width/2,y:q.top+q.height/2}})()`);
 await p.click(r.x,r.y);await wait(300);
 check("clicking the text before it enters editing",await ev(p,`document.activeElement===document.querySelector('${box}')`));
 check("while editing, the block is plain text",await ev(p,`!document.querySelector('${box} a')&&document.querySelector('${box}').childNodes.length===1&&document.querySelector('${box}').textContent===${JSON.stringify(TEXT)}`));
 check("the caret is where it was clicked",await ev(p,`(()=>{const s=getSelection();return s.anchorNode&&s.anchorNode.parentNode===document.querySelector('${box}')&&s.anchorOffset>=3&&s.anchorOffset<=4})()`));
 check("no link opened by that click",(await ev(p,`__opened.length`))===1);
 // leaving the block draws the link again
 await p.clickOn(`.ptitle`);await wait(300);
 check("leaving the block turns it back into a link",await ev(p,`document.querySelector('${box} a.blink')?.getAttribute('href')===${JSON.stringify(URL)}`));
 await wait(2500);
 const st=await ev(p,`fetch('/api/state').then(r=>r.json()).then(d=>d.state.pages['${CID}'])`);
 check("stored block text is unchanged, plain",st[0].text===TEXT&&!/<a/.test(JSON.stringify(st)),st);
 check("no page errors",await ev(p,`__errs.length===0`),await ev(p,`__errs`));
}finally{await b.close()}
rmSync(prof,{recursive:true,force:true});
console.log(`${ok} passed, ${bad} failed`);
