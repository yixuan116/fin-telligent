const B="http://127.0.0.1:8799";
for(let i=0;i<60;i++){try{await fetch(B+"/");break}catch{await new Promise(r=>setTimeout(r,500))}}
const join=async t=>{const r=await fetch(`${B}/join?t=${t}`,{redirect:"manual"});return r.headers.get("set-cookie").split(";")[0]};
const A=await join("ADMINTOKEN"),X=await join("ALEXTOKEN");
const call=(ck,m,p,b)=>fetch(B+p,{method:m,headers:{cookie:ck,"content-type":"application/json"},body:b&&JSON.stringify(b)}).then(async r=>[r.status,await r.json()]);
let ok=0,bad=0;const check=(n,c,extra)=>{c?ok++:bad++;console.log(c?"PASS":"FAIL",n,c?"":JSON.stringify(extra))};
check("admin access",(await call(A,"GET","/api/pipeline/access"))[1].admin===true);
check("alex access 404",(await call(X,"GET","/api/pipeline/access"))[0]===404);
check("server module not served",(await fetch(B+"/pipeline/server/api.js")).status===404);
check("ui module served",(await fetch(B+"/pipeline/ui.js")).status===200);
check("alex GET 404",(await call(X,"GET","/api/pipeline"))[0]===404);
check("alex import 404",(await call(X,"POST","/api/pipeline/import",{people:[{full_name:"z",company:"z"}]}))[0]===404);
check("alex patch 404",(await call(X,"PATCH","/api/pipeline/people/1",{title:"x"}))[0]===404);
const im=await call(A,"POST","/api/pipeline/import",{people:[
 {full_name:"Dana Lee",company:"Acme",title:"VP Finance",role_type:"hm"},
 {full_name:"Sam Ortiz",company:"Acme",title:"Director FP&A",role_type:"hm",reports_to_name:"Dana Lee",reports_to_confidence:"confirmed"},
 {full_name:"Ana Ruiz",company:"Acme",title:"Controller",role_type:"hm",reports_to_name:"Dana Lee"},
 {full_name:"Kim Park",company:"Acme",title:"Talent Partner",role_type:"recruiter"},
 {full_name:"Jo Wu",company:"Globex",title:"CFO",role_type:"hm"},
 {full_name:"Lee M.",company:"Globex",title:"FP&A Lead",role_type:"poster",name_incomplete:true}],
 posts:[{full_name:"Sam Ortiz",company:"Acme",hiring_for:"Senior FP&A Analyst",post_date:"2026-12-01",link:"example.com/job/1",source_screenshot:"s1.png"},
 {full_name:"Sam Ortiz",company:"Acme",hiring_for:"FP&A Manager",post_date:"2026-12-03",source_screenshot:"s2.png"},
 {full_name:"Jo Wu",company:"Globex",hiring_for:"Controller",post_date:"2026-11-20",source_screenshot:"s3.png"},
 {full_name:"Lee M.",company:"Globex",hiring_for:"Analyst",source_screenshot:"s4.png"}]});
check("import counts",im[1].people.created===6&&im[1].posts.created===4,im);
const re=await call(A,"POST","/api/pipeline/import",{people:[{full_name:" dana lee ",company:"ACME",title:"SVP Finance"}],posts:[{full_name:"Sam Ortiz",company:"Acme",hiring_for:"Senior FP&A Analyst II",source_screenshot:"s1.png"}]});
check("reimport dedupes",re[1].people.updated===1&&re[1].posts.updated===1&&re[1].people.created===0&&re[1].posts.created===0,re);
await call(A,"PATCH","/api/pipeline/people/1",{title:"CFO (by hand)",by:"manual"});
const ag=await call(A,"PATCH","/api/pipeline/people/1",{title:"agent title",email:"d@acme.example"});
check("agent skips manual field",ag[1].row.title==="CFO (by hand)"&&ag[1].row.email==="d@acme.example"&&ag[1].kept.includes("title"),ag);
const ag2=await call(A,"POST","/api/pipeline/people",{full_name:"Dana Lee",company:"Acme",title:"again"});
check("agent create matches + keeps manual",ag2[1].matched&&ag2[1].row.title==="CFO (by hand)",ag2);
// Make a deletable person and a deleted post
const t=await call(A,"POST","/api/pipeline/people",{full_name:"Temp Person",company:"Initech"});
await call(A,"POST","/api/pipeline/posts",{person_id:t[1].row.id,hiring_for:"Temp role",source_screenshot:"s9.png"});
check("soft delete",(await call(A,"DELETE",`/api/pipeline/people/${t[1].row.id}`))[1].ok===true);
const rc=await call(A,"POST","/api/pipeline/people",{full_name:"temp person",company:"initech"});
check("never recreate deleted person",rc[1].skipped==="deleted",rc);
const rp=await call(A,"POST","/api/pipeline/import",{people:[{full_name:"Temp Person",company:"Initech"}],posts:[{person_id:t[1].row.id,hiring_for:"x",source_screenshot:"s9.png"}]});
check("import skips deleted",rp[1].people.skipped===1&&rp[1].people.created===0&&rp[1].posts.created===0,rp);
const up=await call(A,"PATCH",`/api/pipeline/people/${t[1].row.id}`,{title:"revive?"});
check("agent update of deleted skipped",up[1].skipped==="deleted",up);
check("loop refused",(await call(A,"PATCH","/api/pipeline/people/1",{reports_to:2,by:"manual"}))[0]===400);
check("bad enum refused",(await call(A,"PATCH","/api/pipeline/people/1",{role_type:"boss",by:"manual"}))[0]===400);
const L=(await call(A,"GET","/api/pipeline"))[1];
check("list hides deleted",!L.people.some(p=>p.full_name==="Temp Person")&&!L.posts.some(q=>q.hiring_for==="Temp role"),L);
check("reports_to resolved",L.people.find(p=>p.full_name==="Sam Ortiz").reports_to===1&&L.people.find(p=>p.full_name==="Sam Ortiz").reports_to_confidence==="confirmed");
check("state untouched",(await call(A,"GET","/api/state"))[1].state===null);
const bk=await call(A,"POST","/api/pipeline/backup");
check("pipeline backup file",bk[1].key&&bk[1].key.startsWith("pipeline/daily/")&&bk[1].people>=6,bk);
check("alex backup 404",(await call(X,"POST","/api/pipeline/backup"))[0]===404);
const sch=await fetch(B+"/__scheduled?cron=17+11+*+*+*");check("scheduled run ok",sch.ok,await sch.text());
console.log(`${ok} passed, ${bad} failed`);
