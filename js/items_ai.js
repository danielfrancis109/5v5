// ===== Ascent Arena — items (recipes, actives, saved builds, smarter shop) and AI (difficulty, teamwork, dodging, pings) =====
// Loaded after map.js, before ui.js.

// ---------- recipes (#16): big items are built from cheaper parts ----------
const RECIPES={storm:['gloves','blade'],ember:['blade','gloves'],blood:['fang','blade'],exec:['blade','fang'],pierce:['blade','gloves'],crystal:['tome','belt'],hour:['tome','vest'],doom:['crystal','tome'],
  void:['tome','cloak'],thorn:['vest','belt'],frostp:['vest','belt'],titanh:['belt','vest'],aegis:['cloak','belt']};
for(const k in RECIPES)IT[k].parts=RECIPES[k];
const ownedParts=(h,it)=>{const used=new Set(),idx=[];for(const p of it.parts||[]){const i=h.items.findIndex((o,j)=>o.id===p&&!used.has(j));if(i>=0){used.add(i);idx.push(i)}}return idx};
const recipeCost=(h,it)=>it.cost-ownedParts(h,it).reduce((s,i)=>s+IT[h.items[i].id].cost,0);
canBuy=function(h,it){const parts=ownedParts(h,it);if(h.items.length-parts.length>=6)return'Slots full';if(h.items.some(i=>i.id===it.id))return'Owned';if(it.c==='Boots'&&h.items.some(i=>i.c==='Boots'))return'One boots only';const c=recipeCost(h,it);if(h.gold<c)return'Need '+Math.ceil(c-h.gold);return''};
buy=function(h,id){const it=IT[id];if(canBuy(h,it))return false;const parts=ownedParts(h,it).sort((a,b)=>b-a);h.gold-=recipeCost(h,it);let spent=0;for(const i of parts){spent+=h.items[i].spent;h.items.splice(i,1)}
  const o=Object.create(it);o.tier=1;o.spent=it.cost;h.items.push(o);calc(h);if(parts.length)UI.flashFor(h,'Built '+it.n+' from '+parts.length+' part'+(parts.length>1?'s':''));return true};
const partOfOwned=(h,id)=>h.items.some(o=>(IT[o.id].parts||[]).includes(id)||(IT[o.id].parts||[]).some(p=>(IT[p].parts||[]).includes(id)));
const finalsOf=b=>[...new Set(b.filter((id,i)=>!b.slice(i+1).some(r=>(IT[r].parts||[]).includes(id))))];
nextBuild=h=>{for(const id of finalsOf(h.build)){const it=IT[id];if(!it||h.items.some(i=>i.id===id)||partOfOwned(h,id))continue;if(it.c==='Boots'&&h.items.some(i=>i.c==='Boots'))continue;
  if(it.parts){const have=new Set(ownedParts(h,it).map(i=>h.items[i].id));for(const p of it.parts)if(!have.has(p)&&h.items.length<6)return IT[p]}return it}};
for(const r in BUILDS){const b=BUILDS[r],out=[];for(const id of b){for(const p of IT[id].parts||[])if(!out.includes(p)&&!b.includes(p)&&out.length<10)out.push(p);out.push(id)}BUILDS[r]=out}

// ---------- active items (#17) ----------
const ACT={hour:{n:'Stasis',cd:90,d:'Turn to gold for 2 seconds: no damage taken, but you can’t act.'},titanh:{n:'Rally',cd:75,d:'Shield yourself and nearby allies for 150.'},
  sboots:{n:'Dash',cd:40,d:'Dash 170 in the direction you face.'},blood:{n:'Bloodrush',cd:60,d:'+30% lifesteal for 4 seconds.'}};
for(const k in ACT)IT[k].act=ACT[k];
const activeOf=h=>h.items.find(o=>o.act);
function useActive(h){const o=activeOf(h);if(!o||h.dead)return false;h.actCd=h.actCd||{};if((h.actCd[o.id]||0)>G.T)return false;const k=o.id;
  if(k==='hour'){h.stasisT=2;h.stunT=2}else if(k==='titanh'){for(const a of allies(h,350))a.sh=Math.max(a.sh,0)+150;G.fx.push({k:'ring',x:h.x,y:h.y,r:350,t:.6,T:.6,col:'#9fd8ff'})}
  else if(k==='sboots'){dash(h,h.fx,h.fy,170)}else if(k==='blood'){h.bloodT=4}
  h.actCd[k]=G.T+ACT[k].cd;if(near(h.x,h.y))Snd.play('spell');return true}
{const _h=hurt;hurt=function(src,t,a,atk){if(t&&t.stasisT>0)return;if(src&&src.bloodT>0&&atk&&t&&t.kind!=='ward')healU(src,a*.3,true);return _h(src,t,a,atk)}}
HOOK.update.push(dt=>{for(const h of heroes()){if(h.stasisT>0)h.stasisT-=dt;if(h.bloodT>0)h.bloodT-=dt;
  if(h.ai&&!h.dead){const o=activeOf(h);if(o&&!((h.actCd||{})[o.id]>G.T)){const e=nearestEnemy(h,300,x=>x.kind==='hero');
    if(o.id==='hour'&&h.hp<h.maxHp*.22&&e)useActive(h);else if(o.id==='titanh'&&e&&allies(h,350).length>1)useActive(h);else if(o.id==='sboots'&&h.retreat&&e)useActive(h);else if(o.id==='blood'&&e&&dist(h,e)<h.st.rng+40)useActive(h)}}}});
