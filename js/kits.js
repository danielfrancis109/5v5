// ===== Ascent Arena — signature specials, modelled on the ability archetypes used across MOBAs =====
// taunt, knock-up (airborne), transform, attack-speed frenzy, untargetable phase strike, summons, clones, traps, walls,
// arena traps, channelled barrages, wind-up shots, map-wide ultimates, silence, guardian saves, cooldown reset on kill.
// Loaded after items_ai.js, before ui.js.

// ---------- descriptions ----------
Object.assign(SKD,{
  taunt:p=>`Taunt enemies within ${p.r} for ${p.dur}s: they must attack you. Take 30% less damage for 3s`,
  transform:p=>`Transform for ${p.dur}s: larger, a new tint, +40% damage, faster attacks, a shield, and cleaving strikes`,
  speed:p=>`+${Math.round((p.v||.55)*100)}% move speed for ${p.dur}s, leaving afterimages`,
  power:p=>`+${Math.round((p.dmg||.35)*100)}% damage and +${Math.round((p.as||.45)*100)}% attack speed for ${p.dur}s`,
  frenzy:p=>`For ${p.dur}s each hit adds 10% attack speed, stacking 8 times`,
  phase:p=>`Become untargetable and strike up to ${p.n} enemies in a flash`,
  summon:p=>`Summon a ${p.pet==='treant'?'treant':'fire spirit'} that fights beside you for ${p.dur}s`,
  clone:p=>`Leave ${p.n||1} decoy ${p.n>1?'copies':'copy'} that fight at reduced damage for ${p.dur}s and draw enemies off you`,
  trap:p=>'Set a hidden trap (up to 3) that stuns and damages the first enemy to step on it',
  wall:p=>`Raise a wall that blocks movement for ${p.dur}s`,
  arena:p=>`Ring an area for ${p.dur}s: enemies inside can’t escape`,
  channel:p=>`Stand still and fire a ${p.dur}s barrage in a cone`,
  windup:p=>'Wind up for 0.8s, then fire a huge piercing shot across the map',
  global:p=>'After 1 second, strike every visible enemy hero on the whole map',
  silence:p=>`Blast around you and silence enemy heroes for ${p.sil}s: no skills`,
  guardian:p=>`The weakest nearby ally (or you) can’t die for ${p.dur}s and heals 15%`});
const _nova=SKD.nova,_leap=SKD.leap,_dash=SKD.dash,_zone=SKD.zone,_charge=SKD.charge;
SKD.nova=p=>_nova(p)+(p.air?`, knock up ${p.air}s`:'');SKD.leap=p=>_leap(p)+(p.air?`, knock up ${p.air}s`:'');SKD.zone=p=>_zone(p)+(p.air?', knocking enemies up first':'');
SKD.dash=p=>_dash(p)+(p.reset?'. Resets on a hero takedown':'');SKD.charge=p=>_charge(p)+(p.air?', knocking up':'');

