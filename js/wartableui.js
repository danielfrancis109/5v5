// ===== Ascent Arena — War Table: setup screen, table drawing and touch input =====
// The rules live in js/wartable.js (WT). This file:
//  - adds the War Table tile to the Mini games screen and the #wt (setup) and #wtplay (table) screens to ui.js's screen list
//  - lays the screen out from the window size (layoutFor, no DOM, so the tests can check it at any size):
//      wide screens: stats bar on top, round track over the table, opponent / bonuses / commanders on the left, shop on the right
//      phones held upright: stats bar, round track and next-opponent chip on top, shop along the bottom; in a fight the shop
//      folds away and the table takes its room
//  - draws the table on a canvas: your half at the bottom, the rival's half on top, your bench of 8 under it
//  - draws a badge for every round (badge, no images needed): jungle camps, boss camps and rival fights each have their own
//  - shows who you face next while you plan, and a versus card before every fight
//  - tap a shop card to buy; tap a hero, then a square or bench slot, to move it; or drag it there
//  - drag a hero onto the shop to sell it, or tap it and press Sell
//  - the opening pick also names your Team Leader (a crown on the table; its super shows in the hero card)
//  - the boon shop after every third round, the 30 second planning clock and Ready button and the top bar,
//    coins popping in the round 5 bonus round, the battle log dropdown, and toasts on the round strip
//    (messages never sit over the rival's half of the table)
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
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const snd=(k,g)=>{try{if(typeof Snd!=='undefined')Snd.play(k,g)}catch(e){}};
const artSrc=k=>{const d=WT.def(k);return d&&d.art?d.art:`assets/heroes/portraits/${k}.webp`};
const portraitImg=k=>{const d=WT.def(k);if(!d)return'';return`<img alt="" src="${esc(artSrc(k))}" loading="lazy">`};
const ordinal=n=>n+(n===1?'st':n===2?'nd':n===3?'rd':'th');

// ---------- round badges ----------
// One badge per round, drawn as SVG: a shield for a rival fight (its metal and pips show the stage, so the damage
// a loss costs), a round medallion for a jungle camp (the glyph shows the camp's leading monster), and a spiked
// crimson crest for a boss camp. Done rounds fade and carry your result; the current round glows.
const METAL=[['#e8d7ae','#7a6a48'],['#f0b277','#7a4421'],['#f4f7fa','#76808f'],['#ffe593','#a8701c'],['#ff9d8c','#8a1f22'],['#e2bcff','#5b2a8f'],['#ffc06a','#2a1a14']];
const CAMPC=['#b6e39a','#2f5b2a'],BOSSC=['#ffd76a','#8a1616'],BONUSC=['#ffe48a','#8a5a10'];
const GLYPH={
  swords:'<path d="M15 33 32 13M33 33 16 13" stroke="#fff8e6" stroke-width="3.2" stroke-linecap="round"/><path d="M13 29l6 6M35 29l-6 6M30 11l4 4M18 11l-4 4" stroke="#fff8e6" stroke-width="2.4" stroke-linecap="round"/>',
  claw:'<path d="M15 14c4 6 4 13 1 20M22 12c4 7 4 15 1 22M29 14c4 6 4 13 1 20" stroke="#fffbe8" stroke-width="3" fill="none" stroke-linecap="round"/>',
  talon:'<path d="M24 12l-3 14h6zM14 17l5 12 3-3zM34 17l-5 12-3-3z" fill="#fffbe8"/><path d="M17 31h14" stroke="#fffbe8" stroke-width="2.6" stroke-linecap="round"/>',
  gem:'<path d="M24 11l10 7v11l-10 7-10-7V18z" fill="#fffbe8" fill-opacity=".9"/><path d="M14 18l10 6 10-6M24 24v12" stroke="rgba(0,0,0,.35)" stroke-width="1.6" fill="none"/>',
  wing:'<path d="M12 30c4-10 10-16 22-18-3 3-4 5-4 7 3-1 5-1 7 0-3 2-5 4-6 7 2 0 4 1 5 2-6 1-14 2-24 2z" fill="#fffbe8"/>',
  crown:'<path d="M12 31l3-15 6 8 3-11 3 11 6-8 3 15z" fill="#fffbe8"/><path d="M13 34h22" stroke="#fffbe8" stroke-width="2.6" stroke-linecap="round"/>'};
