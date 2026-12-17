// ===== Ascent Arena — engine: simulation, AI, rendering =====
const UI={flash(){},banner(){},end(){},hudPts(){},rushDone(){},feed(){},
  // messages meant for one hero's player or one team: the online server sends these to the right players
  flashFor(h,s,snd){if(h===G.me){UI.flash(s);if(snd)Snd.play(snd)}},bannerFor(h,s){if(h===G.me)UI.banner(s)},
  teamBanner(t,ours,theirs){UI.banner(G.me&&t===G.me.team?ours:theirs)},meBanner(h,mine,other){UI.banner(h===G.me?mine:other)},endFor(t){UI.end(!!G.me&&t===G.me.team)}};
const HOOK={world:[],screen:[],update:[],frame:[],ground:[],post:[]};   // extension points used by systems.js and hud.js
const G={units:[],projs:[],fx:[],timers:[],fields:[],camps:[],runes:[],me:null,T:0,waveT:3,running:false,paused:false,mode:'classic',kills:[0,0],drakeT:[0,0],titanT:[0,0],camX:0,camY:0,sc:1};
const cv=document.getElementById('cv'),cx=cv.getContext('2d');let dpr=1;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inR=(h,t,r)=>t&&!t.dead&&dist(h,t)<r+t.r;
const heroes=()=>G.units.filter(u=>u.kind==='hero');
function nearestEnemy(u,r,f){let best=null,bd=r;for(const o of G.units){if(o.dead||o.team===u.team)continue;if(o.team===2&&u.kind!=='hero')continue;if(o.kind==='ward'&&(u.kind!=='hero'||!o.vis))continue;if(o.kind==='hero'&&!o.vis&&u.kind!=='tower')continue;if(f&&!f(o))continue;const d=dist(u,o)-o.r;if(d<bd){bd=d;best=o}}
  // decoys look closer than they are, so bots chase the copy instead of the hero
  if(u&&u.ai&&u.kind==='hero')for(const o of G.units){if(o.dead||o.pet!=='clone'||o.team===u.team)continue;if(f&&!f(o))continue;const d=(dist(u,o)-o.r)*.55;if(d<bd){bd=d;best=o}}
  return best}
const dirOf=(h,t)=>{if(t){const d=dist(h,t)||1;return[(t.x-h.x)/d,(t.y-h.y)/d]}return[h.fx,h.fy]};
const face=(h,t)=>{const[a,b]=dirOf(h,t);h.fx=a;h.fy=b};
const guarded=t=>t.core?t.inners.every(i=>!i.dead):!!(t.guard&&!t.guard.dead);
function ptAt(path,f){let tot=0;const L=[];for(let i=0;i<path.length-1;i++){const l=Math.hypot(path[i+1][0]-path[i][0],path[i+1][1]-path[i][1]);L.push(l);tot+=l}
  let d=f*tot;for(let i=0;i<L.length;i++){if(d<=L[i]){const t=d/L[i];return[path[i][0]+(path[i+1][0]-path[i][0])*t,path[i][1]+(path[i+1][1]-path[i][1])*t]}d-=L[i]}return path[path.length-1]}

// ---------- combat ----------
const dmgMul=h=>1+(h.redT>0?.2:0)+(G.drakeT[h.team]>0?.12:0)+(h.furyT>0?.25:0);
function hurt(src,t,a,atk){if(!t||t.dead)return;if(t.kind==='crate'){if(src.kind==='hero')hitCrate(t,src);return}if(t.kind==='tower'&&guarded(t))return;
  if(src.kind==='hero'){a*=dmgMul(src);if(!atk)a*=1+src.st.amp;if(t.kind==='monster')a*=1+src.st.mon;if(src.pas.has('exec')&&t.hp<t.maxHp*.4)a*=1+PAS.exec.v(src.pasT.exec);if(t.kind==='tower')a*=.6;
    if(atk&&src.pas.has('ember')&&t.kind!=='tower')a+=t.maxHp*PAS.ember.v(src.pasT.ember);src.fhT=0;src.atkT=G.T}
  if(t.kind==='monster'&&src.kind==='hero'&&t.camp)for(const o of t.camp.mons)if(!o.dead)o.aggro=src;
  a=Math.max(1,Math.round(a));if(t.kind==='hero'||t.kind==='monster'||src===G.me)burst(t.x,t.y-6,(t.sh||0)>0?'#bfe6ff':'#ffd9a0',3,120);if(t===G.me&&a>G.me.maxHp*.08)shake(4);const s=Math.min(t.sh||0,a);if(t.sh)t.sh-=s;t.hp-=a-s;t.hitT=G.T;
  // a tower's arrow and bomb charges open only while enemy heroes or minions are actually hurting it
  if(t.kind==='tower'&&a-s>0&&src&&(src.kind==='hero'||src.kind==='minion')&&src.team!==t.team)t.under=G.T;
  if(t.kind==='hero'){t.fhT=0;if(t.recallT>0){t.recallT=0;UI.flashFor(t,'Recall interrupted')}}
  if(t===G.me||src===G.me||t.kind==='hero')G.fx.push({k:'num',x:t.x+(Math.random()*16-8),y:t.y-t.r-10,t:t._big?1.1:.8,T:t._big?1.1:.8,txt:a,sz:t._big?24:src===G.me?17:15,col:s>=a?'#9fd8ff':t===G.me?'#ff9aa4':t._big?'#ffcf5a':'#fff'});
  if(atk&&src.kind==='hero'&&src.st.ls)healU(src,a*src.st.ls,true);
  if(atk&&t.kind==='hero'&&src.kind!=='tower'&&!src.dead){if(t.pas.has('thorn'))hurt(t,src,a*PAS.thorn.v(t.pasT.thorn));if(t.pas.has('frost')){src.slowT=1;src.slow=PAS.frost.v(t.pasT.frost)}}
  if(t.hp<=0)die(t,src)}
function hitCrate(c,h){c.hp--;c.hitT=G.T;G.fx.push({k:'ring',x:c.x,y:c.y,r:18,t:.2,T:.2,col:CRATES[c.type].col});if(c.hp>0)return;c.dead=true;
  const t=c.type,C=CRATES[t];if(t==='heal')healU(h,h.maxHp*.35);else if(t==='shield')h.sh=Math.max(h.sh,h.st.sh*1.5);else if(t==='haste'){h.spdT=8;h.spdV=.5}else if(t==='power')h.furyT=Math.max(h.furyT,12);else gainGold(h,80);
  G.fx.push({k:'ring',x:c.x,y:c.y,r:50,t:.5,T:.5,col:C.col});G.fx.push({k:'num',x:c.x,y:c.y-30,t:1.2,T:1.2,txt:C.n+'!',col:C.col});UI.flashFor(h,C.n+' crate: '+C.d)}
function spawnCrates(){let n=0;for(const[x,y]of CRATE_SPOTS){if(G.units.some(u=>u.kind==='crate'&&!u.dead&&u.x===x&&u.y===y))continue;const ks=Object.keys(CRATES);
  G.units.push({kind:'crate',team:2,x,y,r:16,hp:3,maxHp:3,type:ks[Math.random()*ks.length|0],hitT:-9});n++}if(n)UI.flash('Supply crates have appeared')}
function healU(u,a,quiet){if(u.dead)return;u.hp=Math.min(u.maxHp,u.hp+a);if(!quiet&&a>=8)G.fx.push({k:'num',x:u.x,y:u.y-u.r-14,t:.8,T:.8,txt:'+'+Math.round(a),col:'#8fe3a8'})}
const allies=(h,r)=>heroes().filter(o=>!o.dead&&o.team===h.team&&dist(o,h)<r);
const weakestAlly=(h,r)=>allies(h,r).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
function aoe(src,x,y,r,a,cb,atk,quiet){for(const o of G.units)if(!o.dead&&o.team!==src.team&&!(o.team===2&&src.kind!=='hero')&&Math.hypot(o.x-x,o.y-y)<r+o.r){hurt(src,o,a,atk);cb&&cb(o)}if(!quiet)G.fx.push({k:'ring',x,y,r,t:.45,T:.45,col:src.col})}
function shot(h,dx,dy,o){G.projs.push(Object.assign({x:h.x,y:h.y,vx:dx*o.v,vy:dy*o.v,team:h.team,src:h,life:o.range/o.v,r:6,hit:new Set(),col:h.col},o))}
function homing(u,t,d,o){G.projs.push(Object.assign({x:u.x,y:u.y-8,tgt:t,v:560,team:u.team,src:u,dmg:d,r:4,col:u.col,home:true,life:3,atk:true,hit:new Set([t])},o))}
function melee(h,t,d){hurt(h,t,d,true);G.fx.push({k:'slash',x:h.x,y:h.y,r:Math.max(40,dist(h,t)),a:Math.atan2(t.y-h.y,t.x-h.x),t:.22,T:.22,col:h.col})}
const basic=(h,t,d,o)=>h.st.rng>140?homing(h,t,d,o):melee(h,t,d);
function dash(h,dx,dy,d){h.dashT=.18;h.dvx=dx*d/.18;h.dvy=dy*d/.18}
function line(h,dx,dy,len,w,d,atk,cb){for(const o of G.units){if(o.dead||o.team===h.team||(o.team===2&&h.kind!=='hero'))continue;const px=o.x-h.x,py=o.y-h.y,al=px*dx+py*dy,pp=Math.abs(px*dy-py*dx);if(al>-10&&al<len+o.r&&pp<w+o.r){hurt(h,o,d,atk);cb&&cb(o)}}
  G.fx.push({k:'line',x:h.x,y:h.y,dx,dy,len,w,t:.2,T:.2,col:h.col})}
const CC=(p)=>o=>{if(p.stun)stunU(o,p.stun);if(p.air&&!(o.ccImm>0)&&!o.kbImm&&o.kind!=='tower'&&!(o.M&&o.M.boss)&&o.kind!=='crate'&&o.kind!=='ward'){stunU(o,p.air);o.airT=o.airT0=p.air}if(p.sil&&o.kind==='hero')o.silT=p.sil;if(p.slow){o.slowT=p.dur||2;o.slow=p.slow}};

