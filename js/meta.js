// ===== Ascent Arena — meta: profile, coins, mastery, unlocks, post-match, draft bans, tutorial, preview, layout editor, performance =====
// Loaded last.
{
const $=id=>document.getElementById(id),esc=uiEsc;
const P=Object.assign({xp:0,coins:200,games:0,wins:0,hist:[],mast:{},owned:['warden','bastion','lancer','vael','reaver','mystic','pyra','ranger','rook','lumen'],tut:false},(()=>{try{return JSON.parse(localStorage.getItem('aa_profile')||'{}')}catch(e){return{}}})());
const saveP=()=>{try{localStorage.setItem('aa_profile',JSON.stringify(P))}catch(e){}};
window.toast=t=>{const el=document.createElement('div');el.className='toast';el.textContent=t;document.body.append(el);setTimeout(()=>el.classList.add('out'),2600);setTimeout(()=>el.remove(),3100)};

// ---------- profile and account level (#38) ----------
const lvOf=xp=>{let l=1,need=200;while(xp>=need){xp-=need;l++;need=200+l*60}return{l,xp,need}};
function renderTop(){const a=lvOf(P.xp);$('pLv').textContent=a.l;$('coins').textContent=P.coins;$('pLevel').textContent=P.games;$('pWins').textContent=P.wins;
  const t=$('pTitle');if(t)t.textContent=Ascent.title(P.goals&&P.goals.asc)||'Player';const ab=$('ascB');if(ab)ab.innerHTML=Ascent.lobbyHTML(P.goals,today())}

// ---------- goals between matches: the Ascent (ten levels), daily missions and achievements; rules in ascent.js ----------
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let ascTab='track';
function openAscent(tab){if(tab)ascTab=tab;renderAscent();uiShow('ascent')}
function renderAscent(){const b=$('ascBody');if(b)b.innerHTML=Ascent.pageHTML(P.goals,ascTab,today())}
SCREENS.push('ascent');
{const ab=$('ascB');if(ab&&ab.addEventListener)ab.addEventListener('click',()=>openAscent('track'))}
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-asctab]');if(t){ascTab=t.dataset.asctab;renderAscent();return}
  const a=e.target.closest&&e.target.closest('[data-asc]');if(a)openAscent(a.dataset.asc)});
// one finished game: returns what record() returned, after paying coins, saving and announcing what was earned
function goalEvent(ev){if(window.__server)return null;const r=Ascent.record(P.goals,ev,today());P.goals=r.st;P.coins+=r.coins;saveP();
  const say=[];if(r.asc.up)say.push(`Ascent level ${r.asc.up.i+1} done: ${r.asc.up.n}! +${r.asc.up.coins} coins`);
  for(const m of r.daily.done)say.push(`Daily mission done: ${m.goal}. +${m.coins} coins`);if(r.daily.bonus)say.push(`All three daily missions done! +${Ascent.BONUS} coins`);
  for(const x of r.ach.got)say.push(`Achievement: ${x.n}! +${x.coins} coins`);
  // the reward cards (js/unlocks.js) when they are loaded, plain notices otherwise
  if(window.rewardPop){if(r.asc.up)rewardPop({kind:'ascent',title:'Ascent level '+(r.asc.up.i+1),sub:r.asc.up.n,coins:r.asc.up.coins});
    for(const m of r.daily.done)rewardPop({kind:'daily',title:'Daily mission done',sub:m.goal,coins:m.coins});if(r.daily.bonus)rewardPop({kind:'daily',title:'All three daily missions!',sub:'Daily bonus',coins:Ascent.BONUS});
    for(const x of r.ach.got)rewardPop({kind:'ach',title:'Achievement: '+x.n,sub:x.goal,coins:x.coins,ach:x})}
  else say.forEach((t,i)=>setTimeout(()=>toast(t),300+i*900));
  if(say.length&&window.Snd)Snd.play('lvl');renderTop();return r}
