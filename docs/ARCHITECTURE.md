# Architecture

## Load order

`index.html` loads the scripts in this order:

1. `data.js`
2. `art.js`
3. `env.js`
4. `engine.js`
5. `systems.js`
6. `combat.js`
7. `map.js`
8. `items_ai.js`
9. `kits.js`
10. `heroes2.js` (second roster of 25: data, so the gallery and the server catalog see all 50)
11. `ui.js`
12. `hud.js`
13. `ascent.js` (the Ascent, daily missions and achievements: rules and markup, no DOM)
14. `meta.js`
15. `ultra.js` (level 10 ultimates: rules)
16. `egg.js` (egg shards, the hatchling, Egg Hunt)
17. `colossus.js` (Seal Guardians, the Colossus, Guardian Raid)
18. `runes.js` (rune pages: keystones, stat shards, the draft row and the page editor)
19. `gfx.js`
20. `ultrafx.js` (level 10 ultimates: drawing and the ultimate button)
21. `heroes2.js` again (passives, the 25 new ultimates, and the new mechanics, wrapping the finished rules)
22. `net.js` (online play; does nothing in a match against AI)
23. `menu.js` (the main menu's ultimate badge and swipe)
24. `cards.js` (Hero Cards mini game: rules and AI, no DOM)
25. `cardsui.js` (Hero Cards: deck screen, arena drawing and touch input)
26. `wartable.js` (War Table mini game: rules and AI commanders, no DOM)
27. `wartableui.js` (War Table: setup screen, table drawing and touch input)

All are classic scripts sharing one global scope.

## How features are layered

`engine.js` is the core simulation. Later files add behaviour without editing it, in two ways.

- **Wrapping:** a file keeps a reference to an engine function and replaces it with a version that calls the original. For example, `const _h = hurt; hurt = function(src, t, a, atk) { ...; return _h(src, t, a, atk) }`. Damage passes through every wrapper in turn: kits, items and AI, map, combat, systems, then the engine itself.
- **Hooks:** `HOOK.update`, `HOOK.ground`, `HOOK.world`, `HOOK.post`, `HOOK.screen` and `HOOK.frame` are arrays of callbacks:

  | Hook | Runs |
  | --- | --- |
  | `HOOK.update` | Once per simulation step |
  | `HOOK.ground` | During drawing, in world coordinates, after the map and before projectiles and units. Gets the visible bounds `(L, R, T, B)` |
  | `HOOK.world` | During drawing, in world coordinates |
  | `HOOK.post` | During drawing, in screen pixels, after the world and before the vignette. Used for lighting |
  | `HOOK.screen` | During drawing, in screen pixels |
  | `HOOK.frame` | Once per animation frame, for HUD updates |

## Game state

- `G` holds the match: units, projectiles, effects, camps, runes, timers, the camera and the match options.
- `units` mixes heroes, minions (including pets and the siege beast), monsters, towers, crates and wards. The `kind` field tells them apart.
- Settings live in `SET`, saved to localStorage under `aa_settings`.
- The profile (coins, XP, mastery, history) is saved under `aa_profile`.
- Builds, the layout, the battle spells and the rune pages have their own keys. Rune pages are saved as `aa_runepages`: `{pages, sel}`, where `sel` is -1 for Recommended. The two spells are saved as `aa_spells`. An older `aa_spell` value is spell 1; spell 2 defaults to Heal, or Flicker when spell 1 is already Heal. On a hero, `spells` is `[slot1, slot2]` and `spellCds` is the matching cooldowns. `spell` and `spellCd` stay in step with slot 1.

## Hero definition

A hero is made of:

- **A `role`:** base stats, growth and defences.
- **An attack style** from the `ATK` table.
- **A finisher:** `FIN` in `data.js`, run by `FINK` in `engine.js`.
- **A passive:** `PASS` in `combat.js`.
- **3 skills,** each `[name, type, cooldown, range, params]`. Skill types are implemented in `SK`; `engine.js` holds the base set and `kits.js` adds the specials.

Skill descriptions are generated from `SKD`, so the text always matches the numbers.

## Rune pages

`runes.js` builds the global `RP`. A page is `{n, k, s}`: a name, a keystone from `RP.KEYS` and three stat shard picks (`s[i]` is 0, 1 or 2 in `RP.ROWS[i]`). `RP.REC` holds the recommended page for each role.

- **Every hero has a page.** `mkHero` is wrapped: AI heroes get their role's recommended page, and the player's hero gets the page picked on the draft screen (`RP.forHero`). `RP.set(h, page)` puts a page on a hero and refills it; `RP.norm` turns anything (an unknown keystone, a bad shard, `null`) into a valid page, falling back to the recommended one.
- **Shards** are added in a `calc` wrapper, after items, role defences and the balance pass: Power +5%, Attack speed +8% or Cooldowns 5%; Move +2, Lifesteal +4% or Skill damage +5%; Health +5%, Armor +6 or Magic resist +6. The health shard keeps the missing health the same when stats are recalculated.
- **Keystones** live in a `hurt` wrapper and only trigger on enemy heroes: Warpath (stacks of +3% damage, up to 4, healing at 4), Ember Strike (3 separate hits in 3 s burst for true damage), Starfall (a skill hit calls a star), Swift Step (an attack heals and speeds you up; `spdOf` is wrapped for the speed), Stoneheart (bonus damage and a heal from max health every 5 s) and Aegis (a shared shield when you or an ally near you drops under 40%). Their timers are `_rp*` fields, which the server does not send. Bonus damage sets `_rpBusy`, so it never triggers a keystone again.
- **The draft row** (`#runes`, under the spells) shows Recommended and the saved pages; **Edit pages** opens the `runeEd` screen, where pages are made, named, changed and deleted (up to six). It renders inside `renderSpells`, so it follows the hero picked.
- **Online:** the lobby shows the same choice, and a team, hero or rune pick sends `runes: {k, s}` (or `null` for Recommended). `server/room.js` keeps only that shape; `SV.setup` puts it on the player's hero with `RP.set`.
- Balance: `tools/runes_balance.js` runs level 8 mirror duels (a page against no page, and every keystone against the others). `server/test/runes.test.js` checks the pages, shards, every keystone, the online pick, the editor and the balance bands.

## Graphics layer

`gfx.js` loads last and only draws. It never changes gameplay values.

- It replaces the drawing functions that `engine.js` exposes: `drawHeroSprite`, `drawMinion`, `drawMonster`, `drawTower`, `drawProj`, `drawParts`, `drawFx`, `heroBar`, `bar` and `shakeOff`. Sprite-sheet heroes, the siege beast and pets still use the earlier drawing code.
- Its own visual state lives on units in fields that start with `_` (for example `_face`, `_ph`, `_atkT`), and in the `GFX` object: its particles, ground decals and afterimages. These particles are separate from `G.parts`, so the engine's particle cap is unchanged.
- It wraps `tryAttack`, `hurt` and `die` only to read what happened (attack timing, damage taken, deaths) and start effects. Each wrapper returns the original result.
- Turning off "High-quality effects" in Settings skips glows, lights, cloud shadows and long trails, and caps its particles lower.
- To remove the layer, delete its `<script>` line in `index.html`. The game falls back to the original drawing.

## Ultimates

Every hero has an ultimate that unlocks at level 10 (`ULT_LV`). The rules are in `ultra.js`, which loads before `gfx.js` so the server runs them too; the drawing is in `ultrafx.js`.

- `ULT[key]` (also `HEROES[key].ult`) holds the name `n`, description `d`, aim type `t` (`self`, `point`, `line` or `target`), range `r`, cooldown `cd`, colour `col`, the cast `go(h, aim)` and the AI's check `ai(h)`, which returns a target or `true` when now is a good moment.
- `ultra(h, aim)` casts it. `aim` is `{dx, dy, f}` from the button drag (`f` is how far, 0 to 1), or `null` to aim at the nearest enemy. Units carry `ultCd`, and while an ultimate runs, `ultA` (time left) and `ultK` (whose).
- Lasting areas (domes, whirlpools, storms) go in `G.ults`, which the server sends as the `ul` table. Effects go in `G.fx` with new kinds (`ultcast`, `usun`, `umeteor` and the rest), drawn by `ultrafx.js`.
- `ultra.js` wraps `gainXp` (the unlock notice), `hurt` (Warden's dome, Brakka's lifesteal), `die` (Pyra's rebirth), `tryAttack` (Talon's extra arrows), `setupWorld` and `aiUpdate` (AI casting, faster on Hard).
- Online, the button sends the `ultra` action; `server/hooks.js` checks the aim and casts on the server.
- `server/test/ultra.test.js` casts every ultimate in a small fight, checks the damage stays in bounds, that AI heroes use them, and that a cast goes through the server.
- `js/heroes2.js` adds the second 25 heroes. The first load registers them (so portraits, the gallery and `Object.keys(HEROES)` on the server include all 50). The second load, after `ultrafx.js`, attaches their ultimates and the new rules: a 4 second position/health history and Tempra's Rewind, skeleton and puppet summons, haste that also raises attack speed, Wren's healing field, a shared blinded status (basic attacks miss half the time), per-tick ultimates for Dhoruk, Ashkar, Liang, Corvin and Rani, Torva's duel reset, and Mortis's heal block.

## Main menu

The lobby is plain HTML and CSS in `index.html`, built on the painted citadel art in `assets/ui/`: a top bar, the featured hero's card, the mode buttons and a dock. `menu.js` adds a badge above the featured hero that names their level 10 ultimate in its colour and opens the hero page, and swiping the hero on a phone. When the badge shows, the hero's card shrinks by the badge's height so the two never overlap. It watches `#featInfo` for changes rather than wrapping `renderLobby`, because `ui.js` calls its own copy of that function.

## Online play

The server (`server/`) loads the same scripts, in the same order, into one Node `vm` context per room, with a stand-in DOM (`server/sandbox.js`). `server/hooks.js` then turns that copy into a match host:

- Players' heroes have `ai:false`. Before each of them updates, the server sets `input` and `SET.autoAtk` from that player's latest input, then runs `playerUpdate`, the same code a single-player match uses.
- `G.me` on the server is a spectator that is not in `G.units`, so no hero gets special treatment.
- Messages meant for one player or one team go through `UI.flashFor`, `UI.bannerFor`, `UI.teamBanner`, `UI.meBanner` and `UI.endFor`. In a single-player match these show the message when it is for `G.me`; on the server they become events sent only to that player or team. Use them for new messages about one hero.
- Every step the server sends what changed (units, projectiles, fields, traps, walls, arenas, camps, runes and a few `G` values) and a list of events (hits, deaths, attacks, bursts, casts, banners, chat, pings). New players get one full copy.

In the browser, `js/net.js` replaces `update` during an online match. It glides units between updates, plays the events through the same effects (`GFX.onHurt`, `GFX.onDie`, `GFX.onAtk`, `burst`, sounds), and sends button presses (`cast`, `buy`, `learn` and the rest) to the server instead of running them. A new state field on a unit is sent automatically, unless its name starts with `_` or it is in `SKIP` in `hooks.js`.

## Hero Cards

A real-time card battle mini game, opened from the Hero Cards tile on the Mini games screen.

- `cards.js` builds the global `CB` and touches no DOM, so the server tests run whole matches in Node. Every hero in `HEROES` is a card: its role sets health, damage, speed and Aether cost (`ROLES`, with per-hero changes in `TWEAK`), its own reach scales its range, and it fights with its own basic attack style, finisher and three skills. A hero added to `HEROES` later becomes a card with no change here.
- The arena is 18 by 32 tiles with a river and two bridges. Each side has two spires and a keep; the keep sleeps until it is hit or a spire falls. A spire is a crown, the keep ends the match. Three minutes, then two minutes of sudden-death overtime where the next crown wins; if overtime ends level, the side whose weakest tower has more health left wins. Aether refills twice as fast in the last minute and in overtime, and three times as fast in overtime's last minute.
- `CB.create`, `CB.play`, `CB.step` and `CB.drain` run a match; `CB.aiStep` plays a side at Easy, Normal or Hard; `CB.simulate` runs AI against AI.
- `cardsui.js` adds the `cards` and `cbplay` screens to `SCREENS`, saves the deck (`aa_cbdeck`), AI level (`aa_cblv`) and record (`aa_cbrec`), and draws the arena on its own canvas: upright on a tall screen, turned sideways with your side on the left on a wide one. It uses each hero's painted sprite when it has loaded, and a drawn token until then.
- Balance: card power targets, the `CAL` and `TUNE` tables and the tower stats are explained in `docs/HERO_CARDS_BALANCE.md`; `tools/cards_balance.js` measures, refits and simulates them.
- Tests: `server/test/cards.test.js` and `server/test/balance.test.js`.

## War Table

An auto-battler mini game, opened from the War Table tile on the Mini games screen. Rules, numbers and balance results are in `docs/WAR_TABLE.md`.

- `wartable.js` builds the global `WT` and touches no DOM. Every hero in `HEROES` takes part: `COST` gives its shop cost (an unknown hero gets one from its key), `EL` its element, its role sets base stats (`ROLEB`), and its own attack style, finisher and a skill come from its kit. `TUNE` holds fitted per-hero multipliers.
- `WT.newGame`, `WT.startGame`, `WT.beginPlan`, `WT.buy` / `sell` / `reroll` / `buyXp` / `lock` / `move`, `WT.beginFight` and `WT.endRound` run a game; `WT.battle`, `WT.step` and `WT.drain` run one fight; `WT.simulate` plays a whole AI-only lobby.
- `wartableui.js` adds the `wt` and `wtplay` screens to `SCREENS`, saves the lobby size (`aa_wtn`), AI level (`aa_wtlv`) and record (`aa_wtrec`), and draws the table on its own canvas with each hero's painted sprite. It steps only your own fight on screen; `WT.endRound` finishes the others.
- Balance: `tools/wartable_balance.js` measures heroes, cost and star curves, bonuses and AI lobbies, and refits `TUNE` with `--fit`.
- Tests: `server/test/wartable.test.js`.
