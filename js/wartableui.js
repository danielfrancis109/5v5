// ===== Ascent Arena — War Table: setup screen, table drawing and touch input =====
// The rules live in js/wartable.js (WT). This file:
//  - adds the War Table tile to the Mini games screen and the #wt (setup) and #wtplay (table) screens to ui.js's screen list
//  - draws the table on a canvas: your half at the bottom, the rival's half on top, and your bench of 8 under it
//  - tap a shop card to buy; tap a hero, then a square or bench slot, to move it; or drag it there
//  - drag a hero onto the shop to sell it, or tap it and press Sell
// Wrapped in a function so none of its names leak into the game's shared global scope.
(()=>{
const $=id=>document.getElementById(id);
const store=window.uiStore||{get(k,d){try{const v=localStorage.getItem('aa_'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('aa_'+k,JSON.stringify(v))}catch(e){}}};
const esc=window.uiEsc||(s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));
const showScreen=id=>window.uiShow?window.uiShow(id):null;
if(window.SCREENS)for(const s of['wt','wtplay'])if(!window.SCREENS.includes(s))window.SCREENS.push(s);
const RC=r=>(typeof ROLE!=='undefined'&&ROLE[r]?ROLE[r].c:'#ffcf5a');
const COSTC=['#888','#b9b4a8','#5fc46a','#4fa8ff','#c46cff','#ffcf5a'];
const TEAM=['#4fa8ff','#ff5a64'];
const snd=(k,g)=>{try{if(typeof Snd!=='undefined')Snd.play(k,g)}catch(e){}};
const portraitImg=k=>{const d=WT.def(k);if(!d)return'';return d.art?`<img alt="" src="${esc(d.art)}">`:`<img alt="" src="assets/heroes/portraits/${esc(k)}.webp" loading="lazy">`};

// ---------- setup screen ----------
let size=store.get('wtn',4),level=store.get('wtlv','normal');
function openSetup(){showScreen('wt');
  $('wtSize').innerHTML=[4,8].map(n=>`<button type="button" data-n="${n}" aria-pressed="${n===size}">${n} commanders</button>`).join('');
  $('wtLv').innerHTML=['easy','normal','hard'].map(l=>`<button type="button" data-l="${l}" aria-pressed="${l===level}">${l[0].toUpperCase()+l.slice(1)} AI</button>`).join('');
  const r=store.get('wtrec',{games:0,wins:0,top:0,best:0});
  $('wtRec').textContent=r.games?`${r.games} played · ${r.wins} won · best place ${r.best||'-'} · top half ${r.top} times`:'No games played yet.'}
function wireSetup(){
  $('wtSize').onclick=e=>{const b=e.target.closest('[data-n]');if(!b)return;size=+b.dataset.n;store.set('wtn',size);for(const x of $('wtSize').children)x.setAttribute('aria-pressed',x===b)};
  $('wtLv').onclick=e=>{const b=e.target.closest('[data-l]');if(!b)return;level=b.dataset.l;store.set('wtlv',level);for(const x of $('wtLv').children)x.setAttribute('aria-pressed',x===b)};
  $('wtGo').onclick=()=>start();
  $('wtOpen').onclick=openSetup}

// ---------- a game ----------
// G is the game; me is your commander; sel is the hero you tapped; B is the fight on screen
let dockSz='',G=null,me=null,sel=null,drag=null,raf=0,last=0,view=null,pops=[],banner=null,fightWait=0,speed=1,shopSig='',infoSig='';
const cv=$('wtc'),g=cv?cv.getContext('2d'):null,dpr=Math.min(2,window.devicePixelRatio||1);
function start(n,lv,seed){try{if(typeof Snd!=='undefined')Snd.init()}catch(e){}
  G=WT.newGame({n:n||size,level:lv||level,human:true,seed:seed||((Date.now()%1e9)||7)});me=G.players.find(p=>p.human);
  sel=null;drag=null;pops=[];banner=null;speed=1;shopSig='';infoSig='';
  showScreen('wtplay');$('wtOver').hidden=true;showPick();layout();cancelAnimationFrame(raf);last=0;raf=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(raf);raf=0;G=null}
function quit(){stop();showScreen('mini');if(typeof window.renderMini==='function')window.renderMini()}
// the opening pick: two of five 1-cost heroes
let picks=[];
function showPick(){const box=$('wtPick');if(!me||!me.offer){box.hidden=true;return}picks=[];box.hidden=false;renderPick()}
function renderPick(){const box=$('wtPick');
  box.innerHTML=`<div class="wtmodal"><h2>Choose two heroes to start</h2><p class="cbmeta">They stand on your table for the first round. More come from the shop.</p>
  <div class="wtoffer">${me.offer.map((k,i)=>card(k,`data-o="${i}" aria-pressed="${picks.includes(i)}"`)).join('')}</div>
  <button class="cta" type="button" id="wtPickGo" ${picks.length===2?'':'disabled'}>Start</button></div>`}
function pickStarters(keys){if(!G||!me.offer)return;WT.startGame(G,keys);$('wtPick').hidden=true;banner={t:'Round 1 · Jungle camp',s:'Buy heroes, place them, then press Fight',T:2.6};hud()}
function card(k,attr){const d=WT.def(k);if(!d)return`<span class="wtcard empty"></span>`;
  return`<button class="wtcard" type="button" ${attr||''} style="--rc:${RC(d.role)};--cc:${COSTC[d.cost]};--ec:${WT.EL_COL[d.el]||'#999'}" aria-label="${esc(d.name)}, ${d.role}, ${d.el}, costs ${d.cost} gold">
  <span class="wtc-art">${portraitImg(k)}</span><i class="wtc-cost">${d.cost}</i><span class="wtc-name"><b>${esc(d.name)}</b><small>${d.role} · ${d.el}</small></span></button>`}

// ---------- the loop ----------
function loop(ts){if(!G||$('wtplay').hidden){raf=0;return}const dt=Math.min(.05,(ts-last)/1000||0);last=ts;frame(dt);raf=requestAnimationFrame(loop)}
function frame(dt){if(!G)return;
  if(G.phase==='fight'&&G.mine){const B=G.mine.B;
    if(!B.over){const n=Math.max(1,Math.round(dt*speed/WT.DT));for(let i=0;i<n&&!B.over;i++)WT.step(B,WT.DT)}
    else{fightWait-=dt;if(fightWait<=0)finishRound()}
    events(B)}
  else if(G.phase==='fight')finishRound();
  hud();const dk=$('wtDock'),sz=dk?dk.offsetWidth+'x'+dk.offsetHeight:'';if(sz!==dockSz){dockSz=sz;layout()}draw(dt)}
function fight(){if(!G||G.phase!=='plan'||me.offer)return false;sel=null;drag=null;
  const f=WT.beginFight(G);fightWait=1.1;speed=1;
  if(f){const B=f.B,opp=f.camp?null:G.players[mineSide()===0?f.b:f.a];banner={t:f.camp?'Jungle camp':'Against '+(opp?opp.name:'a rival'),s:f.ghost&&mineSide()===1?'They fight a copy of your table':'',T:1.6};snd('cast',.1);void B}
  hud();return true}
function finishRound(){const r=G.round,res=WT.endRound(G);if(!res)return;
  const lr=me.lastResult;sel=null;
  if(G.over){over();return}
  if(lr)banner={t:lr.won?(lr.camp?'Camp cleared':'Victory'):(lr.camp?'The camp held':'Defeat'),s:lr.won?(lr.camp?'+2 gold'+(r>=9?' and a hero':''):'+1 gold · streak '+Math.max(0,me.streak)):`-${lr.dmg} health`,T:2.2};
  snd(lr&&lr.won?'gold':'death',.1);
  if(WT.isCampRound(G.round))banner.s+=` · Round ${G.round} is a jungle camp`}
// which side of the fight on screen is yours (you are drawn at the bottom either way)
function mineSide(){const f=G&&G.mine;return f&&!f.camp&&G.players[f.b]&&G.players[f.b].human&&!G.players[f.a].human?1:0}
function over(){const p=me,rec=store.get('wtrec',{games:0,wins:0,top:0,best:0});rec.games++;if(p.place===1)rec.wins++;if(p.place<=G.n/2)rec.top++;rec.best=rec.best?Math.min(rec.best,p.place):p.place;store.set('wtrec',rec);
  snd(p.place===1?'kill':'death');const ord=n=>n+(n===1?'st':n===2?'nd':n===3?'rd':'th');
  $('wtOT').textContent=p.place===1?'You win the table':`${ord(p.place)} place`;
  const win=G.players.find(q=>q.place===1);
  $('wtOP').textContent=`${p.place===1?'Every rival is out.':`${win?win.name:'A rival'} won the table.`} You lasted ${G.log.filter(l=>l.k==='round').length} rounds and reached level ${p.lvl}.`;
  $('wtOver').hidden=false}

// ---------- events from the fight on screen ----------
function events(B){const mine=mineSide();for(const e of WT.drain(B)){
  if(e.k==='hit'&&e.a>0){const u=B.units.find(q=>q.id===e.id);if(u)pops.push({x:e.x,y:e.y,t:.7,txt:e.a,col:e.crit?'#ffcf5a':e.sk?'#c9a6ff':u.side===mine?'#ffb0b8':'#fff'})}
  else if(e.k==='heal')pops.push({x:e.x,y:e.y,t:.7,txt:'+'+e.a,col:'#7dffa0'});
  else if(e.k==='cast')snd('cast',.05);
  else if(e.k==='die')snd('death',.06)}
  if(pops.length>60)pops.splice(0,pops.length-60)}

// ---------- layout: the table is 7 x 8 squares plus a bench row ----------
const BENCH_Y=WT.ROWS*2+.25,BENCH_H=1.1,BW=WT.COLS/WT.BENCH;
function layout(){if(!cv)return;const W=innerWidth,H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  const land=W/H>1.15;$('wtplay').classList.toggle('land',land);
  const n=v=>typeof v==='number'&&isFinite(v)?v:0,top=$('wtTop').getBoundingClientRect(),dock=$('wtDock').getBoundingClientRect(),side=$('wtSide').getBoundingClientRect();
  let ax=8,ay=n(top.bottom)+4,aw=W-16,ah=H-ay-6;
  if(land){aw=(n(dock.left)||W*.66)-12-ax;if(n(side.right)>0){ax=n(side.right)+6;aw=(n(dock.left)||W*.66)-6-ax}}else ah=(n(dock.top)||H*.7)-6-ay;
  const tw=WT.COLS,th=BENCH_Y+BENCH_H+.1,s=Math.max(8,Math.min(aw/tw,ah/th));
  view={land,s,ox:ax+(aw-tw*s)/2,oy:ay+(ah-th*s)/2,w:tw*s,h:th*s}}
addEventListener('resize',()=>{if(G)layout()});
// table point (in squares) -> screen point. You always stand at the bottom.
const P=(x,y)=>[view.ox+x*view.s,view.oy+y*view.s];
const T=(sx,sy)=>[(sx-view.ox)/view.s,(sy-view.oy)/view.s];
// where a fight's unit is drawn: when you are side 1 the fight is turned round
function fpos(u){return mineSide()===1?[WT.COLS-u.x,WT.ROWS*2-u.y]:[u.x,u.y]}
// what sits under a screen point: one of your squares, a bench slot, or nothing
function spotAt(sx,sy){if(!view)return null;const[x,y]=T(sx,sy);
  if(x>=0&&x<WT.COLS&&y>=WT.ROWS&&y<WT.ROWS*2)return{c:x|0,r:(y-WT.ROWS)|0};
  if(y>=BENCH_Y&&y<BENCH_Y+BENCH_H&&x>=0&&x<WT.COLS)return{bench:Math.min(WT.BENCH-1,x/BW|0)};
  return null}
function unitAt(spot){if(!spot||!me)return null;if(spot.bench!=null)return me.bench[spot.bench]||null;return me.board.find(u=>u.c===spot.c&&u.r===spot.r)||null}
const unitXY=u=>{const bi=me.bench.indexOf(u);return bi>=0?[(bi+.5)*BW,BENCH_Y+BENCH_H*.72]:[u.c+.5,WT.ROWS+u.r+.78]};

// ---------- input ----------
function planning(){return G&&G.phase==='plan'&&!me.offer&&me.alive}
function say(t,s){banner={t,s:s||'',T:1.3}}
function tapSpot(spot){if(!G||!spot)return false;const u=unitAt(spot);
  if(sel&&WT.findUnit(me,sel)){if(u&&u.id===sel){sel=null;return true}
    if(!planning()){sel=u?u.id:null;return true}
    if(spot.bench==null&&!u&&me.bench.some(b=>b&&b.id===sel)&&me.board.length>=me.lvl){say('Your table is full',`Level ${me.lvl} holds ${me.lvl} heroes. Buy XP to raise it.`);return false}
    const ok=WT.move(G,me,sel,spot);if(ok){snd('slash',.05);sel=null}return ok}
  sel=u?u.id:null;return true}
function sellSel(){if(!planning()||!sel)return 0;const u=WT.findUnit(me,sel);if(!u)return 0;const v=WT.sell(G,me,sel);if(v){snd('gold',.08);say(`Sold ${WT.def(u.key).name}`,`+${v} gold`)}sel=null;return v}
function buyAt(i){if(!planning())return null;const k=me.shop[i];if(!k)return null;const d=WT.def(k);
  if(me.gold<d.cost){say('Not enough gold',`${d.name} costs ${d.cost}`);return null}
  const before=WT.allUnits(me).filter(u=>u.key===k).length,u=WT.buy(G,me,i);
  if(!u){say('Your bench is full','Sell a hero or move one onto the table');return null}
  const st=WT.findUnit(me,u.id)||WT.allUnits(me).find(q=>q.key===k&&q.fresh);
  if(st&&st.star>1){st.fresh=0;say(`${d.name} is now ${'★'.repeat(st.star)}`,'Three copies joined into one stronger hero');snd('kill',.1)}else snd('gold',.05);void before;
  return u}
if(cv){
  cv.addEventListener('pointerdown',e=>{if(!G)return;const spot=spotAt(e.clientX,e.clientY),u=unitAt(spot);
    if(u&&planning()){drag={id:u.id,pid:e.pointerId,x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY,moved:false,spot}}
    else tapSpot(spot);e.preventDefault()});
}
addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.pid)return;drag.x=e.clientX;drag.y=e.clientY;if(Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)>10)drag.moved=true});
addEventListener('pointerup',e=>{if(!drag||e.pointerId!==drag.pid)return;const d=drag;drag=null;
  if(!d.moved){tapSpot(d.spot);return}
  const el=document.elementFromPoint(e.clientX,e.clientY);
  if(el&&el.closest&&el.closest('#wtDock')){sel=d.id;sellSel();return}
  const to=spotAt(e.clientX,e.clientY);if(to){sel=d.id;if(!tapSpot(to))sel=null}});
