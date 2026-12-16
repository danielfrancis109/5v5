# War Table

War Table is Ascent Arena's auto-battler mini game. You draft heroes from a shop, place them on a table, and they fight a rival commander's table on their own. Gold comes in every round. The last commander standing wins.

It follows the rules most auto-battlers share (a shared hero pool, a five-card shop, gold with interest and streaks, levels that set how many heroes fit, three copies joining into a star hero, team bonuses at 2/4/6), with Ascent Arena's own heroes, roles, Seal Guardian elements and jungle monsters. No names, art, unit lists or bonus names come from any other game.

- Rules and AI: `js/wartable.js` (global `WT`, no DOM)
- Screens and touch input: `js/wartableui.js`
- Balance tool: `tools/wartable_balance.js`
- Tests: `server/test/wartable.test.js`

## How a game goes

1. **Start.** 4, 6 or 8 commanders: you plus 3, 5 or 7 AI rivals (`WT.LOBBY`) at Easy, Normal or Hard. Everyone has 100 health and picks 2 of 5 offered 1-cost heroes, then crowns one of the two as **Team Leader** (see below).
2. **Plan.** Buy from your five-card shop, place heroes on your 7 x 4 half of the table, keep spares on an 8-slot bench. You can buy a new shop, buy XP, lock the shop, and sell heroes. A **30 second clock** (`WT.PLAN_TIME`) runs while you plan; when it reaches 0 the fight starts on its own. Each living commander has a **ready flag** (`p.ready`): bots are ready as soon as their turn is done, you are ready when you press **Ready** (`WT.setReady`), and once every living commander is ready (`WT.allReady`) the fight starts at once without waiting for the clock. `WT.readyCount(G)` gives the "x/y ready" figure. It waits while you pick your first heroes, and a boon round adds 8 seconds (`BOON_TIME`). `WT.tickPlan(G, dt)` counts it down and says when time is up.
3. **Fight.** Heroes move, attack and cast on their own for 45 seconds (`WT.FIGHT`), then 15 seconds of overtime (`WT.OVERTIME`) where every hit does 50% more. Heroes walk at half the speed their stats give (`MOVE.walk = .5`; a Tank's 1.6 cells a second is 0.8), attacks come 20% slower (`MOVE.pace = 1.2`), and arrows and bolts fly at 6 instead of 9; the assassins' blink (1.4 s) and the shooters' hold (2.2 s) come later to match. An average fight lasts about 19 seconds, up from 15, and the longest about 48. You face a rival (or, with an odd number left, a copy of a rival's table).

**Two fights per rival matchup.** Each rival matchup plays two fights back to back. Fight 2 starts from the same tables as fight 1, with every unit back in its starting spot at full health. The clock shows "Fight 1/2" and "Fight 2/2", and a short card between the fights shows the score. The result combines the two fights (2-0, 0-2 or 1-1). On a 1-1 split nobody loses health and streaks don't change. Otherwise the loser takes the average of what the two fights would have cost it alone (step 4). The battle log lists who won each fight. Jungle camps and the round 5 bonus round stay single fights. The 45 + 15 second cap applies to each fight.

**Playback rate.** Fights play at normal speed (1.0) by default (`WT.SPEED_DEF = 1` in `js/wartable.js`). It was 0.5, then 0.7, then 0.9, before going back to 1.0. The existing **Skip ahead** button (or Space) switches playback between 1x and 6x and multiplies on top of the chosen speed, so Skip ahead runs at 6x real time at the default. It goes back to normal at the start of each fight, including fight 2. **Speed slider.** A small speed button in the dock row, just left of the Ready / Skip ahead button, shows the current speed (for example `1.0x`). Tapping it opens a slider from 0.5x to 2.0x in 0.1 steps, with the value shown next to it (`Speed 1.3x`). It works during planning and during fights. In a solo game against bots the choice applies at once and is saved in localStorage (`aa_wtspd2`; the older `aa_wtspd` key from the 0.9 default is ignored, so everyone starts at 1.0), and Skip ahead (6x) multiplies on top of it.

