# Ascent Arena - Heroes 2 (25 new heroes)

Data: heroes-2.json (full data) and heroes-2.js (the blocks that were pasted into js/heroes2.js). The roster is live: js/heroes2.js registers all 25, their passives, finishers and level-10 ultimates. Art: assets/heroes/portraits/<key>.webp (512x680), assets/heroes/sprites/<key>.webp (384x384, transparent).

## Tanks

### Korrgan (`korrgan`) - Chained ship anchor
*Immovable dwarf harbour-guard who hooks divers in and drops an anchor that launches the whole fight.*  
Lore: The harbour sank. He walked out of the sea dragging its anchor.  
- **Basic attack:** `cleave3` (range 100)
- **Passive - Ballast:** Can’t be knocked up or knocked back, and takes 10% less damage while standing still.
- **Skill 1 - Anchor Toss** (`pull`, 10s cd, range 400) {"m":1.3}
- **Skill 2 - Barnacle Hide** (`shield`, 14s cd, range 0) {"m":1.8}
- **Skill 3 - Drop Anchor** (`nova`, 30s cd, range 170) {"m":2.5,"r":180,"air":1.1,"slow":0.4,"dur":2}
- **Finisher - Keelhaul:** every 4 attacks, `knock` {"m":1.8,"d":140}
- **Level-10 Ultimate - Leviathan Chain** (line, range 700, 90s cd): Hurl the anchor down a long line. It hooks every enemy it passes and reels them all back to your feet, then slams down for a 1s knock-up
- Balance start: dmg x1.2, hp x1.15

### Dhoruk (`dhoruk`) - Giant bronze temple bell (shield and hammer)
*Bald monk-giant whose bell silences casters and drags every enemy’s attention onto himself.*  
Lore: A temple giant who rings his bronze bell once for every oath kept.  
- **Basic attack:** `splash` (range role default)
- **Passive - Echoing Hide:** After casting a skill, takes 15% less damage for 2 seconds.
- **Skill 1 - Toll** (`silence`, 10s cd, range 130) {"m":1.1,"r":135,"sil":1}
- **Skill 2 - Bell Ward** (`shield`, 15s cd, range 0) {"m":1.5,"ally":1}
- **Skill 3 - Great Toll** (`taunt`, 28s cd, range 190) {"r":190,"dur":1.8}
- **Finisher - Resonance Ring:** every 3 attacks, `shock` {"m":1.4,"r":110,"slow":0.3}
- **Level-10 Ultimate - Bell of Ages** (self, range 300, 95s cd): Drop the great bell over yourself for 3s: you are untargetable inside it, and it tolls three times, each toll damaging, silencing (1s) and slowing enemies within 300
- Balance start: dmg x1.15, hp x1.12

### Emberhide (`emberhide`) - Spiked obsidian flail
*Lava salamander bruiser who bulldozes in and turns the ground into an erupting trap.*  
Lore: A salamander chieftain who sleeps in volcanoes to keep warm.  
- **Basic attack:** `melee` (range role default)
- **Passive - Molten Core:** Enemies that hit Emberhide with basic attacks are set alight for 2 seconds.
- **Skill 1 - Molten Rush** (`charge`, 9s cd, range 220) {"m":1.2,"len":220,"air":0.4}
- **Skill 2 - Magma Shell** (`shield`, 14s cd, range 0) {"m":1.8}
- **Skill 3 - Eruption** (`zone`, 28s cd, range 220) {"m":0.8,"r":160,"dur":4,"slow":0.4,"air":0.8}
- **Finisher - Cinder Slam:** every 4 attacks, `shock` {"m":1.6,"r":115}
- **Level-10 Ultimate - Volcano Heart** (point, range 450, 95s cd): Burrow and burst up under a spot as a volcano: knock enemies up for 1s, gain a 30% max-health shield, and leave a lava pool that burns for 4s
- Balance start: dmg x1.2, hp x1.2

