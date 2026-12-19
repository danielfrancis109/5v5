// ===== Ascent Arena — Practice tool =====
// A sandbox on the full map. Pick any hero (locked ones too), then use the Practice panel in the match to
// set your level, add gold, reset or turn off cooldowns, stay alive, call minion waves, and drop in
// target dummies or AI enemies to try combos on. A damage meter adds up what you deal to them.
// Loaded after wartableui.js. The rules live in the global PR and touch no DOM, so the server tests can run them.
// Nothing here runs in other modes: every wrapper checks G.matchMode==='practice' or a practice-only flag.
{
const DUMMY_KEY='kestrel';          // borrowed for stats only; its passive (move speed) never matters on a dummy
const DUMMY_HP=[1000,3000,10000];
const COMBO_GAP=3;                  // seconds without a hit that end a combo
const RESET_AFTER=4;                // a dummy heals to full this long after its last hit
const PR={on:false,waves:false,noCd:false,god:false,dummyHp:3000,hits:[],combo:null,last:null,total:0,
  meterDirty:true};

function isOn(){return G.matchMode==='practice'}
const mine=s=>!!s&&!!G.me&&(s===G.me||s.owner===G.me||s.src===G.me);
const target=t=>!!t&&(t.dummy||t.prFoe);

// ---------- starting a practice match ----------
// Called by startGame (ui.js). The map is the classic one with every tower and jungle camp, but no other heroes,
// no fog, no night, no egg shards or guardians, and no minion waves until you ask for them.
function beginPractice(hero){
  G.teamSize=1;G.matchMode='practice';G.lanesOn=LANE_KEYS;G.fog=false;G.nightOn=false;G.speedMul=1;
  setupWorld('classic',hero||'warden','upm');G.matchMode='practice';G.fog=false;G.nightOn=false;
  const me=G.me;G.units=G.units.filter(u=>u.kind!=='hero'||u===me);
  G.eggOn=0;G.raidOn=0;if(G.shards)G.shards.length=0;
  Object.assign(PR,{on:true,waves:false,noCd:false,god:false,hits:[],combo:null,last:null,total:0,meterDirty:true});
  G.waveT=1e9;me.gold=Math.max(me.gold,1500);
  return me}

// ---------- your hero ----------
// Moves a hero to any level from 1 to 15. Going down starts again from level 1, so skill ranks and
// training points always match the level. Skill points are spent for you; training points are left to you.
function setLevel(h,lv){if(!h||h.kind!=='hero')return false;lv=Math.max(1,Math.min(MAXLV,Math.round(+lv||1)));
  const from=h.lv;
  if(lv<h.lv){h.lv=1;h.pts=0;h.tp={spd:0,as:0,dmg:0,sh:0};if(h.sr){h.sr=[1,0,0];h.sp=0}}
  while(h.lv<lv){h.lv++;h.pts++;if(h.sr)h.sp=(h.sp||0)+1}
  h.xp=0;calc(h);for(let n=0;h.sr&&h.sp>0&&n<20;n++){const sp=h.sp;aiLearn(h);if(h.sp===sp)break}if(h.ai&&h.pts)aiSpend(h);
  if(typeof ULT_LV!=='undefined'&&h.lv>=ULT_LV&&from<ULT_LV)h.ultCd=0;
  h.hp=h.maxHp;h.sh=h.st.sh;
  if(h===G.me){UI.hudPts();if(window.uiHudNow)uiHudNow();if(lv!==from)UI.flash('Level '+h.lv)}
  return true}
function addGold(h,n){if(!h)return 0;h.gold=Math.min(99999,(h.gold||0)+(+n||0));if(window.uiHudNow)uiHudNow();return h.gold}
function resetCds(h){if(!h)return;h.cds=[0,0,0];h.ultCd=0;if(h.spellCds)h.spellCds=[0,0];h.spellCd=0;h.actCd={};h.wardCh=2;h.wardRe=0}
function fullHeal(h){if(!h)return;if(h.dead&&typeof revive==='function'){const x=h.x,y=h.y;revive(h);h.x=x;h.y=y}h.hp=h.maxHp;h.sh=h.st.sh;h.stunT=0;h.slowT=0}

// ---------- dummies and enemies ----------
// Spots in front of the hero, fanned out so several dummies never stack on one point.
function spotAhead(h,i,d){const n=G.units.filter(u=>u.dummy||u.prFoe).length,k=i==null?n:i,a=Math.atan2(h.fy||0,h.fx||1)+((k%5)-2)*.42,r=(d||170)+Math.floor(k/5)*70;
  return clampPt(h.x+Math.cos(a)*r,h.y+Math.sin(a)*r)}
function clampPt(x,y){return[Math.max(60,Math.min(2940,x)),Math.max(60,Math.min(2940,y))]}
// A target dummy is an enemy hero that never moves, attacks or casts, so every hero-only effect (stuns,
// executes, marks, ultimates) works on it. Towers and lane minions leave it alone. It cannot die: a killing
// blow puts it back to full and counts as a kill on the meter. It heals to full 4 seconds after the last hit.
function addDummy(x,y,hp){const me=G.me;if(!me)return null;if(x==null){[x,y]=spotAhead(me)}
  const d=mkHero(DUMMY_KEY,1-me.team,false,'upm');
  d.H=Object.create(HEROES[DUMMY_KEY]);d.H.name='Target dummy';d.dummy=true;d.lane='upm';
  d.dummyHp=Math.max(100,+hp||PR.dummyHp);d.x=d.hx=x;d.y=d.hy=y;d.fx=-(me.fx||1);d.fy=-(me.fy||0);d.gold=0;
  calc(d);d.hp=d.maxHp;d.sh=0;d.respawn=0;G.units.push(d);return d}
// An enemy hero with the normal AI, at your level, next to you. It fights back and leaves for good when it dies.
function addFoe(key,lv){const me=G.me;if(!me)return null;const keys=Object.keys(HEROES).filter(k=>k!==me.key);
  if(!HEROES[key])key=keys[Math.random()*keys.length|0];
  const f=mkHero(key,1-me.team,true,me.lane&&me.lane!=='jungle'?me.lane:'upm');f.prFoe=true;
  const[x,y]=spotAhead(me,null,240);f.x=x;f.y=y;setLevel(f,lv||me.lv);f.gold=0;G.units.push(f);return f}
function clearSpawns(){G.units=G.units.filter(u=>!u.dummy&&!u.prFoe&&!(u.owner&&(u.owner.dummy||u.owner.prFoe)))}
function setDummyHp(hp){PR.dummyHp=Math.max(100,+hp||1000);for(const d of G.units)if(d.dummy){d.dummyHp=PR.dummyHp;calc(d);d.hp=d.maxHp}}
function sendWave(){if(typeof wave==='function')wave()}
function setWaves(on){PR.waves=!!on;G.waveT=PR.waves?3:1e9}

// ---------- damage meter ----------
// A combo is every hit you land on a dummy or practice enemy with less than 3 seconds between hits.
function record(t,amt){if(!(amt>0))return;const T=G.T,c=PR.combo;
  if(!c||T-c.end>COMBO_GAP)PR.combo={start:T,end:T,dmg:0,hits:0,kills:0};
  const C=PR.combo;C.end=T;C.dmg+=amt;C.hits++;PR.total+=amt;PR.hits.push([T,amt]);if(PR.hits.length>400)PR.hits.splice(0,PR.hits.length-400);PR.meterDirty=true}
function meter(){const c=PR.combo,T=G.T;if(!c)return{combo:0,hits:0,secs:0,dps:0,live:false,total:Math.round(PR.total),kills:0};
  const secs=Math.max(0,c.end-c.start),live=T-c.end<=COMBO_GAP;
  return{combo:Math.round(c.dmg),hits:c.hits,secs,dps:Math.round(c.dmg/Math.max(1,secs)),live,total:Math.round(PR.total),kills:c.kills}}
function resetMeter(){PR.combo=null;PR.hits=[];PR.total=0;PR.meterDirty=true}

// ---------- wrappers (practice only) ----------
{const busy=new Set(),_h=hurt;hurt=function(src,t,a,atk){
  if(!t||!isOn()||!target(t))return _h(src,t,a,atk);
  if(t.dummy&&src&&src.kind==='tower')return;              // towers and fountains never hit dummies
  if(busy.has(t))return _h(src,t,a,atk);                   // a hit inside a hit: the outer call counts it
  const b=t.dead?0:t.hp+Math.max(0,t.sh||0);busy.add(t);t._prReset=0;
  try{return _h(src,t,a,atk)}finally{busy.delete(t);
    const left=t._prReset?0:t.dead?0:t.hp+Math.max(0,t.sh||0);t._prReset=0;
    if(mine(src))record(t,Math.min(b,b-left))}}}
{const _d=die;die=function(t,src){
  if(t&&t.dummy&&!t.dead){t._prReset=1;t.hp=t.maxHp;t.sh=0;t.stunT=0;if(mine(src)&&PR.combo){PR.combo.kills++;PR.meterDirty=true}
    G.fx.push({k:'num',x:t.x,y:t.y-t.r-34,t:1,T:1,txt:'Reset',col:'#ffe08a'});return}
  if(t&&t===G.me&&isOn()&&PR.god&&!t.dead){t.hp=t.maxHp;return}
  return _d(t,src)}}
{const _c=calc;calc=function(h){_c(h);if(h&&h.dummy){h.st.sh=0;h.st.hp=h.dummyHp;h.st.reg=0;h.maxHp=h.dummyHp;h.hp=Math.min(h.hp,h.maxHp);h.sh=0}}}
{const _g=gainXp;gainXp=function(h,a){if(h&&h.dummy)return;return _g(h,a)}}
{const _a=aiUpdate;aiUpdate=function(h,dt){if(h&&h.dummy)return;return _a(h,dt)}}   // dummies never move, attack or cast
// Towers and lane minions look past dummies, so a dummy never draws fire or soaks a wave.
function hideDummies(f){return function(u,dt){if(!isOn())return f(u,dt);const D=G.units.filter(o=>o.dummy&&!o.dead);for(const d of D)d.dead=true;try{return f(u,dt)}finally{for(const d of D)d.dead=false}}}
towerUpdate=hideDummies(towerUpdate);minionUpdate=hideDummies(minionUpdate);
{const _end=UI.end;UI.end=function(win){if(!isOn())return _end(win);if(!G.running)return;G.running=false;PR.on=false;
  const $=id=>document.getElementById(id),me=G.me;
  try{$('ovT').textContent=win?'Core destroyed':'Your core fell';$('ovP').textContent='Practice over. '+me.H.name+' reached level '+me.lv+'. Nothing is added to your record in practice.';$('ovX').innerHTML='';if(window.uiShow)uiShow('over')}catch(e){}}}

HOOK.update.push(dt=>{if(!isOn())return;const me=G.me;
  if(!PR.waves&&G.waveT<1e8)G.waveT=1e9;
  if(me&&PR.noCd)resetCds(me);
  if(me&&PR.god&&!me.dead){me.hp=me.maxHp}
  let gone=false;
  for(const d of G.units){if(!d.dummy)continue;
    d.stunT=Math.min(d.stunT,3);if(G.T-d.hitT>RESET_AFTER&&d.hp<d.maxHp){d.hp=d.maxHp;d.slowT=0}
    // glide back home after a knockback or pull
    if(!(d.dashT>0)&&d.hx!=null){const dx=d.hx-d.x,dy=d.hy-d.y,m=Math.hypot(dx,dy);if(m>1){const s=Math.min(m,160*dt);d.x+=dx/m*s;d.y+=dy/m*s}}}
  for(const f of G.units)if(f.prFoe&&f.dead){gone=true;break}
  if(gone)G.units=G.units.filter(u=>!(u.prFoe&&u.dead));
  if(PR.combo&&G.T-PR.combo.end>COMBO_GAP&&!PR.combo.done){PR.combo.done=true;PR.meterDirty=true}});

// ---------- drawing: a straw target dummy in place of the borrowed hero ----------
{const _ds=drawHeroSprite;drawHeroSprite=function(g,h,T){if(!h||!h.dummy)return _ds(g,h,T);
  const x=h.x,y=h.y,r=h.r,hit=G.T-(h.hitT||-9)<.18,wob=hit?Math.sin(G.T*60)*2.5:0;g.save();
  g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(x,y+r*.8,r*1.2,r*.45,0,0,7);g.fill();
  g.strokeStyle='#5a4128';g.lineWidth=5;g.beginPath();g.moveTo(x,y+r*.8);g.lineTo(x+wob*.3,y-r*1.6);g.stroke();
  g.lineWidth=4;g.beginPath();g.moveTo(x-r*1.1+wob,y-r*.55);g.lineTo(x+r*1.1+wob,y-r*.55);g.stroke();
  g.fillStyle=hit?'#f2d9a0':'#d9b46a';g.strokeStyle='#7a5a2c';g.lineWidth=2;g.beginPath();g.ellipse(x+wob,y-r*.35,r*.78,r*1.05,0,0,7);g.fill();g.stroke();
  for(const[rr,c]of[[.62,'#c0392b'],[.42,'#f3ead8'],[.2,'#c0392b']]){g.fillStyle=c;g.beginPath();g.arc(x+wob,y-r*.35,r*rr,0,7);g.fill()}
  g.fillStyle='#e6c88a';g.strokeStyle='#7a5a2c';g.beginPath();g.arc(x+wob*1.2,y-r*1.75,r*.5,0,7);g.fill();g.stroke();
  g.strokeStyle='#5a4128';g.lineWidth=1.6;g.beginPath();g.moveTo(x+wob*1.2-4,y-r*1.82);g.lineTo(x+wob*1.2-1,y-r*1.7);g.moveTo(x+wob*1.2+4,y-r*1.82);g.lineTo(x+wob*1.2+1,y-r*1.7);g.stroke();
  g.restore()}}

// ---------- the in-match Practice panel ----------
const $=id=>document.getElementById(id);
let ui=null,open=false,mT=0;
function build(){if(ui)return ui;const hudEl=$('hud');if(!hudEl||!hudEl.appendChild||typeof document.createElement!=='function')return null;
  const b=document.createElement('button');b.id='prB';b.type='button';b.textContent='Practice';b.setAttribute('aria-expanded','false');
  const m=document.createElement('div');m.id='prMeter';m.setAttribute('aria-live','polite');
  const p=document.createElement('div');p.id='prPanel';p.hidden=true;p.setAttribute('role','dialog');p.setAttribute('aria-label','Practice tools');
  // the button and the meter sit in the gold row beside Shop and Chat; the panel opens below that row
  const sb=$('shopB'),row=sb&&sb.parentNode&&sb.parentNode.insertBefore?sb.parentNode:hudEl;
  if(row!==hudEl&&sb.nextSibling)row.insertBefore(b,sb.nextSibling);else row.appendChild(b);row.appendChild(m);hudEl.appendChild(p);
  b.addEventListener('click',()=>{open=!open;render()});
  p.addEventListener('click',onClick);
  ui={b,m,p};return ui}
const tog=(on,act,label)=>`<button data-pr="${act}" aria-pressed="${on}">${label}: ${on?'On':'Off'}</button>`;
function render(){const u=build();if(!u)return;const on=isOn()&&G.running;u.b.hidden=!on;u.m.hidden=!on;u.b.setAttribute('aria-expanded',String(open&&on));u.p.hidden=!(open&&on);
  if(!on||!open)return;u.p.innerHTML=panelHTML(G.me)}
function panelHTML(me){const nd=G.units.filter(x=>x.dummy).length,nf=G.units.filter(x=>x.prFoe&&!x.dead).length;
  return`<div class="prh"><b>Practice tools</b><button data-pr="close" aria-label="Close the practice tools">Close</button></div>
  <div class="prg"><span class="lab">Level ${me.lv}</span><button data-pr="lv-" ${me.lv<=1?'disabled':''} aria-label="Level down">−</button><button data-pr="lv+" ${me.lv>=MAXLV?'disabled':''} aria-label="Level up">+</button><button data-pr="lv10">10</button><button data-pr="lvmax">Max</button></div>
  <div class="prg"><span class="lab">Gold ${Math.floor(me.gold)}</span><button data-pr="g500">+500</button><button data-pr="g2000">+2,000</button><button data-pr="shop">Shop</button></div>
  <div class="prg"><span class="lab">Cooldowns</span><button data-pr="cd">Reset now</button>${tog(PR.noCd,'nocd','None')}</div>
  <div class="prg"><span class="lab">Health</span><button data-pr="heal">Full heal</button>${tog(PR.god,'god','Can’t die')}</div>
  <div class="prg"><span class="lab">Targets${nd||nf?` · ${nd} dummy${nd===1?'':'s'}, ${nf} enem${nf===1?'y':'ies'}`:''}</span><button data-pr="dummy">Add dummy</button><button data-pr="foe">Add enemy hero</button><button data-pr="clear" ${nd||nf?'':'disabled'}>Clear</button></div>
  <div class="prg"><span class="lab">Dummy health</span>${DUMMY_HP.map(v=>`<button data-pr="dhp" data-v="${v}" aria-pressed="${PR.dummyHp===v}">${v.toLocaleString('en-US')}</button>`).join('')}</div>
  <div class="prg"><span class="lab">Minions</span><button data-pr="wave">Send a wave</button>${tog(PR.waves,'waves','Waves')}</div>
  <div class="prg"><button data-pr="meter">Clear meter</button><button data-pr="hero">Change hero</button></div>
  <p class="prn">Skill points are spent for you when you change level. Training points stay yours to spend.</p>`}
function renderMeter(){const u=ui;if(!u||u.m.hidden)return;const m=meter();
  u.m.innerHTML=m.hits?`<b>${m.combo.toLocaleString('en-US')}</b> damage in ${m.secs.toFixed(1)}s · ${m.dps.toLocaleString('en-US')} per second${m.kills?` · ${m.kills} reset${m.kills>1?'s':''}`:''}<small>${m.live?'Combo running':'Last combo'} · ${m.hits} hit${m.hits===1?'':'s'} · total ${m.total.toLocaleString('en-US')}</small>`:'<small>Hit a dummy to start the damage meter</small>';
  u.m.classList.toggle('live',m.live)}
function onClick(e){const b=e.target.closest('[data-pr]');if(!b||!isOn())return;const me=G.me,a=b.dataset.pr;
  if(a==='close')open=false;
  else if(a==='lv-')setLevel(me,me.lv-1);else if(a==='lv+')setLevel(me,me.lv+1);else if(a==='lv10')setLevel(me,10);else if(a==='lvmax')setLevel(me,MAXLV);
  else if(a==='g500')addGold(me,500);else if(a==='g2000')addGold(me,2000);
  else if(a==='shop'){open=false;if(window.openShop)openShop()}
  else if(a==='cd'){resetCds(me);UI.flash('Cooldowns reset')}else if(a==='nocd'){PR.noCd=!PR.noCd;if(PR.noCd)resetCds(me)}
  else if(a==='heal')fullHeal(me);else if(a==='god'){PR.god=!PR.god;if(PR.god)fullHeal(me)}
  else if(a==='dummy'){if(addDummy())UI.flash('Target dummy placed in front of you')}
  else if(a==='foe'){const f=addFoe();if(f)UI.flash(f.H.name+' joins at level '+f.lv)}
  else if(a==='clear'){clearSpawns();UI.flash('Dummies and enemies cleared')}
  else if(a==='dhp')setDummyHp(+b.dataset.v);
  else if(a==='wave'){sendWave();UI.flash('Minion wave sent down every lane')}else if(a==='waves')setWaves(!PR.waves);
  else if(a==='meter')resetMeter();
  else if(a==='hero'){open=false;G.running=false;PR.on=false;if(window.openDraft)openDraft('practice')}
  if(window.uiHudNow)uiHudNow();render();renderMeter()}
HOOK.frame.push(dt=>{const on=isOn()&&G.running;if(!ui&&!on)return;const u=build();if(!u)return;
  if(u.b.hidden===on||(!on&&!u.p.hidden))render();if(!on)return;
  if((mT-=dt||0)>0&&!PR.meterDirty)return;mT=.25;PR.meterDirty=false;renderMeter();if(open)renderGold()});
function renderGold(){const p=ui&&ui.p;if(!p||p.hidden)return;const s=p.querySelector('.prg:nth-child(3) .lab');if(s&&s.textContent!=='Gold '+Math.floor(G.me.gold))s.textContent='Gold '+Math.floor(G.me.gold)}
addEventListener('keydown',e=>{if(!isOn()||!G.running)return;const k=e.key&&e.key.toLowerCase();if(k==='t'&&!e.repeat&&!(e.target&&/input|textarea/i.test(e.target.tagName||''))){open=!open;render()}});

// ---------- the Practice tool tile on the Mini games screen ----------
{const pb=$('ptB');if(pb&&pb.addEventListener)pb.addEventListener('click',()=>{open=false;if(window.openDraft)openDraft('practice')})}

Object.assign(PR,{panelHTML,begin:beginPractice,setLevel,addGold,resetCds,fullHeal,addDummy,addFoe,clearSpawns,setDummyHp,sendWave,setWaves,meter,resetMeter,isOn,DUMMY_HP});
Object.assign(window,{PR,beginPractice});
}
