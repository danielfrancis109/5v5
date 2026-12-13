// ===== Ascent Arena — heroes 2 =====
// The second roster of 25. Loaded twice from index.html and server/sandbox.js:
//   after kits.js, so hero() sees every skill description and ui.js sees all 50 keys
//   after ultrafx.js, so passives, ultimates and new mechanics wrap the finished rules
// Painted art is assets/heroes/portraits/<key>.webp and assets/heroes/sprites/<key>.webp.
{
if(!HEROES.korrgan){
SKD.summon=p=>"Summon a "+({treant:"treant",skeleton:"skeleton warrior",puppet:"marionette",spirit:"fire spirit"}[p.pet]||p.pet)+" that fights beside you for "+p.dur+"s";
SKD.rewind=p=>"Return to where you were "+p.back+"s ago and regain the health you lost";
{const _h=SKD.haste;SKD.haste=p=>{const b=_h(p);return p.as?b+" and +"+Math.round(p.as*100)+"% attack speed":b}}
{const _z=SKD.zone;SKD.zone=p=>_z(p)+(p.heal?", and heals allies inside for "+Math.round(p.heal*100)+"% of max health each second":"")}
SELF.add("rewind");
SK.rewind=function(h,t,p){if(h.ai&&h.hp>h.maxHp*.8&&G.T-(h.hitT||-9)>2)return false;const hist=h._hist;if(!hist||!hist.length)return false;
  const steps=Math.round((p.back||3)/.25),r=hist[Math.max(0,hist.length-1-steps)];
  G.fx.push({k:"ghost",x:h.x,y:h.y,h,t:.45,T:.45});
  h.x=Math.max(25,Math.min(W-25,r.x));h.y=Math.max(25,Math.min(H-25,r.y));
  if(r.hp>h.hp)h.hp=Math.min(h.maxHp,r.hp);
  G.fx.push({k:"ring",x:h.x,y:h.y,r:36,t:.45,T:.45,col:"#ffd98a"});return true};

hero("korrgan","Korrgan","Tank","#4fc3b0","#14332e",{"helm":"dome","wpn":"hammer","skin":"#c99a78"},"cleave3",[["Anchor Toss","pull",10,400,{"m":1.3}],["Barnacle Hide","shield",14,0,{"m":1.8}],["Drop Anchor","nova",30,170,{"m":2.5,"r":180,"air":1.1,"slow":0.4,"dur":2}]],"The harbour sank. He walked out of the sea dragging its anchor.",{"rng":100});
hero("dhoruk","Dhoruk","Tank","#e0a94a","#4a3010",{"helm":"band","wpn":"shield","skin":"#9a6a48"},"splash",[["Toll","silence",10,130,{"m":1.1,"r":135,"sil":1}],["Bell Ward","shield",15,0,{"m":1.5,"ally":1}],["Great Toll","taunt",28,190,{"r":190,"dur":1.8}]],"A temple giant who rings his bronze bell once for every oath kept.",{});
hero("emberhide","Emberhide","Tank","#ff6a2a","#3a1004",{"helm":"horns","wpn":"hammer","skin":"#5a2a1a"},"melee",[["Molten Rush","charge",9,220,{"m":1.2,"len":220,"air":0.4}],["Magma Shell","shield",14,0,{"m":1.8}],["Molten Hide","transform",32,0,{"dur":8}]],"A salamander chieftain who sleeps in volcanoes to keep warm.",{});
hero("mortis","Mortis","Tank","#9fb6a6","#1c2622",{"helm":"visor","wpn":"shield","skin":"#b8c0b4"},"cleave3",[["Coffin Slam","bash",7,100,{"m":1.5,"stun":1.1}],["Grave Rampart","wall",16,260,{"dur":4,"n":6}],["Undying Vigil","guardian",55,400,{"dur":2.5}]],"Buried with honours. Got up anyway. The war wasn’t finished.",{});
hero("torva","Torva","Fighter","#e6b35a","#4a2a12",{"helm":"crest","wpn":"sword","skin":"#b5784e"},"stack",[["Net Cast","bolt",8,320,{"m":1.1,"stun":0.8,"v":520,"range":340,"w":16}],["Gladius Rush","dash",7,200,{"m":1.3,"reset":1}],["Crowd Pleaser","arena",32,300,{"r":165,"dur":3.5,"m":1.5}]],"Freed from the pits after 300 wins. She went back for the crowd.",{"rng":84});
hero("ashkar","Ashkar","Fighter","#f2c14e","#3d2a0a",{"helm":"band","wpn":"sword","skin":"#a8714f"},"double",[["Sandstep","blink",8,220,{"d":220}],["Sand Spiral","nova",9,120,{"m":1.4,"r":125,"slow":0.35,"dur":1.5}],["Sunscourge","line",22,400,{"m":3,"len":400,"w":28}]],"Last blade of a buried desert empire, still guarding its sun-gate.",{});
hero("ironhoof","Ironhoof","Fighter","#c98a5a","#3a2214",{"helm":"horns","wpn":"spear","skin":"#8a5a44"},"cleave3",[["Trample","charge",8,240,{"m":1.2,"len":240,"air":0.5}],["Glaive Sweep","nova",9,130,{"m":1.4,"r":135}],["Thunder Gallop","haste",24,0,{"v":0.6,"dur":4,"ally":1}]],"A centaur war-chief whose hooves were shod with a fallen king’s crown.",{"rng":115});
hero("liang","Liang","Fighter","#7fd88a","#163a1c",{"helm":"topknot","wpn":"fists","skin":"#e8b48f"},"double",[["Tea Rush","speed",11,0,{"v":0.6,"dur":5}],["Whirling Staff","nova",8,110,{"m":1.3,"r":115,"stun":0.5}],["Hundred Section Storm","power",22,0,{"dur":5,"dmg":0.35,"as":0.55}]],"Swears the gourd is only tea. The masters of nine temples disagree.",{"rng":92});
hero("sevra","Sevra","Fighter","#ff5a7a","#3a0a1a",{"helm":"crown","wpn":"sword","skin":"#e6c8b8"},"pierce",[["Serpent Lash","pull",10,360,{"m":1.2}],["Coil","nova",9,120,{"m":1.3,"r":125,"slow":0.45,"dur":1.8}],["Serpent Dance","phase",26,320,{"m":1.5,"n":5}]],"A duchess who forged her whip from her family’s heirloom sword. Twice.",{"rng":125});
hero("kagero","Kagero","Assassin","#7a8cff","#14183a",{"helm":"hood","wpn":"daggers","skin":"#d9a37c"},"double",[["Chain Snare","pull",10,380,{"m":1.2}],["Smoke Bomb","stealth",14,0,{"dur":2.5}],["Shadow Harvest","execute",22,130,{"m":2.2,"miss":0.3}]],"The clan erased his name. He returned the favour, one member at a time.",{});
hero("kitsu","Kitsu","Assassin","#ff9a3a","#4a1a06",{"helm":"feather","wpn":"claw","skin":"#f1c9a5"},"stack",[["Foxfire","fan",7,260,{"m":0.8,"n":3,"range":300}],["Fox Feint","clone",16,0,{"dur":6,"n":2,"m":0.35}],["Ninetail Rush","phase",24,320,{"m":1.7,"n":4}]],"A nine-tailed fox spirit who trades in favours and collects in tails.",{});
hero("ixa","Ixa","Assassin","#a3ff5a","#1a2a0a",{"helm":"hood","wpn":"claw","skin":"#6a5a7a"},"melee",[["Web Line","bolt",8,340,{"m":1.1,"stun":0.8,"v":600,"range":360,"w":14}],["Silk Snare","trap",8,260,{"m":1.4,"stun":1.1}],["Venom Pounce","leap",22,300,{"m":2.6,"r":100,"air":0.5}]],"The jungle’s queen weaves her webs across every lane she owns.",{});
hero("corvin","Corvin","Assassin","#8a7aa8","#1a1424",{"helm":"mask","wpn":"daggers","skin":"#d8c8c0"},"double",[["Raven Shift","blink",7,240,{"d":240}],["Raven Doubles","clone",16,0,{"dur":6,"n":2,"m":0.35}],["Final Feather","execute",24,130,{"m":2.3,"miss":0.35}]],"Wherever the ravens gather, someone is about to have a very bad day.",{});
hero("morwen","Morwen","Mage","#7affc9","#0e2a22",{"helm":"hood","wpn":"staff","skin":"#cfd8d0"},"bounce",[["Soul Bolt","bolt",5,320,{"m":1.5,"boom":60,"v":460,"range":340}],["Raise Dead","summon",18,0,{"pet":"skeleton","dur":12,"m":0.5,"hp":380}],["Grave Tide","zone",26,280,{"m":0.9,"r":170,"dur":5,"slow":0.4}]],"She reads her grimoire aloud. The graveyard always answers.",{});
hero("selune","Selune","Mage","#bfc8ff","#1a1e4a",{"helm":"crown","wpn":"staff","skin":"#e6eef5"},"chain",[["Moonbeam","bolt",6,400,{"m":1.4,"pierce":1,"v":720,"range":420,"w":14}],["Lunar Ring","nova",10,140,{"m":0.9,"r":145,"slow":0.5,"dur":2}],["Moonfall","meteor",28,340,{"m":3.8,"r":140}]],"Priestess of the pale moon. She only fights at night. It is always night where she is.",{});
hero("tempra","Tempra","Mage","#ffd98a","#3a2a0a",{"helm":"veil","wpn":"orb","skin":"#e8c8a8"},"frost",[["Sand of Ages","bolt",6,320,{"m":1.4,"slow":0.5,"dur":2,"v":520,"range":340}],["Rewind","rewind",18,0,{"back":3}],["Time Stop","silence",28,190,{"m":2,"r":190,"sil":1.5,"stun":1.2}]],"She has seen this fight 400 times. She wins in most of them.",{});
hero("sumi","Sumi","Mage","#e0e0e0","#1a1a1a",{"helm":"topknot","wpn":"staff","skin":"#f1c9a5"},"rpierce",[["Ink Stroke","line",6,320,{"m":1.5,"len":320,"w":22}],["Ink Pool","zone",12,260,{"m":0.6,"r":130,"dur":4,"slow":0.35}],["Ink Dragon","channel",26,420,{"m":0.75,"dur":2}]],"Whatever she paints comes alive. She paints a lot of dragons.",{});
hero("rani","Rani","Marksman","#ffcf3a","#4a3204",{"helm":"band","wpn":"orb","skin":"#a8714f"},"bounce",[["Ricochet","fan",7,280,{"m":0.85,"n":3,"range":310}],["Dancer’s Step","roll",8,140,{}],["Twin Moons","windup",22,900,{"m":3.4,"range":900}]],"A temple dancer whose chakrams never land in the same place twice.",{"rng":205});
hero("atalan","Atalan","Marksman","#7ae0ff","#0e2e3a",{"helm":"feather","wpn":"spear","skin":"#c98e6a"},"pierce",[["Javelin Volley","fan",7,300,{"m":0.9,"n":4,"range":330}],["Hunt Sprint","haste",12,0,{"v":0.5,"dur":3}],["Skypiercer","bolt",24,700,{"m":3.5,"pierce":1,"stun":0.6,"v":1000,"range":800,"w":14}]],"The amazons’ champion. Her javelins have outrun horses.",{"rng":210});
hero("pip","Pip","Marksman","#a8d86a","#2a3a10",{"helm":"cap","wpn":"bow","skin":"#f1c9a5"},"splash",[["Big Rock","bolt",7,320,{"m":1.6,"stun":0.9,"v":520,"range":340}],["Tumble","roll",8,140,{}],["Pebble Storm","channel",24,420,{"m":0.65,"dur":2}]],"Three feet tall, undefeated, and terribly smug about both.",{"rng":200});
hero("yara","Yara","Marksman","#5affb0","#0a3a22",{"helm":"mask","wpn":"gun","skin":"#7a4a32"},"stack",[["Sleep Dart","bolt",9,380,{"m":1,"stun":1.4,"v":700,"range":400,"w":10}],["Camouflage","stealth",14,0,{"dur":3}],["Venom Rain","zone",24,320,{"m":0.8,"r":160,"dur":4,"slow":0.3}]],"You won’t hear the dart. You’ll just feel very, very sleepy.",{"rng":220});
hero("oru","Oru","Support","#ff8a4a","#3a1a0a",{"helm":"horns","wpn":"lute","skin":"#7a4a32"},"heal",[["Healing Rhythm","heal",10,0,{"m":2.3}],["Earth Pulse","nova",12,140,{"m":1.1,"r":145,"stun":0.9}],["War Chant","haste",26,0,{"v":0.35,"dur":5,"ally":1,"as":0.3}]],"His drum is the heartbeat of the war-band. When it stops, so do they.",{});
hero("wren","Wren","Support","#ffe27a","#3a3008",{"helm":"hood","wpn":"staff","skin":"#f1c9a5"},"heal",[["Lantern Snare","bolt",8,340,{"m":1.1,"stun":1.1,"v":520,"range":360}],["Guiding Light","heal",11,0,{"m":2.2}],["Beacon","zone",28,260,{"m":0.6,"r":180,"dur":5,"heal":0.04}]],"She guides lost souls home. Lost armies, too, if they ask nicely.",{});
hero("aurel","Aurel","Support","#ffb84a","#4a2a0a",{"helm":"crest","wpn":"spear","skin":"#d9a37c"},"cleave3",[["Rally","haste",12,0,{"v":0.4,"dur":4,"ally":1}],["Hold the Line","shield",15,0,{"m":1.6,"ally":1}],["Plant the Standard","taunt",30,200,{"r":200,"dur":1.5}]],"He carried the banner through forty battles. It has never touched the ground.",{"rng":110});
hero("coppel","Coppel","Support","#d88aff","#2a0e3a",{"helm":"hat","wpn":"staff","skin":"#f1c9a5"},"bounce",[["String Bind","bolt",8,340,{"m":1.1,"stun":1,"v":560,"range":360,"w":12}],["Puppet Guard","summon",20,0,{"pet":"puppet","dur":12,"m":0.45,"hp":600}],["Cut the Strings","silence",26,190,{"m":1.8,"r":190,"sil":2}]],"Her puppets dance for applause. Her enemies dance for her.",{});
Object.assign(FIN,{
 korrgan:["Keelhaul",4,"knock",{"m":1.8,"d":140}],
 dhoruk:["Resonance Ring",3,"shock",{"m":1.4,"r":110,"slow":0.3}],
 emberhide:["Cinder Slam",4,"shock",{"m":1.6,"r":115}],
 mortis:["Burial Blow",4,"smite",{"m":1.9,"stun":0.5}],
 torva:["Thumbs Down",4,"exec",{"m":1.9,"miss":0.2}],
 ashkar:["Twin Crescent",3,"spin",{"m":1.5,"r":110}],
 ironhoof:["Hoofquake",4,"shock",{"m":1.6,"r":120,"stun":0.4}],
 liang:["Dragon Uppercut",4,"knock",{"m":1.7,"d":120}],
 sevra:["Viper Strike",4,"lance",{"m":1.7,"len":250,"w":18}],
 kagero:["Sickle Arc",4,"crit",{"m":2.4}],
 kitsu:["Spirit Flame",3,"shock",{"m":1.4,"r":80}],
 ixa:["Necrotic Bite",4,"drain",{"m":1.9,"heal":0.5}],
 corvin:["Gutting Talon",4,"exec",{"m":1.8,"miss":0.15}],
 morwen:["Wither",4,"drain",{"m":1.6,"heal":0.4}],
 selune:["Crescent",4,"chain",{"m":1.4,"n":4}],
 tempra:["Hourstrike",4,"frost",{"m":1.6,"r":90,"slow":0.5}],
 sumi:["Splatter",4,"heavy",{"m":1.8,"r":90}],
 rani:["Blade Dance",3,"volley",{"m":1.1,"n":2}],
 atalan:["Impale",4,"rail",{"m":2.2,"range":480}],
 pip:["Lucky Stone",3,"heavy",{"m":1.7,"r":80}],
 yara:["Toxic Barb",4,"rail",{"m":2.1,"range":500}],
 oru:["Drumroll",4,"mend",{"m":1.2,"heal":2}],
 wren:["Wick Flare",4,"mend",{"m":1.2,"heal":2.2}],
 aurel:["Banner Strike",4,"mend",{"m":1.3,"heal":1.8}],
 coppel:["Marionette",4,"knock",{"m":1.4,"d":130}],
});

// ---- js/combat.js: merge into PASS (before the for(const k in PASS) line). Each passive's logic: see passCode in heroes-2.json ----
Object.assign(PASS,{
 korrgan:["Ballast","Can’t be knocked up or knocked back, and takes 10% less damage while standing still."],
 dhoruk:["Echoing Hide","After casting a skill, takes 15% less damage for 2 seconds."],
 emberhide:["Molten Core","Enemies that hit Emberhide with basic attacks are set alight for 2 seconds."],
 mortis:["Deathless","Once every 90 seconds, a killing blow leaves Mortis at 1 health and shields him for 15% of max health."],
 torva:["Showboat","Each hero takedown gives +6% damage for the rest of the match, up to 5 stacks."],
 ashkar:["Desert Wind","Basic attacks on slowed targets deal +12% damage and keep the slow going 0.5s longer."],
 ironhoof:["Momentum","The first basic attack after moving 300 units deals +40% damage and slows 30% for 1s."],
 liang:["Tipsy","20% chance to sway out of an incoming basic attack, taking no damage."],
 sevra:["Venomed Edge","Basic attacks apply venom: 1.5% of the target’s max health per second for 3s (refreshes)."],
 kagero:["Shinobi","Leaving stealth grants +40% move speed for 1.5 seconds."],
 kitsu:["Nine Lives","Every hero takedown grows a spirit tail (max 9): +2% damage per tail. Dying drops 3 tails."],
 ixa:["Brood Mother","+20% damage to stunned or rooted targets."],
 corvin:["Carrion Sight","Enemy heroes below 30% health are revealed to Corvin, and he moves 15% faster toward them."],
 morwen:["Soul Harvest","Each enemy that dies near her stores a soul (max 10); each soul adds 2% skill damage."],
 selune:["Night Tide","Skills deal +10% damage, +20% while she is hidden in a bush."],
 tempra:["Borrowed Time","Each skill hit on an enemy hero takes 0.5s off Rewind’s cooldown."],
 sumi:["Wet Ink","Skill hits mark enemies for 3s; her next basic attack on a marked target deals +30% and removes the mark."],
 rani:["Rhythm","Every 3rd hit in a row on the same target bounces to 2 extra enemies."],
 atalan:["Huntress","Basic attacks deal +2% damage per 100 range to the target (up to +8%) and reveal it for 2s."],
 pip:["Small Target","15% chance to dodge enemy skill projectiles; +10% move speed in bushes."],
 yara:["Neurotoxin","Each basic attack slows the target 4% more (up to 20%) for 1s."],
 oru:["Heartbeat","Nearby allied heroes regenerate 0.5% health per second, doubled below 30% health."],
 wren:["Shepherd","When a fight starts near her, each ally within 300 gains a 6% max-health shield (once every 12s per ally)."],
 aurel:["Standard Bearer","Nearby allied heroes deal 6% more damage."],
 coppel:["Puppet Master","Enemy heroes she stuns take 10% more damage from all sources for 2s."],
});

// ---- js/combat.js: merge into BAL (starting multipliers; re-run the duel balance sim after wiring) ----
// Level-8 duel panel (each new hero vs warden, lancer, reaver, pyra, ranger, lumen, 3 reps).
// Starting multipliers put Emberhide, Kitsu and Coppel near 75% and Mortis, Aurel, Ashkar, Selune and Atalan under 20%. These values pull that set back toward the middle.
Object.assign(BAL,{"korrgan":{"dmg":1.2,"hp":1.15},"dhoruk":{"dmg":1.15,"hp":1.12},"emberhide":{"dmg":1.08,"hp":1.12},"mortis":{"dmg":1.28,"hp":1.26},"torva":{"dmg":0.95,"hp":0.97},"ashkar":{"dmg":1.1,"hp":1.02},"ironhoof":{"dmg":0.93,"hp":1.0},"liang":{"dmg":1.06,"hp":1.0},"sevra":{"dmg":0.95,"hp":0.96},"kagero":{"dmg":1.18,"hp":1.04},"kitsu":{"dmg":0.92,"hp":0.97},"ixa":{"dmg":1.08,"hp":1.04},"corvin":{"dmg":1.07,"hp":1.04},"morwen":{"dmg":0.9,"hp":0.94},"selune":{"dmg":1.02,"hp":0.98},"tempra":{"dmg":1.04,"hp":0.98},"sumi":{"dmg":1.02,"hp":1.0},"rani":{"dmg":1.1,"hp":1.06},"atalan":{"dmg":1.22,"hp":1.08},"pip":{"dmg":1.15,"hp":1.08},"yara":{"dmg":1.12,"hp":1.07},"oru":{"dmg":1.0,"hp":1.0},"wren":{"dmg":0.9,"hp":0.95},"aurel":{"dmg":1.15,"hp":1.1},"coppel":{"dmg":0.86,"hp":0.92}});

for(const k in FIN){if(HEROES[k]&&!HEROES[k].fin){const[n,every,kind,p]=FIN[k];HEROES[k].fin={n,every,kind,p,d:FIND[kind](p)}}}
for(const k in PASS){if(HEROES[k]&&!HEROES[k].pass)HEROES[k].pass={n:PASS[k][0],d:PASS[k][1]}}
for(const k in BAL){if(HEROES[k]&&!HEROES[k].bal)HEROES[k].bal=BAL[k]}
for(const k in HEROES)if(!HEROES[k].dmgType)HEROES[k].dmgType=MAGIC_ROLES.has(HEROES[k].role)?"magic":"phys";
globalThis.H2ULT={
 korrgan:{n:"Leviathan Chain",t:"line",r:700,cd:90,col:"#4fc3b0",d:"Hurl the anchor down a long line. It hooks every enemy it passes and reels them all back to your feet, then slams down for a 1s knock-up",
  go(h,P){const hit=[];uFx({k:'uline',x:h.x,y:h.y,dx:P.dx,dy:P.dy,len:700,w:50,t:.5,T:.5,col:'#4fc3b0'});line(h,P.dx,P.dy,700,50,UB(h)*1.4,false,o=>hit.push(o));uLater(.35,()=>{if(h.dead)return;for(const o of hit)if(!o.dead&&uCanMove(o)){o.x=uClampX(h.x+P.dx*50+(Math.random()-.5)*40);o.y=uClampY(h.y+P.dy*50+(Math.random()-.5)*40)}aoe(h,h.x+P.dx*50,h.y+P.dy*50,170,UB(h)*1.6,o=>{if(uCanMove(o))uAir(o,1)},false,true);uFx({k:'ushock',x:h.x,y:h.y,r:180,t:.8,T:.8,col:'#4fc3b0'});shake(h===G.me?9:0)});return true},
  ai:h=>uBest(h,640)},
 dhoruk:{n:"Bell of Ages",t:"self",r:300,cd:95,col:"#e0a94a",d:"Drop the great bell over yourself for 3s: you are untargetable inside it, and it tolls three times, each toll damaging, silencing (1s) and slowing enemies within 300",
  go(h){h.phaseT=3;h.chanT=3;h.ultA=3;h.ultK='dhoruk';h._bt=.4;h._bn=0;uFx({k:'ushock',x:h.x,y:h.y,r:120,t:.45,T:.45,col:'#e0a94a'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,280).length>=2||(uFoeHeroes(h,h.x,h.y,280).length&&h.hp<h.maxHp*.4)},
 emberhide:{n:"Volcano Heart",t:"point",r:450,cd:95,col:"#ff6a2a",d:"Burrow and burst up under a spot as a volcano: knock enemies up for 1s, gain a 30% max-health shield, and leave a lava pool that burns for 4s",
  go(h,P){uWarn(P.x,P.y,200,.4,'#ff6a2a');h.phaseT=.45;uLater(.4,()=>{if(h.dead)return;h.x=P.x;h.y=P.y;aoe(h,P.x,P.y,200,UB(h)*2.2,o=>{if(uCanMove(o))uAir(o,1)},false,true);h.sh=(h.sh||0)+h.maxHp*.3;G.fields.push({x:P.x,y:P.y,r:200,t:4,src:h,dps:UB(h)*.45,slow:.3,tick:.3,ult:1,fire:1});uFx({k:'ushock',x:P.x,y:P.y,r:210,t:.9,T:.9,col:'#ff6a2a'});shake(h===G.me?9:0)});return true},
  ai:h=>uBest(h,420)},
 mortis:{n:"Entomb",t:"target",r:500,cd:90,col:"#9fb6a6",d:"Seal an enemy hero inside a stone coffin for 1.5s (stunned and unhealable), then it bursts for heavy damage around them",
  go(h,P){const o=P.t||uBest(h,500);if(!o)return false;o.stunT=Math.max(o.stunT||0,1.5);o.healBlockT=G.T+1.5;uFx({k:'umark',x:o.x,y:o.y,h:o,t:1.5,T:1.5,col:'#9fb6a6'});uLater(1.5,()=>{if(h.dead)return;aoe(h,o.x,o.y,170,UB(h)*2.4,CC({slow:.4,dur:1.5}),false,true);uFx({k:'ushock',x:o.x,y:o.y,r:180,t:.8,T:.8,col:'#9fb6a6'});shake(h===G.me?7:0)});return true},
  ai:h=>uBest(h,480)},
 torva:{n:"Champion of the Pit",t:"target",r:450,cd:85,col:"#e6b35a",d:"Challenge an enemy hero to a 4s duel: you are both trapped in a small ring, you take 30% less damage, and winning the duel resets this cooldown",
  go(h,P){const o=P.t||uBest(h,450);if(!o)return false;const x=(h.x+o.x)/2,y=(h.y+o.y)/2;G.arenas.push({x,y,r:150,until:G.T+4,team:h.team,ins:[o,h]});h.drT=4;h.duel=o;h.duelT=G.T+4;aoe(h,x,y,150,UB(h)*1,null,false,true);uFx({k:'ushock',x,y,r:150,t:.6,T:.6,col:'#e6b35a'});return true},
  ai:h=>{const o=uBest(h,430);return o&&o.hp<h.hp?o:null}},
 ashkar:{n:"Sandstorm Sovereign",t:"self",r:320,cd:85,col:"#f2c14e",d:"Become a living sandstorm for 5s: enemies within 320 are blinded (basic attacks miss 50%) and slowed 30%, and you deal 20% more damage",
  go(h){h.ultA=5;h.ultK='ashkar';h._st=0;uFx({k:'ushock',x:h.x,y:h.y,r:320,t:.7,T:.7,col:'#f2c14e'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,300).length>0},
 ironhoof:{n:"Warherd Charge",t:"line",r:800,cd:85,col:"#c98a5a",d:"Lead a stampede of spectral centaurs down a long line: you dash with them, every enemy in the path is knocked up for 0.8s, and nearby allies move 40% faster for 4s",
  go(h,P){const x=h.x,y=h.y;uFx({k:'uline',x,y,dx:P.dx,dy:P.dy,len:800,w:90,t:.6,T:.6,col:'#c98a5a'});line(h,P.dx,P.dy,800,90,UB(h)*2.4,false,o=>{if(uCanMove(o))uAir(o,.8)});dash(h,P.dx,P.dy,560);h.ccImm=Math.max(h.ccImm||0,.6);for(const a of allies(h,500)){a.spdT=4;a.spdV=.4}shake(h===G.me?8:0);return true},
  ai:h=>uBest(h,700)},
 liang:{n:"Eight Immortals",t:"self",r:260,cd:80,col:"#7fd88a",d:"Take a long swig and go wild for 4s: untargetable for the first 1s, then every 0.5s you whirl the staff around you, hurting and pushing enemies, and you dodge 50% of basic attacks",
  go(h){h.phaseT=1;h.ultA=4;h.ultK='liang';h._lt=1;uHeal(h,h.maxHp*.12);uFx({k:'ushock',x:h.x,y:h.y,r:200,t:.6,T:.6,col:'#7fd88a'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,240).length>0},
 sevra:{n:"Thousand Coils",t:"self",r:300,cd:85,col:"#ff5a7a",d:"Unfurl the whip-sword into a spinning ring of blades: after 0.5s every enemy within 300 is pulled to you and bound for 1.2s, and venom on them is tripled for 4s",
  go(h){uWarn(h.x,h.y,300,.5,'#ff5a7a');uLater(.5,()=>{if(h.dead)return;for(const o of uFoes(h,h.x,h.y,300)){if(uCanMove(o)){const d=dist(h,o)||1;o.x=h.x+(o.x-h.x)/d*50;o.y=h.y+(o.y-h.y)/d*50}o.venT=4;o.venSrc=h;o.venX=3}aoe(h,h.x,h.y,120,UB(h)*2.2,CC({stun:1.2}),false,true);uFx({k:'ushock',x:h.x,y:h.y,r:300,t:.8,T:.8,col:'#ff5a7a'});shake(h===G.me?7:0)});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,280).length>0},
 kagero:{n:"Shadow Clan",t:"target",r:650,cd:80,col:"#7a8cff",d:"Split into four shadows that strike an enemy hero from every side (4 hits), then reappear behind them. Heroes left under 15% health are executed",
  go(h,P){const o=P.t||uBest(h,650);if(!o)return false;h.phaseT=.9;for(let i=0;i<4;i++)uLater(.1+i*.18,()=>{if(h.dead||o.dead)return;const a=i/4*6.283;uFx({k:'ghost',x:o.x+Math.cos(a)*40,y:o.y+Math.sin(a)*40,h,t:.4,T:.4});hurt(h,o,UB(h)*.7);uFx({k:'bigslash',x:o.x,y:o.y,r:44,a,t:.25,T:.25,col:'#7a8cff'})});uLater(.85,()=>{if(h.dead)return;const d=dist(h,o)||1;h.x=uClampX(o.x+(o.x-h.x)/d*36);h.y=uClampY(o.y+(o.y-h.y)/d*36);face(h,o);uExec(h,o,.15)});return true},
  ai:h=>{const o=uBest(h,620);return o&&o.hp<o.maxHp*.6?o:null}},
 kitsu:{n:"Spirit Bloom",t:"self",r:400,cd:85,col:"#ff9a3a",d:"Release nine foxfire wisps that orbit you for 5s and dart one by one at the nearest enemy hero (each hits hard), while you move 30% faster",
  go(h){h.spdT=5;h.spdV=.3;for(let i=0;i<9;i++)uLater(.3+i*.5,()=>{if(h.dead)return;const o=uBest(h,400)||nearestEnemy(h,400,x=>x.kind!=='tower');if(o)homing(h,o,UB(h)*.65,{v:700,r:7,col:'#ff9a3a',atk:false,life:2})});uFx({k:'ushock',x:h.x,y:h.y,r:180,t:.6,T:.6,col:'#ff9a3a'});return true},
  ai:h=>uBest(h,380)},
 ixa:{n:"Cocoon",t:"target",r:350,cd:85,col:"#a3ff5a",d:"Leap onto an enemy hero and wrap them in silk: they are stunned for 1.6s while you bite three times, healing for half the damage",
  go(h,P){const o=P.t||uBest(h,350);if(!o)return false;uFx({k:'ghost',x:h.x,y:h.y,h,t:.35,T:.35});h.x=uClampX(o.x-h.fx*30);h.y=uClampY(o.y-h.fy*30);face(h,o);o.stunT=Math.max(o.stunT||0,1.6);uFx({k:'umark',x:o.x,y:o.y,h:o,t:1.6,T:1.6,col:'#a3ff5a'});for(let i=0;i<3;i++)uLater(.3+i*.5,()=>{if(h.dead||o.dead)return;const hp0=o.hp;hurt(h,o,UB(h)*.95);uHeal(h,Math.max(0,hp0-o.hp)*.5)});return true},
  ai:h=>uBest(h,330)},
 corvin:{n:"Unkindness",t:"self",r:1200,cd:90,col:"#8a7aa8",d:"Become a flock of ravens for 3s: untargetable, 60% faster, and every enemy hero you fly through is shredded and blinded (attacks miss 50%) for 2s",
  go(h,P){h.phaseT=3;h.ultA=3;h.ultK='corvin';h.spdT=3;h.spdV=.6;h._ch=new Set();const dx=(P&&P.dx)||h.fx||1,dy=(P&&P.dy)||h.fy||0;line(h,dx,dy,700,70,UB(h)*1.6,false,o=>{if(o.kind==='hero'){o.blindT=G.T+2;h._ch.add(o)}});dash(h,dx,dy,520);h.ccImm=Math.max(h.ccImm||0,.35);uFx({k:'ushock',x:h.x,y:h.y,r:160,t:.5,T:.5,col:'#8a7aa8'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,500).some(o=>o.hp<o.maxHp*.5)||h.hp<h.maxHp*.25},
 morwen:{n:"Army of the Dead",t:"point",r:600,cd:100,col:"#7affc9",d:"Tear open the earth: hands root enemies in an area for 1.2s, and four skeleton warriors climb out to fight for 10s (one extra per 3 stored souls)",
  go(h,P){uWarn(P.x,P.y,240,.4,'#7affc9');uLater(.4,()=>{if(h.dead)return;aoe(h,P.x,P.y,240,UB(h)*1.8,CC({stun:1.2}),false,true);uFx({k:'uroots',x:P.x,y:P.y,r:240,t:1.4,T:1.4,col:'#7affc9'});const n=4+Math.floor((h.souls||0)/3);for(let i=0;i<n;i++){petSpawn(h,'skeleton',{hp:340,m:.45,dur:10});const p=G.units[G.units.length-1];const a=i/n*6.283;p.x=uClampX(P.x+Math.cos(a)*70);p.y=uClampY(P.y+Math.sin(a)*70)}});return true},
  ai:h=>uBest(h,560)},
 selune:{n:"Eclipse Tide",t:"line",r:1400,cd:90,col:"#bfc8ff",d:"Channel for 0.7s, then sweep a colossal moonbeam across the map: huge damage, a 1.5s 60% slow, and everyone hit is revealed for 4s",
  go(h,P){h.chanT=.7;h.windDir=[P.dx,P.dy];uFx({k:'uline',x:h.x,y:h.y,dx:P.dx,dy:P.dy,len:1400,w:80,t:.7,T:.7,col:'#bfc8ff'});uLater(.7,()=>{if(h.dead)return;line(h,P.dx,P.dy,1400,80,UB(h)*2.7,false,o=>{CC({slow:.6,dur:1.5})(o);o.revT=G.T+4});uFx({k:'ucut',x:h.x,y:h.y,dx:P.dx,dy:P.dy,len:1400,t:.9,T:.9,col:'#bfc8ff'});shake(h===G.me?7:0)});return true},
  ai:h=>uBest(h,1200)},
 tempra:{n:"Chrono Break",t:"self",r:0,cd:110,col:"#ffd98a",d:"Reset time for your team: you and allies within 600 return to where they were 4s ago with the health they had then (if higher), and all their skill cooldowns drop by 4s",
  go(h){for(const a of[h,...allies(h,600).filter(a=>a!==h)]){const r=a._hist&&a._hist[0];if(r){a.x=r.x;a.y=r.y;if(r.hp>a.hp)a.hp=Math.min(a.maxHp,r.hp)}if(a.cds)for(let j=0;j<a.cds.length;j++)a.cds[j]=Math.max(0,a.cds[j]-4);uFx({k:'urise',x:a.x,y:a.y,h:a,t:1,T:1,col:'#ffd98a'})}return true},
  ai:h=>allies(h,600).some(a=>a.hp<a.maxHp*.3&&a._hist&&a._hist[0]&&a._hist[0].hp>a.hp*1.5)},
 sumi:{n:"Living Masterpiece",t:"line",r:900,cd:95,col:"#e0e0e0",d:"Paint a great ink dragon that surges down a line, knocking enemies up for 0.7s, then coils into an ink lake that slows 40% and silences anyone inside every second for 3s",
  go(h,P){const x=h.x,y=h.y;uFx({k:'udragon',x,y,dx:P.dx,dy:P.dy,len:900,t:.9,T:.9,col:'#e0e0e0'});line(h,P.dx,P.dy,900,70,UB(h)*2.4,false,o=>{if(uCanMove(o))uAir(o,.7)});const ex=uClampX(x+P.dx*900),ey=uClampY(y+P.dy*900);G.fields.push({x:ex,y:ey,r:200,t:3,src:h,dps:UB(h)*.4,slow:.4,tick:.3,ult:1});for(let i=0;i<3;i++)uLater(i+.5,()=>{if(!h.dead)aoe(h,ex,ey,200,1,CC({sil:1}),false,true)});return true},
  ai:h=>uBest(h,820)},
 rani:{n:"Whirling Halo",t:"self",r:360,cd:80,col:"#ffcf3a",d:"Set six chakrams orbiting you for 5s: they slice every enemy within 360 every 0.4s, and you attack and move 25% faster",
  go(h){h.ultA=5;h.ultK='rani';h.rageT=5;h.rageV=.25;h.spdT=5;h.spdV=.25;h._rt=0;uFx({k:'ushock',x:h.x,y:h.y,r:360,t:.6,T:.6,col:'#ffcf3a'});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,340).length>0},
 atalan:{n:"Spear of the Sky",t:"target",r:1100,cd:90,col:"#7ae0ff",d:"Mark an enemy hero; after 1s a giant javelin falls on them: heavy damage that grows with missing health, a 1s stun, and a shockwave that slows nearby enemies",
  go(h,P){const o=P.t||uBest(h,1100);if(!o)return false;uFx({k:'umark',x:o.x,y:o.y,h:o,t:1,T:1,col:'#7ae0ff'});uLater(1,()=>{if(h.dead||o.dead)return;hurt(h,o,UB(h)*2.6+(o.maxHp-o.hp)*.15);o.stunT=Math.max(o.stunT||0,1);aoe(h,o.x,o.y,160,UB(h)*.8,CC({slow:.4,dur:1.5}),false,true);uFx({k:'umeteor',x:o.x,y:o.y,t:.4,T:.4,col:'#7ae0ff'});uFx({k:'ushock',x:o.x,y:o.y,r:170,t:.7,T:.7,col:'#7ae0ff'});shake(h===G.me?6:0)});return true},
  ai:h=>uBest(h,1050)},
 pip:{n:"Boulder Toss",t:"point",r:800,cd:90,col:"#a8d86a",d:"Somehow sling an enormous boulder: after 0.9s it crashes onto an area (big damage, 1.2s stun), then rolls onward knocking up anyone it hits",
  go(h,P){uWarn(P.x,P.y,190,.9,'#a8d86a');uFx({k:'umeteor',x:P.x,y:P.y,t:.9,T:.9,col:'#a8d86a'});uLater(.9,()=>{if(h.dead)return;aoe(h,P.x,P.y,190,UB(h)*2.4,CC({stun:1.2}),false,true);uFx({k:'ushock',x:P.x,y:P.y,r:200,t:.8,T:.8,col:'#a8d86a'});const ox=h.x,oy=h.y;h.x=P.x;h.y=P.y;line(h,P.dx,P.dy,450,60,UB(h)*1,false,o=>{if(uCanMove(o))uAir(o,.6)});h.x=ox;h.y=oy;shake(h===G.me?8:0)});return true},
  ai:h=>uBest(h,760)},
 yara:{n:"Jungle’s Embrace",t:"point",r:700,cd:90,col:"#5affb0",d:"Fill an area with a choking spore cloud for 4s: enemies inside are slowed 40% and poisoned, then fall asleep (1.5s stun) when the cloud bursts",
  go(h,P){G.fields.push({x:P.x,y:P.y,r:240,t:4,src:h,dps:UB(h)*.5,slow:.4,tick:.4,ult:1});uWarn(P.x,P.y,240,4,'#5affb0');uLater(4,()=>{if(h.dead)return;aoe(h,P.x,P.y,240,UB(h)*1.4,CC({stun:1.5}),false,true);uFx({k:'ushock',x:P.x,y:P.y,r:250,t:.8,T:.8,col:'#5affb0'})});return true},
  ai:h=>uBest(h,660)},
 oru:{n:"Thunder of the Ancestors",t:"self",r:550,cd:100,col:"#ff8a4a",d:"Beat the war drum for 4s: every second a shockwave heals allies within 550 by 6% and stuns enemies near you for 0.5s, and allies attack 30% faster throughout",
  go(h){h.chanT=4;for(const a of[h,...allies(h,550).filter(a=>a!==h)]){a.rageT=4;a.rageV=.3}for(let i=0;i<4;i++)uLater(i*1,()=>{if(h.dead)return;for(const a of[h,...allies(h,550).filter(a=>a!==h)])uHeal(a,a.maxHp*.06);aoe(h,h.x,h.y,260,UB(h)*.6,CC({stun:.5}),false,true);uFx({k:'ushock',x:h.x,y:h.y,r:550,t:.8,T:.8,col:'#ff8a4a'})});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,400).length>0&&allies(h,550).length>=2},
 wren:{n:"Lantern Road",t:"self",r:2500,cd:110,col:"#ffe27a",d:"A road of light carries you to your most endangered allied hero anywhere on the map; then you both heal 25% and gain a shield worth 20% of max health",
  go(h){const a=allies(h,2500).filter(x=>x!==h).sort((x,y)=>x.hp/x.maxHp-y.hp/y.maxHp)[0];if(!a)return false;uFx({k:'ghost',x:h.x,y:h.y,h,t:.5,T:.5});h.x=uClampX(a.x-a.fx*40);h.y=uClampY(a.y-a.fy*40);for(const o of[h,a]){uHeal(o,o.maxHp*.25);o.sh=(o.sh||0)+o.maxHp*.2;uFx({k:'urise',x:o.x,y:o.y,h:o,t:1,T:1,col:'#ffe27a'})}return true},
  ai:h=>allies(h,2500).some(a=>a!==h&&a.hp<a.maxHp*.35&&uFoeHeroes(h,a.x,a.y,500).length>0)},
 aurel:{n:"Last Stand",t:"point",r:400,cd:110,col:"#ffb84a",d:"Plant the great banner for 6s: allies within 300 of it can’t drop below 1 health, deal 25% more damage and regain 3% health per second; enemies near it when planted are knocked back",
  go(h,P){uFx({k:'ushock',x:P.x,y:P.y,r:300,t:.8,T:.8,col:'#ffb84a'});aoe(h,P.x,P.y,180,UB(h)*1.2,o=>{if(uCanMove(o)){const d=Math.hypot(o.x-P.x,o.y-P.y)||1;o.x=uClampX(o.x+(o.x-P.x)/d*120);o.y=uClampY(o.y+(o.y-P.y)/d*120)}},false,true);for(let i=0;i<12;i++)uLater(i*.5,()=>{for(const a of heroes())if(!a.dead&&a.team===h.team&&Math.hypot(a.x-P.x,a.y-P.y)<300){a.guardT=Math.max(a.guardT||0,.6);a.furyT=Math.max(a.furyT||0,.6);uHeal(a,a.maxHp*.015)}});return true},
  ai:h=>uFoeHeroes(h,h.x,h.y,450).length>=1&&allies(h,400).length>=2},
 coppel:{n:"Grand Puppet Show",t:"target",r:450,cd:100,col:"#d88aff",d:"Attach strings to an enemy hero for 2.5s: they are forced to walk to you and can’t cast, take 10% more damage, then the strings snap for heavy damage",
  go(h,P){const o=P.t||uBest(h,450);if(!o)return false;o.tauntT=2.5;o.tauntBy=h;o.silT=Math.max(o.silT||0,2.5);o.vulnT=G.T+2.5;uFx({k:'umark',x:o.x,y:o.y,h:o,t:2.5,T:2.5,col:'#d88aff'});uLater(2.5,()=>{if(h.dead||o.dead)return;hurt(h,o,UB(h)*2.2);uFx({k:'ushock',x:o.x,y:o.y,r:140,t:.6,T:.6,col:'#d88aff'})});return true},
  ai:h=>uBest(h,430)},
};
if(typeof preloadHeroArt==="function")preloadHeroArt();
// fill the portrait cache now, while the scripts are loading, not when a lobby message arrives
if(!globalThis.__server&&typeof portrait==="function")for(const k in HEROES)portrait(HEROES[k]);
}
if(typeof ULT!=="undefined"&&HEROES.korrgan&&!HEROES.korrgan.ult){
// Wired on the second load, after ultra.js, gfx.js and ultrafx.js, so these wraps sit outside every earlier one.
Object.assign(ULT,H2ULT);for(const k in H2ULT)HEROES[k].ult=H2ULT[k];
{const _mk=mkHero;mkHero=function(key,team,ai,lane){const h=_mk(key,team,ai,lane);if(key==='korrgan')h.kbImm=1;return h}}
{const _d=dash;dash=function(u,dx,dy,dist){if(u&&u.kbImm)return;return _d(u,dx,dy,dist)}}
{const _ps=petSpawn;petSpawn=function(h,kind,p){_ps(h,kind,p);const u=G.units[G.units.length-1];if(!u||u.owner!==h)return;
  if(kind==='skeleton'){u.r=13;u.rng=30;u.spd=70;u.as=.85}
  else if(kind==='puppet'){u.r=16;u.rng=30;u.spd=58;u.as=.7}}}
{const _z=SK.zone;SK.zone=function(h,t,p,s){const r=_z(h,t,p,s);if(r&&p&&p.heal){const f=G.fields[G.fields.length-1];if(f&&f.src===h)f.heal=p.heal}return r}}
{const _hs=SK.haste;SK.haste=function(h,t,p){const r=_hs(h,t,p);if(r&&p&&p.as){for(const o of(p.ally?allies(h,320):[h])){o.hasteAs=p.as;o.hasteAsT=p.dur}}return r}}
{const _sh=shot;shot=function(h,dx,dy,o){if(h&&h.key==='coppel'&&o){const prev=o.onHit;o.onHit=function(t){const was=G._stunSrc;G._stunSrc=h;try{prev&&prev(t)}finally{G._stunSrc=was}}}
  _sh(h,dx,dy,o);const p=G.projs[G.projs.length-1];if(p&&!p.atk)p.skill=1}}
{const _hm=homing;homing=function(u,t,d,o){_hm(u,t,d,o);const p=G.projs[G.projs.length-1];if(p&&p.atk===false)p.skill=1}}
{const _su=stunU;stunU=function(o,d){_su(o,d);const src=G._stunSrc;if(src&&src.key==='coppel'&&o&&o.kind==='hero'&&o.stunT>0)o.vulnT=G.T+2}}
{const _ca=cast;cast=function(h,i,aim){const was=G._stunSrc;G._stunSrc=h;try{return _ca(h,i,aim)}finally{G._stunSrc=was}}}
{const _oc=onCastPassive;onCastPassive=function(h,i){_oc(h,i);if(h.key==='dhoruk')h.echoT=G.T+2}}
{const _ab=asBonus;asBonus=function(u){return _ab(u)+(u.hasteAsT>0?(u.hasteAs||0):0)}}
{const _sp=spdOf;spdOf=function(u){let v=_sp(u);if(!u||u.kind!=='hero')return v;let m=1;
  if(u.key==='kagero'&&u.shinT>G.T)m+=.4;
  if(u.key==='corvin'&&u._carrion)m+=.15;
  if(u.key==='pip'&&u.hidden)m+=.1;
  return v*m}}
{const _po=passOut;passOut=function(src,t,a,atk){a=_po(src,t,a,atk);if(!src||src.kind!=='hero'||!t)return a;const k=src.key;
  if(k==='torva')a*=1+.06*(src.show||0);
  if(k==='kitsu')a*=1+.02*(src.tails||0);
  if(k==='morwen'&&!atk)a*=1+.02*(src.souls||0);
  if(k==='selune'&&!atk)a*=src.hidden?1.2:1.1;
  if(k==='ixa'&&(t.stunT>0||t.airT>0))a*=1.2;
  if(k==='ashkar'&&atk&&t.slowT>0){a*=1.12;t.slowT=Math.max(t.slowT,.5)}
  if(k==='ashkar'&&src.ultK==='ashkar'&&src.ultA>0)a*=1.2;
  if(k==='ironhoof'&&atk&&(src.mom||0)>=300){a*=1.4;t.slowT=Math.max(t.slowT||0,1);t.slow=Math.max(t.slow||0,.3);src.mom=0}
  if(k==='sevra'&&atk&&t.kind!=='tower'&&t.kind!=='crate'){t.venT=3;t.venSrc=src;if(!(t.venX>1))t.venX=1}
  if(k==='sumi'){if(!atk)t.inkT=G.T+3;else if(t.inkT>G.T){a*=1.3;t.inkT=0}}
  if(k==='atalan'&&atk){a*=1+Math.min(.08,dist(src,t)/100*.02);t.revT=G.T+2}
  if(k==='yara'&&atk&&t.kind!=='tower'){t.ntx=Math.min(5,(t.ntxT>G.T?t.ntx:0)+1);t.ntxT=G.T+1;t.slowT=Math.max(t.slowT||0,1);t.slow=Math.max(t.slow||0,.04*t.ntx)}
  if(k==='tempra'&&!atk&&t.kind==='hero'&&src.cds)src.cds[1]=Math.max(0,(src.cds[1]||0)-.5);
  if(k==='rani'&&atk){src._rh=src._rht===t?(src._rh||0)+1:1;src._rht=t;
    if(src._rh%3===0){const extra=G.units.filter(o=>o!==t&&!o.dead&&o.team!==src.team&&o.kind!=='tower'&&o.kind!=='crate'&&o.kind!=='ward'&&dist(t,o)<220).sort((x,y)=>dist(t,x)-dist(t,y)).slice(0,2);
      for(const o of extra)homing(src,o,a*.6,{v:520,r:5,col:src.col,atk:false})}}
  if(src.auraDmg)a*=1+src.auraDmg;
  return a}}
{const _pi=passIn;passIn=function(t,src,a,atk){a=_pi(t,src,a,atk);if(!t||t.kind!=='hero')return a;
  if(t.key==='korrgan'&&!t.mv)a*=.9;
  if(t.key==='dhoruk'&&t.echoT>G.T)a*=.85;
  if(t.key==='emberhide'&&atk&&src&&src.kind!=='tower'&&src.kind!=='crate'&&src.kind!=='point'){src.burnT=2;src.burnSrc=t}
  if(t.vulnT>G.T)a*=1.1;
  return a}}
function h2miss(t,txt){G.fx.push({k:'num',x:t.x,y:t.y-(t.r||12)-10,t:.55,T:.55,txt:txt,sz:14,col:'#d9cbb4'});UI.flashFor(t,txt)}
{const _hu=hurt;hurt=function(src,t,a,atk){
  if(t&&!t.dead&&atk&&t.kind==='hero'){
    if(t.ultK==='liang'&&t.ultA>0&&Math.random()<.5){h2miss(t,'Dodge');return}
    if(t.key==='liang'&&Math.random()<.2){h2miss(t,'Dodge');return}}
  if(t&&t.key==='pip'&&!atk&&src&&src.kind==='hero'){const p=G.projs.find(q=>q&&q.skill&&q.src===src&&Math.hypot((q.x||0)-t.x,(q.y||0)-t.y)<(t.r||18)+(q.r||8)+16);
    if(p&&Math.random()<.15){p.life=0;h2miss(t,'Dodge');return}}
  return _hu(src,t,a,atk)}}
{const _ta=tryAttack;tryAttack=function(u,t){
  if(u&&t&&!t.dead&&u.blindT>G.T&&u.atkCd<=0){const base=u.kind==='hero'?u.st.rng:u.rng,rng=base+(t.r||0)+(u.r||0)*.5;
    if(dist(u,t)<=rng&&!(t.kind==='tower'&&guarded(t))&&Math.random()<.5){const as=u.kind==='hero'?u.st.as*(1+(u.rageT>0?u.rageV:0)+asBonus(u)):(u.as||.8);
      u.atkCd=1/Math.max(.05,as);u.atkA=1;if(u.kind==='hero'){u.stealthT=0;face(u,t)}
      G.fx.push({k:'num',x:t.x,y:t.y-(t.r||12)-8,t:.55,T:.55,txt:'Miss',sz:14,col:'#c9b4e0'});return true}}
  return _ta(u,t)}}
{const _heal=healU;healU=function(u,a,quiet){if(u&&u.healBlockT>G.T)return;return _heal(u,a,quiet)}}
{const _die=die;die=function(t,src){
  if(t&&!t.dead&&t.kind==='hero'&&t.key==='mortis'&&!(t.dlCd>G.T)){t.hp=1;t.sh=(t.sh||0)+t.maxHp*.15;t.dlCd=G.T+90;t.stunT=0;UI.flashFor(t,'Deathless');G.fx.push({k:'ring',x:t.x,y:t.y,r:40,t:.5,T:.5,col:'#9fb6a6'});return}
  const was=t&&t.dead;const credit=t&&t.kind==='hero'&&!was?[src,...(t.contrib?[...t.contrib.keys()]:[])]:[];
  const r=_die(t,src);
  if(t&&!was&&t.dead){
    if(src&&src.kind==='hero'&&src.duel===t&&src.duelT>G.T){src.ultCd=0;src.duel=null;UI.flashFor(src,'The pit resets')}
    if(t.kind==='hero'){for(const h of new Set(credit)){if(!h||h.kind!=='hero'||h.dead||h.team===t.team)continue;
      if(h.key==='torva')h.show=Math.min(5,(h.show||0)+1);
      if(h.key==='kitsu')h.tails=Math.min(9,(h.tails||0)+1)}
      if(t.key==='kitsu')t.tails=Math.max(0,(t.tails||0)-3)}
    if(t.kind!=='tower'&&t.kind!=='crate'&&t.kind!=='ward'){for(const h of heroes())if(!h.dead&&h.key==='morwen'&&h.team!==t.team&&dist(h,t)<500)h.souls=Math.min(10,(h.souls||0)+1)}}
  return r}}
{const _rv=revive;revive=function(h){_rv(h);h._hist=null;h._ha=0}}
{const _ai=aiCast;aiCast=function(h,t){const healthy=h.key==='tempra'&&h.hp>=h.maxHp*.75&&G.T-(h.hitT||-9)>2;
  if(healthy)SELF.delete('rewind');
  try{if(h.key==='tempra'&&!healthy){const i=h.H.sk.findIndex(s=>s.t==='rewind');if(i>=0&&skReady(h,i)&&h.cds[i]<=0&&cast(h,i))return}
    return _ai(h,t)}finally{SELF.add('rewind')}}}
HOOK.update.push(dt=>{
  for(const h of heroes()){if(h.dead)continue;
    h._ha=(h._ha||0)+dt;while(h._ha>=.25){h._ha-=.25;const hist=h._hist||(h._hist=[]);hist.push({x:h.x,y:h.y,hp:h.hp});if(hist.length>16)hist.shift()}
    if(h.hasteAsT>0)h.hasteAsT-=dt;
    if(h.key==='kagero'){if((h._stl||0)>0&&!(h.stealthT>0))h.shinT=G.T+1.5;h._stl=h.stealthT||0}
    if(h.key==='ironhoof'){if(h._lx!=null){const d=Math.hypot(h.x-h._lx,h.y-h._ly);if(d>1&&d<400)h.mom=(h.mom||0)+d}h._lx=h.x;h._ly=h.y}
    if(h.key==='corvin'){let near=false;for(const o of heroes())if(!o.dead&&o.team!==h.team&&o.hp<o.maxHp*.3){o.vis=true;o.hidden=false;if(o.seen)o.seen[h.team]=true;if(dist(h,o)<600)near=true}h._carrion=near}
    if(h.ultK==='dhoruk'&&h.ultA>0){if(h._bt==null)h._bt=.4;h._bt-=dt;if(h._bt<=0&&(h._bn||0)<3){h._bn=(h._bn||0)+1;h._bt=1;aoe(h,h.x,h.y,300,UB(h)*1.1,CC({sil:1,slow:.4,dur:1.2}),false,true);uFx({k:'ushock',x:h.x,y:h.y,r:300,t:.55,T:.55,col:'#e0a94a'});shake(h===G.me?5:0)}}
    if(h.ultK==='ashkar'&&h.ultA>0){h._st=(h._st||0)-dt;if(h._st<=0){h._st=.5;for(const o of uFoes(h,h.x,h.y,320)){if(!(o.ccImm>0)){o.slowT=Math.max(o.slowT||0,.6);o.slow=Math.max(o.slow||0,.3)}o.blindT=G.T+.6}}}
    if(h.ultK==='liang'&&h.ultA>0){h._lt=(h._lt==null?1:h._lt)-dt;if(h._lt<=0){h._lt=.5;aoe(h,h.x,h.y,260,UB(h)*.55,null,false,true);for(const o of uFoes(h,h.x,h.y,260))if(uCanMove(o)){const d=Math.hypot(o.x-h.x,o.y-h.y)||1;o.x=uClampX(o.x+(o.x-h.x)/d*40);o.y=uClampY(o.y+(o.y-h.y)/d*40)}}}
    if(h.ultK==='corvin'&&h.ultA>0){h._ch=h._ch||new Set();for(const o of uFoeHeroes(h,h.x,h.y,60))if(!h._ch.has(o)){h._ch.add(o);hurt(h,o,UB(h)*1.6);o.blindT=G.T+2}}
    if(h.ultK==='rani'&&h.ultA>0){h._rt=(h._rt||0)-dt;if(h._rt<=0){h._rt=.4;aoe(h,h.x,h.y,360,UB(h)*.35,null,false,true)}}
    if(h.key==='yara'){let inSpore=false;for(const f of G.fields)if(f.ult&&f.src===h&&Math.hypot(h.x-f.x,h.y-f.y)<f.r)inSpore=true;if(inSpore)h.stealthT=Math.max(h.stealthT||0,.35)}}
  for(const h of heroes())h.auraDmg=0;
  for(const h of heroes()){if(h.dead)continue;
    if(h.key==='oru')for(const o of heroes())if(o!==h&&!o.dead&&o.team===h.team&&dist(o,h)<320)healU(o,o.maxHp*(o.hp<o.maxHp*.3?.01:.005)*dt,true);
    if(h.key==='aurel')for(const o of heroes())if(!o.dead&&o.team===h.team&&dist(o,h)<320)o.auraDmg=Math.max(o.auraDmg||0,.06);
    if(h.key==='wren'&&heroes().some(o=>!o.dead&&o.team!==h.team&&dist(o,h)<400))for(const o of heroes())if(!o.dead&&o.team===h.team&&dist(o,h)<300&&!(o.shepT>G.T)){o.sh=(o.sh||0)+o.maxHp*.06;o.shepT=G.T+12}}
  for(const u of G.units){if(u.dead)continue;
    if(u.revT>G.T){u.vis=true;u.hidden=false;if(u.seen)u.seen=[true,true]}
    if(u.venT>0){u.venT-=dt;u._vt=(u._vt||0)-dt;if(u._vt<=0){u._vt=.5;const src=u.venSrc;if(src&&!src.dead&&u.kind!=='tower'&&u.kind!=='crate'){let d=u.maxHp*.015*(u.venX||1)*.5;if(u.kind==='monster')d=Math.min(d,30);hurt(src,u,d)}}if(u.venT<=0){u.venX=0;u._vt=0}}}
  for(const f of G.fields){if(!(f.heal>0)||!f.src||f.src.dead)continue;f._ht=(f._ht||0)-dt;if(f._ht<=0){f._ht=.5;for(const a of heroes())if(!a.dead&&a.team===f.src.team&&Math.hypot(a.x-f.x,a.y-f.y)<f.r+a.r)healU(a,a.maxHp*f.heal*.5)}}
});
{const _dh=drawHero;drawHero=function(h){if(h&&h.hidden&&G.me&&h.team!==G.me.team&&!h.vis)return _dh(h);const r=_dh(h);if(!h||h.dead||!h.kind)return r;h2marks(h);return r}}
function h2marks(h){const y=h.y-(h.r||17)-46;let i=0;const mark=(col,draw)=>{const x=h.x-16+i*14;i++;cx.save();cx.translate(x,y);draw(col);cx.restore()};
  if(h.blindT>G.T)mark('#c9b4e0',()=>{cx.strokeStyle='#c9b4e0';cx.lineWidth=2;cx.beginPath();cx.ellipse(0,0,6,3.2,0,0,7);cx.stroke();cx.beginPath();cx.moveTo(-6,4);cx.lineTo(6,-4);cx.stroke()});
  if(h.healBlockT>G.T)mark('#9fb6a6',()=>{cx.strokeStyle='#9fb6a6';cx.lineWidth=2;cx.beginPath();cx.moveTo(-5,0);cx.lineTo(5,0);cx.moveTo(0,-5);cx.lineTo(0,5);cx.stroke();cx.beginPath();cx.moveTo(-6,5);cx.lineTo(6,-5);cx.stroke()});
  if(h.venT>0)mark('#7dffa8',()=>{cx.fillStyle='#7dffa8';cx.beginPath();cx.arc(0,-2,3,0,7);cx.fill();cx.beginPath();cx.moveTo(-2,0);cx.lineTo(0,6);cx.lineTo(2,0);cx.fill()});
  if(h.echoT>G.T)mark('#e0a94a',()=>{cx.strokeStyle='#e0a94a';cx.lineWidth=1.6;cx.beginPath();cx.arc(0,0,5,0,7);cx.stroke()})}
{const _dm=drawMinion;drawMinion=function(u){if(u.pet==='skeleton'||u.pet==='puppet'){h2pet(u);return}return _dm(u)}}
function h2pet(u){const L=u.airT>0?Math.sin((1-u.airT/(u.airT0||1))*Math.PI)*34:0,x=u.x,y=u.y-L,r=(u.r||14)*1.65;
  cx.fillStyle='rgba(0,0,0,.35)';cx.beginPath();cx.ellipse(x,u.y+r*.45,r*.9,r*.28,0,0,7);cx.fill();
  if(u.pet==='skeleton'){cx.fillStyle='#e8e2d4';cx.fillRect(x-3,y-r*.2,6,r);cx.strokeStyle='#cfc6b4';cx.lineWidth=1.2;for(let i=0;i<3;i++){cx.beginPath();cx.moveTo(x-4,y+i*4);cx.lineTo(x+4,y+i*4);cx.stroke()}
    cx.fillStyle='#f4f0e6';cx.beginPath();cx.arc(x,y-r*.55,r*.55,0,7);cx.fill();cx.fillStyle='#1b140c';cx.fillRect(x-3,y-r*.7,2,2);cx.fillRect(x+1,y-r*.7,2,2);
    cx.strokeStyle='#d9d0c0';cx.beginPath();cx.moveTo(x-r*.9,y-2);cx.lineTo(x-r*1.5,y-r*.8);cx.moveTo(x+r*.5,y);cx.lineTo(x+r*1.3,y-r*.2);cx.stroke();
    cx.strokeStyle='#c9b48a';cx.beginPath();cx.moveTo(x+r*.7,y+2);cx.lineTo(x+r*1.5,y-r);cx.stroke()}
  else{cx.strokeStyle='rgba(216,138,255,.85)';cx.lineWidth=1;cx.beginPath();cx.moveTo(x-10,y-r*1.8);cx.lineTo(x+10,y-r*1.8);cx.moveTo(x,y-r*2.1);cx.lineTo(x,y-r*1.5);cx.stroke();
    cx.beginPath();cx.moveTo(x-6,y-r*1.8);cx.lineTo(x-4,y-r*.9);cx.moveTo(x,y-r*1.8);cx.lineTo(x,y-r);cx.moveTo(x+6,y-r*1.8);cx.lineTo(x+4,y-r*.9);cx.stroke();
    cx.fillStyle='#8a5a32';cx.fillRect(x-r*.45,y-r*.2,r*.9,r*1.05);cx.fillStyle='#c9844a';cx.fillRect(x-r*.45,y-r*.2,r*.9,r*.2);
    cx.fillStyle='#e6c39a';cx.beginPath();cx.arc(x,y-r*.55,r*.42,0,7);cx.fill();cx.fillStyle='#1b140c';cx.fillRect(x-3,y-r*.62,2,2);cx.fillRect(x+1,y-r*.62,2,2);
    cx.strokeStyle='#6b3e22';cx.lineWidth=2;cx.beginPath();cx.moveTo(x-r*.5,y);cx.lineTo(x-r,y+r*.3);cx.moveTo(x+r*.5,y);cx.lineTo(x+r,y+r*.3);cx.stroke();
    cx.fillStyle='#d88aff';cx.fillRect(x-2,y-r*.15,4,4)}
  bar(x,y-r-16,28,3,u.hp/u.maxHp,TC[u.team])}
}
}