const LEAD_GLYPH={c_wolf:'claw',c_raptor:'talon',c_golem:'gem',c_brute:'gem',c_sentinel:'gem',c_drake:'wing',c_titan:'crown'};
let bseq=0;
// info is WT.roundInfo(r) (plus state and result from WT.roundTrack); o.size sets the pixel size
function badge(info,o){o=o||{};const id='wtb'+(++bseq),size=o.size||40,k=info.kind,st=info.state||'next',res=info.result;
  const [c1,c2]=k==='boss'?BOSSC:k==='camp'?CAMPC:k==='bonus'?BONUSC:METAL[Math.min(6,info.stage)];
  const grad=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`+
    `<radialGradient id="${id}i" cx=".5" cy=".38" r=".62"><stop offset="0" stop-color="${c2}" stop-opacity=".55"/><stop offset="1" stop-color="#0d0a08" stop-opacity=".92"/></radialGradient></defs>`;
  let frame,field,glyph,num;
  if(k==='boss'){
    let pts='';for(let i=0;i<20;i++){const a=Math.PI*2*i/20-Math.PI/2,r=i%2?17.5:23;pts+=`${(24+Math.cos(a)*r).toFixed(1)},${(24+Math.sin(a)*r).toFixed(1)} `}
    frame=`<polygon points="${pts.trim()}" fill="url(#${id})" stroke="#2a0b0b" stroke-width="1.2"/>`;
    field=`<circle cx="24" cy="24" r="14.5" fill="url(#${id}i)" stroke="#ffe3a0" stroke-opacity=".7" stroke-width="1"/>`;
    glyph=`<g transform="translate(24 23) scale(.62) translate(-24 -24)">${GLYPH[LEAD_GLYPH[info.lead]||'crown']}</g>`;
    num=`<text x="24" y="44.5" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="11" fill="#fff4d2" stroke="#3a0a0a" stroke-width="2.6" paint-order="stroke">${info.r}</text>`}
  else if(k==='camp'||k==='bonus'){
    let notches='';for(let i=0;i<12;i++){const a=Math.PI*2*i/12;notches+=`<circle cx="${(24+Math.cos(a)*20.5).toFixed(1)}" cy="${(24+Math.sin(a)*20.5).toFixed(1)}" r="1.3" fill="#203a1c" fill-opacity=".7"/>`}
    frame=`<circle cx="24" cy="24" r="22" fill="url(#${id})" stroke="#16260f" stroke-width="1.2"/>${notches}`;
    field=`<circle cx="24" cy="24" r="16" fill="url(#${id}i)" stroke="#e6f5c8" stroke-opacity=".55" stroke-width="1"/>`;
    glyph=`<g transform="translate(24 22) scale(.6) translate(-24 -24)">${GLYPH[k==='bonus'?'gem':LEAD_GLYPH[info.lead]||'claw']}</g>`;
    num=`<text x="24" y="36.5" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="10.5" fill="#f4ffe6" stroke="#122010" stroke-width="2.4" paint-order="stroke">${info.r}</text>`}
  else{
    frame=`<path d="M24 3 42 9v13c0 11-7.5 19-18 23C13.5 41 6 33 6 22V9z" fill="url(#${id})" stroke="#1b130b" stroke-width="1.2"/>`;
    field=`<path d="M24 7.5 38 12v10c0 8.6-5.6 15-14 18.4C15.6 37 10 30.6 10 22V12z" fill="url(#${id}i)"/>`;
    let pips='';for(let i=0;i<info.stage;i++)pips+=`<circle cx="${(24+(i-(info.stage-1)/2)*4.4).toFixed(1)}" cy="11.6" r="1.35" fill="${c1}"/>`;
    glyph=`<g transform="translate(24 22) scale(.5) translate(-24 -24)">${GLYPH.swords}</g>${pips}`;
    num=`<text x="24" y="36" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="800" font-size="11" fill="#fff8e6" stroke="#140e08" stroke-width="2.6" paint-order="stroke">${info.r}</text>`}
  const ring=st==='now'?`<circle cx="24" cy="24" r="23.2" fill="none" stroke="#ffe7ad" stroke-width="1.6" stroke-dasharray="3 2.2"/>`:'';
  const mark=st==='done'&&res?`<g transform="translate(37 10)"><circle r="6.4" fill="${res==='win'?'#2f8f45':res==='loss'?'#b32a35':'#5a5550'}" stroke="#0d0a08" stroke-width="1.2"/>`+
    (res==='win'?'<path d="M-3 0l2 2.4 4-4.6" stroke="#fff" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>':res==='loss'?'<path d="M-2.6-2.6l5.2 5.2M2.6-2.6l-5.2 5.2" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>':'<path d="M-3-1.3h6M-3 1.6h6" stroke="#fff" stroke-width="1.6"/>')+'</g>':'';
  const up=info.stageUp&&st!=='done'?`<path d="M6 41l3.5-5 3.5 5z" fill="#ff8a5a" stroke="#2a0d05" stroke-width=".8"/>`:'';
  return`<svg class="wtbadge" data-kind="${k}" data-state="${st}" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true">${grad}${frame}${field}${glyph}${num}${ring}${up}${mark}</svg>`}

// ---------- layout (no DOM: the tests call it for any window size) ----------
// Returns a box for every panel and the table's place on screen. o: {fight, safe:{t,r,b,l}}.
// The table is 7 squares wide and 8 tall plus the bench; squares may be a little wider than tall on a wide
// screen (and a little taller than wide on a phone) so the table fills its space instead of leaving bars.
const BENCH_GAP=.3,BENCH_H=1.1;
function layoutFor(W,H,o){o=o||{};const sf=Object.assign({t:0,r:0,b:0,l:0},o.safe||{}),land=W/H>1.15,fight=!!o.fight;
  const R=(x,y,w,h)=>({x:Math.round(x),y:Math.round(y),w:Math.max(0,Math.round(w)),h:Math.max(0,Math.round(h))});
  const L={W,H,land,fight,safe:sf};
  if(land){const pad=10,l=sf.l+pad,r=W-sf.r-pad,t=sf.t+8,b=H-sf.b-pad,topH=52,y1=t+topH+8;
    const sw=clamp(W*.19,200,290),dw=clamp(W*.235,250,340);
    L.top=R(l,t,r-l-dw-10,topH);L.next=R(r-dw,t,dw,topH);
    L.side=R(l,y1,sw,b-y1);L.dock=R(r-dw,y1,dw,b-y1);
    const cx0=l+sw+12,cx1=r-dw-12,lbw=104;
    L.track=R(cx0,y1,cx1-cx0-lbw-8,46);L.logB=R(cx1-lbw,y1,lbw,46);L.toast=Object.assign({},L.track);
    L.area=R(cx0,y1+54,cx1-cx0,b-(y1+54));
    // the hero card takes the bottom of the side panel, and the bonuses and commanders above it shrink to make room
    const ih=Math.min(250,L.side.h*.55);L.info=R(L.side.x,L.side.y+L.side.h-ih,L.side.w,ih);
    if(o.info)L.side=R(l,y1,sw,L.info.y-8-y1);
    const lw=Math.min(420,cx1-cx0);L.log=R(cx1-lw,y1+54,lw,Math.min(560,b-(y1+54)));
    L.drawer=false}
  else{const pad=6,l=sf.l+pad,r=W-sf.r-pad,t=sf.t+6,topH=46,ty=t+topH+4,trH=40,nw=Math.min(158,(r-l)*.4);
    const lbw=50;L.top=R(l,t,r-l,topH);L.track=R(l,ty,r-l-nw-lbw-12,trH);L.logB=R(r-nw-lbw-6,ty,lbw,trH);L.next=R(r-nw,ty,nw,trH);L.toast=R(l,ty,r-l,trH);
    const cw=((r-l)-4*6)/5,cardH=cw+(cw<64?24:30);L.cardH=Math.round(cardH);
    const dockH=fight?6+44+8+sf.b:6+44+6+cardH+8+sf.b;L.dock=R(0,H-dockH,W,dockH);
    const ay=ty+trH+6;L.area=R(l,ay,r-l,L.dock.y-6-ay);
    L.side=R(l,ay,Math.min(300,(r-l)*.84),L.area.h);L.drawer=true;
    const ih=fight?150:Math.max(150,Math.min(210,dockH-sf.b-6));L.info=R(l,H-sf.b-6-ih,r-l,ih);
    L.log=R(l,ay,r-l,Math.max(160,Math.min(H*.62,H-sf.b-8-ay)))}
  const bench=land||!fight,rows=WT.ROWS*2+(bench?BENCH_GAP+BENCH_H:0),a=L.area,m=land?14:7;
  const sx0=(a.w-m*2)/WT.COLS,sy0=(a.h-m*2)/rows;let sx=Math.min(sx0,sy0*1.45);const sy=Math.max(8,Math.min(sy0,sx*(land?1.05:1.3)));sx=Math.max(8,sx);
  const w=sx*WT.COLS,h=sy*rows;
  L.board={sx,sy,s:Math.min(sx,sy),ox:a.x+(a.w-w)/2,oy:a.y+(a.h-h)/2,w,h,rows,bench,m};
  return L}
// where the rival's half sits on screen (the tests check no panel covers it)
const rivalRect=Lo=>({x:Lo.board.ox,y:Lo.board.oy,w:Lo.board.w,h:Lo.board.sy*WT.ROWS});
const overlaps=(A,B)=>!!(A&&B&&A.x<B.x+B.w&&B.x<A.x+A.w&&A.y<B.y+B.h&&B.y<A.y+A.h);

// ---------- setup screen ----------
// lobby size: you plus 3, 5 or 7 AI rivals (saved as the number of commanders)
let size=store.get('wtn',4),level=store.get('wtlv','normal');if(!WT.LOBBY.includes(size))size=4;
function openSetup(){showScreen('wt');
  $('wtSize').innerHTML=WT.LOBBY.map(n=>`<button type="button" data-n="${n}" aria-pressed="${n===size}">${n-1} rivals</button>`).join('');
  $('wtLv').innerHTML=['easy','normal','hard'].map(l=>`<button type="button" data-l="${l}" aria-pressed="${l===level}">${l[0].toUpperCase()+l.slice(1)} AI</button>`).join('');
  const r=store.get('wtrec',{games:0,wins:0,top:0,best:0});
  $('wtRec').textContent=r.games?`${r.games} played · ${r.wins} won · best place ${r.best||'-'} · top half ${r.top} times`:'No games played yet.'}
function wireSetup(){
  $('wtSize').onclick=e=>{const b=e.target.closest('[data-n]');if(!b)return;size=+b.dataset.n;store.set('wtn',size);for(const x of $('wtSize').children)x.setAttribute('aria-pressed',x===b)};
  $('wtLv').onclick=e=>{const b=e.target.closest('[data-l]');if(!b)return;level=b.dataset.l;store.set('wtlv',level);for(const x of $('wtLv').children)x.setAttribute('aria-pressed',x===b)};
  $('wtGo').onclick=()=>start();
  $('wtOpen').onclick=openSetup}

// ---------- a game ----------
// G is the game; me is your commander; sel is the hero you tapped; view is where the table is drawn (it glides to L.board)
let G=null,me=null,sel=null,drag=null,raf=0,last=0,view=null,L=null,laySig='',pops=[],toasts=[],toastSig='',fightWait=0,speed=1,shopSig='',infoSig='',
  intro=null,peek=false,nudgeSeen='',trackSig='',nextSig='',clockSig='',logOpen=false,logSig='',boonSig='',coinN=0;
const cv=$('wtc'),g=cv?cv.getContext('2d'):null,dpr=Math.min(2,window.devicePixelRatio||1);
function start(n,lv,seed){try{if(typeof Snd!=='undefined')Snd.init()}catch(e){}
  G=WT.newGame({n:n||size,level:lv||level,human:true,seed:seed||((Date.now()%1e9)||7)});me=G.players.find(p=>p.human);
  sel=null;drag=null;pops=[];toasts=[];toastSig='';speed=1;shopSig='';infoSig='';intro=null;peek=false;nudgeSeen='';trackSig=nextSig=clockSig='';laySig='';view=null;
  logOpen=false;logSig='';boonSig='';coinN=0;
  showScreen('wtplay');$('wtOver').hidden=true;$('wtVs').hidden=true;$('wtToast').hidden=true;$('wtLog').hidden=true;$('wtBoon').hidden=true;$('wtplay').classList.remove('showside');
  showPick();layout(true);cancelAnimationFrame(raf);last=0;raf=requestAnimationFrame(loop)}
function stop(){cancelAnimationFrame(raf);raf=0;G=null}
function quit(){stop();showScreen('mini');if(typeof window.renderMini==='function')window.renderMini()}
// the opening pick: two of five 1-cost heroes, then which of the two is your Team Leader
let picks=[],leadPick=-1;
function showPick(){const bx=$('wtPick');if(!me||!me.offer){bx.hidden=true;return}picks=[];leadPick=-1;bx.hidden=false;renderPick()}
function renderPick(){const bx=$('wtPick'),two=picks.length===2;if(two&&!picks.includes(leadPick))leadPick=picks[0];
  bx.innerHTML=`<div class="wtmodal wtglass"><h2>${two?'Crown your Team Leader':'Choose two heroes to start'}</h2>
  <p class="cbmeta">${two?'Your leader wears a crown and can never be sold. Its super switches on when it reaches ★★★.':'They stand on your table for the first round. More come from the shop.'}</p>
  <div class="wtoffer">${me.offer.map((k,i)=>card(k,`data-o="${i}" aria-pressed="${picks.includes(i)}"`,two&&i===leadPick)).join('')}</div>
  ${two?`<div class="wtlead">${picks.map(i=>{const d=WT.def(me.offer[i]);return`<button type="button" class="wtlead-b" data-lead="${i}" aria-pressed="${i===leadPick}"><b><span class="wtcrown">♛</span> ${esc(d.name)}</b><small>Super: ${esc(d.sup.n)}. ${esc(d.sup.d)}.</small></button>`}).join('')}</div>`:''}
  <button class="cta" type="button" id="wtPickGo" ${two?'':'disabled'}>Start</button></div>`}
function pickStarters(keys,lead){if(!G||!me.offer)return;WT.startGame(G,keys,lead);$('wtPick').hidden=true;
  toast('Round 1 · Jungle camp',`Buy heroes and place them. The fight starts in ${WT.PLAN_TIME}s, or when everyone is ready (press Ready)`,{T:3.2});hud()}
function card(k,attr,crown){const d=WT.def(k);if(!d)return`<span class="wtcard empty"></span>`;
  return`<button class="wtcard" type="button" ${attr||''} style="--rc:${RC(d.role)};--cc:${COSTC[d.cost]};--ec:${WT.EL_COL[d.el]||'#999'}" aria-label="${esc(d.name)}, ${d.role}, ${d.el}, costs ${d.cost} gold">
  <span class="wtc-art">${portraitImg(k)}</span><i class="wtc-cost">${d.cost}</i>${crown?'<i class="wtc-crown">♛</i>':''}<span class="wtc-name"><b>${esc(d.name)}</b><small>${d.role} · ${d.el}</small></span></button>`}
// the boon shop after rounds 3, 6, 9...: one of three. The clock keeps running, and the first is taken if it runs out.
const BOON_ICON={type:'⚔',relic:'✦',gold:'●',rolls:'⟳',hero:'★'};
function renderBoon(){const el=$('wtBoon');if(!el)return;const o=G&&G.phase==='plan'&&me&&me.alive&&!me.offer?me.boonOffer:null,sig=o?G.round+':'+o.map(b=>b.n).join():'';
  if(sig===boonSig)return;boonSig=sig;if(!o){el.hidden=true;el.innerHTML='';return}
  el.innerHTML=`<div class="wtmodal wtglass wtboonc"><h2>Boon shop</h2><p class="cbmeta">Pick one to empower your fighters. Every rival picks one too.</p>
  <div class="wtboons">${o.map((b,i)=>`<button type="button" class="wtboon-b k-${b.kind}" data-b="${i}"><i>${BOON_ICON[b.kind]||'✦'}</i><b>${esc(b.n)}</b><small>${esc(b.d)}</small></button>`).join('')}</div></div>`;el.hidden=false}
function takeBoon(i){if(!G||!me||!me.boonOffer)return null;const b=WT.chooseBoon(G,me,i);if(b){snd('gold',.08);toast(b.n,b.d,{T:2.6,kind:'boon'})}shopSig='';renderBoon();return b}
// toasts: short notes (fight results, star upgrades, the gold nudge) shown on the round strip above the table,
// never over the rival's half. The newest shows; a tap hides it.
function toast(t,s,o){o=o||{};const q={t,s:s||'',T:o.T||2.4,kind:o.kind||'',key:o.key||''};if(q.key)toasts=toasts.filter(x=>x.key!==q.key);toasts.push(q);if(toasts.length>4)toasts.shift();return q}
function renderToast(dt){for(const q of toasts)q.T-=dt||0;toasts=toasts.filter(q=>q.T>0);const q=toasts[toasts.length-1],el=$('wtToast');if(!el)return;
  const sig=q?q.t+'|'+q.s+'|'+q.kind:'';if(sig===toastSig)return;toastSig=sig;if(!q){el.hidden=true;el.innerHTML='';return}
  el.innerHTML=`<span class="wttoast wtglass k-${q.kind}">${q.kind==='gold'?'<i class="gd">●</i>':''}<b>${esc(q.t)}</b>${q.s?`<small>${esc(q.s)}</small>`:''}</span>`;el.hidden=false}

// ---------- fight speed slider (solo: applies at once and is saved; 2+ humans: sends a request the others vote on) ----------
let soloRate=WT.clampRate(store.get('wtspd2',WT.SPEED_DEF)),spdSig='',reqSig='',reqOutSeen=0,reqWaitId=0;
const sharedNow=()=>WT.sharedSpeed(G);
const curRate=()=>!G?soloRate:sharedNow()?WT.speedRate(G):soloRate;
const curSkip=()=>sharedNow()?WT.speedSkip(G):speed>1;
const fmtRate=v=>(+v).toFixed(1)+'x';
function setSoloRate(v){soloRate=WT.clampRate(v);store.set('wtspd2',soloRate)}
function toggleSpdPanel(open){const p=$('wtSpdP'),b=$('wtSpdB');if(!p||!b)return;const show=open==null?p.hidden:open;p.hidden=!show;b.setAttribute('aria-expanded',String(show));spdSig=''}
function askRate(v){v=WT.clampRate(v);if(!G||!sharedNow()){setSoloRate(v);spdSig='';return}
  const r=WT.requestSpeed(G,me.id,'rate',v);speedReply(r,'speed '+fmtRate(v));spdSig=''}
function toggleSkip(){if(!G||G.phase!=='fight')return;
  if(!sharedNow()){speed=speed>1?1:6;return}
  const on=!WT.speedSkip(G);const r=WT.requestSpeed(G,me.id,'skip',on);speedReply(r,on?'Skip ahead':'normal speed')}
function speedReply(r,what){if(!r)return;if(!r.ok){if(r.why==='pending')say('A speed request is already open','Wait for it to be answered');
  else if(r.why==='cooldown')say('Speed requests are paused','Try again in '+Math.ceil(r.cool)+' s')}else if(r.pending){reqWaitId=r.id;toast('Asked for '+what,'Waiting for the other players',{T:2.4})}}
function renderSpeed(){if(!G)return;const box=$('wtSpd');if(!box||!box.style)return;
  const S=G.spd,shared=sharedNow(),rate=curRate(),open=!$('wtSpdP').hidden;
  const sig=[rate,shared,open,S&&S.req?S.req.id:0,S?Math.ceil(S.cool):0,G.phase].join('|');if(sig===spdSig)return;spdSig=sig;
  box.hidden=false;const b=$('wtSpdB');b.textContent=fmtRate(rate);b.disabled=!!(shared&&S&&(S.req||S.cool>0));
  b.setAttribute('aria-label','Fight speed '+fmtRate(rate));
  const rg=$('wtSpdR');if(rg&&document.activeElement!==rg||!open)rg.value=String(rate);$('wtSpdV').textContent=fmtRate(open?+rg.value:rate)}
function renderRequest(dt){const el=$('wtSpdReq');if(!el||!G)return;const S=G.spd,q=S&&S.req;
  // the requester hears the outcome
  if(S&&S.outcome&&S.outcome.id!==reqOutSeen){reqOutSeen=S.outcome.id;const o=S.outcome;if(o.from===me.id){
    const what=o.kind==='rate'?'Speed '+fmtRate(o.value):o.value?'Skip ahead':'Normal speed';
    toast(o.ok?what+' accepted':what+' not applied',o.ok?'Everyone agreed':o.why==='timeout'?'No answer in 8 s':'Someone declined',{T:2.6})}}
  const show=!!(q&&q.from!==me.id&&G.players[me.id]&&me.human);
  const sig=show?[q.id,Math.ceil(q.left)].join('|'):'';if(sig===reqSig){if(!show&&!el.hidden)el.hidden=true;return}reqSig=sig;
  if(!show){el.hidden=true;return}
  el.hidden=false;
  el.innerHTML='<div class="wtglass wtspdreq" role="dialog" aria-label="Speed request"><p class="wtsr-t">'+esc(WT.speedRequestText(G))+'</p>'+
    '<p class="wtsr-c">Applies for everyone only if all players accept · <b>'+Math.max(0,Math.ceil(q.left))+' s</b></p>'+
    '<div class="wtsr-b"><button class="cta" type="button" data-v="1">Accept</button><button class="back" type="button" data-v="0">Decline</button></div></div>'}
function answerRequest(yes){if(!G)return;WT.voteSpeed(G,me.id,!!yes);reqSig='';renderRequest(0)}
// ---------- the loop ----------
function loop(ts){if(!G||$('wtplay').hidden){raf=0;return}const dt=Math.min(.05,(ts-last)/1000||0);last=ts;frame(dt);raf=requestAnimationFrame(loop)}
function frame(dt){if(!G)return;
  if(G.phase==='fight'&&G.mine){const B=G.mine.B;
    if(intro){intro.T-=dt;if(intro.T<=0)endIntro()}
    else if(!B.over){// the fight plays at the chosen speed (default 1.0); the Skip ahead toggle multiplies on top of it
      stepAcc+=dt*(curSkip()?WT.SKIP_MUL:1)*curRate();let n=0;while(stepAcc>=WT.DT&&!B.over&&n++<40){WT.step(B,WT.DT);stepAcc-=WT.DT}if(B.over)stepAcc=0}
    else if(between){between.T-=dt;if(between.T<=0)startSecond()}
    else if(WT.moreFights(G)){fightWait-=dt;if(fightWait<=0)showBetween()}
    else{fightWait-=dt;if(fightWait<=0)finishRound()}
    if(G&&G.mine)events(G.mine.B)}
  else if(G.phase==='fight')finishRound();
  else if(G.phase==='plan'&&!G.over&&WT.tickPlan(G,dt))fight();// time is up: the fight starts on its own
  if(!G)return;
  if(G.spd){WT.tickSpeed(G,dt);const B=G.mine&&G.mine.B;if(G.phase!=='fight'||(B&&B.over))WT.endSkip(G)}
  renderSpeed();renderRequest(dt);
  hud(dt);layout();glide(dt);draw(dt)}
// the Ready button: mark you ready; the fight starts once every living commander is ready (bots already are)
function readyUp(){if(!planning())return false;WT.setReady(G,me,true);if(WT.allReady(G))return fight();hud(0);return false}
function fight(){if(!G||G.phase!=='plan'||me.offer)return false;sel=null;drag=null;peek=false;
  const f=WT.beginFight(G);fightWait=1.1;speed=1;between=null;
  if(f){const pre=WT.nextOpponent(G,me);intro={T:1.9,pre};showVs(pre,'intro');snd('cast',.1)}
  layout();hud(0);return true}
// two fights per rival matchup: after the first fight, a short score card, then the second fight starts from the same tables
let between=null;
let stepAcc=0;
const myLegWin=w=>{const s=mineSide();return w===-1?'draw':(w===0)===(s===0)?'win':'loss'};
function scoreNow(){const f=G&&G.mine;if(!f||!f.legs)return null;let a=0,b=0;for(const L of f.legs){if(L.win===0)a++;else if(L.win===1)b++;}return mineSide()===1?{me:b,foe:a}:{me:a,foe:b}}
function showBetween(){const f=G.mine;if(!WT.moreFights(G)||!f.B.over){finishRound();return}
  f.legs.push(WT.legRecord(f.B,G.round));
  const L=f.legs[0],res=myLegWin(L.win),sc=scoreNow(),opp=G.players[mineSide()===0?f.b:f.a];
  between={T:speed>1?1.3:2.6};pops=[];
  const el=$('wtVs');el.hidden=false;
  el.innerHTML='<div class="wtvsc wtglass wtbetween" role="dialog" aria-label="Score after fight 1"><div class="wtvs-head"><p><small>Fight 1 of 2 over</small><b>'+
    (res==='win'?'You won fight 1':res==='loss'?'You lost fight 1':'Fight 1 was a draw')+'</b></p></div>'+
    '<div class="wtb-score"><span>You</span><b>'+sc.me+' – '+sc.foe+'</b><span>'+esc(opp?opp.name:'Rival')+'</span></div>'+
    '<p class="wtb-next">Fight 2 of 2 starts now. Both tables start again at full health.</p></div>';
  snd(res==='win'?'gold':'death',.08);hud(0)}
function startSecond(){WT.nextFight(G);between=null;$('wtVs').hidden=true;fightWait=1.1;speed=1;pops=[];
  const f=G.mine,opp=f?G.players[mineSide()===0?f.b:f.a]:null;toast('Fight 2 of 2','Against '+(opp?opp.name:'a rival')+' · tables reset',{T:1.6});layout();hud(0)}
function endIntro(){intro=null;$('wtVs').hidden=true;const f=G&&G.mine;if(!f)return;coinN=0;
  const opp=f.camp?null:G.players[mineSide()===0?f.b:f.a];
  if(f.bonus)toast('Bonus round','1 coin for every monster felled, up to '+WT.BONUS_CAP,{T:2.2,kind:'gold'});
  else toast(f.camp?WT.roundInfo(G.round).name:'Against '+(opp?opp.name:'a rival'),f.ghost&&mineSide()===1?'They fight a copy of your table':'',{T:1.4})}
function finishRound(){const r=G.round,res=WT.endRound(G);if(!res)return;
  const lr=me.lastResult;sel=null;pops=[];
  if(G.over){layout();over();return}
  let q=null;
  if(lr&&lr.bonus)q=toast('Bonus round over',`${lr.coins} ${lr.coins===1?'coin':'coins'} collected: +${lr.coins} gold`,{T:3,kind:'gold'});
  else if(lr&&lr.split)q=toast('Split 1–1','No health lost · one fight each',{T:2.4});
  else if(lr)q=toast(lr.won?(lr.camp?'Camp cleared':'Victory'):lr.draw?'A draw':(lr.camp?'The camp held':'Defeat'),lr.won?(lr.camp?'+2 gold'+(r>=9?' and a hero':''):'+1 gold · streak '+Math.max(0,me.streak)):`-${lr.dmg} health`,{T:2.4});
  snd(lr&&(lr.won||lr.bonus)?'gold':'death',.1);
  const nx=WT.roundInfo(G.round);if(q&&nx.camp)q.s+=` · Round ${G.round}: ${nx.bonus?'bonus round':nx.boss?'boss':'jungle camp'}`;
  if(q&&me.boonOffer)q.s+=' · Boon shop open';
  layout()}
// which side of the fight on screen is yours (you are drawn at the bottom either way)
function mineSide(){const f=G&&G.mine;return f&&!f.camp&&G.players[f.b]&&G.players[f.b].human&&!G.players[f.a].human?1:0}
// the end screen's line: the rounds you lasted come from the round you went out in, not from the rounds the
// rivals played on afterwards
function overSummary(Gm,p){Gm=Gm||G;p=p||me;const win=Gm.players.find(q=>q.place===1),n=WT.roundsSurvived(Gm,p);
  return`${p.place===1?'Every rival is out.':`${win?win.name:'A rival'} won the table.`} You lasted ${n} ${n===1?'round':'rounds'} and reached level ${p.lvl}.`}
function over(){const p=me,rec=store.get('wtrec',{games:0,wins:0,top:0,best:0});rec.games++;if(p.place===1)rec.wins++;if(p.place<=G.n/2)rec.top++;rec.best=rec.best?Math.min(rec.best,p.place):p.place;store.set('wtrec',rec);
  if(typeof window.goalEvent==='function')window.goalEvent({wt:true,wttop:p.place<=G.n/2,wtwin:p.place===1});
  snd(p.place===1?'kill':'death');
  $('wtOT').textContent=p.place===1?'You win the table':`${ordinal(p.place)} place`;
  $('wtOP').textContent=overSummary(G,p);
  $('wtOver').hidden=false;$('wtVs').hidden=true;$('wtToast').hidden=true;$('wtBoon').hidden=true}

// ---------- events from the fight on screen ----------
// damage numbers start over the hero that was hit, in table squares as you see them (the fight is turned round
// when you are side 1), rise a little, and stay inside the table; hits on one hero close together add up
const POP_T=.8;
function popPos(x,y){return[clamp(x,.35,WT.COLS-.35),clamp(y,.55,WT.ROWS*2-.05)]}
function addPop(id,x,y,amt,kind){const[fx,fy]=fpos({x,y});
  const prev=pops.find(q=>q.id===id&&q.kind===kind&&q.t>POP_T-.15);if(prev){prev.a+=amt;prev.txt=(kind==='heal'?'+':'')+prev.a;return prev}
  const col={foe:'#fff3d6',mine:'#ff6a76',crit:'#ffd24a',skill:'#e3c8ff',heal:'#7dffa0',coin:'#ffcf5a'}[kind];
  const q={id,kind,a:amt,x:fx+((id*37)%7-3)*.05,y:fy,t:kind==='coin'?POP_T*1.4:POP_T,txt:kind==='coin'?'+1 ●':(kind==='heal'?'+':'')+amt,col,big:kind==='crit'||kind==='skill'||kind==='coin'};pops.push(q);return q}
function events(B){const mine=mineSide();for(const e of WT.drain(B)){
  if(e.k==='hit'&&e.a>0){const u=B.units.find(q=>q.id===e.id);if(u)addPop(e.id,e.x,e.y,e.a,e.crit?'crit':e.sk?'skill':u.side===mine?'mine':'foe')}
  else if(e.k==='heal'&&e.a>0)addPop(e.id,e.x,e.y,e.a,'heal');
  else if(e.k==='coin'){coinN=e.n;addPop(e.id,e.x,e.y,1,'coin');snd('gold',.04)}
  else if(e.k==='super'){snd('kill',.08)}
  else if(e.k==='cast'||e.k==='transform'||e.k==='double')snd('cast',.05);
  else if(e.k==='die')snd('death',.06)}
  if(pops.length>48)pops.splice(0,pops.length-48)}

// ---------- layout ----------
function safeArea(){const el=$('wtSafe');let cs=null;try{cs=el&&getComputedStyle(el)}catch(e){}const n=k=>{const v=cs?parseFloat(cs[k]):0;return isFinite(v)?v:0};
  return{t:n('paddingTop'),r:n('paddingRight'),b:n('paddingBottom'),l:n('paddingLeft')}}
const place=(el,b)=>{if(!el||!el.style)return;if(!b){el.style.display='none';return}el.style.display='';el.style.left=b.x+'px';el.style.top=b.y+'px';el.style.width=b.w+'px';if(b.h)el.style.height=b.h+'px'};
function layout(snap){if(!cv)return;const W=innerWidth,H=innerHeight,fightNow=!!(G&&G.phase==='fight'),side=$('wtplay').classList.contains('showside'),infoOpen=!!(sel&&me&&WT.findUnit(me,sel));
  const sig=[W,H,fightNow,side,infoOpen].join();if(sig===laySig&&!snap)return;laySig=sig;
  cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';
  L=layoutFor(W,H,{fight:fightNow,safe:safeArea(),info:infoOpen});const wp=$('wtplay');wp.classList.toggle('land',L.land);wp.classList.toggle('fight',fightNow);
  place($('wtTop'),L.top);place($('wtTrack'),L.track);place($('wtNext'),L.next);place($('wtDock'),L.dock);place($('wtInfo'),L.info);
  const sd=$('wtSide');place(sd,L.side);if(L.drawer&&!side&&sd&&sd.style)sd.style.display='none';
  place($('wtToast'),L.toast);place($('wtLogB'),L.logB);place($('wtLog'),L.log);
  if(L.cardH&&wp.style&&wp.style.setProperty)wp.style.setProperty('--wtcardh',L.cardH+'px');
  if(!view||snap)view=Object.assign({},L.board);trackSig=nextSig='';tableKey='';infoSig=''}
addEventListener('resize',()=>{if(G)layout()});
// the table glides to its new place when the shop folds away for a fight and comes back after it
function glide(dt){if(!L)return;const Tb=L.board;if(!view){view=Object.assign({},Tb);return}const k=Math.min(1,dt*9);let moved=false;
  for(const f of['ox','oy','sx','sy','w','h']){const d=Tb[f]-view[f];if(Math.abs(d)>.25){view[f]+=d*k;moved=true}else view[f]=Tb[f]}
  view.s=Math.min(view.sx,view.sy);view.rows=Tb.rows;view.bench=Tb.bench;view.m=Tb.m;if(moved)tableKey=''}
// table point (in squares) -> screen point. You always stand at the bottom.
const P=(x,y)=>[view.ox+x*view.sx,view.oy+y*view.sy];
const T=(sx,sy)=>[(sx-view.ox)/view.sx,(sy-view.oy)/view.sy];
// where a fight's unit is drawn: when you are side 1 the fight is turned round
function fpos(u){return mineSide()===1?[WT.COLS-u.x,WT.ROWS*2-u.y]:[u.x,u.y]}
const BENCH_Y=WT.ROWS*2+BENCH_GAP,BW=WT.COLS/WT.BENCH;
// what sits under a screen point: one of your squares, a bench slot, or nothing
function spotAt(sx,sy){if(!view)return null;const[x,y]=T(sx,sy);
  if(x>=0&&x<WT.COLS&&y>=WT.ROWS&&y<WT.ROWS*2)return{c:x|0,r:(y-WT.ROWS)|0};
  if(view.bench&&y>=BENCH_Y&&y<BENCH_Y+BENCH_H&&x>=0&&x<WT.COLS)return{bench:Math.min(WT.BENCH-1,x/BW|0)};
  return null}
function unitAt(spot){if(!spot||!me)return null;if(spot.bench!=null)return me.bench[spot.bench]||null;return me.board.find(u=>u.c===spot.c&&u.r===spot.r)||null}

// ---------- input ----------
function planning(){return G&&G.phase==='plan'&&!me.offer&&me.alive}
function say(t,s){toast(t,s,{T:2})}
function tapSpot(spot){if(!G||!spot)return false;const u=unitAt(spot);
  if(sel&&WT.findUnit(me,sel)){if(u&&u.id===sel){sel=null;return true}
    if(!planning()){sel=u?u.id:null;return true}
    if(spot.bench==null&&!u&&me.bench.some(b=>b&&b.id===sel)&&me.board.length>=me.lvl){say('Your table is full',`Level ${me.lvl} holds ${me.lvl} heroes. Buy XP to raise it.`);return false}
    const ok=WT.move(G,me,sel,spot);if(ok){snd('slash',.05);sel=null}return ok}
  sel=u?u.id:null;return true}
function sellSel(){if(!planning()||!sel)return 0;const u=WT.findUnit(me,sel);if(!u)return 0;if(WT.isLeader(me,u)){say('Your Team Leader stays',"The leader can't be sold");sel=null;return 0}const v=WT.sell(G,me,sel);if(v){snd('gold',.08);say(`Sold ${WT.def(u.key).name}`,`+${v} gold`)}sel=null;return v}
function buyAt(i){if(!planning())return null;const k=me.shop[i];if(!k)return null;const d=WT.def(k);
  if(me.gold<d.cost){say('Not enough gold',`${d.name} costs ${d.cost}`);return null}
  const u=WT.buy(G,me,i);
  if(!u){say('Your bench is full','Sell a hero or move one onto the table');return null}
  const st=WT.findUnit(me,u.id)||WT.allUnits(me).find(q=>q.key===k&&q.fresh);
  if(st&&st.star>1){st.fresh=0;say(`${d.name} is now ${'★'.repeat(st.star)}`,'Three copies joined into one stronger hero');snd('kill',.1)}else snd('gold',.05);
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
  else if(me&&me.boonOffer&&k>='1'&&k<='3')takeBoon(+k-1);
  else if(k==='l')toggleLog();
  else if(k===' '){e.preventDefault();if(intro)endIntro();else if(planning())readyUp();else if(G.phase==='fight')toggleSkip()}
  else if(k>='1'&&k<='5')buyAt(+k-1);else if(k==='escape'){sel=null;if(peek)closePeek()}});