**Speed with 2 or more humans.** War Table is local and single-player today: one human plays against bots, and there are no online War Table rooms. The request rules below are built behind a human-count check (`WT.sharedSpeed`: 2 or more humans, or a game flagged `G.online`), ready for online play later, but with no server to relay them yet. With 2 or more humans, moving the slider or pressing Skip ahead sends a request. Every other human sees a popup (for example "Kestrel wants speed 1.3x" or "Kestrel wants to skip ahead") with Accept, Decline and an 8 second countdown. It applies for everyone only if all other humans accept; any decline or timeout cancels it, and the requester gets a toast with the outcome. Bots always count as accepting. Only one request can be open at a time, and a declined or timed-out request starts a 10 second cooldown. An accepted speed stays for the rest of the match; an accepted skip lasts until the end of the current fight. Pairings are drawn when planning starts (`G.next`, from their own random stream), so the screen can show who you face next; `beginFight` uses them unless someone went out in between.
4. **Damage.** The loser takes the stage damage plus damage for each enemy hero still standing. A draw costs both sides the stage damage.
5. **Out.** At 0 health you are out and your heroes go back to the pool. The last one standing wins; everyone else gets a place.

**Boon shop.** At the start of rounds 4, 7, 10 and every third round after (so after rounds 3, 6, 9...), every commander is offered three boons and picks one (`WT.boonOffer`, `WT.chooseBoon`). The AI picks straight away (`WT.aiBoon`: training for a type it already runs, gold for an economy commander, free shops for a reroller); a choice you leave open is settled with the first one when the fight starts.

| Boon | Effect |
|---|---|
| Type training | Your heroes of one type (offered from the types on your table) get 15% more health and 10% more damage. Stacks. |
| Relic (each once) | War Horn: +8% damage. Bulwark: +10% health. Swift Quiver: +8% attack speed. Mana Font: +30 mana at the start of every fight. |
| Gold | 4 + 1 per 3 rounds, up to 10 |
| Free shops | Your next 3 new shops cost nothing |
| Free hero | A hero of cost (your level / 2, rounded up) from the shared pool joins your bench |

Boons are kept on the commander (`p.boons`) and turned into battle modifiers by `WT.modsOf(p)`.

**Bonus round.** Round 5 (`WT.BONUS_ROUND`) is a bonus level: every commander fights a wave of 24 weak monsters (wolves and raptors at 20% strength, `WT.bonusWave()`). Each monster felled drops 1 coin, up to 20 (`WT.bonusCoins`, `BONUS_CAP`), paid as gold when the round ends. Nobody loses health or a streak in it. The screen pops "+1 ●" over each monster that falls, counts the coins next to the fight clock, and shows the total in a toast at the end.

Rounds 1, 2, 9, 15, 21 and every sixth round after are **jungle camps** built from the game's own monsters (wolves, raptors, golems, brutes, sentinels, drakes, the stone titan). A cleared camp pays 2 gold, and from round 9 also a hero one cost tier above your level's usual. A camp that holds costs a little health and no streak.

## Economy

| Thing | Value |
|---|---|
| Round income | 0 in round 1 (you start with 3 gold), 3 in round 2, 4 in round 3, then 5 |
| Interest | 1 gold for each 10 saved, up to 5 |
| Streak | 2 or 3 in a row: +1, 4: +2, 5 or more: +3 (wins and losses both count) |
| Win | +1 gold |
| New shop | 2 gold |
| XP | 4 XP for 4 gold, and 2 XP free each round |
| Level up at | 2, 2, 6, 10, 20, 36, 48, 72 XP (levels 2 to 9) |
| Level | Heroes on the table, so you start with room for 2 and end with 9 |
| Sell | What you paid for its copies, less 1 for a star hero that cost more than 1 |

### Shop odds by level (cost 1 / 2 / 3 / 4 / 5, in %)

| Level | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 2 | 100 | 0 | 0 | 0 | 0 |
| 3 | 75 | 25 | 0 | 0 | 0 |
| 4 | 55 | 30 | 15 | 0 | 0 |
| 5 | 45 | 33 | 20 | 2 | 0 |
| 6 | 30 | 40 | 25 | 5 | 0 |
| 7 | 19 | 30 | 35 | 15 | 1 |
| 8 | 16 | 20 | 35 | 25 | 4 |
| 9 | 10 | 15 | 30 | 30 | 15 |