// ---------- new kits: one or two signature specials per hero ----------
const KIT={
 warden:{2:['Challenge','taunt',28,170,{r:170,dur:1.6}]},
 bastion:{1:['Stone Rampart','wall',16,260,{dur:4,n:6}]},
 grumhorn:{2:['Titan Rage','transform',40,0,{dur:8}]},
 tidewall:{2:['Leviathan Crash','nova',30,170,{m:2.4,r:180,air:1.2}]},
 lancer:{0:['Charge','charge',8,220,{m:1.3,len:200,air:.5}]},
 brakka:{1:['Blood Frenzy','power',16,0,{dur:6,dmg:.4,as:.45}]},
 vael:{2:['Sun Court','arena',34,320,{r:170,dur:3.5,m:1.6}]},
 kaida:{0:['Flash Step','dash',6,200,{m:1.1,reset:1}],2:['Hundred Fists','power',24,0,{dur:5,dmg:.3,as:.7}]},
 jiro:{1:['Gale Step','speed',12,0,{v:.55,dur:5}],2:['Thousand Cuts','phase',26,320,{m:1.6,n:4}]},
 reaver:{0:['Lunge','dash',6,190,{m:1.4,reset:1}],1:['Twin Shadows','clone',16,0,{dur:6,n:2,m:.35}]},
 nyx:{1:['Shade Double','clone',18,0,{dur:6,n:2,m:.35}]},
 kestrel:{2:['Hawk Form','transform',28,0,{dur:8}]},
 vesper:{1:['Wail','silence',11,120,{m:1.2,r:130,sil:1.5}]},
 pyra:{1:['Fire Spirit','summon',20,0,{pet:'spirit',dur:12,m:.55,hp:420}]},
 isolde:{1:['Ice Wall','wall',16,260,{dur:4,n:6,ice:1}]},
 volt:{2:['Storm Call','global',60,0,{m:2.6}]},
 zephra:{2:['Cyclone','zone',24,260,{m:1,r:150,dur:4,slow:.3,air:.8}]},
 ranger:{2:['Long Shot','windup',22,900,{m:3.6,range:950}]},
 rook:{2:['Broadside','channel',26,420,{m:.7,dur:2}]},
 sable:{1:['Bear Trap','trap',8,260,{m:1.5,stun:1.2}]},
 talon:{1:['Feather Frenzy','frenzy',16,0,{dur:5}]},
 lumen:{2:['Last Light','guardian',60,400,{dur:2.5}]},
 bramble:{2:['Treant','summon',30,0,{pet:'treant',dur:14,m:.7,hp:900}]},
 chime:{2:['Crescendo','silence',24,180,{m:2,r:185,sil:2,stun:.6}]}};
for(const k in KIT)for(const i in KIT[k]){const[n,t,cd,r,p]=KIT[k][i],s=HEROES[k].sk[i];Object.assign(s,{n,t,cd,r,p,d:SKD[t](p)})}
for(const t of['transform','frenzy','clone','summon','global','guardian','taunt','silence','speed','power'])SELF.add(t);
for(const t of['windup','channel'])LINE_T.add(t);for(const t of['trap','wall','arena'])POINT_T.add(t);

// ---------- status helpers ----------
const dirTo=(h,t)=>dirOf(h,t);
G.traps=[];G.arenas=[];G.walls=[];
const tick=(u,k,dt)=>{if(u[k]>0)u[k]-=dt};

// ---------- the specials ----------
SK.taunt=(h,t,p)=>{let n=0;for(const o of G.units)if(!o.dead&&o.team!==h.team&&o.team!==2&&o.kind!=='tower'&&o.kind!=='ward'&&dist(o,h)<p.r+o.r&&!(o.ccImm>0)){o.tauntT=p.dur;o.tauntBy=h;n++}
  h.drT=3;G.fx.push({k:'ring',x:h.x,y:h.y,r:p.r,t:.6,T:.6,col:'#ff5a3a'});burst(h.x,h.y,'#ff7a5c',20,200);return n>0||!h.ai};
SK.transform=(h,t,p)=>{h.bigT=p.dur||8;h.sh=Math.max(h.sh,0)+h.maxHp*.25;h.formAtk='cleave';h.form=h.key;
  G.fx.push({k:'ring',x:h.x,y:h.y,r:120,t:.7,T:.7,col:h.col});burst(h.x,h.y,h.col,36,220,50);shake(h===G.me?6:2);return true};
