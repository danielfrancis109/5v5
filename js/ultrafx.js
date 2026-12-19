// ===== Ascent Arena — ultimate effects, the ultimate button, and more battlefield polish =====
// Loaded after gfx.js. Drawing and buttons only: the rules are in ultra.js. Online, the server sends the same G.fx
// entries, zones (G.ults) and unit fields, so everything here looks the same in a match against AI and online.
{
const $=id=>document.getElementById(id);
const TAU=Math.PI*2;
const UFX_SEEN=new WeakSet();   // effects that already spawned their particles
const ease=t=>1-(1-t)*(1-t)*(1-t);

// ---------- small drawing helpers ----------
function sigil(g,x,y,r,col,a,rot,n){g.save();g.translate(x,y);g.scale(1,.5);g.rotate(rot);g.globalAlpha=a;g.strokeStyle=col;g.lineWidth=3;
  g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();g.lineWidth=1.6;g.beginPath();g.arc(0,0,r*.78,0,TAU);g.stroke();
  n=n||6;g.beginPath();for(let i=0;i<=n;i++){const t=i/n*TAU,u=(i+n/2-1)/n*TAU;g.moveTo(Math.cos(t)*r*.78,Math.sin(t)*r*.78);g.lineTo(Math.cos(u)*r*.78,Math.sin(u)*r*.78)}g.stroke();
  for(let i=0;i<n*2;i++){const t=i/(n*2)*TAU;g.fillStyle=col;g.fillRect(Math.cos(t)*r*.89-2,Math.sin(t)*r*.89-2,4,4)}g.restore()}
function pillar(g,x,y,w,h,col,a){const gr=g.createLinearGradient(0,y-h,0,y);gr.addColorStop(0,gRgba(col,0));gr.addColorStop(.6,gRgba(col,.45*a));gr.addColorStop(1,gRgba('#ffffff',.8*a));
  g.save();g.globalCompositeOperation='lighter';g.fillStyle=gr;g.beginPath();g.moveTo(x-w*.35,y-h);g.lineTo(x+w*.35,y-h);g.lineTo(x+w*.5,y);g.lineTo(x-w*.5,y);g.fill();g.restore()}
function zig(g,x1,y1,x2,y2,seed,amp){const r=mkRnd(seed|0||1),n=7,pts=[[x1,y1]];const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy)||1,px=-dy/L,py=dx/L;
  for(let i=1;i<n;i++){const t=i/n,o=(r()-.5)*amp*(1-Math.abs(t-.5));pts.push([x1+dx*t+px*o,y1+dy*t+py*o])}pts.push([x2,y2]);return pts}
const path=(g,pts)=>{g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))};
function disk(g,x,y,r,col,a,squash){const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,gRgba(col,.05*a));gr.addColorStop(.75,gRgba(col,.22*a));gr.addColorStop(1,gRgba(col,.5*a));
  g.save();g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*(squash||1),0,0,TAU);g.fill();g.restore()}

