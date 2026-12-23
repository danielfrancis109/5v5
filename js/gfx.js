// ===== Ascent Arena — graphics and animation layer =====
// Loaded last. It only draws: it reads unit state and keeps its own visual state in fields that start with "_",
// so gameplay, balance and the AI are untouched.
// It replaces the drawing pieces that engine.js exposes (drawHeroSprite, drawMinion, drawMonster, drawTower,
// drawProj, drawParts, drawFx, heroBar, bar, shakeOff) and adds ground decals, afterimages, lighting and screen effects.
// Turning off "High-quality effects" in Settings skips glows, lights, cloud shadows and long trails.

const GFX={parts:[],decals:[],after:[],dt:1/60,last:0,hurtT:-9,hurtA:0,seen:new WeakMap(),hook0:HOOK.update.length};   // hook0: update hooks from here on only animate
const gHi=()=>SET.fx!=='low';
const gFull=()=>SET.fx!=='low'&&SET.fx!=='med';   // High: everything. Medium leaves out weather, footstep dust and the rim light
const gClamp=v=>v<0?0:v>1?1:v,gLerp=(a,b,t)=>a+(b-a)*t,gEase=t=>1-(1-t)*(1-t)*(1-t);
// any CSS colour to #rrggbb (cached)
const _hexC={},_hexG=document.createElement('canvas').getContext('2d');
function gHex(c){if(typeof c!=='string')return'#ffffff';if(c.length===7&&c[0]==='#')return c;if(_hexC[c])return _hexC[c];
  if(c.length===9&&c[0]==='#')return _hexC[c]=c.slice(0,7);_hexG.fillStyle='#000';_hexG.fillStyle=c;let v=_hexG.fillStyle;
  if(v[0]!=='#'){const m=v.match(/[\d.]+/g)||[255,255,255];v='#'+[0,1,2].map(i=>(+m[i]|0).toString(16).padStart(2,'0')).join('')}return _hexC[c]=v}