SK.frenzy=(h,t,p)=>{h.frzT=p.dur;h.frz=0;burst(h.x,h.y,'#ff4a3a',16,120,40);return true};
SK.phase=(h,t,p)=>{const ts=G.units.filter(o=>!o.dead&&o.team!==h.team&&(o.kind==='hero'?o.vis:o.kind==='minion'||o.kind==='monster')&&dist(o,h)<320).sort((a,b)=>(b.kind==='hero')-(a.kind==='hero')||dist(h,a)-dist(h,b)).slice(0,p.n);
  if(!ts.length)return false;h.phaseT=.25+ts.length*.17;const d=h.st.dmg*p.m;
  ts.forEach((o,i)=>G.timers.push({t:.1+i*.17,f:()=>{if(h.dead)return;G.fx.push({k:'ghost',x:h.x,y:h.y,h,t:.3,T:.3});if(!o.dead){h.x=o.x-24+i%2*48;h.y=o.y-12;hurt(h,o,d);G.fx.push({k:'bigslash',x:h.x,y:h.y,r:40,a:Math.atan2(o.y-h.y,o.x-h.x),t:.25,T:.25,col:h.col})}}}));return true};
function petSpawn(h,kind,p){const hp=p.hp*(1+h.lv*.12);G.units.push({kind:'minion',pet:kind,owner:h,team:h.team,col:h.col,x:h.x+h.fx*30,y:h.y+h.fy*30,r:kind==='treant'?18:12,hp,maxHp:hp,dmg:h.st.dmg*p.m,rng:kind==='spirit'?150:kind==='clone'?h.st.rng:30,spd:kind==='treant'?55:75,atkCd:0,as:kind==='clone'?h.st.as:.9,stunT:0,slowT:0,slow:0,life:p.dur});burst(h.x,h.y,h.col,16,140)}
SK.summon=(h,t,p)=>{petSpawn(h,p.pet,p);return true};
SK.speed=(h,t,p)=>{h.spdT=p.dur||5;h.spdV=p.v||.55;G.fx.push({k:'ring',x:h.x,y:h.y,r:64,t:.5,T:.5,col:'#7fe0ff'});burst(h.x,h.y,'#bff6ff',18,160);return true};
SK.power=(h,t,p)=>{h.powT=p.dur||6;h.powD=p.dmg||.35;h.powA=p.as||.45;G.fx.push({k:'ring',x:h.x,y:h.y,r:70,t:.55,T:.55,col:'#ff6a3a'});burst(h.x,h.y,'#ffb04a',20,170,30);return true};
SK.clone=(h,t,p)=>{const n=Math.max(1,Math.min(2,p.n||1)),life=p.dur||5;
  for(let i=0;i<n;i++){const hp=(p.hp||280)*(1+h.lv*.12),ang=i?1:-.7;
    G.units.push({kind:'minion',pet:'clone',decoy:1,owner:h,team:h.team,col:h.col,x:h.x+Math.cos(ang)*42,y:h.y+Math.sin(ang)*42,r:16,hp,maxHp:hp,dmg:h.st.dmg*(p.m||.35),rng:Math.min(h.st.rng,120),spd:78,atkCd:.2,as:h.st.as*.85,stunT:0,slowT:0,slow:0,life,fx:h.fx,fy:h.fy})}
  G.fx.push({k:'ring',x:h.x,y:h.y,r:80,t:.45,T:.45,col:h.col});burst(h.x,h.y,'#d7c6ff',24,190);return true};
SK.trap=(h,t,p)=>{const x=t?t.x:h.x+h.fx*120,y=t?t.y:h.y+h.fy*120;const mine=G.traps.filter(q=>q.src===h);if(mine.length>=3)G.traps.splice(G.traps.indexOf(mine[0]),1);G.traps.push({x,y,src:h,team:h.team,arm:.6,life:60,p});return true};
SK.wall=(h,t,p)=>{const[dx,dy]=dirTo(h,t),D=t?Math.min(dist(h,t),p.range||240):180,cx0=h.x+dx*D,cy0=h.y+dy*D,px=-dy,py=dx,w={until:G.T+p.dur,parts:[],ice:!!p.ice};
  for(let i=0;i<p.n;i++){const o=(i-(p.n-1)/2)*34,r={x:cx0+px*o,y:cy0+py*o,r:20,temp:1};ROCKS.push(r);w.parts.push(r)}G.walls.push(w);burst(cx0,cy0,p.ice?'#dff4ff':'#c9b48a',20,160);return true};
