// ===== Ascent Arena — menus, HUD, shop, mini games =====
{
const $=id=>document.getElementById(id);
const keys=Object.keys(HEROES),RL=Object.keys(ROLE);
const fmtS=s=>Object.entries(s).map(([k,v])=>{const[l,p]=SL[k];return`+${p?Math.round(v*1000)/10:v}${p} ${l}`}).join(' · ');
const abbr=n=>n.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('aa_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('aa_'+k,JSON.stringify(v))}catch(e){}}};
const SCREENS=['lobby','heroes','draft','mini','over','shop'];
function show(id){const how=$('howto');if(how)how.hidden=true;for(const s of SCREENS)$(s).hidden=s!==id;$('hud').hidden=id!==null&&id!=='shop';if(id==='lobby')window.renderLobby()}
const clock=t=>(t/60|0)+':'+String(t%60|0).padStart(2,'0');

// ---------- lobby ----------
// Painted citadel, crest and mode art live in the markup (assets/ui). The procedural
// SVG only fills in if that image is missing, so a stub page and older markup still render.
{const bg=$('bgArt');if(bg&&bg.querySelector&&!bg.querySelector('img'))bg.innerHTML=lobbyArt()}
let feat=store.get('fav','warden');
function renderLobby(){const h=HEROES[feat],rc=ROLE[h.role].c;$('lobby').style.setProperty('--rc',rc);$('featArt').innerHTML=portrait(h,'big');
  $('featInfo').innerHTML=`<span class="rolechip" style="--rc:${rc}">${h.role}</span><h2>${esc(h.name)}</h2><p>${esc(h.lore)}</p>`;
  $('pLevel').textContent=store.get('games',0);$('pWins').textContent=store.get('wins',0)}
$('featPrev').onclick=()=>{feat=keys[(keys.indexOf(feat)+keys.length-1)%keys.length];renderLobby()};
$('featNext').onclick=()=>{feat=keys[(keys.indexOf(feat)+1)%keys.length];renderLobby()};
let featTimer=setInterval(()=>{if(!$('lobby').hidden){feat=keys[(keys.indexOf(feat)+1)%keys.length];renderLobby()}},7000);
for(const b of document.querySelectorAll('[data-go]'))b.addEventListener('click',()=>{const g=b.dataset.go;if(g==='classic'||g==='rush'||g==='egghunt'||g==='raid'||g==='practice')openDraft(g);else{show(g);if(g==='heroes')renderGallery();if(g==='mini')renderMini()}});
{const howB=$('howB'),how=$('howto'),howX=$('howClose');
  if(howB&&how)howB.addEventListener('click',()=>{how.hidden=false});
  if(howX&&how)howX.addEventListener('click',()=>{how.hidden=true});
  if(how)how.addEventListener('click',e=>{if(e.target===how)how.hidden=true})}

// ---------- hero gallery ----------
let gRole='All';
const ROLE_TAG={Tank:['Durable frontline','shield'],Fighter:['Brawl and sustain','sword'],Assassin:['Mobility / burst','dagger'],Mage:['Burst / control','flame'],Marksman:['Ranged damage','bow'],Support:['Heal and save','plus']};
function roleGlyph(kind){const p={shield:'<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',sword:'<path d="M14.5 4.5 20 10l-8 8-2-2L5 21l-2-2 5-5-2-2z"/>',dagger:'<path d="M14 4l6 6-6 1-5 5-2-2 5-5zM5 19l4-4"/>',flame:'<path d="M12 3s5 4.5 5 9a5 5 0 0 1-10 0c0-1.5.8-3 1.6-4.2.2 1.8 1.5 2.6 2.2 2.2C10 7 12 3 12 3z"/>',bow:'<path d="M6 18c5-1.5 7-5 7-12M6 18c5 1.6 9 1.6 13 0M13 6v12"/>',plus:'<path d="M12 5v14M5 12h14"/>'};
  return `<svg class="hc-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${p[kind]||p.shield}</svg>`}
function heroCardInner(h){const tag=ROLE_TAG[h.role]||ROLE_TAG.Fighter;
  return `<span class="hc-top"><span class="hn">${esc(h.name)}</span><span class="hr">${h.role}</span></span>${portrait(h)}${window.heroBadge?heroBadge(h):''}<span class="hc-foot">${roleGlyph(tag[1])}<span><b>${h.role}</b><small>${tag[0]}</small></span></span>`}
function heroCard(h,sel,free){return`<button class="hc${sel?' sel':''}${!free&&window.isUnlocked&&!isUnlocked(h.key)?' locked':''}" data-h="${h.key}" style="--rc:${ROLE[h.role].c}">${heroCardInner(h)}</button>`}
function roleTabs(cur,attr){return['All',...RL].map(r=>`<button aria-pressed="${r===cur}" data-${attr}="${r}">${r}</button>`).join('')}
function renderGallery(){$('gTabs').innerHTML=roleTabs(gRole,'gr');$('gGrid').innerHTML=keys.map(k=>HEROES[k]).filter(h=>gRole==='All'||h.role===gRole).map(h=>heroCard(h)).join('')}
$('gTabs').onclick=e=>{const b=e.target.closest('[data-gr]');if(b){gRole=b.dataset.gr;renderGallery()}};
$('gGrid').onclick=e=>{const b=e.target.closest('[data-h]');if(b)window.openDetail(b.dataset.h)};
function statBars(h){const R=ROLE[h.role],mx={};for(const k of['spd','as','dmg','sh','hp'])mx[k]=Math.max(...RL.map(r=>ROLE[r].g[k]));
  return`<div class="gr">${[['Speed','spd'],['Atk spd','as'],['Power','dmg'],['Shield','sh'],['Health','hp']].map(([l,s])=>`<span>${l}</span><div><i style="width:${R.g[s]/mx[s]*100}%"></i></div>`).join('')}</div>`}
function growthTable(h){const a=heroStats(h,1),m=heroStats(h,8),b=heroStats(h,15),f=(k,v)=>k==='as'?v.toFixed(2):Math.round(v);
  return`<table class="gt"><tr><th></th><th>Lv 1</th><th>Lv 8</th><th>Lv 15</th></tr>${[['Move','spd'],['Atk/s','as'],['Power','dmg'],['Shield','sh'],['Health','hp']].map(([l,k])=>`<tr><td>${l}</td><td>${f(k,a[k])}</td><td>${f(k,m[k])}</td><td>${f(k,b[k])}</td></tr>`).join('')}</table>`}
function detailHTML(h){return`<div class="dArt">${portrait(h,'big')}${window.previewHTML?previewHTML(h):''}</div><div class="dBody"><span class="rolechip" style="--rc:${ROLE[h.role].c}">${h.role}</span><h2>${esc(h.name)}</h2><p class="lore">${esc(h.lore)}</p>
  <h3>Basic attack</h3><p>${ATKD[h.atk]} Range ${h.rng||ROLE[h.role].rng}.${(h.rng||ROLE[h.role].rng)<MELEE_LINE?' Short range: attacks faster and hits harder.':''}</p><h3>Finisher: ${esc(h.fin.n)}</h3><p>Every ${h.fin.every}${['','st','nd','rd','th','th'][h.fin.every]} attack becomes a ${esc(h.fin.d)}.</p>${passiveHTML(h)}<div class="bwrapx" data-k="${h.key}">${buildHTML(h)}</div><h3>Growth from level 1 to 15</h3><p class="lore">Every hero starts at move 20 and gains speed each level, up to 48. The first moments out of base still add the usual speed burst. A strike range under 140 raises attack speed and power.</p>${growthTable(h)}${statBars(h)}
  <h3>Skills</h3><ul class="skl">${h.sk.map(s=>`<li><b>${esc(s.n)}</b><small>Lv ${s.lv} · ${s.cd}s</small><span>${esc(s.d)}</span></li>`).join('')}</ul>${h.ult?`<h3>Ultimate · unlocks at level 10</h3><div class="ultd" style="--uc:${h.ult.col}"><b>${esc(h.ult.n)}</b><small>${h.ult.cd}s cooldown · R or the gold button</small><span>${esc(h.ult.d)}</span></div>`:''}</div>`}
function openDetail(k){feat=k;store.set('fav',k);$('detail').innerHTML=detailHTML(HEROES[k])+`<button class="x" id="dClose">Close</button>`;$('detail').hidden=false;$('dClose').onclick=()=>$('detail').hidden=true}

// ---------- draft ----------
let dMode='classic',dHero=feat,dLane='upm',dRole='All';
function openDraft(m){dMode=m;dHero=feat;show('draft');renderDraft()}
const SOLO_T={practice:['Practice tool','Pick any hero to try out'],rush:['Jungle Rush','Pick a hero and clear every camp'],egghunt:['Egg Hunt 4v4','Pick a hero. Three AI allies join you'],raid:['Guardian Raid','Pick a hero']};
// Brawl gives everyone a random hero, so its setup has no hero grid
const draftRandom=()=>!SOLO_T[dMode]&&typeof matchOpts==='object'&&matchOpts.mode==='brawl';
function renderDraft(){const solo=!!SOLO_T[dMode],free=dMode==='practice',rnd=draftRandom(),mo=typeof matchOpts==='object'?matchOpts:{mode:'classic'};
  const t=SOLO_T[dMode]||['Classic 5v5','Pick your hero and position'];$('dTitle').textContent=t[0];if($('dSub'))$('dSub').textContent=t[1];
  // bans are for Classic and large custom games (meta.js)
  {const bn=$('dBan');if(bn)bn.hidden=solo||mo.mode==='duel'||mo.mode==='brawl'||(mo.mode==='custom'&&mo.size<3)}
  $('lanes').hidden=solo;if(!solo){const LA=window.lanesAllowed?lanesAllowed():[...LANE_KEYS,'jungle'];if(!LA.includes(dLane))dLane=LA[0];
    $('lanes').innerHTML=FLD.sel('Position','data-lsel',LA.map(l=>[l,LANE_N[l]]),dLane)}
  $('dTabs').hidden=$('dGrid').hidden=rnd;
  if(!rnd){$('dTabs').innerHTML=roleTabs(dRole,'dr');$('dGrid').innerHTML=keys.map(k=>HEROES[k]).filter(h=>dRole==='All'||h.role===dRole).map(h=>heroCard(h,h.key===dHero,free)).join('')}
  if(window.renderSpells)renderSpells();if(window.renderModes)renderModes(solo);$('dGo').textContent=free?'Start':'Lock in';const h=HEROES[dHero];
  $('dPick').innerHTML=rnd?`<div class="dpA dpQ" aria-hidden="true">?</div><div><b>Random hero</b><small>Picked for you when the match starts</small></div>`
    :`<div class="dpA">${portrait(h)}</div><div><b>${esc(h.name)}</b><small>${h.role} · Finisher every ${h.fin.every} hits: ${esc(h.fin.n)}</small></div>`}
$('draft').addEventListener('change',e=>{const s=e.target&&e.target.closest&&e.target.closest('[data-lsel]');if(s)dLane=s.value});
$('draft').addEventListener('click',e=>{const r=e.target.closest('[data-dr]'),h=e.target.closest('[data-h]');
  if(r)dRole=r.dataset.dr;if(h){if(dMode==='practice'||!window.isUnlocked||isUnlocked(h.dataset.h))dHero=h.dataset.h;else toast('Locked: unlock '+HEROES[h.dataset.h].name+' on the Heroes screen, or turn on Free play in Settings')}if(r||h)renderDraft()});
// from the draft the match opens on the loading screen (prematch.js)
$('dGo').onclick=()=>startGame(dMode,dHero,dMode==='rush'?'jungle':dLane,true);


// ---------- game start / end ----------
// viaDraft: show the loading screen first (prematch.js). Other callers, such as the tutorial, start at once.
function startGame(mode,hero,lane,viaDraft){store.set('fav',hero);
  if(mode==='practice')beginPractice(hero);
  else if(mode==='egghunt'||mode==='raid')beginFeatMini(mode,hero);
  else if(mode==='rush'){G.lanesOn=null;G.fog=false;G.nightOn=false;G.speedMul=1;G.matchMode='rush';setupWorld(mode,hero,lane)}
  else{setupMatch(Object.assign({},matchOpts,{hero,lane}));lane=G.me.lane}
  if(window.bindSpells){const p=window.dSpells||[window.dSpell||'flicker','heal'];bindSpells(G.me,p[0],p[1])}else G.me.spell=window.dSpell||'flicker';
  for(let i=0;i<3;i++){const s=G.me.H.sk[i];$('b'+i).querySelector('span').textContent=s.n}
  const go=()=>{G.running=true;G.shown=true;hudT=0;selSlot=-1;
    show(null);UI.hudPts();UI.banner(mode==='rush'?'Clear every jungle camp as fast as you can':mode==='egghunt'?'Round 1 of 3. Bring all four shards to your altar with your team.':mode==='raid'?'Five guardians, then walk the Colossus to their core.':mode==='practice'?'Practice: tap Practice beside Shop (or press T) for levels, gold and dummies.':'Take '+LANE_N[lane].toLowerCase()+'. Buy your first item.')};
  if(viaDraft&&mode!=='practice'&&window.PM&&PM.offline)PM.offline(go,mode);else go()}
UI.end=win=>{if(!G.running)return;G.running=false;const me=G.me;store.set('games',store.get('games',0)+1);if(win)store.set('wins',store.get('wins',0)+1);
  $('ovT').textContent=win?'Victory':'Defeat';$('ovP').textContent=`${me.H.name} reached level ${me.lv} with ${me.items.length} item${me.items.length===1?'':'s'}. Hero kills ${G.kills[me.team]} to ${G.kills[1-me.team]} in ${clock(G.T)}.`;show('over')};
UI.rushDone=()=>{if(!G.running)return;G.running=false;const best=store.get('rush',0),t=G.T;if(!best||t<best)store.set('rush',t);
  $('ovT').textContent='Jungle cleared';$('ovP').textContent=`${G.me.H.name} cleared all 12 camps in ${clock(t)}. Best: ${clock(Math.min(t,best||t))}.`;show('over')};
$('again').onclick=()=>show('lobby');$('quit').onclick=()=>{G.running=false;show('lobby')};

// ---------- HUD ----------
const ST=[['spd','Speed',TP.spd],['as','Atk spd',TP.as],['dmg','Power',TP.dmg],['sh','Shield',TP.sh]];
let hudT=0,msgT=0;
UI.flash=t=>{$('msg').textContent=t;msgT=1.4};UI.banner=t=>{$('msg').textContent=t;msgT=2.8};
let ptsOpen=false;
UI.hudPts=()=>{const p=$('pts'),me=G.me;p.hidden=!me.pts;if(!me.pts){p.innerHTML='';ptsOpen=false;return}
  p.innerHTML=`<button class="tp" data-tog="1">Train ×${me.pts} ${ptsOpen?'‹':'›'}</button>`+(ptsOpen?ST.map(([k,l,v])=>`<button data-k="${k}" ${me.tp[k]>=5?'disabled':''}>${l} +${v} <small>${me.tp[k]}/5</small></button>`).join(''):'')};
$('pts').addEventListener('click',e=>{const b=e.target.closest('button'),me=G.me;if(!b)return;if(b.dataset.tog){ptsOpen=!ptsOpen;UI.hudPts();return}if(!me.pts)return;train(me,b.dataset.k);hudT=0;UI.hudPts()});
function hud(dt){const me=G.me;if(msgT>0){msgT-=dt;if(msgT<=0)$('msg').textContent=''}
  if(me.dead)$('msg').textContent='Respawning in '+Math.ceil(me.respawn);else if(msgT<=0)$('msg').textContent='';
  if((hudT-=dt)>0)return;hudT=.15;const s=me.st;$('lvN').textContent=me.lv;$('xpB').style.width=(me.lv>=MAXLV?100:me.xp/need(me.lv)*100)+'%';
  $('stats').innerHTML=[['Move',(s.spd*(1+(me.fhT>0?.6:0)+(me.spdT>0?me.spdV:0))).toFixed(0)],['Atk/s',(s.as*(1+(me.rageT>0?me.rageV:0))).toFixed(2)],['Power',s.dmg.toFixed(0)],['Shield',`${Math.round(me.sh)}/${s.sh.toFixed(0)}`],['CD',Math.round(cdr(me)*100)+'%']].map(([a,b])=>`<div><small>${a}</small><b>${b}</b></div>`).join('');
  $('k1').textContent=G.kills[me.team];$('k2').textContent=G.kills[1-me.team];$('clock').textContent=clock(G.T);
  $('gold').textContent=Math.floor(me.gold);const nx=nextBuild(me),q=$('quick');
  const ui=nx?-1:bestUp(me);if(nx){q.hidden=false;q.disabled=!!canBuy(me,nx);q.innerHTML=`${esc(nx.n)}<small>Buy · ${nx.cost}</small>`}else if(ui>=0){const o=me.items[ui];q.hidden=false;q.disabled=!!canUp(me,ui);q.innerHTML=`${esc(o.n)} ${ROMAN[o.tier+1]}<small>Upgrade · ${upCost(o,o.tier)}</small>`}else q.hidden=true;
  $('inv').innerHTML=Array.from({length:6},(_,i)=>{const it=me.items[i];return it?`<i style="background:${CATC[it.c]}">${abbr(it.n)}<sup>${it.tier}</sup></i>`:'<i></i>'}).join('');
  const bf=[[me.redT,'Red','#ff9a7a'],[me.blueT,'Blue','#8fd0ff'],[G.drakeT[me.team],'Drake','#ffcf5a'],[G.titanT[me.team],'Titan','#d8d2b8'],[me.furyT,'Fury','#ff7a5c'],[me.spdT,'Swift','#7fe0ff'],[me.fhT,'Haste','#7fe0ff'],[me.barrierT,'Barrier','#9fd8ff'],[me.igniteT,'Ignite','#ff7a3a'],[me.exhaustT,'Exhaust','#c9a2ff'],[me.healCutT,'Wounded','#ff9a7a']];
  $('buffs').innerHTML=bf.filter(b=>b[0]>0).map(([t,n,c])=>`<span style="color:${c}">${n} ${Math.ceil(t)}s</span>`).join('');
  {const F=me.H.fin,c=me.hits%F.every,a=$('atk');a.classList.toggle('ready',c===F.every-1);$('combo').innerHTML=Array.from({length:F.every},(_,i)=>`<i class="${i<c||c===F.every-1&&i===F.every-1?'on':''}"></i>`).join('');$('finN').textContent=c===F.every-1?F.n:'Attack'}
  for(let i=0;i<3;i++){const sk=me.H.sk[i],b=$('b'+i),lock=!skReady(me,i);b.classList.toggle('lock',lock);b.style.setProperty('--p',lock?0:me.cds[i]/(sk.cd*(1-cdr(me))));
    b.querySelector('em').textContent=lock?'':me.cds[i]>0?Math.ceil(me.cds[i]):'';b.querySelector('span').textContent=lock?sk.n+(canLearn(me,i)?'':' · Lv '+learnLv(i,1)):me.cds[i]>0?'':sk.n;skBadge(b,me,i)}}

// ---------- shop ----------
let tab='For you',selSlot=-1;const TABS=['For you','All','Boots','Attack','Magic','Defense','Jungle'];let shopQ='';
const pips=o=>`<span class="pips">${Array.from({length:o.t},(_,k)=>`<i class="${k<o.tier?'on':''}"></i>`).join('')}</span>`;
function renderShop(){const me=G.me;$('sGold').textContent=Math.floor(me.gold);
  $('slots').innerHTML=Array.from({length:6},(_,i)=>{const o=me.items[i];if(!o)return`<div class="slot">Empty</div>`;const why=canUp(me,i);
    return`<div class="slot f${selSlot===i?' on':''}" data-i="${i}" style="border-color:${CATC[o.c]}"><div><b>${esc(o.n)} ${ROMAN[o.tier]}</b>${pips(o)}${selSlot===i?`<button class="upb" data-up="${i}" ${why?'disabled':''}>${why==='Max tier'?'Max tier':'Upgrade '+(why||upCost(o,o.tier))}</button><button class="sell" data-sell="${i}">Sell ${Math.round(o.spent*.6)}</button>`:''}</div></div>`}).join('');
  $('tabs').innerHTML=TABS.map(t=>`<button aria-pressed="${t===tab}" data-t="${t}">${t}</button>`).join('');
  const mine=tab==='For you'?forYou(me):null,q=shopQ.trim().toLowerCase();
  $('items').innerHTML=ITEMS.filter(i=>(tab==='All'||i.c===tab||(mine&&mine.has(i.id)))&&(!q||(i.n+' '+fmtS(i.s)+' '+(itemDesc(i,1)||'')).toLowerCase().includes(q))).map(it=>{const oi=me.items.findIndex(o=>o.id===it.id),o=me.items[oi],k=o?o.tier:1,d=itemDesc(it,k);
    let btn;if(o){const why=canUp(me,oi);btn=`<button data-up="${oi}" ${why?'disabled':''}>${why==='Max tier'?'Max tier reached':why?'Upgrade · '+why:`Upgrade to ${ROMAN[k+1]} · ${upCost(it,k)}`}</button>`}
    else{const why=canBuy(me,it);btn=`<button data-buy="${it.id}" ${why?'disabled':''}>${why||'Buy'}</button>`}
    return`<div class="it${o?' own':''}"><header><span class="ic" style="background:${CATC[it.c]}">${abbr(it.n)}</span><h3>${esc(it.n)}${o?' '+ROMAN[k]:''}</h3><span class="c">${o?'':shopCost(me,it)}</span></header>${partsHTML(me,it)}
      ${pips(o||{t:it.t,tier:0})}<p>${fmtS(itemStats(it,k))}</p>${d?`<p class="ps">${esc(d)}</p>`:''}
      ${k<it.t?`<p class="nx">Tier ${ROMAN[it.t]}: ${fmtS(itemStats(it,it.t))}</p>`:''}${activeHTML(it)}${deltaHTML(me,it,o?oi:-1)}${btn}</div>`}).join('')||'<p class="nx">No items match.</p>'}
$('sSearch').addEventListener('input',e=>{shopQ=e.target.value;renderShop()});
function openShop(){if(!G.running)return;G.paused=true;selSlot=-1;renderShop();$('shop').hidden=false;$('shop').scrollTop=0}
function closeShop(){$('shop').hidden=true;G.paused=false;hudT=0}
$('shopB').onclick=openShop;$('sClose').onclick=closeShop;
$('quick').onclick=()=>{const me=G.me,nx=nextBuild(me);if(nx){if(buy(me,nx.id)){UI.flash('Bought '+nx.n);hudT=0}}else{const u=bestUp(me);if(u>=0&&upgrade(me,u)){UI.flash(me.items[u].n+' '+ROMAN[me.items[u].tier]);hudT=0}}};
$('shop').addEventListener('click',e=>{const b=e.target.closest('[data-up],[data-buy],[data-t],[data-sell],.slot.f');if(!b)return;
  if(b.dataset.up!==undefined){if(upgrade(G.me,+b.dataset.up))UI.flash('Upgraded')}else if(b.dataset.buy)buy(G.me,b.dataset.buy);else if(b.dataset.t)tab=b.dataset.t;else if(b.dataset.sell!==undefined){sell(G.me,+b.dataset.sell);selSlot=-1}else selSlot=selSlot===+b.dataset.i?-1:+b.dataset.i;renderShop()});

// ---------- controls ----------
const ring=$('ring'),knob=$('knob'),joyEl=$('joy');let jid=null,jo={x:0,y:0};
joyEl.addEventListener('pointerdown',e=>{jid=e.pointerId;joyEl.setPointerCapture(jid);const r=joyEl.getBoundingClientRect();if(SET.joyFixed){const q=ring.getBoundingClientRect();jo={x:q.left+q.width/2,y:q.top+q.height/2}}else{jo={x:e.clientX,y:e.clientY};ring.style.left=(e.clientX-r.left)+'px';ring.style.top=(e.clientY-r.top)+'px'}});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId!==jid)return;let dx=e.clientX-jo.x,dy=e.clientY-jo.y;const d=Math.hypot(dx,dy),m=50;if(d>m){dx*=m/d;dy*=m/d}input.joy={x:dx/m,y:dy/m};knob.style.transform=`translate(${dx}px,${dy}px)`});
const jEnd=e=>{if(e.pointerId!==jid)return;jid=null;input.joy={x:0,y:0};knob.style.transform=''};
joyEl.addEventListener('pointerup',jEnd);joyEl.addEventListener('pointercancel',jEnd);
const atk=$('atk');atk.addEventListener('pointerdown',e=>{input.atk=true;atk.setPointerCapture(e.pointerId)});
for(const ev of['pointerup','pointercancel','lostpointercapture'])atk.addEventListener(ev,()=>input.atk=false);
$('rec').addEventListener('pointerdown',e=>{e.preventDefault();if(G.running&&!G.paused){recall(G.me);UI.flash('Recalling…')}});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();input.keys[k]=true;if(k===' ')e.preventDefault();if(!G.running)return;
  if('123'.includes(k)&&k.length===1&&!G.paused)cast(G.me,+k-1);if(k==='b'&&!G.paused)recall(G.me);if(k==='p')G.paused?closeShop():openShop()});
