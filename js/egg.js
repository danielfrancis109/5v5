// ===== Ascent Arena — egg shards and the hatchling companion =====
// A neutral set of 4 shards appears in the wild. A hero carries one (a little slower) and
// drops it on death. Four deposits at your altar hatch a companion for the hero who
// brought the last piece: mages and supports get the wisp, everyone else the drake.
// Classic and custom 5v5 run the full race. 3v3 and 4v4 use the same rules on a shorter
// leash. Duel, rush and 1v1/2v2 custom leave it off. Egg Hunt is a 4v4 against AI:
// you and three AI allies race four rivals, best of three rounds. When the shards are
// split between the altars, Egg Hunt gives 24 seconds (double the old 12) to collect the rest:
// touch the rival altar to take one of their shards and carry it home. When the time runs out, the team
// holding more shards takes the round; on a 2–2 tie the shards break loose and the race starts over.
const FEAT_ART={};
function loadFeat(name,file){if(typeof Image!=='function')return;let img;try{img=new Image()}catch(e){return}if(!img)return;
  img.decoding='async';img.onload=()=>{if(img.naturalWidth)FEAT_ART[name]=img};try{img.src='assets/features/'+(file||name)+'.webp'}catch(e){}}
for(const n of['egg','pedestal','companion-drake','companion-wisp','shard-1','shard-2','shard-3','shard-4','colossus','guardian-flame','guardian-frost','guardian-storm','guardian-stone','guardian-shadow'])loadFeat(n);
loadFeat('colossus2','colossus@2x');
function featImg(name){const img=FEAT_ART[name];return img&&img.complete&&img.naturalWidth?img:null}

const ALTAR=[[430,2780],[2570,220]];
const SHARD_SPOTS=[[980,640],[1180,1480],[1820,1520],[2060,2320]];
const SHARD_BRAWL=[[1050,2400],[1500,2000],[1750,1550],[2200,1100]];
const EGG_FIRST=50,EGG_GAP=90,EGG_STALL=20,EGG_HUNT_SPLIT=24,EGG_HUNT_WINS=2,EGG_HUNT_ROUND=4,EGG_PICK=42,EGG_DEP=82,CARRY=0.88,COMP_BACK=22;
function popBits(n){n|=0;let c=0;while(n){c+=n&1;n>>=1}return c}
function eggBits(tm){return (G.eggBits&&G.eggBits[tm])|0}
function oneLane(){return G.lanesOn&&G.lanesOn.length===1}

function featTier(){const m=G.matchMode||G.mode||'classic';
  if(m==='egghunt')return 'egg';
  if(m==='raid')return 'raid';
  if(m==='duel'||m==='rush'||m==='sim'||m==='practice'||G.tut)return 'off';
  const size=m==='custom'?(G.teamSize||1):(MODES[m]?MODES[m].size:5);
  if(size<3)return 'off';
  if(m==='brawl'||size<5)return 'brawl';
  return 'full'}

function featBegin(){const tier=G.featTier=featTier();
  G.eggOn=tier==='off'||tier==='raid'?0:1;
  G.raidOn=tier==='raid'?1:0;
  G.shards=[];G.eggBits=[0,0];G.seal=[0,0];G.sealBy=[null,null];G.colT=[0,0];
  G.eggStall=0;G.eggHold=0;G.eggClosed=0;G.raidClosed=0;G.eggRound=0;G.eggWins=[0,0];G.eggVictor=null;
  G.eggT=G.eggOn?(tier==='egg'?1.2:EGG_FIRST):0;
  if(G.raidOn){G.raidT=240;G.raidPhase='hunt'}}

{const _sm=setupMatch;setupMatch=function(o){const M=MODES[o.mode]||MODES.classic;G.teamSize=o.mode==='custom'?o.size:M.size;return _sm(o)}}
{const _sw=setupWorld;setupWorld=function(){const r=_sw.apply(this,arguments);featBegin();return r}}

