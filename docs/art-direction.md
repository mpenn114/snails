# Art direction

Source of truth for how Snails looks ([ADR-0009](adr/0009-stylised-low-poly-art-direction.md)). All
values here are mirrored in `packages/render/src/style/palette.ts`; change both together. Colour
hex values below are sRGB.

**One line:** stylised low poly with soft toon lighting; a bright, saturated miniature garden
diorama seen at snail scale; soft blue-violet shadows; cute and comic, never gross. The time of day
varies by match (see Lighting).

## 1. Palette

Terrain is muted and earthy; shells and UI accents are the saturated things on screen.

| Role | Name | Hex |
| --- | --- | --- |
| Sky | `skyTop` | `#2a78dc` |
| Sky | `skyMid` | `#6ab8f4` |
| Sky | `skyHorizon` | `#fff0d2` |
| Haze (fog) | `haze` | `#cfeafa` |
| Sun light | `sunLight` | `#fff0d4` |
| Fill | `hemiSky` | `#c6e0ff` |
| Fill | `hemiGround` | `#9c8c78` |
| Grass top | `grassTop` | `#689c39` |
| Grass edge (dark rim, undersides) | `grassEdge` | `#3d7634` |
| Soil | `soil` | `#96603f` |
| Deep soil | `deepSoil` | `#5a3a44` |
| Clay (terrain material) | `clay` | `#b9694a` |
| Sand (terrain material) | `sand` | `#e6cd8c` |
| Rock | `rock` | `#af8068` |
| Rock, second strata | `rockAlt` | `#d3ab80` |
| Scorch (craters, burn) | `scorch` | `#2a201e` |
| Water shallow | `waterShallow` | `#48d2c2` |
| Water deep | `waterDeep` | `#1b5a86` |
| Water foam | `waterFoam` | `#f6fffc` |
| Snail body skin (honey) | `snailSkin` | `#ffc43d` |
| Snail back | `snailBack` | `#f09a1a` |
| Snail belly and skirt | `snailRim` | `#fff0bd` |
| Snail rosy cheeks | `snailBlush` | `#ff5f6e` |
| UI ink | `uiInk` | `#2b2438` |
| UI paper | `uiPaper` | `#fff6e4` |
| UI accent | `uiAccent` | `#ff8a3d` |

### Team shell colours (slot 0 to 7)

| Slot | Name | Hex |
| --- | --- | --- |
| 0 | cobalt | `#1a46c8` |
| 1 | lemon | `#eeee00` |
| 2 | pearl | `#f6f4fa` |
| 3 | cherry | `#e5283f` |
| 4 | plum | `#660044` |
| 5 | sky | `#3399cc` |
| 6 | lilac | `#b07cff` |
| 7 | mint | `#8ff0c0` |

Chosen to differ in lightness as well as hue, so protanopia and deuteranopia still separate them
(pairwise CIE76 delta E over 20 normally, over 10 under simulated protan/deutan; the first six over
25 as lit at day and dusk, and clear of the orange body; at least 25 from
every terrain colour). The unit test enforces this. No team is green or brown; terrain owns those.
Research shell tiers never mix the shell colour: they change the surface (rim, ridges, hoops,
facets) and cover at most 30% of it (`shell-colour.test.ts`).
Pattern and decal channels in [snail-visuals.md](snail-visuals.md) remain the second cue.

## 2. Lighting

The values in the palette and `LIGHTING` are the **noon** look.

| Parameter | Value (noon) |
| --- | --- |
| Sun colour / intensity | `#fff0d4` / 2.8 |
| Sun elevation / azimuth | 44 degrees above horizon / 235 degrees (clockwise from +Z towards +X) |
| Hemisphere sky / ground / intensity | `#c6e0ff` / `#9c8c78` / 1.8 |
| Tone mapping | Khronos PBR Neutral (keeps saturated colours), exposure 1.0 |
| Fog (haze) colour | the mood's horizon colour, linear, start 0.2 and end 0.85 of camera far |

