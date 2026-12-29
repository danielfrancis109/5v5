// ===== Ascent Arena — the Hero Road: 10 starter heroes, every other hero earned by playing, and the rewards that bring you back =====
// New players start with 10 heroes. Each of the other 40 has one way to earn it: a story battle, a mini game, an achievement,
// an Ascent level, an account level, the Daily Gift's seventh day, or hero mastery. Coins can still unlock one early, at a high price.
// Rewards between games: a Daily Gift calendar (seven boxes, one a day, the seventh a hero for the first three weeks), a welcome-back
// gift after three days away (with a Hero Ticket after a week: unlock any hero you choose), and a first-win-of-the-day bonus.
// Every unlock and reward gets a pop-up. Rules are pure functions (HeroRoad.R, tested in server/test/unlocks.test.js); the rest
// is browser only and keeps its own state in localStorage under aa_road. The owned list itself stays in the profile (meta.js).
// Strict mode keeps the functions below inside this file (sloppy mode would leak them as globals and replace engine.js goTo).
'use strict';
{
const STARTERS=['warden','bastion','lancer','vael','reaver','mystic','pyra','ranger','rook','lumen'];
const PRICE=1500;
// one line per locked hero: src = where it is earned
const ROAD=[
  {k:'korrgan',  src:'story',id:'gate'},
  {k:'kagero',   src:'story',id:'ford'},
  {k:'torva',    src:'story',id:'pit'},
  {k:'isolde',   src:'story',id:'pass'},
  {k:'kitsu',    src:'story',id:'raid'},
  {k:'selune',   src:'story',id:'tower'},
  {k:'jiro',     src:'story',id:'blade'},
  {k:'emberhide',src:'story',id:'keep'},
  {k:'tidewall', src:'story',id:'court'},
  {k:'mortis',   src:'story',id:'crown'},
  {k:'wren',     src:'mini',m:'egg',  need:1},
  {k:'pip',      src:'mini',m:'egg',  need:3},
  {k:'ironhoof', src:'mini',m:'raid', need:1},
  {k:'dhoruk',   src:'mini',m:'raid', need:3},
  {k:'kestrel',  src:'mini',m:'rush', need:1},
  {k:'ixa',      src:'mini',m:'rush', need:3},
  {k:'chime',    src:'mini',m:'cards',need:1},
  {k:'coppel',   src:'mini',m:'cards',need:5},
  {k:'brakka',   src:'ach',id:'firstwin'},
  {k:'grumhorn', src:'ach',id:'vet'},
  {k:'ashkar',   src:'ach',id:'unstop'},
  {k:'corvin',   src:'ach',id:'war'},
  {k:'atalan',   src:'ach',id:'siege'},
  {k:'vesper',   src:'ach',id:'star'},
  {k:'sumi',     src:'ach',id:'versa'},
  {k:'liang',    src:'ach',id:'devoted'},
  {k:'zephra',   src:'ach',id:'table'},
  {k:'oru',      src:'ach',id:'daily'},
  {k:'aurel',    src:'ach',id:'summit'},
  {k:'bramble',  src:'asc',need:2},
  {k:'sable',    src:'asc',need:5},
  {k:'nyx',      src:'asc',need:8},
  {k:'kaida',    src:'level',need:3},
  {k:'tempra',   src:'level',need:5},
  {k:'rani',     src:'level',need:8},
  {k:'morwen',   src:'level',need:12},
  {k:'yara',     src:'gift',need:1},
  {k:'sevra',    src:'gift',need:2},
  {k:'talon',    src:'gift',need:3},
  {k:'volt',     src:'mast',need:3}];
const BY={};for(const e of ROAD)BY[e.k]=e;
const GROUPS=[['story','Story · The Hollow Crown'],['mini','Mini games'],['ach','Achievements'],['asc','The Ascent'],['level','Account level'],['gift','Daily Gift'],['mast','Hero mastery']];
const MINI={egg:['Egg Hunt','Win Egg Hunt','Win Egg Hunt {n} times','egghunt'],raid:['Guardian Raid','Win a Guardian Raid','Win Guardian Raid {n} times','raid'],
  rush:['Jungle Rush','Clear Jungle Rush','Clear Jungle Rush {n} times','rush'],cards:['Hero Cards','Win a Hero Cards battle','Win {n} Hero Cards battles','cards']};
const GIFT=[50,75,100,125,150,200];   // Daily Gift coins for days 1 to 6; day 7 is a hero for weeks 1 to 3, then GIFT7 coins
const GIFT7=400,FIRST_WIN=100,MAST_PTS=50;

// ---------- rules (pure) ----------
const dayN=d=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(String(d||''));return m?Date.UTC(+m[1],+m[2]-1,+m[3])/864e5:NaN};
const R={STARTERS,ROAD,BY,GROUPS,MINI,PRICE,GIFT,GIFT7,FIRST_WIN,
  // the saved state, made safe whatever localStorage held
  norm(s){s=s&&typeof s==='object'?s:{};const n=v=>Math.max(0,Math.floor(+v||0)),m=s.mini&&typeof s.mini==='object'?s.mini:{},c=s.cal&&typeof s.cal==='object'?s.cal:{};
    const day=v=>typeof v==='string'&&!isNaN(dayN(v))?v:'';
    return{init:!!s.init,mini:{egg:n(m.egg),raid:n(m.raid),rush:n(m.rush),cards:n(m.cards)},cal:{n:n(c.n),last:day(c.last)},seen:day(s.seen),fw:day(s.fw),tickets:Math.min(9,n(s.tickets)),intro:!!s.intro}},
  // progress on one hero's goal; w = {story:[ids], ach:[ids], asc, level, gifts, mast, mini:{...}}
  prog(e,w){switch(e.src){
    case'story':return{v:(w.story||[]).includes(e.id)?1:0,need:1};
    case'mini':return{v:Math.min(e.need,(w.mini||{})[e.m]|0),need:e.need};
    case'ach':return{v:(w.ach||[]).includes(e.id)?1:0,need:1};
    case'asc':return{v:Math.min(e.need,w.asc|0),need:e.need};
    case'level':return{v:Math.min(e.need,w.level|0),need:e.need};
    case'gift':return{v:Math.min(e.need,w.gifts|0),need:e.need};
    case'mast':return{v:Math.min(e.need,w.mast|0),need:e.need}}return{v:0,need:1}},
  done(e,w){const p=this.prog(e,w);return p.v>=p.need},
  // the heroes this world has earned that the owned list lacks
  earned(w,owned){return ROAD.filter(e=>!owned.includes(e.k)&&this.done(e,w)).map(e=>e.k)},
  // how to earn a hero, in a sentence and in a word or two (cards in the hero grid). story/ach: lookups for names
  how(k,story,ach){const e=BY[k];if(!e)return STARTERS.includes(k)?'Starter hero':'';
    switch(e.src){
      case'story':{const i=story?story.idx(e.id):-1;return`Win story battle ${i+1}${story&&story.title(e.id)?': '+story.title(e.id):''}`}
      case'mini':{const M=MINI[e.m];return e.need===1?M[1]:M[2].replace('{n}',e.need)}
      case'ach':{const a=ach?ach(e.id):null;return a?`Earn the achievement ${a.n}: ${a.goal.charAt(0).toLowerCase()+a.goal.slice(1)}`:'Earn an achievement'}
      case'asc':return`Finish Ascent level ${e.need}`;
      case'level':return`Reach account level ${e.need}`;
      case'gift':return`Open the Daily Gift on day 7 of week ${e.need}`;
      case'mast':return`Reach Adept mastery (${MAST_PTS} points) with ${e.need} heroes`}return''},
  short(k,story){const e=BY[k];if(!e)return'';
    switch(e.src){case'story':return'Story '+((story?story.idx(e.id):-1)+1);case'mini':return MINI[e.m][0]+(e.need>1?' ×'+e.need:'');case'ach':return'Achievement';
      case'asc':return'Ascent '+e.need;case'level':return'Level '+e.need;case'gift':return'Daily Gift';case'mast':return'Mastery'}return''},
  // ---------- Daily Gift: one box a day, in order; a missed day doesn't reset it ----------
  giftReady(cal,day){return!!day&&cal.last!==day},
  // what box number n (0 = the very first) holds
  giftAt(n){const d=n%7,week=Math.floor(n/7)+1;if(d<6)return{day:d+1,week,coins:GIFT[d]};
    const h=ROAD.find(e=>e.src==='gift'&&e.need===week);return h?{day:7,week,hero:h.k}:{day:7,week,coins:GIFT7}},
  claim(cal,day){if(!this.giftReady(cal,day))return null;const g=this.giftAt(cal.n);return{cal:{n:cal.n+1,last:day},gift:g}},
  gifts(cal){return Math.floor(cal.n/7)},
  // ---------- welcome back: days away since the last visit ----------
  away(prev,day){const a=dayN(prev),b=dayN(day);return isNaN(a)||isNaN(b)?0:Math.max(0,Math.round(b-a))},
  welcome(prev,day){const d=this.away(prev,day);if(d<3)return null;return{days:d,coins:d>=7?500:250,ticket:d>=7}},
  firstWin(s,day){return!!day&&s.fw!==day}};

