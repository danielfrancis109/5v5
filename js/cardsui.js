// ===== Ascent Arena — Hero Cards: deck screen, arena drawing and touch input =====
// The rules live in js/cards.js (CB). This file:
//  - adds the Hero Cards tile to the Mini games screen and the #cards (deck) and #cbplay (battle) screens to ui.js's screen list
//  - lets you build an 8 card deck from every hero, pick the AI's level, and play
//  - draws the arena on a canvas: upright on a phone held upright, turned sideways (you on the left) on a wide screen
//  - deploys a card by dragging it onto the arena, or by tapping a card and then the arena
// Wrapped in a function so none of its names (draw, start, hud...) leak into the game's shared global scope.
(()=>{
const $=id=>document.getElementById(id);
const store=window.uiStore||{get(k,d){try{const v=localStorage.getItem('aa_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('aa_'+k,JSON.stringify(v))}catch(e){}}};
const esc=window.uiEsc||(s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const showScreen=id=>window.uiShow?window.uiShow(id):null;
if(window.SCREENS)for(const s of['cards','cbplay'])if(!window.SCREENS.includes(s))window.SCREENS.push(s);
const ROLES=['Tank','Fighter','Assassin','Mage','Marksman','Support'];
const RC=r=>(typeof ROLE!=='undefined'&&ROLE[r]?ROLE[r].c:'#ffcf5a');
const TEAM=['#4fa8ff','#ff5a64'],TEAMD=['#1c3f6e','#6e1c24'];
const snd=(k,g)=>{try{if(typeof Snd!=='undefined')Snd.play(k,g)}catch(e){}};
const art=c=>!c?'':c.art?`<img alt="" src="${esc(c.art)}">`:(typeof portrait==='function'?portrait(c.H,''):'');
const rarity=c=>c&&(c.rarity||(c.cost>=7?'legendary':c.cost>=5?'epic':c.cost>=3?'rare':'common'));
const ROLE_SVG={
  slasher:'<svg class="crole" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 L15 5 M9 19 L19 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  shooter:'<svg class="crole" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16 C10 6 16 6 20 8 M14 8 L20 8 L17 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tank:'<svg class="crole" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 L6 6 V12 C6 16 8.5 18.5 12 20 C15.5 18.5 18 16 18 12 V6 Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  swarm:'<svg class="crole" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="14" r="2.2" fill="currentColor"/><circle cx="12" cy="9" r="2.2" fill="currentColor"/><circle cx="17" cy="14" r="2.2" fill="currentColor"/></svg>',
  spell:'<svg class="crole" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 L14 10 L21 12 L14 14 L12 21 L10 14 L3 12 L10 10 Z" fill="currentColor"/></svg>'
};
const roleMark=c=>c&&c.style?`<i class="cbc-role s-${c.style}" title="${esc(c.styleN)}">${ROLE_SVG[c.style]||''}</i>`:'';

// ---------- deck screen ----------
let deck=store.get('cbdeck',null),level=store.get('cblv','normal'),tab='All',info=null;
function validDeck(d){return Array.isArray(d)&&new Set(d.filter(k=>CB.card(k))).size===8&&d.length===8}
function fixDeck(){if(validDeck(deck))return;deck=Array.isArray(deck)?[...new Set(deck.filter(k=>CB.card(k)))]:[];
  if(!deck.length)deck=CB.deckFor('normal');for(const k of CB.deckFor('easy'))if(deck.length<8&&!deck.includes(k))deck.push(k);deck=deck.slice(0,8)}
function auto(){const pick=[],all=CB.cards().slice().sort(()=>Math.random()-.5),take=(f,n)=>{for(const c of all){if(n<=0)break;if(!pick.includes(c.key)&&f(c)){pick.push(c.key);n--}}};
  take(c=>c.role==='Tank',1);take(c=>c.ranged&&['splash','bounce','chain','rpierce'].includes(c.atk),2);take(c=>c.ranged,1);take(c=>c.role==='Fighter'||c.role==='Assassin',3);take(()=>true,8-pick.length);deck=pick;save()}
function save(){store.set('cbdeck',deck);renderDeck()}
const avg=()=>(deck.reduce((s,k)=>s+(CB.card(k)?CB.card(k).cost:0),0)/Math.max(1,deck.length)).toFixed(1);
function tile(c,cls){const tag=c.count>1?'x'+c.count:c.spell?'Spell':c.fly?'Flies':c.tgt==='build'?'Siege':'';return`<button class="cbc r-${rarity(c)} ${cls||''}" type="button" data-k="${c.key}" style="--rc:${RC(c.role)};--c1:${c.c1}" aria-label="${esc(c.name)}, ${c.styleN||c.role}, costs ${c.cost} elixir">
  <span class="cbc-art">${art(c)}</span><i class="cbc-cost">${c.cost}</i>${roleMark(c)}${tag?`<i class="cbc-tag">${tag}</i>`:''}
  <span class="cbc-name"><b>${esc(c.name)}</b><small>${esc(c.styleN||c.role)}</small></span></button>`}
function renderDeck(){const box=$('cbDeck');if(!box)return;
  box.innerHTML=deck.map(k=>tile(CB.card(k),'in')).join('')+Array.from({length:8-deck.length},()=>'<span class="cbc empty"></span>').join('');
  $('cbAvg').textContent=`${deck.length}/8 cards · average cost ${avg()}`;$('cbGo').disabled=deck.length<8;
  const all=CB.pool();
  const list=tab==='All'?all:tab==='Troops'?all.filter(c=>c.kind==='troop'):tab==='Beasts'?all.filter(c=>c.kind==='beast'):tab==='Guardians'?all.filter(c=>c.kind==='guardian'):tab==='Spells'?all.filter(c=>c.spell):all.filter(c=>!c.spell&&c.role===tab);
  $('cbGrid').innerHTML=list.map(c=>tile(c,deck.includes(c.key)?'picked':'')).join('');
  renderInfo()}
function renderInfo(){const c=info&&CB.card(info),box=$('cbInfo');if(!box)return;if(!c){box.innerHTML='<p class="cbi-hint">Tap a card to add or remove it. Heroes, minions, jungle beasts, guardians, companions, spells and the Colossus all fight in real time. Elixir refills up to 10.</p>';return}
  const versus=`<p class="cbi-hint"><b>${esc(c.styleN||'')}</b>${c.count>1?` · deploys ${c.count}`:''}. Strong vs ${esc(c.strong||'')}. Weak vs ${esc(c.weak||'')}.</p>`;
  if(c.spell){const d={fire:'A fireball that bursts on troops and towers.',freeze:'Freezes troops in place and slows them.',arrows:'A rain of arrows. Moderate damage across an area.',bomb:'A lobbed bomb. Heavy damage, knockback and a short stun.',bonk:'A heavy smash that stuns a small area.'}[c.spell]||'A spell.';box.innerHTML=`<div class="cbi" style="--rc:${RC(c.role)}"><div class="cbi-h">${roleMark(c)}<i class="cbc-cost">${c.cost}</i><b>${esc(c.name)}</b><small>Spell${deck.includes(c.key)?' · in your deck':''}</small></div>${versus}<p class="cbi-hint">${d} Drag it anywhere on the arena.</p></div>`;return}
  const st=[['Health',Math.round(c.hp)],['Damage',Math.round(c.dmg)],['Speed',c.spd>=1.4?'Fast':c.spd>=1.1?'Medium':'Slow'],['Reach',c.count>1?c.count+' bodies':c.ranged?c.rng.toFixed(1)+' tiles':'Melee'],['Hits',c.tgt==='build'?'Buildings only':c.ranged?'Ground and air':'Ground'],['Moves',c.fly?'Flies over the river':'On foot']];
  box.innerHTML=`<div class="cbi" style="--rc:${RC(c.role)}"><div class="cbi-h">${roleMark(c)}<i class="cbc-cost">${c.cost}</i><b>${esc(c.name)}</b><small>${esc(c.styleN||c.role)}${deck.includes(c.key)?' · in your deck':''}</small></div>${versus}
  <div class="cbi-st">${st.map(([a,b])=>`<span><small>${a}</small>${b}</span>`).join('')}</div>
  <ul class="cbi-sk"><li><b>Basic attack</b><span>${esc(c.atkD)}</span></li>${c.fin?`<li><b>${esc(c.fin.n)}</b><small>every ${c.fin.every} attacks</small><span>A ${esc(c.fin.d)}</span></li>`:''}
  ${c.sk.map(s=>`<li><b>${esc(s.n)}</b><small>every ${Math.round(s.cdc)}s</small><span>${esc(s.d)}</span></li>`).join('')}</ul></div>`}
function openDeck(){fixDeck();showScreen('cards');
  $('cbTabs').innerHTML=['All',...ROLES,'Troops','Beasts','Guardians','Spells'].map(r=>`<button type="button" data-t="${r}" aria-pressed="${r===tab}">${r}</button>`).join('');
  $('cbLv').innerHTML=['easy','normal','hard'].map(l=>`<button type="button" data-l="${l}" aria-pressed="${l===level}">${l[0].toUpperCase()+l.slice(1)} AI</button>`).join('');
  const r=store.get('cbrec',{w:0,l:0,d:0});$('cbRec').textContent=r.w+r.l+r.d?`Record: ${r.w} won, ${r.l} lost, ${r.d} drawn`:'';
  renderDeck()}
function wire(){
  $('cbTabs').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;tab=b.dataset.t;for(const x of $('cbTabs').children)x.setAttribute('aria-pressed',x===b);renderDeck()};
  $('cbLv').onclick=e=>{const b=e.target.closest('[data-l]');if(!b)return;level=b.dataset.l;store.set('cblv',level);for(const x of $('cbLv').children)x.setAttribute('aria-pressed',x===b)};
  const toggle=e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k;info=k;
    if(deck.includes(k))deck=deck.filter(x=>x!==k);else if(deck.length<8)deck.push(k);else{deck[deck.length-1]=k}save()};
  $('cbGrid').onclick=toggle;$('cbDeck').onclick=toggle;
  $('cbAuto').onclick=()=>{auto();info=null;renderDeck()};
  $('cbGo').onclick=()=>{if(deck.length===8)start()};
  $('cbOpen').onclick=openDeck;
  $('cbHand').addEventListener('pointerdown',handDown);
  $('cbHand').addEventListener('click',e=>{const b=e.target.closest('[data-i]');if(b&&e.detail===0)sel=sel===+b.dataset.i?-1:+b.dataset.i});
  $('cbExit').onclick=()=>quit();$('cbAgain').onclick=()=>start();$('cbDeckB').onclick=()=>{stop();openDeck()};
}

// ---------- battle ----------
let S=null,raf=0,last=0,sel=-1,drag=null,ghost=null,view=null,pops=[],sparks=[],shake=0,banner=null,handSig='';
const cv=$('cbc'),g=cv?cv.getContext('2d'):null,dpr=Math.min(2,window.devicePixelRatio||1);
function start(){try{if(typeof Snd!=='undefined')Snd.init()}catch(e){}
  S=CB.create({decks:[deck.slice(),null],ai:[null,level]});sel=-1;drag=null;pops=[];sparks=[];banner={t:'Destroy the enemy spires',s:'Drag a card onto your half. Elixir refills to 10.',T:2.6};
  showScreen('cbplay');$('cbOver').hidden=true;handSig='';layout();cancelAnimationFrame(raf);last=0;raf=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(raf);raf=0;S=null}
function quit(){stop();showScreen('mini');if(typeof window.renderMini==='function')window.renderMini()}
function loop(ts){if(!S||$('cbplay').hidden){raf=0;return}const dt=Math.min(.05,(ts-last)/1000||0);last=ts;frame(dt);raf=requestAnimationFrame(loop)}
function frame(dt){if(!S.over){const n=Math.max(1,Math.round(dt/(1/60)));for(let i=0;i<n;i++){CB.aiStep(S,1,dt/n);CB.step(S,dt/n)}}
  events();draw(dt);hud();if(S.over&&!S.shown){S.shown=true;over()}}
function events(){for(const e of CB.drain(S)){
  if(e.k==='hit'){pops.push({x:e.x,y:e.y-(e.b?1.5:1.05),t:.78,txt:Math.round(e.a),col:e.a>180?'#ffcf5a':e.side===0?'#ffb0b8':'#fff'});
    for(let i=0;i<6;i++)sparks.push({x:e.x,y:e.y-.3,a:Math.random()*6.28,v:.35+Math.random()*.7,t:.32+Math.random()*.12,col:e.a>180?'#ffcf5a':e.b?'#ffd27a':'#fff'});
    if(e.a>200||(e.b&&e.a>70))shake=Math.max(shake,e.b?.62:.32);snd(e.b?'hit':'slash',.06)}
  else if(e.k==='shake')shake=Math.max(shake,e.a||.65);
  else if(e.k==='die'){if(e.b){shake=.85;snd('tower');banner={t:e.side===0?'You lost a '+(e.kind==='keep'?'keep':'spire'):(e.kind==='keep'?'Keep destroyed!':'Spire destroyed!'),s:e.side===0?'':'+1 crown',T:1.8}}else{snd('death',.12);for(let i=0;i<10;i++)sparks.push({x:e.x,y:e.y,a:i*.63,v:.8,t:.45,col:'#ffe7ad'})}}
  else if(e.k==='cast'){snd('cast',.08)}
  else if(e.k==='play'){snd(e.side===0?'gold':'shot',.05)}
  else if(e.k==='wake'){banner={t:e.side===0?'Your keep wakes up':'Their keep wakes up',s:'',T:1.4}}
  else if(e.k==='ot'){banner={t:'Overtime',s:'Next crown wins · elixir x2',T:2.2}}}}
function over(){const P=S.p,w=S.win,rec=store.get('cbrec',{w:0,l:0,d:0});if(w===0)rec.w++;else if(w===1)rec.l++;else rec.d++;store.set('cbrec',rec);
  snd(w===0?'kill':'death');$('cbOT').textContent=w===0?'Victory':w===1?'Defeat':'Draw';
  $('cbOP').textContent=`Crowns ${P[0].crowns} to ${P[1].crowns}. You played ${S.stats[0].played} cards and dealt ${Math.round(S.stats[0].dmg).toLocaleString()} damage.`;$('cbOver').hidden=false}

// ---------- layout and view ----------
// the logical arena is CB.W x CB.H tiles; on a wide screen it is drawn sideways with your side on the left
function layout(){if(!cv)return;const W=innerWidth,H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  const land=W/H>1.15;document.getElementById('cbplay').classList.toggle('land',land);
  const n=v=>typeof v==='number'&&isFinite(v)?v:0,hand=$('cbHandBox').getBoundingClientRect(),top=$('cbTop').getBoundingClientRect();
  let ax=6,ay=n(top.bottom)+4,aw=W-12,ah=H-ay-6;
  if(land){aw=(n(hand.left)||W*.66)-10-ax}else{ah=(n(hand.top)||H*.8)-6-ay}
  const tw=land?CB.H:CB.W,th=land?CB.W:CB.H,s=Math.max(4,Math.min(aw/tw,ah/th));
  view={land,s,ox:ax+(aw-tw*s)/2,oy:ay+(ah-th*s)/2,w:tw*s,h:th*s}}
// tile point -> screen point, and back
const P=(x,y)=>view.land?[view.ox+(CB.H-y)*view.s,view.oy+x*view.s]:[view.ox+x*view.s,view.oy+y*view.s];
const T=(sx,sy)=>view.land?[(sy-view.oy)/view.s,CB.H-(sx-view.ox)/view.s]:[(sx-view.ox)/view.s,(sy-view.oy)/view.s];
addEventListener('resize',()=>{if(S)layout()});

// ---------- input ----------
function canAt(x,y){if(!S||S.over)return false;const c=sel>=0&&CB.card(S.p[0].hand[sel]);
  if(c&&c.spell)return x>=.4&&x<=CB.W-.4&&y>=.4&&y<=CB.H-.4;return CB.canDeploy(S,0,x,y)}
function deployAt(sx,sy){if(sel<0||!S)return false;const[x,y]=T(sx,sy),c=CB.card(S.p[0].hand[sel]);if(!c)return false;
  if(!canAt(x,y)){banner={t:c.spell?'That spell misses the arena':'You can’t deploy there',s:c.spell?'Aim anywhere on the field':'Your half, or an enemy lane whose spire is down',T:1.1};return false}
  if(S.p[0].aether<c.cost){banner={t:'Not enough elixir',s:`${c.name} costs ${c.cost}`,T:1};return false}
  const u=CB.play(S,0,sel,x,y);if(u){sel=-1;return true}return false}
if(cv){
  cv.addEventListener('pointerdown',e=>{if(sel>=0&&deployAt(e.clientX,e.clientY))e.preventDefault()});
  cv.addEventListener('pointermove',e=>{if(sel>=0&&e.pointerType==='mouse')ghost={x:e.clientX,y:e.clientY}});
  cv.addEventListener('pointerleave',()=>{if(!drag)ghost=null});
}
function handDown(e){const b=e.target.closest('[data-i]');if(!b||!S)return;e.preventDefault();const i=+b.dataset.i;
  drag={i,id:e.pointerId,x0:e.clientX,y0:e.clientY,moved:false,wasSel:sel===i};sel=i;ghost=null;
  try{b.releasePointerCapture&&b.releasePointerCapture(e.pointerId)}catch(_){}}
addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;if(Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)>12)drag.moved=true;if(drag.moved)ghost={x:e.clientX,y:e.clientY}});
addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;
  if(d.moved){const r=cv.getBoundingClientRect(),over=document.elementFromPoint(e.clientX,e.clientY)===cv;if(over&&e.clientX>=r.left)deployAt(e.clientX,e.clientY);else if(!over)sel=-1;ghost=null}
  else if(d.wasSel)sel=-1});