Shadow softness (PCF radius in texels, map size): High 3 / 2048, Medium 2 / 1024, Low 1 / 512,
Mobile none (blob shadow decal under each snail). Shadows are tinted blue-violet, never black: the
sun keeps 20% of its light in shadow and the hemisphere and fill lights are cool.

### Time-of-day moods

`environment/mood.ts` defines four art-directed looks: **morning** (peach horizon, pink clouds),
**noon** (clear blue), **golden** (orange sun, lilac sky) and **dusk** (violet sky, stars,
fireflies, brighter fill so play stays readable). Each sets sky, clouds, horizon silhouettes, haze,
sun, ambient, fill and water colours. The mood is a pure cosmetic function of the match seed
(derived from the start terrain, so every screen agrees; noon 38%, morning 32%, golden 20%, dusk
10%). `?mood=` forces one in the screenshot harness.

## 3. Shading rules

- Toon look: 3 bands (lit above 0.65 of N.L, mid above 0.30, shade below) at brightness 1.0, 0.78,
  0.58. Soften the band edges slightly (about 0.05 smoothstep) so they do not alias.
- Flat facets are welcome; do not smooth-shade away low-poly character on props. Terrain uses
  smoothed normals quantised through the toon ramp.
- Low roughness (0.25 to 0.4) only for shells and water. Everything else is matte (roughness 1).
- Terrain is painted procedurally in the shader: clean colour fields with soft patches. The three
  CC0 textures (`packages/content-base/assets/textures/`) only add a very faint grain. Terrain uses
  smooth normals with a softened toon ramp. Phones: one projected sample per layer, no normal
  maps. Map styles override the ground colours (`TERRAIN_THEMES`).
- Post (TV display only): High tier runs N8AO ambient occlusion (violet tinted), soft bloom, a
  slight grade (warm highlights, blue-violet shadows), a barely-there vignette, neutral tone
  mapping and SMAA through the pmndrs `postprocessing` composer; Medium runs neutral tone mapping +
  SMAA; Low and phones render straight to the canvas.
- Outline: optional, High tier on the display only (inverted-hull or post pass), 2 px, `uiInk`
  at 70% opacity. Never on phones.
- Rim light on shells (fresnel, `sunLight`, 25% strength) helps silhouettes at TV distance.

## 4. Shape language

- Chunky, rounded, exaggerated. Big heads/shells, short limbs, thick stalks, fat mushroom caps.
- Shell is about 60% of snail height ([snail-visuals.md](snail-visuals.md) `SHELL_HEIGHT_FRACTION`).
- Round every silhouette corner: bevel or radius of at least 8% of the object's smallest
  dimension. No sharp thin spikes except cosmetic weapon upgrades, and keep those chunky.
- Triangle budgets (LOD0, per instance): snail 12000 (shell 2400 of that; the mascot body is a smooth meshed surface with glossy eyes; LOD1 stays under 3000 per snail), prop 200, projectile 120,
  particle sprite or mesh 40. Reuse via instancing for props and debris.
- Scale reference: snail is about 0.5 m long; clover leaf about 0.35 m; mushroom 0.4 to 1.2 m;
  pebble 0.15 to 0.6 m; leaf 0.8 m. Garden objects are larger than life to read at TV distance.

## 5. Per-element guidance

**Terrain.** Turf on up-facing soil with a scalloped, dripping lip hanging over cliff tops and a
shadow under it. Cliffs are warm layered strata (`rock` / `rockAlt`) with lit ledges and dark
seams. Craters show a soil profile (humus, soil, `clay`, sand, `deepSoil`) with a `scorch` ring
that fades over 10 s of play to 40% strength (not fully, so history remains).