function prepMini(lv){for(const h of heroes()){while(h.lv<lv){h.lv++;h.sp=(h.sp||0)+1}calc(h);if(h.sp)aiLearn(h);h.pts=0;h.hp=h.maxHp;h.sh=h.st.sh}}
function beginFeatMini(mode,hero){G.teamSize=mode==='raid'?3:mode==='egghunt'?4:1;G.matchMode=mode;G.lanesOn=LANE_KEYS;G.fog=false;G.nightOn=false;G.speedMul=1;
  setupWorld('classic',hero||'warden','upm');G.matchMode=mode;G.fog=false;G.nightOn=false;const me=G.me;
  if(mode==='egghunt'){G.mode='egghunt';
    const allies=heroes().filter(h=>h.team===0&&h!==me).slice(0,3),foes=heroes().filter(h=>h.team===1).slice(0,4),keep=new Set([me,...allies,...foes]);
    G.units=G.units.filter(u=>(u.kind!=='hero'||keep.has(u))&&u.kind!=='tower');
    prepMini(5);G.eggT=1.2;G.eggOn=1;G.eggRound=1;G.eggWins=[0,0]}
  else{G.mode='classic';
    const allies=heroes().filter(h=>h.team===0&&h!==me).slice(0,2),foes=heroes().filter(h=>h.team===1).slice(0,2),keep=new Set([me,...allies,...foes]);
    G.units=G.units.filter(u=>u.kind!=='hero'||keep.has(u));
    G.camps=G.camps.filter(c=>!(MON[c.k]&&MON[c.k].boss));
    G.units=G.units.filter(u=>!(u.kind==='monster'&&u.M&&u.M.boss));
    for(const h of allies)h.lane='jungle';
    prepMini(6);G.raidOn=1;G.raidT=240;G.raidPhase='hunt'}}

function spawnShards(){const spots=G.featTier==='brawl'&&oneLane()?SHARD_BRAWL:SHARD_SPOTS;G.shards=[];
  for(let i=0;i<4;i++)G.shards.push({p:i,x:spots[i][0],y:spots[i][1]});
  UI.banner(G.matchMode==='egghunt'?'The egg shards are loose — first altar to hold all four hatches':'Egg shards have appeared in the wild');
  for(const s of G.shards)G.fx.push({k:'ring',x:s.x,y:s.y,r:48,t:1.2,T:1.2,col:'#ffcf5a'})}

function compKind(h){return h.H&&(h.H.role==='Mage'||h.H.role==='Support')?'wisp':'drake'}
function spawnCompanion(h){if(!h||!h.comp)return null;
  const live=G.units.find(u=>u.companion&&u.owner===h&&!u.dead);
  const dmg=(h.st&&h.st.dmg?h.st.dmg:20)*(h.comp==='wisp'?.28:.35);
  if(live){live.hp=live.maxHp;live.dmg=dmg;return live}
  const wisp=h.comp==='wisp',lv=h.lv||1,hp=Math.round((wisp?400:480)+(wisp?28:36)*lv);
  const home=ALTAR[h.team]||[h.x,h.y],born=h.dead?home:[h.x+(h.fx||1)*28,h.y];
  const p={kind:'minion',pet:h.comp,companion:true,owner:h,team:h.team,col:wisp?'#d7c6ff':'#e0a03a',x:born[0],y:born[1],r:wisp?11:13,
    hp,maxHp:hp,dmg,rng:wisp?150:34,spd:112,as:wisp?.75:.9,atkCd:0,stunT:0,slowT:0,slow:0,life:1e9,pulse:2,_fx:h.fx||1};
  G.units.push(p);return p}
function hatch(h){G.eggBits=[0,0];G.eggStall=0;G.shards.length=0;G.eggT=EGG_GAP;
  for(const o of heroes())if(o!==h)o.shard=null;
  h.shard=null;h.comp=compKind(h);h.compT=0;spawnCompanion(h);
  const a=ALTAR[h.team];G.fx.push({k:'egghatch',x:a[0],y:a[1],t:1.8,T:1.8,team:h.team});
  burst(a[0],a[1],'#ffcf5a',28,160,40);if(typeof shake==='function')shake(6);
  if(G.matchMode==='egghunt'){eggRoundWon(h.team===1?1:0,(h.H?h.H.name:'A hero')+' hatches the egg.','The rivals hatch the egg.');return}
  UI.teamBanner(h.team,(h.H?h.H.name:'A hero')+' hatches the egg. A companion joins them!','The enemy egg hatches. A companion joins them!')}
