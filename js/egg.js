// ===== Ascent Arena — egg shards and the hatchling companion =====
// A neutral set of 4 shards appears in the wild. A hero carries one (a little slower) and
// drops it on death. Four deposits at your altar hatch a companion for the hero who
// brought the last piece: mages and supports get the wisp, everyone else the drake.
// Classic and custom 5v5 run the full race. 3v3 and 4v4 use the same rules on a shorter
// leash. Duel, rush and 1v1/2v2 custom leave it off. Egg Hunt is the solo race.
const FEAT_ART={};
function loadFeat(name,file){if(typeof Image!=='function')return;let img;try{img=new Image()}catch(e){return}if(!img)return;
  img.decoding='async';img.onload=()=>{if(img.naturalWidth)FEAT_ART[name]=img};try{img.src='assets/features/'+(file||name)+'.webp'}catch(e){}}
for(const n of['egg','pedestal','companion-drake','companion-wisp','shard-1','shard-2','shard-3','shard-4','colossus','guardian-flame','guardian-frost','guardian-storm','guardian-stone','guardian-shadow'])loadFeat(n);
loadFeat('colossus2','colossus@2x');
function featImg(name){const img=FEAT_ART[name];return img&&img.complete&&img.naturalWidth?img:null}

const ALTAR=[[430,2780],[2570,220]];
const SHARD_SPOTS=[[980,640],[1180,1480],[1820,1520],[2060,2320]];
const SHARD_BRAWL=[[1050,2400],[1500,2000],[1750,1550],[2200,1100]];
const EGG_FIRST=50,EGG_GAP=90,EGG_STALL=20,EGG_PICK=42,EGG_DEP=82,CARRY=0.88,COMP_BACK=22;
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
  G.eggStall=0;G.eggHold=0;G.eggClosed=0;G.raidClosed=0;
  G.eggT=G.eggOn?(tier==='egg'?1.2:EGG_FIRST):0;
  if(G.raidOn){G.raidT=240;G.raidPhase='hunt'}}

{const _sm=setupMatch;setupMatch=function(o){const M=MODES[o.mode]||MODES.classic;G.teamSize=o.mode==='custom'?o.size:M.size;return _sm(o)}}
{const _sw=setupWorld;setupWorld=function(){const r=_sw.apply(this,arguments);featBegin();return r}}

function prepMini(lv){for(const h of heroes()){while(h.lv<lv){h.lv++;h.sp=(h.sp||0)+1}calc(h);if(h.sp)aiLearn(h);h.pts=0;h.hp=h.maxHp;h.sh=h.st.sh}}
function beginFeatMini(mode,hero){G.teamSize=mode==='raid'?3:1;G.matchMode=mode;G.lanesOn=LANE_KEYS;G.fog=false;G.nightOn=false;G.speedMul=1;
  setupWorld('classic',hero||'warden','upm');G.matchMode=mode;G.fog=false;G.nightOn=false;const me=G.me;
  if(mode==='egghunt'){G.mode='egghunt';
    const foes=heroes().filter(h=>h.team===1).slice(0,3),keep=new Set([me,...foes]);
    G.units=G.units.filter(u=>(u.kind!=='hero'||keep.has(u))&&u.kind!=='tower');
    prepMini(5);G.eggT=1.2;G.eggOn=1}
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
  UI.teamBanner(h.team,(h.H?h.H.name:'A hero')+' hatches the egg. A companion joins them!','The enemy egg hatches. A companion joins them!');
  if(G.matchMode==='egghunt'){G.eggHold=1.5;G.eggVictor=h.team}}
function deposit(h){const bit=1<<h.shard,tm=h.team;if(tm!==0&&tm!==1){h.shard=null;return}
  if(!(G.eggBits[tm]&bit)){G.eggBits[tm]|=bit;gainGold(h,30);gainXp(h,20);
    UI.teamBanner(tm,(h.H?h.H.name:'A hero')+' returned a shard ('+popBits(G.eggBits[tm])+'/4)','The enemy returned a shard ('+popBits(G.eggBits[tm])+'/4)')}
  const done=popBits(G.eggBits[tm])>=4;h.shard=null;burst(h.x,h.y,'#ffcf5a',14,90);
  if(done)hatch(h)}

function miniOver(title,body){G.running=false;G.paused=false;const t=document.getElementById('ovT'),p=document.getElementById('ovP'),x=document.getElementById('ovX');
  if(t)t.textContent=title;if(p)p.textContent=body;if(x)x.innerHTML='';if(typeof uiShow==='function')uiShow('over')}