const ATK={
  melee:(h,t,d)=>melee(h,t,d*1.1),
  cleave3:(h,t,d)=>{melee(h,t,d);for(const o of G.units)if(o!==t&&!o.dead&&o.team!==h.team&&o.team!==2&&dist(o,t)<60+o.r)hurt(h,o,d*.35,true)},
  double:(h,t,d)=>{melee(h,t,d*.6);G.timers.push({t:.12,f:()=>inR(h,t,h.st.rng+35)&&melee(h,t,d*.6)})},
  pierce:(h,t,d)=>{const[dx,dy]=dirOf(h,t);line(h,dx,dy,h.st.rng+30,16,d,true)},
  bounce:(h,t,d)=>homing(h,t,d,{v:430,r:6,bounce:2,col:shade(h.col,.4)}),
  chain:(h,t,d)=>homing(h,t,d*.9,{v:760,r:4,bounce:3,col:'#fff7a8'}),
  kite:(h,t,d)=>homing(h,t,d),
  splash:(h,t,d)=>h.st.rng>140?homing(h,t,d,{r:6,splash:55}):(melee(h,t,d*.4),aoe(h,t.x,t.y,70,d*.6,null,true,true)),
  heal:(h,t,d)=>{homing(h,t,d);const a=weakestAlly(h,340);if(a)healU(a,d*.4)},
  lifesteal:(h,t,d)=>{basic(h,t,d);healU(h,d*.2,true)},
  stack:(h,t,d)=>{h.stk=h.stT===t?Math.min(5,h.stk+1):1;h.stT=t;basic(h,t,d*(1+.12*h.stk))},
  frost:(h,t,d)=>homing(h,t,d,{col:'#dff4ff',onHit:o=>{o.slowT=1.2;o.slow=Math.max(o.slow||0,.2)}}),
  rpierce:(h,t,d)=>{const[dx,dy]=dirOf(h,t);shot(h,dx,dy,{v:850,range:h.st.rng+70,dmg:d,r:5,pierce:true,atk:true,col:shade(h.col,.4)})}
};
const SK={
  bash:(h,t,p,s)=>{if(!inR(h,t,s.r))return false;face(h,t);hurt(h,t,h.st.dmg*p.m);CC(p)(t);return true},
  shield:(h,t,p)=>{h.sh=Math.max(h.sh,h.st.sh*(p.m||1.6));if(p.ally)for(const a of allies(h,320))if(a!==h)a.sh=Math.max(a.sh,a.st.sh*1.4);G.fx.push({k:'ring',x:h.x,y:h.y,r:p.ally?320:40,t:.5,T:.5,col:'#9fd8ff'});return true},
  nova:(h,t,p)=>{aoe(h,h.x,h.y,p.r,h.st.dmg*p.m,CC(p));return true},
  leap:(h,t,p,s)=>{if(!inR(h,t,s.r))return false;const[dx,dy]=dirOf(h,t);dash(h,dx,dy,Math.max(0,dist(h,t)-t.r-h.r));face(h,t);G.timers.push({t:.2,f:()=>aoe(h,h.x,h.y,p.r,h.st.dmg*p.m,CC(p))});return true},
  zone:(h,t,p)=>{const x=t?t.x:h.x+h.fx*150,y=t?t.y:h.y+h.fy*150;G.fields.push({x,y,r:p.r,t:p.dur,src:h,dps:h.st.dmg*p.m,slow:p.slow,tick:0});return true},
  dash:(h,t,p,s)=>{const[dx,dy]=dirOf(h,t);dash(h,dx,dy,t&&inR(h,t,s.r)?Math.max(0,dist(h,t)-t.r-h.r):160);if(t)G.timers.push({t:.19,f:()=>{if(inR(h,t,80)){hurt(h,t,h.st.dmg*p.m);CC(p)(t)}}});face(h,t);return true},
  charge:(h,t,p)=>{const[dx,dy]=dirOf(h,t);line(h,dx,dy,p.len,24,h.st.dmg*p.m);dash(h,dx,dy,p.len);face(h,t);return true},
  rage:(h,t,p)=>{h.rageT=p.dur;h.rageV=p.as;G.fx.push({k:'ring',x:h.x,y:h.y,r:36,t:.5,T:.5,col:'#ff6a4d'});return true},
  pull:(h,t,p)=>{const[dx,dy]=dirOf(h,t);shot(h,dx,dy,{v:700,range:420,dmg:h.st.dmg*p.m,r:9,col:'#e8e8e8',hook:1,onHit:o=>{if(o.kind==='tower')return;const d=dist(h,o)-h.r-o.r;if(d>10){const[ax,ay]=dirOf(o,h);dash(o,ax,ay,d)}stunU(o,.5)}});face(h,t);return true},
  heal:(h,t,p)=>{const a=h.st.dmg*p.m;for(const o of allies(h,330))healU(o,a+o.maxHp*.05);G.fx.push({k:'ring',x:h.x,y:h.y,r:330,t:.6,T:.6,col:'#8fe3a8'});return true},
  line:(h,t,p)=>{const[dx,dy]=dirOf(h,t);line(h,dx,dy,p.len,p.w,h.st.dmg*p.m);face(h,t);return true},
  execute:(h,t,p,s)=>{if(!inR(h,t,s.r))return false;face(h,t);hurt(h,t,h.st.dmg*p.m+(t.maxHp-t.hp)*p.miss);G.fx.push({k:'slash',x:t.x,y:t.y,a:0,t:.3,T:.3,col:'#ff3a3a'});return true},
  blink:(h,t,p)=>{const[dx,dy]=dirOf(h,t);const d=t?Math.min(p.d,Math.max(0,dist(h,t)-t.r-h.r)):p.d;G.fx.push({k:'ring',x:h.x,y:h.y,r:24,t:.3,T:.3,col:h.col});h.x+=dx*d;h.y+=dy*d;clampU(h);G.fx.push({k:'ring',x:h.x,y:h.y,r:24,t:.3,T:.3,col:h.col});return true},
  roll:(h,t)=>{const[dx,dy]=dirOf(h,t);dash(h,t?-dx:dx,t?-dy:dy,150);h.empT=3;return true},
  stealth:(h,t,p)=>{h.stealthT=p.dur;h.empT=p.dur+1;return true},
  fan:(h,t,p)=>{const[dx,dy]=dirOf(h,t),a=Math.atan2(dy,dx),n=p.n;for(let i=0;i<n;i++){const b=a+(i-(n-1)/2)*.16;shot(h,Math.cos(b),Math.sin(b),{v:620,range:p.range,dmg:h.st.dmg*p.m,r:5})}face(h,t);return true},
  bolt:(h,t,p)=>{const[dx,dy]=dirOf(h,t);const o={v:p.v||600,range:p.range||340,dmg:p.boom?0:h.st.dmg*p.m,r:p.w||8,pierce:!!p.pierce,col:shade(h.col,.3),onHit:CC(p)};
    if(p.boom)o.boom=q=>aoe(h,q.x,q.y,p.boom,h.st.dmg*p.m,CC(p));shot(h,dx,dy,o);face(h,t);return true},
  meteor:(h,t,p)=>{const x=t?t.x:h.x+h.fx*200,y=t?t.y:h.y+h.fy*200;G.fx.push({k:'warn',x,y,r:p.r,t:.9,T:.9});G.timers.push({t:.9,f:()=>aoe(h,x,y,p.r,h.st.dmg*p.m)});return true},
  haste:(h,t,p)=>{for(const o of p.ally?allies(h,320):[h]){o.spdT=p.dur;o.spdV=p.v}G.fx.push({k:'ring',x:h.x,y:h.y,r:p.ally?320:30,t:.5,T:.5,col:'#7fe0ff'});return true}
};
// ---------- finishers ----------
const ranged=h=>h.st.rng>140;
function deliver(h,t,cb,o){if(ranged(h))homing(h,t,0,Object.assign({noDmg:true,r:9,v:640,col:'#fff2c0',fin:true,onHit:cb},o||{}));else cb(t)}
const FINK={
  shock:(h,t,d,p)=>deliver(h,t,o=>aoe(h,o.x,o.y,p.r,d*p.m,CC({stun:p.stun,slow:p.slow,dur:2}),true)),
  spin:(h,t,d,p)=>{aoe(h,h.x,h.y,p.r,d*p.m,null,true);G.fx.push({k:'spin',h,r:p.r,t:.35,T:.35,col:h.col})},
  lance:(h,t,d,p)=>{const[dx,dy]=dirOf(h,t);line(h,dx,dy,p.len,p.w,d*p.m,true,CC({slow:p.slow,dur:1.5}))},
  smite:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m,true);CC({stun:p.stun})(o);G.fx.push({k:'ring',x:o.x,y:o.y,r:45,t:.35,T:.35,col:'#fff2c0'})}),
  crit:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m,true);G.fx.push({k:'cross',x:o.x,y:o.y,t:.3,T:.3,col:'#ff4a4a'})}),
  heavy:(h,t,d,p)=>homing(h,t,d*p.m,{splash:p.r,r:11,v:480,col:shade(h.col,.5),fin:true}),
  volley:(h,t,d,p)=>{const ts=G.units.filter(o=>!o.dead&&o.team!==h.team&&(o.team!==2||o.kind!=='tower')&&(o.kind!=='hero'||o.vis)&&o.kind!=='crate'&&dist(h,o)<h.st.rng+60).sort((a,b)=>dist(h,a)-dist(h,b));
    for(let i=0;i<p.n;i++)G.timers.push({t:i*.07,f:()=>{const o=ts[i]&&!ts[i].dead?ts[i]:t;if(!o.dead)homing(h,o,d*p.m,{col:'#fff2c0',r:5,fin:true})}})},
  chain:(h,t,d,p)=>homing(h,t,d*p.m,{bounce:p.n,v:800,r:6,col:'#fff7a8',fin:true}),
  rail:(h,t,d,p)=>{const[dx,dy]=dirOf(h,t);shot(h,dx,dy,{v:1100,range:p.range,dmg:d*p.m,r:9,pierce:true,atk:true,col:'#fff2c0',fin:true})},
  drain:(h,t,d,p)=>deliver(h,t,o=>{const a=d*p.m;hurt(h,o,a,true);healU(h,a*p.heal)}),
  frost:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m,true);aoe(h,o.x,o.y,p.r,d*.4,CC({slow:p.slow,dur:2}),true)}),
  knock:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m,true);if(o.kind!=='tower'&&o.kind!=='crate'&&!o.dead){const[dx,dy]=dirOf(h,o);dash(o,dx,dy,p.d*(o.M&&o.M.boss?.3:1))}}),
  mend:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m,true);for(const a of allies(h,330))healU(a,d*p.heal)}),
  exec:(h,t,d,p)=>deliver(h,t,o=>{hurt(h,o,d*p.m+(o.maxHp-o.hp)*p.miss,true);G.fx.push({k:'cross',x:o.x,y:o.y,t:.3,T:.3,col:'#b673ff'})})};
function finisher(h,t,d,F){FINK[F.kind](h,t,d,F.p);h.atkA=1;h.finA=1;
  G.fx.push({k:'num',x:h.x,y:h.y-h.r-48,t:1,T:1,txt:F.n+'!',col:shade(h.col,.45),sz:17});
  if(!ranged(h))G.fx.push({k:'bigslash',x:h.x,y:h.y,r:Math.max(55,dist(h,t)+10),a:Math.atan2(t.y-h.y,t.x-h.x),t:.3,T:.3,col:h.col});
  burst(t.x,t.y,shade(h.col,.4),14,200);if(h===G.me)shake(5)}
// ---------- particles & shake ----------
G.parts=[];G.shk=0;
function stunU(o,d){if(o.ccImm>0||o.kind==='tower'||o.kind==='crate'||(o.M&&o.M.boss))return;o.stunT=Math.max(o.stunT||0,d)}
function burst(x,y,col,n,sp,up){if(G.parts.length>(SET.fx==='low'?120:420))return;if(SET.fx==='low')n=Math.ceil(n/3);for(let i=0;i<n;i++){const a=Math.random()*6.283,v=sp*(.3+Math.random()*.7);G.parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-(up||0),t:.35+Math.random()*.35,T:.7,col,s:1.5+Math.random()*2.5})}}
function shake(a){G.shk=Math.max(G.shk,a)}
const SELF=new Set(['shield','rage','heal','haste','stealth']);