window.goalEvent=goalEvent;window.goalState=()=>JSON.parse(JSON.stringify({goals:P.goals||{},coins:P.coins}));
// coins and mastery for other features (skins.js); spend() refuses when the player is short
// the profile for the hero unlocks (js/unlocks.js): account level, owned heroes, and a way to add one
window.Profile={level:()=>lvOf(P.xp).l,owned:()=>P.owned.slice(),games:()=>P.games,
  own(k){if(!HEROES[k]||P.owned.includes(k))return false;P.owned.push(k);saveP();return true}};
window.Wallet={coins:()=>P.coins,spend(n){n=Math.max(0,Math.round(n)||0);if(P.coins<n)return false;P.coins-=n;saveP();renderTop();return true},earn(n){n=Math.max(0,Math.round(n)||0);P.coins+=n;saveP();renderTop();return P.coins},mastery:()=>P.mast};
const _rl=renderLobby;window.renderLobby=()=>{_rl();renderTop()};renderTop();SCREENS.push('profile');if(!P.tut)setTimeout(()=>toast('New here? Try the Tutorial from the main menu'),1200);
function openProfile(){renderProfile();uiShow('profile')}
$('profB').onclick=openProfile;
{const dockP=$('dockProf');if(dockP&&dockP.addEventListener)dockP.addEventListener('click',openProfile)}
function renderProfile(){const a=lvOf(P.xp),top=Object.entries(P.mast).sort((x,y)=>y[1].pts-x[1].pts).slice(0,3);
  $('profBody').innerHTML=`<div class="pf"><div class="pfl"><i>${a.l}</i><div><b>Account level ${a.l}</b><div class="xpb"><i style="width:${a.xp/a.need*100}%"></i></div><small>${a.xp} / ${a.need} XP to level ${a.l+1}</small></div></div>
    <div class="pfs"><span><b>${P.games}</b>games</span><span><b>${P.wins}</b>wins</span><span><b>${P.games?Math.round(P.wins/P.games*100):0}%</b>win rate</span><span><b>${P.coins}</b>coins</span></div></div>
    <h2 class="kh">Ascent</h2><button class="ascm prof" type="button" data-asc="track">${Ascent.lobbyHTML(P.goals,today())}</button>
    <h2 class="kh">Favourite heroes</h2><div class="favs">${top.length?top.map(([k,m])=>`<div class="fav">${mini(k)}<b>${HEROES[k].name}</b><small>${mastName(m.pts)} · ${m.games} games · ${m.wins} wins</small></div>`).join(''):'<p class="nx">Play a match to start your hero mastery.</p>'}</div>
    <h2 class="kh">Match history</h2>${P.hist.length?`<table class="mh"><tr><th>Result</th><th>Hero</th><th>Mode</th><th>K/D/A</th><th>Time</th><th>When</th></tr>${P.hist.slice().reverse().map(m=>`<tr><td class="${m.win?'w':'l'}">${m.win?'Victory':'Defeat'}</td><td>${mini(m.hero)} ${HEROES[m.hero].name}</td><td>${m.mode}</td><td>${m.k}/${m.d}/${m.a}</td><td>${uiClock(m.t)}</td><td>${new Date(m.at).toLocaleDateString()}</td></tr>`).join('')}</table>`:'<p class="nx">No matches yet.</p>'}`}
const mini=k=>`<span class="mp" style="--c:${HEROES[k].c1}">${portrait(HEROES[k])}</span>`;

