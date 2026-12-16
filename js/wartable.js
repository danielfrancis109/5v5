// ===== Ascent Arena — War Table: a round-based auto-battle mini game (rules only) =====
// No DOM here: js/wartableui.js draws the table and takes input, server/test/wartable.test.js runs whole games in Node.
//
// A lobby of 4 or 8 commanders (you and AI rivals). Each round:
//   1. Planning: you get gold, spend it in a shop of 5 heroes, and place heroes on your half of the table
//      (7 columns x 4 rows). Your level is how many heroes may stand on the table at once.
//   2. Battle: your table is matched against a rival's (or a jungle camp's) and the heroes fight on their own.
//      Heroes walk to the nearest foe, attack, fill their mana, and cast their signature skill when it is full.
//   3. The loser takes damage to their 100 health; the last commander standing wins.
// Three copies of a hero join into a 2 star hero, three 2 stars into a 3 star. Heroes on the table share
// their role (Tank, Fighter, Assassin, Mage, Marksman, Support) and their element (Stone, Flame, Frost,
// Storm, Shadow, the five Seal Guardian powers) with each other: 2, 4 and 6 of a kind give the team a bonus.
// Every hero has two types, its role and its element; the types have their own bonuses at 2, 4 and 6 heroes.
// Also: a Team Leader you pick at the start (its super switches on at 3 stars), a boon shop after every third round,
// a 30 second planning clock with Ready flags, and round 5 as a bonus round where every monster you fell drops a coin.
// The numbers follow the ratios of the auto-battle genre; docs/WAR_TABLE.md explains them and the simulations.
const WT=(()=>{
// ---------- the table ----------
const COLS=7,ROWS=4,BENCH=8,SHOP=5,MAXLV=9,START_HP=100,FIGHT=45,OVERTIME=15,DT=1/20;
// lobby sizes the setup screen offers (you plus 3, 5 or 7 rivals)
const LOBBY=[4,6,8];
// the planning clock: seconds to buy and place before the fight starts by itself (more when a boon waits)
const PLAN_TIME=30,BOON_TIME=8;
// the bonus round: many weak monsters, 1 coin for each one felled, up to 20
const BONUS_ROUND=5,BONUS_CAP=20,BONUS_N=24;
// ---------- economy ----------
// income at the start of each planning phase from round 2: base, interest (1 per 10 gold held, up to 5),
// a streak bonus for 2+ wins or losses in a row, and 1 gold for winning a fight against a rival
const BASE=r=>r<=1?0:r===2?3:r===3?4:5;
const interest=g=>Math.min(5,Math.floor(Math.max(0,g)/10));
const streakGold=s=>{const n=Math.abs(s);return n>=5?3:n>=4?2:n>=2?1:0};
const REROLL=2,XP_COST=4,XP_BUY=4,XP_ROUND=2;
// xp needed to go from level n to n+1 (you start at level 2, with your two starting heroes)
const XPN={1:2,2:2,3:6,4:10,5:20,6:36,7:48,8:72};
// shop odds by level, in percent, for heroes costing 1 to 5
const ODDS={1:[100,0,0,0,0],2:[100,0,0,0,0],3:[75,25,0,0,0],4:[55,30,15,0,0],5:[45,33,20,2,0],
  6:[30,40,25,5,0],7:[19,30,35,15,1],8:[16,20,35,25,4],9:[10,15,30,30,15]};
// copies of each hero in the shared pool, for an 8 commander lobby (fewer copies in a smaller lobby)
const POOL8=[0,29,22,18,12,10];
const poolSize=(cost,n)=>Math.max(4,Math.round(POOL8[cost]*(.5+n/16)));
// what a sold hero is worth: its cost for every copy in it, one less once it has been upgraded
const sellValue=u=>{const c=def(u.key).cost,k=STAR_COPIES[u.star];return c*k-(u.star>1&&c>1?1:0)};
const STAR_COPIES=[0,1,3,9];
// damage a loser takes: a base that grows every 6 rounds, plus a little for each hero still standing on the winning side
const stageOf=r=>r<=2?0:Math.min(6,Math.floor((r-3)/6)+1);
const STAGE_DMG=[0,2,4,6,9,12,16];
const unitDmg=u=>(u.star===1?1:u.star===2?2:4)+(u.cost>=4?1:0);

// ---------- heroes ----------
// role bodies at 1 star and cost 1; cost and stars multiply them (genre ratios: a 5 cost has about 1.6x the
// health of a 1 cost, a 2 star 1.8x the health and 1.5x the damage of a 1 star, a 3 star 3.24x and 2.25x)
const ROLEB={
  Tank:    {hp:800,ad:50,as:.62,rng:1.5,mana:100,spd:1.6,arm:.15},
  Fighter: {hp:660,ad:52,as:.7, rng:1.5,mana:80, spd:1.7,arm:.08},
  Assassin:{hp:520,ad:52,as:.78,rng:1.5,mana:70, spd:2.1,arm:0},
  Mage:    {hp:500,ad:46,as:.66,rng:3.6,mana:70, spd:1.5,arm:0},
  Marksman:{hp:500,ad:52,as:.78,rng:4.2,mana:80, spd:1.5,arm:0},
  Support: {hp:650,ad:48,as:.66,rng:3.4,mana:80, spd:1.5,arm:.05}};
const COST_HP=[0,1,1.12,1.27,1.45,1.66],COST_AD=[0,1,1.09,1.2,1.33,1.48];
const STAR_HP=[0,1,1.8,3.24],STAR_AD=[0,1,1.5,2.25],STAR_AP=[0,1,1.5,2.4];
// signature skill power by cost: the skill grows faster with cost than the body does, like the genre's spells
const AP=[0,190,250,330,440,600];
// shop cost of each hero (12/12/11/8/8 heroes at 1 to 5); a hero added later is placed by its name
const COST={warden:1,tidewall:1,brakka:1,kaida:1,reaver:1,ixa:1,zephra:1,ranger:1,pip:1,bramble:1,wren:1,
  grumhorn:2,emberhide:2,jiro:2,ironhoof:2,kitsu:2,kagero:2,isolde:2,morwen:2,talon:2,yara:2,chime:2,coppel:2,
  korrgan:3,mortis:3,torva:3,sevra:3,kestrel:3,vesper:3,volt:3,sumi:3,rook:3,atalan:3,oru:3,
  bastion:4,vael:4,ashkar:4,nyx:4,pyra:4,selune:4,sable:4,aurel:4,
  dhoruk:5,lancer:5,liang:5,corvin:5,mystic:5,tempra:5,rani:5,lumen:5};
// TUNE: a last nudge per hero (health and damage together) from simulated fights inside its cost
// (node tools/wartable_balance.js --fit), so every hero of a cost wins about as often as the others. Kept within 0.75 to 1.3.
// TUNE-BEGIN
const TUNE={
  ashkar:1.01,atalan:0.95,aurel:1.3,bastion:1.05,brakka:0.86,bramble:1.29,chime:1.05,coppel:1.05,corvin:0.9,
  dhoruk:1.3,emberhide:1.01,grumhorn:0.98,ironhoof:1.15,isolde:0.92,ixa:0.98,jiro:0.88,kagero:0.83,kaida:0.93,
  kestrel:1.07,kitsu:0.96,korrgan:1.01,lancer:0.98,liang:0.95,lumen:1.14,mortis:1.02,morwen:1.06,mystic:0.98,
  nyx:0.81,oru:1.16,pip:1.05,pyra:0.94,ranger:1.06,rani:0.93,reaver:0.81,rook:1.09,sable:0.92,selune:0.94,
  sevra:1.02,sumi:1.05,talon:1.3,tempra:0.8,torva:0.92,vael:1.09,vesper:0.82,volt:1.05,warden:1.04,wren:1.03,
  yara:0.92,zephra:1.12};
// TUNE-END
// each hero's element, after the five Seal Guardians (10 heroes each)
const EL={warden:'Stone',bastion:'Stone',grumhorn:'Stone',torva:'Stone',ironhoof:'Stone',ranger:'Stone',pip:'Stone',yara:'Stone',bramble:'Stone',aurel:'Stone',
  emberhide:'Flame',lancer:'Flame',brakka:'Flame',vael:'Flame',kitsu:'Flame',pyra:'Flame',sumi:'Flame',rani:'Flame',lumen:'Flame',wren:'Flame',
  tidewall:'Frost',korrgan:'Frost',dhoruk:'Frost',ixa:'Frost',isolde:'Frost',selune:'Frost',tempra:'Frost',rook:'Frost',coppel:'Frost',chime:'Frost',
  kaida:'Storm',ashkar:'Storm',liang:'Storm',kestrel:'Storm',mystic:'Storm',volt:'Storm',zephra:'Storm',talon:'Storm',atalan:'Storm',oru:'Storm',
  mortis:'Shadow',jiro:'Shadow',sevra:'Shadow',reaver:'Shadow',nyx:'Shadow',vesper:'Shadow',kagero:'Shadow',corvin:'Shadow',morwen:'Shadow',sable:'Shadow'};
const ELEMENTS=['Stone','Flame','Frost','Storm','Shadow'],ROLES=Object.keys(ROLEB);
const EL_COL={Stone:'#c4b49a',Flame:'#ff6a3a',Frost:'#9fd8ff',Storm:'#ffe27a',Shadow:'#c9a2ff'};
const hash=s=>{let h=7;for(const ch of String(s))h=(h*31+ch.charCodeAt(0))>>>0;return h};

// ---------- types and their bonuses ----------
// Every hero has two types: its role (Tank, Fighter, Assassin, Mage, Marksman, Support) and its element (Stone,
// Flame, Frost, Storm, Shadow, the five Seal Guardian powers). 2, 4 and 6 different heroes of a type on the table
// switch on its bonus (a 2 star counts once). Each type has its own kind of stat: Tanks get health and armour (and from
// 4 they transform when hurt, like Grumhorn and Emberhide), Marksmen attack speed, Assassins critical strikes, and
// Shadow heroes leave shadow doubles, like Reaver, Nyx, Kitsu and Corvin do.
const TRAITS={
  Tank:    {v:[.12,.25,.45],arm:[.06,.1,.16],d:(v,t)=>`Tanks gain ${pc(v)} health and ${pc(TRAITS.Tank.arm[t-1])} armour`+(t>=2?'. Below half health they transform once: they grow, shield up and cleave':'')},
  Fighter: {v:[.15,.25,.4],d:v=>`Fighters heal ${pc(v)} of the damage they deal`},
  Assassin:{v:[.25,.4,.6],d:v=>`Assassins strike critically ${pc(v)} of the time for 1.6x damage`},
  Mage:    {v:[.4,.75,1.2],d:v=>`Mages' skills are ${pc(v)} stronger`},
  Marksman:{v:[.1,.22,.45],d:v=>`Marksmen attack ${pc(v)} faster`},
  Support: {v:[.06,.14,.25],d:v=>`The whole team starts with a shield of ${pc(v)} health`},
  Stone:   {v:[.15,.25,.4],d:v=>`Stone heroes take ${pc(v)} less damage`},
  Flame:   {v:[.08,.16,.28],d:v=>`Flame heroes' hits burn for ${pc(v)} extra damage`},
  Frost:   {v:[.07,.14,.24],d:v=>`Every enemy attacks ${pc(v)} slower`},
  Storm:   {v:[.3,.6,1.1],d:v=>`Storm heroes fill their mana ${pc(v)} faster`},
  Shadow:  {v:[.3,.4,.5],every:[8,6,4.5],d:(v,t)=>`Every ${TRAITS.Shadow.every[t-1]}s each Shadow hero leaves a shadow double with ${pc(v)} of its health and damage`}};
const TIERS=[2,4,6];
const pc=v=>Math.round(v*100)+'%';
// the heroes whose own kit leaves doubles or transforms them in the main game: their table skill does it too
const CLONERS={reaver:'Twin Shadows',nyx:'Shade Double',kitsu:'Fox Feint',corvin:'Raven Doubles'};
const SHIFTERS={grumhorn:1,kestrel:1,emberhide:1};

// ---------- signature skills ----------
// each hero casts one of its own three skills (the third one, the strongest in its kit) when its mana is full.
// The skill's type decides what it does here: a strike on one foe, a blast on a group, a heal, a shield, a boost,
// a taunt, or a summon, at the power of the hero's cost and stars.
const KIND={bash:'strike',dash:'strike',execute:'strike',bolt:'strike',pull:'strike',windup:'strike',blink:'strike',power:'strike',charge:'line',line:'line',
  nova:'blast',leap:'blast',meteor:'blast',zone:'blast',fan:'blast',channel:'blast',arena:'blast',silence:'blast',trap:'blast',
  global:'storm',phase:'storm',heal:'heal',rewind:'heal',guardian:'heal',shield:'shield',wall:'shield',
  haste:'boost',rage:'boost',frenzy:'boost',transform:'boost',speed:'boost',taunt:'taunt',summon:'summon',clone:'summon',stealth:'vanish',roll:'vanish'};
const KIND_D={strike:'A heavy strike on its target',line:'A strike through every foe in a line',blast:'A blast on the biggest group of foes',
  storm:'Strikes several foes across the table',heal:'Heals its wounded allies',shield:'Shields itself and nearby allies',boost:'Attacks much faster for a while',
  taunt:'Pulls nearby foes onto itself and shields up',summon:'Calls a helper to fight beside it',vanish:'Vanishes, then strikes from the shadows'};
const STUNS=new Set(['bash','pull','charge','leap','nova','silence','trap','arena']);
function pickSkill(h){const sk=(h.sk||[]).map(s=>Array.isArray(s)?{n:s[0],t:s[1],p:s[4]||{}}:{n:s.n,t:s.t,p:s.p||{}});
  for(const i of[2,1,0])if(sk[i]&&KIND[sk[i].t])return sk[i];return sk[0]||{n:'Strike',t:'bash',p:{}}}
// ---------- leader supers ----------
// Every hero has one super of its own, named after its ultimate in the main game and shaped by what that ultimate
// does (a strike on one foe, a crash onto a group, a charge through a line, or a power on itself and its team).
// It only works for your Team Leader, once the leader reaches 3 stars: its first skill of every fight becomes the
// super, and so does every third skill after that.
const SUPER_KINDS={
  assassinate:{m:3.2,d:m=>`Appears beside the weakest foe and strikes for ${m}x skill power (more the more health it has lost), stunning it for 1.5s`},
  quake:{m:2.2,d:m=>`Crashes onto the biggest group of foes: ${m}x skill power in a wide ring and a 1.2s stun`},
  rampage:{m:2.4,d:m=>`Charges through every foe in a line for ${m}x skill power and a 1s stun`},
  rally:{m:.3,d:m=>`Shields every ally for ${pc(m)} of its health and heals them ${pc(m*.7)}`},
  barrage:{m:1.3,d:m=>`Strikes every foe on the table for ${m}x skill power`},
  fury:{m:.6,d:m=>`Grows huge for 6s: attacks ${pc(m)} faster, hits 40% harder, cleaves and heals 25% of the damage it deals`}};
function superFor(h,d){const u=h.ult||{},t=u.t,role=d.role;
  const kind=t==='target'?'assassinate':t==='point'?'quake':t==='line'?'rampage':role==='Tank'||role==='Support'?'rally':role==='Mage'||role==='Marksman'?'barrage':'fury';
  const K=SUPER_KINDS[kind];return{n:u.n||d.name+' Unleashed',kind,m:K.m,d:K.d(K.m),flavor:u.d||''}}
function fitRng(h,R){if(R.rng<2)return R.rng;const base=typeof ROLE!=='undefined'&&ROLE[h.role]?ROLE[h.role].rng:100;return +Math.max(3,Math.min(4.6,R.rng*(h.rng||base)/base)).toFixed(2)}

let DEFS=null,LIST=null;
function build(){DEFS={};LIST=[];
  const heroes=typeof HEROES!=='undefined'?Object.values(HEROES):[];
  for(const h of heroes){const R=ROLEB[h.role]||ROLEB.Fighter,cost=COST[h.key]||1+hash(h.key)%5,el=EL[h.key]||ELEMENTS[hash(h.key+'el')%5],s=pickSkill(h);
    const fin=Array.isArray(h.fin)?{n:h.fin[0],every:h.fin[1],kind:h.fin[2],p:h.fin[3]||{}}:h.fin?{n:h.fin.n,every:h.fin.every,kind:h.fin.kind,p:h.fin.p||{}}:null;
    const d={key:h.key,name:h.name,role:h.role||'Fighter',el,cost,c1:h.c1||'#ffcf5a',c2:h.c2||'#3a2a10',atk:h.atk||'melee',
      hp:Math.round(R.hp*COST_HP[cost]*(TUNE[h.key]||1)),ad:Math.round(R.ad*COST_AD[cost]*(TUNE[h.key]||1)*10)/10,tune:TUNE[h.key]||1,as:R.as,rng:fitRng(h,R),mana:R.mana,spd:R.spd,arm:R.arm,
      skill:{n:s.n,t:s.t,kind:KIND[s.t]||'strike',stun:STUNS.has(s.t)?(s.t==='trap'||s.t==='bash'?1.2:.9):0,p:s.p||{}},
      fin:fin&&{n:fin.n,every:Math.max(3,Math.min(5,fin.every||4)),kind:fin.kind,m:Math.min(2.2,(fin.p&&fin.p.m)||1.5)},
      ult:h.ult&&h.ult.n||'',H:h};
    d.skill.d=KIND_D[d.skill.kind];
    if(CLONERS[d.key])d.skill.d+=`, and leaves a shadow double behind (${CLONERS[d.key]})`;
    if(SHIFTERS[d.key]&&s.t==='transform')d.skill.d='Transforms: grows huge, shields up, attacks faster and cleaves';
    d.sup=superFor(h,d);DEFS[d.key]=d;LIST.push(d)}
  return LIST}
function heroes(){if(!LIST)build();return LIST}
function def(k){if(!DEFS)build();return DEFS[k]||CREEP[k]}
function refresh(){DEFS=LIST=null;return heroes()}

// ---------- jungle camps ----------
// rounds 1 and 2, then every 6th round from round 9, a commander fights a camp of the jungle's monsters
const M='assets/monsters/';
const CREEP={
  c_wolf:{key:'c_wolf',name:'Wolf',role:'Fighter',el:'',cost:1,hp:420,ad:34,as:.7,rng:1.5,mana:999,spd:1.9,arm:0,art:M+'wolf.webp',c1:'#c8b89a',creep:1},
  c_raptor:{key:'c_raptor',name:'Raptor',role:'Marksman',el:'',cost:1,hp:360,ad:36,as:.7,rng:3.2,mana:999,spd:1.6,arm:0,art:M+'raptor.webp',c1:'#d2b15a',creep:1},
  c_golem:{key:'c_golem',name:'Golem',role:'Tank',el:'',cost:2,hp:1500,ad:70,as:.55,rng:1.5,mana:999,spd:1.4,arm:.15,art:M+'golem.webp',c1:'#8a8070',creep:1},
  c_brute:{key:'c_brute',name:'Red Brute',role:'Fighter',el:'',cost:2,hp:1300,ad:90,as:.65,rng:1.5,mana:999,spd:1.6,arm:.08,art:M+'brute.webp',c1:'#e05038',creep:1},
  c_sentinel:{key:'c_sentinel',name:'Blue Sentinel',role:'Mage',el:'',cost:2,hp:1000,ad:80,as:.6,rng:3.4,mana:999,spd:1.4,arm:0,art:M+'sentinel.webp',c1:'#4aa3d8',creep:1},
  c_drake:{key:'c_drake',name:'Drake',role:'Tank',el:'',cost:4,hp:3600,ad:150,as:.6,rng:2.4,mana:999,spd:1.4,arm:.2,art:M+'drake.webp',c1:'#e0a03a',creep:1},
  c_titan:{key:'c_titan',name:'Stone Titan',role:'Tank',el:'',cost:5,hp:6200,ad:210,as:.55,rng:1.6,mana:999,spd:1.3,arm:.25,art:M+'titan.webp',c1:'#b7c4d4',creep:1}};
const isCampRound=r=>r<=2||(r>=9&&(r-9)%6===0);
// round 5 is the bonus round: a swarm of weak wolf pups and raptor chicks, and each one felled drops a coin
const isBonusRound=r=>r===BONUS_ROUND;
// rounds where everyone fights monsters instead of a rival
const monsterRound=r=>isCampRound(r)||isBonusRound(r);
const bonusCoins=kills=>Math.max(0,Math.min(BONUS_CAP,kills|0));
function bonusWave(){const out=[];for(let i=0;i<BONUS_N;i++){const r=i/7|0,c=i%7;out.push({id:-(i+1),key:r%2?'c_raptor':'c_wolf',star:1,c,r:Math.min(ROWS-1,r),mult:.2})}return out}
function campFor(r){if(isBonusRound(r))return bonusWave();const k=r===1?[['c_wolf',2,0],['c_wolf',4,0]]:r===2?[['c_wolf',1,0],['c_raptor',3,2],['c_wolf',5,0]]:
  r===9?[['c_golem',3,0],['c_brute',1,0],['c_sentinel',5,2]]:r===15?[['c_brute',2,0],['c_brute',4,0],['c_sentinel',1,2],['c_sentinel',5,2]]:
  r===21?[['c_drake',3,0],['c_golem',1,0],['c_golem',5,0]]:[['c_titan',3,0],['c_drake',1,1],['c_drake',5,1]];
  const m=r>=33?1+(r-33)/12:1;   // late camps keep up with late boards
  return k.map(([key,c,rr],i)=>({id:-(i+1),key,star:1,c,r:rr,mult:m}))}

// ---------- helpers ----------
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function shuffle(rand,a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=rand()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
const pick=(rand,a)=>a[rand()*a.length|0];

// ---------- a game ----------
const NAMES=['Kestrel Hold','Ironwood','Ember Vale','Frostmere','Stormwatch','Duskhollow','Sunspire','Thornmarch'];
const STYLES=['econ','tempo','reroll'];
function newGame(o){o=o||{};heroes();const n=clamp(o.n||4,2,8),pseed=o.seed||(Math.random()*1e9|0),rand=mulberry(pseed);
  const G={round:1,phase:'start',n,rand,pseed,nid:1,pool:{},players:[],fights:[],log:[],over:false,level:o.level||'normal',seed:o.seed||0,starterN:2,next:null,planT:0,planMax:0};
  for(const d of LIST)G.pool[d.key]=poolSize(d.cost,n);
  const names=shuffle(rand,NAMES);
  for(let i=0;i<n;i++){const human=!!o.human&&i===0;
    const p={id:i,name:human?'You':names[i],human,hp:START_HP,gold:0,lvl:2,xp:0,board:[],bench:Array(BENCH).fill(null),shop:[],locked:false,
      streak:0,alive:true,place:0,last:-1,lastResult:null,dmgTaken:0,history:[],outRound:0,leader:null,boons:[],boonOffer:null,freeRolls:0,
      ai:human?null:{style:o.styles&&o.styles[i]||STYLES[(i+(rand()*3|0))%3],level:o.aiLevels&&o.aiLevels[i]||o.level||'normal',want:{}}};
    G.players.push(p)}
  // every commander picks two starting heroes from five 1-cost offers
  for(const p of G.players){p.offer=draw(G,5,1,true);if(!p.human)chooseStarters(G,p,aiStarters(G,p))}
  if(!o.human)beginPlan(G);
  return G}
// draw n heroes for a shop (cost by the level's odds, then a hero weighted by its copies left)
function draw(G,n,lvl,cheap){const out=[];for(let i=0;i<n;i++){let cost=1;
    if(!cheap){const od=ODDS[lvl]||ODDS[9];let r=G.rand()*100;for(let c=1;c<=5;c++){r-=od[c-1];if(r<0){cost=c;break}}}
    let k=null;for(let c=cost;c>=1&&!k;c--){const opts=LIST.filter(d=>d.cost===c&&G.pool[d.key]>0);const tot=opts.reduce((s,d)=>s+G.pool[d.key],0);
      if(!tot)continue;let r=G.rand()*tot;for(const d of opts){r-=G.pool[d.key];if(r<0){k=d.key;break}}if(!k)k=opts[opts.length-1].key}
    if(k){G.pool[k]--;out.push(k)}else out.push(null)}
  return out}
function giveBack(G,k,copies){if(k&&G.pool[k]!=null)G.pool[k]+=copies}
function rollShop(G,p){for(const k of p.shop)giveBack(G,k,1);p.shop=draw(G,SHOP,p.lvl)}
function newUnit(G,key,star){return{id:G.nid++,key,star:star||1}}
// choose starters: keys must come from the offer; the rest go back to the pool. lead is the key of the
// starter that becomes the Team Leader (the first one if not given)
function chooseStarters(G,p,keys,lead){if(!p.offer)return false;const left=p.offer.slice(),want=[];
  for(const k of keys||[]){const i=left.indexOf(k);if(i>=0&&want.length<G.starterN){want.push(k);left.splice(i,1)}}
  while(want.length<G.starterN&&left.length)want.push(left.shift());
  for(const k of left)giveBack(G,k,1);
  const units=want.map((k,i)=>Object.assign(newUnit(G,k),{c:2+i*2,r:def(k).rng>2?2:0}));p.board.push(...units);
  const L=units.find(u=>u.key===lead)||units[0];p.leader=L?L.id:null;
  p.offer=null;combine(G,p);return true}
function aiStarters(G,p){const o=p.offer.slice();return o.sort((a,b)=>score(G,p,b)-score(G,p,a)).slice(0,2)}
// after the human picks, or straight away in an AI-only game
function startGame(G,keys,lead){const p=G.players.find(q=>q.human);if(p&&p.offer)chooseStarters(G,p,keys,lead);beginPlan(G)}
// the Team Leader: picked at the start, marked with a crown, never sold; its super switches on at 3 stars
const leaderOf=p=>p&&p.leader!=null?findUnit(p,p.leader):null;
const isLeader=(p,u)=>!!(p&&u&&p.leader!=null&&u.id===p.leader);
const superOn=(p)=>{const u=leaderOf(p);return!!(u&&u.star>=3)};

// ---------- the planning phase ----------
function beginPlan(G){G.phase='plan';G.fights=[];const r=G.round;
  for(const p of G.players){if(!p.alive)continue;
    if(r>=2){const inc=BASE(r)+interest(p.gold)+streakGold(p.streak);p.gold+=inc;p.income=inc;gainXp(p,XP_ROUND)}else{p.gold=3;p.income=3}
    if(!p.locked||!p.shop.length)rollShop(G,p);p.locked=false}
  // the boon shop after every third round: everyone gets three choices, the AI picks straight away
  if(isBoonRound(r))for(const p of G.players)if(p.alive)p.boonOffer=boonOffer(G,p);
  for(const p of G.players)if(p.alive)p.ready=false;
  for(const p of G.players)if(p.alive&&!p.human){aiTurn(G,p);p.ready=true}// a bot is ready once its turn is done
  // the planning clock: 30 seconds (PLAN_TIME), more when a boon waits for you
  const me=G.players.find(p=>p.human&&p.alive);G.planMax=PLAN_TIME+(me&&me.boonOffer?BOON_TIME:0);G.planT=G.planMax;
  // who fights whom this round is settled now, so the planning screen can show your next opponent;
  // it has its own random stream so the shops and AI turns play out as before
  G.next=pairings(G,mulberry((G.pseed|0)*31+G.round*977+1));
  return G}
function gainXp(p,n){if(p.lvl>=MAXLV)return;p.xp+=n;while(p.lvl<MAXLV&&p.xp>=XPN[p.lvl]){p.xp-=XPN[p.lvl];p.lvl++}if(p.lvl>=MAXLV)p.xp=0}
const allUnits=p=>p.board.concat(p.bench.filter(Boolean));
const findUnit=(p,id)=>p.board.find(u=>u.id===id)||p.bench.find(u=>u&&u.id===id)||null;
const benchFree=p=>p.bench.indexOf(null);
function buy(G,p,i){if(G.phase!=='plan'||!p.alive)return null;const k=p.shop[i];if(!k)return null;const d=def(k);if(p.gold<d.cost)return null;
  // a full bench still takes a hero that completes a 3 copy upgrade
  const same=allUnits(p).filter(u=>u.key===k&&u.star===1).length;
  if(benchFree(p)<0&&same<2)return null;
  p.gold-=d.cost;p.shop[i]=null;const u=newUnit(G,k);
  const b=benchFree(p);if(b>=0)p.bench[b]=u;else{p.bench.push(u)}
  combine(G,p);p.bench=p.bench.slice(0,BENCH).concat(Array(Math.max(0,BENCH-p.bench.length)).fill(null)).slice(0,BENCH);
  return u}
function sell(G,p,id){if(!p.alive)return 0;const u=findUnit(p,id);if(!u||isLeader(p,u))return 0;const v=sellValue(u);p.gold+=v;giveBack(G,u.key,STAR_COPIES[u.star]);
  const bi=p.bench.indexOf(u);if(bi>=0)p.bench[bi]=null;else p.board.splice(p.board.indexOf(u),1);return v}
function reroll(G,p){if(G.phase!=='plan')return false;if(p.freeRolls>0)p.freeRolls--;else if(p.gold<REROLL)return false;else p.gold-=REROLL;rollShop(G,p);return true}
function buyXp(G,p){if(G.phase!=='plan'||p.gold<XP_COST||p.lvl>=MAXLV)return false;p.gold-=XP_COST;gainXp(p,XP_BUY);return true}
function lock(G,p,v){p.locked=v==null?!p.locked:!!v;return p.locked}
// ---------- the boon shop ----------
// After rounds 3, 6, 9 and so on, every commander is offered three boons and takes one: training for one of its
// types, a relic for the whole team, gold, free new shops, or a free hero. The AI takes the one that fits its table.
const isBoonRound=r=>r>=4&&(r-1)%3===0;
const RELICS={
  warhorn:{n:'War Horn',d:'Your whole team deals 8% more damage',all:{ad:.08}},
  bulwark:{n:'Bulwark Charm',d:'Your whole team has 10% more health',all:{hp:.1}},
  quiver:{n:'Swift Quiver',d:'Your whole team attacks 8% faster',all:{as:.08}},
  font:{n:'Mana Font',d:'Your heroes start every fight with 30 extra mana',all:{mana:30}}};
const TYPE_BOON={hp:.15,ad:.1};
const boonGold=r=>Math.min(10,4+Math.floor(r/3));
function boonText(b){if(!b)return'';
  switch(b.kind){case'type':return{n:`${b.t} training`,d:`Your ${b.t} heroes get ${pc(TYPE_BOON.hp)} more health and ${pc(TYPE_BOON.ad)} more damage`};
    case'relic':return{n:RELICS[b.id].n,d:RELICS[b.id].d};
    case'gold':return{n:`${b.amt} gold`,d:`Take ${b.amt} gold now`};
    case'rolls':return{n:'Free shops',d:`Your next ${b.amt} new shops cost nothing`};
    case'hero':return{n:`A ${b.cost} cost hero`,d:`A free ${b.cost} gold hero joins your bench`}}return{n:'',d:''}}
function boonOffer(G,p){const r=G.round,rand=mulberry((G.pseed|0)*13+r*389+p.id*71+5);
  const kinds=shuffle(rand,['type','relic','gold','rolls','hero']).slice(0,3),out=[];
  for(const k of kinds){
    if(k==='type'){const tr=Object.entries(traits(p.board)).sort((a,b)=>b[1].n-a[1].n).map(([t])=>t);const opts=tr.length?tr.slice(0,3):ROLES;out.push({kind:'type',t:pick(rand,opts)})}
    else if(k==='relic'){const own=new Set(p.boons.filter(b=>b.kind==='relic').map(b=>b.id)),free=Object.keys(RELICS).filter(x=>!own.has(x));
      out.push(free.length?{kind:'relic',id:pick(rand,free)}:{kind:'gold',amt:boonGold(r)})}
    else if(k==='gold')out.push({kind:'gold',amt:boonGold(r)});
    else if(k==='rolls')out.push({kind:'rolls',amt:3});
    else out.push({kind:'hero',cost:clamp(Math.ceil(p.lvl/2),1,5)})}
  return out.map(b=>Object.assign(b,boonText(b)))}
// take boon i of the offer (an unpicked offer is settled with the first choice when the fight starts)
function chooseBoon(G,p,i){const L=p.boonOffer;if(!L||!L.length)return null;const b=L[clamp(i|0,0,L.length-1)];p.boonOffer=null;
  if(b.kind==='gold')p.gold+=b.amt;
  else if(b.kind==='rolls')p.freeRolls+=b.amt;
  else if(b.kind==='hero'){const opts=LIST.filter(d=>d.cost===b.cost&&G.pool[d.key]>0);if(opts.length){const k=pick(G.rand,opts).key;G.pool[k]--;const j=benchFree(p);
      if(j>=0)p.bench[j]=newUnit(G,k);else{giveBack(G,k,1);p.gold+=b.cost}combine(G,p)}else p.gold+=b.cost}
  p.boons.push(b);p.mods=modsOf(p);G.log.push({k:'boon',p:p.id,r:G.round,b:b.n});return b}
// what a commander's boons do in a fight: {all:{hp,ad,as,mana}, type:{Tank:{hp,ad}, ...}}
function modsOf(p){const m={all:{hp:0,ad:0,as:0,mana:0},type:{}};
  for(const b of p.boons||[]){if(b.kind==='relic'){const a=RELICS[b.id].all;for(const k in a)m.all[k]+=a[k]}
    else if(b.kind==='type'){const t=m.type[b.t]=m.type[b.t]||{hp:0,ad:0};t.hp+=TYPE_BOON.hp;t.ad+=TYPE_BOON.ad}}
  return m}
// the AI's pick: training for a type it already runs, gold for an economy commander, free shops for a reroller
function aiBoon(G,p){const L=p.boonOffer;if(!L)return null;const lv=(p.ai&&p.ai.level)||'normal';
  if(lv==='easy')return chooseBoon(G,p,G.rand()*L.length|0);
  const tr=traits(p.board),style=p.ai?p.ai.style:'tempo';
  const val=b=>b.kind==='type'?(tr[b.t]?2+tr[b.t].n*1.2+tr[b.t].tier:1.5):b.kind==='relic'?5:b.kind==='gold'?(style==='econ'?6:4)+(p.hp<40?1.5:0):
    b.kind==='rolls'?(style==='reroll'?6.5:3):4+(p.lvl>=6?1:0);
  let bi=0,bv=-1;L.forEach((b,i)=>{const v=val(b);if(v>bv){bv=v;bi=i}});return chooseBoon(G,p,bi)}

// move a hero: {c, r} on the table, {bench: i}; onto an occupied spot swaps the two
function move(G,p,id,to){const u=findUnit(p,id);if(!u)return false;const onB=p.board.includes(u);
  if(to&&to.bench!=null){const i=to.bench;if(i<0||i>=BENCH)return false;const other=p.bench[i];if(other===u)return true;
    if(onB){const c=u.c,r=u.r;p.board.splice(p.board.indexOf(u),1);delete u.c;delete u.r;p.bench[i]=u;if(other){other.c=c;other.r=r;p.board.push(other)}}
    else{const j=p.bench.indexOf(u);p.bench[j]=other||null;p.bench[i]=u}
    return true}
  if(!to||!(to.c>=0&&to.c<COLS&&to.r>=0&&to.r<ROWS))return false;
  const there=p.board.find(q=>q.c===to.c&&q.r===to.r);if(there===u)return true;
  if(onB){if(there){there.c=u.c;there.r=u.r}u.c=to.c;u.r=to.r;return true}
  // from the bench: only while the table has room (or swapping with a hero already on it)
  if(!there&&p.board.length>=p.lvl)return false;
  const j=p.bench.indexOf(u);p.bench[j]=there||null;if(there){p.board.splice(p.board.indexOf(there),1);delete there.c;delete there.r}
  u.c=to.c;u.r=to.r;p.board.push(u);return true}
// three of a kind at the same stars become one hero a star higher, where the first copy on the table stands
function combine(G,p){let again=true;while(again){again=false;
    for(const star of[1,2]){const by={};for(const u of allUnits(p))if(u.star===star)(by[u.key]=by[u.key]||[]).push(u);
      for(const k in by){const L=by[k];if(L.length<3)continue;L.sort((a,b)=>(isLeader(p,b)-isLeader(p,a))||(p.board.includes(b)-p.board.includes(a))||a.id-b.id);
        const keep=L[0],gone=L.slice(1,3);keep.star=star+1;keep.fresh=1;
        for(const u of gone){const bi=p.bench.indexOf(u);if(bi>=0)p.bench[bi]=null;else p.board.splice(p.board.indexOf(u),1)}
        G.log.push({k:'up',p:p.id,key:k,star:star+1});again=true;break}
      if(again)break}}
  // a hero bought onto a full bench sat past the end until its copies joined: tidy the bench back to 8 slots
  const extra=p.bench.slice(BENCH).filter(Boolean);p.bench=p.bench.slice(0,BENCH);for(const u of extra){const i=p.bench.indexOf(null);if(i>=0)p.bench[i]=u}}
// fill empty table slots from the bench (the genre does this when the planning timer runs out)
function autoFill(G,p){const free=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(!p.board.some(u=>u.c===c&&u.r===r))free.push({c,r});
  while(p.board.length<p.lvl){const cand=p.bench.filter(Boolean).sort((a,b)=>power(b)-power(a))[0];if(!cand)break;
    const melee=def(cand.key).rng<2,spot=preferredSpot(free,melee);if(!spot)break;free.splice(free.indexOf(spot),1);
    p.bench[p.bench.indexOf(cand)]=null;cand.c=spot.c;cand.r=spot.r;p.board.push(cand)}}
function preferredSpot(free,melee){const order=melee?[0,1,2,3]:[3,2,1,0];for(const r of order){const row=free.filter(f=>f.r===r).sort((a,b)=>Math.abs(a.c-3)-Math.abs(b.c-3));if(row.length)return row[0]}return null}

// traits switched on by a table: counts of different heroes per role and element
function traits(board){const seen={},out={};for(const u of board){const d=def(u.key);if(!d||d.creep||seen[u.key])continue;seen[u.key]=1;
    for(const t of[d.role,d.el])if(t)out[t]=(out[t]||0)+1}
  const res={};for(const t in out){let tier=0;for(let i=0;i<TIERS.length;i++)if(out[t]>=TIERS[i])tier=i+1;res[t]={n:out[t],tier,v:tier?TRAITS[t].v[tier-1]:0,next:TIERS.find(x=>x>out[t])||0}}
  return res}
const traitText=(t,tier)=>{const T=TRAITS[t];if(!T)return'';tier=Math.max(1,tier|0);return T.d(T.v[tier-1],tier)};

// ---------- the battle ----------
// side 0 stands on rows 4..7 (its front row 0 at y 4.5), side 1 is mirrored on rows 0..3
// o: {seed, camp, bonus, noTraits, off:[a,b] (bonuses off for a side), mods:[a,b] (each side's boons, from modsOf)}
function battle(boardA,boardB,o){o=o||{};const B={t:0,over:false,win:-1,units:[],fx:[],ev:[],proj:[],rand:mulberry(o.seed||1),nid:1,tr:[0,1].map(sd=>o.noTraits||(o.off&&o.off[sd])?{}:traits(sd?boardB:boardA)),
    camp:!!o.camp,bonus:!!o.bonus,coins:0,kills:0,mods:(o.mods||[]).slice(0,2)};
  [boardA,boardB].forEach((board,sd)=>{for(const u of board)place(B,sd,u)});
  for(const sd of[0,1]){const T=B.tr[sd].Support;if(T&&T.tier)for(const u of B.units)if(u.side===sd){u.sh=u.max*T.v;u.shT=99}}
  return B}
// a boon's bonus for one hero: the team-wide part plus the part for its role and its element
function modFor(M,d,k){if(!M)return 0;let v=(M.all&&M.all[k])||0;for(const t of[d.role,d.el]){const T=M.type&&M.type[t];if(T&&T[k])v+=T[k]}return v}
function place(B,sd,bu,at){const d=def(bu.key);if(!d)return null;const st=bu.star||1,T=B.tr[sd],m=bu.mult||1,M=B.mods[sd];
  const x=sd===0?bu.c+.5:COLS-bu.c-.5,y=sd===0?ROWS+bu.r+.5:ROWS-bu.r-.5;
  let hp=d.hp*STAR_HP[st]*m*(1+modFor(M,d,'hp')),arm=d.arm;
  if(d.role==='Tank'&&T.Tank&&T.Tank.tier){hp*=1+T.Tank.v;arm+=TRAITS.Tank.arm[T.Tank.tier-1]}
  const sh=T.Shadow&&T.Shadow.tier&&d.el==='Shadow'?TRAITS.Shadow.every[T.Shadow.tier-1]:0;
  const u={id:B.nid++,key:d.key,d,side:sd,star:st,cost:d.cost,x:at?at.x:x,y:at?at.y:y,hp,max:hp,ad:d.ad*STAR_AD[st]*m*(1+modFor(M,d,'ad')),ap:(AP[d.cost]||200)*STAR_AP[st]*m*(d.tune||1),
    as:d.as*(1+modFor(M,d,'as')),rng:d.rng,spd:d.spd,arm,mana:(d.role==='Mage'?15:0)+modFor(M,d,'mana'),maxMana:d.mana,cd:.4+B.rand()*.3,target:null,lock:0,hits:0,stk:0,lastT:0,
    sh:0,shT:0,stunT:0,slowT:0,slowV:0,boostT:0,stealthT:0,tauntT:0,tauntBy:null,next:1,castT:0,atkA:0,mv:0,face:sd===0?1:-1,leapt:false,
    life:0,r:.38,dmg:0,heal:0,casts:0,creep:!!d.creep,art:d.art,c1:d.c1,bigT:0,shifted:false,shadowEvery:sh,shadowT:sh,
    lead:!!bu.lead,sup:bu.lead&&st>=3&&!d.creep?d.sup:null,supers:0};
  u.mana=Math.min(u.mana,u.maxMana-1);
  B.units.push(u);return u}
// pets and shadow doubles fight but do not decide the fight or count for the loser's damage
const extra=u=>u.kind==='pet'||u.kind==='clone';
const foesOf=(B,u)=>B.units.filter(t=>!t.dead&&t.side!==u.side&&!(t.stealthT>0));
const alliesOf=(B,u,r)=>B.units.filter(t=>!t.dead&&t.side===u.side&&(r==null||dist(t,u)<=r));
function nearest(u,L){let b=null,bd=1e9;for(const t of L){const d=dist(u,t);if(d<bd){bd=d;b=t}}return b}
function fx(B,k,x,y,o){B.fx.push(Object.assign({k,x,y,t:.5,T:.5},o||{}));const f=B.fx[B.fx.length-1];f.T=f.t}
function trait(B,u,name){const T=B.tr[u.side][name];return T&&T.tier&&(u.d.role===name||u.d.el===name)?T.v:0}
function hurt(B,src,t,amt,o){if(!t||t.dead||!(amt>0))return 0;o=o||{};
  amt*=1-Math.min(.6,t.arm||0);const st=trait(B,t,'Stone');if(st)amt*=1-st;
  if(B.t>FIGHT)amt*=1.5;   // overtime: everyone hits harder so a stalled fight ends
  if(t.sh>0){const a=Math.min(t.sh,amt);t.sh-=a;amt-=a}
  t.hp-=amt;if(src){src.dmg+=amt;const fl=!o.burn&&trait(B,src,'Flame');if(fl&&!o.skill){t.hp-=amt*fl;src.dmg+=amt*fl}}
  if(!o.noMana&&t.mana<t.maxMana){t.mana=Math.min(t.maxMana,t.mana+Math.min(28,amt*.045)*(1+trait(B,t,'Storm')))}
  B.ev.push({k:'hit',id:t.id,a:Math.round(amt),x:t.x,y:t.y,sk:!!o.skill,crit:!!o.crit});
  if(t.hp<=0)kill(B,t,src);
  // Tanks with 4 or more Tanks on the table transform once when they drop below half health
  else if(!t.shifted&&t.d.role==='Tank'&&!extra(t)&&t.hp<t.max*.5){const T=B.tr[t.side].Tank;if(T&&T.tier>=2){t.shifted=true;transform(B,t,6,T.tier>=3?.3:.2)}}
  return amt}
function healU(B,t,a,src){if(!t||t.dead)return 0;const n=Math.min(t.max-t.hp,a);if(n>0){t.hp+=n;if(src)src.heal+=n;B.ev.push({k:'heal',id:t.id,a:Math.round(n),x:t.x,y:t.y})}return n}
function kill(B,t){if(t.dead)return;t.dead=true;t.hp=0;fx(B,'die',t.x,t.y,{col:t.c1,t:.6});B.ev.push({k:'die',id:t.id,side:t.side});
  // the bonus round: every monster felled drops a coin, up to the cap
  if(B.bonus&&t.side===1&&t.creep){B.kills++;if(B.coins<BONUS_CAP){B.coins++;B.ev.push({k:'coin',id:t.id,x:t.x,y:t.y,n:B.coins})}}}
function stun(t,d){if(t&&!t.dead&&d>0)t.stunT=Math.max(t.stunT,d)}
// grow huge for a while: a shield, harder hits that cleave (Grumhorn, Kestrel, Emberhide, and hurt Tanks from 4 Tanks)
function transform(B,u,dur,shield){u.bigT=Math.max(u.bigT,dur);u.sh=Math.max(u.sh,u.max*shield);u.shT=Math.max(u.shT,dur);
  fx(B,'grow',u.x,u.y,{r:1.1,col:u.c1,t:.7});B.ev.push({k:'transform',id:u.id,side:u.side})}
// a shadow double: the hero's own look at a share of its health and damage, for a few seconds (at most two at once)
function spawnDouble(B,u,frac,life){if(B.units.filter(o=>!o.dead&&o.owner===u.id).length>=2)return null;
  const pet=place(B,u.side,{key:u.key,star:u.star,c:0,r:0},{x:clamp(u.x-u.face*.6,.4,COLS-.4),y:clamp(u.y+(u.side===0?.3:-.3),.4,ROWS*2-.4)});if(!pet)return null;
  pet.kind='clone';pet.owner=u.id;pet.leapt=true;pet.max=pet.hp=u.max*frac;pet.ad=u.ad*frac;pet.mana=0;pet.maxMana=999;pet.life=life;pet.small=1;
  pet.d=Object.assign({},u.d,{fin:null});pet.shadowEvery=pet.shadowT=0;pet.sup=null;pet.lead=false;pet.target=u.target;
  fx(B,'blink',u.x,u.y,{x2:pet.x,y2:pet.y,col:u.c1,t:.35});B.ev.push({k:'double',id:pet.id,owner:u.id,side:u.side});return pet}
// the attack itself, with the hero's own attack style
function attack(B,u,t){u.hits++;u.atkA=.4;if(Math.abs(t.x-u.x)>.05)u.face=t.x>u.x?1:-1;
  let a=u.ad*u.next;u.next=1;const cr=trait(B,u,'Assassin');let crit=false;if(cr&&B.rand()<cr){a*=1.6;crit=true}
  const big=u.bigT>0;if(big)a*=u.fury?1.4:1.25;
  const fin=u.d.fin&&u.hits%u.d.fin.every===0;
  const go=()=>{if(t.dead)return;if(fin){a*=u.d.fin.m;fx(B,'fin',u.x,u.y,{n:u.d.fin.n,col:u.c1,t:.7})}
    const st=u.d.atk;
    if(st==='stack'){u.stk=u.lastT===t.id?Math.min(5,u.stk+1):0;u.lastT=t.id;a*=1+.12*u.stk}
    if(st==='double'){hurt(B,u,t,a*.6,{crit});hurt(B,u,t,a*.6,{crit})}
    else hurt(B,u,t,a,{crit});
    if(big||st==='cleave3'||st==='splash'||(fin&&['shock','heavy','spin'].includes(u.d.fin.kind)))for(const o of foesOf(B,u))if(o!==t&&dist(o,t)<=1.2)hurt(B,u,o,a*.45);
    if(st==='bounce'||st==='chain'){let last=t;const hit=new Set([t]);for(let i=0;i<(st==='chain'?2:1);i++){const nx=nearest(last,foesOf(B,u).filter(o=>!hit.has(o)&&dist(o,last)<2.6));if(!nx)break;hit.add(nx);fx(B,'arc',last.x,last.y,{x2:nx.x,y2:nx.y,col:u.c1,t:.25});hurt(B,u,nx,a*.5);last=nx}}
    if(st==='pierce'||st==='rpierce'){const dx=t.x-u.x,dy=t.y-u.y,m=Math.hypot(dx,dy)||1;for(const o of foesOf(B,u)){if(o===t)continue;const px=o.x-u.x,py=o.y-u.y,al=(px*dx+py*dy)/m;if(al>m&&al<m+1.6&&Math.abs(px*dy-py*dx)/m<.55)hurt(B,u,o,a*.5)}}
    if(st==='lifesteal')healU(B,u,a*.2,u);
    if(u.fury&&big)healU(B,u,a*.25,u);
    if(st==='frost'){t.slowT=1.5;t.slowV=Math.max(t.slowV,.25)}
    if(st==='heal'){const w=alliesOf(B,u,3.5).filter(o=>o.hp<o.max).sort((x,y)=>x.hp/x.max-y.hp/y.max)[0];if(w)healU(B,w,a*.35,u)}
    const fi=trait(B,u,'Fighter');if(fi)healU(B,u,a*fi,u)};
  if(u.rng>2){B.proj.push({x:u.x,y:u.y-.2,t,v:6,fn:go,col:u.c1,big:fin})}else go();
  if(u.mana<u.maxMana&&!(u.castT>0))u.mana=Math.min(u.maxMana,u.mana+10*(1+trait(B,u,'Storm')));
  let as=u.as*(1+(u.boostT>0?.6:0)+(big?(u.fury?.6:.25):0)+trait(B,u,'Marksman'));if(u.slowT>0)as*=1-u.slowV;
  const fr=B.tr[1-u.side].Frost;if(fr&&fr.tier)as*=1-fr.v;
  if(B.t>FIGHT)as*=1.3;
  u.cd=MOVE.pace/Math.max(.15,as)}
// the signature skill
function cast(B,u){const s=u.d.skill,P=u.ap*(1+trait(B,u,'Mage')),fs=foesOf(B,u),col=u.c1,T=u.target&&!u.target.dead?u.target:nearest(u,fs);
  const done=(x,y)=>{u.mana=0;u.castT=.5;u.casts++;fx(B,'cast',x==null?u.x:x,y==null?u.y:y,{n:s.n,col,t:.9,r:1});B.ev.push({k:'cast',id:u.id,n:s.n,side:u.side});
    // Reaver, Nyx, Kitsu and Corvin leave a shadow double whenever their skill fires, as their kits do in the main game
    if(CLONERS[u.key]&&!extra(u))spawnDouble(B,u,.35,5);
    return true};
  const sk={skill:1,noMana:1};
  switch(s.kind){
    case'strike':{if(!T)return false;if(s.t==='dash'||s.t==='blink'||s.t==='pull'){if(s.t==='pull'){T.x=u.x+(T.x-u.x)/(dist(u,T)||1)*1;T.y=u.y+(T.y-u.y)/(dist(u,T)||1)*1}else{u.x=T.x-(T.x-u.x)/(dist(u,T)||1)*.9;u.y=T.y-(T.y-u.y)/(dist(u,T)||1)*.9}}
      let m=1.9;if(s.t==='execute')m*=1+(1-T.hp/T.max);hurt(B,u,T,P*m,sk);stun(T,s.stun);fx(B,'boom',T.x,T.y,{r:.8,col,t:.4});return done(T.x,T.y)}
    case'line':{if(!T)return false;const dx=T.x-u.x,dy=T.y-u.y,m=Math.hypot(dx,dy)||1;
      for(const o of fs){const px=o.x-u.x,py=o.y-u.y,al=(px*dx+py*dy)/m;if(al>-.3&&al<5&&Math.abs(px*dy-py*dx)/m<.7){hurt(B,u,o,P*1.3,sk);stun(o,s.stun)}}
      fx(B,'line',u.x,u.y,{dx:dx/m,dy:dy/m,len:5,col,t:.4});return done()}
    case'blast':{const c=cluster(fs,1.6);if(!c)return false;const r=1.6;
      for(const o of fs)if(dist(o,c)<=r){hurt(B,u,o,P*1.05,sk);stun(o,s.stun)}fx(B,'boom',c.x,c.y,{r,col,t:.55});return done(c.x,c.y)}
    case'storm':{if(!fs.length)return false;const L=shuffle(B.rand,fs).slice(0,4);for(const o of L){hurt(B,u,o,P*.85,sk);fx(B,'bolt',o.x,o.y,{col,t:.45})}return done()}
    case'heal':{const w=alliesOf(B,u,3.5).filter(o=>o.hp<o.max*.85);if(!w.length)return false;w.sort((a,b)=>a.hp/a.max-b.hp/b.max);
      for(const o of w.slice(0,3))healU(B,o,P*.9,u);fx(B,'heal',u.x,u.y,{r:3.5,t:.6});return done()}
    case'shield':{const w=alliesOf(B,u,2.2);for(const o of w){o.sh=Math.max(o.sh,P*(o===u?1.4:.7));o.shT=4}fx(B,'shield',u.x,u.y,{r:2.2,col,t:.6});return done()}
    case'boost':{if(!T)return false;if(s.t==='transform'){transform(B,u,4.5,0);u.sh=Math.max(u.sh,P*1.2);u.shT=4.5}else u.boostT=4.5;fx(B,'buff',u.x,u.y,{r:1,col,t:.6});return done()}
    case'taunt':{const L=fs.filter(o=>dist(o,u)<=2.6);if(!L.length)return false;for(const o of L){o.tauntT=2;o.tauntBy=u;o.target=u}u.sh=Math.max(u.sh,P*1.6);u.shT=3;fx(B,'ring',u.x,u.y,{r:2.6,col,t:.6});return done()}
    case'summon':{if(!T)return false;const pet=place(B,u.side,{key:u.key,star:1,c:0,r:0},{x:clamp(u.x+u.face*.7,.4,COLS-.4),y:u.y});
      pet.kind='pet';pet.leapt=true;pet.max=pet.hp=P*1.6;pet.ad=P*.09;pet.mana=0;pet.maxMana=999;pet.life=8;pet.d=Object.assign({},u.d,{fin:null});pet.small=1;pet.shadowEvery=pet.shadowT=0;pet.sup=null;pet.lead=false;fx(B,'deploy',pet.x,pet.y,{r:.8,col,t:.5});return done()}
    case'vanish':{if(!T)return false;u.stealthT=1.2;u.next=1+P/Math.max(30,u.ad)*.9;for(const o of fs)if(o.target===u)o.target=null;fx(B,'blink',u.x,u.y,{x2:u.x,y2:u.y,col,t:.4});return done()}}
  return false}
// the Team Leader's super (3 stars): its first skill of a fight, and every third skill after that
const superTurn=u=>!!u.sup&&(u.casts===0||u.casts%3===2);
function castSuper(B,u){const S=u.sup,P=u.ap*(1+trait(B,u,'Mage')),fs=foesOf(B,u),col=u.c1,sk={skill:1,noMana:1};if(!fs.length)return false;
  const done=(x,y)=>{u.mana=0;u.castT=.7;u.casts++;u.supers++;fx(B,'super',x==null?u.x:x,y==null?u.y:y,{n:S.n,col,t:1.2,r:1.6});B.ev.push({k:'super',id:u.id,n:S.n,side:u.side});return true};
  switch(S.kind){
    case'assassinate':{const T=fs.slice().sort((a,b)=>a.hp/a.max-b.hp/b.max)[0];const x0=u.x,y0=u.y;
      u.x=clamp(T.x+(u.x<T.x?-.6:.6),.4,COLS-.4);u.y=clamp(T.y+(T.side===0?.6:-.6),.4,ROWS*2-.4);fx(B,'dash',x0,y0,{x2:u.x,y2:u.y,col,t:.35});
      hurt(B,u,T,P*S.m*(1+(1-T.hp/T.max)),sk);stun(T,1.5);u.target=T;u.lock=T.id;return done(T.x,T.y)}
    case'quake':{const c=cluster(fs,2.2);for(const o of fs)if(dist(o,c)<=2.2){hurt(B,u,o,P*S.m,sk);stun(o,1.2)}fx(B,'boom',c.x,c.y,{r:2.2,col,t:.7});return done(c.x,c.y)}
    case'rampage':{const T=u.target&&!u.target.dead?u.target:nearest(u,fs),dx=T.x-u.x,dy=T.y-u.y,m=Math.hypot(dx,dy)||1;
      for(const o of fs){const px=o.x-u.x,py=o.y-u.y,al=(px*dx+py*dy)/m;if(al>-.3&&al<7&&Math.abs(px*dy-py*dx)/m<.9){hurt(B,u,o,P*S.m,sk);stun(o,1)}}
      fx(B,'line',u.x,u.y,{dx:dx/m,dy:dy/m,len:7,col,t:.5});return done()}
    case'rally':{for(const o of alliesOf(B,u)){o.sh=Math.max(o.sh,o.max*S.m);o.shT=6;healU(B,o,o.max*S.m*.7,u)}fx(B,'shield',u.x,u.y,{r:3,col,t:.8});return done()}
    case'barrage':{for(const o of fs){hurt(B,u,o,P*S.m,sk);fx(B,'bolt',o.x,o.y,{col,t:.5})}return done()}
    case'fury':{u.fury=true;transform(B,u,6,.15);return done()}}
  return false}
function cluster(L,r){let best=null,bs=-1;for(const t of L){let s=0;for(const q of L)if(dist(q,t)<=r)s++;if(s>bs){bs=s;best=t}}return best}
// ---------- moving by role ----------
// When a fight starts everyone moves at their own speed (Assassins 2.1 squares a second, Fighters 1.7, Tanks 1.6,
// the ranged 1.5). Marksmen, Mages and Supporters hang back for a moment and then only close to their range.
// Assassins walk forward, then pick a target (the weakest of the enemy's back line, or the weakest foe if there is
// no back line) and blink beside it. Tanks walk to the nearest foe and stay on it. Everyone else fights the nearest foe.
// walk is the share of a hero's stat speed it actually walks at (half, so a fight can be followed by eye); pace stretches the time
// between attacks; the blink and hold times are later to match the slower walk
const MOVE={blink:1.4,hold:2.2,walk:.5,pace:1.2};
const backline=(B,u)=>foesOf(B,u).filter(o=>o.rng>2&&!extra(o));
function assassinTarget(B,u){const back=backline(B,u),L=back.length?back:foesOf(B,u).filter(o=>!extra(o));const all=L.length?L:foesOf(B,u);
  return all.slice().sort((a,b)=>a.hp/a.max-b.hp/b.max||dist(u,b)-dist(u,a))[0]||null}
// who a hero goes for right now (no side effects: the tests call it)
function pickTarget(B,u){if(u.tauntT>0&&u.tauntBy&&!u.tauntBy.dead)return u.tauntBy;
  const T=u.target;if(T&&!T.dead&&!(T.stealthT>0)&&(u.lock===T.id||dist(u,T)<=u.rng+.1))return T;
  if(u.d.role==='Assassin'&&!u.leapt&&!extra(u)&&B.t>=MOVE.blink)return assassinTarget(B,u);
  return nearest(u,foesOf(B,u))}
function acquire(B,u){const t=pickTarget(B,u);if(t&&u.d.role==='Tank'&&!extra(u)&&u.lock!==t.id&&!(u.tauntT>0))u.lock=t.id;return t}
// ranged heroes hold their spot at the start while the front lines meet
const holding=(B,u)=>u.rng>2&&B.t<MOVE.hold&&!extra(u);
function blink(B,u,T){const x0=u.x,y0=u.y;u.leapt=true;
  u.x=clamp(T.x+(u.x<T.x?-.6:.6),.4,COLS-.4);u.y=clamp(T.y+(T.side===0?.7:-.7),.4,ROWS*2-.4);u.target=T;u.lock=T.id;fx(B,'dash',x0,y0,{x2:u.x,y2:u.y,col:u.c1,t:.5})}
function step(B,dt){if(B.over)return;B.t+=dt;
  for(const u of B.units){if(u.dead)continue;
    for(const k of['stunT','slowT','boostT','stealthT','tauntT','castT','atkA','mv','shT','bigT'])if(u[k]>0)u[k]-=dt;
    if(u.shT<=0&&u.sh)u.sh=0;if(u.bigT<=0&&u.fury)u.fury=false;
    if(u.life){u.life-=dt;if(u.life<=0){u.dead=true;continue}}
    // Shadow heroes leave a shadow double every few seconds
    if(u.shadowEvery>0){u.shadowT-=dt;if(u.shadowT<=0){u.shadowT=u.shadowEvery;spawnDouble(B,u,trait(B,u,'Shadow'),5)}}
    if(u.stunT>0)continue;
    // assassins walk forward first, then blink beside their target
    if(u.d.role==='Assassin'&&!u.leapt&&!extra(u)&&B.t>=MOVE.blink){const T=assassinTarget(B,u);if(T)blink(B,u,T);else u.leapt=true}
    u.cd-=dt;const t=acquire(B,u);u.target=t;if(!t)continue;
    if(u.mana>=u.maxMana&&!(u.castT>0)){if(superTurn(u)&&castSuper(B,u))continue;if(cast(B,u))continue;u.mana=u.maxMana-5}
    if(dist(u,t)<=u.rng){if(u.cd<=0)attack(B,u,t)}
    else if(!holding(B,u)){const dx=t.x-u.x,dy=t.y-u.y,m=Math.hypot(dx,dy)||1,sp=u.spd*MOVE.walk*(u.slowT>0?1-u.slowV:1)*dt,st=Math.min(sp,m-u.rng+.05);u.x+=dx/m*st;u.y+=dy/m*st;u.mv=.15;if(Math.abs(dx)>.05)u.face=dx>0?1:-1}}
  for(const p of B.proj.slice()){const t=p.t,dx=t.x-p.x,dy=t.y-.2-p.y,m=Math.hypot(dx,dy),st=p.v*dt;if(m<=st+.15||t.dead){B.proj.splice(B.proj.indexOf(p),1);if(!t.dead)p.fn()}else{p.x+=dx/m*st;p.y+=dy/m*st}}
  separate(B);
  for(const f of B.fx)f.t-=dt;B.fx=B.fx.filter(f=>f.t>0);
  const alive=[0,1].map(sd=>B.units.some(u=>!u.dead&&u.side===sd&&!extra(u)));
  if(!alive[0]||!alive[1]){B.over=true;B.win=alive[0]?0:alive[1]?1:-1}
  else if(B.t>=FIGHT+OVERTIME){B.over=true;B.win=-1}
  if(B.over)B.ev.push({k:'end',win:B.win,coins:B.coins})}
function separate(B){const L=B.units.filter(u=>!u.dead);for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.001,ov=.7-d;
    if(ov<=0)continue;a.x-=dx/d*ov*.5;a.y-=dy/d*ov*.5;b.x+=dx/d*ov*.5;b.y+=dy/d*ov*.5}
  for(const u of L){u.x=clamp(u.x,.35,COLS-.35);u.y=clamp(u.y,.35,ROWS*2-.35)}}
function drain(B){const e=B.ev;B.ev=[];return e}
function simBattle(a,b,o){const B=battle(a,b,o);let n=0;while(!B.over&&n++<4000)step(B,DT);return B}
// survivors, for the damage the loser takes
const survivors=(B,sd)=>B.units.filter(u=>!u.dead&&u.side===sd&&!extra(u));

// ---------- a round's fights ----------
// pair the commanders still standing, avoiding last round's opponent; an odd one out fights a copy of a rival's table
function pairings(G,rand){rand=rand||G.rand;const alive=shuffle(rand,G.players.filter(p=>p.alive)),out=[];if(monsterRound(G.round)){const bonus=isBonusRound(G.round);for(const p of alive)out.push(bonus?{a:p.id,camp:true,bonus:true}:{a:p.id,camp:true});return out}
  const left=alive.slice();
  while(left.length>1){const a=left.shift();let j=left.findIndex(b=>b.id!==a.last);if(j<0)j=0;const b=left.splice(j,1)[0];out.push({a:a.id,b:b.id})}
  if(left.length){const a=left[0],others=alive.filter(p=>p!==a&&p.id!==a.last);const g=others.length?pick(rand,others):alive.find(p=>p!==a);if(g)out.push({a:a.id,b:g.id,ghost:true})}
  return out}
// the matchups settled in beginPlan still hold if everyone in them is still standing and nobody standing is left out
function nextFits(G){if(!G.next)return false;const ids=new Set();for(const f of G.next){ids.add(f.a);if(f.b!=null&&!f.ghost)ids.add(f.b);
    if(!G.players[f.a]||!G.players[f.a].alive||(f.b!=null&&!(G.players[f.b]&&G.players[f.b].alive)))return false;if(!!f.camp!==monsterRound(G.round))return false}
  return G.players.every(p=>!p.alive||ids.has(p.id))}
const snap=p=>p.board.map(u=>Object.assign({id:u.id,key:u.key,star:u.star,c:u.c,r:u.r},isLeader(p,u)?{lead:1}:{}));
// two fights per rival matchup: the same two tables fight twice, reset to their starting places and full health
// for the second fight (a different battle seed), and the matchup is decided by both.
const FIGHTS=2;
// what one fight would cost each side: the loser takes the stage damage plus 1 per surviving foe (more for stars and costly heroes),
// a fight that runs out of time costs both the stage damage, the winner nothing
function fightDamage(B,r){const wA=B.win===0,wB=B.win===1,base=STAGE_DMG[stageOf(r)];
  return{dA:wB?base+survivors(B,1).reduce((s,u)=>s+unitDmg(u),0):B.win===-1?base:0,
         dB:wA?base+survivors(B,0).reduce((s,u)=>s+unitDmg(u),0):B.win===-1?base:0}}
// the combined result of a matchup's fights, from a's side: wins each side took (a draw counts for nobody), the score "2-0",
// and the damage each commander takes. The loser of the matchup takes the average of what the two fights would have cost it alone (so a 2-0 costs about what one lost fight did before); a 1-1 split (or two draws) costs
// neither side anything, so a matchup never hurts more than the old single fight did on average and a split is a breather.
function combineFights(legs){let wa=0,wb=0,sA=0,sB=0;for(const L of legs){if(L.win===0)wa++;else if(L.win===1)wb++;sA+=L.dA;sB+=L.dB}
  const win=wa>wb?0:wb>wa?1:-1,n=legs.length||1;return{win,wa,wb,score:wa+'-'+wb,dA:win===1?Math.round(sA/n):0,dB:win===0?Math.round(sB/n):0}}
function legRecord(B,r){const d=fightDamage(B,r);return{win:B.win,dA:d.dA,dB:d.dB}}
function runOut(B){let n=0;while(!B.over&&n++<4000)step(B,DT)}
// is the human's matchup a two-fight one, and is a fight of it still to come?
const twoFights=f=>!!(f&&!f.camp&&f.legs);
function moreFights(G){const f=G&&G.mine;return !!(G&&G.phase==='fight'&&twoFights(f)&&f.leg<FIGHTS)}
// the fight on screen is over: record it and, if it was the first of two, start the second from the same starting tables.
// returns true when a second fight started (the round is not over yet)
function nextFight(G){const f=G&&G.mine;if(!moreFights(G)||!f.B.over)return false;
  if(f.legs.length<f.leg)f.legs.push(legRecord(f.B,G.round));f.leg++;
  f.B=battle(f.A0,f.B0,{seed:(f.seed0+f.leg*7919)||1,camp:false,mods:f.mods});return true}
// begin the battle phase: fills empty table slots, sets up every fight; the human's fight is G.mine
function beginFight(G){if(G.phase!=='plan')return null;
  // a boon still waiting when the fight starts is settled with its first choice
  for(const p of G.players)if(p.alive&&p.boonOffer)chooseBoon(G,p,0);
  G.phase='fight';G.planT=0;
  for(const p of G.players)if(p.alive)autoFill(G,p);
  G.fights=(nextFits(G)?G.next.map(f=>Object.assign({},f)):pairings(G)).map((f,i)=>{const A=G.players[f.a],Bp=f.camp?null:G.players[f.b];
    const seed=(G.seed+G.round*101+i*7)||1,A0=snap(A),B0=f.camp?campFor(G.round):snap(Bp),mods=[modsOf(A),f.camp?null:modsOf(Bp)];
    const B=battle(A0,B0,{seed,camp:f.camp,bonus:!!f.bonus,mods});
    // rival matchups are played twice: keep the starting tables so the second fight can start from them again
    return Object.assign(f,{B},f.camp?{}:{A0,B0,seed0:seed,mods,leg:1,legs:[]})});
  G.mine=G.fights.find(f=>G.players[f.a].human||(!f.ghost&&f.b!=null&&G.players[f.b].human))||null;
  return G.mine}
// finish every fight (the human's from where it stands), deal damage, pay winners, and start the next round
function endRound(G){if(G.phase!=='fight')return null;const r=G.round,res=[];
  for(const f of G.fights){const B=f.B;let n=0;while(!B.over&&n++<4000)step(B,DT);
    const A=G.players[f.a],O=f.camp?null:G.players[f.b];
    if(f.bonus){// the bonus round: no health lost and no streak, just a coin for every monster felled
      const won=B.win===0,coins=bonusCoins(B.coins);settle(A,won,0,null,true,r,!won);A.gold+=coins;A.lastResult.bonus=true;A.lastResult.coins=coins;
      res.push({a:A.id,camp:true,bonus:true,win:won,coins,dA:0})}
    else if(f.camp){const won=B.win===0,dA=won?0:2+survivors(B,1).length;settle(A,won,dA,null,true,r,false);if(won){A.gold+=2;if(r>=9)loot(G,A)}res.push({a:A.id,camp:true,win:won,dA})}
    else{// two fights: finish the one in progress, play any that are left from the same starting tables, then combine
      const legs=f.legs||[];
      if(legs.length<f.leg)legs.push(legRecord(B,r));
      while(legs.length<FIGHTS){const B2=battle(f.A0,f.B0,{seed:(f.seed0+(legs.length+1)*7919)||1,camp:false,mods:f.mods});runOut(B2);legs.push(legRecord(B2,r))}
      f.legs=legs;const C=combineFights(legs),wA=C.win===0,wB=C.win===1,split=C.win===-1;
      if(split){splitSettle(A,O,r);if(!f.ghost)splitSettle(O,A,r)}
      else{settle(A,wA,C.dA,O,false,r,false);if(!f.ghost)settle(O,wB,C.dB,A,false,r,false)}
      A.last=O.id;if(!f.ghost)O.last=A.id;
      res.push({a:A.id,b:O.id,ghost:!!f.ghost,win:C.win,dA:C.dA,dB:f.ghost?0:C.dB,legs:legs.map(L=>L.win),score:C.score,wa:C.wa,wb:C.wb})}}
  // eliminations: the lowest health goes out first, and their heroes go back to the pool
  const out=G.players.filter(p=>p.alive&&p.hp<=0).sort((a,b)=>a.hp-b.hp);
  for(const p of out){p.alive=false;p.outRound=r;p.place=G.players.filter(q=>q.alive).length+1;
    for(const u of allUnits(p))giveBack(G,u.key,STAR_COPIES[u.star]);for(const k of p.shop)giveBack(G,k,1);p.board=[];p.bench=Array(BENCH).fill(null);p.shop=[]}
  const alive=G.players.filter(p=>p.alive);
  G.last={round:r,res};G.log.push({k:'round',r,res});G.round++;
  if(alive.length<=1){G.over=true;G.phase='done';if(alive[0])alive[0].place=1;return G.last}
  const me=G.players.find(p=>p.human);if(me&&!me.alive&&!G.watch){G.over=true;G.phase='done';finishQuietly(G);return G.last}
  beginPlan(G);return G.last}
// a split matchup (1-1, or two draws): nobody loses health or gold, and neither streak changes
function splitSettle(p,o,r){p.lastResult={won:false,dmg:0,vs:o?o.name:'Jungle camp',camp:false,draw:true,split:true};
  if(r)p.history.push({r,won:false,draw:true,dmg:0,camp:false,vs:o?o.id:-1})}
function settle(p,won,dmg,o,camp,r,draw){p.lastResult={won,dmg,vs:o?o.name:'Jungle camp',camp:!!camp,draw:!!draw};
  if(r)p.history.push({r,won:!!won,draw:!!draw,dmg:won?0:dmg,camp:!!camp,vs:o?o.id:-1});
  if(won){if(!camp){p.streak=p.streak>0?p.streak+1:1;p.gold+=1}}else{p.hp-=dmg;p.dmgTaken+=dmg;if(!camp)p.streak=p.streak<0?p.streak-1:-1}}
// a camp win from round 9 on can drop a hero of the round's tier
function loot(G,p){const k=draw(G,1,Math.min(MAXLV,p.lvl+1))[0];if(!k)return;const i=benchFree(p);if(i>=0)p.bench[i]=newUnit(G,k);else giveBack(G,k,1);combine(G,p)}
// after the human goes out, the AI rivals play on quickly so every place is settled
function finishQuietly(G){let n=0;G.watch=true;G.over=false;beginPlan(G);while(!G.over&&n++<80){beginFight(G);endRound(G)}G.over=true;G.phase='done'}

// ---------- the AI commanders ----------
// styles: econ saves to 50 gold for full interest and levels on a steady curve; tempo levels early and spends to
// keep its health; reroll stays at level 5 to 6 and spends above 50 gold hunting 3 star cheap heroes.
// levels: easy buys at random and places at random, normal follows its style, hard also counters and positions.
const AIL={easy:{noise:.9,place:0,keep:10,lv:-1},normal:{noise:.3,place:1,keep:50,lv:0},hard:{noise:0,place:2,keep:50,lv:0}};
const LV_CURVE={econ:{4:4,6:5,9:6,13:7,18:8,24:9},tempo:{3:4,5:5,8:6,11:7,15:8,20:9},reroll:{4:4,6:5,9:6,18:7,24:8}};
function power(u){const d=def(u.key);return d?d.cost*[0,1,2.6,7][u.star]:0}
function score(G,p,k){const d=def(k),own=allUnits(p).filter(u=>u.key===k);let s=d.cost*.7;
  if(own.some(u=>u.star===1))s+=own.filter(u=>u.star===1).length*2.2;if(own.some(u=>u.star>=2))s+=1.5;
  const w=p.ai?p.ai.want:{};s+=(w[d.role]||0)*.9+(w[d.el]||0)*.9;
  // a reroll commander hunts copies of the cheap heroes it already holds
  if(p.ai&&p.ai.style==='reroll'&&d.cost<=2)s+=own.length?2.5:.8;
  return s}
function wants(p){const tr=traits(p.board),w={};for(const t in tr)w[t]=tr[t].n+(tr[t].next&&tr[t].next-tr[t].n===1?1:0);p.ai.want=w}
function aiTurn(G,p){const L=AIL[p.ai.level]||AIL.normal,style=p.ai.style,r=G.round;if(p.boonOffer)aiBoon(G,p);wants(p);
  const keep=p.hp<35?0:p.hp<55?10:Math.min(L.keep,style==='tempo'?20:50);
  // level up on the style's curve
  const want=Math.max(2,(Object.entries(LV_CURVE[style]).filter(([rr])=>r>=+rr).map(([,l])=>l).pop()||2)+(L.lv||0));
  let guard=40;while(guard-->0&&p.lvl<want&&p.gold>=XP_COST&&(p.gold-XP_COST>=Math.min(keep,20)||p.hp<45))buyXp(G,p);
  // buy what fits, then reroll while above the gold to keep
  const shopPass=()=>{for(let i=0;i<SHOP;i++){const k=p.shop[i];if(!k)continue;const d=def(k);if(p.gold<d.cost)continue;
      let s=score(G,p,k)+(G.rand()-.5)*L.noise*8;const own=allUnits(p).some(u=>u.key===k);
      const room=benchFree(p)>=0||allUnits(p).filter(u=>u.key===k&&u.star===1).length>=2;if(!room)continue;
      const spend=p.gold-d.cost>=keep||own||p.hp<45||r<=4;if(s>=3.2&&spend)buy(G,p,i)}};
  shopPass();
  let rolls=0;while(p.gold>=keep+REROLL&&rolls<12&&(style==='reroll'||p.lvl>=want&&p.lvl>=7||p.hp<45)&&(p.gold>keep+REROLL)){reroll(G,p);rolls++;shopPass()}
  arrange(G,p,L.place)}
// pick the best table for the level, then the bench; sell the bench's worst when it is full
function arrange(G,p,skill){const all=allUnits(p);for(const u of p.board){delete u.c;delete u.r}
  let pool=all.slice().sort((a,b)=>power(b)-power(a)),team=[];
  // the Team Leader always takes the field, so its super can work
  const lead=all.find(u=>isLeader(p,u));if(lead){team.push(lead);pool.splice(pool.indexOf(lead),1)}
  if(skill>=1){while(team.length<p.lvl&&pool.length){let best=null,bv=-1e9;for(const u of pool){if(team.some(t=>t.key===u.key))continue;
      const before=traitScore(team),after=traitScore(team.concat(u)),v=power(u)+(after-before)*1.4;if(v>bv){bv=v;best=u}}
      if(!best)break;team.push(best);pool.splice(pool.indexOf(best),1)}}
  else team=team.concat(pool.slice(0,p.lvl-team.length));
  pool=all.filter(u=>!team.includes(u));
  p.board=team;p.bench=Array(BENCH).fill(null);pool.sort((a,b)=>power(b)-power(a)).slice(0,BENCH).forEach((u,i)=>p.bench[i]=u);
  for(const u of pool.slice(BENCH))sell(G,p,u.id);
  // positions: tanks and fighters in front, the rest behind; hard puts the main ranged carry in a corner behind a tank
  const free=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)free.push({c,r});
  const take=spot=>{free.splice(free.indexOf(spot),1);return spot};
  const order=team.slice().sort((a,b)=>frontness(a)-frontness(b));
  for(const u of order){let spot;
    if(skill===0)spot=pick(G.rand,free);
    else{const d=def(u.key),row=d.role==='Tank'||d.role==='Fighter'?0:d.role==='Assassin'?3:d.rng>=4?3:2;
      const cand=free.filter(f=>f.r===row);spot=(cand.length?cand:free).sort((a,b)=>skill>=2&&d.rng>2&&row===3?Math.abs(b.c-3)-Math.abs(a.c-3):Math.abs(a.c-3)-Math.abs(b.c-3))[0]}
    take(spot);u.c=spot.c;u.r=spot.r}
  const keepV=u=>power(u)+allUnits(p).filter(q=>q.key===u.key&&q.star===u.star).length*2;
  if(skill>=1)while(benchFree(p)<0){const w=p.bench.slice().sort((a,b)=>keepV(a)-keepV(b))[0];sell(G,p,w.id)}}
function frontness(u){const d=def(u.key);return({Tank:0,Fighter:1,Assassin:2,Support:3,Mage:4,Marksman:5})[d.role]||3}
function traitScore(team){const tr=traits(team);let s=0;for(const t in tr)s+=tr[t].tier*tr[t].tier*1.5+(tr[t].tier?1:0);return s}

// ---------- what the screens show around the table ----------
// what a round is: a jungle camp, a boss camp (a drake or the stone titan leads it) or a fight against a rival;
// its stage sets the damage a loser takes, and stageUp marks the round where that damage first rises
const CAMP_NAME={c_wolf:'Wolf den',c_raptor:'Raptor nest',c_golem:'Golem ruins',c_brute:'Brute camp',c_sentinel:'Sentinel grove',c_drake:'The Drake',c_titan:'The Stone Titan'};
function roundInfo(r){r=Math.max(1,r|0);
  if(isBonusRound(r))return{r,kind:'bonus',camp:true,bonus:true,boss:false,stage:stageOf(r),dmg:0,stageUp:false,lead:'c_wolf',monsters:bonusWave().map(u=>u.key),name:'Bonus round',
    boon:isBoonRound(r),label:`Round ${r} · Bonus round: 1 coin for each monster felled, up to ${BONUS_CAP}`};
  const camp=isCampRound(r),units=camp?campFor(r):[],keys=units.map(u=>u.key);
  const lead=keys.slice().sort((a,b)=>CREEP[b].cost-CREEP[a].cost||CREEP[b].hp-CREEP[a].hp)[0]||null;
  const boss=!!lead&&CREEP[lead].cost>=4,kind=boss?'boss':camp?'camp':'pvp',stage=stageOf(r);
  const name=camp?(r===2?'Raptor nest':CAMP_NAME[lead]):'Rival fight';
  return{r,kind,camp,boss,stage,dmg:STAGE_DMG[stage],stageUp:r>=3&&(r-3)%6===0,lead,monsters:keys,name,boon:isBoonRound(r),
    label:kind==='boss'?`Round ${r} · Boss: ${name.replace(/^The /,'')}`:kind==='camp'?`Round ${r} · Jungle camp: ${name}`:`Round ${r} · Rival fight`}}
// a strip of rounds around the current one for commander p: done (with p's result), now and next;
// nextBoss is the first boss round past the strip's end, so the screens can say how far off it is
function roundTrack(G,p,before,after){before=before==null?2:before;after=after==null?6:after;
  const cur=G.over?Math.max(1,G.round-1):G.round,end=p&&!p.alive&&p.outRound?p.outRound:cur,lo=Math.max(1,end-before),hi=end+after,out=[];
  const res={};for(const h of(p&&p.history)||[])res[h.r]=h.draw?'draw':h.won?'win':'loss';
  for(let r=lo;r<=hi;r++){const info=roundInfo(r),state=r<end||(r===end&&res[r]&&(G.over||!p.alive))?'done':r===end?'now':'next';
    out.push(Object.assign(info,{state,result:res[r]||null}))}
  let nextBoss=null;for(let r=hi+1;r<hi+40;r++)if(roundInfo(r).boss){nextBoss=r;break}
  return{rounds:out,current:end,nextBoss}}
// who commander p faces in the coming fight (settled in beginPlan): a camp's monsters, or a rival with
// their health, level, streak, table, the hero they lean on most and their strongest bonuses
function nextOpponent(G,p){if(!G||!p||!p.alive)return null;const info=roundInfo(G.round);
  const L=(G.phase==='fight'&&G.fights.length?G.fights:G.next)||[];
  if(info.camp){const units=campFor(G.round);return{kind:info.kind,round:G.round,name:info.name,info,camp:true,bonus:!!info.bonus,lineup:units.map(u=>({key:u.key,star:1,c:u.c,r:u.r})),
      carry:info.lead,hp:null,lvl:null,power:units.reduce((s,u)=>s+def(u.key).cost*2,0)}}
  let f=L.find(x=>x.a===p.id),o=null,ghost=false;
  if(f){if(f.b!=null){o=G.players[f.b];ghost=!!f.ghost}}else{f=L.find(x=>!x.ghost&&x.b===p.id);if(f)o=G.players[f.a]}
  if(!o)return null;
  const lineup=o.board.map(u=>({key:u.key,star:u.star,c:u.c,r:u.r})).sort((a,b)=>power(b)-power(a));
  const tr=traits(o.board),top=Object.entries(tr).filter(([,v])=>v.tier).sort((a,b)=>b[1].tier-a[1].tier||b[1].n-a[1].n).slice(0,3).map(([t,v])=>({t,n:v.n,tier:v.tier}));
  return{kind:ghost?'ghost':'pvp',round:G.round,info,camp:false,id:o.id,name:o.name,ghost,hp:Math.max(0,o.hp),lvl:o.lvl,streak:o.streak,
    lineup,carry:lineup[0]?lineup[0].key:null,traits:top,power:lineup.reduce((s,u)=>s+power(u),0),me:{hp:p.hp,lvl:p.lvl}}}
// rounds a commander lasted: the round they were knocked out in, or every round played if still standing
function roundsSurvived(G,p){if(!p)return 0;if(!p.alive&&p.outRound)return p.outRound;return Math.max(0,(G.over?(G.last?G.last.round:G.round-1):G.round-1))}
// the round the top bar shows: once you are out it stays on the round you went out in (the rivals play on
// quietly to settle the places, which used to make it count on to round 26 after a knockout in round 14)
function displayRound(G,p){if(!G)return 1;if(p&&!p.alive&&p.outRound)return p.outRound;return G.over?Math.max(1,G.round-1):G.round}
// the battle log: every round's pairings, newest first (a fight in progress on top), with who won and the health lost
function battleLog(G,p){if(!G)return[];const nm=id=>{const q=G.players[id];return q?{id,name:q.name,human:!!q.human}:null},out=[];
  const row=(f,live)=>{const info=roundInfo(live?G.round:f.r);const a=nm(f.a),b=f.camp?{id:-1,name:info.name,camp:true}:nm(f.b);
    const win=live?(f.B&&f.B.over?f.B.win:null):f.win;const w=win===true||win===0?'a':win===false?'b':win===1?'b':win===-1?'draw':null;
    return{a,b,camp:!!f.camp,bonus:!!f.bonus,ghost:!!f.ghost,winner:live&&!(f.B&&f.B.over)?null:f.camp?(w==='a'?'a':'b'):w,lostA:f.dA||0,lostB:f.dB||0,coins:f.coins||0,
      mine:!!(p&&(f.a===p.id||(!f.ghost&&f.b===p.id))),live:!!live,
      legs:f.camp?null:(live?(f.legs||[]).map(L=>L.win):f.legs||null),leg:live?f.leg||1:0,fights:f.camp?1:FIGHTS}};
  if(G.phase==='fight'&&G.fights.length){const info=roundInfo(G.round);out.push({r:G.round,label:info.label,kind:info.kind,live:true,fights:G.fights.map(f=>row(f,true))})}
  for(let i=G.log.length-1;i>=0;i--){const e=G.log[i];if(e.k!=='round')continue;const info=roundInfo(e.r);
    out.push({r:e.r,label:info.label,kind:info.kind,live:false,fights:e.res.map(f=>row(Object.assign({r:e.r},f),false))})}
  for(const e of out)e.fights.sort((x,y)=>y.mine-x.mine);
  return out}
// the planning clock: counts down while you plan (not while you pick your first heroes) and says when time is up
function tickPlan(G,dt){if(!G||G.phase!=='plan'||G.over)return false;const p=G.players.find(q=>q.human);if(!p||!p.alive||p.offer)return false;
  G.planT=Math.max(0,(G.planT||0)-dt);return G.planT<=0||allReady(G)}
// ready flags: every living commander is ready or not while planning. Bots are ready when their turn is done,
// a person is ready when they press Ready; once every living commander is ready the fight starts without waiting for the clock.
// (Nobody is ready while still choosing their first heroes.)
function setReady(G,p,v){if(!G||!p||G.phase!=='plan'||!p.alive||p.offer)return false;p.ready=v!==false;return p.ready}
function readyCount(G){const alive=G?G.players.filter(p=>p.alive):[];return{n:alive.filter(p=>p.ready).length,of:alive.length}}
function allReady(G){if(!G||G.phase!=='plan'||G.over)return false;const alive=G.players.filter(p=>p.alive);return alive.some(p=>p.human)&&alive.every(p=>p.ready&&!p.offer)}
// a gentle word when gold piles up: past the 50 that earns full interest, when health is low and gold is saved,
// or when the table has empty room and the bench nothing to fill it
const NUDGE={cap:60,lowHp:40,lowGold:50,room:30,roomFrom:6};
function goldNudge(G,p){if(!G||!p||!p.alive||G.phase!=='plan'||p.offer)return null;const g=p.gold,r=G.round;
  if(g>=NUDGE.lowGold&&p.hp<=NUDGE.lowHp)return{kind:'low',gold:g,text:`Your health is low and you have ${g} gold saved. Spending some now could keep you in the game.`};
  if(g>=NUDGE.cap)return{kind:'cap',gold:g,text:`${g} gold banked. Interest stops at 50, so the other ${g-50} earns nothing. Buy XP or roll a new shop.`};
  const room=p.lvl-p.board.length;
  if(r>=NUDGE.roomFrom&&g>=NUDGE.room&&room>0&&!p.bench.some(Boolean))return{kind:'room',gold:g,text:`Your table has room for ${room} more ${room>1?'heroes':'hero'} and you have ${g} gold. Buy from the shop to fill it.`};
  return null}

// ---------- whole games ----------
// AI-only games for the balance tool and the tests; returns placements and how long the game ran
function simulate(o){o=o||{};const G=newGame(Object.assign({},o,{human:false}));let n=0;
  while(!G.over&&n++<(o.maxRounds||60)){beginFight(G);endRound(G)}
  return{G,rounds:G.round-1,players:G.players.map(p=>({id:p.id,style:p.ai.style,level:p.ai.level,place:p.place||1,hp:p.hp,lvl:p.lvl}))}}
// the hero, at its stars, for the screens: health, damage and skill power as they are in battle
function stats(key,star){const d=def(key);star=star||1;if(!d)return null;
  return{hp:Math.round(d.hp*STAR_HP[star]),ad:Math.round(d.ad*STAR_AD[star]),as:d.as,rng:d.rng,mana:d.mana,ap:Math.round((AP[d.cost]||200)*STAR_AP[star]*(d.tune||1))}}


// ---------- fight speed: slider and Skip ahead (solo: instant; 2+ humans: a request the other humans vote on) ----------
// War Table is local and single-player today (one human, the rest bots), so the request path is ready for online rooms later.
const SPEED_DEF=1,SPEED_MIN=.5,SPEED_MAX=2,REQ_TIME=8,REQ_COOL=10,SKIP_MUL=6;
const clampRate=v=>{v=Math.round((+v||SPEED_DEF)*10)/10;return Math.max(SPEED_MIN,Math.min(SPEED_MAX,v))};
const humanCount=G=>G&&G.players?G.players.filter(p=>p.human).length:0;
// more than one human, or a game flagged as an online room
const sharedSpeed=G=>!!G&&(humanCount(G)>=2||!!G.online);
function speedState(G){if(!G.spd)G.spd={rate:SPEED_DEF,skip:false,req:null,cool:0,seq:0,outcome:null};return G.spd}
const speedRate=G=>G&&G.spd?G.spd.rate:SPEED_DEF;
const speedSkip=G=>sharedSpeed(G)&&speedState(G).skip;
// ask for a speed (kind 'rate', value 0.5..2) or Skip ahead (kind 'skip', value true/false).
// Solo: applies at once. Shared: opens a request; bots count as accepting, so it applies at once if every other player is a bot.
function requestSpeed(G,pid,kind,value){if(!G)return{ok:false,why:'nogame'};const S=speedState(G),p=G.players[pid];
  if(!p||!p.human)return{ok:false,why:'nothuman'};
  if(kind==='rate')value=clampRate(value);else{kind='skip';value=value!==false}
  if(!sharedSpeed(G)){if(kind==='rate')S.rate=value;else S.skip=value;return{ok:true,applied:true,solo:true}}
  if(S.req)return{ok:false,why:'pending'};
  if(S.cool>0)return{ok:false,why:'cooldown',cool:S.cool};
  const req={id:++S.seq,from:pid,kind,value,left:REQ_TIME,votes:{}};req.votes[pid]='yes';
  for(const q of G.players)if(!q.human)req.votes[q.id]='yes';
  S.req=req;S.outcome=null;return settleSpeed(G)||{ok:true,pending:true,id:req.id}}
function voteSpeed(G,pid,yes){if(!G||!G.spd||!G.spd.req)return{ok:false,why:'norequest'};const q=G.spd.req,p=G.players[pid];
  if(!p||!p.human||pid===q.from)return{ok:false,why:'notvoter'};
  q.votes[pid]=yes?'yes':'no';return settleSpeed(G)||{ok:true,pending:true}}
function settleSpeed(G){const S=G.spd,q=S.req;if(!q)return null;
  const others=G.players.filter(p=>p.human&&p.id!==q.from);
  if(others.some(p=>q.votes[p.id]==='no'))return finishSpeed(G,false,'declined');
  if(others.every(p=>q.votes[p.id]==='yes'))return finishSpeed(G,true,'accepted');
  return null}
function finishSpeed(G,ok,why){const S=G.spd,q=S.req;S.req=null;
  if(ok){if(q.kind==='rate')S.rate=q.value;else S.skip=q.value}else S.cool=REQ_COOL;
  S.outcome={id:q.id,from:q.from,ok,why,kind:q.kind,value:q.value};return{ok,why,kind:q.kind,value:q.value,from:q.from}}
// real seconds: the 8 s vote clock and the cooldown after a declined or timed-out request
function tickSpeed(G,dt){if(!G||!G.spd)return null;const S=G.spd;if(S.cool>0)S.cool=Math.max(0,S.cool-dt);
  if(S.req){S.req.left-=dt;if(S.req.left<=0)return finishSpeed(G,false,'timeout')}return null}
// an accepted skip lasts until the end of the current fight
function endSkip(G){if(G&&G.spd)G.spd.skip=false}
function speedRequestText(G){const q=G&&G.spd&&G.spd.req;if(!q)return'';const who=G.players[q.from];
  const you=who&&who.name==='You';return(who?who.name:'A player')+(q.kind==='rate'?(you?' want speed ':' wants speed ')+q.value.toFixed(1)+'x':q.value?(you?' want to skip ahead':' wants to skip ahead'):(you?' want normal speed':' wants normal speed'))}

return{TUNE,COLS,ROWS,BENCH,SHOP,MAXLV,START_HP,FIGHT,OVERTIME,DT,REROLL,XP_COST,XP_BUY,XP_ROUND,XPN,ODDS,POOL8,AP,COST,EL,EL_COL,ELEMENTS,ROLES,ROLEB,TRAITS,TIERS,KIND,KIND_D,
  STAR_HP,STAR_AD,STAR_AP,COST_HP,COST_AD,STAGE_DMG,CREEP,BASE,interest,streakGold,poolSize,sellValue,stageOf,unitDmg,isCampRound,campFor,
  heroes,def,refresh,stats,newGame,startGame,chooseStarters,beginPlan,buy,sell,reroll,buyXp,lock,move,combine,autoFill,traits,traitText,
  battle,step,drain,simBattle,survivors,pairings,beginFight,endRound,aiTurn,arrange,power,simulate,allUnits,findUnit,gainXp,
  roundInfo,roundTrack,nextOpponent,roundsSurvived,goldNudge,NUDGE,CAMP_NAME,nextFits,
  LOBBY,PLAN_TIME,BOON_TIME,setReady,readyCount,allReady,BONUS_ROUND,BONUS_CAP,BONUS_N,isBonusRound,monsterRound,bonusCoins,bonusWave,
  isBoonRound,RELICS,TYPE_BOON,boonOffer,boonText,chooseBoon,aiBoon,modsOf,boonGold,
  leaderOf,isLeader,superOn,superFor,SUPER_KINDS,CLONERS,SHIFTERS,

  SPEED_DEF,SPEED_MIN,SPEED_MAX,REQ_TIME,REQ_COOL,SKIP_MUL,clampRate,humanCount,sharedSpeed,speedState,speedRate,speedSkip,requestSpeed,voteSpeed,tickSpeed,endSkip,speedRequestText,FIGHTS,fightDamage,combineFights,legRecord,nextFight,moreFights,twoFights,MOVE,pickTarget,assassinTarget,transform,spawnDouble,displayRound,battleLog,tickPlan}})();
if(typeof module!=='undefined')module.exports=WT;