// ---------- heroes ----------
const growth=lv=>(lv-1)+(lv-1)**2/28; // lv1:0, lv5:4.6, lv10:11.9, lv15:21
// Move speed: every hero starts at HERO_SPD (20). Role pace (g.spd) is scaled by SPD_K so the
// fastest role, assassin at +5.2, reaches 46 at level 15 (growth 21) and nobody's level speed
// passes SPD_CAP (48). Training points and items add after that cap.
// Short range: strike range under MELEE_LINE (140) is disadvantaged. short = (140 - range) / 140.
// Attack speed is multiplied by 1 + 0.70*short and power by 1 + 0.45*short. Ranged heroes get 1.
function strikeStats(H,lv,tp){const R=ROLE[H.role],g=R.g,l=growth(lv);tp=tp||{spd:0,as:0,dmg:0,sh:0};
  const rng=H.rng||R.rng,short=Math.max(0,(MELEE_LINE-rng)/MELEE_LINE);
  return{hp:R.hp+g.hp*l,spd:Math.min(SPD_CAP,HERO_SPD+g.spd*SPD_K*l)+tp.spd*TP.spd,
    as:(R.as+g.as*l+tp.as*TP.as)*(1+.70*short),dmg:(R.dmg+g.dmg*l+tp.dmg*TP.dmg)*(1+.45*short),
    sh:R.sh+g.sh*l+tp.sh*TP.sh,rng}}
function heroStats(H,lv,tp){const s=strikeStats(H,lv,tp);return{hp:s.hp,spd:s.spd,as:s.as,dmg:s.dmg,sh:s.sh}}
function calc(h){const H=h.H,old=h.maxHp,b=strikeStats(H,h.lv,h.tp);
  const s={hp:b.hp,spd:b.spd,as:b.as,dmg:b.dmg,sh:b.sh,rng:b.rng,cdr:0,ls:0,reg:0,mon:0,mg:0,amp:0};
  for(const it of h.items){const is=itemStats(it,it.tier);for(const k in is)s[k]+=is[k]}
  s.cdr=Math.min(.4,s.cdr);s.as=Math.min(2.5,s.as);h.st=s;h.pasT={};for(const i of h.items)if(i.p)h.pasT[i.p]=i.tier;h.pas=new Set(Object.keys(h.pasT));
  if(old)h.hp+=s.hp-old;h.maxHp=s.hp;h.hp=Math.min(h.hp,h.maxHp)}
function mkHero(key,team,ai,lane){const H=HEROES[key],h={kind:'hero',key,H,team,ai,lane,col:H.c1,x:FOUNT[team][0],y:FOUNT[team][1],r:17,lv:1,xp:0,pts:0,gold:300,items:[],
  tp:{spd:0,as:0,dmg:0,sh:0},cds:[0,0,0],atkCd:0,hits:0,stk:0,fx:team?-1:1,fy:team?1:-1,hitT:-9,atkT:-9,stunT:0,slowT:0,slow:0,dashT:0,empT:0,respawn:0,redT:0,blueT:0,furyT:0,spdT:0,spdV:0,rageT:0,rageV:0,stealthT:0,recallT:0,fhT:18,atkA:0,castA:0,vis:true,off:(Math.random()-.5)*50};
  const b=BUILDS[H.role];h.build=lane==='jungle'?['machete',...b.slice(0,5)]:b;calc(h);h.hp=h.maxHp;h.sh=h.st.sh;return h}
const need=l=>80+l*55;
function gainXp(h,a){if(h.lv>=MAXLV)return;h.xp+=a;let up=false;while(h.lv<MAXLV&&h.xp>=need(h.lv)){h.xp-=need(h.lv);h.lv++;h.pts++;calc(h);up=true}
  if(up){G.fx.push({k:'lvl',h,t:1.2,T:1.2});if(h.ai)aiSpend(h);if(h===G.me){UI.hudPts();UI.flash('Level '+h.lv)}}}
let gainGold=(h,g)=>{h.gold+=g;if(h===G.me&&g>=20)G.fx.push({k:'num',x:h.x,y:h.y-46,t:1,T:1,txt:'+'+Math.round(g)+'g',col:'#ffcf5a'})};
function aiSpend(h){while(h.pts){const ks=Object.keys(TP).filter(k=>h.tp[k]<5);if(!ks.length){h.pts=0;break}h.tp[ks[Math.random()*ks.length|0]]++;h.pts--}calc(h)}
function canBuy(h,it){if(h.items.length>=6)return'Slots full';if(h.items.some(i=>i.id===it.id))return'Owned';if(it.c==='Boots'&&h.items.some(i=>i.c==='Boots'))return'One boots only';if(h.gold<it.cost)return'Need '+(it.cost-Math.floor(h.gold));return''}
function buy(h,id){const it=IT[id];if(canBuy(h,it))return false;h.gold-=it.cost;const o=Object.create(it);o.tier=1;o.spent=it.cost;h.items.push(o);calc(h);return true}
function canUp(h,i){const o=h.items[i];if(!o)return'Empty';if(o.tier>=o.t)return'Max tier';const c=upCost(o,o.tier);return h.gold<c?'Need '+(c-Math.floor(h.gold)):''}
function upgrade(h,i){if(canUp(h,i))return false;const o=h.items[i],c=upCost(o,o.tier);h.gold-=c;o.spent+=c;o.tier++;calc(h);return true}
const bestUp=h=>{let b=-1,bc=1e9;h.items.forEach((o,i)=>{if(o.tier<o.t){const c=upCost(o,o.tier);if(c<bc){bc=c;b=i}}});return b};
function sell(h,i){const it=h.items[i];if(!it)return;h.gold+=Math.round(it.spent*.6);h.items.splice(i,1);calc(h)}
let nextBuild=h=>h.build.map(id=>IT[id]).find(it=>!h.items.some(i=>i.id===it.id)&&!(it.c==='Boots'&&h.items.some(i=>i.c==='Boots')));

function die(t,src){if(t.dead)return;t.dead=true;t.hp=0;burst(t.x,t.y,t.kind==='hero'?t.col:t.kind==='tower'?'#c9b48a':'#9a8f80',t.kind==='minion'?8:t.kind==='tower'?40:20,t.kind==='tower'?260:150,40);if(t.kind==='tower')shake(8);const kt=src.team===2?1-t.team:src.team,killer=src.kind==='hero'?src:null,me=G.me;
  const near=heroes().filter(o=>!o.dead&&o.team===kt&&(o===killer||dist(o,t)<600));
  if(t.kind==='hero'){t.respawn=5+t.lv*.9;t.recallT=0;if(kt<2)G.kills[kt]++;const g=250+t.lv*12;for(const o of near){gainGold(o,o===killer?g:90);gainXp(o,140+t.lv*25)}
    if(t===me)UI.flash('Slain');else if(killer===me)UI.banner('You slew '+t.H.name)}
  else if(t.kind==='minion'){const g=t.ranged?30:22;if(killer)gainGold(killer,g);for(const o of near)gainXp(o,t.ranged?34:26)}
  else if(t.kind==='monster'){const Mn=t.M,c=t.camp;if(killer){gainGold(killer,Mn.gold*(1+killer.st.mg));if(Mn.buff==='red')killer.redT=70;if(Mn.buff==='blue')killer.blueT=70}
    for(const o of near)gainXp(o,Mn.xp);
    if(Mn.boss&&kt<2){for(const o of heroes())if(o.team===kt){gainGold(o,Mn.gold);gainXp(o,200)}if(t.MK==='drake')G.drakeT[kt]=90;else G.titanT[kt]=90;
      UI.teamBanner(kt,'Your team slew the '+Mn.n,'Enemy team slew the '+Mn.n)}
    if(c&&c.mons.every(m=>m.dead)){c.alive=false;c.timer=Mn.re;if(G.mode==='rush'&&G.camps.every(k=>!k.alive))UI.rushDone()}}
  else if(t.kind==='tower'){for(const o of heroes())if(o.team===kt)gainGold(o,300);if(t.core)setTimeout(()=>UI.endFor(kt),900);else UI.teamBanner(t.team,'Your tower destroyed','Enemy tower destroyed')}}
function revive(h){h.dead=false;h.hp=h.maxHp;h.sh=h.st.sh;h.x=FOUNT[h.team][0];h.y=FOUNT[h.team][1];h.stunT=h.slowT=h.dashT=0;h.retreat=false;h.fhT=18}

// ---------- world setup ----------
function spawnCamp(c){const Mn=MON[c.k],k=1+G.T/480;c.mons=[];c.alive=true;
  for(let i=0;i<Mn.cnt;i++){const a=i*2.1,o=Mn.cnt>1?30:0,hp=Mn.hp*k,x=c.x+Math.cos(a)*o,y=c.y+Math.sin(a)*o;
    const m={kind:'monster',team:2,M:Mn,MK:c.k,camp:c,x,y,hx:x,hy:y,r:Mn.r,hp,maxHp:hp,dmg:Mn.dmg*k,rng:Mn.boss?40:22,spd:62,as:Mn.boss?.7:.85,atkCd:0,stunT:0,slowT:0,slow:0,col:Mn.col,aggro:null};
    c.mons.push(m);G.units.push(m)}}
const teamPath=(k,t)=>t?[...LANES[k]].reverse():LANES[k];
function wave(){for(let tm=0;tm<2;tm++)for(const k of(G.lanesOn||LANE_KEYS)){const path=teamPath(k,tm),boost=G.titanT[tm]>0?1.6:1;
  for(let i=0;i<4;i++){const r=i===3,hp=((r?90:125)+G.T*.7)*boost,[sx,sy]=path[0];
    G.units.push({kind:'minion',team:tm,lane:k,path,wi:1,ranged:r,col:TC[tm],x:sx+(Math.random()-.5)*40,y:sy+(Math.random()-.5)*40,r:(r?10:12)+(boost>1?3:0),hp,maxHp:hp,dmg:((r?28:24)+G.T*.06)*boost,rng:r?150:30,spd:44,atkCd:0,as:1,stunT:0,slowT:0,slow:0})}}}