// ---------- hero mastery (#39) and unlocks (#40) ----------
const MT=[[0,'Novice'],[50,'Adept'],[150,'Expert'],[300,'Master'],[500,'Grandmaster']];
const mastName=p=>MT.filter(m=>p>=m[0]).pop()[1];
const mastLv=p=>MT.filter(m=>p>=m[0]).length;
window.heroBadge=h=>{const m=P.mast[h.key];const lock=!isUnlocked(h.key);return(m&&m.pts>=50?`<span class="mb" title="${mastName(m.pts)}">${'★'.repeat(mastLv(m.pts)-1)}</span>`:'')+(lock?`<span class="lk">${window.Unlocks?uiEsc(Unlocks.short(h.key)):price(h.key)+' coins'}</span>`:'')};
window.isUnlocked=k=>SET.free||P.owned.includes(k);
// heroes are earned on the Hero Road (js/unlocks.js); coins only unlock one early
const price=k=>window.Unlocks?Unlocks.PRICE:({Tank:400,Fighter:450,Assassin:550,Mage:500,Marksman:500,Support:400})[HEROES[k].role];
window.previewHTML=h=>{const m=P.mast[h.key]||{pts:0,games:0,wins:0},nxt=MT.find(x=>x[0]>m.pts);
  return`<canvas class="pv" id="pv" width="300" height="220" aria-label="${h.name} animation preview"></canvas><div class="mast"><b>${mastName(m.pts)}</b> mastery · ${m.pts} pts${nxt?` <small>(${nxt[0]-m.pts} to ${nxt[1]})</small>`:''}<br><small>${m.games} games · ${m.wins} wins</small></div>
    ${isUnlocked(h.key)?'':window.Unlocks?Unlocks.detailHTML(h.key,P.coins):`<button class="cta" data-unlock="${h.key}">Unlock for ${price(h.key)} coins</button><small class="nx">You have ${P.coins} coins. Or turn on Free play in Settings.</small>`}`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-unlock]');if(!b)return;const k=b.dataset.unlock;if(P.coins<price(k)){toast('Not enough coins: win matches to earn more');return}
  P.coins-=price(k);P.owned.push(k);saveP();if(window.heroUnlockedPop)heroUnlockedPop(k,'Unlocked with coins');else toast(HEROES[k].name+' unlocked!');Snd.play('kill');openDetail(k);renderGallery();renderTop()});

// ---------- animated hero preview (#44) ----------
let pvRaf=0;
const _od=openDetail;window.openDetail=k=>{_od(k);cancelAnimationFrame(pvRaf);const c=$('pv');if(!c)return;const g=c.getContext('2d'),H=HEROES[k],h={H,key:k,r:17,team:0,x:150,y:140,fx:1,fy:0,mv:false,atkA:0,castA:0,finA:0,hitT:-9,col:H.c1};let t0=performance.now();
  const phases=[['Idle',2],['Walk',2],['Attack',2.4],['Skill: '+H.sk[0].n,1.6],['Finisher: '+H.fin.n,1.6]];
  const loop=now=>{if($('detail').hidden||!document.body.contains(c))return;const T=(now-t0)/1000,tot=phases.reduce((s,p)=>s+p[1],0);let ph=T%tot,i=0;while(ph>phases[i][1]){ph-=phases[i][1];i++}
    h.mv=i===1;h.fx=Math.cos(T*.6)>0?1:-1;if(i===2)h.atkA=Math.max(0,1-(ph%.6)/.25);else if(i===4)h.atkA=Math.max(0,1-ph/.3);else h.atkA=0;h.castA=i===3?Math.max(0,1-ph/.8):0;h.finA=i===4?Math.max(0,1-ph/.6):0;
    g.setTransform(1,0,0,1,0,0);g.fillStyle=pat(g,'grass',1);g.fillRect(0,0,300,220);const vg=g.createRadialGradient(150,130,40,150,130,200);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(0,0,0,.6)');g.fillStyle=vg;g.fillRect(0,0,300,220);
    g.save();g.translate(150,140);g.scale(2.2,2.2);g.translate(-150,-140);drawHeroSprite(g,h,T);
    if(i===3||i===4){g.globalAlpha=Math.max(0,1-ph/1.2);g.strokeStyle=i===4?'#fff2c0':H.c1;g.lineWidth=3;g.beginPath();g.arc(150+h.fx*30,136,10+ph*30,0,7);g.stroke();g.globalAlpha=1}g.restore();
    g.fillStyle='rgba(0,0,0,.55)';g.fillRect(0,190,300,30);g.fillStyle='#f3ead8';g.font='700 15px "Barlow Condensed",sans-serif';g.textAlign='center';g.fillText(phases[i][0],150,210);pvRaf=requestAnimationFrame(loop)};pvRaf=requestAnimationFrame(loop)};

