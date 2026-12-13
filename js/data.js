// ===== Ascent Arena — game data: roles, 25 heroes, items, monsters, map =====
// Every hero starts at move 20 (HERO_SPD) and gains speed with level, up to SPD_CAP.
// Minions still use BASE_SPD. Short strike range (under MELEE_LINE) raises attack speed and power.
// See strikeStats() in engine.js for the formulas. Growth itself is growth() in engine.js.
const ROLE={
  Tank:     {c:'#5b9bff',hp:600,dmg:12,sh:50,as:.55,rng:88, g:{hp:62,spd:2.9,as:.021,dmg:2.6,sh:14}},
  Fighter:  {c:'#ff8f4d',hp:520,dmg:15,sh:28,as:.55,rng:96, g:{hp:50,spd:3.8,as:.036,dmg:4.2,sh:9}},
  Assassin: {c:'#b673ff',hp:450,dmg:16,sh:16,as:.55,rng:82, g:{hp:40,spd:5.2,as:.05, dmg:4.6,sh:5}},
  Mage:     {c:'#ff5fae',hp:420,dmg:17,sh:20,as:.55,rng:180,g:{hp:38,spd:3.1,as:.024,dmg:5.6,sh:7}},
  Marksman: {c:'#ffd24d',hp:400,dmg:14,sh:14,as:.55,rng:215,g:{hp:36,spd:3.6,as:.055,dmg:4.2,sh:5}},
  Support:  {c:'#4fe0b0',hp:480,dmg:12,sh:30,as:.55,rng:170,g:{hp:46,spd:3.3,as:.026,dmg:3.2,sh:10}}
};
const BASE_SPD=25, HERO_SPD=20, SPD_CAP=48, SPD_K=26/(5.2*21), MELEE_LINE=140, TP={spd:5,as:.04,dmg:4,sh:15}, MAXLV=15;
const ATKD={melee:'Clean, heavy single strikes.',cleave3:'Broad sweeping strikes that clip enemies beside the target.',double:'Every attack strikes twice.',pierce:'Thrusts pierce every enemy in a line.',bounce:'Orbs bounce to 2 more enemies.',chain:'Lightning chains to 3 more enemies.',kite:'Shoots while moving.',splash:'Attacks explode on impact.',heal:'Attacks also heal the weakest nearby ally.',lifesteal:'Heals for 20% of attack damage.',stack:'Each hit on the same target hits harder, up to 5 stacks.',frost:'Attacks chill, slowing the target 20%.',rpierce:'Bolts punch through every enemy in their path.'};
const SKD={
  bash:p=>`Strike the nearest foe and stun ${p.stun}s`,
  shield:p=>p.ally?'Shield yourself and nearby allies':`Your shield surges to ${Math.round((p.m||1.6)*100)}%`,
  nova:p=>'Blast everything around you'+(p.stun?`, stun ${p.stun}s`:'')+(p.slow?`, slow ${Math.round(p.slow*100)}%`:''),
  leap:p=>'Leap onto a target and slam the area'+(p.stun?`, stun ${p.stun}s`:''),
  zone:p=>`Leave a field that burns for ${p.dur}s`+(p.slow?' and slows':''),
  dash:p=>'Dash at a target and strike'+(p.stun?`, stun ${p.stun}s`:''),
  charge:()=>'Charge through every enemy in a line',
  rage:p=>`+${Math.round(p.as*100)}% attack speed for ${p.dur}s`,
  pull:()=>'Hook the first enemy hit and drag them to you',
  heal:p=>'Heal yourself and nearby allies',
  line:()=>'A long strike that pierces a whole line',
  execute:()=>'Heavy hit that grows with the target’s missing health',
  blink:()=>'Teleport a short distance',
  roll:()=>'Roll away; your next attack deals double',
  stealth:p=>`Vanish for ${p.dur}s; your next hit deals double`,
  fan:p=>`Fire ${p.n} projectiles in a fan`,
  bolt:p=>(p.boom?'Exploding bolt':p.pierce?'Piercing shot':'Skillshot')+(p.stun?`, stuns ${p.stun}s`:'')+(p.slow?', slows':''),
  meteor:()=>'Mark an area, then strike it hard after a delay',
  haste:p=>`Speed up ${p.ally?'you and nearby allies':'yourself'} for ${p.dur}s`
};
const HEROES={};
function hero(key,name,role,c1,c2,look,atk,sk,lore,mod){HEROES[key]=Object.assign({key,name,role,c1,c2,look,atk,lore,sprite:null,
  sk:sk.map(([n,t,cd,r,p],i)=>({n,t,cd,r,p:p||{},lv:[1,3,6][i],d:SKD[t](p||{})}))},mod||{})}
