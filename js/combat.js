// ===== Ascent Arena — combat depth: skill ranks, aiming, passives, battle spells, damage types, skill effects =====
// Loaded after systems.js, before ui.js.

// ---------- skill ranks (#2, #27) ----------
const maxRank=i=>i<2?5:3;
const learnLv=(i,r)=>i===2?[0,6,10,14][r]:i===0?2*r-1:2*r;   // level needed for rank r
const skReady=(h,i)=>!h.sr||h.sr[i]>0;
const canLearn=(h,i)=>!!h.sr&&h.sp>0&&h.sr[i]<maxRank(i)&&h.lv>=learnLv(i,h.sr[i]+1);
function learn(h,i){if(!canLearn(h,i))return false;h.sr[i]++;h.sp--;UI.flashFor(h,h.H.sk[i].n+' rank '+h.sr[i],'lvl');return true}
function aiLearn(h){let g=0;while(h.sp>0&&g++<6){if(canLearn(h,2))learn(h,2);else if(canLearn(h,h.sr[0]<=h.sr[1]?0:1))learn(h,h.sr[0]<=h.sr[1]?0:1);else if(canLearn(h,0))learn(h,0);else if(canLearn(h,1))learn(h,1);else break}}
function skBadge(b,me,i){let el=b.querySelector('.lp');const on=canLearn(me,i);if(on&&!el){el=document.createElement('b');el.className='lp';el.textContent='+';b.appendChild(el)}if(!on&&el)el.remove();
  let r=b.querySelector('.rk');if(!r){r=document.createElement('u');r.className='rk';b.appendChild(r)}r.innerHTML=Array.from({length:maxRank(i)},(_,k)=>`<i class="${k<me.sr[i]?'on':''}"></i>`).join('')}
const _mk=mkHero;mkHero=function(key,team,ai,lane){const h=_mk(key,team,ai,lane);h.sr=[1,0,0];h.sp=0;
  const pool=Object.keys(SPELLS);let a='flicker',b='heal';
  if(ai){a=pool[Math.random()*pool.length|0];b=pool[(pool.indexOf(a)+1+Math.random()*(pool.length-1)|0)%pool.length];if(b===a)b=pool[(pool.indexOf(a)+1)%pool.length]}
  h.spells=[a,b];h.spell=a;h.spellCds=[0,0];h.spellCd=0;calc(h);h.hp=h.maxHp;h.sh=h.st.sh;return h};
{const _gx=gainXp;gainXp=function(h,a){const l=h.lv;_gx(h,a);if(h.lv>l&&h.sr){h.sp+=h.lv-l;if(h.ai)aiLearn(h)}}}
{const _c=cast;cast=function(h,i,aim){const r=h.sr?h.sr[i]:1,d0=h.st.dmg;h.st.dmg=d0*(1+.15*(r-1));let ok;try{ok=_c(h,i,aim)}finally{h.st.dmg=d0}
  if(ok){h.cds[i]*=1-.06*(r-1);skillFx(h,h.H.sk[i]);onCastPassive(h,i)}return ok}}

// ---------- drag-to-aim (#1) ----------
const LINE_T=new Set(['bolt','fan','line','charge','pull','dash','roll']),POINT_T=new Set(['meteor','zone','blink']),TARGET_T=new Set(['bash','execute','leap']);
const skRange=s=>s.p.range||s.p.len||s.p.d||s.r||250;
function aimTarget(h,s,aim){const R=skRange(s);
  if(TARGET_T.has(s.t)){const px=h.x+aim.dx*R*aim.f,py=h.y+aim.dy*R*aim.f;let best=null,bd=1e9;for(const o of G.units){if(o.dead||o.team===h.team||o.kind==='crate'||(o.kind==='hero'&&!o.vis)||o.kind==='tower')continue;if(dist(h,o)>s.r+o.r+40)continue;const d=Math.hypot(o.x-px,o.y-py);if(d<bd&&d<160){bd=d;best=o}}return best}
  if(s.t==='roll')return{x:h.x-aim.dx*50,y:h.y-aim.dy*50,r:0,dead:true,kind:'point'};
  const f=POINT_T.has(s.t)?Math.max(.2,aim.f):1;return{x:h.x+aim.dx*R*f,y:h.y+aim.dy*R*f,r:0,dead:true,kind:'point'}}
