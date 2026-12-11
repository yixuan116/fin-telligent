const B="http://127.0.0.1:8799";
const ck=(await fetch(`${B}/join?t=ADMINTOKEN`,{redirect:"manual"})).headers.get("set-cookie").split(";")[0];
const H={cookie:ck,"content-type":"application/json"};
const people=[],posts=[];
for(let i=0;i<40;i++){people.push({full_name:`Person ${String(i).padStart(2,"0")}`,company:`Co ${i%6}`,title:`Finance Manager ${i}`,role_type:"hm"});posts.push({full_name:`Person ${String(i).padStart(2,"0")}`,company:`Co ${i%6}`,hiring_for:`Role ${i}`,source_screenshot:`seed2-${i}`})}
people.push({full_name:"Rec One",company:"Co 1",title:"Recruiter · Talent Lead",role_type:"recruiter"});
people.push({full_name:"Rec Two",company:"Co 2",title:"Recruiter · Recruiter · Doubled",role_type:"recruiter"});
people.push({full_name:"Rec Hand",company:"Co 3",title:"Recruiter · Typed by hand",role_type:"recruiter"});
people.push({full_name:"Hm Prefixed",company:"Co 4",title:"Recruiter · not a recruiter",role_type:"hm"});
const r=await (await fetch(B+"/api/pipeline/import",{method:"POST",headers:H,body:JSON.stringify({people,posts})})).json();
const L=await (await fetch(B+"/api/pipeline",{headers:H})).json();
const hand=L.people.find(p=>p.full_name==="Rec Hand");
await fetch(B+"/api/pipeline/people/"+hand.id,{method:"PATCH",headers:H,body:JSON.stringify({title:"Recruiter · Typed by hand",by:"manual"})});
console.log("seeded",r.people.created,r.posts.created);