addEventListener('pointercancel',()=>{drag=null});
addEventListener('keydown',e=>{if(!G||$('wtplay').hidden)return;const k=e.key.toLowerCase();
  if(k==='d'&&planning())WT.reroll(G,me);else if(k==='f'&&planning())WT.buyXp(G,me);else if(k==='e')sellSel();
  else if(k===' '){e.preventDefault();if(planning())fight();else if(G.phase==='fight')speed=speed>1?1:6}
  else if(k>='1'&&k<='5')buyAt(+k-1);else if(k==='escape')sel=null});
function wirePlay(){
  $('wtShop').onclick=e=>{const b=e.target.closest('[data-s]');if(b)buyAt(+b.dataset.s)};
  $('wtReroll').onclick=()=>{if(planning()&&!WT.reroll(G,me))say('Not enough gold','A new shop costs 2')};
  $('wtXp').onclick=()=>{if(planning()&&!WT.buyXp(G,me))say(me.lvl>=WT.MAXLV?'Top level':'Not enough gold',me.lvl>=WT.MAXLV?'':'4 XP costs 4 gold')};
  $('wtLock').onclick=()=>{if(planning())WT.lock(G,me)};
  $('wtFight').onclick=()=>{if(planning())fight();else if(G&&G.phase==='fight')speed=speed>1?1:6};
  $('wtExit').onclick=()=>quit();$('wtAgain').onclick=()=>start();$('wtBack').onclick=()=>{stop();openSetup()};
  $('wtInfo').onclick=e=>{if(e.target.closest('#wtSell'))sellSel();else if(e.target.closest('#wtClose'))sel=null};
  $('wtPick').onclick=e=>{const b=e.target.closest('[data-o]');if(b){const i=+b.dataset.o;picks=picks.includes(i)?picks.filter(x=>x!==i):picks.concat(i).slice(-2);renderPick();return}
    if(e.target.closest('#wtPickGo')&&picks.length===2)pickStarters(picks.map(i=>me.offer[i]))};
  $('wtTraitsB').onclick=()=>$('wtplay').classList.toggle('showside')}

