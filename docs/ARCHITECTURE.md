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
10. `ui.js`
11. `hud.js`
12. `meta.js`
13. `gfx.js`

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
- Builds, the layout and the battle spell have their own keys.

## Hero definition

A hero is made of:

- **A `role`:** base stats, growth and defences.
- **An attack style** from the `ATK` table.
- **A finisher:** `FIN` in `data.js`, run by `FINK` in `engine.js`.
- **A passive:** `PASS` in `combat.js`.
- **3 skills,** each `[name, type, cooldown, range, params]`. Skill types are implemented in `SK`; `engine.js` holds the base set and `kits.js` adds the specials.

Skill descriptions are generated from `SKD`, so the text always matches the numbers.

## Graphics layer

`gfx.js` loads last and only draws. It never changes gameplay values.

- It replaces the drawing functions that `engine.js` exposes: `drawHeroSprite`, `drawMinion`, `drawMonster`, `drawTower`, `drawProj`, `drawParts`, `drawFx`, `heroBar`, `bar` and `shakeOff`. Sprite-sheet heroes, the siege beast and pets still use the earlier drawing code.
- Its own visual state lives on units in fields that start with `_` (for example `_face`, `_ph`, `_atkT`), and in the `GFX` object: its particles, ground decals and afterimages. These particles are separate from `G.parts`, so the engine's particle cap is unchanged.
- It wraps `tryAttack`, `hurt` and `die` only to read what happened (attack timing, damage taken, deaths) and start effects. Each wrapper returns the original result.
- Turning off "High-quality effects" in Settings skips glows, lights, cloud shadows and long trails, and caps its particles lower.
- To remove the layer, delete its `<script>` line in `index.html`. The game falls back to the original drawing.