function eggRoundWon(tm,mine,theirs){const w=G.eggWins||(G.eggWins=[0,0]);w[tm]++;G.eggHold=2.2;G.eggVictor=tm;G.eggStall=0;
  const rd=G.eggRound||1,me=G.me&&G.me.team===1?1:0,sc=' ('+w[me]+'–'+w[1-me]+')';
  UI.teamBanner(tm,mine+' Your team takes round '+rd+sc,theirs+' The rivals take round '+rd+sc)}
// Egg Hunt is best of three: after a hatch that doesn't decide it, everyone goes home and a new round starts.
function eggNextRound(){G.eggRound=(G.eggRound||1)+1;G.eggHold=0;G.eggVictor=null;G.eggBits=[0,0];G.eggStall=0;G.shards=[];G.eggT=EGG_HUNT_ROUND;
  G.units=G.units.filter(u=>!u.companion);G.projs.length=0;
  for(const h of heroes()){h.shard=null;h.comp=null;h.compT=0;revive(h);h.respawn=0;h.recallT=0}
  const w=G.eggWins||[0,0],me=G.me&&G.me.team===1?1:0,last=G.eggRound>=3;
  const a=w[me],b=w[1-me],sc=a===b?'Tied '+a+'–'+b:a>b?'You lead '+a+'–'+b:'The rivals lead '+b+'–'+a;
  UI.banner((last?'Final round':'Round '+G.eggRound)+'. '+sc);
  if(typeof Snd!=='undefined'&&Snd.play)Snd.play('lvl')}
// Egg Hunt split: a hero with free hands who reaches the rival altar takes one of its shards, and the race is on again.
function eggSteal(){for(const h of heroes()){if(h.dead||h.shard!=null||(h.team!==0&&h.team!==1))continue;
  const o=1-h.team,a=ALTAR[o],bits=eggBits(o);if(!a||!bits||Math.hypot(h.x-a[0],h.y-a[1])>=EGG_DEP)continue;
  let p=0;while(!(bits&(1<<p)))p++;G.eggBits[o]&=~(1<<p);h.shard=p;G.eggStall=0;burst(a[0],a[1],'#ffcf5a',14,90);
  UI.teamBanner(h.team,(h.H?h.H.name:'A hero')+' took a shard from the rival altar','A rival took a shard from your altar');UI.flashFor(h,'Carrying an egg shard');return}}
function deposit(h){const bit=1<<h.shard,tm=h.team;if(tm!==0&&tm!==1){h.shard=null;return}
  if(!(G.eggBits[tm]&bit)){G.eggBits[tm]|=bit;gainGold(h,30);gainXp(h,20);
    UI.teamBanner(tm,(h.H?h.H.name:'A hero')+' returned a shard ('+popBits(G.eggBits[tm])+'/4)','The enemy returned a shard ('+popBits(G.eggBits[tm])+'/4)')}
  const done=popBits(G.eggBits[tm])>=4;h.shard=null;burst(h.x,h.y,'#ffcf5a',14,90);
  if(done)hatch(h)}

function miniOver(title,body){G.running=false;G.paused=false;const t=document.getElementById('ovT'),p=document.getElementById('ovP'),x=document.getElementById('ovX');
  if(t)t.textContent=title;if(p)p.textContent=body;if(x)x.innerHTML='';if(typeof uiShow==='function')uiShow('over')}
// best times are for the best-of-three 4v4, kept apart from the old solo race
const EGG_BEST='egghunt-bo3';
function eggOver(win){if(G.eggClosed)return;G.eggClosed=1;const t=G.T,best=uiStore.get(EGG_BEST,0);
  if(win&&(!best||t<best))uiStore.set(EGG_BEST,t);
  const bestTxt=best||win?` Best ${uiClock(Math.min(best||t,t))}.`:'';
  const w=G.eggWins||[0,0],me=G.me&&G.me.team===1?1:0,a=w[me],b=w[1-me];
  miniOver(win?`Your team wins ${a}–${b}`:`The rivals win ${b}–${a}`,win?`You took the best of three ${a}–${b} in ${uiClock(t)}.${bestTxt}`:`The rival team hatched two eggs first, ${b}–${a}, in ${uiClock(t)}.`)}