// key, name, role, main colour, dark colour, look {helm,wpn,skin}, attack style, skills [name,type,cooldown,range,params], lore, overrides
hero('warden','Warden','Tank','#9cc2ff','#223a6e',{helm:'visor',wpn:'shield'},'cleave3',[['Shield Bash','bash',6,95,{m:1.5,stun:1}],['Bulwark','shield',14,0,{m:1.7}],['Earthquake','nova',30,160,{m:2.8,r:170,slow:.5,dur:2.5}]],'A wall of iron sworn to the first gate.');
hero('bastion','Bastion','Tank','#c9b48a','#4a3b26',{helm:'dome',wpn:'hammer'},'splash',[['Skyfall','leap',9,240,{m:1.4,r:110,stun:.7}],['Stoneskin','shield',14,0,{m:1.8}],['Fault Line','zone',28,200,{m:.7,r:150,dur:4,slow:.35}]],'Carved from the mountain that buried his village.',{rng:92});
hero('grumhorn','Grumhorn','Tank','#e07b5a','#4d2017',{helm:'horns',wpn:'axe',skin:'#8a5a44'},'melee',[['Gore Charge','dash',8,260,{m:1.2,stun:.8}],['War Roar','nova',11,130,{m:1.1,r:130,slow:.4,dur:2}],['Bloodrage','rage',26,0,{as:.6,dur:6}]],'A minotaur who counts victories in broken horns.');
hero('tidewall','Tidewall','Tank','#5fd6e8','#12405a',{helm:'fin',wpn:'trident',skin:'#5b9fb5'},'pierce',[['Riptide Hook','pull',10,420,{m:1.3}],['Tidal Mend','heal',14,0,{m:2.2}],['Leviathan Crash','nova',30,170,{m:2.4,r:180,stun:1.2}]],'The sea sent her ashore to hold the line.',{rng:115});
hero('lancer','Lancer','Fighter','#5fd3c4','#123f3d',{helm:'crest',wpn:'spear'},'pierce',[['Charge','charge',8,220,{m:1.3,len:200}],['Sweep','nova',9,120,{m:1.4,r:130,slow:.3,dur:1.5}],['Dragon Lance','bolt',24,480,{m:3,pierce:1,v:800,range:560,w:18}]],'Trained by dragons, banished by kings.',{rng:130});
hero('brakka','Brakka','Fighter','#ff6a4d','#4a1510',{helm:'mohawk',wpn:'axe',skin:'#c98e6a'},'lifesteal',[['Skull Splitter','leap',8,220,{m:1.5,r:90}],['Berserk','rage',16,0,{as:.5,dur:5}],['Headsman','execute',22,120,{m:2,miss:.3}]],'The arena’s champion for nine winters running.');
hero('vael','Vael','Fighter','#ffe08a','#5a4214',{helm:'crown',wpn:'sword'},'cleave3',[['Lunge','dash',7,200,{m:1.3}],['Aegis','shield',15,0,{m:1.5}],['Radiant Cleave','line',22,380,{m:3,len:380,w:26}]],'Heir to a fallen sun-throne.');
hero('kaida','Kaida','Fighter','#ff9ec4','#5a1a38',{helm:'band',wpn:'fists'},'double',[['Flash Step','dash',6,200,{m:1.1}],['Rising Kick','nova',10,95,{m:1.4,r:95,stun:.6}],['Hundred Fists','rage',24,0,{as:1,dur:4}]],'Never lost a fight she started. Starts all of them.',{rng:80});
hero('jiro','Jiro','Fighter','#d8e2f0','#2b3242',{helm:'topknot',wpn:'katana'},'stack',[['Wind Cut','line',7,240,{m:1.4,len:240,w:18}],['Sidestep','roll',9,140,{}],['Iaido','execute',22,130,{m:2.2,miss:.25}]],'A wandering blade with one unpaid debt.');
hero('reaver','Reaver','Assassin','#ffb36b','#4b2a10',{helm:'hood',wpn:'daggers'},'double',[['Lunge','dash',6,190,{m:1.4}],['Whirl','nova',8,90,{m:1.5,r:95}],['Execute','execute',22,120,{m:2,miss:.3}]],'Hunts only those who flee.');
hero('nyx','Nyx','Assassin','#9a7cff','#1e1440',{helm:'hood',wpn:'daggers',skin:'#b9a6d8'},'stack',[['Fade','stealth',14,0,{dur:3}],['Shadow Step','blink',8,220,{d:220}],['Nightfall','execute',24,120,{m:2.3,miss:.3}]],'You will not see her. That is the point.');
hero('kestrel','Kestrel','Assassin','#7fd1ff','#163a52',{helm:'feather',wpn:'claw'},'melee',[['Dive','blink',7,240,{d:240}],['Feather Storm','fan',8,260,{m:.8,n:6,range:300}],['Talon Drop','leap',22,280,{m:2.6,r:110,stun:.5}]],'Raised by storm-hawks above the cloud line.');
hero('vesper','Vesper','Assassin','#c43a5a','#2a0a14',{helm:'hood',wpn:'scythe',skin:'#d8c8c0'},'lifesteal',[['Reaping Hook','pull',11,380,{m:1.2}],['Harvest','nova',8,110,{m:1.5,r:115}],['Final Rite','execute',22,130,{m:2.1,miss:.35}]],'She collects what the battlefield owes.',{rng:100});
hero('mystic','Mystic','Mage','#d59bff','#2e1450',{helm:'wizard',wpn:'staff'},'bounce',[['Fireball','bolt',5,300,{m:1.6,boom:72,v:430,range:330}],['Frost Ring','nova',10,130,{m:.9,r:140,slow:.5,dur:2}],['Meteor','meteor',26,320,{m:3.6,r:120}]],'Reads the stars, then drops them on you.');
hero('pyra','Pyra','Mage','#ff7a3a','#4a1206',{helm:'flame',wpn:'orb'},'splash',[['Cinder','bolt',5,300,{m:1.5,boom:65,v:480,range:320}],['Wildfire','zone',12,260,{m:.6,r:120,dur:4}],['Inferno','meteor',26,320,{m:3.8,r:130}]],'The fire chose her. She said yes.');
hero('isolde','Isolde','Mage','#bfe8ff','#1a3550',{helm:'crown',wpn:'staff',skin:'#e6eef5'},'frost',[['Ice Lance','bolt',6,320,{m:1.5,stun:.8,v:560,range:340}],['Chill','nova',10,130,{m:.8,r:140,slow:.5,dur:2.5}],['Blizzard','zone',26,280,{m:.9,r:170,dur:5,slow:.45}]],'Queen of a kingdom that froze to keep her safe.');
hero('volt','Volt','Mage','#ffe94d','#3d3608',{helm:'spiky',wpn:'orb'},'chain',[['Arc Bolt','bolt',5,380,{m:1.4,pierce:1,v:700,range:400}],['Static Jump','blink',9,220,{d:200}],['Thunderclap','nova',24,170,{m:2.8,r:175,stun:1}]],'Struck by lightning seven times. On purpose.');
hero('zephra','Zephra','Mage','#9ff2d2','#0f3b30',{helm:'veil',wpn:'staff'},'bounce',[['Gale Blades','fan',6,280,{m:.7,n:5,range:300}],['Tailwind','haste',14,0,{v:.45,dur:4,ally:1}],['Cyclone','zone',24,260,{m:1,r:150,dur:4,slow:.3}]],'Speaks only to the wind, and it listens.');
hero('ranger','Ranger','Marksman','#9be38a','#1d3d16',{helm:'cap',wpn:'bow'},'kite',[['Volley','fan',7,280,{m:.9,n:5,range:320}],['Tumble','roll',8,140,{}],['Piercer','bolt',22,600,{m:3.3,pierce:1,v:950,range:760,w:11}]],'Has never missed a shot that mattered.');
hero('rook','Rook','Marksman','#e6c07a','#3b2a10',{helm:'hat',wpn:'gun'},'splash',[['Powder Keg','bolt',7,320,{m:1.7,boom:80,v:420,range:330}],['Smoke Roll','roll',9,140,{}],['Broadside','meteor',24,360,{m:3.4,r:140}]],'A pirate who retired. Then un-retired.',{rng:200});
hero('sable','Sable','Marksman','#bdb7ff','#23204a',{helm:'mask',wpn:'crossbow'},'rpierce',[['Pinning Bolt','bolt',7,360,{m:1.4,slow:.5,dur:2,v:700,range:380}],['Ghost Step','blink',10,200,{d:200}],['Hunter’s Mark','bolt',24,700,{m:3.6,pierce:1,v:1000,range:800,w:12}]],'Paid in advance. Never refunds.',{rng:220});
hero('talon','Talon','Marksman','#ffb0e0','#4a1238',{helm:'feather',wpn:'bow'},'kite',[['Swift Feet','haste',12,0,{v:.5,dur:3}],['Scatter Shot','fan',8,280,{m:.8,n:4,range:300}],['Deadeye','rage',24,0,{as:.8,dur:5}]],'Fastest bow in the eastern marches.');
hero('lumen','Lumen','Support','#fff2a8','#5a4a10',{helm:'halo',wpn:'staff'},'heal',[['Radiance','heal',9,0,{m:2.6}],['Sanctuary','shield',15,0,{m:1.6,ally:1}],['Sunburst','nova',26,170,{m:2,r:180,stun:1.1}]],'Walks into every battle to walk everyone out.');
hero('bramble','Bramble','Support','#8fd77a','#1d3a14',{helm:'leaf',wpn:'staff',skin:'#a9c98a'},'splash',[['Root Snare','bolt',8,340,{m:1.1,stun:1.2,v:520,range:360}],['Bloom','heal',12,0,{m:2.2}],['Thornwood','zone',24,260,{m:.7,r:170,dur:5,slow:.4}]],'The forest’s answer to people with axes.');
hero('chime','Chime','Support','#ffd08a','#4a2e10',{helm:'band',wpn:'lute'},'bounce',[['Allegro','haste',12,0,{v:.4,dur:4,ally:1}],['Lullaby','heal',13,0,{m:2}],['Crescendo','nova',24,180,{m:2,r:185,stun:1}]],'Her songs win wars. Literally.');