HOOK.world.push(()=>{for(const h of heroes())if(h.stasisT>0&&!h.dead){cx.fillStyle='rgba(255,207,90,.55)';cx.strokeStyle='#ffcf5a';cx.lineWidth=3;cx.beginPath();cx.ellipse(h.x,h.y-10,h.r*1.3,h.r*1.8,0,0,7);cx.fill();cx.stroke()}});
tapHold(document.getElementById('actB'),e=>{if(G.running&&!G.paused&&!useActive(G.me))UI.flash(activeOf(G.me)?'Item on cooldown':'No active item: try Hourglass, Titan Heart, Swift Boots or Bloodthirst')},()=>{const o=activeOf(G.me);return o?`<b>${o.act.n}</b><small>Active item: ${uiEsc(o.n)} · ${o.act.cd}s cooldown</small><p>${uiEsc(o.act.d)}</p><small class="how">Tap to use. Keyboard: G.</small>`:'<b>No active item</b>'});
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='g'&&G.running&&!G.paused)useActive(G.me)});
HOOK.frame.push(()=>{if(!G.running||!G.me)return;const b=document.getElementById('actB'),o=activeOf(G.me);b.hidden=!o;if(!o)return;const left=((G.me.actCd||{})[o.id]||0)-G.T;
  b.querySelector('span').textContent=left>0?'':o.act.n;b.querySelector('em').textContent=left>0?Math.ceil(left):'';b.style.setProperty('--p',Math.max(0,left/o.act.cd))});

// ---------- saved builds (#18) ----------
const buildKey=k=>'aa_build_'+k;
const savedBuild=k=>{try{const b=JSON.parse(localStorage.getItem(buildKey(k)));return Array.isArray(b)&&b.length?b:null}catch(e){return null}};
const defaultBuild=k=>BUILDS[HEROES[k].role].filter(id=>!Object.values(RECIPES).flat().includes(id)||!BUILDS[HEROES[k].role].some(b=>(RECIPES[b]||[]).includes(id))).slice(0,6);
{const _mk=mkHero;mkHero=function(key,team,ai,lane){const h=_mk(key,team,ai,lane);if(!ai){const sb=savedBuild(key);if(sb){const out=[];for(const id of sb){for(const p of IT[id].parts||[])out.push(p);out.push(id)}h.build=out}}return h}}
let editBuild=null;
function buildHTML(h){const b=editBuild&&editBuild.k===h.key?editBuild.list:(savedBuild(h.key)||defaultBuild(h.key));
  return`<h3>Your build${savedBuild(h.key)?'':' (suggested)'}</h3><div class="bslots">${Array.from({length:6},(_,i)=>{const it=IT[b[i]];return it?`<button class="bsl" data-brm="${i}" ${editBuild?'':'disabled'} style="border-color:${CATC[it.c]}">${uiEsc(it.n)}${editBuild?' <small>remove</small>':''}</button>`:`<span class="bsl e">${editBuild?'Pick below':'Empty'}</span>`}).join('')}</div>
    ${editBuild&&editBuild.k===h.key?`<div class="bpick">${ITEMS.filter(it=>!b.includes(it.id)).map(it=>`<button data-badd="${it.id}" style="border-color:${CATC[it.c]}">${uiEsc(it.n)}</button>`).join('')}</div><div class="brow"><button class="cta" data-bsave="${h.key}">Save build</button><button class="back" data-bcancel>Cancel</button></div>`
    :`<div class="brow"><button class="back" data-bedit="${h.key}">Edit build</button>${savedBuild(h.key)?`<button class="back" data-breset="${h.key}">Reset to suggested</button>`:''}</div>`}<p class="nx">Quick-buy in battle follows this build, buying parts first.</p>`}
