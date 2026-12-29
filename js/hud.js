const HUDPARTS=SettingsMenu.HUDPARTS;
// ===== Ascent Arena — battle HUD extras and settings =====
{
const $=id=>document.getElementById(id),esc=uiEsc,clock=uiClock;
const mini=h=>`<span class="mp" style="--c:${h.col}">${portrait(h.H||h)}</span>`;

// ---------- kill feed (#28) ----------
UI.feed=(k,v,shut)=>{const el=document.createElement('div');el.className='fe';const side=u=>u.team===G.me.team?'al':'en';
  const who=u=>u.kind==='hero'?`${mini(u)}<b class="${side(u)}">${esc(u.H.name)}</b>`:`<b class="${u.team===2?'':side(u)}">${u.kind==='tower'?'Tower':u.kind==='minion'?'Minions':u.M?esc(u.M.n):'Fountain'}</b>`;
  const what=v.kind==='tower'?`<b class="${side(v)}">${v.core?'Core':'Tower'}</b>`:v.kind==='monster'?`<b>${esc(v.M.n)}</b>`:who(v);
  el.innerHTML=`${who(k)}<i>${v.kind==='hero'?'slew':'destroyed'}</i>${what}${shut?'<em>Shutdown</em>':''}`;if(k===G.me||v===G.me)el.classList.add('me');
  $('feed').prepend(el);setTimeout(()=>el.classList.add('out'),4200);setTimeout(()=>el.remove(),4800);while($('feed').children.length>3)$('feed').lastChild.remove()};

// ---------- scoreboard (#29) ----------
function board(){const me=G.me,rows=t=>heroes().filter(h=>h.team===t).map(h=>{statInit(h);return`<tr class="${h===me?'you':''}"><td>${mini(h)} ${esc(h.H.name)}${h===me?' (you)':''}<small>${LANE_N[h.lane]}</small></td><td>${h.lv}</td><td>${h.k}/${h.d}/${h.a}</td><td>${Math.round(h.dmgDealt/100)/10}k</td><td class="its">${h.items.map(i=>`<i style="background:${CATC[i.c]}">${i.n.split(/\s+/).map(w=>w[0]).join('').slice(0,2)}<sup>${i.tier}</sup></i>`).join('')}</td></tr>`}).join('');
  $('boardBody').innerHTML=[0,1].map(t=>`<section class="bteam"><h3 class="${t===me.team?'al':'en'}">${t===me.team?'Your team':'Enemy team'} · ${G.kills[t]} kills</h3><table><tr><th>Hero</th><th>Lv</th><th>K/D/A</th><th>Damage</th><th>Items</th></tr>${rows(t)}</table></section>`).join('')}
$('scoreChip').onclick=e=>{if(e.target.closest('button'))return;board();$('board').hidden=false};$('boardClose').onclick=()=>$('board').hidden=true;

// ---------- death recap (#30) ----------
let recapShown=false;
function recap(){const me=G.me,since=G.T-12,by={};statInit(me);for(const r of me.recv)if(r.T>since&&r.amt>0){by[r.n]=by[r.n]||{n:r.n,hero:r.hero,amt:0};by[r.n].amt+=r.amt}
  const list=Object.values(by).sort((a,b)=>b.amt-a.amt).slice(0,4),tot=list.reduce((s,x)=>s+x.amt,0)||1,k=list[0];
  $('recap').innerHTML=`<h3>Slain${k?' by '+esc(k.n):''}</h3>${list.map(x=>`<div class="rr"><span>${x.hero?mini({H:HEROES[x.hero],col:HEROES[x.hero].c1}):''}${esc(x.n)}</span><div><i style="width:${x.amt/tot*100}%"></i></div><b>${Math.round(x.amt)}</b></div>`).join('')}<small>Damage taken in the last 12 seconds</small>`;$('recap').hidden=false}

// ---------- objective timers (#34) ----------
function timers(){const t=[];for(const c of G.camps)if(MON[c.k].boss)t.push([MON[c.k].n.split(' ').pop(),c.alive?'Up':clock(c.timer),c.alive]);
  for(const r of G.runes)t.push(['Rune',r.alive?'Up':clock(r.timer),r.alive]);if(G.mode==='classic')t.push(['Crates',clock(G.crateT),false]);
  $('timers').innerHTML=t.map(([n,v,up])=>`<span class="${up?'up':''}">${n}<b>${v}</b></span>`).join('')}

// ---------- hide parts of the screen: Full / Minimal / Clean, or pick each part in Settings ----------
const HUDPRESET=SettingsMenu.HUDPRESET;
function applyHud(){SET.hide=SET.hide||{};for(const[k]of HUDPARTS)document.body.classList.toggle('h-'+k,!!SET.hide[k]);const m=SET.hudMode||'full';$('eyeB').title='Interface: '+SettingsMenu.HUDNAME[m];$('eyeB').dataset.m=m}
$('eyeB').onclick=()=>{const order=['full','min','clean'],cur=order.indexOf(SET.hudMode);const m=order[(cur+1)%3];SET.hudMode=m;SET.hide=SettingsMenu.hidePreset(m);saveSet();applyHud();
  UI.flash(({full:'Full interface',min:'Minimal interface: stats, timers, chat and item bar hidden',clean:'Clean interface: only movement, skills and health'})[m])};
// ---------- per-frame HUD work ----------
let acc=0;
HOOK.frame.push(dt=>{document.body.classList.toggle('battle',!!G.running);if(!G.running||!G.me)return;acc+=dt;const me=G.me;
  if(me.dead&&!recapShown){recapShown=true;recap()}if(!me.dead&&recapShown){recapShown=false;$('recap').hidden=true}
  if(acc>.25){acc=0;timers();if(!$('board').hidden)board()}});

// ---------- hit-minion / hit-tower buttons (#4) ----------
for(const[id,m]of[['hitM','minion'],['hitT','tower']]){const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();input.mode=m;b.setPointerCapture(e.pointerId)});
  for(const ev of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>{if(input.mode===m)input.mode=null})}