function raidOver(win,why){if(G.raidClosed||G.matchMode!=='raid')return;G.raidClosed=1;const t=G.T,best=uiStore.get('raid',0);
  if(win&&(!best||t<best))uiStore.set('raid',t);
  miniOver(win?'Core destroyed':'Raid failed',win?`${G.me&&G.me.H?G.me.H.name:'You'} escorted the Colossus in ${uiClock(t)}.${best?` Best ${uiClock(Math.min(best,t))}.`:''}`:(why||'The raid is over.')+' '+uiClock(t)+'.')}
{const _end=UI.end;UI.end=function(win){if(G.matchMode==='raid')return raidOver(!!win);if(G.matchMode==='egghunt')return eggOver(!!win);return _end(win)}}

function companionTick(m,dt){const o=m.owner;if(!o||o.kind!=='hero'){m.dead=true;return}
  if(o.st)m.dmg=o.st.dmg*(m.pet==='wisp'?.28:.35);
  const home=ALTAR[m.team]||[m.x,m.y],ax=o.dead?home[0]:o.x,ay=o.dead?home[1]:o.y;
  if(m.pet==='wisp'&&!o.dead){m.pulse=(m.pulse==null?2:m.pulse)-dt;
    if(m.pulse<=0&&Math.hypot(m.x-o.x,m.y-o.y)<200){m.pulse=4.5;healU(o,24+o.lv*2);G.fx.push({k:'ring',x:o.x,y:o.y,r:36,t:.35,T:.35,col:'#d7c6ff'})}}
  const e=nearestEnemy(m,(m.rng||30)+36,x=>x.kind!=='tower'&&x.kind!=='ward'&&x.kind!=='crate'&&Math.hypot(x.x-ax,x.y-ay)<(o.dead?260:420));
  if(e){m._fx=e.x<m.x?-1:1;if(!tryAttack(m,e))goTo(m,e.x,e.y,dt);return}
  const tx=o.dead?ax:o.x-(o.fx||0)*36,ty=o.dead?ay:o.y-(o.fy||0)*22;
  if(Math.hypot(m.x-tx,m.y-ty)>46){m._fx=tx<m.x?-1:1;goTo(m,tx,ty,dt)}}
{const _mu=minionUpdate;minionUpdate=function(m,dt){if(m.companion){companionTick(m,dt);return}return _mu(m,dt)}}
{const _sp=spdOf;spdOf=function(u){const v=_sp(u);return u&&u.kind==='hero'&&u.shard!=null?v*CARRY:v}}
{const _d=die;die=function(t,src){const was=t.dead;_d(t,src);if(was||!t.dead)return;
  if(t.kind==='hero'&&t.shard!=null&&G.shards){G.shards.push({p:t.shard,x:t.x,y:t.y});t.shard=null;G.fx.push({k:'ring',x:t.x,y:t.y,r:36,t:.55,T:.55,col:'#ffcf5a'})}
  if(t.companion&&t.owner&&t.owner.comp)t.owner.compT=COMP_BACK}}

// Rock clusters can pin an AI hero that walks straight at a shard or an altar. If it makes no
// headway for a second and a half, it sidesteps (alternating sides) for a moment and tries again.
function eggGo(h,x,y,dt){const d=Math.hypot(x-h.x,y-h.y),k=h._eg||(h._eg={best:d,t:0,side:1,det:null,tx:x,ty:y});
  if(Math.hypot(k.tx-x,k.ty-y)>60){k.best=d;k.t=0;k.tx=x;k.ty=y;k.det=null}
  if(k.det){k.det.t-=dt;goTo(h,k.det.x,k.det.y,dt);if(k.det.t<=0||Math.hypot(k.det.x-h.x,k.det.y-h.y)<12){k.det=null;k.best=Math.hypot(x-h.x,y-h.y);k.t=0}return}
  if(d<k.best-15){k.best=d;k.t=0}else k.t+=dt;
  if(k.t>1.5&&d>40){k.t=0;k.side=-k.side;const ux=(x-h.x)/(d||1),uy=(y-h.y)/(d||1);
    k.det={x:Math.max(30,Math.min(W-30,h.x-uy*k.side*150-ux*40)),y:Math.max(30,Math.min(H-30,h.y+ux*k.side*150-uy*40)),t:1.4};k.best=1e9}
  goTo(h,x,y,dt)}
