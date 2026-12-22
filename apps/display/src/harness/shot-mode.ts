import {
  FIXED_DT,
  createMatch,
  createScriptedBot,
  predictTrajectory,
  MAP_SIZES,
  TERRAIN_STYLES,
  type MatchOptions,
  type SimEvent,
  type Simulation,
  type TerrainStyle,
  type Vec3,
} from '@snails/core';
import {
  MatchRenderer,
  parseMood,
  QUALITY_TIERS,
  createAimHint,
  createGameView,
  type QualityTier,
} from '@snails/render';
import { HARNESS_WEAPON, harnessMatchOptions } from './fake-server';
import { installBoomHooks } from './boom-shot';
import { reviewKind, reviewTeamCount, setupReview } from './review-scene';
import { TERRAIN_TEXTURES } from '../terrain-textures';

/** Fixed camera framings for reference screenshots. */
export const SHOT_CAMS = ['close', 'wide', 'crater', 'flight', 'aim'] as const;
/** A framing name. */
export type ShotCam = (typeof SHOT_CAMS)[number];

/** Sim ticks stepped before capture so snails settle onto the terrain. */
const SETTLE_TICKS = 150;
/** Extra ticks after the first impact in the crater shot. */
const AFTER_BLAST_TICKS = 20;
/** Give up waiting for a first explosion after this many ticks. */
const MAX_BLAST_TICKS = 4000;
/** Rendered frames (simulated 60 fps) after the scene is built, before ready. */
const SETTLE_FRAMES = 20;
/** Extra frames in review scenes so the 0.8 s shell tier dissolve has finished. */
const TIER_DISSOLVE_FRAMES = 60;
/**
 * Frames of explosion effects shown in the crater shot (override with `&fx=N`): capture runs in
 * the first tenth of a second, while flash, fire, shockwave and debris are still in the air.
 */
const EXPLOSION_FRAMES = 8;
const FRAME_MS = 1000 / 60;

/** Deterministic PRNG (mulberry32) so particles are identical between runs. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Camera position and look-at for a framing. */
export interface ShotPose {
  eye: Vec3;
  look: Vec3;
}

/** Computes the fixed pose of `cam` around a snail, the explosion point and the arena size. */
export function shotPose(
  cam: ShotCam,
  snail: Vec3,
  blast: Vec3 | null,
  world: Vec3,
  facing = 0,
  azimuth = 0.8,
  distance = 3.4,
): ShotPose {
  if (cam === 'close') {
    // Three-quarter view from in front of the snail, so its face and shell both read.
    // `azimuth` (radians from the facing direction) and `distance` come from ?az= and ?dist=.
    const a = facing + azimuth;
    return {
      eye: {
        x: snail.x + Math.cos(a) * distance,
        y: snail.y + 1.2,
        z: snail.z + Math.sin(a) * distance,
      },
      look: { x: snail.x, y: snail.y + 0.55, z: snail.z },
    };
  }
  if (cam === 'flight' && blast) {
    return { eye: { x: blast.x + 5, y: blast.y + 2.5, z: blast.z + 6 }, look: blast };
  }
  if (cam === 'crater' && blast) {
    return { eye: { x: blast.x + 7, y: blast.y + 6, z: blast.z + 9 }, look: blast };
  }
  return {
    eye: { x: world.x * 0.5, y: world.y + 17, z: world.z * 0.5 + 34 },
    look: { x: world.x * 0.5, y: world.y * 0.2, z: world.z * 0.5 + 1 },
  };
}

/** Side-on pose for the aim shot: looks at the middle of the predicted arc from its flank. */
export function aimPose(path: readonly Vec3[]): ShotPose {
  const first = path[0] ?? { x: 0, y: 0, z: 0 };
  const last = path[path.length - 1] ?? first;
  const mid = path[Math.floor(path.length / 2)] ?? first;
  const dx = last.x - first.x;
  const dz = last.z - first.z;
  const len = Math.hypot(dx, dz) || 1;
  const px = -dz / len;
  const pz = dx / len;
  const d = Math.max(7, len * 0.55);
  return {
    eye: { x: mid.x + px * d, y: mid.y + 4, z: mid.z + pz * d },
    look: { x: mid.x, y: mid.y - 1, z: mid.z },
  };
}