let AIM=null;
for(let i=0;i<3;i++){const b=document.getElementById('b'+i);
  b.addEventListener('pointerdown',e=>{e.preventDefault();if(!G.running||G.paused)return;const me=G.me;if(e.target.closest('.lp')||(!skReady(me,i)&&canLearn(me,i))){learn(me,i);return}if(!skReady(me,i)){const tm=setTimeout(()=>showTip(skillInfo(me,i)),HOLD_MS);const up=()=>{clearTimeout(tm);hideTip();b.removeEventListener('pointerup',up)};b.addEventListener('pointerup',up);return}
    const q=b.getBoundingClientRect();AIM={i,id:e.pointerId,ox:q.left+q.width/2,oy:q.top+q.height/2,dx:me.fx,dy:me.fy,f:1,drag:false,d:0};b.setPointerCapture(e.pointerId);const A=AIM;A.tm=setTimeout(()=>{if(AIM===A&&!A.drag){A.info=true;showTip(skillInfo(G.me,i))}},HOLD_MS)});
  b.addEventListener('pointermove',e=>{if(!AIM||AIM.id!==e.pointerId)return;const vx=e.clientX-AIM.ox,vy=e.clientY-AIM.oy,d=Math.hypot(vx,vy);AIM.d=d;if(d>18){if(AIM.info){AIM.info=false;hideTip()}AIM.drag=true;AIM.dx=vx/d;AIM.dy=vy/d;AIM.f=Math.min(1,d/90)}});
  const end=e=>{if(!AIM||AIM.id!==e.pointerId)return;const a=AIM;AIM=null;clearTimeout(a.tm);if(a.info){hideTip();return}if(e.type==='pointercancel')return;if(a.drag&&a.d<18){UI.flash('Cancelled');return}cast(G.me,i,a.drag?{dx:a.dx,dy:a.dy,f:a.f}:null)};
  b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end)}
HOOK.world.push(()=>{if(!AIM||!AIM.drag||!G.me||G.me.dead)return;const h=G.me,s=h.H.sk[AIM.i],R=skRange(s),c=h.col;cx.save();cx.globalAlpha=.9;
  if(LINE_T.has(s.t)){const w=Math.max(14,(s.p.w||10)*1.6);cx.translate(h.x,h.y);cx.rotate(Math.atan2(AIM.dy,AIM.dx));const g=cx.createLinearGradient(0,0,R,0);g.addColorStop(0,c+'66');g.addColorStop(1,c+'22');cx.fillStyle=g;
    if(s.t==='fan'){cx.beginPath();cx.moveTo(0,0);cx.arc(0,0,R,-.4,.4);cx.closePath();cx.fill()}else cx.fillRect(0,-w/2,R,w);cx.strokeStyle='#fff';cx.lineWidth=2;cx.strokeRect(0,-w/2,R,w)}
  else{cx.strokeStyle=c+'99';cx.lineWidth=2;cx.setLineDash([8,6]);cx.beginPath();cx.arc(h.x,h.y,TARGET_T.has(s.t)?s.r:R,0,7);cx.stroke();cx.setLineDash([]);
    if(POINT_T.has(s.t)){const f=Math.max(.2,AIM.f),x=h.x+AIM.dx*R*f,y=h.y+AIM.dy*R*f;cx.fillStyle=c+'44';cx.beginPath();cx.arc(x,y,s.p.r||30,0,7);cx.fill();cx.strokeStyle='#fff';cx.stroke()}
    if(TARGET_T.has(s.t)){const t=aimTarget(h,s,AIM);if(t){cx.strokeStyle='#ff5a5a';cx.lineWidth=3;cx.beginPath();cx.arc(t.x,t.y,t.r+10,0,7);cx.stroke()}}}
  cx.restore()});

// ---------- passives (#3) ----------
const PASS={
 warden:['Shield Wall','Takes 12% less damage while an allied hero is nearby.'],bastion:['Bedrock','Takes 20% less damage below 40% health.'],
 grumhorn:['Stampede','+20% move speed after 4 seconds without taking damage.'],tidewall:['Tidal Blood','Regenerates 2% health per second while in the river.'],
 lancer:['Long Reach','+15% damage to targets at the far end of the spear.'],brakka:['Bloodrage','Up to +40% attack speed as health drops.'],
 vael:['Radiance','Each finisher heals 4% of max health.'],kaida:['Flow','Each hit within 2 seconds adds 5% attack speed, up to 5 stacks.'],
 jiro:['Patience','The first hit after 3 seconds without attacking deals +60%.'],reaver:['Predator','+25% damage to targets below 50% health.'],
 nyx:['Ambush','+35% damage while hidden in a bush or stealth.'],kestrel:['Skyborn','+12% move speed at all times.'],
 vesper:['Reaper','Heals 10% of max health on every hero kill or assist.'],mystic:['Arcane Flow','Every 3rd skill cast takes 2 seconds off the other skills.'],
 pyra:['Kindling','Skill hits set targets alight for 2 seconds.'],isolde:['Frostbite','+15% damage to slowed targets.'],
 volt:['Static','Each skill cast takes 1 second off the other skills.'],zephra:['Tailwind Aura','Nearby allied heroes move 10% faster.'],
 ranger:['Eagle Eye','+10% attack range.'],rook:['Siege Powder','+30% attack damage to towers.'],
 sable:['Hunter’s Mark','A second hit on a hero within 4 seconds deals bonus damage equal to 6% of their max health.'],talon:['Light Feet','+30% move speed for 2 seconds after each finisher.'],
 lumen:['Halo','Nearby allied heroes regenerate 1% health per second.'],bramble:['Thornskin','Reflects 10% of attack damage back to attackers.'],
 chime:['Tempo','Nearby allied heroes gain 8% attack speed.']};