// ---------- settings (#37, #45, #50): one menu with tabs; rows and their rules live in js/settingsmenu.js ----------
const SM=SettingsMenu;let setTab='game';
const noteH=r=>r.note?`<small>${r.note}</small>`:'';
function rowHtml(r){const v=SM.get(SET,r);switch(r.kind){
  case'head':return`<h3 class="sh">${r.label}</h3>`;
  case'range':return`<label class="sr"><span>${r.label}<b>${SM.pct(v)}</b></span><input type="range" data-k="${r.key}" min="${r.min}" max="${r.max}" step="${r.step}" value="${v}"></label>`;
  case'toggle':case'show':return`<label class="sr ck"><span>${r.label}${noteH(r)}</span><input type="checkbox" data-k="${r.key}" ${v?'checked':''}></label>`;
  case'choice':case'hud':{const i=SM.optIndex(SET,r),note=r.kind==='hud'?`<small>${i<0?'Custom: you picked the parts below':'Or pick each part below'}</small>`:noteH(r);
    return`<div class="sr ck"><span>${r.label}${note}</span><div class="chips seg" role="group" aria-label="${r.label}">${r.opts.map((o,j)=>`<button type="button" data-k="${r.key}" data-i="${j}" aria-pressed="${j===i}">${o[1]}</button>`).join('')}</div></div>`}
  case'action':return`<div class="sr ck"><span>${r.label}${noteH(r)}</span><button class="back" type="button" data-act="${r.key}">${r.button}</button></div>`}return''}
function renderSettings(){$('setTabs').innerHTML=SM.TABS.map(t=>`<button type="button" role="tab" data-tab="${t.id}" aria-selected="${t.id===setTab}" aria-pressed="${t.id===setTab}">${t.label}</button>`).join('');
  $('setBody').innerHTML=SM.tab(setTab).rows.map(rowHtml).join('')}
