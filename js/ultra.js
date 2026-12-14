// ===== Ascent Arena — Ascendant ultimates: one unique ultra special power per hero, unlocked at level 10 =====
// Rules only. ultrafx.js draws them, and wires the HUD button. Loaded after meta.js, before gfx.js, so every
// HOOK.update hook here is game logic that also runs on the online server.
//
// ultra(h, aim) fires a hero's ultimate. aim is {dx, dy, f} from a drag on the button (f = 0..1 of the range), or null
// to aim at the best target nearby. State lives on plain unit fields (ultCd, ultA, ultK) and in G.ults (lasting zones),
// so online play syncs it like everything else.

const ULT_LV=10;
const UB=h=>h.st.dmg+30+h.lv*4;   // an ultimate's base damage: role damage plus a flat part, so tanks and supports still hit hard
const ultOn=h=>!!h&&h.kind==='hero'&&h.lv>=ULT_LV;
const ultReady=h=>ultOn(h)&&!h.dead&&!(h.ultCd>0);
G.ults=[];

// ---------- helpers ----------
const uFoeHeroes=(h,x,y,r)=>heroes().filter(o=>!o.dead&&o.team!==h.team&&o.vis!==false&&Math.hypot(o.x-x,o.y-y)<r+o.r);
const uFoes=(h,x,y,r)=>G.units.filter(o=>!o.dead&&o.team!==h.team&&o.team!==2&&o.kind!=='crate'&&o.kind!=='ward'&&o.kind!=='tower'&&Math.hypot(o.x-x,o.y-y)<r+o.r);
const uCanMove=o=>o.kind!=='tower'&&!(o.M&&o.M.boss)&&!(o.ccImm>0)&&!o.kbImm;
const uClampX=x=>Math.max(30,Math.min(W-30,x)),uClampY=y=>Math.max(30,Math.min(H-30,y));
const uFx=o=>{G.fx.push(o);return o};
const uWarn=(x,y,r,t,col)=>uFx({k:'uwarn',x,y,r,t,T:t,col});
const uLater=(t,f)=>G.timers.push({t,f});
function uZone(h,k,x,y,r,t,o){const z=Object.assign({k,x,y,r,t,T:t,team:h.team,src:h,col:ULT[h.key].col,tick:0},o||{});G.ults.push(z);return z}
// the enemy hero worth aiming at: low health first, then near
function uBest(h,R,x,y){x=x??h.x;y=y??h.y;let best=null,bs=1e9;for(const o of uFoeHeroes(h,x,y,R)){const s=o.hp/o.maxHp*400+Math.hypot(o.x-x,o.y-y)*.5;if(s<bs){bs=s;best=o}}return best}
function uAim(h,U,aim){const R=U.r||0;let dx=h.fx,dy=h.fy,f=.6,t=null;
  if(aim&&isFinite(aim.dx)&&isFinite(aim.dy)&&(aim.dx||aim.dy)){const d=Math.hypot(aim.dx,aim.dy);dx=aim.dx/d;dy=aim.dy/d;f=Math.max(.15,Math.min(1,isFinite(aim.f)?aim.f:1));
    if(U.t==='target')t=uBest(h,180,h.x+dx*R*f,h.y+dy*R*f)}
  else{t=uBest(h,R+60)||(U.t==='target'?null:nearestEnemy(h,R+40,o=>o.kind!=='tower'&&o.kind!=='ward'));if(t){const d=dist(h,t)||1;dx=(t.x-h.x)/d;dy=(t.y-h.y)/d;f=Math.min(1,d/Math.max(1,R))}}
  if(U.t==='line')f=1;
  return{dx,dy,f,t,x:uClampX(h.x+dx*R*f),y:uClampY(h.y+dy*R*f)}}
const uHeal=(o,a)=>{if(!o.dead)healU(o,a)};
const uExec=(h,o,pct)=>{if(o.kind==='hero'&&!o.dead&&o.hp<o.maxHp*pct){o._big=1;hurt(h,o,o.hp*4+999);o._big=0;uFx({k:'uexec',x:o.x,y:o.y,t:.9,T:.9,col:ULT[h.key].col})}};
const uAir=(o,d)=>CC({air:d})(o);