for(const k in PASS)HEROES[k].pass={n:PASS[k][0],d:PASS[k][1]};
const nearAlly=(h,r)=>G.units.some(o=>o!==h&&o.kind==='hero'&&!o.dead&&o.team===h.team&&dist(o,h)<r);
function asBonus(u){if(u.kind!=='hero')return 0;let b=u.auraAs||0;if(u.key==='brakka')b+=.4*(1-u.hp/u.maxHp);if(u.key==='kaida'&&G.T-(u.flowT||0)<2)b+=.05*(u.flow||0);return b}
{const _s=spdOf;spdOf=u=>{let v=_s(u);if(u.kind!=='hero')return v;let m=1+(u.auraSpd||0)+(u.sprintT>0?.5:0);if(u.key==='kestrel')m+=.12;if(u.key==='grumhorn'&&G.T-u.hitT>4)m+=.2;if(u.key==='talon'&&u.feetT>G.T)m+=.3;return v*m}}
function passOut(src,t,a,atk){if(src.kind!=='hero')return a;const k=src.key;
  if(k==='lancer'&&atk&&dist(src,t)>src.st.rng*.6)a*=1.15;
  if(k==='jiro'&&atk){if(G.T-(src.lastAtk||-9)>3)a*=1.6}
  if(k==='reaver'&&t.hp<t.maxHp*.5)a*=1.25;
  if(k==='nyx'&&(src.hidden||src.stealthT>0))a*=1.35;
  if(k==='isolde'&&t.slowT>0)a*=1.15;
  if(k==='rook'&&atk&&t.kind==='tower')a*=1.3;
  if(k==='pyra'&&!atk&&t.kind!=='tower'){t.burnT=2;t.burnSrc=src}
  if(k==='sable'&&atk&&t.kind==='hero'){if(t.markT&&G.T-t.markT<4){a+=t.maxHp*.06;t.markT=0;G.fx.push({k:'cross',x:t.x,y:t.y,t:.3,T:.3,col:'#bdb7ff'})}else t.markT=G.T}
  if(k==='kaida'&&atk){src.flow=G.T-(src.flowT||0)<2?Math.min(5,(src.flow||0)+1):1;src.flowT=G.T}
  if(atk)src.lastAtk=G.T;return a}
function passIn(t,src,a,atk){if(t.kind!=='hero')return a;const k=t.key;
  if(k==='warden'&&nearAlly(t,320))a*=.88;if(k==='bastion'&&t.hp<t.maxHp*.4)a*=.8;
  if(k==='bramble'&&atk&&src.kind!=='tower'&&!src.dead&&src.kind!=='point')G.timers.push({t:0,f:()=>_hurtRaw(t,src,a*.1)});return a}
function onCastPassive(h,i){if(h.key==='volt'||(h.key==='mystic'&&(h.casts=(h.casts||0)+1)%3===0)){const cut=h.key==='volt'?1:2;for(let j=0;j<3;j++)if(j!==i)h.cds[j]=Math.max(0,h.cds[j]-cut)}}
{const _f=finisher;finisher=function(h,t,d,F){_f(h,t,d,F);if(h.key==='vael')healU(h,h.maxHp*.04);if(h.key==='talon')h.feetT=G.T+2;if(h===G.me)G.hitstop=.06}}
{const _d=die;die=function(t,src){const was=t.dead;const helpers=t.kind==='hero'&&!was?[...(t.contrib||new Map()).keys()]:[];_d(t,src);if(!was&&t.kind==='hero')for(const v of heroes())if(v.key==='vesper'&&!v.dead&&v.team!==t.team&&(v===src||helpers.includes(v)))healU(v,v.maxHp*.1)}}
HOOK.update.push(dt=>{const H=heroes();for(const h of H){h.auraSpd=0;h.auraAs=0}
  for(const h of H){if(h.dead)continue;if(h.sprintT>0)h.sprintT-=dt;
    ensureSpells(h);if(h.spellCds[0]>0)h.spellCds[0]-=dt;if(h.spellCds[1]>0)h.spellCds[1]-=dt;if(h.spellCds[0]<0)h.spellCds[0]=0;if(h.spellCds[1]<0)h.spellCds[1]=0;h.spellCd=h.spellCds[0];
    if(h.barrierT>0){h.barrierT-=dt;if(h.barrierT<=0)dropBarrier(h)}
    if(h.exhaustT>0)h.exhaustT-=dt;if(h.healCutT>0)h.healCutT-=dt;
    if(h.igniteT>0){h.igniteT-=dt;h.igniteTick=(h.igniteTick||0)-dt;if(h.igniteTick<=0&&h.igniteSrc){h.igniteTick=.5;if(h.igniteT>0)trueHurt(h.igniteSrc,h,h.igniteDmg||12)}}
    if(h.key==='tidewall'&&riverD(h.x,h.y)<110)healU(h,h.maxHp*.02*dt,true);
    if(h.key==='zephra'||h.key==='lumen'||h.key==='chime')for(const o of H)if(!o.dead&&o.team===h.team&&dist(o,h)<320){if(h.key==='zephra')o.auraSpd=Math.max(o.auraSpd,.1);if(h.key==='chime')o.auraAs=Math.max(o.auraAs,.08);if(h.key==='lumen'&&o!==h)healU(o,o.maxHp*.01*dt,true)}}
  for(const u of G.units)if(u.burnT>0&&!u.dead){u.burnT-=dt;u.burnTick=(u.burnTick||0)-dt;if(u.burnTick<=0){u.burnTick=.5;hurt(u.burnSrc,u,u.burnSrc.st.dmg*.08)}}
  for(const h of H)if(h.ai&&!h.dead)aiSpell(h)});