// ===== items =====
const CATC={Boots:'#d9b27a',Attack:'#ff8a6a',Magic:'#c99bff',Defense:'#7fb8ff',Jungle:'#8fd77a'};
const ITEMS=[
 {id:'sboots',n:'Swift Boots',c:'Boots',cost:350,s:{spd:28}},
 {id:'wboots',n:'Warrior Boots',c:'Boots',cost:450,s:{spd:18,sh:30,hp:60}},
 {id:'aboots',n:'Arcane Boots',c:'Boots',cost:450,s:{spd:18,cdr:.1}},
 {id:'blade',n:'Iron Blade',c:'Attack',cost:350,s:{dmg:8}},
 {id:'gloves',n:'Quick Gloves',c:'Attack',cost:400,s:{as:.12}},
 {id:'fang',n:'Vampire Fang',c:'Attack',cost:650,s:{dmg:6,ls:.08}},
 {id:'storm',n:'Storm Bow',c:'Attack',cost:1600,s:{as:.3,dmg:10},p:'storm',d:'Every 4th attack calls down lightning.'},
 {id:'ember',n:'Ember Edge',c:'Attack',cost:1900,s:{dmg:15,as:.15},p:'ember',d:'Attacks burn for 2.5% of the target’s max health.'},
 {id:'blood',n:'Bloodthirst Blade',c:'Attack',cost:1900,s:{dmg:22,ls:.15}},
 {id:'exec',n:'Executioner',c:'Attack',cost:2400,s:{dmg:30},p:'exec',d:'+25% damage to targets under 40% health.'},
 {id:'tome',n:'Spell Tome',c:'Magic',cost:450,s:{dmg:10,cdr:.05}},
 {id:'crystal',n:'Arcane Crystal',c:'Magic',cost:1600,s:{dmg:25,cdr:.1}},
 {id:'hour',n:'Timeless Hourglass',c:'Magic',cost:1800,s:{dmg:18,cdr:.15,sh:30}},
 {id:'doom',n:'Doom Staff',c:'Magic',cost:2600,s:{dmg:40,amp:.2},d:'Skills deal 20% more damage.'},
 {id:'vest',n:'Leather Vest',c:'Defense',cost:300,s:{sh:30}},
 {id:'belt',n:'Giant Belt',c:'Defense',cost:450,s:{hp:160}},
 {id:'thorn',n:'Thorn Armor',c:'Defense',cost:1800,s:{sh:60,hp:200},p:'thorn',d:'Reflects 25% of attack damage back.'},
 {id:'frostp',n:'Frost Plate',c:'Defense',cost:2000,s:{sh:80,hp:240},p:'frost',d:'Anyone who attacks you is slowed 25%.'},
 {id:'titanh',n:'Titan Heart',c:'Defense',cost:2500,s:{hp:520,sh:40,reg:.012}},
 {id:'machete',n:'Hunter’s Machete',c:'Jungle',cost:350,s:{mon:.4,mg:.3}}];