function closePeek(){peek=false;$('wtVs').hidden=true}
function wirePlay(){
  $('wtShop').onclick=e=>{const b=e.target.closest('[data-s]');if(b)buyAt(+b.dataset.s)};
  $('wtReroll').onclick=()=>{if(planning()&&!WT.reroll(G,me))say('Not enough gold','A new shop costs 2')};
  $('wtBoon').onclick=e=>{const b=e.target.closest('[data-b]');if(b)takeBoon(+b.dataset.b)};
  $('wtLogB').onclick=()=>toggleLog();
  if($('wtSpdB')){$('wtSpdB').onclick=e=>{if(e&&e.stopPropagation)e.stopPropagation();toggleSpdPanel()};
    $('wtSpdR').oninput=()=>{$('wtSpdV').textContent=fmtRate(+$('wtSpdR').value)};
    $('wtSpdR').onchange=()=>{askRate(+$('wtSpdR').value);spdSig=''};
    $('wtSpdP').onclick=e=>{if(e&&e.stopPropagation)e.stopPropagation()};
    $('wtSpdReq').onclick=e=>{const b=e.target.closest('[data-v]');if(b)answerRequest(b.dataset.v==='1')};
    document.addEventListener('pointerdown',e=>{const t=e.target;if(!$('wtSpdP').hidden&&!(t.closest&&t.closest('#wtSpd')))toggleSpdPanel(false)})}
  $('wtLog').onclick=e=>{if(e.target.closest('#wtLogX'))toggleLog(false)};
  $('wtXp').onclick=()=>{if(planning()&&!WT.buyXp(G,me))say(me.lvl>=WT.MAXLV?'Top level':'Not enough gold',me.lvl>=WT.MAXLV?'':'4 XP costs 4 gold')};
  $('wtLock').onclick=()=>{if(planning())WT.lock(G,me)};
  $('wtFight').onclick=()=>{if(intro)endIntro();else if(planning())readyUp();else if(G&&G.phase==='fight')toggleSkip()};
  $('wtExit').onclick=()=>quit();$('wtAgain').onclick=()=>start();$('wtBack').onclick=()=>{stop();openSetup()};
  $('wtInfo').onclick=e=>{if(e.target.closest('#wtSell'))sellSel();else if(e.target.closest('#wtClose'))sel=null};
  $('wtPick').onclick=e=>{const b=e.target.closest('[data-o]');if(b){const i=+b.dataset.o;picks=picks.includes(i)?picks.filter(x=>x!==i):picks.concat(i).slice(-2);renderPick();return}
    const lb=e.target.closest('[data-lead]');if(lb){leadPick=+lb.dataset.lead;renderPick();return}
    if(e.target.closest('#wtPickGo')&&picks.length===2)pickStarters(picks.map(i=>me.offer[i]),me.offer[leadPick])};
  $('wtTraitsB').onclick=()=>{$('wtplay').classList.toggle('showside');layout()};
  $('wtNext').onclick=()=>{if(!G||intro)return;if(peek){closePeek();return}const pre=WT.nextOpponent(G,me);if(pre){peek=true;showVs(pre,'peek')}};
  $('wtVs').onclick=()=>{if(intro)endIntro();else if(between)startSecond();else closePeek()};
  $('wtToast').onclick=()=>{toasts.pop();toastSig='-'}}

