/* The New Year countdown, scene 2: the approved drawing (see engine.js). */
paCountdownScene(({R,glow,edge,dot,scene})=>{
/* ===== scene 2: graduation. One cap in the night, its tassel in gold ===== */
{
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
/* the board seen from a little below, tipped as if just thrown; the crown under it */
const B=[[478,196],[742,262],[548,372],[262,284]],TH=9;
const poly=p=>{const q=new Path2D();p.forEach((v,i)=>i?q.lineTo(...v):q.moveTo(...v));q.closePath();return q};
const crown=()=>new Path2D('M372 318C366 352 370 384 380 408C436 452 578 458 640 408C652 380 654 346 648 314L548 372Z');
const side=()=>poly([B[3],B[2],B[1],[B[1][0],B[1][1]+TH],[B[2][0],B[2][1]+TH],[B[3][0],B[3][1]+TH]]);
const spark=(c,f,n,j,a,col)=>{for(let i=0;i<n;i++){const t=R(),[x,y]=f(t),b=R();dot(c,x+(R()+R()-1)*j,y+(R()+R()-1)*j,R(.4,1.05),b>.86?'#FFF3DC':col||'#FFD08A',a(t)*(.35+.65*b))}};
const bez=(p,t)=>{const m=1-t;return[m*m*m*p[0][0]+3*m*m*t*p[1][0]+3*m*t*t*p[2][0]+t*t*t*p[3][0],m*m*m*p[0][1]+3*m*m*t*p[1][1]+3*m*t*t*p[2][1]+t*t*t*p[3][1]]};
scene({name:'Graduation',bloom:[500,120,104],phone:[1.45,505,330],ground:600,
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);glow(c,500,610,680,'190,96,104',.28,170);for(let i=0;i<160;i++)dot(c,R(-300,1300),R(-500,420),R(.3,.9),'#DDE6FF',R(.08,.5));c.globalAlpha=1},
 paint(c){glow(c,500,330,330,'236,140,130',.15,200);c.globalAlpha=1;
  /* crown: deep blue, lit from the left */
  let g=c.createLinearGradient(368,0,656,0);['#1B2450','#0F1534','#090C20','#060815','#0C1028'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fill(crown());
  c.save();c.clip(crown());g=c.createLinearGradient(0,318,0,392);g.addColorStop(0,'rgba(3,4,12,.85)');g.addColorStop(1,'rgba(3,4,12,0)');c.fillStyle=g;c.fillRect(340,300,340,100);c.restore();
  edge(c,q=>q.fill(crown()),3,-2,7,'#B06A78',.45);edge(c,q=>q.fill(crown()),1,-.8,1,'#FFE0B8',.75);
  c.fillStyle='#090D22';c.fill(side());
  /* board: velvet, one soft sheen across it */
  g=c.createLinearGradient(330,210,690,350);['#253064','#161E46','#0D122E','#080B1F'].forEach((q,i)=>g.addColorStop(i/3,q));c.fillStyle=g;c.fill(poly(B));
  c.save();c.clip(poly(B));glow(c,430,240,190,'255,190,150',.17,40);for(let i=0;i<3600;i++){const u=Math.pow(R(),1.7),x=262+u*480;dot(c,x,R(196,372),R(.3,.8),R()>.5?'#FFD08A':'#FFA9A0',R(.05,.5)*(1-u))};c.restore();
  /* its edges, drawn in sparks: bright toward the light, going out away from it */
  c.save();c.globalCompositeOperation='lighter';const E=(a,b,n,p,q)=>spark(c,t=>mix(a,b,t),n,.9,t=>p+(q-p)*t);
  E(B[3],B[0],620,1,.95);E(B[0],B[1],560,.9,.45);E(B[3],B[2],820,1,.85);E(B[2],B[1],480,.8,.5);const dn=v=>[v[0],v[1]+TH];spark(c,t=>mix(dn(B[3]),dn(B[2]),t),360,.6,()=>.5,'#FFA97E');spark(c,t=>mix(dn(B[2]),dn(B[1]),t),240,.6,()=>.32,'#FFA97E');glow(c,B[3][0],B[3][1],34,'255,214,160',.5);glow(c,B[2][0],B[2][1],26,'255,214,160',.35);
  c.restore();c.globalAlpha=1},
 /* cord and tassel, in a light wind from the left. T: seconds; at 0 it hangs as the sparks build it */
 live(c,T){const on=Math.max(0,Math.min(1,(T-.75)/.7)),e=on*on*(3-2*on),gust=t=>.55+.3*Math.sin(t*2.1)+.15*Math.sin(t*4.7+1),wind=(d,lag)=>e*gust(T-lag)*d;
  const K=[[504,281],[560,262],[640,280],[688,300]],H1=t=>bez(K,t),H2=t=>{const p=bez([[688,300],[704,324],[698,362],[702,398]],t);return[p[0]+wind(20,.1)*t*t,p[1]-wind(4,.1)*t*t]},[hx,hy]=H2(1);
  c.save();c.lineCap='round';for(const[w,o,a]of[[5,'#8A5218',1],[2.6,'#FFCF7C',1],[.9,'#FFF6DC',.9]]){c.globalAlpha=a;c.strokeStyle=o;c.lineWidth=w;c.beginPath();for(let i=0;i<=60;i++){const p=i<=30?H1(i/30):H2((i-30)/30);i?c.lineTo(...p):c.moveTo(...p)}c.stroke()}
  for(let i=0;i<150;i++){const u=i/149*2-1,s=Math.sin(i*12.9)*.5+.5,x=hx+u*4.6,y=hy+10,l=104+s*26-Math.abs(u)*16,bend=9+u*10+(s-.5)*3,a=wind(17,.18+s*.08),b=wind(62+s*18,.34+s*.16)+e*Math.sin(T*6.3-2.2+s*2.4+u)*3.2;c.globalAlpha=.22+.6*s;c.strokeStyle=['#A9661F','#E2A045','#FFD68C','#FFF1CC'][s*3.99|0];c.lineWidth=.6+s*.7;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+u*4+a*.35,y+32,x+bend*.4+a+b*.3,y+64,x+bend+b,y+l-b*.2);c.stroke()}
  let g=c.createLinearGradient(hx-10,0,hx+11,0);['#8A5218','#FFE3A6','#C88632'].forEach((q,i)=>g.addColorStop(i/2,q));c.globalAlpha=1;c.fillStyle=g;c.beginPath();c.ellipse(hx,hy+5,6.6,8.5,-wind(.22,.12),0,6.3);c.fill();
  g=c.createRadialGradient(500,278,0,504,281,11);g.addColorStop(0,'#FFF3D0');g.addColorStop(1,'#A9691F');c.fillStyle=g;c.beginPath();c.ellipse(504,281,11,5.6,.12,0,6.3);c.fill();
  c.globalCompositeOperation='lighter';for(let i=0;i<150;i++){const a=(i*.618)%1,b=(i*.377)%1,l=(i*.733)%1,p=i<50?H1(a):i<80?H2(a):[hx+(b-.5)*(10+a*16)+wind(70,.4)*a*a+9*a,hy+14+a*108];dot(c,p[0],p[1]+(b-.5)*2,.4+l*.6,i%4?'#FFCF7C':'#FFF3DC',(.25+.6*l)*(.7+.3*Math.sin(T*5+i)))}
  glow(c,hx+1,hy+4,46,'255,200,120',.42);c.restore();c.globalAlpha=1}})}
});
