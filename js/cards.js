// ===== Ascent Arena — Hero Cards: a real-time card battle mini game (rules only) =====
// No DOM here: js/cardsui.js draws the arena and takes input, server/test/cards.test.js runs matches in Node.
//
// The arena is 18 x 32 tiles. Side 0 plays from the bottom, side 1 from the top. A river crosses the middle (y 16)
// with a bridge in each lane. Each side has two spires and a keep. The keep sleeps until it is hit or a spire falls.
// Players spend Aether (up to 10, refilling over time, twice as fast in the last minute) to deploy hero cards on
// their own half, or in an enemy lane whose spire has fallen. A spire is worth 1 crown, the keep ends the match.
// 3 minutes, then up to 2 minutes of sudden-death overtime if the crowns are level; if overtime ends level too,
// the side whose weakest tower has more health left wins.
//
// Every hero in HEROES (all 50, and any added later) is a card:
//  - health, damage, speed and reach come from its role (scaled by the hero's own reach); its cost from the role
//  - its basic attack style (cleave, splash, bounce, chain, lifesteal...) and its finisher every Nth attack
//  - its three skills, cast on their own cooldowns when the moment fits (a leap when a foe is near, a heal when hurt...)
const CB=(()=>{
// The numbers follow the ratios of the tower-push card genre (see docs/HERO_CARDS_BALANCE.md):
// a 3 minute match with 1 Aether every 2.8 s (x2 in the last minute), then 2 minutes of sudden-death overtime
// (x2, then x3 in its last minute). Towers out-range every troop. Under one spire a marksman lives about 3 s,
// a fighter about 15 s and a tank about 30 s; left unanswered a 3-cost card takes about a quarter of a spire,
// a 4-cost about half, and a 5-cost tank or siege card takes it.
const W=18,H=32,RIV=16,BR=[3.5,14.5],BRW=1.15,K=1/65,MATCH=180,OT=120,MAXA=10,AREG=1/2.8,DEPLOY=1;
// the Aether rate: x1, x2 in the last minute of the match and the first of overtime, x3 in the last minute of overtime
const aRate=S=>S.ot?(S.time<=60?3:2):S.time<=60?2:1;
// four speed classes in tiles per second, like the genre's slow, medium, fast and very fast
const SPD={slow:.75,medium:1,fast:1.5,vfast:2};
const speedClass=v=>v<.88?'slow':v<1.25?'medium':v<1.75?'fast':'vfast';
const snapSpd=v=>SPD[speedClass(v)];
// role shapes: health sets how long a hero lives under a spire, damage is then set so each card earns the same
// fight per Aether as its class (CAL below fine-tunes every card on top of this)
const ROLES={
  Tank:    {hp:3050,dmg:175,hit:1.5, rng:1.05,spd:1,   cost:5,sight:5.5,r:.62},
  Fighter: {hp:1880,dmg:210,hit:1.2, rng:1.05,spd:1,   cost:4,sight:5.5,r:.5},
  Assassin:{hp:1040,dmg:138,hit:.95, rng:.9,  spd:1.5, cost:3,sight:6,  r:.44},
  Mage:    {hp:640, dmg:124,hit:1.5, rng:5,   spd:1,   cost:4,sight:6,  r:.45,ranged:1},
  Marksman:{hp:380, dmg:70, hit:1.05,rng:6,   spd:1,   cost:3,sight:6.5,r:.44,ranged:1},
  Support: {hp:650, dmg:86, hit:1.3, rng:5,   spd:1,   cost:3,sight:6,  r:.45,ranged:1}};
// per-hero touches: siege heroes only go for buildings, a few fly over the river, a few cost one less
const TWEAK={
  warden:{cost:4,hp:2100},tidewall:{cost:4,hp:2000},
  bastion:{tgt:'build'},grumhorn:{tgt:'build'},emberhide:{tgt:'build'},ironhoof:{tgt:'build',spd:2,hp:1600,cost:5},
  kestrel:{fly:1},corvin:{fly:1},pip:{cost:2,hp:460},kaida:{cost:3,hp:1150}};
// spire: the side tower. keep: the king tower, tougher, a little slower and shorter reach, asleep until hit
const BUILD={spire:{hp:3200,dmg:112,hit:.8,rng:7.5,r:1.05},keep:{hp:5000,dmg:112,hit:1,rng:7,r:1.45}};
// spells: area damage sized against the troops they answer; buildings take a third (SPELL_B)
const SPELL={fire:{r:1.75,dmg:910},arrows:{r:1.7,dmg:230},bomb:{r:2.15,dmg:640,stun:.8},bonk:{r:1.25,dmg:790,stun:1},freeze:{r:1.9,dmg:140,stun:3.4}},SPELL_B=.3;
// a spell's numbers with its TUNE nudge (damage, and Freeze's hold)
const spellStats=c=>{const Z=SPELL[c.spell],m=TUNE[c.key]||1;return{r:Z.r,dmg:(Z.dmg||0)*m,stun:(Z.stun||0)*(c.spell==='freeze'?m:1)}};
// the measuring beam: one spire's damage per second (tools/cards_balance.js and the balance tests)
const BEAM=BUILD.spire.dmg/BUILD.spire.hit;
function powerClass(c){if(c.spell)return'spell';if(c.tgt==='build')return'siege';if(c.count>1)return'swarm';return c.ranged?'ranged':'melee'}
// Fight per Aether by class: sqrt(effective health x damage per second) / cost, as a share of a spire's own
// sqrt(health x dps). Damage is the mean of what the card does to one foe and to a tight group of three, so
// splash, bounce and area skills are paid for by what they actually hit. The ratios between classes come from the
// genre's stat tables (melee 0.29 of a side tower per elixir, ranged 0.16 as it hits from safety, building-only
// 0.24 counted on buildings, swarms 0.3); the overall level was then raised by a quarter in simulated matches so
// that pushes break towers as often as in the genre (a lone 5-cost tank takes a spire, about 1 in 3 matches
// reaches overtime).
const TOWERP=Math.sqrt(BUILD.spire.hp*BUILD.spire.dmg/BUILD.spire.hit);
const POWER={melee:.36,ranged:.18,siege:.315,swarm:.42};
// TUNE: a last nudge per card from simulated matches (node tools/cards_balance.js --tune), for what the meter
// cannot see: how a kit plays out in a real lane. Kept within 0.7 to 1.3 of the class target.
// TUNE-BEGIN
const TUNE={
  arrows:1.09,ashkar:0.89,atalan:0.81,aurel:1.24,bastion:0.81,bonk:1.15,brakka:1.22,bramble:0.89,
  brute:1.3,chime:0.96,corvin:0.74,dhoruk:1.21,drakelet:1.15,emberhide:1.11,fireball:1.06,freeze:1.09,
  gflame:1.3,gfrost:1.2,golem:1.15,gshadow:0.74,gstone:1.01,gstorm:1.16,horde:1.05,ironhoof:0.88,
  isolde:0.77,ixa:0.91,jiro:0.96,kagero:0.85,kaida:1.05,kestrel:0.97,kitsu:1.2,korrgan:0.7,
  lancer:0.88,liang:0.94,lumen:0.94,mortis:0.9,morwen:1.18,mystic:0.93,nyx:1.1,oru:0.88,
  pip:0.82,pyra:1.25,ram:1.3,ranger:0.7,rani:0.81,raptor:0.79,reaver:0.99,rook:1.05,
  sable:0.7,selune:0.89,sentinel:1.17,sevra:0.85,squad:1.3,sumi:1.16,swords:1.1,talon:0.75,
  tempra:0.84,tidewall:0.7,titan:1.05,torva:0.93,vesper:0.99,volt:1.04,warden:1.06,wisp:1.14,
  wolf:1.05,wren:0.71,wyrm:1.06,yara:0.7,zephra:0.7};
// TUNE-END
function powerTarget(c){return Math.round(TOWERP*(POWER[powerClass(c)]||.2)*(TUNE[c.key]||1))}
// CAL: per-card fine tuning (health and damage together), fitted by  node tools/cards_balance.js --fit
// so every card's measured fight per Aether lands on its class target in POWER. Regenerate it after changing a card.
// CAL-BEGIN
const CAL={
  ashkar:0.84,atalan:1.04,aurel:1.43,bastion:0.92,brakka:0.9,bramble:0.59,chime:1.12,coppel:0.77,
  corvin:0.87,dhoruk:1.03,emberhide:1.29,grumhorn:1.53,ironhoof:1.59,isolde:0.89,ixa:0.95,jiro:0.9,
  kagero:1.04,kaida:1.13,kestrel:1.02,kitsu:1.07,korrgan:0.73,lancer:0.89,liang:1.16,lumen:1.14,
  mortis:0.89,morwen:0.82,mystic:0.96,nyx:0.99,oru:1.13,pip:0.62,pyra:0.8,ranger:0.87,
  reaver:1.09,rook:1.18,sable:0.84,selune:0.99,sevra:0.86,sumi:1.1,talon:1.16,tempra:1.16,
  tidewall:0.85,torva:1.05,vael:0.98,vesper:1.01,volt:1.23,warden:0.98,wren:0.81,yara:0.83,
  zephra:0.99};
// CAL-END
const SUSTAIN=new Set(['heal','shield','wall','stealth','clone','guardian','rewind','roll','transform','taunt']);
const SKILL_CD=s=>Math.max(SUSTAIN.has(s.t)?9:4,Math.min(16,(s.cd||10)*.55));

// ---------- the cards ----------
const descS={
  bash:p=>`Stuns the foe in front for ${p.stun||1}s`,leap:p=>'Leaps onto a foe and slams the area'+(p.stun||p.air?', stunning':''),
  dash:p=>'Dashes onto a foe and strikes'+(p.stun?', stunning':''),charge:()=>'Charges through every foe in a line',
  pull:()=>'Hooks a foe and drags it in',line:()=>'A long strike through a whole line',execute:()=>'A heavy blow that grows on wounded foes',
  stealth:p=>`Vanishes for ${p.dur||3}s; the next hit deals double`,blink:()=>'Blinks behind the enemy back line',roll:()=>'Rolls clear; the next hit deals double',
  bolt:p=>(p.boom?'An exploding bolt':p.pierce?'A piercing shot down the lane':'A skillshot')+(p.stun?' that stuns':p.slow?' that slows':''),
  fan:p=>`${p.n||5} shots in a fan`,haste:p=>'Speeds up '+(p.ally?'nearby allies':'itself'),heal:()=>'Heals itself and nearby allies',
  nova:p=>'Blasts everything around it'+(p.stun||p.air?', stunning':p.slow?', slowing':''),zone:p=>`A burning field for ${p.dur||4}s`+(p.slow?' that slows':''),
  rage:()=>'Attacks much faster for a while',meteor:()=>'Calls a strike down on a crowd',shield:p=>'Shields '+(p.ally?'itself and allies':'itself'),
  taunt:()=>'Taunts nearby foes into attacking it',wall:()=>'Raises a barrier that shields nearby allies',transform:()=>'Grows huge: more damage and a shield',
  frenzy:()=>'Each hit speeds up its attacks',arena:()=>'Rings the area and blasts foes inside',phase:p=>`Flashes through up to ${p.n||4} foes`,
  summon:p=>`Summons a ${p.pet||'spirit'} to fight beside it`,clone:()=>'Leaves a shadow double that fights',trap:()=>'Sets a snare that stuns',
  channel:()=>'Fires a barrage at a crowd',windup:()=>'Winds up a huge shot down the lane',global:()=>'Lightning strikes foes all over the arena',
  silence:()=>'Blasts and silences foes: no skills',guardian:()=>'Keeps nearby allies from dying for a moment',rewind:()=>'Rewinds its wounds'};
const descF={shock:'blast at the target',spin:'spin hitting all around',lance:'thrust through a line',smite:'crushing blow that stuns',crit:'critical strike',heavy:'exploding shot',
  volley:'several shots at once',chain:'bolt that chains',rail:'piercing rail shot',drain:'strike that heals',frost:'chilling strike',knock:'strike that knocks back',mend:'strike that heals allies',exec:'finishing cut on the wounded'};
const ATKC={melee:'Heavy single strikes',cleave3:'Sweeping strikes hit foes beside the target',double:'Every attack strikes twice',pierce:'Thrusts pierce a line',
  bounce:'Shots bounce to 2 more foes',chain:'Lightning chains to 3 more foes',kite:'Long, quick shots',splash:'Attacks explode on impact',heal:'Attacks heal the weakest ally',
  lifesteal:'Heals from its hits',stack:'Hits on one target keep growing',frost:'Attacks slow the target',rpierce:'Bolts punch through every foe'};
const normSk=s=>Array.isArray(s)?{n:s[0],t:s[1],cd:s[2],r:s[3],p:s[4]||{}}:{n:s.n,t:s.t,cd:s.cd,r:s.r,p:s.p||{}};
const normFin=f=>!f?null:Array.isArray(f)?{n:f[0],every:f[1],kind:f[2],p:f[3]||{}}:{n:f.n,every:f.every,kind:f.kind,p:f.p||{}};
let CARDS=null,CARDL=null,EXTRA=[];
function roster(){const out=[],seen=new Set();
  if(typeof HEROES!=='undefined')for(const k in HEROES){out.push(HEROES[k]);seen.add(k)}
  return out}
// Creatures and spells sit beside the heroes. They are not in cards() — that list stays one card per hero,
// which the hero tests walk — but card() and pool() know them, and a deck may hold them.
// Fight roles. Slasher beats Shooter, Shooter beats Tank and slow fliers, Swarm beats Tank,
// splash (and Arrows, Bomb, Fireball) beats Swarm, Tank absorbs Slasher.
const STYLES={
  slasher:{n:'Slasher',vs:'Shooters',weak:'Tanks'},
  shooter:{n:'Shooter',vs:'Tanks and slow fliers',weak:'Slashers'},
  tank:{n:'Tank',vs:'Slashers',weak:'Swarms and Shooters'},
  swarm:{n:'Swarm',vs:'Tanks',weak:'Splash, Arrows and Bombs'},
  spell:{n:'Spell',vs:'Depends on the spell',weak:'A single tough body'}
};
function tagStyle(c){if(!c.style){if(c.spell)c.style='spell';else if(c.count>1)c.style='swarm';
  else if(c.tgt==='build'||c.role==='Tank'||(!c.ranged&&c.hp>=1500&&c.spd<=.95))c.style='tank';
  else if(c.ranged)c.style='shooter';else c.style='slasher'}
  const S=STYLES[c.style]||STYLES.slasher;c.styleN=S.n;if(!c.strong)c.strong=S.vs;if(!c.weak)c.weak=S.weak;
  if(c.spell==='arrows'||c.spell==='bomb'||c.spell==='fire'){c.strong='Swarms';c.weak='One tough body'}
  else if(c.atk==='splash'&&c.style==='tank'){c.strong='Slashers and Swarms';c.weak='Shooters'}
  return c}
function troop(o){const sk=(o.sk||[]).map(s=>Object.assign({},s,{p:s.p||{},d:s.d||(descS[s.t]||(()=>'A strike'))(s.p||{}),cdc:s.cdc||8}));
  const fin=o.count>1?null:(o.fin||{n:'Smash',every:4,kind:'crit',p:{m:1.5},d:'critical strike'});
  const cost=o.cost;return tagStyle(Object.assign({role:'Fighter',c2:'#2a2018',lore:'',atk:'melee',atkD:'A heavy painted strike',hit:1.1,rng:.95,spd:1.15,r:.4,sight:5,ranged:false,fly:false,tgt:'any',kind:'troop',unit:'troop'},o,{spd:snapSpd(o.spd||1.15),sk,fin,pack:o.pack&&o.pack.map(p=>Object.assign({},p,p.spd?{spd:snapSpd(p.spd)}:{})),rarity:o.rarity||(cost>=7?'legendary':cost>=5?'epic':cost>=3?'rare':'common')}))}
function makeTroops(){const M='assets/monsters/',F='assets/features/',S='assets/heroes/sprites/',P='assets/heroes/portraits/',sk=(n,t,p,d)=>[{n,t,cd:8,r:220,p:p||{},cdc:8,d:d||''}];
  return [
    troop({key:'swords',name:'Swords',cost:1,hp:730,dmg:95,spd:1.35,r:.36,art:S+'reaver.webp',c1:'#e8d2b0',atkD:'Three quick cuts',sk:sk('Lunge','dash',{m:1.1},'Dashes onto a foe'),fin:{n:'Cross cut',every:4,kind:'crit',p:{m:1.6},d:'critical strike'}}),
    troop({key:'archers',name:'Archers',cost:3,hp:810,dmg:122,hit:1,rng:5.2,spd:1.05,r:.36,ranged:true,art:S+'ranger.webp',c1:'#c4a06a',role:'Marksman',atk:'kite',atkD:'Long, quick shots',sk:sk('Volley','fan',{m:.7,n:3,range:280},'A fan of arrows'),fin:{n:'Pinning shot',every:4,kind:'smite',p:{m:1.4,stun:.4},d:'crushing blow that stuns'}}),
    troop({key:'ram',name:'Siege Ram',cost:5,hp:5930,dmg:451,hit:1.7,spd:.8,r:.55,tgt:'build',art:S+'ironhoof.webp',c1:'#c4b49a',role:'Tank',atkD:'Only batters towers',sk:sk('Charge','charge',{m:1.3,len:200},'Charges a building'),fin:{n:'Breach',every:3,kind:'heavy',p:{m:1.5,r:90},d:'exploding shot'}}),
    troop({key:'wolf',name:'Wolves',cost:2,hp:1200,dmg:160,spd:1.55,r:.38,art:M+'wolf.webp',c1:'#c8b89a',kind:'beast',atkD:'A fast bite',sk:sk('Pounce','leap',{m:1.2,r:70},'Leaps onto a foe'),fin:{n:'Pack bite',every:4,kind:'crit',p:{m:1.5},d:'critical strike'}}),
    troop({key:'raptor',name:'Raptors',cost:3,hp:1000,dmg:140,rng:4.6,spd:1.3,r:.4,ranged:true,art:M+'raptor.webp',c1:'#d2b15a',kind:'beast',role:'Marksman',atk:'pierce',atkD:'Thrusts pierce a line',sk:sk('Spit','bolt',{m:1.2},'A burning spit'),fin:{n:'Tail lash',every:4,kind:'knock',p:{m:1.2,d:80},d:'strike that knocks back'}}),
    troop({key:'golem',name:'Golem',cost:4,hp:3490,dmg:195,hit:1.45,spd:.85,r:.55,art:M+'golem.webp',c1:'#8a8070',kind:'beast',role:'Tank',atk:'splash',atkD:'Attacks explode on impact',sk:sk('Slam','nova',{m:1.1,r:110},'Slams the ground'),fin:{n:'Quake',every:4,kind:'shock',p:{m:1.3,r:100,stun:.3},d:'blast at the target'}}),
    troop({key:'brute',name:'Red Brute',cost:4,hp:3160,dmg:233,spd:1,r:.52,art:M+'brute.webp',c1:'#e05038',kind:'beast',role:'Fighter',atkD:'A brutal swing',sk:sk('Roar','taunt',{r:150,dur:1.4},'Taunts nearby foes'),fin:{n:'Cleave',every:3,kind:'spin',p:{m:1.3,r:90},d:'spin hitting all around'}}),
    troop({key:'sentinel',name:'Blue Sentinel',cost:4,hp:2160,dmg:124,rng:5,spd:.9,r:.5,ranged:true,art:M+'sentinel.webp',c1:'#4aa3d8',kind:'beast',role:'Mage',atk:'frost',atkD:'Attacks slow the target',sk:sk('Frost bolt','bolt',{m:1.2,slow:.4,dur:1.6},'A chilling bolt'),fin:{n:'Shard burst',every:4,kind:'frost',p:{m:1.2,r:100,slow:.45},d:'chilling strike'}}),
    troop({key:'wyrm',name:'Ancient Drake',cost:6,hp:2260,dmg:120,rng:4.8,spd:1.05,r:.62,ranged:true,fly:true,art:M+'drake.webp',c1:'#e0a03a',kind:'beast',role:'Fighter',atk:'splash',atkD:'Attacks explode on impact',sk:sk('Fire breath','line',{m:1.4,len:260,w:28},'A line of fire'),fin:{n:'Inferno',every:3,kind:'heavy',p:{m:1.5,r:110},d:'exploding shot'}}),
    troop({key:'titan',name:'Stone Titan',cost:7,hp:6030,dmg:272,hit:1.5,spd:.7,r:.72,art:M+'titan.webp',c1:'#b7c4d4',kind:'beast',role:'Tank',atk:'splash',atkD:'Attacks explode on impact',rarity:'legendary',sk:sk('Stomp','nova',{m:1.3,r:150,stun:.5},'A stunning stomp'),fin:{n:'Boulder',every:3,kind:'shock',p:{m:1.6,r:120,stun:.5},d:'blast at the target'}}),
    troop({key:'gflame',name:'Flame Guardian',cost:5,hp:4150,dmg:259,spd:1.05,r:.5,art:F+'guardian-flame.webp',c1:'#ff6a3a',kind:'guardian',atk:'splash',atkD:'Attacks explode on impact',sk:sk('Eruption','nova',{m:1.2,r:130},'Fire around it'),fin:{n:'Cinder',every:4,kind:'heavy',p:{m:1.4,r:90},d:'exploding shot'}}),
    troop({key:'gfrost',name:'Frost Guardian',cost:5,hp:3050,dmg:146,rng:5,spd:.95,r:.48,ranged:true,art:F+'guardian-frost.webp',c1:'#9fd8ff',kind:'guardian',role:'Mage',atk:'frost',atkD:'Attacks slow the target',sk:sk('Blizzard','bolt',{m:1.2,slow:.5,dur:2},'A freezing bolt'),fin:{n:'Ice ring',every:4,kind:'frost',p:{m:1.2,r:110,slow:.5},d:'chilling strike'}}),
    troop({key:'gstorm',name:'Storm Guardian',cost:5,hp:2220,dmg:137,rng:5.1,spd:1.05,r:.46,ranged:true,art:F+'guardian-storm.webp',c1:'#ffe27a',kind:'guardian',role:'Mage',atk:'chain',atkD:'Lightning chains to 3 more foes',sk:sk('Arc','bolt',{m:1.3},'A lightning bolt'),fin:{n:'Fork',every:4,kind:'chain',p:{m:1.1,n:3},d:'bolt that chains'}}),
    troop({key:'gstone',name:'Stone Guardian',cost:5,hp:5490,dmg:250,hit:1.45,spd:.78,r:.55,art:F+'guardian-stone.webp',c1:'#c4b49a',kind:'guardian',role:'Tank',style:'tank',atk:'melee',atkD:'A slow stone blow. It soaks slashers and loses time against a crowd',sk:sk('Quake','nova',{m:1.15,r:120,stun:.4},'A stone shock'),fin:{n:'Crush',every:4,kind:'smite',p:{m:1.4,stun:.4},d:'crushing blow that stuns'}}),
    troop({key:'gshadow',name:'Shadow Guardian',cost:5,hp:3140,dmg:260,spd:1.4,r:.44,art:F+'guardian-shadow.webp',c1:'#c9a2ff',kind:'guardian',role:'Assassin',atkD:'A fast shadowed cut',sk:sk('Blink cut','dash',{m:1.4},'Blinks onto a foe'),fin:{n:'Reap',every:4,kind:'exec',p:{m:1.4},d:'finishing cut on the wounded'}}),
    troop({key:'wisp',name:'Wisp',cost:2,hp:840,dmg:77,rng:4.4,spd:1.25,r:.32,ranged:true,fly:true,art:F+'companion-wisp.webp',c1:'#d7c6ff',kind:'beast',role:'Support',atk:'heal',atkD:'Attacks heal the weakest ally',sk:sk('Mend','heal',{m:2},'Heals nearby allies'),fin:{n:'Glow',every:4,kind:'mend',p:{m:1,heal:1.4},d:'strike that heals allies'}}),
    troop({key:'drakelet',name:'Drake Companion',cost:4,hp:2500,dmg:245,spd:.92,r:.42,fly:true,style:'tank',art:F+'companion-drake.webp',c1:'#e0a03a',kind:'beast',atk:'splash',atkD:'A slow flyer. Shots from the ground tear it up',sk:sk('Belch','bolt',{m:1.2,boom:40},'A small fireball'),fin:{n:'Snap',every:4,kind:'crit',p:{m:1.5},d:'critical strike'}}),
    troop({key:'colossus',name:'Colossus',cost:8,hp:7470,dmg:271,hit:1.55,spd:.68,r:.9,sight:6.5,art:F+'colossus.webp',c1:'#ffcf5a',kind:'troop',unit:'troop',role:'Tank',atk:'splash',atkD:'A fist that splashes the lane',rarity:'legendary',sk:[{n:'Cataclysm',t:'nova',cd:12,r:200,p:{m:1.4,r:160,stun:.6},cdc:12,d:'Slams everything around it, stunning'}],fin:{n:'World split',every:3,kind:'shock',p:{m:1.7,r:140,stun:.6},d:'blast at the target'}}),
    troop({key:'squad',name:'Minion Squad',cost:2,count:3,style:'swarm',hp:540,dmg:94,hit:.85,spd:1.45,r:.26,art:M+'wolf.webp',c1:'#d7c27a',kind:'troop',atkD:'Three quick lane minions',sk:[],fin:null,pack:[
      {art:S+'reaver.webp',hp:540,dmg:94,spd:1.45,r:.26,ranged:false},
      {art:S+'reaver.webp',hp:540,dmg:94,spd:1.45,r:.26,ranged:false},
      {art:S+'reaver.webp',hp:540,dmg:94,spd:1.45,r:.26,ranged:false}]}),
    troop({key:'horde',name:'Minion Horde',cost:6,count:6,style:'swarm',hp:740,dmg:118,hit:.9,spd:1.35,r:.28,art:M+'brute.webp',c1:'#e0a03a',kind:'troop',atkD:'Four slashers and two shooters',sk:[],fin:null,strong:'Tanks',weak:'Splash, Arrows and Bombs',pack:[
      {art:S+'reaver.webp',hp:770,dmg:126,spd:1.4,r:.28,ranged:false,hit:.9},
      {art:S+'reaver.webp',hp:770,dmg:126,spd:1.4,r:.28,ranged:false,hit:.9},
      {art:S+'reaver.webp',hp:770,dmg:126,spd:1.4,r:.28,ranged:false,hit:.9},
      {art:S+'reaver.webp',hp:770,dmg:126,spd:1.4,r:.28,ranged:false,hit:.9},
      {art:S+'ranger.webp',hp:550,dmg:109,spd:1.15,r:.26,ranged:true,rng:4.4,hit:1,atk:'kite'},
      {art:S+'ranger.webp',hp:550,dmg:109,spd:1.15,r:.26,ranged:true,rng:4.4,hit:1,atk:'kite'}]}),
    troop({key:'fireball',name:'Fireball',cost:4,spell:'fire',hp:1,dmg:1,art:P+'pyra.webp',c1:'#ff6a2a',role:'Mage',kind:'spell',atkD:'A ball of fire',sk:[],fin:{n:'Blast',every:99,kind:'heavy',p:{m:1},d:'exploding shot'}}),
    troop({key:'freeze',name:'Freeze',cost:3,spell:'freeze',hp:1,dmg:1,art:P+'isolde.webp',c1:'#9fd8ff',role:'Mage',kind:'spell',atkD:'Locks a group in ice',sk:[],fin:{n:'Chill',every:99,kind:'frost',p:{m:1},d:'chilling strike'}}),
    troop({key:'arrows',name:'Arrows',cost:3,spell:'arrows',hp:1,dmg:1,art:P+'ranger.webp',c1:'#f4e4c4',role:'Marksman',kind:'spell',atkD:'A rain of arrows',sk:[],fin:{n:'Volley',every:99,kind:'volley',p:{m:1},d:'several shots at once'}}),
    troop({key:'bomb',name:'Bomb',cost:5,spell:'bomb',hp:1,dmg:1,art:P+'rook.webp',c1:'#ff8a3a',role:'Mage',kind:'spell',atkD:'A lobbed bomb',sk:[],fin:{n:'Blast',every:99,kind:'heavy',p:{m:1},d:'exploding shot'}}),
    troop({key:'bonk',name:'Bonk',cost:4,spell:'bonk',hp:1,dmg:1,art:P+'brakka.webp',c1:'#ffcf5a',role:'Fighter',kind:'spell',atkD:'A heavy stunning smash',sk:[],fin:{n:'Bonk',every:99,kind:'smite',p:{m:1},d:'crushing blow that stuns'}}),
  ]}
function makeCard(h){const R=ROLES[h.role]||ROLES.Fighter,T=TWEAK[h.key]||{},base=(typeof ROLE!=='undefined'&&ROLE[h.role])?ROLE[h.role].rng:100;
  const rng=R.ranged?Math.max(4.4,Math.min(6.6,R.rng*(h.rng||base)/base)):Math.max(.85,Math.min(1.7,R.rng*(h.rng||base)/base));
  const sk=(h.sk||[]).slice(0,3).map(normSk).map(s=>Object.assign(s,{d:(descS[s.t]||(()=>'A signature strike'))(s.p),cdc:SKILL_CD(s)}));
  const fin=normFin(h.fin);if(fin)fin.d=descF[fin.kind]||'signature strike';
  return tagStyle({key:h.key,name:h.name,role:h.role,c1:h.c1||'#ffcf5a',c2:h.c2||'#3a2a10',lore:h.lore||'',atk:h.atk||'melee',atkD:ATKC[h.atk]||'Heavy single strikes',
    cost:T.cost||R.cost,hp:T.hp||R.hp,dmg:R.dmg,hit:R.hit,rng:+rng.toFixed(2),spd:snapSpd(T.spd||R.spd),r:R.r,sight:R.sight,ranged:!!R.ranged,fly:!!T.fly,tgt:T.tgt||'any',sk,fin,H:h})}
function calibrate(c){const m=c.spell?1:(CAL[c.key]||1);c.cal=m;if(m===1)return c;c.hp=Math.round(c.hp*m);c.dmg=Math.round(c.dmg*m*10)/10;
  if(c.pack)c.pack=c.pack.map(p=>Object.assign({},p,{hp:Math.round((p.hp||c.hp/m)*m),dmg:Math.round((p.dmg||c.dmg/m)*m*10)/10}));return c}
function cards(){if(!CARDS){CARDL=roster().map(makeCard).map(calibrate);EXTRA=makeTroops().map(calibrate);CARDS=Object.fromEntries(CARDL.concat(EXTRA).map(c=>[c.key,c]))}return CARDL}
function pool(){cards();return EXTRA.concat(CARDL)}
const card=k=>(cards(),CARDS[k]);
function refresh(){CARDS=CARDL=null;return cards()}

// ---------- helpers ----------
function mulberry(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const gap=(a,b)=>dist(a,b)-(a.r||0)-(b.r||0);
const isB=u=>u.kind==='spire'||u.kind==='keep';
const fwd=sd=>sd===0?-1:1;                              // the direction a side attacks in
const mine=(sd,y)=>sd===0?y>RIV:y<RIV;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
function shuffle(S,a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=S.rand()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}

// ---------- a match ----------
function create(o){o=o||{};cards();const S={t:0,time:MATCH,ot:false,over:false,win:-1,why:'',rand:mulberry(o.seed||(Math.random()*1e9|0)),
  nid:1,units:[],proj:[],zones:[],fx:[],delay:[],ev:[],p:[],ai:[null,null],stats:[{played:0,dmg:0},{played:0,dmg:0}]};
  for(const sd of[0,1]){let deck=(o.decks&&o.decks[sd]||[]).filter(card);if(!deck.length&&o.ai&&o.ai[sd])deck=aiDeck(S,o.ai[sd]);
    const keep=!!(o.keepDeck&&o.keepDeck[sd]&&deck.length),cap=keep?deck.length:8;
    if(deck.length<cap)deck=deck.concat(randomDeck(S,cap-deck.length,deck));deck=shuffle(S,deck.slice(0,cap));
    const handN=Math.min(4,deck.length),hand=deck.slice(0,handN),queue=deck.slice(handN);
    if(!queue.length&&hand.length)queue.push(hand.pop());
    S.p.push({aether:5,hand,queue,deck:deck.slice(),crowns:0});
    const y=sd===0?H:0,f=sd===0?-1:1;
    addB(S,sd,'spire',BR[0],y+f*6.5,0);addB(S,sd,'spire',BR[1],y+f*6.5,1);addB(S,sd,'keep',W/2,y+f*3,-1)}
  if(o.ai)for(const sd of[0,1])if(o.ai[sd])setAI(S,sd,o.ai[sd]);
  return S}
// a sensible deck for the AI: a tank or two, ranged damage, area damage and something cheap
function aiDeck(S,level){const all=shuffle(S,cards().map(c=>c.key)),out=[],take=(f,n)=>{for(const k of all){if(n<=0)break;const c=card(k);if(!out.includes(k)&&f(c)){out.push(k);n--}}};
  if(level==='easy')return all.slice(0,8);
  take(c=>c.role==='Tank'||c.tgt==='build',level==='hard'?2:1);take(c=>c.ranged&&isSplash(c),2);take(c=>c.ranged,1);take(c=>c.cost<=3&&!c.ranged,2);take(()=>true,8-out.length);return out}
function randomDeck(S,n,have){const pool=cards().map(c=>c.key).filter(k=>!(have||[]).includes(k));return shuffle(S,pool).slice(0,n)}
function addB(S,sd,kind,x,y,lane){const B=BUILD[kind];const u={id:S.nid++,kind,side:sd,lane,x,y,r:B.r,hp:B.hp,max:B.hp,dmg:B.dmg,hit:B.hit,rng:B.rng,cd:0,active:kind==='spire',ranged:1,face:fwd(sd)};S.units.push(u);return u}
const blds=(S,sd)=>S.units.filter(u=>isB(u)&&u.side===sd);

// where a side may deploy: its own half, plus the enemy half of a lane whose enemy spire is down (up to 6.5 tiles past the river)
function canDeploy(S,sd,x,y){if(!(x>=.5&&x<=W-.5&&y>=.5&&y<=H-.5))return false;
  let ok=mine(sd,y)&&Math.abs(y-RIV)>=1;
  if(!ok&&!mine(sd,y)){const lane=x<W/2?0:1,sp=S.units.find(u=>u.kind==='spire'&&u.side!==sd&&u.lane===lane);
    if(sp&&sp.dead){const far=sd===0?RIV-1-y:y-RIV-1;ok=far>=0&&far<=6.5}}
  if(!ok)return false;
  for(const b of S.units)if(isB(b)&&!b.dead&&dist(b,{x,y})<b.r+.35)return false;
  return true}
// play hand card i at (x, y); returns the new unit or null
function castSpell(S,sd,c,x,y){const src={side:sd,x,y,id:0,c},col=c.c1;
  const hit=(r,dmg,cb,bld)=>{for(const t of S.units){if(t.dead||t.side===sd)continue;if(bld&&isB(t))continue;if(dist(t,{x,y})<=r+(t.r||0)){hurt(S,src,t,isB(t)?dmg*SPELL_B:dmg,{spell:1});cb&&cb(t)}}};
  const shove=(t,d)=>{if(isB(t))return;const m=dist(t,{x,y})||1;t.x+=(t.x-x)/m*d;t.y+=(t.y-y)/m*d;keepOutOfRiver(t)};
  const Z=spellStats(c);
  if(c.spell==='fire'){const r=Z.r;hit(r,Z.dmg)
    fx(S,'boom',x,y,{r,col,t:.65});S.ev.push({k:'shake',a:.7})}
  else if(c.spell==='arrows'){fx(S,'volley',x,y,{ox:x,oy:y-2.6,r:1.7,n:9,t:.55,col:'#f4e4c4'});
    S.delay.push({at:S.t+.45,f:()=>{hit(Z.r,Z.dmg);fx(S,'ordboom',x,y,{r:1.7,t:.35,col:'#ffe7ad',pow:3});S.ev.push({k:'shake',a:.35})}})}
  else if(c.spell==='bomb'){fx(S,'lob',x,y,{ox:x,oy:y-2.4,t:.6,col:'#ffb04a'});
    S.delay.push({at:S.t+.55,f:()=>{hit(Z.r,Z.dmg,t=>{shove(t,.85);stun(t,Z.stun)});fx(S,'ordboom',x,y,{r:Z.r,t:.5,col:'#ff8a3a',pow:7});S.ev.push({k:'shake',a:.75})}})}
  else if(c.spell==='bonk'){hit(Z.r,Z.dmg,t=>stun(t,Z.stun),true);fx(S,'bonk',x,y,{r:Z.r,t:.4,col:'#ffcf5a',pow:5});S.ev.push({k:'shake',a:.55})}
  else{const r=Z.r;hit(r,Z.dmg,t=>{if(isB(t))t.cd=Math.max(t.cd,Z.stun);else{stun(t,Z.stun);slow(t,.55,Z.stun)}})   // a frozen tower holds its fire
    fx(S,'frost',x,y,{r,col,t:.7})}}
function deployAt(S,sd,c,x,y,o){o=o||{};if(!(c.count>1))return spawn(S,sd,c,x,y,o);
  const out=[];for(let i=0;i<c.count;i++){const p=(c.pack&&c.pack[i])||{},one=Object.assign({},c,p,{sk:p.sk||[],fin:p.fin||null,count:1});
    const ox=(i-(c.count-1)/2)*.36;out.push(spawn(S,sd,one,x+ox*.35,y+(i%2)*.1,Object.assign({kind:'troop',noSkills:true,dep:.25},o)))}
  return out[0]}
function play(S,sd,i,x,y){if(S.over)return null;const P=S.p[sd],k=P.hand[i],c=k&&card(k);if(!c||P.aether<c.cost)return null;
  if(c.spell){if(!(x>=.4&&x<=W-.4&&y>=.4&&y<=H-.4))return null;
    P.aether-=c.cost;P.queue.push(k);P.hand[i]=P.queue.shift();S.stats[sd].played++;
    castSpell(S,sd,c,x,y);S.ev.push({k:'play',side:sd,key:k,x,y,spell:c.spell});fx(S,'deploy',x,y,{r:1.4,col:c.c1,t:.45});return{spell:c.spell,x,y}}
  if(!canDeploy(S,sd,x,y))return null;
  P.aether-=c.cost;if(P.aether<-1e-6)S.illegal=(S.illegal||0)+1;P.queue.push(k);P.hand[i]=P.queue.shift();S.stats[sd].played++;
  const lv=(S.cardLv&&S.cardLv[sd]&&S.cardLv[sd][k])||(S.sideLv&&S.sideLv[sd])||1,m=1+Math.max(0,lv-1)*.1;
  const u=deployAt(S,sd,c,x,y,{kind:c.unit||'hero',hpm:m,dmgm:m});S.ev.push({k:'play',side:sd,key:k,x,y,n:c.count||1,cost:c.cost});fx(S,'deploy',x,y,{r:c.count>1?1.6:1.2,col:c.c1,t:.6});return u}
function spawn(S,sd,c,x,y,o){o=o||{};const u={id:S.nid++,kind:o.kind||'hero',key:c.key,c,side:sd,x,y,r:c.r*(o.scale||1),hp:c.hp*(o.hpm||1),max:c.hp*(o.hpm||1),
  dmg:c.dmg*(o.dmgm||1),hit:c.hit,rng:c.rng,spd:c.spd,sight:c.sight,ranged:c.ranged,fly:c.fly,tgt:o.tgt||c.tgt,cd:.3,dep:o.dep==null?DEPLOY:o.dep,
  sk:o.noSkills?[]:c.sk.map((s,i)=>({s,cd:[.4,2.2,4][i]})),fin:o.noSkills?null:c.fin,hits:0,stk:0,lastT:0,target:null,face:fwd(sd),
  slowT:0,slow:0,stunT:0,silT:0,stealthT:0,sh:0,shT:0,rageT:0,rageAs:0,hasteT:0,hasteV:0,guardT:0,tauntT:0,tauntBy:null,nextMul:1,frenzy:0,growT:0,
  life:o.life||0,atkA:0,castA:0,mv:0,lastCast:''};S.units.push(u);return u}

// ---------- damage ----------
function edge(src,t){if(!src||!src.c||!t||!t.c||isB(t)||isB(src))return 1;if(src.kind==='hero'&&t.kind==='hero')return 1;const a=src.c.style,d=t.c.style;let m=1;
  if(a==='slasher'&&d==='shooter')m*=1.8;
  if(a==='slasher'&&d==='tank')m*=.4;
  if(a==='shooter'&&d==='tank')m*=1.75;
  if(a==='shooter'&&t.fly&&(t.spd||1)<=1.15)m*=1.4;
  if(a==='swarm'&&d==='tank')m*=1.15;
  if(a==='tank'&&d==='slasher')m*=1.5;
  if(d==='swarm'&&(src.c.atk==='splash'||src.c.spell==='arrows'||src.c.spell==='bomb'||src.c.spell==='fire'))m*=2.6;
  return m}
function hurt(S,src,t,amt,o){if(!t||t.dead||!(amt>0))return 0;o=o||{};amt*=edge(src,t);
  if(isB(t)&&o.skill)amt*=.45;
  if(t.kind==='keep'&&!t.active){t.active=true;S.ev.push({k:'wake',side:t.side})}
  if(t.sh>0){const a=Math.min(t.sh,amt);t.sh-=a;amt-=a}
  if(t.guardT>0&&amt>=t.hp)amt=Math.max(0,t.hp-1);
  t.hp-=amt;if(src&&src.side!=null&&src.side!==t.side)S.stats[src.side].dmg+=amt;
  if(amt>0){t.hitT=S.t;S.ev.push({k:'hit',id:t.id,a:amt,x:t.x,y:t.y,side:t.side,b:isB(t),src:src&&src.id,sk:!!(o.skill||o.spell)})}
  if(t.hp<=0)kill(S,t,src);return amt}
function heal(S,t,a){if(!t||t.dead||isB(t))return;const n=Math.min(t.max-t.hp,a);if(n>0){t.hp+=n;S.ev.push({k:'heal',id:t.id,a:n,x:t.x,y:t.y})}}
function kill(S,t,src){if(t.dead)return;t.dead=true;t.hp=0;fx(S,isB(t)?'fall':'die',t.x,t.y,{r:isB(t)?2.4:1,col:isB(t)?'#c9b48a':t.c?t.c.c1:'#fff',t:isB(t)?1.4:.6});
  S.ev.push({k:'die',id:t.id,x:t.x,y:t.y,side:t.side,b:isB(t),kind:t.kind});
  if(t.kind==='spire'){S.p[1-t.side].crowns++;const kp=S.units.find(u=>u.kind==='keep'&&u.side===t.side);if(kp&&!kp.dead&&!kp.active){kp.active=true;S.ev.push({k:'wake',side:t.side})}}
  if(t.kind==='keep'){S.p[1-t.side].crowns=3;end(S,1-t.side,'keep')}}
function fx(S,k,x,y,o){S.fx.push(Object.assign({k,x,y,t:.5,T:0},o||{}));if(o&&o.t)S.fx[S.fx.length-1].T=o.t;else S.fx[S.fx.length-1].T=.5}
function end(S,win,why){if(S.over)return;S.over=true;S.win=win;S.why=why;S.ev.push({k:'end',win,why})}

// ---------- targeting ----------
const hitsAir=u=>u.ranged||isB(u);
function canHit(u,t){return t&&!t.dead&&t.side!==u.side&&!(t.stealthT>0)&&!(t.dep>0&&t.kind!=='hero'?false:false)&&(!t.fly||hitsAir(u))&&(u.tgt!=='build'||isB(t))}
function foes(S,u,o){o=o||{};const out=[];for(const t of S.units){if(t.dead||t.side===u.side||t.stealthT>0)continue;if(o.noB&&isB(t))continue;if(o.ground&&t.fly)continue;
    const d=dist(t,o.at||u)-t.r;if(d<=(o.r==null?99:o.r))out.push(t)}return out}
function allies(S,u,r){return S.units.filter(t=>!t.dead&&!isB(t)&&t.side===u.side&&dist(t,u)<=r)}
function nearest(u,list){let b=null,bd=1e9;for(const t of list){const d=gap(u,t);if(d<bd){bd=d;b=t}}return b}
function acquire(S,u){
  if(u.tauntT>0&&u.tauntBy&&!u.tauntBy.dead&&canHit(u,u.tauntBy))return u.tauntBy;
  const T=u.target;if(T&&canHit(u,T)&&gap(u,T)<=u.rng+.15)return T;   // keep hitting what is in reach
  let best=null,bd=1e9;
  if(u.tgt!=='build')for(const t of S.units){if(isB(t)||!canHit(u,t))continue;const d=gap(u,t);if(d<u.sight&&d<bd){bd=d;best=t}}
  if(best)return best;
  for(const t of S.units){if(!isB(t)||t.dead||t.side===u.side)continue;const d=pathLen(u,t);if(d<bd){bd=d;best=t}}
  return best}
function pathLen(u,t){if(u.fly||(u.y>RIV)===(t.y>RIV))return dist(u,t);const bx=BR[Math.abs(u.x-BR[0])<Math.abs(u.x-BR[1])?0:1];return Math.hypot(u.x-bx,u.y-RIV)+Math.hypot(t.x-bx,t.y-RIV)}
// where a ground unit should walk next to reach (tx, ty): over the nearest bridge if the river is in the way
function waypoint(u,tx,ty){if(u.fly)return[tx,ty];const inRiv=Math.abs(u.y-RIV)<1.05,side=u.y>RIV,tside=ty>RIV;
  if(!inRiv&&side===tside)return[tx,ty];
  const bx=BR[Math.abs(u.x-BR[0])<Math.abs(u.x-BR[1])?0:1];
  if(!inRiv)return[bx,RIV+(side?.9:-.9)];
  return[bx,RIV+(tside?1.4:-1.4)]}
function keepOutOfRiver(u){if(u.fly||isB(u))return;if(Math.abs(u.y-RIV)<1){const bx=BR[Math.abs(u.x-BR[0])<Math.abs(u.x-BR[1])?0:1];
    if(Math.abs(u.x-bx)>BRW){if(Math.abs(u.x-bx)<BRW+.6)u.x=bx+Math.sign(u.x-bx)*BRW;else u.y=u.y>RIV?RIV+1:RIV-1}}
  u.x=clamp(u.x,.4,W-.4);u.y=clamp(u.y,.4,H-.4)}
function moveTo(u,tx,ty,dt){const[wx,wy]=waypoint(u,tx,ty),dx=wx-u.x,dy=wy-u.y,m=Math.hypot(dx,dy);if(m<.02)return;
  const sp=u.spd*(1+(u.hasteT>0?u.hasteV:0))*(u.slowT>0?1-u.slow:1)*dt,st=Math.min(m,sp);u.x+=dx/m*st;u.y+=dy/m*st;u.mv=.15;if(Math.abs(dx)>.05)u.face=dx>0?1:-1;keepOutOfRiver(u)}

// ---------- attacks ----------
function shoot(S,u,t,fn,o){o=o||{};S.proj.push({x:u.x,y:u.y-(u.fly?.6:.3),t,tx:t.x,ty:t.y,v:o.v||(isB(u)?11:10),fn,col:o.col||(u.c?u.c.c1:u.side===0?'#9fd0ff':'#ff8f8f'),
  big:o.big||0,kind:o.kind||(isB(u)?'tower':u.c?u.c.atk:'shot'),src:u})}
function lineHit(S,u,dx,dy,len,w,f,o){const m=Math.hypot(dx,dy)||1;dx/=m;dy/=m;const out=[];
  for(const t of foes(S,u,{noB:o&&o.noB})){const px=t.x-u.x,py=t.y-u.y,a=px*dx+py*dy;if(a<-.3||a>len+t.r)continue;if(Math.abs(px*dy-py*dx)<=w+t.r){out.push(t);f&&f(t)}}
  fx(S,'line',u.x,u.y,{dx,dy,len,w,col:u.c?u.c.c1:'#fff',t:.35});return out}
function aoe(S,u,x,y,r,amt,f,o){const out=[];for(const t of foes(S,u,{at:{x,y},r,ground:o&&o.ground,noB:o&&o.noB})){hurt(S,u,t,amt,o);f&&!t.dead&&f(t);out.push(t)}return out}
function stun(t,d){if(!t||t.dead||isB(t)||!(d>0))return;t.stunT=Math.max(t.stunT,d)}
function slow(t,v,d){if(!t||t.dead||isB(t)||!(v>0))return;t.slow=Math.max(t.slowT>0?t.slow:0,v);t.slowT=Math.max(t.slowT,d||1.5)}
function bump(u,t,d){if(!t||t.dead||isB(t))return;const m=dist(u,t)||1;t.x+=(t.x-u.x)/m*d;t.y+=(t.y-u.y)/m*d;keepOutOfRiver(t)}
function basic(S,u,t,mul){const c=u.c;let a=u.dmg*mul*u.nextMul*(u.growT>0?1.4:1);u.nextMul=1;
  if(c&&c.atk==='stack'){u.stk=u.lastT===t.id?Math.min(5,u.stk+1):0;u.lastT=t.id;a*=1+.14*u.stk}
  const st=c?c.atk:'melee',col=c?c.c1:'#fff';
  if(u.growT>0&&st!=='cleave3')aoe(S,u,t.x,t.y,1,a*.45,null,{noB:1});
  switch(st){
    case'double':hurt(S,u,t,a*.6);hurt(S,u,t,a*.6);break;
    case'cleave3':hurt(S,u,t,a);for(const o of foes(S,u,{at:t,r:1.1,noB:1,ground:!hitsAir(u)}))if(o!==t)hurt(S,u,o,a*.5);break;
    case'pierce':case'rpierce':{hurt(S,u,t,a);const dx=t.x-u.x,dy=t.y-u.y,m=Math.hypot(dx,dy)||1;
      for(const o of foes(S,u,{noB:1,ground:!hitsAir(u)})){if(o===t)continue;const px=o.x-u.x,py=o.y-u.y,al=(px*dx+py*dy)/m;if(al>0&&al<m+(st==='rpierce'?3:2)&&Math.abs(px*dy-py*dx)/m<.5+o.r)hurt(S,u,o,a*(st==='rpierce'?.8:.6))}break}
    case'bounce':case'chain':{hurt(S,u,t,a);let last=t;const hit=new Set([t]),n=st==='chain'?3:2,f=st==='chain'?.55:.7;
      for(let i=0;i<n;i++){const nx=nearest(last,foes(S,u,{at:last,r:3,noB:1}).filter(o=>!hit.has(o)));if(!nx)break;hit.add(nx);fx(S,'arc',last.x,last.y,{x2:nx.x,y2:nx.y,col,t:.25});hurt(S,u,nx,a*f);last=nx}break}
    case'splash':aoe(S,u,t.x,t.y,1.15,a);fx(S,'boom',t.x,t.y,{r:1.15,col,t:.35});if(t.r>1.15&&!t.dead&&dist(t,t)===0&&foes(S,u,{at:t,r:1.15}).indexOf(t)<0)hurt(S,u,t,a);break;
    case'heal':{hurt(S,u,t,a);const w=allies(S,u,4).filter(o=>o.hp<o.max).sort((x,y)=>x.hp/x.max-y.hp/y.max)[0];if(w){heal(S,w,a*.35);fx(S,'heal',w.x,w.y,{r:.7,t:.4})}break}
    case'lifesteal':hurt(S,u,t,a);heal(S,u,a*.2);break;
    case'frost':hurt(S,u,t,a);slow(t,.3,1.5);break;
    default:hurt(S,u,t,a)}}
function finisher(S,u,t){const F=u.fin,p=F.p||{},b=u.dmg*u.nextMul,col=u.c.c1;u.nextMul=1;fx(S,'fin',u.x,u.y,{r:1,col,t:.45,n:F.n});
  const R=x=>Math.max(.9,(x||100)*K);
  switch(F.kind){
    case'shock':case'heavy':aoe(S,u,t.x,t.y,R(p.r),b*p.m,o=>{stun(o,p.stun);slow(o,p.slow,1.5)});fx(S,'boom',t.x,t.y,{r:R(p.r),col,t:.4});break;
    case'spin':aoe(S,u,u.x,u.y,R(p.r)+u.r,b*p.m,null,{ground:!hitsAir(u)});fx(S,'ring',u.x,u.y,{r:R(p.r)+u.r,col,t:.4});break;
    case'lance':case'rail':{const L=Math.max(u.rng+1.5,(p.len||p.range||240)*K*(F.kind==='rail'?.7:1));lineHit(S,u,t.x-u.x,t.y-u.y,L,Math.max(.35,(p.w||20)*K),o=>{hurt(S,u,o,b*p.m);slow(o,p.slow,1.5)});if(isB(t)&&dist(u,t)>L)hurt(S,u,t,b*p.m);break}
    case'smite':hurt(S,u,t,b*p.m);stun(t,p.stun);fx(S,'boom',t.x,t.y,{r:.8,col,t:.35});break;
    case'crit':hurt(S,u,t,b*p.m);fx(S,'crit',t.x,t.y,{r:.9,col,t:.4});break;
    case'volley':for(let i=0;i<(p.n||2);i++)hurt(S,u,t,b*p.m);break;
    case'chain':{let last=t;const hit=new Set();for(let i=0;i<(p.n||3)&&last;i++){hit.add(last);hurt(S,u,last,b*p.m*(i?.8:1));const nx=nearest(last,foes(S,u,{at:last,r:3.2,noB:1}).filter(o=>!hit.has(o)));if(nx)fx(S,'arc',last.x,last.y,{x2:nx.x,y2:nx.y,col,t:.3});last=nx}break}
    case'drain':heal(S,u,hurt(S,u,t,b*p.m)*(p.heal||.5));break;
    case'frost':hurt(S,u,t,b*p.m);aoe(S,u,t.x,t.y,R(p.r),b*.3,o=>slow(o,p.slow||.5,2),{noB:1});fx(S,'frost',t.x,t.y,{r:R(p.r),t:.4});break;
    case'knock':hurt(S,u,t,b*p.m);bump(u,t,(p.d||120)*K);break;
    case'mend':hurt(S,u,t,b*p.m);for(const a of allies(S,u,3.5))heal(S,a,u.dmg*(p.heal||2)*.4);fx(S,'heal',u.x,u.y,{r:3.5,t:.5});break;
    case'exec':hurt(S,u,t,b*p.m*(isB(t)?1:1+(1-t.hp/t.max)*1.2));break;
    default:hurt(S,u,t,b*(p.m||1.5))}}
function attack(S,u,t){u.hits=(u.hits||0)+1;u.atkA=.28;if(!isB(u)&&Math.abs(t.x-u.x)>.05)u.face=t.x>u.x?1:-1;
  const fin=u.fin&&u.hits%u.fin.every===0;
  const go=()=>{if(u.dead&&!u.ranged)return;if(t.dead||t.stealthT>0)return;if(isB(u))hurt(S,u,t,u.dmg);else if(fin)finisher(S,u,t);else basic(S,u,t,1)};
  if(u.ranged)shoot(S,u,t,go,{big:fin?1:0});else go();
  if(isB(u)){u.cd=u.hit;return}   // towers keep their own steady rhythm (they have no buffs)
  const as=(1+(u.rageT>0?u.rageAs:0)+(u.hasteT>0?u.hasteV*.5:0)+(u.frenzy||0)*.1)*(u.slowT>0?1-u.slow*.5:1);u.cd=u.hit/as}

// ---------- skills ----------
function cluster(S,u,R,o){const list=foes(S,u,{r:R,noB:o&&o.noB}).filter(t=>!isB(t));if(!list.length)return o&&o.b?nearest(u,foes(S,u,{r:R}).filter(isB)):null;
  let best=null,bs=-1;for(const t of list){let s=0;for(const q of list)if(dist(q,t)<1.8)s+=1+(q.max>1400?.5:0);s-=gap(u,t)*.05;if(s>bs){bs=s;best=t}}return best}
function landBy(u,t,side){const m=dist(u,t)||1,dx=(t.x-u.x)/m,dy=(t.y-u.y)/m,s=side||1;u.x=t.x-dx*(t.r+u.r+.1)*s;u.y=t.y-dy*(t.r+u.r+.1)*s;keepOutOfRiver(u)}
function cast(S,u,s){const p=s.p||{},t=s.t,R=Math.max(1.4,Math.min(7,(s.r||0)*K)),col=u.c.c1,b=u.dmg,inReach=u.target&&!u.target.dead&&gap(u,u.target)<=u.rng+.6;
  const near=foes(S,u,{r:u.sight}),nearU=near.filter(o=>!isB(o)),air=p.stun||p.air;
  const done=(x,y,o)=>{u.castA=.45;u.lastCast=s.n;fx(S,'cast',x==null?u.x:x,y==null?u.y:y,Object.assign({r:1,col,n:s.n,t:.9,id:u.id},o||{}));S.ev.push({k:'cast',id:u.id,n:s.n,side:u.side});return true};
  switch(t){
    case'bash':{const o=u.target;if(!o||!canHit(u,o)||gap(u,o)>u.rng+.6)return false;hurt(S,u,o,b*(p.m||1.5),{skill:1});stun(o,p.stun||1);return done(o.x,o.y)}
    case'leap':{const o=cluster(S,u,R,{b:u.tgt==='build'});if(!o||(u.fly?false:gap(u,o)<.6&&!inReach&&false))return false;if(!o)return false;landBy(u,o);
      aoe(S,u,o.x,o.y,Math.max(1.1,(p.r||100)*K),b*(p.m||1.5),q=>stun(q,air),{skill:1});fx(S,'boom',o.x,o.y,{r:Math.max(1.1,(p.r||100)*K),col,t:.5});return done(o.x,o.y)}
    case'dash':{const o=u.tgt==='build'?nearest(u,foes(S,u,{r:R}).filter(isB)):nearest(u,nearU.filter(q=>gap(u,q)<=R&&canHit(u,q)));if(!o||gap(u,o)<.4)return false;
      const x0=u.x,y0=u.y;landBy(u,o);fx(S,'dash',x0,y0,{x2:u.x,y2:u.y,col,t:.35});hurt(S,u,o,b*(p.m||1.2),{skill:1});stun(o,p.stun);return done(o.x,o.y)}
    case'charge':{const o=u.tgt==='build'?nearest(u,foes(S,u,{r:R+2})):nearest(u,near.filter(q=>gap(u,q)<=R+1&&canHit(u,q)));if(!o||gap(u,o)<.8)return false;
      const L=Math.max(2.5,(p.len||220)*K),m=dist(u,o)||1,dx=(o.x-u.x)/m,dy=(o.y-u.y)/m;lineHit(S,u,dx,dy,L,.75,q=>{hurt(S,u,q,b*(p.m||1.2),{skill:1});stun(q,p.air||.4)},{noB:0});
      const x0=u.x,y0=u.y,go=Math.min(L,Math.max(0,m-o.r-u.r));u.x+=dx*go;u.y+=dy*go;keepOutOfRiver(u);fx(S,'dash',x0,y0,{x2:u.x,y2:u.y,col,t:.4});return done()}
    case'pull':{const o=nearest(u,nearU.filter(q=>gap(u,q)<=R&&gap(u,q)>u.rng));if(!o)return false;const x0=o.x,y0=o.y;landBy(o,u);o.x=clamp(o.x,.5,W-.5);
      fx(S,'hook',u.x,u.y,{x2:x0,y2:y0,col,t:.4});hurt(S,u,o,b*(p.m||1.2),{skill:1});stun(o,.5);return done(o.x,o.y)}
    case'line':{const o=u.target&&canHit(u,u.target)&&gap(u,u.target)<=R?u.target:nearest(u,near.filter(q=>gap(u,q)<=R));if(!o)return false;
      lineHit(S,u,o.x-u.x,o.y-u.y,Math.max(2.5,(p.len||240)*K),Math.max(.4,(p.w||20)*K),q=>hurt(S,u,q,b*(p.m||1.4),{skill:1}));if(isB(o))hurt(S,u,o,b*(p.m||1.4),{skill:1});return done()}
    case'execute':{const o=u.target;if(!o||!canHit(u,o)||gap(u,o)>u.rng+.6)return false;if(!isB(o)&&o.hp/o.max>.75&&o.max<2100)return false;
      hurt(S,u,o,b*(p.m||2)*(isB(o)?1:1+(1-o.hp/o.max)*(p.miss||.3)*4),{skill:1});fx(S,'crit',o.x,o.y,{r:1.1,col,t:.5});return done(o.x,o.y)}
    case'stealth':case'clone':{if(!nearU.length&&!(u.target&&gap(u,u.target)<u.rng+2))return false;u.stealthT=Math.min(1.6,p.dur||3);u.nextMul=2;
      if(t==='clone'){const c=spawn(S,u.side,u.c,u.x+.6*u.face,u.y,{kind:'clone',hpm:.35,dmgm:.5,dep:0,noSkills:1,life:p.dur||5});c.r*=.9;c.tgt=u.tgt}return done()}
    case'blink':{const back=nearU.filter(q=>q.ranged&&canHit(u,q)&&dist(u,q)<=7).sort((a,c)=>a.hp-c.hp)[0]||nearest(u,nearU.filter(q=>canHit(u,q)&&gap(u,q)>u.rng+.5&&dist(u,q)<=6));
      if(!back)return false;const x0=u.x,y0=u.y;u.x=back.x+(back.x-u.x)/(dist(u,back)||1)*(back.r+u.r+.1);u.y=back.y+(back.y-u.y)/(dist(u,back)||1)*(back.r+u.r+.1);keepOutOfRiver(u);
      u.target=back;u.nextMul=1.5;fx(S,'blink',x0,y0,{x2:u.x,y2:u.y,col,t:.4});return done()}
    case'roll':{if(!(u.hp<u.max*.6&&nearU.length)&&!(nearU.some(q=>gap(u,q)<1.2)&&u.ranged))return false;const o=nearest(u,nearU),m=dist(u,o)||1;
      u.x+=(u.x-o.x)/m*1.6;u.y+=(u.y-o.y)/m*1.6;keepOutOfRiver(u);u.stealthT=.3;u.nextMul=2;return done()}
    case'bolt':case'windup':{const o=t==='windup'?cluster(S,u,9,{b:1}):(u.target&&canHit(u,u.target)&&gap(u,u.target)<=R?u.target:nearest(u,near.filter(q=>gap(u,q)<=R)));if(!o)return false;
      const big=t==='windup'||p.pierce,fire=()=>{if(big){lineHit(S,u,o.x-u.x,o.y-u.y,Math.max(R,(p.range||400)*K*.7),Math.max(.4,(p.w||16)*K),q=>{hurt(S,u,q,b*(p.m||1.5),{skill:1});stun(q,p.stun);slow(q,p.slow,p.dur||2)});if(isB(o)&&!o.dead)hurt(S,u,o,b*(p.m||1.5)*.5,{skill:1});return}
        shoot(S,u,o,()=>{if(p.boom){aoe(S,u,o.x,o.y,p.boom*K+.4,b*(p.m||1.5),q=>{stun(q,p.stun);slow(q,p.slow,p.dur||2)},{skill:1});fx(S,'boom',o.x,o.y,{r:p.boom*K+.4,col,t:.4})}
          else{hurt(S,u,o,b*(p.m||1.5),{skill:1});stun(o,p.stun);slow(o,p.slow,p.dur||2)}},{v:14,big:2,col,kind:'bolt'})};
      if(t==='windup'){S.delay.push({at:S.t+.8,f:()=>{if(!u.dead)fire()}});fx(S,'charge',u.x,u.y,{r:1,col,t:.8})}else fire();return done()}
    case'fan':case'channel':{const o=cluster(S,u,Math.max(R,(p.range||300)*K),{b:1});if(!o)return false;const dx=o.x-u.x,dy=o.y-u.y,m=Math.hypot(dx,dy)||1,L=Math.max(3,(p.range||300)*K)+1;
      const hitC=()=>{for(const q of foes(S,u,{r:L})){const px=q.x-u.x,py=q.y-u.y,a=(px*dx+py*dy)/m;if(a<0)continue;if(Math.acos(clamp(a/(Math.hypot(px,py)||1),-1,1))<.45)hurt(S,u,q,b*(p.m||.8)*(t==='fan'?1+(p.n||5)*.12:.7),{skill:1})}};
      fx(S,'fan',u.x,u.y,{dx:dx/m,dy:dy/m,len:L,col,t:t==='channel'?(p.dur||2):.4});
      if(t==='channel'){for(let i=0;i<4;i++)S.delay.push({at:S.t+i*(p.dur||2)/4,f:()=>{if(!u.dead&&u.stunT<=0)hitC()}})}else hitC();return done()}
    case'haste':case'rage':case'frenzy':{if(!inReach&&!(t==='haste'&&nearU.length))return false;
      const who=p.ally?allies(S,u,3.5):[u];for(const a of who){if(t==='haste'){a.hasteT=p.dur||4;a.hasteV=p.v||.4}else if(t==='rage'){a.rageT=p.dur||5;a.rageAs=Math.min(.8,p.as||.5)}else{a.frenzy=0;a.frenzyT=p.dur||5}}
      if(p.as)for(const a of who){a.rageT=Math.max(a.rageT,p.dur||4);a.rageAs=Math.max(a.rageAs,p.as)}fx(S,'buff',u.x,u.y,{r:p.ally?3.5:1,col,t:.6});return done()}
    case'heal':case'rewind':{const who=t==='rewind'?[u]:allies(S,u,3.5);if(!who.some(a=>a.hp<a.max*.72))return false;for(const a of who)heal(S,a,a.max*(t==='rewind'?.22:.028*(p.m||2)));
      if(t==='rewind'){u.slowT=0;u.stunT=0}fx(S,'heal',u.x,u.y,{r:t==='rewind'?1:3.5,t:.6});return done()}
    case'shield':case'wall':{if(!nearU.length&&!(u.target&&inReach))return false;const who=(p.ally||t==='wall')?allies(S,u,3.5):[u];
      for(const a of who){a.sh=Math.max(a.sh,a.max*(a===u?.17*(p.m||1.6)/1.6:.1));a.shT=4}fx(S,'shield',u.x,u.y,{r:who.length>1?3.5:1,col,t:.6});return done()}
    case'guardian':{const who=allies(S,u,4);if(!who.some(a=>a.hp<a.max*.45)||!nearU.length)return false;for(const a of who){a.guardT=Math.min(2,p.dur||2);heal(S,a,a.max*.1)}fx(S,'shield',u.x,u.y,{r:4,col,t:.8});return done()}
    case'transform':{if(!inReach)return false;u.growT=Math.min(8,p.dur||8);u.sh=Math.max(u.sh,u.max*.25);u.shT=u.growT;return done()}
    case'taunt':{const r=Math.max(1.8,(p.r||170)*K),list=nearU.filter(q=>dist(u,q)<=r+q.r&&!(q.fly&&!q.ranged));if(list.length<1)return false;
      for(const q of list){q.tauntT=p.dur||1.6;q.tauntBy=u;q.target=u}u.sh=Math.max(u.sh,u.max*.12);u.shT=3;fx(S,'ring',u.x,u.y,{r,col,t:.6});return done()}
    case'nova':case'silence':case'arena':{const r=Math.max(1.5,(p.r||130)*K);if(!nearU.some(q=>dist(u,q)<=r+q.r))return false;
      aoe(S,u,u.x,u.y,r,b*(p.m||1.4),q=>{stun(q,air);slow(q,p.slow||(t==='arena'?.5:0),p.dur||2);if(t==='silence')q.silT=Math.max(q.silT,p.sil||1.5)},{skill:1});fx(S,t==='arena'?'ring':'nova',u.x,u.y,{r,col,t:.5});return done()}
    case'zone':case'trap':{const o=cluster(S,u,R+1,{b:1});if(!o)return false;const r=t==='trap'?1:Math.max(1.3,(p.r||150)*K);
      S.zones.push({x:o.x,y:o.y,r,side:u.side,src:u,dur:t==='trap'?.6:(p.dur||4),T:t==='trap'?.6:(p.dur||4),tick:0,dps:b*(p.m||.7),slow:p.slow||0,stun:t==='trap'?(p.stun||1.1):air?.6:0,once:t==='trap'?b*(p.m||1.4):0,heal:p.heal||0,col});
      return done(o.x,o.y)}
    case'meteor':{const o=cluster(S,u,Math.max(R,6.5),{b:1});if(!o)return false;const x=o.x,y=o.y,r=Math.max(1.3,(p.r||120)*K);fx(S,'mark',x,y,{r,col,t:1.1});
      S.delay.push({at:S.t+1.1,f:()=>{aoe(S,u,x,y,r,b*(p.m||3)*.8,null,{skill:1});fx(S,'boom',x,y,{r,col,t:.6})}});return done(x,y)}
    case'phase':{const list=nearU.filter(q=>canHit(u,q)&&gap(u,q)<=Math.max(R,4)).slice(0,p.n||4);if(!list.length)return false;u.stealthT=.4;
      for(const q of list){fx(S,'dash',u.x,u.y,{x2:q.x,y2:q.y,col,t:.3});hurt(S,u,q,b*(p.m||1.5),{skill:1})}const l=list[list.length-1];landBy(u,l);return done()}
    case'summon':{if(!nearU.length&&!inReach)return false;const pc=Object.assign({},u.c,{key:u.c.key,name:p.pet||'Spirit',r:.36,ranged:p.pet==='spirit',rng:p.pet==='spirit'?4:.9,sk:[],fin:null,spd:1.1});
      spawn(S,u.side,pc,u.x+u.face*.8,u.y+.3,{kind:'pet',hpm:(p.hp||400)*1.3/u.c.hp,dmgm:(p.m||.5),dep:.2,noSkills:1,life:p.dur||12});return done()}
    case'global':{const list=S.units.filter(q=>!q.dead&&!isB(q)&&q.side!==u.side&&!(q.stealthT>0));if(list.length<2)return false;
      for(const q of list.slice(0,6)){fx(S,'bolt',q.x,q.y,{r:.8,col,t:.5});hurt(S,u,q,b*(p.m||2)*.55,{skill:1})}return done()}
    default:{const o=u.target;if(!o||!inReach)return false;hurt(S,u,o,b*(p.m||1.5),{skill:1});return done(o.x,o.y)}}}

// ---------- the step ----------
function step(S,dt){if(S.over)return;S.t+=dt;S.time-=dt;if(S.ev.length>4000)S.ev.splice(0,S.ev.length-2000);
  const ar=aRate(S);for(const P of S.p)P.aether=Math.min(MAXA,P.aether+AREG*ar*dt);
  for(const d of S.delay.slice())if(d.at<=S.t){S.delay.splice(S.delay.indexOf(d),1);d.f()}
  for(const u of S.units){if(u.dead)continue;if(isB(u)){towerStep(S,u,dt);continue}unitStep(S,u,dt);if(S.over)return}
  for(const p of S.proj.slice()){const t=p.t;if(t&&!t.dead){p.tx=t.x;p.ty=t.y}const dx=p.tx-p.x,dy=p.ty-p.y,m=Math.hypot(dx,dy),st=p.v*dt;
    if(m<=st+.2){S.proj.splice(S.proj.indexOf(p),1);if(t&&!t.dead)p.fn()}else{p.x+=dx/m*st;p.y+=dy/m*st}if(S.over)return}
  for(const z of S.zones.slice()){z.dur-=dt;z.tick-=dt;if(z.tick<=0){z.tick=.5;const fake={side:z.side,x:z.x,y:z.y};
      for(const t of foes(S,fake,{r:z.r})){if(z.once){hurt(S,z.src,t,z.once,{skill:1});stun(t,z.stun)}else{hurt(S,z.src,t,z.dps*.5,{skill:1});slow(t,z.slow,1);if(z.stun&&z.dur>z.T-.6)stun(t,z.stun)}}
      if(z.once&&foes(S,fake,{r:z.r}).length)z.dur=0;if(z.heal)for(const a of S.units)if(!a.dead&&!isB(a)&&a.side===z.side&&dist(a,z)<z.r)heal(S,a,a.max*z.heal*.5)}
    if(z.dur<=0)S.zones.splice(S.zones.indexOf(z),1);if(S.over)return}
  separate(S);
  for(const f of S.fx)f.t-=dt;S.fx=S.fx.filter(f=>f.t>0);
  S.units=S.units.filter(u=>!u.dead||isB(u));
  if(S.ot&&S.p[0].crowns!==S.p[1].crowns){end(S,S.p[0].crowns>S.p[1].crowns?0:1,'time');return}   // overtime is sudden death
  if(S.time<=0){const[a,b]=[S.p[0].crowns,S.p[1].crowns];if(a!==b)end(S,a>b?0:1,'time');else if(!S.ot){S.ot=true;S.time=OT;S.ev.push({k:'ot'})}else{const low=sd=>Math.min(...blds(S,sd).map(b=>b.dead?0:b.hp/b.max)),l0=low(0),l1=low(1);
    if(Math.abs(l0-l1)<.005)end(S,-1,'draw');else end(S,l0>l1?0:1,'tiebreak')}}}   // tie after overtime: the side whose weakest tower stands taller wins
function towerStep(S,u,dt){u.cd-=dt;if(u.kind==='keep'&&!u.active)return;
  let t=u.target;if(!t||t.dead||t.stealthT>0||t.side===u.side||dist(u,t)-t.r>u.rng){t=null;let bd=1e9;for(const o of S.units){if(o.dead||isB(o)||o.side===u.side||o.stealthT>0)continue;const d=dist(u,o)-o.r;if(d<=u.rng&&d<bd){bd=d;t=o}}u.target=t}
  if(t&&u.cd<=0){u.cd=u.hit;attack(S,u,t)}}
function unitStep(S,u,dt){
  for(const k of['slowT','stunT','silT','stealthT','shT','rageT','hasteT','guardT','tauntT','growT','atkA','castA','mv','frenzyT'])if(u[k]>0)u[k]-=dt;
  if(u.shT<=0)u.sh=0;if(u.frenzyT<=0)u.frenzy=0;
  if(u.life){u.life-=dt;if(u.life<=0){u.dead=true;fx(S,'die',u.x,u.y,{r:.7,col:u.c.c1,t:.4});return}}
  if(u.dep>0){u.dep-=dt;return}
  if(u.stunT>0)return;
  u.cd-=dt;
  const t=acquire(S,u);u.target=t;
  if(u.silT<=0)for(const k of u.sk){k.cd-=dt;if(k.cd<=0){if(cast(S,u,k.s)){k.cd=k.s.cdc;break}else k.cd=.25}}
  if(u.dead||S.over||!u.target)return;const T=u.target;
  if(u.c&&u.c.atk==='kite'&&!T.ranged&&!isB(T)&&gap(u,T)<Math.min(u.rng-.2,2.8)){
    const dx=u.x-T.x,dy=u.y-T.y,m=Math.hypot(dx,dy)||1;moveTo(u,u.x+dx/m*3,u.y+dy/m*3,dt);
    if(u.cd<=0&&gap(u,T)<=u.rng){attack(S,u,T);if(u.frenzyT>0)u.frenzy=Math.min(8,u.frenzy+1)}
    return}
  if(gap(u,T)<=u.rng){if(u.cd<=0){attack(S,u,T);if(u.frenzyT>0)u.frenzy=Math.min(8,u.frenzy+1)}}
  else moveTo(u,T.x,T.y,dt)}
function separate(S){const L=S.units;for(let i=0;i<L.length;i++){const a=L[i];if(a.dead)continue;for(let j=i+1;j<L.length;j++){const b=L[j];if(b.dead||a.fly!==b.fly&&!isB(a)&&!isB(b))continue;
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.001,ov=a.r+b.r-d;if(ov<=0)continue;
  if(isB(a)&&isB(b))continue;if(isB(a)||b.fly&&isB(a)){if(b.fly)continue;b.x+=dx/d*ov;b.y+=dy/d*ov;keepOutOfRiver(b)}else if(isB(b)){if(a.fly)continue;a.x-=dx/d*ov;a.y-=dy/d*ov;keepOutOfRiver(a)}
  else{const wa=b.max/(a.max+b.max);a.x-=dx/d*ov*wa*.5;a.y-=dy/d*ov*wa*.5;b.x+=dx/d*ov*(1-wa)*.5;b.y+=dy/d*ov*(1-wa)*.5;keepOutOfRiver(a);keepOutOfRiver(b)}}}}

// ---------- the AI opponent ----------
// levels: easy (slow, random placement), normal, hard (quick, counters what you play, stacks pushes behind a tank)
const AIL={easy:{think:2.2,push:10,smart:0,see:2},normal:{think:1,push:8.5,smart:1,see:3.5},hard:{think:.55,push:8,smart:2,see:4.5}};
function setAI(S,sd,level){S.ai[sd]=Object.assign({level,t:1.5+S.rand(),lane:S.rand()<.5?0:1},AIL[level]||AIL.normal)}
const isSplash=c=>['cleave3','splash','bounce','chain','pierce','rpierce'].includes(c.atk)||c.sk.some(s=>['nova','zone','meteor','fan','channel','silence','arena'].includes(s.t));
// what a spell would be worth at (x, y): the health it would take off enemy troops, counting the role edge
// (Freeze counts the damage the frozen troops would have dealt while frozen)
function spellValue(S,sd,c,x,y){if(!SPELL[c.spell])return 0;const Z=spellStats(c);let v=0;
  for(const t of S.units){if(t.dead||t.side===sd||isB(t))continue;if(dist(t,{x,y})>Z.r+(t.r||0))continue;
    if(c.spell==='freeze')v+=t.dmg/(t.hit||1)*Z.stun*1.5+Math.min(t.hp,Z.dmg);else v+=Math.min(t.hp,Z.dmg*edge({c,side:sd},t))}
  return v}
function bestSpellSpot(S,sd,c,threats){let best=null,bv=0;for(const t of threats){const v=spellValue(S,sd,c,t.x,t.y);if(v>bv){bv=v;best=[t.x,t.y]}}return best&&{x:best[0],y:best[1],v:bv}}
function aiStep(S,sd,dt){const A=S.ai[sd];if(!A||S.over)return;A.t-=dt;if(A.t>0)return;A.t=A.think*(.75+S.rand()*.5);
  const P=S.p[sd],f=fwd(sd),homeY=sd===0?H:0,hand=P.hand.map((k,i)=>({c:card(k),i})).filter(x=>x.c&&x.c.cost<=P.aether);if(!hand.length)return;
  const myB=blds(S,sd),spireY=homeY+f*6.5;
  const threats=S.units.filter(u=>!u.dead&&!isB(u)&&u.side!==sd&&(mine(sd,u.y)||Math.abs(u.y-RIV)<A.see));
  const put=(x,y)=>{x=clamp(x,.8,W-.8);y=sd===0?clamp(y,RIV+1.1,H-.8):clamp(y,.8,RIV-1.1);for(let k=0;k<6&&!canDeploy(S,sd,x,y);k++){x+=(S.rand()-.5)*1.5;y+=(S.rand()-.5)*1.5;x=clamp(x,.8,W-.8)}return[x,y]};
  if(threats.length){const power=threats.reduce((s,u)=>s+u.hp*(u.dmg/100),0),cx=threats.reduce((s,u)=>s+u.x,0)/threats.length,cy=threats.reduce((s,u)=>s+u.y,0)/threats.length;
    const def=S.units.filter(u=>!u.dead&&!isB(u)&&u.side===sd&&Math.hypot(u.x-cx,u.y-cy)<5).reduce((s,u)=>s+u.hp*(u.dmg/100),0);
    const hitMe=threats.some(u=>u.target&&isB(u.target)&&u.target.side===sd);
    if(def<power*(A.smart?1.15:.8)||hitMe&&def<power*1.6){const fly=threats.some(u=>u.fly),many=threats.length>=3,heavy=threats.some(u=>u.max>=2100);
      let pick=null,bs=-1e9;for(const x of hand){const c=x.c;let s=A.smart?0:S.rand()*3;
        if(c.spell){const at=bestSpellSpot(S,sd,c,threats);if(!at||at.v<c.cost*(A.smart?190:120))continue;
          if(c.spell==='freeze'&&!(at.v>=c.cost*260&&myB.some(b=>!b.dead&&(b.active||b.kind==='spire')&&dist(b,at)<=b.rng)))continue;   // freeze only holds a push under my own tower
          if(A.smart)s+=Math.min(4,at.v/(c.cost*190)*1.5)}
        if(A.smart){if(fly&&!c.ranged)s-=6;if(many&&isSplash(c))s+=3;if(heavy&&(c.role==='Assassin'||c.sk.some(q=>q.t==='execute')))s+=3;if(c.tgt==='build')s-=8;s-=c.cost*.6;if(c.ranged)s+=1;
          const st=threats.map(u=>u.c&&u.c.style).filter(Boolean);
          if(st.includes('shooter')&&c.style==='slasher')s+=2.4;if(st.includes('tank')&&(c.style==='shooter'||c.style==='swarm'))s+=2.4;
          if(st.includes('swarm')&&(c.atk==='splash'||c.spell))s+=2.6;if(st.includes('slasher')&&c.style==='tank')s+=2.2}
        else if(c.tgt==='build')s-=4;if(s>bs){bs=s;pick=x}}
      if(pick&&bs>-5&&pick.c.spell){const at=bestSpellSpot(S,sd,pick.c,threats);if(at&&play(S,sd,pick.i,at.x+(A.smart?0:(S.rand()-.5)*1.5),at.y))return}   // a spell lands where it hits most
      else if(pick&&bs>-5){const c=pick.c;let x,y;
        if(!A.smart){x=cx+(S.rand()-.5)*4;y=cy-f*(2+S.rand()*3)}
        else if(c.ranged){x=cx<W/2?BR[0]+(cx<BR[0]?-.4:.9):BR[1]+(cx>BR[1]?.4:-.9);y=spireY-f*1.8}
        else{x=cx;y=Math.abs(cy-spireY)<3?cy-f*1.2:cy-f*2.6}
        [x,y]=put(x,y);if(play(S,sd,pick.i,x,y))return}
      if(A.smart&&threats.some(u=>mine(sd,u.y)))return}}   // keep the Aether for defence
  // freeze an enemy tower that my troops are already hitting
  if(A.smart){const fz=hand.find(x=>x.c.spell==='freeze');if(fz){const at=S.units.filter(u=>!u.dead&&!isB(u)&&u.side===sd&&u.target&&isB(u.target)&&!u.target.dead&&gap(u,u.target)<=u.rng+.2);
    const tw=at[0]&&at[0].target,load=at.reduce((s,u)=>s+u.hp,0);if(tw&&!(A.frzT>S.t)&&P.aether>=5&&load>=2000&&tw.hp>tw.max*.2&&play(S,sd,fz.i,tw.x,tw.y)){A.frzT=S.t+12;return}}}
  // support a friendly tank that is walking in
  const tank=S.units.find(u=>!u.dead&&!isB(u)&&u.side===sd&&(u.c.role==='Tank'||u.tgt==='build')&&u.kind==='hero');
  if(tank&&A.smart&&P.aether>=4){const sup=hand.filter(x=>x.c.ranged).sort((a,b)=>b.c.cost-a.c.cost)[0];if(sup&&S.rand()<.7){const[x,y]=put(tank.x,tank.y-f*2);if(play(S,sd,sup.i,x,y))return}}
  // a pocket after an enemy spire falls
  if(A.smart>1&&P.aether>=6){for(const lane of[0,1]){const sp=S.units.find(u=>u.kind==='spire'&&u.side!==sd&&u.lane===lane);if(sp&&sp.dead){const x=hand.filter(h=>!h.c.spell).sort((a,b)=>b.c.cost-a.c.cost)[0];
      const px=lane?W-3:3,py=RIV+f*3.5;if(x&&canDeploy(S,sd,px,py)&&play(S,sd,x.i,px,py))return}}}
  if(P.aether>=A.push||P.aether>=MAXA-.05){const lane=A.lane;A.lane=S.rand()<.35?1-A.lane:A.lane;const tk=hand.find(x=>x.c.role==='Tank'||x.c.tgt==='build');
    const lx=BR[lane];let x,y;const pick=tk||hand.filter(h=>!h.c.spell).sort((a,b)=>b.c.cost-a.c.cost)[0];if(!pick)return;   // spells are kept for defence
    if(tk&&A.smart){x=lx+(lane?-1.5:1.5);y=homeY+f*1.5}else{x=lx+(S.rand()-.5)*2;y=RIV-f*(2+S.rand()*3)}
    [x,y]=put(x,y);play(S,sd,pick.i,x,y)}}

// run a whole match quickly (tests and the balance check): both sides played by the AI
function simulate(o){const S=create(Object.assign({ai:['normal','normal']},o||{}));const dt=1/30,max=(MATCH+OT+5)*30;
  for(let i=0;i<max&&!S.over;i++){aiStep(S,0,dt);aiStep(S,1,dt);step(S,dt);S.ev.length=0}return S}
// hand the events since the last call to the caller (sounds, numbers, banners) and forget them
function drain(S){const e=S.ev;S.ev=[];return e}

// a ready-made deck of 8 (the same mix the AI builds), for a first-time player
function deckFor(level,seed){return aiDeck({rand:mulberry(seed||(Math.random()*1e9|0))},level||'normal')}
// a Clash-style first deck: cheap troops, a beast, a guardian, a hero, a spell, and the Colossus
function showcase(){return['squad','horde','swords','archers','golem','arrows','gstone','warden']}
// equal-elixir scrap with towers removed: 0 if A has more health left, 1 if B does
function duel(keyA,keyB,seed){const A=card(keyA),B=card(keyB),lcm=(x,y)=>{let a=x,b=y;while(b){const t=b;b=a%b;a=t}return x*y/a};
  const e=lcm(A.cost,B.cost),nA=e/A.cost,nB=e/B.cost;
  if(A.spell||B.spell){const spell=A.spell?A:B,swarm=A.spell?B:A,sdSpell=A.spell?0:1;
    const S=create({seed:seed||1,decks:[Array(8).fill('warden'),Array(8).fill('warden')]});S.units=[];
    const n=e/swarm.cost;for(let i=0;i<n;i++)deployAt(S,1-sdSpell,swarm,9,20,{dep:0,noSkills:true,kind:'troop'});
    const start=S.units.reduce((s,u)=>s+u.max,0);
    for(let i=0;i<e/spell.cost;i++)castSpell(S,sdSpell,spell,9,20);
    for(let i=0;i<30;i++)step(S,1/30);
    const left=S.units.filter(u=>!u.dead).reduce((s,u)=>s+u.hp,0)/Math.max(1,start);
    const spellWins=left<.45;return{a:sdSpell===0?1-left:left,b:sdSpell===1?1-left:left,fa:sdSpell===0?1-left:left,fb:sdSpell===1?1-left:left,win:spellWins?(A.spell?0:1):(A.spell?1:0),elixir:e,nA,nB,left}}
  const S=create({seed:seed||1,decks:[Array(8).fill('warden'),Array(8).fill('warden')]});S.units=[];
  const gapY=(A.style==='shooter'||B.style==='shooter')?4.4:2.2;
  const drop=(sd,c,n,y)=>{const sp=c.style==='shooter'?2.3:1.15;for(let i=0;i<n;i++){const x=9+(i-(n-1)/2)*sp;deployAt(S,sd,c,x,y,{dep:0,noSkills:true,kind:'troop'})}};
  drop(0,A,nA,24);drop(1,B,nB,24-gapY);
  const start=sd=>S.units.filter(u=>!isB(u)&&u.side===sd).reduce((s,u)=>s+(u.max||u.hp),0);
  const sA=start(0),sB=start(1);
  for(let i=0;i<30*36;i++){step(S,1/30);const live=sd=>S.units.some(u=>!u.dead&&!isB(u)&&u.side===sd);if(!live(0)||!live(1))break}
  const hp=sd=>S.units.filter(u=>!u.dead&&!isB(u)&&u.side===sd).reduce((s,u)=>s+u.hp,0);const a=hp(0),b=hp(1);
  const fa=sA?a/sA:0,fb=sB?b/sB:0;
  return{a,b,fa,fb,win:Math.abs(fa-fb)<.04?-1:fa>fb?0:1,elixir:e,nA,nB}}

// ---------- campaign: stages, unlocks, chests, card levels, saved decks ----------
const STARTER=['swords','squad','archers','wolf','golem','arrows','warden'];
const CHAPTERS=['River Kingdom','Seal Wilds','Colossus Crown'];
const CHEST_ODDS='15% the next locked card, 55% a copy of a card you own, 30% that copy plus extra gold';
const UNLOCK_ORDER='freeze,ram,raptor,sentinel,bomb,gflame,gstone,horde,bonk,wyrm,wisp,gfrost,gstorm,drakelet,gshadow,fireball,titan,bastion,grumhorn,tidewall,lancer,brakka,vael,kaida,jiro,reaver,nyx,kestrel,vesper,mystic,pyra,isolde,volt,zephra,ranger,rook,sable,talon,lumen,bramble,chime,korrgan,dhoruk,emberhide,mortis,torva,ashkar,ironhoof,liang,sevra,kagero,kitsu,ixa,corvin,morwen,selune,tempra,sumi,rani,atalan,pip,yara,oru,wren,aurel,coppel,colossus'.split(',');
const STAGE_META=[
  ['River Gate','A quiet ford'],['Mill Ford','The wheel still turns'],['Wolf Track','Dens beside the lane'],['Pine Bend','The road narrows'],['Banner Field','Flags over the grass'],
  ['Stone Steps','The climb begins'],['Archer Ridge','Shots from the hill'],['Market Rush','Coin and steel'],['Gatehouse','The first wall'],['Stone Guardian','A seal wakes'],
  ['Seal Path','Old stones, new cold'],['Frost Camp','The river skins over'],['Storm Stones','Lightning on the seals'],['Shadow Cut','Something moves off the road'],['Drake Nest','Wings in the pines'],
  ['Spell Yard','The air cracks'],['Twin Bridges','Both spans are watched'],['Titan Foot','The ground is not empty'],['Hero\'s Rest','Named blades wait'],['Seal Lord','The wild\'s champion'],
  ['Gold Road','The mountain answers'],['Crown Wall','Banners of the keep'],['Ember March','The stone is hot'],['Night Market','Torches, not sun'],['Falcon Tower','The high shot'],
  ['Red Keep','Their crown is close'],['White Spire','One tower still stands'],['Last Bridge','Nothing behind you'],['Giant\'s Step','The lane shakes'],['The Colossus','One last keep']
];
const DECK_POOL=['swords','archers','squad','wolf','golem','arrows','warden','brute','freeze','ram','raptor','sentinel','bomb','gflame','gstone','horde','bonk','wyrm','wisp','gfrost','gstorm','drakelet','gshadow','fireball','titan','lancer','reaver','pyra','colossus'];
function stageDeck(id){const n=Math.min(DECK_POOL.length,8+Math.floor((id-1)/3));const slice=DECK_POOL.slice(Math.max(0,n-8),n);while(slice.length<8)slice.push(DECK_POOL[slice.length%DECK_POOL.length]);return slice.slice(0,8)}
const CH_THEMES=[
  ['sand','wood','stone','sand','wood','stone','sand','wood','stone','fire'],
  ['seal','storm','night','stone','seal','storm','night','stone','seal','storm'],
  ['gold','fire','stone','gold','night','wood','gold','fire','stone','gold']];
function stageTheme(id){const row=CH_THEMES[Math.floor((id-1)/10)]||CH_THEMES[0];return row[(id-1)%10]}
function stageUnlocks(){const queue=['brute'].concat(UNLOCK_ORDER.filter(k=>k!=='colossus'&&k!=='brute'));const out=[];
  for(let id=1;id<=30;id++)out.push(id===30?['colossus']:[queue[id-1]].filter(Boolean));return out}
function makeStages(){const rewards=stageUnlocks(),out=[];for(let id=1;id<=30;id++){const meta=STAGE_META[id-1];
  out.push({id,n:meta[0],place:meta[1],chapter:CHAPTERS[Math.floor((id-1)/10)],ai:id<10?'easy':id<20?'normal':'hard',lv:1+Math.floor((id-1)/4),tower:+(1+(id-1)*0.02).toFixed(3),boss:id%10===0?1:0,power:id,theme:stageTheme(id),deck:stageDeck(id),unlock:rewards[id-1]})}
  return out}
const STAGES=makeStages();
function campBlank(){const levels={};for(const k of STARTER)levels[k]=1;return{gold:120,stars:{},cleared:[],unlocked:STARTER.slice(),levels,copies:{},chests:0,decks:[STARTER.slice()],deckI:0,v:1}}
function deckCap(p){return Math.min(8,Math.max(1,(p.unlocked||[]).length))}
function campLoad(raw){const b=campBlank();if(!raw||typeof raw!=='object')return b;
  const p=Object.assign(b,raw);const listed=Array.isArray(raw.unlocked)?raw.unlocked.filter(k=>card(k)):[];
  p.unlocked=[...new Set(listed.length?listed:STARTER.slice())];
  if(p.unlocked.length<STARTER.length)for(const k of STARTER)if(p.unlocked.length<STARTER.length&&!p.unlocked.includes(k))p.unlocked.push(k);
  p.levels=Object.assign({},b.levels,p.levels||{});for(const k of p.unlocked)if(!p.levels[k])p.levels[k]=1;
  p.copies=p.copies||{};p.stars=p.stars||{};p.decks=Array.isArray(p.decks)&&p.decks.length?p.decks:[p.unlocked.slice(0,deckCap(p))];
  p.decks=p.decks.slice(0,3).map(d=>fixOwned(p,d));p.deckI=Math.max(0,Math.min(p.decks.length-1,p.deckI|0));return p}
function campSave(p){return JSON.parse(JSON.stringify({gold:p.gold,stars:p.stars,cleared:p.cleared,unlocked:p.unlocked,levels:p.levels,copies:p.copies,chests:p.chests,decks:p.decks,deckI:p.deckI,v:1}))}
function fixOwned(p,d){const cap=deckCap(p),out=[];for(const k of d||[])if(p.unlocked.includes(k)&&card(k)&&!out.includes(k))out.push(k);for(const k of p.unlocked)if(out.length<cap&&!out.includes(k))out.push(k);return out.slice(0,cap)}
function syncDecks(p){if(Array.isArray(p.decks))p.decks=p.decks.map(d=>fixOwned(p,d))}
function stageBy(id){return STAGES.find(s=>s.id===id)||null}
function stageOpen(p,id){if(id<=1)return true;return (p.stars[id-1]||0)>=1}
function stagePower(id){const s=stageBy(id);return s?s.power:0}
function activeDeck(p){return (p.decks[p.deckI]||STARTER).slice()}
function campAvg(keys){const a=(keys||[]).map(card).filter(Boolean);return a.length?+(a.reduce((s,c)=>s+c.cost,0)/a.length).toFixed(2):0}
function campSetDeck(p,i,keys){if(!p.decks[i])return false;const d=fixOwned(p,keys);if(d.length<deckCap(p))return false;p.decks[i]=d;return true}
function campAddDeck(p){if(p.decks.length>=3)return false;p.decks.push(activeDeck(p).slice());p.deckI=p.decks.length-1;return true}
function howToUnlock(k){if(STARTER.includes(k))return 'Starter deck';for(const s of STAGES)if(s.unlock.includes(k))return 'Clear stage '+s.id+' · '+s.n+', or a 15% chest pull';return card(k)?'Chest pull: '+CHEST_ODDS:'Not in this campaign'}
function nextLocked(p){for(const s of STAGES)for(const k of s.unlock)if(card(k)&&!p.unlocked.includes(k))return k;
  const staged=new Set(STARTER);for(const s of STAGES)for(const k of s.unlock)staged.add(k);
  for(const c of pool())if(!p.unlocked.includes(c.key)&&!staged.has(c.key))return c.key;return null}
function resultActions(p,id,win){const n=(id|0)+1,next=win&&stageBy(n)&&stageOpen(p,n)?n:0;
  if(win)return{primary:next?'next':'map',next,replay:id,retry:0,map:1};return{primary:'retry',next:0,replay:0,retry:id,map:1}}
function campAward(p,id,res){const st=stageBy(id);if(!st||!res||!res.win)return{stars:p.stars[id]||0,gold:0,unlocks:[],chest:0};
  let stars=1;if((res.crowns||0)>=2)stars++;if((res.time||0)>60)stars++;stars=Math.min(3,stars);
  const prev=p.stars[id]||0;p.stars[id]=Math.max(prev,stars);if(!p.cleared.includes(id))p.cleared.push(id);
  const gold=40+id*15+(stars-prev>0?stars*10:0);p.gold+=gold;const unlocks=[];
  if(prev<1)for(const k of st.unlock)if(card(k)&&!p.unlocked.includes(k)){p.unlocked.push(k);p.levels[k]=1;p.copies[k]=p.copies[k]||0;unlocks.push(k)}
  if(unlocks.length)syncDecks(p);
  let chest=0;if(stars>prev){p.chests++;chest=1}return{stars:p.stars[id],gold,unlocks,chest}}
function campChest(p,seed){if(!(p.chests>0))return null;p.chests--;const rng=mulberry((seed||1)*997);
  const roll=rng(),next=nextLocked(p);let gold=30+Math.floor(rng()*40),give,fresh=false;
  if(roll<0.15&&next){give=next;gold+=10}
  else{give=p.unlocked[rng()*p.unlocked.length|0];if(roll>=0.70)gold+=25}
  p.gold+=gold;
  if(!p.unlocked.includes(give)){p.unlocked.push(give);p.levels[give]=1;fresh=true;syncDecks(p)}else p.copies[give]=(p.copies[give]||0)+1;
  return{gold,card:give,fresh,copies:p.copies[give]||0,odds:CHEST_ODDS}}
function upgradeCost(lv){return 40*Math.max(1,lv||1)}
function campUpgrade(p,key){const lv=p.levels[key]||0;if(!p.unlocked.includes(key)||lv<1||lv>=5)return false;if((p.copies[key]||0)<1)return false;const cost=upgradeCost(lv);if(p.gold<cost)return false;p.gold-=cost;p.copies[key]--;p.levels[key]=lv+1;return true}
function stageMatch(id,camp,seed){const st=stageBy(id),p=camp||campBlank();const S=create({seed:seed||id,decks:[activeDeck(p),st.deck],ai:[null,st.ai],keepDeck:[true,false]});
  S.stage=id;S.theme=st.theme||'sand';S.sideLv=[1,st.lv];S.cardLv=[{},{}];for(const k of p.unlocked)S.cardLv[0][k]=p.levels[k]||1;
  const mul=st.tower||1;for(const u of S.units)if(isB(u)&&u.side===1){u.max=Math.round(u.max*mul);u.hp=u.max}return S}

return{W,H,RIV,BR,BRW,MATCH,OT,MAXA,AREG,ROLES,TWEAK,BUILD,STYLES,BEAM,POWER,SPD,SPELL,SPELL_B,CAL,TUNE,aRate,speedClass,powerClass,powerTarget,deployAtX:deployAt,castSpellX:castSpell,cards,pool,card,refresh,create,deckFor,showcase,play,step,drain,canDeploy,aiStep,setAI,simulate,duel,isB,mine,fwd,hurt,spawn,cast,
  STARTER,STAGES,CHAPTERS,CHEST_ODDS,campBlank,campLoad,campSave,stageOpen,stagePower,stageBy,activeDeck,campAvg,campSetDeck,campAddDeck,howToUnlock,campAward,campChest,upgradeCost,campUpgrade,stageMatch,resultActions,deckCap,
  _test:{acquire,waypoint,canHit,foes}}})();
if(typeof window!=='undefined')window.CB=CB;