### The shared pool

Each hero has a fixed number of copies shared by every commander. With 8 commanders that is 29 / 22 / 18 / 12 / 10 copies for cost 1 to 5. Smaller lobbies scale it down (`poolSize`: the 8-player size times 0.5 + n/16, never under 4), so with 4 commanders it is 22 / 17 / 14 / 9 / 8. Buying takes a copy out, selling and new shops put them back, and so does going out. The tests check that no copy is ever made or lost.

## Heroes

All 50 heroes take part. Each has a cost (11 / 12 / 11 / 8 / 8 heroes at cost 1 to 5), its role from the main game, and one of five elements named after the Seal Guardians (10 heroes each).

- **Base stats** come from the role (`ROLEB`): health, attack damage, attack speed, range, mana and armour.
- **Cost** multiplies health by 1 / 1.12 / 1.27 / 1.45 / 1.66 and damage by 1 / 1.09 / 1.2 / 1.33 / 1.48, and skill power runs 190 / 250 / 330 / 440 / 600.
- **Stars** multiply health by 1 / 1.8 / 3.24, damage by 1 / 1.5 / 2.25 and skill power by 1 / 1.5 / 2.4.
- **Own kit.** Each hero keeps its basic attack style (cleave, splash, bounce, chain, pierce, lifesteal, frost, heal and the rest), its finisher, and one of its three skills turned into a table skill (strike, line, blast, storm, heal, shield, boost, taunt, summon or vanish). Skills fire when mana is full; mana fills from attacking and from taking damage.
- **`TUNE`** is a per-hero multiplier on health, damage and skill power fitted by the balance tool so every hero sits near 50% against the others of its cost.

## Types and bonuses (2 / 4 / 6 different heroes)

Every hero has two types: its role and its element. Two, four or six different heroes of a type switch on that type's bonus, each milestone with stats specific to the type. The side panel lists every type on your table with three pips (2, 4, 6) lit for the milestones reached, the count toward the next one and what the next one adds.

| Bonus | Effect at 2 / 4 / 6 |
|---|---|
| Tank | Tanks gain 12 / 25 / 45% health and 6 / 10 / 16% armour. From 4 Tanks, a Tank that drops below half health transforms once (grows, shields up for 25% of its health, hits 25% harder and cleaves for 4 seconds). |
| Fighter | Fighters heal 15 / 25 / 40% of the damage they deal |
| Assassin | Assassins crit 25 / 40 / 60% of the time for 1.6x damage |
| Mage | Mages' skills are 40 / 75 / 120% stronger |
| Marksman | Marksmen attack 10 / 22 / 45% faster |
| Support | The whole team starts with a shield of 6 / 14 / 25% of its health |
| Stone | Stone heroes take 15 / 25 / 40% less damage |
| Flame | Flame heroes' hits burn for 8 / 16 / 28% extra |
| Frost | Every enemy attacks 7 / 14 / 24% slower |
| Storm | Storm heroes fill mana 30 / 60 / 110% faster |
| Shadow | Every 8 / 6 / 4.5 seconds each Shadow hero leaves a shadow double with 30 / 40 / 50% of its health and damage, which lasts 5 seconds |

Two copies of the same hero count once.

**Clones and transforms from the main game.** The heroes whose kit spawns clones (Reaver, Nyx, Kitsu, Corvin: `WT.CLONERS`) also leave a shadow double whenever they cast their table skill. The heroes that transform in the main game (Grumhorn, Kestrel, Emberhide: `WT.SHIFTERS`) cast a transform: they grow huge, shield up, attack faster and cleave. Doubles are drawn faint and small, at most two per hero at a time, and never count toward winning a fight or toward the damage the loser takes.

## Team Leader and supers

At the start you crown one of your two starters as Team Leader (`p.leader`). The leader wears a crown on the table, on the bench and in fights, and can never be sold (`WT.sell` refuses it; the AI keeps it on its table). When three copies join into a star hero, the star hero keeps the crown.

