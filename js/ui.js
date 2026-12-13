// ===== Ascent Arena — menus, HUD, shop, mini games =====
{
const $=id=>document.getElementById(id);
const keys=Object.keys(HEROES),RL=Object.keys(ROLE);
const fmtS=s=>Object.entries(s).map(([k,v])=>{const[l,p]=SL[k];return`+${p?Math.round(v*1000)/10:v}${p} ${l}`}).join(' · ');
const abbr=n=>n.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('aa_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('aa_'+k,JSON.stringify(v))}catch(e){}}};
const SCREENS=['lobby','heroes','draft','mini','over','shop','mgplay','kit'];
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
for(const b of document.querySelectorAll('[data-go]'))b.addEventListener('click',()=>{const g=b.dataset.go;if(g==='classic'||g==='rush')openDraft(g);else{show(g);if(g==='heroes')renderGallery();if(g==='mini')renderMini();if(g==='kit')renderKit()}});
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
function heroCard(h,sel){return`<button class="hc${sel?' sel':''}${window.isUnlocked&&!isUnlocked(h.key)?' locked':''}" data-h="${h.key}" style="--rc:${ROLE[h.role].c}">${heroCardInner(h)}</button>`}
function roleTabs(cur,attr){return['All',...RL].map(r=>`<button aria-pressed="${r===cur}" data-${attr}="${r}">${r}</button>`).join('')}
function renderGallery(){$('gTabs').innerHTML=roleTabs(gRole,'gr');$('gGrid').innerHTML=keys.map(k=>HEROES[k]).filter(h=>gRole==='All'||h.role===gRole).map(h=>heroCard(h)).join('')}
$('gTabs').onclick=e=>{const b=e.target.closest('[data-gr]');if(b){gRole=b.dataset.gr;renderGallery()}};
$('gGrid').onclick=e=>{const b=e.target.closest('[data-h]');if(b)window.openDetail(b.dataset.h)};
function statBars(h){const R=ROLE[h.role],mx={};for(const k of['spd','as','dmg','sh','hp'])mx[k]=Math.max(...RL.map(r=>ROLE[r].g[k]));
  return`<div class="gr">${[['Speed','spd'],['Atk spd','as'],['Power','dmg'],['Shield','sh'],['Health','hp']].map(([l,s])=>`<span>${l}</span><div><i style="width:${R.g[s]/mx[s]*100}%"></i></div>`).join('')}</div>`}
function growthTable(h){const a=heroStats(h,1),m=heroStats(h,8),b=heroStats(h,15),f=(k,v)=>k==='as'?v.toFixed(2):Math.round(v);
  return`<table class="gt"><tr><th></th><th>Lv 1</th><th>Lv 8</th><th>Lv 15</th></tr>${[['Move','spd'],['Atk/s','as'],['Power','dmg'],['Shield','sh'],['Health','hp']].map(([l,k])=>`<tr><td>${l}</td><td>${f(k,a[k])}</td><td>${f(k,m[k])}</td><td>${f(k,b[k])}</td></tr>`).join('')}</table>`}
function detailHTML(h){return`<div class="dArt">${portrait(h,'big')}${window.previewHTML?previewHTML(h):''}</div><div class="dBody"><span class="rolechip" style="--rc:${ROLE[h.role].c}">${h.role}</span><h2>${esc(h.name)}</h2><p class="lore">${esc(h.lore)}</p>
  <h3>Basic attack</h3><p>${ATKD[h.atk]} Range ${h.rng||ROLE[h.role].rng}.</p><h3>Finisher: ${esc(h.fin.n)}</h3><p>Every ${h.fin.every}${['','st','nd','rd','th','th'][h.fin.every]} attack becomes a ${esc(h.fin.d)}.</p>${passiveHTML(h)}<div class="bwrapx" data-k="${h.key}">${buildHTML(h)}</div><h3>Growth from level 1 to 15</h3>${growthTable(h)}${statBars(h)}
  <h3>Skills</h3><ul class="skl">${h.sk.map(s=>`<li><b>${esc(s.n)}</b><small>Lv ${s.lv} · ${s.cd}s</small><span>${esc(s.d)}</span></li>`).join('')}</ul>${h.ult?`<h3>Ultimate · unlocks at level 10</h3><div class="ultd" style="--uc:${h.ult.col}"><b>${esc(h.ult.n)}</b><small>${h.ult.cd}s cooldown · R or the gold button</small><span>${esc(h.ult.d)}</span></div>`:''}</div>`}
function openDetail(k){feat=k;store.set('fav',k);$('detail').innerHTML=detailHTML(HEROES[k])+`<button class="x" id="dClose">Close</button>`;$('detail').hidden=false;$('dClose').onclick=()=>$('detail').hidden=true}

// ---------- world kit ----------
let kitDone=false;
function renderKit(){if(kitDone)return;kitDone=true;
  const m=$('kMap'),mg=m.getContext('2d');m.width=m.height=600;mg.drawImage(ground,0,0,600,600);
  $('kZones').innerHTML=ZONES.map(z=>`<li><i style="background:${z.col}"></i><div><b>${z.n}</b><small>Pattern: ${PATTERNS[z.pattern].n}. ${z.props}.</small></div></li>`).join('');
  $('kPat').innerHTML=Object.entries(PATTERNS).map(([k,p])=>`<div class="kc"><canvas data-p="${k}" width="300" height="300"></canvas><b>${p.n}</b><small>${p.use}</small></div>`).join('');
  for(const c of document.querySelectorAll('[data-p]')){const g=c.getContext('2d');g.scale(300/(TILE*1.5),300/(TILE*1.5));g.fillStyle=pat(g,c.dataset.p,1);g.fillRect(0,0,TILE*1.5,TILE*1.5)}
  const V={oak:'',pine:'',shrub:'',crystal:'#7fe0ff',banner:'#3d8bff',statue:'#ffcf5a'};
  $('kProps').innerHTML=Object.entries(PROPS).map(([k,p])=>`<div class="kc"><canvas data-k="${k}" width="300" height="300"></canvas><b>${p.n}</b></div>`).join('');
  for(const c of document.querySelectorAll('[data-k]')){const g=c.getContext('2d'),k=c.dataset.k;g.fillStyle=pat(g,'grass');g.fillRect(0,0,300,300);g.fillStyle='rgba(0,0,0,.25)';g.fillRect(0,0,300,300);
    const big=['oak','pine','statue','banner'].includes(k);g.translate(150,big?220:180);g.scale(2.6,2.6);PROPS[k].f(g,0,0,big?36:k==='boulder'?24:28,mkRnd(5),V[k]||'');
    if(k==='brazier')flame(g,0,-14,0)}}
// ---------- draft ----------
let dMode='classic',dHero=feat,dLane='upm',dRole='All';
function openDraft(m){dMode=m;dHero=feat;show('draft');renderDraft()}
function renderDraft(){$('dTitle').textContent=dMode==='rush'?'Jungle Rush: pick a hero':'Classic 5v5: pick your hero and lane';
  $('lanes').hidden=dMode==='rush';$('lanes').innerHTML=[...LANE_KEYS,'jungle'].map(l=>`<button aria-pressed="${l===dLane}" data-l="${l}">${LANE_N[l]}</button>`).join('');
  $('dTabs').innerHTML=roleTabs(dRole,'dr');$('dGrid').innerHTML=keys.map(k=>HEROES[k]).filter(h=>dRole==='All'||h.role===dRole).map(h=>heroCard(h,h.key===dHero)).join('');
  if(window.renderSpells)renderSpells();if(window.renderModes)renderModes(dMode==='rush');const h=HEROES[dHero];$('dPick').innerHTML=`<div class="dpA">${portrait(h)}</div><div><b>${esc(h.name)}</b><small>${h.role} · Finisher every ${h.fin.every} hits: ${esc(h.fin.n)}</small></div>`}
$('draft').addEventListener('click',e=>{const l=e.target.closest('[data-l]'),r=e.target.closest('[data-dr]'),h=e.target.closest('[data-h]');
  if(l)dLane=l.dataset.l;if(r)dRole=r.dataset.dr;if(h){if(!window.isUnlocked||isUnlocked(h.dataset.h))dHero=h.dataset.h;else toast('Locked: unlock '+HEROES[h.dataset.h].name+' on the Heroes screen, or turn on Free play in Settings')}if(l||r||h)renderDraft()});
$('dGo').onclick=()=>startGame(dMode,dHero,dMode==='rush'?'jungle':dLane);


// ---------- game start / end ----------
function startGame(mode,hero,lane){store.set('fav',hero);if(mode==='rush'){G.lanesOn=null;G.fog=false;G.nightOn=false;G.speedMul=1;G.matchMode='rush';setupWorld(mode,hero,lane)}else{setupMatch(Object.assign({},matchOpts,{hero,lane}));lane=G.me.lane}if(window.bindSpells){const p=window.dSpells||[window.dSpell||'flicker','heal'];bindSpells(G.me,p[0],p[1])}else G.me.spell=window.dSpell||'flicker';G.running=true;G.shown=true;hudT=0;selSlot=-1;
  for(let i=0;i<3;i++){const s=G.me.H.sk[i];$('b'+i).querySelector('span').textContent=s.n}
  show(null);UI.hudPts();UI.banner(mode==='rush'?'Clear every jungle camp as fast as you can':'Take '+LANE_N[lane].toLowerCase()+'. Buy your first item.')}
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
function openShop(){if(!G.running)return;G.paused=true;selSlot=-1;renderShop();$('shop').hidden=false}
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
addEventListener('keydown',e=>{const k=e.key.toLowerCase();input.keys[k]=true;mgKeys[k]=true;if(k===' ')e.preventDefault();if(!G.running||!$('mgplay').hidden)return;
  if('123'.includes(k)&&k.length===1&&!G.paused)cast(G.me,+k-1);if(k==='b'&&!G.paused)recall(G.me);if(k==='p')G.paused?closeShop():openShop()});
addEventListener('keyup',e=>{const k=e.key.toLowerCase();input.keys[k]=false;mgKeys[k]=false});
addEventListener('blur',()=>{for(const k in input.keys)input.keys[k]=false;input.atk=false});

// ---------- mini games ----------
const MG=[{id:'dodge',n:'Skillshot Dodge',d:'Dodge telegraphed skillshots and meteors. Three hits and you are out.',unit:'s'},
  {id:'lasthit',n:'Last Hit Master',d:'Minions are being chipped down. Tap one only when its health is under your strike line.',unit:' last hits'},
  {id:'rush',n:'Jungle Rush',d:'Solo time trial: clear all 12 jungle camps with the hero of your choice.',unit:''}];
function renderMini(){$('mgList').innerHTML=MG.map(m=>{const b=store.get(m.id,0);return`<button class="mgc" data-mg="${m.id}"><b>${m.n}</b><span>${m.d}</span><small>Best: ${b?(m.id==='rush'?clock(b):Math.floor(b)+m.unit):'none yet'}</small></button>`}).join('')}
$('mgList').onclick=e=>{const b=e.target.closest('[data-mg]');if(!b)return;if(b.dataset.mg==='rush')openDraft('rush');else playMini(b.dataset.mg)};
const mc=$('mg'),mx=mc.getContext('2d'),mgKeys={};let MGS=null;
function playMini(id){show('mgplay');const w=innerWidth,h=innerHeight;mc.width=w*dpr;mc.height=h*dpr;
  MGS={id,t:0,w,h,over:false,score:0,lives:3,p:{x:w/2,y:h/2},shots:[],tg:null,mins:[],msg:'',msgT:0,spawn:1};
  if(id==='lasthit'){for(let i=0;i<5;i++)MGS.mins.push(newMin(i));MGS.t=40}
  $('mgOver').hidden=true}
function newMin(i){return{i,hp:200,max:200,tick:.5+Math.random(),dead:0}}
mc.addEventListener('pointerdown',e=>{if(!MGS||MGS.over)return;const x=e.clientX,y=e.clientY;
  if(MGS.id==='dodge'){MGS.tg={x,y};mc.setPointerCapture(e.pointerId)}
  else{const L=layoutMins();for(const m of MGS.mins){const b=L[m.i];if(!m.dead&&x>b.x-b.w/2&&x<b.x+b.w/2&&y>b.y-b.w/2&&y<b.y+b.w/2){
    if(m.hp<=40){m.dead=1;MGS.score++;mgMsg('Last hit! +'+(20+MGS.score),'#ffcf5a')}else{m.hp-=40;MGS.early=(MGS.early||0)+1;mgMsg('Too early','#ff9aa4')}}}}});
mc.addEventListener('pointermove',e=>{if(MGS&&MGS.id==='dodge'&&MGS.tg)MGS.tg={x:e.clientX,y:e.clientY}});
mc.addEventListener('pointerup',()=>{if(MGS)MGS.tg=null});
const mgMsg=(t,c)=>{MGS.msg=t;MGS.msgC=c;MGS.msgT=.9};
const layoutMins=()=>{const n=5,w=Math.min(110,(MGS.w-40)/n-10);return Array.from({length:n},(_,i)=>({x:MGS.w/2+(i-(n-1)/2)*(w+12),y:MGS.h*.52,w}))};
function mgEnd(){MGS.over=true;const m=MG.find(x=>x.id===MGS.id),best=store.get(MGS.id,0),sc=MGS.id==='dodge'?MGS.t:MGS.score;if(sc>best)store.set(MGS.id,sc);
  $('mgRes').textContent=MGS.id==='dodge'?`You survived ${sc.toFixed(1)}s. Best ${Math.max(sc,best).toFixed(1)}s.`:`${sc} last hits, ${MGS.early||0} too early, ${MGS.missed||0} missed. Best ${Math.max(sc,best)}.`;$('mgOver').hidden=false}
$('mgAgain').onclick=()=>playMini(MGS.id);$('mgBack').onclick=()=>{MGS=null;show('mini');renderMini()};
function mgStep(dt){const S=MGS;if(!S||S.over)return;const{w,h}=S;if(S.msgT>0)S.msgT-=dt;
  if(S.id==='dodge'){S.t+=dt;const p=S.p,sp=260;let dx=(mgKeys.d||mgKeys.arrowright?1:0)-(mgKeys.a||mgKeys.arrowleft?1:0),dy=(mgKeys.s||mgKeys.arrowdown?1:0)-(mgKeys.w||mgKeys.arrowup?1:0);
    if(S.tg){const ex=S.tg.x-p.x,ey=S.tg.y-60-p.y,m=Math.hypot(ex,ey);if(m>2){const st=Math.min(m,sp*dt);p.x+=ex/m*st;p.y+=ey/m*st}}else{const m=Math.hypot(dx,dy);if(m){p.x+=dx/m*sp*dt;p.y+=dy/m*sp*dt}}
    p.x=Math.max(16,Math.min(w-16,p.x));p.y=Math.max(16,Math.min(h-16,p.y));
    S.spawn-=dt;if(S.spawn<=0){const lvl=Math.min(1,S.t/60);S.spawn=1.1-lvl*.75;
      if(Math.random()<.65){const side=Math.random()*4|0,sx=side===0?0:side===1?w:Math.random()*w,sy=side===2?0:side===3?h:Math.random()*h,a=Math.atan2(p.y-sy,p.x-sx)+(Math.random()-.5)*.3;
        S.shots.push({k:'line',x:sx,y:sy,a,warn:.6,v:520+lvl*380,r:14})}else S.shots.push({k:'aoe',x:p.x+(Math.random()-.5)*80,y:p.y+(Math.random()-.5)*80,r:70+lvl*40,warn:1})}
    for(const s of S.shots){s.warn-=dt;if(s.warn>0)continue;if(s.k==='line'){s.x+=Math.cos(s.a)*s.v*dt;s.y+=Math.sin(s.a)*s.v*dt;if(Math.hypot(s.x-p.x,s.y-p.y)<s.r+12&&!s.done){s.done=1;hit()}if(s.x<-50||s.x>w+50||s.y<-50||s.y>h+50)s.gone=1}
      else{if(!s.done){s.done=1;if(Math.hypot(s.x-p.x,s.y-p.y)<s.r)hit()}s.fade=(s.fade||.3)-dt;if(s.fade<=0)s.gone=1}}
    S.shots=S.shots.filter(s=>!s.gone);function hit(){S.lives--;S.flash=.3;if(S.lives<=0)mgEnd()}if(S.flash>0)S.flash-=dt}
  else{S.t-=dt;if(S.t<=0){S.t=0;mgEnd();return}
    for(const m of S.mins){if(m.dead){m.dead+=dt;if(m.dead>1.2)Object.assign(m,newMin(m.i));continue}m.tick-=dt;if(m.tick<=0){m.tick=.45+Math.random()*.8;m.hp-=8+Math.random()*18;if(m.hp<=0){m.dead=1;S.missed=(S.missed||0)+1;mgMsg('Missed','#b9ab92')}}}}}
function mgDraw(){const S=MGS;if(!S)return;const{w,h}=S;mx.setTransform(dpr,0,0,dpr,0,0);
  const g=mx.createRadialGradient(w/2,h/2,10,w/2,h/2,Math.max(w,h)*.7);g.addColorStop(0,'#2a2118');g.addColorStop(1,'#0e0b09');mx.fillStyle=g;mx.fillRect(0,0,w,h);
  mx.font='700 20px "Barlow Condensed",sans-serif';mx.textAlign='left';mx.fillStyle='#f3ead8';
  if(S.id==='dodge'){for(const s of S.shots){if(s.k==='line'){if(s.warn>0){mx.strokeStyle=`rgba(255,90,90,${.25+.4*(1-s.warn/.6)})`;mx.lineWidth=s.r*2;mx.beginPath();mx.moveTo(s.x,s.y);mx.lineTo(s.x+Math.cos(s.a)*2000,s.y+Math.sin(s.a)*2000);mx.stroke()}
        else{mx.fillStyle='#ff7a5c';mx.shadowColor='#ff7a5c';mx.shadowBlur=14;mx.beginPath();mx.arc(s.x,s.y,s.r,0,7);mx.fill();mx.shadowBlur=0}}
      else{mx.strokeStyle='#ff9d4a';mx.lineWidth=3;mx.setLineDash([8,6]);mx.beginPath();mx.arc(s.x,s.y,s.r,0,7);mx.stroke();mx.setLineDash([]);mx.fillStyle=s.warn>0?`rgba(255,120,40,${.25*(1-s.warn)})`:'rgba(255,200,120,.6)';mx.beginPath();mx.arc(s.x,s.y,s.warn>0?s.r*(1-s.warn):s.r,0,7);mx.fill()}}
    mx.fillStyle='#f3ead8';const p=S.p,H0=HEROES[store.get('fav','warden')];mx.fillStyle=H0.c1;mx.strokeStyle='#ffcf5a';mx.lineWidth=3;mx.beginPath();mx.arc(p.x,p.y,13,0,7);mx.fill();mx.stroke();
    if(S.flash>0){mx.fillStyle=`rgba(255,60,60,${S.flash})`;mx.fillRect(0,0,w,h)}
    mx.fillStyle='#f3ead8';mx.font='700 20px "Barlow Condensed",sans-serif';mx.fillText(`Time ${S.t.toFixed(1)}s   Lives ${'●'.repeat(Math.max(0,S.lives))}`,16,30);mx.fillStyle='#b9ab92';mx.font='500 16px "Barlow Condensed",sans-serif';mx.fillText('Drag anywhere to steer (your hero stays above your finger) or use WASD',16,54)}
  else{const L=layoutMins();mx.fillText(`Time ${Math.ceil(S.t)}s   Last hits ${S.score}`,16,30);mx.fillStyle='#b9ab92';mx.font='500 16px "Barlow Condensed",sans-serif';mx.fillText('Your strike deals 40. Tap a minion when its bar is left of the gold line.',16,54);
    for(const m of S.mins){const b=L[m.i];if(m.dead){mx.globalAlpha=Math.max(0,1-m.dead);}
      mx.fillStyle='#a8323d';mx.beginPath();mx.arc(b.x,b.y,b.w*.32,0,7);mx.fill();mx.strokeStyle='#ff4d5e';mx.lineWidth=3;mx.stroke();mx.fillStyle='#ffe9a8';mx.beginPath();mx.arc(b.x-b.w*.1,b.y-b.w*.06,3,0,7);mx.arc(b.x+b.w*.1,b.y-b.w*.06,3,0,7);mx.fill();
      const bw=b.w,by=b.y-b.w*.55;mx.fillStyle='rgba(0,0,0,.6)';mx.fillRect(b.x-bw/2,by,bw,10);mx.fillStyle=m.hp<=40?'#ffcf5a':'#ff6b78';mx.fillRect(b.x-bw/2,by,bw*Math.max(0,m.hp/m.max),10);
      mx.fillStyle='#ffcf5a';mx.fillRect(b.x-bw/2+bw*40/m.max-1,by-4,2,18);mx.globalAlpha=1}}
  if(S.msgT>0){mx.globalAlpha=Math.min(1,S.msgT*2);mx.font='700 30px Cinzel,serif';mx.textAlign='center';mx.fillStyle=S.msgC;mx.fillText(S.msg,w/2,h*.25);mx.globalAlpha=1}}

// ---------- main loop ----------
// an online match (G.net) keeps running while the shop is open
let last=0;function loop(ts){const dt=Math.min(.05,(ts-last)/1000||0);last=ts;
  if(MGS&&!$('mgplay').hidden){mgStep(dt);mgDraw()}else{if(G.running&&(!G.paused||G.net)){update(dt*(G.speedMul||1));hud(dt)}draw()}for(const f of HOOK.frame)f(dt);requestAnimationFrame(loop)}
Object.assign(window,{uiDraft:()=>({dMode,dHero,dLane}),renderDraft,renderGallery,openDetail,uiShow:show,uiStore:store,uiEsc:esc,openShop,closeShop,renderShop,startGame,openDraft,renderLobby,uiHudNow:()=>{hudT=0},uiClock:clock,SCREENS,heroCardInner});
show('lobby');requestAnimationFrame(loop);
}