// ---------- the panels around the table ----------
// a small portrait of a hero (or a camp's monster), framed in its role's colour
const mini=(k,star)=>{const d=WT.def(k);if(!d)return'';return`<span class="wtmini" style="--rc:${d.creep?'#d0a060':RC(d.role)}" title="${esc(d.name)}">${portraitImg(k)}${star>1?`<i>${'★'.repeat(star)}</i>`:''}</span>`};
function lineupHtml(list,max){const l2=list.slice(0,max||9);return l2.map(u=>mini(u.key,u.star)).join('')+(list.length>l2.length?`<span class="wtmini more">+${list.length-l2.length}</span>`:'')}
const traitChips=tr=>tr&&tr.length?`<span class="wtvs-tr">${tr.map(t=>`<b style="--tc:${WT.EL_COL[t.t]||RC(t.t)}">${esc(t.t)} ${t.n}</b>`).join('')}</span>`:'';
// the versus card: before every fight (intro), and when you tap the next-opponent chip while planning (peek)
function showVs(pre,mode){const el=$('wtVs');if(!el)return;if(!pre){el.hidden=true;return}const info=pre.info,myTeam=me.board.map(u=>({key:u.key,star:u.star})).sort((a,b)=>WT.power(b)-WT.power(a));
  const myCarry=myTeam[0]&&myTeam[0].key;
  const foeStats=pre.camp?`<span class="wtvs-hp">${pre.lineup.length} monsters</span><small>${pre.kind==='bonus'?`Weak monsters: 1 coin for each one felled, up to ${WT.BONUS_CAP}. No health lost.`:pre.kind==='boss'?'A boss camp hits hard. Bring your strongest table.':'Clear it for 2 gold'+(G.round>=9?' and a hero':'')}</small>`:
    `<span class="wtvs-hp"><i class="hp">♥</i> ${pre.hp} · Level ${pre.lvl}</span><small>${pre.ghost?'A copy of their table':pre.streak>=2?`On a ${pre.streak} win streak`:pre.streak<=-2?`Lost ${-pre.streak} in a row`:'&nbsp;'}</small>`+traitChips(pre.traits);
  el.innerHTML=`<div class="wtvsc wtglass k-${pre.kind}" role="dialog" aria-label="${esc(info.label)}">
  <div class="wtvs-head">${badge(Object.assign({},info,{state:'now'}),{size:58})}<p><small>${mode==='peek'?'Next fight · round '+info.r:'Round '+info.r}</small><b>${pre.kind==='bonus'?'Bonus round':pre.kind==='boss'?'Boss round':pre.camp?'Jungle camp':'Rival fight'}</b></p></div>
  <div class="wtvs-row">
    <div class="wtvs-side me"><span class="wtvs-p" style="--rc:${TEAM[0]}">${myCarry?portraitImg(myCarry):''}</span><b>You</b><span class="wtvs-hp"><i class="hp">♥</i> ${Math.max(0,me.hp)} · Level ${me.lvl}</span><div class="wtvs-team">${lineupHtml(myTeam,9)}</div></div>
    <i class="wtvs-x">VS</i>
    <div class="wtvs-side foe"><span class="wtvs-p" style="--rc:${pre.kind==='boss'?'#ff5a3a':TEAM[1]}">${pre.carry?portraitImg(pre.carry):''}</span><b>${esc(pre.name)}</b>${foeStats}<div class="wtvs-team">${lineupHtml(pre.lineup,9)}</div></div>
  </div>
  <p class="wtvs-tip">${mode==='peek'?'Their table as it stands now. Tap to close.':'Tap to start the fight'}</p></div>`;
  el.hidden=false}