function setupWorld(mode,myKey,myLane){Object.assign(G,{units:[],projs:[],fx:[],timers:[],fields:[],camps:[],runes:[],T:0,waveT:3,kills:[0,0],drakeT:[0,0],titanT:[0,0],mode,paused:false,hitstop:0});if(typeof input!=='undefined'&&input.joy){input.joy.x=0;input.joy.y=0;input.atk=false}
  const me=mkHero(myKey,0,false,myLane);G.me=me;G.units.push(me);
  if(mode==='classic'){const used=new Set([myKey]),pick=()=>{const k=Object.keys(HEROES).filter(x=>!used.has(x));const c=k[Math.random()*k.length|0];used.add(c);return c};
    const roles=['top','upm','lom','bot','jungle'];for(const r of roles)if(r!==myLane)G.units.push(mkHero(pick(),0,true,r));for(const r of roles)G.units.push(mkHero(pick(),1,true,r));
    for(let t=0;t<2;t++){const core={kind:'tower',team:t,core:true,x:CORE[t][0],y:CORE[t][1],r:44,hp:7000,maxHp:7000,dmg:140,rng:270,atkCd:0,as:.9,col:TC[t],inners:[],arrows:3,bombs:2,under:-1};
      for(const k of(G.lanesOn||LANE_KEYS)){const p=LANES[k],[ix,iy]=ptAt(p,t?.8:.2),[ox,oy]=ptAt(p,t?.6:.4);
        const outer={kind:'tower',team:t,lane:k,x:ox,y:oy,r:34,hp:3200,maxHp:3200,dmg:95,rng:250,atkCd:0,as:.9,col:TC[t],guard:null,arrows:3,bombs:2,under:-1};
        const inner={kind:'tower',team:t,lane:k,x:ix,y:iy,r:34,hp:3800,maxHp:3800,dmg:115,rng:250,atkCd:0,as:.9,col:TC[t],guard:outer,arrows:3,bombs:2,under:-1};core.inners.push(inner);G.units.push(outer,inner)}G.units.push(core)}
    G.crateT=CRATE_EVERY;for(const[x,y]of RUNE_AT)G.runes.push({x,y,alive:false,timer:60,type:null})}
  for(const[k,x,y]of CAMPS){if(mode==='rush'&&MON[k].boss)continue;const c={k,x,y,mons:[],alive:false,timer:MON[k].boss?120:0};G.camps.push(c);if(!MON[k].boss)spawnCamp(c)}}

// ---------- movement ----------
function clampU(u){u.x=Math.max(25,Math.min(W-25,u.x));u.y=Math.max(25,Math.min(H-25,u.y))}
let spdOf=u=>u.kind==='hero'?u.st.spd*(1+(u.fhT>0?.6:0)+(u.spdT>0?u.spdV:0)):u.spd;
function moveU(u,dx,dy,dt){const s=spdOf(u)*(u.slowT>0?1-u.slow:1);u.x+=dx*s*dt;u.y+=dy*s*dt;u.mv=true;clampU(u)}
function goTo(u,x,y,dt){const d=Math.hypot(x-u.x,y-u.y);if(d<=6)return;let dx=(x-u.x)/d,dy=(y-u.y)/d;
  let blk=null,bd=1e9;for(const r of ROCKS){const rx=r.x-u.x,ry=r.y-u.y,al=rx*dx+ry*dy,pp=rx*dy-ry*dx;if(al>0&&al<d+r.r&&Math.abs(pp)<r.r+u.r+8&&al<bd){bd=al;blk=r}}
  if(blk){const rx=blk.x-u.x,ry=blk.y-u.y,rd=Math.hypot(rx,ry),nx=rx/rd,ny=ry/rd,s=(rx*dy-ry*dx)>0?1:-1,tx=-ny*s,ty=nx*s,w=rd<blk.r+u.r+40?1:.5;dx=dx*(1-w)+tx*w;dy=dy*(1-w)+ty*w;const n=Math.hypot(dx,dy)||1;dx/=n;dy/=n}
  moveU(u,dx,dy,dt);if(u.kind==='hero'){u.fx=dx;u.fy=dy}}
function tryAttack(u,t){const base=u.kind==='hero'?u.st.rng:u.rng,rng=base+t.r+u.r*.5;if(dist(u,t)>rng)return false;if(t.kind==='tower'&&guarded(t))return false;
  if(u.atkCd<=0){const as=u.kind==='hero'?u.st.as*(1+(u.rageT>0?u.rageV:0)+asBonus(u)):u.as;u.atkCd=1/as;
    if(u.kind==='hero'){let d=u.st.dmg;if(u.empT>0){d*=2;u.empT=0}u.stealthT=0;u.hits++;u.atkA=1;face(u,t);const F=u.H.fin;if(F&&u.hits%F.every===0)finisher(u,t,d,F);else ATK[u.H.atk](u,t,d);
      if(u.pas.has('storm')&&u.hits%4===0){hurt(u,t,PAS.storm.v(u.pasT.storm)+u.lv*5);G.fx.push({k:'bolt',x:t.x,y:t.y,t:.25,T:.25})}}
    else if(base>140||u.kind==='tower')homing(u,t,u.dmg,{v:u.kind==='tower'?480:520,r:u.kind==='tower'?8:4,col:TC[u.team]||'#fff',atk:false});
    else{hurt(u,t,u.dmg);G.fx.push({k:'slash',x:t.x,y:t.y,a:Math.atan2(t.y-u.y,t.x-u.x),t:.18,T:.18,col:u.col})}}
  return true}

// ---------- control ----------
const input={keys:{},joy:{x:0,y:0},atk:false};
const cdr=h=>Math.min(.55,h.st.cdr+(h.blueT>0?.2:0));
function cast(h,i,aim){const s=h.H.sk[i];if(h.dead||!skReady(h,i)||h.cds[i]>0||h.stunT>0)return false;const t=SELF.has(s.t)?null:aim?aimTarget(h,s,aim):nearestEnemy(h,(s.r||200)+40);
  if(SK[s.t](h,t,s.p,s)){h.cds[i]=s.cd*(1-cdr(h));h.recallT=0;h.castA=1;h.fhT=0;if(s.t!=='stealth')h.stealthT=0;return true}UI.flashFor(h,'No target in range');return false}
function recall(h){if(h.dead||h.recallT>0)return;h.recallT=3.5}
function train(h,k){if(!h.pts||!(k in TP)||h.tp[k]>=5)return false;h.tp[k]++;h.pts--;calc(h);return true}   // spend a level-up point on a stat
function playerUpdate(h,dt){const k=input.keys,dx=input.joy.x+((k.d||k.arrowright)?1:0)-((k.a||k.arrowleft)?1:0),dy=input.joy.y+((k.s||k.arrowdown)?1:0)-((k.w||k.arrowup)?1:0),m=Math.hypot(dx,dy);
  if(m>.12){if(h.recallT>0){h.recallT=0;UI.flashFor(h,'Recall cancelled')}const n=Math.max(1,m);moveU(h,dx/n,dy/n,dt);h.fx=dx/m;h.fy=dy/m;
    if(h.H.atk==='kite'){const t=nearestEnemy(h,h.st.rng+10);if(t){const a=h.fx,b=h.fy;tryAttack(h,t);h.fx=a;h.fy=b}}return}
  if(h.recallT>0)return;const held=input.atk||k[' ']||!!input.mode;if(!held&&!SET.autoAtk)return;const t=pickTarget(h,h.st.rng+(held?220:0)+20);
  if(t){face(h,t);if(!tryAttack(h,t)&&held)goTo(h,t.x,t.y,dt)}}

// ---------- AI ----------
const progress=m=>m.wi*1e5-Math.hypot(m.path[Math.min(m.wi,m.path.length-1)][0]-m.x,m.path[Math.min(m.wi,m.path.length-1)][1]-m.y);
function aiCast(h,t){const d=t?dist(h,t):1e9,hero=t&&t.kind==='hero',boss=t&&t.kind==='monster'&&(t.M.boss||t.M.buff);
  for(let i=2;i>=0;i--){const s=h.H.sk[i];if(!skReady(h,i)||h.cds[i]>0)continue;
    if(s.t==='heal'){const w=weakestAlly(h,330);if(w&&w.hp<w.maxHp*.6){cast(h,i);return}continue}
    if(s.t==='roll'){if(hero&&d<150)cast(h,i);continue}
    if(s.t==='shield'){if(hero&&d<300&&h.sh<h.st.sh*.5){cast(h,i);return}continue}
    if(SELF.has(s.t)){if((hero||boss)&&d<260){cast(h,i);return}continue}
    if(s.t==='blink'){if(hero&&d>h.st.rng+40&&d<s.r+60&&t.hp<t.maxHp*.5){cast(h,i);return}continue}
    if(t&&d<s.r+t.r&&(i<2||hero||boss)){if(cast(h,i))return}}}
function aiUpdate(h,dt){if(!h.ai)return;aiOrd(h);if(h.recallT>0)return;
  const it=nextBuild(h);if(it){if(!canBuy(h,it))buy(h,it.id)}else{const u=bestUp(h);if(u>=0)upgrade(h,u)}
  if(h.hp<h.maxHp*.3)h.retreat=true;if(h.retreat&&h.hp>h.maxHp*.92)h.retreat=false;
  const F=FOUNT[h.team];
  if(h.retreat){const r=h.H.sk.findIndex(s=>s.t==='roll'||s.t==='blink'||s.t==='haste');
    if(!nearestEnemy(h,450,o=>o.kind==='hero'||o.kind==='tower')&&Math.hypot(h.x-F[0],h.y-F[1])>600){recall(h);return}
    if(r>=0&&nearestEnemy(h,200,o=>o.kind==='hero'))cast(h,r);goTo(h,F[0],F[1],dt);return}
  const ets=G.units.filter(u=>u.kind==='tower'&&u.team!==h.team&&!u.dead);
  const minionsAt=tw=>G.units.some(m=>m.kind==='minion'&&m.team===h.team&&!m.dead&&dist(m,tw)<tw.rng);
  const ok=o=>{if(o.kind==='crate')return dist(h,o)<220&&!ets.some(t=>dist(o,t)<t.rng);if(o.kind==='monster')return h.lane==='jungle'||o.aggro===h;if(o.kind==='tower')return!guarded(o)&&minionsAt(o);
    const tw=ets.find(t=>dist(o,t)<t.rng+30);if(tw&&!minionsAt(tw)&&o.hp>o.maxHp*.2)return false;return o.kind!=='hero'||o.hp<h.hp*1.7||h.lv>=o.lv};
  const jg=h.lane==='jungle';let t=nearestEnemy(h,jg?320:340,o=>(!jg||o.kind==='hero'||o.aggro===h)&&ok(o));
  if(!t&&jg){let best=null,bd=1e9;for(const c of G.camps){if(!c.alive||(MON[c.k].boss&&h.lv<8))continue;const own=(h.team===0)===(c.y>c.x);const d=Math.hypot(c.x-h.x,c.y-h.y)*(own?1:1.6)*(MON[c.k].buff?.7:1);if(d<bd){bd=d;best=c}}
    if(best){const m=best.mons.filter(o=>!o.dead).sort((a,b)=>dist(h,a)-dist(h,b))[0];if(m&&dist(h,m)<330)t=m;else{goTo(h,best.x,best.y,dt);return}}}
  if(t&&t.kind==='minion'){let kill=null,kd=1e9;for(const o of G.units){if(o.dead||o.team!==t.team||o.kind!=='minion')continue;const d=dist(h,o);if(d>h.st.rng+o.r+h.r||o.hp>h.st.dmg*1.15)continue;if(d<kd){kd=d;kill=o}}if(kill)t=kill}
  if(t){aiCast(h,t);if(h.dashT>0)return;if(!tryAttack(h,t))goTo(h,t.x,t.y,dt);else if(h.H.atk==='kite'&&t.kind==='hero'&&dist(h,t)<h.st.rng*.55)goTo(h,h.x*2-t.x,h.y*2-t.y,dt);return}
  aiCast(h,null);
  const lane=jg?'upm':h.lane,path=teamPath(lane,h.team);let front=null,fp=-1e9;
  for(const u of G.units)if(u.kind==='minion'&&u.team===h.team&&u.lane===lane&&!u.dead){const p=progress(u);if(p>fp){fp=p;front=u}}
  if(front){const C=CORE[h.team],d=Math.hypot(C[0]-front.x,C[1]-front.y)||1;goTo(h,front.x+(C[0]-front.x)/d*70+h.off,front.y+(C[1]-front.y)/d*70-h.off,dt);return}
  const own=G.units.filter(u=>u.kind==='tower'&&u.team===h.team&&u.lane===lane&&!u.dead).sort((a,b)=>(a.guard?1:0)-(b.guard?1:0))[0];
  const[px,py]=own?[own.x,own.y]:ptAt(path,.15);goTo(h,px+h.off,py-h.off,dt)}
