# Ascent Arena

A mobile-first MOBA that runs in the browser: 50 heroes, a 4-lane map, 5v5 against AI, and no install or build step.

Every hero starts equally slow and weak (move speed 25, 0.55 attacks per second). Experience grows speed, attack speed, power, shield and health along a gentle curve, and gold buys items that can be upgraded 3 to 5 times.

## Run it

Open `index.html` in a browser to play against AI. That's all: there is no build step and no dependencies.

If your browser blocks scripts on `file://` pages, serve the folder instead:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Turn a phone sideways for the best view.

## Play online

Online rooms need the small game server in `server/` (Node 22.8 or newer):

```bash
cd server && npm install && npm start
# then open http://localhost:8080 and tap Play online
```

Tap **Quick match** to join an open lobby with other players, or create a lobby of your own and send its link to friends. Open lobbies start on a short countdown, and AI heroes play the empty seats. [docs/ONLINE.md](docs/ONLINE.md) explains how it works and how to put it on a VPS with HTTPS.

Sign in on the same screen (a name and a password, no email) to play **ranked**: matches only against players near your rank, a skill rating, tiers from Iron to Master, 5 placement matches, seasons and a leaderboard. [docs/ACCOUNTS.md](docs/ACCOUNTS.md) covers the rules and the account API.

Signed-in players can add **friends**, see who is online, invite them to a **party** that plays together (a party of 2 can queue for ranked) and **chat** in the lobby, the party, with a friend or in a match, with mute and block. [docs/SOCIAL.md](docs/SOCIAL.md) has the details.
A losing team can **vote to surrender** from 15:00 (in any match, against AI too), and after an online match players can **honor** a teammate or **report** a player. Admins read reports at `/admin.html`. [docs/FAIRPLAY.md](docs/FAIRPLAY.md) has the rules.

## iPhone and iPad

- **Add to Home Screen:** open the game's web address in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon and plays offline after the first visit.
- **App Store app:** a Capacitor project wraps the game in a native iOS app. On a Mac with Xcode: `npm install`, `npm run ios:init`, then `npm run ios` to open it in Xcode.

[docs/IOS.md](docs/IOS.md) has every step, including signing, TestFlight, the App Store, and pointing the app at your online server.

## Controls

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move | Drag on the left half of the screen | WASD or arrow keys |
| Attack | Hold Attack (standing still auto-attacks) | Space |
| Skills | Tap to auto-target, drag to aim, hold to read what it does | 1, 2, 3 |
| Ultimate (from level 10) | Gold ultimate button: tap, or drag to aim | R or 4 |
| Battle spell 1 | Inner spell button (next to Home) | F |
| Battle spell 2 | Outer spell button | C |
| Ward | Ward button | V |
| Active item | Item button | G |
| Recall to base | Home | B |
| Shop | Shop | P |
| Practice tool panel (practice mode only) | Practice button beside Shop | T |
| Look around the map | Tap and drag the minimap | |
| Ping | Hold on the minimap | |

Spell 2 is **C**. **D** already moves right, as part of WASD, so it is not a spell key. Pick the two spells and your rune page on the hero screen; they are saved in this browser. An older saved spell becomes spell 1, and spell 2 starts as Heal (or Flicker, if spell 1 is already Heal).

## Features

- **Heroes:** 50 heroes in 6 roles (Tank, Fighter, Assassin, Mage, Marksman, Support). Each hero has:
  - its own basic-attack style;
  - a finisher that fires every 3rd to 5th hit;
  - a passive;
  - 3 skills with ranks: taunts, knock-ups, transformations, attack-speed frenzies, untargetable strikes, summons, clones, traps, walls, arenas, channelled barrages, map-wide ultimates, silences and guardian saves;
  - an ultimate that unlocks at level 10: 50 of them, each with its own effects and a cut-in banner, such as Warden's Ninth Gate dome, Lancer's Dragon's Descent, Mystic's Starfall, Pyra's Phoenix Rebirth and Lumen's Dawnbringer, which brings a fallen ally back. The second roster adds Korrgan's Leviathan Chain, Tempra's Chrono Break, Morwen's Army of the Dead and the rest. AI heroes use theirs, and they work online.
- **Map:**
  - 4 lanes with 2 towers each plus a core per team;
  - a jungle with 12 camps, the Red and Blue buffs, and the Drake and Titan bosses;
  - river runes, supply crates every 45 seconds, bushes, tree walls, fog of war and day/night;
  - egg shards to carry home for a companion, and five Seal Guardians that unleash a lane-pushing Colossus;
  - Summer and Winter themes.