SK.arena=(h,t,p)=>{const x=t?t.x:h.x,y=t?t.y:h.y,ins=G.units.filter(o=>!o.dead&&o.team!==h.team&&o.team!==2&&o.kind!=='tower'&&Math.hypot(o.x-x,o.y-y)<p.r);
  G.arenas.push({x,y,r:p.r,until:G.T+p.dur,team:h.team,ins});aoe(h,x,y,p.r,h.st.dmg*p.m);return true};
SK.channel=(h,t,p)=>{const[dx,dy]=dirTo(h,t),a=Math.atan2(dy,dx);h.chanT=p.dur;const n=Math.round(p.dur/.15);
  for(let i=0;i<n;i++)G.timers.push({t:i*.15,f:()=>{if(h.dead||h.stunT>0||!(h.chanT>0))return;const b=a+(Math.random()-.5)*.6;shot(h,Math.cos(b),Math.sin(b),{v:560,range:420,dmg:h.st.dmg*p.m,r:7,col:'#ffb04a'});if(near(h.x,h.y))Snd.play('shot',.05)}});return true};
SK.windup=(h,t,p)=>{const[dx,dy]=dirTo(h,t);h.chanT=.8;h.windDir=[dx,dy];G.timers.push({t:.8,f:()=>{if(h.dead||h.stunT>0)return;shot(h,dx,dy,{v:1300,range:p.range,dmg:h.st.dmg*p.m,r:13,pierce:true,col:'#fff2c0',fin:true});shake(h===G.me?5:0);if(near(h.x,h.y))Snd.play('boom')}});return true};
SK.global=(h,t,p)=>{const ts=heroes().filter(o=>!o.dead&&o.team!==h.team&&o.vis);if(!ts.length&&h.ai)return false;UI.banner(h.H.name+' calls down a storm across the map!');
  for(const o of ts)G.fx.push({k:'warn',x:o.x,y:o.y,r:60,t:1,T:1});G.timers.push({t:1,f:()=>{for(const o of ts)if(!o.dead){hurt(h,o,h.st.dmg*p.m);G.fx.push({k:'bolt',x:o.x,y:o.y,t:.3,T:.3})}}});return true};
SK.silence=(h,t,p)=>{aoe(h,h.x,h.y,p.r,h.st.dmg*p.m,CC({sil:p.sil,stun:p.stun}));G.fx.push({k:'ring',x:h.x,y:h.y,r:p.r,t:.6,T:.6,col:'#c9a2ff'});return true};
SK.guardian=(h,t,p)=>{const a=allies(h,400).sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0]||h;if(h.ai&&a.hp>a.maxHp*.35)return false;a.guardT=p.dur;healU(a,a.maxHp*.15);burst(a.x,a.y,'#fff2a8',24,120,60);return true};

// ---------- rules that make them work ----------
{const _h=hurt;hurt=function(src,t,a,atk){if(!t||t.dead)return _h(src,t,a,atk);if(t.phaseT>0)return;if(t.drT>0)a*=.7;
  if(src&&src.bigT>0){a*=1.4;if(atk&&!G._cleave){G._cleave=1;for(const o of G.units)if(o!==t&&!o.dead&&o.team!==src.team&&o.team!==2&&o.kind!=='tower'&&dist(o,t)<75+o.r)_h(src,o,a*.4,false);G._cleave=0}}
  if(src&&src.powT>0)a*=1+(src.powD||.35);
  if(src&&src.frzT>0&&atk)src.frz=Math.min(8,(src.frz||0)+1);return _h(src,t,a,atk)}}
{const _ab=asBonus;asBonus=function(u){return _ab(u)+(u.frzT>0?.1*(u.frz||0):0)+(u.bigT>0?.3:0)+(u.powT>0?(u.powA||.45):0)}}
{const _c=cast;cast=function(h,i,aim){if(h.silT>0||h.tauntT>0||h.chanT>0){UI.flashFor(h,h.silT>0?'Silenced':h.tauntT>0?'Taunted':'Channelling');return false}const r=_c(h,i,aim);if(r&&h.H.sk[i].p.reset){h.resetI=i;h.resetT=G.T+3}return r}}
{const _d=die;die=function(t,src){if(!t.dead&&t.kind==='hero'&&t.guardT>0){t.hp=1;return}const was=t.dead;_d(t,src);
  if(!was&&t.kind==='hero'){const credit=[src,...(t.contrib?[...t.contrib.keys()]:[])];for(const h of new Set(credit))if(h&&h.kind==='hero'&&h.resetT>G.T){h.cds[h.resetI]=0;h.resetT=0;UI.flashFor(h,'Reset!')}}}}