// ---------- the panels around the table ----------
function hud(){if(!G||!me)return;const plan=planning();
  $('wtRound').textContent=`Round ${G.round}${WT.isCampRound(G.round)?' · Camp':''}`;
  $('wtHp').textContent=Math.max(0,me.hp);$('wtGold').textContent=me.gold;
  const need=WT.XPN[me.lvl];$('wtLvl').textContent=`Level ${me.lvl}`;$('wtXpF').style.width=(need?me.xp/need*100:100)+'%';
  $('wtCount').textContent=`${me.board.length}/${me.lvl} on the table`;
  $('wtIncome').textContent=plan?`Next round +${WT.BASE(G.round+1)+WT.interest(me.gold)+WT.streakGold(me.streak)} gold`:'';
  $('wtReroll').disabled=!plan||me.gold<WT.REROLL;$('wtXp').disabled=!plan||me.gold<WT.XP_COST||me.lvl>=WT.MAXLV;
  $('wtLock').setAttribute('aria-pressed',!!me.locked);$('wtLock').disabled=!plan;
  $('wtFight').textContent=plan?'Fight':G.phase==='fight'?(speed>1?'Normal speed':'Skip ahead'):'Fight';$('wtFight').disabled=!(plan||G.phase==='fight');
  const sig=me.shop.join()+'|'+me.gold+'|'+plan+'|'+(drag&&drag.moved?1:0);
  if(sig!==shopSig){shopSig=sig;
    $('wtShop').innerHTML=me.shop.map((k,i)=>k?card(k,`data-s="${i}" ${me.gold<WT.def(k).cost||!plan?'aria-disabled="true"':''}`):'<span class="wtcard empty"></span>').join('');
    $('wtDock').classList.toggle('sell',!!(drag&&drag.moved))}
  if(drag&&drag.moved){const u=WT.findUnit(me,drag.id);$('wtSellHint').textContent=u?`Drop here to sell for ${WT.sellValue(u)} gold`:''}
  // traits from your table
  const tr=WT.traits(me.board),rows=Object.entries(tr).sort((a,b)=>b[1].tier-a[1].tier||b[1].n-a[1].n);
  const tsig=JSON.stringify(rows.map(([t,v])=>[t,v.n]));
  if($('wtTraits').dataset.sig!==tsig){$('wtTraits').dataset.sig=tsig;
    $('wtTraits').innerHTML=rows.length?rows.map(([t,v])=>`<li class="${v.tier?'on':''}" style="--tc:${WT.EL_COL[t]||RC(t)}"><b>${t}</b><span>${v.n}/${v.next||WT.TIERS[v.tier-1]}</span><small>${esc(v.tier?WT.traitText(t,v.tier):'At 2: '+WT.traitText(t,1))}</small></li>`).join(''):'<li><small>Two different heroes that share a role or an element switch on a bonus.</small></li>'}
  // commanders' health
  const psig=G.players.map(p=>p.hp+'/'+p.alive).join();
  if($('wtPlayers').dataset.sig!==psig){$('wtPlayers').dataset.sig=psig;
    $('wtPlayers').innerHTML=G.players.slice().sort((a,b)=>(b.alive-a.alive)||b.hp-a.hp).map(p=>`<li class="${p.human?'me':''} ${p.alive?'':'out'}"><b>${esc(p.name)}</b><span><i style="width:${Math.max(0,p.hp)}%"></i></span><small>${p.alive?Math.max(0,p.hp):ordinal(p.place)}</small></li>`).join('')}
  info()}