function nextChip(pre){if(!pre)return'';const k=pre.kind;
  return`<span class="wtn-p k-${k}">${pre.carry?portraitImg(pre.carry):''}</span><span class="wtn-t"><small>${G.phase==='fight'?'Fighting':'Next'}${k==='boss'?' · Boss':''}</small><b>${esc(pre.name)}</b></span>${pre.camp?'':`<i class="wtn-hp">♥${pre.hp}</i>`}`}
function oppCard(pre){if(!pre)return'';const info=pre.info;
  return`<h3>${G.phase==='fight'?'Fighting now':'Next opponent'}</h3><div class="wtopp-h k-${pre.kind}">${badge(Object.assign({},info,{state:'now'}),{size:40})}<div><b>${esc(pre.name)}</b><small>${pre.camp?(pre.kind==='bonus'?'Bonus round':pre.kind==='boss'?'Boss camp':'Jungle camp')+` · ${pre.lineup.length} monsters`:`♥ ${pre.hp} · Level ${pre.lvl}${pre.ghost?' · copy of their table':''}`}</small></div></div>
  <div class="wtvs-team">${lineupHtml(pre.lineup,9)}</div>${traitChips(pre.traits)}`}
function renderTrack(){const el=$('wtTrack');if(!el||!L)return;const n=Math.max(4,Math.floor((L.track.w-(L.land?150:8))/(L.land?46:39)));
  const before=Math.min(3,Math.floor((n-1)/3)),tk=WT.roundTrack(G,me,before,n-1-before),sig=JSON.stringify([tk.current,n,me.history.length,G.over,G.phase==='fight']);
  if(sig===trackSig)return;trackSig=sig;const sz=L.land?40:34,boss=tk.nextBoss;
  el.innerHTML=`<ol>${tk.rounds.map(x=>`<li class="wtr s-${x.state} k-${x.kind}" title="${esc(x.label)}${x.result?' · '+(x.result==='win'?'won':x.result==='loss'?'lost':'draw'):''}">${badge(x,{size:sz})}</li>`).join('')}</ol>`+
    (boss&&L.land?`<span class="wtr-more">Next boss: round ${boss}</span>`:'')}
function hud(dt){if(!G||!me)return;const plan=planning();
  const ptime=planClock();$('wtRound').textContent=roundLabel();
  $('wtHp').textContent=Math.max(0,me.hp);$('wtGold').textContent=me.gold;
  const need=WT.XPN[me.lvl];$('wtLvl').textContent=`Level ${me.lvl}`;$('wtXpF').style.width=(need?me.xp/need*100:100)+'%';
  $('wtCount').textContent=`${me.board.length}/${me.lvl} on the table`;
  $('wtIncome').textContent=plan?`Next round +${WT.BASE(G.round+1)+WT.interest(me.gold)+WT.streakGold(me.streak)} gold`:'';
  const rr=$('wtReroll'),rt=me.freeRolls>0?`New shop · free ×${me.freeRolls}`:`New shop · ${WT.REROLL}`;if(rr.textContent!==rt)rr.textContent=rt;
  rr.disabled=!plan||(me.gold<WT.REROLL&&!(me.freeRolls>0));$('wtXp').disabled=!plan||me.gold<WT.XP_COST||me.lvl>=WT.MAXLV;
  $('wtLock').setAttribute('aria-pressed',!!me.locked);$('wtLock').disabled=!plan;
  // the Fight button shows the planning clock: seconds left and a bar that drains, red for the last 3 seconds
  const fb=$('wtFight'),ft=plan?`${me.ready?'Waiting':'Ready'} · ${ptime}`:G.phase==='fight'?(intro?'Start':curSkip()?'Normal speed':'Skip ahead'):'Fight';if(fb.textContent!==ft)fb.textContent=ft;fb.disabled=!(plan||G.phase==='fight');const rd=plan?readyText():'';if(fb.getAttribute&&fb.getAttribute('data-rdy')!==rd)fb.setAttribute('data-rdy',rd);
  if(fb.classList){fb.classList.toggle('timed',plan);fb.classList.toggle('hurry',plan&&ptime<=3);if(fb.style&&fb.style.setProperty)fb.style.setProperty('--tf',plan&&G.planMax?(G.planT/G.planMax).toFixed(3):'0')}
  // the fight clock, with the coins so far in the bonus round
  const B=G.phase==='fight'&&G.mine?G.mine.B:null,ot=B&&B.t>WT.FIGHT,left=B?Math.max(0,Math.ceil((ot?WT.FIGHT+WT.OVERTIME:WT.FIGHT)-B.t)):0,coins=B&&B.bonus?B.coins:-1,leg=B&&G.mine&&WT.twoFights(G.mine)?G.mine.leg:0,csig=B?(ot?'o':'')+left+'|'+coins+'|'+leg:'';
  if(csig!==clockSig){clockSig=csig;$('wtClock').textContent=B?(leg?'Fight '+leg+'/'+WT.FIGHTS+' · ':'')+(coins>=0?`● ${coins}/${WT.BONUS_CAP} · `:'')+(ot?`Overtime ${left}s`:`${left}s`):''}
  const sig=me.shop.join()+'|'+me.gold+'|'+plan+'|'+(drag&&drag.moved?1:0);
  if(sig!==shopSig){shopSig=sig;
    $('wtShop').innerHTML=me.shop.map((k,i)=>k?card(k,`data-s="${i}" ${me.gold<WT.def(k).cost||!plan?'aria-disabled="true"':''}`):'<span class="wtcard empty"></span>').join('');
    $('wtDock').classList.toggle('sell',!!(drag&&drag.moved))}
  if(drag&&drag.moved){const u=WT.findUnit(me,drag.id);$('wtSellHint').textContent=u?`Drop here to sell for ${WT.sellValue(u)} gold`:''}
  // traits from your table
  const tr=WT.traits(me.board),rows=Object.entries(tr).sort((a,b)=>b[1].tier-a[1].tier||b[1].n-a[1].n);
  const tsig=JSON.stringify(rows.map(([t,v])=>[t,v.n]));
  if($('wtTraits').dataset.sig!==tsig){$('wtTraits').dataset.sig=tsig;
    $('wtTraits').innerHTML=rows.length?rows.map(([t,v])=>`<li class="${v.tier?'on':''}" style="--tc:${WT.EL_COL[t]||RC(t)}"><b>${t}</b>${pipsHtml(v)}<span>${v.n}${v.next?'/'+v.next:''}</span><small>${esc(v.tier?WT.traitText(t,v.tier):'At 2: '+WT.traitText(t,1))}${v.tier&&v.next?esc(` · At ${v.next}: `+WT.traitText(t,v.tier+1)):''}</small></li>`).join(''):'<li><small>Two different heroes that share a type (a role or an element) switch on a bonus, stronger at 4 and 6.</small></li>'}
  // commanders' health, with your next opponent marked
  const pre=me.alive&&!G.over?WT.nextOpponent(G,me):null;
  const psig=G.players.map(p=>p.hp+'/'+p.alive).join()+'|'+(pre&&pre.id);
  if($('wtPlayers').dataset.sig!==psig){$('wtPlayers').dataset.sig=psig;
    $('wtPlayers').innerHTML=G.players.slice().sort((a,b)=>(b.alive-a.alive)||b.hp-a.hp).map(p=>`<li class="${p.human?'me':''} ${p.alive?'':'out'} ${pre&&!pre.camp&&pre.id===p.id?'next':''}"><b>${esc(p.name)}</b><span><i style="width:${Math.max(0,p.hp)}%"></i></span><small>${p.alive?Math.max(0,p.hp):ordinal(p.place)}</small></li>`).join('')}
  // your next opponent: a chip on top, and a card at the top of the side panel
  const nsig=pre?[pre.kind,pre.name,pre.hp,pre.lvl,pre.lineup.map(u=>u.key+u.star).join(),G.phase].join('|'):'-';
  if(nsig!==nextSig){nextSig=nsig;$('wtNext').innerHTML=nextChip(pre);$('wtNext').disabled=!pre;$('wtNext').setAttribute('aria-label',pre?`Next opponent: ${pre.name}. Show their table`:'No opponent');
    $('wtOpp').innerHTML=oppCard(pre)}
  renderTrack();
  // a gentle word when gold piles up, once a round for each reason, as a toast that fades after a few seconds or on a tap
  const nu=WT.goldNudge(G,me),gs=$('wtGoldS');if(gs&&gs.classList)gs.classList.toggle('rich',!!nu);
  if(nu){const key=G.round+nu.kind;if(key!==nudgeSeen){nudgeSeen=key;toast('Gold',nu.text,{T:7,kind:'gold',key:'nudge'})}}
  else if(toasts.some(q=>q.key==='nudge'))toasts=toasts.filter(q=>q.key!=='nudge');
  renderToast(dt);renderBoon();renderLog();info()}