### Mortis (`mortis`) - Stone sarcophagus lid on chains (shield) and grave-iron mace
*Undead knight who walls off escapes and refuses to let anyone, himself included, die.*  
Lore: Buried with honours. Got up anyway. The war wasn’t finished.  
- **Basic attack:** `cleave3` (range role default)
- **Passive - Deathless:** Once every 90 seconds, a killing blow leaves Mortis at 1 health and shields him for 15% of max health.
- **Skill 1 - Coffin Slam** (`bash`, 7s cd, range 100) {"m":1.5,"stun":1.1}
- **Skill 2 - Grave Rampart** (`wall`, 16s cd, range 260) {"dur":4,"n":6}
- **Skill 3 - Undying Vigil** (`guardian`, 55s cd, range 400) {"dur":2.5}
- **Finisher - Burial Blow:** every 4 attacks, `smite` {"m":1.9,"stun":0.5}
- **Level-10 Ultimate - Entomb** (target, range 500, 90s cd): Seal an enemy hero inside a stone coffin for 1.5s (stunned and unhealable), then it bursts for heavy damage around them
- Balance start: dmg x1.1, hp x1.18
- **Engine work:** healBlockT (optional): healU skips heals on units with healBlockT>G.T

## Fighters

### Torva (`torva`) - Weighted gladiator net and short gladius
*Arena gladiatrix who nets a target, rushes in and locks them inside a cheering ring.*  
Lore: Freed from the pits after 300 wins. She went back for the crowd.  
- **Basic attack:** `stack` (range 84)
- **Passive - Showboat:** Each hero takedown gives +6% damage for the rest of the match, up to 5 stacks.
- **Skill 1 - Net Cast** (`bolt`, 8s cd, range 320) {"m":1.1,"stun":0.8,"v":520,"range":340,"w":16}
- **Skill 2 - Gladius Rush** (`dash`, 7s cd, range 200) {"m":1.3,"reset":1}
- **Skill 3 - Crowd Pleaser** (`arena`, 32s cd, range 300) {"r":165,"dur":3.5,"m":1.5}
- **Finisher - Thumbs Down:** every 4 attacks, `exec` {"m":1.9,"miss":0.2}
- **Level-10 Ultimate - Champion of the Pit** (target, range 450, 85s cd): Challenge an enemy hero to a 4s duel: you are both trapped in a small ring, you take 30% less damage, and winning the duel resets this cooldown
- Balance start: dmg x0.95, hp x0.97
- **Engine work:** die hook: if killer.duel===victim && killer.duelT>G.T then killer.ultCd=0

### Ashkar (`ashkar`) - Twin golden khopesh sickle-swords
*Desert duelist who blinks through sand, spins up a slowing storm and cleaves a sun-line.*  
Lore: Last blade of a buried desert empire, still guarding its sun-gate.  
- **Basic attack:** `double` (range role default)
- **Passive - Desert Wind:** Basic attacks on slowed targets deal +12% damage and keep the slow going 0.5s longer.
- **Skill 1 - Sandstep** (`blink`, 8s cd, range 220) {"d":220}
- **Skill 2 - Sand Spiral** (`nova`, 9s cd, range 120) {"m":1.4,"r":125,"slow":0.35,"dur":1.5}
- **Skill 3 - Sunscourge** (`line`, 22s cd, range 400) {"m":3,"len":400,"w":28}
- **Finisher - Twin Crescent:** every 3 attacks, `spin` {"m":1.5,"r":110}
- **Level-10 Ultimate - Sandstorm Sovereign** (self, range 320, 85s cd): Become a living sandstorm for 5s: enemies within 320 are blinded (basic attacks miss 50%) and slowed 30%, and you deal 20% more damage
- Balance start: dmg x0.95, hp x0.98
- **Engine work:** ultK "ashkar" tick: every .5s CC slow .3 on uFoes within 320 and set o.blindT=G.T+.6; tryAttack: 50% miss when attacker.blindT>G.T