const gRgba=(c,a)=>{const n=parseInt(gHex(c).slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${a})`};
// cached soft sprites: drawing an image is far cheaper than shadowBlur
const _glow={};
function glowSpr(c){c=gHex(c);let s=_glow[c];if(s)return s;s=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,gRgba(c,1));gr.addColorStop(.22,gRgba(c,.6));gr.addColorStop(.55,gRgba(c,.18));gr.addColorStop(1,gRgba(c,0));g.fillStyle=gr;g.fillRect(0,0,64,64);return _glow[c]=s}
function gGlow(g,x,y,r,c,a){if(a<=.003||r<=0)return;const o=g.globalAlpha;g.globalAlpha=Math.min(1,a);g.drawImage(glowSpr(c),x-r,y-r,r*2,r*2);g.globalAlpha=o}
const shadowSpr=(()=>{const s=document.createElement('canvas');s.width=s.height=64;const g=s.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'rgba(0,0,0,.62)');gr.addColorStop(.6,'rgba(0,0,0,.35)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return s})();
function gShadow(g,x,y,rx,ry,a){const o=g.globalAlpha;g.globalAlpha=o*(a==null?1:a);g.drawImage(shadowSpr,x-rx,y-ry,rx*2,ry*2);g.globalAlpha=o}
// A painted sprite's outline and sunlit rim, made once per image on small canvases (no pixel reads, so it also works on
// canvases the browser will not read back). o: dark ink outline drawn under the sprite. rl/rr: a rim of light along the
// top-left edge, for the sprite facing right (rl) or mirrored (rr). Drawn at the sprite's size plus p pixels of padding.
const _edge=new WeakMap();
function spriteEdge(img){if(!img)return null;let e=_edge.get(img);if(e!==undefined)return e;e=null;
  try{const N=160,p=6,Z=N+p*2,mk=()=>{const c=document.createElement('canvas');c.width=c.height=Z;return c};
    const sil=mk(),sg=sil.getContext('2d');sg.drawImage(img,p,p,N,N);sg.globalCompositeOperation='source-in';sg.fillStyle='#fff';sg.fillRect(0,0,Z,Z);
    const o=mk(),og=o.getContext('2d');for(let i=0;i<8;i++){const an=i*Math.PI/4;og.drawImage(sil,Math.round(Math.cos(an)*2.5),Math.round(Math.sin(an)*2.5))}
    og.globalCompositeOperation='source-in';og.fillStyle='#0c0806';og.fillRect(0,0,Z,Z);
    const rim=dx=>{const c=mk(),cg=c.getContext('2d');cg.drawImage(sil,0,0);cg.globalCompositeOperation='destination-out';cg.drawImage(sil,dx,3);cg.globalCompositeOperation='source-in';cg.fillStyle='#fff3da';cg.fillRect(0,0,Z,Z);return c};
    e={o,rl:rim(3),rr:rim(-3),N,p}}catch(x){e=null}
  _edge.set(img,e);return e}
const onCam=(x,y,m)=>{m=m||120;const ww=innerWidth/(G.sc||1),wh=innerHeight/(G.sc||1);return x>G.camX-m&&x<G.camX+ww+m&&y>G.camY-m&&y<G.camY+wh+m};
const gLift=u=>typeof lift==='function'?lift(u):0;
const hitE=(u,d)=>Math.max(0,1-(G.T-(u.hitT??-9))/(d||.14));

// ---------- visual particles (separate from G.parts so the engine's particle cap is unchanged) ----------
// k: spark (streak), ember (rises), smoke (dark puff), mote (glowing dot drifting up), ring (shockwave), flash, beam (light pillar), debris
function gPart(o){const cap=gHi()?520:140;if(GFX.parts.length>=cap)return;o.t=o.T=o.T||.5;GFX.parts.push(o)}
const FX={
  sparks(x,y,c,n,sp,dir){n=gHi()?n:Math.ceil(n/3);for(let i=0;i<n;i++){const a=dir!=null?dir+(Math.random()-.5)*1.6:Math.random()*6.283,v=sp*(.35+Math.random()*.65);gPart({k:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,c,w:1.2+Math.random()*1.6,T:.18+Math.random()*.25})}},
  embers(x,y,c,n,spread){for(let i=0;i<n;i++)gPart({k:'ember',x:x+(Math.random()-.5)*(spread||20),y:y+(Math.random()-.5)*(spread||20)*.5,vx:(Math.random()-.5)*20,vy:-25-Math.random()*45,c,s:1+Math.random()*1.8,ph:Math.random()*6,T:.8+Math.random()*.9})},
  smoke(x,y,n,c,s){if(!gHi())n=Math.ceil(n/2);for(let i=0;i<n;i++)gPart({k:'smoke',x:x+(Math.random()-.5)*16,y:y+(Math.random()-.5)*10,vx:(Math.random()-.5)*24,vy:-12-Math.random()*24,c:c||'#2a2420',s:(s||10)*(.7+Math.random()*.6),T:.9+Math.random()*.9})},
  motes(x,y,c,n,spread,up){for(let i=0;i<n;i++)gPart({k:'mote',x:x+(Math.random()-.5)*(spread||30),y:y+(Math.random()-.5)*(spread||30)*.5,vx:(Math.random()-.5)*14,vy:-(up||40)*(.5+Math.random()),c,s:1.2+Math.random()*2,T:.7+Math.random()*.8})},
  dust(x,y,c,n){for(let i=0;i<n;i++)gPart({k:'dust',x:x+(Math.random()-.5)*8,y:y+(Math.random()-.5)*3,vx:(Math.random()-.5)*18,vy:-6-Math.random()*8,c:c||'#b8a283',s:3+Math.random()*2.5,T:.45+Math.random()*.25})},
  ring(x,y,c,r,w,T){gPart({k:'ring',x,y,c,r,w:w||6,T:T||.4})},
  flash(x,y,c,r,T){gPart({k:'flash',x,y,c,r,T:T||.18})},
  beam(x,y,c,w,T){gPart({k:'beam',x,y,c,w:w||26,T:T||1})},
  debris(x,y,n,c){for(let i=0;i<n;i++){const a=Math.random()*6.283,v=80+Math.random()*180;gPart({k:'debris',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6-120,z:0,c:c||'#6d6252',s:2+Math.random()*4,rot:Math.random()*6,T:.7+Math.random()*.5})}},
  decal(x,y,r,k,T){GFX.decals.push({x,y,r,k,t:T||10,T:T||10});if(GFX.decals.length>40)GFX.decals.shift()}};
HOOK.update.push(dt=>{for(const p of GFX.parts){p.t-=dt;if(p.vx!=null){p.x+=p.vx*dt;p.y+=p.vy*dt}
    if(p.k==='spark'){p.vx*=.86;p.vy*=.86}else if(p.k==='ember'){p.x+=Math.sin(G.T*5+p.ph)*.4;p.vy*=.985}else if(p.k==='smoke'){p.vx*=.95;p.vy*=.96;p.s+=dt*14}else if(p.k==='dust'){p.vx*=.9;p.vy*=.9;p.s+=dt*16}
    else if(p.k==='mote'){p.vx*=.97}else if(p.k==='debris'){p.vy+=420*dt;p.rot+=dt*8;if(p.t<p.T*.35){p.vx*=.8;p.vy*=.5}}}
  GFX.parts=GFX.parts.filter(p=>p.t>0);for(const d of GFX.decals)d.t-=dt;GFX.decals=GFX.decals.filter(d=>d.t>0);
  for(const a of GFX.after)a.t-=dt;GFX.after=GFX.after.filter(a=>a.t>0)});
function drawGfxParts(L,R,Tp,B,glowing){const g=cx,H=gHi();
  for(const p of GFX.parts){if(p.x<L||p.x>R||p.y<Tp||p.y>B)continue;const a=gClamp(p.t/p.T),add=p.k!=='smoke'&&p.k!=='debris'&&p.k!=='dust';if(add!==glowing)continue;
    if(p.k==='spark'){const sp=Math.hypot(p.vx,p.vy),l=Math.min(26,sp*.045+2);g.globalAlpha=a;g.strokeStyle=p.c;g.lineWidth=p.w;g.lineCap='round';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx/(sp||1)*l,p.y-p.vy/(sp||1)*l);g.stroke();
      if(H){g.strokeStyle='#fff';g.lineWidth=p.w*.45;g.stroke()}}
    else if(p.k==='ember'||p.k==='mote'){const s=p.s*(p.k==='mote'?.6+a*.6:1);if(H)gGlow(g,p.x,p.y,s*5,p.c,a*.7);g.globalAlpha=a;g.fillStyle=p.k==='ember'?'#fff2c0':'#fff';g.beginPath();g.arc(p.x,p.y,s*.7,0,7);g.fill()}
    else if(p.k==='ring'){const e=gEase(1-a);g.globalAlpha=a*.9;g.strokeStyle=p.c;g.lineWidth=p.w*a+1;g.beginPath();g.ellipse(p.x,p.y,p.r*e,p.r*e*.62,0,0,7);g.stroke();if(H){g.globalAlpha=a*.5;g.strokeStyle='#fff';g.lineWidth=(p.w*a+1)*.35;g.stroke()}}
    else if(p.k==='flash'){gGlow(g,p.x,p.y,p.r*(1.2-a*.4),p.c,a);gGlow(g,p.x,p.y,p.r*.4,'#ffffff',a)}
    else if(p.k==='beam'){const h=260,w=p.w*(.4+.6*Math.sin(Math.min(1,(1-a)*3)*Math.PI/2)),gr=g.createLinearGradient(0,p.y-h,0,p.y);gr.addColorStop(0,gRgba(p.c,0));gr.addColorStop(.7,gRgba(p.c,.55*a));gr.addColorStop(1,gRgba(p.c,.9*a));
      g.globalAlpha=1;g.fillStyle=gr;g.fillRect(p.x-w/2,p.y-h,w,h);g.fillStyle=`rgba(255,255,255,${.6*a})`;g.fillRect(p.x-w*.12,p.y-h*.8,w*.24,h*.8);gGlow(g,p.x,p.y,w*2.2,p.c,a*.8)}
    else if(p.k==='smoke'){g.globalAlpha=a*.42;g.fillStyle=p.c;g.beginPath();g.arc(p.x,p.y,p.s,0,7);g.fill();g.globalAlpha=a*.18;g.fillStyle='#8a7e70';g.beginPath();g.arc(p.x-p.s*.25,p.y-p.s*.3,p.s*.55,0,7);g.fill()}
    else if(p.k==='dust'){g.globalAlpha=a*.38;g.fillStyle=p.c;g.beginPath();g.ellipse(p.x,p.y,p.s,p.s*.62,0,0,7);g.fill()}
    else if(p.k==='debris'){g.globalAlpha=Math.min(1,a*2);g.save();g.translate(p.x,p.y);g.rotate(p.rot);g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s/2,p.s,p.s*.7);g.fillStyle='rgba(255,255,255,.2)';g.fillRect(-p.s/2,-p.s/2,p.s,p.s*.2);g.restore()}}
  g.globalAlpha=1}

// ---------- engine particles: glowing dots and velocity streaks ----------
drawParts=function(L,R,Tp,B){const g=cx,H=gHi();drawGfxParts(L,R,Tp,B,false);g.globalCompositeOperation='lighter';
  for(const q of G.parts){if(q.x<L||q.x>R||q.y<Tp||q.y>B)continue;const a=Math.min(1,q.t/q.T*2),sp=Math.hypot(q.vx,q.vy);
    if(H)gGlow(g,q.x,q.y,q.s*3.4,q.col,a*.5);g.globalAlpha=a;
    if(sp>45){const l=Math.min(18,sp*.04);g.strokeStyle=q.col;g.lineWidth=q.s*.9;g.lineCap='round';g.beginPath();g.moveTo(q.x,q.y);g.lineTo(q.x-q.vx/sp*l,q.y-q.vy/sp*l);g.stroke();if(H){g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=q.s*.35;g.stroke()}}
    else{g.fillStyle=q.col;g.beginPath();g.arc(q.x,q.y,q.s*.8,0,7);g.fill()}}
  drawGfxParts(L,R,Tp,B,true);g.globalAlpha=1;g.globalCompositeOperation='source-over'};

// ---------- projectiles: tapered glowing trails, arrows, bullets and charged tower bolts ----------
HOOK.update.push(()=>{const n=gHi()?9:4;for(const p of G.projs){const t=p._tr||(p._tr=[]);t.push(p.x,p.y);if(t.length>n*2)t.splice(0,2)}});
const ARROW=new Set(['bow','crossbow']);
drawProj=function(p){const g=cx,H=gHi(),c=gHex(p.col),t=p._tr||[],src=p.src,wp=src&&src.H&&src.H.look.wpn,tower=src&&src.kind==='tower';
  let dx=p.vx,dy=p.vy;if(dx==null||(!dx&&!dy)){dx=t.length>=4?p.x-t[t.length-4]:1;dy=t.length>=4?p.y-t[t.length-3]:0}const m=Math.hypot(dx,dy)||1;dx/=m;dy/=m;
  const r=p.r*(p.fin?1.25:1);g.globalCompositeOperation='lighter';
  // trail ribbon
  if(t.length>=4){g.lineCap='round';for(let i=2;i<t.length;i+=2){const k=i/t.length;g.globalAlpha=k*(H?.55:.4);g.strokeStyle=c;g.lineWidth=r*1.7*k;g.beginPath();g.moveTo(t[i-2],t[i-1]);g.lineTo(t[i],t[i+1]);g.stroke()}
    g.beginPath();g.moveTo(t[t.length-2],t[t.length-1]);g.lineTo(p.x,p.y);g.stroke();
    if(H){g.strokeStyle='#fff';g.globalAlpha=.5;g.lineWidth=r*.5;g.beginPath();g.moveTo(t[Math.max(0,t.length-6)],t[Math.max(1,t.length-5)]);g.lineTo(p.x,p.y);g.stroke()}}
  g.globalAlpha=1;
  if(H)gGlow(g,p.x,p.y,r*(tower?7:p.fin?6:4.5),c,tower?.9:.75);
  g.globalCompositeOperation='source-over';
  if(ARROW.has(wp)&&!p.fin&&p.atk){g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(dy,dx));g.strokeStyle='#e8dcc0';g.lineWidth=2;g.beginPath();g.moveTo(-14,0);g.lineTo(6,0);g.stroke();
    g.fillStyle='#dfe4ec';g.beginPath();g.moveTo(10,0);g.lineTo(4,-3.5);g.lineTo(4,3.5);g.fill();g.fillStyle=c;g.beginPath();g.moveTo(-14,0);g.lineTo(-18,-4);g.lineTo(-10,0);g.lineTo(-18,4);g.fill();g.restore();return}
  if(wp==='gun'&&!p.fin&&p.atk){g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(dy,dx));g.fillStyle='#fff2c0';g.beginPath();g.ellipse(0,0,7,2.2,0,0,7);g.fill();g.restore();return}
  if(p.hook){g.save();g.translate(p.x,p.y);g.rotate(Math.atan2(dy,dx));g.strokeStyle='#dfe4ec';g.lineWidth=3;g.lineCap='round';g.beginPath();g.arc(0,0,7,-1.9,1.9);g.stroke();g.beginPath();g.moveTo(-6,0);g.lineTo(6,0);g.stroke();g.restore();return}
  const pulse=1+Math.sin(G.T*30+p.x*.1)*.12;
  g.fillStyle=shade(c,-.15);g.beginPath();g.arc(p.x,p.y,r*1.05*pulse,0,7);g.fill();g.fillStyle=shade(c,.55);g.beginPath();g.arc(p.x,p.y,r*.72,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(p.x-dx*r*.15,p.y-dy*r*.15,r*.38,0,7);g.fill();
  if(tower&&H){g.strokeStyle=shade(c,.6);g.lineWidth=1.5;g.globalAlpha=.8;for(let i=0;i<3;i++){const a0=Math.random()*6.283;g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x+Math.cos(a0)*r*1.8,p.y+Math.sin(a0)*r*1.8);g.lineTo(p.x+Math.cos(a0+.4)*r*2.6,p.y+Math.sin(a0+.4)*r*2.6);g.stroke()}g.globalAlpha=1}
  if(p.fin&&H){g.save();g.translate(p.x,p.y);g.rotate(G.T*12);g.globalCompositeOperation='lighter';g.fillStyle=gRgba(c,.8);for(let i=0;i<4;i++){g.rotate(Math.PI/2);g.beginPath();g.moveTo(0,-r*2.4);g.lineTo(r*.35,0);g.lineTo(-r*.35,0);g.fill()}g.restore()}};

// ---------- heroes: painted sprite when assets/heroes/sprites/<key>.webp has loaded, else the rig ----------
// Walk cycle with swinging arms and legs, smooth turning, lean, idle breathing, attack wind-up and lunge with a weapon trail,
// casting pose with a rune circle, hit recoil with a white flash, blinking eyes, flowing cape and a respawn fade-in.
const _heroSheet=drawHeroSprite;   // keeps sprite-sheet support (HEROES[key].sprite)
const MELEE=new Set(['sword','katana','axe','hammer','spear','trident','scythe','daggers','claw','fists','shield']);
const LONG=new Set(['spear','trident','scythe']);
let _reduceMotion=null;
function motionReduce(){if(_reduceMotion==null){try{_reduceMotion=!!matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){_reduceMotion=false}}return _reduceMotion}
// Square painted sprite, feet near the bottom, facing screen-right. Motion is transforms only (no per-frame redraw):
// a stepping walk (squash on each footfall, a side-to-side sway, dust puffs on High), a snap-forward strike for melee and a
// kick-back for ranged shots, a crouch-and-rise when casting, and a knock-back away from whoever hit them.
// A dark ink outline and a sunlit rim (spriteEdge) keep the painting readable on any ground.
function drawPaintedHero(g,h,T){
  if(typeof HERO_ART==='undefined'||typeof heroArtReady!=='function')return false;
  const H=h.H;if(!H)return false;
  const img=heroArtReady('sprites',h.key||H.key);if(!img)return false;
  const r=h.r||17,live=!!h.kind&&!h._snap,dt=GFX.dt,hiq=gHi(),full=gFull(),reduce=motionReduce();
  const want=(h.fx||0)<-.05?-1:(h.fx||0)>.05?1:(h._face<0?-1:1);
  let f=want;
  if(live){h._face=h._face==null?want:h._face+(want-h._face)*Math.min(1,dt*13);f=h._face}
  const face=f<0?-1:1,dir=face;
  const mvA=live?(h._mv=(h._mv||0)+((h.mv?1:0)-(h._mv||0))*Math.min(1,dt*9)):(h.mv?1:0);
  if(live&&h.mv)h._ph=(h._ph||0)+dt*11;const ph=live?(h._ph||0):T*11;
  const bob=reduce?0:Math.abs(Math.cos(ph))*2.4*mvA;
  const plant=reduce?0:(1-Math.abs(Math.cos(ph)))*mvA;   // 1 the moment a foot lands
  const breathe=reduce?0:Math.sin(T*2.3+(h.off||0)*.1)*(1-mvA);
  const sway=reduce?0:Math.sin(ph)*.05*mvA+Math.sin(T*1.1+(h.off||0)*.07)*.012*(1-mvA);
  const at=h.atkA||0,ap=1-at,ca=h.castA||0,fin=h.finA||0;
  const wpn=H.look&&H.look.wpn,isMelee=MELEE.has(wpn);
  const fl=h._snap?0:hitE(h,.14);
  const spawn=live?(h._spawn||0):0,airL=live?gLift(h):0;
  // attack: melee snaps forward in a few frames and settles; ranged kicks back on release
  let lunge=0,ax=1,ay=1,atkLean=0;
  if(at>0){if(reduce)lunge=Math.sin(ap*Math.PI)*(isMelee?r*.3:-r*.12);
    else if(isMelee){const k=ap<.2?gEase(ap/.2):1-gEase((ap-.2)/.8);lunge=k*r*.55;ax=1+.08*k;ay=1-.06*k;atkLean=.15*k}
    else{const k=ap<.15?ap/.15:1-gEase((ap-.15)/.85);lunge=-k*r*.26;ax=1-.04*k;ay=1+.035*k;atkLean=-.08*k}}
  // casting: a short crouch, then a rise onto the toes
  let cast=0;if(ca>0&&!reduce){const cp=1-ca;cast=cp<.2?-cp/.2:cp<.5?-1+(cp-.2)/.3*2:1-(cp-.5)/.5}
  // footfalls: a puff of dust behind the trailing foot
  if(live&&full&&!reduce&&mvA>.6&&!(h.dashT>0)&&airL<3){const st=Math.floor((ph-Math.PI/2)/Math.PI);if(h._st!==st){h._st=st;if(onCam(h.x,h.y))FX.dust(h.x-face*r*.45,h.y+r*.62,ENV.theme==='snow'?'#eef3fa':'#b8a283',1)}}
  const kx=fl*r*.32*(h._hdx!=null?h._hdx:-face),ky=fl*r*.12*(h._hdy||0);
  const lean=reduce?0:mvA*.07-fl*.1+atkLean+sway;
  const sx=ax*(1+.03*plant+fl*.06-.035*cast)*(1+breathe*.02),sy=ay*(1-.05*plant-fl*.07+.07*cast)*(1+breathe*.045);
  const S=(HERO_ART.size||60)*(1-spawn*.22),foot=HERO_ART.foot||0.88;
  const team=TC[h.team]||'#3d8bff';
  const ga=g.globalAlpha;
  let a=ga;
  if(h.stealthT>0)a*=0.62+0.1*Math.sin(T*3.2);
  if(spawn>0)a*=1-spawn*.85;
  g.save();g.translate(h.x,h.y);
  const footY=r*.62+airL,shS=1-Math.min(.5,airL/70);
  if(!h._corpse){
  gShadow(g,0,footY,r*1.55*shS*(1+.06*plant),r*.52*shS,a);
  g.save();g.translate(0,footY);
  if(hiq){g.save();g.scale(1,.38);gGlow(g,0,0,r*3.2,team,.7*a);g.restore()}
  const pulse=1+(ca>0?Math.sin(T*8)*.07*ca:0);
  g.beginPath();g.ellipse(0,0,r*1.5*pulse,r*.52*pulse,0,0,7);
  g.globalAlpha=a*.3;g.fillStyle=team;g.fill();
  g.globalAlpha=a*.95;g.strokeStyle=team;g.lineWidth=2.6;g.stroke();
  if(hiq){g.globalAlpha=a*.4;g.strokeStyle='#fff';g.lineWidth=1.1;g.stroke()}
  if(ca>0){g.save();g.scale(1,.42);g.rotate(T*2.2);g.globalAlpha=a*ca;g.strokeStyle=H.c1;g.lineWidth=2.2;
    const R=r*(1.75+(1-ca)*.45);g.beginPath();g.arc(0,0,R,0,7);g.stroke();g.beginPath();g.arc(0,0,R*.66,0,7);g.stroke();g.restore();
    if(hiq){g.save();g.scale(1,.42);gGlow(g,0,0,r*2.4,H.c1,ca*.6*a);g.restore()}}
  g.restore()}
  g.globalAlpha=a;
  const base=r*.62;g.translate(dir*lunge+kx,base-airL+ky-bob-Math.max(0,cast)*3);
  g.scale(face,1);g.rotate(lean);g.scale(sx,sy);
  const yTop=-S*foot+r*.12-base,E=hiq?spriteEdge(img):null;
  if(E){const k=S/E.N,o=E.p*k,Z=S+o*2;g.globalAlpha=a*.6;g.drawImage(E.o,-S/2-o,yTop-o,Z,Z);g.globalAlpha=a}
  g.drawImage(img,-S/2,yTop,S,S);
  if(fl>0){g.globalCompositeOperation='lighter';g.globalAlpha=a*Math.min(1,fl*.9);g.drawImage(img,-S/2,yTop,S,S)}
  if(E&&full){const k=S/E.N,o=E.p*k,Z=S+o*2;g.globalCompositeOperation='lighter';g.globalAlpha=a*(.34-.22*(G.night||0));g.drawImage(face>0?E.rl:E.rr,-S/2-o,yTop-o,Z,Z)}
  g.restore();g.globalAlpha=ga;
  if(!isMelee&&at>.72&&hiq&&!h._corpse){const k=(at-.72)/.28;g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x+face*S*.34,h.y+footY-airL-S*.5,r*(.8+1.4*k),H.c1,.85*k*ga);g.restore();g.globalAlpha=ga}
  if(fin>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r*.15-airL,r*(2.2+fin),'#fff2c0',fin*.5*ga);g.restore();g.globalAlpha=ga}
  if(ca>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r*.45-airL,r*2.3,H.c1,ca*.42*ga);g.restore();g.globalAlpha=ga}
  if(spawn>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r,r*3,team,spawn*.75*ga);g.restore();g.globalAlpha=ga}
  if(live&&h.stunT>0){g.save();g.globalAlpha=ga;g.fillStyle='#ffe27a';for(let i=0;i<3;i++){const an=T*5+i*2.09,x=h.x+Math.cos(an)*r*.8,y=h.y-r*3.4-airL+Math.sin(an)*r*.22;g.beginPath();for(let k=0;k<10;k++){const rr=k%2?2:5,aa=k*Math.PI/5;g.lineTo(x+Math.cos(aa)*rr,y+Math.sin(aa)*rr)}g.fill()}g.restore();g.globalAlpha=ga}
  return true}
drawHeroSprite=function(g,h,T){const H=h.H;if(H.sprite&&H.sprite.img&&H.sprite.frames)return _heroSheet(g,h,T);
  if(drawPaintedHero(g,h,T))return;
  const L=LOOKX[h.key]||{},r=h.r||17,live=!!h.kind&&!h._snap,dt=GFX.dt,hiq=gHi(),wpn=H.look.wpn,hl=H.look.helm;
  // facing: ease between left and right so a turn reads as a turn
  const want=(h.fx||0)<-.05?-1:(h.fx||0)>.05?1:(h._face<0?-1:1);let f=want;
  if(live){h._face=h._face==null?want:h._face+(want-h._face)*Math.min(1,dt*13);f=h._face}
  const fs=(f<0?-1:1)*Math.max(.22,Math.abs(f)),dir=f<0?-1:1;
  const mvA=live?(h._mv=(h._mv||0)+((h.mv?1:0)-(h._mv||0))*Math.min(1,dt*9)):(h.mv?1:0);
  if(live&&h.mv)h._ph=(h._ph||0)+dt*13;const ph=live?(h._ph||0):T*13,st=Math.sin(ph)*mvA,bob=Math.abs(Math.cos(ph))*2.6*mvA;
  const breathe=Math.sin(T*2.4+(h.off||0)*.1)*(1-mvA);
  const at=h.atkA||0,ap=1-at,isMelee=MELEE.has(wpn),ca=h.castA||0,fin=h.finA||0;
  const fl=h._snap?0:hitE(h,.14),tint=fl>0?c=>shade(c,fl*.75):c=>c;
  const lunge=at>0?Math.sin(ap*Math.PI)*(isMelee?r*.34:-r*.16):0,recoil=fl*r*.18;
  const spawn=live?(h._spawn||0):0,airL=live?gLift(h):0;
  const ga=g.globalAlpha;g.save();g.translate(h.x,h.y);
  // ground: soft shadow, team ring, cast circle
  const shS=1-Math.min(.5,airL/60);gShadow(g,0,r*.78+airL,r*1.35*shS,r*.55*shS);
  g.strokeStyle=TC[h.team];g.globalAlpha=ga*.85;g.lineWidth=2.5;g.beginPath();g.ellipse(0,r*.78+airL,r*1.2,r*.48,0,0,7);g.stroke();
  if(hiq){g.globalAlpha=ga*.25;g.lineWidth=6;g.stroke()}g.globalAlpha=ga;
  if(ca>0){g.save();g.translate(0,r*.78);g.scale(1,.42);g.rotate(T*2.5);g.globalAlpha=ga*ca;g.strokeStyle=H.c1;g.lineWidth=2.4;const R=r*(1.5+(1-ca)*.5);
    g.beginPath();g.arc(0,0,R,0,7);g.stroke();g.beginPath();g.arc(0,0,R*.72,0,7);g.stroke();for(let i=0;i<6;i++){g.rotate(Math.PI/3);g.beginPath();g.moveTo(R*.72,0);g.lineTo(R,0);g.stroke();g.fillStyle=H.c1;g.fillRect(R*.82,-2,4,4)}
    if(hiq){g.globalCompositeOperation='lighter';gGlow(g,0,0,R*1.4,H.c1,ca*.5)}g.restore();g.globalAlpha=ga}
  if(spawn>0){g.globalAlpha=ga*(1-spawn*.85)}
  const sc=1.2*(1-spawn*.3),lean=mvA*.09*dir-fl*.12*dir+(at>0&&isMelee?Math.sin(ap*Math.PI)*.12*dir:0);
  g.translate(dir*(lunge-recoil),-bob-6-airL);g.rotate(lean);g.scale(fs*sc*(1+.12*fl-breathe*.012),sc*(1+breathe*.025+ca*.07-.09*fl));
  const OL='rgba(15,10,6,.8)',sk=tint(skinOf(H)),c1=tint(H.c1),c2=tint(H.c2);g.lineJoin='round';
  // back arm (swings against the front leg)
  const armSw=st*.65;g.save();g.translate(-r*.46,-r*.14);g.rotate(armSw-ca*1.9+(at>0?-.3*Math.sin(ap*Math.PI):0));g.fillStyle=tint(shade(H.c2,-.25));g.beginPath();g.roundRect(-r*.13,0,r*.26,r*.52,r*.12);g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();
  g.fillStyle=sk;g.beginPath();g.arc(0,r*.55,r*.13,0,7);g.fill();g.restore();
  // long hair / ponytail behind the head
  const cover=COVER.has(hl);if(L.hair&&!cover&&(L.hs==='long'||L.hs==='pony')){g.fillStyle=tint(L.hair);g.beginPath();
    if(L.hs==='long'){g.moveTo(-r*.5,-r*.95);g.quadraticCurveTo(-r*.75+st*r*.05,-r*.2,-r*.42,r*.05);g.lineTo(r*.1,-r*.4);g.closePath()}
    else{const sw=Math.sin(T*6+ph*.5)*r*.08*(.5+mvA);g.moveTo(-r*.35,-r*1.05);g.quadraticCurveTo(-r*.95,-r*.95+sw,-r*.8+sw,-r*.3);g.quadraticCurveTo(-r*.6,-r*.7,-r*.2,-r*.85);g.closePath()}g.fill()}
  // legs: alternating stride, boots
  for(const sd of[-1,1]){const lift=Math.max(0,st*sd)*r*.2,fx2=st*sd*r*.16;g.fillStyle=c2===H.c2?shade(H.c2,-.38):shade(c2,-.2);g.beginPath();g.roundRect(sd*r*.24-r*.12+fx2,r*.5-lift*.3,r*.24,r*.44-lift*.5,r*.08);g.fill();
    g.fillStyle=tint('#2a1d14');g.beginPath();g.roundRect(sd*r*.24-r*.13+fx2,r*.84-lift,r*.32,r*.15,r*.06);g.fill()}
  // cape, rippling with movement
  const wv=Math.sin(T*7+ph*.6)*r*.08*(.35+mvA),trail=mvA*r*.28;g.fillStyle=tint(shade(H.c2,-.08));g.beginPath();g.moveTo(-r*.62,-r*.3);
  g.quadraticCurveTo(-r*1.05-trail,r*.3+wv,-r*.7-trail*1.3,r*.94+wv*.5);g.quadraticCurveTo(-r*.2,r*.82-wv*.4,r*.35,r*.92);g.lineTo(r*.55,-r*.25);g.closePath();g.fill();
  g.strokeStyle=tint(shade(H.c2,-.45));g.lineWidth=1;g.beginPath();g.moveTo(-r*.45,-r*.05);g.quadraticCurveTo(-r*.7-trail,r*.45,-r*.55-trail,r*.88);g.stroke();
  // torso
  const robe=L.a==='robe';const tg=g.createLinearGradient(-r*.6,-r*.5,r*.6,r*.9);tg.addColorStop(0,shade(c1,.32));tg.addColorStop(.55,c1);tg.addColorStop(1,shade(c2,-.15));g.fillStyle=tg;
  g.beginPath();g.moveTo(-r*.66,-r*.28);g.quadraticCurveTo(0,-r*.56,r*.66,-r*.28);g.lineTo(r*(robe?.62:.52),r*(robe?.98:.62));g.quadraticCurveTo(0,r*(robe?1.06:.7),-r*(robe?.62:.52),r*(robe?.98:.62));g.closePath();g.fill();g.strokeStyle=OL;g.lineWidth=1.5;g.stroke();
  if(L.a==='plate'||L.a==='scale'||L.a==='fur'||!L.a){g.fillStyle=tint(shade(H.c1,.45));g.beginPath();g.moveTo(-r*.38,-r*.3);g.quadraticCurveTo(0,-r*.42,r*.38,-r*.3);g.lineTo(r*.3,r*.2);g.quadraticCurveTo(0,r*.3,-r*.3,r*.2);g.closePath();g.fill();
    g.strokeStyle='rgba(255,255,255,.45)';g.lineWidth=1.2;g.beginPath();g.moveTo(-r*.25,-r*.25);g.quadraticCurveTo(-r*.05,-r*.33,r*.12,-r*.3);g.stroke()}
  if(L.a==='scale'){g.fillStyle=tint(shade(H.c2,-.25));for(let y=-.18;y<.2;y+=.12)for(let x=-.24;x<.25;x+=.12){g.beginPath();g.arc(r*x,r*y,r*.045,0,Math.PI);g.fill()}}
  if(L.a==='leather'){g.strokeStyle=tint('#3a2614');g.lineWidth=r*.12;g.beginPath();g.moveTo(-r*.45,-r*.25);g.lineTo(r*.4,r*.45);g.stroke();g.fillStyle='#d8b45a';g.fillRect(-r*.06,r*.04,r*.14,r*.12)}
  if(robe){g.strokeStyle='#e8c870';g.lineWidth=1.6;g.beginPath();g.moveTo(-r*.6,r*.9);g.quadraticCurveTo(0,r*1,r*.6,r*.9);g.stroke();g.beginPath();g.moveTo(0,-r*.42);g.lineTo(0,r*.98);g.stroke()}
  if(L.a==='fur'){g.fillStyle=tint('#8a6a4a');for(let i=-3;i<=3;i++){g.beginPath();g.arc(i*r*.17,-r*.36,r*.13,0,7);g.fill()}}
  if(L.a==='cloth'){g.fillStyle=tint(shade(H.c1,-.25));g.beginPath();g.moveTo(-r*.5,r*.1);g.lineTo(r*.5,r*.02);g.lineTo(r*.5,r*.18);g.lineTo(-r*.5,r*.26);g.fill()}
  // belt and buckle
  g.fillStyle=robe?'#e8c870':tint(L.a==='leather'?'#3a2614':shade(H.c2,-.45));g.fillRect(-r*.54,r*.36,r*1.08,r*.13);g.fillStyle='#e8c870';g.beginPath();g.arc(0,r*.42,r*.1,0,7);g.fill();
  // pauldrons
  const pd=L.a==='plate'||L.a==='scale'||L.a==='fur'||!L.a;g.fillStyle=tint(shade(H.c1,pd?.5:.15));for(const sd of[-1,1]){g.beginPath();g.ellipse(sd*r*.56,-r*.24,r*(pd?.3:.22),r*(pd?.2:.15),sd*.2,0,7);g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke()}
  if(L.sp){g.fillStyle=tint('#e8e2d0');for(const sd of[-1,1]){g.beginPath();g.moveTo(sd*r*.46,-r*.36);g.lineTo(sd*r*.7,-r*.82);g.lineTo(sd*r*.74,-r*.32);g.fill()}}
  // head
  const hx=r*.04,hy=-r*.78+breathe*r*.01,hr=r*.48;if(L.ears&&!cover){g.fillStyle=sk;for(const sd of[-1,1]){g.beginPath();g.moveTo(hx+sd*r*.36,hy-r*.05);g.lineTo(hx+sd*r*.66,hy-r*.42);g.lineTo(hx+sd*r*.42,hy+r*.12);g.fill()}}
  const sg=g.createRadialGradient(hx+r*.12,hy-r*.15,1,hx,hy,hr);sg.addColorStop(0,shade(sk,.2));sg.addColorStop(.75,sk);sg.addColorStop(1,shade(sk,-.25));g.fillStyle=sg;g.beginPath();g.arc(hx,hy,hr,0,7);g.fill();g.strokeStyle=OL;g.lineWidth=1.4;g.stroke();
  if(L.hair&&!cover&&!['crown','band','topknot','mohawk','spiky','flame','cap','hat','halo','leaf','feather','mask'].includes(hl)||(!cover&&L.hair&&(hl==='crown'||hl==='halo'))){g.fillStyle=tint(L.hair);g.beginPath();g.arc(hx,hy-r*.08,hr*1.02,Math.PI*1.02,Math.PI*1.98);g.quadraticCurveTo(hx+r*.1,hy-r*.28,hx-r*.42,hy-r*.05);g.fill()}
  // face: eyes look forward and blink
  const blink=((T+(h.off||0)*.03+hashK(h.key)%7)%3.8)<.11;g.fillStyle=L.glow?tint(shade(H.c1,.75)):'#1b120c';
  for(const ex of[r*.17,r*.38])if(blink){g.fillRect(hx+ex-r*.07,hy-r*.04,r*.14,r*.03)}else{g.beginPath();g.ellipse(hx+ex,hy-r*.04,r*.055,r*.075,0,0,7);g.fill()}
  if(L.glow&&hiq&&!blink){g.globalCompositeOperation='lighter';gGlow(g,hx+r*.28,hy-r*.04,r*.35,H.c1,.6);g.globalCompositeOperation='source-over'}
  if(L.paint){g.strokeStyle=L.paint;g.lineWidth=1.5;g.beginPath();g.moveTo(hx+r*.1,hy+r*.08);g.lineTo(hx+r*.42,hy+r*.12);g.stroke()}
  if(L.beard){g.fillStyle=tint(L.beard);g.beginPath();g.arc(hx+r*.05,hy+r*.12,r*.34,.15,Math.PI-.15);g.quadraticCurveTo(hx,hy+r*.35,hx+r*.38,hy+r*.18);g.fill()}
  if(L.tusks){g.fillStyle='#f4ecd8';g.fillRect(hx+r*.14,hy+r*.12,r*.07,r*.16);g.fillRect(hx+r*.34,hy+r*.12,r*.07,r*.16)}
  if(L.mask){g.fillStyle=tint(shade(H.c2,-.2));g.beginPath();g.moveTo(hx-r*.2,hy+r*.04);g.lineTo(hx+r*.5,hy+r*.02);g.lineTo(hx+r*.42,hy+r*.3);g.lineTo(hx-r*.1,hy+r*.3);g.fill()}
  if(L.goggles){g.fillStyle='#4a3a20';g.fillRect(hx-r*.42,hy-r*.26,r*.88,r*.1);g.fillStyle='#bfe8ff';g.beginPath();g.arc(hx+r*.18,hy-r*.21,r*.1,0,7);g.arc(hx+r*.38,hy-r*.21,r*.1,0,7);g.fill()}
  if(L.patch){g.fillStyle='#1b140c';g.beginPath();g.arc(hx+r*.38,hy-r*.04,r*.1,0,7);g.fill()}
  // helm
  const mg=g.createLinearGradient(hx-hr,hy-hr,hx+hr,hy);mg.addColorStop(0,shade(c1,.45));mg.addColorStop(1,shade(c1,-.15));g.fillStyle=mg;
  if(['visor','dome','crest','fin'].includes(hl)){g.beginPath();g.arc(hx,hy-r*.06,hr*1.08,Math.PI,0);g.lineTo(hx+hr*1.08,hy+r*.02);g.lineTo(hx-hr*1.08,hy+r*.02);g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();
    if(hl==='visor'){g.fillStyle='#0d0a08';g.fillRect(hx-r*.05,hy-r*.12,hr*1.1,r*.12);g.fillStyle=shade(H.c1,.7);g.fillRect(hx+r*.05,hy-r*.09,hr*.8,r*.05)}
    if(hl==='crest'||hl==='fin'){g.fillStyle=hl==='crest'?tint('#d23a2a'):c1;const cw=Math.sin(T*8+ph*.5)*r*.06*mvA;g.beginPath();g.moveTo(hx-r*.1,hy-r*.52);g.quadraticCurveTo(hx-r*.7+cw,hy-r*1.02,hx-r*.9+cw,hy-r*.35);g.quadraticCurveTo(hx-r*.5,hy-r*.6,hx+r*.25,hy-r*.5);g.fill()}
    if(hl==='dome'){g.fillStyle=shade(H.c1,.6);g.beginPath();g.arc(hx,hy-hr*1.08,r*.08,0,7);g.fill()}}
  else if(hl==='horns'){g.strokeStyle=tint('#efe2c6');g.lineWidth=r*.16;g.lineCap='round';g.beginPath();g.moveTo(hx-r*.3,hy-r*.35);g.quadraticCurveTo(hx-r*.85,hy-r*.5,hx-r*.7,hy-r*.95);g.moveTo(hx+r*.3,hy-r*.35);g.quadraticCurveTo(hx+r*.85,hy-r*.5,hx+r*.7,hy-r*.95);g.stroke()}
  else if(hl==='hood'||hl==='veil'){g.fillStyle=tint(hl==='veil'?H.c1:shade(H.c2,-.1));g.beginPath();g.arc(hx,hy-r*.04,hr*1.2,Math.PI*.85,Math.PI*2.05);g.quadraticCurveTo(hx+hr*1.1,hy+r*.3,hx+hr*.85,hy+r*.18);g.lineTo(hx-hr*.9,hy+r*.36);g.closePath();g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();
    g.fillStyle='rgba(0,0,0,.25)';g.beginPath();g.arc(hx+r*.06,hy+r*.02,hr*.85,Math.PI*1.1,Math.PI*1.9);g.fill()}
  else if(hl==='wizard'){g.fillStyle=c2;const tw=Math.sin(T*3)*r*.08;g.beginPath();g.moveTo(hx-r*.75,hy-r*.25);g.quadraticCurveTo(hx,hy-r*.45,hx+r*.75,hy-r*.25);g.lineTo(hx-r*.15+tw,hy-r*1.45);g.closePath();g.fill();g.fillStyle='#e8c870';g.fillRect(hx-r*.55,hy-r*.38,r*1.1,r*.08)}
  else if(hl==='crown'){g.fillStyle='#ffd56a';g.beginPath();g.moveTo(hx-r*.42,hy-r*.32);g.lineTo(hx-r*.32,hy-r*.72);g.lineTo(hx-r*.1,hy-r*.48);g.lineTo(hx+r*.1,hy-r*.75);g.lineTo(hx+r*.3,hy-r*.48);g.lineTo(hx+r*.44,hy-r*.72);g.lineTo(hx+r*.46,hy-r*.32);g.fill();g.fillStyle='#d23a2a';g.beginPath();g.arc(hx+r*.06,hy-r*.42,r*.06,0,7);g.fill()}
  else if(hl==='halo'){g.strokeStyle='#fff2a8';g.lineWidth=2.2;g.beginPath();g.ellipse(hx,hy-r*.72+Math.sin(T*2.5)*r*.04,r*.46,r*.13,0,0,7);g.stroke();if(hiq){g.globalCompositeOperation='lighter';gGlow(g,hx,hy-r*.72,r*.7,'#fff2a8',.45);g.globalCompositeOperation='source-over'}}
  else if(hl==='hat'){g.fillStyle=c2;g.beginPath();g.ellipse(hx,hy-r*.32,r*.95,r*.22,0,0,7);g.fill();g.beginPath();g.roundRect(hx-r*.38,hy-r*.85,r*.76,r*.55,r*.1);g.fill();g.fillStyle=shade(H.c1,.2);g.fillRect(hx-r*.38,hy-r*.45,r*.76,r*.1)}
  else{g.beginPath();g.arc(hx,hy-r*.12,hr*1.02,Math.PI,0);g.fill()}
  // front arm and weapon
  let sw=0;if(at>0){if(isMelee)sw=ap<.32?gLerp(-1.25,1.75,gEase(ap/.32)):gLerp(1.75,0,(ap-.32)/.68);else sw=-Math.sin(ap*Math.PI)*.35}
  const raise=ca*1.6,wr=-.5+sw-raise,len=r*(LONG.has(wpn)?1.9:1.3);
  g.save();g.translate(r*.5,-r*.12);g.rotate(-.3+sw*.55-raise*.9);g.fillStyle=tint(shade(H.c2,-.1));g.beginPath();g.roundRect(-r*.13,0,r*.26,r*.48,r*.12);g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();g.restore();
  g.save();const hx2=r*.5+Math.sin(.3-sw*.55+raise*.9)*r*.48,hy2=-r*.12+Math.cos(.3-sw*.55+raise*.9)*r*.48;g.translate(hx2,hy2);
  // swing trail
  if(at>0&&isMelee&&ap<.6&&wpn!=='shield'&&hiq){const a0=-1.25-.5-Math.PI/2,a1=wr+raise-Math.PI/2,tA=gClamp(1-ap/.6);g.globalCompositeOperation='lighter';
    const tr=g.createRadialGradient(0,0,len*.3,0,0,len*1.05);tr.addColorStop(0,gRgba(H.c1,0));tr.addColorStop(.75,gRgba(H.c1,.45*tA));tr.addColorStop(1,`rgba(255,255,255,${.85*tA})`);g.fillStyle=tr;
    g.beginPath();g.arc(0,0,len*1.05,Math.min(a0,a1),Math.max(a0,a1));g.arc(0,0,len*.35,Math.max(a0,a1),Math.min(a0,a1),true);g.closePath();g.fill();g.globalCompositeOperation='source-over'}
  g.rotate(wr);g.lineCap='round';const metal=tint('#e6eaf0'),wood=tint('#6b4a2c');
  const blade=(x,y,w,h)=>{const bg=g.createLinearGradient(x,0,x+w,0);bg.addColorStop(0,'#ffffff');bg.addColorStop(.5,metal);bg.addColorStop(1,'#8a93a3');g.fillStyle=bg;g.fillRect(x,y,w,h)};
  if(['sword','katana','axe','hammer','spear','trident','scythe'].includes(wpn)){const Lr=LONG.has(wpn)?1.9:1.3;g.strokeStyle=wood;g.lineWidth=3;g.beginPath();g.moveTo(0,r*.15);g.lineTo(0,-r*(wpn==='sword'||wpn==='katana'?.45:Lr));g.stroke();
    if(wpn==='sword'||wpn==='katana'){g.fillStyle='#d8b45a';g.fillRect(-r*.28,-r*.5,r*.56,r*.1);g.beginPath();g.moveTo(-2.2,-r*.5);g.lineTo(-2.2,-r*1.9);g.lineTo(0,-r*2.15);g.lineTo(2.2,-r*1.9);g.lineTo(2.2,-r*.5);g.closePath();const bg=g.createLinearGradient(-2.2,0,2.2,0);bg.addColorStop(0,'#fff');bg.addColorStop(1,'#9aa3b3');g.fillStyle=bg;g.fill()}
    else if(wpn==='axe'){g.fillStyle=metal;g.beginPath();g.moveTo(0,-r*Lr);g.quadraticCurveTo(r*.95,-r*Lr-2,r*.7,-r*(Lr-.7));g.quadraticCurveTo(r*.4,-r*(Lr-.45),0,-r*(Lr-.45));g.fill();g.strokeStyle='#fff';g.lineWidth=1;g.stroke()}
    else if(wpn==='hammer'){g.fillStyle='#8a93a3';g.beginPath();g.roundRect(-r*.45,-r*Lr-r*.1,r*.9,r*.5,3);g.fill();g.fillStyle=metal;g.fillRect(-r*.45,-r*Lr-r*.1,r*.9,r*.14);g.fillStyle=H.c1;g.fillRect(-r*.08,-r*Lr,r*.16,r*.3)}
    else if(wpn==='scythe'){g.fillStyle=metal;g.beginPath();g.moveTo(0,-r*Lr);g.quadraticCurveTo(-r*1.2,-r*Lr-6,-r*1.45,-r*(Lr-.65));g.quadraticCurveTo(-r*.85,-r*Lr+4,0,-r*(Lr-.3));g.fill()}
    else if(wpn==='trident'){g.strokeStyle=c1;g.lineWidth=2.4;g.beginPath();for(const x of[-r*.28,0,r*.28]){g.moveTo(x,-r*Lr+4);g.lineTo(x,-r*Lr-r*.38)}g.moveTo(-r*.28,-r*Lr+4);g.lineTo(r*.28,-r*Lr+4);g.stroke()}
    else{g.fillStyle=metal;g.beginPath();g.moveTo(-3.5,-r*Lr);g.lineTo(0,-r*Lr-r*.6);g.lineTo(3.5,-r*Lr);g.fill();g.fillStyle=c1;g.fillRect(-2,-r*Lr+2,4,5)}}
  else if(wpn==='shield'){g.rotate(-wr+.15-sw*.25);g.translate(r*.05,-r*.1);const sg2=g.createLinearGradient(0,-r*.6,r*.5,r*.6);sg2.addColorStop(0,'#ffffff');sg2.addColorStop(.4,metal);sg2.addColorStop(1,'#6a7383');g.fillStyle=sg2;
    g.beginPath();g.moveTo(0,-r*.65);g.lineTo(r*.55,-r*.52);g.lineTo(r*.55,r*.3);g.lineTo(r*.22,r*.72);g.lineTo(0,r*.32);g.closePath();g.fill();g.strokeStyle='#d8b45a';g.lineWidth=1.6;g.stroke();g.fillStyle=c1;g.beginPath();g.arc(r*.28,-r*.05,r*.13,0,7);g.fill()}
  else if(wpn==='bow'||wpn==='crossbow'){g.rotate(-wr-.1);const dr=at>0?Math.sin(ap*Math.PI)*r*.25:0;g.strokeStyle=tint('#8a5a30');g.lineWidth=2.6;g.beginPath();g.arc(0,-r*.1,r*.85,-1.25,1.25);g.stroke();
    g.strokeStyle='rgba(240,230,210,.8)';g.lineWidth=.9;g.beginPath();g.moveTo(Math.cos(-1.25)*r*.85,-r*.1+Math.sin(-1.25)*r*.85);g.lineTo(-dr,-r*.1);g.lineTo(Math.cos(1.25)*r*.85,-r*.1+Math.sin(1.25)*r*.85);g.stroke()}
  else if(wpn==='gun'){g.rotate(-wr-1.35+sw);g.fillStyle='#3a3a42';g.fillRect(-2,-3,r*1.3,5);g.fillStyle='#6b4a2c';g.fillRect(-r*.3,-2,r*.4,7);g.fillStyle=c1;g.fillRect(r*.4,-4,r*.2,2);
    if(at>.55){g.globalCompositeOperation='lighter';gGlow(g,r*1.4,-.5,r*.9*at,'#ffd27a',1);g.globalCompositeOperation='source-over'}}
  else if(wpn==='staff'){g.strokeStyle=wood;g.lineWidth=3;g.beginPath();g.moveTo(0,r*.35);g.lineTo(0,-r*1.5);g.stroke();g.strokeStyle='#d8b45a';g.lineWidth=1.6;g.beginPath();g.arc(0,-r*1.62,r*.22,0,7);g.stroke();
    const pu=1+Math.sin(T*5)*.12+ca*.5;if(hiq){g.globalCompositeOperation='lighter';gGlow(g,0,-r*1.62,r*(.9+ca*.8)*pu,H.c1,.7);g.globalCompositeOperation='source-over'}g.fillStyle=shade(c1,.4);g.beginPath();g.arc(0,-r*1.62,r*.16*pu,0,7);g.fill()}
  else if(wpn==='orb'||wpn==='fists'||wpn==='claw'){const pu=1+Math.sin(T*6)*.15+ca*.6+at*.4;if(hiq){g.globalCompositeOperation='lighter';gGlow(g,0,-r*.3,r*(.8+ca)*pu,H.c1,.8);g.globalCompositeOperation='source-over'}
    g.fillStyle=shade(c1,.35);g.beginPath();g.arc(0,-r*.3,r*.2*pu,0,7);g.fill();if(wpn==='claw'){g.strokeStyle=metal;g.lineWidth=1.5;for(const o of[-.12,0,.12]){g.beginPath();g.moveTo(r*o,-r*.1);g.lineTo(r*o*1.5,-r*.6);g.stroke()}}}
  else if(wpn==='daggers'){blade(-1.6,-r*1.05,3.2,r*.9);g.fillStyle='#d8b45a';g.fillRect(-r*.18,-r*.16,r*.36,r*.07)}
  else if(wpn==='lute'){g.rotate(-wr+.6);g.fillStyle=tint('#a0602c');g.beginPath();g.ellipse(0,0,r*.36,r*.46,0,0,7);g.fill();g.fillStyle='#3a2416';g.beginPath();g.arc(0,-r*.05,r*.1,0,7);g.fill();g.fillStyle=tint('#6b4a2c');g.fillRect(-1.5,-r*1.05,3,r*.6)}
  g.restore();
  g.fillStyle=sk;g.beginPath();g.arc(hx2,hy2,r*.13,0,7);g.fill();
  g.restore();g.globalAlpha=ga;
  // overlays in world space
  if(fin>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r*.3-airL,r*(2+fin),'#fff2c0',fin*.55);g.globalAlpha=fin;g.strokeStyle='#fff2c0';g.lineWidth=2.5;g.beginPath();g.arc(h.x,h.y-r*.2-airL,r*1.5+(1-fin)*12,0,7);g.stroke();g.restore()}
  if(ca>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r*.6-airL,r*2.4,H.c1,ca*.45);g.restore()}
  if(live&&h.stunT>0){g.save();g.fillStyle='#ffe27a';for(let i=0;i<3;i++){const a=T*5+i*2.09,x=h.x+Math.cos(a)*r*.75,y=h.y-r*2-airL+Math.sin(a)*r*.25;g.beginPath();for(let k=0;k<10;k++){const rr=k%2?2:5,an=k*Math.PI/5;g.lineTo(x+Math.cos(an)*rr,y+Math.sin(an)*rr)}g.fill()}g.restore()}
  if(spawn>0&&hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,h.x,h.y-r,r*3,TC[h.team],spawn*.8);g.restore()}
  g.globalAlpha=ga};

// ---------- lane minions: little soldiers and casters with team colours ----------
const _drawMinion=drawMinion;
drawMinion=function(u){if(u.siege||u.pet)return _drawMinion(u);const g=cx,hiq=gHi(),c=TC[u.team],r=u.r,lf=gLift(u),f=u._fx||(u.team?-1:1);
  const ph=G.T*9+u.x*.05,mv=u.mv?1:0,st=Math.sin(ph)*mv,bob=Math.abs(Math.cos(ph))*2*mv,aa=Math.max(0,1-(G.T-(u._atkT??-9))/.3),fl=hitE(u,.12),tint=fl>0?k=>shade(k,fl*.7):k=>k;
  gShadow(g,u.x,u.y+r*.8,r*1.15,r*.45);g.strokeStyle=c;g.globalAlpha=.55;g.lineWidth=1.5;g.beginPath();g.ellipse(u.x,u.y+r*.8,r,r*.4,0,0,7);g.stroke();g.globalAlpha=1;
  g.save();g.translate(u.x,u.y-bob-lf);g.scale(f<0?-1:1,1);g.translate(aa>0?Math.sin((1-aa)*Math.PI)*r*.3*(u.ranged?-.5:1):0,0);g.scale((1+fl*.1)*1.44,(1-fl*.08)*1.44);
  const dk=tint(shade(c,-.45)),md=tint(c),lt=tint(shade(c,.45)),steel=tint('#c9d0da'),OL='rgba(12,8,5,.75)';g.lineJoin='round';
  for(const sd of[-1,1]){const l=Math.max(0,st*sd)*r*.22;g.fillStyle=tint('#2a2018');g.beginPath();g.roundRect(sd*r*.25-r*.13+st*sd*r*.12,r*.35-l*.3,r*.26,r*.5-l*.5,r*.08);g.fill()}
  if(u.ranged){// hooded caster with a glowing staff
    const rg=g.createLinearGradient(0,-r,0,r);rg.addColorStop(0,md);rg.addColorStop(1,dk);g.fillStyle=rg;g.beginPath();g.moveTo(-r*.5,-r*.35);g.quadraticCurveTo(0,-r*.6,r*.5,-r*.35);g.lineTo(r*.7,r*.75);g.quadraticCurveTo(0,r*.9,-r*.7,r*.75);g.closePath();g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();
    g.fillStyle='#e8c870';g.fillRect(-r*.55,r*.55,r*1.1,r*.1);
    g.fillStyle=dk;g.beginPath();g.arc(r*.05,-r*.62,r*.48,Math.PI*.85,Math.PI*2.15);g.lineTo(r*.42,-r*.2);g.lineTo(-r*.42,-r*.2);g.closePath();g.fill();g.stroke();
    g.fillStyle='#120c08';g.beginPath();g.arc(r*.15,-r*.55,r*.3,0,7);g.fill();g.fillStyle=lt;g.fillRect(r*.12,-r*.6,r*.1,r*.08);g.fillRect(r*.3,-r*.6,r*.1,r*.08);
    const sx=r*.62,sa=-.2-aa*.6;g.save();g.translate(sx,0);g.rotate(sa);g.strokeStyle=tint('#6b4a2c');g.lineWidth=2.2;g.beginPath();g.moveTo(0,r*.7);g.lineTo(0,-r*1.15);g.stroke();
    const pu=1+Math.sin(G.T*6+u.x)*.15+aa*.8;if(hiq){g.globalCompositeOperation='lighter';gGlow(g,0,-r*1.25,r*1.1*pu,c,.85);g.globalCompositeOperation='source-over'}g.fillStyle=lt;g.beginPath();g.arc(0,-r*1.25,r*.22*pu,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(0,-r*1.25,r*.1,0,7);g.fill();g.restore()}
  else{// footman: helmet with plume, round shield, short sword
    const sa=aa>0?((1-aa)<.35?gLerp(-1.3,1.4,gEase((1-aa)/.35)):gLerp(1.4,0,((1-aa)-.35)/.65)):Math.sin(ph)*.15*mv;
    g.save();g.translate(-r*.45,-r*.05);g.rotate(-.4+sa);g.strokeStyle='#5a3c22';g.lineWidth=2;g.beginPath();g.moveTo(0,r*.25);g.lineTo(0,-r*.1);g.stroke();g.fillStyle='#d8b45a';g.fillRect(-r*.2,-r*.15,r*.4,r*.08);
    g.fillStyle=steel;g.beginPath();g.moveTo(-1.8,-r*.15);g.lineTo(-1.8,-r*1.05);g.lineTo(0,-r*1.25);g.lineTo(1.8,-r*1.05);g.lineTo(1.8,-r*.15);g.fill();
    if(aa>0&&(1-aa)<.5&&hiq){g.globalCompositeOperation='lighter';g.strokeStyle=`rgba(255,255,255,${.7*aa})`;g.lineWidth=2;g.beginPath();g.arc(0,0,r*1.15,-2.9,sa-1.9);g.stroke();g.globalCompositeOperation='source-over'}g.restore();
    const bg=g.createLinearGradient(0,-r*.5,0,r*.6);bg.addColorStop(0,md);bg.addColorStop(1,dk);g.fillStyle=bg;g.beginPath();g.roundRect(-r*.5,-r*.42,r,r*.95,r*.25);g.fill();g.strokeStyle=OL;g.lineWidth=1.2;g.stroke();
    g.fillStyle=steel;g.beginPath();g.roundRect(-r*.36,-r*.36,r*.72,r*.46,r*.15);g.fill();g.fillStyle='rgba(255,255,255,.4)';g.fillRect(-r*.28,-r*.32,r*.3,r*.07);
    const hg=g.createLinearGradient(-r*.5,-r*1.2,r*.5,-r*.4);hg.addColorStop(0,'#ffffff');hg.addColorStop(.4,steel);hg.addColorStop(1,'#6a7383');g.fillStyle=hg;g.beginPath();g.arc(r*.02,-r*.6,r*.5,Math.PI*.95,Math.PI*2.05);g.lineTo(r*.5,-r*.38);g.lineTo(-r*.46,-r*.38);g.closePath();g.fill();g.strokeStyle=OL;g.stroke();
    g.fillStyle='#0d0a08';g.fillRect(r*.05,-r*.58,r*.42,r*.09);
    const pw=Math.sin(G.T*8+u.x)*r*.06*(.4+mv);g.fillStyle=lt;g.beginPath();g.moveTo(-r*.05,-r*1.05);g.quadraticCurveTo(-r*.7+pw,-r*1.35,-r*.85+pw,-r*.7);g.quadraticCurveTo(-r*.45,-r*.95,r*.1,-r*1.0);g.fill();
    const shg=g.createRadialGradient(r*.45,-r*.15,1,r*.5,0,r*.55);shg.addColorStop(0,lt);shg.addColorStop(.7,md);shg.addColorStop(1,dk);g.fillStyle=shg;g.beginPath();g.ellipse(r*.52,r*.05,r*.36,r*.48,0,0,7);g.fill();g.strokeStyle='#d8b45a';g.lineWidth=1.4;g.stroke();
    g.fillStyle='#e8c870';g.beginPath();g.arc(r*.52,r*.05,r*.1,0,7);g.fill()}
  g.restore();if(u.hp<u.maxHp)bar(u.x,u.y-r-18-lf,26,4,u.hp/u.maxHp,c)};

// ---------- jungle monsters and bosses ----------
const stoneG=(g,x,y,r,base)=>{const s=g.createRadialGradient(x-r*.35,y-r*.45,1,x,y,r*1.1);s.addColorStop(0,shade(base,.35));s.addColorStop(.6,base);s.addColorStop(1,shade(base,-.5));return s};
const MONDRAW={
  wolf(g,m,r,T,o){const run=o.st,leg=k=>Math.sin(o.ph+k)*r*.25*o.mv;g.fillStyle=o.dk;for(const[x,k]of[[-.55,0],[-.35,Math.PI],[.35,Math.PI],[.55,0]]){g.beginPath();g.roundRect(r*x-r*.08+leg(k)*.4,r*.1,r*.16,r*.6,r*.06);g.fill()}
    g.fillStyle=o.md;const tw=Math.sin(T*9)*.4;g.save();g.translate(-r*.8,-r*.15);g.rotate(-.6+tw*.4);g.beginPath();g.ellipse(-r*.3,0,r*.45,r*.14,0,0,7);g.fill();g.restore();
    const bg=g.createLinearGradient(0,-r*.6,0,r*.4);bg.addColorStop(0,o.lt);bg.addColorStop(1,o.dk);g.fillStyle=bg;g.beginPath();g.ellipse(0,-r*.05+run,r*.95,r*.48,0,0,7);g.fill();g.strokeStyle=o.OL;g.lineWidth=1.2;g.stroke();
    g.fillStyle=o.lt;for(let i=0;i<4;i++){g.beginPath();g.moveTo(-r*.5+i*r*.3,-r*.45+run);g.lineTo(-r*.35+i*r*.3,-r*.68+run);g.lineTo(-r*.2+i*r*.3,-r*.45+run);g.fill()}
    const hx=r*.95+o.lunge*.3,hy=-r*.3;g.fillStyle=o.md;g.beginPath();g.ellipse(hx,hy,r*.42,r*.34,.1,0,7);g.fill();g.stroke();g.beginPath();g.ellipse(hx+r*.42,hy+r*.1,r*.3,r*.16+o.bite*r*.08,.15,0,7);g.fill();
    g.fillStyle=o.dk;g.beginPath();g.moveTo(hx-r*.25,hy-r*.2);g.lineTo(hx-r*.15,hy-r*.62);g.lineTo(hx+r*.05,hy-r*.25);g.moveTo(hx,hy-r*.25);g.lineTo(hx+r*.12,hy-r*.6);g.lineTo(hx+r*.25,hy-r*.22);g.fill();
    g.fillStyle='#ffe27a';g.beginPath();g.arc(hx+r*.15,hy-r*.08,r*.08,0,7);g.fill();g.fillStyle='#1b140c';g.beginPath();g.arc(hx+r*.72,hy+r*.06,r*.06,0,7);g.fill();
    if(o.bite>0){g.fillStyle='#fff';g.fillRect(hx+r*.45,hy+r*.14,r*.06,r*.1);g.fillRect(hx+r*.58,hy+r*.14,r*.06,r*.1)}},
  raptor(g,m,r,T,o){const leg=k=>Math.sin(o.ph+k)*r*.3*o.mv;g.fillStyle=o.dk;for(const k of[0,Math.PI]){g.beginPath();g.moveTo(-r*.1+leg(k)*.5,r*.1);g.lineTo(-r*.2+leg(k),r*.72);g.lineTo(r*.15+leg(k),r*.72);g.lineTo(r*.15,r*.1);g.fill()}
    g.fillStyle=o.md;const tw=Math.sin(T*5)*r*.12;g.beginPath();g.moveTo(-r*.3,-r*.2);g.quadraticCurveTo(-r*1.2,-r*.4+tw,-r*1.6,-r*.1+tw);g.quadraticCurveTo(-r*1.1,r*.05,-r*.3,r*.2);g.fill();
    const bg=g.createLinearGradient(0,-r*.6,0,r*.3);bg.addColorStop(0,o.lt);bg.addColorStop(1,o.dk);g.fillStyle=bg;g.beginPath();g.ellipse(0,-r*.05,r*.62,r*.42,-.25,0,7);g.fill();g.strokeStyle=o.OL;g.lineWidth=1.2;g.stroke();
    g.strokeStyle='rgba(60,40,20,.45)';g.lineWidth=2;for(let i=0;i<3;i++){g.beginPath();g.moveTo(-r*.3+i*r*.25,-r*.4);g.lineTo(-r*.2+i*r*.25,-r*.1);g.stroke()}
    const hx=r*.62+o.lunge*.4,hy=-r*.62;g.strokeStyle=o.md;g.lineWidth=r*.3;g.lineCap='round';g.beginPath();g.moveTo(r*.3,-r*.2);g.quadraticCurveTo(r*.55,-r*.4,hx,hy);g.stroke();
    g.fillStyle=o.md;g.beginPath();g.ellipse(hx+r*.2,hy,r*.36,r*.2,0,0,7);g.fill();g.fillStyle=o.dk;g.beginPath();g.moveTo(hx,hy+r*.05);g.lineTo(hx+r*.55,hy+r*.08+o.bite*r*.2);g.lineTo(hx+r*.1,hy+r*.2);g.fill();
    g.fillStyle='#d23a2a';g.beginPath();g.moveTo(hx-r*.1,hy-r*.15);g.lineTo(hx-r*.35,hy-r*.45);g.lineTo(hx+r*.1,hy-r*.2);g.fill();g.fillStyle='#ffe27a';g.beginPath();g.arc(hx+r*.22,hy-r*.05,r*.06,0,7);g.fill()},
  golem(g,m,r,T,o){const sw=o.mv*Math.sin(o.ph)*.3,pu=.5+Math.sin(T*3+m.hx)*.5,rc=o.rune||'#7fe0b0';
    for(const sd of[-1,1]){g.fillStyle=stoneG(g,sd*r*.3,r*.5,r*.3,o.base);g.beginPath();g.roundRect(sd*r*.3-r*.18,r*.2,r*.36,r*.55,r*.1);g.fill()}
    g.save();g.translate(-r*.7,-r*.25);g.rotate(sw);g.fillStyle=stoneG(g,0,r*.4,r*.35,o.base);g.beginPath();g.ellipse(0,r*.35,r*.26,r*.42,0,0,7);g.fill();g.restore();
    g.fillStyle=stoneG(g,0,-r*.2,r,o.base);g.beginPath();for(let i=0;i<9;i++){const a=i/9*6.283,rr=r*(.72+.12*Math.sin(i*2.7+1));g.lineTo(Math.cos(a)*rr,-r*.15+Math.sin(a)*rr*.85)}g.closePath();g.fill();g.strokeStyle=o.OL;g.lineWidth=1.6;g.stroke();
    g.fillStyle='rgba(110,150,70,.55)';g.beginPath();g.ellipse(-r*.25,-r*.72,r*.35,r*.12,-.2,0,7);g.fill();
    g.strokeStyle=rc;g.lineWidth=2;g.globalAlpha=.55+pu*.45;g.beginPath();g.moveTo(-r*.3,-r*.4);g.lineTo(-r*.05,-r*.1);g.lineTo(-r*.2,r*.2);g.moveTo(r*.15,-r*.5);g.lineTo(r*.3,-r*.15);g.stroke();g.globalAlpha=1;
    if(o.hiq){g.globalCompositeOperation='lighter';gGlow(g,r*.32,-r*.42,r*.45,rc,.6+pu*.3);g.globalCompositeOperation='source-over'}
    g.fillStyle=stoneG(g,r*.3,-r*.55,r*.35,o.base);g.beginPath();g.roundRect(r*.05,-r*.8,r*.5,r*.42,r*.1);g.fill();g.fillStyle=rc;g.fillRect(r*.3,-r*.66,r*.16,r*.07);
    g.save();g.translate(r*.65+o.lunge*.5,-r*.3);g.rotate(-sw-o.swing*1.4);g.fillStyle=stoneG(g,0,r*.4,r*.4,o.base);g.beginPath();g.ellipse(0,r*.35,r*.3,r*.45,0,0,7);g.fill();g.strokeStyle=o.OL;g.stroke();g.restore()},
  brute(g,m,r,T,o){const sw=o.mv*Math.sin(o.ph)*.25,skin=o.tint('#b8452a');
    for(const sd of[-1,1]){g.fillStyle=o.tint('#5a2a1a');g.beginPath();g.roundRect(sd*r*.3-r*.16,r*.25-Math.max(0,o.st*sd)*r*.12,r*.32,r*.5,r*.1);g.fill()}
    const bg=g.createRadialGradient(-r*.2,-r*.5,1,0,-r*.2,r*1.1);bg.addColorStop(0,shade(skin,.3));bg.addColorStop(.7,skin);bg.addColorStop(1,shade(skin,-.5));g.fillStyle=bg;g.beginPath();g.ellipse(0,-r*.2,r*.78,r*.62,0,0,7);g.fill();g.strokeStyle=o.OL;g.lineWidth=1.6;g.stroke();
    g.fillStyle=o.tint('#3a2416');g.fillRect(-r*.7,r*.1,r*1.4,r*.2);g.fillStyle='#d8b45a';g.beginPath();g.arc(0,r*.2,r*.1,0,7);g.fill();
    const hx=r*.35,hy=-r*.75;g.fillStyle=skin;g.beginPath();g.arc(hx,hy,r*.32,0,7);g.fill();g.stroke();g.strokeStyle='#efe2c6';g.lineWidth=r*.12;g.lineCap='round';g.beginPath();g.moveTo(hx-r*.15,hy-r*.2);g.quadraticCurveTo(hx-r*.5,hy-r*.45,hx-r*.35,hy-r*.75);g.moveTo(hx+r*.18,hy-r*.2);g.quadraticCurveTo(hx+r*.55,hy-r*.4,hx+r*.45,hy-r*.72);g.stroke();
    g.fillStyle='#ffe27a';g.beginPath();g.arc(hx+r*.12,hy-r*.02,r*.06,0,7);g.arc(hx+r*.26,hy-r*.02,r*.06,0,7);g.fill();g.fillStyle='#f4ecd8';g.fillRect(hx+r*.05,hy+r*.12,r*.05,r*.1);g.fillRect(hx+r*.24,hy+r*.12,r*.05,r*.1);
    g.save();g.translate(r*.65+o.lunge*.4,-r*.3);g.rotate(-.6+sw-o.swing*1.6);g.fillStyle=o.tint('#6b4a2c');g.beginPath();g.moveTo(-r*.08,r*.2);g.lineTo(-r*.2,-r*1.1);g.lineTo(r*.2,-r*1.1);g.lineTo(r*.08,r*.2);g.fill();
    g.fillStyle='#c9d0da';for(let i=0;i<3;i++){g.beginPath();g.arc(r*(i-1)*.15,-r*(.7+i*.12),r*.06,0,7);g.fill()}g.restore()},
  sentinel(g,m,r,T,o){const pu=.5+Math.sin(T*3)*.5,cc='#7fd4ff';for(let i=0;i<3;i++){const a=T*1.6+i*2.09,x=Math.cos(a)*r*1.05,y=-r*.3+Math.sin(a)*r*.35,front=Math.sin(a)>0;if(front)continue;g.fillStyle=o.tint('#3a7fb8');g.beginPath();g.moveTo(x,y-r*.22);g.lineTo(x+r*.1,y);g.lineTo(x,y+r*.22);g.lineTo(x-r*.1,y);g.fill()}
    for(const sd of[-1,1]){g.fillStyle=o.tint('#2a4a6a');g.beginPath();g.moveTo(sd*r*.2,r*.15);g.lineTo(sd*r*.45,r*.75);g.lineTo(sd*r*.15,r*.75);g.fill()}
    const fg=g.createLinearGradient(-r*.6,-r,r*.6,r*.3);fg.addColorStop(0,o.tint('#bfe8ff'));fg.addColorStop(.5,o.tint('#4aa3d8'));fg.addColorStop(1,o.tint('#1a3a5a'));g.fillStyle=fg;g.beginPath();g.moveTo(0,-r*1.15);g.lineTo(r*.7,-r*.35);g.lineTo(r*.45,r*.3);g.lineTo(-r*.45,r*.3);g.lineTo(-r*.7,-r*.35);g.closePath();g.fill();g.strokeStyle=o.OL;g.lineWidth=1.4;g.stroke();
    g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1;g.beginPath();g.moveTo(0,-r*1.15);g.lineTo(0,r*.3);g.moveTo(-r*.7,-r*.35);g.lineTo(r*.45,r*.3);g.stroke();
    if(o.hiq){g.globalCompositeOperation='lighter';gGlow(g,0,-r*.35,r*(.7+pu*.3+o.swing*.6),cc,.9);g.globalCompositeOperation='source-over'}g.fillStyle='#ffffff';g.beginPath();g.arc(0,-r*.35,r*.12+o.swing*r*.08,0,7);g.fill();
    for(let i=0;i<3;i++){const a=T*1.6+i*2.09,x=Math.cos(a)*r*1.05,y=-r*.3+Math.sin(a)*r*.35;if(Math.sin(a)<=0)continue;g.fillStyle=o.tint('#9fdcff');g.beginPath();g.moveTo(x,y-r*.22);g.lineTo(x+r*.1,y);g.lineTo(x,y+r*.22);g.lineTo(x-r*.1,y);g.fill()}},
  drake(g,m,r,T,o){const flap=Math.sin(T*(o.mv?7:3.5)),gold=o.tint('#e0a03a'),dk=o.tint('#8a4a1a');
    const wing=sd=>{g.save();g.translate(-r*.1,-r*.45);g.scale(1,sd);g.rotate(-.3-flap*.35*sd);g.fillStyle=gRgba(sd>0?'#7a3a14':'#a0521c',.92);g.beginPath();g.moveTo(0,0);g.lineTo(-r*.4,-r*1.25);g.lineTo(-r*1.3,-r*.95);g.quadraticCurveTo(-r*1.1,-r*.55,-r*1.35,-r*.3);g.quadraticCurveTo(-r*.8,-r*.2,-r*.9,r*.1);g.quadraticCurveTo(-r*.5,0,0,r*.15);g.closePath();g.fill();
      g.strokeStyle=dk;g.lineWidth=2;g.beginPath();g.moveTo(0,0);g.lineTo(-r*.4,-r*1.25);g.moveTo(-r*.2,-r*.3);g.lineTo(-r*1.3,-r*.95);g.moveTo(-r*.2,-r*.1);g.lineTo(-r*1.35,-r*.3);g.stroke();g.restore()};
    wing(-1);const tw=Math.sin(T*2.5)*r*.15;g.fillStyle=dk;g.beginPath();g.moveTo(-r*.5,0);g.quadraticCurveTo(-r*1.3,r*.2+tw,-r*1.75,-r*.15+tw);g.lineTo(-r*1.9,-r*.05+tw);g.lineTo(-r*1.7,r*.05+tw);g.quadraticCurveTo(-r*1.2,r*.45,-r*.4,r*.35);g.fill();
    for(const sd of[-1,1]){g.fillStyle=dk;g.beginPath();g.roundRect(sd*r*.3-r*.12+Math.max(0,o.st*sd)*r*.1,r*.15,r*.24,r*.5,r*.08);g.fill()}
    const bg=g.createLinearGradient(0,-r*.7,0,r*.4);bg.addColorStop(0,shade(gold,.3));bg.addColorStop(.6,gold);bg.addColorStop(1,dk);g.fillStyle=bg;g.beginPath();g.ellipse(0,-r*.05,r*.75,r*.48,0,0,7);g.fill();g.strokeStyle=o.OL;g.lineWidth=1.6;g.stroke();
    g.fillStyle=o.tint('#f2d38a');g.beginPath();g.ellipse(r*.15,r*.12,r*.45,r*.22,0,0,7);g.fill();g.fillStyle=dk;for(let i=0;i<5;i++){g.beginPath();g.moveTo(-r*.55+i*r*.25,-r*.45);g.lineTo(-r*.45+i*r*.25,-r*.72);g.lineTo(-r*.35+i*r*.25,-r*.45);g.fill()}
    const hx=r*.95+o.lunge*.5,hy=-r*.85;g.strokeStyle=gold;g.lineWidth=r*.32;g.lineCap='round';g.beginPath();g.moveTo(r*.45,-r*.25);g.quadraticCurveTo(r*.85,-r*.4,hx,hy);g.stroke();
    g.fillStyle=gold;g.beginPath();g.ellipse(hx+r*.15,hy,r*.36,r*.24,.1,0,7);g.fill();g.stroke();g.beginPath();g.moveTo(hx+r*.1,hy+r*.05);g.lineTo(hx+r*.7,hy+r*.12);g.lineTo(hx+r*.2,hy+r*.18+o.bite*r*.2);g.fill();
    g.strokeStyle='#efe2c6';g.lineWidth=r*.07;g.beginPath();g.moveTo(hx-r*.05,hy-r*.18);g.quadraticCurveTo(hx-r*.35,hy-r*.45,hx-r*.5,hy-r*.35);g.moveTo(hx+r*.1,hy-r*.2);g.quadraticCurveTo(hx-r*.1,hy-r*.55,hx-r*.3,hy-r*.6);g.stroke();
    g.fillStyle='#ff5a2a';g.beginPath();g.arc(hx+r*.22,hy-r*.06,r*.06,0,7);g.fill();
    if(o.hiq){g.globalCompositeOperation='lighter';gGlow(g,hx+r*.6,hy+r*.12,r*(.35+o.bite*.9),'#ff8a2a',.7+o.bite*.3);gGlow(g,hx+r*.22,hy-r*.06,r*.25,'#ff5a2a',.8);g.globalCompositeOperation='source-over'}
    wing(1)},
  titan(g,m,r,T,o){const pu=.5+Math.sin(T*2.2)*.5,rc='#7fc8ff',sw=o.mv*Math.sin(o.ph)*.2;
    for(let i=0;i<4;i++){const a=T*.9+i*1.57,x=Math.cos(a)*r*1.25,y=-r*.6+Math.sin(a)*r*.3+Math.sin(T*2+i)*r*.08;if(Math.sin(a)>0)continue;g.fillStyle=stoneG(g,x,y,r*.18,o.base);g.beginPath();g.roundRect(x-r*.12,y-r*.1,r*.24,r*.2,r*.05);g.fill()}
    for(const sd of[-1,1]){g.fillStyle=stoneG(g,sd*r*.3,r*.45,r*.3,o.base);g.beginPath();g.roundRect(sd*r*.32-r*.2,r*.15-Math.max(0,o.st*sd)*r*.1,r*.4,r*.62,r*.1);g.fill()}
    g.save();g.translate(-r*.78,-r*.5);g.rotate(sw);g.fillStyle=stoneG(g,0,r*.4,r*.4,o.base);g.beginPath();g.roundRect(-r*.25,0,r*.5,r*.8,r*.15);g.fill();g.restore();
    g.fillStyle=stoneG(g,0,-r*.4,r*1.1,o.base);g.beginPath();g.moveTo(-r*.8,-r*.95);g.lineTo(r*.8,-r*.95);g.lineTo(r*.6,r*.25);g.lineTo(-r*.6,r*.25);g.closePath();g.fill();g.strokeStyle=o.OL;g.lineWidth=2;g.stroke();
    g.strokeStyle='rgba(30,25,20,.5)';g.lineWidth=1.5;g.beginPath();g.moveTo(-r*.8,-r*.5);g.lineTo(r*.75,-r*.55);g.moveTo(-r*.2,-r*.95);g.lineTo(-r*.25,r*.25);g.stroke();
    g.strokeStyle=rc;g.lineWidth=2.4;g.globalAlpha=.5+pu*.5;g.beginPath();g.arc(0,-r*.35,r*.25,0,7);g.moveTo(0,-r*.6);g.lineTo(0,-r*.1);g.moveTo(-r*.25,-r*.35);g.lineTo(r*.25,-r*.35);g.stroke();g.globalAlpha=1;
    if(o.hiq){g.globalCompositeOperation='lighter';gGlow(g,0,-r*.35,r*(.7+pu*.3),rc,.55);g.globalCompositeOperation='source-over'}
    const hx=r*.1,hy=-r*1.2;g.fillStyle=stoneG(g,hx,hy,r*.4,o.base);g.beginPath();g.roundRect(hx-r*.32,hy-r*.3,r*.64,r*.5,r*.1);g.fill();g.stroke();
    g.fillStyle=rc;g.fillRect(hx-r*.05,hy-r*.12,r*.14,r*.08);g.fillRect(hx+r*.15,hy-r*.12,r*.14,r*.08);if(o.hiq){g.globalCompositeOperation='lighter';gGlow(g,hx+r*.12,hy-r*.08,r*.4,rc,.9);g.globalCompositeOperation='source-over'}
    g.save();g.translate(r*.78+o.lunge*.4,-r*.5);g.rotate(-sw-o.swing*1.5);g.fillStyle=stoneG(g,0,r*.4,r*.45,o.base);g.beginPath();g.roundRect(-r*.27,0,r*.54,r*.85,r*.15);g.fill();g.strokeStyle=o.OL;g.stroke();g.restore();
    for(let i=0;i<4;i++){const a=T*.9+i*1.57,x=Math.cos(a)*r*1.25,y=-r*.6+Math.sin(a)*r*.3+Math.sin(T*2+i)*r*.08;if(Math.sin(a)<=0)continue;g.fillStyle=stoneG(g,x,y,r*.18,o.base);g.beginPath();g.roundRect(x-r*.12,y-r*.1,r*.24,r*.2,r*.05);g.fill()}}};
// Painted camp sprites: assets/monsters/<key>.webp, 384×384, transparent, facing screen-right,
// soles on the pixel row 16px above the bottom edge (y=368). s is the square's world size,
// chosen so a pack stays readable, buffs and the golem fill a clearing, and the bosses dwarf a hero.
// ground is how far below the hitbox centre that sole line sits, in radii.
const MON_FIT={wolf:{s:48,ground:.62,top:67},raptor:{s:64,ground:.64,top:54},golem:{s:122,ground:.6,top:54},
  brute:{s:148,ground:.6,top:54},sentinel:{s:154,ground:.58,top:54},drake:{s:224,ground:.5,top:85,hover:1},titan:{s:240,ground:.56,top:54}};
const MON_ART={sprites:{},url(key){return `assets/monsters/${key}.webp`}};
function monArtReady(key){const img=MON_ART.sprites[key];return img&&img.complete&&img.naturalWidth>0?img:null}
function preloadMonsterArt(){
  if(typeof Image!=='function'||typeof MON==='undefined')return;
  for(const key in MON){if(MON[key].feat)continue; // guardians are drawn from assets/features/<feat>.webp
    let img;try{img=new Image()}catch(e){return}if(!img)return;
    img.decoding='async';img.onload=()=>{if(img.naturalWidth)MON_ART.sprites[key]=img};img.onerror=()=>{};
    try{img.src=MON_ART.url(key)}catch(e){return}}}
preloadMonsterArt();
function drawPaintedMonster(m){
  const img=monArtReady(m.MK);if(!img)return false;
  const g=cx,hiq=gHi(),r=m.r,lf=gLift(m),T=G.T,M=m.M,reduce=motionReduce(),fit=MON_FIT[m.MK]||{s:Math.max(56,r*4.4),ground:.6,top:54};
  const face=(m._fx||1)<0?-1:1,mv=m.mv?1:0,ph=T*(M.boss?5:9)+(m.hx||0);
  const bob=reduce?0:Math.abs(Math.cos(ph))*(M.boss?1.4:2.1)*mv;
  const breathe=reduce?0:Math.sin(T*(M.boss?1.6:2.5)+(m.hx||0))*(1-mv*.65);
  const aa=Math.max(0,1-(T-(m._atkT??-9))/.35),lunge=aa>0?Math.sin((1-aa)*Math.PI)*r*.35:0,fl=hitE(m,.12);
  const hover=!reduce&&fit.hover?4+Math.sin(T*1.5)*3.2:(M.boss&&!reduce?Math.sin(T*1.35)*1.3:0);
  const S=fit.s,sole=368/384,groundY=r*fit.ground,ga=g.globalAlpha;
  const col=M.buff==='blue'||m.MK==='titan'?'#7ec8ff':M.buff==='red'||m.MK==='drake'?'#ff7a4a':m.col;
  const sh=1-Math.min(.35,hover/28);
  if(!m._corpse)gShadow(g,m.x,m.y+groundY+2,S*(M.boss?.4:.34)*sh,Math.max(5,S*.075)*sh,ga);
  if((M.buff||M.boss)&&!m._corpse){const pu=.7+Math.sin(T*2.5+(m.hx||0))*.3,ring=S*(M.boss?.46:.4);
    if(hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,m.x,m.y-S*.12,ring*1.15,col,.42*pu*ga);g.restore()}
    g.save();g.translate(m.x,m.y+groundY);g.scale(1,.4);g.rotate(T*(M.boss?.28:.5));g.strokeStyle=gRgba(col,.7);g.lineWidth=M.boss?4:2.6;
    g.beginPath();g.arc(0,0,ring,0,7);g.stroke();g.globalAlpha=ga*.45;g.beginPath();g.arc(0,0,ring*1.18,0,7);g.stroke();g.restore();g.globalAlpha=ga}
  const kb=fl*r*.22;g.save();g.translate(m.x+face*lunge+kb*(m._hdx||0),m.y+groundY-bob-hover-lf+kb*.4*(m._hdy||0));g.scale(face,1);
  g.scale(1+breathe*.018+fl*.05,1+breathe*.04-fl*.045);
  const E=hiq?spriteEdge(img):null;if(E){const k=S/E.N,o=E.p*k;g.globalAlpha=ga*.55;g.drawImage(E.o,-S/2-o,-S*sole-o,S+o*2,S+o*2);g.globalAlpha=ga}
  g.drawImage(img,-S/2,-S*sole,S,S);
  if(fl>0){g.globalCompositeOperation='lighter';g.globalAlpha=ga*Math.min(1,fl*.88);g.drawImage(img,-S/2,-S*sole,S,S)}
  g.restore();g.globalAlpha=ga;
  const visualTop=groundY-S*(sole-(fit.top||54)/384);
  if(m._corpse)return true;
  if(m.hp<m.maxHp||M.boss)bar(m.x,m.y+visualTop-12-lf,M.boss?104:44,M.boss?7:5,m.hp/m.maxHp,M.boss?'#ffb347':'#e8c46a');
  if(M.boss||M.buff)txt(M.n,m.x,m.y+visualTop-26-lf,M.boss?15:13,'#f3ead8');
  return true}
// Extra paint on the code-drawn monsters, used until a WebP is present.
const MONEXTRA={
  wolf(g,r,o){g.strokeStyle='rgba(255,244,220,.28)';g.lineWidth=1.1;for(let i=0;i<4;i++){g.beginPath();g.moveTo(-r*.35+i*r*.2,-r*.15);g.lineTo(-r*.22+i*r*.2,-r*.42);g.stroke()}
    if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,r*1.15,-r*.35,r*.32,'#ffe27a',.55);g.restore()}},
  raptor(g,r,o){g.fillStyle='rgba(255,220,120,.35)';g.beginPath();g.ellipse(-r*.05,-r*.35,r*.28,r*.1,-.4,0,7);g.fill();
    if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,r*.9,-r*.6,r*.28,'#ffd27a',.4);g.restore()}},
  golem(g,r,o){g.fillStyle='rgba(90,150,70,.35)';g.beginPath();g.ellipse(-r*.05,-r*.55,r*.22,r*.08,0,0,7);g.fill()},
  brute(g,r,o,T){g.strokeStyle='rgba(40,12,8,.45)';g.lineWidth=1.4;g.beginPath();g.moveTo(-r*.2,-r*.15);g.lineTo(r*.15,r*.05);g.moveTo(r*.05,-r*.35);g.lineTo(r*.3,-r*.05);g.stroke();
    if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,0,-r*.2,r*.9,'#ff6a4a',.22+Math.sin(T*3)*.08);g.restore()}},
  sentinel(g,r,o,T){if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,0,-r*.35,r*(.85+Math.sin(T*3)*.1),'#9fdcff',.55);g.restore()}},
  drake(g,r,o,T){g.fillStyle='rgba(255,200,80,.25)';g.beginPath();g.ellipse(r*.1,r*.05,r*.4,r*.16,0,0,7);g.fill();
    if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,0,-r*.1,r*1.3,'#ffb04a',.2+Math.sin(T*2)*.08);g.restore()}},
  titan(g,r,o,T){if(o.hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,0,-r*.4,r*1.15,'#9fd4ff',.28+Math.sin(T*2)*.1);g.restore()}}};
const _drawMonster=drawMonster;
drawMonster=function(m){if(drawPaintedMonster(m))return;const D=MONDRAW[m.MK];if(!D)return _drawMonster(m);const g=cx,hiq=gHi(),r=m.r,lf=gLift(m),T=G.T,M=m.M;
  const aa=Math.max(0,1-(G.T-(m._atkT??-9))/.35),ap=1-aa,fl=hitE(m,.12),tint=fl>0?k=>shade(k,fl*.7):k=>k,mv=m.mv?1:0,ph=T*(M.boss?5:9)+m.hx,f=m._fx||1;
  const o={hiq,mv,ph,st:Math.sin(ph)*mv,tint,fl,lunge:aa>0?Math.sin(ap*Math.PI)*r*.45:0,bite:aa>0?Math.sin(ap*Math.PI):0,swing:aa>0?Math.sin(ap*Math.PI):0,
    base:tint(gHex(m.col)),lt:tint(shade(gHex(m.col),.3)),md:tint(gHex(m.col)),dk:tint(shade(gHex(m.col),-.45)),OL:'rgba(12,8,5,.75)',rune:m.MK==='golem'?'#7fe0b0':null};
  gShadow(g,m.x,m.y+r*.75,r*1.35,r*.5);
  if(M.buff||M.boss){const pu=.7+Math.sin(T*2.5+m.hx)*.3;if(hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,m.x,m.y-r*.2,r*2.4,m.col,.35*pu);g.restore()}
    g.save();g.translate(m.x,m.y+r*.75);g.scale(1,.4);g.rotate(T*.6);g.strokeStyle=gRgba(m.col,.55);g.lineWidth=3;g.setLineDash([r*.5,r*.3]);g.beginPath();g.arc(0,0,r*1.45,0,7);g.stroke();g.setLineDash([]);g.restore();
    if(hiq&&Math.random()<(M.boss?.35:.18)&&onCam(m.x,m.y))FX.embers(m.x,m.y-r*.3,M.buff==='blue'||m.MK==='titan'?'#9fdcff':'#ff9d4a',1,r*1.4)}
  g.save();g.translate(m.x,m.y-lf-(M.boss?Math.sin(T*1.6)*1.5:0));g.scale(f<0?-1:1,1);const br=1+Math.sin(T*(M.boss?1.8:3)+m.hx)*.025;g.scale(1+fl*.08,br-fl*.07);D(g,m,r,T,o);if(MONEXTRA[m.MK])MONEXTRA[m.MK](g,r,o,T);g.restore();
  if(m.hp<m.maxHp||M.boss)bar(m.x,m.y-r*(M.boss?2.3:1.6)-lf,M.boss?96:42,M.boss?7:5,m.hp/m.maxHp,M.boss?'#ffb347':'#e8c46a');
  if(M.boss||M.buff)txt(M.n,m.x,m.y-r*(M.boss?2.3:1.6)-lf-14,13,'#f3ead8')};

// ---------- towers and cores: crystal obelisks on stepped stone, energy rings, attack beams ----------
drawTower=function(u){const g=cx,hiq=gHi(),me=G.me,big=u.core?1.48:1,c=TC[u.team],x=u.x,y=u.y,T=G.T,hp=u.hp/u.maxHp,fire=Math.max(0,1-(T-(u._atkT??-9))/.28),fl=hitE(u,.1);
  gShadow(g,x,y+18,50*big,16*big);
  if(me&&!me.dead&&u.team!==me.team&&dist(me,u)<u.rng+160){const near=dist(me,u)<u.rng+me.r;g.save();g.strokeStyle=gRgba(c,near?.75:.4);g.lineWidth=near?3:2;g.setLineDash([12,9]);g.lineDashOffset=-T*30;circ(x,y,u.rng);g.stroke();g.setLineDash([]);
    if(near){g.fillStyle=gRgba(c,.07+Math.sin(T*6)*.03);circ(x,y,u.rng);g.fill()}g.restore()}
  g.save();g.translate(x,y+16);g.scale(1,.4);g.rotate(T*(.35+fire*1.6));g.strokeStyle=gRgba(c,.8);g.lineWidth=2.4;g.beginPath();g.arc(0,0,36*big,0,7);g.stroke();
  g.globalAlpha=.4;g.beginPath();g.arc(0,0,50*big,0,7);g.stroke();for(let i=0;i<6;i++){g.rotate(Math.PI/3);g.fillStyle=gRgba(c,.85);g.fillRect(34*big,-2.2,8,4.4)}g.restore();g.globalAlpha=1;
  const steps=[[58,11,'#3a3228'],[46,8,'#6a5d4e'],[34,6,'#b3a48e']];
  for(const[rx,ry,col] of steps){g.fillStyle=col;g.beginPath();g.ellipse(x,y+16,rx*big*.82,ry*big,0,0,7);g.fill();g.fillStyle='rgba(255,248,236,.14)';g.beginPath();g.ellipse(x-rx*big*.2,y+14,rx*big*.28,ry*big*.4,0,0,7);g.fill()}
  g.fillStyle='rgba(70,130,58,.5)';g.beginPath();g.ellipse(x-18*big,y+15,11*big,4*big,-.2,0,7);g.fill();
  const h=86*big,top=y-h+16,hw=15*big;
  const sg=g.createLinearGradient(x-hw,top,x+hw,y);sg.addColorStop(0,fl>.2?'#f4ecdc':'#e6dcc8');sg.addColorStop(.4,'#8d7d68');sg.addColorStop(1,'#332c24');g.fillStyle=sg;
  g.beginPath();g.moveTo(x,top-8);g.lineTo(x+hw+2,top+22);g.lineTo(x+hw*.72,y+6);g.lineTo(x-hw*.72,y+6);g.lineTo(x-hw-2,top+22);g.closePath();g.fill();
  g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.moveTo(x,top-8);g.lineTo(x-hw-2,top+22);g.lineTo(x-hw*.4,y+4);g.lineTo(x,y);g.closePath();g.fill();
  if(hp<.7){g.strokeStyle='rgba(16,10,8,.75)';g.lineWidth=1.5;g.beginPath();g.moveTo(x+hw*.35,top+18);g.lineTo(x+hw*.05,top+h*.4);g.lineTo(x+hw*.4,y-8);if(hp<.4){g.moveTo(x-hw*.4,top+h*.35);g.lineTo(x-hw*.1,y-4)}g.stroke()}
  const cy=top+30-Math.sin(T*2.2+x)*2,pu=1+Math.sin(T*3.2+x)*.07+fire*.4;
  if(hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,x,cy,32*big*pu,c,.8+fire*.25);if(fire>0)gGlow(g,x,cy,64*big*fire,'#fff',fire*.45);g.restore()}
  g.save();g.translate(x,cy);g.scale(1,.42);g.rotate(T*(1.3+fire*4));g.strokeStyle=gRgba(c,.9);g.lineWidth=2;g.beginPath();g.arc(0,0,20*big,0,7);g.stroke();g.restore();
  g.save();g.translate(x,cy);const cg=g.createLinearGradient(-8*big,-18*big,8*big,16*big);cg.addColorStop(0,'#fff');cg.addColorStop(.38,shade(gHex(c),.5));cg.addColorStop(1,shade(gHex(c),-.28));g.fillStyle=cg;g.scale(pu,pu);
  g.beginPath();g.moveTo(0,-18*big);g.lineTo(10*big,0);g.lineTo(0,15*big);g.lineTo(-10*big,0);g.closePath();g.fill();g.fillStyle='rgba(255,255,255,.72)';g.beginPath();g.moveTo(0,-18*big);g.lineTo(-3.2*big,0);g.lineTo(0,2*big);g.closePath();g.fill();g.restore();
  if(u.core){for(let i=0;i<3;i++){const a=T*1.3+i*2.09,ox=Math.cos(a)*28*big,oy=Math.sin(a)*10*big;g.fillStyle=Math.sin(a)>0?shade(gHex(c),.45):shade(gHex(c),-.15);g.beginPath();g.moveTo(x+ox,cy+oy-8);g.lineTo(x+ox+4,cy+oy);g.lineTo(x+ox,cy+oy+8);g.lineTo(x+ox-4,cy+oy);g.fill()}}
  if(u._beam&&T-u._beam.t<.14){const a=1-(T-u._beam.t)/.14;g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.lineCap='round';g.strokeStyle=c;g.lineWidth=7*a+2;g.beginPath();g.moveTo(x,cy);g.lineTo(u._beam.x,u._beam.y);g.stroke();g.strokeStyle='#fff';g.lineWidth=2;g.stroke();g.restore();g.globalAlpha=1}
  if(guarded(u)){g.save();g.strokeStyle='rgba(200,230,255,.55)';g.fillStyle='rgba(160,210,255,.08)';g.lineWidth=2;g.beginPath();for(let i=0;i<=6;i++){const a=i/6*6.283+T*.4,R=u.r+18;g.lineTo(x+Math.cos(a)*R,y-18+Math.sin(a)*R*.85)}g.fill();g.stroke();g.restore()}
  if(hiq&&onCam(x,y)){if(hp<.5&&Math.random()<(hp<.25?.5:.22))FX.smoke(x+(Math.random()-.5)*24*big,top+8,1,'#2a2420',8);if(hp<.25&&Math.random()<.4)FX.embers(x+(Math.random()-.5)*20*big,y-10,'#ff8a3a',1,10)}
  if(hp<.25){g.save();g.globalCompositeOperation='lighter';const ff=.6+Math.random()*.4;gGlow(g,x-12*big,y-8,16*ff,'#ff8a3a',.7);gGlow(g,x+14*big,top+20,12*ff,'#ffb04a',.55);g.restore()}
  bar(x,top-18,u.core?104:84,8,hp,c)};
drawCrate=function(c){const C=CRATES[c.type],sh=G.T-c.hitT<.15?(Math.random()-.5)*3:0,x=c.x+sh,y=c.y,g=cx,hiq=gHi();
  gShadow(g,x,y+16,22,8);if(hiq)gGlow(g,x,y-4,34,C.col,.32);
  const body=g.createLinearGradient(x-16,y-16,x+16,y+16);body.addColorStop(0,'#c8965c');body.addColorStop(.55,'#8a5a32');body.addColorStop(1,'#4e3018');
  g.fillStyle=body;g.beginPath();g.roundRect(x-16,y-12,32,28,3);g.fill();
  g.fillStyle='#b78448';g.beginPath();g.roundRect(x-17,y-18,34,10,3);g.fill();g.fillStyle='rgba(255,236,200,.28)';g.fillRect(x-14,y-17,12,2);
  g.fillStyle='#3e3a34';g.fillRect(x-16,y-4,32,3.5);g.fillRect(x-16,y+6,32,3.5);g.fillStyle='#c5ced8';g.fillRect(x-16,y-4,32,1);g.fillRect(x-16,y+6,32,1);
  g.strokeStyle='#d5dbe3';g.lineWidth=1.3;g.strokeRect(x-14,y-10,7,7);g.strokeRect(x+7,y-10,7,7);
  g.fillStyle=C.col;g.beginPath();g.arc(x,y+2,4.2,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x-1,y+1,1.4,0,7);g.fill();
  const bob=Math.sin(G.T*3+x)*2.2;if(hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,x,y-30+bob,12,C.col,.75);g.restore()}
  g.fillStyle=C.col;g.beginPath();g.moveTo(x,y-36+bob);g.lineTo(x+4,y-30+bob);g.lineTo(x,y-26+bob);g.lineTo(x-4,y-30+bob);g.fill();
  for(let i=0;i<3;i++){g.fillStyle=i<c.hp?C.col:'rgba(0,0,0,.45)';g.beginPath();g.roundRect(x-12+i*8,y+18,6,3,1);g.fill()}};
function drawRubble(u){const g=cx,c=TC[u.team],x=u.x,y=u.y,big=u.core?1.35:1,rn=mkRnd((x*7+y)|0||3);gShadow(g,x+6,y+16,52*big,18*big,.8);
  g.fillStyle='#2f2820';g.beginPath();g.ellipse(x,y+14,34*big,12*big,0,0,7);g.fill();
  for(let i=0;i<9;i++){const a=rn()*6.283,d=rn()*30*big,bx=x+Math.cos(a)*d,by=y+10+Math.sin(a)*d*.4,s=5+rn()*9;g.fillStyle=['#6d5d4c','#5a4c3e','#8a7964'][i%3];g.beginPath();g.moveTo(bx-s,by);g.lineTo(bx-s*.4,by-s*.8);g.lineTo(bx+s*.6,by-s*.6);g.lineTo(bx+s,by);g.closePath();g.fill()}
  g.fillStyle='#4d4237';g.beginPath();g.moveTo(x-16*big,y+12);g.lineTo(x-14*big,y-14*big);g.lineTo(x-4,y-22*big);g.lineTo(x+4,y-8);g.lineTo(x+12*big,y-16*big);g.lineTo(x+16*big,y+12);g.closePath();g.fill();
  g.fillStyle=gRgba(c,.35);g.beginPath();g.moveTo(x+2,y+6);g.lineTo(x+6,y-2);g.lineTo(x+10,y+6);g.fill();
  if(gHi()&&Math.random()<.04&&onCam(x,y))FX.smoke(x,y-10,1,'#3a3430',7)}

// ---------- health bars: rounded, gradient fill, a trailing "damage taken" segment, shield and tick marks ----------
heroBar=function(h,y,ally){const g=cx,w=58,x=h.x-w/2,bh=7,tot=Math.max(h.maxHp,h.maxHp+Math.max(0,h.sh)),hpW=w*Math.max(0,h.hp)/tot,shW=w*Math.max(0,h.sh)/tot,hpR=Math.max(0,h.hp/h.maxHp);
  if(h._lag==null||h._lag<h.hp)h._lag=h.hp;else if(G.T-(h.hitT??-9)>.35)h._lag=Math.max(h.hp,h._lag-h.maxHp*.7*GFX.dt);const lagW=w*Math.max(0,h._lag)/tot;
  g.fillStyle='rgba(8,6,4,.78)';g.beginPath();g.roundRect(x-2,y-2,w+4,bh+4,4);g.fill();
  if(lagW>hpW){g.fillStyle='#ffe6a8';g.fillRect(x+hpW,y,lagW-hpW,bh)}
  const col=ally?(h===G.me?['#fff0a0','#ffcf3a','#c8901a']:['#b6f5c6','#5fd884','#2f9a52']):['#ffb6bd','#ff5a6a','#b8243a'],gr=g.createLinearGradient(0,y,0,y+bh);gr.addColorStop(0,col[0]);gr.addColorStop(.45,col[1]);gr.addColorStop(1,col[2]);
  g.fillStyle=gr;g.beginPath();g.roundRect(x,y,Math.max(0,hpW),bh,2);g.fill();
  if(shW>0){g.fillStyle='#eaf6ff';g.fillRect(x+hpW,y,Math.min(shW,w-hpW),bh);g.fillStyle='rgba(150,200,240,.6)';g.fillRect(x+hpW,y+bh-2,Math.min(shW,w-hpW),2)}
  const per=w*100/tot;if(per>2.2){g.fillStyle='rgba(0,0,0,.5)';for(let i=1;per*i<w-.5;i++)g.fillRect(x+per*i,y,i%10?.8:1.6,i%10?3:bh)}
  g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x+1,y+1,Math.max(0,hpW-2),1.2);
  if(hpR<.25&&ally){g.strokeStyle='rgba(255,80,80,'+(.5+Math.sin(G.T*10)*.5)+')';g.lineWidth=1.5;g.beginPath();g.roundRect(x-2,y-2,w+4,bh+4,4);g.stroke()}};
bar=function(x,y,w,h,v,c){const g=cx;v=Math.max(0,Math.min(1,v));g.fillStyle='rgba(8,6,4,.72)';g.beginPath();g.roundRect(x-w/2-1.5,y-1.5,w+3,h+3,Math.min(3,h/2+1.5));g.fill();
  const k=gHex(c),gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,shade(k,.45));gr.addColorStop(.5,k);gr.addColorStop(1,shade(k,-.35));g.fillStyle=gr;g.fillRect(x-w/2,y,w*v,h);
  if(h>=4){g.fillStyle='rgba(255,255,255,.3)';g.fillRect(x-w/2,y,w*v,1)}};

// ---------- effects: damage numbers that pop, crescent slashes, shockwaves, forked lightning ----------
const _drawFx=drawFx;
drawFx=function(f,a){const g=cx,hiq=gHi(),p=1-a;
  if(f.k==='num'){const s=a>.8?1+(a-.8)/.2*.7:1,sz=(f.sz||16)*s,y=f.y-gEase(p)*38,x=f.x+(f.dx||(f.dx=(Math.random()-.5)*16))*p;g.globalAlpha=Math.min(1,a*2.2);
    g.font=`800 ${sz}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.strokeStyle='rgba(10,6,4,.85)';g.lineWidth=3.5;g.strokeText(f.txt,x,y);g.fillStyle=f.col;g.fillText(f.txt,x,y);return}
  if(!hiq)return _drawFx(f,a);
  if(f.k==='slash'||f.k==='bigslash'){const big=f.k==='bigslash',r=f.r||22,span=big?1.9:1.35,s0=f.a-span/2-.5+gEase(p)*1.0,th=big?18:9;g.save();g.globalCompositeOperation='lighter';g.globalAlpha=Math.min(1,a*1.6);
    const gr=g.createRadialGradient(f.x,f.y,Math.max(1,r-th),f.x,f.y,r+th*.4);gr.addColorStop(0,gRgba(f.col,0));gr.addColorStop(.6,gRgba(f.col,.75));gr.addColorStop(.9,'rgba(255,255,255,.95)');gr.addColorStop(1,gRgba(f.col,0));g.fillStyle=gr;
    g.beginPath();g.arc(f.x,f.y,r+th*.4,s0,s0+span);g.arc(f.x,f.y,Math.max(1,r-th),s0+span,s0,true);g.closePath();g.fill();if(big)gGlow(g,f.x+Math.cos(f.a)*r,f.y+Math.sin(f.a)*r,r*.8,f.col,a*.6);g.restore();return}
  if(f.k==='ring'){const e=gEase(p),R=f.r*(.75+e*.4);g.save();g.globalAlpha=a;g.strokeStyle=f.col;g.lineWidth=2+7*a;g.beginPath();g.arc(f.x,f.y,R,0,7);g.stroke();g.globalCompositeOperation='lighter';g.globalAlpha=a*.5;g.strokeStyle='#fff';g.lineWidth=2*a;g.stroke();g.globalAlpha=a*.12;g.fillStyle=f.col;g.fill();g.restore();return}
  if(f.k==='bolt'){const rn=mkRnd((f.x*13+f.y*7|0)+((G.T*20)|0));g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.lineJoin='round';const pts=[[f.x+10,f.y-150]];for(let i=1;i<7;i++)pts.push([f.x+(rn()-.5)*28*(1-i/7),f.y-150+i*25]);pts.push([f.x,f.y]);
    for(const[wd,c]of[[9,'rgba(160,190,255,.35)'],[4,'#fff7a8'],[1.5,'#ffffff']]){g.strokeStyle=c;g.lineWidth=wd;g.beginPath();pts.forEach(([X,Y],i)=>i?g.lineTo(X,Y):g.moveTo(X,Y));g.stroke()}gGlow(g,f.x,f.y,50,'#fff7a8',a*.8);g.restore();return}
  if(f.k==='lvl'&&!f.h.dead){g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.strokeStyle='#ffcf5a';g.lineWidth=3;g.beginPath();g.ellipse(f.h.x,f.h.y+f.h.r*.7,f.h.r+8+p*44,(f.h.r+8+p*44)*.45,0,0,7);g.stroke();gGlow(g,f.h.x,f.h.y-10,f.h.r*3,'#ffcf5a',a*.4);g.restore();return}
  if(f.k==='cross'){const R=26*(1.2-a*.2);g.save();g.globalCompositeOperation='lighter';g.globalAlpha=a;g.lineCap='round';g.strokeStyle=f.col;g.lineWidth=9;g.beginPath();g.moveTo(f.x-R,f.y-R);g.lineTo(f.x+R,f.y+R);g.moveTo(f.x+R,f.y-R);g.lineTo(f.x-R,f.y+R);g.stroke();g.strokeStyle='#fff';g.lineWidth=3;g.stroke();gGlow(g,f.x,f.y,R*1.5,f.col,a*.6);g.restore();return}
  return _drawFx(f,a)};

