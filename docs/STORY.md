# Story: The Hollow Crown

The Crown Seal that kept the Arena at peace was stolen from the summit. Win ten battles, in order, to take it back. Each battle has a short story before it and after it, and they get harder as you go: bigger teams, more lanes, fog and night, stronger AI, enemies who start ahead, and boss heroes with extra health.

The story sits beside the Ascent. Every story battle is a normal Duel or Custom match, so it also counts for the Ascent, daily missions, coins and mastery. On top of that, the first win of each battle pays story coins, and battles 3, 6 and 10 unlock a special hero.

## The battles

| # | Battle | Match | AI | With you | Against you | First win |
|---|---|---|---|---|---|---|
| 1 | The Gate Trial | 1v1 duel | Easy | alone | Reaver | 100 coins |
| 2 | Ambush at the Ford | 2v2, 1 lane (fog) | Easy | Vael | Kagero, Pyra | 120 coins |
| 3 | The Pit Champion | 3v3, 1 lane (everyone starts at level 4 with 1200 gold) | Normal | Vael, Korrgan | Torva (boss, +15% health), Brakka, Kitsu | 150 coins, unlocks Sunforged Vael |
| 4 | Winter Pass | 3v3, 2 lanes (winter, fog) | Normal | Vael, Korrgan | Isolde, Emberhide, Kestrel | 180 coins |
| 5 | Night Raid | 4v4, 3 lanes (fog, night, enemy +1 level) | Normal | Vael, Korrgan, Kitsu | Nyx, Kagero, Sable, Ixa | 200 coins |
| 6 | The Eclipse Tower | 4v4, 3 lanes (fog, night, enemy +1 level, enemy +200 gold) | Normal | Sunforged Vael, Korrgan, Kitsu | Morwen (boss, +15% health), Corvin, Yara, Sable | 250 coins, unlocks Eclipse Selune |
| 7 | Duel of the Wandering Blade | 1v1 duel | Hard | alone | Jiro (boss, +10% health) | 300 coins |
| 8 | Siege of Frostkeep | 5v5, 4 lanes (winter, fog, enemy +1 level) | Normal | Vael, Selune, Jiro, Korrgan | Isolde, Emberhide, Grumhorn, Kestrel, Dhoruk | 350 coins |
| 9 | The Shadow Court | 5v5, 4 lanes (fog, night) | Hard | Sunforged Vael, Eclipse Selune, Jiro, Tidewall | Corvin, Kagero, Nyx, Vesper, Morwen | 400 coins |
| 10 | The Hollow Crown | 5v5, 4 lanes (winter, fog, night, enemy +1 level, enemy +300 gold) | Hard | Sunforged Vael, Eclipse Selune, Jiro, Tidewall | The Hollow King (boss, +30% health), Morwen, Vesper, Ashkar, Sevra | 600 coins, unlocks The Hollow King |

The rest of each team is filled with random heroes. Your hero can be any hero you own, or a special hero you unlocked, except a hero you face in that battle. If you pick a hero who would fight beside you, that ally is swapped for another hero.

## Special heroes

Each is a story version of an existing hero. It keeps that hero's art (recoloured), passive, finisher and ultimate. Its second skill is new and it has a trait of its own. Once unlocked, you can pick it in the story or from its base hero's card in the hero draft for any offline match (not online, where the server does not know them yet).

| Special hero | Base hero | Unlock | New second skill | Trait | Health |
|---|---|---|---|---|---|
| Sunforged Vael | Vael | Battle 3 | Dawnbreak, a burning blast with a slow (replaces Aegis) | Dawnfire: Your skills set enemy heroes alight: they burn for 3% of their max health over 2s. | same |
| Eclipse Selune | Selune | Battle 6 | Eclipse Step, a short teleport (replaces Lunar Ring) | Eclipse: Your skills slow enemy heroes by 20% for 1.5s. | +5% |
| The Hollow King | Mortis | Battle 10 | Crown of Bones, a skeleton that fights for 12s (replaces Grave Rampart) | Hollow Crown: You heal for 15% of the damage your skills deal to enemy heroes. | -5% |

Traits act only on skill hits on enemy heroes, never on basic attacks or allies. The health change keeps each special hero about as strong as its base hero: `server/test/story.test.js` duels each one and its base hero against six other heroes at level 8 with three items, and fails if their win rates drift more than 20 points apart.

## Saved data

`localStorage` key `aa_story`: `{done: [battle ids won], pick: {key, form}}`. Story coins go to your profile through `Wallet.earn`.

## Adding or changing a battle

Edit `CH` in `js/story.js`. Every field is described in the comment above it. Run `cd server && TEST_SEED=1 node test/story.test.js`: it checks every hero exists, nobody is on both teams, and that each battle sets up as written.
