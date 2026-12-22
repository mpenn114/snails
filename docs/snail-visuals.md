# Snails: Shell Visual System

The shell is the most important visual element. It tells you team, tech level and health at a
glance, and it is where the game's personality lives. The renderer is a pure view of simulation
state ([graphics.md](graphics.md)); everything here is derived from `SnailState` and the tech data.

## Anatomy

- **Body:** a signed distance shape (`snail/body-shape.ts`) meshed once per level of detail by
  surface nets (`snail/surface-nets.ts`): big round head, plump neck, a foot tapering to a pointed
  tail, scalloped skirt and two small lower feelers, with exact gradient normals. Vertex colours
  give a honey back, cream belly and skirt, rosy cheeks and a few freckles. A per-snail material
  (`snail/body-material.ts`) deforms it in the vertex shader: the head turns, tucks and tilts
  (the head group with stalks, mouth and hat follows), and a wave rolls along the skirt.
- **Face:** curved eye stalks with big white eyes; iris, pupil and two highlights are caps that
  rotate to look (`snail/eyes.ts`); upper lids blink and squint, lower lids make happy eyes. Six
  mouth shapes (smile, grin, open, frown, wavy, grit) are projected onto the head
  (`snail/mouth.ts`).
- **Level of detail:** High uses LOD0; Medium, Low and Mobile use LOD1 (coarser body, eyes, stalks
  and hats). The whole model is drawn at `SNAIL_SCALE` (1.25); collision is unaffected.
- **Hats:** 16 code-built hats (`snail/hats/`, `HAT_IDS`, `buildHat(id)`), scaled about 2x and
  seated on the crown so they read at gameplay distance. A view may name one;
  `SnailLayer.setHatOf` lets the lobby choose; otherwise it is a stable pick from the snail's seed.
- **Shell:** a logarithmic spiral cone, 3 to 5 whorls, sitting on the back. The shell has a
  base material, a team pattern, an optional decal, attachments (spikes, plates) and a damage layer.
- **Aperture:** the opening where the body emerges. Used as a pivot for the retreat animation.
- **Slime trail:** a thin translucent decal strip behind the snail.

## Skin finish and grounding

The body material adds a procedural wet finish (sun specular, fresnel sheen, speckle, warm translucency) per quality tier, and each snail carries a soft ground blob. See `snail/body-sheen.ts`, `snail/contact-shadow.ts` and the lighting section of [graphics.md](graphics.md).

## Team identity

Three independent channels so teams stay distinguishable for colour-blind players and at distance:

1. **Base colour:** 8 curated hues (picked in the lobby or auto-assigned). Palette is chosen for
   maximum separation under deuteranopia and protanopia; the in-game palette can swap to a
   high-contrast set.
2. **Pattern:** stripes (along the spiral), spots, bands, zigzag, or checker. Assigned
   per team, so two teams never share a pattern in a match.
3. **Decal:** a small emblem on the last whorl (leaf, star, skull, bolt, flower, moon...), drawn with softened corners as a darker rim plus a lighter inset fill so it reads as painted on.
   Across-growth patterns (ribs, zigzag, checker) stay clear of the apex (`APEX_CLEAR` 0.42, soft fade) so no spoke hub forms; the body uses a soft wrap ramp (no hard bands) and faint mottling.
   Players can choose one in the lobby.

A team name tag floats above the active snail only; other snails rely on shells.

### Labels and health bars

- **Size:** labels scale with camera distance (`labelScaleForDistance`: distance / 22 m, clamped to 0.45 to 3.2x). The health number is hidden when its digits would be under 11 px tall.
- **Bar:** thick fill on a dark track inside a team-coloured frame. Fill colour steps green, amber, red at 50% and 25% health (length carries the value too).
- **Team cue beyond hue:** a team shape pip sits left of the bar in the team colour with a dark outline. The shapes come from `style/team-glyphs.ts` (triangle, square, diamond, star, plus, hexagon, down triangle, cross), the same list as the HUD scoreboard and the shell decal.
- **Active snail:** a light halo behind its bar plus the name tag, a dark backing plate with a team-coloured edge and an outlined white name.
- **Declutter:** label boxes come from `label-extent.ts` and match the rendered pip + bar + frame + halo (and the name plate when shown), padded 6%. The active snail is placed first, then nearer snails; the rest lift in whole-box steps (up to 10) and a plate with no free slot is dropped and the bar re-packed. It runs at render time (first bar billboard of a frame), because the camera moves after `SnailLayer.update`. Name plates scale sub-linearly below label scale 1 (`plateScaleFor`, exponent 1.6) so close-ups stay balanced; label scale is clamped to 0.45..3.2. A bar with no free slot at all stays unlifted (no leader lines).

## Upgrade tiers

Techs from the Shell branch change the material; other branches add attachments
([technology-research.md](technology-research.md)).

