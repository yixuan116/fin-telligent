/* The New Year countdown, scene 1: the approved drawing (see engine.js). */
paCountdownScene(({R,cl,curve,glow,edge,dot,scene})=>{
/* ===== scene 1: home. The Oriental Pearl Tower, the two of us on the bank ===== */
{const FX=640,FS=1.2;
const GOLD='#FFD08A',ROSE='#FFA9A0',PALE='#FFF3DC';
/* the tower, true to its real proportions, built only from points of light */
function tower(c,x,g,s){c.save();c.globalCompositeOperation='lighter';const y=m=>g-m*s;
 const col=(x1,y1,x2,y2,n,w,a,q=GOLD)=>{for(let i=0;i<n;i++){const t=R(),b=R();dot(c,x1+(x2-x1)*t+(R()+R()-1)*w,y1+(y2-y1)*t,R(.35,.95),b>.88?PALE:q,a*(.3+.7*b))}};
 const ball=(m,r,n)=>{r*=s;const cy=y(m);glow(c,x,cy,r*3.2,'255,150,130',.34);for(let i=0;i<n;i++){const a=R(0,6.283),u=R(-1,1),q=Math.sqrt(1-u*u),px=q*Math.cos(a),pz=q*Math.sin(a);if(pz<0)continue;const l=cl(.16+.95*(px*-.5+u*-.55+pz*.5)),rimq=Math.pow(1-pz,3)*.6,b=R();dot(c,x+px*r,cy+u*r,R(.35,1),b>.86?PALE:l>.6?GOLD:ROSE,(l+rimq)*(.35+.65*b))}
  for(const u of[-.42,0,.42]){const q=Math.sqrt(1-u*u);for(let i=0;i<r*3.2;i++){const a=R(0,3.1416);dot(c,x-Math.cos(a)*q*r,cy+u*r+Math.sin(a)*r*.14*q,.75,PALE,R(.25,.85))}}};
 for(const o of[-7.5,0,7.5])col(x+o*s,y(118),x+o*s,y(249),620,.9*s,.62);
 for(const o of[-7.5,7.5])col(x+o*s,y(0),x+o*s,y(70),260,.9*s,.6);col(x,y(0),x,y(70),200,.9*s,.5);
 for(const o of[-1,1]){col(x+o*17*s,y(78),x+o*40*s,y(0),420,.9*s,.7);col(x+o*11*s,y(72),x+o*25*s,y(0),260,.7*s,.4)}
 col(x-3*s,y(290),x-3*s,y(336),170,.5*s,.7);col(x+3*s,y(290),x+3*s,y(336),170,.5*s,.7);
 col(x,y(348),x,y(392),260,1.5*s,.8,PALE);col(x,y(392),x,y(432),200,.8*s,.85,PALE);col(x,y(432),x,y(468),150,.35*s,.95,PALE);
 for(const m of[138,158,178,198,218])ball(m,6,120);ball(94,25,3000);ball(272,22.5,2600);ball(342,7.5,320);glow(c,x,y(468),16,'255,236,200',.9);c.restore()}
/* the two of us, far off and full length, hand in hand; local units, 100 = his height, feet at y 100 */
const oval=(x,y,a,b,r=0)=>{const p=[];for(let i=0;i<12;i++){const t=i/12*6.283,u=Math.cos(t)*a,v=Math.sin(t)*b;p.push([x+u*Math.cos(r)-v*Math.sin(r),y+u*Math.sin(r)+v*Math.cos(r)])}return p};
/* him: a long overcoat, a hand in the pocket, the scarf caught by the wind */
const HE=[[[4.7,6.2],[4.5,3.4],[6,1.2],[8.4,.2],[10.8,.5],[12.9,1.9],[13.6,4.4],[13,7],[12.3,9.6],[10.8,11.4],[8.4,11.8],[6.2,10.6],[5.2,8.6]],
 [[4.8,10.4],[3.7,12.2],[4,14.6],[6.6,16],[10,16],[13.4,14.8],[14,12.4],[12.8,10.4],[8.8,11.2]],[[11.6,12.6],[15.4,14.4],[18.6,13.6],[21.6,15],[25.4,14.2],[24.8,17],[21.4,17.8],[18.2,16.6],[15,17.4],[11.4,16]],
 [[6,14],[2.6,15.8],[-.4,17.6],[-1.8,21],[-2.3,28],[-1.9,36],[-1.3,44],[-1.8,54],[-2.8,65],[-3.9,77],[.6,78.6],[6,78],[8.2,77.6],[9,68],[9.7,77.8],[14,79],[18.4,78.2],[22.4,76.8],[21.2,66],[19.6,55],[18.4,47],[18.6,43.4],[21.2,41.8],[22.4,38],[22.2,31],[21,23.4],[19.4,18.8],[16.6,16.6],[12.4,14.4]],
 [[-.4,74],[.4,83],[.2,91],[-.6,95.4],[-2.6,98.2],[-2.2,99.8],[1.6,100],[3.4,98.6],[3.6,92],[4.4,83],[5.2,74]],[[11.4,74],[12.8,82],[14.4,88.4],[14.6,92.6],[13.8,95.6],[15,97.8],[17.6,97.4],[18.2,92.6],[17.6,86.4],[17,80],[16.8,74]]];
/* her: a belted trench, collar up, a loose low knot of hair, her arm through his */
const SHE=[oval(-10.7,13.6,3.55,4.65,.2),oval(-12.9,18.3,2.5,2.1,-.35),[[-12.6,16],[-12.4,19],[-12.9,22],[-13.8,24.6],[-8.4,24.6],[-9.4,21.6],[-9.3,18.4],[-9.2,16]],
 [[-13.7,21.4],[-15,24],[-15.6,26.6],[-11.4,27.6],[-7.2,26.2],[-8,23.6],[-8.7,21.2],[-11.2,22.8]],
 [[-13.6,24.4],[-16.4,25.8],[-18.4,27.8],[-19.6,32],[-20.8,37.4],[-21.6,42.4],[-20.6,45.6],[-18.4,46.6],[-17,45],[-17.6,49.6],[-19.8,57],[-22.8,65],[-25.6,72.4],[-21.6,74.6],[-17.4,73.6],[-13.4,75.4],[-9.4,74.2],[-5,75],[-3.8,72],[-4.4,64],[-5.6,55],[-7,48],[-7.2,44.6],[-6.2,41.6],[-2.8,41],[1.2,39.4],[1.4,37],[-1.6,36],[-3.4,32],[-4.6,28.4],[-7,26],[-9.4,24.4]],
 [[-17,72],[-16.2,80],[-15.4,87.4],[-15.6,92.6],[-16.8,96.6],[-18.4,98.8],[-17.4,99.8],[-14.4,99.4],[-13.4,96],[-13.2,91],[-12.6,85],[-12.2,79],[-12,72]],[[-10.4,72],[-9.4,80],[-8.6,87],[-8.8,92],[-9.2,96],[-9,98.8],[-6.6,99],[-6,96],[-6,91],[-5.6,85],[-5.8,79],[-6.2,72]]];
/* the few lines a tailor would draw */
const SEAM=[[[-17,45],[-13,46],[-7.2,44.8]],[[-12.6,47],[-13.4,58],[-13.6,75]],[[-11.4,27.8],[-11.6,36],[-12,44.6]],[[8.8,17],[8.9,38],[9,68]]],WISP=[[[-13.6,10.6],[-15.2,12.4],[-15,15]],[[-13.4,19.8],[-14.8,21.6],[-16.6,22]],[[-8,10.6],[-7.2,13],[-7.6,15.4]]];
/* longer legs, a higher waist, a slimmer line: coats end at the knee */
const coatM=p=>p.map(([x,y])=>[9+(x-9)*.83,y<44?y:44+(y-44)*.6]),legM=p=>p.map(([x,y])=>[9+(x-9)*.86,100-(100-y)*1.46]),coatW=p=>p.map(([x,y])=>[-12+(x+12)*.9+.9,y<24.4?y:y<46?24.4+(y-24.4)*.82:42.1+(y-46)*.68]),legW=p=>p.map(([x,y])=>[-11.6+(x+11.6)*.88+.6,100-(100-y)*1.42]);
HE[3]=coatM(HE[3]);HE[4]=legM(HE[4]);HE[5]=legM(HE[5]);SHE[4]=coatW(SHE[4]);SHE[5]=legW(SHE[5]);SHE[6]=legW(SHE[6]);SEAM[0]=coatW(SEAM[0]);SEAM[1]=coatW(SEAM[1]);SEAM[2]=coatW(SEAM[2]);SEAM[3]=coatM(SEAM[3]);

scene({name:'Home',bloom:[470,150,108],phone:[1.75,535,300],ground:610,
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);
 glow(c,520,560,640,'190,96,104',.30,170);for(let i=0;i<150;i++)dot(c,R(-300,1300),R(-500,330),R(.3,.9),'#DDE6FF',R(.08,.5));c.globalAlpha=1;},
 paint(c){let g;tower(c,470,520,1.05);
 /* the river: only a line of light and the tower laid down in it */
 c.globalAlpha=1;g=c.createLinearGradient(-200,0,1200,0);g.addColorStop(0,'rgba(255,190,140,0)');g.addColorStop(.42,'rgba(255,214,170,.75)');g.addColorStop(1,'rgba(255,190,140,0)');c.fillStyle=g;c.fillRect(-200,520,1400,.8);
 c.save();c.globalCompositeOperation='lighter';for(let i=0;i<900;i++){const v=Math.pow(R(),1.7),w=6+v*46;c.globalAlpha=R(.05,.6)*(1-v*.8);c.fillStyle=R()>.5?GOLD:ROSE;c.fillRect(470+(R()+R()-1)*w*1.5,523+v*120,R(2,13)*(.5+v),.9)}for(let i=0;i<260;i++){const v=R();c.globalAlpha=R(.03,.18);c.fillStyle=ROSE;c.fillRect(R(-100,1100),523+v*150,R(8,36),.8)}c.restore();
 /* the bank they stand on, and the light behind them */
 glow(c,FX,520,300,'246,150,130',.34,70);
 c.globalAlpha=1;g=c.createLinearGradient(0,574,0,640);g.addColorStop(0,'#0B0A18');g.addColorStop(1,'#04040B');c.fillStyle=g;c.fillRect(-4000,574,9000,4000);
 g=c.createLinearGradient(100,0,1000,0);g.addColorStop(0,'rgba(255,190,150,0)');g.addColorStop(.6,'rgba(255,210,170,.8)');g.addColorStop(1,'rgba(255,190,150,0)');c.fillStyle=g;c.fillRect(-200,573.6,1500,.8);
 /* long soft shadows toward us */
 for(const[x,w]of[[-12,11],[9,13]]){c.save();c.beginPath();const a=FX+x*FS;g=c.createLinearGradient(0,575,0,640);g.addColorStop(0,'rgba(0,0,0,.8)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.moveTo(a-w,575);c.lineTo(a+w,575);c.lineTo(a+w*2.6+20,650);c.lineTo(a-w*1.6+20,650);c.fill();c.restore()}
 const put=(q,L)=>{q.save();q.translate(FX,575-100*FS);q.scale(FS,FS);for(const p of L)q.fill(curve(p));q.restore()},he=q=>put(q,HE),she=q=>put(q,SHE);
 c.globalAlpha=1;c.fillStyle='#06060F';he(c);c.fillStyle='#0B0610';she(c);
 for(const f of[he,she]){edge(c,f,1.4,.8,2.2,'#E98F72',.42);edge(c,f,.5,.3,.5,'#FFE6C4',.9)}
 c.save();c.translate(FX,575-100*FS);c.scale(FS,FS);c.lineCap='round';c.strokeStyle='#FFD9B0';for(const p of SEAM){c.globalAlpha=.34;c.lineWidth=.22;c.stroke(curve(p,0))}c.strokeStyle='#1a0f18';for(const p of WISP){c.globalAlpha=1;c.lineWidth=.42;c.stroke(curve(p,0))}c.strokeStyle='#FFD9B0';for(const p of WISP){c.globalAlpha=.5;c.lineWidth=.16;c.stroke(curve(p,0))}c.restore();
c.globalAlpha=1}})}
});