// ---------- every ultimate effect kind ----------
const DRAW={
 ultcast(g,f,a,p){const h=f.h;const x=h&&!h.dead?h.x:f.x,y=h&&!h.dead?h.y:f.y;sigil(g,x,y+6,52+ease(Math.min(1,p*3))*30,f.col,Math.min(1,a*1.6),G.T*1.6,8);
   if(p<.5)pillar(g,x,y,70,260,f.col,(.5-p)*2);gGlow(g,x,y-20,90,f.col,a*.55)},
 uwarn(g,f,a,p){const r=f.r;g.save();g.globalAlpha=.9;g.strokeStyle=gRgba(f.col,.9);g.lineWidth=3;g.setLineDash([14,10]);g.lineDashOffset=-G.T*60;g.beginPath();g.arc(f.x,f.y,r,0,TAU);g.stroke();g.setLineDash([]);
   g.fillStyle=gRgba(f.col,.16);g.beginPath();g.arc(f.x,f.y,r,0,TAU);g.fill();g.fillStyle=gRgba(f.col,.3);g.beginPath();g.arc(f.x,f.y,r*Math.min(1,p),0,TAU);g.fill();
   g.strokeStyle='rgba(255,255,255,.7)';g.lineWidth=2;g.beginPath();g.arc(f.x,f.y,r*Math.min(1,p),0,TAU);g.stroke();g.restore()},
 uline(g,f,a,p){g.save();g.translate(f.x,f.y);g.rotate(Math.atan2(f.dy,f.dx));const w=f.w;g.fillStyle=gRgba(f.col,.14);g.fillRect(0,-w,f.len,w*2);
   const gr=g.createLinearGradient(0,0,f.len,0);gr.addColorStop(0,gRgba(f.col,.5));gr.addColorStop(1,gRgba(f.col,.12));g.fillStyle=gr;g.fillRect(0,-w,f.len*Math.min(1,p*1.15),w*2);
   g.strokeStyle=gRgba(f.col,.9);g.lineWidth=2;g.setLineDash([12,8]);g.lineDashOffset=-G.T*70;g.strokeRect(0,-w,f.len,w*2);g.setLineDash([]);
   for(let i=0;i<4;i++){const t=((G.T*1.6+i/4)%1)*f.len;g.fillStyle=gRgba('#ffffff',.5);g.beginPath();g.moveTo(t,-w*.6);g.lineTo(t+18,0);g.lineTo(t,w*.6);g.lineTo(t+8,0);g.fill()}g.restore()},
 udragon(g,f,a,p){const e=ease(Math.min(1,p*1.25)),hx=f.x+f.dx*f.len*e,hy=f.y+f.dy*f.len*e,px=-f.dy,py=f.dx;g.save();g.globalCompositeOperation='lighter';
   for(let i=26;i>=0;i--){const t=Math.max(0,e-i*.028),bx=f.x+f.dx*f.len*t+px*Math.sin(t*22-G.T*10)*26,by=f.y+f.dy*f.len*t+py*Math.sin(t*22-G.T*10)*26-30,s=(28-i)*1.4*Math.min(1,a*1.5);
     gGlow(g,bx,by,s*1.6,f.col,.35*a);g.fillStyle=gRgba(i%3?f.col:'#ffffff',.55*a);g.beginPath();g.arc(bx,by,s*.45,0,TAU);g.fill()}
   const ang=Math.atan2(f.dy,f.dx),hy2=hy-30+py*Math.sin(e*22-G.T*10)*26,hx2=hx+px*Math.sin(e*22-G.T*10)*26;g.translate(hx2,hy2);g.rotate(ang);g.globalAlpha=Math.min(1,a*1.5);
   g.fillStyle=f.col;g.beginPath();g.moveTo(48,0);g.lineTo(6,-20);g.lineTo(-18,-34);g.lineTo(-8,-10);g.lineTo(-22,0);g.lineTo(-8,10);g.lineTo(-18,34);g.lineTo(6,20);g.closePath();g.fill();
   g.fillStyle='#fff';g.beginPath();g.arc(22,-8,4,0,TAU);g.arc(22,8,4,0,TAU);g.fill();gGlow(g,30,0,70,f.col,a*.8);g.restore()},
 ucut(g,f,a,p){g.save();g.globalCompositeOperation='lighter';g.translate(f.x,f.y);g.rotate(Math.atan2(f.dy,f.dx));const w=Math.max(1,14*a);
   const gr=g.createLinearGradient(0,0,f.len,0);gr.addColorStop(0,gRgba(f.col,0));gr.addColorStop(.15,gRgba('#ffffff',a));gr.addColorStop(.85,gRgba('#ffffff',a));gr.addColorStop(1,gRgba(f.col,0));
   g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(f.len/2,-w,f.len,0);g.quadraticCurveTo(f.len/2,w,0,0);g.fill();
   g.fillStyle=gRgba(f.col,.18*a);g.fillRect(0,-28*a,f.len,56*a);g.restore()},
 ushock(g,f,a,p){const e=ease(p),R=f.r*(.3+e*.85);g.save();g.globalAlpha=Math.min(1,a*1.3);g.strokeStyle=f.col;g.lineWidth=4+14*a;g.beginPath();g.ellipse(f.x,f.y,R,R*.62,0,0,TAU);g.stroke();
   g.globalCompositeOperation='lighter';g.strokeStyle='#fff';g.lineWidth=3*a;g.stroke();g.globalAlpha=a*.25;g.fillStyle=f.col;g.fill();g.restore();if(p<.3)gGlow(g,f.x,f.y-10,f.r*.9,f.col,(.3-p)*3)},
 usun(g,f,a,p){pillar(g,f.x,f.y,f.r*1.1,520,f.col,a);disk(g,f.x,f.y,f.r,f.col,a,.6);g.save();g.globalCompositeOperation='lighter';
   for(let i=0;i<12;i++){const t=i/12*TAU+G.T*.6,L=f.r*(1.1+.3*Math.sin(G.T*5+i));g.strokeStyle=gRgba('#fff3c4',.5*a);g.lineWidth=3;g.beginPath();g.moveTo(f.x+Math.cos(t)*f.r*.4,f.y+Math.sin(t)*f.r*.25);g.lineTo(f.x+Math.cos(t)*L,f.y+Math.sin(t)*L*.6);g.stroke()}
   g.restore();gGlow(g,f.x,f.y-60,f.r*1.2,'#fff3c4',a*.7)},
 umeteor(g,f,a,p){const e=p*p,sx=f.x+160,sy=f.y-520,x=sx+(f.x-sx)*e,y=sy+(f.y-sy)*e;g.save();g.globalCompositeOperation='lighter';
   const gr=g.createLinearGradient(x,y,x+70,y-220);gr.addColorStop(0,gRgba('#ffffff',.95));gr.addColorStop(.25,gRgba(f.col,.7));gr.addColorStop(1,gRgba(f.col,0));g.strokeStyle=gr;g.lineWidth=12;g.lineCap='round';
   g.beginPath();g.moveTo(x,y);g.lineTo(x+70,y-220);g.stroke();gGlow(g,x,y,46,f.col,.9);g.fillStyle='#fff';g.beginPath();g.arc(x,y,7,0,TAU);g.fill();g.restore()},
 uzap(g,f,a,p){const pts=zig(g,f.x,f.y,f.x2,f.y2,(f.x*7+f.y2*3)+((G.T*30)|0),46);g.save();g.globalCompositeOperation='lighter';g.lineJoin='round';
   for(const[w,c]of[[10,gRgba(f.col,.3*a)],[4,gRgba(f.col,a)],[1.6,gRgba('#ffffff',a)]]){g.strokeStyle=c;g.lineWidth=w;path(g,pts);g.stroke()}gGlow(g,f.x2,f.y2,36,f.col,a);g.restore()},
 umoon(g,f,a,p){const e=ease(p);g.save();g.globalCompositeOperation='lighter';const s0=-Math.PI/2+e*TAU*1.1;
   for(let k=0;k<3;k++){const r=f.r*(.55+k*.2);g.strokeStyle=gRgba(k===1?'#ffffff':f.col,a*(.9-k*.2));g.lineWidth=10-k*3;g.beginPath();g.ellipse(f.x,f.y,r,r*.6,0,s0-1.4,s0);g.stroke()}
   g.globalAlpha=a;g.fillStyle=gRgba(f.col,.9);g.beginPath();g.arc(f.x,f.y-150,34,0,TAU);g.fill();g.globalCompositeOperation='source-over';g.fillStyle='rgba(20,6,12,.95)';g.beginPath();g.arc(f.x+14,f.y-158,30,0,TAU);g.fill();
   g.restore();disk(g,f.x,f.y,f.r,f.col,a*.8,.6)},
 ufrost(g,f,a,p){disk(g,f.x,f.y,f.r,'#dff4ff',a*.9,.6);const r=mkRnd((f.x|0)*3+(f.y|0)+7);g.save();
   for(let i=0;i<26;i++){const t=r()*TAU,d=Math.sqrt(r())*f.r*.95,x=f.x+Math.cos(t)*d,y=f.y+Math.sin(t)*d*.6,h=(24+r()*40)*Math.min(1,p*6)*(a>.25?1:a*4),w=8+r()*8;
     const gr=g.createLinearGradient(x,y-h,x,y);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(1,'rgba(127,200,255,.75)');g.fillStyle=gr;g.beginPath();g.moveTo(x-w/2,y);g.lineTo(x-w*.1,y-h);g.lineTo(x+w*.2,y-h*.85);g.lineTo(x+w/2,y);g.fill()}
   g.restore();if(p<.25)gGlow(g,f.x,f.y,f.r,'#ffffff',(.25-p)*3)},
 ugeyser(g,f,a,p){const e=ease(p);g.save();g.globalCompositeOperation='lighter';for(let i=0;i<5;i++){const x=f.x+(i-2)*f.r*.28,H=f.r*(1.6+.4*Math.sin(i*3))*Math.sin(Math.min(1,e*1.4)*Math.PI);
     const gr=g.createLinearGradient(0,f.y-H,0,f.y);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.3,gRgba(f.col,.6*a));gr.addColorStop(1,gRgba('#ffffff',.8*a));g.fillStyle=gr;g.beginPath();g.ellipse(x,f.y-H/2,22,H/2,0,0,TAU);g.fill()}g.restore()},
 umark(g,f,a,p){const h=f.h;if(!h||h.dead)return;const x=h.x,y=h.y-10,r=34+Math.sin(G.T*12)*3;g.save();g.translate(x,y);g.rotate(G.T*2);g.strokeStyle=gRgba(f.col,Math.min(1,a*2));g.lineWidth=3;
   g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();for(let i=0;i<4;i++){g.rotate(TAU/4);g.beginPath();g.moveTo(r-10,0);g.lineTo(r+12,0);g.stroke()}g.restore();
   g.strokeStyle=gRgba('#ff4a6a',.5*a);g.lineWidth=1.5;g.beginPath();g.moveTo(x,y-900);g.lineTo(x,y);g.stroke()},
 uexec(g,f,a,p){const R=30+ease(p)*30;g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.lineCap='round';g.strokeStyle=f.col;g.lineWidth=12;g.beginPath();g.moveTo(f.x-R,f.y-R-10);g.lineTo(f.x+R,f.y+R-10);g.moveTo(f.x+R,f.y-R-10);g.lineTo(f.x-R,f.y+R-10);g.stroke();
   g.strokeStyle='#fff';g.lineWidth=4;g.stroke();g.restore();gGlow(g,f.x,f.y-10,80,f.col,a*.8)},
 urise(g,f,a,p){const h=f.h,x=h&&!h.dead?h.x:f.x,y=h&&!h.dead?h.y:f.y;pillar(g,x,y,80,420,f.col,a);g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.fillStyle=gRgba(f.col,.6);
   for(const s of[-1,1]){g.beginPath();g.moveTo(x,y-30);g.quadraticCurveTo(x+s*60,y-100-ease(p)*20,x+s*110,y-70);g.quadraticCurveTo(x+s*70,y-60,x,y-20);g.fill()}g.restore();gGlow(g,x,y-30,100,f.col,a*.8)},
 uroots(g,f,a,p){const r=mkRnd((f.x|0)+(f.y|0)*5),e=Math.min(1,p*4);disk(g,f.x,f.y,f.r,'#3d2a14',a*.9,.6);g.save();g.lineCap='round';
   for(let i=0;i<16;i++){const t=r()*TAU,L=f.r*(.5+r()*.5)*e;g.strokeStyle=i%3?gRgba('#6b4a2a',a):gRgba(f.col,a);g.lineWidth=6+r()*5;g.beginPath();g.moveTo(f.x,f.y);
     g.quadraticCurveTo(f.x+Math.cos(t+.5)*L*.5,f.y+Math.sin(t+.5)*L*.3-20,f.x+Math.cos(t)*L,f.y+Math.sin(t)*L*.6);g.stroke()}
   for(let i=0;i<10;i++){const t=r()*TAU,d=r()*f.r,x=f.x+Math.cos(t)*d,y=f.y+Math.sin(t)*d*.6,H=40*e*(a>.3?1:a*3);g.strokeStyle=gRgba('#8fd77a',a);g.lineWidth=5;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+12,y-H*.6,x+Math.sin(G.T*3+i)*8,y-H);g.stroke()}g.restore()},
 unotes(g,f,a,p){const e=ease(p);g.save();g.globalCompositeOperation='lighter';for(let k=0;k<3;k++){const R=f.r*Math.min(1,e+k*.12);g.strokeStyle=gRgba(f.col,a*(.8-k*.2));g.lineWidth=4;g.beginPath();g.ellipse(f.x,f.y,R,R*.6,0,0,TAU);g.stroke()}
   g.fillStyle=gRgba('#ffffff',a);g.font='700 26px serif';g.textAlign='center';for(let i=0;i<10;i++){const t=i/10*TAU+G.T,R=f.r*.6*e;g.fillText(i%2?'♪':'♫',f.x+Math.cos(t)*R,f.y+Math.sin(t)*R*.6-20-e*30)}g.restore()},
 uunlock(g,f,a,p){const h=f.h;if(!h||h.dead)return;pillar(g,h.x,h.y,90,600,f.col,a);sigil(g,h.x,h.y+6,60+p*40,'#ffcf5a',a,G.T*2,10);
   g.save();g.globalAlpha=Math.min(1,a*2);g.font='900 20px Cinzel,serif';g.textAlign='center';g.lineWidth=4;g.strokeStyle='rgba(10,6,4,.9)';g.strokeText('ULTIMATE UNLOCKED',h.x,h.y-90-p*20);g.fillStyle='#ffcf5a';g.fillText('ULTIMATE UNLOCKED',h.x,h.y-90-p*20);g.restore()}};