// ---------- the 25 ultimates ----------
// t: self (around the hero), point (a spot within r), line (a direction, r long), target (an enemy hero within r).
// go(h, P) does it and returns true; P = {x, y, dx, dy, f, t}. ai(h) says when an AI hero should use it.
const ULT={
 warden:{n:'Ninth Gate',t:'self',r:250,cd:90,col:'#9cc2ff',d:'Raise a radiant dome for 6s. Allies inside take 45% less damage, and enemies caught as it rises are taunted for 1.5s',
  go(h){const r=250;uZone(h,'warden',h.x,h.y,r,6);for(const o of uFoes(h,h.x,h.y,r))if(uCanMove(o)){o.tauntT=1.5;o.tauntBy=h}aoe(h,h.x,h.y,r,UB(h)*1.2,null,false,true);shake(h===G.me?7:0);return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,230).length>=1&&(allies(h,250).length>=2||h.hp<h.maxHp*.6)},
 bastion:{n:'Mountainfall',t:'point',r:420,cd:95,col:'#c9b48a',d:'Leap to a spot and crash down: knock enemies up for 1s and raise a ring of stone around them for 4s',
  go(h,P){const d=Math.hypot(P.x-h.x,P.y-h.y);dash(h,P.dx,P.dy,d);h.ccImm=Math.max(h.ccImm||0,.4);uWarn(P.x,P.y,190,.3,'#c9b48a');
   uLater(.25,()=>{if(h.dead)return;const x=h.x,y=h.y;aoe(h,x,y,190,UB(h)*2.6,o=>{if(uCanMove(o))uAir(o,1)},false,true);uFx({k:'ushock',x,y,r:200,t:.9,T:.9,col:'#c9b48a'});
     const w={until:G.T+4,parts:[]};for(let i=0;i<18;i++){const a=i/18*6.283,r={x:uClampX(x+Math.cos(a)*215),y:uClampY(y+Math.sin(a)*215),r:20,temp:1};ROCKS.push(r);w.parts.push(r)}G.walls.push(w);shake(h===G.me?10:0)});return true},
  ai:h=>uBest(h,400)},
 grumhorn:{n:'Labyrinth Stampede',t:'line',r:620,cd:85,col:'#e07b5a',d:'Grow huge and stampede forward, unstoppable. Everyone in the path is tossed into the air, and the charge ends in a shockwave',
  go(h,P){h.ccImm=Math.max(h.ccImm||0,1.2);h.bigT=Math.max(h.bigT||0,4);h.dashT=.55;h.dvx=P.dx*620/.55;h.dvy=P.dy*620/.55;h.fx=P.dx;h.fy=P.dy;h._ghit=new Set();h.ultA=.6;h.ultK='grumhorn';
   uFx({k:'uline',x:h.x,y:h.y,dx:P.dx,dy:P.dy,len:620,w:46,t:.7,T:.7,col:'#e07b5a'});
   uLater(.58,()=>{if(h.dead)return;aoe(h,h.x,h.y,200,UB(h)*1.3,CC({slow:.4,dur:2}),false,true);uFx({k:'ushock',x:h.x,y:h.y,r:210,t:.8,T:.8,col:'#e07b5a'});shake(h===G.me?9:0)});return true},
  ai:h=>uBest(h,520)},
 tidewall:{n:'Maelstrom',t:'point',r:520,cd:90,col:'#5fd6e8',d:'Open a whirlpool for 4s that drags enemies to its eye and slows them, then erupts in a geyser that knocks them up',
  go(h,P){uZone(h,'tidewall',P.x,P.y,230,4);uFx({k:'ushock',x:P.x,y:P.y,r:230,t:.6,T:.6,col:'#5fd6e8'});return true},
  ai:h=>uBest(h,480)},
 lancer:{n:'Dragon’s Descent',t:'line',r:900,cd:85,col:'#5fd3c4',d:'Call a spectral dragon down a long line: heavy damage, a short knock-up, and a trail of dragonfire that burns for 3s',
  go(h,P){const x=h.x,y=h.y;uFx({k:'uline',x,y,dx:P.dx,dy:P.dy,len:900,w:70,t:.5,T:.5,col:'#5fd3c4'});
   uLater(.5,()=>{if(h.dead)return;const ox=h.x,oy=h.y;h.x=x;h.y=y;line(h,P.dx,P.dy,900,70,UB(h)*3,false,o=>{if(uCanMove(o))uAir(o,.6)});h.x=ox;h.y=oy;
     uFx({k:'udragon',x,y,dx:P.dx,dy:P.dy,len:900,t:.9,T:.9,col:'#5fd3c4'});for(let i=1;i<=6;i++)G.fields.push({x:uClampX(x+P.dx*i*140),y:uClampY(y+P.dy*i*140),r:62,t:3,src:h,dps:UB(h)*.35,tick:.3,ult:1});shake(h===G.me?8:0)});return true},
  ai:h=>uBest(h,820)},
 brakka:{n:'Undying Fury',t:'self',r:0,cd:95,col:'#ff6a4d',d:'For 6s nothing can kill you. Attack 50% faster and heal for 35% of all damage you deal',
  go(h){h.guardT=6;h.rageT=6;h.rageV=.5;h.ultA=6;h.ultK='brakka';aoe(h,h.x,h.y,160,UB(h)*.8,null,false,true);uFx({k:'ushock',x:h.x,y:h.y,r:170,t:.6,T:.6,col:'#ff6a4d'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,260).length>0&&(h.hp<h.maxHp*.5||uFoeHeroes(h,h.x,h.y,260).length>=2)},
 vael:{n:'Solar Throne',t:'point',r:600,cd:90,col:'#ffe08a',d:'After 1s a pillar of sunfire falls on a wide area: heavy damage, enemies silenced for 1.5s, allies inside healed 20%',
  go(h,P){uWarn(P.x,P.y,250,1,'#ffe08a');uLater(1,()=>{if(h.dead)return;aoe(h,P.x,P.y,250,UB(h)*2.8,CC({sil:1.5}),false,true);for(const a of allies(h,9e9))if(Math.hypot(a.x-P.x,a.y-P.y)<250)uHeal(a,a.maxHp*.2);
     uFx({k:'usun',x:P.x,y:P.y,r:250,t:1.2,T:1.2,col:'#ffe08a'});shake(h===G.me?8:0)});return true},
  ai:h=>uBest(h,560)},
 kaida:{n:'Thousand Petal Storm',t:'self',r:340,cd:80,col:'#ff9ec4',d:'Vanish into a storm of blades for 2.4s: untargetable, you flash between up to 7 nearby enemies, cutting each one',
  go(h){if(!uFoes(h,h.x,h.y,340).length)return false;h.phaseT=2.4;h.ultA=2.4;h.ultK='kaida';
   for(let i=0;i<7;i++)uLater(.15+i*.3,()=>{if(h.dead)return;const ts=uFoes(h,h.x,h.y,340);if(!ts.length)return;ts.sort((a,b)=>(b.kind==='hero')-(a.kind==='hero')||a.hp-b.hp);const o=ts[(i%Math.min(2,ts.length))];
     uFx({k:'ghost',x:h.x,y:h.y,h,t:.3,T:.3});const a=Math.random()*6.283;h.x=uClampX(o.x+Math.cos(a)*34);h.y=uClampY(o.y+Math.sin(a)*34);face(h,o);hurt(h,o,UB(h)*.62);uExec(h,o,.12);
     uFx({k:'bigslash',x:o.x,y:o.y,r:44,a:a+Math.PI,t:.28,T:.28,col:'#ff9ec4'})});return true},
  ai:h=>uBest(h,300)},
 jiro:{n:'Final Draw',t:'line',r:520,cd:80,col:'#d8e2f0',d:'Sheathe your blade for 0.6s, untargetable, then cut through everything in a line. Heroes left under 25% health are executed',
  go(h,P){h.phaseT=.75;h.chanT=.6;h.fx=P.dx;h.fy=P.dy;h.ultA=.75;h.ultK='jiro';uFx({k:'uline',x:h.x,y:h.y,dx:P.dx,dy:P.dy,len:520,w:40,t:.6,T:.6,col:'#d8e2f0'});
   uLater(.6,()=>{if(h.dead)return;const x=h.x,y=h.y,hit=[];line(h,P.dx,P.dy,520,40,UB(h)*2.6,false,o=>hit.push(o));for(const o of hit)uExec(h,o,.25);
     dash(h,P.dx,P.dy,480);uFx({k:'ucut',x,y,dx:P.dx,dy:P.dy,len:520,t:.8,T:.8,col:'#d8e2f0'});shake(h===G.me?9:0)});return true},
  ai:h=>uBest(h,460)},
 reaver:{n:'Bloodhound',t:'target',r:900,cd:75,col:'#ffb36b',d:'Pick an enemy hero within range, ideally a wounded one, and appear behind them with a savage strike that grows with their missing health',
  go(h,P){const o=P.t||uBest(h,900);if(!o)return false;uFx({k:'ghost',x:h.x,y:h.y,h,t:.4,T:.4});const d=dist(h,o)||1;
   h.x=uClampX(o.x+(o.x-h.x)/d*40);h.y=uClampY(o.y+(o.y-h.y)/d*40);face(h,o);hurt(h,o,UB(h)*2.4+(o.maxHp-o.hp)*.18);h.empT=3;h.spdT=3;h.spdV=.4;
   uFx({k:'uexec',x:o.x,y:o.y,t:.7,T:.7,col:'#ffb36b'});uFx({k:'bigslash',x:o.x,y:o.y,r:50,a:Math.atan2(o.y-h.y,o.x-h.x),t:.35,T:.35,col:'#ffb36b'});return true},
  ai:h=>{const o=uBest(h,880);return o&&o.hp<o.maxHp*.55?o:null}},
 nyx:{n:'Eclipse',t:'self',r:500,cd:90,col:'#9a7cff',d:'Swallow the light: you and allies within 500 turn invisible for 4s, deal 25% more damage, and the next hit does double',
  go(h){for(const a of[h,...allies(h,500).filter(a=>a!==h)]){a.stealthT=4;a.empT=5;a.furyT=Math.max(a.furyT||0,5)}uZone(h,'nyx',h.x,h.y,500,1.6);return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,480).length>0&&(h.hp<h.maxHp*.45||allies(h,500).length>=2)},
 kestrel:{n:'Storm-Hawk Flight',t:'point',r:700,cd:80,col:'#7fd1ff',d:'Take to the sky for 1.2s, untargetable, then dive onto a spot: heavy damage and a 1s knock-up',
  go(h,P){h.phaseT=1.3;h.chanT=1.15;h.ultA=1.25;h.ultK='kestrel';h.ultX=P.x;h.ultY=P.y;h.ultX0=h.x;h.ultY0=h.y;uWarn(P.x,P.y,170,1.15,'#7fd1ff');
   uLater(1.15,()=>{if(h.dead)return;h.x=P.x;h.y=P.y;aoe(h,P.x,P.y,170,UB(h)*2.8,o=>{if(uCanMove(o))uAir(o,1)},false,true);uFx({k:'ushock',x:P.x,y:P.y,r:180,t:.8,T:.8,col:'#7fd1ff'});shake(h===G.me?9:0)});return true},
  ai:h=>uBest(h,660)},
 vesper:{n:'Harvest Moon',t:'self',r:280,cd:80,col:'#c43a5a',d:'Sweep a blood-moon scythe around you: big damage, heal for every hero cut, and execute heroes left under 18% health',
  go(h){const hit=[];aoe(h,h.x,h.y,280,UB(h)*2.4,o=>hit.push(o),false,true);for(const o of hit){uHeal(h,o.kind==='hero'?h.maxHp*.12:h.maxHp*.02);uExec(h,o,.18)}
   uFx({k:'umoon',x:h.x,y:h.y,r:280,t:.8,T:.8,col:'#c43a5a'});shake(h===G.me?7:0);return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,250).length>0},
 mystic:{n:'Starfall',t:'point',r:700,cd:85,col:'#d59bff',d:'Rain nine falling stars on an area over 3 seconds. Each one crashes down for solid damage',
  go(h,P){uZone(h,'mystic',P.x,P.y,260,3.2);for(let i=0;i<9;i++){const a=Math.random()*6.283,r=Math.sqrt(Math.random())*230,x=uClampX(P.x+Math.cos(a)*r),y=uClampY(P.y+Math.sin(a)*r);
     uLater(i*.32,()=>{uWarn(x,y,95,.55,'#d59bff');uFx({k:'umeteor',x,y,t:.55,T:.55,col:'#d59bff'});uLater(.55,()=>{aoe(h,x,y,95,UB(h)*.95,null,false,true);uFx({k:'ushock',x,y,r:100,t:.5,T:.5,col:'#d59bff'})})})}return true},
  ai:h=>uBest(h,640)},
 pyra:{n:'Phoenix Rebirth',t:'self',r:0,cd:110,col:'#ff7a3a',d:'Become a phoenix for 7s: run 35% faster, leave a trail of fire, and if you die you rise again at 45% health in a burst of flame',
  go(h){h.ultA=7;h.ultK='pyra';h.spdT=7;h.spdV=.35;aoe(h,h.x,h.y,200,UB(h)*1.6,null,false,true);uFx({k:'ushock',x:h.x,y:h.y,r:210,t:.7,T:.7,col:'#ff7a3a'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,380).length>0&&(h.hp<h.maxHp*.5||uFoeHeroes(h,h.x,h.y,250).length>0)},
 isolde:{n:'Absolute Zero',t:'self',r:380,cd:90,col:'#bfe8ff',d:'Gather the cold for 1s, then flash-freeze everything around you: damage and a 1.8s freeze',
  go(h){const x=h.x,y=h.y;uWarn(x,y,380,1,'#bfe8ff');uZone(h,'isolde',x,y,380,1);
   uLater(1,()=>{if(h.dead)return;aoe(h,x,y,380,UB(h)*2.3,CC({stun:1.8}),false,true);uFx({k:'ufrost',x,y,r:380,t:2,T:2,col:'#bfe8ff'});shake(h===G.me?7:0)});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,280).length>0},
 volt:{n:'Overcharge',t:'self',r:330,cd:85,col:'#ffe94d',d:'Overload for 6s: move 30% faster and lightning arcs to up to 3 enemies near you every 0.45s',
  go(h){h.ultA=6;h.ultK='volt';h.spdT=6;h.spdV=.3;h._zt=0;uFx({k:'ushock',x:h.x,y:h.y,r:200,t:.5,T:.5,col:'#ffe94d'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,330).length>0},
 zephra:{n:'Eye of the Storm',t:'line',r:760,cd:85,col:'#9ff2d2',d:'Unleash a roaming tornado that travels forward for 3s, dragging enemies in, tossing them up and shredding them',
  go(h,P){uZone(h,'zephra',h.x+P.dx*40,h.y+P.dy*40,160,3,{vx:P.dx*240,vy:P.dy*240});return true},
  ai:h=>uBest(h,600)},
 ranger:{n:'Arrow Rain',t:'point',r:900,cd:75,col:'#9be38a',d:'Loose a volley into the sky. After 0.6s arrows rain on a wide area for 3s, hurting and slowing enemies by 40%',
  go(h,P){uWarn(P.x,P.y,260,.6,'#9be38a');uLater(.6,()=>{G.fields.push({x:P.x,y:P.y,r:260,t:3,src:h,dps:UB(h)*1.05,slow:.4,tick:0,ult:1});uZone(h,'ranger',P.x,P.y,260,3)});return true},
  ai:h=>uBest(h,860)},
 rook:{n:'Kraken’s Call',t:'point',r:650,cd:90,col:'#e6c07a',d:'The sea answers: after 0.7s giant tentacles burst from the ground, stunning enemies for 1.3s and thrashing the area for 3s',
  go(h,P){uWarn(P.x,P.y,240,.7,'#e6c07a');uLater(.7,()=>{aoe(h,P.x,P.y,240,UB(h)*2.5,CC({stun:1.3}),false,true);G.fields.push({x:P.x,y:P.y,r:240,t:3,src:h,dps:UB(h)*.4,slow:.35,tick:.4,ult:1});
     uZone(h,'rook',P.x,P.y,240,3);shake(h===G.me?8:0)});return true},
  ai:h=>uBest(h,620)},
 sable:{n:'Death Warrant',t:'self',r:1500,cd:85,col:'#bdb7ff',d:'Mark every enemy hero you can see within 1500. After 1.2s a seeking bolt hits each one, harder the more health they are missing',
  go(h){const ts=uFoeHeroes(h,h.x,h.y,1500);if(!ts.length)return false;for(const o of ts)uFx({k:'umark',x:o.x,y:o.y,h:o,t:1.2,T:1.2,col:'#bdb7ff'});
   uLater(1.2,()=>{if(h.dead)return;for(const o of ts)if(!o.dead)homing(h,o,UB(h)*2.2+(o.maxHp-o.hp)*.15,{v:950,r:8,col:'#bdb7ff',atk:false,life:4,fin:true})});return true},
  ai:h=>{const ts=uFoeHeroes(h,h.x,h.y,1500);return ts.length>=2||ts.some(o=>o.hp<o.maxHp*.5)}},
 talon:{n:'Hurricane Quiver',t:'self',r:0,cd:80,col:'#ffb0e0',d:'For 6s every attack also fires at 2 more enemies, and you attack 40% faster and move 30% faster',
  go(h){h.ultA=6;h.ultK='talon';h.rageT=6;h.rageV=.4;h.spdT=6;h.spdV=.3;uFx({k:'ushock',x:h.x,y:h.y,r:150,t:.5,T:.5,col:'#ffb0e0'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,h.st.rng+120).length>0},
 lumen:{n:'Dawnbringer',t:'self',r:550,cd:120,col:'#fff2a8',d:'Bring the dawn: allies within 550 heal 30% and gain a shield, and your most recently fallen ally rises at your side with 40% health',
  go(h){let did=false;for(const a of[h,...allies(h,550).filter(a=>a!==h)]){uHeal(a,a.maxHp*.3);a.sh=(a.sh||0)+a.maxHp*.2;did=true}
   const fallen=heroes().filter(o=>o.dead&&o.team===h.team&&o!==h).sort((a,b)=>b.respawn-a.respawn)[0];
   if(fallen){revive(fallen);fallen.x=uClampX(h.x-h.fx*40+20);fallen.y=uClampY(h.y-h.fy*40);fallen.hp=fallen.maxHp*.4;fallen.fhT=0;uFx({k:'urise',x:fallen.x,y:fallen.y,h:fallen,t:1.4,T:1.4,col:'#fff2a8'});UI.teamBanner(h.team,h.H.name+' brought '+fallen.H.name+' back!','An enemy hero rose again')}
   uZone(h,'lumen',h.x,h.y,550,1.4);return did||!!fallen},
  ai:h=>heroes().some(o=>o.dead&&o.team===h.team&&o.respawn>8)||allies(h,550).some(a=>a.hp<a.maxHp*.35&&uFoeHeroes(h,a.x,a.y,500).length>0)},
 bramble:{n:'Wrath of the Wildwood',t:'point',r:600,cd:90,col:'#8fd77a',d:'The forest wakes: roots burst out over a wide area, binding enemies for 1.5s, and two treant saplings rise to fight for 10s',
  go(h,P){uWarn(P.x,P.y,300,.4,'#8fd77a');uLater(.4,()=>{if(h.dead)return;aoe(h,P.x,P.y,300,UB(h)*2,CC({stun:1.5}),false,true);uFx({k:'uroots',x:P.x,y:P.y,r:300,t:1.6,T:1.6,col:'#8fd77a'});
     for(const s of[-1,1]){petSpawn(h,'treant',{hp:520,m:.6,dur:10});const p=G.units[G.units.length-1];p.x=uClampX(P.x+s*50);p.y=uClampY(P.y);p.r=15}});return true},
  ai:h=>uBest(h,560)},
 chime:{n:'Grand Finale',t:'self',r:320,cd:90,col:'#ffd08a',d:'Play the last movement: allies within 550 attack 35% faster, move 25% faster and deal 25% more damage for 6s, and enemies near you are spellbound for 1.2s',
  go(h){for(const a of[h,...allies(h,550).filter(a=>a!==h)]){a.rageT=6;a.rageV=.35;a.spdT=6;a.spdV=.25;a.furyT=Math.max(a.furyT||0,6)}aoe(h,h.x,h.y,320,UB(h)*1.6,CC({stun:1.2}),false,true);
   uFx({k:'unotes',x:h.x,y:h.y,r:550,t:1.4,T:1.4,col:'#ffd08a'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,320).length>0||(uFoeHeroes(h,h.x,h.y,600).length>0&&allies(h,550).length>=3)}};
for(const k in ULT)HEROES[k].ult=ULT[k];
const SKD_ULT=k=>ULT[k]?ULT[k].d+'. Unlocks at level '+ULT_LV+'.':'';

// ---------- casting ----------
function ultra(h,aim){if(!h||h.kind!=='hero')return false;const U=ULT[h.key];if(!U)return false;
  if(!ultOn(h)){UI.flashFor(h,'Ultimate unlocks at level '+ULT_LV);return false}
  if(h.dead||h.ultCd>0)return false;
  if(h.stunT>0||h.silT>0||h.tauntT>0||h.chanT>0){UI.flashFor(h,h.stunT>0?'Stunned':h.silT>0?'Silenced':h.tauntT>0?'Taunted':'Channelling');return false}
  const P=uAim(h,U,aim);if(U.t==='target'&&!P.t&&!uBest(h,U.r)){UI.flashFor(h,'No enemy hero in range');return false}
  h.fx=P.dx;h.fy=P.dy;if(!U.go(h,P)){UI.flashFor(h,'No target in range');return false}
  h.ultCd=U.cd*(1-cdr(h)*.5);h.recallT=0;h.stealthT=h.key==='nyx'?h.stealthT:0;h.castA=1;h.fhT=0;h.ultUses=(h.ultUses||0)+1;
  uFx({k:'ultcast',x:h.x,y:h.y,h,key:h.key,t:1.6,T:1.6,col:U.col});
  if(near(h.x,h.y))Snd.play('fin');
  return true}

// ---------- lasting zones ----------
const ZONE={
 warden:{},nyx:{},lumen:{},isolde:{},ranger:{},rook:{},mystic:{},
 tidewall:{tick(z,dt){const h=z.src;for(const o of uFoes(h,z.x,z.y,z.r+40))if(uCanMove(o)){const dx=z.x-o.x,dy=z.y-o.y,d=Math.hypot(dx,dy)||1,v=Math.min(d,150*dt);o.x+=dx/d*v;o.y+=dy/d*v;o.slowT=.5;o.slow=.35}
   z.tick-=dt;if(z.tick<=0){z.tick=.5;aoe(h,z.x,z.y,z.r,UB(h)*.45*.5,null,false,true)}},
  end(z){const h=z.src;if(h.dead)return;aoe(h,z.x,z.y,z.r,UB(h)*1.8,o=>{if(uCanMove(o))uAir(o,1.2)},false,true);uFx({k:'ugeyser',x:z.x,y:z.y,r:z.r,t:1,T:1,col:'#5fd6e8'});if(near(z.x,z.y))Snd.play('boom')}},
 zephra:{tick(z,dt){const h=z.src;z.x=uClampX(z.x+z.vx*dt);z.y=uClampY(z.y+z.vy*dt);z._hit=z._hit||new Set();
   for(const o of uFoes(h,z.x,z.y,z.r+40))if(uCanMove(o)){const dx=z.x-o.x,dy=z.y-o.y,d=Math.hypot(dx,dy)||1,v=Math.min(d,180*dt);o.x+=dx/d*v+z.vx*dt*.8;o.y+=dy/d*v+z.vy*dt*.8;clampU(o);if(!z._hit.has(o)&&d<z.r){z._hit.add(o);uAir(o,.8)}}
   z.tick-=dt;if(z.tick<=0){z.tick=.4;aoe(h,z.x,z.y,z.r,UB(h)*.75*.4,null,false,true)}}}};
HOOK.update.push(dt=>{G.ults=G.ults||[];
  for(const z of G.ults){z.t-=dt;const Z=ZONE[z.k];if(Z&&Z.tick)Z.tick(z,dt);if(z.t<=0&&Z&&Z.end)Z.end(z)}G.ults=G.ults.filter(z=>z.t>0);
  for(const h of G.units){if(h.kind!=='hero')continue;if(h.ultCd>0)h.ultCd=Math.max(0,h.ultCd-dt);if(h.dead){if(h.ultA>0){h.ultA=0;h.ultK=null}continue}
    if(h.ultA>0){h.ultA-=dt;if(h.ultA<=0){h.ultA=0;h.ultK=null;continue}
      if(h.ultK==='grumhorn'&&h.dashT>0){for(const o of uFoes(h,h.x,h.y,64))if(!h._ghit.has(o)){h._ghit.add(o);hurt(h,o,UB(h)*2.2);if(uCanMove(o))uAir(o,1)}}
      else if(h.ultK==='volt'){h._zt=(h._zt||0)-dt;if(h._zt<=0){h._zt=.45;const ts=uFoes(h,h.x,h.y,330).sort((a,b)=>(b.kind==='hero')-(a.kind==='hero')||dist(h,a)-dist(h,b)).slice(0,3);
          for(const o of ts){hurt(h,o,UB(h)*.55);uFx({k:'uzap',x:h.x,y:h.y-20,x2:o.x,y2:o.y,t:.25,T:.25,col:'#ffe94d'})}if(ts.length&&near(h.x,h.y))Snd.play('shot',.05)}}
      else if(h.ultK==='pyra'){h._pt=(h._pt||0)-dt;if(h._pt<=0){h._pt=.3;G.fields.push({x:h.x,y:h.y,r:52,t:2.4,src:h,dps:UB(h)*.5,tick:.2,ult:1,fire:1})}}}}});
// a hero dropping to level 10 is not possible, but one jumping past it (a rush match, a big kill) still gets the notice
{const _gx=gainXp;gainXp=function(h,a){const l=h.lv;_gx(h,a);if(h.kind==='hero'&&l<ULT_LV&&h.lv>=ULT_LV&&ULT[h.key]){h.ultCd=0;uFx({k:'uunlock',x:h.x,y:h.y,h,t:2,T:2,col:ULT[h.key].col});
  UI.bannerFor(h,'Ultimate unlocked: '+ULT[h.key].n+'!');UI.flashFor(h,'Press R or tap the gold button','lvl')}}}

// ---------- rules ----------
{const _h=hurt;hurt=function(src,t,a,atk){
  if(t&&!t.dead&&G.ults&&G.ults.length){for(const z of G.ults)if(z.k==='warden'&&z.team===t.team&&Math.hypot(t.x-z.x,t.y-z.y)<z.r){a*=.55;break}}
  const hp0=t?t.hp:0,r=_h(src,t,a,atk);
  if(src&&src.ultK==='brakka'&&src.ultA>0&&t&&t.kind!=='tower'&&t.kind!=='crate')healU(src,Math.max(0,hp0-(t.dead?0:t.hp))*.35,true);
  return r}}
{const _d=die;die=function(t,src){
  if(!t.dead&&t.kind==='hero'&&t.ultK==='pyra'&&t.ultA>0){t.ultA=0;t.ultK=null;t.hp=t.maxHp*.45;t.stunT=0;aoe(t,t.x,t.y,220,UB(t)*1.8,null,false,true);
    uFx({k:'urise',x:t.x,y:t.y,h:t,t:1.4,T:1.4,col:'#ff7a3a'});UI.flashFor(t,'Reborn from the ashes!');if(near(t.x,t.y))Snd.play('boom');return}
  return _d(t,src)}}
{const _ta=tryAttack;tryAttack=function(u,t){const b=u.atkCd,r=_ta(u,t);
  if(r&&b<=0&&u.atkCd>0&&u.ultK==='talon'&&u.ultA>0){const more=uFoes(u,u.x,u.y,u.st.rng+80).filter(o=>o!==t).sort((a,b)=>(b.kind==='hero')-(a.kind==='hero')||dist(u,a)-dist(u,b)).slice(0,2);
    for(const o of more)homing(u,o,u.st.dmg*.7,{v:640,r:5,col:'#ffb0e0'})}
  return r}}
{const _sw=setupWorld;setupWorld=function(...a){const r=_sw(...a);G.ults=[];return r}}

// ---------- AI ----------
// every AI hero checks its ultimate a few times a second; easier bots are slower to see the moment
{const _au=aiUpdate;aiUpdate=function(h,dt){
  if(!h.ai)return;
  if(ultReady(h)&&!(h.recallT>0)&&!(h.stunT>0)&&!(h.silT>0)&&!(h.tauntT>0)&&!(h.chanT>0)){h._uai=(h._uai||0)-dt;h._ultHold=(h._ultHold||0)+dt;if(h._uai<=0){h._uai=SET.diff==='easy'?1.2:SET.diff==='hard'?.2:.45;
    const U=ULT[h.key];let w=U&&U.ai(h);
    // a ready ultimate is not saved for the whole fight: after a few seconds, spend it on the best target in range
    if(!w&&h._ultHold>6)w=U.t==='self'?(uFoeHeroes(h,h.x,h.y,700).length>0||h.hp<h.maxHp*.85):uBest(h,(U.r||400)+40);
    if(w){const t=w&&w.kind==='hero'?w:(U.t==='self'?null:uBest(h,(U.r||0)+40));
      const aim=t?(()=>{const d=dist(h,t)||1;return{dx:(t.x-h.x)/d,dy:(t.y-h.y)/d,f:Math.min(1,d/Math.max(1,U.r||1))}})():null;if(ultra(h,aim)){h._ultHold=0;return}}}}
  else h._ultHold=0;
  return _au(h,dt)}}