// ----- item tiers: every item can be upgraded 3-5 times in the shop -----
const TIERS={sboots:3,wboots:3,aboots:3,machete:3,blade:4,gloves:4,fang:4,tome:4,vest:4,belt:4,storm:5,ember:5,blood:5,exec:5,crystal:5,hour:5,doom:5,thorn:5,frostp:5,titanh:5};
for(const it of ITEMS)it.t=TIERS[it.id];
const ROMAN=['','I','II','III','IV','V'];
const tierMul=k=>1+.3*(k-1);                                  // tier V = 2.2x the tier I stats
const upCost=(it,k)=>Math.round(it.cost*(.3+.15*k)/10)*10;     // gold to go from tier k to k+1
const PCT=new Set(['as','cdr','ls','reg','mon','mg','amp']);
const itemStats=(it,k)=>Object.fromEntries(Object.entries(it.s).map(([s,v])=>[s,s==='as'?Math.round(v*tierMul(k)*100)/100:PCT.has(s)?Math.round(v*tierMul(k)*1000)/1000:Math.round(v*tierMul(k))]));
const PAS={storm:{v:k=>30+10*k,d:v=>`Every 4th attack calls lightning for ${v} damage (+5 per hero level).`},
  ember:{v:k=>.015+.005*k,d:v=>`Attacks burn for ${(v*100).toFixed(1)}% of the target\u2019s max health.`},
  exec:{v:k=>.15+.05*k,d:v=>`+${Math.round(v*100)}% damage to targets under 40% health.`},
  thorn:{v:k=>.15+.05*k,d:v=>`Reflects ${Math.round(v*100)}% of attack damage back.`},
  frost:{v:k=>.15+.05*k,d:v=>`Anyone who attacks you is slowed ${Math.round(v*100)}%.`}};