// ---------- screen shake: smooth trauma instead of random jitter ----------
shakeOff=function(){const s=G.shk;if(!s)return[0,0];const t=performance.now()/1000;return[(Math.sin(t*67)+Math.sin(t*41.3)*.6)*s*.38,(Math.cos(t*59)+Math.sin(t*33.7)*.6)*s*.38]};

// ---------- per-unit visual state: facing, attack timing, deaths, respawns, level-ups, teleports, afterimages ----------
// GFX.onAtk, onDie and onHurt are also called by the online client, which gets these moments from the server
GFX.onAtk=(u,t)=>{u._atkT=G.T;if(t){const d=t.x-u.x;if(Math.abs(d)>2)u._fx=d<0?-1:1}
  if(u.kind==='tower'){const big=u.core?1.48:1;if(t)u._beam={x:t.x,y:t.y-(t.r||0)*.35,t:G.T};if(gHi()&&onCam(u.x,u.y))FX.flash(u.x,u.y-70*big,TC[u.team],48*big,.2)}};
{const _ta=tryAttack;tryAttack=function(u,t){const before=u.atkCd;const r=_ta(u,t);if(r&&before<=0&&u.atkCd>0)GFX.onAtk(u,t);return r}}
HOOK.update.push(dt=>{const hiq=gHi();
  for(const u of G.units){const k=u.kind;if(k==='crate'||k==='ward')continue;
    const s=GFX.seen.get(u);if(!s){GFX.seen.set(u,{x:u.x,y:u.y,dead:u.dead,lv:u.lv,rec:u.recallT||0});continue}
    const dx=u.x-s.x,dy=u.y-s.y,d=Math.hypot(dx,dy);
    if((k==='minion'||k==='monster')&&d>.5&&G.T-(u._atkT??-9)>.4&&Math.abs(dx)>.3)u._fx=dx<0?-1:1;
    if(k==='hero'){
      if(s.dead&&!u.dead){u._spawn=1;if(onCam(u.x,u.y,300)){FX.beam(u.x,u.y+u.r*.6,TC[u.team],34,1.1);FX.ring(u.x,u.y+u.r*.7,TC[u.team],90,6,.6);FX.motes(u.x,u.y,TC[u.team],14,40,70)}}
      else if(!u.dead&&d>140&&onCam(u.x,u.y,300)){FX.flash(s.x,s.y,u.col,40,.25);FX.flash(u.x,u.y,u.col,46,.3);FX.motes(u.x,u.y,shade(gHex(u.col),.4),10,30,50);FX.ring(u.x,u.y+u.r*.7,u.col,60,4,.35)}
      else if(!u.dead&&hiq&&(u.dashT>0||d>u.r*.9)&&d>2&&GFX.after.length<40&&onCam(u.x,u.y))GFX.after.push({s:Object.assign(Object.create(u),{x:u.x,y:u.y,_snap:true,hitT:-9,mv:true}),t:.28,T:.28,c:u.col});
      if(!u.dead&&u.lv>s.lv&&onCam(u.x,u.y,200)){FX.beam(u.x,u.y+u.r*.6,'#ffcf5a',28,.9);FX.motes(u.x,u.y,'#ffe27a',16,36,80)}
      if(!u.dead&&u.recallT>0&&hiq&&Math.random()<.5&&onCam(u.x,u.y))FX.motes(u.x+(Math.random()-.5)*30,u.y+u.r*.5,'#9fd8ff',1,10,60);
      if(u._spawn>0)u._spawn=Math.max(0,u._spawn-dt*1.6)}
    s.x=u.x;s.y=u.y;s.dead=u.dead;s.lv=u.lv;s.rec=u.recallT||0}});
