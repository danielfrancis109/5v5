// ===== Ascent Arena — graphics pass 2: falls, coins, weather and the big moments =====
// Loaded after gfx.js and ultrafx.js, in the browser only (the server never loads it). Like gfx.js it only draws:
// it reads unit state, keeps its own lists, and never changes gameplay values.
//  - Deaths: heroes, lane minions and jungle monsters topple away from the last hit and fade into the ground; bosses
//    collapse. Works online too, because the online client calls GFX.onDie for every death the server reports.
//  - Coins spill out of whatever you finish off, and an enemy hero you take down flashes the screen edges gold.
//  - Your level-ups get a rising "Level up" and a golden ring.
//  - Weather and light on High: snowfall on the winter map, drifting pollen and falling leaves by day, fireflies at
//    night, and slow sun shafts. Medium and Low skip these. Reduced motion skips the weather and the toppling.
(()=>{
const reduce=()=>motionReduce();

// ---------- deaths ----------
const DEAD=[];GFX.corpses=DEAD;   // read-only view, handy when testing
// a frozen copy of the unit at the moment it died, still drawn by the normal drawing code
function snapOf(u){const s=Object.create(u);
  Object.assign(s,{x:u.x,y:u.y,_snap:true,_corpse:true,dead:false,mv:false,atkA:0,castA:0,finA:0,stunT:0,dashT:0,stealthT:0,hitT:-9,_atkT:-9,
    hp:u.maxHp,sh:0,recallT:0,_spawn:0,hidden:false,vis:true});
  if(u.kind==='hero')s.fx=((u._face!=null?u._face:u.fx)||1)<0?-1:1;
  if(u.kind==='monster'&&u.M)s.M=Object.assign(Object.create(u.M),{buff:null,boss:false});
  return s}
const _onDie=GFX.onDie;
GFX.onDie=(t,src)=>{_onDie(t,src);
  try{if(!t||!G.me)return;const k=t.kind;if(k!=='hero'&&k!=='minion'&&k!=='monster')return;if(t.pet)return;
    if(!onCam(t.x,t.y,160))return;if(typeof seeOK==='function'&&!seeOK(t))return;
    const boss=!!(t.M&&t.M.boss),lim=gHi()?24:8;while(DEAD.length>=lim)DEAD.shift();
    const side=t._hdx>.15?1:t._hdx<-.15?-1:(Math.random()<.5?-1:1);
    DEAD.push({s:snapOf(t),k,boss,side,t:0,T:k==='hero'?1.5:k==='minion'?.8:boss?2:1.1});
    const me=G.me;
    if(src&&src===me){const n=k==='hero'?10:k==='minion'?3:boss?16:5;coins(t.x,t.y-(t.r||16)*.6,n);if(k==='hero'){killT=G.T;if(typeof shake==='function')shake(4)}}
  }catch(e){}};

// ---------- coins ----------
const COINS=[];
function coins(x,y,n){if(!gHi())n=Math.ceil(n/2);for(let i=0;i<n&&COINS.length<60;i++){const a=-Math.PI/2+(Math.random()-.5)*1.9,v=120+Math.random()*130;
  COINS.push({x,y,gy:y+12+Math.random()*16,vx:Math.cos(a)*v*.8,vy:Math.sin(a)*v,sp:Math.random()*6,t:0,T:.85+Math.random()*.3,b:0})}}
let killT=-9;

// ---------- your level-ups ----------
let myLv=0,lvT=-9,lvN=0;

HOOK.update.push(dt=>{
  for(const d of DEAD)d.t+=dt;for(let i=DEAD.length-1;i>=0;i--)if(DEAD[i].t>=DEAD[i].T)DEAD.splice(i,1);
  for(const c of COINS){c.t+=dt;c.sp+=dt*14;c.x+=c.vx*dt;c.y+=c.vy*dt;c.vy+=620*dt;if(c.y>c.gy&&c.vy>0){c.y=c.gy;if(c.b<1){c.b++;c.vy*=-.38;c.vx*=.5}else{c.vy=0;c.vx*=.8}}}
  for(let i=COINS.length-1;i>=0;i--)if(COINS[i].t>=COINS[i].T)COINS.splice(i,1);
  const me=G.me;if(!me)return;
  if(me.lv>myLv&&myLv>0&&!me.dead){lvT=G.T;lvN=me.lv;if(onCam(me.x,me.y)){FX.ring(me.x,me.y+me.r*.7,'#ffcf5a',110,7,.6);FX.sparks(me.x,me.y-me.r,'#ffe9a8',10,220)}}
  myLv=me.lv});

// a new match starts the lists over
const _setup=setupWorld;setupWorld=function(...a){DEAD.length=0;COINS.length=0;myLv=0;lvT=-9;killT=-9;return _setup.apply(this,a)};

// fallen units lie on the ground, under the living
HOOK.ground.push((L,R,Tp,B)=>{if(!DEAD.length)return;const g=cx,b0=bar,t0=txt,rm=reduce();bar=()=>{};txt=()=>{};
  try{for(const d of DEAD){const s=d.s;if(s.x<L||s.x>R||s.y<Tp||s.y>B)continue;const p=d.t/d.T,r=s.r||16;
      let rot=0,sy=1,sink=0,a=1,slide=0;const flash=Math.max(0,1-p/.12);
      if(d.boss){sy=1-.42*gEase(gClamp(p/.6));a=p<.5?1:1-(p-.5)/.5;sink=r*.2*gClamp((p-.4)/.6)}
      else{const fall=d.k==='minion'?.36:.42,q=gClamp(p/fall),ang=d.k==='monster'?1.05:1.42;
        rot=ang*q*q-(q>=1?Math.sin(gClamp((p-fall)/.14)*Math.PI)*.1:0);   // falls faster as it goes, then a small bounce
        slide=r*(d.k==='hero'?.5:.35)*gEase(q);a=p<.6?1:1-(p-.6)/.4;sink=p>.6?(p-.6)/.4*r*.35:0}
      if(rm){rot=0;slide=0}
      const fy=s.y+r*(d.k==='hero'?.62:.8);
      g.save();g.globalAlpha=a;
      if(!d.boss){gShadow(g,s.x+d.side*slide*.6,fy,r*1.4,r*.45,a*.7)}
      g.translate(s.x+d.side*slide,fy+sink);g.rotate(rot*d.side);g.scale(1,sy);g.translate(-s.x,-fy);
      if(d.k==='hero')drawHeroSprite(g,s,G.T);else if(d.k==='minion')drawMinion(s);else drawMonster(s);
      g.restore();
      if(flash>0&&gHi()){g.save();g.globalCompositeOperation='lighter';gGlow(g,s.x,s.y-r*.4,r*(d.boss?4:2.2),'#ffffff',flash*.65);g.restore()}
      if(gFull()&&p>.6&&Math.random()<(d.boss?.6:d.k==='hero'?.35:.15))FX.motes(s.x+d.side*slide,s.y,d.k==='hero'?shade(gHex(s.col||'#ffffff'),.4):'#e8dcc0',1,r*1.6,40)}}
  finally{bar=b0;txt=t0;g.globalAlpha=1}});

// coins and the level-up text, over the units
HOOK.world.push((L,R,Tp,B)=>{const g=cx,T=G.T;
  if(COINS.length){g.save();for(const c of COINS){if(c.x<L||c.x>R||c.y<Tp||c.y>B)continue;const a=Math.min(1,(c.T-c.t)/.25),w=Math.max(.5,3.4*Math.abs(Math.cos(c.sp)));
      g.globalAlpha=a*.5;g.fillStyle='rgba(0,0,0,.6)';g.beginPath();g.ellipse(c.x,c.gy+2,3.4,1.3,0,0,7);g.fill();
      g.globalAlpha=a;g.fillStyle='#b07a1c';g.beginPath();g.ellipse(c.x,c.y,w+.7,4,0,0,7);g.fill();g.fillStyle='#ffd447';g.beginPath();g.ellipse(c.x,c.y,w,3.4,0,0,7);g.fill();
      if(w>2){g.fillStyle='#fff6cf';g.fillRect(c.x-w*.45,c.y-2,w*.5,1.2)}}g.restore()}
  const me=G.me,lp=(T-lvT)/1.4;
  if(me&&lp>=0&&lp<1&&!me.dead){const y=me.y-me.r*3.2-gEase(Math.min(1,lp*1.4))*26,s=lp<.12?.7+lp/.12*.45:lp<.22?1.15-(lp-.12)/.1*.15:1;
    g.save();g.globalAlpha=lp<.75?1:1-(lp-.75)/.25;g.font=`800 ${Math.round(20*s)}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
    if(gHi()){g.globalCompositeOperation='lighter';gGlow(g,me.x,y,46*s,'#ffcf5a',.45);g.globalCompositeOperation='source-over'}
    g.strokeStyle='rgba(30,16,4,.9)';g.lineWidth=4;g.strokeText('Level up',me.x,y);g.fillStyle='#ffe27a';g.fillText('Level up',me.x,y);g.restore()}
  g.globalAlpha=1});

// ---------- weather and light (High only) ----------
const AMB={theme:null,p:[],lx:null,ly:null,shaft:null};
function shaftSpr(){if(AMB.shaft)return AMB.shaft;const s=document.createElement('canvas');s.width=64;s.height=256;const g=s.getContext('2d'),gr=g.createLinearGradient(0,0,64,0);
  gr.addColorStop(0,'rgba(255,236,190,0)');gr.addColorStop(.5,'rgba(255,236,190,1)');gr.addColorStop(1,'rgba(255,236,190,0)');g.fillStyle=gr;g.fillRect(0,0,64,256);
  g.globalCompositeOperation='destination-in';const v=g.createLinearGradient(0,0,0,256);v.addColorStop(0,'rgba(0,0,0,1)');v.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=v;g.fillRect(0,0,64,256);return AMB.shaft=s}
const LEAF=['#7fa84a','#a8c25a','#c9762e','#d9a441'];
function seed(vw,vh){const snow=ENV.theme==='snow',P=[];
  if(snow)for(let i=0;i<70;i++)P.push({k:'snow',x:Math.random()*vw,y:Math.random()*vh,z:.6+Math.random()*.8,ph:Math.random()*6.3});
  else{for(let i=0;i<18;i++)P.push({k:'pollen',x:Math.random()*vw,y:Math.random()*vh,z:.7+Math.random()*.6,ph:Math.random()*6.3});
    for(let i=0;i<7;i++)P.push({k:'leaf',x:Math.random()*vw,y:Math.random()*vh,z:.8+Math.random()*.5,ph:Math.random()*6.3,c:LEAF[i%4],rot:Math.random()*6});
    for(let i=0;i<16;i++)P.push({k:'fly',x:Math.random()*vw,y:Math.random()*vh,z:.8+Math.random()*.4,ph:Math.random()*6.3})}
  AMB.theme=ENV.theme;AMB.p=P}
HOOK.post.push((vw,vh)=>{const g=cx;if(!G.me||!gFull()||reduce()){AMB.lx=null;return}
  if(AMB.theme!==ENV.theme||!AMB.p.length)seed(vw,vh);
  const sc=G.sc||1,dt=GFX.dt,T=G.T,night=G.night||0,dx=AMB.lx==null?0:(G.camX-AMB.lx)*sc,dy=AMB.ly==null?0:(G.camY-AMB.ly)*sc;AMB.lx=G.camX;AMB.ly=G.camY;
  const big=Math.abs(dx)>vw*.5||Math.abs(dy)>vh*.5,wrap=p=>{if(p.x<-20)p.x+=vw+40;else if(p.x>vw+20)p.x-=vw+40;if(p.y<-20)p.y+=vh+40;else if(p.y>vh+20)p.y-=vh+40};
  g.save();
  // sun shafts by day
  if(ENV.theme!=='snow'&&night<.6){const s=shaftSpr(),k=(1-night/.6)*.07;g.globalCompositeOperation='lighter';
    for(let i=0;i<3;i++){const x=((i*.37+T*.004)%1)*(vw+400)-200-(G.camX*sc*.15)%(vw+400);g.globalAlpha=k*(.6+.4*Math.sin(T*.4+i*2));g.save();g.translate(x,-20);g.rotate(-.45);g.drawImage(s,0,0,90+i*30,vh*1.6);g.restore()}
    g.globalCompositeOperation='source-over'}
  for(const p of AMB.p){if(!big){p.x-=dx*p.z;p.y-=dy*p.z}
    if(p.k==='snow'){p.y+=(22+30*p.z)*sc*dt;p.x+=Math.sin(T*.8+p.ph)*10*sc*dt;wrap(p);const s=(.8+1.4*p.z)*sc*.8;g.globalAlpha=.35+.35*p.z;g.fillStyle='#ffffff';g.fillRect(p.x-s/2,p.y-s/2,s,s)}
    else if(p.k==='pollen'){if(night>.5)continue;p.x+=(6+4*Math.sin(T*.5+p.ph))*sc*dt;p.y+=(-4+3*Math.cos(T*.7+p.ph))*sc*dt;wrap(p);g.globalAlpha=(.18+.16*Math.sin(T*2+p.ph))*(1-night);g.fillStyle='#fff6d8';g.beginPath();g.arc(p.x,p.y,1.3*sc*p.z,0,7);g.fill()}
    else if(p.k==='leaf'){if(night>.6)continue;p.x+=(14+8*Math.sin(T*.6+p.ph))*sc*dt;p.y+=(16+6*Math.sin(T*1.3+p.ph))*sc*dt;p.rot+=dt*(1.5+p.z);wrap(p);
      g.globalAlpha=.55*(1-night);g.fillStyle=p.c;g.save();g.translate(p.x,p.y);g.rotate(p.rot);g.scale(Math.max(.2,Math.abs(Math.cos(p.rot*1.7))),1);g.beginPath();g.ellipse(0,0,3.6*sc*p.z,1.7*sc*p.z,0,0,7);g.fill();g.restore()}
    else if(p.k==='fly'){if(night<.25)continue;p.x+=Math.cos(T*.6+p.ph)*12*sc*dt;p.y+=Math.sin(T*.9+p.ph*1.3)*9*sc*dt;wrap(p);const b=Math.max(0,Math.sin(T*1.6+p.ph*3));if(b<.05)continue;
      const k=b*Math.min(1,(night-.25)/.35);g.globalCompositeOperation='lighter';gGlow(g,p.x,p.y,9*sc*p.z,'#d8ff7a',.55*k);g.globalAlpha=.9*k;g.fillStyle='#f4ffc8';g.fillRect(p.x-1,p.y-1,2,2);g.globalCompositeOperation='source-over'}}
  // an enemy hero you took down: the screen edges flash gold
  const kp=(T-killT)/.5;if(kp>=0&&kp<1){const gr=g.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.3,vw/2,vh/2,Math.max(vw,vh)*.72);gr.addColorStop(0,'rgba(255,200,80,0)');gr.addColorStop(1,`rgba(255,200,80,${.32*(1-kp)})`);
    g.globalCompositeOperation='lighter';g.globalAlpha=1;g.fillStyle=gr;g.fillRect(0,0,vw,vh)}
  g.restore();g.globalAlpha=1});
// the gold edge flash also shows on Medium and Low, where the weather hook above returns early
HOOK.post.push((vw,vh)=>{if(gFull()&&!reduce())return;const kp=(G.T-killT)/.5;if(kp<0||kp>=1)return;const g=cx,gr=g.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.3,vw/2,vh/2,Math.max(vw,vh)*.72);
  gr.addColorStop(0,'rgba(255,200,80,0)');gr.addColorStop(1,`rgba(255,200,80,${.28*(1-kp)})`);g.save();g.fillStyle=gr;g.fillRect(0,0,vw,vh);g.restore()});
})();
