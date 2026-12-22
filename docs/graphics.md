# Graphics

The rendering code lives in `packages/render` (`@snails/render`), shared by the big-screen display (`apps/display`) and the phone controller (`apps/controller`) ([ADR-0008](adr/0008-phone-renders-game-view.md)). It is a pure view of simulation state ([ADR-0002](adr/0002-threejs-rendering.md)). Target: 60 fps at 1920x1080 on a mid-range GPU (GTX 1660 / RX 580 / Apple M1 class) in the "High" tier.

Art style: stylised low poly with soft toon lighting, built in code from a fixed palette
([ADR-0009](adr/0009-stylised-low-poly-art-direction.md)). Where this doc mentions texture sets or
HDRIs, they are optional extras; the palette-driven procedural look comes first.

## Pipeline overview

```mermaid
graph LR
  N[Network: snapshot / delta / events] --> V[View state + interpolation]
  V --> SC[Scene graph]
  SC --> SH[Shadow pass: CSM]
  SH --> MAIN[Main pass: PBR, HDR target]
  MAIN --> PP[Post: SSAO, bloom, DOF, tone map, FXAA/SMAA]
  PP --> OUT[Canvas]
  EV[Events] --> VFX[Particles, decals, camera shake, audio]
  VFX --> SC
  T[Terrain edit list] --> W[Mesher worker]
  W --> SC
```

Scene rendering uses an HDR (half-float) render target; tone mapping happens at the end of the post chain. The `postprocessing` library (pmndrs) is used for effect merging so that SSAO/bloom/tone-mapping run in few passes.

## Materials and lighting

- **PBR**: `MeshStandardMaterial` / `MeshPhysicalMaterial` with metalness-roughness workflow. Snail bodies use sheen/subsurface-like tricks (cheap: fresnel rim + wet clearcoat); shells use `MeshPhysicalMaterial` with clearcoat for lacquered upgrades. Details of shell shaders in [snail-visuals.md](snail-visuals.md).
- **HDRI environment**: a prefiltered equirect HDRI (PMREM) drives image-based lighting and reflections; a few time-of-day/biome HDRIs ship with maps. One directional "sun" light matches the HDRI's sun direction for shadows.
- Textures: KTX2/Basis compressed, 1-2K for terrain triplanar sets (albedo, normal, ORM packed), mipmapped, anisotropy 8 on High.

## Shadows

- **Cascaded shadow maps** (3 cascades on High; 2 on Medium; single map on Low) for the sun, via three's CSM addon or a custom implementation. Cascade splits are practical (log/linear blend), fitted to the playfield bounds rather than the full frustum.
- **Soft shadows**: PCF soft (Vogel disk sampling) on High, PCF 2x2 on Medium. Shadow map 2048 per cascade (High).
- Shadow casting limited to terrain chunks near snails, snails, projectiles and large props; small VFX do not cast.
- Terrain chunk shadow geometry reuses the chunk mesh (no separate LOD).

## Post-processing

| Effect | Purpose | Tier |
| --- | --- | --- |
| SSAO (GTAO or N8AO) | Contact shadowing in craters/crevices | High, Medium (half-res) |
| Bloom (selective, threshold on emissive) | Explosions, glowing tech | High, Medium |
| Tone mapping (ACES Filmic or AgX) | HDR to display range | All |
| DOF (bokeh) | Only during aiming/cinematic cams to isolate the active snail | High |
| FXAA/SMAA | Anti-aliasing | SMAA High, FXAA Medium, none Low (use MSAA 4x on low-res target if affordable) |
| Colour grade (warm highlights, cool shadows, mild contrast/saturation) and gentle vignette | Art direction; one merged effect with AgX (`post-config.ts` `warm`/`grade`/`vignette`) | High |

DOF is driven by the camera system: focus distance tracks the active snail, aperture eases in over 300 ms when the aim camera engages and out when a projectile flies.

## Terrain rendering

Terrain data is a chunked 3D SDF in `@snails/core` ([ADR-0005](adr/0005-destructible-sdf-terrain.md)).