// ---------- post-match screen (#43) and rewards ----------
HOOK.update.push(()=>{if(G.mode!=='classic')return;G.tl=G.tl||[];const last=G.tl[G.tl.length-1];if(!last||G.T-last.t>=10){const sum=t=>heroes().filter(h=>h.team===t).reduce((s,h)=>s+(h.earned||0),0);G.tl.push({t:G.T,g0:sum(0),g1:sum(1)})}});
{const _g=gainGold;gainGold=function(h,g){h.earned=(h.earned||0)+g;_g(h,g)}}
const _end=UI.end;UI.end=win=>{if(!G.running)return;const me=G.me,mode=G.matchMode||'classic';_end(win);statInit(me);
  const score=h=>{statInit(h);return h.k*3+h.a*1.5-h.d+h.dmgDealt/1500+(h.earned||0)/800};const mvp=heroes().slice().sort((a,b)=>score(b)-score(a))[0];
  const coins=G.tut?0:40+me.k*8+me.a*3+(win?80:25),xp=G.tut?0:90+(win?60:0)+me.k*5,mp=G.tut?0:(win?30:15)+me.k*2;
  if(!G.tut){P.games++;if(win)P.wins++;P.coins+=coins;P.xp+=xp;const m=P.mast[me.key]=P.mast[me.key]||{pts:0,games:0,wins:0};const before=mastName(m.pts);m.pts+=mp;m.games++;if(win)m.wins++;
    P.hist.push({hero:me.key,win,mode:MODES[mode]?MODES[mode].n:mode,k:me.k,d:me.d,a:me.a,t:G.T,at:Date.now()});if(P.hist.length>20)P.hist.shift();saveP();var up=mastName(m.pts)!==before?mastName(m.pts):'';
    if(!(typeof NET!=='undefined'&&NET&&NET.spectate)){const towers=G.units.filter(u=>u.kind==='tower'&&u.dead&&u.team!==me.team&&u.team<2).length;
      var goals=goalEvent({game:true,win:!!win,td:me.k+me.a,towers,hero:me.key,role:me.H.role,mvp:mvp===me,mast:mp,mastMax:Math.max(0,...Object.values(P.mast).map(x=>x.pts||0)),five:heroes().filter(h=>h.team===me.team).length>=5})}}
  const tl=G.tl||[],diff=tl.map(p=>me.team===0?p.g0-p.g1:p.g1-p.g0),mx=Math.max(500,...diff.map(Math.abs)),Wd=600,Hd=140;
  const pts=diff.map((d,i)=>`${(i/Math.max(1,diff.length-1)*Wd).toFixed(1)},${(Hd/2-d/mx*(Hd/2-8)).toFixed(1)}`).join(' ');
  $('ovX').innerHTML=`<div class="mvp">${mini(mvp.key)}<div><small>MVP</small><b>${mvp.H.name}${mvp===me?' (you)':''}</b><span>${mvp.k}/${mvp.d}/${mvp.a} · ${Math.round(mvp.dmgDealt/100)/10}k damage</span></div></div>
    <div class="os"><span><b>${me.k}/${me.d}/${me.a}</b>K/D/A</span><span><b>${Math.round((me.earned||0))}</b>gold earned</span><span><b>${Math.round(me.dmgDealt/100)/10}k</b>damage</span><span><b>${me.lv}</b>level</span></div>
    ${diff.length>2?`<figure class="gchart"><figcaption>Your team’s gold lead over the match</figcaption><svg viewBox="0 0 ${Wd} ${Hd}" preserveAspectRatio="none"><line x1="0" x2="${Wd}" y1="${Hd/2}" y2="${Hd/2}" stroke="rgba(243,234,216,.25)" stroke-dasharray="4 4"/><polyline points="${pts}" fill="none" stroke="#ffcf5a" stroke-width="3" vector-effect="non-scaling-stroke"/></svg><div class="gl"><span>+${Math.round(mx)}</span><span>−${Math.round(mx)}</span></div></figure>`:''}
    ${G.tut?'':`<div class="rw"><span>+${coins} coins</span><span>+${xp} account XP</span><span>+${mp} ${me.H.name} mastery${up?' · now '+up+'!':''}</span></div>${Ascent.matchHTML(goals)}`}
    <button class="back" id="ovAgain">Play again</button>`;
  $('ovAgain').onclick=()=>{uiShow('draft');renderDraft()};G.tl=[];G.tut=false};