### Ironhoof (`ironhoof`) - Long bronze war-glaive
*Centaur chief who tramples through lines and gallops his whole team into the fight.*  
Lore: A centaur war-chief whose hooves were shod with a fallen king’s crown.  
- **Basic attack:** `cleave3` (range 115)
- **Passive - Momentum:** The first basic attack after moving 300 units deals +40% damage and slows 30% for 1s.
- **Skill 1 - Trample** (`charge`, 8s cd, range 240) {"m":1.2,"len":240,"air":0.5}
- **Skill 2 - Glaive Sweep** (`nova`, 9s cd, range 130) {"m":1.4,"r":135}
- **Skill 3 - Thunder Gallop** (`haste`, 24s cd, range 0) {"v":0.6,"dur":4,"ally":1}
- **Finisher - Hoofquake:** every 4 attacks, `shock` {"m":1.6,"r":120,"stun":0.4}
- **Level-10 Ultimate - Warherd Charge** (line, range 800, 85s cd): Lead a stampede of spectral centaurs down a long line: you dash with them, every enemy in the path is knocked up for 0.8s, and nearby allies move 40% faster for 4s
- Balance start: dmg x0.93, hp x1.0

### Liang (`liang`) - Three-section jade staff (sanjiegun) and a wine gourd
*Drunken-fist monk who sways out of hits and whips a three-section staff into an attack-speed frenzy.*  
Lore: Swears the gourd is only tea. The masters of nine temples disagree.  
- **Basic attack:** `double` (range 92)
- **Passive - Tipsy:** 20% chance to sway out of an incoming basic attack, taking no damage.
- **Skill 1 - Drunken Sway** (`roll`, 8s cd, range 140) {}
- **Skill 2 - Whirling Staff** (`nova`, 8s cd, range 110) {"m":1.3,"r":115,"stun":0.5}
- **Skill 3 - Hundred Section Storm** (`frenzy`, 22s cd, range 0) {"dur":5}
- **Finisher - Dragon Uppercut:** every 4 attacks, `knock` {"m":1.7,"d":120}
- **Level-10 Ultimate - Eight Immortals** (self, range 260, 80s cd): Take a long swig and go wild for 4s: untargetable for the first 1s, then every 0.5s you whirl the staff around you, hurting and pushing enemies, and you dodge 50% of basic attacks
- Balance start: dmg x0.9, hp x0.95
- **Engine work:** ultK "liang" tick: every .5s aoe(h,h.x,h.y,260,UB(h)*.55) and push foes 40 units out; passIn dodge chance .5 while ultK is liang

### Sevra (`sevra`) - Segmented whip-sword (chain blade)
*Noble duelist whose whip-sword lashes from long reach and dances through five enemies.*  
Lore: A duchess who forged her whip from her family’s heirloom sword. Twice.  
- **Basic attack:** `pierce` (range 125)
- **Passive - Venomed Edge:** Basic attacks apply venom: 1.5% of the target’s max health per second for 3s (refreshes).
- **Skill 1 - Serpent Lash** (`pull`, 10s cd, range 360) {"m":1.2}
- **Skill 2 - Coil** (`nova`, 9s cd, range 120) {"m":1.3,"r":125,"slow":0.45,"dur":1.8}
- **Skill 3 - Serpent Dance** (`phase`, 26s cd, range 320) {"m":1.5,"n":5}
- **Finisher - Viper Strike:** every 4 attacks, `lance` {"m":1.7,"len":250,"w":18}
- **Level-10 Ultimate - Thousand Coils** (self, range 300, 85s cd): Unfurl the whip-sword into a spinning ring of blades: after 0.5s every enemy within 300 is pulled to you and bound for 1.2s, and venom on them is tripled for 4s
- Balance start: dmg x0.95, hp x0.96

## Assassins