function minionUpdate(m,dt){if(!m.path)return;let t=null,best=1e9;
  for(const o of G.units){if(o.dead||o.team===m.team||o.team===2)continue;if(o.kind==='tower'&&guarded(o))continue;if(o.kind==='ward')continue;
    const d=dist(m,o)-o.r;if(d>110)continue;const kill=o.kind!=='tower'&&o.hp<=m.dmg*1.45?-180:0;const low=o.kind==='minion'?o.hp*.12:o.kind==='hero'?40:70;
    const s=d+kill+low;if(s<best){best=s;t=o}}
  if(t){if(!tryAttack(m,t))goTo(m,t.x,t.y,dt);return}
  const p=m.path[Math.min(m.wi,m.path.length-1)];if(Math.hypot(p[0]-m.x,p[1]-m.y)<40&&m.wi<m.path.length-1)m.wi++;goTo(m,p[0],p[1],dt)}
function monsterUpdate(m,dt){const a=m.aggro;
  if(a&&!a.dead&&Math.hypot(m.x-m.hx,m.y-m.hy)<400&&Math.hypot(a.x-m.hx,a.y-m.hy)<500){if(!tryAttack(m,a))goTo(m,a.x,a.y,dt);return}
  m.aggro=null;if(Math.hypot(m.x-m.hx,m.y-m.hy)>8)goTo(m,m.hx,m.hy,dt*1.5);else m.hp=Math.min(m.maxHp,m.hp+m.maxHp*.15*dt)}
function towerUpdate(u){if(u.arrows==null){u.arrows=3;u.bombs=2;u.under=-1}let t=null,bd=1e9;for(const o of G.units)if(!o.dead&&o.team!==u.team&&o.team!==2&&o.kind!=='tower'){const d=dist(u,o);if(d<u.rng+o.r){const p=d+(o.kind==='hero'?600:0);if(p<bd){bd=p;t=o}}}if(t)tryAttack(u,t)}

// ---------- tower ordnance ----------
// Every tower starts with 3 Arrow Volley charges and 2 Bomb charges. They never come back.
// A tower can spend one charge every ORD_GAP seconds, and only during the ORD_WINDOW after an enemy hero or minion damaged it.
const ORD_WINDOW=5,ORD_GAP=1.35;
const towerHot=u=>!!(u&&u.kind==='tower'&&!u.dead&&u.under>=0&&G.T-u.under<ORD_WINDOW);
function ordFoes(tw){return G.units.filter(o=>!o.dead&&o.team!==tw.team&&o.team!==2&&(o.kind==='hero'||o.kind==='minion')&&dist(o,tw)<(tw.rng||250)+40)}
function ordAim(tw){const foes=ordFoes(tw);if(!foes.length)return{x:tw.x,y:tw.y};let x=0,y=0;for(const o of foes){x+=o.x;y+=o.y}return{x:x/foes.length,y:y/foes.length}}
function knockAway(o,x,y,d){if(!o||o.dead||o.kind==='tower'||o.kind==='crate'||o.kind==='ward'||(o.M&&o.M.boss))return;const m=Math.hypot(o.x-x,o.y-y)||1;o.x+=(o.x-x)/m*d;o.y+=(o.y-y)/m*d;if(typeof clampU==='function')clampU(o)}
// by is the hero spending the charge (a player or a bot). kind is 'arrows' or 'bomb'.
function towerOrd(by,tw,kind){if(!by||by.kind!=='hero'||by.dead||!tw||tw.kind!=='tower'||tw.dead||by.team!==tw.team)return false;
  if(kind!=='arrows'&&kind!=='bomb')return false;if(!towerHot(tw))return false;if((tw.ordAt||0)>G.T)return false;
  const key=kind==='arrows'?'arrows':'bombs';if(!(tw[key]>0))return false;tw[key]--;tw.ordAt=G.T+ORD_GAP;
  const aim=ordAim(tw),team=tw.team,src={kind:'tower',team,x:tw.x,y:tw.y,col:TC[team]||'#ffcf5a',st:{amp:0}};
  if(kind==='arrows'){G.fx.push({k:'volley',x:aim.x,y:aim.y,ox:tw.x,oy:tw.y-(tw.r||30)-50,r:110,n:9,t:.55,T:.55,col:'#f4e4c4'});
    G.timers.push({t:.48,f:()=>{aoe(src,aim.x,aim.y,110,78);G.fx.push({k:'ordboom',x:aim.x,y:aim.y,r:110,t:.35,T:.35,col:'#ffe7ad',pow:3})}})}
  else{G.fx.push({k:'lob',x:aim.x,y:aim.y,ox:tw.x,oy:tw.y-(tw.r||30)-36,t:.62,T:.62,col:'#ffb04a'});
    G.timers.push({t:.6,f:()=>{aoe(src,aim.x,aim.y,160,190,o=>{knockAway(o,aim.x,aim.y,78);stunU(o,.7)});G.fx.push({k:'ordboom',x:aim.x,y:aim.y,r:160,t:.5,T:.5,col:'#ff8a3a',pow:7})}})}
  return true}
// bots spend a charge when a hero is diving the tower, or a thick minion wave is on it
function aiOrd(h){if((h.ordT||0)>G.T)return;let pick=null,kind=null,score=-1;
  for(const tw of G.units){if(!towerHot(tw)||tw.team!==h.team||(tw.ordAt||0)>G.T)continue;const foes=ordFoes(tw),heroesN=foes.filter(o=>o.kind==='hero').length,mins=foes.length-heroesN;
    if(!heroesN&&mins<4)continue;const want=heroesN&&tw.bombs>0?'bomb':tw.arrows>0?'arrows':tw.bombs>0?'bomb':null;if(!want)continue;const s=heroesN*5+mins;if(s>score){score=s;pick=tw;kind=want}}
  if(pick&&towerOrd(h,pick,kind))h.ordT=G.T+3}

// ---------- main update ----------
function update(dt){if(G.hitstop>0){G.hitstop-=dt;return}G.T+=dt;const T=G.T,me=G.me;
  if(G.mode==='classic'){G.waveT-=dt;if(G.waveT<=0){wave();G.waveT=28}}
  G.drakeT=G.drakeT.map(v=>Math.max(0,v-dt));G.titanT=G.titanT.map(v=>Math.max(0,v-dt));
  for(const c of G.camps)if(!c.alive&&G.mode==='classic'){c.timer-=dt;if(c.timer<=0){G.units=G.units.filter(u=>u.camp!==c);spawnCamp(c);if(MON[c.k].boss)UI.banner(MON[c.k].n+' has appeared')}}
  if(G.mode==='classic'){G.crateT-=dt;if(G.crateT<=0){G.crateT=CRATE_EVERY;spawnCrates()}}
  for(const r of G.runes){if(!r.alive){r.timer-=dt;if(r.timer<=0){r.alive=true;r.type=['swift','fury','mend'][Math.random()*3|0];UI.banner(RUNES[r.type].n+' spawned in the river')}continue}
    for(const h of heroes())if(!h.dead&&Math.hypot(h.x-r.x,h.y-r.y)<40){r.alive=false;r.timer=60;if(r.type==='swift'){h.spdT=20;h.spdV=.4}else if(r.type==='fury')h.furyT=25;else{healU(h,h.maxHp*.4);h.sh=h.st.sh}UI.bannerFor(h,RUNES[r.type].n+': '+RUNES[r.type].d);break}}
  for(const tm of G.timers){tm.t-=dt;if(tm.t<=0)tm.f()}G.timers=G.timers.filter(t=>t.t>0);
  for(const f of G.fields){f.t-=dt;f.tick-=dt;if(f.tick<=0){f.tick=.5;aoe(f.src,f.x,f.y,f.r,f.dps*.5,f.slow?o=>{o.slowT=.6;o.slow=f.slow}:null,false,true)}}G.fields=G.fields.filter(f=>f.t>0);
  for(const u of G.units){u.mv=false;if(u.kind==='crate'||u.kind==='ward')continue;if(u.dead){if(u.kind==='hero'){u.respawn-=dt;if(u.respawn<=0)revive(u)}continue}
    u.atkCd-=dt;if(u.slowT>0)u.slowT-=dt;if(u.kind==='tower'){towerUpdate(u);continue}
    if(u.ccImm>0)u.ccImm-=dt;if(u.stunT>0){u.stunT-=dt;if(u.stunT<=0)u.ccImm=1.5;continue}
    if(u.kind==='minion'){minionUpdate(u,dt);continue}if(u.kind==='monster'){monsterUpdate(u,dt);continue}
    for(let i=0;i<3;i++)u.cds[i]=Math.max(0,u.cds[i]-dt);for(const k of['empT','redT','blueT','furyT','spdT','rageT','stealthT','fhT'])if(u[k]>0)u[k]-=dt;
    u.atkA=Math.max(0,u.atkA-dt*4);u.finA=Math.max(0,(u.finA||0)-dt*2.5);u.castA=Math.max(0,u.castA-dt*2.5);
    if(u.sh>u.st.sh)u.sh=Math.max(u.st.sh,u.sh-u.st.sh*.12*dt);else if(T-u.hitT>3)u.sh=Math.min(u.st.sh,u.sh+u.st.sh*.2*dt);
    const F=FOUNT[u.team],fd=Math.hypot(u.x-F[0],u.y-F[1]);
    u.hp=Math.min(u.maxHp,u.hp+u.maxHp*(fd<240?.14:.004+u.st.reg+(u.blueT>0?.006:0))*dt);
    const EF=FOUNT[1-u.team];if(G.mode==='classic'&&Math.hypot(u.x-EF[0],u.y-EF[1])<170)hurt({kind:'tower',team:1-u.team},u,500*dt);
    gainXp(u,(G.mode==='rush'?0:1.2)*dt);u.gold+=2.4*dt;
    if(u.recallT>0){u.recallT-=dt;if(u.recallT<=0){u.x=F[0];u.y=F[1];u.fhT=18;UI.flashFor(u,'Home')}continue}
    if(u.dashT>0){u.dashT-=dt;u.x+=u.dvx*dt;u.y+=u.dvy*dt;clampU(u);continue}
    (u===me&&!u.ai)?playerUpdate(u,dt):aiUpdate(u,dt)}
  // collisions
  const U=G.units;for(let i=0;i<U.length;i++){const a=U[i];if(a.dead||a.kind==='tower'||a.kind==='crate'||a.kind==='ward')continue;
    for(const r of ROCKS){const dx=a.x-r.x,dy=a.y-r.y;if(Math.abs(dx)>r.r+a.r||Math.abs(dy)>r.r+a.r)continue;const d=Math.hypot(dx,dy)||.01,m=r.r+a.r;if(d<m){a.x+=dx/d*(m-d);a.y+=dy/d*(m-d)}}
    for(let j=0;j<U.length;j++){const b=U[j];if(b.kind==='ward')continue;const fixed=b.kind==='tower'||b.kind==='crate';if(b===a||b.dead||(j<=i&&!fixed))continue;const dx=b.x-a.x,dy=b.y-a.y;if(Math.abs(dx)>60||Math.abs(dy)>60)continue;const d=Math.hypot(dx,dy)||.01,m=a.r+b.r-3;
      if(d<m){const p=(m-d)/2;if(fixed){a.x-=dx/d*p*2;a.y-=dy/d*p*2}else{a.x-=dx/d*p;a.y-=dy/d*p;b.x+=dx/d*p;b.y+=dy/d*p}}}}
  // visibility (bushes, stealth)
  for(const h of heroes()){if(h.dead)continue;const hid=h.stealthT>0||BUSHES.some(b=>Math.hypot(b.x-h.x,b.y-h.y)<b.r);
    if(!hid||T-h.atkT<1.2){h.vis=true;h.hidden=false;continue}h.hidden=true;const rr=h.stealthT>0?90:150;
    h.vis=U.some(o=>!o.dead&&o.team===1-h.team&&o.kind!=='monster'&&dist(o,h)<rr)}
  // projectiles
  for(const p of G.projs){p.life-=dt;p.px=p.x;p.py=p.y;
    if(p.home){const tg=p.tgt;if(tg.dead){p.life=0;continue}const d=Math.hypot(tg.x-p.x,tg.y-p.y),s=p.v*dt;
      if(d<=s+tg.r){if(p.noDmg){}else if(p.splash)aoe(p.src,tg.x,tg.y,p.splash,p.dmg,null,p.atk);else hurt(p.src,tg,p.dmg,p.atk);p.onHit&&p.onHit(tg);
        if(p.bounce>0){const n=nearestEnemy(tg,170,o=>!p.hit.has(o)&&o.team!==p.team&&(o.team!==2||p.src.kind==='hero'));if(n){p.hit.add(n);p.tgt=n;p.dmg*=.6;p.bounce--;p.x=tg.x;p.y=tg.y;continue}}p.life=0}
      else{p.x+=(tg.x-p.x)/d*s;p.y+=(tg.y-p.y)/d*s}continue}
    p.x+=p.vx*dt;p.y+=p.vy*dt;
    for(const o of U)if(!o.dead&&o.team!==p.team&&o.kind!=='tower'&&(o.team!==2||p.src.kind==='hero')&&!p.hit.has(o)&&Math.abs(o.x-p.x)<60&&Math.hypot(o.x-p.x,o.y-p.y)<o.r+p.r){p.hit.add(o);if(p.boom){p.life=0;break}hurt(p.src,o,p.dmg,p.atk);p.onHit&&p.onHit(o);if(!p.pierce||p.hook){p.life=0;break}}
    if(p.life<=0&&p.boom&&!p.done){p.done=true;p.boom(p)}}
  for(const q of G.parts){q.t-=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=.9;q.vy=q.vy*.9+60*dt}G.parts=G.parts.filter(q=>q.t>0);G.shk=Math.max(0,G.shk-dt*20);
  G.projs=G.projs.filter(p=>p.life>0);for(const f of G.fx)f.t-=dt;G.fx=G.fx.filter(f=>f.t>0);
  G.units=U.filter(u=>!u.dead||u.kind==='hero'||u.kind==='tower'||u.kind==='monster');for(const f of HOOK.update)f(dt)}