const _dfx=drawFx;
drawFx=function(f,a){const D=DRAW[f.k];if(!D)return _dfx(f,a);const g=cx;g.save();try{D(g,f,a,1-a)}finally{g.restore()}};

// ---------- particles that go with each effect, once ----------
const BURST={
 ultcast:f=>{FX.ring(f.x,f.y,f.col,120,10,.6);FX.sparks(f.x,f.y-20,f.col,26,320);FX.motes(f.x,f.y,f.col,18,70,90);FX.flash(f.x,f.y-20,f.col,120,.3)},
 ushock:f=>{FX.debris(f.x,f.y,gHi()?14:5);FX.smoke(f.x,f.y,8,'#2a2420',18);FX.sparks(f.x,f.y,f.col,20,380);FX.decal(f.x,f.y,f.r*.6,'scorch',8)},
 usun:f=>{FX.flash(f.x,f.y-40,'#fff3c4',f.r*1.4,.4);FX.embers(f.x,f.y,'#ffe08a',30,f.r*1.6);FX.decal(f.x,f.y,f.r*.7,'scorch',8)},
 ufrost:f=>{FX.flash(f.x,f.y,'#ffffff',f.r,.35);FX.motes(f.x,f.y,'#dff4ff',36,f.r*1.6,30)},
 ugeyser:f=>{FX.motes(f.x,f.y,'#bff6ff',40,f.r*1.2,160);FX.sparks(f.x,f.y,'#ffffff',24,360)},
 umoon:f=>{FX.sparks(f.x,f.y,f.col,30,420);FX.embers(f.x,f.y,'#ff6a8a',20,f.r)},
 uexec:f=>{FX.sparks(f.x,f.y,f.col,24,420);FX.flash(f.x,f.y,'#ffffff',70,.2)},
 urise:f=>{FX.motes(f.x,f.y,f.col,40,60,140);FX.ring(f.x,f.y,f.col,140,8,.7)},
 uroots:f=>{FX.debris(f.x,f.y,gHi()?16:6,'#5a3c22');FX.motes(f.x,f.y,'#8fd77a',26,f.r*1.4,40)},
 unotes:f=>{FX.motes(f.x,f.y,f.col,30,f.r,70)},
 uunlock:f=>{FX.sparks(f.x,f.y,'#ffcf5a',40,420);FX.motes(f.x,f.y,'#ffcf5a',30,60,160)},
 udragon:f=>{for(let i=1;i<=6;i++)FX.embers(f.x+f.dx*i*140,f.y+f.dy*i*140,f.col,8,90)},
 ucut:f=>{for(let i=0;i<=8;i++)FX.sparks(f.x+f.dx*i*62,f.y+f.dy*i*62,'#ffffff',4,240)}};
