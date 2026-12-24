# Snails: Game Design

Numbers here are starting values for playtesting. All of them live in content data, not code
(see [extensibility.md](extensibility.md)).

## Match overview

Teams take turns in a fixed rotation. Within a team, snails rotate so each snail acts once before
any snail acts twice. A match ends when its mode's win condition is met.

## Turn structure

| Phase | Default | Notes |
|---|---|---|
| Intro | 2 s | Camera frames the active snail; wind is shown. |
| Action | 30 s | Move, jump, aim, switch weapon, use utility. Timer shown on TV and phone. |
| Fire | instant | Firing ends the free-action period (except for multi-shot weapons). |
| Resolve | variable | Projectiles fly, terrain collapses, damage applies, effects settle. No input. |
| Retreat | 3 s | Active snail may crawl, hop or retreat into its shell; others frozen. Tech can extend. `endTurn` or a shell retreat cuts it short (CPUs always do). |
| Settle | until still | Wait for all snails and debris to rest; then deaths, drowning and crate drops resolve. |

Rules:
- The action timer pauses during Resolve; it starts counting down on the first input in a turn
  only if "lazy start" is enabled (off by default).
- A snail that fires with no timer left gets only the Retreat window.
- Ending the turn early from the phone skips directly to Retreat if a shot was fired, otherwise to
  Settle.
- Skipping all turns three times in a row marks a human as idle and offers a CPU takeover.

## Snail movement

Snails are slow and committed, but never fiddly: they stick to what they crawl on.

- **Crawl:** 1.5 m/s on flat ground (a snail is about 0.5 m long; a map is roughly 60 to 100 m wide),
  with a short ramp up and down. The stick is analogue (`magnitude` 0..1 on `move`).
  Crawl leaves a visible **slime trail** that fades over about 20 s.