function eggOver(win){if(G.eggClosed)return;G.eggClosed=1;const t=G.T,best=uiStore.get('egghunt',0);
  if(win&&(!best||t<best))uiStore.set('egghunt',t);
  const bestTxt=best||win?` Best ${uiClock(Math.min(best||t,t))}.`:'';
  miniOver(win?'Egg hatched':'The rival hatched it',win?`You brought every shard home in ${uiClock(t)}.${bestTxt}`:`A rival finished the egg in ${uiClock(t)}. Yours is still in pieces.`)}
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

function eggAI(h,dt){if(!G.eggOn||h.dead)return false;
  if(h.shard!=null){const foe=nearestEnemy(h,220,o=>o.kind==='hero');if(h.hp<h.maxHp*.28&&foe)return false;const a=ALTAR[h.team];goTo(h,a[0],a[1],dt);return true}
  const carrier=heroes().find(o=>!o.dead&&o.team!==h.team&&o.shard!=null);
  if(carrier&&h.hp>h.maxHp*.5){const d=dist(h,carrier),roam=h.H.role==='Assassin'||h.H.role==='Fighter'||h.lane==='jungle'||G.matchMode==='egghunt';
    if(d<(roam?900:520)){aiCast(h,carrier);if(!tryAttack(h,carrier))goTo(h,carrier.x,carrier.y,dt);return true}}
  if(nearestEnemy(h,240,o=>o.kind==='hero'))return false;
  let best=null,bd=h.lane==='jungle'||h.H.role==='Support'||G.matchMode==='egghunt'?1400:860;
  for(const s of G.shards){const d=Math.hypot(s.x-h.x,s.y-h.y);if(d>=bd)continue;
    if(heroes().some(o=>o!==h&&!o.dead&&o.team===h.team&&o.shard==null&&Math.hypot(o.x-s.x,o.y-s.y)<d-30))continue;bd=d;best=s}
  if(!best)return false;
  if(G.matchMode!=='egghunt'&&h.lane!=='jungle'&&h.H.role!=='Support'&&bd>720&&popBits(eggBits(h.team))>=popBits(eggBits(1-h.team)))return false;
  goTo(h,best.x,best.y,dt);return true}
let featExtraAI=null;
{const _ai=aiUpdate;aiUpdate=function(h,dt){if(!h.dead&&!h.retreat&&!(h.recallT>0)){if(G.eggOn&&eggAI(h,dt))return;if(featExtraAI&&featExtraAI(h,dt))return}return _ai(h,dt)}}

HOOK.update.push(dt=>{if(!G.eggOn)return;
  if(G.eggHold>0){G.eggHold-=dt;if(G.eggHold<=0)eggOver(G.eggVictor===(G.me&&G.me.team));return}
  if(G.tut){G.eggOn=0;G.shards.length=0;return}
  for(let i=G.shards.length-1;i>=0;i--){const s=G.shards[i];
    for(const h of heroes()){if(h.dead||h.shard!=null)continue;if(Math.hypot(h.x-s.x,h.y-s.y)<EGG_PICK){h.shard=s.p;G.shards.splice(i,1);UI.flashFor(h,'Carrying an egg shard');break}}}
  for(const h of heroes())if(!h.dead&&h.shard!=null){const a=ALTAR[h.team];if(a&&Math.hypot(h.x-a[0],h.y-a[1])<EGG_DEP)deposit(h)}
  for(const h of heroes())if(h.comp&&h.compT>0){h.compT-=dt;if(h.compT<=0){h.compT=0;spawnCompanion(h)}}
  if(G.eggHold>0)return;
  if(G.eggStall>0){G.eggStall-=dt;if(G.eggStall<=0){G.eggStall=0;G.eggBits=[0,0];spawnShards();UI.banner('Neither altar held the whole egg. The shards break loose')}return}
  const loose=G.shards.length+heroes().filter(h=>h.shard!=null).length,d0=popBits(eggBits(0)),d1=popBits(eggBits(1));
  if(!loose&&d0+d1===4&&d0<4&&d1<4){G.eggStall=G.matchMode==='egghunt'?12:EGG_STALL;UI.banner('The shards are split. They will not rest for long');return}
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
  if(el.insertAdjacentHTML)el.insertAdjacentHTML('beforeend',`<span class="ft-egg${up?' up':''}" style="white-space:nowrap">Egg<b>${v}</b></span>`);
  const sh=G.shards?G.shards.length:0,mine=G.me.shard!=null,pets=G.units.filter(u=>u.companion&&!u.dead).length;
  if(eggSeen){if(sh>=eggSeen.sh+3)Snd.play('ping');else if(sh>eggSeen.sh)Snd.play('crate');if(n>eggSeen.n)Snd.play('crate');if(pets>eggSeen.pets)Snd.play('lvl');if(mine&&!eggSeen.mine)Snd.play('gold')}
  eggSeen={sh,n,pets,mine}});