GFX.onDie=t=>{if(!onCam(t.x,t.y,200))return;const k=t.kind;
  if(k==='hero'){FX.ring(t.x,t.y+t.r*.7,t.col,80,7,.5);FX.motes(t.x,t.y-t.r,shade(gHex(t.col),.35),22,34,90);FX.flash(t.x,t.y-t.r,t.col,60,.3);FX.smoke(t.x,t.y,4,'#1e1814',12);FX.decal(t.x,t.y+t.r*.6,30,'scorch',9);gPart({k:'mote',x:t.x,y:t.y-t.r,vx:0,vy:-55,c:'#ffffff',s:5,T:1.3})}
  else if(k==='tower'){const big=t.core?1.35:1;FX.flash(t.x,t.y-50*big,'#ffb04a',140*big,.5);FX.ring(t.x,t.y+16,'#ffcf5a',220*big,10,.7);FX.debris(t.x,t.y-40*big,gHi()?26:10);FX.smoke(t.x,t.y-30,14,'#2a2420',22);FX.embers(t.x,t.y-40,'#ff8a3a',20,60);FX.decal(t.x,t.y+14,70*big,'crater',60)}
  else if(k==='minion'){FX.smoke(t.x,t.y,2,'#3a3430',7);FX.motes(t.x,t.y,TC[t.team]||t.col,4,16,40)}
  else if(k==='monster'){FX.smoke(t.x,t.y,t.M&&t.M.boss?12:4,'#2a2420',t.r*.6);FX.motes(t.x,t.y,'#ffe9a8',t.M&&t.M.boss?24:6,t.r,60);if(t.M&&t.M.boss){FX.ring(t.x,t.y+t.r*.6,'#ffcf5a',200,9,.7);FX.flash(t.x,t.y,'#ffcf5a',140,.45);FX.decal(t.x,t.y+t.r*.5,t.r*1.4,'scorch',20)}}};
{const _die=die;die=function(t,src){const was=t.dead;_die(t,src);if(!was&&t.dead)GFX.onDie(t,src)}}
// impacts: sparks on every hit, a ring and a flash on heavy ones, a red edge pulse when the player takes a big hit
GFX.onHurt=(src,t,lost)=>{const me=G.me;if(src&&t){const d=Math.hypot(t.x-src.x,t.y-src.y);if(d>1){t._hdx=(t.x-src.x)/d;t._hdy=(t.y-src.y)/d}}
    if(t===me&&lost>me.maxHp*.06){GFX.hurtT=G.T;GFX.hurtA=Math.min(1,lost/(me.maxHp*.25));if(lost>me.maxHp*.14)shake(3)}
    if(onCam(t.x,t.y,60)){const c=src&&src.col?gHex(src.col):'#ffffff',dir=src?Math.atan2(t.y-src.y,t.x-src.x):null,ix=t.x-(src?Math.cos(dir)*t.r*.5:0),iy=t.y-t.r*.4-(src?Math.sin(dir)*t.r*.5:0),heavy=lost>t.maxHp*.08;
      FX.sparks(ix,iy,shade(c,.35),t.kind==='minion'?2:heavy?9:4,heavy?260:170,dir);if(heavy&&gHi()){FX.flash(ix,iy,c,30+t.r,.16);if(t.kind!=='minion')FX.ring(t.x,t.y+t.r*.6,c,40+t.r*1.4,4,.3)}
      if(src&&src.kind==='tower')FX.flash(t.x,t.y-t.r*.4,TC[src.team],40,.2)}};
{const _hurt=hurt;hurt=function(src,t,a,atk){const ok=t&&!t.dead&&t.kind!=='ward'&&t.kind!=='crate',hp0=ok?t.hp+(t.sh||0):0;const r=_hurt(src,t,a,atk);
  if(ok&&a>0)GFX.onHurt(src,t,hp0-(t.hp+Math.max(0,t.sh||0)));return r}}