- **Turning (two axes):** the move intent has a crawl axis (forward/back along the facing) and a turn
  axis (-1..1, `turnRate` 2.5 rad/s at full input, grounded only, also standing still). Turning is
  its own input on `move`, not part of `aim` (aim's optional `facing` stays for the shot only). The
  sim only integrates the standing input each fixed step, so it is deterministic and replayable.
- **Snail collision:** barrels are solid too; snails are 0.5 m-radius spheres that cannot overlap. Crawling into another
  snail is blocked (sliding along or backing away is fine); a jump landing on, knockback into, or a
  spawn overlapping another snail is resolved by a deterministic horizontal separation after
  movement (half each, pairs in team/snail order, ties broken by id).
- **Slime trail:** Cosmetic and mechanical. Allies move 25% faster along fresh trail; enemies are
  unaffected. Trails are one of the tools for pathing and for the AI to read recent movement.
- **Climbing:** one rule: snails climb everything except sheer or overhanging walls (steeper than
  82 degrees), slower the steeper. They crawl over ledges up to about 0.6 m and slide along anything
  they cannot pass; a bigger step down is a short fall. Sheer faces are drawn cold, dark and streaked,
  and hatched amber near the snail being driven. A refusal (wall or deadly edge) shows a puff and a
  wobble. A snail hemmed in (crater, shaft, crevice) that keeps pushing can always crawl out. Sticky
  Climb lets a snail crawl up sheer walls anywhere.
- **Edges:** near a drop of more than 3 m, or water, a crawling snail slows; at the lip it holds for
  0.4 s of continued pushing before going over. Jumps are not guarded.
- **Jump:** A "flop-hop": about 3.5 m far and 2.2 m high on the flat, with slight mid-air steering.
  A jump started against a wall rises first and carries over; clipping a ledge lip pulls the snail
  up. A press just after leaving a ledge, or up to 0.15 s before touchdown, still counts.
- **Knockback:** a knocked snail slides off steep ground and skids briefly to a stop.
- **Input:** only the active snail takes move input, and it is dropped when the turn stops waiting
  for it (shot in flight, settling).
- **Backflip:** Higher, shorter arc (1.2 m forward-reversed, 2.5 m high), 1 charge, longer recovery
  (0.8 s without crawling or hopping). Sent as `move` with `backflip` (intent `backflip`).
- **Move budget:** 8 s of crawling per turn (separate from the 45 s timer, so crawling is the real
  cost). Mobility techs extend this.
- **Shell retreat (defensive stance):** Instead of acting further, a snail can draw into its shell.
  While retreated: takes 40% less direct and 60% less blast damage, cannot be knocked into
  the air as far, but cannot act on its next turn start for 2 s. Shell integrity matters:
  cracked shells reduce the benefit (see [snail-visuals.md](snail-visuals.md)). Pulling into the
  shell is also the safe way to end a turn after firing. Command `shell` (intent
  `shellRetreat`); melee damage counts as direct (x0.6), everything explosive as blast (x0.4),
  knockback x0.5, fall damage x0.5. A cracked shell protects less: the
  reduction is kept in full above 75% health, 85% of it above 50%, 60% above 25%, else 35%.

## Health, falling and drowning

- **Health:** 100 base. Shell Armour techs add up to +60.
- **Fall damage:** Free falls up to 3 m are harmless. Beyond that: 4 damage per extra metre, cap 40.
  Landing in soft soil (dug terrain, leaf piles) halves it. Retreated snails take 50%.
- **Drowning:** Puddles are instant death for snails that enter below the surface, unless they
  have Bubble Shell or are on a lily pad / floating prop. A puddle only fills a real dip: its
  surface is at most the lowest point of the rim around it, so on flat ground it is a thin wet
  film and nobody drowns. Water rises in sudden death.
- **Out of bounds:** Leaving the map edge or falling below the world floor is instant death.
- **Knockback:** Explosions push snails away. Knockback is scaled by weapon and reduced by the
  Heavy Shell techs.

## Terrain and destruction

The world is a 3D voxel signed distance field (see ADR-0005). Weapons carve spheres or other
shapes; some add material.

- **Material types:** every solid cell carries a material (a compact `Uint8Array` beside the
  SDF, `SdfGrid.materials`; index into `materialTable`, defined in `terrain/materials.ts`).
  Carving is resistance-scaled per cell: the carve radius in a cell is `radius * (1 - carveResistance)`,
  so a crater is shaped by every layer it cuts and stops at rock. Base materials: Soil (0,
  diggable), Sand (-0.2, carves slightly more, soft landing), Clay (0.5, half radius), Stone (0.8,
  and indestructible by carves whose damage power is below 30, so weak weapons leave it untouched).
  Resistance may go down to -0.5. Not yet implemented: Roots and Leaf litter.
- **Material layout:** the generator lays strata deterministically from the map seed: sand on
  beaches, a metre of soil on top, wobbly clay layers below, rock boulders and bedrock at depth.
  Clients regenerate the grid from the seed (as for the SDF), so the material layer needs no wire
  payload; carves and collapses never change materials. The `terrainCarved` event carries the
  carve's damage `power` so the render replica applies the identical per-cell rule. The renderer
  tints sand, clay and rock by material (per-vertex colour from the nearest cell).
- **Collapse:** Unsupported soil fragments fall. Small chunks become debris that deals 5 to 10
  damage; large chunks bury snails (trapped, they must dig out using a tool or wait).
  (Core currently drops each floating cluster rigidly onto its support and lifts snails out of it;
  unsupported clusters are removed. Debris damage and burial are not yet implemented.)
- **Maps:** Hand-authored seeds plus procedural generation. Maps are 3D but playable as a mostly
  side-on 2.5D view; vertical depth matters through tunnels and burrows.
- **Camera:** Display-side concern; follows action, never decides rules.

## Map styles

Procedural maps pick a terrain style (`packages/core/src/terrain/styles/`). Reusable SDF helpers
(`features.ts`: `buildTunnel`, `tunnelCarve`, `wobblyPath`) bore tunnels along wobbly capsule chains.

- **Choosing a map:** the host picks the **Map** setting in the phone lobby: Random (default),
  Island, Archipelago, Highlands, Caverns or Canyon. `mapStyle` is a normal match setting (saved
  with the others). On match start the server resolves Random with `resolveMapStyle(setting, seed)`
  (uniform over the styles, a pure function of the seed) and sends the concrete `style` in the
  terrain params, so every client builds the same map. The Weapons demo arena ignores the style.
- **Map size:** the **Size** setting (`mapSize`: Auto default, Small, Medium, Large, Huge) sets the
  horizontal grid: 104, 140, 176 and 192 cells (52, 70, 88 and 96 m at 0.5 m cells; height stays
  48 cells). Small is the original arena. Auto resolves with `resolveMapSize(setting, snailCount)`
  by total snails (teams x per team): up to 6 Small, up to 12 Medium, up to 24 Large, more Huge.
  The server sends the resolved `nx`/`nz` in the terrain params. Every style lays out its
  landmasses relative to the grid and adds features on bigger maps (`extraFeatures` in
  `styles/shared.ts`, zero at 96 cells so small maps are unchanged): more islets (Island),
  more islands (Archipelago), more peaks (Highlands), more chambers (Caverns), more tributary
  gorges (Canyon). The sea ring at the edges stays. Generation takes about 0.2 to 0.7 s per
  style at Huge.
- **Highlands:** a big terraced island: two tall hills (about 17 m and 13 m) with a low pass
  between them. Each rises in broad shelves joined by banks a snail can climb, with gentle ramps
  winding up, so every level can be reached. One tunnel (or gully, where the roof is thin) runs
  through the tallest hill. Spawns prefer open sky and 6 m of clear ground behind the snail
  (`terrain/spawn-view.ts`).
- **Archipelago:** Four or five islands (one large, the rest small) in open water, separated by
  channels roughly 3 to 8 m wide that can be crossed with weapons or ropes. Shores vary: wide sandy
  beaches with a gentle slope into the water, and rocky headlands with cliffs (rock material).
  Shallow sandbars lie just under the surface along some channels, a few sea stacks (tall rock
  pillars) stand in the water, and one natural rock arch spans the shallows beside the big island.
  Islands have gentle hills. Shapes scale with the grid size. Implemented in `styles/archipelago.ts`
  and `styles/coast.ts`.
- **Caverns:** a tall flat-topped mesa (about 16 m with a rolling top, rocky knolls, shallow hollows and a stepped second tier, clean steep strata cliffs, a low shelf around its foot)
  hollowed by 2-3 domed chambers (5-8 m wide, 3-5 m tall, flat floors above the water) joined by
  tunnels. Each chamber has a mouth at ground level in the cliff, and two skylight shafts drop
  from the mesa top into chambers. At least 2.5 m of rock roofs every chamber. Walls and cave
  shells are rock; the top keeps soil. Implemented in `styles/caverns.ts`.
- **Canyon:** a high tableland island (top about 13 to 16 m, gently rolling, with soil) cut by a
  winding gorge and a tributary (4 to 8 m wide) that reach the sea at both mouths. Walls are steep
  layered rock (alternating rock and clay bands), with stepped ledges snails can stand on and
  undercut overhangs. Floors are sand with a shallow stream, and one natural rock bridge spans each
  gorge. Gorge walls use a horizontal distance to the centre line, so they stay clean. Snails
  spawn on the tableland and on ledges. Implemented in `styles/canyon.ts`.

## Wind

- Wind is a 2D vector, redrawn every turn, shown as an arrow and leaf particles.
- Range 0 to 10 units; 10 shifts a standard shell about 12 m over a 40 m shot.
- Wind affects all projectiles except Hitscan and Beam types. Light weapons (spores, bubbles)
  take 2x.
- Setting: Off, Low (0 to 3), Normal, Storm (changes mid-flight).
- The Weather Vane tech (Utility branch) previews next turn's wind.

## Weapon categories

| Category | Behaviour | Example |
|---|---|---|
| Projectile | Ballistic arc with gravity and wind | Salt Shaker |
| Thrown | Short arc, fused or contact | Slime Grenade |
| Bouncing | Bounces off terrain, fused | Pebble Roller |
| Guided | Steerable or homing after launch | Radula Missile |
| Area | Placed or dropped, lingers | Spore Cloud |
| Digger | Tools that carve, not damage | Shell Drill |
| Melee | Short range, high knockback | Shell Bash |
| Utility | No damage; repositions or protects | Slime Rope |

Ammo: base weapons have infinite uses; special weapons come in limited stock, granted by research
unlocks, crates and match settings.

## Initial weapon list (base content pack)

| # | Name | Category | Behaviour | Damage | Notes |
|---|---|---|---|---|---|
| 1 | Pebble Toss | Projectile | Plain stone lobbed with power control. | 40 direct, r=3.5 m | Infinite ammo; the default. |
| 2 | Salt Shaker | Projectile | Cluster of 5 salt grains, spread by power. Salt is the snail's nemesis. | 18 each, r=1.5 m | Salt does an extra 4 damage per turn to the target for 2 turns (burn-like). |
| 3 | Slime Grenade | Thrown | 3 s fuse; bursts into sticky goo. | 48, r=3.5 m | Goo slows snails in radius by 50% for 1 turn. |
| 4 | Pebble Roller | Bouncing | Heavy round stone; rolls downhill and bounces; 4 s fuse. | 45, r=3 m | 2 uses. Great on slopes; terrain-dependent. Terrain never detonates it (bounce motion); only the fuse or a snail does. |
| 5 | Radula Missile | Guided | Launches; player steers left/right with the joystick for 4 s. | 60, r=3 m | Short guidance window; wind has a strong effect. |
| 6 | Spore Cloud | Area | Mushroom spore canister. Cloud lingers 3 turns. | 6 per turn start, r=4 m | Ignores shell retreat. Blown by wind. |
| 7 | Shell Drill | Digger | Spinning drill tunnels 8 m in the aimed direction. | 0 (25 if it hits a snail) | Escape and flank tool. Tube 1.6 m wide; rock stops it (carve power 20 < rock 30). |
| 8 | Shell Bash | Melee | Headbutt with the shell at point blank. | 30 + heavy knockback | Knocks enemies into puddles. Needs the shell upgraded or intact. |
| 9 | Slime Rope | Utility | Fires a sticky strand; swing or climb. | 0 | Replaces jumping; 1 per turn. |
| 10 | Dew Bomb | Area | Water balloon; leaves a temporary puddle for 3 turns. | 25, r=3 m | Floods low pits; extinguishes salt; can drown enemies. |
| 11 | Beetle Barrage | Special | Calls in 6 delayed shells across a line. | 30 each | Unlocked by research (Weaponry III). Strikes 2 s after the flare, same turn. |
| 12 | Snail Mail | Utility | Teleport your snail to a marked spot after a 1 turn delay. | 0 | Utility branch unlock; telegraphed arrival point. |
| 13 | Lettuce Wall | Utility | Grows a 5 x 2 m soil bank where it lands, for cover or trapping; never buries a snail. | 0 | 2 uses; available from the start. |
| 14 | Dew Whirl | Thrown | Yanks snails within 6 m together, then throws them all up and outwards a second later. | 45, r=3.5 m | 1 use; Eye-Stalk Optics. |
| 15 | Pepper Sneeze | Melee | Burst at the muzzle that flings snails away: off ledges, into puddles. No crater. | 15, r=3 m + knockback 24 | 1 use; available from the start. |
| 16 | Seed Pod Mine | Thrown | Stays where it lands, arms after 2 s, lasts 6 turns; beeps 1.5 s when a snail is within 1.5 m. | 55, r=2.5 m | 1 use (Spiked Whorl grants 2 more). Blasts set it off. |
| 17 | Conker Splitter | Bouncing | 2 s fuse, then 6 bouncing conkers. | 32 husk, then 18 each | 2 uses; Heavy Pebbles. |
| 18 | Acid Rain | Area | Cloud for 3 turns that nibbles the ground away. | 3 per turn, r=3 m | 1 use; Beetle Calls. |
| 19 | Egg Timer | Thrown | Sticks to a snail or the ground and goes off at the start of the next turn (follows the snail). | 75, r=4 m | 1 use; Egg Hunt. |
| 20 | Frost Lettuce | Thrown | Chills: crawl x0.3 and weaker jumps for one turn. | 30, r=3 m | 2 uses; Weather Vane. |
| 21 | Salt Lamp | Special | Marks a 10 m strip; 2 s later 4 salt patches sit on it for 3 turns. | 4 per turn (salt) | 2 uses; Salt Mining. |
| 22 | Swap Slug | Utility | Swaps places with the snail nearest the impact (2 m). | 0 | 1 use; Hop Training. |
| 23 | Boom Radish | Special | Dropped at your feet; goes off 5 s later with a big crater. The retreat lasts until it does. | 75, r=4.5 m | 1 use; available from the start. |

A snail that is touched takes the full figure; splash falls off gently to about a third at the
edge of the radius.

The Gadget Crate (Conker Splitter, Seed Pod Mine) and Party Crate (Dew Whirl, Swap Slug, Egg
Timer) give these without research. CPU snails value delayed and indirect weapons through each
weapon's `aiHint`, and rotate one extra weapon into the search each turn.

## Map hazards

With the "Barrels and mushrooms" setting on (default), 3 to 8 hazards are seeded from the match
seed away from spawns (fixed spots on the demo map):

- **Pufferball barrel:** explodes when a blast reaches it (25 damage, r=3 m, small crater) and
  chains to other barrels and mines. A projectile that hits it detonates.
- **Bouncy mushroom:** snails falling onto the cap bounce (90% of the speed, no fall damage) and
  projectiles ricochet off it.

Both fall if the ground under them is carved away and are lost in water.

## Crates and pickups

- Crates parachute in (as a leaf) every 3 rounds by default; up to 2 on the map.
- **Types:** Supply (random weapon stock), Calcium (research resource, see
  [technology-research.md](technology-research.md)), Health (heal 25), Utility (one-use tool such as
  Slime Rope), and rarely a Mystery crate (random good-or-bad effect).
- Crates are picked up by crawling over them. Design intent: opening takes a free turn action
  that damage can interrupt; currently (M4-14) pickup is immediate on contact. See
  [extensibility.md](extensibility.md#crates-and-pickups) for the drop rules as built.
- Shooting a crate destroys it; crates can be nudged by explosions and drift downhill.
- Rare **Golden Crates** carry a research jump (instant tier advance) and are announced by the
  display with a sound cue. They are placed away from the leader.

## Win conditions

- **Last team standing** (Classic).
- **First to research goal** (Research race).
- **Hold the zone** (King of the Hill).
- **Sudden death:** From round 9 (configurable, or off), water rises 0.6 m per round (a share at
  every turn start) and/or max health of every snail falls to 1 over 5 rounds, per the
  sudden-death type setting (water, drain, or both; default both). The display announces it.
  Ensures every match ends. With more than two
  teams the standard round 9 comes one round earlier per extra team (never before 6), and the
  standard 45 s turn becomes 30 s from five teams; values the host changed are kept.
- **Stock:** with more than two teams, weapons that start with two or more uses get two more.
- **First turn:** which team moves first is drawn at random for every match.
- **Draw:** If the last snails die simultaneously, the team that dealt the most damage to other
  teams that turn wins; on a tie, or if nobody dealt damage, a draw is declared.

## Game modes

### Classic
Eliminate the opposing teams. Default match length 20 to 30 min. All techs available.

### Research race
The goal is to finish a target tech (the "Great Spiral", a 4th-tier capstone available in every
branch; picking one locks others) before opponents. Combat still matters: damage dealt and
crates give Calcium, and kills do not end the game unless a team is eliminated. Good for
shorter matches with pacifist-leaning groups.

### King of the Hill
A glowing "Dewdrop Zone" appears and relocates every 3 rounds. A team scores 1 point per snail in
the zone at the end of its turn, 3 for holding it alone. First to 30 wins. Eliminated teams
respawn after 2 rounds as a shell-less "hatchling" with 20 health. Encourages aggression and
makes mobility techs valuable.

Implementation notes (`mode: 'kingOfTheHill'`): the zone is a 3 m radius, 4 m tall column placed
on dry, fairly flat ground from the terrain RNG stream (first at match creation, then at the
start of every 3rd round, preferring at least 9 m from its previous spot). Scoring happens at
the end of each turn for the team that just played: 1 point per living snail of that team in
the zone, plus 2 when no other team has snails in it (so a lone snail scores 3). The first team
to 30 wins (`matchEnded` reason `hill`); last-team-standing and the turn limit still apply.
Events: `hillMoved`, `hillScored`. A wiped-out team gets its first snail back as a shell-less hatchling (20 health) two rounds later (`snailRespawned`); no new hatchlings are booked once sudden death has begun.

Single-player [solo trials](solo-trials.md) sit beside the multiplayer modes.

Modes are content definitions; custom modes are possible via the event bus.

## Match settings

| Setting | Options (default bold) |
|---|---|
| Teams / snails each | 2 to 4 teams, 1 to 4 snails (**3**) |
| Turn time | 15 / 30 / **45** / 60 s |
| Starting health | 50 / **100** / 150 |
| Wind | Off / Low / **Normal** / Storm |
| Map | Preset list or Random seed; size S / **M** / L |
| Crates | Off / Rare / **Normal** / Frequent |
| Research | Off (classic weapons only) / **On** / Fast |
| Sudden death | Off / **Round 20** / Round 12; type water / drain / **both** |
| Fall damage | Off / **On** / High |
| Barrels and mushrooms | Off / **On** |
| Friendly fire | **On** / Off |
| Team colours | Auto or picked in the lobby |
| Weapons demo | **Off** / On (see below) |

Presets: *Quick* (2 snails each, fast research, round 12 sudden death), *Standard*, *Epic*
(4 snails, slow research, large map).

### Weapons demo map

Ticking "Weapons demo map" in the host's lobby settings (`demo: true` in the match settings)
starts a fixed, deterministic test arena instead of a generated island. Seen side-on from the
west: a beach and sea (Shell Bash knockback into the water), a start plateau, a step up to a
ledge (Slime Rope), a long slope (Pebble Roller), a narrow pit (Dew Bomb puddle drowning), a
landing terrace and a tall block banded with rock and clay (Shell Drill). Every weapon is
unlocked (every required technology counts as researched) with 99 uses per team, unless the
`startingLoadout` setting overrides a weapon, and crates drop at least at the Normal rate. Other
settings (wind, health, sudden death) apply as usual. Teams spawn on the arena's gentle ground.

## Local multiplayer modes

- **One phone per player (recommended):** each human has a phone, controls their team's active
  snail only on their turn. Research screens are private.
- **Hot-seat (shared phone):** one phone controls multiple teams. The phone shows a "Pass to
  <team>" interstitial between turns; private research screens are hidden behind a hold-to-reveal
  button. Works with as little as one phone.
- **Mixed:** any combination, plus CPU teams ([ai.md](ai.md)).
- **Spectators:** extra phones may join as spectators with no controls.
- **Host-only fallback:** if no phone is available, the host keyboard or a gamepad can control one
  team (dev and demo aid).