// ---------- browser ----------
const LS='aa_road';
let S=R.norm((()=>{try{return JSON.parse(localStorage.getItem(LS)||'{}')}catch(e){return{}}})());
const save=()=>{try{localStorage.setItem(LS,JSON.stringify(S))}catch(e){}};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const esc=s=>window.uiEsc?uiEsc(s):String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=id=>document.getElementById(id);
const story={idx:id=>typeof ST!=='undefined'&&ST.IDX&&ST.IDX[id]!=null?ST.IDX[id]:-1,title:id=>{const i=story.idx(id);return i>=0?ST.CH[i].t:''}};
const achOf=id=>typeof Ascent!=='undefined'?Ascent.ACH.find(x=>x.id===id):null;
const owned=()=>window.Profile?Profile.owned():STARTERS.slice();
function world(){const g=window.goalState?goalState().goals||{}:{},A=typeof Ascent!=='undefined'?Ascent:null;
  const mast=window.Wallet&&Wallet.mastery?Object.values(Wallet.mastery()||{}).filter(m=>m&&m.pts>=MAST_PTS).length:0;
  return{story:typeof ST!=='undefined'?ST.CH.filter(b=>ST.isDone(b.id)).map(b=>b.id):[],ach:A?A.anorm(g.ach).got:[],asc:A?A.norm(g.asc).done:0,
    level:window.Profile?Profile.level():1,gifts:R.gifts(S.cal),mast,mini:S.mini}}