### Kagero (`kagero`) - Kusarigama (sickle on a weighted chain)
*Masked shinobi who reels victims in with a chain-sickle, vanishes in smoke and reaps the wounded.*  
Lore: The clan erased his name. He returned the favour, one member at a time.  
- **Basic attack:** `double` (range role default)
- **Passive - Shinobi:** Leaving stealth grants +40% move speed for 1.5 seconds.
- **Skill 1 - Chain Snare** (`pull`, 10s cd, range 380) {"m":1.2}
- **Skill 2 - Smoke Bomb** (`stealth`, 14s cd, range 0) {"dur":2.5}
- **Skill 3 - Shadow Harvest** (`execute`, 22s cd, range 130) {"m":2.2,"miss":0.3}
- **Finisher - Sickle Arc:** every 4 attacks, `crit` {"m":2.4}
- **Level-10 Ultimate - Shadow Clan** (target, range 650, 80s cd): Split into four shadows that strike an enemy hero from every side (4 hits), then reappear behind them. Heroes left under 15% health are executed
- Balance start: dmg x1.08, hp x1.04

### Kitsu (`kitsu`) - Twin steel war-fans (tessen) edged with foxfire
*Trickster fox spirit who throws foxfire, leaves a decoy, and flickers through four foes.*  
Lore: A nine-tailed fox spirit who trades in favours and collects in tails.  
- **Basic attack:** `stack` (range role default)
- **Passive - Nine Lives:** Every hero takedown grows a spirit tail (max 9): +2% damage per tail. Dying drops 3 tails.
- **Skill 1 - Foxfire** (`fan`, 7s cd, range 260) {"m":0.8,"n":3,"range":300}
- **Skill 2 - Fox Feint** (`clone`, 16s cd, range 0) {"dur":5}
- **Skill 3 - Ninetail Rush** (`phase`, 24s cd, range 320) {"m":1.7,"n":4}
- **Finisher - Spirit Flame:** every 3 attacks, `shock` {"m":1.4,"r":80}
- **Level-10 Ultimate - Spirit Bloom** (self, range 400, 85s cd): Release nine foxfire wisps that orbit you for 5s and dart one by one at the nearest enemy hero (each hits hard), while you move 30% faster
- Balance start: dmg x1.1, hp x1.05

### Ixa (`ixa`) - Twin venom katars (punch-daggers) and spider legs
*Spider assassin who webs a target, lays hidden snares and pounces for the kill.*  
Lore: The jungle’s queen weaves her webs across every lane she owns.  
- **Basic attack:** `melee` (range role default)
- **Passive - Brood Mother:** +20% damage to stunned or rooted targets.
- **Skill 1 - Web Line** (`bolt`, 8s cd, range 340) {"m":1.1,"stun":0.8,"v":600,"range":360,"w":14}
- **Skill 2 - Silk Snare** (`trap`, 8s cd, range 260) {"m":1.4,"stun":1.1}
- **Skill 3 - Venom Pounce** (`leap`, 22s cd, range 300) {"m":2.6,"r":100,"air":0.5}
- **Finisher - Necrotic Bite:** every 4 attacks, `drain` {"m":1.9,"heal":0.5}
- **Level-10 Ultimate - Cocoon** (target, range 350, 85s cd): Leap onto an enemy hero and wrap them in silk: they are stunned for 1.6s while you bite three times, healing for half the damage
- Balance start: dmg x1.08, hp x1.04

### Corvin (`corvin`) - Hidden wrist blades and a flock of ravens
*Raven-masked hunter who shifts into a burst of feathers and finishes anyone who is low.*  
Lore: Wherever the ravens gather, someone is about to have a very bad day.  
- **Basic attack:** `double` (range role default)
- **Passive - Carrion Sight:** Enemy heroes below 30% health are revealed to Corvin, and he moves 15% faster toward them.
- **Skill 1 - Raven Shift** (`blink`, 7s cd, range 240) {"d":240}
- **Skill 2 - Murder of Crows** (`fan`, 8s cd, range 280) {"m":0.75,"n":6,"range":300}
- **Skill 3 - Final Feather** (`execute`, 24s cd, range 130) {"m":2.3,"miss":0.35}
- **Finisher - Gutting Talon:** every 4 attacks, `exec` {"m":1.8,"miss":0.15}
- **Level-10 Ultimate - Unkindness** (self, range 1200, 90s cd): Become a flock of ravens for 3s: untargetable, 60% faster, and every enemy hero you fly through is shredded and blinded (attacks miss 50%) for 2s
- Balance start: dmg x1.07, hp x1.04
- **Engine work:** ultK "corvin" tick: foes within 60 not in h._ch get hurt(UB*1.6) and blindT=G.T+2 (blind = 50% basic-attack miss, shared with Ashkar)