// ---------- draft with bans and pick reveal (#42) ----------
const _go=$('dGo').onclick;
$('dGo').onclick=()=>{const d=uiDraft();if(d.dMode!=='practice'&&!isUnlocked(d.dHero)){toast('That hero is locked');return}_go()};
$('dBan').onclick=()=>{const d=uiDraft();if(!isUnlocked(d.dHero)){toast('That hero is locked');return}if(d.dMode==='rush'||d.dMode==='egghunt'||d.dMode==='raid'||d.dMode==='practice'||matchOpts.mode==='duel'||matchOpts.mode==='brawl'||(matchOpts.mode==='custom'&&matchOpts.size<3)){toast('Bans are for Classic and large custom games');return}banPhase(d)};
let BP=null;
function banPhase(d){BP={d,ban:null};$('draftx').hidden=false;renderBan()}
function renderBan(){const d=BP.d,ks=Object.keys(HEROES).filter(k=>k!==d.dHero);
  $('draftx').innerHTML=`<div class="bwrap"><div class="bar"><h1>Ban a hero</h1><button class="back" id="bpSkip">No ban</button><button class="back" id="bpX">Back</button></div><p class="nx">Banned heroes can’t be picked by either team this match. You picked ${HEROES[d.dHero].name}.</p>
    <div class="hgrid sm">${ks.map(k=>`<button class="hc${BP.ban===k?' sel':''}" data-ban="${k}" style="--rc:${ROLE[HEROES[k].role].c}">${heroCardInner(HEROES[k])}</button>`).join('')}</div>
    <div class="dfoot"><div>${BP.ban?'Ban: <b>'+HEROES[BP.ban].name+'</b>':'Tap a hero to ban'}</div><button class="cta" id="bpGo" ${BP.ban?'':'disabled'}>Lock in ban</button></div></div>`;
  $('bpX').onclick=()=>{$('draftx').hidden=true};$('bpSkip').onclick=()=>reveal(null);$('bpGo').onclick=()=>reveal(BP.ban)}
$('draftx').addEventListener('click',e=>{const b=e.target.closest('[data-ban]');if(b){BP.ban=b.dataset.ban;renderBan()}});
function reveal(myBan){const d=BP.d,size=matchOpts.mode==='custom'?matchOpts.size:5,all=Object.keys(HEROES);const bans=[myBan].filter(Boolean);
  const pool=()=>all.filter(k=>!bans.includes(k)&&k!==d.dHero&&!picks[0].includes(k)&&!picks[1].includes(k));const picks=[[],[]];
  const enemyBan=pool().sort((a,b)=>(BAL[b]?BAL[b].dmg:1)-(BAL[a]?BAL[a].dmg:1))[Math.random()*5|0];bans.push(enemyBan);const allyBan=pool()[Math.random()*pool().length|0];bans.push(allyBan);
  const want=['Tank','Mage','Marksman','Fighter','Assassin','Support'];const draft=t=>{const have=new Set(picks[t].map(k=>HEROES[k].role).concat(t===0?[HEROES[d.dHero].role]:[]));const r=want.find(x=>!have.has(x));const c=pool().filter(k=>!r||HEROES[k].role===r);const p=(c.length?c:pool());return p[Math.random()*p.length|0]};
  for(let i=0;i<size;i++){if(i<size-1)picks[0].push(draft(0));picks[1].push(draft(1))}
  const row=(t,list)=>`<div class="prow ${t?'en':'al'}"><h3>${t?'Enemy team':'Your team'}</h3><div>${(t?list:[d.dHero,...list]).map((k,i)=>`<div class="pk" style="animation-delay:${i*.35+(t?.15:0)}s">${portrait(HEROES[k])}<b>${HEROES[k].name}</b><small>${HEROES[k].role}</small></div>`).join('')}</div></div>`;
  $('draftx').innerHTML=`<div class="bwrap"><div class="bar"><h1>Draft</h1></div><p class="nx">Bans: ${bans.map(k=>`<b class="bn">${HEROES[k].name}</b>`).join(' ')} · The AI drafts a balanced team: tank, mage, marksman and more.</p>${row(0,picks[0])}${row(1,picks[1])}
    <div class="dfoot"><div>Ready?</div><button class="cta" id="bpStart">Start battle</button></div></div>`;Snd.play('cast');
  $('bpStart').onclick=()=>{$('draftx').hidden=true;window.nextPicks=picks;_go()}}
{const _sm=setupMatch;setupMatch=function(o){const r=_sm(o);const pk=window.nextPicks;window.nextPicks=null;if(pk)for(let t=0;t<2;t++){const ai=heroes().filter(h=>h.ai&&h.team===t);ai.forEach((h,i)=>{const k=pk[t][i];if(!k)return;const n=mkHero(k,t,true,h.lane);n.lane=h.lane;G.units[G.units.indexOf(h)]=n})}return r}}