// ---------- damage types (#7): physical vs magic, armour and magic resist ----------
const MAGIC_ROLES=new Set(['Mage','Support']);for(const k in HEROES)HEROES[k].dmgType=MAGIC_ROLES.has(HEROES[k].role)?'magic':'phys';
const DEF={Tank:[22,2.2,18,1.8],Fighter:[15,1.6,12,1.3],Assassin:[10,1,9,.9],Mage:[8,.8,12,1.2],Marksman:[8,.8,8,.8],Support:[12,1.2,14,1.4]};
SL.arm=['Armor',''];SL.mr=['Magic resist',''];
Object.assign(IT.vest.s,{arm:15});IT.vest.s.sh=20;IT.thorn.s.arm=30;IT.frostp.s.arm=25;IT.wboots.s.arm=10;IT.titanh.s.mr=20;IT.hour.s.mr=12;
for(const it of[{id:'cloak',n:'Spellward Cloak',c:'Defense',cost:500,s:{mr:28},t:4},{id:'aegis',n:'Runic Aegis',c:'Defense',cost:2100,s:{mr:42,hp:220,sh:40},t:5},{id:'pierce',n:'Armor Breaker',c:'Attack',cost:1700,s:{dmg:18,pen:.2},t:5},{id:'void',n:'Void Lens',c:'Magic',cost:1700,s:{dmg:20,pen:.2},t:5}]){ITEMS.push(it);IT[it.id]=it;TIERS[it.id]=it.t}
SL.pen=['Penetration','%'];PCT.add('pen');
BUILDS.Tank=['wboots','vest','cloak','thorn','aegis','titanh'];BUILDS.Assassin=['blade','sboots','fang','pierce','exec','ember'];BUILDS.Mage=['tome','aboots','crystal','void','doom','hour'];BUILDS.Marksman=['gloves','sboots','fang','storm','pierce','exec'];
let _hurtRaw;
{const _c=calc;calc=function(h){_c(h);const d=DEF[h.H.role],l=growth(h.lv);let arm=d[0]+d[1]*l,mr=d[2]+d[3]*l,pen=0;for(const it of h.items){const is=itemStats(it,it.tier);arm+=is.arm||0;mr+=is.mr||0;pen+=is.pen||0}
  h.st.arm=arm;h.st.mr=mr;h.st.pen=Math.min(.45,pen);if(h.key==='ranger')h.st.rng*=1.1;const b=h.H.bal;if(b){const o=h.maxHp;h.st.dmg*=b.dmg||1;h.st.hp*=b.hp||1;h.maxHp=h.st.hp;h.hp=Math.min(h.maxHp,h.hp*(h.maxHp/o))}}}
{_hurtRaw=hurt;hurt=function(src,t,a,atk){if(!t||t.dead||t.kind==='crate'||!src)return _hurtRaw(src,t,a,atk);a=passOut(src,t,a,atk);a=passIn(t,src,a,atk);
  if(src.exhaustT>0)a*=.6;
  if(t.kind==='hero'&&t.st&&!src._trueDmg){const magic=src.kind==='hero'&&src.H&&src.H.dmgType==='magic',def=(magic?t.st.mr:t.st.arm)*(1-(src.st?src.st.pen||0:0));a*=100/(100+Math.max(0,def))}
  return _hurtRaw(src,t,a,atk)}}

// ---------- battle spells: two slots ----------
// Slot 2 is C. D is already move-right (WASD), so it stays a movement key.
const SPELLS={
  flicker:{n:'Flicker',cd:100,d:'Blink a short distance in the direction you are moving.'},
  heal:{n:'Heal',cd:90,d:'Restore 18% health, and 12% to nearby allies.'},
  execute:{n:'Execute',cd:90,d:'Strike the nearest enemy hero for heavy damage that grows with their missing health.'},
  purify:{n:'Purify',cd:80,d:'Break free of stuns and slows, then ignore them for 2 seconds.'},
  sprint:{n:'Sprint',cd:70,d:'+50% move speed for 5 seconds.'},
  ignite:{n:'Ignite',cd:90,d:'Burn the nearest enemy hero for true damage over 4 seconds, and cut their healing by 40%.'},
  barrier:{n:'Barrier',cd:80,d:'Gain a shield of 80 plus 22 per level for 4 seconds.'},
  exhaust:{n:'Exhaust',cd:90,d:'Slow the nearest enemy hero by 45% and cut the damage they deal by 40% for 3 seconds.'},
  smite:{n:'Smite',cd:40,d:'True damage to the nearest monster or enemy minion: 380 plus 45 per level.'},
  reveal:{n:'Reveal',cd:75,d:'Open a patch of the map through the fog for 5 seconds, just ahead of you.'},
  hush:{n:'Hush',cd:80,d:'Silence the nearest enemy hero for 2 seconds. They cannot cast skills.'}};