| Tier | Material | Look |
|---|---|---|
| 0 | Chalky | Matte, thin, translucent edges; visible growth lines. |
| 1 | Calcified | Thicker, ridged, slight sheen; seashell-pearl. |
| 2 | Iron | Dark metallic, rivet-like studs, brushed anisotropy. |
| 3 | Crystal | Faceted transparent amethyst or quartz; internal glow; refractive tint. |

Attachments: spikes (Spiked Whorl), plating strips (Iron Plating), a rope coil (Slime Rope), a
small antenna (Scouting Mist), glow veins (capstones). Attachments are separate meshes parented to
whorl anchor points, so they follow any procedural shell shape.

Material changes animate: a 0.8 s transition where the old material dissolves out along the spiral
from the apex outward, with particles.

## Health damage

Cracks reflect health ratio `h = health / maxHealth`:

| Threshold | State | Visual |
|---|---|---|
| 100% to 76% | Pristine | Clean shell; tiny scuffs after the first hit. |
| 75% to 51% | Scratched | Hairline cracks near the aperture. |
| 50% to 26% | Cracked | Deep cracks across two whorls; one chunk missing. |
| 25% to 1% | Critical | Large missing section exposes the body; smoke wisps; eyes look worried; slow wobbling crawl. |

Implementation:
- Crack decals are blended by thresholds with a smooth interpolation, so cracks "grow"
  after a hit rather than popping.
- **Chip fragments:** when a hit takes the snail across a threshold, 3 to 8 fragments in
  the shell's material and colour spawn as small debris that falls and fades in 4 s. Number scales
  with damage.
- **Critical state:** emissive "exposed flesh" tint under the broken section, intermittent smoke
  particle emitter, low-health heartbeat audio on the TV only for the active snail.
- Damage is cumulative state but cracks may heal visibly with the Regrowth tech.
- Max-health upgrades change the ratio: cracks never *increase* from gaining max HP.

## Death

- **Shell left behind:** the snail leaves an empty shell, the body gone ("slid away" with a
  quick puff). The shell becomes a physics prop and **gravestone**: team colour and decal intact,
  cracked.
- (Shell colliders are deferred: the render layer only shows the shell; no sim colliders yet.)
- Planned: empty shells block movement and projectiles (small static colliders in the sim) and can be
  destroyed like terrain. They are a mild strategic element (cover) and give the arena a visible
  history.
- Drowned snails leave a floating shell that drifts.
- Eliminated teams leave a flower at the position of the last shell (cosmetic).

## Animations

All cosmetic, driven by snapshots and events (`snail/performer.ts`, `snail/mood.ts`).

| Animation | Trigger |
|---|---|
| Breathing, blinking, sway | Always. |
| Fidgets (look around, yawn, grin, shake, hop, think) | Standing idle (off with reduced motion). |
| Crawl with a peristaltic skirt wave | Position deltas. |
| Jump stretch and landing squash | `grounded`, `snailLanded`. |
| Aim lean and eyes following the elevation | `aiming`, `aimAngle`. |
| Effort face (gritted teeth, tremble) | Aim power changing. |
| Recoil | `projectileFired`. |
| Watching projectiles, fear and tuck when one approaches | Snapshot projectiles. |
| Hit squint; dizzy stars after a blow of 30+ | `snailDamaged`. |
| Cheer and hop on hitting someone or winning | `snailDamaged` by this snail, `matchEnded`. |
| Sulk after a miss | `turnEnded` with no damage dealt. |
| Cowering into the shell | Health below 30%. |
| Cross eyes, then only the shell | Death. |

## Labels and marker

The active snail has a spinning, pulsing team-coloured ground ring and a bouncing arrow over its
name pill. Health bars show the number, and a pale chunk drains after a hit.

## Ground contact

`snail/seating.ts` samples the live terrain under the foot: the body lifts and its low vertices bend
to the slope, and the active ring is draped over the ground.

## Procedural shell generation

Shells follow a logarithmic spiral, radius `r(θ) = a · e^(b·θ)`, swept along a growing circular
(or elliptical) cross-section. Parameters per snail are generated from the team seed so two
snails on the same team look related but not identical.

| Parameter | Range | Effect |
|---|---|---|
| `a` | 0.05 to 0.10 | Starting radius (apex size, blunts the tip). |
| `b` | 0.20 to 0.27 | Growth rate (scaled by 0.5 per radian; whorls grow 1.9x to 2.4x per turn). |
| `turns` | 2.8 to 3.5 | Number of whorls. |
| `tilt` | -4 to 4 degrees | Extra lean about the aperture axis. |
| `ellipse` | 1.0 to 1.2 | Cross-section aspect (coil-axis extent over in-plane extent). |
| `ridges` | 0 to 12 | Gentle growth swells along the spiral. |
| `bumpiness` | 0 to 1 | Tiny surface noise. |