// ---------- tutorial (#41) ----------
const STEPS=[['Move','Drag anywhere on the left half of the screen (or use WASD) to walk toward the lane.',s=>s.moved>120],
  ['Attack','Stand near enemy minions, or hold Attack. Last-hit 3 minions for gold.',s=>s.cs>=3],
  ['Use a skill','Tap the Charge button. Drag it instead to aim.',s=>s.cast],
  ['Learn a skill','When a gold + appears on a skill button, tap it to rank the skill up.',s=>G.me.sr.reduce((a,b)=>a+b,0)>1],
  ['Shop','Tap Shop (or the quick-buy button next to it) and buy an item.',s=>G.me.items.length>0],
  ['Take the tower','Destroy the enemy tower ahead. It only shoots heroes when no minions are near it.',s=>!G.units.some(u=>u.kind==='tower'&&u.team===1&&!u.core&&!u.dead&&u.lane==='top'&&!u.guard)],
  ['Done!','Tutorial complete: +150 coins. Try a Classic 5v5 next.',()=>false]];
let TS=null;
function startTutorial(){const keep={...matchOpts};Object.assign(matchOpts,{mode:'custom',size:1,lanes:1,fog:false,night:false,speed:1.5,theme:'summer'});
  startGame('classic','lancer','top');Object.assign(matchOpts,keep);G.tut=true;G.units=G.units.filter(u=>!(u.kind==='hero'&&u.team===1));
  for(const u of G.units)if(u.kind==='tower'&&u.team===1&&u.lane==='top'&&!u.guard){u.hp=u.maxHp=900}TS={i:0,moved:0,cs:0,cast:false,lx:G.me.x,ly:G.me.y};$('tut').hidden=false;renderTut()}
function renderTut(){const s=STEPS[TS.i];$('tut').innerHTML=`<small>Tutorial · step ${Math.min(TS.i+1,STEPS.length-1)} of ${STEPS.length-1}</small><b>${s[0]}</b><span>${s[1]}</span><button class="back" id="tutX">${TS.i===STEPS.length-1?'Finish':'Skip tutorial'}</button>`;
  $('tutX').onclick=()=>{const done=TS.i===STEPS.length-1;$('tut').hidden=true;TS=null;if(done){P.tut=true;P.coins+=150;saveP()}G.running=false;G.tut=false;uiShow('lobby')}}
{const _d=die;die=function(t,src){const was=t.dead;_d(t,src);if(TS&&!was&&t.kind==='minion'&&src===G.me)TS.cs++}}
{const _c=cast;cast=function(h,i,a){const r=_c(h,i,a);if(TS&&r&&h===G.me)TS.cast=true;return r}}
HOOK.frame.push(()=>{if(!TS||!G.running)return;const me=G.me;TS.moved+=Math.hypot(me.x-TS.lx,me.y-TS.ly);TS.lx=me.x;TS.ly=me.y;if(TS.i<STEPS.length-1&&STEPS[TS.i][2](TS)){TS.i++;Snd.play('lvl');renderTut();if(TS.i===STEPS.length-1){P.tut=true;P.coins+=150;saveP();renderTop()}}});
$('tutB').onclick=startTutorial;