function rerenderBuild(k){const el=document.querySelector('#detail .bwrapx');if(el)el.innerHTML=buildHTML(HEROES[k])}
document.addEventListener('click',e=>{const t=e.target.closest('[data-bedit],[data-badd],[data-brm],[data-bsave],[data-bcancel],[data-breset]');if(!t)return;const k=(document.querySelector('#detail .bwrapx')||{}).dataset?.k;if(!k)return;
  if(t.dataset.bedit){editBuild={k,list:[...(savedBuild(k)||defaultBuild(k))]}}
  else if(t.dataset.badd){const it=IT[t.dataset.badd];if(editBuild.list.length>=6)UI.flash('A build has 6 items: remove one first');else if(it.c==='Boots'&&editBuild.list.some(id=>IT[id].c==='Boots'))UI.flash('Only one pair of boots');else editBuild.list.push(it.id)}
  else if(t.dataset.brm!=null&&editBuild){editBuild.list.splice(+t.dataset.brm,1)}
  else if(t.dataset.bsave){try{localStorage.setItem(buildKey(k),JSON.stringify(editBuild.list))}catch(x){}editBuild=null}
  else if(t.dataset.bcancel!=null){editBuild=null}else if(t.dataset.breset){try{localStorage.removeItem(buildKey(k))}catch(x){}}
  rerenderBuild(k)});

// ---------- smarter shop (#21) ----------
function forYou(h){const s=new Set();for(const id of h.build){s.add(id);for(const p of IT[id].parts||[])s.add(p)}return s}
function shopCost(h,it){const c=recipeCost(h,it);return c<it.cost?`${c}<small class="was">${it.cost}</small>`:it.cost}
function partsHTML(h,it){if(!it.parts)return'';const own=new Set(ownedParts(h,it).map(i=>h.items[i].id));return`<p class="pt">Built from ${it.parts.map(p=>`<span class="${own.has(p)?'have':''}">${uiEsc(IT[p].n)}</span>`).join(' + ')}</p>`}
function activeHTML(it){return it.act?`<p class="ac">Active · ${it.act.n}: ${uiEsc(it.act.d)}</p>`:''}
const DK=[['dmg','Power',0],['as','Atk/s',2],['spd','Move',0],['sh','Shield',0],['hp','Health',0],['arm','Armor',0],['mr','Magic res',0],['cdr','Cooldowns',2]];
function deltaHTML(h,it,ownedIdx){const items=h.items,hp=h.hp,sh=h.sh,mh=h.maxHp,before={...h.st};
  if(ownedIdx>=0){const o=items[ownedIdx];if(o.tier>=o.t)return'';o.tier++;calc(h);var after={...h.st};o.tier--}
  else{const parts=ownedParts(h,it);h.items=items.filter((_,i)=>!parts.includes(i)).concat([Object.assign(Object.create(it),{tier:1,spent:0})]);calc(h);var after={...h.st};h.items=items}
  calc(h);h.hp=hp;h.sh=sh;h.maxHp=mh;
  const ch=DK.filter(([k])=>Math.abs((after[k]||0)-(before[k]||0))>.004).map(([k,l,d])=>{const f=v=>k==='cdr'?Math.round(v*100)+'%':(+v).toFixed(d);const up=(after[k]||0)>(before[k]||0);return`<span class="${up?'up':'dn'}">${l} ${f(before[k]||0)} → ${f(after[k]||0)}</span>`});
  return ch.length?`<p class="dl">${ch.join(' ')}</p>`:''}

// ---------- AI difficulty (#22) ----------
const DIFF={easy:{dmg:.8,gold:.8,cast:.35,dodge:0,retreat:.45},normal:{dmg:1,gold:1,cast:1,dodge:.35,retreat:.3},hard:{dmg:1.12,gold:1.2,cast:1,dodge:.8,retreat:.25}};
const diff=()=>DIFF[SET.diff]||DIFF.normal;
const enemyAI=h=>h&&h.ai&&G.me&&h.team!==G.me.team;
{const _h=hurt;hurt=function(src,t,a,atk){if(enemyAI(src))a*=diff().dmg;return _h(src,t,a,atk)}}
{const _g=gainGold;gainGold=function(h,g){_g(h,enemyAI(h)?g*diff().gold:g)}}
{const _ac=aiCast;aiCast=function(h,t){if(enemyAI(h)&&Math.random()>diff().cast*.25+(diff().cast>=1?.75:0))return;
  if(t&&t.kind==='hero'){for(let i=0;i<3;i++){const s=h.H.sk[i];if(!skReady(h,i)||h.cds[i]>0)continue;const cc=s.p.stun||s.t==='pull';if(cc&&dist(h,t)<(s.r||200)+t.r){if(cast(h,i))return}}}return _ac(h,t)}}   // #24 combos: open with crowd control