Every hero has one super of its own (`def(key).sup`, from `WT.superFor`), named after its ultimate in the main game and shaped by what that ultimate does. It only works for the leader, once the leader reaches ★★★ (`WT.superOn(p)`): the leader's first skill of every fight becomes the super, and so does every third skill after that. The hero card shows every hero's super with a note on whether it is switched on.

| Ultimate in the main game | Super on the table |
|---|---|
| On one target | Assassinate: appears beside the weakest foe, 3.2x skill power (more the more health it has lost), 1.5s stun |
| On a point | Quake: 2.2x skill power in a wide ring and a 1.2s stun |
| Along a line | Rampage: charges through a line for 2.4x skill power and a 1s stun |
| On itself (Tank, Support) | Rally: shields every ally for 30% of its health and heals 21% |
| On itself (Mage, Marksman) | Barrage: 1.3x skill power on every foe |
| On itself (Fighter, Assassin) | Fury: grows huge for 6 seconds, attacks 60% faster, hits 40% harder, cleaves and heals 25% of the damage it deals |

## How heroes move in a fight

Each hero moves at its role's speed (`spd`) and picks its target by role (`WT.pickTarget`, which the tests call directly):

- **Shooters** (any hero with range over 2) hold their spot for the first 1.2 seconds (`MOVE.hold`) while the front lines meet, then fire from range at the nearest foe.
- **Assassins** walk forward, and after 0.8 seconds (`MOVE.blink`) pick a target with `WT.assassinTarget`: the enemy backline hero with the lowest health share, or the weakest foe if there is no backline. They blink to appear beside it and attack.
- **Tanks** walk to the nearest enemy and lock on, keeping that target until it falls even if another foe comes closer.
- **Everyone else** attacks the nearest enemy.
- A taunt overrides all of these.

## Player damage

The loser takes the stage damage plus 1 / 2 / 4 for each surviving enemy hero at 1 / 2 / 3 stars (+1 more if it costs 4 or 5).

| Rounds | 1-2 | 3-8 | 9-14 | 15-20 | 21-26 | 27-32 | 33+ |
|---|---|---|---|---|---|---|---|
| Stage damage | 0 | 2 | 4 | 6 | 9 | 12 | 16 |

The rising stage damage is what makes a lobby end; it puts a game at about 25 rounds with 4 commanders and 29 with 8.

## The AI commanders

Each AI has a style and a level.

- **Econ** saves toward 50 gold for interest and levels on a slow curve.
- **Tempo** levels early and spends down to about 20 gold to keep winning.
- **Reroll** stays at a lower level and spends its gold on new shops, hunting third copies of the cheap heroes it already holds.
- Every style scores shop heroes by cost, copies held, and how close the hero brings a bonus to its next tier, and spends down to keep its health up when it is low.
- **Easy** buys with a lot of noise, levels one step behind its curve, fields its strongest heroes without thinking about bonuses, and places them anywhere. **Normal** buys with a little noise, picks its team for bonuses, and puts tanks and fighters in front. **Hard** buys with no noise and also tucks its main ranged hero into a back corner.

## Balance: how it was measured

`node tools/wartable_balance.js` runs everything below in about 35 seconds; `--fit --passes 5` refits `TUNE`, and `--games N` sets how many AI lobbies to play.

**Heroes inside each cost.** Every hero duels every other hero of its cost (both sides of the table), and plays 400 random 3 v 3 fights with heroes of its cost. The score is 50% plus half the difference in health left, so a narrow win counts a little over 50% and the fit can move smoothly. After fitting, every hero scores **48% to 53%**.

**Cost curve.** A 1 star hero of cost c+1 against one of cost c wins 72% (2 v 1), 90% (3 v 2), 77% (4 v 3) and 79% (5 v 4) of 1 v 1 duels. Duels have no luck in them, so these read higher than they play in full teams.