// ---------- rendering ----------
const ground=document.createElement('canvas'),GS=.6;
function paintGround(){ground.width=W*GS;ground.height=H*GS;const g=ground.getContext('2d');g.scale(GS,GS);paintWorld(g)}
function circ(x,y,r){cx.beginPath();cx.arc(x,y,r,0,7)}
function bar(x,y,w,h,v,c){cx.fillStyle='rgba(0,0,0,.6)';cx.fillRect(x-w/2-1,y-1,w+2,h+2);cx.fillStyle=c;cx.fillRect(x-w/2,y,w*Math.max(0,Math.min(1,v)),h)}
function txt(s,x,y,sz,c){cx.font=`700 ${sz}px "Barlow Condensed",sans-serif`;cx.textAlign='center';cx.textBaseline='middle';cx.fillStyle='rgba(0,0,0,.7)';cx.fillText(s,x+1,y+1);cx.fillStyle=c;cx.fillText(s,x,y)}
function drawTower(u){const me=G.me,big=u.core?1.35:1,c=TC[u.team],x=u.x,y=u.y;cx.fillStyle='rgba(0,0,0,.45)';cx.beginPath();cx.ellipse(x+6,y+20,44*big,17*big,0,0,7);cx.fill();
  if(me&&!me.dead&&u.team!==me.team&&dist(me,u)<u.rng+160){cx.strokeStyle=c+'66';cx.lineWidth=2;cx.setLineDash([10,8]);circ(x,y,u.rng);cx.stroke();cx.setLineDash([])}
  const w=22*big,h=88*big,top=y-h+18;cx.fillStyle='#3a3128';cx.beginPath();cx.ellipse(x,y+16,w+10,10*big,0,0,7);cx.fill();
  const sg=cx.createLinearGradient(x-w,0,x+w,0);sg.addColorStop(0,'#7d6c58');sg.addColorStop(.45,'#5d4f42');sg.addColorStop(1,'#3a3128');cx.fillStyle=sg;cx.beginPath();cx.moveTo(x-w-4,y+16);cx.lineTo(x-w,top);cx.lineTo(x+w,top);cx.lineTo(x+w+4,y+16);cx.fill();
  cx.strokeStyle='rgba(20,15,10,.45)';cx.lineWidth=1.2;for(let yy=top+12;yy<y+16;yy+=12){cx.beginPath();cx.moveTo(x-w-2,yy);cx.lineTo(x+w+2,yy);cx.stroke();const o=((yy/12)|0)%2?0:w*.5;for(let xx=x-w+o;xx<x+w;xx+=w){cx.beginPath();cx.moveTo(xx,yy-12);cx.lineTo(xx,yy);cx.stroke()}}
  cx.fillStyle='#2e261f';cx.fillRect(x-w-7,top-8,w*2+14,12);for(let i=0;i<4;i++)cx.fillRect(x-w-7+i*(w*2+4)/3,top-16,8,9);
  const fl=Math.sin(G.T*5+x)*4;cx.strokeStyle='#2e261f';cx.lineWidth=2;cx.beginPath();cx.moveTo(x+w+2,top-14);cx.lineTo(x+w+2,top-46);cx.stroke();cx.fillStyle=c;cx.beginPath();cx.moveTo(x+w+2,top-46);cx.quadraticCurveTo(x+w+16,top-42+fl,x+w+28,top-40);cx.lineTo(x+w+2,top-30);cx.fill();
  const cy=top-34,pu=1+Math.sin(G.T*3+x)*.1,g=cx.createRadialGradient(x,cy,2,x,cy,34*big*pu);g.addColorStop(0,'#fff');g.addColorStop(.25,c);g.addColorStop(1,c+'00');cx.fillStyle=g;circ(x,cy,34*big*pu);cx.fill();
  cx.fillStyle='#fff';cx.globalAlpha=.85;cx.beginPath();cx.moveTo(x,cy-14*big);cx.lineTo(x+7*big,cy);cx.lineTo(x,cy+12*big);cx.lineTo(x-7*big,cy);cx.fill();cx.globalAlpha=1;
  if(guarded(u)){cx.strokeStyle='rgba(255,255,255,.35)';cx.lineWidth=2;cx.setLineDash([5,5]);circ(x,y-30,u.r+16);cx.stroke();cx.setLineDash([])}
  bar(x,cy-44,u.core?100:80,7,u.hp/u.maxHp,c)}
function drawCrate(c){const C=CRATES[c.type],sh=G.T-c.hitT<.15?(Math.random()-.5)*4:0,x=c.x+sh,y=c.y;
  cx.fillStyle='rgba(0,0,0,.4)';cx.beginPath();cx.ellipse(x,y+14,20,7,0,0,7);cx.fill();
  const g=cx.createRadialGradient(x,y-4,2,x,y-4,30);g.addColorStop(0,C.col+'66');g.addColorStop(1,C.col+'00');cx.fillStyle=g;circ(x,y-4,30);cx.fill();
  cx.fillStyle='#7a5230';cx.fillRect(x-14,y-16,28,28);cx.fillStyle='#93663c';cx.fillRect(x-14,y-16,28,7);cx.strokeStyle='#4a3018';cx.lineWidth=2;cx.strokeRect(x-14,y-16,28,28);
  cx.beginPath();cx.moveTo(x-14,y-9);cx.lineTo(x+14,y+12);cx.moveTo(x+14,y-9);cx.lineTo(x-14,y+12);cx.stroke();
  cx.fillStyle=C.col;cx.shadowColor=C.col;cx.shadowBlur=10;circ(x,y-22+Math.sin(G.T*3+x)*2,5);cx.fill();cx.shadowBlur=0;
  for(let i=0;i<3;i++){cx.fillStyle=i<c.hp?C.col:'rgba(0,0,0,.5)';cx.fillRect(x-11+i*8,y+16,6,3)}}
function drawMinion(u){const c=TC[u.team],r=u.r,bob=Math.abs(Math.sin(G.T*9+u.x*.05))*(u.mv?2.5:0),x=u.x,y=u.y-bob,d=u.team?-1:1;
  cx.fillStyle='rgba(0,0,0,.38)';cx.beginPath();cx.ellipse(u.x,u.y+r*.8,r,r*.4,0,0,7);cx.fill();
  const g=cx.createRadialGradient(x-r*.3,y-r*.4,1,x,y,r);g.addColorStop(0,shade(c,.45));g.addColorStop(1,shade(c,-.45));cx.fillStyle=g;circ(x,y,r);cx.fill();cx.strokeStyle='rgba(0,0,0,.55)';cx.lineWidth=1.5;cx.stroke();
  cx.fillStyle=u.team?'#5a1a20':'#1a2f5a';cx.beginPath();cx.arc(x,y-r*.25,r*.78,Math.PI,0);cx.fill();cx.fillStyle='#e8eef5';cx.fillRect(x-1,y-r*1.15,2,r*.4);
  cx.strokeStyle=u.ranged?'#6b4a2c':'#cfd6df';cx.lineWidth=2;cx.beginPath();cx.moveTo(x+d*r*.6,y+r*.4);cx.lineTo(x+d*r*1.1,y-r*1.1);cx.stroke();
  if(u.ranged){cx.fillStyle=shade(c,.6);cx.shadowColor=c;cx.shadowBlur=8;circ(x+d*r*1.15,y-r*1.2,3);cx.fill();cx.shadowBlur=0}
  if(u.hp<u.maxHp)bar(u.x,u.y-r-10,26,3,u.hp/u.maxHp,c)}