const itemDesc=(it,k)=>it.p?PAS[it.p].d(PAS[it.p].v(k)):it.id==='doom'?`Skills deal ${Math.round(itemStats(it,k).amp*100)}% more damage.`:'';
const maxCost=it=>{let c=it.cost;for(let k=1;k<it.t;k++)c+=upCost(it,k);return c};
const IT=Object.fromEntries(ITEMS.map(i=>[i.id,i]));
const BUILDS={Tank:['wboots','vest','belt','thorn','frostp','titanh'],Fighter:['blade','wboots','belt','ember','thorn','exec'],Assassin:['blade','sboots','fang','ember','exec','blood'],
  Mage:['tome','aboots','crystal','doom','hour','belt'],Marksman:['gloves','sboots','fang','storm','blood','exec'],Support:['tome','aboots','vest','hour','frostp','titanh']};
const SL={dmg:['Power',''],as:['Atk speed',''],spd:['Move',''],sh:['Shield',''],hp:['Health',''],cdr:['Cooldowns','%'],ls:['Lifesteal','%'],reg:['Regen /s','%'],mon:['vs monsters','%'],mg:['Monster gold','%'],amp:['Skill damage','%']};

// ===== monsters =====
const MON={wolf:{n:'Wolves',hp:300,dmg:13,r:13,col:'#9a8f80',gold:30,xp:40,re:55,cnt:3},
  raptor:{n:'Raptors',hp:420,dmg:16,r:15,col:'#b9a35a',gold:38,xp:50,re:60,cnt:2},
  golem:{n:'Golem',hp:950,dmg:26,r:24,col:'#7d7466',gold:85,xp:100,re:70,cnt:1},
  brute:{n:'Red Brute',hp:1300,dmg:32,r:26,col:'#d2553a',gold:100,xp:130,re:90,cnt:1,buff:'red'},
  sentinel:{n:'Blue Sentinel',hp:1300,dmg:28,r:26,col:'#4aa3d8',gold:100,xp:130,re:90,cnt:1,buff:'blue'},
  drake:{n:'Ancient Drake',hp:4200,dmg:62,r:40,col:'#e0a03a',gold:150,xp:280,re:150,cnt:1,boss:1},
  titan:{n:'Stone Titan',hp:4800,dmg:55,r:42,col:'#a9a48f',gold:200,xp:300,re:150,cnt:1,boss:1}};