const how=k=>R.how(k,story,achOf);
const pd=k=>{const e=BY[k];return e?R.prog(e,world()):{v:1,need:1}};
const HN=k=>HEROES[k]?HEROES[k].name:k;
const sound=n=>{try{if(window.Snd)Snd.play(n)}catch(e){}};
const motion=()=>!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);

// ---------- pop-ups: one at a time, never over a running battle ----------
const Q=[];let open=null;
function queue(p){Q.push(p);pump()}
function pump(){if(open||!Q.length)return;if(typeof G!=='undefined'&&G.running)return;const p=Q.shift();
  const el=document.createElement('div');el.className='rdPop';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');
  el.innerHTML=`<div class="rdCard ${p.cls||''}">${p.rays?'<div class="rdRays" aria-hidden="true"></div>':''}${p.html}</div>${p.rays&&motion()?confetti():''}`;
  document.body.append(el);open=el;requestAnimationFrame(()=>el.classList.add('in'));sound(p.sound||'lvl');
  const close=()=>{if(open!==el)return;el.classList.remove('in');el.classList.add('out');setTimeout(()=>{el.remove();if(open===el)open=null;pump()},220)};
  el.addEventListener('click',e=>{const b=e.target.closest('[data-rd]');if(!b){if(e.target===el&&!p.sticky)close();return}const a=b.dataset.rd;
    if(p.on&&p.on(a,b,el)===false)return;close()});
  if(p.after)p.after(el);const f=el.querySelector('[data-rd]');if(f&&f.focus)f.focus()}
const confetti=()=>{let s='';const C=['#ffcf5a','#ff7a5c','#8fd0ff','#8fe3a8','#f1d4ff','#fff2c0'];for(let i=0;i<34;i++)s+=`<i style="left:${(i*29+7)%100}%;background:${C[i%C.length]};animation-delay:${(i%9)*.08}s;animation-duration:${1.6+(i%5)*.25}s;--x:${(i%7-3)*18}px;--r:${(i*47)%360}deg"></i>`;return`<div class="rdConf" aria-hidden="true">${s}</div>`};
const pic=(k,cls)=>HEROES[k]&&typeof portrait==='function'?portrait(HEROES[k],cls||''):'';

// a new hero: rays, the portrait, how it was earned, and a button to play it
function heroPop(k,why){if(!HEROES[k])return;const h=HEROES[k],rc=typeof ROLE!=='undefined'&&ROLE[h.role]?ROLE[h.role].c:'#ffcf5a';
  queue({rays:true,cls:'hero',sound:'kill',html:`<small class="rdKick">New hero unlocked</small><div class="rdArt" style="--rc:${rc}">${pic(k,'big')}</div>
    <h2>${esc(h.name)}</h2><span class="rolechip" style="--rc:${rc}">${h.role}</span><p>${esc(why||how(k))}</p>
    <div class="rdBtns"><button class="cta" type="button" data-rd="play">Play ${esc(h.name)}</button><button class="back" type="button" data-rd="road">Hero Road</button><button class="back" type="button" data-rd="ok">Nice!</button></div>`,
    on(a){if(a==='play'&&window.openDraft){openDraft('classic');if(window.uiDraftSet)uiDraftSet(k)}if(a==='road')openRoad()}})}
window.heroUnlockedPop=heroPop;
// several heroes at once (heroes you had earned before the Hero Road, or a big catch-up)
function manyPop(ks,title,text){queue({rays:true,cls:'many',sound:'kill',html:`<small class="rdKick">${esc(title)}</small><div class="rdRow">${ks.map(k=>`<span class="rdMini">${pic(k)}<b>${esc(HN(k))}</b></span>`).join('')}</div>
  <p>${esc(text)}</p><div class="rdBtns"><button class="cta" type="button" data-rd="road">See the Hero Road</button><button class="back" type="button" data-rd="ok">Nice!</button></div>`,on(a){if(a==='road')openRoad()}})}

// small reward cards across the top: Ascent levels, daily missions, achievements, first win of the day, coins
const RQ=[];let rqBusy=false;
const RICON={ascent:'▲',daily:'✓',ach:'★',coins:'◎',win:'♛',gift:'❖'};
function rewardPop(o){RQ.push(o);if(!rqBusy)nextReward()}
function nextReward(){const o=RQ.shift();if(!o){rqBusy=false;return}rqBusy=true;const el=document.createElement('div');el.className='rdBan k-'+(o.kind||'coins');el.setAttribute('role','status');
  const medal=o.ach&&typeof Ascent!=='undefined'?Ascent.medal(o.ach,true,34):`<i class="rdIc" aria-hidden="true">${RICON[o.kind]||'◎'}</i>`;
  el.innerHTML=`${medal}<span><b>${esc(o.title)}</b>${o.sub?`<small>${esc(o.sub)}</small>`:''}</span>${o.coins?`<em>+${o.coins}</em>`:''}`;
  document.body.append(el);requestAnimationFrame(()=>el.classList.add('in'));sound('gold');
  setTimeout(()=>el.classList.add('out'),2300);setTimeout(()=>{el.remove();nextReward()},2700)}
window.rewardPop=rewardPop;

// ---------- earning ----------
// checks every goal and unlocks what is new; quiet = no pop-ups (used once, when the Hero Road first loads)
function sync(quiet){if(!window.Profile)return[];const got=R.earned(world(),owned()).filter(k=>Profile.own(k));
  if(!quiet){if(got.length>3)manyPop(got,got.length+' new heroes unlocked','You earned them all at once. They are ready in every mode.');else for(const k of got)heroPop(k)}
  if(got.length)refresh();return got}