function setRow(r,val){const out=SM.set(SET,r,val);saveSet();if(out.hud)applyHud();if(out.lobby&&window.renderLobby)renderLobby();if(out.modes&&typeof renderModes==='function'&&$('modes')&&!$('modes').hidden)renderModes(false)}
$('setTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(!b)return;setTab=b.dataset.tab;renderSettings();$('settings').scrollTop=0});
// sliders update their own number while dragging, so the slider under the finger is never replaced
$('setBody').addEventListener('input',e=>{const i=e.target,r=SM.row(i.dataset.k);if(!r||i.type!=='range')return;setRow(r,i.value);const b=i.closest('.sr').querySelector('b');if(b)b.textContent=SM.pct(SM.get(SET,r))});
$('setBody').addEventListener('change',e=>{const i=e.target,r=SM.row(i.dataset.k);if(!r||i.type!=='checkbox')return;setRow(r,i.checked);renderSettings()});
$('setBody').addEventListener('click',e=>{const a=e.target.closest('[data-act=layout]');if(a){window.editLayout();return}
  const b=e.target.closest('button[data-i]'),r=b&&SM.row(b.dataset.k);if(!r)return;setRow(r,+b.dataset.i);renderSettings()});
let pausedBySet=false;
function openSettings(){renderSettings();$('settings').hidden=false;if(G.running&&!G.paused){G.paused=true;pausedBySet=true}}
$('setClose').onclick=()=>{$('settings').hidden=true;if(pausedBySet){G.paused=false;pausedBySet=false}};
for(const b of document.querySelectorAll('[data-settings]'))b.onclick=openSettings;
$('setReset').onclick=()=>{SM.reset(SET,SET_DEF);saveSet();applyHud();if(window.renderLobby)renderLobby();renderSettings()};

// ---------- phone polish: fullscreen and rotate prompt (#49) ----------
// the iOS app and a Home Screen install are already full screen, and iPhone has no fullscreen API
{const app=window.AA_APP||(window.matchMedia&&matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches)||navigator.standalone;
 if(app||!document.documentElement.requestFullscreen&&!document.documentElement.webkitRequestFullscreen)for(const b of document.querySelectorAll('[data-fs]'))b.hidden=true}
for(const b of document.querySelectorAll('[data-fs]'))b.onclick=()=>{try{const d=document.documentElement;if(document.fullscreenElement)document.exitFullscreen();else(d.requestFullscreen||d.webkitRequestFullscreen).call(d).catch?.(()=>UI.flash('Fullscreen is not available here'))}catch(e){UI.flash('Fullscreen is not available here')}};
$('rotOk').onclick=()=>{document.body.classList.add('rotok')};
if(!SET.hide){SET.hide={};SET.hudMode='full'}applyHud();applySet();

// ---------- tower arrows and bombs: shown only while one of your towers is taking hero or minion damage ----------
// Charges never return. Z fires arrows and X fires the bomb on the tower hit most recently.
const ordEl=$('ord');let ordSeq=0;
if(ordEl){ordEl.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b||!G.me||G.paused)return;const tw=G.units.find(u=>u.kind==='tower'&&u.oid===+b.dataset.oid);if(tw)towerOrd(G.me,tw,b.dataset.k)});
  addEventListener('keydown',e=>{if(!G.running||G.paused||e.repeat||!G.me)return;const k=e.key.toLowerCase();if(k!=='z'&&k!=='x')return;if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))return;
    const hot=G.units.filter(u=>u.kind==='tower'&&u.team===G.me.team&&towerHot(u)).sort((a,b)=>(b.under||0)-(a.under||0));if(hot[0])towerOrd(G.me,hot[0],k==='z'?'arrows':'bomb')});
  let ordSig='';HOOK.frame.push(()=>{if(!G.running||!G.me){ordEl.hidden=true;return}
    for(const u of G.units)if(u.kind==='tower'&&!u.oid)u.oid=++ordSeq;
    const hot=G.units.filter(u=>u.kind==='tower'&&u.team===G.me.team&&towerHot(u)&&(u.arrows>0||u.bombs>0)).sort((a,b)=>(b.under||0)-(a.under||0));
    if(!hot.length){ordEl.hidden=true;ordSig='';return}ordEl.hidden=false;
    const sig=hot.map(u=>[u.oid,u.arrows,u.bombs,u.core?1:0,u.lane||''].join(':')).join('|');if(sig===ordSig)return;ordSig=sig;
    const prime=hot[0];ordEl.innerHTML=hot.map(u=>{const name=u.core?'Core':(typeof LANE_N!=='undefined'&&LANE_N[u.lane])||'Tower';const keys=u===prime;
      return `<div class="ordg"><small>${name}</small><button type="button" data-oid="${u.oid}" data-k="arrows" ${u.arrows>0?'':'disabled'}>Arrows <b>${u.arrows}</b>${keys?'<em>Z</em>':''}</button><button type="button" data-oid="${u.oid}" data-k="bomb" ${u.bombs>0?'':'disabled'}>Bomb <b>${u.bombs}</b>${keys?'<em>X</em>':''}</button></div>`}).join('')})}
}