const SPELL_KEY=['F','C'];
function spellMate(a){return a==='heal'?'flicker':'heal'}
function normPair(a,b){if(!SPELLS[a])a='flicker';if(!SPELLS[b]||b===a)b=spellMate(a);if(b===a)b=Object.keys(SPELLS).find(x=>x!==a)||'heal';return[a,b]}
function ensureSpells(h){const cur=h.spells,a=cur&&SPELLS[cur[0]]?cur[0]:(SPELLS[h.spell]?h.spell:'flicker');let b=cur&&SPELLS[cur[1]]?cur[1]:spellMate(a);if(b===a)b=spellMate(a);
  if(!cur||cur[0]!==a||cur[1]!==b)h.spells=[a,b];h.spell=a;if(!h.spellCds||h.spellCds.length<2)h.spellCds=[h.spellCd||0,0];h.spellCd=h.spellCds[0];return h.spells}
function bindSpells(h,a,b){const p=normPair(a,b);h.spells=p;h.spell=p[0];if(!h.spellCds||h.spellCds.length<2)h.spellCds=[0,0];h.spellCd=h.spellCds[0];return p}
function trueHurt(src,t,a){if(!src||!t||t.dead)return;src._trueDmg=1;try{hurt(src,t,a)}finally{src._trueDmg=0}}
function dropBarrier(h){const extra=Math.max(0,(h.sh||0)-(h.barFloor||0));h.sh=Math.max(0,(h.sh||0)-Math.min(h.barrierAmt||0,extra));h.barrierAmt=0;h.barrierT=0;h.barFloor=h.sh}
function giveBarrier(h,amt,dur){if(h.barrierT>0)dropBarrier(h);h.barFloor=h.sh||0;h.sh=(h.sh||0)+amt;h.barrierAmt=amt;h.barrierT=dur;
  G.fx.push({k:'hex',h,t:.8,T:.8,r:32});G.fx.push({k:'ring',x:h.x,y:h.y,r:48,t:.5,T:.5,col:'#9fd8ff'})}
{const _heal=healU;healU=function(u,a,quiet){if(u&&u.healCutT>0)a*=1-(u.healCut||.4);return _heal(u,a,quiet)}}
function castSpell(h,dir,slot){if(!h||h.dead)return false;ensureSpells(h);slot=slot===1?1:0;if(h.spellCds[slot]>0)return false;const s=h.spells[slot],S=SPELLS[s];if(!S)return false;
  if(s==='flicker'){const[dx,dy]=dir||[h.fx,h.fy];G.fx.push({k:'ghost',x:h.x,y:h.y,h,t:.4,T:.4});h.x+=dx*220;h.y+=dy*220;clampU(h);burst(h.x,h.y,'#ffe08a',14,160)}
  else if(s==='heal'){healU(h,h.maxHp*.18);for(const o of allies(h,300))if(o!==h)healU(o,o.maxHp*.12);burst(h.x,h.y,'#8fe3a8',18,120,60)}
  else if(s==='execute'){const t=nearestEnemy(h,320,o=>o.kind==='hero');if(!t){UI.flashFor(h,'No enemy hero in range');return false}hurt(h,t,100+h.lv*25+(t.maxHp-t.hp)*.12);G.fx.push({k:'cross',x:t.x,y:t.y,t:.4,T:.4,col:'#ff3a3a'})}
  else if(s==='purify'){h.stunT=0;h.slowT=0;h.ccImm=2;burst(h.x,h.y,'#ffffff',16,140)}
  else if(s==='sprint'){h.sprintT=5;burst(h.x,h.y,'#7fe0ff',10,100)}
  else if(s==='ignite'){const t=nearestEnemy(h,420,o=>o.kind==='hero');if(!t){UI.flashFor(h,'No enemy hero in range');return false}
    t.igniteT=4;t.igniteTick=0;t.igniteDmg=12+h.lv*2;t.igniteSrc=h;t.healCut=.4;t.healCutT=4;burst(t.x,t.y,'#ff6a2a',16,140);G.fx.push({k:'ring',x:t.x,y:t.y,r:36,t:.4,T:.4,col:'#ff6a2a'})}
  else if(s==='barrier'){giveBarrier(h,80+h.lv*22,4);burst(h.x,h.y,'#bfe6ff',14,110)}
  else if(s==='exhaust'){const t=nearestEnemy(h,400,o=>o.kind==='hero');if(!t){UI.flashFor(h,'No enemy hero in range');return false}
    if(!(t.ccImm>0)){t.slowT=Math.max(t.slowT||0,3);t.slow=Math.max(t.slow||0,.45)}t.exhaustT=3;burst(t.x,t.y,'#c9a2ff',14,120);G.fx.push({k:'ring',x:t.x,y:t.y,r:40,t:.45,T:.45,col:'#c9a2ff'})}
  else if(s==='smite'){const t=nearestEnemy(h,420,o=>o.kind==='monster'||o.kind==='minion');if(!t){UI.flashFor(h,'No monster or minion in range');return false}
    trueHurt(h,t,380+h.lv*45);G.fx.push({k:'cross',x:t.x,y:t.y,t:.35,T:.35,col:'#ffcf5a'});burst(t.x,t.y,'#ffcf5a',16,160)}
  else if(s==='reveal'){const[dx,dy]=dir||[h.fx||1,h.fy||0],x=Math.max(40,Math.min(W-40,h.x+dx*160)),y=Math.max(40,Math.min(H-40,h.y+dy*160));
    G.units.push({kind:'ward',team:h.team,x,y,r:8,hp:1,maxHp:1,life:5,vis:false,reveal:true,owner:h});G.fx.push({k:'ring',x,y,r:200,t:.7,T:.7,col:'#ffe08a'});burst(x,y,'#fff4c8',12,80)}
  else if(s==='hush'){const t=nearestEnemy(h,380,o=>o.kind==='hero');if(!t){UI.flashFor(h,'No enemy hero in range');return false}
    t.silT=Math.max(t.silT||0,2);burst(t.x,t.y,'#d7b4ff',14,100);G.fx.push({k:'ring',x:t.x,y:t.y,r:34,t:.4,T:.4,col:'#d7b4ff'})}
  else return false;
  h.spellCds[slot]=S.cd;h.spellCd=h.spellCds[0];h.spell=h.spells[0];if(near(h.x,h.y))Snd.play('spell');return true}
