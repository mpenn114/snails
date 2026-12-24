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
| Tone mapping (Khronos PBR Neutral) | HDR to display range | All |
| DOF (bokeh) | Only during aiming/cinematic cams to isolate the active snail | High |
| FXAA/SMAA | Anti-aliasing | SMAA High, FXAA Medium, none Low (use MSAA 4x on low-res target if affordable) |
| Colour grade (warm highlights, cool shadows, mild contrast/saturation) and gentle vignette | Art direction; one merged effect with Khronos neutral tone mapping (`post-config.ts` `warm`/`grade`/`vignette`) | High |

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

- Water map (`water-maps.ts`): a two-channel half-float texture of terrain height and distance to the
  nearest shore (chamfer transform, recomputed when sudden death raises the water). Distance drives a
  turquoise shelf grading to deep blue, so even cliff coasts get a halo and foam; depth keeps the
  shallows see-through.
- Foam: a soft collar at the coast plus thin wave lines rolling in and fading, broken up by noise and
  anti-aliased with `fwidth`.
- Ripples: scrolling samples of one tileable, mipmapped noise texture at unrelated scales (no visible
  repeat, no aliasing). `ripples` (High) adds a second layer and twinkling star sparkles (denser
  towards the sun); `simple` (Medium) keeps one layer; `flat` (Low, Mobile) has no normal ripples but
  the same colour, foam and fresnel.