function eggAI(h,dt){const mv=G.matchMode==='egghunt'?eggGo:goTo;if(!G.eggOn||h.dead)return false;
  if(h.shard!=null){const foe=nearestEnemy(h,220,o=>o.kind==='hero');if(h.hp<h.maxHp*.28&&foe)return false;const a=ALTAR[h.team];mv(h,a[0],a[1],dt);return true}
  const carrier=heroes().find(o=>!o.dead&&o.team!==h.team&&o.shard!=null);
  if(G.matchMode==='egghunt'&&G.eggStall>0&&!carrier){const o=1-h.team,mates=heroes().filter(x=>x.team===h.team&&!x.dead&&x.ai),i=mates.indexOf(h);
    if(i>=0&&i<2&&eggBits(o)&&h.hp>h.maxHp*.4){const a=ALTAR[o],foe=nearestEnemy(h,200,x=>x.kind==='hero');if(foe&&Math.hypot(foe.x-a[0],foe.y-a[1])>260){aiCast(h,foe);if(!tryAttack(h,foe))mv(h,a[0],a[1],dt)}else mv(h,a[0],a[1],dt);return true}
    if(i>=2&&eggBits(h.team)){const a=ALTAR[h.team];if(Math.hypot(h.x-a[0],h.y-a[1])>220&&!nearestEnemy(h,240,x=>x.kind==='hero')){mv(h,a[0],a[1],dt);return true}return false}}
  if(carrier&&h.hp>h.maxHp*.5){const d=dist(h,carrier),roam=h.H.role==='Assassin'||h.H.role==='Fighter'||h.lane==='jungle'||G.matchMode==='egghunt';
    if(d<(G.matchMode==='egghunt'?1400:roam?900:520)){aiCast(h,carrier);if(!tryAttack(h,carrier))mv(h,carrier.x,carrier.y,dt);return true}}
  if(nearestEnemy(h,240,o=>o.kind==='hero'))return false;
  const hunt=G.matchMode==='egghunt';let best=null,bd=hunt?5000:h.lane==='jungle'||h.H.role==='Support'?1400:860;
  for(const s of G.shards){const d=Math.hypot(s.x-h.x,s.y-h.y);if(d>=bd)continue;
    if(heroes().some(o=>o!==h&&!o.dead&&o.team===h.team&&o.shard==null&&Math.hypot(o.x-s.x,o.y-s.y)<d-30))continue;bd=d;best=s}
  // Egg Hunt: nobody idles in an empty lane. Pile onto a shard, walk with a carrier, or hold the altar.
  if(!best&&hunt){for(const s of G.shards){const d=Math.hypot(s.x-h.x,s.y-h.y);if(d<bd){bd=d;best=s}}
    if(!best){const mate=heroes().find(o=>o!==h&&!o.dead&&o.team===h.team&&o.shard!=null);if(mate&&dist(h,mate)>110){mv(h,mate.x,mate.y,dt);return true}
      const a=ALTAR[h.team];if(Math.hypot(h.x-a[0],h.y-a[1])>260){mv(h,a[0],a[1],dt);return true}return false}}
  if(!best)return false;
  if(!hunt&&h.lane!=='jungle'&&h.H.role!=='Support'&&bd>720&&popBits(eggBits(h.team))>=popBits(eggBits(1-h.team)))return false;
  mv(h,best.x,best.y,dt);return true}
let featExtraAI=null;
{const _ai=aiUpdate;aiUpdate=function(h,dt){if(!h.dead&&!h.retreat&&!(h.recallT>0)){if(G.eggOn&&eggAI(h,dt))return;if(featExtraAI&&featExtraAI(h,dt))return}return _ai(h,dt)}}