// ---------- AI teamwork: objectives, defending, ganks (#23, #26) and dodging (#24) ----------
let goalT=0;
HOOK.update.push(dt=>{if(G.mode!=='classic')return;goalT-=dt;if(goalT>0)return;goalT=2;const T=G.T;
  for(let tm=0;tm<2;tm++){const team=heroes().filter(h=>h.team===tm),ai=team.filter(h=>h.ai&&!h.dead);for(const h of ai)if(h.goal&&h.goal.until<T)h.goal=null;
    // defend a tower under attack
    for(const tw of G.units.filter(u=>u.kind==='tower'&&!u.dead&&u.team===tm)){const foes=heroes().filter(e=>!e.dead&&e.team!==tm&&dist(e,tw)<380);if(!foes.length)continue;
      ai.filter(h=>!h.goal&&dist(h,tw)<1500).sort((a,b)=>dist(a,tw)-dist(b,tw)).slice(0,2).forEach(h=>h.goal={x:tw.x,y:tw.y,until:T+10,why:'defend'})}
    // gank: help an ally fighting an enemy hero nearby
    for(const a of team){if(a.dead)continue;const e=nearestEnemy(a,280,o=>o.kind==='hero');if(!e)continue;for(const h of ai)if(h!==a&&!h.goal&&dist(h,a)<900&&dist(h,a)>350&&h.hp>h.maxHp*.6&&!nearestEnemy(h,340,o=>o.kind==='hero'))h.goal={x:a.x,y:a.y,until:T+8,why:'gank'}}
    // objectives: group for Drake or Titan
    const avg=team.reduce((s,h)=>s+h.lv,0)/Math.max(1,team.length),alive=ai.length+team.filter(h=>!h.ai&&!h.dead).length;
    if(T>360&&avg>=7&&alive>=3)for(const c of G.camps){if(!MON[c.k].boss||!c.alive)continue;if((G.objT||[])[tm]>T)continue;(G.objT=G.objT||[])[tm]=T+40;
      for(const h of ai)h.goal={x:c.x,y:c.y,until:T+30,why:'obj',camp:c};const human=team.find(h=>!h.ai);if(human){chat(ai[0]||human,'Gather at '+MON[c.k].n+'!');pingAt(c.x,c.y,tm)}break}}});
{const _au=aiUpdate;aiUpdate=function(h,dt){
  if(enemyAI(h)||diff().dodge>0){const thr=dodgeThreat(h);if(thr&&Math.random()<(enemyAI(h)?diff().dodge:.5)){moveU(h,thr[0],thr[1],dt);return}}
  if(enemyAI(h)&&h.hp<h.maxHp*diff().retreat)h.retreat=true;
  const g=h.goal;if(g&&!h.retreat&&!h.recallT){const foe=nearestEnemy(h,320,o=>o.kind==='hero');
    if(!foe){if(g.camp){const m=g.camp.mons.find(o=>!o.dead);if(!m){h.goal=null}else if(dist(h,m)<320){aiCast(h,m);if(!tryAttack(h,m))goTo(h,m.x,m.y,dt);return}}
      if(Math.hypot(g.x-h.x,g.y-h.y)>140){goTo(h,g.x,g.y,dt);return}if(!g.camp)h.goal=null}}
  return _au(h,dt)}}
function dodgeThreat(h){for(const p of G.projs){if(p.home||p.team===h.team||p.src.kind!=='hero')continue;const rx=h.x-p.x,ry=h.y-p.y,v=Math.hypot(p.vx,p.vy)||1,ux=p.vx/v,uy=p.vy/v,al=rx*ux+ry*uy;if(al<0||al>260)continue;
  const pp=rx*uy-ry*ux;if(Math.abs(pp)<h.r+p.r+12){const s=pp>=0?1:-1;return[uy*s,-ux*s]}}return null}

// ---------- pings, quick chat (#25) and tappable minimap (#32) ----------
function pingAt(x,y,team){G.pings.push({x,y,T:G.T,team});G.fx.push({k:'ring',x,y,r:60,t:1.2,T:1.2,col:'#ffcf5a'});Snd.play('ping',.3)}
function chat(h,msg){const el=document.createElement('div');el.className='cm';el.innerHTML=`<b style="color:${h.team===G.me.team?'#8fc1ff':'#ff9aa4'}">${uiEsc(h.H.name)}:</b> ${uiEsc(msg)}`;const box=document.getElementById('chat');box.append(el);
  setTimeout(()=>el.classList.add('out'),5500);setTimeout(()=>el.remove(),6000);while(box.children.length>4)box.firstChild.remove()}