**Stars against cost.** A 2 star 1-cost beats a 1 star 3-cost 92% of the time, and a 2 star 2-cost beats a 1 star 4-cost 81%. A 3 star 1-cost against a 2 star 4-cost is 63%, close enough to even that saving for a 3 star is a real choice. A 2 star 3-cost beats a 1 star 5-cost 72%.

**Bonuses.** A 4-hero team holding a 2-piece bonus fights the same rival with its bonuses off and on, 80 fights each (about 8 points of noise). Each 2-piece bonus is worth **+13 to +34 points**. Marksman (+34) and Tank (+29) are the strongest at 2; both were cut twice from +37 and +36. After the types upgrade (Tank armour, Shadow doubles, movement by role) the same report reads +16 to +30: Tank +30, Marksman +29, Storm +28, Frost +26, Assassin +22, Shadow +21, Support +21, Stone +21, Flame +17, Fighter +16, Mage +16. Every hero still scores 48% to 56% inside its cost.

**Lobbies (100 AI-only games each).**

| Lobby | Rounds (avg, range) | Notes |
|---|---|---|
| 4 commanders (Normal, Easy, Normal, Hard) | 25.1 (19-30) | Hard places 2.12 on average and wins 39%, Normal 2.24 / 28%, Easy 3.40 / 4% |
| 8 commanders (all Normal) | 29.0 (25-35) | Tempo places 4.08, Econ 4.26, Reroll 5.13 (4.5 is even) |
| After the upgrade: 4 commanders | 24.3 (20-29) | Hard 1.98 / 40%, Normal 2.25 / 28%, Easy 3.52 / 3% |
| After the upgrade: 6 commanders (40 games) | 26.7 (23-31) | The AI took type training most, then gold, free shops, relics and heroes |
| After the upgrade: 8 commanders | 28.4 (25-34) | Tempo 3.13, Econ 4.52, Reroll 5.83 |

The three styles are within half a place of each other in a lobby of 4. In a lobby of 8 the reroll style is the weakest, because eight commanders share the cheap copies it hunts; this matches the genre, where rerolling pays off when few rivals want the same heroes.

## Screens and controls

