# Hero Cards balance

How the numbers in `js/cards.js` were set, how to check them, and how to retune them.

## What the genre does, as ratios

Lane-push card battlers share a few ratios. We copy the ratios, not any game's cards, names or exact numbers.

- **Towers:** a side tower has about 1.3x the health of a sturdy 5-cost tank's pieces put together, and the main tower about 1.5 to 1.6x a side tower. The main tower wakes up only when it is hit or a side tower falls.
- **Tower reach:** towers out-range every troop except siege units, so a lone ranged troop cannot plink a tower for free.
- **Tower damage:** a side tower kills a light 1 to 2 cost troop in a few shots and a 3-cost ranged troop in under 3 seconds, but needs 20 seconds or more for a tank.
- **Resource clock:** about 1 point every 2.8 seconds, a cap of 10, double rate in the last minute, and faster again late in overtime. A 3 minute match then gives each side about 90 points, roughly 23 average cards.
- **Value per cost:** cheap cards trade up, so a card's strength per point falls a little as cost rises, and a tank buys health while a ranged card buys damage.

Sources read (ratios only): the community wiki pages on tower health and the main tower, the official help article on the resource rate, and public stat tables (deckshop, royaleapi, the wiki glossary).

## The power metric

`tools/cards_balance.js` drops each card next to training dummies and measures:

- **life:** seconds it survives under a steady beam as strong as one spire (`CB.BEAM`, 140 damage per second), averaged at 0.7x, 1x and 1.4x so that heal and summon thresholds don't swing the result. Life times the beam is its effective health.
- **dps:** damage per second over 30 seconds, averaged between one dummy and a tight group of three, so splash counts but doesn't dominate.
- **bdps:** damage per second to a spire that doesn't shoot back, used for siege cards.

`power = sqrt(effective health × dps) / cost`. Siege cards use bdps in place of dps.

## Classes and targets

Each card falls in one class, and its power target is `TOWERP × POWER[class] × TUNE[card]`, where `TOWERP = sqrt(spire hp × spire dps)`.

| Class | POWER | Who |
|---|---|---|
| melee | .36 | Tank, Fighter, Assassin heroes and melee troops |
| ranged | .18 | Mage, Marksman, Support heroes and ranged troops |
| siege | .315 | cards that target only buildings |
| swarm | .42 | packs of several bodies |

The genre's own ratios came out at about .29, .16, .24 and .30. Simulated matches showed that with those values the towers won too often and matches stalled, so every class was raised by about 25% and then checked again in the sims below.

`CAL` holds a per-hero multiplier on both health and damage, fitted by `--fit` so each hero lands on its target. Troops have the multiplier folded straight into their written health and damage. `TUNE` nudges a target from simulated win rates and stays within 0.7 to 1.3. For spells, TUNE scales damage and Freeze's stun.

## Roles, speed and spells

- **Role bases:** Tank 3050 hp, Fighter 1880, Assassin 1040, Mage 640, Support 650, Marksman 380. Under one spire that gives about 33, 15, 10.5, 5.6, 7.5 and 2.8 seconds of life.
- **Speed classes:** slow .75, medium 1, fast 1.5, very fast 2 tiles a second. Every speed snaps to one of these, and slow cards carry more health per cost than fast ones.
- **Spells:** fireball kills a Marksman but not a Fighter, arrows clear a squad, bomb clears a horde and stuns briefly, Freeze stops units and silences a tower for its stun time. Spells deal 30% damage to towers (`SPELL_B`).

## Towers, the clock and overtime

- **Spire:** 3200 hp, 112 per hit every 0.8 s, reach 7.5. **Keep:** 5000 hp, 112 per hit every 1 s, reach 7.
- **Aether:** 1 per 2.8 s, cap 10. x2 in the last minute, x2 in overtime, x3 in the last minute of overtime.
- **Overtime:** 2 minutes of sudden death. The first crown in overtime wins. If it ends level, the side whose weakest tower has more health left wins (a "tiebreak"), or it is a draw when they are within half a percent.

## Bug fixed along the way

Towers fired only once per match: their cooldown read an unset frenzy value and became NaN. They now fire every hit interval. Before the fix, keeps fell in 77% of AI matches.

## Results

3000 AI-vs-AI matches on fresh seeds:

- Bottom side wins 50.8%, draws 1.6%.
- A keep falls in 19.8% of matches, 39.1% go to overtime, average length 196 s, 1.24 spires fall per match.
- Class win rates: ranged 50.4%, melee 50.5%, siege 50.7%, swarm 47.6%, spell 44.9%.
- Card win rates have a spread of 2.9%, and 70 of 75 cards sit between 44% and 56%.
- An unanswered lone card takes, on average, this share of a spire: 1-cost 6%, 2-cost 22%, 3-cost 27%, 4-cost 53%, 5-cost 94%, 7 and 8-cost all of it.

Known limits: spells, Freeze most of all, sit a few points low because the computer player uses them less well than a person would. No check in a real browser was done for this change.

## Rerunning it

From the repo root:

```
node tools/cards_balance.js            # table of every card against its target
node tools/cards_balance.js --fit      # refit CAL and troop stats to the targets
node tools/cards_balance.js --sim 600  # AI-vs-AI matches and win rates
node tools/cards_balance.js --tune 600 3   # nudge TUNE from win rates, then refit
```

After changing a role, a tower or a class target, run `--fit`, then `--sim`, then the tests. `server/test/balance.test.js` fails if any card drifts more than 8% from its target or the match-level numbers leave their bands.