function forced(u,dt){const by=u.tauntBy;if(!(u.tauntT>0)||!by||by.dead)return false;if(!tryAttack(u,by))goTo(u,by.x,by.y,dt);return true}
{const _a=aiUpdate;aiUpdate=function(h,dt){if(h.chanT>0||forced(h,dt))return;return _a(h,dt)}}
{const _p=playerUpdate;playerUpdate=function(h,dt){if(h.chanT>0||forced(h,dt))return;return _p(h,dt)}}
{const _m=monsterUpdate;monsterUpdate=function(m,dt){if(forced(m,dt))return;return _m(m,dt)}}
{const _mu=minionUpdate;minionUpdate=function(m,dt){if(forced(m,dt))return;if(m.pet){m.life-=dt;if(m.life<=0||m.owner.dead){m.dead=true;burst(m.x,m.y,m.col,10,100);return}
    const o=m.owner,e=nearestEnemy(m,260,x=>dist(x,o)<480);if(e){if(!tryAttack(m,e))goTo(m,e.x,e.y,dt)}else if(dist(m,o)>70)goTo(m,o.x-o.fx*40,o.y-o.fy*40,dt);return}return _mu(m,dt)}}
HOOK.update.push(dt=>{for(const u of G.units){if(u.dead)continue;for(const k of['tauntT','airT','bigT','frzT','phaseT','silT','guardT','chanT','drT','powT'])tick(u,k,dt);
  if(u.kind==='hero'&&(u.spdT>0||u.bigT>0||u.powT>0)&&(u._ghostAt||0)<=G.T){u._ghostAt=G.T+.14;G.fx.push({k:'ghost',x:u.x-u.fx*16,y:u.y-u.fy*16,h:u,t:.3,T:.3})}}
  for(const q of G.traps){q.life-=dt;q.arm-=dt;if(q.arm>0)continue;const o=G.units.find(u=>!u.dead&&u.team!==q.team&&u.team!==2&&(u.kind==='hero'||u.kind==='minion')&&Math.hypot(u.x-q.x,u.y-q.y)<34);
    if(o){q.life=0;hurt(q.src,o,q.src.st.dmg*q.p.m);stunU(o,q.p.stun);burst(q.x,q.y,'#cfd6df',14,140);if(near(q.x,q.y))Snd.play('hit')}}G.traps=G.traps.filter(q=>q.life>0);
  for(const w of G.walls)if(G.T>w.until){for(const r of w.parts){const i=ROCKS.indexOf(r);if(i>=0)ROCKS.splice(i,1)}w.done=1}G.walls=G.walls.filter(w=>!w.done);
  for(const A of G.arenas){for(const u of A.ins){if(u.dead)continue;const dx=u.x-A.x,dy=u.y-A.y,d=Math.hypot(dx,dy)||1,m=A.r-u.r-4;if(d>m){u.x=A.x+dx/d*m;u.y=A.y+dy/d*m}}}G.arenas=G.arenas.filter(A=>G.T<A.until)});
