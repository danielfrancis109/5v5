# Ascent Arena - Egg Shards & Colossus feature art

All files: assets/features/*.webp, 384x384 transparent WebP, same framing as assets/monsters (subject fills ~82% of the square, bottom 16px clear for the ground ring). Painted on white then cut out with the monster pipeline (process.py).

| File | Use |
|---|---|
| egg.webp | Whole dragon egg (shown at the altar once all 4 shards are back, or as an icon in the HUD) |
| shard-1..4.webp | 4 collectible egg-shard pickups on the map (top cap, side band, crystal chip, bottom bowl) |
| pedestal.webp | Shard altar at each base, 4 glowing slots around a cradle |
| companion-drake.webp | Mini companion #1: baby obsidian-gold dragon hatchling (the egg's hatchling) |
| companion-wisp.webp | Mini companion #2: crystal spirit-fox wisp (alt skin / support pet) |
| colossus.webp, colossus@2x.webp (768x768) | The unleashable Colossus that marches on the enemy base (draw ~1.6-2x titan size) |
| guardian-flame/frost/storm/stone/shadow.webp | The 5 Seal Guardians that must be beaten to unleash the Colossus; each wears the same gold rune seal so they read as a set |

Suggested engine hooks for the code agent (none exist yet):
- Shards: 4 pickup spots per side (or neutral mid-map), carried by a hero (drop on death), returned to own pedestal; 4/4 hatches a companion pet for that hero (reuse petSpawn with pet:'drake', no life timer, follows owner, ~0.35x hero dmg).
- Seal Guardians: 5 new MON entries (suggest hp 1400-1800, dmg 30-36, cnt 1, re 120); when one team has killed all 5 since the last release, spawn the Colossus for them.
- Colossus: a pushing unit on a lane path toward the enemy core (hp ~9000, dmg ~90 splash vs towers), lasts until killed; then a 3:00 cooldown before guardians can unleash it again (Daniel's "takes 3 mins to return").