## Mages

### Morwen (`morwen`) - Bone-bound grimoire and skull-topped wand
*Necromancer who bounces soul bolts, raises a skeleton bodyguard and floods the area with grasping dead.*  
Lore: She reads her grimoire aloud. The graveyard always answers.  
- **Basic attack:** `bounce` (range role default)
- **Passive - Soul Harvest:** Each enemy that dies near her stores a soul (max 10); each soul adds 2% skill damage.
- **Skill 1 - Soul Bolt** (`bolt`, 5s cd, range 320) {"m":1.5,"boom":60,"v":460,"range":340}
- **Skill 2 - Raise Dead** (`summon`, 18s cd, range 0) {"pet":"skeleton","dur":12,"m":0.5,"hp":380}
- **Skill 3 - Grave Tide** (`zone`, 26s cd, range 280) {"m":0.9,"r":170,"dur":5,"slow":0.4}
- **Finisher - Wither:** every 4 attacks, `drain` {"m":1.6,"heal":0.4}
- **Level-10 Ultimate - Army of the Dead** (point, range 600, 100s cd): Tear open the earth: hands root enemies in an area for 1.2s, and four skeleton warriors climb out to fight for 10s (one extra per 3 stored souls)
- Balance start: dmg x0.9, hp x0.94
- **Engine work:** summon pet "skeleton": draw a skeleton warrior (melee rng 30, spd 70); petSpawn handles stats

### Selune (`selune`) - Crescent-moon sceptre
*Moon priestess with long piercing moonbeams, a slowing lunar ring and a giant falling moon.*  
Lore: Priestess of the pale moon. She only fights at night. It is always night where she is.  
- **Basic attack:** `chain` (range role default)
- **Passive - Night Tide:** Skills deal +10% damage, +20% while she is hidden in a bush.
- **Skill 1 - Moonbeam** (`bolt`, 6s cd, range 400) {"m":1.4,"pierce":1,"v":720,"range":420,"w":14}
- **Skill 2 - Lunar Ring** (`nova`, 10s cd, range 140) {"m":0.9,"r":145,"slow":0.5,"dur":2}
- **Skill 3 - Moonfall** (`meteor`, 28s cd, range 340) {"m":3.8,"r":140}
- **Finisher - Crescent:** every 4 attacks, `chain` {"m":1.4,"n":4}
- **Level-10 Ultimate - Eclipse Tide** (line, range 1400, 90s cd): Channel for 0.7s, then sweep a colossal moonbeam across the map: huge damage, a 1.5s 60% slow, and everyone hit is revealed for 4s
- Balance start: dmg x0.88, hp x0.93

### Tempra (`tempra`) - Giant floating golden hourglass
*Chronomancer who slows with sand, rewinds her own mistakes and freezes a whole team in time.*  
Lore: She has seen this fight 400 times. She wins in most of them.  
- **Basic attack:** `frost` (range role default)
- **Passive - Borrowed Time:** Each skill hit on an enemy hero takes 0.5s off Rewind’s cooldown.
- **Skill 1 - Sand of Ages** (`bolt`, 6s cd, range 320) {"m":1.4,"slow":0.5,"dur":2,"v":520,"range":340}
- **Skill 2 - Rewind** (`rewind`, 18s cd, range 0) {"back":3}
- **Skill 3 - Time Stop** (`silence`, 28s cd, range 190) {"m":2,"r":190,"sil":1.5,"stun":1.2}
- **Finisher - Hourstrike:** every 4 attacks, `frost` {"m":1.6,"r":90,"slow":0.5}
- **Level-10 Ultimate - Chrono Break** (self, range 0, 110s cd): Reset time for your team: you and allies within 600 return to where they were 4s ago with the health they had then (if higher), and all their skill cooldowns drop by 4s
- Balance start: dmg x0.9, hp x0.94
- **Engine work:** NEW skill type "rewind" + history buffer: every 0.25s push {x,y,hp} into h._hist for ALL heroes (keep the last 4s, _hist[0] = oldest); the rewind skill teleports Tempra to the entry p.back seconds ago and restores hp to max(now, then); add "rewind" to SELF; SKD.rewind=p=>"Return to where you were "+p.back+"s ago and regain the health you lost"