**Props.** Instanced, purely cosmetic, never block aim or collision. Swaying grass tufts and
clover, plus composed vignettes of oversized garden things (toadstools, daisies, dandelions,
flowerpots, a gnome, watering can, trowel, plant label, fence, bottle caps, leaves, pebbles;
crystals and glowing mushrooms in caverns, succulents and twigs in canyon). Hero pieces may use up
to 2500 triangles (`TRIANGLE_BUDGETS.hero`), a tuft 60. Keep tall pieces away from spawns; they
dither out when they would hide a snail. Spawn deterministic from the map seed; cosmetic RNG only.

**Snails.** The mascot: a plump honey-yellow body with a cream belly, wavy foot skirt, rosy
cheeks, big round head with a charming mouth, curved eye stalks with large glossy eyes (iris,
pupil, two highlights, eyelids), small feelers and a cosmetic hat. A big lacquered spiral shell in
the team colour. Idle breathing, blinking and fidgets; squash and stretch on move and fire. Damage cracks stay cartoon (zig-zag lines),
no gore; defeated snails pop out of the shell with a puff and a gravestone flower.

**Water.** `waterShallow` near edges to `waterDeep` by depth, soft specular, 2 to 3 band toon
foam line in `waterFoam` where it meets terrain, gentle vertex waves. Flat tinted plane on Low
and Mobile.

**Explosions.** Puffy smoke made of 5 to 9 overlapping round low-poly balls that grow, brighten
to `sunLight` then fade to `scorch` at 60% opacity over 1.2 s; a short bright flash ball in
`uiAccent`; chunky debris (6 to 14 cubes and wedges in soil/grass colours, 0.1 to 0.3 m) with
a ballistic arc and bounce. No realistic fire.

**Projectile and aim arc.** Projectiles are chunky shapes (about 0.25 m) in a bright colour that
contrasts with both grass and sky: use `uiAccent` body with a `uiPaper` highlight; the trail is a
tapering ribbon or puff chain in `uiPaper` (80% to 0%) so it reads on green and on soil. The aim
arc is dashed `uiPaper` dots with an `uiInk` 1 px edge, brightening towards the target; it uses
the active team colour only for the endpoint ring.

**HUD.** Rounded cards on `uiPaper` at 92% opacity with `uiInk` text and 2 px `uiInk` outline,
corner radius 12 px, soft drop shadow. Type scale in px: 12, 14, 18, 24, 32, 48 (display scales
by viewport; phone body text never below 14). `uiAccent` only for the single primary action or
highlight per screen. Team colour appears as a chip or bar, never as a text colour on `uiPaper`
(yellow/white fail contrast).

## 6. Do and don't

Do:
- Use the palette constants; derive tints by mixing palette colours, not new hexes.
- Keep silhouettes readable at TV distance: snail, projectile and aim arc must pop from terrain.
- Keep terrain low-contrast and muted so units read first.
- Give every effect a clear start, peak and fade; short and punchy.

Don't:
- Share a team colour with terrain (no green or brown shells; no `uiAccent` team).
- Use black outlines or pure black/white anywhere (darkest is `scorch`/`uiInk`, brightest
  `uiPaper`/`waterFoam`/pearl).
- Add image textures, realistic blood or gore, thin spikes or sharp slivers.
- Let cosmetics (props, particles) affect simulation or the protocol.
- Use bloom so strong that it hides the aim arc or shell colours.

Readability rules: team colour is the most saturated element near a snail; the projectile trail
must differ by at least delta E 25 from both `grassTop` and `skyTop`; the active snail gets a
bouncing marker in its team colour plus a `uiPaper` rim.

## 7. Mobile tier notes

On the `mobile` tier: no shadow maps (blob shadow decals), no outline, no bloom or post, flat water
plane, hemisphere plus one directional light only, toon bands computed in the material (no extra
pass), fog kept (cheap), shell reflection replaced by rim term, particle counts at 40% (see
`quality.ts`), props at 30% density and no grass tufts, snail LOD1 (under 3000 triangles) beyond
15 m. Triangle budgets above are halved for prop and particle classes. Colours and shapes stay
identical so the phone and TV look like the same game.