// ===== map: 3000 x 3000, blue base bottom-left, red base top-right, river runs top-left to bottom-right =====
const W=3000,H=3000,TC=['#3d8bff','#ff4d5e'];
const M=([x,y,...r])=>[W-x,H-y,...r];
const FOUNT=[[165,2835],[2835,165]],CORE=[[330,2670],[2670,330]];
const LANE_KEYS=['top','upm','lom','bot'],LANE_N={top:'Top lane',upm:'Upper mid',lom:'Lower mid',bot:'Bottom lane',jungle:'Jungle'};
const LANES={top:[[315,2685],[315,315],[2685,315]],upm:[[315,2685],[750,1800],[1160,1160],[1800,750],[2685,315]],
  lom:[[315,2685],[1200,2250],[1840,1840],[2250,1200],[2685,315]],bot:[[315,2685],[2685,2685],[2685,315]]};
const CAMP_B=[['sentinel',690,1310],['wolf',560,1020],['golem',1000,2000],['raptor',1310,1700],['brute',1690,2310],['wolf',1980,2440]];
const CAMPS=[...CAMP_B,...CAMP_B.map(([k,x,y])=>[k,W-x,H-y]),['drake',740,740],['titan',2260,2260]];
const RUNE_AT=[[1500,1500]];
const RUNES={swift:{n:'Swift rune',col:'#7fe0ff',d:'+40% move speed for 20s'},fury:{n:'Fury rune',col:'#ff7a5c',d:'+25% damage for 25s'},mend:{n:'Mend rune',col:'#8fe3a8',d:'Restore 40% health and full shield'}};
const ROCK_B=[[620,1560,55],[1100,1800,55],[500,1300,45],[1150,2420,50],[1650,2110,40],[1300,1350,45]];
const ROCKS=[...ROCK_B,...ROCK_B.map(M)].map(([x,y,r])=>({x,y,r}));
const BUSH_B=[[470,1650,75],[560,780,65],[820,2260,70],[1260,2000,65],[1750,2560,70],[2230,2540,65],[980,1280,60],[1570,1830,60]];
const BUSHES=[...BUSH_B,...BUSH_B.map(M)].map(([x,y,r])=>({x,y,r}));

// ----- breakable supply crates: appear every 45s, 3 hits to break, the breaker gets the reward -----
const CRATE_EVERY=45;
const CRATE_B=[[480,2050],[900,1520],[1480,2060],[1950,2690],[1250,2650]];
const CRATE_SPOTS=[...CRATE_B,...CRATE_B.map(M)];
const CRATES={heal:{n:'Health',col:'#6fdc8c',d:'+35% health'},shield:{n:'Shield',col:'#9fd8ff',d:'Shield surges to 150%'},
  haste:{n:'Haste',col:'#7fe0ff',d:'+50% move speed for 8s'},power:{n:'Power',col:'#ff7a5c',d:'+25% damage for 12s'},gold:{n:'Gold',col:'#ffcf5a',d:'+80 gold'}};

