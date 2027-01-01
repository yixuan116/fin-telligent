/* The New Year countdown, scene 3: the approved drawing (see engine.js). */
paCountdownScene(({R,curve,glow,dot,scene})=>{
/* ===== scene 3: the interviews. The curtains draw back, she walks on, the light comes down, and she makes her case to the three across the table: a line that climbs ===== */
{
const F=478,L=118,RT=882,TOP=44,TIE=356,MID=500,PX=348,LX=404;/* PX: where she stands, LX: where the lamp hangs */
const row=n=>Array.from({length:n},()=>[R(),(R()+R()-1)*.9,(R()+R()-1)*.9,R(.35,1),R()]);
const ease=v=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
/* a curtain: how far it reaches in at height y; o 0 closed, 1 swept back to its tie */
const lerp=(a,b,t)=>a+(b-a)*t,reach=(y,o)=>{const open=y<TIE?lerp(168,82,Math.pow(ease((y-TOP)/(TIE-TOP)),1.15)):lerp(82,118,Math.pow((y-TIE)/(F+16-TIE),.7));return lerp(384,open,o)};
const YS=Array.from({length:23},(_,i)=>TOP+(F+16-TOP)*i/22),N=96,FOLD=9;
const velvet=Array.from({length:N},(_,i)=>{const u=(i+.5)/N,w=.5+.5*Math.cos(u*FOLD*6.283+Math.sin(u*9)*.9),l=Math.pow(w,1.6)*(.45+.55*u);return`rgb(${26+150*l|0},${7+26*l|0},${17+34*l|0})`});
const HEM=[row(300),row(300)],EDGE=[row(520),row(520)],CREST=[0,1].map(()=>Array.from({length:1300},()=>[(Math.floor(R()*FOLD)+R(-.09,.09))/FOLD,R(),R(.3,.85),R()])),FRINGE=Array.from({length:900},()=>[R(),R(),R(.35,.9),R()]);
const oval=(x,y,a,b)=>Array.from({length:12},(_,i)=>[x+Math.cos(i/12*6.283)*a,y+Math.sin(i/12*6.283)*b]);
/* her, coming toward us: a little black dress, sleeveless, close at the waist and full at the hem; heels, hair drawn back. 100 units tall.
   A classical ballet walk: hips and shoulders level and still, her height never changing, each foot set down in front of
   the other, the toe leading low along the floor, turned out; arms low, open and held */
const STEP=26,mid=(a,b,t=.5)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
const limb=(p,w)=>{const a=[],b=[];p.forEach(([x,y],i)=>{const m=p[Math.max(0,i-1)],n=p[Math.min(p.length-1,i+1)],l=Math.hypot(n[0]-m[0],n[1]-m[1])||1,u=(n[1]-m[1])/l,v=-(n[0]-m[0])/l;a.push([x+u*w[i],y+v*w[i]]);b.unshift([x-u*w[i],y-v*w[i]])});return a.concat(b)};
const her=(f,w,a=0)=>{/* a: her arm raised to the screen *//* f: steps taken, w: 1 walking, 0 standing at ease */
 const r=1-w,hx=0,hy=0,tilt=0,O=[];
 const foot=n=>{const q=(((f+n)%2)+2)%2;if(q<1)return{z:STEP*(.5-q),up:0,out:0};const v=q-1;return{z:STEP*(v*v*(3-2*v)-.5),up:Math.sin(v*3.1416)*1.1,out:Math.sin(v*3.1416)}};
 const legs=[0,1].map(n=>{const g=n?-1:1,{z,up,out}=foot(n);return{g,z:z*w,up:up*w,out:out*w}}).sort((a,b)=>a.z-b.z);
 for(const{g,z,up,out}of legs){const k=1+z*.007,hip=[hx+g*3.5,48+hy-g*tilt],an=[g*((.55+1.5*out)*w+1.9*r),93.4+z*.17-up],kn=[lerp(hip[0],an[0],.52)+g*.5*w,lerp(hip[1],an[1],.51)+Math.max(0,z)*.05],calf=[lerp(kn[0],an[0],.36)+g*.35,lerp(kn[1],an[1],.36)];
  O.push(limb([hip,mid(hip,kn),kn,calf,mid(calf,an,.6),[an[0],an[1]+1.6]],[3.2,2.7*k,1.75*k,1.95*k,1.2*k,.9*k]));
  const t=1+z*.012;const q=g*lerp(.12,.5,w),cq=Math.cos(q),sq=Math.sin(q);O.push([[-.95,.4],[-1.3,2.4],[-1.15,4.6],[-.5,6.9],[.1,7.7],[.7,6.9],[1.2,4.6],[1.3,2.4],[.95,.4]].map(([x,y])=>[an[0]+(x*cq+y*sq*.8)*t,an[1]+y*cq-x*sq*.4]))}
 const sx=0,sy=0,st=0,at=y=>{const t=Math.max(0,Math.min(1,(y-20)/28));return[lerp(sx,hx,t*t*(3-2*t)),lerp(sy,hy,t)]},tl=(x,y)=>x/8*lerp(st,tilt,Math.max(0,Math.min(1,(y-20)/28)))*-1;
 const body=p=>p.map(([x,y])=>{const[a,b]=at(y);return[x+a,y+b+tl(x,y)]});
 for(const g of[1,-1]){const S=[g*4.3,18.3],e=[g*lerp(8.9,9.6,w),lerp(35.4,33.8,w)],h=[g*lerp(10.4,12.4,w),lerp(48.2,45.4,w)],t=[g*lerp(10.7,13.2,w),lerp(52.8,49.9,w)];if(g>0&&a>0){/* lifted from the shoulder, elbow soft, palm open to the screen */const u=a*(2-a),arc=(p,x,y)=>{const o=Math.sin(a*3.1416)*2.2;p[0]=lerp(p[0],x,u)+o;p[1]=lerp(p[1],y,a)+o*.3};arc(e,13.6,27);arc(h,23.4,20.6);arc(t,27.9,18.1)}const el=a>0&&g>0?[lerp(S[0],e[0],.5),lerp(S[1],e[1],.5)-.5*a]:[g*lerp(7.3,8,w),lerp(27.2,26.6,w)],sh2=a>0&&g>0?[lerp(S[0]+1.75,lerp(S[0],e[0],.2),a),lerp(S[1]+2.6,lerp(S[1],e[1],.2)+.5,a)]:[S[0]+g*1.75,S[1]+2.6];O.push(limb([S,sh2,el,e,[lerp(e[0],h[0],.5)+g*.35*(1-a),lerp(e[1],h[1],.5)],h,mid(h,t),t],[1.1,1.6,1.5,1.22,1.12,.74,.92,.36]))}
 /* the dress in one line, close to the waist, easy at the hem; the hem follows a beat behind */
 const lag=Math.cos((f-.16)*2*Math.PI)*w,skirt=p=>body(p).map(([x,y],i)=>{const t=Math.max(0,(p[i][1]-40)/28);return[x+x/10*.5*lag*t*t,y+.3*lag*t]});
 O.push(skirt([[-2.9,16.8],[-4.4,17.6],[-5.6,18.9],[-6.1,20.8],[-5.9,23.4],[-5.6,26.6],[-4.7,30.6],[-3.9,34.6],[-4.7,38.4],[-6.2,43.4],[-7.4,49.5],[-8.5,56],[-9.7,62.4],[-10.9,68.2],[-7.4,69.7],[-3.8,68.9],[0,70],[3.8,69],[7.4,69.6],[10.9,68],[9.7,62.4],[8.5,56],[7.4,49.5],[6.2,43.4],[4.7,38.4],[3.9,34.6],[4.7,30.6],[5.6,26.6],[5.9,23.4],[6.1,20.8],[5.6,18.9],[4.4,17.6],[2.9,16.8],[0,18.8]]),body([[-1.45,10.2],[-1.4,13.4],[-1.8,15.3],[-3.4,16.7],[-5,17.7],[-4,21],[0,21.6],[4,21],[5,17.7],[3.4,16.7],[1.8,15.3],[1.4,13.4],[1.45,10.2]]));
 const H=p=>p.map(([x,y])=>[x+sx*.7,y+sy*.8]);
 O.push(H([[0,.9],[-1.9,1.3],[-3.3,2.9],[-3.7,5.2],[-3.4,7.7],[-2.5,10],[-1.2,11.7],[0,12.1],[1.2,11.7],[2.5,10],[3.4,7.7],[3.7,5.2],[3.3,2.9],[1.9,1.3]]),H([[-2.6,2.9],[-2.3,1],[-.9,-.5],[1,-.6],[2.4,.7],[2.8,2.9],[0,4]]));
 return{P:O.map(p=>curve(p)),fine:[[body([[-3,17.4],[-1.7,20],[0,21],[1.7,20],[3,17.4]]),.45],[body([[-3.8,34.8],[0,35.5],[3.8,34.8]]),.5],[skirt([[-1.8,37],[-3,48],[-4,58],[-5.4,69]]),.32],[skirt([[1.4,37],[2.2,48],[3,58],[4,69]]),.32],[H([[-3.1,4.6],[-1.4,2.7],[.6,2.4],[2.4,3.3],[3.3,5.2]]),.35]],ear:H([[3.3,9.5]])[0]}};
/* cut out against the light: blue before it, gold after */
const ink=(c,{P,fine,ear},x,y,sc,lit,seen)=>{c.save();c.translate(x,y-100*sc);c.scale(sc,sc);c.lineJoin=c.lineCap='round';
 for(const[q,k,a]of[[1.5,'#7F8FD8',.2*(1-lit)],[.5,'#B9C4F4',.6*(1-lit)],[2.8,'#FFC27C',.14*lit],[1.4,'#FFD9A0',.36*lit],[.55,'#FFF3DA',.95*lit]])if(a>.01){c.lineWidth=q;c.strokeStyle=k;c.globalAlpha=a*seen;P.forEach(p=>c.stroke(p))}
 c.globalAlpha=Math.min(1,seen*9);c.fillStyle=`rgb(${lerp(66,19,seen)|0},${lerp(66,11,seen)|0},${lerp(136,20,seen)|0})`;P.forEach(p=>c.fill(p));
 c.strokeStyle='#FFD9B0';c.lineWidth=.24;for(const[p,a]of fine){c.globalAlpha=a*(.2+.8*lit)*seen;c.stroke(curve(p,0))}c.globalAlpha=(.2+.8*lit)*seen;c.fillStyle='#FFF6DC';c.beginPath();c.ellipse(...ear,.28,.62,0,0,6.3);c.fill();c.restore()};
/* the three across the table, from behind, in the front row: [x, head, hair] */
const sh=(x,y,k)=>curve([[x-3.6*k,y+13*k],[x-5*k,y+18*k],[x-15*k,y+21.5*k],[x-22*k,y+27*k],[x-25.5*k,y+40*k],[x-26*k,y+70*k],[x+26*k,y+70*k],[x+25.5*k,y+40*k],[x+22*k,y+27*k],[x+15*k,y+21.5*k],[x+5*k,y+18*k],[x+3.6*k,y+13*k]]);
const PANEL=[[436,540,1.12,()=>[oval(0,0,9,12.2),oval(0,-5,9.6,8.6)]],[572,551,1.12,()=>[oval(0,0,8.4,11.6),oval(0,-13.6,4.8,4.2),oval(0,-3,9,9.6)]],[708,540,1.12,()=>[oval(0,0,8.4,11.6),[[.5,-13.2],[-5.6,-12],[-9.4,-7],[-10,-.5],[-9.2,6],[-7.4,11],[-4.4,14.6],[0,15.8],[4.4,14.6],[7.6,11],[9.6,6],[10.4,-.5],[9.8,-7],[6.4,-12]]]]].map(([x,y,k,f])=>[sh(x,y,k),...f().map(p=>curve(p.map(([a,b])=>[x+a*k,y+b*k])))]);
const panel=(c,lit)=>{/* the table beyond them, a page and a glass catching the light */
 c.globalAlpha=1;let g=c.createLinearGradient(326,0,818,0);g.addColorStop(0,'#1A0F16');g.addColorStop(.5,'#2E1A1C');g.addColorStop(1,'#1A0F16');c.fillStyle=g;c.beginPath();c.moveTo(366,563);c.lineTo(778,563);c.lineTo(806,640);c.lineTo(338,640);c.fill();
 g=c.createLinearGradient(366,0,778,0);g.addColorStop(0,'rgba(255,200,140,.1)');g.addColorStop(.5,'rgba(255,226,180,1)');g.addColorStop(1,'rgba(255,200,140,.1)');c.globalAlpha=.25+.7*lit;c.fillStyle=g;c.fillRect(366,562.4,412,1.2);
 for(const[x,w]of[[480,24],[620,26],[514,22]]){c.globalAlpha=.16+.6*lit;c.fillStyle='#F6DDB8';c.beginPath();c.moveTo(x,567);c.lineTo(x+w,567);c.lineTo(x+w+2,574);c.lineTo(x-2,574);c.fill()}
 c.lineJoin='round';for(const P of PANEL){for(const[w,k,a]of[[1.4,'#8E9CE0',.4*(1-lit)],[5,'#FFC27C',.13*lit],[2.4,'#FFD9A0',.35*lit],[1,'#FFF0D0',.9*lit]])if(a>.01){c.lineWidth=w;c.strokeStyle=k;c.globalAlpha=a;P.forEach(p=>c.stroke(p))}c.globalAlpha=1;c.fillStyle='#0D0812';P.forEach(p=>c.fill(p))}
 /* the light falls off down their backs, into the dark of the house */
 g=c.createLinearGradient(0,572,0,612);g.addColorStop(0,'rgba(10,7,16,0)');g.addColorStop(1,'#0A0710');c.globalAlpha=1;c.fillStyle=g;c.fillRect(310,572,524,140)};
/* the screen behind her: paper-white light, a few quiet bars, one line that climbs. on: lit, d: how far the line has drawn */
const SX=414,SY=150,SW=322,SH=212,CUR=t=>[SX+30+t*262,SY+172-128*Math.pow(t,1.75)-9*Math.sin(t*8.2)*(1-t)-4*t];
const screen=(c,on,d,T)=>{c.globalAlpha=1;c.fillStyle='#0A0B1E';c.fillRect(SX-5,SY-5,SW+10,SH+10);c.strokeStyle='#4A4A7C';c.lineWidth=.8;c.globalAlpha=.7;c.strokeRect(SX-5,SY-5,SW+10,SH+10);if(on<=0){c.globalAlpha=1;return}
 glow(c,SX+SW/2,SY+SH/2,330,'255,214,168',.3*on,230);c.globalAlpha=on;let g=c.createRadialGradient(SX+SW*.5,SY+SH*.45,10,SX+SW*.5,SY+SH*.5,230);g.addColorStop(0,'#FFFBF0');g.addColorStop(.7,'#FBEBD2');g.addColorStop(1,'#E9CFAE');c.fillStyle=g;c.fillRect(SX,SY,SW,SH);
 c.strokeStyle='#5A3A4A';c.lineWidth=.7;for(let i=0;i<4;i++){c.globalAlpha=.13*on;c.beginPath();c.moveTo(SX+26,SY+40+i*37);c.lineTo(SX+SW-22,SY+40+i*37);c.stroke()}
 c.globalAlpha=.75*on;c.lineWidth=1.1;c.beginPath();c.moveTo(SX+26,SY+24);c.lineTo(SX+26,SY+186);c.lineTo(SX+SW-22,SY+186);c.stroke();
 for(let i=0;i<8;i++){const t=(i+.5)/8,y=CUR(t)[1]+20,u=ease((d*1.25-t)/.25);c.globalAlpha=.26*on;c.fillStyle='#B98A6A';const h=Math.max(0,(SY+186-y)*.72*u);c.fillRect(SX+30+t*262-9,SY+186-h,18,h)}
 if(d>0){const n=Math.max(1,Math.round(90*d)),path=()=>{c.beginPath();for(let i=0;i<=n;i++)c.lineTo(...CUR(d*i/n))},e=CUR(d);c.lineCap=c.lineJoin='round';for(const[w,q,a]of[[9,'#D9763F',.16],[3.4,'#8E1F3A',1],[1,'#F0A06A',.85]]){c.lineWidth=w;c.strokeStyle=q;c.globalAlpha=a*on;path();c.stroke()}
  c.globalAlpha=on;c.fillStyle='#8E1F3A';c.beginPath();c.arc(...e,5.2,0,6.3);c.fill();c.fillStyle='#FFF3DC';c.beginPath();c.arc(...e,2.3,0,6.3);c.fill();c.globalAlpha=.35*on*(1-(T*.9)%1);c.strokeStyle='#8E1F3A';c.lineWidth=1.2;c.beginPath();c.arc(...e,6+14*((T*.9)%1),0,6.3);c.stroke()}
 c.globalAlpha=1};
const MOTE=Array.from({length:80},()=>({x:R(),p:R(),v:R(.05,.13),r:R(.4,1)}));
scene({name:'Interviews',secs:3.2,bloom:[500,104,108],phone:[1.3,500,322],ground:600,
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);glow(c,500,560,680,'190,96,104',.24,130);for(let i=0;i<160;i++)dot(c,R(-300,1300),R(-500,400),R(.3,.9),'#DDE6FF',R(.08,.5));c.globalAlpha=1},
 paint(c){/* the back of the stage, night blue, and the boards */
  let g=c.createLinearGradient(0,TOP,0,F);g.addColorStop(0,'#070A1C');g.addColorStop(.6,'#141736');g.addColorStop(1,'#3A2444');c.fillStyle=g;c.fillRect(L,TOP,RT-L,F-TOP);
  g=c.createLinearGradient(0,F,0,590);g.addColorStop(0,'#2A1820');g.addColorStop(.6,'#160D16');g.addColorStop(1,'#0A0710');c.fillStyle=g;c.fillRect(-4000,F,9000,4000);
  c.lineWidth=.6;c.strokeStyle='#FFC68A';for(let i=-22;i<=22;i++){c.globalAlpha=.09*(1-Math.abs(i)/24);c.beginPath();c.moveTo(MID+i*30,F);c.lineTo(MID+i*52,592);c.stroke()}c.globalAlpha=1;
c.globalAlpha=1},
 /* T: seconds. Three moves: the curtains draw back, she walks on, the light comes down and settles on her */
 live(c,T){const o=ease((T-.42)/1.35),hit=Math.max(0,Math.min(1,(T-1.86)/.22)),fl=T>2.02?Math.exp(-(T-2.02)*6):0,k=ease(hit)*(1+.55*fl)*(.97+.03*Math.sin(T*2.4)),swg=T>1.86?150*Math.exp(-(T-1.86)*7.5)*Math.cos((T-1.86)*11):0,cx=PX+swg,FY=F+40,ty=TOP+(FY-TOP)*ease(hit);let g;const on=ease((T-1.95)/.22),dr=ease((T-2.05)/.62);
  c.save();c.beginPath();c.rect(L,TOP,RT-L,560);c.clip();c.globalCompositeOperation='lighter';
  /* before the light: only the blue of an empty stage */
  glow(c,MID,F-90,390,'104,120,214',.42*(1-.75*Math.min(1,k)),210);
  c.globalCompositeOperation='source-over';screen(c,on,dr,T);c.globalCompositeOperation='lighter';
  if(k>0){glow(c,cx*.3+PX*.7,F-100,230,'255,190,122',.42*k,210);glow(c,cx*.3+PX*.7,F-108,104,'255,232,190',.66*k,136);
   const wd=(ty-TOP)/(FY-TOP);for(let j=0;j<7;j++){const s=j*7;g=c.createLinearGradient(0,TOP,0,ty);g.addColorStop(0,`rgba(255,226,176,${.085*k})`);g.addColorStop(.8,`rgba(255,210,152,${.036*k})`);g.addColorStop(1,'rgba(255,206,146,0)');c.fillStyle=g;c.beginPath();c.moveTo(LX-17+s*.3,TOP);c.lineTo(LX+17-s*.3,TOP);c.lineTo(lerp(LX,cx,wd)+lerp(17,118-s,wd),ty);c.lineTo(lerp(LX,cx,wd)-lerp(17,118-s,wd),ty);c.fill()}
   const fk=k*ease((hit-.6)/.4);glow(c,cx,FY,172*(1+.25*fl),'255,205,142',.72*fk,42);glow(c,cx,FY,110,'255,240,206',.6*fk,25);
   /* the ring of light that runs out across the boards as it lands */
   if(fl>.03){const q=1-fl;c.globalAlpha=fl*.6;c.strokeStyle='#FFE3B0';c.lineWidth=2.4*fl+.4;c.beginPath();c.ellipse(PX,FY,100+170*q,17+30*q,0,0,6.3);c.stroke();c.globalAlpha=1}}c.restore();
  /* her: from the dark at the back of the stage, unhurried, to her place beside the screen; then the arm opens toward it */
  const lit=Math.min(1,k),go=Math.max(0,Math.min(1,(T-.72)/1.25)),run=go<.6?go/.8:(go-Math.pow(go-.6,2)/.8)/.8,seen=ease((T-.8)/.4),SC=lerp(1.2,2.04,Math.pow(run,1.2)),HY=F+38-(2.04-SC)*40,x=lerp(392,PX,run),arm=ease((T-1.9)/.45);
  if(seen>0){c.globalAlpha=.5*seen;c.fillStyle='#120810';c.beginPath();c.ellipse(x,HY-1,SC*12,SC*1.7,0,0,6.3);c.fill();ink(c,her(2*run,1-ease((go-.76)/.24),arm),x,HY,SC,lit,seen);c.globalAlpha=1}
  if(lit>.02){c.save();c.globalCompositeOperation='lighter';for(const m of MOTE){const q=(m.p+T*m.v)%1,x=lerp(LX,PX,q)+(m.x*2-1)*(24+84*q)+swg*.6*q;dot(c,x+Math.sin(T+m.p*12)*4,TOP+70+(F-TOP-50)*q,m.r,m.p>.7?'#FFF3DC':'#FFCF7C',Math.sin(q*3.1416)*.7*lit)}c.restore()}
  /* velvet, one side the mirror of the other; a breath of movement in the folds */
  for(const n of[0,1]){const x0=n?RT+16:L-16,d=n?-1:1,W=YS.map(y=>reach(y,o)+16),X=(u,i)=>x0+d*W[i]*(u+Math.sin(T*1.5+u*8+i*.24+n)*.004*(i/22)*u);c.globalAlpha=1;
   for(let i=0;i<N;i++){const a=i/N,e=(i+1.35)/N;c.fillStyle=velvet[i];c.beginPath();for(let j=0;j<YS.length;j++)c.lineTo(X(a,j),YS[j]);for(let j=YS.length-1;j>=0;j--)c.lineTo(X(Math.min(1,e),j),YS[j]);c.fill()}
   g=c.createLinearGradient(0,TOP,0,F+16);g.addColorStop(0,'rgba(4,3,12,.72)');g.addColorStop(.35,'rgba(4,3,12,.12)');g.addColorStop(.8,'rgba(4,3,12,.05)');g.addColorStop(1,'rgba(4,3,12,.45)');c.fillStyle=g;c.beginPath();for(let j=0;j<YS.length;j++)c.lineTo(X(0,j),YS[j]);for(let j=YS.length-1;j>=0;j--)c.lineTo(X(1,j),YS[j]);c.fill();
   const at=(u,y)=>{const v=Math.max(0,Math.min(21.999,(y-TOP)/(F+16-TOP)*22)),i=v|0;return lerp(X(u,i),X(u,i+1),v-i)};
   c.save();c.globalCompositeOperation='lighter';for(const[u,v,r,l]of CREST[n]){const y=TOP+(F+16-TOP)*v;dot(c,at(Math.max(0,u),y),y,r,'#FF9C86',.42*l*(.3+.7*u))}
   for(const[t,x,y,r,l]of EDGE[n]){const q=TOP+(F+16-TOP)*t;dot(c,at(1,q)+x,q+y,r,l>.8?'#FFF3DC':'#FFD08A',.35+.65*l)}
   for(const[t,x,y,r,l]of HEM[n])dot(c,at(t,F+15)+x,F+15+y*1.8,r,'#FFD08A',.3+.6*l);c.restore();
   /* the tie */
   if(o>.02){const w=reach(TIE,o)+16;c.globalAlpha=o;c.lineCap='round';for(const[lw,q]of[[7,'#6E3F16'],[4.4,'#E0A24C'],[1.3,'#FFF0C8']]){c.lineWidth=lw;c.strokeStyle=q;c.beginPath();c.moveTo(x0,TIE-16);c.quadraticCurveTo(x0+d*w*.6,TIE+12,x0+d*(w+1),TIE-2);c.stroke()}c.globalAlpha=1}}
  panel(c,lit*.95);
  /* the valance across the top, in soft swags with a gold fringe */
  const S=7,sw=(RT-L+32)/S;for(let i=0;i<S;i++){const x=L-16+i*sw,dip=y=>y;g=c.createLinearGradient(x,0,x+sw,0);g.addColorStop(0,'#2A0B18');g.addColorStop(.5,'#861F38');g.addColorStop(1,'#220914');c.globalAlpha=1;c.fillStyle=g;c.beginPath();c.moveTo(x,TOP-14);c.lineTo(x+sw,TOP-14);c.lineTo(x+sw,TOP+26);c.quadraticCurveTo(x+sw/2,TOP+84,x,TOP+26);c.fill();
   c.lineWidth=1;for(let j=1;j<5;j++){c.globalAlpha=.3;c.strokeStyle=j%2?'#1A0610':'#C4455A';c.beginPath();c.moveTo(x,TOP-8+j*6);c.quadraticCurveTo(x+sw/2,TOP+4+j*15,x+sw,TOP-8+j*6);c.stroke()}}
  c.save();c.globalCompositeOperation='lighter';for(const[u,v,r,l]of FRINGE){const q=u*S,f=q%1,x=L-16+u*S*sw;dot(c,x,TOP+26+116*f*(1-f)+v*6,r,l>.85?'#FFF3DC':'#FFCF7C',(.35+.6*l)*(1-v*.5))}for(let i=0;i<=S;i++)glow(c,L-16+i*sw,TOP+27,11,'255,206,130',.55);c.restore();c.globalAlpha=1}})}
});