// seconds left to plan (-1 when the clock isn't running), and the top bar's round, which stays on the round
// you went out in after a knockout
function readyText(){if(!planning())return'';const c=WT.readyCount(G);return c.of?c.n+'/'+c.of+' ready':''}
function planClock(){return G&&me&&G.phase==='plan'&&me.alive&&!me.offer&&!G.over?Math.max(0,Math.ceil(G.planT||0)):-1}
function roundLabel(){if(!G)return'';const t=planClock();return`Round ${WT.displayRound(G,me)}`+(t>=0?` · ${t}s`:'')}
// tier pips: one for each of 2, 4 and 6 heroes of a type, lit when reached
const pipsHtml=v=>`<i class="wtpips" aria-label="Tier ${v.tier} of 3">${WT.TIERS.map((n,i)=>`<em class="${v.tier>i?'on':''}">${n}</em>`).join('')}</i>`;
// ---------- the battle log: every round's pairings, newest first ----------
function toggleLog(on){logOpen=on==null?!logOpen:!!on;logSig='';renderLog();return logOpen}
const who=x=>!x?'?':x.human?'You':esc(x.name);
function logRow(f){let res,cls='',lost='';
  if(f.camp){res=f.winner==null?'Fighting':f.bonus?`+${f.coins} gold`:f.winner==='a'?'Cleared':'Held';cls=f.winner==null?'live':f.bonus||f.winner==='a'?'win':'loss';
    if(f.lostA)lost=`${who(f.a)} lost ${f.lostA} ♥`}
  else{res=f.winner==null?'Fighting':f.winner==='draw'?(f.legs&&f.legs.length?'Split':'Draw'):`${f.winner==='a'?who(f.a):who(f.b)} won`;cls=f.winner==null?'live':f.winner==='draw'?'draw':'done';
    if(f.winner!=null)lost=`${who(f.a)} −${f.lostA} ♥ · ${who(f.b)}${f.ghost?' (copy)':''} −${f.lostB} ♥`;
    if(f.legs&&f.legs.length){const nm=w=>w===0?who(f.a):w===1?who(f.b):'draw';lost=(lost?lost+' · ':'')+'Fights: '+f.legs.map((w,i)=>(i+1)+' '+nm(w)).join(', ')+(f.live&&f.legs.length<2?' · fight '+(f.legs.length+1)+' of 2':'')}
    else if(f.live&&f.leg)lost='Fight '+f.leg+' of 2'}
  return`<li class="${f.mine?'mine':''} ${cls}"><span class="wtlog-p">${who(f.a)} <i>vs</i> ${f.camp?esc(f.b.name):who(f.b)+(f.ghost?' (copy)':'')}</span><b class="wtlog-r">${res}</b>${lost?`<small>${lost}</small>`:''}</li>`}
const kindName=R=>R.live?'Fighting now':R.kind==='bonus'?'Bonus round':R.kind==='boss'?'Boss camp':R.kind==='camp'?'Jungle camp':'Rival fights';
function renderLog(){const el=$('wtLog'),bt=$('wtLogB');if(!el||!G)return;if(bt&&bt.setAttribute)bt.setAttribute('aria-expanded',String(logOpen));
  if(!logOpen){el.hidden=true;logSig='';return}
  const B=G.phase==='fight'&&G.mine?G.mine.B:null,sig=[G.log.length,G.phase,B?B.over:'',G.round].join('|');if(sig===logSig&&!el.hidden)return;logSig=sig;
  el.hidden=false;el.innerHTML=logHtml()}
function logHtml(){const rows=G?WT.battleLog(G,me):[];
  return`<div class="wtlog-h"><h3>Battle log</h3><button class="back" type="button" id="wtLogX">Close</button></div><div class="wtlog-b">`+
    (rows.length?rows.map((R,i)=>`<details class="k-${R.kind}" ${i===0?'open':''}><summary><b>Round ${R.r}</b><small>${kindName(R)}</small></summary><ul>${R.fights.map(logRow).join('')}</ul></details>`).join('')
      :`<p class="cbmeta">No fights yet. Every round's pairings show here, newest on top.</p>`)+'</div>'}
function info(){const bx=$('wtInfo'),u=sel&&me?WT.findUnit(me,sel):null,lead=!!u&&WT.isLeader(me,u);const sig=u?u.id+'.'+u.star+'.'+planning()+'.'+lead:'';if(sig===infoSig)return;infoSig=sig;
  if(!u){bx.hidden=true;bx.innerHTML='';return}bx.hidden=false;bx.innerHTML=infoHtml(u)}
function infoHtml(u){const lead=WT.isLeader(me,u),d=WT.def(u.key),s=WT.stats(u.key,u.star),S=d.sup,on=lead&&u.star>=3;
  const supNote=lead?(on?'Switched on.':`Switches on at ★★★ (now ${'★'.repeat(u.star)}).`):'Only works for your Team Leader, at ★★★.';
  return`<div class="wti wtglass${lead?' lead':''}" style="--rc:${RC(d.role)}"><span class="wtc-art">${portraitImg(u.key)}</span><div><b>${lead?'<span class="wtcrown">♛</span> ':''}${esc(d.name)} ${'★'.repeat(u.star)}</b><small>${d.role} · ${d.el} · ${d.cost} gold${lead?' · Team Leader':''}</small>
  <p>Health ${Math.round(s.hp)} · Damage ${Math.round(s.ad)} · ${s.rng>2?'Ranged':'Melee'}</p><p><b>${esc(d.skill.n)}</b>: ${esc(d.skill.d)}</p>
  <p class="wtsuper${on?' on':''}"><b>♛ Super · ${esc(S.n)}</b>: ${esc(S.d)}. <em>${supNote}</em></p></div>
  <div class="wtib">${planning()?(lead?`<span class="wtnosell">The leader can't be sold</span>`:`<button class="back" type="button" id="wtSell">Sell for ${WT.sellValue(u)}</button>`):''}<button class="back" type="button" id="wtClose">Close</button></div></div>`}

// ---------- drawing ----------
const IMG={};
function sprite(key,src){if(!src){const H=typeof heroArtReady==='function'&&heroArtReady('sprites',key);if(H)return H}
  const id=src||('sprite:'+key);let i=IMG[id];
  if(!i&&typeof Image==='function'){i=IMG[id]=new Image();i.decoding='async';i.onerror=()=>{i.bad=1};try{i.src=src||`assets/heroes/sprites/${key}.webp`}catch(e){}}
  return i&&i.complete&&i.naturalWidth>0&&!i.bad?i:null}
function circ(c,x,y,r){c.beginPath();c.arc(x,y,r,0,Math.PI*2)}
function rrect(c,x,y,w,h,r){c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h)}
// the painted field (generated art, assets/ui/war-table): ground for each half, a tray for the bench and an ornate frame.
// Each piece falls back to the drawn version below while its image is loading or if it fails to load.
const FIELD_ART={rival:'assets/ui/war-table/wt-ground-rival.webp',mine:'assets/ui/war-table/wt-ground-mine.webp',tray:'assets/ui/war-table/wt-tray.webp',frame:'assets/ui/war-table/wt-frame.webp'};
const fieldArt=()=>{const o={};for(const k in FIELD_ART)o[k]=sprite(null,FIELD_ART[k]);return o};
// the frame: corners, plain edge pieces tiled (every other one flipped so they join), and the centre ornament of each edge.
// Measured on the 768 px frame image: border 80, corners 190, plain stretch 195-305, ornament 312-456 long and 86 deep.
function drawFrame(c,img,W,H,bw){const f=img.naturalWidth/768,k=bw/80,cs=190,pl=[195,305],or=[312,456],od=86,N=768;
  const S=(sx,sy,sw,sh,dx,dy,dw,dh)=>c.drawImage(img,sx*f,sy*f,sw*f,sh*f,dx,dy,dw,dh);
  const run=(x0,x1,vertical,src)=>{const L=(pl[1]-pl[0])*k;c.save();c.beginPath();if(vertical)c.rect(src.dx,x0,bw,x1-x0);else c.rect(x0,src.dy,x1-x0,bw);c.clip();
    for(let i=0,p=x0;p<x1;i++,p+=L){c.save();
      if(vertical){const flip=i%2;c.translate(src.dx,flip?p+L:p);c.scale(1,flip?-1:1);S(src.sx,pl[0],bw/k,pl[1]-pl[0],0,0,bw,L)}
      else{const flip=i%2;c.translate(flip?p+L:p,src.dy);c.scale(flip?-1:1,1);S(pl[0],src.sy,pl[1]-pl[0],bw/k,0,0,L,bw)}
      c.restore()}c.restore()};
  run(cs*k,W-cs*k,false,{dy:0,sy:0});run(cs*k,W-cs*k,false,{dy:H-bw,sy:N-80});
  run(cs*k,H-cs*k,true,{dx:0,sx:0});run(cs*k,H-cs*k,true,{dx:W-bw,sx:N-80});
  const ol=(or[1]-or[0])*k,od2=od*k;
  S(or[0],0,or[1]-or[0],od,W/2-ol/2,0,ol,od2);S(or[0],N-od,or[1]-or[0],od,W/2-ol/2,H-od2,ol,od2);
  S(0,or[0]-14,od,or[1]-or[0]+28,0,H/2-(ol+28*k)/2,od2,ol+28*k);S(N-od,or[0]-14,od,or[1]-or[0]+28,W-od2,H/2-(ol+28*k)/2,od2,ol+28*k);
  S(0,0,cs,cs,0,0,cs*k,cs*k);S(N-cs,0,cs,cs,W-cs*k,0,cs*k,cs*k);S(0,N-cs,cs,cs,0,H-cs*k,cs*k,cs*k);S(N-cs,N-cs,cs,cs,W-cs*k,H-cs*k,cs*k,cs*k)}