const ordinal=n=>n+(n===1?'st':n===2?'nd':n===3?'rd':'th');
function info(){const box=$('wtInfo'),u=sel&&me?WT.findUnit(me,sel):null;const sig=u?u.id+'.'+u.star+'.'+planning():'';if(sig===infoSig)return;infoSig=sig;
  if(!u){box.hidden=true;box.innerHTML='';return}const d=WT.def(u.key),s=WT.stats(u.key,u.star);box.hidden=false;
  box.innerHTML=`<div class="wti" style="--rc:${RC(d.role)}"><span class="wtc-art">${portraitImg(u.key)}</span><div><b>${esc(d.name)} ${'★'.repeat(u.star)}</b><small>${d.role} · ${d.el} · ${d.cost} gold</small>
  <p>Health ${Math.round(s.hp)} · Damage ${Math.round(s.ad)} · ${s.rng>2?'Ranged':'Melee'}</p><p><b>${esc(d.skill.n)}</b>: ${esc(d.skill.d)}</p></div>
  <div class="wtib">${planning()?`<button class="back" type="button" id="wtSell">Sell for ${WT.sellValue(u)}</button>`:''}<button class="back" type="button" id="wtClose">Close</button></div></div>`}

// ---------- drawing ----------
const IMG={};
function sprite(key,src){if(!src){const H=typeof heroArtReady==='function'&&heroArtReady('sprites',key);if(H)return H}
  const id=src||('sprite:'+key);let i=IMG[id];
  if(!i&&typeof Image==='function'){i=IMG[id]=new Image();i.decoding='async';i.onerror=()=>{i.bad=1};try{i.src=src||`assets/heroes/sprites/${key}.webp`}catch(e){}}
  return i&&i.complete&&i.naturalWidth>0&&!i.bad?i:null}
