// ===== Ascent Arena — Seal Guardians and the Colossus =====
// Five guardians stand on the map. A team that has slain each of them since the last
// release unleashes a Colossus at their base. It marches a lane, splashing whatever
// stands in the way, until it dies or the enemy core falls. It cannot be unleashed
// again for 3 minutes. Guardian Raid is the timed PvE version of the same march.
const GUARDS=[
  {k:'gflame',kind:'flame',art:'guardian-flame',n:'Flame Guardian',hp:1500,dmg:36,r:28,rng:30,col:'#ff6a3a',bit:1,x:520,y:2100,spd:64},
  {k:'gfrost',kind:'frost',art:'guardian-frost',n:'Frost Guardian',hp:1680,dmg:30,r:26,rng:155,col:'#9fd8ff',bit:2,x:860,y:520,spd:60},
  {k:'gstorm',kind:'storm',art:'guardian-storm',n:'Storm Guardian',hp:1420,dmg:34,r:26,rng:160,col:'#ffe27a',bit:4,x:1500,y:980,spd:62},
  {k:'gstone',kind:'stone',art:'guardian-stone',n:'Stone Guardian',hp:1800,dmg:32,r:30,rng:34,col:'#c4b49a',bit:8,x:2140,y:1500,spd:54},
  {k:'gshadow',kind:'shadow',art:'guardian-shadow',n:'Shadow Guardian',hp:1560,dmg:35,r:25,rng:32,col:'#c9a2ff',bit:16,x:2480,y:900,spd:78}];
const GUARD_BRAWL=[[1100,2100],[1400,1900],[1680,1680],[1900,1400],[2200,1100]];
const GUARD_K={};for(const g of GUARDS)GUARD_K[g.k]=g;
const COL_CD=180;
// feat is the painted sheet in assets/features. These are not camp sprites, so the monster
// loader must not ask for assets/monsters/<key>.webp.
for(const g of GUARDS)MON[g.k]={n:g.n,hp:g.hp,dmg:g.dmg,r:g.r,col:g.col,gold:80,xp:110,re:120,cnt:1,feat:g.art};

function guardScale(){return G.featTier==='brawl'?.72:G.featTier==='raid'?.78:1}
{const _sc=spawnCamp;spawnCamp=function(c){_sc(c);const g=GUARD_K[c.k];if(!g)return;const sc=guardScale();
  for(const m of c.mons){m.guardian=true;m.gBit=g.bit;m.gKind=g.kind;m.rng=g.rng;m.spd=g.spd;m.r=g.r;
    if(sc!==1){m.maxHp=Math.round(m.maxHp*sc);m.hp=m.maxHp;m.dmg*=sc===.72?.85:.9}}}}
function spawnGuardians(){if(G.featTier!=='full'&&G.featTier!=='brawl'&&G.featTier!=='raid')return;
  const near=G.featTier==='brawl'&&G.lanesOn&&G.lanesOn.length===1;
  GUARDS.forEach((g,i)=>{const xy=near?GUARD_BRAWL[i]:[g.x,g.y];const c={k:g.k,x:xy[0],y:xy[1],mons:[],alive:false,timer:0,gBit:g.bit};
    G.camps.push(c);spawnCamp(c)});
  G.toldSeal=0}
{const _sw=setupWorld;setupWorld=function(){const r=_sw.apply(this,arguments);spawnGuardians();return r}}

function killerTeam(src){if(!src)return -1;if(src.team===0||src.team===1)return src.team;if(src.owner&&(src.owner.team===0||src.owner.team===1))return src.owner.team;return -1}
function sealCount(tm){return popBits((G.seal&&G.seal[tm])|0)}
function pushLane(tm,src){const lanes=(G.lanesOn&&G.lanesOn.length)?G.lanesOn:LANE_KEYS;const prefer=src&&(src.kind==='hero'?src.lane:src.owner&&src.owner.lane);
  let best=lanes[0],bs=1e9;for(const k of lanes){const n=G.units.filter(u=>u.kind==='tower'&&!u.dead&&u.team!==tm&&u.lane===k).length;const s=n*10+(k===prefer?0:1);if(s<bs){bs=s;best=k}}return best}