```mermaid
sequenceDiagram
  participant Core as Terrain SDF (sim, server)
  participant Net as Network
  participant View as Display terrain store
  participant W as Mesher worker pool
  participant R as Renderer
  Core->>Net: explosion edit {centre, radius, tick}
  Net->>View: edit
  View->>View: apply to local SDF copy, mark chunks dirty
  View->>W: mesh(chunkId, field slice + 1 voxel border)
  W-->>View: positions, normals, material weights (transferable buffers)
  View->>R: swap chunk geometry on next frame
```

- **Chunks**: 32^3 cells (+1 border for seams). The display keeps its own SDF copy, built from the map seed/generator and replayed edits (or received as compressed chunks on join), so the server never streams meshes.
- **Marching cubes** (or surface nets as a fallback if quad topology is wanted) runs in a pool of Web Workers (`min(4, hardwareConcurrency-2)`). Input/output use transferable `Float32Array`/`Uint32Array`. Normals come from the SDF gradient for smooth shading.
- **Dirty-only re-mesh**: an explosion marks only chunks whose bounds intersect the carve sphere (expanded by one cell). Requests are coalesced per frame and prioritised by distance to camera/impact. The old mesh stays until the new one arrives to avoid flicker.
- **Material blending**: per-vertex weights (rock/dirt/grass/sand) derived from slope, height, and a "scorch" mask written near explosions. **Triplanar texturing** blends three projections by normal to avoid stretching on cliffs; implemented in a `onBeforeCompile` patch on `MeshStandardMaterial`, or a TSL node material after WebGPU migration.
- **Crater detail**: scorched rim via the scorch vertex attribute; dust/debris particles spawned by the explosion event.
- Frustum culling per chunk; empty/full uniform chunks produce no mesh.
- Budget: a typical blast re-meshes 4-12 chunks; worker time < 4 ms per chunk, so the new geometry appears within 1-3 frames.

### Terrain surface look (M9-09)

The terrain shader (`terrain-shader.ts`) colours by the per-cell core material first and by slope second. `materialWeights` (`terrain-mesh-manager.ts`) writes a one-hot `aMatW` vertex attribute (sand, clay, rock; all zero for soil) from the cell just inside each vertex, on the main thread, so the worker transport is unchanged and LOD chunks get it too.

- The ground is painted procedurally (the CC0 textures only add a very faint grain): clean turf colour fields with soft patches and flecks, rippled sand, and layered warm strata with lit ledges, dark seams and cracks on cliffs.
- Grass lip: the original height map tells how far a steep face is below its cliff top; turf hangs over it with a scalloped, dripping edge and a shadow band underneath.
- Craters and tunnels show a soil profile by depth under the original surface (humus, soil, clay, sand, deep earth, pebbles) with a charred rim.
- Map style themes the ground colours (`TERRAIN_THEMES` in `palette.ts`, passed via `MatchInit.mapStyle`); canyon also has more bare sand.
- Snow caps need a narrow, genuinely high summit: `snowStartFor` (original-height.ts) enables them only when the map peaks at 16 m or more and under 3% of the land is within 2.5 m of the top (highlands yes; caverns mesas, canyon and islands no). Snow needs an upward normal and stops at the carved ground.
- Macro variation (wide shots): low-frequency noise fields tint grass between lush and dry and cut bare sandy patches into gentle ground. Shader-side only.
- Ambient occlusion is baked per vertex (`terrain-ao.ts`) into `aMatW.w`: two or three probes along the vertex normal compare `d` with the SDF at that point, so craters, ravines, tunnels and overhang roots darken. It runs on the main thread beside `materialWeights` (a handful of trilinear samples per vertex), leaving the worker and dirty-chunk re-meshing untouched. High and medium use three probes, low/mobile and coarse-LOD chunks two (`ambientOcclusion` option of `TerrainMeshManager`).
- Flower props gather in meadow drifts (a dedicated cluster field in `prop-plan.ts`) instead of a uniform sprinkle.
- Pale beach on gentle ground just above the waterline, and a darker wet band at it (`waterLevel` option).
- Caves and tunnels are darkened: a face whose open side (2 m along its normal) is still below the original surface height has a roof over it. Downward faces are darkened too. Both tiers use the same code.
- Normals are NaN-safe: the fragment shader never normalises a zero interpolated normal, and the mesher replaces gradient normals that disagree with the faces (one-cell slabs) with face normals (`fixThinNormals`).
- The water height map (`buildWaterHeightMap`) uses the floor of an opening at the waterline instead of the roof above it. Before this, flooded ravines and tunnels under thin rock were drawn as white foam polygons (the "white slivers") because the water thought it was over dry land.