// a running list of heroes whose ultimate fired on screen, for the cut-in banner
const CUT=[];let cutNow=null;
const SPEC=()=>!G.me||G.me.kind==='spectator';   // the server runs this file too, with no screen
// the cut-in only plays for an ultimate that matters to you: your own, one whose caster you can see on screen,
// or an enemy's that can reach you from where it was cast (off screen or hidden in the fog)
const ultReach=U=>U.t==='point'?(U.r||0)+300:Math.max(U.r||0,250);
function ultCutFor(h){const me=G.me;if(!h||!me||h.dead&&h!==me)return false;if(h===me)return true;
  if((h.team===me.team||h.vis)&&onCam(h.x,h.y,h.r||20))return true;
  const U=ULT[h.key];return!!U&&h.team!==me.team&&!me.dead&&dist(h,me)<=ultReach(U)+(me.r||0)}
globalThis.ultCutFor=ultCutFor;globalThis.ultCutShowing=()=>cutNow;   // read by the tests
HOOK.update.push(dt=>{if(SPEC())return;
  for(const f of G.fx){if(UFX_SEEN.has(f))continue;UFX_SEEN.add(f);if(!DRAW[f.k])continue;
    if(f.k==='ultcast'){const h=f.h;if(ultCutFor(h))CUT.push({h,key:f.key,col:f.col,t:0});if(h===G.me){shake(6);if(navigator.vibrate&&SET.haptics!==false)try{navigator.vibrate(40)}catch(e){}}}
    if(BURST[f.k]&&onCam(f.x,f.y,200))BURST[f.k](f)}
  // heroes with a live ultimate keep giving off its element
  if(!G.me)return;for(const h of G.units){if(h.kind!=='hero'||h.dead||!(h.ultA>0)||!onCam(h.x,h.y,80))continue;const U=ULT[h.key];if(!U)continue;
    if(Math.random()<(gHi()?.6:.2)){if(h.ultK==='pyra')FX.embers(h.x,h.y,'#ff9d3a',2,30);else if(h.ultK==='volt')FX.sparks(h.x,h.y-16,'#ffe94d',2,200);else if(h.ultK==='kaida')FX.motes(h.x,h.y,'#ff9ec4',2,50,30);
      else if(h.ultK==='brakka')FX.embers(h.x,h.y,'#ff4a3a',1,24);else if(h.ultK==='talon')FX.motes(h.x,h.y,'#ffb0e0',1,30,50)}}
  while(!cutNow&&CUT.length){const c=CUT.shift();if(ultCutFor(c.h))cutNow=c}   // a queued one that no longer matters is skipped
  if(cutNow){cutNow.t+=dt;if(cutNow.t>1.5)cutNow=null}if(CUT.length>3)CUT.splice(0,CUT.length-3)});