// the painted table: ground for each half (crimson for the rival, slate for you), a gilded line between the halves, a tray for
// the bench and a frame. Drawn once per size into its own canvas (and again once the art has loaded).
let tableCv=null,tableKey='';
function paintTable(){const v=view,m=Math.round(Math.max(6,Math.min(v.sx,v.sy)*.24)),A=fieldArt(),key=[v.sx.toFixed(1),v.sy.toFixed(1),v.rows,m,A.rival?1:0,A.mine?1:0,A.tray?1:0,A.frame?1:0].join();
  if(key===tableKey&&tableCv)return m;tableKey=key;
  if(!tableCv){try{tableCv=document.createElement('canvas')}catch(e){tableCv=null}if(!tableCv)return m}
  const W=Math.ceil(v.w+m*2),H=Math.ceil(v.h+m*2);tableCv.width=W*dpr;tableCv.height=H*dpr;const c=tableCv.getContext('2d');if(!c)return m;
  c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  const sx=v.sx,sy=v.sy,top=WT.ROWS*2*sy;
  // frame (the drawn one; under the painted frame it is just the shadow and a dark backing)
  let gr=c.createLinearGradient(0,0,0,top+m*2);gr.addColorStop(0,'#4a3320');gr.addColorStop(.5,'#2a1c11');gr.addColorStop(1,'#3d2a19');
  c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=24;c.shadowOffsetY=8;rrect(c,1,1,W-2,top+m*2-2,m*.9);c.fillStyle=gr;c.fill();c.shadowColor='transparent';c.shadowBlur=0;c.shadowOffsetY=0;
  if(!A.frame){gr=c.createLinearGradient(0,0,W,0);gr.addColorStop(0,'#8a6a32');gr.addColorStop(.5,'#ffe2a0');gr.addColorStop(1,'#8a6a32');c.strokeStyle=gr;c.lineWidth=2;rrect(c,1.5,1.5,W-3,top+m*2-3,m*.9);c.stroke();
    c.strokeStyle='rgba(255,226,160,.25)';c.lineWidth=1;rrect(c,m*.45,m*.45,W-m*.9,top+m*1.1,m*.6);c.stroke()}
  // the painted ground of each half
  for(const[half,y0]of[['rival',m],['mine',m+WT.ROWS*sy]])if(A[half]){c.save();c.beginPath();c.rect(m,y0,v.w,WT.ROWS*sy);c.clip();c.drawImage(A[half],m,y0,v.w,WT.ROWS*sy);c.restore()}
  // squares: over painted ground they are a light tint and a dark seam with a pale edge, so the grid reads without hiding the art
  for(let r=0;r<WT.ROWS*2;r++)for(let col=0;col<WT.COLS;col++){const mine=r>=WT.ROWS,x=m+col*sx,y=m+r*sy,alt=(r+col)%2,front=r===WT.ROWS-1||r===WT.ROWS;
    if(A[mine?'mine':'rival']){
      c.fillStyle=mine?(alt?'rgba(24,44,78,.24)':'rgba(10,22,44,.14)'):(alt?'rgba(70,16,16,.18)':'rgba(30,6,8,.12)');if(front)c.fillStyle=mine?'rgba(70,120,190,.22)':'rgba(190,80,70,.22)';
      rrect(c,x+1.5,y+1.5,sx-3,sy-3,Math.min(sx,sy)*.12);c.fill();c.strokeStyle='rgba(6,4,8,.55)';c.lineWidth=2;c.stroke();
      rrect(c,x+3,y+3,sx-6,sy-6,Math.min(sx,sy)*.1);c.strokeStyle=mine?'rgba(170,210,255,.16)':'rgba(255,190,160,.15)';c.lineWidth=1;c.stroke()}
    else{const base=mine?(alt?'#26364c':'#1f2d41'):(alt?'#4a2a2c':'#3e2326'),hi=mine?(front?'#3a5272':'#30445f'):(front?'#6a3a3a':'#5a3233');
      const tg=c.createLinearGradient(0,y,0,y+sy);tg.addColorStop(0,hi);tg.addColorStop(1,base);c.fillStyle=tg;rrect(c,x+1.5,y+1.5,sx-3,sy-3,Math.min(sx,sy)*.12);c.fill();
      c.strokeStyle='rgba(255,236,196,.07)';c.lineWidth=1;c.stroke()}}
  // a soft glow over each half
  for(const [y0,col] of [[m,'rgba(255,90,80,.10)'],[m+WT.ROWS*sy,'rgba(90,160,255,.10)']]){const rg=c.createRadialGradient(m+v.w/2,y0+WT.ROWS*sy/2,0,m+v.w/2,y0+WT.ROWS*sy/2,v.w*.6);rg.addColorStop(0,col);rg.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=rg;c.fillRect(m,y0,v.w,WT.ROWS*sy)}
  // the line between the halves, with a diamond at its centre
  const my=m+WT.ROWS*sy;gr=c.createLinearGradient(m,0,m+v.w,0);gr.addColorStop(0,'rgba(255,207,90,0)');gr.addColorStop(.5,'rgba(255,226,160,.9)');gr.addColorStop(1,'rgba(255,207,90,0)');
  c.strokeStyle=gr;c.lineWidth=2;c.beginPath();c.moveTo(m,my);c.lineTo(m+v.w,my);c.stroke();
  const d=Math.max(5,Math.min(sx,sy)*.13);c.fillStyle='#ffe2a0';c.beginPath();c.moveTo(m+v.w/2,my-d);c.lineTo(m+v.w/2+d,my);c.lineTo(m+v.w/2,my+d);c.lineTo(m+v.w/2-d,my);c.closePath();c.fill();
  c.strokeStyle='#5a3a12';c.lineWidth=1;c.stroke();
  // the painted frame over the edges of the table
  if(A.frame)drawFrame(c,A.frame,W,top+m*2,m*1.15);
  // the bench tray
  if(v.bench){const by=m+BENCH_Y*sy,bh=BENCH_H*sy;gr=c.createLinearGradient(0,by,0,by+bh);gr.addColorStop(0,'#3e2d1d');gr.addColorStop(1,'#1f160e');
    c.shadowColor='rgba(0,0,0,.5)';c.shadowBlur=14;c.shadowOffsetY=4;rrect(c,m-m*.5,by-2,v.w+m,bh+4,10);c.fillStyle=gr;c.fill();c.shadowColor='transparent';c.shadowBlur=0;c.shadowOffsetY=0;
    if(A.tray){c.save();rrect(c,m-m*.5,by-2,v.w+m,bh+4,10);c.clip();c.drawImage(A.tray,m-m*.5,by-2,v.w+m,bh+4);c.fillStyle='rgba(10,7,5,.42)';c.fillRect(m-m*.5,by-2,v.w+m,bh+4);c.restore();rrect(c,m-m*.5,by-2,v.w+m,bh+4,10)}
    c.strokeStyle='rgba(255,207,90,.45)';c.lineWidth=1.5;c.stroke();
    for(let i=0;i<WT.BENCH;i++){const x=m+i*BW*sx;c.strokeStyle='rgba(255,226,160,.18)';c.lineWidth=1;rrect(c,x+4,by+4,BW*sx-8,bh-8,6);c.stroke()}}
  return m}