function spawnColossus(tm,src){const lanes=(G.lanesOn&&G.lanesOn.length)?G.lanesOn:LANE_KEYS;const lane=pushLane(tm,src);if(!LANES[lane])return null;
  const path=teamPath(lane,tm),hp=Math.round(9600*(1+G.T/800)*(G.featTier==='brawl'?.75:G.featTier==='raid'?.9:1));
  const c={kind:'minion',pet:'colossus',colossus:true,team:tm,lane,path,wi:0,col:TC[tm],x:path[0][0],y:path[0][1],r:52,hp,maxHp:hp,dmg:96,rng:40,spd:48,atkCd:0,as:.5,stunT:0,slowT:0,slow:0,life:1e9,_fx:tm?-1:1};
  G.units.push(c);G.fx.push({k:'ring',x:c.x,y:c.y,r:120,t:1,T:1,col:'#ffcf5a'});if(typeof shake==='function')shake(8);
  const who=src&&src.kind==='hero'?src:src&&src.owner&&src.owner.kind==='hero'?src.owner:null;
  UI.teamBanner(tm,(who?who.H.name+' unleashes':'Your team unleashes')+' the Colossus down '+LANE_N[lane].toLowerCase()+'!','The enemy Colossus marches down '+LANE_N[lane].toLowerCase()+'!');
  if(G.matchMode==='raid'&&tm===0)G.raidPhase='march';
  return c}
function tryUnleash(tm){if(sealCount(tm)<5||(G.colT&&G.colT[tm]>0))return;if(G.units.some(u=>u.colossus&&!u.dead&&u.team===tm))return;
  if(G.matchMode==='raid'&&tm!==0)return;G.seal[tm]=0;G.colT[tm]=COL_CD;spawnColossus(tm,G.sealBy&&G.sealBy[tm])}
function creditSeal(m,src){let tm=G.matchMode==='raid'?0:killerTeam(src);if(tm!==0&&tm!==1)return;if(G.seal[tm]&m.gBit)return;
  G.seal[tm]|=m.gBit;G.sealBy[tm]=src&&src.kind==='hero'?src:src&&src.owner?src.owner:src;
  const n=sealCount(tm),name=m.M?m.M.n:'A guardian';
  UI.teamBanner(tm,name+' sealed ('+n+'/5)','The enemy sealed '+name+' ('+n+'/5)');
  tryUnleash(tm)}

function colTarget(m){let best=null,bs=1e9;for(const o of G.units){if(o.dead||o===m||o.team===m.team||o.team===2)continue;if(o.kind==='ward'||o.kind==='crate'||o.kind==='monster')continue;
  if(o.kind==='tower'&&guarded(o))continue;const d=Math.hypot(o.x-m.x,o.y-m.y)-o.r;if(d>210)continue;const pri=o.kind==='tower'?0:o.kind==='hero'?1:2;const s=pri*1000+d;if(s<bs){bs=s;best=o}}return best}
function colStrike(m,t){if(m.atkCd>0)return;m.atkCd=1/(m.as||.5);m._fx=t.x<m.x?-1:1;
  for(const o of G.units){if(o.dead||o.team===m.team||o.team===2)continue;if(o.kind==='ward'||o.kind==='crate')continue;
    if(Math.hypot(o.x-t.x,o.y-t.y)<125+o.r){const tower=o.kind==='tower',g=tower?o.guard:null;if(tower&&!o.core)o.guard=null;hurt(m,o,m.dmg*(tower?2.5:1),true);if(tower)o.guard=g}}
  G.fx.push({k:'ring',x:t.x,y:t.y,r:120,t:.35,T:.35,col:'#e0a03a'});if(typeof shake==='function')shake(4)}