// ---------- lasting zones: floors under the units, domes and storms over them ----------
const ZFLOOR={
 warden:(g,z,a)=>{disk(g,z.x,z.y,z.r,z.col,a,.6);sigil(g,z.x,z.y,z.r*.98,z.col,.55*a,G.T*.4,6)},
 tidewall:(g,z,a)=>{disk(g,z.x,z.y,z.r,'#1d6f86',a,.6);g.save();g.translate(z.x,z.y);g.scale(1,.6);g.lineCap='round';
   for(let k=0;k<5;k++){g.strokeStyle=gRgba(k%2?'#bff6ff':z.col,.65*a);g.lineWidth=5;g.beginPath();for(let i=0;i<=40;i++){const t=i/40,ang=k/5*TAU-G.T*2.6+t*5,R=z.r*(1-t);i?g.lineTo(Math.cos(ang)*R,Math.sin(ang)*R):g.moveTo(Math.cos(ang)*R,Math.sin(ang)*R)}g.stroke()}g.restore()},
 zephra:(g,z,a)=>{disk(g,z.x,z.y,z.r*1.2,'#5aa890',a*.7,.5)},
 nyx:(g,z,a)=>{const p=1-z.t/z.T,R=z.r*ease(Math.min(1,p*3));const gr=g.createRadialGradient(z.x,z.y,0,z.x,z.y,R||1);gr.addColorStop(0,'rgba(8,4,20,.55)');gr.addColorStop(.85,'rgba(30,14,60,.35)');gr.addColorStop(1,gRgba(z.col,.6*a));
   g.fillStyle=gr;g.beginPath();g.ellipse(z.x,z.y,R,R*.6,0,0,TAU);g.fill()},
 lumen:(g,z,a)=>{const p=1-z.t/z.T,R=z.r*ease(Math.min(1,p*2));disk(g,z.x,z.y,R,z.col,a,.6);sigil(g,z.x,z.y,Math.max(10,R*.6),'#ffffff',a*.7,G.T,12)},
 isolde:(g,z,a)=>{const p=1-z.t/z.T,R=z.r*(1-p*.7);g.save();g.strokeStyle=gRgba('#dff4ff',.8);g.lineWidth=4;g.setLineDash([6,10]);g.lineDashOffset=G.T*80;g.beginPath();g.ellipse(z.x,z.y,R,R*.6,0,0,TAU);g.stroke();g.restore();
   disk(g,z.x,z.y,z.r,'#bfe8ff',.6+p*.4,.6)},
 mystic:(g,z,a)=>{disk(g,z.x,z.y,z.r,'#2a1550',a,.6);sigil(g,z.x,z.y,z.r,z.col,.5*a,-G.T*.5,5)},
 ranger:(g,z,a)=>{disk(g,z.x,z.y,z.r,'#3e6a2e',a*.6,.6)},
 rook:(g,z,a)=>{disk(g,z.x,z.y,z.r,'#1a4a5a',a,.6);g.save();g.strokeStyle=gRgba('#bfe6ff',.45*a);g.lineWidth=2;for(let k=0;k<3;k++){const R=((G.T*.6+k/3)%1)*z.r;g.beginPath();g.ellipse(z.x,z.y,R,R*.6,0,0,TAU);g.stroke()}g.restore()}};