### Sumi (`sumi`) - Giant calligraphy brush
*Ink-painter mage whose brush strokes cut lines, pool into slowing ink and unleash a painted dragon barrage.*  
Lore: Whatever she paints comes alive. She paints a lot of dragons.  
- **Basic attack:** `rpierce` (range role default)
- **Passive - Wet Ink:** Skill hits mark enemies for 3s; her next basic attack on a marked target deals +30% and removes the mark.
- **Skill 1 - Ink Stroke** (`line`, 6s cd, range 320) {"m":1.5,"len":320,"w":22}
- **Skill 2 - Ink Pool** (`zone`, 12s cd, range 260) {"m":0.6,"r":130,"dur":4,"slow":0.35}
- **Skill 3 - Ink Dragon** (`channel`, 26s cd, range 420) {"m":0.75,"dur":2}
- **Finisher - Splatter:** every 4 attacks, `heavy` {"m":1.8,"r":90}
- **Level-10 Ultimate - Living Masterpiece** (line, range 900, 95s cd): Paint a great ink dragon that surges down a line, knocking enemies up for 0.7s, then coils into an ink lake that slows 40% and silences anyone inside every second for 3s
- Balance start: dmg x0.9, hp x0.94

## Marksmans

### Rani (`rani`) - Twin golden chakrams
*Chakram dancer whose rings bounce between enemies, plus a charged double-chakram that crosses the map.*  
Lore: A temple dancer whose chakrams never land in the same place twice.  
- **Basic attack:** `bounce` (range 205)
- **Passive - Rhythm:** Every 3rd hit in a row on the same target bounces to 2 extra enemies.
- **Skill 1 - Ricochet** (`fan`, 7s cd, range 280) {"m":0.85,"n":3,"range":310}
- **Skill 2 - Dancer’s Step** (`roll`, 8s cd, range 140) {}
- **Skill 3 - Twin Moons** (`windup`, 22s cd, range 900) {"m":3.4,"range":900}
- **Finisher - Blade Dance:** every 3 attacks, `volley` {"m":1.1,"n":2}
- **Level-10 Ultimate - Whirling Halo** (self, range 360, 80s cd): Set six chakrams orbiting you for 5s: they slice every enemy within 360 every 0.4s, and you attack and move 25% faster
- Balance start: dmg x1.1, hp x1.06
- **Engine work:** ultK "rani" tick: every .4s aoe(h,h.x,h.y,360,UB(h)*.35)

### Atalan (`atalan`) - Quiver of barbed bronze javelins
*Amazon huntress who pierces lines of enemies and pins a fleeing target with a stunning sky-javelin.*  
Lore: The amazons’ champion. Her javelins have outrun horses.  
- **Basic attack:** `pierce` (range 210)
- **Passive - Huntress:** Basic attacks deal +2% damage per 100 range to the target (up to +8%) and reveal it for 2s.
- **Skill 1 - Javelin Volley** (`fan`, 7s cd, range 300) {"m":0.9,"n":4,"range":330}
- **Skill 2 - Hunt Sprint** (`haste`, 12s cd, range 0) {"v":0.5,"dur":3}
- **Skill 3 - Skypiercer** (`bolt`, 24s cd, range 700) {"m":3.5,"pierce":1,"stun":0.6,"v":1000,"range":800,"w":14}
- **Finisher - Impale:** every 4 attacks, `rail` {"m":2.2,"range":480}
- **Level-10 Ultimate - Spear of the Sky** (target, range 1100, 90s cd): Mark an enemy hero; after 1s a giant javelin falls on them: heavy damage that grows with missing health, a 1s stun, and a shockwave that slows nearby enemies
- Balance start: dmg x1.1, hp x1.06