## Water

A single large plane at the map's water level (`environment/water.ts`, `water-shader.ts`), drawn by one custom shader with no authored textures:

- Depth colour: metres of water over the terrain come from the terrain height texture (`setTerrain`), so no depth buffer pass is needed. Colour runs from shallow turquoise to deep blue (palette `waterShallow`/`waterDeep`, lightly banded); shallows are more transparent.
- Fresnel: grazing views blend toward a sky tint (palette `skyHorizon` low, `skyTop` high). It is a constant tint, not a live reflection, so it stays in the water files and costs one `pow`.
- Fresnel tint is sun-aware: the reflected direction is warmed towards the sun colour (`uSunDir`/`uSunColor`, from the art-direction sun), plus a faint broad sun path that survives distance.
- Wide shots: ripples/glints fade over 50 to 150 m instead of 30 to 80 m, and slow large-scale colour patches (`swell`, two sine-noise octaves) vary the sea where ripples are gone.
- Sun glints are anti-aliased with `fwidth` and fade out by 25 to 60 m: the old hard `step` on a sub-pixel lobe aliased into a dotted white speckle patch beside the sun mirror point in wide shots. Beyond the map border the depth blends to deep water so the clamped border texel cannot sweep foam contours across open sea. The fresnel tint now follows a haze/mid/zenith gradient with soft cloud-like brightening (no reflection pass); the sky keeps a thinner warm haze band so more blue shows low down.
- Water fog is eased (`f*f*(2-f)`) so the sea keeps colour at mid distance yet still reaches the exact haze colour at the fog far plane; grazing view angles (just under the horizon) always blend to haze, removing the seam at the horizon.
- Cliff bases: the depth texture jumps from deep to dry inside one cell, so depth foam is thin there. `shoreCloseness` samples the height texture in rings around the fragment (3 rings x 4 taps on High, 1 ring on Medium, none on Low/Mobile, only within 90 m of the camera) and adds a broken lapping foam band plus a darker wet-edge tint within about 2 m of land.
- Shoreline foam follows the depth contour (the terrain edge): a thin rim, a noise-broken band that laps in and out, and one lapping ring. The noise is texture-free sines.
- Ripples (`waterQuality` in `quality.ts`): `ripples` (High) uses two rotated, differently scaled, domain-warped layers plus toon sun glints and vertex waves, so the pattern does not visibly repeat; `simple` (Medium) keeps one ripple layer and vertex waves; `flat` (Low, Mobile) has a flat plane with the depth colour, fresnel and foam only.
- Snails or projectiles that cross the plane emit `snailDrowned`/splash events from core; the view only reacts.

## Scenery props and glTF assets

Cosmetic scenery (rocks, mushrooms, grass, flowers, plants, a log and a stump) are CC0 Quaternius models kept in `packages/content-base/assets/models/` (credits in `assets/CREDITS.md`). Vite copies them to `models/` in the display and controller builds (`scripts/vite-content-assets.mjs`), so the server serves them with the bundles. `scripts/prepare-models.mjs` documents how the committed files were recoloured to the palette and rescaled from the original packs.

In `@snails/render`, `CachedModelLoader` (`props/model-loader.ts`) loads each URL once with `GLTFLoader` and converts it to world-baked geometry plus shared flat toon materials. `PropLayer` scatters a seeded plan (`props/prop-plan.ts`: surface above water, normal.y at least 0.72, clear of snails) as one `InstancedMesh` per model part, with `propCount` instances per quality tier. It loads asynchronously (the first frame never waits), builds on the first snapshot, drops props whose ground is carved away (re-checked every few frames) and never feeds the simulation. `MatchRenderer` enables it when given `modelBaseUrl`.