HOOK.update.push(dt=>{if(!G.eggOn)return;
  if(G.eggHold>0){G.eggHold-=dt;if(G.eggHold<=0){const v=G.eggVictor,w=G.eggWins||[0,0];
    if(G.matchMode==='egghunt'&&w[v]<EGG_HUNT_WINS)eggNextRound();else eggOver(v===(G.me&&G.me.team))}return}
  if(G.tut){G.eggOn=0;G.shards.length=0;return}
  for(let i=G.shards.length-1;i>=0;i--){const s=G.shards[i];
    for(const h of heroes()){if(h.dead||h.shard!=null)continue;if(Math.hypot(h.x-s.x,h.y-s.y)<EGG_PICK){h.shard=s.p;G.shards.splice(i,1);UI.flashFor(h,'Carrying an egg shard');break}}}
  for(const h of heroes())if(!h.dead&&h.shard!=null){const a=ALTAR[h.team];if(a&&Math.hypot(h.x-a[0],h.y-a[1])<EGG_DEP)deposit(h)}
  for(const h of heroes())if(h.comp&&h.compT>0){h.compT-=dt;if(h.compT<=0){h.compT=0;spawnCompanion(h)}}
  if(G.eggHold>0)return;
  if(G.eggStall>0&&G.matchMode==='egghunt')eggSteal();
  if(G.eggStall>0){G.eggStall-=dt;if(G.eggStall<=0){G.eggStall=0;const s0=popBits(eggBits(0)),s1=popBits(eggBits(1));
      if(G.matchMode==='egghunt'&&s0!==s1){const tm=s0>s1?0:1;G.eggBits=[0,0];G.shards=[];for(const h of heroes())h.shard=null;
        eggRoundWon(tm,'Time. Your altar held more shards.','Time. The rival altar held more shards.');return}
      G.eggBits=[0,0];spawnShards();UI.banner('Neither altar held the whole egg. The shards break loose')}return}
  const loose=G.shards.length+heroes().filter(h=>h.shard!=null).length,d0=popBits(eggBits(0)),d1=popBits(eggBits(1));
  if(!loose&&d0+d1===4&&d0<4&&d1<4){if(G.matchMode==='egghunt'){G.eggStall=EGG_HUNT_SPLIT;UI.banner('The shards are split. In 24 seconds the altar with more takes the round. Take one from the rival altar');return}
    G.eggStall=EGG_STALL;UI.banner('The shards are split. They will not rest for long');return}
  if(!loose&&d0===0&&d1===0){G.eggT-=dt;if(G.eggT<=0){G.eggT=0;spawnShards()}}});

function featShadow(x,y,rx,ry){cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(x,y,rx,ry,0,0,7);cx.fill()}
function drawArt(name,x,y,S,face,bob){const img=featImg(name);featShadow(x,y+6,Math.max(8,S*.22),Math.max(4,S*.07));if(!img)return false;
  const sole=368/384;cx.save();cx.translate(x,y-(bob||0));cx.scale((face||1)<0?-1:1,1);cx.drawImage(img,-S/2,-S*sole,S,S);cx.restore();return true}
function drawShardGem(p,x,y,S){if(!drawArt('shard-'+(p+1),x,y,S,1,Math.sin(G.T*3+p)*3)){cx.fillStyle=['#ffe08a','#ffb04a','#fff6d0','#e0a03a'][p]||'#ffcf5a';cx.beginPath();cx.moveTo(x,y-S*.35);cx.lineTo(x+S*.22,y);cx.lineTo(x,y+S*.28);cx.lineTo(x-S*.22,y);cx.fill()}}
{const _dh=drawHero;drawHero=function(h){_dh(h);if(h.shard==null||h.dead)return;if(h.hidden&&G.me&&h.team!==G.me.team&&!h.vis)return;
  const bob=Math.sin(G.T*3)*4;drawShardGem(h.shard,h.x+Math.cos(G.T*2+h.x)*12,h.y-h.r-46-bob,36)}}
{const _dm=drawMinion;drawMinion=function(u){if(!u.companion)return _dm(u);
  const S=u.pet==='wisp'?50:58,bob=Math.sin(G.T*4+u.x)*.5*3;
  if(!drawArt(u.pet==='wisp'?'companion-wisp':'companion-drake',u.x,u.y,S,u._fx||1,bob)){cx.fillStyle=u.col;cx.beginPath();cx.arc(u.x,u.y-16,12,0,7);cx.fill()}
  bar(u.x,u.y-S*.72,32,4,u.hp/u.maxHp,TC[u.team]||u.col);return}}