function colossusTick(m,dt){const path=m.path;if(!path||!path.length){m.dead=true;return}m.stunT=0;if(m.slow>0)m.slow=Math.min(m.slow,.15);
  const t=colTarget(m);if(t){m._fx=t.x<m.x?-1:1;if(dist(m,t)<=m.r+t.r+30)colStrike(m,t);else goTo(m,t.x,t.y,dt);return}
  const i=Math.min(m.wi||0,path.length-1),p=path[i];if(Math.hypot(p[0]-m.x,p[1]-m.y)<58&&m.wi<path.length-1)m.wi++;
  const q=path[Math.min(m.wi,path.length-1)];m._fx=q[0]<m.x?-1:1;goTo(m,q[0],q[1],dt)}
{const _mu=minionUpdate;minionUpdate=function(m,dt){if(m.colossus){colossusTick(m,dt);return}return _mu(m,dt)}}
{const _st=stunU;stunU=function(o,d){if(o&&o.colossus)return;return _st(o,d)}}

function guardHit(src,t,a){if(src.gKind==='flame'&&t&&!t.dead&&t.kind!=='tower'){t.gBurnT=2.2;t.gBurnFrom=src;t.gBurnAcc=0}
  if(src.gKind==='frost'&&t&&!t.dead&&t.kind!=='tower'){t.slowT=Math.max(t.slowT||0,1.4);t.slow=Math.max(t.slow||0,.35)}
  if(src.gKind==='storm'&&t){G._storm=1;let best=null,bd=170;for(const o of G.units){if(o.dead||o===t||o.team===src.team||o.team===2||o.kind==='tower'||o.kind==='ward'||o.kind==='crate')continue;
    const d=Math.hypot(o.x-t.x,o.y-t.y);if(d<bd){bd=d;best=o}}if(best)hurt(src,best,Math.max(1,Math.round((a||src.dmg)*.55)),false);G._storm=0}
  if(src.gKind==='stone'&&t){G._gcleave=1;for(const o of G.units){if(o.dead||o===t||o.team===src.team||o.team===2||o.kind==='ward'||o.kind==='crate')continue;
    if(Math.hypot(o.x-t.x,o.y-t.y)<72+o.r)hurt(src,o,Math.max(1,Math.round((a||src.dmg)*.5)),false)}G._gcleave=0}}
{const _h=hurt;hurt=function(src,t,a,atk){const r=_h(src,t,a,atk);if(!G._burn&&!G._gcleave&&!G._storm&&src&&src.guardian&&t)guardHit(src,t,a);return r}}
{const _mo=monsterUpdate;monsterUpdate=function(m,dt){if(m.guardian&&m.gKind==='shadow'){const a=m.aggro;
  if(a&&!a.dead&&G.T>=(m.blinkAt||0)){const d=Math.hypot(a.x-m.x,a.y-m.y),home=Math.hypot(m.x-m.hx,m.y-m.hy);
    if(d>110&&d<280&&home<360){const n=d||1;m.x=a.x-(a.x-m.x)/n*46;m.y=a.y-(a.y-m.y)/n*46;m.blinkAt=G.T+4;G.fx.push({k:'ring',x:m.x,y:m.y,r:28,t:.3,T:.3,col:'#c9a2ff'})}}}
  return _mo(m,dt)}}
{const _d=die;die=function(t,src){const was=t.dead;_d(t,src);if(was||!t.dead)return;
  if(t.guardian)creditSeal(t,src);
  if(t.colossus){UI.teamBanner(t.team,'Your Colossus has fallen','The enemy Colossus has fallen');
    const kt=killerTeam(src);if(kt===0||kt===1)for(const h of heroes())if(h.team===kt){gainGold(h,150);gainXp(h,120)}
    if(G.matchMode==='raid'&&t.team===0)raidOver(false,'The Colossus has fallen.')}}}