const QUICK=[['Attack!','attack'],['Retreat!','retreat'],['Gather at Drake','drake'],['Gather at Titan','titan'],['Help me!','help'],['On my way','omw']];
function quick(k,me){me=me||G.me;const ai=heroes().filter(h=>h.ai&&!h.dead&&h.team===me.team),T=G.T;const msg=QUICK.find(q=>q[1]===k)[0];chat(me,msg);
  if(k==='drake'||k==='titan'){const c=G.camps.find(c=>c.k===k);pingAt(c.x,c.y,me.team);for(const h of ai)h.goal={x:c.x,y:c.y,until:T+30,why:'obj',camp:c.alive?c:null};if(ai[0])setTimeout(()=>chat(ai[0],'On my way'),700)}
  else if(k==='help'){pingAt(me.x,me.y,me.team);ai.sort((a,b)=>dist(a,me)-dist(b,me)).slice(0,2).forEach(h=>h.goal={x:me.x,y:me.y,until:T+15,why:'help'});if(ai[0])setTimeout(()=>chat(ai[0],'Coming!'),600)}
  else if(k==='retreat'){for(const h of ai)if(dist(h,me)<900){h.retreat=true;h.goal=null}}
  else if(k==='attack'){const t=me.lock&&!me.lock.dead?me.lock:nearestEnemy(me,600,o=>o.kind==='hero')||nearestEnemy(me,600);if(t){pingAt(t.x,t.y,me.team);for(const h of ai)if(dist(h,me)<1000)h.goal={x:t.x,y:t.y,until:T+8,why:'attack'}}}
  else pingAt(me.x,me.y,me.team);if(me===G.me)document.getElementById('qwheel').hidden=true}
document.getElementById('pingB').addEventListener('click',()=>{const w=document.getElementById('qwheel');w.hidden=!w.hidden;if(!w.hidden)w.innerHTML=QUICK.map(([t,k])=>`<button data-q="${k}">${t}</button>`).join('')});
document.getElementById('qwheel').addEventListener('click',e=>{const b=e.target.closest('[data-q]');if(b)quick(b.dataset.q)});
// AI says something when it retreats or sets off for an objective
{let lastLow=0;HOOK.update.push(()=>{if(G.mode!=='classic'||G.T-lastLow<12)return;const hs=heroes().filter(x=>!x.ai&&!x.dead),h=heroes().find(x=>x.ai&&!x.dead&&x.retreat&&x.hp<x.maxHp*.3&&hs.some(p=>p.team===x.team&&dist(x,p)<1400));if(h){lastLow=G.T;chat(h,'Low health, retreating')}})}
// minimap: tap to look, hold to ping
let mmHold=null;
const mmRect=()=>{const vw=innerWidth,ms=Math.min(150,vw*.2);return{x:vw-ms-10,y:62,s:ms}};
cv.addEventListener('pointerdown',e=>{if(!G.running)return;const r=mmRect();if(e.clientX<r.x||e.clientX>r.x+r.s||e.clientY<r.y||e.clientY>r.y+r.s)return;e.stopImmediatePropagation();
  const wx=(e.clientX-r.x)/r.s*W,wy=(e.clientY-r.y)/r.s*H;G.look={x:wx,y:wy};mmHold={t:setTimeout(()=>{pingAt(wx,wy,G.me.team);chat(G.me,'Look here!');mmHold=null},450)};cv.setPointerCapture(e.pointerId)},{capture:true});
cv.addEventListener('pointermove',e=>{if(!G.look)return;const r=mmRect();G.look={x:Math.max(0,Math.min(1,(e.clientX-r.x)/r.s))*W,y:Math.max(0,Math.min(1,(e.clientY-r.y)/r.s))*H}});
const mmEnd=()=>{if(mmHold){clearTimeout(mmHold.t);mmHold=null}G.look=null};cv.addEventListener('pointerup',mmEnd);cv.addEventListener('pointercancel',mmEnd);

// difficulty picker in the draft screen
{const _rm=renderModes;renderModes=function(rush){_rm(rush);const cu=document.getElementById('custom');if(rush||!cu)return;
  cu.insertAdjacentHTML('beforeend',`<div class="chips"><span class="lab">AI difficulty</span>${['easy','normal','hard'].map(d=>`<button aria-pressed="${SET.diff===d}" data-diff="${d}">${d[0].toUpperCase()+d.slice(1)}</button>`).join('')}</div>`)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-diff]');if(b){SET.diff=b.dataset.diff;saveSet();renderModes(false)}});