function drawMonster(m){const r=m.r;cx.fillStyle='rgba(0,0,0,.4)';cx.beginPath();cx.ellipse(m.x,m.y+r*.8,r*1.1,r*.45,0,0,7);cx.fill();
  if(m.M.buff||m.M.boss){const g=cx.createRadialGradient(m.x,m.y,r*.5,m.x,m.y,r*2);g.addColorStop(0,m.col+'66');g.addColorStop(1,m.col+'00');cx.fillStyle=g;circ(m.x,m.y,r*2);cx.fill()}
  cx.fillStyle=m.col;cx.beginPath();const sp=m.MK==='drake'?10:m.MK==='wolf'?5:m.MK==='titan'?8:6,br=Math.sin(G.T*4+m.hx)*1.5;
  for(let i=0;i<sp*2;i++){const a=i/sp*Math.PI,rr=(i%2?r*(m.MK==='drake'?1.35:1.12):r)+br;cx.lineTo(m.x+Math.cos(a)*rr,m.y+Math.sin(a)*rr)}cx.fill();
  cx.fillStyle='rgba(0,0,0,.35)';circ(m.x+r*.15,m.y+r*.2,r*.55);cx.fill();cx.fillStyle='#ffe9a8';circ(m.x-r*.3,m.y-r*.2,2.5);circ(m.x+r*.3,m.y-r*.2,2.5);cx.fill();
  if(m.hp<m.maxHp||m.M.boss)bar(m.x,m.y-r-12,m.M.boss?90:40,m.M.boss?6:4,m.hp/m.maxHp,'#e8c46a');
  if(m.M.boss||m.M.buff)txt(m.M.n,m.x,m.y-r-24,13,'#f3ead8')}
function drawHero(h){const me=G.me,ally=h.team===me.team;if(h.hidden){if(!ally&&!h.vis)return;cx.globalAlpha=.55}
  if(h.recallT>0){cx.strokeStyle='#9fd8ff';cx.lineWidth=3;cx.beginPath();cx.arc(h.x,h.y,h.r+14,-1.57,-1.57+(3.5-h.recallT)/3.5*6.283);cx.stroke()}
  if(h.redT>0||h.blueT>0||h.furyT>0){cx.fillStyle=h.redT>0||h.furyT>0?'rgba(255,90,60,.2)':'rgba(80,170,255,.2)';circ(h.x,h.y,h.r+12);cx.fill()}
  if(h===me){cx.strokeStyle='#ffcf5a';cx.lineWidth=1.5;cx.beginPath();cx.ellipse(h.x,h.y+h.r*.75,h.r*1.5,h.r*.62,0,0,7);cx.stroke()}
  drawHeroSprite(cx,h,G.T);cx.globalAlpha=1;
  const y=h.y-h.r-54;heroBar(h,y,ally);
  cx.fillStyle='#1b140c';circ(h.x-32,y+1,8);cx.fill();txt(h.lv,h.x-32,y+2,11,'#ffcf5a');txt(h.H.name,h.x,y-16,12,ally?'#cfe0ff':'#ffc2c8');
  if(h.stunT>0){cx.strokeStyle='#ffcf5a';cx.setLineDash([4,4]);cx.lineWidth=2;circ(h.x,y-28,8);cx.stroke();cx.setLineDash([])}
  if(h.slowT>0){cx.strokeStyle='#9fd8ff88';cx.lineWidth=2;circ(h.x,h.y,h.r+8);cx.stroke()}}
// drawing pieces that later files can replace (gfx.js upgrades them)
function shakeOff(){return[(Math.random()-.5)*G.shk,(Math.random()-.5)*G.shk]}
function drawProj(p){const dx=p.x-(p.px??p.x),dy=p.y-(p.py??p.y),m=Math.hypot(dx,dy);if(m>.1){const tl=Math.min(60,p.r*7);cx.strokeStyle=p.col;cx.globalAlpha=.45;cx.lineWidth=p.r*1.3;cx.lineCap='round';cx.beginPath();cx.moveTo(p.x,p.y);cx.lineTo(p.x-dx/m*tl,p.y-dy/m*tl);cx.stroke();cx.globalAlpha=1}
    cx.fillStyle=p.col;cx.shadowColor=p.col;cx.shadowBlur=p.fin?22:12;circ(p.x,p.y,p.r);cx.fill();cx.fillStyle='#fff';circ(p.x,p.y,p.r*.45);cx.fill();cx.shadowBlur=0}
function drawParts(L,R,Tp,B){cx.globalCompositeOperation='lighter';for(const q of G.parts){if(q.x<L||q.x>R||q.y<Tp||q.y>B)continue;cx.globalAlpha=Math.min(1,q.t/q.T*2);cx.fillStyle=q.col;circ(q.x,q.y,q.s);cx.fill()}cx.globalAlpha=1;cx.globalCompositeOperation='source-over';}
// shared by the battle view and Hero Cards. a is remaining life (1 at the start). sc is pixels per unit.
function paintOrdLocal(g,f,a,sc){const p=1-Math.max(0,Math.min(1,a)),s=sc||1;
  if(f.k==='volley'){const n=f.n||8,ox=((f.ox??f.x)-f.x)*s,oy=((f.oy??f.y)-f.y)*s;g.lineCap='round';
    for(let i=0;i<n;i++){const ang=i/n*6.283+.35,rad=(f.r||100)*s*(.32+(i%3)*.16),ex=Math.cos(ang)*rad,ey=Math.sin(ang)*rad*.7;
      const cpx=(ox+ex)*.5,cpy=Math.min(oy,ey)-s*(64+(i%4)*14),u=Math.min(1,p*1.12),u2=Math.max(0,u-.14);
      const bez=(v)=>[(1-v)*(1-v)*ox+2*(1-v)*v*cpx+v*v*ex,(1-v)*(1-v)*oy+2*(1-v)*v*cpy+v*v*ey];
      const A=bez(u2),B=bez(u);g.strokeStyle='#f4e4c4';g.globalAlpha=.9;g.lineWidth=Math.max(1.6,s*.09);g.beginPath();g.moveTo(A[0],A[1]);g.lineTo(B[0],B[1]);g.stroke();
      g.fillStyle='#fff6df';g.beginPath();g.moveTo(B[0],B[1]);g.lineTo(B[0]-s*7,B[1]-s*2);g.lineTo(B[0]-s*2,B[1]-s*8);g.fill()}}
  else if(f.k==='lob'){const ox=((f.ox??f.x)-f.x)*s,oy=((f.oy??f.y)-f.y)*s,cpy=Math.min(oy,0)-s*110,u=p;
    g.strokeStyle='rgba(255,170,70,.55)';g.lineWidth=Math.max(2,s*.12);g.beginPath();
    for(let i=0;i<=10;i++){const v=u*i/10,px=(1-v)*(1-v)*ox,py=(1-v)*(1-v)*oy+2*(1-v)*v*cpy;i?g.lineTo(px,py):g.moveTo(px,py)}g.stroke();
    const x=(1-u)*(1-u)*ox,y=(1-u)*(1-u)*oy+2*(1-u)*u*cpy;g.fillStyle='#241c14';g.beginPath();g.arc(x,y,Math.max(6,s*8),0,7);g.fill();
    g.fillStyle='#ffcf5a';g.beginPath();g.arc(x-s*2,y-Math.max(5,s*7),Math.max(2.2,s*2.4),0,7);g.fill();
    g.strokeStyle='#ffb04a';g.globalAlpha=.8;g.lineWidth=2;g.beginPath();g.arc(x,y,Math.max(9,s*12),0,7);g.stroke()}
  else if(f.k==='ordboom'){const r=(f.r||90)*s*(.25+.75*p);g.strokeStyle=f.col||'#ff8a3a';g.lineWidth=Math.max(3,s*4)*(1-p*.35);g.beginPath();g.arc(0,0,r,0,7);g.stroke();
    g.fillStyle=(f.col||'#ff8a3a');g.globalAlpha=.28;g.beginPath();g.arc(0,0,r*.55,0,7);g.fill();g.globalAlpha=.9;g.fillStyle='#fff6df';
    for(let i=0;i<12;i++){const an=i*.9+p*2;g.beginPath();g.arc(Math.cos(an)*r*p,Math.sin(an)*r*p*.85,Math.max(2,s*3.2)*(1-p*.6),0,7);g.fill()}}
  else if(f.k==='bonk'){const r=(f.r||80)*s*(.15+.9*p);g.fillStyle='rgba(255,207,90,.32)';g.beginPath();g.arc(0,0,r,0,7);g.fill();
    g.strokeStyle='#fff2c0';g.lineWidth=Math.max(4,s*5);g.beginPath();g.arc(0,0,r,0,7);g.stroke();
    g.strokeStyle='#c9a36a';g.lineWidth=Math.max(2,s*2.4);g.beginPath();g.moveTo(-r*.2,r*.1);g.lineTo(r*.15,-r*.05);g.lineTo(r*.55,r*.35);g.moveTo(-r*.05,-r*.15);g.lineTo(r*.35,r*.45);g.stroke()}}
function drawFx(f,a){cx.globalAlpha=Math.min(1,a*1.4);
    if(f.k==='volley'||f.k==='lob'||f.k==='bonk'||f.k==='ordboom'){if((f.k==='ordboom'||f.k==='bonk')&&f.pow&&!f._sh){f._sh=1;shake(f.pow)}cx.save();cx.translate(f.x,f.y);paintOrdLocal(cx,f,a,1);cx.restore();return}
    if(f.k==='num')txt(f.txt,f.x,f.y-(1-a)*34,f.sz||16,f.col);
    else if(f.k==='bigslash'){const p=1-a,s0=f.a-1.3+p*1.2;cx.lineCap='round';cx.shadowColor=f.col;cx.shadowBlur=16;cx.strokeStyle=f.col;cx.lineWidth=14;cx.beginPath();cx.arc(f.x,f.y,f.r,s0,s0+1.7);cx.stroke();cx.shadowBlur=0;cx.strokeStyle='#fff';cx.lineWidth=4;cx.beginPath();cx.arc(f.x,f.y,f.r,s0+.25,s0+1.5);cx.stroke()}
    else if(f.k==='spin'){const p=1-a;cx.strokeStyle=f.col;cx.lineWidth=10;cx.shadowColor=f.col;cx.shadowBlur=14;cx.beginPath();cx.arc(f.h.x,f.h.y,f.r*(.6+p*.4),p*9,p*9+4.5);cx.stroke();cx.shadowBlur=0}
    else if(f.k==='cross'){const r=26*(1.2-a*.2);cx.strokeStyle=f.col;cx.lineWidth=6;cx.lineCap='round';cx.beginPath();cx.moveTo(f.x-r,f.y-r);cx.lineTo(f.x+r,f.y+r);cx.moveTo(f.x+r,f.y-r);cx.lineTo(f.x-r,f.y+r);cx.stroke();cx.strokeStyle='#fff';cx.lineWidth=2;cx.stroke()}
    else if(f.k==='ring'){cx.strokeStyle=f.col;cx.lineWidth=4;circ(f.x,f.y,f.r*(1.1-a*.3));cx.stroke()}
    else if(f.k==='warn'){cx.globalAlpha=.8;cx.strokeStyle='#ff9d4a';cx.lineWidth=3;cx.setLineDash([10,8]);circ(f.x,f.y,f.r);cx.stroke();cx.setLineDash([]);cx.fillStyle='rgba(255,120,40,.18)';circ(f.x,f.y,f.r*(1-a));cx.fill()}
    else if(f.k==='slash'){const p=1-a,r=f.r||22,s0=f.a-.9+p*.6;cx.lineCap='round';cx.strokeStyle=f.col;cx.lineWidth=7;cx.beginPath();cx.arc(f.x,f.y,r,s0,s0+1.2);cx.stroke();cx.strokeStyle='#fff';cx.lineWidth=2.5;cx.beginPath();cx.arc(f.x,f.y,r,s0+.2,s0+1.1);cx.stroke()}
    else if(f.k==='line'){cx.strokeStyle=f.col;cx.lineWidth=f.w*1.2;cx.lineCap='round';cx.beginPath();cx.moveTo(f.x,f.y);cx.lineTo(f.x+f.dx*f.len,f.y+f.dy*f.len);cx.stroke()}
    else if(f.k==='bolt'){cx.strokeStyle='#fff7a8';cx.lineWidth=3;cx.beginPath();cx.moveTo(f.x+10,f.y-120);cx.lineTo(f.x-8,f.y-60);cx.lineTo(f.x+6,f.y-40);cx.lineTo(f.x,f.y);cx.stroke()}
    else if(f.k==='lvl'&&!f.h.dead){cx.strokeStyle='#ffcf5a';cx.lineWidth=3;circ(f.h.x,f.h.y,f.h.r+8+(1-a)*40);cx.stroke()}}