### Pip (`pip`) - Leather sling and a pouch of enchanted stones
*Halfling slinger who stuns with a big rock and buries teams under a pebble barrage.*  
Lore: Three feet tall, undefeated, and terribly smug about both.  
- **Basic attack:** `splash` (range 200)
- **Passive - Small Target:** 15% chance to dodge enemy skill projectiles; +10% move speed in bushes.
- **Skill 1 - Big Rock** (`bolt`, 7s cd, range 320) {"m":1.6,"stun":0.9,"v":520,"range":340}
- **Skill 2 - Tumble** (`roll`, 8s cd, range 140) {}
- **Skill 3 - Pebble Storm** (`channel`, 24s cd, range 420) {"m":0.65,"dur":2}
- **Finisher - Lucky Stone:** every 3 attacks, `heavy` {"m":1.7,"r":80}
- **Level-10 Ultimate - Boulder Toss** (point, range 800, 90s cd): Somehow sling an enormous boulder: after 0.9s it crashes onto an area (big damage, 1.2s stun), then rolls onward knocking up anyone it hits
- Balance start: dmg x1.15, hp x1.08

### Yara (`yara`) - Long carved blowgun with poison darts
*Jungle huntress who puts targets to sleep, vanishes into the leaves and rains venom.*  
Lore: You won’t hear the dart. You’ll just feel very, very sleepy.  
- **Basic attack:** `stack` (range 220)
- **Passive - Neurotoxin:** Each basic attack slows the target 4% more (up to 20%) for 1s.
- **Skill 1 - Sleep Dart** (`bolt`, 9s cd, range 380) {"m":1,"stun":1.4,"v":700,"range":400,"w":10}
- **Skill 2 - Camouflage** (`stealth`, 14s cd, range 0) {"dur":3}
- **Skill 3 - Venom Rain** (`zone`, 24s cd, range 320) {"m":0.8,"r":160,"dur":4,"slow":0.3}
- **Finisher - Toxic Barb:** every 4 attacks, `rail` {"m":2.1,"range":500}
- **Level-10 Ultimate - Jungle’s Embrace** (point, range 700, 90s cd): Fill an area with a choking spore cloud for 4s: enemies inside are slowed 40% and poisoned, then fall asleep (1.5s stun) when the cloud bursts
- Balance start: dmg x1.12, hp x1.07
- **Engine work:** optional: stealthT for Yara while inside her own spore field

## Supports

### Oru (`oru`) - Great horned war drum and bone mallets
*Drum shaman whose rhythm heals, whose pulse stuns and whose war chant sends the team in fast and furious.*  
Lore: His drum is the heartbeat of the war-band. When it stops, so do they.  
- **Basic attack:** `heal` (range role default)
- **Passive - Heartbeat:** Nearby allied heroes regenerate 0.5% health per second, doubled below 30% health.
- **Skill 1 - Healing Rhythm** (`heal`, 10s cd, range 0) {"m":2.3}
- **Skill 2 - Earth Pulse** (`nova`, 12s cd, range 140) {"m":1.1,"r":145,"stun":0.9}
- **Skill 3 - War Chant** (`haste`, 26s cd, range 0) {"v":0.35,"dur":5,"ally":1,"as":0.3}
- **Finisher - Drumroll:** every 4 attacks, `mend` {"m":1.2,"heal":2}
- **Level-10 Ultimate - Thunder of the Ancestors** (self, range 550, 100s cd): Beat the war drum for 4s: every second a shockwave heals allies within 550 by 6% and stuns enemies near you for 0.5s, and allies attack 30% faster throughout
- Balance start: dmg x1.0, hp x1.0
- **Engine work:** haste param "as": while the haste is active also add p.as to asBonus