HOOK.update.push(dt=>{if(G.raidOn&&!G.raidClosed&&G.raidPhase==='hunt'){G.raidT-=dt;if(G.raidT<=0&&!G.units.some(u=>u.colossus&&!u.dead&&u.team===0))raidOver(false,'Time ran out. The guardians still stand.')}
  if(!G.toldSeal&&G.raidOn&&G.T>1.2){G.toldSeal=1;UI.banner('Slay the five Seal Guardians, then escort the Colossus')}
  else if(!G.toldSeal&&(G.featTier==='full'||G.featTier==='brawl')&&G.T>1.5){G.toldSeal=1;UI.banner('Five Seal Guardians are holding back the Colossus')}
  for(const u of G.units){if(!(u.gBurnT>0)||u.dead)continue;u.gBurnT-=dt;u.gBurnAcc=(u.gBurnAcc||0)+dt;
    if(u.gBurnAcc>=.5&&u.gBurnFrom){u.gBurnAcc-=.5;G._burn=1;hurt(u.gBurnFrom,u,7);G._burn=0}}
  if(G.colT){G.colT[0]=Math.max(0,G.colT[0]-dt);G.colT[1]=Math.max(0,G.colT[1]-dt)}
  if(G.seal){tryUnleash(0);tryUnleash(1)}});

featExtraAI=function(h,dt){if(h.shard!=null||h.dead)return false;if(nearestEnemy(h,240,o=>o.kind==='hero')&&G.matchMode!=='raid')return false;
  const col=G.units.find(u=>u.colossus&&!u.dead&&u.team===h.team);
  if(col&&(h.lane===col.lane||h.lane==='jungle'||G.matchMode==='raid')&&dist(h,col)<1200){const dx=col._fx||(col.team?-1:1);
    if(!(nearestEnemy(h,220,o=>o.kind==='hero')&&G.matchMode!=='raid')){goTo(h,col.x+dx*80,col.y-dx*30,dt);
      const e=nearestEnemy(h,(h.st?h.st.rng:80)+40,o=>o.kind!=='tower'||!guarded(o));if(e){aiCast(h,e);tryAttack(h,e)}return true}}
  if(!G.seal||(G.colT&&G.colT[h.team]>0&&sealCount(h.team)>=5))return false;
  const need=G.seal[h.team]|0;let best=null,bd=G.matchMode==='raid'||h.lane==='jungle'?1500:(sealCount(h.team)>=3?1100:680);
  for(const g of G.units){if(g.dead||!g.guardian||(need&g.gBit))continue;const d=Math.hypot(g.x-h.x,g.y-h.y);if(d>=bd)continue;
    if(heroes().some(o=>o!==h&&o.team===h.team&&!o.dead&&o.ai&&Math.hypot(o.x-g.x,o.y-g.y)<d-40))continue;bd=d;best=g}
  if(!best)return false;aiCast(h,best);if(!tryAttack(h,best))goTo(h,best.x,best.y,dt);return true};

function drawGuardian(m){const g=GUARD_K[m.MK]||GUARDS.find(x=>x.kind===m.gKind),S=136,bob=Math.sin(G.T*2+(m.hx||0))*2;
  const ok=g&&drawArt(g.art,m.x,m.y,S,m._fx||1,bob);
  if(!ok){cx.fillStyle=m.col;cx.beginPath();cx.arc(m.x,m.y-20,m.r,0,7);cx.fill();cx.strokeStyle='#ffcf5a';cx.lineWidth=3;cx.stroke()}
  const top=ok?-S*.62:-m.r*2;bar(m.x,m.y+top,78,6,m.hp/m.maxHp,'#ffb347');txt(m.M?m.M.n:'Guardian',m.x,m.y+top-14,13,'#f3ead8')}