HOOK.ground.push(()=>{if(!G.eggOn||!G.shards)return;const T=G.T;
  for(let tm=0;tm<2;tm++){const a=ALTAR[tm],bits=eggBits(tm);if(!drawArt('pedestal',a[0],a[1],96,tm?-1:1,0)){cx.fillStyle=TC[tm];cx.beginPath();cx.ellipse(a[0],a[1],28,12,0,0,7);cx.fill()}
    const slot=[[-24,-6],[24,-6],[-12,14],[12,14]];
    for(let i=0;i<4;i++)if(bits&(1<<i))drawShardGem(i,a[0]+slot[i][0],a[1]+slot[i][1]-18,26);
    txt(popBits(bits)+'/4',a[0],a[1]-62,14,bits?'#ffcf5a':'#f3ead8')}
  for(const s of G.shards){cx.save();cx.translate(s.x,s.y+4);cx.scale(1,.4);cx.strokeStyle='rgba(255,207,90,.7)';cx.lineWidth=2;cx.beginPath();cx.arc(0,0,22+Math.sin(T*3+s.p)*2,0,7);cx.stroke();cx.restore();
    drawShardGem(s.p,s.x,s.y,62)}});
HOOK.world.push(()=>{if(!G.me||G.me.shard==null)return;const a=ALTAR[G.me.team];if(!a)return;cx.save();cx.strokeStyle='rgba(255,207,90,.55)';cx.lineWidth=2;cx.setLineDash([7,7]);cx.lineDashOffset=-G.T*20;
  cx.beginPath();cx.moveTo(G.me.x,G.me.y);cx.lineTo(a[0],a[1]);cx.stroke();cx.restore();
  for(const f of G.fx)if(f.k==='egghatch'){const a0=Math.min(1,f.t*2,(f.T-f.t)*2);cx.globalAlpha=a0;drawArt('egg',f.x,f.y-20,78,1,Math.sin(G.T*5)*4);cx.globalAlpha=1}});
{const _mm=drawMinimap;drawMinimap=function(vw,ww,wh){_mm(vw,ww,wh);if(!G.eggOn||!G.me)return;const ms=Math.min(150,vw*.2),mx=vw-ms-10,my=62,k=ms/W;
  for(let tm=0;tm<2;tm++){const a=ALTAR[tm];cx.fillStyle=TC[tm];cx.fillRect(mx+a[0]*k-2,my+a[1]*k-2,4,4)}
  cx.fillStyle='#ffcf5a';for(const s of G.shards||[]){cx.beginPath();cx.arc(mx+s.x*k,my+s.y*k,3.2,0,7);cx.fill()}
  for(const h of heroes())if(!h.dead&&h.shard!=null){cx.strokeStyle='#ffcf5a';cx.lineWidth=1.5;cx.beginPath();cx.arc(mx+h.x*k,my+h.y*k,5,0,7);cx.stroke()}}}

let eggSeen=null;
HOOK.frame.push(()=>{const el=document.getElementById('timers');if(!el||!G.running||!G.me){eggSeen=null;return}
  if(el.querySelectorAll)for(const n of el.querySelectorAll('.ft-egg'))n.remove();
  if(!G.eggOn){if(el.style)el.style.width='';return}
  if(el.style)el.style.width=innerHeight<420?'108px':'118px';
  const tm=G.me.team===1?1:0,n=popBits(eggBits(tm)),loose=(G.shards&&G.shards.length)||heroes().some(h=>h.shard!=null)||n;
  const v=G.eggStall>0?uiClock(G.eggStall):loose?n+'/4':uiClock(Math.max(0,G.eggT||0));
  const up=G.eggStall>0?0:(G.shards&&G.shards.length)||heroes().some(h=>h.shard!=null);
  const w=G.eggWins||[0,0],rounds=G.matchMode==='egghunt'?`<span class="ft-egg up" style="white-space:nowrap">Rounds<b>${w[tm]}–${w[1-tm]}</b></span>`:'';
  if(el.insertAdjacentHTML)el.insertAdjacentHTML('beforeend',rounds+`<span class="ft-egg${up?' up':''}" style="white-space:nowrap">Egg<b>${v}</b></span>`);
  const sh=G.shards?G.shards.length:0,mine=G.me.shard!=null,pets=G.units.filter(u=>u.companion&&!u.dead).length;
  if(eggSeen){if(sh>=eggSeen.sh+3)Snd.play('ping');else if(sh>eggSeen.sh)Snd.play('crate');if(n>eggSeen.n)Snd.play('crate');if(pets>eggSeen.pets)Snd.play('lvl');if(mine&&!eggSeen.mine)Snd.play('gold')}
  eggSeen={sh,n,pets,mine}});