function aiOne(h,slot){if(h.spellCds[slot]>0)return;const s=h.spells[slot],e=nearestEnemy(h,420,o=>o.kind==='hero');
  if(s==='heal'&&h.hp<h.maxHp*.35&&e)castSpell(h,null,slot);
  else if(s==='flicker'&&h.retreat&&e&&dist(h,e)<220){const[dx,dy]=dirOf(e,h);castSpell(h,[dx,dy],slot)}
  else if(s==='execute'&&e&&e.hp<100+h.lv*25+(e.maxHp-e.hp)*.12)castSpell(h,null,slot);
  else if(s==='purify'&&h.stunT>.6)castSpell(h,null,slot);
  else if(s==='sprint'&&(h.retreat&&e||e&&e.hp<e.maxHp*.3))castSpell(h,null,slot);
  else if(s==='ignite'&&e&&(e.hp<e.maxHp*.7||h.hp<h.maxHp*.6))castSpell(h,null,slot);
  else if(s==='barrier'&&e&&h.hp<h.maxHp*.5)castSpell(h,null,slot);
  else if(s==='exhaust'&&e&&(h.hp<h.maxHp*.65||e.hp>e.maxHp*.35))castSpell(h,null,slot);
  else if(s==='smite'){const dmg=380+h.lv*45,mon=nearestEnemy(h,420,o=>o.kind==='monster');
    if(mon&&(mon.hp<=dmg+40||(mon.M&&(mon.M.boss||mon.M.buff)&&mon.hp<mon.maxHp*.4)||(h.lane==='jungle'&&mon.hp<mon.maxHp*.55)))castSpell(h,null,slot);
    else{const min=nearestEnemy(h,360,o=>o.kind==='minion'&&o.hp<=Math.min(dmg,(o.maxHp||dmg)*.35));if(min)castSpell(h,null,slot)}}
  else if(s==='reveal'&&!e){const F=FOUNT[h.team];if(Math.hypot(h.x-F[0],h.y-F[1])>480&&(h.lane==='jungle'||riverD(h.x,h.y)<240))castSpell(h,[h.fx,h.fy],slot)}
  else if(s==='hush'&&e&&(h.hp<h.maxHp*.7||e.hp<e.maxHp*.55))castSpell(h,null,slot)}
function aiSpell(h){ensureSpells(h);aiOne(h,0);aiOne(h,1)}
function spellDir(){const m=Math.hypot(input.joy.x,input.joy.y);return m>.2?[input.joy.x/m,input.joy.y/m]:null}
function bindSpellBtn(id,slot){const el=document.getElementById(id);if(!el||!el.addEventListener)return;
  tapHold(el,()=>{if(!G.running||G.paused||!G.me)return;castSpell(G.me,spellDir(),slot)},()=>G.me?spellInfo(G.me,slot):'')}