// ---------- world layers drawn under the units: ground decals, rubble, fountains, river glints, afterimages ----------
const GLINTS=(()=>{const rn=mkRnd(321),out=[];for(let i=0;i<260;i++){const t=rn(),p=t*W,bx=p+Math.sin(t*12)*40,by=p-Math.sin(t*12)*40,o=(rn()-.5)*190;out.push([bx+o*.707,by+o*.707,rn()*6.283,.6+rn()*1.2])}return out})();
const causticTile=(()=>{const s=document.createElement('canvas');s.width=s.height=128;const g=s.getContext('2d'),rn=mkRnd(17);
  for(let i=0;i<16;i++){const x=rn()*128,y=rn()*128,rx=7+rn()*14;const gr=g.createRadialGradient(x,y,0,x,y,rx);gr.addColorStop(0,'rgba(230,255,252,.95)');gr.addColorStop(1,'rgba(230,255,252,0)');g.fillStyle=gr;g.beginPath();g.ellipse(x,y,rx,2+rn()*3.5,rn()*3,0,7);g.fill()}return s})();
HOOK.ground.push((L,R,Tp,B)=>{const n=performance.now();GFX.dt=Math.min(.05,(n-GFX.last)/1000)||1/60;GFX.last=n;const g=cx,T=G.T,hiq=gHi();
  for(const d of GFX.decals){if(d.x<L-d.r||d.x>R+d.r||d.y<Tp-d.r||d.y>B+d.r)continue;const a=Math.min(1,d.t/(d.T*.4));g.save();g.globalAlpha=a*.75;
    const gr=g.createRadialGradient(d.x,d.y,1,d.x,d.y,d.r);gr.addColorStop(0,'rgba(10,6,4,.85)');gr.addColorStop(.6,'rgba(20,12,8,.5)');gr.addColorStop(1,'rgba(20,12,8,0)');g.fillStyle=gr;g.beginPath();g.ellipse(d.x,d.y,d.r,d.r*.55,0,0,7);g.fill();
    if(d.k==='scorch'&&hiq&&d.t>d.T-3){g.globalCompositeOperation='lighter';g.globalAlpha=(d.t-(d.T-3))/3*.5;g.strokeStyle='#ff8a3a';g.lineWidth=1.5;g.beginPath();g.ellipse(d.x,d.y,d.r*.6,d.r*.33,0,0,7);g.stroke()}g.restore()}
  for(const u of G.units)if(u.kind==='tower'&&u.dead&&u.x>L&&u.x<R&&u.y>Tp&&u.y<B)drawRubble(u);
    if(ENV.theme!=='snow'&&hiq){g.save();g.globalCompositeOperation='lighter';g.fillStyle='#e8fbff';for(const[x,y,p,s]of GLINTS){if(x<L||x>R||y<Tp||y>B||laneD(x,y)<120||onBridge(x,y))continue;const k=Math.sin(T*1.7*s+p);if(k<.72)continue;const a=(k-.72)*3.2;g.globalAlpha=a*.75;g.save();g.translate(x,y);g.rotate(.7+p);g.fillRect(-4.5*s,-.7,9*s,1.4);g.restore()}g.restore()
    if(typeof traceRiver==='function'){g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.2;g.lineCap='round';g.lineJoin='round';g.lineWidth=188;
      if(!GFX._caustic)GFX._caustic=g.createPattern(causticTile,'repeat');if(GFX._caustic&&GFX._caustic.setTransform)GFX._caustic.setTransform(new DOMMatrix().translate((T*26)%128,(T*18)%128));
      g.strokeStyle=GFX._caustic||'rgba(220,255,250,.3)';traceRiver(g);g.stroke();g.restore()}}
  for(let t=0;t<2;t++){const[x,y]=FOUNT[t];if(x<L-200||x>R+200||y<Tp-200||y>B+200)continue;const c=TC[t];g.save();g.translate(x,y);g.scale(1,.55);g.strokeStyle=gRgba(c,.55);g.lineWidth=3;
    g.rotate(T*.3);g.beginPath();g.arc(0,0,128,0,7);g.stroke();g.setLineDash([18,14]);g.beginPath();g.arc(0,0,146,0,7);g.stroke();g.setLineDash([]);for(let i=0;i<12;i++){g.rotate(Math.PI/6);g.fillStyle=gRgba(c,.7);g.fillRect(132,-3,8,6)}g.restore();
    if(hiq&&Math.random()<.5)FX.motes(x+(Math.random()-.5)*140,y+(Math.random()-.5)*70,shade(gHex(c),.4),1,10,50)}
  for(const r of G.runes)if(r.alive&&r.x>L&&r.x<R&&r.y>Tp&&r.y<B){const c=RUNES[r.type].col;g.save();g.translate(r.x,r.y+14);g.scale(1,.45);g.rotate(-T);g.strokeStyle=gRgba(c,.6);g.lineWidth=2;g.setLineDash([8,6]);g.beginPath();g.arc(0,0,26,0,7);g.stroke();g.restore();if(hiq){g.save();g.globalCompositeOperation='lighter';gGlow(g,r.x,r.y,44,c,.35);g.restore()}}
  for(const a of GFX.after){const s=a.s;if(s.x<L||s.x>R||s.y<Tp||s.y>B)continue;g.save();g.globalAlpha=a.t/a.T*.32;drawHeroSprite(g,s,T);g.restore()}
  g.globalAlpha=1});