interface ShotWindow {
  __shotReady?: boolean;
  __shotInfo?: unknown;
}

/** Ticks of flight (after the first launch) before the flight shot is captured. */
const FLIGHT_TICKS = 30;

/** Aim shown in the aim shot. */
const AIM = { angle: 0.7, power: 0.75 };

/** Steps the sim (bots only for the crater shot); returns all events and the first blast. */
function stepScene(
  sim: ReturnType<typeof createMatch>['sim'],
  cam: ShotCam,
  bots: ((s: typeof sim) => void)[],
): { events: SimEvent[]; blast: Vec3 | null } {
  const events: SimEvent[] = [];
  let blast: Vec3 | null = null;
  const limit = cam === 'crater' ? MAX_BLAST_TICKS : SETTLE_TICKS;
  for (let i = 0; i < limit; i++) {
    if (cam === 'crater') for (const bot of bots) bot(sim);
    const evs = sim.step(FIXED_DT);
    events.push(...evs);
    const hit = evs.find((e) => e.type === 'explosion');
    if (hit && cam === 'crater') {
      blast = hit.position;
      for (let k = 0; k < AFTER_BLAST_TICKS; k++) events.push(...sim.step(FIXED_DT));
      break;
    }
  }
  return { events, blast };
}

/**
 * Steps with bots until a projectile exists, then `FLIGHT_TICKS` more; returns the projectile
 * lists of those ticks (to replay into the trail) and the last projectile position.
 */
function stepFlight(
  sim: ReturnType<typeof createMatch>['sim'],
  bots: ((s: typeof sim) => void)[],
): { flight: ReturnType<typeof sim.snapshot>['projectiles'][]; at: Vec3 | null } {
  const flight: ReturnType<typeof sim.snapshot>['projectiles'][] = [];
  let at: Vec3 | null = null;
  for (let i = 0; i < MAX_BLAST_TICKS; i++) {
    for (const bot of bots) bot(sim);
    sim.step(FIXED_DT);
    const ps = sim.snapshot().projectiles;
    if (ps.length === 0 && flight.length === 0) continue;
    if (ps.length === 0 || flight.length >= FLIGHT_TICKS) break;
    flight.push(ps);
    at = ps[0]?.position ?? at;
  }
  return { flight, at };
}