- **Economy:** 24 items, most of them built from cheaper parts. Items have 3 to 5 upgrade tiers, 4 have active abilities, and you can save a build per hero.
- **Modes:**
  - Classic 5v5 with a ban and pick draft;
  - 1v1 Duel, 3v3 Brawl and Custom matches;
  - a tutorial;
  - Story: The Hollow Crown, ten battles in order with a short story before and after each. They grow from a 1v1 duel to a full 5v5 against a boss, and battles 3, 6 and 10 unlock three special heroes (Sunforged Vael, Eclipse Selune and The Hollow King) you can then pick in any offline match;
  - a practice tool (on the Mini games screen): pick any hero (locked or not) on the full map with no fog, then set your level, add gold, reset or turn off cooldowns, turn on god mode, spawn target dummies or AI enemies at your level, send or switch off minion waves, and read a damage meter that shows each combo's damage, time and damage per second;
  - 5 mini games: Hero Cards (a real-time card battle with all 50 heroes), War Table (an auto-battler: draft heroes from a shared shop, place them, and outlast up to seven AI commanders), Egg Hunt (4v4 with AI allies, best of three), Guardian Raid and Jungle Rush.
- **Battle spells:** two different spells per hero. Flicker, Heal, Execute, Purify, Sprint, plus Ignite, Barrier, Exhaust, Smite, Reveal and Hush.
- **Rune pages:** pick a page before a match, under the battle spells. A page is one keystone (Warpath, Ember Strike, Starfall, Swift Step, Stoneheart or Aegis, one suited to each role) and three stat shards (Offense, Flex, Defense). **Recommended** uses your hero's role page; **Edit pages** builds and names up to six of your own, saved in this browser. AI heroes use their role's page, and online players bring the page they picked.
- **AI:** Easy, Normal and Hard difficulty. AI heroes:
  - group up for objectives and defend towers;
  - roam to help other lanes;
  - dodge skillshots and open fights with crowd control;
  - answer quick-chat pings.
- **Progression:** account level, coins, hero mastery and match history.
- **Hero Road:** new players start with 10 heroes (Warden, Bastion, Lancer, Vael, Reaver, Mystic, Pyra, Ranger, Rook, Lumen). Every other hero has one goal that unlocks it: a first win on each story battle, wins in Egg Hunt, Guardian Raid, Boss Rush and Hero Cards, achievements, Ascent levels, account levels, the Daily Gift and mastery. A hero can also be unlocked early for 1,500 coins or a Hero Ticket. Unlocks, achievements, missions and level-ups show celebration pop-ups (never during a battle). The Daily Gift gives a box a day (coins on days 1 to 6, a hero on day 7 for the first three weeks); missed days don't reset it. Players away 3 days get 250 coins, 7 days 500 coins and a Hero Ticket. The first win each day gives 100 coins. Existing players keep every hero they bought or played and every goal already met. Free play (all heroes) is off by default and can still be turned on in Settings.
- **Goals between matches** (Ascent button in the lobby, rules in `js/ascent.js`):
  - **The Ascent**, a free reward track of ten levels. Each level has one goal, counted from the moment you reach it, and pays coins and a title shown on your profile: Recruit (finish a battle), Squire (5 takedowns), Skirmisher (win 2), Strategist (War Table top half), Vanguard (5 enemy towers), Champion (3 different heroes), Warlord (MVP), Master (150 mastery points), Conqueror (win 4) and Ascended (win a 5v5 with 10 takedowns). One game moves you up at most one level. Crests go bronze, silver, gold, then a crowned violet crest at level 10.
  - **Daily missions:** three a day, picked from the date, with coins for each and a 100 coin bonus for all three.
  - **Achievements:** eleven lifetime milestones, such as 25 battles, 100 takedowns, 25 towers, a War Table win and finishing the Ascent, each paid once.
  - Battles here are Classic, duel, brawl, custom and online matches; the tutorial, Rush, Egg Hunt and Guardian Raid don't count. Progress lives in the browser profile, like coins.