addEventListener('keyup',e=>{const k=e.key.toLowerCase();input.keys[k]=false});
addEventListener('blur',()=>{for(const k in input.keys)input.keys[k]=false;input.atk=false});

// ---------- mini games ----------
const MG=[{id:'egghunt',n:'Egg Hunt',key:'egghunt-bo3',d:'4v4 with three AI allies, best of three. Carry the four egg shards to your altar. The first team to hatch two eggs wins.',best:'time'},
  {id:'raid',n:'Guardian Raid',d:'Defeat the five Seal Guardians before time runs out, then escort your Colossus until it destroys the enemy core.',best:'time'},
  {id:'rush',n:'Jungle Rush',d:'Solo time trial: clear all 12 jungle camps with the hero of your choice.',best:'time'}];
function renderMini(){$('mgList').innerHTML=MG.map(m=>{const b=store.get(m.key||m.id,0);return`<button class="mgc" data-mg="${m.id}"><b>${m.n}</b><span>${m.d}</span><small>Best: ${b?clock(b):'none yet'}</small></button>`}).join('')}
$('mgList').onclick=e=>{const b=e.target.closest('[data-mg]');if(b)openDraft(b.dataset.mg)};

// ---------- main loop ----------
// an online match (G.net) keeps running while the shop is open
let last=0;function loop(ts){const dt=Math.min(.05,(ts-last)/1000||0);last=ts;
  if(G.running&&(!G.paused||G.net)){update(dt*(G.speedMul||1));hud(dt)}draw();for(const f of HOOK.frame)f(dt);requestAnimationFrame(loop)}
Object.assign(window,{uiDraft:()=>({dMode,dHero,dLane}),draftRandom,uiDraftSet:k=>{if(HEROES[k]){dHero=k;renderDraft()}},renderDraft,renderGallery,openDetail,uiShow:show,uiStore:store,uiEsc:esc,openShop,closeShop,renderShop,startGame,openDraft,renderLobby,uiHudNow:()=>{hudT=0},uiClock:clock,SCREENS,heroCardInner});
show('lobby');requestAnimationFrame(loop);
}