function draw(dt){if(!g||!view)return;const W=innerWidth,H=innerHeight;g.setTransform(dpr,0,0,dpr,0,0);
  g.clearRect(0,0,W,H);
  const m=paintTable();if(tableCv&&tableCv.width)g.drawImage(tableCv,view.ox-m,view.oy-m,tableCv.width/dpr,tableCv.height/dpr);
  const B=G.phase==='fight'&&G.mine?G.mine.B:null;
  if(B)fightLayer(B,dt);else planLayer();
  if(view.bench)bench();
  const us=Math.min(view.sx,view.sy*1.1);
  for(const q of pops){q.t-=dt;const rise=(POP_T-q.t)*.55,[px,py]=popPos(q.x,q.y-.62-rise),[a,b]=P(px,py),fs=Math.max(13,us*(q.big?.42:.34))|0;
    g.globalAlpha=Math.min(1,q.t/.22);g.font=`800 ${fs}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineJoin='round';g.lineWidth=Math.max(3,fs*.22);g.strokeStyle='rgba(10,6,4,.92)';
    const txt=q.txt+(q.kind==='crit'?'!':'');g.strokeText(txt,a,b);g.fillStyle=q.col;g.fillText(txt,a,b);g.globalAlpha=1}
  pops=pops.filter(q=>q.t>0);
  if(drag&&drag.moved){const u=WT.findUnit(me,drag.id);if(u){g.globalAlpha=.85;hero(u.key,u.star,drag.x,drag.y+us*.35,unitSize(),0,{ring:TEAM[0],crown:u.id===me.leader});g.globalAlpha=1}}}
function planLayer(){const plan=planning(),us=unitSize();
  // where the selected hero could go
  if(plan&&sel){const room=me.board.length<me.lvl||me.board.some(u=>u.id===sel);g.fillStyle='rgba(255,207,90,.16)';
    for(let r=0;r<WT.ROWS;r++)for(let c=0;c<WT.COLS;c++){const taken=me.board.some(u=>u.c===c&&u.r===r);if(!taken&&!room)continue;const[x,y]=P(c,WT.ROWS+r);rrect(g,x+4,y+4,view.sx-8,view.sy-8,6);g.fill()}}
  // scouting: your next opponent's table, faint, where it will stand when the fight starts (the chip on top names them)
  const pre=G.over||!me.alive?null:WT.nextOpponent(G,me);
  if(pre&&pre.lineup.length){g.globalAlpha=.42;for(const u of pre.lineup.slice().sort((a,b)=>b.r-a.r)){const[x,y]=P(WT.COLS-u.c-.5,WT.ROWS-u.r-.5+.28);hero(u.key,u.star,x,y,us*.92,-1,{ring:pre.kind==='boss'?'#ff8a3a':pre.kind==='bonus'?'#ffcf5a':TEAM[1],noCost:1})}g.globalAlpha=1}
  else{const[tx,ty]=P(WT.COLS/2,WT.ROWS/2);g.textAlign='center';g.fillStyle='rgba(255,231,173,.35)';g.font=`700 ${Math.max(12,us*.3)|0}px Cinzel,serif`;g.fillText('Your rival sets up here',tx,ty)}
  const list=me.board.slice().sort((a,b)=>a.r-b.r);
  for(const u of list){if(drag&&drag.moved&&drag.id===u.id)continue;const[x,y]=P(u.c+.5,WT.ROWS+u.r+.8);hero(u.key,u.star,x,y,us,0,{ring:TEAM[0],sel:u.id===sel,crown:u.id===me.leader})}}
// heroes on the table are drawn taller than a cell is deep, so they read on small screens
function unitSize(){return Math.min(view.sx*1.15,view.sy*1.6)}
function bench(){const us=Math.min(view.sx*BW,view.sy*BENCH_H)*1.08;
  for(let i=0;i<WT.BENCH;i++){const u=me.bench[i];if(!u||(drag&&drag.moved&&drag.id===u.id))continue;const[hx,hy]=P((i+.5)*BW,BENCH_Y+BENCH_H*.86);hero(u.key,u.star,hx,hy,us,0,{ring:TEAM[0],sel:u.id===sel,crown:u.id===me.leader})}}
// one hero standing at screen point x,y (its feet), size s
function hero(key,star,x,y,s,face,o){o=o||{};const d=WT.def(key),img=sprite(key,d&&d.art),sz=s*(o.small?.75:o.fight?1:1.1),a0=g.globalAlpha;
  // a dark base under the hero, ringed in its side's colour
  g.fillStyle='rgba(0,0,0,.45)';g.beginPath();g.ellipse(x,y+sz*.02,sz*.34,sz*.12,0,0,7);g.fill();
  g.strokeStyle=o.ring||'#fff';g.lineWidth=o.sel?3.5:2.2;g.globalAlpha=a0*(o.sel?1:.9);g.beginPath();g.ellipse(x,y,sz*.32,sz*.115,0,0,7);g.stroke();g.globalAlpha=a0;
  if(o.sel){g.strokeStyle='rgba(255,231,173,.8)';g.lineWidth=1.5;g.beginPath();g.ellipse(x,y,sz*.4,sz*.15,0,0,7);g.stroke()}
  if(img){g.save();g.translate(x,y);if(face<0)g.scale(-1,1);g.drawImage(img,-sz/2,-sz*.84,sz,sz);g.restore()}
  else{g.fillStyle=d?d.c1:'#999';circ(g,x,y-sz*.3,sz*.24);g.fill();g.fillStyle='#fff';g.font=`800 ${sz*.22|0}px sans-serif`;g.textAlign='center';g.fillText(d?d.name[0]:'?',x,y-sz*.24)}
  if(star>1&&!o.fight){g.fillStyle='#ffcf5a';g.font=`900 ${Math.max(10,s*.22)|0}px sans-serif`;g.textAlign='center';g.strokeStyle='rgba(0,0,0,.75)';g.lineWidth=3;const t='★'.repeat(star);g.strokeText(t,x,y-sz*.88);g.fillText(t,x,y-sz*.88)}
  if(d&&!d.creep&&!o.noCost){g.fillStyle=COSTC[d.cost];g.strokeStyle='rgba(0,0,0,.6)';g.lineWidth=1;circ(g,x+sz*.3,y-sz*.04,Math.max(3,s*.075));g.fill();g.stroke()}
  // the Team Leader's crown, glowing once its super is on
  if(o.crown){const fs=Math.max(12,s*.3)|0,cx=x-sz*.3,cy=y-sz*(o.fight?.78:.7);g.font=`900 ${fs}px sans-serif`;g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(20,10,0,.85)';
    if(o.supOn){g.shadowColor='#ffcf5a';g.shadowBlur=10}g.strokeText('♛',cx,cy);g.fillStyle='#ffd24a';g.fillText('♛',cx,cy);g.shadowBlur=0}}
function fightLayer(B,dt){const mine=mineSide(),us=unitSize();
  const list=B.units.filter(u=>!u.dead).slice().sort((a,b)=>fpos(a)[1]-fpos(b)[1]);
  for(const u of list){const[fx,fy]=fpos(u),[x,y]=P(fx,fy+.28),face=(mine===1?-u.face:u.face),s=us*(u.small?.7:.94)*(u.bigT>0?1.3:1),dbl=u.kind==='clone';
    // shadow doubles are drawn faint, and a transformed hero is drawn bigger
    if(dbl)g.globalAlpha=.55;
    hero(u.key,u.star,x,y,s,face,{ring:dbl?'#9a7cff':TEAM[u.side===mine?0:1],noCost:1,small:u.small,fight:1,crown:u.lead,supOn:!!u.sup});
    g.globalAlpha=1;
    if(u.stunT>0){g.fillStyle='#ffe07a';g.font=`700 ${s*.26|0}px sans-serif`;g.textAlign='center';g.fillText('✦',x,y-s*1.02)}
    if(u.sh>0){g.strokeStyle='rgba(200,230,255,.8)';g.lineWidth=2;circ(g,x,y-s*.4,s*.44);g.stroke()}
    if(u.stealthT>0){g.fillStyle='rgba(10,10,20,.5)';circ(g,x,y-s*.4,s*.38);g.fill()}
    // health and mana, with stars on the bar for 2 and 3 star heroes
    const bw=Math.max(18,s*.66),bx=x-bw/2,by=y-s*.95;g.fillStyle='rgba(0,0,0,.72)';rrect(g,bx-1.5,by-1.5,bw+3,8,3);g.fill();
    g.fillStyle=u.side===mine?'#5fd36e':'#ff5a64';g.fillRect(bx,by,bw*Math.max(0,u.hp/u.max),4);
    if(u.sh>0){g.fillStyle='#e6f2ff';g.fillRect(bx,by,Math.min(bw,bw*u.sh/u.max),2)}
    if(u.maxMana<900){g.fillStyle='#5aa8ff';g.fillRect(bx,by+4.5,bw*Math.min(1,u.mana/u.maxMana),2)}
    if(u.star>1){g.fillStyle='#ffcf5a';g.font=`900 ${Math.max(9,s*.17)|0}px sans-serif`;g.textAlign='center';g.fillText('★'.repeat(u.star),x,by-3)}}
  for(const p of B.proj){const[ax,ay]=fpos(p),[x,y]=P(ax,ay);g.fillStyle=p.col||'#fff';g.shadowColor=p.col||'#fff';g.shadowBlur=10;circ(g,x,y,Math.max(2.5,us*(p.big?.12:.07)));g.fill();g.shadowBlur=0}
  for(const f of B.fx){const[ax,ay]=fpos(f),[x,y]=P(ax,ay),k=Math.max(0,f.t/f.T),col=f.col||'#fff';g.globalAlpha=k;g.strokeStyle=col;g.fillStyle=col;g.lineWidth=2.5;
    if(f.k==='super'){const[cx,cy]=P(...popPos(ax,ay-1.3-(1-k)*.5));g.beginPath();g.ellipse(x,y,(f.r||1.5)*view.sx*(1.2-k*.5),(f.r||1.5)*view.sy*(1.2-k*.5),0,0,7);g.lineWidth=4;g.stroke();
      g.font=`900 ${Math.max(14,us*.32)|0}px Cinzel,serif`;g.textAlign='center';g.lineWidth=3.5;g.strokeStyle='rgba(10,6,4,.9)';g.strokeText('♛ '+(f.n||''),cx,cy);g.fillStyle='#ffd24a';g.fillText('♛ '+(f.n||''),cx,cy)}
    else if(f.k==='boom'||f.k==='heal'||f.k==='shield'||f.k==='ring'||f.k==='buff'||f.k==='deploy'||f.k==='grow'){g.beginPath();g.ellipse(x,y,(f.r||1)*view.sx*(1.1-k*.4),(f.r||1)*view.sy*(1.1-k*.4),0,0,7);g.stroke();g.globalAlpha=k*.25;g.fill()}
    else if(f.k==='line'){const dx=mine===1?-f.dx:f.dx,dy=mine===1?-f.dy:f.dy;g.lineWidth=us*.25;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx*f.len*view.sx,y+dy*f.len*view.sy);g.stroke()}
    else if(f.k==='bolt'){g.beginPath();g.moveTo(x,y-us*2);g.lineTo(x+us*.15,y-us);g.lineTo(x-us*.1,y-us*.8);g.lineTo(x,y);g.stroke()}
    else if(f.k==='arc'||f.k==='dash'||f.k==='blink'){const[bx2,by2]=fpos({x:f.x2,y:f.y2}),[x2,y2]=P(bx2,by2);g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
    else if(f.k==='cast'){const[cx,cy]=P(...popPos(ax,ay-1.15-(1-k)*.4));g.font=`700 ${Math.max(12,us*.24)|0}px "Barlow Condensed",sans-serif`;g.textAlign='center';g.lineWidth=3;g.strokeStyle='rgba(10,6,4,.85)';g.strokeText(f.n||'',cx,cy);g.fillText(f.n||'',cx,cy)}
    else if(f.k==='fin'){circ(g,x,y-us*.4,us*.5*(1.2-k));g.stroke()}
    else if(f.k==='die'){circ(g,x,y,us*.5*(1.3-k));g.stroke()}
    g.globalAlpha=1;f.t-=dt}
  B.fx=B.fx.filter(f=>f.t>0)}

// ---------- the Mini games tile ----------
function featArt(){const bx=$('wtFeatArt');if(!bx||typeof WT==='undefined')return;const keys=['aurel','dhoruk','lumen'];bx.innerHTML=keys.map(k=>`<span class="cbf-c" style="--rc:${RC((WT.def(k)||{}).role)}">${portraitImg(k)}</span>`).join('')}
if($('wtOpen')){wireSetup();wirePlay();featArt()}
window.wartableOpen=openSetup;
// for server/test/wartable.test.js: drive the screens without a browser
window.wartableUI={open:openSetup,start,stop,frame:dt=>G&&frame(dt),state:()=>G,me:()=>me,pick:pickStarters,buy:buyAt,tap:tapSpot,sell:sellSel,fight,
  skip:()=>{speed=6;if(intro)endIntro()},setSpeed:v=>askRate(v),speedRate:()=>curRate(),speedSkip:()=>curSkip(),speedShared:()=>sharedNow(),answerSpeed:y=>answerRequest(y),select:id=>{sel=id},selected:()=>sel,view:()=>view,layout:()=>L,P,spotAt,mineSide,
  layoutFor,rivalRect,overlaps,badge,overSummary,popPos,intro:()=>intro,
  boon:takeBoon,logHtml,infoHtml,roundLabel,planClock,readyText,ready:readyUp,pipsHtml,toasts:()=>toasts.map(q=>({t:q.t,s:q.s,kind:q.kind,key:q.key})),toggleLog,logOpen:()=>logOpen,
  pops:()=>pops.map(q=>({x:q.x,y:q.y,t:q.t,a:q.a,kind:q.kind,drawn:popPos(q.x,q.y-.62-(POP_T-q.t)*.55)}))};
})();