- **Skins:** every hero has six skins besides Classic: Frostforged, Emberheart and Wildgrove (300 coins), Nightshade (450), Gilded (800), and Veteran, earned by reaching Expert mastery with the hero. Pick one from the hero's page or with the Skin button on the draft screen. Your skin shows in matches, and online the other players see it too. Each skin also gives one small perk in matches: Frostforged +10% move speed, Emberheart +12% attack damage, Wildgrove +15% max health, Nightshade free Swift Boots that use no item slot, Gilded the level 6 special from the start, Veteran +15% attack speed. AI heroes get no perks. Skins are never sold for money.
- **Interface:**
  - a main menu on painted citadel art, with the featured hero, a badge naming their level 10 ultimate, and swipe to change hero on a phone;
  - kill feed, scoreboard and death recap;
  - objective timers, off-screen enemy arrows and segmented health bars;
  - a button layout editor;
  - Full, Minimal and Clean interface modes;
  - synthesized sound and music;
  - colour-blind team colours.

## Project structure

Plain JavaScript, loaded in order by `index.html`. Each later file wraps or extends the engine through its global functions and the `HOOK` extension points.

| File | What it holds |
| --- | --- |
| `index.html` | Every screen's markup and style |
| `js/data.js` | Roles, the first 25 heroes, items, monsters, map layout (lanes, camps, rocks, bushes, crates) |
| `js/heroes2.js` | The second 25 heroes (Korrgan through Coppel), their finishers, passives, balance and level-10 ultimates. Loaded twice: roster after `kits.js`, rules after `ultrafx.js` |
| `js/egg.js` | Egg shards, altars, the hatchling companion, and the Egg Hunt mini game |
| `js/colossus.js` | The five Seal Guardians, the Colossus, and the Guardian Raid mini game |
| `js/art.js` | Hero portraits (SVG) and in-battle hero figures (canvas), lobby art |
| `js/env.js` | Environment kit: ground patterns, props, zones, tree walls, map painter |
| `js/engine.js` | Simulation, movement, combat, AI, rendering, minimap |
| `js/systems.js` | Settings, sound, match stats, bounties, targeting, health bars, ambient effects |
| `js/combat.js` | Skill ranks, drag-to-aim, passives, battle spells, armour and magic resist, balance values |
| `js/map.js` | Fog of war, day/night, wards, siege beast, match modes |
| `js/items_ai.js` | Recipes, active items, saved builds, shop helpers, AI difficulty and teamwork, pings |
| `js/kits.js` | Signature specials (taunt, transform, summons, walls and the rest) |
| `js/ui.js` | Menus, hero gallery, draft, shop, battle HUD, mini games, main loop |
| `js/settingsmenu.js` | The Settings menu: its five tabs (Game, Controls, Sound, Display, HUD), which setting sits where, and how each row reads and writes `SET`. No DOM |
| `js/hud.js` | Kill feed, scoreboard, death recap, timers, drawing the Settings menu, interface modes |
| `js/ascent.js` | The Ascent (ten levels), daily missions and achievements: rules and markup, no DOM |
| `js/meta.js` | Profile, coins, mastery, unlocks, post-match screen, bans, tutorial, layout editor |
| `js/skins.js` | Skins: catalog, coins and ownership, skin perks, the recolour (no DOM; the server loads it too) |
| `js/skinsui.js` | Skins: picker, recoloured art and the skin in matches |
| `js/ultra.js` | Level 10 ultimates for the first 25 heroes: rules, zones, AI use, and the unlock |
| `js/gfx.js` | Graphics and animation layer: animated heroes, minions, monsters and towers, projectile trails, impact and death effects, lighting, health bars |
| `js/ultrafx.js` | Drawing for the ultimates: effects, cut-in banners, zones, the ultimate button and its aiming, ambient motes |
| `js/prematch.js` | Before a match: the hero lock-in countdown on the draft screen and the loading screen (against AI and online) |
| `js/net.js` | Online play in the browser: the room screen, sending input, and showing the world the server sends |
| `js/account.js` | Signing in, your rank, the ranked queue and the leaderboard, on the Play online screen |
| `js/fairplay.js`, `js/fairplayui.js` | Surrender votes, honor and reports: the shared rules, and the button, vote card and result-screen panel |
| `js/social.js` | Friends, parties and chat on the Play online screen, and typed chat in online matches |
| `js/menu.js` | The main menu's ultimate badge on the featured hero, and swipe to change hero |
| `js/cards.js` | Hero Cards mini game rules: cards from every hero, the arena, towers, Aether and the AI opponent |
| `js/cardsui.js` | Hero Cards screens: deck builder, the battle arena and touch controls |
| `js/wartable.js` | War Table mini game rules: shop, shared pool, gold, levels, stars, bonuses, fights and the AI commanders |
| `js/wartableui.js` | War Table screens: setup, the table, the shop and touch controls |
| `js/story.js` | Story: the ten battles, the three special heroes and their traits, the story screen and the draft cards |
| `js/practice.js` | Practice tool: sandbox setup, level, gold and cooldown controls, target dummies, AI enemies, the damage meter and its panel |
| `server/server.js` | Online server: serves the game, holds rooms and their WebSocket connections |
| `server/lobby.js` | What a connection can ask for outside a match: rooms, signing the connection in, the ranked queue |
| `server/accounts.js`, `server/store.js`, `server/api.js` | Player accounts, the file they are kept in, and the HTTP API (`/api/…`) |
| `server/ranked.js`, `server/matchmaker.js` | Skill rating, ranks and seasons; matchmaking by skill, with parties kept together |
| `server/social.js` | Friends, parties, who is online and chat |
| `server/fairplay.js`, `admin.html` | Surrender votes in a room, honor on accounts, reports in `reports.json`, and the admins' report page |
| `server/room.js` | One room: lobby, the hero pick and lock-in, the loading screen, the match loop and who gets which update |
| `server/sandbox.js`, `server/hooks.js` | Run the game scripts on the server, and turn the world into small updates and events |
| `server/test/` | Tests with several simulated players (`npm test`) |
| `server/deploy/` | VPS files: systemd service, Caddy HTTPS config, update script |
| `tools/balance_sim.js` | The duel simulation used to tune hero damage and health |
| `tools/cards_balance.js` | Measures, refits and simulates Hero Cards balance (see `docs/HERO_CARDS_BALANCE.md`) |
| `tools/wartable_balance.js` | Measures, refits and simulates War Table balance (see `docs/WAR_TABLE.md`) |
| `manifest.webmanifest`, `sw.js`, `precache.json`, `icons/` | Home Screen install: app name and icons, and the offline file cache (`node tools/precache.js` refreshes the list) |
| `package.json`, `capacitor.config.json`, `app/` | The iOS app: Capacitor setup, `app/build-web.js` (copies the game into `www/`), `app/patch-ios.js` (landscape, icon, launch screen), `app/config.json` (online server address) |
| `.github/workflows/ios.yml` | Manual check that the iOS app builds, on a cloud Mac (see `docs/IOS.md`) |