**Geometry (M9-07).** The centre line is a conical logarithmic spiral (slope 0.22: a raised spire)
and the tube radius grows with it (`0.5 r + 0.55 a`). Consecutive whorls overlap, so their
intersection forms the **suture groove** without extra geometry; normals are smooth (the duplicated
seam column is welded) and the material is not flat-shaded. The last 12% of the tube flares into a
rounded **lip**, then the mouth rolls inward into a hollow interior (`aSpiral` 1). The coil axis
leans 26 degrees so a face shows from the front camera. LOD0 is 60 rings x 18 (about 2200
triangles), LOD1 22 x 8. `userData.decal` carries a flat seat on the last whorl (position + normal)
which the emblem decal follows.

**Patterns follow the spiral.** `lines` and `bands` run along the growth direction (functions of
`aAround`); `ribs`, `zigzag`, `checker`, `diagonal` run across it with fixed `aSpiral` frequency, so
they fan out as whorls widen, and are cleared from the apex (`APEX_CLEAR`) to avoid a spoke hub;
`spots` cells scale with the whorl. Every shell gets subtle growth lines, a darkened suture
(`sutureWeight`), a pale lip, a dark mouth and a soft satin highlight (high tiers).

A snail's shell must keep its collision proxy fixed so gameplay is never affected. Generation uses
`seed = hash(teamId, snailIndex)`; mesh is built once on spawn (about 3000 triangles) and cached.
Upgrades add geometry (spikes) rather than regenerate the base.

Readability review of tiers and cracks: [readability-review.md](development/readability-review.md).

## Terrain tilt (M10-01)

Snails follow the ground: a `tiltGroup` above the yaw group rotates local up onto the terrain
normal (pitch and roll), while yaw stays `facing`. The normal is the average of the SDF gradient
at the foot and four points 0.3 m around it, read from the live (carved) grid, so craters count.
Tilt is clamped to 50 degrees and damped (rate 9/s, frame-rate independent); airborne and dead
snails ease back upright. The foot position is the pivot, so nothing floats. Labels stay upright.
Maths in `packages/render/src/snail/terrain-tilt.ts`. Render only: physics is unchanged.

## Technical notes

- **Shader uniforms/instances:** `uDamage` (0 to 1, `1 - h`), `uTeamColor` (vec3), `uPatternId`
  (int), `uPatternScale`, `uMaterialTier` (0 to 3), `uGlow` (0 to 1), `uResearchPulse` (0 to 1),
  `uSeed`. Per-snail values are passed as instanced attributes, so many snails share one draw call.
- **Textures:** a shell **texture atlas** holds pattern masks (single channel), crack masks (3
  levels in RGB channels), decal icons, and a tileable material normal/roughness set per tier.
  Atlas pages 2048 x 2048, BC7/ASTC-compressed, with mipmaps.
- **Pattern rendering:** patterns are sampled in shell UV (θ along the spiral, φ around the
  cross-section) so they wrap cleanly; no baked per-team textures.
- **Cracks:** `crackMask = mix(c1, c2, smoothstep(0.25, 0.5, uDamage)) ...` with a world-space
  noise warp; cracks darken albedo, add normal depth and let emissive light through at critical.
- **LODs:** LOD0 (3k tris, full shader) under 10 m from the camera; LOD1 (900 tris,
  no attachments, baked normal) to 30 m; LOD2 (250 tris, flat-shaded impostor with team colour
  only) beyond. Spikes and fragments cull first.
- **Budget:** up to 16 snails at LOD0/1 each under 0.4 ms GPU on a mid-range integrated GPU
  (target hardware in [graphics.md](graphics.md)).
- **Quality tiers:** Low disables refraction (crystal is a tinted opaque) and fragment spawn.
- **Data binding:** the display maps `SnailState` and tech `visual` payloads to the above through
  a single `ShellAppearance` function so mods can add materials (see
  [extensibility.md](extensibility.md)).

## Art direction

- **Style:** stylised low poly with soft toon lighting
  ([ADR-0009](adr/0009-stylised-low-poly-art-direction.md)); chunky silhouettes, soft rounded
  shapes, exaggerated proportions (shell about 60% of snail height). Colour comes from a fixed
  palette and lighting, not painted textures. Exact values live in `art-direction.md` (MG-01).
- **World scale:** a garden seen as a miniature. Soil banks, flowerpot shards, bottle caps,
  leaves as bridges, pebbles as boulders, grass blades as trees, dew puddles as water.
- **Palette:** warm afternoon light with long soft shadows; saturated shells against muted
  earth tones so they pop; water is cool teal to contrast.
- **Readability:** silhouettes distinct at TV distance; team colour never shared with the
  terrain's dominant hues; projectile trails use high-contrast.
- **VFX:** petals, dust, sparks of salt crystals, slime strings, steam; avoid heavy fullscreen
  effects that obscure aiming.
- **Audio hooks:** squelch, shell tap (pitch by material), crack on threshold, glassy chime
  for crystal.
- **Tone:** cute but never gross. Death is a shell left behind.