const ZTOP={
 warden:(g,z,a)=>{const R=z.r,H=R*.85,x=z.x,y=z.y,fl=1+Math.sin(G.T*4)*.02;g.save();
   const gr=g.createRadialGradient(x,y-H*.4,R*.1,x,y-H*.1,R*1.1);gr.addColorStop(0,'rgba(220,240,255,.04)');gr.addColorStop(.75,gRgba(z.col,.12*a));gr.addColorStop(1,gRgba(z.col,.45*a));
   g.fillStyle=gr;g.beginPath();g.ellipse(x,y,R*fl,H*fl,0,Math.PI,TAU);g.ellipse(x,y,R*fl,R*.6*fl,0,0,Math.PI);g.fill();
   g.strokeStyle=gRgba('#ffffff',.5*a);g.lineWidth=2.5;g.beginPath();g.ellipse(x,y,R*fl,H*fl,0,Math.PI,TAU);g.stroke();
   g.strokeStyle=gRgba(z.col,.35*a);g.lineWidth=1.5;for(let i=1;i<6;i++){const t=i/6;g.beginPath();g.ellipse(x,y,R*Math.sin(t*Math.PI/2+.0001)*fl,H*fl,0,Math.PI,TAU);g.stroke()}
   for(let i=1;i<4;i++){const yy=y-H*i/4,w=R*Math.sqrt(1-(i/4)**2);g.beginPath();g.ellipse(x,yy,w,w*.25,0,Math.PI,TAU);g.stroke()}g.restore()},
 zephra:(g,z,a)=>{g.save();g.globalCompositeOperation='lighter';const n=10;for(let i=0;i<n;i++){const t=i/n,yy=z.y-t*210,R=z.r*(.35+t*.75),sw=Math.sin(G.T*6+i*.7)*14*t;
     g.strokeStyle=gRgba(i%2?'#ffffff':z.col,.32*a+.1);g.lineWidth=7-t*3;g.beginPath();g.ellipse(z.x+sw,yy,R,R*.28,0,G.T*8+i,G.T*8+i+4.4);g.stroke()}
   gGlow(g,z.x,z.y-60,z.r*1.3,z.col,.35*a);g.restore()},
 rook:(g,z,a)=>{const p=1-z.t/z.T;g.save();g.lineCap='round';for(let i=0;i<6;i++){const t=i/6*TAU+.4,x=z.x+Math.cos(t)*z.r*.7,y=z.y+Math.sin(t)*z.r*.42,H=(80+30*Math.sin(i*2))*Math.min(1,p*5)*Math.min(1,z.t*2),sw=Math.sin(G.T*3+i)*26;
     const gr=g.createLinearGradient(x,y-H,x,y);gr.addColorStop(0,'#c9e6e0');gr.addColorStop(1,'#245a5a');g.strokeStyle=gr;g.lineWidth=18;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+sw,y-H*.6,x-sw*.6,y-H);g.stroke();
     g.strokeStyle='rgba(255,230,200,.6)';g.lineWidth=4;g.setLineDash([2,8]);g.stroke();g.setLineDash([])}g.restore()},
 ranger:(g,z,a)=>{const r=mkRnd(((G.T*14)|0)+(z.x|0));g.save();g.strokeStyle=gRgba('#efffe0',.85*a);g.lineWidth=2;g.lineCap='round';
   for(let i=0;i<(gHi()?26:10);i++){const t=r()*TAU,d=Math.sqrt(r())*z.r,x=z.x+Math.cos(t)*d,y=z.y+Math.sin(t)*d*.6,o=(r()*60)|0;g.beginPath();g.moveTo(x+18,y-60-o);g.lineTo(x+4,y-14-o*.2);g.stroke()}g.restore()},
 mystic:(g,z,a)=>{g.save();g.globalCompositeOperation='lighter';const r=mkRnd(z.x|0);for(let i=0;i<14;i++){const t=r()*TAU+G.T*.2,d=r()*z.r,x=z.x+Math.cos(t)*d,y=z.y+Math.sin(t)*d*.6-120-r()*80;gGlow(g,x,y,10+r()*10,'#ffffff',.4*a*(.6+.4*Math.sin(G.T*6+i)))}g.restore()}};
HOOK.ground.push(()=>{if(!G.ults)return;for(const z of G.ults){if(!onCam(z.x,z.y,z.r+40))continue;const D=ZFLOOR[z.k];if(!D)continue;const a=Math.min(1,z.t*2.5,(z.T-z.t)*5+.2);cx.save();try{D(cx,z,a)}finally{cx.restore()}}
  // dragonfire, arrow storms and phoenix trails get a living floor instead of the plain field ring
  for(const f of G.fields){if(!f.ult||!onCam(f.x,f.y,f.r+20))continue;const a=Math.min(1,f.t*1.5),c=f.src&&f.src.col||'#ff9d3a';cx.save();cx.globalCompositeOperation='lighter';
    for(let i=0;i<3;i++){const ph=G.T*7+i*2.1+f.x*.01;gGlow(cx,f.x+Math.sin(ph)*f.r*.35,f.y+Math.cos(ph*1.3)*f.r*.2,f.r*(.7+.15*Math.sin(ph)),f.fire?'#ff7a2a':c,.28*a)}cx.restore()}});
HOOK.world.push(()=>{if(!G.ults)return;for(const z of G.ults){if(!onCam(z.x,z.y,z.r+220))continue;const D=ZTOP[z.k];if(!D)continue;const a=Math.min(1,z.t*2.5,(z.T-z.t)*5+.2);cx.save();try{D(cx,z,a)}finally{cx.restore()}}});

// ---------- heroes: ultimate auras, the hawk's flight, and a mark for a ready ultimate ----------
{const _dh=drawHero;drawHero=function(h){
  if(h.hidden&&G.me&&h.team!==G.me.team&&!h.vis)return _dh(h);
  if(h.ultK==='kestrel'&&h.ultA>0){const p=1-h.ultA/1.25,x=gLerp(h.ultX0??h.x,h.ultX??h.x,ease(p)),y=gLerp(h.ultY0??h.y,h.ultY??h.y,ease(p)),up=Math.sin(Math.min(1,p)*Math.PI)*170;
    gShadow(cx,x,y+6,26,9,.6);cx.save();cx.globalCompositeOperation='lighter';gGlow(cx,x,y-up,60,'#7fd1ff',.6);cx.fillStyle='#e8f6ff';cx.translate(x,y-up);const fl=Math.sin(G.T*18)*.5;
    for(const s of[-1,1]){cx.beginPath();cx.moveTo(0,0);cx.quadraticCurveTo(s*30,-20-fl*16,s*64,-6+fl*14);cx.quadraticCurveTo(s*30,4,0,10);cx.fill()}cx.restore();return}
  if(h.ultA>0&&ULT[h.key]){const c=ULT[h.key].col;cx.save();cx.globalCompositeOperation='lighter';gGlow(cx,h.x,h.y-14,h.r*3.2*(1+Math.sin(G.T*8)*.08),c,.45);cx.restore();sigil(cx,h.x,h.y+h.r*.7,h.r*2,c,.7,G.T*3,6)}
  else if(!h.dead&&h.lv>=ULT_LV&&!(h.ultCd>0)&&ULT[h.key]&&gHi()){const c=ULT[h.key].col;cx.save();cx.globalAlpha=.55+Math.sin(G.T*4)*.2;cx.strokeStyle=c;cx.lineWidth=2;cx.beginPath();cx.ellipse(h.x,h.y+h.r*.75,h.r+9,(h.r+9)*.42,0,0,TAU);cx.stroke();cx.restore()}
  // a rune circle while any skill is being cast
  if(h.castA>.05&&gHi())sigil(cx,h.x,h.y+h.r*.7,h.r*1.7+(1-h.castA)*14,h.col,h.castA*.7,G.T*4,5);
  return _dh(h)}}