bindSpellBtn('spB',0);bindSpellBtn('spC',1);
addEventListener('keydown',e=>{if(!G.running||G.paused)return;const k=e.key.toLowerCase();if(k!=='f'&&k!=='c')return;if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;e.preventDefault();castSpell(G.me,null,k==='c'?1:0)});
function loadSpellPick(){let saved=null;try{saved=JSON.parse(localStorage.getItem('aa_spells'))}catch(e){}
  if(Array.isArray(saved)&&saved.length>=2&&SPELLS[saved[0]])return normPair(saved[0],saved[1]);
  let a='flicker';try{const o=JSON.parse(localStorage.getItem('aa_spell'));if(SPELLS[o])a=o}catch(e){}return normPair(a,spellMate(a))}
window.dSpells=loadSpellPick();window.dSpell=window.dSpells[0];
function saveSpellPick(){window.dSpell=window.dSpells[0];try{localStorage.setItem('aa_spells',JSON.stringify(window.dSpells));localStorage.setItem('aa_spell',JSON.stringify(window.dSpells[0]))}catch(e){}}
// put spell k in slot; the other slot takes the old one if k was there, so the two never match
function pickSpell(slot,k){const o=slot^1;if(!SPELLS[k])return;if(dSpells[o]===k)dSpells[o]=dSpells[slot];dSpells[slot]=k;if(dSpells[0]===dSpells[1])dSpells[o]=spellMate(k);saveSpellPick()}
// draft screen: two small slots; each opens the picker sheet (js/fields.js) with what every spell does
function renderSpells(){const el=document.getElementById('spells');if(!el)return;
  el.innerHTML=[0,1].map(s=>FLD.spellSlot(s,SPELL_KEY[s],SPELLS[dSpells[s]].n,`data-spslot="${s}" title="${SPELLS[dSpells[s]].d}"`)).join('');
  el.onclick=e=>{const b=e.target.closest('[data-spslot]');if(!b)return;const slot=+b.dataset.spslot===1?1:0;
    FLD.spellSheet({title:`Spell ${slot+1} · ${SPELL_KEY[slot]} key`,spells:SPELLS,keys:Object.keys(SPELLS),cur:dSpells[slot],other:dSpells[slot^1],
      onPick:k=>{pickSpell(slot,k);renderSpells();return[dSpells[slot],dSpells[slot^1]]}})}}
HOOK.frame.push(()=>{if(!G.running||!G.me)return;const me=G.me;ensureSpells(me);
  [['spB',0],['spC',1]].forEach(([id,i])=>{const b=document.getElementById(id);if(!b||!b.querySelector)return;const S=SPELLS[me.spells[i]];if(!S)return;const cd=me.spellCds[i]||0;
    const sp=b.querySelector('span'),em=b.querySelector('em');if(sp)sp.textContent=cd>0?'':S.n;if(em)em.textContent=cd>0?Math.ceil(cd):'';if(b.style&&b.style.setProperty)b.style.setProperty('--p',Math.max(0,cd/S.cd))})});
function passiveHTML(h){return`<h3>Passive: ${h.pass.n}</h3><p>${h.pass.d}</p><h3>Damage</h3><p>${h.dmgType==='magic'?'Magic damage, reduced by magic resist.':'Physical damage, reduced by armor.'} Starts with ${DEF[h.role][0]} armor and ${DEF[h.role][2]} magic resist.</p>`}

// ---------- skill effects (#46) ----------
function skillFx(h,s){const c=h.col,t=s.t;
  if(t==='nova')burst(h.x,h.y,c,26,(s.p.r||120)*2.2);else if(t==='shield'){G.fx.push({k:'hex',h,t:.7,T:.7,r:(s.p.ally?28:26)})}
  else if(t==='heal'){for(const o of allies(h,330))burst(o.x,o.y,'#8fe3a8',10,60,90)}else if(t==='haste'){for(const o of s.p.ally?allies(h,320):[h])G.fx.push({k:'wind',h:o,t:.6,T:.6})}
  else if(t==='rage')burst(h.x,h.y,'#ff4a3a',18,110,40);else if(t==='stealth')burst(h.x,h.y,'#6a6070',24,90,20);
  else if(t==='blink'||t==='dash'||t==='charge'||t==='roll'||t==='leap')G.fx.push({k:'ghost',x:h.x,y:h.y,h,t:.35,T:.35});else if(t==='bolt'||t==='fan')burst(h.x+h.fx*20,h.y+h.fy*20,shade(c,.4),8,90)}
