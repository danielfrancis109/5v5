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
    then `gfx2.js` (deaths, coins, level-up text and weather; browser only)
    then `gfx3.js` (full-size map on High, map light and shade, impact flashes, kill streak banners; browser only)
21. `heroes2.js` again (passives, the 25 new ultimates, and the new mechanics, wrapping the finished rules)
22. `prematch.js` (before a match: the hero lock-in countdown and the loading screen)
23. `net.js` (online play; does nothing in a match against AI)
    then `account.js` (signing in and the ranked queue on the Play online screen),
    `fairplay.js` (surrender vote rules, report reasons and honor kinds: no DOM, also loaded by the server)
    and `fairplayui.js` (the Surrender button and vote card, and honor and reports on the result screen),
    then `social.js` (friends, parties and chat)
24. `menu.js` (the main menu's ultimate badge and swipe)
25. `cards.js` (Hero Cards mini game: rules and AI, no DOM)
26. `cardsui.js` (Hero Cards: deck screen, arena drawing and touch input)
27. `wartable.js` (War Table mini game: rules and AI commanders, no DOM)
28. `wartableui.js` (War Table: setup screen, table drawing and touch input)
29. `skins.js` (skins: catalog, ownership and the recolour, no DOM)
30. `skinsui.js` (skins: picker, recoloured art and drawing skins in a match)
31. `practice.js` (practice tool: sandbox match, target dummies, damage meter and its panel)
32. `story.js` (story: ten battles, the three special heroes, the story screen and draft cards)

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
- Settings live in `SET`, saved to localStorage under `aa_settings`. The Settings menu shows them on five tabs (Game, Controls, Sound, Display, HUD), listed in `js/settingsmenu.js`. To add a setting, add a row to a tab there: `range`, `toggle`, `choice` (buttons side by side), `show` (one part of the battle screen) or `action`. `js/hud.js` draws whichever tab is open. Every gear button (lobby top bar, lobby dock, battle score chip) opens the same menu, and opening it in a match pauses the match.
- The profile (coins, XP, mastery, history) is saved under `aa_profile`. `meta.js` lends other features its coins and mastery through `Wallet`: `coins()`, `spend(n)` (false when the player is short) and `mastery()`.
- Skins owned and chosen are saved under `aa_skins`: `{own: ["warden.frost", ...], eq: {warden: "frost"}}`.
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
- Painted heroes step, lean and squash as they walk, snap forward on melee swings, kick back when they shoot, crouch then rise to cast, and get pushed back a little by hits (`onHurt` stores the hit direction in `_hdx`/`_hdy`). On High and Medium, painted heroes and monsters get a dark outline, built once per image by `spriteEdge` and cached.
- Settings > Effects quality has three levels, stored in `SET.fx`: `high`, `med` and `low`. `gHi()` is true for High and Medium; `gFull()` only for High. Medium leaves out the weather, footstep dust and the rim light. Low also skips glows, lights, cloud shadows, outlines and long trails, and caps particles lower. Any check written as `SET.fx==='low'` treats Medium like High.
- To remove the layer, delete its `<script>` line in `index.html`. The game falls back to the original drawing.

`gfx2.js` adds a second set of effects on top. The server never loads it, so it can use the page freely.

- Deaths: when `GFX.onDie` fires, it keeps a frozen copy of the hero, minion or monster (`Object.create(unit)` with its own position) and draws it in `HOOK.ground`, falling away from the last hit, bouncing once and fading into the ground. Bosses collapse in place. The copy is drawn with the normal drawing functions, with health bars and names switched off. Units dying in fog or off screen get none. At most 24 (8 on Low) are kept; `GFX.corpses` is the list. With reduced motion they fade without falling.
- Your kills spill coins (more for heroes and bosses), and taking down an enemy hero flashes the screen edges gold. Your level-ups show a rising "Level up" and a golden ring.
- On High only, and not with reduced motion: snowfall on the winter map; pollen, falling leaves and slow sun shafts by day; fireflies at night. They live in screen space and drift against the camera.
- It is wrapped in a function, so it adds no globals; it wraps `GFX.onDie` and `setupWorld` (to clear its lists for a new match) and adds hooks.

`gfx3.js` is a third layer, also browser only.

- The ground: on High, `paintGround` paints the ground canvas at full size (3000 x 3000); Medium and Low keep the 60% canvas (`GS`). Changing the effects setting repaints it. A `paintWorld` wrapper lays broad patches of light and shade over the tiles so the map does not read as one repeated pattern, darkens the lane shoulders, scatters pebbles and leaves, and adds warm light under the towers. All of it is painted once.
- The lane and base stone tiles (`cobble`, `plaza` in `env.js`) are drawn pixel by pixel by `stoneTile`: irregular stones from a wrapped, jittered grid, with bevelled edges lit from the north-west, mossy joints and mottled faces. Where image data is not available (the server's stub canvas), they fall back to the simple grid of stones. Both tiles take about 0.1s to build, once.
- Impacts (High and Medium): a white star glint where heroes take hits (and on anything you hit), and a flash and sparks where a shot vanishes before its time ran out.
- Kill streak banners: First Blood, Double Kill, Triple Kill, Quad Kill, Ascendant (five kills within 10 seconds of each other) and Team Wipe. Each shows the killer's and the fallen hero's portraits, one at a time; a waiting banner cuts the current one short. While one shows, the kill feed moves down out of its way. It hooks `GFX.onDie`, so it works online too. `GFX.banners` is the queue, handy when testing.
- Hero health bars get a thin rim in the team's colour on High.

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

## Skins

Skins are looks only: no number in a match depends on them. Every hero has the same set of lines, so a skin's id is `<hero>.<line>`, for example `warden.frost`.

| Line | Name | How you get it |
| --- | --- | --- |
| `classic` | Classic | Everyone has it |
| `frost` | Frostforged | 300 coins |
| `ember` | Emberheart | 300 coins |
| `grove` | Wildgrove | 300 coins |
| `night` | Nightshade | 450 coins |
| `gilded` | Gilded | 800 coins |
| `veteran` | Veteran | Earned at Expert mastery (150 points) with that hero |

There is no real-money store. Coins come from matches, as for hero unlocks.

- `skins.js` builds the global `HERO_SKINS` and touches no DOM, so the server loads it too. (`SKINS` in `art.js` is the list of skin tones for the drawn figures, a different thing.) `HERO_SKINS.buy(hero, line, Wallet)`, `equip`, `equipped`, `owns`, `list(hero)` and `checkEarned(mastery)` run the collection.
- **Rewards from other features:** call `HERO_SKINS.grant('warden.gilded')` (or `grant('warden', 'gilded')`). It returns `true` when the skin is new and saves at once. To add a line that is only ever a reward, give it `cost: null` and no `mast`; the picker then says it is earned as a reward.
- **The recolour:** `HERO_SKINS.recolor(data, line)` works on canvas RGBA bytes in place. Coloured cloth and armour take the line's `hue` (keeping some of the original hue variation, `hueVar`, and all of the painted shading). Grey and white parts take some of the hue (`metal`). Pixels in the range of skin tones, light or dark, and transparent pixels are left alone, so faces keep their colour. Brown leather sits in the same range, so mostly-brown heroes change less than brightly dressed ones.
- `skinsui.js` makes a recoloured copy of a hero's painted sprite (full size) and portrait (scaled down) once per skin on a canvas, a couple per frame so nothing stalls. It wraps `heroArtReady` and `drawHeroSprite`: a unit with `skin` set is drawn from the copy, with a small effect per line (frost motes, embers, leaves, shadow wisps, gold glints) that is skipped on Low effects and with reduced motion. Before the painting loads, the drawn figure uses the line's `c1` and `c2`. If the browser will not read a canvas back, the hero keeps its Classic art.
- **Who wears a skin:** `mkHero` gives your own hero (not AI heroes) the skin you chose for it. Online, the pick message carries `skin`; `room.js` keeps it only if it is a known line, `hooks.js` puts it on the player's hero, and it reaches every player as an ordinary unit field. The server cannot check that the player owns the skin, because the collection is saved in the browser, so online a player could claim a skin's perk without buying it (see the ranked switch below).
- **Perks:** every line but Classic has one small perk (`HERO_SKINS.perks`, also `lines[line].perk`):

| Line | Perk | Effect |
|---|---|---|
| `frost` | Frost Stride | +10% move speed |
| `ember` | Kindled Strikes | +12% attack damage |
| `grove` | Deep Roots | +15% max health |
| `night` | Shadow Step | Swift Boots's stats while the hero owns no boots; they use no item slot. Buying other boots replaces them; Swift Boots can't be bought on top, and the auto-buy skips boots |
| `gilded` | Early Ascent | the special (third skill) at rank 1 from level 1; rank 2 still needs level 10 |
| `veteran` | Battle Rhythm | +15% attack speed (the 2.5 cap still holds) |

  `HERO_SKINS.applyPerk(h, {ranked})` runs after `h.skin` is set: in `skinsui.js`'s `mkHero` for your own hero offline, and in `hooks.js` for each player online (the room passes `ranked`). It sets `h.perk`; a `calc` wrapper adds the boosts after items, role defences and runes. A notice names the perk when the match starts. **Switches:** `HERO_SKINS.PERKS.on = false` turns every perk off; `HERO_SKINS.PERKS.ranked = false` keeps them out of ranked matches only. Both are in `skins.js`; perks are on everywhere by default.
- **Picker:** a Skin button on the hero page (Heroes screen) and in the draft's pick bar (which also shows the equipped skin's perk in a few words) opens `#skinx`: an animated preview, each skin's card with its perk and its price or progress, the selected skin's perk in full, and Buy or Equip. Veteran skins you have reached are granted at the end of each match and when the picker opens.
- Tests: `server/test/skins.test.js` covers prices and refusals, saving, equipping, mastery skins, the recolour, each perk and both switches (offline and on the server), that with perks off a skin never changes a match (the same seeded match with and without one), and that a skin reaches the other players online.

## Practice tool

A sandbox match, opened from the Practice tool tile on the Mini games screen. The draft screen opens with `dMode` set to `practice`, every hero can be picked (locks are skipped), and `startGame` calls `beginPractice(hero)` instead of `setupWorld`.

- `practice.js` builds the global `PR`. `beginPractice` sets up the classic map with only your hero, no fog, night, egg shards or Seal Guardians, minion waves off and 1500 gold.
- `PR.setLevel`, `addGold`, `resetCds`, `fullHeal`, `addDummy`, `addFoe`, `clearSpawns`, `setDummyHp`, `sendWave` and `setWaves` change the match; `PR.noCd` and `PR.god` are toggles checked every frame. Setting a level spends skill points the way the AI does and resets training points when you go down.
- Target dummies are enemy heroes with the `dummy` flag. Wrappers on `hurt`, `die`, `calc`, `gainXp`, `aiUpdate`, `towerUpdate` and `minionUpdate` keep them still, keep towers and minions off them, give them the chosen health, and reset them to full instead of dying. Enemies from `addFoe` are AI heroes at your level that are removed when they die.
- The damage meter counts what you do to dummies and enemies, including from your summons. A combo ends after 4 seconds without a hit, and the dummy heals then.
- The panel (`#prPanel`) opens from the Practice button beside Shop or with T. Every button carries a `data-pr` action; `PR.panelHTML` builds it so tests can check that each one has a handler.
- Practice gives no coins, experience, mastery, Ascent or mission progress, or match history (the `UI.end` wrapper skips the rewards), and other modes are untouched (each wrapper checks `G.matchMode`).
- Tests: `server/test/practice.test.js`.

## Story: The Hollow Crown

Ten battles in order, opened from the Story button in the lobby. Full design and the battle list: `docs/STORY.md`.

- `story.js` builds the global `ST` (no DOM in the rules). `ST.CH` is the ten battles; `ST.FORMS` the three special heroes (Sunforged Vael, Eclipse Selune, The Hollow King).
- A battle is a normal Duel or Custom match. `ST.begin(i, key, form)` (or the Start button, which goes through `startGame`) arms the battle; a `setupMatch` wrapper then puts in the story cast, levels, gold and boss and sets `G.story`. A `setupWorld` wrapper clears `G.story`, so every other match is untouched.
- The AI difficulty of a story battle comes from the battle: `SET.diff` is a getter that returns it while `G.story` is set and the match runs. Your own setting is what `saveSet` writes.
- Special heroes keep their base hero's key, so art, passive, finisher, ultimate and the server catalogue are unchanged. `ST.applyForm(h, id)` gives the unit its own `h.H` (name, colours, a new second skill), `h.form`, and a hidden skin line (`story_<id>`, not sold in the shop) that recolours the art. Traits live in a `hurt` wrapper and act only on skill hits on enemy heroes. Health multipliers (`form.hp`, `h.boss`) live in a `calc` wrapper.
- Your pick (`{key, form}`) is saved with the story in `aa_story`. An `mkHero` wrapper applies an unlocked form to your own hero in offline matches only (never online, never to AI). Unlocked forms also appear in the hero draft next to their base hero.
- The `UI.end` wrapper pays the battle's coins once (first win, through `Wallet.earn`), unlocks the special hero and adds the story panel above the usual results. Story battles still count for the Ascent, daily missions, coins and mastery like any battle.
- Tests: `server/test/story.test.js` (cast, setup of all ten battles, difficulty, unlocks, traits, and duels that keep each special hero close to its base hero).