// ---------- swirling motes inside ability zones ----------
HOOK.world.push((L,R,Tp,B)=>{if(!gHi())return;for(const f of G.fields){if(f.x<L-f.r||f.x>R+f.r||f.y<Tp-f.r||f.y>B+f.r)continue;if(Math.random()<.6){const a=Math.random()*6.283,d=Math.sqrt(Math.random())*f.r;FX.motes(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d,shade(gHex(f.src.col),.4),1,4,30)}}});

// ---------- drifting cloud shadows ----------
const cloudSpr=(()=>{const s=document.createElement('canvas');s.width=s.height=256;const g=s.getContext('2d'),rn=mkRnd(11);for(let i=0;i<9;i++){const x=60+rn()*136,y=80+rn()*96,r=40+rn()*50,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(0,0,0,.5)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}return s})();
const CLOUDS=[[300,500,1.6],[1400,200,2.1],[2300,1300,1.8],[700,2000,2.4],[1900,2500,1.7],[2700,600,2]];
HOOK.world.push((L,R,Tp,B)=>{if(!gHi()||ENV.theme==='snow')return;const g=cx,span=W+1200;g.save();g.globalAlpha=.16*(1-G.night*.7);
  for(const[x0,y0,s]of CLOUDS){const x=((x0+G.T*14)%span+span)%span-600,y=((y0+G.T*6)%span+span)%span-600,R2=256*s;if(x+R2<L||x-R2>R||y+R2<Tp||y-R2>B)continue;g.drawImage(cloudSpr,x-R2/2,y-R2/2,R2,R2)}g.restore()});