function coins(n,title,sub,kind){if(!n||!window.Wallet)return;Wallet.earn(n);rewardPop({kind:kind||'coins',title,sub,coins:n})}
function firstWin(){const d=today();if(!R.firstWin(S,d))return;S.fw=d;save();coins(FIRST_WIN,'First win of the day!','Bonus coins, again tomorrow','win')}
function mini(m,win){if(!win||!(m in S.mini))return;S.mini[m]++;save();firstWin();sync()}

// ---------- Daily Gift and welcome back ----------
function giftTile(n,cur,ready){const g=R.giftAt(n),st=n<cur?'got':n===cur&&ready?'now':'next';
  return`<li class="rdG ${st}${g.day===7?' big':''}"><small>Day ${g.day}</small>${g.hero?`<span class="rdGh">${pic(g.hero)}</span><b>${esc(HN(g.hero))}</b>`:`<span class="rdGc" aria-hidden="true">◎</span><b>${g.coins} coins</b>`}${st==='got'?'<i aria-hidden="true">✓</i>':''}</li>`}
function giftPop(auto){const d=today(),ready=R.giftReady(S.cal,d),cur=S.cal.n,shown=ready||!cur?cur:cur-1,start=shown-shown%7,next=R.giftAt(cur);
  if(auto&&!ready)return;
  queue({cls:'gift',sound:'ping',html:`<small class="rdKick">Daily Gift · week ${Math.floor(start/7)+1}</small><h2>${ready?'Your gift is ready':'Come back tomorrow'}</h2>
    <ol class="rdGs">${Array.from({length:7},(_,i)=>giftTile(start+i,cur,ready)).join('')}</ol>
    <p>${ready?'Open one box a day. Missing a day never resets it, and day 7 holds a hero for the first three weeks.':'You opened today’s box. Tomorrow: '+(next.hero?esc(HN(next.hero))+' on day 7!':next.coins+' coins.')}</p>
    <div class="rdBtns">${ready?'<button class="cta" type="button" data-rd="open">Open today’s box</button>':''}<button class="back" type="button" data-rd="ok">${ready?'Later':'Close'}</button></div>`,
    on(a,b,el){if(a!=='open')return;const r=R.claim(S.cal,today());if(!r)return;S.cal=r.cal;save();const li=el.querySelectorAll('.rdG')[r.gift.day-1];
      if(li){li.classList.remove('now');li.classList.add('got','pop');li.insertAdjacentHTML('beforeend','<i aria-hidden="true">✓</i>')}
      b.remove();sound('crate');
      setTimeout(()=>{if(r.gift.coins)coins(r.gift.coins,'Daily Gift: day '+r.gift.day,'Come back tomorrow for the next box','gift');else sync()},350);
      const p=el.querySelector('p');if(p)p.textContent=r.gift.hero?HN(r.gift.hero)+' is yours!':'Come back tomorrow for the next box.';
      const ok=el.querySelector('[data-rd="ok"]');if(ok)ok.textContent='Close';refresh();return false}})}
function welcomePop(w){queue({rays:true,cls:'welcome',sound:'lvl',sticky:true,html:`<small class="rdKick">Welcome back</small><h2>We missed you!</h2>
  <p>You were away ${w.days} days. Here is a gift to get you going again.</p>
  <div class="rdW"><span><b>+${w.coins}</b>coins</span>${w.ticket?'<span><b>Hero Ticket</b>Unlock any hero you choose</span>':''}</div>
  <div class="rdBtns"><button class="cta" type="button" data-rd="take">Collect</button></div>`,
  on(a){if(a!=='take')return;if(w.ticket){S.tickets=Math.min(9,S.tickets+1);save()}coins(w.coins,'Welcome back gift','You were away '+w.days+' days','gift');if(w.ticket)setTimeout(openRoad,300)}})}
function introPop(){queue({cls:'intro',html:`<small class="rdKick">The Hero Road</small><h2>10 heroes are ready</h2><div class="rdRow">${STARTERS.map(k=>`<span class="rdMini">${pic(k)}<b>${esc(HN(k))}</b></span>`).join('')}</div>
  <p>Earn the other ${ROAD.length} by playing: story battles, mini games, achievements, the Ascent, account levels and the Daily Gift.</p>
  <div class="rdBtns"><button class="cta" type="button" data-rd="road">See the Hero Road</button><button class="back" type="button" data-rd="ok">Let’s play</button></div>`,on(a){if(a==='road')openRoad()}})}
let checkedDay='';
function daily(){const d=today();if(checkedDay===d)return;checkedDay=d;
  const w=R.welcome(S.seen,d);S.seen=d;save();if(w)welcomePop(w);giftPop(true)}