HOOK.world.push(()=>{for(const u of G.units){if(u.dead)continue;
  if(u.igniteT>0){cx.globalAlpha=.55;cx.fillStyle='#ff6a2a';cx.beginPath();cx.arc(u.x+Math.sin(G.T*9)*6,u.y-u.r-4,3.5,0,7);cx.fill();cx.globalAlpha=1}
  if(u.exhaustT>0){cx.strokeStyle='#c9a2ff';cx.globalAlpha=.7;cx.lineWidth=2;cx.beginPath();cx.arc(u.x,u.y,u.r+10,0,7);cx.stroke();cx.globalAlpha=1}}
  for(const f of G.fx){const a=f.t/f.T;
  if(f.k==='hex'){cx.globalAlpha=Math.min(1,a*1.5)*.8;cx.strokeStyle='#bfe6ff';cx.lineWidth=2.5;cx.beginPath();for(let i=0;i<=6;i++){const an=i/6*6.283+G.T,r=f.r+(1-a)*6;cx.lineTo(f.h.x+Math.cos(an)*r,f.h.y-6+Math.sin(an)*r)}cx.stroke();cx.fillStyle='rgba(160,220,255,.15)';cx.fill()}
  else if(f.k==='ghost'){cx.globalAlpha=a*.5;cx.fillStyle=f.h.col;cx.beginPath();cx.ellipse(f.x,f.y-8,14,20,0,0,7);cx.fill()}
  else if(f.k==='wind'){cx.globalAlpha=a;cx.strokeStyle='#bff2ff';cx.lineWidth=2;for(let i=0;i<3;i++){const y=f.h.y-14+i*10,x=f.h.x-f.h.fx*(20+(1-a)*20);cx.beginPath();cx.moveTo(x,y);cx.lineTo(x-f.h.fx*22,y-f.h.fy*22);cx.stroke()}}
  else if(f.k==='warn'){const y=f.y-(a)*340,x=f.x-(a)*120;cx.globalAlpha=1-a*.3;cx.fillStyle='#ffb04a';cx.shadowColor='#ff7a2a';cx.shadowBlur=20;cx.beginPath();cx.arc(x,y,10+6*(1-a),0,7);cx.fill();cx.shadowBlur=0;cx.strokeStyle='rgba(255,160,60,.5)';cx.lineWidth=6;cx.beginPath();cx.moveTo(x,y);cx.lineTo(x+40,y-110);cx.stroke()}}
  cx.globalAlpha=1;for(const p of G.projs)if(p.hook&&!p.src.dead){cx.strokeStyle='#cfd6df';cx.lineWidth=2.5;cx.setLineDash([6,4]);cx.beginPath();cx.moveTo(p.src.x,p.src.y-8);cx.lineTo(p.x,p.y);cx.stroke();cx.setLineDash([])}});

// ---------- balance pass (#8): damage and health multipliers from 1,200 simulated level-8 duels per round, 3 rounds ----------
// Duel win rates went from a 6%-94% spread to 23%-77%. Tanks are still meant to lose some duels; they win team fights.
const BAL={"warden":{"dmg":1.151,"hp":1.088},"bastion":{"dmg":1.212,"hp":1.122},"grumhorn":{"dmg":1.3,"hp":1.25},"tidewall":{"dmg":1.3,"hp":1.25},"lancer":{"dmg":0.906,"hp":0.943},"brakka":{"dmg":0.873,"hp":0.921},"vael":{"dmg":0.974,"hp":0.985},"kaida":{"dmg":0.821,"hp":0.888},"jiro":{"dmg":0.928,"hp":0.955},"reaver":{"dmg":1.071,"hp":1.043},"nyx":{"dmg":1.178,"hp":1.103},"kestrel":{"dmg":1.085,"hp":1.051},"vesper":{"dmg":0.972,"hp":0.983},"mystic":{"dmg":0.9,"hp":0.938},"pyra":{"dmg":0.774,"hp":0.857},"isolde":{"dmg":0.801,"hp":0.874},"volt":{"dmg":0.959,"hp":0.975},"zephra":{"dmg":1.021,"hp":1.012},"ranger":{"dmg":1.046,"hp":1.028},"rook":{"dmg":1.243,"hp":1.139},"sable":{"dmg":1.227,"hp":1.13},"talon":{"dmg":1.134,"hp":1.079},"lumen":{"dmg":0.849,"hp":0.906},"bramble":{"dmg":0.972,"hp":0.983},"chime":{"dmg":1.3,"hp":1.197}};
for(const k in BAL)HEROES[k].bal=BAL[k];

// ---------- info cards ----------
function skillInfo(h,i){const s=h.H.sk[i],r=h.sr[i],cd=s.cd*(1-cdr(h))*(1-.06*Math.max(0,r-1));
  return`<b>${uiEsc(s.n)}</b><small>${i===2?'Ultimate':'Skill '+(i+1)} · ${r?`Rank ${r} of ${maxRank(i)}`:'Not learned'} · ${cd.toFixed(1)}s cooldown</small><p>${uiEsc(s.d)}.</p>
  <small class="how">${r?(SELF.has(s.t)?'Tap to use.':'Tap to cast at the nearest enemy. Drag to aim.'):canLearn(h,i)?'Tap the gold + to learn it.':'Can be learned at level '+learnLv(i,1)+'.'}${r&&r<maxRank(i)?' Each rank: +15% damage, 6% shorter cooldown.':''}</small>`}
function spellInfo(h,slot){ensureSpells(h);const i=slot===1?1:0,S=SPELLS[h.spells[i]];return`<b>${S.n}</b><small>Battle spell ${i+1} · ${S.cd}s cooldown</small><p>${S.d}</p><small class="how">Tap to use. Pick both on the hero screen. Keyboard: ${SPELL_KEY[i]}. Spell 2 is ${SPELL_KEY[1]} because D moves right.</small>`}
