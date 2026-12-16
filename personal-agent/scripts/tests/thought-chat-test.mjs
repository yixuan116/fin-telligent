import { launch } from "../cdp.mjs";
import { rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
const SP=process.env.PA_TEST_RUN, B="http://127.0.0.1:8799";
const W=process.env.PA_WRANGLER;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mk=pg=>async e=>{await pg.eval(`window.__r=undefined;(async()=>{try{window.__r=JSON.stringify(await (0,eval)(${JSON.stringify(e)}))}catch(x){window.__r=JSON.stringify({__err:String(x)})}})()`);for(let i=0;i<400;i++){const v=await pg.eval(`window.__r`);if(typeof v==='string')return JSON.parse(v);await wait(50)}throw new Error('no result: '+e.slice(0,80))};
let ok=0,bad=0;const check=(n,c,x)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(x))};
const pa=SP+"/chrome-prof-chat1",pb=SP+"/chrome-prof-chat2";[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));
execFileSync("zsh",[SP+"/wipe-thought-local.sh"],{stdio:["ignore","ignore","inherit"]});
/* LOCAL dev store only */
const d1=(sql)=>JSON.parse(execFileSync(W,["d1","execute","a-y-thought","--local","--persist-to",SP+"/wr","--json","--command",sql],{cwd:SP+"/dev",stdio:["ignore","pipe","ignore"]}).toString())[0].results;
d1("DELETE FROM page_chats; DELETE FROM page_summaries");
let ck;const cookie=async()=>ck||(ck=(await fetch(B+"/join?t=ADMINTOKEN",{redirect:"manual"})).headers.get("set-cookie").split(";")[0]);
const api=async(m,p,body)=>{const r=await fetch(B+"/api/thought"+p,{method:m,headers:{cookie:await cookie(),...(body?{"content-type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});return [r.status,await r.json().catch(()=>null)]};
const errs=`window.__errs=[];addEventListener('error',e=>__errs.push(e.message));addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));true`;
const until=async(f,ms)=>{const t=Date.now();while(Date.now()-t<ms){if(await f())return Date.now()-t;await wait(200)}return -1};
const b1=await launch(pa,{size:"1280,900"}),b2=await launch(pb,{size:"1280,900"});
try{
 const [,t]=await api("GET","/tree");const topic=t.topics[0].id,p1=t.pages[0].id;
 const [,np]=await api("POST",`/topics/${topic}/pages`);const p2=np.page.id;
 const setup=async(b,tok)=>{const p=await b.page("about:blank"),ev=mk(p);await p.emulate({width:1280,height:900,dpr:1,mobile:false});
  await p.goto(`${B}/join?t=${tok}`);await wait(1200);await ev(errs);
  await ev(`window.__chatPosts=[];const f=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/chat')&&o&&o.method==='POST')window.__chatPosts.push({at:Date.now(),body:JSON.parse(o.body)});return f(u,o)};true`);
  if(!(await ev(`document.body.classList.contains('thought-open')`)))await p.clickOn('[data-thought]');
  await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&!!document.querySelector('.th-page')`),20000);await wait(1000);
  return [p,ev]};
 const [A,ev]=await setup(b1,"ADMINTOKEN");
 if((await ev(`document.querySelector('.th-page.th-on').dataset.page`))!==String(p1)){await A.clickOn(`[data-page="${p1}"]`);await wait(1500)}
 const box=await ev(`(()=>{const c=document.querySelector('#thought-canvas canvas.interactive');const r=c.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
 const write=async(word,fx=0.5,fy=0.4)=>{await A.clickOn('.th-tools [data-tool="text"]');await wait(250);await A.click(box.x+box.w*fx,box.y+box.h*fy);await wait(350);await A.type(word);await wait(200);await A.clickOn('.th-tools [data-tool="freedraw"]');await wait(1500)};
 const say=(e,text)=>e(`(()=>{const q=document.getElementById('q');q.value=${JSON.stringify(text)};document.getElementById('form').requestSubmit();return true})()`);
 const msgs=e=>e(`[...document.querySelectorAll('#msgs .m')].map(m=>m.className.replace(/\\s+/g,' ')+' | '+m.textContent)`);
 const lastAi=e=>e(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')];return a.length?a[a.length-1].textContent:''})()`);
 const rows=pid=>d1(`SELECT role,text FROM page_chats WHERE page_id=${pid} ORDER BY id`);

 /* 1. the card is gone; the dock is the page's */
 check("the summary card and its toggle are gone",await ev(`!document.querySelector('.th-sum,.th-sfold,.th-srun')`));
 check("dock shown, asking about this page",await ev(`getComputedStyle(document.getElementById('dock')).display!=='none'&&document.getElementById('q').placeholder==='Ask about this page'`));
 check("a fresh page has an empty conversation",(await msgs(ev)).length===0,await msgs(ev));

 /* 2. a message gets an answer about the open page */
 await write("Budget");
 await say(ev,"What is on this page?");
 const sawReading=await until(async()=>(await msgs(ev)).some(m=>/wait/.test(m)&&/Reading…/.test(m)),2500);
 check("while the model works, a quiet Reading… turn",sawReading>=0,await msgs(ev));
 check("my message shows at once",(await msgs(ev)).some(m=>/^m me/.test(m)&&/What is on this page\?/.test(m)));
 await until(async()=>/The page says/.test(await lastAi(ev)),9000);
 const a1=await lastAi(ev);
 check("answer about the open page: its text and a PNG",/The page says: Budget/.test(a1)&&/png yes/.test(a1),a1);
 check("Reading… gone afterwards",!(await msgs(ev)).some(m=>/Reading…/.test(m)));
 const post1=(await ev(`__chatPosts`))[0];
 check("request carries the PNG, the texts and the scene version",post1&&post1.body.image.startsWith("data:image/png;base64,")&&post1.body.texts.includes("Budget")&&Number.isInteger(post1.body.scene_version),post1&&Object.keys(post1.body));
 check("stored per page: user then assistant",JSON.stringify(rows(p1).map(r=>r.role))==='["user","assistant"]',rows(p1));

 /* 3. at most one request every 3 seconds per session */
 await say(ev,"And the second idea?");
 await until(async()=>(await ev(`__chatPosts.length`))===2,8000);
 const posts=await ev(`__chatPosts`);
 check("the next request waits out 3 seconds",posts.length===2&&posts[1].at-posts[0].at>=2950,posts.map(p=>p.at));
 await until(async()=>rows(p1).length===4,8000);
 check("the last turns of this page's chat go along (history)",/history 2/.test(await lastAi(ev)),await lastAi(ev));

 /* 4. a summary in chat: read again when the drawing changed, stored one when it matches */
 await wait(500);
 await say(ev,"总结一下");
 await until(async()=>/标题\s*Budget/.test(await lastAi(ev)),9000);
 const s1=await lastAi(ev);
 check("总结一下: title, key points and tags, labelled in Chinese",/标题\s*Budget/.test(s1)&&/要点/.test(s1)&&/about Budget/.test(s1)&&!/- about/.test(s1)&&/标签\s*stub\s·\stest/.test(s1),s1);
 const sumRow=d1(`SELECT * FROM page_summaries WHERE page_id=${p1}`)[0];
 check("…read now and stored as the page's summary",!!sumRow&&sumRow.title==="Budget",sumRow);
 check("…and the Untitled page took its title",(await ev(`document.querySelector('[data-page="${p1}"]').textContent`))==="Budget");
 await wait(3100);
 await say(ev,"summarize");
 await until(async()=>/^Title\s/.test(await lastAi(ev)),9000);
 const s2=await lastAi(ev);
 const sumRow2=d1(`SELECT * FROM page_summaries WHERE page_id=${p1}`)[0];
 check("summarize on an unchanged page: the stored summary, in English, not read again",/^Title\s*Budget/.test(s2)&&/Key points/.test(s2)&&/Tags\s/.test(s2)&&sumRow2.created_at===sumRow.created_at,[s2,sumRow2.created_at,sumRow.created_at]);

 /* 5. failure: one muted line, my message kept, back in the box */
 await wait(3100);
 const n5=rows(p1).length;
 await say(ev,"FAIL this one");
 await until(async()=>(await ev(`document.querySelectorAll('#msgs .th-fail').length`))===1,9000);
 const m5=await msgs(ev);
 check("failure: one short muted line",m5.filter(m=>/th-fail/.test(m)).length===1&&(await ev(`parseFloat(getComputedStyle(document.querySelector('#msgs .th-fail')).fontSize)<15`)),m5);
 check("failure: my message stays on screen",/FAIL this one/.test(m5[m5.length-2]),m5.slice(-2));
 check("failure: my message is back in the box to resend",(await ev(`document.getElementById('q').value`))==="FAIL this one");
 check("failure: nothing stored",rows(p1).length===n5,rows(p1).length);

 /* 6. each page shows its own history */
 await ev(`document.getElementById('q').value='';true`);
 await A.clickOn(`[data-page="${p2}"]`);await wait(1800);
 check("another page: its own (empty) conversation",(await msgs(ev)).length===0,await msgs(ev));
 await wait(1500);
 await say(ev,"what's here?");
 await until(async()=>/empty/.test(await lastAi(ev)),9000);
 check("an empty page says so, without inventing",/This page is empty/.test(await lastAi(ev)),await lastAi(ev));
 await A.clickOn(`[data-page="${p1}"]`);await wait(1800);
 const back1=await msgs(ev);
 check("back on the first page: its own history, not the other's",back1.length===10&&/th-fail/.test(back1[9])&&/FAIL this one/.test(back1[8])&&back1.some(m=>/The page says: Budget/.test(m))&&!back1.some(m=>/empty/.test(m)),back1);

 /* 7. a second session sees the same history within about 10 seconds */
 const [Bp,evB]=await setup(b2,"ALEXTOKEN");
 if((await evB(`document.querySelector('.th-page.th-on').dataset.page`))!==String(p1)){await Bp.clickOn(`[data-page="${p1}"]`);await wait(1800)}
 check("second session: same history on opening",(await msgs(evB)).length===8,await msgs(evB));
 await wait(3100);
 await say(ev,"Anything about dates?");
 await until(async()=>rows(p1).length===10,9000);
 const seen=await until(async()=>(await msgs(evB)).some(m=>/Anything about dates\?/.test(m))&&(await msgs(evB)).length===10,12000);
 check("second session picks up the new turns within ~10 s",seen>=0&&seen<=10500,seen);

 /* 8. reload: history is kept */
 await A.goto(`${B}/`);await wait(1200);
 await until(()=>ev(`!!document.querySelector('#thought-canvas canvas.static')&&document.querySelectorAll('#msgs .m').length===10`),20000);
 check("after a reload the page's history is shown",(await msgs(ev)).length===10);

 /* 9. Calendar: its own dock, context and tools, on the shared model */
 await ev(errs);
 await ev(`window.__chatPosts=[];const f3=window.fetch;window.fetch=(u,o)=>{if(String(u).includes('/api/thought')&&String(u).includes('/chat')&&o&&o.method==='POST')window.__chatPosts.push(1);return f3(u,o)};true`);
 await A.clickOn('#tabs .tab[data-id="cal"]');await wait(800);
 check("Calendar: placeholder back",await ev(`document.getElementById('q').placeholder==='Add a plan, or change the page'`));
 check("Calendar: its own conversation, none of the page's",!(await msgs(ev)).some(m=>/Budget|Anything about dates/.test(m)),await msgs(ev));
 await say(ev,"Interview Dec 3 2pm");await wait(3000);
 const cal=await ev(`(()=>{const a=[...document.querySelectorAll('#msgs .m.ai')];return a[a.length-1].innerHTML})()`);
 check("Calendar: the event added through Calendar's own add_event tool",/^Added Interview, Dec 3 at 2pm\.$/.test(cal)&&(await wait(2000),await ev(`fetch('/api/state').then(r=>r.json()).then(d=>d.state.events.some(e=>e.title==='Interview'&&/-12-03$/.test(e.date)&&e.time==='14:00'))`))===true,cal);
 check("Calendar message never reaches the page chat",(await ev(`__chatPosts.length`))===0);
 await say(ev,"hello there");await wait(2000);
 check("Calendar's other message: the shared model answers, with Calendar's tools",/^Stub answer to "hello there" · tools \d+ · tab Calendar/.test(await lastAi(ev))&&!/tools 0/.test(await lastAi(ev)),await lastAi(ev));
 await A.clickOn('[data-thought]');await wait(1500);
 check("back on Train of Thought: the page's history again",(await msgs(ev)).length===10&&await ev(`document.getElementById('q').placeholder==='Ask about this page'`));

 /* 10. server: routes and backup */
 const [g404]=await api("GET",`/pages/999999/chat`);
 const [p400]=await api("POST",`/pages/${p1}/chat`,{text:"",scene_version:1,empty:true});
 check("server: unknown page 404, empty message 400",g404===404&&p400===400,[g404,p400]);
 const [vs,v]=await api("GET",`/pages/${p1}/version`);
 check("version check carries the chat's last turn",vs===200&&v.chat>0,v);
 const bk=await api("POST","/backup");
 check("daily backup carries page_chats",bk[0]===200&&bk[1].chats===d1("SELECT COUNT(*) n FROM page_chats")[0].n,bk[1]);
 check("no page errors",(await ev(`window.__errs`)).length===0&&(await evB(`window.__errs`)).length===0,[await ev(`window.__errs`),await evB(`window.__errs`)]);
 await A.clickOn(`[data-page="${p1}"]`);await wait(800);await A.shot(SP+"/thought-chat.png");
}catch(e){console.log("FAIL crashed",e.stack);bad++}
finally{await b1.close();await b2.close();[pa,pb].forEach(d=>rmSync(d,{recursive:true,force:true}));}
console.log(`${ok} passed, ${bad} failed`);
process.exit(0);