// ---------- the Hero Road screen ----------
function row(e){const p=pd(e.k),own=window.isUnlocked?isUnlocked(e.k):owned().includes(e.k),mine=owned().includes(e.k),h=HEROES[e.k];if(!h)return'';
  const go=e.src==='story'||e.src==='mini'||e.src==='ach'||e.src==='asc';
  return`<li class="rdR${mine?' on':''}"><span class="rdP">${pic(e.k)}</span><div><b>${esc(h.name)}<small>${h.role}</small></b><span>${esc(how(e.k))}</span>${mine?'':`<i class="ascb"><i style="width:${(p.v/p.need*100).toFixed(1)}%"></i></i>`}</div>
    <div class="rdS">${mine?'<em>Unlocked</em>':`<small>${p.v} / ${p.need}</small>`}${!mine&&S.tickets?`<button class="cta sm" type="button" data-rdt="${e.k}">Use ticket</button>`:!mine&&go?`<button class="back sm" type="button" data-rdgo="${e.k}">Go</button>`:''}</div></li>`}
function renderRoad(){const b=$('rdBody');if(b)b.innerHTML=roadHTML()}
function roadHTML(){const n=STARTERS.length+ROAD.length,have=owned().filter(k=>HEROES[k]).length,ready=R.giftReady(S.cal,today());
  return`<div class="rdTop"><div><b>${have} / ${n} heroes</b><i class="ascb big"><i style="width:${(have/n*100).toFixed(1)}%"></i></i><small>Every hero has a goal. Finish it and the hero is yours in every mode.</small></div>
    <button class="rdGiftB${ready?' ready':''}" type="button" data-rdgift="1">❖ Daily Gift<small>${ready?'Ready to open':'Day '+(S.cal.n%7+1)+' tomorrow'}</small></button>
    ${S.tickets?`<span class="rdTk">${S.tickets} Hero Ticket${S.tickets>1?'s':''}<small>Tap Use ticket on any hero</small></span>`:''}</div>
    <h2 class="kh">Starter heroes</h2><div class="rdRow left">${STARTERS.map(k=>`<span class="rdMini">${pic(k)}<b>${esc(HN(k))}</b></span>`).join('')}</div>
    ${GROUPS.map(([g,t])=>{const L=ROAD.filter(e=>e.src===g),c=L.filter(e=>owned().includes(e.k)).length;return`<h2 class="kh">${esc(t)} <small>${c}/${L.length}</small></h2><ol class="rdL">${L.map(row).join('')}</ol>`}).join('')}
    <p class="nx">You can also unlock a hero early for ${PRICE.toLocaleString()} coins from its card on the Heroes screen. Free play in Settings opens every hero for testing.</p>`}
let back='lobby';
function openRoad(){if(!$('road')||!window.uiShow)return;const cur=(window.SCREENS||[]).find(s=>s!=='road'&&$(s)&&!$(s).hidden);back=cur&&cur!=='over'?cur:'lobby';renderRoad();uiShow('road');const sc=$('road');if(sc&&sc.scrollTo)sc.scrollTo(0,0)}
window.openHeroRoad=openRoad;
function goTo(k){const e=BY[k];if(!e)return;
  if(e.src==='story'&&typeof openStory==='function')return openStory(story.idx(e.id));
  if(e.src==='story'&&window.ST&&$('storyB'))return $('storyB').click();
  if(e.src==='mini'){if(e.m==='cards'){uiShow('mini');const c=$('cbOpen');if(c)c.click();return}return openDraft(MINI[e.m][3])}
  if(e.src==='ach'||e.src==='asc'){const t=document.createElement('button');t.dataset.asc=e.src==='ach'?'ach':'track';t.hidden=true;document.body.append(t);t.click();t.remove()}}
function useTicket(k){if(!S.tickets||!window.Profile||!Profile.own(k))return;S.tickets--;save();heroPop(k,'Unlocked with a Hero Ticket');refresh()}

// the bits of other screens that show the Hero Road
function refresh(){if(!window.Profile)return;const n=STARTERS.length+ROAD.length,have=owned().filter(k=>HEROES[k]).length;
  const hc=document.querySelector('.mode.scene[data-go="heroes"] .mode-copy>span');if(hc)hc.textContent=`${have}/${n} unlocked · Hero Road`;
  const gb=$('giftB');if(gb)gb.classList.toggle('ready',R.giftReady(S.cal,today()));
  if($('road')&&!$('road').hidden)renderRoad();if(window.renderGallery&&$('heroes')&&!$('heroes').hidden)renderGallery()}

const Unlocks={R,PRICE,STARTERS,roadHTML,state:()=>JSON.parse(JSON.stringify(S)),sync,mini,firstWin,how,short:k=>R.short(k,story),prog:pd,openRoad,giftPop,
  detailHTML(k,have){const p=pd(k);return`<div class="rdHow"><small>How to unlock</small><b>${esc(how(k))}</b><i class="ascb"><i style="width:${(p.v/p.need*100).toFixed(1)}%"></i></i><small>${p.v} / ${p.need}</small></div>
    ${S.tickets?`<button class="cta" type="button" data-rdt="${k}">Use a Hero Ticket</button>`:''}<button class="back" type="button" data-unlock="${k}">Unlock now for ${PRICE.toLocaleString()} coins</button><small class="nx">You have ${have} coins. Free play in Settings opens every hero.</small>`}};
window.Unlocks=Unlocks;globalThis.HeroRoad=Unlocks;

