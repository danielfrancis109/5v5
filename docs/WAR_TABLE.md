# War Table

War Table is Ascent Arena's auto-battler mini game. You draft heroes from a shop, place them on a table, and they fight a rival commander's table on their own. Gold comes in every round. The last commander standing wins.

It follows the rules most auto-battlers share (a shared hero pool, a five-card shop, gold with interest and streaks, levels that set how many heroes fit, three copies joining into a star hero, team bonuses at 2/4/6), with Ascent Arena's own heroes, roles, Seal Guardian elements and jungle monsters. No names, art, unit lists or bonus names come from any other game.

- Rules and AI: `js/wartable.js` (global `WT`, no DOM)
- Screens and touch input: `js/wartableui.js`
- Balance tool: `tools/wartable_balance.js`
- Tests: `server/test/wartable.test.js`

## How a game goes

1. **Start.** 4 or 8 commanders (you plus AI rivals at Easy, Normal or Hard). Everyone has 100 health and picks 2 of 5 offered 1-cost heroes.
2. **Plan.** Buy from your five-card shop, place heroes on your 7 x 4 half of the table, keep spares on an 8-slot bench. You can buy a new shop, buy XP, lock the shop, and sell heroes.
3. **Fight.** Heroes walk, attack and cast on their own for 30 seconds, then 10 seconds of overtime where every hit does 50% more. You face a rival (or, with an odd number left, a copy of a rival's table). Pairings are drawn when planning starts (`G.next`, from their own random stream), so the screen can show who you face next; `beginFight` uses them unless someone went out in between.
4. **Damage.** The loser takes the stage damage plus damage for each enemy hero still standing. A draw costs both sides the stage damage.
5. **Out.** At 0 health you are out and your heroes go back to the pool. The last one standing wins; everyone else gets a place.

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

## Bonuses (2 / 4 / 6 different heroes)

| Bonus | Effect at 2 / 4 / 6 |
|---|---|
| Tank | Tanks gain 14 / 30 / 55% health |
| Fighter | Fighters heal 15 / 25 / 40% of the damage they deal |
| Assassin | Assassins crit 25 / 40 / 60% of the time for 1.6x damage |
| Mage | Mages' skills are 40 / 75 / 120% stronger |
| Marksman | Marksmen attack 10 / 22 / 45% faster |
| Support | The whole team starts with a shield of 6 / 14 / 25% of its health |
| Stone | Stone heroes take 15 / 25 / 40% less damage |
| Flame | Flame heroes' hits burn for 8 / 16 / 28% extra |
| Frost | Every enemy attacks 7 / 14 / 24% slower |
| Storm | Storm heroes fill mana 30 / 60 / 110% faster |
| Shadow | Shadow heroes deal 30 / 55 / 90% more to foes under half health |

Two copies of the same hero count once. Apart from bonuses, every Assassin leaps to the enemy's back line once at the start of a fight.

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

**Bonuses.** A 4-hero team holding a 2-piece bonus fights the same rival with its bonuses off and on, 80 fights each (about 8 points of noise). Each 2-piece bonus is worth **+13 to +34 points**. Marksman (+34) and Tank (+29) are the strongest at 2; both were cut twice from +37 and +36.

**Lobbies (100 AI-only games each).**

| Lobby | Rounds (avg, range) | Notes |
|---|---|---|
| 4 commanders (Normal, Easy, Normal, Hard) | 25.1 (19-30) | Hard places 2.12 on average and wins 39%, Normal 2.24 / 28%, Easy 3.40 / 4% |
| 8 commanders (all Normal) | 29.0 (25-35) | Tempo places 4.08, Econ 4.26, Reroll 5.13 (4.5 is even) |

The three styles are within half a place of each other in a lobby of 4. In a lobby of 8 the reroll style is the weakest, because eight commanders share the cheap copies it hunts; this matches the genre, where rerolling pays off when few rivals want the same heroes.

## Screens and controls

- The War Table tile sits under the Hero Cards tile on the Mini games screen and opens the setup screen (lobby size, AI level, your record, the rules).
- The table is drawn on a canvas with your half at the bottom, the rival's half on top, and your bench under it. In a fight where you are the second side, the fight is turned round so you are still at the bottom.
- The layout is worked out from the window size by `layoutFor(W, H, {fight, safe})`, which touches no DOM so the tests check it at any size. Squares may be up to 45% wider than tall on a wide screen (30% taller than wide on a phone), so the table fills its space instead of sitting in a small square.
- **Wide screen (desktop 1280 x 800):** stats bar and the next-opponent chip on top, the round track over the table, the table in the middle (about 660 x 640), the side panel on the left (next opponent, bonuses, commanders; a tapped hero's card sits at its bottom), the shop on the right as a column of rows with the buttons under it.
- **Phone held upright (iPhone 390 x 844):** stats bar, round track and next-opponent chip on top, the table across the full width, the shop and buttons along the bottom; bonuses and commanders behind the Bonuses button. In a fight the shop and bench fold away and the table glides down into their room, so the squares grow by about a third. A tapped hero's card rises over the shop, never over the rival's half. Notch and home bar room come from `env(safe-area-inset-*)`, read through the `#wtSafe` element.
- **Round track:** a badge for every round, drawn as SVG by `badge()` from `WT.roundInfo(r)`: a shield for a rival fight (its metal and pips show the stage), a green medallion for a jungle camp (the glyph is its leading monster), a spiked crimson crest for a boss camp (a camp led by a 4 or 5 cost monster: drakes, the stone titan). A triangle marks a new stage. Done rounds fade and carry your result; the current round glows. On a wide screen it also says when the next boss comes. Data: `WT.roundTrack(G, p)`.
- **Next opponent:** `WT.nextOpponent(G, p)` gives the rival (or camp) you face next: name, health, level, streak, lineup sorted strongest first, top bonuses. It shows as a chip on top (tap it for their whole table), as a card in the side panel, marked in the commanders list, and faintly on the rival's half of the table while you plan. Before every fight a versus card shows both sides for about 2 seconds (tap, Space or Fight skips it).
- **Gold nudge:** `WT.goldNudge(G, p)` returns a short line when gold piles up: at 60 gold or more (interest stops at 50), at 50 gold or more with 40 health or less, or with 30 gold and room on the table from round 6. It shows once a round under the track, fades after 7 seconds, and the gold counter glows while it holds.
- **End screen:** "You lasted N rounds" comes from `WT.roundsSurvived(G, p)`, the round you went out in (players keep `outRound` and a `history` of every round). It used to count every round in the log, including the rounds the rivals played after you were out.
- **Damage numbers** start over the hero that was hit (turned round with the fight when you are the second side), rise a little and are kept inside the table; hits on one hero within 0.15 seconds add up into one number.
- **Buy:** tap a shop card. **Move:** tap a hero, then a square or bench slot (tapping a hero swaps them), or drag it there. **Sell:** drag a hero onto the shop, or tap it and press Sell. **Fight:** press Fight; during a fight the same button skips ahead.
- Keys: 1-5 buy, D new shop, F buy XP, E sell, Space fight, skip the versus card or skip ahead, Escape deselect or close the opponent's table.
- Saved: lobby size `aa_wtn`, AI level `aa_wtlv`, record `aa_wtrec`.