### Garden dressing (`props/garden-layer.ts`)

When `PropLayer` gets a `garden` map style, the greenery is code-built and the model files only supply stones, logs and stumps. Grass tufts and clover are instanced (about 22 per unit of the tier's `propCount`), gathered in drifts with a fringe along cliff tops, and sway in the vertex shader (off under reduced motion). Hero pieces (mushrooms, daisies, dandelions, flowerpots, a gnome, watering can, trowel, plant label, fence, bottle caps, crystals, succulents) are placed as composed vignettes per style (`dressing-catalog.ts`). Pieces whose ground is carved tumble away; tall ones dither out when they would hide a snail. All of it is cosmetic.

## Particles and VFX

- GPU instancing (`InstancedMesh`/`Points` with custom shader) pooled by effect type; no per-frame allocations.
- Explosion = flash light (short-lived PointLight pooled, max 2) + fireball sprites + sparks + smoke + debris meshes + shockwave ring + camera shake scaled by yield/distance.
- Event-driven: each core event type maps to a VFX recipe registered by content (weapon definition's `vfx` id), keeping visuals data-driven ([extensibility.md](extensibility.md)).
- Trails: projectile ribbon trails, fading by age.
- As built (`packages/render/src/effects/`): `ExplosionEffects` emits a bloom-fed white flash ball and pooled point light (cap = tier `maxDynamicLights`), a **fire** layer drawn over the smoke (normal blending, since additive washes out against the pale flash; colour ramp white-hot, weapon tint, ember red via `fireColour`), grey smoke, tumbling terrain-coloured debris chunks, additive sparks and a horizontal **shockwave ring** (`ringRadius` = 1.7 x blast radius). All counts come from `blastCounts`/`fireCount` times the tier `particleScale` and are pooled. The terrain **scorch** is the existing `ScorchRing` uniform array (fed from `MatchRenderer.handleEvents`), not new geometry. **Camera shake** (`camera-shake.ts`) is trauma based: `CameraShake.traumaFor(radius, distance)` falls off with distance and grows with blast size; `CameraRig` owns it, applies a sum-of-sines offset plus a hair of roll after the smoothed pose, and `shakeScale` (0 under reduced motion, from `motionConfig`) disables it entirely.
- Projectiles: the shell has a dark back-face outline (clear silhouette on sky or grass), a warm additive halo sprite, a short additive **ember** trail on top of the smoke wisps, and a small point light on the first up to `min(2, maxDynamicLights)` shells (the phone has none; intensity is zeroed rather than toggled so the shader never recompiles).
- Punch pass: the flash ball is additive, HDR (`FLASH_GAIN` 4.5, lives `FLASH_LIFE` 0.14 s), the shockwave ring is thin (0.9..1), additive and HDR (`RING_GAIN` 2.6, 0.38 s, fast ease-out), fire is HDR white-hot to saturated tint to dark ember, smoke is dim charcoal so the fire separates from it, and sparks are HDR with additive line streaks (`SparkPool.streaks`, no per-frame allocation). The shell is a 320-triangle egg-shaped icosphere (`buildPebbleGeometry`) with a faint emissive core.
- Capture: `display-crater-flash` (`&fx=3`) and `display-crater-smoke` (`&fx=30`) show the flash and smoke moments; `display-crater` renders `&fx=N` frames (default 8, about 0.13 s) after the blast so the flash, fire and shockwave are visible in the still.
- Visual RNG is independent of the sim RNG.

## Camera system

A small state machine of cameras with blended transitions (critically-damped spring):

| Mode | Behaviour |
| --- | --- |
| Overview | Wide orbit-able shot of the map between turns, framing all snails. |
| Aim | Over-the-shoulder behind the active snail, yaw/pitch follow controller intent, DOF on. |
| Follow projectile | Chase cam that looks ahead of velocity, pulls back with speed, avoids terrain via SDF sampling. |
| Impact cinematic | Brief slow-motion/zoom on kills or big hits (time-scale applies to *view interpolation only*, never to the sim). |
| Replay/Free | Debug fly cam. |

Camera collision samples the SDF (cached on the display) so cameras never end up inside terrain.

## Quality tiers and budgets

| Setting | Low | Medium | High (target) |
| --- | --- | --- | --- |
| Resolution scale | 0.75 | 1.0 | 1.0 |
| Shadows | 1 map 1024, PCF | 2 cascades 1024 | 3 cascades 2048, soft |
| SSAO | off | half-res | full |
| Bloom / DOF | bloom only | bloom | bloom + DOF |
| AA | FXAA | FXAA | SMAA |
| Terrain chunk worker count | 1 | 2 | 4 |
| Particle cap | 1k | 3k | 8k |
| Planar water reflection | off | off | on |

### Mobile tier (phone controller)

Used by `apps/controller` by default; selected from a device probe (GPU string, `deviceMemory`, a 2 s warm-up benchmark) and user-overridable.

| Setting | Mobile |
| --- | --- |
| Target | 30-60 fps on mid-range Android (Snapdragon 6/7-series class); 30 fps cap while idle/between turns |
| Resolution | Adaptive DPR: start at min(devicePixelRatio, 1.5), scale 0.6-1.5 to hold frame time |
| Shadows | Single 1024 map, hard/PCF 2x2, short range around active snail (or blob shadows when thermally throttled) |
| Post | No SSAO, no DOF; optional cheap bloom off; tone mapping + FXAA only |
| Terrain | Lower LOD: coarser marching-cubes step (2 cells) beyond ~40 m, 1 mesher worker, no triplanar on far chunks (single albedo + normal) |
| Particles | Cap 800, no light flashes (emissive sprites instead) |
| Water | Flat shader, no planar reflection |
| Textures | KTX2, 512-1K, anisotropy 2 |

Thermal and battery: render on demand when nothing animates (idle between turns, 10 fps camera drift or paused); drop to 30 fps cap after 60 s of sustained frame-time overrun or when the Battery API / `visibilitychange` indicates saver/background; pause rendering entirely when the tab is hidden or the screen locks. Keep the screen awake with the Wake Lock API only during an active match. A "controls only" setting disables the renderer for weak devices or battery saving.

Frame budget at 60 fps = 16.6 ms: scene+shadows 6 ms, post 3 ms, terrain/mesh upload 1 ms, JS update + VFX 2 ms, headroom 4 ms. Targets on High: draw calls < 800, triangles < 1.5 M visible, GPU memory < 1.5 GB, shader compile hitches avoided by warm-up pass during loading. An auto-quality governor lowers tier if the 1 s average frame time exceeds 20 ms for 5 s (with hysteresis; user override available). A debug overlay (stats.js-style plus draw calls, worker queue length) is toggled with F3.

## Tier budget verification (M7-15)

Measured after the low poly restyle with `pnpm build && NODE_PATH=$(npm root -g) pnpm perf` (`e2e/perf.mjs`): `renderer.info` read from the display harness (1920x1080; Mobile at 390x844, DPR 2) once the terrain mesh backlog has drained, and from the real phone view (`?perf=1`, Pixel 7 emulation, own turn, follow camera). Draw calls and triangles are the whole frame (all post passes, shadow pass included). Headless Chromium uses SwiftShader (software WebGL), so fps is not meaningful and is not recorded; the counts are the check. Values are 8 s averages; counts vary a few percent with the camera and seed.

| View | Draw calls (budget) | Triangles (budget) | Textures | Programs | Geometries |
| --- | ---: | ---: | ---: | ---: | ---: |
| Harness High | 540 (800) | 778k (1.5 M) | 52 | 58 | 214 |
| Harness Medium | 481 (700) | 666k (1.0 M) | 25 | 46 | 211 |
| Harness Low | 467 (600) | 526k (800k) | 12 | 28 | 207 |
| Harness Mobile (390x844) | 91 (250) | 83k (250k) | 14 | 14 | 179 |
| Phone view (Mobile tier, live match) | 77 (250) | 66k (250k) | 11 | 13 | 68 |

Notes:

- Budgets are ceilings, and tiers must be monotonic (a lower tier never costs more than the one above). High uses the targets above (< 800 calls, < 1.5 M triangles); the others are derived.
- Terrain chunks dominate triangles (roughly 400k to 700k on the three desktop tiers). The new props, water, puffs and snail animation add little: Mobile is about 90 calls and 83k triangles in the harness and about 77 calls and 65k triangles in the phone view, far below the budget.
- Textures and programs on High include the post-processing chain's render targets and shaders; programs compile once at load.
- Per-object triangle budgets are in `TRIANGLE_BUDGETS` (`style/palette.ts`) and are covered by unit tests.
- Prop count was trialled as a lever (low 170 to 110, medium 300 to 260): it changed draw calls by under 2%, so it was not trimmed. No tier exceeded its budget, so no trims were made to `quality.ts`.
- Real-device fps, heat and readability: see the MG-12 checklist in [device-testing.md](development/device-testing.md#6-mg-12-visual-and-performance-checklist-android-ios-tv). It has not been run.

Phone follow camera: a three-quarter view (about 40 degrees to the side, pitch 0.55) so the shell's spiral face shows; the aim view is the snail's point of view directly behind and above it (eye height 2.4 m, 4.6 m back, looking along its facing) so aiming is unaffected.

## WebGPU migration path

1. Keep all materials behind a `materials/` factory; avoid raw `ShaderMaterial` GLSL where possible, using `onBeforeCompile` patches in one place per material.
2. Adopt three's `WebGPURenderer` with automatic WebGL2 fallback behind a feature flag (`?renderer=webgpu`).
3. Port custom shaders (triplanar terrain, shell cracks, water) to TSL node materials, which compile to both WGSL and GLSL.
4. Move marching cubes to a compute shader when WebGPU is the default; the worker mesher stays as fallback.
5. Switch default once Electron's Chromium and target browsers support it reliably and visual parity tests pass.

## Sky, haze and horizon

- The sky dome (`environment/sky.ts`) is one gradient shader: `skyTop` to `skyMid` to a thin warm `skyHorizon` band mostly on the sun side (blue shows through low in the sky), a sun glow and disc, and pure `haze` at and below the horizon. It deliberately skips tone mapping so its horizon band equals the scene fog colour exactly.
- Scene fog (`LIGHTING.fogStart/EndFraction` of the camera far plane) fades the sea and terrain into that same haze colour, so the horizon is soft rather than a hard line.
- Clouds are merged clusters of flat-shaded low-poly puffs (one draw call each) in two altitude layers with different drift speeds, banded lit/shade tones and a fade into the haze near the horizon. No textures.
- Tiers (`skyConfig`): High 14 clusters of 6 puffs; Medium 6 clusters of 4 puffs; Low and Mobile keep only the gradient, haze and glow (no extra draw calls).

## Lighting balance, snail skin and grounding

- **Warm sun / cool fill**: the sun is warm and slightly stronger, the hemisphere ambient lower, and a shadowless cool-blue directional fill (`LOOK` in `style/palette.ts`, built in `environment/lighting.ts`) comes from the side opposite the sun. It lifts the shadow side with sky blue and acts as a rim light on snail silhouettes. All tiers get it (one cheap extra light).
- **Snail skin finish** (`snail/body-sheen.ts`): High adds a toon-hard sun specular highlight, a fresnel sheen, procedural object-space speckle on the back and a warm translucency at grazing angles. Medium keeps the specular and fresnel sheen but drops the speckle. Low and Mobile keep the plain toon skin.
- **Contact shadow** (`snail/contact-shadow.ts`): a soft dark blob (4.0 x 2.9 m, opacity 0.7, 0.05 m above the sole, polygon offset -6) under every snail, larger than the body so the fringe reads from low angles (all tiers, including Mobile where real shadows are off). It lies in the tilt group so it follows the ground normal, rotates with facing and hides while airborne or dead.
