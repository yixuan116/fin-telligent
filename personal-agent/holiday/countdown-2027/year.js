/* The New Year countdown, the last scene (see engine.js). px(): canvas pixels in one unit. */
paCountdownScene(({R,glow,dot,scene,px})=>{
/* ===== the last scene, at midnight: 2027 ===== */
scene({name:'2027',bloom:[500,140,100],phone:[1.05,500,300],ground:470,more:[[1.4,190,190,92],[2.5,815,160,104],[3.8,330,120,84],[5,700,110,90],[6.3,500,130,112]],
 sky(c){const g=c.createLinearGradient(0,-40,0,640);['#04060F','#081026','#121A3C','#2B2348','#4A2E4C'].forEach((q,i)=>g.addColorStop(i/4,q));c.fillStyle=g;c.fillRect(-4000,-4000,9000,9000);glow(c,500,600,700,'190,96,104',.28,180);for(let i=0;i<170;i++)dot(c,R(-300,1300),R(-500,420),R(.3,.9),'#DDE6FF',R(.08,.5))},
 paint(c){c.font='400 250px "Cormorant Garamond",Didot,"Bodoni 72",Georgia,serif';c.textAlign='center';const g=c.createLinearGradient(0,240,0,430);['#FFF6DE','#FFD98F','#E9A75C','#FFE3AE','#D98E62'].forEach((q,i)=>g.addColorStop(i/4,q));c.save();c.shadowColor='#FFB066';c.shadowBlur=22*px();c.fillStyle=g;c.fillText('2027',500,425);c.restore();
  c.globalCompositeOperation='source-atop';for(let i=0;i<4200;i++)dot(c,R(210,790),R(235,430),R(.3,.95),R()>.35?'#FFFDF2':'#9A5A34',R(.1,.75));c.globalCompositeOperation='source-over';c.globalAlpha=1}});
});