- Fresnel reflects the mood's haze/mid/zenith gradient, plus a soft sun path.
- Water fog is eased (`f*f*(2-f)`) so the sea keeps colour at mid distance, and grazing view angles
  blend into the haze so the horizon has no seam.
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
- As built (`packages/render/src/effects/`): `ExplosionEffects` runs one recipe per blast (`burst-recipes*.ts`, chosen by the weapon's `WeaponVfx.style`: fire, salt/frost, slime/acid, water, spore, beetle, drill, paper, leaf, nut, egg, pepper, magic). The parts are a star-shaped flash with a pooled point light (cap = tier `maxDynamicLights`, always in the light set at zero intensity so no program recompiles), `CloudPuffs` (noise-eroded billboards, depth-sorted, one draw call, shaded as fire or toon smoke), `SparkStreaks` (sparks, droplets, embers), `DebrisKit` (instanced clods, crystals, goo, splats, beetles, paper; idle pools are hidden) and `GroundWave` (a dust shockwave draped on the terrain). Counts scale with the tier `particleScale`. The terrain **scorch** is the `ScorchRing` uniform array and **camera shake** (`camera-shake.ts`) is trauma based, off under reduced motion.
- **Camera director and game feel** (`packages/render/src/camera/`): in follow mode `Director` picks the shot from snapshots and events (round establishing shot, turn intro, over-the-shell follow, aim, projectile chase that never crosses the line of fire, impact hold, victim reaction, drowning, crate drop, sudden death, victory); `CameraRig` smooths, cuts and keeps it out of rock. `Cinema` adds render-clock-only feel: `TimeWarp` hit-stop (60 ms, 110 ms on kills) and slow motion, a FOV punch, and on the TV an instant replay (kills, drownings, long shots, multi-hits; at most once a turn; Space skips) that replays recorded snapshots and events at 0.4x over ground rewound by `TerrainRewind`. Any new shot or manual camera input ends a replay. Reduced motion turns off hit-stop, punch, slow motion, shake and swoops.
- Projectiles: dark back-face outline, a halo and ribbon trail (`ribbon-trail.ts`) in the weapon's colour, smoke wisps, and a small point light on the first `min(2, maxDynamicLights)` shells. Water entry (`splash-effects.ts`) shows a jet, crown, droplets and foam rings (`water-ring.ts`).
- Warm-up (`prewarm.ts`): drawing is held from match start until the scene is built (at most 6 s) and every program, including stand-ins for lazily created layers, is linked with `compileAsync` against the render target frames really use (15 s cap).
- Capture: `node e2e/vfx-sheet.mjs` writes time-sequence sheets per recipe and size; `display-crater-flash` (`&fx=3`) and `display-crater-smoke` (`&fx=30`) show single moments.
- Phones have no bloom and are often used outdoors, so the `mobile` tier lights golden hour and dusk brighter and with a higher sun (`phoneMood` in `environment/mood.ts`).
- Loading: from match start until the warm-up resolves, `showLoadingScreen` (`style/loading-screen.ts`) covers the TV and phone views with the logo, a progress bar (terrain chunks meshed, then shader compile) and tips.
- Scenery: `makeScenery` (`match-factories.ts`) groups wind motes, `AmbientLife` (butterflies, petals, gulls, a boat; fliers off under reduced motion) and `SlimeTrail`.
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
| Resolution | Adaptive DPR: start at min(devicePixelRatio, 2) (native, not upscaled), step down to 0.55x of that to hold frame time |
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
| Harness High | 482 (800) | 1.36 M (1.5 M) | 61 | 54 | 263 |
| Harness Medium | 444 (700) | 924k (1.0 M) | 35 | 44 | 261 |
| Harness Low | 460 (600) | 721k (800k) | 29 | 43 | 266 |
| Harness Mobile (390x844) | 185 (250) | 226k (250k) | 28 | 40 | 259 |
| Phone view (Mobile tier, live match) | 85 (250) | 139k (250k) | 17 | 43 | 72 |

Programs include the warm-up set linked at match start, so more are live up front than are drawn in one frame.

Notes:

- Budgets are ceilings, and tiers must be monotonic (a lower tier never costs more than the one above). High uses the targets above (< 800 calls, < 1.5 M triangles); the others are derived.
- Terrain chunks dominate triangles (roughly 400k to 700k on the three desktop tiers). Snails use LOD0 (up to 12000 triangles) on High only and LOD1 (under 3000) on every other tier, hats included. Draw calls, triangles and textures are within budget on every tier. Every view is within the 64-program budget (High 54).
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

- The sky dome (`environment/sky.ts`, `sky-shader.ts`) is one shader: zenith/mid/horizon gradient,
  warm sun side, sun glow and HDR disc (bloom gives it a halo), stars at dusk, and pure `haze` at the
  horizon. It skips tone mapping so the horizon equals the fog colour.
- Scene fog (`LIGHTING.fogStart/EndFraction` of the camera far plane) fades sea and terrain into
  that haze.
- Clouds and distant garden silhouettes (flowers, grass blades, toadstools, flowerpots, fences) are
  painted once on the CPU into two textures (`sky-textures.ts`) and sampled by the dome: opaque,
  softly shaded, drifting, no extra draw calls. All tiers get them; Low and Mobile use half the
  texture width.
- Time-of-day moods (`mood.ts`) recolour sky, lights, fog and water together; dusk adds one
  additive point cloud of fireflies (`fireflies.ts`, static under reduced motion).

## Lighting balance, snail skin and grounding

- **Warm sun / cool fill**: the sun is warm and slightly stronger, the hemisphere ambient lower, and a shadowless cool-blue directional fill (`LOOK` in `style/palette.ts`, built in `environment/lighting.ts`) comes from the side opposite the sun. It lifts the shadow side with sky blue and acts as a rim light on snail silhouettes. All tiers get it (one cheap extra light).
- **Snail skin finish** (`snail/body-sheen.ts`): High adds a toon-hard sun specular highlight, a fresnel sheen, procedural object-space speckle on the back and a warm translucency at grazing angles. Medium keeps the specular and fresnel sheen but drops the speckle. Low and Mobile keep the plain toon skin.
- **Contact shadow** (`snail/contact-shadow.ts`): a soft dark blob (4.0 x 2.9 m, opacity 0.7, 0.05 m above the sole, polygon offset -6) under every snail, larger than the body so the fringe reads from low angles (all tiers, including Mobile where real shadows are off). It lies in the tilt group so it follows the ground normal, rotates with facing and hides while airborne or dead.

## Adaptive quality

On Auto (the default) the TV and each phone watch real frame times. When the 90th percentile of
the last two seconds misses 60 fps by a quarter they step down one rung, at any moment; they step
back up only just after a turn starts, after 15 s of headroom. No rung compiles a shader.

- TV (`render-budget.ts`): resolution 100, 85, 72%, then shadows redrawn every third frame,
  ambient occlusion off, resolution 60% and less grass. Capped at 60 fps.
- Phone (`quality-governor.ts`): resolution, then a 30 fps cap. 30 fps while waiting for
  your turn. Pixel ratio capped at 1.75.

The rung is remembered per machine. Quality (Auto, Low, Medium, High) is in the TV menu (Esc) and
the phone's settings. Frame times: press P or F3 on the TV, or use the phone's settings button.
Integrated graphics start on Medium.

A dozen slow frames in a row also step down, so a short burst of effects counts.

Explosion fill rate is capped below High: the puff quads may cover 1.7 screens on Medium and 0.95
on Low and phones (beyond that they are drawn smaller), one puff at most half the screen height,
and the ground wave is narrower. Peak of all effect layers, computed from the particle state at
1920x1080: Medium 2.2 screens, Low 1.5, for a 6 m blast seen from 9 m (unbudgeted 7.3 and 4.7).

Medium and Low cache the shadow map: only ground and props cast, redrawn when the ground is
remeshed or an object goes (at most four times a second), and once a second. Snails keep their contact shadow. Medium draws
straight to the canvas (multisampled, no post passes). `e2e/breakdown.mjs` prints where a frame's
draws and triangles go.