// ---------- first load: heroes you already had stay yours ----------
if(window.Profile&&!S.init){const st=window.uiStore;
  const cb=st?st.get('cbrec',{w:0}):{w:0};S.mini.egg=Math.max(S.mini.egg,st&&st.get('egghunt',0)?1:0);S.mini.raid=Math.max(S.mini.raid,st&&st.get('raid',0)?1:0);
  S.mini.rush=Math.max(S.mini.rush,st&&st.get('rush',0)?1:0);S.mini.cards=Math.max(S.mini.cards,cb&&cb.w|0);
  for(const k of STARTERS)Profile.own(k);
  const used=window.Wallet&&Wallet.mastery?Object.entries(Wallet.mastery()||{}).filter(([k,m])=>m&&m.games>0&&HEROES[k]).map(([k])=>k).filter(k=>Profile.own(k)):[];
  // Free play used to be on by default, which opened every hero; the Hero Road turns it off once (it stays in Settings for testing)
  const wasFree=typeof SET!=='undefined'&&SET.free;if(wasFree){SET.free=false;try{saveSet()}catch(e){}}
  const got=sync(true);S.init=true;S.seen=S.seen||today();save();const all=[...new Set([...used,...got])];
  if(all.length)setTimeout(()=>manyPop(all,'Your heroes carry over',`Heroes you bought or played, and goals you had already finished, stay unlocked. Earn the rest on the Hero Road.${wasFree?' Free play is now off; you can turn it back on in Settings to test every hero.':''}`),1200)}