## Common changes

- **Add a hero:**
  1. Add a `hero(...)` line in `js/data.js`: key, name, role, colours, look, attack style, and 3 skills. Each skill is `[name, type, cooldown, range, params]`.
  2. Add a finisher in the `FIN` table in `data.js`.
  3. Add a passive in `PASS` in `combat.js`.
  4. Optionally, add a look in `LOOKX` in `art.js`.
- **Add painted art:**
  - For a hero, set `HEROES[key].sprite = {img, frames:{idle:[...], walk:[...], attack:[...], cast:[...]}, fw, fh}`. The game uses it in place of the code-drawn figure.
  - For a monster, add `assets/monsters/<key>.webp` (384×384, transparent, facing screen-right, feet 16px above the bottom). The battlefield uses it automatically. Until the file loads, the camp keeps its code-drawn figure.
  - For the ground, set `ENV.images[name]` to a seamless tile image. It replaces the pattern of the same name.
- **Rebalance:** run `tools/balance_sim.js` in the browser console on a loaded game page to get duel win rates. Then adjust the `BAL` table in `combat.js`.
- **Tune speed:** `BASE_SPD` in `data.js` sets the starting speed of both heroes and minions.

## Roadmap

- **Online:** quick match, lobbies from a link, accounts, ranked play with skill-based matchmaking, friends, parties and chat work now, and so do surrender votes, honor and reports. Password reset by email and server-side fog of war are next.
- **iPhone app:** wrap the page with Capacitor and set `window.AA_SERVER` to the VPS address (see [docs/ONLINE.md](docs/ONLINE.md)).
- **Art:** more environment tile paintings, on top of the hero and monster sprites already in the battle.
- **Match length:** with the slow starting speed, AI-only test matches ran past 30 minutes. Late-game tower damage or faster minions would shorten them.

## License

No license has been chosen yet, so all rights are reserved by default. Add a `LICENSE` file before sharing or accepting contributions.