// ---------- lighting: warm and coloured light pools that grow stronger at night; low-health and big-hit edge pulses ----------
HOOK.post.push((vw,vh)=>{const me=G.me,g=cx;if(!me)return;const hiq=gHi(),sc=G.sc,X=x=>(x-G.camX)*sc,Y=y=>(y-G.camY)*sc,on=(x,y,r)=>x>-r&&x<vw+r&&y>-r&&y<vh+r;
  if(hiq){const k=.16+.42*G.night;g.save();g.globalCompositeOperation='lighter';
    const L=(x,y,r,c,a)=>{const sx=X(x),sy=Y(y),R=r*sc;if(on(sx,sy,R))gGlow(g,sx,sy,R,c,a*k)};
    for(const t of[0,1])L(FOUNT[t][0],FOUNT[t][1],260,TC[t],1);
    for(const a of ANIM)L(a.x,a.y,a.k==='flame'?110:90,a.k==='flame'?'#ff9a3a':a.col,a.k==='flame'?1.1:.8);
    for(const u of G.units){if(u.dead)continue;if(u.kind==='tower')L(u.x,u.y-88*(u.core?1.35:1),150,TC[u.team],1);else if(u.kind==='hero'&&(u.castA>0||u.finA>0)&&seeOK(u))L(u.x,u.y,110,u.H.c1,Math.max(u.castA,u.finA||0)*1.2);else if(u.pet==='spirit')L(u.x,u.y-10,90,'#ff9d3a',1)}
    for(const p of G.projs)L(p.x,p.y,p.fin?90:55,p.col,.9);for(const r of G.runes)if(r.alive)L(r.x,r.y,90,RUNES[r.type].col,.8);
    for(const f of G.fields)L(f.x,f.y,f.r*1.1,f.src.col,.5);
    g.restore()}
  if(!me.dead){const lo=me.hp/me.maxHp,hit=Math.max(0,1-(G.T-GFX.hurtT)/.45)*GFX.hurtA,v=Math.max(hit*.55,lo<.3?(.3-lo)/.3*(.35+Math.sin(G.T*6)*.15):0);
    if(v>.01){const gr=g.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.38,vw/2,vh/2,Math.max(vw,vh)*.7);gr.addColorStop(0,'rgba(200,20,20,0)');gr.addColorStop(1,`rgba(200,20,20,${v})`);g.fillStyle=gr;g.fillRect(0,0,vw,vh)}}});