// ---------- wiring (browser) ----------
if(typeof document!=='undefined'&&document.createElement&&document.body&&typeof UI!=='undefined'){
  // a battle (Classic, duel, brawl, custom, story, online): first win of the day, then any new unlocks
  {const _e=UI.end;UI.end=function(win){const was=typeof G!=='undefined'&&G.running,mode=G.matchMode,tut=G.tut;_e(win);
    if(!was||tut||mode==='egghunt'||mode==='raid'||mode==='rush'||mode==='practice')return;if(win)firstWin();sync()}}
  if(typeof eggOver==='function'){const _o=eggOver;eggOver=function(win){const was=!G.eggClosed;const r=_o.apply(this,arguments);if(was&&G.eggClosed){if(win)mini('egg',true);else sync()}return r}}
  if(typeof raidOver==='function'){const _o=raidOver;raidOver=function(win){const was=!G.raidClosed;const r=_o.apply(this,arguments);if(was&&G.raidClosed){if(win)mini('raid',true);else sync()}return r}}
  if(UI.rushDone){const _o=UI.rushDone;UI.rushDone=function(){const was=G.running;const r=_o.apply(this,arguments);if(was&&!G.running)mini('rush',true);return r}}
  // War Table games come through goalEvent (wartableui.js)
  if(window.goalEvent){const _g=window.goalEvent;window.goalEvent=function(ev){const r=_g(ev);if(ev&&ev.wt&&ev.wtwin)firstWin();sync();return r}}
  if(typeof HOOK!=='undefined'&&HOOK.frame)HOOK.frame.push(()=>{if(!open&&Q.length)pump()});

  // screens and buttons
  const sc=document.createElement('div');sc.id='road';sc.className='screen';sc.hidden=true;
  sc.innerHTML='<div class="bar"><button class="back" type="button" data-rdback="1">Back</button><h1>Hero Road</h1></div><div id="rdBody"></div>';
  const anchor=$('ascent');if(anchor&&anchor.after)anchor.after(sc);else document.body.append(sc);
  if(window.SCREENS&&!SCREENS.includes('road'))SCREENS.push('road');
  {const hb=document.querySelector('#heroes .bar');if(hb&&hb.append){const b=document.createElement('button');b.className='back rdOpen';b.type='button';b.textContent='Hero Road';b.onclick=openRoad;hb.append(b)}}
  {const top=document.querySelector('#lobby header.top'),coinsEl=$('coins');if(top&&coinsEl&&coinsEl.before){const b=document.createElement('button');b.id='giftB';b.className='ib rdGift';b.type='button';b.setAttribute('aria-label','Daily Gift');
    b.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M4 11h16v10H4zM3 7h18v4H3zM11 7h2v14h-2zM12 7c-1.5-3-5-4-5-1.5S10 7 12 7zm0 0c1.5-3 5-4 5-1.5S14 7 12 7z"/></svg><i aria-hidden="true"></i>';
    b.onclick=()=>giftPop(false);coinsEl.before(b)}}
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-rdt],[data-rdgo],[data-rdgift],[data-rdback]');if(!t)return;
    if(t.dataset.rdt){const d=$('detail');if(d&&!d.hidden)d.hidden=true;useTicket(t.dataset.rdt)}else if(t.dataset.rdgo)goTo(t.dataset.rdgo);else if(t.dataset.rdgift)giftPop(false);else{uiShow(back);if(back==='heroes'&&window.renderGallery)renderGallery()}});
  // the lobby: Daily Gift badge, Heroes count, and once a day the welcome-back gift and the Daily Gift
  {const _rl=window.renderLobby;window.renderLobby=function(){_rl&&_rl();refresh();setTimeout(()=>{if($('lobby')&&!$('lobby').hidden&&!(typeof G!=='undefined'&&G.running)){if(!S.intro&&!Profile.games()){S.intro=true;save();introPop()}daily()}},900)}}
  refresh();if($('lobby')&&!$('lobby').hidden)window.renderLobby();

  const css=document.createElement('style');css.textContent=`
#giftB{position:relative}#giftB>i{position:absolute;top:4px;right:4px;width:9px;height:9px;border-radius:50%;background:#ff4d5e;box-shadow:0 0 0 2px #1b140c;display:none}#giftB.ready>i{display:block}#giftB.ready{color:#ffcf5a;animation:rdWig 2.4s ease-in-out infinite}
@keyframes rdWig{0%,86%,100%{transform:none}90%{transform:rotate(-12deg)}94%{transform:rotate(10deg)}}
#heroes .bar .rdOpen{margin-left:auto;border-color:var(--gold);color:var(--gold)}
.rdPop{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:max(10px,env(safe-area-inset-top)) 12px;background:rgba(6,4,3,.72);opacity:0;transition:opacity .22s;overflow:hidden}
.rdPop.in{opacity:1}.rdPop.out{opacity:0}
.rdCard{position:relative;width:min(460px,94vw);max-height:92vh;overflow:auto;text-align:center;padding:20px 18px 16px;border-radius:20px;border:1px solid var(--gold);
  background:radial-gradient(ellipse at 50% 0,rgba(255,207,90,.22),transparent 60%),linear-gradient(180deg,#2a1f14,#120d09);box-shadow:0 20px 60px rgba(0,0,0,.6),0 0 40px rgba(255,207,90,.18);transform:scale(.86) translateY(16px);transition:transform .32s cubic-bezier(.2,1.4,.4,1)}
.rdPop.in .rdCard{transform:none}
.rdCard>*{position:relative;z-index:1}.rdCard .rdRays{position:absolute;z-index:0;left:50%;top:34%;width:640px;height:640px;margin:-320px 0 0 -320px;pointer-events:none;opacity:.5;
  background:repeating-conic-gradient(from 0deg,rgba(255,207,90,.32) 0 9deg,transparent 9deg 22deg);-webkit-mask:radial-gradient(circle,#000 0,transparent 62%);mask:radial-gradient(circle,#000 0,transparent 62%);animation:rdSpin 14s linear infinite}
@keyframes rdSpin{to{transform:rotate(360deg)}}
.rdKick{display:block;font:800 13px/1 var(--display,serif);letter-spacing:.18em;text-transform:uppercase;color:var(--gold);margin-bottom:6px}
.rdCard h2{margin:6px 0 4px;font:900 clamp(24px,5vw,34px)/1 var(--display,serif);letter-spacing:.05em;text-transform:uppercase;color:#fff4d8;text-shadow:0 2px 0 #3a2410,0 0 18px rgba(255,207,90,.45)}
.rdCard p{margin:8px auto 4px;max-width:36ch;color:#e9dcc4;font:600 16px/1.3 'Barlow Condensed',sans-serif}
.rdArt{width:min(190px,44vw);aspect-ratio:1;margin:4px auto 2px;border-radius:50%;overflow:hidden;border:3px solid var(--rc);box-shadow:0 0 0 6px rgba(0,0,0,.35),0 0 36px var(--rc);background:radial-gradient(circle,#3a2c1c,#0f0b08);animation:rdPopIn .6s cubic-bezier(.2,1.6,.4,1) both .1s}
.rdArt>*{width:100%;height:100%}
@keyframes rdPopIn{from{transform:scale(.3) rotate(-14deg);opacity:0}to{transform:none;opacity:1}}
.rdBtns{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:12px}.rdBtns .cta,.rdBtns .back{min-height:44px}
.rdConf{position:fixed;inset:0;pointer-events:none;z-index:0}.rdConf i{position:absolute;top:-12px;width:8px;height:14px;border-radius:2px;opacity:.95;animation:rdFall 2s cubic-bezier(.3,.6,.5,1) forwards}
@keyframes rdFall{from{transform:translate(0,0) rotate(0)}to{transform:translate(var(--x),105vh) rotate(var(--r));opacity:.2}}
.rdRow{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:10px 0}.rdRow.left{justify-content:flex-start}
.rdMini{display:flex;flex-direction:column;align-items:center;gap:3px;width:62px}.rdMini>svg,.rdMini>img,.rdMini>span:first-child{width:54px;height:54px;border-radius:50%;overflow:hidden;border:2px solid var(--line);background:#120d09}
.rdMini b{font:700 12px/1 'Barlow Condensed',sans-serif;color:#f3ead8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:62px}
.rdGs{list-style:none;padding:0;margin:12px 0 4px;display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.rdG{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;padding:8px 4px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.04);color:#cbbda6;font:600 13px/1.1 'Barlow Condensed',sans-serif}
.rdG small{font-size:11px;letter-spacing:.08em;text-transform:uppercase}.rdG b{color:#f3ead8}.rdG.big{grid-column:span 2;border-color:#c79bff;background:rgba(160,110,255,.12)}
.rdGc{font-size:24px;color:var(--gold)}.rdGh{width:46px;height:46px;border-radius:50%;overflow:hidden;border:2px solid #c79bff}.rdGh>*{width:100%;height:100%}
.rdG.now{border-color:var(--gold);box-shadow:0 0 0 2px rgba(255,207,90,.35),0 0 18px rgba(255,207,90,.35);animation:rdGlow 1.4s ease-in-out infinite alternate}
@keyframes rdGlow{to{box-shadow:0 0 0 2px rgba(255,207,90,.6),0 0 28px rgba(255,207,90,.6)}}
.rdG.got{opacity:.55}.rdG.got>i{position:absolute;inset:0;display:grid;place-items:center;font:900 30px/1 sans-serif;color:#8fe3a8;text-shadow:0 2px 6px #000;font-style:normal}
.rdG.pop{opacity:1;animation:rdOpen .5s cubic-bezier(.2,1.6,.4,1)}@keyframes rdOpen{0%{transform:scale(1)}40%{transform:scale(1.25)}100%{transform:scale(1)}}
.rdW{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0}.rdW span{display:flex;flex-direction:column;padding:10px 14px;border-radius:12px;border:1px solid var(--gold);background:rgba(255,207,90,.1);color:#e9dcc4;font:600 13px/1.2 'Barlow Condensed',sans-serif}
.rdW b{font:900 22px/1.1 var(--display,serif);color:#ffe7ad}
.rdBan{position:fixed;z-index:61;left:50%;top:max(10px,env(safe-area-inset-top));transform:translate(-50%,-140%);display:flex;align-items:center;gap:10px;min-width:min(300px,88vw);max-width:92vw;padding:8px 14px 8px 10px;border-radius:16px;
  border:1px solid var(--gold);background:linear-gradient(180deg,#3a2a16,#17110b);box-shadow:0 10px 30px rgba(0,0,0,.55),0 0 22px rgba(255,207,90,.25);color:#f3ead8;transition:transform .35s cubic-bezier(.2,1.4,.4,1),opacity .35s;pointer-events:none}
.rdBan.in{transform:translate(-50%,0)}.rdBan.out{opacity:0;transform:translate(-50%,-40%)}
.rdBan b{display:block;font:800 15px/1.1 var(--display,serif);letter-spacing:.04em;color:#fff4d8}.rdBan small{display:block;color:#cbbda6;font:600 13px/1.15 'Barlow Condensed',sans-serif}
.rdBan>span{flex:1;min-width:0}.rdBan em{font:900 18px/1 var(--display,serif);color:var(--gold);font-style:normal;white-space:nowrap}.rdBan em::after{content:' ◎';font-size:14px}
.rdIc{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#6a4314;border:2px solid #ffd36a;color:#fff1c8;font:900 16px/1 sans-serif;font-style:normal}
.rdBan.k-win .rdIc{background:#1d4a2a;border-color:#8fe3a8}.rdBan.k-gift .rdIc{background:#3d2a5e;border-color:#c79bff}
#road{overflow:auto}#rdBody{padding:0 14px 30px;max-width:900px;margin:0 auto}
.rdTop{display:flex;flex-wrap:wrap;gap:10px;align-items:stretch;margin:6px 0 4px}.rdTop>div{flex:1 1 260px;display:flex;flex-direction:column;gap:5px}.rdTop>div>b{font:800 20px/1 var(--display,serif);color:#fff4d8}
.rdTop small{color:var(--mute)}.rdGiftB,.rdTk{display:flex;flex-direction:column;justify-content:center;padding:8px 14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.05);color:#f3ead8;font:800 15px/1.1 var(--display,serif);text-align:left}
.rdGiftB.ready{border-color:var(--gold);color:var(--gold);box-shadow:0 0 16px rgba(255,207,90,.3)}.rdTk{border-color:#c79bff;color:#e2cfff}.rdGiftB small,.rdTk small{font:600 12px/1.2 'Barlow Condensed',sans-serif;color:var(--mute)}
.rdL{list-style:none;padding:0;margin:0 0 6px;display:grid;gap:6px}
.rdR{display:grid;grid-template-columns:46px 1fr auto;gap:10px;align-items:center;padding:6px 10px 6px 6px;border-radius:12px;border:1px solid var(--line);background:rgba(16,14,12,.7)}
.rdR.on{border-color:rgba(143,227,168,.45);background:rgba(30,60,38,.35)}.rdR:not(.on) .rdP{filter:grayscale(.85) brightness(.7)}
.rdP{width:46px;height:46px;border-radius:50%;overflow:hidden;border:2px solid var(--line);background:#120d09}.rdP>*{width:100%;height:100%}
.rdR b{display:flex;gap:6px;align-items:baseline;color:#f3ead8;font:700 16px/1.1 'Barlow Condensed',sans-serif}.rdR b small{color:var(--mute);font-weight:600}
.rdR>div>span{display:block;color:#d8c9b0;font:500 14px/1.2 'Barlow Condensed',sans-serif;margin:1px 0 4px}
.rdS{display:flex;flex-direction:column;align-items:flex-end;gap:4px}.rdS small{color:var(--mute);font:600 13px 'Barlow Condensed',sans-serif}.rdS em{color:#8fe3a8;font:700 14px 'Barlow Condensed',sans-serif;font-style:normal}
.rdS .sm{min-height:34px;padding:4px 12px;font-size:14px}
.kh small{color:var(--mute);font-size:.7em;margin-left:6px}
.rdHow{display:flex;flex-direction:column;gap:4px;margin:8px 0;padding:8px 10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.04)}.rdHow small{color:var(--mute)}.rdHow b{color:#ffe7ad}
@media (max-height:520px){.rdCard{padding:12px 14px 10px}.rdArt{width:min(120px,30vh)}.rdCard h2{font-size:24px}.rdGs{grid-template-columns:repeat(8,1fr)}.rdG.big{grid-column:span 2}}
@media (prefers-reduced-motion:reduce){.rdRays,.rdConf,#giftB.ready{animation:none!important}.rdArt,.rdG.now{animation:none}}`;
  document.head.append(css);
  // pop-ups wait for the lobby; anything queued while a battle runs shows after it
  setTimeout(pump,1500)}
}