// AI: use map-wide and guardian ultimates sensibly
{const _ac=aiCast;aiCast=function(h,t){const g=h.H.sk.findIndex(s=>s.t==='global');if(g>=0&&skReady(h,g)&&h.cds[g]<=0&&heroes().some(o=>!o.dead&&o.team!==h.team&&o.vis&&o.hp<o.maxHp*.45))if(cast(h,g))return;
  const gd=h.H.sk.findIndex(s=>s.t==='guardian');if(gd>=0&&skReady(h,gd)&&h.cds[gd]<=0&&allies(h,400).some(a=>a.hp<a.maxHp*.3))if(cast(h,gd))return;return _ac(h,t)}}

// ---------- drawing: airborne lift, giant form, phasing, pets, traps, walls, arenas ----------
const lift=u=>u.airT>0?Math.sin((1-u.airT/u.airT0)*Math.PI)*34:0;
{const _dh=drawHero;drawHero=function(h){const L=lift(h);h.y-=L;
  if(h.spdT>0){cx.save();cx.strokeStyle='#7fe0ff';cx.globalAlpha=.55+.2*Math.sin(G.T*8);cx.lineWidth=3;cx.beginPath();cx.ellipse(h.x,h.y+h.r*.7,h.r*1.8,h.r*.7,0,0,7);cx.stroke();cx.restore()}
  if(h.powT>0){cx.save();cx.strokeStyle='#ff8a3a';cx.globalAlpha=.6;cx.lineWidth=3;cx.beginPath();cx.arc(h.x,h.y-h.r*.2,h.r*1.7+Math.sin(G.T*7)*3,0,7);cx.stroke();cx.restore()}
  cx.save();if(h.bigT>0){const form=h.form||h.key,hawk=form==='kestrel',bull=form==='grumhorn',fire=form==='emberhide';
    cx.translate(h.x,h.y);cx.scale(1.75,1.75);cx.translate(-h.x,-h.y);
    cx.fillStyle=hawk?'rgba(126,200,255,.35)':bull?'rgba(180,140,90,.4)':'rgba(255,90,30,.4)';cx.beginPath();cx.arc(h.x,h.y,h.r*2.4+Math.sin(G.T*6)*3,0,7);cx.fill();
    if(hawk){cx.fillStyle='#d7ecff';cx.beginPath();cx.moveTo(h.x-h.r,h.y-h.r);cx.quadraticCurveTo(h.x-h.r*3.4,h.y-h.r*2.2,h.x-h.r*2.6,h.y);cx.quadraticCurveTo(h.x-h.r*3,h.y-h.r*.2,h.x-h.r,h.y-h.r*.2);cx.fill();
      cx.beginPath();cx.moveTo(h.x+h.r,h.y-h.r);cx.quadraticCurveTo(h.x+h.r*3.4,h.y-h.r*2.2,h.x+h.r*2.6,h.y);cx.quadraticCurveTo(h.x+h.r*3,h.y-h.r*.2,h.x+h.r,h.y-h.r*.2);cx.fill()}
    if(bull){cx.strokeStyle='#6b4a2c';cx.lineWidth=5;cx.beginPath();cx.moveTo(h.x-h.r*.4,h.y-h.r*1.6);cx.quadraticCurveTo(h.x-h.r*1.4,h.y-h.r*2.6,h.x-h.r*1.1,h.y-h.r*1.2);cx.moveTo(h.x+h.r*.4,h.y-h.r*1.6);cx.quadraticCurveTo(h.x+h.r*1.4,h.y-h.r*2.6,h.x+h.r*1.1,h.y-h.r*1.2);cx.stroke()}
    if(fire||!hawk&&!bull){cx.fillStyle='#ff6a2a';for(let i=0;i<6;i++){const a=i/6*6.28+G.T*3;cx.beginPath();cx.moveTo(h.x+Math.cos(a)*h.r,h.y+Math.sin(a)*h.r*.6);cx.lineTo(h.x+Math.cos(a)*h.r*2.1,h.y+Math.sin(a)*h.r*1.2-h.r*.4);cx.lineTo(h.x+Math.cos(a+.4)*h.r,h.y+Math.sin(a+.4)*h.r*.6);cx.fill()}}
    if(h.phaseT>0)cx.globalAlpha=.35}
  _dh(h);cx.restore();h.y+=L;
  if(h.bigT>0){const name=h.key==='kestrel'?'HAWK':h.key==='grumhorn'?'TITAN':'MOLTEN';cx.save();cx.fillStyle='rgba(8,6,4,.82)';cx.fillRect(h.x-28,h.y-h.r*3.4,56,16);cx.fillStyle='#ffe7ad';cx.font='800 13px Cinzel,serif';cx.textAlign='center';cx.fillText(name,h.x,h.y-h.r*3.4+12);cx.restore()}
  if(h.tauntT>0){cx.fillStyle='#ff5a3a';cx.font='900 16px Cinzel,serif';cx.textAlign='center';cx.fillText('!',h.x,h.y-h.r-70)}
  if(h.silT>0){cx.strokeStyle='#c9a2ff';cx.lineWidth=2;cx.beginPath();cx.arc(h.x+14,h.y-h.r-70,6,0,7);cx.moveTo(h.x+10,h.y-h.r-74);cx.lineTo(h.x+18,h.y-h.r-66);cx.stroke()}
  if(h.guardT>0){cx.strokeStyle='#fff2a8';cx.lineWidth=3;cx.beginPath();cx.ellipse(h.x,h.y-h.r*2.4,12,4,0,0,7);cx.stroke()}
  if(h.frzT>0&&h.frz){for(let i=0;i<h.frz;i++){cx.fillStyle='#ff4a3a';cx.fillRect(h.x-16+i*4,h.y+h.r+4,3,4)}}
  if(h.chanT>0&&h.windDir&&h.H.sk.some(s=>s.t==='windup')){cx.strokeStyle='rgba(255,242,192,.5)';cx.lineWidth=2;cx.setLineDash([10,8]);cx.beginPath();cx.moveTo(h.x,h.y);cx.lineTo(h.x+h.windDir[0]*900,h.y+h.windDir[1]*900);cx.stroke();cx.setLineDash([])}}}
{const _dm=drawMinion;drawMinion=function(u){const L=lift(u);u.y-=L;
  if(u.pet==='clone'){cx.save();cx.globalAlpha=.45;cx.translate(u.x-10,u.y);if(u.owner)drawHeroSprite(cx,Object.assign(Object.create(u.owner),{x:u.x-10,y:u.y,mv:true,hitT:-9}),G.T);cx.restore();
    cx.save();cx.globalAlpha=.75;if(u.owner)drawHeroSprite(cx,Object.assign(Object.create(u.owner),{x:u.x,y:u.y,mv:true,hitT:-9}),G.T);cx.restore();
    cx.strokeStyle='#d7c6ff';cx.globalAlpha=.8;cx.setLineDash([4,3]);cx.lineWidth=2;cx.beginPath();cx.arc(u.x,u.y,u.r+8,0,7);cx.stroke();cx.setLineDash([]);cx.globalAlpha=1;bar(u.x,u.y-u.r-24,30,3,u.hp/u.maxHp,TC[u.team])}
  else if(u.pet==='spirit'){const f=1+Math.sin(G.T*10)*.1,g=cx.createRadialGradient(u.x,u.y-10,2,u.x,u.y-10,22*f);g.addColorStop(0,'#fff2a8');g.addColorStop(.4,'#ff9d3a');g.addColorStop(1,'rgba(255,80,20,0)');cx.fillStyle=g;cx.beginPath();cx.arc(u.x,u.y-10,22*f,0,7);cx.fill();
    cx.fillStyle='#1b140c';cx.beginPath();cx.arc(u.x-4,u.y-12,2,0,7);cx.arc(u.x+4,u.y-12,2,0,7);cx.fill();bar(u.x,u.y-34,28,3,u.hp/u.maxHp,TC[u.team])}
  else if(u.pet==='treant'){const sw=Math.sin(G.T*6)*3;cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(u.x,u.y+14,18,6,0,0,7);cx.fill();cx.fillStyle='#5a3c22';cx.fillRect(u.x-9,u.y-18,18,32);cx.fillStyle='#6b4a2a';cx.fillRect(u.x-15,u.y-10+sw,6,18);cx.fillRect(u.x+9,u.y-10-sw,6,18);
    for(const[a,b,r]of[[-10,-26,12],[8,-28,13],[0,-38,14]]){const g=cx.createRadialGradient(u.x+a-3,u.y+b-4,1,u.x+a,u.y+b,r);g.addColorStop(0,'#8fd77a');g.addColorStop(1,'#2a5a22');cx.fillStyle=g;cx.beginPath();cx.arc(u.x+a,u.y+b,r,0,7);cx.fill()}
    cx.fillStyle='#ffe9a8';cx.beginPath();cx.arc(u.x-4,u.y-8,2,0,7);cx.arc(u.x+4,u.y-8,2,0,7);cx.fill();bar(u.x,u.y-58,34,3,u.hp/u.maxHp,TC[u.team])}
  else _dm(u);u.y+=L}}
{const _dmo=drawMonster;drawMonster=function(m){const L=lift(m);m.y-=L;_dmo(m);m.y+=L}}
HOOK.world.push(()=>{const me=G.me;if(!me)return;
  for(const q of G.traps){if(q.team!==me.team&&Math.hypot(me.x-q.x,me.y-q.y)>110)continue;cx.globalAlpha=q.arm>0?.4:.85;cx.strokeStyle='#cfd6df';cx.lineWidth=2.5;cx.beginPath();cx.arc(q.x,q.y,12,0,7);cx.stroke();
    for(let i=0;i<8;i++){const a=i/8*6.283;cx.beginPath();cx.moveTo(q.x+Math.cos(a)*12,q.y+Math.sin(a)*12);cx.lineTo(q.x+Math.cos(a)*17,q.y+Math.sin(a)*17);cx.stroke()}cx.globalAlpha=1}
  for(const w of G.walls)for(const r of w.parts){const g=cx.createLinearGradient(r.x-r.r,r.y-40,r.x+r.r,r.y);g.addColorStop(0,w.ice?'#f4fbff':'#b4a892');g.addColorStop(1,w.ice?'#7fc8ff':'#5d4f42');cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(r.x,r.y+8,r.r,r.r*.4,0,0,7);cx.fill();
    cx.fillStyle=g;cx.beginPath();cx.moveTo(r.x-r.r,r.y+6);cx.lineTo(r.x-r.r*.6,r.y-34);cx.lineTo(r.x,r.y-46);cx.lineTo(r.x+r.r*.6,r.y-34);cx.lineTo(r.x+r.r,r.y+6);cx.fill()}
  for(const A of G.arenas){const p=.6+Math.sin(G.T*6)*.2;cx.strokeStyle=`rgba(255,224,138,${p})`;cx.lineWidth=6;cx.beginPath();cx.arc(A.x,A.y,A.r,0,7);cx.stroke();
    for(let i=0;i<10;i++){const a=i/10*6.283+G.T*.5,x=A.x+Math.cos(a)*A.r,y=A.y+Math.sin(a)*A.r,g=cx.createLinearGradient(x,y-70,x,y);g.addColorStop(0,'rgba(255,242,192,0)');g.addColorStop(1,'rgba(255,224,138,.8)');cx.fillStyle=g;cx.fillRect(x-4,y-70,8,70)}}});

// charge and cyclone gain their knock-ups
SK.charge=(h,t,p)=>{const[dx,dy]=dirOf(h,t);line(h,dx,dy,p.len,24,h.st.dmg*p.m,false,CC(p));dash(h,dx,dy,p.len);face(h,t);return true};
{const _z=SK.zone;SK.zone=(h,t,p,s)=>{const r=_z(h,t,p,s);if(r&&p.air){const f=G.fields[G.fields.length-1];aoe(h,f.x,f.y,f.r,1,CC({air:p.air}),false,true)}return r}}