// ---------- layout editor (#35) ----------
const LAY=Object.assign({pos:{},size:1,op:1},(()=>{try{return JSON.parse(localStorage.getItem('aa_layout')||'{}')}catch(e){return{}}})());
const LAYIDS=['atk','b0','b1','b2','bU','rec','hitM','hitT','spB','spC','wardB','actB'];
function applyLayout(){for(const id of LAYIDS){const el=$(id),p=LAY.pos[id];if(el)el.style.translate=p?`${p[0]}px ${p[1]}px`:''}document.documentElement.style.setProperty('--bs',LAY.size);document.documentElement.style.setProperty('--bo',LAY.op);
  const j=LAY.pos.joy;$('ring').style.translate=j?`${j[0]}px ${j[1]}px`:''}
applyLayout();
let LE=null;
window.editLayout=()=>{if(!G.running){toast('Start a match first: the layout is edited on the battle screen');return}$('settings').hidden=true;G.paused=true;document.body.classList.add('ledit');$('lbar').hidden=false;LE={}};
$('hud').addEventListener('pointerdown',e=>{if(!document.body.classList.contains('ledit'))return;const el=e.target.closest('#btns button,#ring');if(!el)return;e.preventDefault();e.stopPropagation();const id=el.id==='ring'?'joy':el.id,p=LAY.pos[id]||[0,0];LE={id,el,sx:e.clientX,sy:e.clientY,p0:[...p]};el.setPointerCapture(e.pointerId)},true);
$('hud').addEventListener('pointermove',e=>{if(!LE||!LE.el)return;const s=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui'))||1;LAY.pos[LE.id]=[LE.p0[0]+(e.clientX-LE.sx)/s/LAY.size,LE.p0[1]+(e.clientY-LE.sy)/s/LAY.size];applyLayout()},true);
$('hud').addEventListener('pointerup',()=>{if(LE)LE.el=null},true);
$('lbar').addEventListener('click',e=>{const b=e.target.closest('[data-l]');if(!b)return;const a=b.dataset.l;
  if(a==='s+')LAY.size=Math.min(1.4,+(LAY.size+.1).toFixed(2));if(a==='s-')LAY.size=Math.max(.7,+(LAY.size-.1).toFixed(2));if(a==='o+')LAY.op=Math.min(1,+(LAY.op+.15).toFixed(2));if(a==='o-')LAY.op=Math.max(.3,+(LAY.op-.15).toFixed(2));
  if(a==='reset'){LAY.pos={};LAY.size=1;LAY.op=1}if(a==='done'){try{localStorage.setItem('aa_layout',JSON.stringify(LAY))}catch(x){}document.body.classList.remove('ledit');$('lbar').hidden=true;G.paused=false;LE=null}applyLayout()});

// (the death animation, heroes toppling and fading, moved to js/gfx2.js, which covers minions and monsters too)
// ---------- performance and accessibility (#50) ----------
{const d=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'shadowBlur');Object.defineProperty(cx,'shadowBlur',{get(){return d.get.call(this)},set(v){d.set.call(this,SET.fx==='low'?0:v)}})}
{const _sh=shake;shake=function(a){if(SET.shake===false||matchMedia('(prefers-reduced-motion: reduce)').matches)return;_sh(a)}}
let fpsN=0,fpsT=performance.now(),slowN=0;HOOK.frame.push(()=>{fpsN++;const n=performance.now();if(n-fpsT>1000){const f=Math.round(fpsN*1000/(n-fpsT)),fpsT0=fpsT;fpsN=0;fpsT=n;if(f>=30)slowN=0;const el=$('fps');el.hidden=!SET.fps||!G.running;el.textContent=f+' fps';
  if(G.running&&!G.paused&&document.visibilityState==='visible'&&n-fpsT0<1500&&SET.fx==='high'&&f<30&&++slowN>=3&&!G.autoLow){G.autoLow=true;toast('Running slowly: set Effects quality to Medium or Low in Settings for a smoother game')}}});
if(SET.shake==null)SET.shake=true;
}