function drawColossusUnit(u){const S=400,bob=Math.sin(G.T*2.2)*2,img=featImg('colossus2')?'colossus2':'colossus';
  if(!drawArt(img,u.x,u.y,S,u._fx||1,bob)){cx.fillStyle='#c4b49a';cx.beginPath();cx.arc(u.x,u.y-40,u.r,0,7);cx.fill()}
  bar(u.x,u.y-S*.62,120,8,u.hp/u.maxHp,'#ffcf5a');txt('Colossus',u.x,u.y-S*.62-16,16,'#fff6d4')}
{const _dm=drawMonster;drawMonster=function(m){if(m.guardian){drawGuardian(m);return}return _dm(m)}}
{const _di=drawMinion;drawMinion=function(u){if(u.colossus){drawColossusUnit(u);return}return _di(u)}}

{const _mm=drawMinimap;drawMinimap=function(vw,ww,wh){_mm(vw,ww,wh);if(!G.me)return;const ms=Math.min(150,vw*.2),mx=vw-ms-10,my=62,k=ms/W,tm=G.me.team===1?1:0,bits=(G.seal&&G.seal[tm])|0;
  for(const c of G.camps||[]){const g=GUARD_K[c.k];if(!g)continue;const on=!!(bits&g.bit);cx.fillStyle=g.col;cx.globalAlpha=c.alive?1:.35;cx.beginPath();cx.arc(mx+c.x*k,my+c.y*k,on?4:3,0,7);cx.fill();
    if(on){cx.strokeStyle='#ffcf5a';cx.lineWidth=1;cx.stroke()}cx.globalAlpha=1}
  for(const u of G.units)if(u.colossus&&!u.dead){cx.fillStyle=TC[u.team];cx.beginPath();cx.arc(mx+u.x*k,my+u.y*k,5.5,0,7);cx.fill();cx.strokeStyle='#ffcf5a';cx.lineWidth=1.5;cx.stroke()}}}

let colSeen=null;
HOOK.frame.push(()=>{const el=document.getElementById('timers');if(!el||!G.running||!G.me||!el.insertAdjacentHTML){colSeen=null;return}
  if(el.querySelectorAll)for(const n of el.querySelectorAll('.ft-col,.ft-seal'))n.remove();
  const tm=G.me.team===1?1:0,on=G.featTier&&G.featTier!=='off'&&G.featTier!=='egg';
  if(on||G.raidOn){if(el.style)el.style.width=innerHeight<420?'108px':'118px'}
  if(!on&&!G.raidOn)return;
  const mine=G.units.some(u=>u.colossus&&!u.dead&&u.team===tm),foe=G.units.some(u=>u.colossus&&!u.dead&&u.team!==tm&&u.team<2);
  const cd=G.colT?G.colT[tm]:0,n=sealCount(tm);
  const v=mine?'Up':cd>0?uiClock(cd):foe?'Foe':n+'/5';
  const dots=GUARDS.map(g=>`<i style="display:inline-block;width:8px;height:8px;margin-left:2px;border-radius:50%;background:${g.col};opacity:${(G.seal&&G.seal[tm]&g.bit)?1:.28}"></i>`).join('');
  const raid=G.raidOn&&G.raidPhase==='hunt'?`<span class="ft-col${G.raidT<30?'':' up'}" style="white-space:nowrap">Raid<b>${uiClock(Math.max(0,G.raidT||0))}</b></span>`:'';
  el.insertAdjacentHTML('beforeend',raid+`<span class="ft-col${mine?' up':''}" style="white-space:nowrap">Colossus<b>${v}</b></span><span class="ft-seal" style="white-space:nowrap">Seals<b>${dots}</b></span>`);
  const cols=G.units.filter(u=>u.colossus&&!u.dead).length;
  if(colSeen){if(n>colSeen.n)Snd.play('kill');if(cols>colSeen.cols){Snd.play('tower');Snd.play('boom')}}
  colSeen={n,cols}});