function draw(){const vw=innerWidth,vh=innerHeight,me=G.me;cx.setTransform(dpr,0,0,dpr,0,0);cx.fillStyle='#0c0907';cx.fillRect(0,0,vw,vh);if(!me||!G.running&&!G.shown)return;
  G.sc=Math.min(vw/640,vh/(vh<=520?320:440))*SET.zoom;/* short screens (phones held sideways) frame less of the map so fighters read larger */const sc=G.sc,ww=vw/sc,wh=vh/sc,F=FOUNT[me.team],tx=G.look?G.look.x:me.dead?F[0]:me.x,ty=G.look?G.look.y:me.dead?F[1]:me.y;
  G.camX=Math.max(0,Math.min(W-ww,tx-ww/2));G.camY=Math.max(0,Math.min(H-wh,ty-wh/2));const camX=G.camX,camY=G.camY;
  const[sx,sy]=shakeOff();cx.setTransform(dpr*sc,0,0,dpr*sc,(-camX+sx)*dpr*sc,(-camY+sy)*dpr*sc);cx.drawImage(ground,0,0,W,H);drawAnimProps(cx,G.T,camX-80,camY-80,camX+ww+80,camY+wh+80);
  const L=camX-80,R=camX+ww+80,Tp=camY-130,B=camY+wh+80;for(const f of HOOK.ground)f(L,R,Tp,B);
  if(ENV.theme!=='snow'){cx.save();cx.lineCap='round';
    for(let i=0;i<32;i++){const t=((i*.030+G.T*.018)%1),p=t*W,wob=Math.sin(t*12)*40,off=(Math.sin(i*1.7)-.5)*150,x=p+wob+off*.707,y=p-wob-off*.707;
      if(x<camX-40||x>camX+ww+40||y<camY-40||y>camY+wh+40||onBridge(x,y))continue;const len=12+(i%4)*5;
      cx.globalAlpha=.16+(i%5)*.04;cx.strokeStyle='rgba(214,248,242,.9)';cx.lineWidth=1.3+(i%3)*.45;cx.beginPath();cx.moveTo(x,y);cx.lineTo(x+len,y+len*.86);cx.stroke()}
    for(let i=0;i<20;i++){const t=((i*.048+G.T*.01)%1),p=t*W,wob=Math.sin(t*12)*40,side=i%2?1:-1,off=106,x=p+wob+side*off*.707,y=p-wob-side*off*.707;
      if(x<camX-30||x>camX+ww+30||y<camY-30||y>camY+wh+30||onBridge(x,y))continue;cx.globalAlpha=.22+.22*Math.sin(G.T*2.1+i);cx.strokeStyle='rgba(236,252,248,.95)';cx.lineWidth=1.2;cx.beginPath();cx.arc(x,y,3.2+(i%3),.15,2.3);cx.stroke()}
    cx.restore()}else{cx.strokeStyle='rgba(255,255,255,.2)';cx.lineWidth=1.5;for(let i=0;i<12;i++){const t=((i*.07+G.T*.004)%1),p=t*W,x=p+Math.sin(t*12)*40,y=p-Math.sin(t*12)*40;if(x<camX-40||x>camX+ww+40||y<camY-40||y>camY+wh+40||onBridge(x,y))continue;cx.beginPath();cx.moveTo(x-10,y-6);cx.lineTo(x+12,y+8);cx.stroke()}}
  // the stream is drawn over the baked map; put the stone back on top of it. Units are drawn after this.
  paintFords(cx,true);
  for(const t of[0,1]){const[x,y]=FOUNT[t],g=cx.createRadialGradient(x,y,4,x,y,70);g.addColorStop(0,'#fff');g.addColorStop(.4,TC[t]+'cc');g.addColorStop(1,TC[t]+'00');cx.fillStyle=g;circ(x,y,70);cx.fill()}
  for(const r of G.runes)if(r.alive){const c=RUNES[r.type].col,p=1+Math.sin(G.T*3)*.08,y=r.y-12-Math.sin(G.T*2.2)*5;
    cx.save();cx.translate(r.x,r.y+8);cx.scale(1,.42);cx.strokeStyle=c;cx.globalAlpha=.5;cx.lineWidth=2;cx.beginPath();cx.arc(0,0,26,0,7);cx.stroke();cx.beginPath();cx.arc(0,0,40,0,7);cx.stroke();cx.restore();
    cx.save();cx.translate(r.x,y);cx.rotate(Math.sin(G.T)* .15);cx.fillStyle=c;cx.beginPath();cx.moveTo(0,-16*p);cx.lineTo(11*p,0);cx.lineTo(0,14*p);cx.lineTo(-11*p,0);cx.closePath();cx.fill();cx.fillStyle='#fff';cx.globalAlpha=.8;cx.beginPath();cx.moveTo(0,-16*p);cx.lineTo(3.5*p,0);cx.lineTo(0,3*p);cx.closePath();cx.fill();cx.restore();cx.globalAlpha=1;txt(RUNES[r.type].n,r.x,r.y-36,13,c)}
  for(const f of G.fields){cx.fillStyle=f.src.col+'33';circ(f.x,f.y,f.r);cx.fill();cx.strokeStyle=f.src.col+'aa';cx.lineWidth=2;cx.setLineDash([6,6]);cx.lineDashOffset=-G.T*20;circ(f.x,f.y,f.r);cx.stroke();cx.setLineDash([])}
  for(const c of G.camps)if(!c.alive&&c.x>camX&&c.x<camX+ww&&c.y>camY&&c.y<camY+wh)txt(Math.ceil(c.timer)+'s',c.x,c.y,16,'rgba(243,234,216,.6)');
  const vis=G.units.filter(u=>!u.dead&&u.x>L&&u.x<R&&u.y>Tp&&u.y<B&&seeOK(u)).sort((a,b)=>a.y-b.y);
  for(const u of vis)u.kind==='ward'?drawWard(u):u.kind==='crate'?drawCrate(u):u.kind==='tower'?drawTower(u):u.kind==='minion'?drawMinion(u):u.kind==='monster'?drawMonster(u):drawHero(u);
  for(const p of G.projs){if(p.x<L||p.x>R||p.y<Tp||p.y>B)continue;drawProj(p)}
  drawParts(L,R,Tp,B);
  for(const f of G.fx){drawFx(f,f.t/f.T);cx.globalAlpha=1}
  for(const f of HOOK.world)f(L,R,Tp,B);
  cx.setTransform(dpr,0,0,dpr,0,0);for(const f of HOOK.post)f(vw,vh,ww,wh);const vg=cx.createRadialGradient(vw/2,vh/2,Math.min(vw,vh)*.35,vw/2,vh/2,Math.max(vw,vh)*.75);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(10,6,4,.55)');cx.fillStyle=vg;cx.fillRect(0,0,vw,vh);
  if(me.dead){cx.fillStyle='rgba(30,20,20,.35)';cx.fillRect(0,0,vw,vh)}if(!(SET.hide&&SET.hide.minimap))drawMinimap(vw,ww,wh);for(const f of HOOK.screen)f(vw,vh,ww,wh)}
function drawMinimap(vw,ww,wh){const me=G.me,ms=Math.min(150,vw*.2),mx=vw-ms-10,my=62,k=ms/W;
  cx.drawImage(ground,mx,my,ms,ms);cx.fillStyle='rgba(0,0,0,.25)';cx.fillRect(mx,my,ms,ms);
  for(const c of G.camps)if(c.alive){cx.fillStyle=MON[c.k].boss?'#ffcf5a':MON[c.k].buff==='red'?'#ff7a5c':MON[c.k].buff==='blue'?'#7fc8ff':'#d8c79a';circ(mx+c.x*k,my+c.y*k,MON[c.k].boss?3.5:2.2);cx.fill()}
  for(const c of G.units)if(c.kind==='crate'&&!c.dead){cx.fillStyle=CRATES[c.type].col;cx.fillRect(mx+c.x*k-1.5,my+c.y*k-1.5,3,3)}
  for(const r of G.runes)if(r.alive){cx.fillStyle=RUNES[r.type].col;circ(mx+r.x*k,my+r.y*k,3);cx.fill()}
  for(const u of G.units)if(u.kind==='minion'&&!u.dead&&seeOK(u)){cx.fillStyle=TC[u.team];cx.fillRect(mx+u.x*k-1,my+u.y*k-1,2,2)}
  for(const u of G.units){if(u.dead||u.kind==='minion'||u.kind==='monster'||u.kind==='crate'||(u.kind==='ward'&&u.team!==me.team))continue;if(u.kind==='hero'&&u.team!==me.team&&!u.vis)continue;const X=mx+u.x*k,Y=my+u.y*k;
    if(u.kind==='tower'){cx.fillStyle=TC[u.team];cx.fillRect(X-(u.core?4:2.5),Y-(u.core?4:2.5),u.core?8:5,u.core?8:5)}else{cx.fillStyle=TC[u.team];circ(X,Y,u===me?4.5:3.5);cx.fill();if(u===me){cx.strokeStyle='#ffcf5a';cx.lineWidth=1.5;cx.stroke()}}}
  cx.strokeStyle='rgba(243,234,216,.75)';cx.lineWidth=1;cx.strokeRect(mx+G.camX*k,my+G.camY*k,Math.min(W,ww)*k,Math.min(H,wh)*k);cx.strokeStyle='rgba(243,234,216,.3)';cx.strokeRect(mx,my,ms,ms)}
function resize(){dpr=Math.min(2,devicePixelRatio||1);cv.width=innerWidth*dpr;cv.height=innerHeight*dpr}
addEventListener('resize',resize);resize();paintGround();