// ---------- the ground: baked light and shade on top of the painted map ----------
{const _pw=paintWorld;paintWorld=function(g){_pw(g);if(g.canvas.width<800)return;g.save();
  // ambient occlusion along the map edge and a warm sun from the north-west
  const e=g.createRadialGradient(W/2,H/2,W*.42,W/2,H/2,W*.75);e.addColorStop(0,'rgba(0,0,0,0)');e.addColorStop(1,'rgba(0,0,0,.45)');g.fillStyle=e;g.fillRect(0,0,W,H);
  const s=g.createLinearGradient(0,0,W,H);s.addColorStop(0,ENV.theme==='snow'?'rgba(220,235,255,.10)':'rgba(255,214,150,.10)');s.addColorStop(.5,'rgba(0,0,0,0)');s.addColorStop(1,'rgba(20,10,40,.14)');g.fillStyle=s;g.fillRect(0,0,W,H);
  // soft shade under tree walls and boulders, light pools in the bases and around the lairs
  for(const r of ROCKS){const gr=g.createRadialGradient(r.x+r.r*.5,r.y+r.r*.8,r.r*.3,r.x+r.r*.5,r.y+r.r*.8,r.r*2.2);gr.addColorStop(0,'rgba(0,0,0,.28)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(r.x-r.r*2,r.y-r.r*1.5,r.r*5,r.r*5)}
  for(let t=0;t<2;t++){const[x,y]=FOUNT[t],gr=g.createRadialGradient(x,y,0,x,y,260);gr.addColorStop(0,'rgba(255,240,200,.14)');gr.addColorStop(1,'rgba(255,240,200,0)');g.fillStyle=gr;g.fillRect(x-260,y-260,520,520)}
  for(const[k,x,y]of CAMPS)if(MON[k].boss){const c=k==='drake'?'255,120,40':'120,200,255',gr=g.createRadialGradient(x,y,0,x,y,220);gr.addColorStop(0,`rgba(${c},.14)`);gr.addColorStop(1,`rgba(${c},0)`);g.fillStyle=gr;g.fillRect(x-220,y-220,440,440)}
  g.restore()}}
paintGround();

// ---------- interface motion: skill-ready pops and message pops ----------
{const was=[1,1,1];let lastMsg='';HOOK.frame.push(()=>{if(!G.running||!G.me)return;for(let i=0;i<3;i++){const b=document.getElementById('b'+i);if(!b)continue;const p=parseFloat(b.style.getPropertyValue('--p'))||0;
    if(was[i]>0&&p===0&&!b.classList.contains('lock')){b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop')}was[i]=p}
  const m=document.getElementById('msg');if(m&&m.textContent!==lastMsg){lastMsg=m.textContent;if(lastMsg&&!/^Respawning/.test(lastMsg)){m.classList.remove('pop');void m.offsetWidth;m.classList.add('pop')}}})}

// Minimap tokens use the painted portrait once it has loaded. The coloured dot underneath stays as the fallback.
{const _mm=drawMinimap;drawMinimap=function(vw,ww,wh){_mm(vw,ww,wh);
  if(typeof heroArtReady!=='function'||!G.me)return;
  const ms=Math.min(150,vw*.2),mx0=vw-ms-10,my0=62,k=ms/W,g=cx,me=G.me;
  for(const u of G.units){if(u.dead||u.kind!=='hero')continue;if(u.team!==me.team&&!u.vis)continue;
    const img=heroArtReady('portraits',u.key);if(!img)continue;
    const X=mx0+u.x*k,Y=my0+u.y*k,rad=u===me?7.5:6;
    g.save();g.beginPath();g.arc(X,Y,rad,0,7);g.clip();
    const iw=img.naturalWidth,ih=img.naturalHeight,side=Math.min(iw,ih*.72);
    g.drawImage(img,(iw-side)/2,ih*.05,side,side,X-rad,Y-rad,rad*2,rad*2);g.restore();
    g.strokeStyle=u===me?'#ffcf5a':TC[u.team];g.lineWidth=u===me?1.7:1.25;g.beginPath();g.arc(X,Y,rad,0,7);g.stroke()}}}