### Wren (`wren`) - Shepherd’s crook with a hanging spirit lantern
*Lantern-keeper who snares with lantern light and plants a beacon that heals allies while burning foes.*  
Lore: She guides lost souls home. Lost armies, too, if they ask nicely.  
- **Basic attack:** `heal` (range role default)
- **Passive - Shepherd:** When a fight starts near her, each ally within 300 gains a 6% max-health shield (once every 12s per ally).
- **Skill 1 - Lantern Snare** (`bolt`, 8s cd, range 340) {"m":1.1,"stun":1.1,"v":520,"range":360}
- **Skill 2 - Guiding Light** (`heal`, 11s cd, range 0) {"m":2.2}
- **Skill 3 - Beacon** (`zone`, 28s cd, range 260) {"m":0.6,"r":180,"dur":5,"heal":0.04}
- **Finisher - Wick Flare:** every 4 attacks, `mend` {"m":1.2,"heal":2.2}
- **Level-10 Ultimate - Lantern Road** (self, range 2500, 110s cd): A road of light carries you to your most endangered allied hero anywhere on the map; then you both heal 25% and gain a shield worth 20% of max health
- Balance start: dmg x0.9, hp x0.95
- **Engine work:** zone param "heal": the field also heals allies inside by p.heal*maxHp per second

### Aurel (`aurel`) - War banner on an iron-tipped standard pole
*Banner knight who rallies, shields and taunts, buffing every ally fighting under his flag.*  
Lore: He carried the banner through forty battles. It has never touched the ground.  
- **Basic attack:** `cleave3` (range 110)
- **Passive - Standard Bearer:** Nearby allied heroes deal 6% more damage.
- **Skill 1 - Rally** (`haste`, 12s cd, range 0) {"v":0.4,"dur":4,"ally":1}
- **Skill 2 - Hold the Line** (`shield`, 15s cd, range 0) {"m":1.6,"ally":1}
- **Skill 3 - Plant the Standard** (`taunt`, 30s cd, range 200) {"r":200,"dur":1.5}
- **Finisher - Banner Strike:** every 4 attacks, `mend` {"m":1.3,"heal":1.8}
- **Level-10 Ultimate - Last Stand** (point, range 400, 110s cd): Plant the great banner for 6s: allies within 300 of it can’t drop below 1 health, deal 25% more damage and regain 3% health per second; enemies near it when planted are knocked back
- Balance start: dmg x1.0, hp x1.0

### Coppel (`coppel`) - Puppeteer cross-bar with glowing magic strings
*Puppeteer who binds foes with strings, sends a marionette bodyguard and silences a whole team.*  
Lore: Her puppets dance for applause. Her enemies dance for her.  
- **Basic attack:** `bounce` (range role default)
- **Passive - Puppet Master:** Enemy heroes she stuns take 10% more damage from all sources for 2s.
- **Skill 1 - String Bind** (`bolt`, 8s cd, range 340) {"m":1.1,"stun":1,"v":560,"range":360,"w":12}
- **Skill 2 - Puppet Guard** (`summon`, 20s cd, range 0) {"pet":"puppet","dur":12,"m":0.45,"hp":600}
- **Skill 3 - Cut the Strings** (`silence`, 26s cd, range 190) {"m":1.8,"r":190,"sil":2}
- **Finisher - Marionette:** every 4 attacks, `knock` {"m":1.4,"d":130}
- **Level-10 Ultimate - Grand Puppet Show** (target, range 450, 100s cd): Attach strings to an enemy hero for 2.5s: they are forced to walk to you and can’t cast, take 10% more damage, then the strings snap for heavy damage
- Balance start: dmg x0.95, hp x0.97
- **Engine work:** summon pet "puppet": draw a wooden marionette knight (melee, tanky)