/** Builds a renderer on a manual scheduler and simulated clock; `frame(dtMs)` renders one frame. */
function makeShotRenderer(
  canvas: HTMLCanvasElement,
  tier: QualityTier,
  seed: number,
): { renderer: MatchRenderer; frame: (dtMs: number) => Promise<void> } {
  const clock = { ms: 0 };
  let pending: ((t: number) => void) | null = null;
  const scheduler = {
    request: (cb: (t: number) => void) => ((pending = cb), 1),
    cancel: () => void (pending = null),
  };
  const renderer = new MatchRenderer({
    now: () => clock.ms,
    modelBaseUrl: `${import.meta.env.BASE_URL}models/`,
    random: seededRandom(seed),
    // Anisotropic filtering is very slow in software GL; captures do not need it.
    terrainTextures: { ...TERRAIN_TEXTURES, anisotropy: 1 },
    makeView: ({ bounds, waterLevel }) =>
      createGameView(canvas, {
        tier,
        terrainBounds: bounds,
        waterLevel,
        postProcessing: true,
        scheduler,
        now: () => clock.ms,
      }),
  });
  const frame = async (dtMs: number): Promise<void> => {
    clock.ms += dtMs;
    const cb = pending;
    pending = null;
    cb?.(clock.ms);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { renderer, frame };
}

function num(v: string | null, fallback: number): number {
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Pose for `cam` from the settled sim (the aim shot frames the predicted arc). */
function poseFor(
  cam: ShotCam,
  sim: ReturnType<typeof createMatch>['sim'],
  blast: Vec3 | null,
  params: URLSearchParams,
): ShotPose {
  const active = sim.state.teams[0]?.snails[0];
  const snail = active?.position ?? { x: 0, y: 0, z: 0 };
  if (cam === 'aim' && active) {
    const wind = sim.snapshot().wind;
    return aimPose(predictTrajectory(snail, active.facing, AIM, HARNESS_WEAPON.launch, wind, 28));
  }
  const pose = shotPose(
    cam,
    snail,
    blast,
    sim.terrain.worldSize(),
    active?.facing ?? 0,
    num(params.get('az'), 0.8),
    num(params.get('dist'), 3.4),
  );
  return cam === 'wide'
    ? orbitWide(pose, num(params.get('wideAz'), 0), num(params.get('wideEl'), 0))
    : pose;
}

/**
 * Orbits the wide camera around its look-at point: `?wideAz=` turns it (radians) and `?wideEl=`
 * lowers it (radians of elevation to remove; 0 keeps the default high view).
 */
function orbitWide(pose: ShotPose, az: number, el: number): ShotPose {
  if (az === 0 && el === 0) return pose;
  const dx = pose.eye.x - pose.look.x;
  const dy = pose.eye.y - pose.look.y;
  const dz = pose.eye.z - pose.look.z;
  const horiz = Math.hypot(dx, dz);
  const pitch = Math.max(0.05, Math.atan2(dy, horiz) - el);
  const len = Math.hypot(horiz, dy);
  const yaw = Math.atan2(dz, dx) + az;
  return {
    look: pose.look,
    eye: {
      x: pose.look.x + Math.cos(yaw) * Math.cos(pitch) * len,
      y: pose.look.y + Math.sin(pitch) * len,
      z: pose.look.z + Math.sin(yaw) * Math.cos(pitch) * len,
    },
  };
}

/** Pins the camera to `pose` every frame. */
function installShotCamera(renderer: MatchRenderer, pose: ShotPose): void {
  renderer.cameraRig?.setTarget(pose.look);
  renderer.addLayer({
    name: 'shot-camera',
    updater: () => {
      const c = renderer.view?.camera;
      if (!c) return;
      c.position.set(pose.eye.x, pose.eye.y, pose.eye.z);
      c.lookAt(pose.look.x, pose.look.y, pose.look.z);
    },
  });
}

/** Fake tech visuals so the research look can be eyeballed (`?research=1`; `=shimmer` pulses). */
function applyFakeResearch(
  renderer: MatchRenderer,
  sim: { state: { teams: { id: string }[] } },
  shimmer: boolean,
): void {
  const fake: Record<
    string,
    { shellMaterial?: 'iron' | 'crystal'; attachments?: string[]; glow?: string }
  > = {
    a: { shellMaterial: 'iron', attachments: ['spikes', 'plates'] },
    b: { shellMaterial: 'crystal', glow: '#7fe3ff' },
  };
  renderer.setTechVisuals((id) => fake[id]);
  const [first, second] = sim.state.teams;
  renderer.setResearchTeams([
    { id: first?.id ?? '', researching: shimmer, researched: ['a'] },
    { id: second?.id ?? '', researched: ['b'] },
  ]);
}

/** `?react=hit|fire|scare|cheer|sad` shows an expression on the first snail (`reactFrames` frames). */
async function applyReact(
  renderer: MatchRenderer,
  params: URLSearchParams,
  snailId: string | undefined,
  frame: (ms: number) => Promise<void>,
): Promise<void> {
  const react = params.get('react');
  if (!react || !snailId) return;
  renderer.snailLayer?.get(snailId)?.react(react as 'hit', 1);
  for (let i = 0; i < num(params.get('reactFrames'), 10); i++) await frame(FRAME_MS);
}

/** Runs one deterministic screenshot scene. */
/** Match options of a shot: a small review line-up or three teams of three, on `?style=` and `?size=`. */
function shotMatchOptions(
  params: URLSearchParams,
  seed: number,
  review: ReturnType<typeof reviewKind>,
): MatchOptions {
  const style = TERRAIN_STYLES.find((s) => s === params.get('style'));
  const size = MAP_SIZES.find((s) => s === params.get('size'));
  return harnessMatchOptions(
    review
      ? { seed, teams: reviewTeamCount(review), snailsPerTeam: 1, style, size }
      : { seed, teams: 3, snailsPerTeam: 3, style, size },
  );
}

/** Initialises the renderer for the scene, forwarding the forced mood and the map style. */
function initShotMatch(
  renderer: MatchRenderer,
  sim: Simulation,
  params: URLSearchParams,
  mapStyle: TerrainStyle | undefined,
): void {
  const mood = parseMood(params.get('mood'));
  renderer.init({
    grid: sim.terrain,
    waterLevel: sim.state.terrain.waterLevel,
    ...(mood ? { mood } : {}),
    ...(mapStyle ? { mapStyle } : {}),
  });
}

/**
 * Deterministic capture mode (`?shot=1&cam=close|wide|crater|flight|aim&seed=&quality=`). Time is
 * simulated (fixed dt per frame, manual scheduler), randomness is seeded, so repeated loads
 * render identical frames. Sets `window.__shotReady` once terrain meshing is done and frames
 * have rendered.
 */
export async function runShot(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  const cam = SHOT_CAMS.find((c) => c === params.get('cam')) ?? 'wide';
  const tier: QualityTier =
    QUALITY_TIERS.find((t) => t === (params.get('quality') ?? params.get('tier'))) ?? 'high';
  const seed = Number(params.get('seed') ?? 7);
  const { renderer, frame } = makeShotRenderer(canvas, tier, seed);
  renderer.setTier(tier);
  renderer.resize(window.innerWidth, window.innerHeight);

  const review = reviewKind(params);
  const options = shotMatchOptions(params, seed, review);
  const sim = createMatch(options).sim;
  initShotMatch(renderer, sim, params, options.terrain?.style);
  await Promise.all([renderer.terrainTexturesReady, renderer.view?.postReady]);
  const bots = options.teams.map((t) => createScriptedBot(t.id, HARNESS_WEAPON));
  const fl = cam === 'flight' ? stepFlight(sim, bots) : null;
  const { events, blast } = fl ? { events: [], blast: fl.at } : stepScene(sim, cam, bots);

  const active = sim.state.teams[0]?.snails[0];
  const snail = active?.position ?? { x: 0, y: 0, z: 0 };
  const pose = review ? setupReview(review, sim, renderer) : poseFor(cam, sim, blast, params);
  installShotCamera(renderer, pose);

  const propsSettled = (): boolean => renderer.propLayer?.settled ?? true;
  // Zero-dt frames: waiting on worker meshing must not advance simulated time.
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 6000 && !(renderer.terrainMeshes?.idle && propsSettled() && i > 3); i++)
      await frame(0);
  };

  if (cam === 'aim') {
    const hint = createAimHint({
      isSolid: (p) => renderer.terrainReplica?.grid.isSolid(p) ?? false,
    });
    renderer.addLayer(hint.layer);
    hint.set({ snailId: active?.id ?? '', launch: HARNESS_WEAPON.launch, ...AIM });
  }
  if (params.has('research'))
    applyFakeResearch(renderer, sim, params.get('research') === 'shimmer');
  renderer.pushSnapshot(sim.snapshot());
  await settle();
  let warm = false;
  void renderer.prewarmed?.then(() => (warm = true));
  for (let i = 0; i < 2000 && !warm; i++) await frame(FRAME_MS);
  if (cam === 'crater') {
    // One fan-out like the live path: terrain carve, effects, scorch ring and camera shake.
    renderer.handleEvents(events);
    await settle();
    const fx = Number(params.get('fx') ?? EXPLOSION_FRAMES);
    for (let i = 0; i < fx; i++) await frame(FRAME_MS);
  }
  if (fl) {
    // Replay the flight into the trail, then render without advancing time so puffs stay fresh.
    for (const ps of fl.flight) renderer.projectileLayer?.sync(ps, FIXED_DT);
    for (let i = 0; i < 3; i++) await frame(0);
  } else if (cam !== 'crater')
    for (let i = 0; i < SETTLE_FRAMES + (review ? TIER_DISSOLVE_FRAMES : 0); i++)
      await frame(FRAME_MS);
  await applyReact(renderer, params, active?.id, frame);
  await settle();
  await frame(0);
  installBoomHooks(renderer, frame, snail, pose);
  Object.assign(window as unknown as ShotWindow, {
    __shotInfo: { cam, tier, seed, blast, snail },
    __shotReady: true,
  });
}