- The War Table tile sits under the Hero Cards tile on the Mini games screen and opens the setup screen (lobby size, AI level, your record, the rules).
- The table is drawn on a canvas with your half at the bottom, the rival's half on top, and your bench under it. In a fight where you are the second side, the fight is turned round so you are still at the bottom.
- The layout is worked out from the window size by `layoutFor(W, H, {fight, safe, info})`, which touches no DOM so the tests check it at any size. Squares may be up to 45% wider than tall on a wide screen (30% taller than wide on a phone), so the table fills its space instead of sitting in a small square.
- **Wide screen (desktop 1280 x 800):** stats bar and the next-opponent chip on top, the round track and the Log button over the table, the table in the middle (about 660 x 640), the side panel on the left (next opponent, bonuses, commanders), the shop on the right as a column of rows with the buttons under it. A tapped hero's card takes the bottom of the left column and the side panel shrinks above it (it used to cover the Bonuses and Commanders lists).
- **Phone held upright (iPhone 390 x 844):** stats bar, round track, Log button and next-opponent chip on top, the table across the full width, the shop and buttons along the bottom; bonuses and commanders behind the Bonuses button. In a fight the shop and bench fold away and the table glides down into their room, so the squares grow by about a third. A tapped hero's card rises over the shop, never over the rival's half. Notch and home bar room come from `env(safe-area-inset-*)`, read through the `#wtSafe` element.
- **Round track:** a badge for every round, drawn as SVG by `badge()` from `WT.roundInfo(r)`: a shield for a rival fight (its metal and pips show the stage), a green medallion for a jungle camp (the glyph is its leading monster), a spiked crimson crest for a boss camp (a camp led by a 4 or 5 cost monster: drakes, the stone titan). A triangle marks a new stage. Done rounds fade and carry your result; the current round glows. On a wide screen it also says when the next boss comes. Data: `WT.roundTrack(G, p)`.
- **Next opponent:** `WT.nextOpponent(G, p)` gives the rival (or camp) you face next: name, health, level, streak, lineup sorted strongest first, top bonuses. It shows as a chip on top (tap it for their whole table), as a card in the side panel, marked in the commanders list, and faintly on the rival's half of the table while you plan (without the old "scouting" label over their units). Before every fight a versus card shows both sides for about 2 seconds (tap, Space or Fight skips it).
- **Gold nudge:** `WT.goldNudge(G, p)` returns a short line when gold piles up: at 60 gold or more (interest stops at 50), at 50 gold or more with 40 health or less, or with 30 gold and room on the table from round 6. It shows once a round as a toast, fades after 7 seconds, and the gold counter glows while it holds.
- **Toasts:** fight results, star upgrades, the gold nudge, boon picks and other short notes show in a toast on the round strip above the table (`L.toast`), never over the rival's units. The newest shows; a tap hides it. They replace the old banner drawn across the middle of the table.
- **Battle log:** the Log button opens a panel (`L.log`; the full width on a phone, 420 px wide at the right of the table on desktop) listing every round's pairings from `WT.battleLog(G, p)`, newest first with a fight in progress on top: who fought who, who won, and the health each side lost (coins in the bonus round). Your own fight comes first in each round, and each round folds open or shut. L toggles it from the keyboard.
- **Planning clock:** the Ready button shows the seconds left ("Ready · 24"; "Waiting · 24" once you are ready and others are not) with a small "x/y ready" count in its corner, with a bar along its bottom that drains, and turns red for the last 3 seconds; the top bar shows it too ("Round 4 · 9s").
- **Boon shop:** three cards over the table at the start of a boon round; tap one (or press 1 to 3).
- **Top bar round:** `WT.displayRound(G, p)`. After a knockout it stays on the round you went out in; it used to keep counting while the rivals played on (Round 26 after going out in round 14).
- **End screen:** "You lasted N rounds" comes from `WT.roundsSurvived(G, p)`, the round you went out in (players keep `outRound` and a `history` of every round). It used to count every round in the log, including the rounds the rivals played after you were out.
- **Damage numbers** start over the hero that was hit (turned round with the fight when you are the second side), rise a little and are kept inside the table; hits on one hero within 0.15 seconds add up into one number.
- **Team Leader:** after picking your two starters, tap the one to crown (its super is shown). A crown marks it on the table; its card says "The leader can't be sold" instead of a Sell button.
- **Buy:** tap a shop card. **Move:** tap a hero, then a square or bench slot (tapping a hero swaps them), or drag it there. **Sell:** drag a hero onto the shop, or tap it and press Sell. **Fight:** press Fight; during a fight the same button skips ahead.
- Keys: 1-5 buy (1-3 pick a boon while the boon shop is open), D new shop, F buy XP, E sell, L battle log, Space fight, skip the versus card or skip ahead, Escape deselect or close the opponent's table.
- Saved: lobby size `aa_wtn`, AI level `aa_wtlv`, record `aa_wtrec`.

## The painted field

The table is painted with generated art (made with xAI's `grok-imagine-image-2.0`, medium quality, from text prompts in the game's dark-fantasy style; raw 1280 x 720 / 1024 x 1024 images were cropped and compressed to web files). The files are in `assets/ui/war-table/`:

| File | Size | Used for |
|---|---|---|
| `wt-ground-rival.webp` | 896 x 512 | the rival's half: scorched basalt with ember cracks (7 x 4 squares is 1.75 : 1) |
| `wt-ground-mine.webp` | 896 x 512 | your half: frosted slate with blue cracks |
| `wt-tray.webp` | 896 x 140 | the bench tray: carved walnut and stitched leather, darkened in code so heroes stand out |
| `wt-frame.webp` | 768 x 768, transparent centre | the ornate gold frame; `drawFrame` in `js/wartableui.js` draws its four corners, tiles the plain edge pieces (every other one flipped so they join) and puts the centre ornament on each edge |

The squares are drawn over the ground as a light tint with a dark seam and a pale inner edge, so the grid stays readable. Everything is painted once into the table canvas and again when an image finishes loading. Each piece falls back to the drawn version (tinted gradient squares, drawn gold frame, leather tray) while its image loads or if it fails. `node tools/precache.js` lists the files for offline use.