addEventListener('pointercancel',()=>{drag=null;ghost=null});
addEventListener('keydown',e=>{if(!S||$('cbplay').hidden)return;const k=e.key;if(k>='1'&&k<='4')sel=+k-1;else if(k==='Escape')sel=-1});

// ---------- hud ----------
function hud(){if(!S)return;const Pl=S.p[0],t=Math.max(0,Math.ceil(S.time));
  $('cbTime').textContent=`${t/60|0}:${String(t%60).padStart(2,'0')}`;$('cbMode').textContent=S.ot?'Overtime':S.time<=60?'Elixir x2':'';
  $('cbCr0').textContent=Pl.crowns;$('cbCr1').textContent=S.p[1].crowns;
  const a=Pl.aether;$('cbAeN').textContent=Math.floor(a);$('cbAeF').style.width=(a/CB.MAXA*100)+'%';
  const sig=Pl.hand.join()+'|'+Pl.queue[0];
  if(sig!==handSig){handSig=sig;$('cbHand').innerHTML=Pl.hand.map((k,i)=>{const c=CB.card(k);return`<button class="cbh r-${rarity(c)}" type="button" data-i="${i}" style="--rc:${RC(c.role)}" aria-label="${esc(c.name)}, ${c.styleN||c.role}, ${c.cost} elixir"><span class="cbc-art">${art(c)}</span><i class="cbc-cost">${c.cost}</i>${roleMark(c)}<b>${esc(c.name)}</b></button>`}).join('');
    const n=CB.card(Pl.queue[0]);$('cbNext').innerHTML=n?`<small>Next</small><span class="cbc-art">${art(n)}</span>`:''}
  for(const b of $('cbHand').children){const i=+b.dataset.i,c=CB.card(Pl.hand[i]);b.classList.toggle('poor',!!c&&c.cost>a);b.classList.toggle('sel',i===sel)}}