// ---------- cut-in: a banner across the screen when an ultimate fires nearby ----------
// the cut-in uses the painted portrait once it has loaded, else the code-drawn one
const IMG={};function heroImg(k){const P=typeof heroArtReady==='function'&&heroArtReady('portraits',k);if(P)return P;if(IMG[k])return IMG[k];const i=new Image();const draw=typeof portraitSVG==='function'?portraitSVG:portrait;let s=draw(HEROES[k],'');if(!/xmlns=/.test(s))s=s.replace('<svg','<svg xmlns="http://www.w3.org/2000/svg"');i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s);return IMG[k]=i}
HOOK.screen.push((vw,vh)=>{const c=cutNow;if(!c||!G.me)return;const U=ULT[c.key];if(!U)return;const t=c.t,inA=Math.min(1,t/.18),out=t>1.2?Math.max(0,1-(t-1.2)/.3):1,a=inA*out,g=cx;
  const ally=c.h.team===G.me.team,y=vh*.3,H=Math.min(110,vh*.2),slide=(1-ease(inA))*vw*.6*(ally?-1:1),x0=slide;g.save();g.globalAlpha=a;
  const gr=g.createLinearGradient(0,0,vw,0);gr.addColorStop(0,'rgba(10,6,4,0)');gr.addColorStop(.2,'rgba(10,6,4,.82)');gr.addColorStop(.8,'rgba(10,6,4,.82)');gr.addColorStop(1,'rgba(10,6,4,0)');
  g.translate(x0,0);g.fillStyle=gr;g.beginPath();g.moveTo(0,y+12);g.lineTo(vw,y);g.lineTo(vw,y+H-12);g.lineTo(0,y+H);g.fill();
  g.fillStyle=gRgba(U.col,.95);g.fillRect(vw*.12,y+5,vw*.76,3);g.fillRect(vw*.12,y+H-8,vw*.76,3);
  const sw=((t*1.4)%1)*vw;const sh=g.createLinearGradient(sw-120,0,sw+120,0);sh.addColorStop(0,'rgba(255,255,255,0)');sh.addColorStop(.5,'rgba(255,255,255,.18)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(0,y,vw,H);
  const im=heroImg(c.key),painted=typeof heroArtReady==='function'&&im===heroArtReady('portraits',c.key),ih=H*1.35,iw=painted?H*1.25:ih*200/240,ix=ally?vw*.18:vw*.82-iw;if(im.complete&&im.naturalWidth){g.save();if(painted){const nw=im.naturalWidth,nh=im.naturalHeight,sh=nw*H/iw;g.beginPath();g.rect(ix,y+8,iw,H-16);g.clip();g.drawImage(im,0,nh*.03,nw,Math.min(nh,sh),ix,y+8,iw,H-16);for(const [e0,e1] of [[ix,ix+iw*.28],[ix+iw,ix+iw*.72]]){const f=g.createLinearGradient(e0,0,e1,0);f.addColorStop(0,'rgba(10,6,4,.95)');f.addColorStop(1,'rgba(10,6,4,0)');g.fillStyle=f;g.fillRect(Math.min(e0,e1),y,Math.abs(e1-e0),H)}}else{g.beginPath();g.rect(ix,y-ih+H,iw,ih);g.clip();g.drawImage(im,ix,y-ih+H+4,iw,ih)}g.restore()}
  const tx=ally?ix+iw+18:ix-18;g.textAlign=ally?'left':'right';g.textBaseline='middle';g.font=`700 ${Math.round(H*.2)}px "Barlow Condensed",sans-serif`;g.fillStyle=ally?'#8fc1ff':'#ff9aa4';
  g.fillText((c.h===G.me?'YOU':c.h.H.name.toUpperCase())+' · ULTIMATE',tx,y+H*.3);g.font=`900 ${Math.round(H*.38)}px Cinzel,serif`;g.lineWidth=5;g.strokeStyle='rgba(10,6,4,.9)';g.strokeText(U.n,tx,y+H*.66);g.fillStyle=U.col;g.fillText(U.n,tx,y+H*.66);g.restore()});

// ---------- the ultimate button ----------
const bU=$('bU');let UAIM=null;
if(bU&&bU.addEventListener){
  bU.addEventListener('pointerdown',e=>{e.preventDefault();if(!G.running||G.paused||!G.me)return;const me=G.me;
    if(!ultOn(me)){showTip(ultInfo(me));const up=()=>{hideTip();bU.removeEventListener('pointerup',up)};bU.addEventListener('pointerup',up);return}
    const q=bU.getBoundingClientRect();UAIM={id:e.pointerId,ox:q.left+q.width/2,oy:q.top+q.height/2,dx:me.fx,dy:me.fy,f:1,drag:false,d:0};bU.setPointerCapture(e.pointerId);const A=UAIM;
    A.tm=setTimeout(()=>{if(UAIM===A&&!A.drag){A.info=true;showTip(ultInfo(G.me))}},HOLD_MS)});
  bU.addEventListener('pointermove',e=>{if(!UAIM||UAIM.id!==e.pointerId)return;const vx=e.clientX-UAIM.ox,vy=e.clientY-UAIM.oy,d=Math.hypot(vx,vy);UAIM.d=d;if(d>18){if(UAIM.info){UAIM.info=false;hideTip()}UAIM.drag=true;UAIM.dx=vx/d;UAIM.dy=vy/d;UAIM.f=Math.min(1,d/90)}});
  const end=e=>{if(!UAIM||UAIM.id!==e.pointerId)return;const a=UAIM;UAIM=null;clearTimeout(a.tm);if(a.info){hideTip();return}if(e.type==='pointercancel')return;if(a.drag&&a.d<18){UI.flash('Cancelled');return}ultra(G.me,a.drag?{dx:a.dx,dy:a.dy,f:a.f}:null)};
  bU.addEventListener('pointerup',end);bU.addEventListener('pointercancel',end)}
addEventListener('keydown',e=>{const k=(e.key||'').toLowerCase();if((k==='r'||k==='4')&&G.running&&!G.paused&&G.me&&!e.repeat&&!(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName||'')))ultra(G.me,null)});
function ultInfo(h){const U=ULT[h.key];return`<b>${uiEsc(U.n)}</b><small>Ultimate · ${Math.round(U.cd)}s cooldown${ultOn(h)?'':' · unlocks at level '+ULT_LV}</small><p>${uiEsc(U.d)}.</p><p class="how">Tap to aim at the best target, or drag to aim it yourself. Key R.</p>`}
window.ultInfo=ultInfo;
// aim preview while dragging
HOOK.world.push(()=>{if(!UAIM||!UAIM.drag||!G.me||G.me.dead)return;const h=G.me,U=ULT[h.key];if(!U)return;const c=U.col,R=U.r||0;cx.save();
  if(U.t==='line'){cx.translate(h.x,h.y);cx.rotate(Math.atan2(UAIM.dy,UAIM.dx));const gr=cx.createLinearGradient(0,0,R,0);gr.addColorStop(0,gRgba(c,.45));gr.addColorStop(1,gRgba(c,.1));cx.fillStyle=gr;cx.fillRect(0,-36,R,72);cx.strokeStyle='#fff';cx.lineWidth=2;cx.strokeRect(0,-36,R,72)}
  else if(U.t==='point'||U.t==='target'){cx.strokeStyle=gRgba(c,.7);cx.lineWidth=2;cx.setLineDash([10,7]);cx.beginPath();cx.arc(h.x,h.y,R,0,TAU);cx.stroke();cx.setLineDash([]);
    const f=Math.max(.15,UAIM.f),x=h.x+UAIM.dx*R*f,y=h.y+UAIM.dy*R*f;if(U.t==='point'){cx.fillStyle=gRgba(c,.3);cx.beginPath();cx.arc(x,y,140,0,TAU);cx.fill();cx.strokeStyle='#fff';cx.stroke()}
    else{const t=uBest(h,180,x,y);if(t){cx.strokeStyle='#ff5a5a';cx.lineWidth=4;cx.beginPath();cx.arc(t.x,t.y,t.r+14,0,TAU);cx.stroke()}}}
  else{cx.fillStyle=gRgba(c,.18);cx.strokeStyle=gRgba(c,.8);cx.lineWidth=2;cx.beginPath();cx.arc(h.x,h.y,Math.min(R,600),0,TAU);cx.fill();cx.stroke()}cx.restore()});
