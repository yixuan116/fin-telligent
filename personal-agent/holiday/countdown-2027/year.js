/* The New Year countdown, the last scene: the approved drawing (see engine.js). */
paCountdownScene(({R,curve,glow,dot,scene,px})=>{
/* ===== the last scene, at midnight: 2027 over the Golden Gate, seen from one side as she arrives ===== */
{
/* the bridge in its real proportions, metres: along it, across it, up. The eye stands low on the shore, off to one side */
const EYE=[-420,-560,26],AT=[560,60,118],F=815;
const cam=(()=>{const n=v=>{const l=Math.hypot(...v);return v.map(q=>q/l)},x=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],d=n(AT.map((v,i)=>v-EYE[i])),r=n(x(d,[0,0,1]));return{d,r,u:x(r,d)}})();
const P=(a,b,h)=>{const v=[a-EYE[0],b-EYE[1],h-EYE[2]],dot3=q=>v[0]*q[0]+v[1]*q[1]+v[2]*q[2],z=Math.max(30,dot3(cam.d));return[500+dot3(cam.r)/z*F,430-dot3(cam.u)/z*F,z]};
const DECK=67,TOP=227,S0=0,S1=1280,SIDE=343,sag=a=>{if(a<S0){const t=(a+SIDE)/SIDE;return DECK+6+(TOP-DECK-6)*Math.pow(t,1.25)}if(a>S1){const t=1-(a-S1)/SIDE;return DECK+6+(TOP-DECK-6)*Math.pow(Math.max(0,t),1.25)}const t=(a-S0)/(S1-S0)*2-1;return DECK+8+(TOP-DECK-8)*t*t};
const quad=(c,a,col)=>{c.beginPath();a.forEach(p=>c.lineTo(p[0],p[1]));c.closePath();c.fillStyle=col;c.fill()};
const sparks=(c,f,n,k,j=.8)=>{for(let i=0;i<n;i++){const t=R(),[x,y,z]=f(t),b=R();dot(c,x+(R()+R()-1)*j,y+(R()+R()-1)*j,Math.min(1.3,R(.4,1)*(.5+260/z)),b>.84?'#FFF6DE':b>.4?'#FFC27A':'#FF8A5C',k*(.3+.7*b))}};
const tower=(c,a)=>{const D=5.2;for(const b of[13.5,-13.5]){/* each leg steps in as it rises */let h0=0;for(const[h1,w]of[[DECK,1.25],[112,1.05],[152,.92],[190,.8],[TOP,.68]]){const x=w*D,y=w*3.5;quad(c,[P(a-x,b-y,h0),P(a+x,b-y,h0),P(a+x,b-y,h1),P(a-x,b-y,h1)],'#C4452E');quad(c,[P(a-x,b-y,h0),P(a-x,b+y,h0),P(a-x,b+y,h1),P(a-x,b-y,h1)],'#8A2A28');h0=h1}}
 for(const[h,t]of[[28,9],[104,12],[146,11],[184,10],[219,9]]){quad(c,[P(a-7,-10,h),P(a-7,10,h),P(a-7,10,h+t),P(a-7,-10,h+t)],'#A63A2C')}
 c.save();c.globalCompositeOperation='lighter';for(const b of[-18,-9,9,18])sparks(c,t=>P(a-7,b*(1-.25*t),TOP*t),330,.85,.7);for(const h of[113,154,191,226])sparks(c,t=>P(a-7,-15+30*t,h),80,.9,.6);const t=P(a,0,TOP+4);glow(c,t[0],t[1],26+5200/t[2],'255,120,80',.7);c.restore()};
scene({name:'2027',bloom:[500,140,100],phone:[1.02,500,300],ground:600,fit:900,more:Array.from({length:40},(_,n)=>[[1.4,190,120,80],[2.5,815,130,92],[3.8,330,90,74],[5,700,84,80],[6.3,500,96,96]].map(([t,...p])=>[t+n*7.4,...p])).flat(),/* again and again, until End */
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);glow(c,500,520,700,'190,96,104',.3,170);for(let i=0;i<170;i++)dot(c,R(-300,1300),R(-500,420),R(.3,.9),'#DDE6FF',R(.08,.5))},
 paint(c){let g;const H=P(1e6,1e6,0)[1];
  /* far hills, the city's few lights, the bay */
  c.fillStyle='#1E1838';c.beginPath();c.moveTo(-3000,H+2);c.lineTo(540,H+1);c.bezierCurveTo(660,H-8,710,H-44,800,H-54);c.bezierCurveTo(900,H-62,960,H-34,1060,H-40);c.lineTo(4000,H-40);c.lineTo(4000,H+2);c.fill();
  g=c.createLinearGradient(0,H,0,640);g.addColorStop(0,'#3A2448');g.addColorStop(.4,'#161430');g.addColorStop(1,'#070814');c.fillStyle=g;c.fillRect(-4000,H,9000,3000);
  c.save();c.globalCompositeOperation='lighter';for(let i=0;i<130;i++)dot(c,R(-60,470),H-R(0,1)*R(0,16)-1,R(.5,1.1),R()>.6?'#FFF0CC':'#FFC27A',R(.3,.95));for(let i=0;i<420;i++){const v=Math.pow(R(),1.6),y=H+2+v*130;c.globalAlpha=R(.06,.34)*(1-v*.5);c.fillStyle=R()>.5?'#FF9A6A':'#FFD08A';c.fillRect(R(-60,1060)-10,y,R(6,40),R(.5,1.3))}c.restore();c.globalAlpha=1;
  /* the far side first: its cable and ropes, the far tower, the road, the near side */
  const side=(b,k)=>{c.strokeStyle='#E0694A';c.lineCap='round';for(let a=-SIDE;a<=S1+SIDE;a+=15.5){const p=P(a,b,sag(a)),q=P(a,b,DECK);if(p[2]<60)continue;c.globalAlpha=k*.5;c.lineWidth=Math.min(1.1,170/p[2]);c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke()}c.globalAlpha=1;for(let i=0;i<220;i++){const a=-SIDE+(S1+2*SIDE)*i/220,e=a+(S1+2*SIDE)/220+1,p=P(a,b,sag(a)),q=P(e,b,sag(e));if(p[2]<60)continue;c.globalAlpha=k;c.strokeStyle='#D9553A';c.lineWidth=Math.max(.9,Math.min(5,1300/p[2]));c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.stroke()}c.globalAlpha=1;c.save();c.globalCompositeOperation='lighter';sparks(c,t=>{const a=-SIDE+(S1+2*SIDE)*t;return P(a,b,sag(a))},1500,k,1);c.restore()};
  side(13.5,.6);tower(c,S1);
  const pt=(b,h)=>{const o=[];for(let i=0;i<=60;i++)o.push(P(-SIDE-60+(S1+2*SIDE+60)*i/60,b,h));return o.filter(p=>p[2]>45)};
  quad(c,[...pt(-13.5,DECK),...pt(-13.5,DECK-9).reverse()],'#7C2A2A');quad(c,[...pt(-13.5,DECK),...pt(13.5,DECK).reverse()],'#3A1C2C');
  c.save();c.globalCompositeOperation='lighter';sparks(c,t=>P(-SIDE+(S1+2*SIDE)*t*t,-13.5,DECK+.5),1500,.95,.8);sparks(c,t=>P(-SIDE+(S1+2*SIDE)*t*t,-13.5,DECK-9),600,.5,.8);for(let a=-SIDE;a<S1+SIDE;a+=46){const p=P(a,-13.5,DECK+8);if(p[2]<60)continue;glow(c,p[0],p[1],Math.min(16,3+2600/p[2]),'255,214,150',.75)}c.restore();
  tower(c,S0);side(-13.5,1);
  /* the towers in the water */
  c.save();c.globalCompositeOperation='lighter';for(const a of[S0,S1]){const p=P(a,0,0);for(let i=0;i<150;i++){const v=R();c.globalAlpha=(1-v)*.4;c.fillStyle='#FF8A5C';const w=(6+26*v)*Math.min(1.4,600/p[2]);c.fillRect(p[0]-w/2+R(-5,5),p[1]+2+v*70*Math.min(1.3,700/p[2]),w,R(.6,1.5))}}c.restore();c.globalAlpha=1;
  /* 2027 */
  c.font='400 220px "Cormorant Garamond",Didot,"Bodoni 72",Georgia,serif';c.textAlign='center';c.textBaseline='alphabetic';g=c.createLinearGradient(0,130,0,290);['#FFF6DE','#FFD98F','#E9A75C','#FFE3AE','#D98E62'].forEach((q,i)=>g.addColorStop(i/4,q));const n=document.createElement('canvas');n.width=c.canvas.width;n.height=c.canvas.height;const d=n.getContext('2d');d.setTransform(c.getTransform());d.font=c.font;d.textAlign='center';d.shadowColor='#FFB066';d.shadowBlur=20*px();d.fillStyle=g;d.fillText('2027',YX,YY);d.shadowBlur=0;d.globalCompositeOperation='source-atop';for(let i=0;i<4200;i++)dot(d,R(YX-270,YX+270),R(YY-170,YY+6),R(.3,.95),R()>.35?'#FFFDF2':'#9A5A34',R(.1,.75));c.save();c.setTransform(1,0,0,1,0,0);c.drawImage(n,0,0);c.restore();n.width=0;c.globalAlpha=1}});
const YX=560,YY=290}
});
