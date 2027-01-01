/* The New Year countdown, scene 4: the approved drawing (see engine.js). */
paCountdownScene(({R,glow,dot,scene})=>{
/* ===== scene 4: building. One day at the desk, sunrise to sunset; code runs up the laptop, and as the sun goes down A&Y Agent lights up ===== */
{
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ss=v=>{v=cl(v);return v*v*(3-2*v)},lerp=(a,b,t)=>a+(b-a)*t;
/* the window, the desk, the laptop's screen */
const WX=96,WY=34,WW=808,WH=372,DY=430,SX=314,SY=146,SW=372,SH=236;
/* the day, at a few hours: sky from top to horizon, far hills, near hills, the light in the room */
const DAY=[[0,[38,42,92],[196,112,128],[255,190,140],[92,62,104],[40,30,62],.5],[.2,[92,140,196],[190,200,214],[255,222,180],[122,128,158],[56,66,92],.85],[.48,[74,144,214],[140,192,232],[214,232,240],[112,146,170],[52,84,98],1],[.7,[92,130,190],[236,196,160],[255,206,140],[136,112,130],[66,58,84],.9],[.88,[62,46,104],[222,98,92],[255,164,92],[104,54,88],[40,24,54],.6],[1,[16,18,50],[88,48,98],[214,104,98],[48,30,68],[18,14,36],.25]];
const at=p=>{let i=0;while(i<DAY.length-2&&p>DAY[i+1][0])i++;const a=DAY[i],b=DAY[i+1],t=cl((p-a[0])/(b[0]-a[0]));return a.map((v,j)=>j&&j<6?`rgb(${v.map((x,k)=>lerp(x,b[j][k],t)|0)})`:lerp(v,b[j],t))};
const rr=(c,x,y,w,h,r)=>{c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()},poly=(c,p)=>{c.beginPath();p.forEach(v=>c.lineTo(...v));c.closePath()};
/* the code: each line is an indent and a few words, [width, colour] */
const INK=['#F2B872','#8FC7E8','#E58FA0','#CFC6E6','#9AD6B4'];let sd=7;const r=()=>(sd=sd*16807%2147483647)/2147483647;
const CODE=Array.from({length:46},(_,i)=>{const d=[0,1,1,2,2,3,2,1,1,2,3,3,2,1,0][i%15],w=[];if(i%15!==14)for(let n=1+(r()*4|0);n>=0;n--)w.push([10+r()*36,INK[r()*5|0]]);return[d*13,w]});
/* December, lived in: [day, colour, row] */
const EV=[[1,0],[2,2],[3,1],[4,4],[6,3],[7,0],[8,1],[8,2,1],[9,4],[10,0],[11,2],[13,1],[14,3],[14,0,1],[15,2],[16,1],[17,4],[17,3,1],[18,0],[19,2],[20,1],[21,0],[21,4,1],[22,3],[23,2],[24,1],[26,0],[27,4],[28,2],[28,1,1],[29,3],[30,0],[30,2,1],[31,1]];
const palm=(c,x,y,h,b)=>{c.lineCap='round';c.lineWidth=h*.035;c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+b*.25,y-h*.55,x+b,y-h);c.stroke();c.fillStyle=c.strokeStyle;for(let i=0;i<11;i++){const q=-3.32+i*.35,l=h*(.34+.05*(i%2)),X=x+b,Y=y-h,ex=X+Math.cos(q)*l,ey=Y+Math.sin(q)*l*.5+h*.15,mx=X+Math.cos(q)*l*.55,my=Y+Math.sin(q)*l*.75-h*.05;c.beginPath();c.moveTo(X,Y);c.quadraticCurveTo(mx,my-h*.022,ex,ey);c.quadraticCurveTo(mx,my+h*.05,X,Y+h*.01);c.fill()}};
const draw=(c,T)=>{const p=cl((T-.6)/1.7),[,top,mid,low,far,near,lux]=at(p),cal=ss((T-2.16)/.2);let g;c.globalAlpha=1;c.globalCompositeOperation='source-over';
 /* outside: the sky and the sun on its arc */
 c.save();c.beginPath();c.rect(WX,WY,WW,WH);c.clip();g=c.createLinearGradient(0,WY,0,WY+WH-60);g.addColorStop(0,top);g.addColorStop(.58,mid);g.addColorStop(1,low);c.fillStyle=g;c.fillRect(WX,WY,WW,WH);
 const a=Math.PI*(1-p),sx=500+Math.cos(a)*322,sy=352-Math.sin(a)*266+ss((p-.86)/.14)*46,hot=1-Math.sin(a);
 c.globalAlpha=1;glow(c,sx,sy,250,hot>.5?'255,170,96':'255,226,170',.5);glow(c,sx,sy,90,'255,236,196',.75);g=c.createRadialGradient(sx,sy,0,sx,sy,27);g.addColorStop(0,'#FFFDF2');g.addColorStop(.75,hot>.6?'#FFD98C':'#FFF2C4');g.addColorStop(1,hot>.6?'#FFA65C':'#FFE39A');c.fillStyle=g;c.beginPath();c.arc(sx,sy,27,0,6.3);c.fill();
 for(const[x,y,w,v]of[[190,120,120,40],[640,92,150,26],[400,168,90,52],[800,176,110,34]]){const q=x+v*(p*2-1);c.globalAlpha=.34*lux+.1;c.fillStyle=hot>.55?'#FFC9A0':'#FFFFFF';for(const[dx,dy,s]of[[0,0,1],[.34,-5,.55],[-.3,4,.6]]){c.beginPath();c.ellipse(q+dx*w,y+dy,w*.5*s,5.5*s+1,0,0,6.3);c.fill()}}
 c.globalAlpha=1;c.fillStyle=far;c.beginPath();c.moveTo(WX,WY+WH);c.lineTo(WX,330);c.bezierCurveTo(190,286,250,300,330,316);c.bezierCurveTo(430,336,520,290,620,300);c.bezierCurveTo(720,308,800,280,WX+WW,306);c.lineTo(WX+WW,WY+WH);c.fill();
 c.fillStyle=near;c.beginPath();c.moveTo(WX,WY+WH);c.lineTo(WX,372);c.bezierCurveTo(240,340,360,362,500,372);c.bezierCurveTo(660,384,780,346,WX+WW,360);c.lineTo(WX+WW,WY+WH);c.fill();c.strokeStyle=near;palm(c,214,384,150,14);palm(c,252,384,108,-8);palm(c,792,380,136,-12);c.restore();
 /* the frame: slim, its edges in gold light */
 c.fillStyle='#120E1E';for(const[x,y,w,h]of[[WX-12,WY-12,WW+24,12],[WX-12,WY+WH,WW+24,14],[WX-12,WY,12,WH],[WX+WW,WY,12,WH],[WX+WW*.25-3,WY,6,WH],[WX+WW*.75-3,WY,6,WH]])c.fillRect(x,y,w,h);
 c.strokeStyle='#FFD08A';c.lineWidth=1;c.globalAlpha=.35+.4*lux;c.strokeRect(WX-.5,WY-.5,WW+1,WH+1);c.strokeRect(WX-12,WY-12,WW+24,WH+26);c.globalAlpha=1;
 /* the desk, and the light of the day lying across it */
 g=c.createLinearGradient(0,DY-10,0,600);g.addColorStop(0,'#4A2C26');g.addColorStop(.35,'#2A1820');g.addColorStop(1,'#0D0912');c.fillStyle=g;c.fillRect(-4000,DY-10,9000,4000);c.save();c.beginPath();c.rect(-400,DY-10,1800,190);c.clip();c.globalCompositeOperation='lighter';glow(c,1000-sx,DY+6,420,hot>.5?'255,150,90':'255,214,160',.34*lux,70);glow(c,sx,DY-6,260,'255,206,150',.3*lux,30);c.restore();c.globalAlpha=.55+.4*lux;c.fillStyle='#FFC98A';c.fillRect(-400,DY-10.6,1800,1.1);c.globalAlpha=1;
 /* the laptop */
 c.fillStyle='rgba(4,3,10,.55)';c.beginPath();c.ellipse(500,DY+62,290,14,0,0,6.3);c.fill();
 rr(c,SX-11,SY-11,SW+22,SH+24,11);g=c.createLinearGradient(SX,SY,SX+SW,SY+SH);g.addColorStop(0,'#3A3A4E');g.addColorStop(1,'#1A1A28');c.fillStyle=g;c.fill();c.strokeStyle='#FFE0B0';c.lineWidth=1.1;c.globalAlpha=.75;c.stroke();c.globalAlpha=1;
 poly(c,[[SX-12,SY+SH+13],[SX+SW+12,SY+SH+13],[SX+SW+62,DY+54],[SX-62,DY+54]]);g=c.createLinearGradient(0,SY+SH+13,0,DY+54);g.addColorStop(0,'#55556E');g.addColorStop(1,'#8A8698');c.fillStyle=g;c.fill();
 rr(c,SX-62,DY+53,SW+124,7,3.5);c.fillStyle='#C9BFC4';c.fill();c.globalAlpha=.9;c.fillStyle='#FFE6C0';c.fillRect(SX-60,DY+53,SW+120,1);c.globalAlpha=1;
 const ky=t=>lerp(SY+SH+20,DY+34,t),kx=(u,y)=>{const t=(y-(SY+SH+13))/(DY+41-(SY+SH+0));return 500+(u-.5)*lerp(SW+4,SW+84,t)};
 for(let j=0;j<4;j++)for(let i=0;i<13;i++){const y0=ky(j/4+.02),y1=ky((j+1)/4-.03),u0=(i+.07)/13,u1=(i+.93)/13;poly(c,[[kx(u0,y0),y0],[kx(u1,y0),y0],[kx(u1,y1),y1],[kx(u0,y1),y1]]);c.fillStyle='#1B1926';c.fill()}
 poly(c,[[452,DY+38],[548,DY+38],[553,DY+51],[447,DY+51]]);c.fillStyle='#74718A';c.fill();
 /* the screen's own light, stronger as the day goes */
 c.save();c.globalCompositeOperation='lighter';const w=(.1+.3*(1-lux))*(1-cal)+.62*cal;glow(c,500,SY+SH*.5,400,cal>.2?'255,222,176':'150,160,230',.5*w,270);glow(c,500,DY+22,240,cal>.2?'255,216,168':'150,160,230',.7*w,36);c.restore();
 /* what is on the screen */
 c.save();rr(c,SX,SY,SW,SH,4);c.clip();c.fillStyle='#0E1024';c.fillRect(SX,SY,SW,SH);
 if(cal<1){const LH=15,run=8+28*ss(p*.96+.02)+p*3,off=Math.max(0,run-13.6);for(let i=Math.max(0,Math.floor(off)-1);i<Math.min(CODE.length,run);i++){const[ind,w]=CODE[i],y=SY+15+(i-off)*LH,part=cl(run-i);if(y>SY+SH)break;c.globalAlpha=.34;c.fillStyle='#8E8AA8';c.fillRect(SX+10,y,7,2.4);let x=SX+28+ind,left=part*230;for(const[q,k]of w){if(left<=0)break;c.globalAlpha=.95;c.fillStyle=k;rr(c,x,y-1.6,Math.max(4,Math.min(q,left)),5.4,2.7);c.fill();x+=q+6;left-=q+6}if(i===Math.ceil(run)-1){c.globalAlpha=1;c.fillStyle='#FFF3DC';c.fillRect(x+1,y-4,2.2,10)}}c.globalAlpha=1}
 if(cal>0){/* what was being built: A&Y Agent, its name large, and the December it has already kept her company through */c.globalAlpha=cal;g=c.createLinearGradient(0,SY,0,SY+SH);g.addColorStop(0,'#FFFDF8');g.addColorStop(1,'#FBF1E4');c.fillStyle=g;c.fillRect(SX,SY,SW,SH);const gx=SX+14,gy=SY+86,cw=(SW-28)/7,ch=(SH-93)/5,pop=ss((T-2.16)/.26);
  c.save();c.translate(500,SY+31);c.scale(.86+.14*pop,.86+.14*pop);c.font='600 52px "Cormorant Garamond",Didot,Georgia,serif';c.textAlign='center';c.textBaseline='middle';g=c.createLinearGradient(-130,0,130,0);['#8E1F3A','#C2603E','#D9962E','#8E1F3A'].forEach((q,n)=>g.addColorStop(n/3,q));c.fillStyle=g;c.fillText('A&Y Agent',0,0);c.restore();
  c.fillStyle='#3A2A3C';c.font='600 12.5px "Cormorant Garamond",Didot,Georgia,serif';c.textAlign='left';c.textBaseline='middle';c.fillText('December 2026',gx+2,SY+64);c.fillStyle='#B98A6A';c.font='600 7px -apple-system,Helvetica,Arial,sans-serif';c.textAlign='center';[...'SMTWTFS'].forEach((d,n)=>c.fillText(d,gx+(n+.5)*cw,SY+80));
  c.strokeStyle='#D9C4B0';c.lineWidth=.6;c.beginPath();for(let n=0;n<=5;n++){c.moveTo(gx,gy+n*ch);c.lineTo(gx+7*cw,gy+n*ch)}for(let n=0;n<=7;n++){c.moveTo(gx+n*cw,gy);c.lineTo(gx+n*cw,gy+5*ch)}c.stroke();const at=d=>[gx+((d+1)%7)*cw,gy+((d+1)/7|0)*ch];
  {const[x,y]=at(31);c.fillStyle='#F6D9B4';c.fillRect(x+.5,y+.5,cw-1,ch-1)}c.textAlign='left';c.fillStyle='#5A4658';c.font='600 8px -apple-system,Helvetica,Arial,sans-serif';for(let d=1;d<=31;d++){const[x,y]=at(d);c.fillText(d,x+3.5,y+7)}
  EV.forEach(([d,k,row],n)=>{const u=ss((T-2.2-n*.006)/.12),[x,y]=at(d);c.globalAlpha=cal*u*.9;c.fillStyle=['#8E1F3A','#D99A4E','#5E7FA8','#7C6AA0','#6FA58A'][k];rr(c,x+3.5,y+13+(row?7:0),(cw-8)*u,4.6,2.3);c.fill()});
  {const[x,y]=at(25),X=x+cw/2,Y=y+ch*.58,q=ss((T-2.24)/.2),z=8.6*q*(1+.1*Math.sin(T*7));c.globalAlpha=cal;glow(c,X,Y,24,'255,190,90',.5*q);c.fillStyle='#D9962E';c.beginPath();for(let n=0;n<10;n++){const a=-1.571+n*.6283,l=n%2?z*.44:z;c.lineTo(X+Math.cos(a)*l,Y+Math.sin(a)*l)}c.fill()}}
 c.restore();c.globalAlpha=1;
 /* a coffee, still warm */
 const mx=806,my=DY+36;c.fillStyle='rgba(4,3,10,.5)';c.beginPath();c.ellipse(mx,my+3,40,6.5,0,0,6.3);c.fill();c.strokeStyle='#E9DCCB';c.lineWidth=5.5;c.beginPath();c.ellipse(mx+28,my-22,11,12,0,-1.6,1.7);c.stroke();g=c.createLinearGradient(mx-27,0,mx+27,0);const lit=sx/1000;g.addColorStop(0,lit<.5?'#FFF4E2':'#A99A94');g.addColorStop(1,lit<.5?'#A08F8C':'#FFEFD8');c.fillStyle=g;c.beginPath();c.moveTo(mx-27,my-44);c.lineTo(mx+27,my-44);c.bezierCurveTo(mx+27,my-12,mx+22,my+2,mx+14,my+2);c.lineTo(mx-14,my+2);c.bezierCurveTo(mx-22,my+2,mx-27,my-12,mx-27,my-44);c.fill();c.fillStyle='#F7ECDD';c.beginPath();c.ellipse(mx,my-44,27,6,0,0,6.3);c.fill();c.fillStyle='#4A2618';c.beginPath();c.ellipse(mx,my-43.4,23.5,4.6,0,0,6.3);c.fill();
 c.lineCap='round';c.strokeStyle='#FFF3E0';for(let i=0;i<3;i++){c.globalAlpha=.3;c.lineWidth=2.2;c.beginPath();for(let j=0;j<=14;j++){const u=j/14;c.lineTo(mx-10+i*10+Math.sin(u*5+T*2.6+i*1.7)*5*u,my-52-u*38)}c.stroke()}c.globalAlpha=1;
 c.globalAlpha=1};
scene({name:'Building',secs:2.7,bloom:[500,100,104],phone:[1.3,500,300],ground:600,fit:780,
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);glow(c,500,560,680,'190,96,104',.24,130);for(let i=0;i<160;i++)dot(c,R(-300,1300),R(-500,400),R(.3,.9),'#DDE6FF',R(.08,.5));c.globalAlpha=1},
 paint(c){draw(c,0)},
 live(c,T){draw(c,T)}})}
});