// button state: locked until level 10, a sweep while cooling down, glowing when ready
let uWas=null;
HOOK.frame.push(()=>{if(!bU||!G.running||!G.me)return;const me=G.me,U=ULT[me.key];if(!U)return;const sp=bU.querySelector('span'),em=bU.querySelector('em');
  if(sp.textContent!==U.n)sp.textContent=U.n;bU.style.setProperty('--uc',U.col);const on=ultOn(me),cd=me.ultCd>0?me.ultCd:0,ready=on&&!cd&&!me.dead;
  bU.classList.toggle('lock',!on);bU.classList.toggle('ready',ready);bU.style.setProperty('--p',on&&cd?cd/(U.cd*(1-cdr(me)*.5)):on?0:1);
  const txt=!on?'Lv '+ULT_LV:cd?Math.ceil(cd)+'':'';if(em.textContent!==txt)em.textContent=txt;
  if(uWas===false&&ready){bU.classList.remove('pop');void bU.offsetWidth;bU.classList.add('pop')}uWas=ready});

// ---------- ambient life: fireflies at night, drifting pollen by day ----------
HOOK.update.push(dt=>{if(SPEC()||!G.running||!gHi()||SET.fx==='low')return;const ww=innerWidth/(G.sc||1),wh=innerHeight/(G.sc||1);if(Math.random()>dt*6)return;
  const x=G.camX+Math.random()*ww,y=G.camY+Math.random()*wh;if(G.night)gPart({k:'mote',x,y,vx:(Math.random()-.5)*18,vy:-8-Math.random()*10,c:'#d8ff8a',s:1.6+Math.random()*1.2,T:2.2+Math.random()*1.5});
  else gPart({k:'mote',x,y,vx:12+Math.random()*12,vy:-4-Math.random()*6,c:'#fff3c4',s:1+Math.random(),T:2+Math.random()*2})});
}