// ---------- drawing ----------
const IMG={};
function sprite(c){if(!c)return null;const key=typeof c==='string'?c:c.key,src=c&&c.art;
  if(!src){const P=typeof heroArtReady==='function'&&heroArtReady('sprites',key);if(P)return P}
  const id=src||('sprite:'+key);let i=IMG[id];
  if(!i&&typeof Image==='function'){i=IMG[id]=new Image();i.decoding='async';i.onerror=()=>{i.bad=1};try{i.src=src||`assets/heroes/sprites/${key}.webp`}catch(e){}}
  return i&&i.complete&&i.naturalWidth>0&&!i.bad?i:null}
function circ(x,y,r){g.beginPath();g.arc(x,y,r,0,Math.PI*2)}
function draw(dt){if(!g||!view)return;const W=innerWidth,H=innerHeight,s=view.s,t=S.t;g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle='#0a0c10';g.fillRect(0,0,W,H);
  let sx=0,sy=0;if(shake>0){shake-=dt;sx=(Math.random()-.5)*8*shake;sy=(Math.random()-.5)*8*shake}g.translate(sx,sy);
  ground(t);
  if(sel>=0)zones();
  for(const z of S.zones){const[x,y]=P(z.x,z.y),a=Math.min(1,z.dur/.4);g.globalAlpha=.25*a;g.fillStyle=z.col;circ(x,y,z.r*s);g.fill();g.globalAlpha=.7*a;g.strokeStyle=z.col;g.lineWidth=2;g.setLineDash([6,5]);circ(x,y,z.r*s);g.stroke();g.setLineDash([]);g.globalAlpha=1}
  for(const f of S.fx)if(f.k==='mark'){const[x,y]=P(f.x,f.y),k=1-f.t/f.T;g.strokeStyle=f.col;g.globalAlpha=.8;g.lineWidth=2;circ(x,y,f.r*s);g.stroke();g.globalAlpha=.25;g.fillStyle=f.col;circ(x,y,f.r*s*k);g.fill();g.globalAlpha=1}
  const list=S.units.filter(u=>!u.dead||CB.isB(u)).slice().sort((a,b)=>(a.fly-b.fly)||(P(a.x,a.y)[1]-P(b.x,b.y)[1]));
  for(const u of list)if(!u.fly)shadow(u);
  for(const u of list)CB.isB(u)?building(u,t):unit(u,t);
  for(const p of S.proj){const[x,y]=P(p.x,p.y),[tx,ty]=P(p.tx,p.ty),dx=tx-x,dy=ty-y,m=Math.hypot(dx,dy)||1;
    g.strokeStyle=p.col;g.globalAlpha=.55;g.lineWidth=Math.max(2,s*(p.big?.16:.08));g.lineCap='round';g.beginPath();g.moveTo(x-dx/m*s*1.4,y-dy/m*s*1.4);g.lineTo(x,y);g.stroke();g.globalAlpha=1;
    g.fillStyle=p.col;g.shadowColor=p.col;g.shadowBlur=14;circ(x,y,Math.max(3,s*(p.big?.26:.16)));g.fill();g.shadowBlur=0}
  for(const q of sparks){q.t-=dt;q.x+=Math.cos(q.a)*q.v*dt*4;q.y+=Math.sin(q.a)*q.v*dt*4-dt*.4;const[x,y]=P(q.x,q.y);g.globalAlpha=Math.max(0,q.t*3);g.fillStyle=q.col;circ(x,y,Math.max(1.5,s*.12));g.fill();g.globalAlpha=1}
  sparks=sparks.filter(q=>q.t>0);
  effects(t);
  for(const q of pops){q.t-=dt;q.y-=dt*1.2;const[x,y]=P(q.x,q.y);g.globalAlpha=Math.min(1,q.t*2);g.font=`800 ${Math.max(11,s*.62)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(q.txt,x,y);g.fillStyle=q.col;g.fillText(q.txt,x,y);g.globalAlpha=1}
  pops=pops.filter(q=>q.t>0);
  if(sel>=0&&ghost)ghostCard();
  g.setTransform(dpr,0,0,dpr,0,0);
  if(banner){banner.T-=dt;if(banner.T<=0)banner=null;else{const a=Math.min(1,banner.T*2),cxm=view.ox+view.w/2,cym=view.oy+view.h*(view.land?.5:.42);g.globalAlpha=a;
    g.fillStyle='rgba(8,6,10,.72)';const bw=Math.min(view.w*.92,420),bh=banner.s?62:44;g.beginPath();g.roundRect?g.roundRect(cxm-bw/2,cym-bh/2,bw,bh,12):g.rect(cxm-bw/2,cym-bh/2,bw,bh);g.fill();
    g.textAlign='center';g.fillStyle='#ffe7ad';g.font='800 20px Cinzel,serif';g.fillText(banner.t,cxm,cym+(banner.s?-4:7));if(banner.s){g.fillStyle='#e2d4b8';g.font='600 14px "Barlow Condensed",sans-serif';g.fillText(banner.s,cxm,cym+18)}g.globalAlpha=1}}}
// the field: grass, lane paths, the river and its bridges (drawn in tile space, rotated with the view)
let fieldC=null,fieldKey='';
function ground(t){const s=view.s,key=[view.land,s,view.ox,view.oy].join();
  if(key!==fieldKey){fieldKey=key;fieldC=document.createElement('canvas');const w=view.w,h=view.h;fieldC.width=w*dpr;fieldC.height=h*dpr;const f=fieldC.getContext('2d');
    // tile space: on a wide screen the arena turns a quarter so your side sits on the left
    f.save();if(view.land)f.setTransform(0,s*dpr,-s*dpr,0,CB.H*s*dpr,0);else f.setTransform(s*dpr,0,0,s*dpr,0,0);
    const gr=f.createLinearGradient(0,0,0,CB.H);gr.addColorStop(0,'#2c3a24');gr.addColorStop(.5,'#3c5230');gr.addColorStop(1,'#2c3a24');f.fillStyle=gr;f.fillRect(0,0,CB.W,CB.H);
    for(let x=0;x<CB.W;x++)for(let y=0;y<CB.H;y++)if((x+y)%2){f.fillStyle='rgba(255,255,255,.025)';f.fillRect(x,y,1,1)}
    // your half is tinted blue, theirs red, very faintly
    f.fillStyle='rgba(79,168,255,.05)';f.fillRect(0,CB.RIV,CB.W,CB.H-CB.RIV);f.fillStyle='rgba(255,90,100,.05)';f.fillRect(0,0,CB.W,CB.RIV);
    // lane paths
    f.strokeStyle='rgba(150,120,80,.32)';f.lineCap='round';f.lineWidth=1.5;
    for(const bx of CB.BR){f.beginPath();f.moveTo(bx,2.5);f.lineTo(bx,CB.H-2.5);f.stroke()}
    f.beginPath();f.moveTo(CB.BR[0],3);f.quadraticCurveTo(CB.W/2,1,CB.BR[1],3);f.moveTo(CB.BR[0],CB.H-3);f.quadraticCurveTo(CB.W/2,CB.H-1,CB.BR[1],CB.H-3);f.stroke();
    // river
    const rv=f.createLinearGradient(0,CB.RIV-1,0,CB.RIV+1);rv.addColorStop(0,'#1d4f6e');rv.addColorStop(.5,'#2f7fa6');rv.addColorStop(1,'#1d4f6e');f.fillStyle=rv;f.fillRect(0,CB.RIV-1,CB.W,2);
    f.fillStyle='rgba(20,30,20,.45)';f.fillRect(0,CB.RIV-1.12,CB.W,.12);f.fillRect(0,CB.RIV+1,CB.W,.12);
    for(const bx of CB.BR){f.fillStyle='#6b4a2c';f.fillRect(bx-CB.BRW,CB.RIV-1.3,CB.BRW*2,2.6);f.fillStyle='#8a6440';for(let y=CB.RIV-1.25;y<CB.RIV+1.25;y+=.42)f.fillRect(bx-CB.BRW+.05,y,CB.BRW*2-.1,.3);
      f.fillStyle='#4a3220';f.fillRect(bx-CB.BRW-.12,CB.RIV-1.35,.14,2.7);f.fillRect(bx+CB.BRW-.02,CB.RIV-1.35,.14,2.7)}
    // a gold frame
    f.strokeStyle='rgba(230,197,106,.55)';f.lineWidth=.12;f.strokeRect(.06,.06,CB.W-.12,CB.H-.12);
    f.restore()}
  g.drawImage(fieldC,view.ox,view.oy,view.w,view.h);
  // ripples on the river
  g.strokeStyle='rgba(200,235,255,.18)';g.lineWidth=1;for(let i=0;i<9;i++){const x=((i*2.1+t*.6)%CB.W);if(CB.BR.some(bx=>Math.abs(x-bx)<CB.BRW+.35))continue;const[a,b]=P(x,CB.RIV-.3+(i%3)*.3),[c,d]=P(x+.7,CB.RIV-.3+(i%3)*.3);g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()}}
// where the selected card can go: a soft gold wash over the allowed tiles, red over the rest
function zones(){const spell=sel>=0&&CB.card(S.p[0].hand[sel]);if(spell&&spell.spell){const[a,b]=P(.3,.3),[c,d]=P(CB.W-.3,CB.H-.3);g.fillStyle='rgba(255,140,60,.14)';g.fillRect(Math.min(a,c),Math.min(b,d),Math.abs(c-a),Math.abs(d-b));return}
  for(let x=0;x<CB.W;x++)for(let y=0;y<CB.H;y++){const ok=CB.canDeploy(S,0,x+.5,y+.5);if(ok&&y>=CB.RIV+1)continue;
    const[a,b]=P(x,y),[c,d]=P(x+1,y+1);g.fillStyle=ok?'rgba(255,207,90,.16)':'rgba(120,10,20,.22)';g.fillRect(Math.min(a,c),Math.min(b,d),Math.abs(c-a),Math.abs(d-b))}
  // outline your own half
  const[a,b]=P(0,CB.RIV+1),[c,d]=P(CB.W,CB.H);g.strokeStyle='rgba(255,207,90,.6)';g.lineWidth=2;g.setLineDash([8,6]);g.strokeRect(Math.min(a,c)+1,Math.min(b,d)+1,Math.abs(c-a)-2,Math.abs(d-b)-2);g.setLineDash([])}
function ghostCard(){const c=CB.card(S.p[0].hand[sel]);if(!c)return;const[x,y]=T(ghost.x,ghost.y),ok=canAt(x,y)&&S.p[0].aether>=c.cost,[px,py]=P(x,y),s=view.s;
  g.globalAlpha=.55;g.fillStyle=ok?'rgba(255,207,90,.35)':'rgba(255,60,70,.35)';circ(px,py,(c.spell?1.6:c.r)*s*1.6);g.fill();g.globalAlpha=.6;const im=sprite(c);
  if(im){const h=c.r*s*4.2;g.drawImage(im,px-h/2,py-h*.82,h,h)}else{g.fillStyle=c.c1;circ(px,py,c.r*s);g.fill()}g.globalAlpha=1;
  if(c.ranged){g.strokeStyle='rgba(255,255,255,.25)';g.setLineDash([4,5]);circ(px,py,c.rng*s);g.stroke();g.setLineDash([])}}
function shadow(u){const[x,y]=P(u.x,u.y),s=view.s;g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.ellipse(x,y+u.r*s*.25,u.r*s*1.1,u.r*s*.5,0,0,Math.PI*2);g.fill()}
function bar(x,y,w,f,col){g.fillStyle='rgba(0,0,0,.65)';g.fillRect(x-w/2-1,y-1,w+2,5);g.fillStyle=col;g.fillRect(x-w/2,y,w*Math.max(0,f),3)}
function building(u,t){const[x,y]=P(u.x,u.y),s=view.s,r=u.r*s,sd=u.side,col=TEAM[sd];
  if(u.dead){g.fillStyle='rgba(60,50,40,.9)';circ(x,y,r*.9);g.fill();g.fillStyle='rgba(30,24,20,.9)';for(let i=0;i<5;i++){circ(x+Math.cos(i*1.3)*r*.5,y+Math.sin(i*1.9)*r*.4,r*.22);g.fill()}return}
  const keep=u.kind==='keep',hgt=r*(keep?1.25:1.5);
  // base
  g.fillStyle='#5a5246';circ(x,y,r);g.fill();g.strokeStyle='#2b2620';g.lineWidth=2;g.stroke();
  // tower body
  const bw=r*(keep?1.5:1.1),top=y-hgt;g.fillStyle=keep?'#8a8070':'#9a8f7c';g.fillRect(x-bw/2,top,bw,hgt);g.fillStyle='rgba(0,0,0,.18)';g.fillRect(x,top,bw/2,hgt);
  for(let i=0;i<4;i++){g.fillStyle='rgba(40,32,24,.35)';g.fillRect(x-bw/2,top+hgt*(i+1)/5,bw,1)}
  // crenels and roof in team colours
  g.fillStyle='#b5aa94';const n=keep?5:3;for(let i=0;i<n;i++)g.fillRect(x-bw/2+i*bw/(n-1)-bw*.09,top-r*.22,bw*.18,r*.24);
  g.fillStyle=col;g.fillRect(x-bw/2,top-r*.02,bw,r*.16);
  // banner
  g.strokeStyle='#3a2a18';g.lineWidth=2;g.beginPath();g.moveTo(x,top-r*.2);g.lineTo(x,top-r*(keep?1.1:.95));g.stroke();
  const wv=Math.sin(t*4+u.id)*r*.08;g.fillStyle=col;g.beginPath();g.moveTo(x,top-r*(keep?1.1:.95));g.lineTo(x+r*.55,top-r*(keep?.95:.8)+wv);g.lineTo(x,top-r*(keep?.78:.63));g.fill();
  if(keep){g.fillStyle='#ffcf5a';circ(x,top+hgt*.4,r*.2);g.fill();if(!u.active){g.fillStyle='rgba(255,255,255,.75)';g.font=`700 ${Math.max(10,r*.5)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.fillText('z z',x+r*.7,top-r*.3)}}
  // aim line while shooting
  if(u.target&&!u.target.dead&&u.cd>u.hit-.12){const[a,b]=P(u.target.x,u.target.y);g.strokeStyle=col;g.globalAlpha=.35;g.lineWidth=1.5;g.beginPath();g.moveTo(x,top);g.lineTo(a,b);g.stroke();g.globalAlpha=1}
  const f=u.hp/u.max;bar(x,top-r*(keep?1.35:1.2),r*2.1,f,col);
  if(f<1){g.font=`700 ${Math.max(10,s*.48)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.fillStyle='#fff';g.fillText(Math.ceil(u.hp),x,top-r*(keep?1.45:1.3)-2)}}
// which way a hero faces on screen: toward its target, else toward the enemy side (sprites face right)
function facing(u,x){const t=u.target&&!u.target.dead?u.target:null;if(t){const tx=P(t.x,t.y)[0];if(Math.abs(tx-x)>2)return tx>x?1:-1}
  return view.land?(u.side===0?1:-1):(u.face||1)}
function unit(u,t){const[x,y0]=P(u.x,u.y),s=view.s,c=u.c,col=TEAM[u.side],small=u.kind==='pet'||u.kind==='clone',face=facing(u,x);
  const lift=u.fly?.8*s+Math.sin(t*3+u.id)*2:0,bob=u.mv>0?Math.abs(Math.sin(t*12+u.id))*s*.08:0,y=y0-lift-bob;
  let a=1;if(u.dep>0)a=.35+.65*(1-u.dep);if(u.stealthT>0)a=u.side===0?.4:.18;g.globalAlpha=a;
  if(u.fly){g.fillStyle='rgba(0,0,0,.22)';g.beginPath();g.ellipse(x,y0+u.r*s*.25,u.r*s,u.r*s*.42,0,0,Math.PI*2);g.fill()}
  // team ring
  g.strokeStyle=col;g.lineWidth=Math.max(1.5,s*.08);g.beginPath();g.ellipse(x,y0-lift+u.r*s*.25,u.r*s*1.05,u.r*s*.48,0,0,Math.PI*2);g.stroke();
  if(u.sh>0){g.strokeStyle='rgba(160,220,255,.8)';g.lineWidth=2;circ(x,y-u.r*s*.9,u.r*s*1.35);g.stroke()}
  if(u.growT>0||u.rageT>0||u.hasteT>0){g.fillStyle=u.growT>0?'rgba(255,120,60,.25)':'rgba(255,220,120,.18)';circ(x,y-u.r*s*.9,u.r*s*1.5);g.fill()}
  const im=sprite(c),h=u.r*s*(small?3.4:u.r>.7?5.4:4.4)*(u.growT>0?1.3:1),lunge=u.atkA>0?Math.sin(Math.min(1,(.28-u.atkA)/.28)*Math.PI)*s*.52*face:0;
  if(im){g.save();g.translate(x+lunge,y);if(face<0)g.scale(-1,1);if(small){g.filter&&(g.filter=u.kind==='clone'?'grayscale(.6) brightness(.8)':'hue-rotate(40deg) brightness(1.1)')}
    g.drawImage(im,-h/2,-h*.86,h,h);g.filter&&(g.filter='none');g.restore()}
  else{const r=u.r*s;const grd=g.createRadialGradient(x+lunge,y-r,r*.2,x+lunge,y-r,r*1.4);grd.addColorStop(0,c.c1);grd.addColorStop(1,c.c2||'#1b140c');g.fillStyle=grd;g.beginPath();g.ellipse(x+lunge,y-r*.85,r*.9,r*1.15,0,0,7);g.fill()}
  if(u.hitT&&S.t-u.hitT<.14){g.save();g.globalCompositeOperation='lighter';g.fillStyle='rgba(255,244,220,.7)';circ(x+lunge,y-h*.42,h*.22);g.fill();g.restore()}
  if(u.castA>0){g.strokeStyle=c.c1;g.globalAlpha=a*Math.min(1,u.castA*3);g.lineWidth=3;circ(x,y-h*.35,h*.42*(1.2-u.castA));g.stroke()}
  if(u.stunT>0&&!u.dep){g.fillStyle='#ffe08a';for(let i=0;i<3;i++){const an=t*5+i*2.1;circ(x+Math.cos(an)*u.r*s*.7,y-h*.85+Math.sin(an)*u.r*s*.2,2);g.fill()}}
  g.globalAlpha=1;
  if(u.dep>0){g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(x,y0+u.r*s*.25,u.r*s*.6,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-u.dep));g.stroke()}
  if(u.hp<u.max||u.sh>0){bar(x,y-h*.92,Math.max(18,u.r*s*2.2),u.hp/u.max,col);if(u.sh>0){g.fillStyle='rgba(170,220,255,.9)';g.fillRect(x-Math.max(18,u.r*s*2.2)/2,y-h*.92-3,Math.max(18,u.r*s*2.2)*Math.min(1,u.sh/u.max),2)}}}
function effects(t){const s=view.s;let labels=0;
  for(const f of S.fx){const k=1-f.t/f.T,[x,y]=P(f.x,f.y);g.globalAlpha=Math.max(0,Math.min(1,f.t/f.T*1.4));
    switch(f.k){
      case'volley':case'lob':case'bonk':case'ordboom':if(typeof paintOrdLocal==='function'){g.save();g.translate(x,y);paintOrdLocal(g,f,f.t/f.T,s);g.restore()}break;
      case'boom':case'nova':case'ring':case'frost':g.strokeStyle=f.k==='frost'?'#bfe8ff':f.col||'#ffcf5a';g.lineWidth=f.k==='ring'?4:3;circ(x,y,f.r*s*(.4+.6*k));g.stroke();g.fillStyle=f.k==='frost'?'rgba(190,232,255,.25)':(f.col||'#ffcf5a')+'33';circ(x,y,f.r*s*(.4+.6*k));g.fill();break;
      case'heal':g.fillStyle='#7dffa8';for(let i=0;i<5;i++){const an=i*1.26+f.x,px=x+Math.cos(an)*f.r*s*.5,py=y-k*s*1.2+Math.sin(an)*f.r*s*.3;g.fillRect(px-1,py-4,2,8);g.fillRect(px-4,py-1,8,2)}break;
      case'shield':case'buff':g.strokeStyle=f.k==='shield'?'#a0dcff':f.col;g.lineWidth=2;circ(x,y-s*.5,f.r*s*(.6+.4*k));g.stroke();break;
      case'deploy':g.strokeStyle=f.col;g.lineWidth=3;circ(x,y,f.r*s*(.3+.9*k));g.stroke();break;
      case'die':g.fillStyle=f.col||'#fff';for(let i=0;i<14;i++){const an=i*.45;circ(x+Math.cos(an)*k*s*1.6,y-s*.5+Math.sin(an)*k*s*1.6,(3.2*(1-k)+1));g.fill()}g.fillStyle='#fff';circ(x,y-s*.4,s*(.55*(1-k)+.08));g.fill();break;
      case'fall':g.fillStyle='rgba(200,180,150,.55)';for(let i=0;i<16;i++){const an=i*.4;circ(x+Math.cos(an)*k*f.r*s*1.15,y+Math.sin(an)*k*f.r*s*.7,s*.55*(1-k)+2);g.fill()}g.strokeStyle='rgba(255,220,160,.7)';g.lineWidth=3;circ(x,y,f.r*s*(.3+.8*k));g.stroke();break;
      case'line':{const[a,b]=P(f.x+f.dx*f.len,f.y+f.dy*f.len);g.strokeStyle=f.col;g.lineWidth=Math.max(3,f.w*s*1.6*(1-k));g.lineCap='round';g.beginPath();g.moveTo(x,y-s*.4);g.lineTo(a,b-s*.4);g.stroke();break}
      case'fan':{const[a,b]=P(f.x+f.dx*f.len,f.y+f.dy*f.len),an=Math.atan2(b-y,a-x);g.fillStyle=f.col+'40';g.beginPath();g.moveTo(x,y);g.arc(x,y,f.len*s*Math.min(1,k*3),an-.45,an+.45);g.fill();break}
      case'arc':case'hook':{const[a,b]=P(f.x2,f.y2);g.strokeStyle=f.k==='hook'?'#d8c8a8':f.col;g.lineWidth=2;g.beginPath();g.moveTo(x,y-s*.5);
        if(f.k==='arc'){for(let i=1;i<5;i++)g.lineTo(x+(a-x)*i/5+(Math.random()-.5)*s*.5,y-s*.5+(b-y)*i/5+(Math.random()-.5)*s*.5)}g.lineTo(a,b-s*.5);g.stroke();break}
      case'dash':case'blink':{const[a,b]=P(f.x2,f.y2);g.strokeStyle=f.col;g.lineWidth=f.k==='dash'?5*(1-k)+1:2;g.setLineDash(f.k==='blink'?[3,5]:[]);g.beginPath();g.moveTo(x,y-s*.4);g.lineTo(a,b-s*.4);g.stroke();g.setLineDash([]);break}
      case'crit':g.fillStyle='#fff';g.font=`900 ${Math.max(12,s*.7)|0}px Cinzel,serif`;g.textAlign='center';g.fillText('!',x,y-s*(1.4+k));break;
      case'bolt':g.strokeStyle=f.col;g.lineWidth=3;g.beginPath();g.moveTo(x,y-s*5);for(let i=1;i<5;i++)g.lineTo(x+(Math.random()-.5)*s*.8,y-s*5+i*s);g.lineTo(x,y);g.stroke();break;
      case'charge':g.strokeStyle=f.col;g.lineWidth=2;circ(x,y-s*.6,s*(1.2-k));g.stroke();break;
      case'cast':case'fin':{if(!f.n||labels>3)break;const by=y-s*(f.k==='fin'?2.4:2.8)-k*s*.5-labels*s*.55;labels++;g.font=`800 ${Math.max(11,s*.45)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(0,0,0,.8)';g.strokeText(f.n,x,by);g.fillStyle=f.k==='fin'?'#ffe7ad':f.col;g.fillText(f.n,x,by);break}}
    g.globalAlpha=1}}

// ---------- the Mini games tile ----------
function featArt(){const box=$('cbFeatArt');if(!box)return;const pick=(CB.showcase?CB.showcase():[]).map(k=>CB.card(k)).filter(Boolean).slice(0,3);box.innerHTML=pick.map(c=>`<span class="cbf-c r-${rarity(c)}" style="--rc:${RC(c.role)}">${art(c)}<i class="cbc-cost">${c.cost}</i></span>`).join('')}
if($('cbOpen')){wire();featArt();const mb=document.querySelector('[data-go="mini"]');if(mb)mb.addEventListener('click',featArt)}
window.cardsOpen=openDeck;
// for server/test/cards.test.js: drive the screens without a browser
window.cardsUI={open:openDeck,start,stop,frame:dt=>S&&frame(dt),state:()=>S,deck:()=>deck.slice(),select:i=>{sel=i},deployAt,view:()=>view,P:(x,y)=>P(x,y)};
})();