// ----- finishers: every Nth basic attack becomes a stronger, hero-specific strike -----
// kinds: shock (blast at target), spin (blast around self), lance (line), smite (big hit + stun), crit (huge single hit),
// heavy (big exploding shot), volley (several shots), chain (bouncing bolt), rail (piercing skillshot), drain (hit + heal),
// frost (hit + chilling blast), knock (hit + knockback), mend (hit + heal allies), exec (bonus vs wounded)
const FIN={
 warden:['Aegis Slam',3,'shock',{m:1.5,r:100,stun:.4}],      bastion:['Tremor',4,'shock',{m:1.7,r:125,slow:.4}],
 grumhorn:['Gore',4,'knock',{m:1.9,d:130}],                   tidewall:['Undertow',4,'lance',{m:1.6,len:230,w:26,slow:.4}],
 lancer:['Skewer',3,'lance',{m:1.7,len:240,w:20}],            brakka:['Bloodletter',4,'drain',{m:2.1,heal:.5}],
 vael:['Sunsplitter',3,'spin',{m:1.5,r:115}],                 kaida:['Thunder Palm',5,'smite',{m:2.4,stun:.7}],
 jiro:['Iaido Flash',4,'crit',{m:2.7}],                       reaver:['Twin Fang',4,'crit',{m:2.3}],
 nyx:['Shadowcut',3,'exec',{m:1.8,miss:.15}],                 kestrel:['Talon Rend',4,'spin',{m:1.6,r:95}],
 vesper:['Soul Reap',4,'drain',{m:1.9,heal:.6}],              mystic:['Starburst',4,'heavy',{m:1.9,r:95}],
 pyra:['Flare',3,'heavy',{m:1.6,r:80}],                       isolde:['Frostbite',4,'frost',{m:1.7,r:95,slow:.5}],
 volt:['Overload',5,'chain',{m:1.5,n:5}],                     zephra:['Gust',4,'knock',{m:1.6,d:150}],
 ranger:['Split Arrow',4,'volley',{m:1.05,n:3}],              rook:['Cannon Shot',5,'heavy',{m:2.5,r:105}],
 sable:['Railbolt',4,'rail',{m:2.3,range:520}],               talon:['Rapid Flurry',3,'volley',{m:1.15,n:2}],
 lumen:['Blessing',4,'mend',{m:1.3,heal:2.2}],                bramble:['Bramble Burst',4,'shock',{m:1.4,r:85,stun:.7}],
 chime:['Resonance',3,'chain',{m:1.25,n:3}]};
const FIND={shock:p=>`blast around the target for ${p.m}x`+(p.stun?`, stun ${p.stun}s`:'')+(p.slow?', slow':''),spin:p=>`spin strike hitting everything around you for ${p.m}x`,
 lance:p=>`long thrust piercing a whole line for ${p.m}x`+(p.slow?', slow':''),smite:p=>`crushing blow for ${p.m}x that stuns ${p.stun}s`,crit:p=>`critical strike for ${p.m}x damage`,
 heavy:p=>`heavy shot exploding for ${p.m}x`,volley:p=>`${p.n} shots at once, ${p.m}x each`,chain:p=>`bolt chaining through ${p.n} enemies for ${p.m}x`,
 rail:p=>`piercing rail shot for ${p.m}x`,drain:p=>`strike for ${p.m}x and heal ${Math.round(p.heal*100)}% of the damage`,frost:p=>`frozen strike for ${p.m}x that chills nearby enemies`,
 knock:p=>`strike for ${p.m}x and knock the target back`,mend:p=>`strike for ${p.m}x and heal nearby allies`,exec:p=>`finishing cut for ${p.m}x, more vs wounded foes`};
for(const k in FIN){const[n,every,kind,p]=FIN[k];HEROES[k].fin={n,every,kind,p,d:FIND[kind](p)}}