function circ(x,y,r){g.beginPath();g.arc(x,y,r,0,Math.PI*2)}
function rrect(x,y,w,h,r){g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h)}
function draw(dt){if(!g||!view)return;const W=innerWidth,H=innerHeight,s=view.s;g.setTransform(dpr,0,0,dpr,0,0);
  g.fillStyle='#0b0a0c';g.fillRect(0,0,W,H);
  table();
  const B=G.phase==='fight'&&G.mine?G.mine.B:null;
  if(B)fightLayer(B,dt);else planLayer();
  bench();
  for(const q of pops){q.t-=dt;q.y-=dt*1.1;const[a,b]=P(q.x,q.y-.9);g.globalAlpha=Math.min(1,q.t*2.2);g.font=`800 ${Math.max(11,s*.34)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(0,0,0,.75)';g.strokeText(q.txt,a,b);g.fillStyle=q.col;g.fillText(q.txt,a,b);g.globalAlpha=1}
  pops=pops.filter(q=>q.t>0);
  if(drag&&drag.moved){const u=WT.findUnit(me,drag.id);if(u){g.globalAlpha=.85;hero(u.key,u.star,drag.x,drag.y+s*.35,s,0,{ring:TEAM[0]});g.globalAlpha=1}}
  if(banner){banner.T-=dt;if(banner.T<=0)banner=null;else{const a=Math.min(1,banner.T*2),cx=view.ox+view.w/2,cy=view.oy+view.s*WT.ROWS;g.globalAlpha=a;
    const bw=Math.min(view.w*.96,440),bh=banner.s?60:42;g.fillStyle='rgba(8,6,10,.8)';rrect(cx-bw/2,cy-bh/2,bw,bh,12);g.fill();
    g.textAlign='center';g.fillStyle='#ffe7ad';g.font='800 19px Cinzel,serif';g.fillText(banner.t,cx,cy+(banner.s?-4:7));
    if(banner.s){g.fillStyle='#e2d4b8';g.font='600 14px "Barlow Condensed",sans-serif';g.fillText(banner.s,cx,cy+18)}g.globalAlpha=1}}}
function table(){const s=view.s;
  for(let r=0;r<WT.ROWS*2;r++)for(let c=0;c<WT.COLS;c++){const[x,y]=P(c,r),mine=r>=WT.ROWS;
    g.fillStyle=(r+c)%2?(mine?'#24303e':'#3a2626'):(mine?'#1d2733':'#2f1f20');g.fillRect(x+1,y+1,s-2,s-2)}
  const[mx,my]=P(0,WT.ROWS);g.strokeStyle='rgba(255,207,90,.35)';g.lineWidth=2;g.beginPath();g.moveTo(mx,my);g.lineTo(mx+view.w,my);g.stroke();
  g.strokeStyle='rgba(214,176,96,.4)';g.lineWidth=1.5;g.strokeRect(view.ox,view.oy,view.w,WT.ROWS*2*s)}
function planLayer(){const s=view.s,plan=planning();
  // where the selected hero could go
  if(plan&&sel){const room=me.board.length<me.lvl||me.board.some(u=>u.id===sel);g.fillStyle='rgba(255,207,90,.12)';
    for(let r=0;r<WT.ROWS;r++)for(let c=0;c<WT.COLS;c++){const taken=me.board.some(u=>u.c===c&&u.r===r);if(!taken&&!room)continue;const[x,y]=P(c,WT.ROWS+r);g.fillRect(x+3,y+3,s-6,s-6)}}
  const[tx,ty]=P(WT.COLS/2,WT.ROWS/2);g.textAlign='center';g.fillStyle='rgba(255,231,173,.35)';g.font=`700 ${Math.max(12,s*.3)|0}px Cinzel,serif`;
  g.fillText(WT.isCampRound(G.round)?'A jungle camp waits here':'Your rival sets up here',tx,ty);
  const list=me.board.slice().sort((a,b)=>a.r-b.r);
  for(const u of list){if(drag&&drag.moved&&drag.id===u.id)continue;const[x,y]=P(u.c+.5,WT.ROWS+u.r+.78);hero(u.key,u.star,x,y,s,0,{ring:TEAM[0],sel:u.id===sel})}}
function bench(){const s=view.s,[bx,by]=P(0,BENCH_Y);g.fillStyle='rgba(30,24,18,.85)';rrect(bx,by,view.w,BENCH_H*s,10);g.fill();g.strokeStyle='rgba(214,176,96,.35)';g.lineWidth=1;g.stroke();
  for(let i=0;i<WT.BENCH;i++){const[x]=P(i*BW,0);g.strokeStyle='rgba(214,176,96,.18)';g.strokeRect(x+3,by+3,BW*s-6,BENCH_H*s-6);
    const u=me.bench[i];if(!u||(drag&&drag.moved&&drag.id===u.id))continue;const[hx,hy]=P((i+.5)*BW,BENCH_Y+BENCH_H*.86);hero(u.key,u.star,hx,hy,s*.82,0,{ring:TEAM[0],sel:u.id===sel})}}
// one hero standing at screen point x,y (its feet), size s
function hero(key,star,x,y,s,face,o){o=o||{};const d=WT.def(key),img=sprite(key,d&&d.art),sz=s*(o.small?.75:1.15);
  g.fillStyle='rgba(0,0,0,.35)';g.beginPath();g.ellipse(x,y,sz*.3,sz*.1,0,0,7);g.fill();
  g.strokeStyle=o.ring||'#fff';g.lineWidth=o.sel?3.5:2;g.globalAlpha=o.sel?1:.8;g.beginPath();g.ellipse(x,y,sz*.32,sz*.12,0,0,7);g.stroke();g.globalAlpha=1;
  if(img){g.save();g.translate(x,y);if(face<0)g.scale(-1,1);g.drawImage(img,-sz/2,-sz*.82,sz,sz);g.restore()}
  else{g.fillStyle=d?d.c1:'#999';circ(x,y-sz*.3,sz*.24);g.fill();g.fillStyle='#fff';g.font=`800 ${sz*.22|0}px sans-serif`;g.textAlign='center';g.fillText(d?d.name[0]:'?',x,y-sz*.24)}
  if(star>1){g.fillStyle='#ffcf5a';g.font=`900 ${Math.max(10,s*.22)|0}px sans-serif`;g.textAlign='center';g.strokeStyle='rgba(0,0,0,.7)';g.lineWidth=3;const t='★'.repeat(star);g.strokeText(t,x,y-sz*.86);g.fillText(t,x,y-sz*.86)}
  if(d&&!d.creep&&!o.noCost){g.fillStyle=COSTC[d.cost];circ(x+sz*.3,y-sz*.06,Math.max(3,s*.07));g.fill()}}
function fightLayer(B,dt){const s=view.s,mine=mineSide();
  const list=B.units.filter(u=>!u.dead).slice().sort((a,b)=>fpos(a)[1]-fpos(b)[1]);
  for(const u of list){const[fx,fy]=fpos(u),[x,y]=P(fx,fy+.28),face=(mine===1?-u.face:u.face);
    hero(u.key,u.star,x,y,s*(u.small?.7:1),face,{ring:TEAM[u.side===mine?0:1],noCost:1,small:u.small});
    if(u.stunT>0){g.fillStyle='#ffe07a';g.font=`700 ${s*.26|0}px sans-serif`;g.textAlign='center';g.fillText('✦',x,y-s*1.05)}
    if(u.sh>0){g.strokeStyle='rgba(200,230,255,.8)';g.lineWidth=2;circ(x,y-s*.4,s*.46);g.stroke()}
    if(u.stealthT>0){g.fillStyle='rgba(10,10,20,.5)';circ(x,y-s*.4,s*.4);g.fill()}
    // health and mana
    const bw=s*.78,bx=x-bw/2,by=y-s*1.0;g.fillStyle='rgba(0,0,0,.65)';g.fillRect(bx-1,by-1,bw+2,7);
    g.fillStyle=u.side===mine?'#5fd36e':'#ff5a64';g.fillRect(bx,by,bw*Math.max(0,u.hp/u.max),4);
    if(u.sh>0){g.fillStyle='#e6f2ff';g.fillRect(bx,by,Math.min(bw,bw*u.sh/u.max),2)}
    if(u.maxMana<900){g.fillStyle='#5aa8ff';g.fillRect(bx,by+4,bw*Math.min(1,u.mana/u.maxMana),2)}}
  for(const p of B.proj){const[ax,ay]=fpos(p),[x,y]=P(ax,ay);g.fillStyle=p.col||'#fff';g.shadowColor=p.col||'#fff';g.shadowBlur=10;circ(x,y,Math.max(2.5,s*(p.big?.12:.07)));g.fill();g.shadowBlur=0}
  for(const f of B.fx){const[ax,ay]=fpos(f),[x,y]=P(ax,ay),k=Math.max(0,f.t/f.T),col=f.col||'#fff';g.globalAlpha=k;g.strokeStyle=col;g.fillStyle=col;g.lineWidth=2.5;
    if(f.k==='boom'||f.k==='heal'||f.k==='shield'||f.k==='ring'||f.k==='buff'||f.k==='deploy'){circ(x,y,(f.r||1)*s*(1.1-k*.4));g.stroke();g.globalAlpha=k*.25;g.fill()}
    else if(f.k==='line'){const dx=mine===1?-f.dx:f.dx,dy=mine===1?-f.dy:f.dy;g.lineWidth=s*.25;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx*f.len*s,y+dy*f.len*s);g.stroke()}
    else if(f.k==='bolt'){g.beginPath();g.moveTo(x,y-s*2);g.lineTo(x+s*.15,y-s);g.lineTo(x-s*.1,y-s*.8);g.lineTo(x,y);g.stroke()}
    else if(f.k==='arc'||f.k==='dash'||f.k==='blink'){const[bx2,by2]=fpos({x:f.x2,y:f.y2}),[x2,y2]=P(bx2,by2);g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
    else if(f.k==='cast'){g.font=`700 ${Math.max(11,s*.24)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.fillText(f.n||'',x,y-s*1.2-(1-k)*s*.4)}
    else if(f.k==='fin'){circ(x,y-s*.4,s*.5*(1.2-k));g.stroke()}
    else if(f.k==='die'){circ(x,y,s*.5*(1.3-k));g.stroke()}
    g.globalAlpha=1;f.t-=dt}
  B.fx=B.fx.filter(f=>f.t>0)}

// ---------- the Mini games tile ----------
function featArt(){const box=$('wtFeatArt');if(!box||typeof WT==='undefined')return;const keys=['aurel','dhoruk','lumen'];box.innerHTML=keys.map(k=>`<span class="cbf-c" style="--rc:${RC((WT.def(k)||{}).role)}">${portraitImg(k)}</span>`).join('')}
if($('wtOpen')){wireSetup();wirePlay();featArt()}
window.wartableOpen=openSetup;
// for server/test/wartable.test.js: drive the screens without a browser
window.wartableUI={open:openSetup,start,stop,frame:dt=>G&&frame(dt),state:()=>G,me:()=>me,pick:pickStarters,buy:buyAt,tap:tapSpot,sell:sellSel,fight,
  skip:()=>{speed=6},select:id=>{sel=id},selected:()=>sel,view:()=>view,P,spotAt,mineSide};
})();
