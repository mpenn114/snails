// What the bot "knows" and decides: the state a player would see on the TV, and a rough,
// imprecise aim solution. It never sends messages itself; drivers.mjs presses the buttons.
import {
  predictTrajectory,
  RngStreams,
  generateMatchTerrain,
} from '../../packages/core/dist/index.js';
import { decodeEventBatch, decodeSnapshot } from '../../packages/protocol/dist/index.js';
import { basePack } from '../../packages/content-base/dist/index.js';

/** Human imprecision: standard deviations of what the hands actually do. */
export const NOISE = { facing: 0.05, angle: 0.04, power: 0.05 };
/** Seconds-to-react range (ms). */
export const REACT = [300, 900];

export const gauss = (sd) =>
  sd * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
export const between = (a, b) => a + Math.random() * (b - a);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** The facing that points from one position to another (facing 0 = +x, -z is positive). */
export const bearing = (from, to) => Math.atan2(-(to.z - from.z), to.x - from.x);
export const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Follows the TV's messages: match, snails, turns. `onEvent` sees every simulation event. */
export function createWorld(frames, onEvent) {
  const w = { match: null, snap: null, turn: null, turns: 0, ended: null, players: [] };
  w.teamOf = new Map();
  w.launch = null;
  let read = 0;
  w.update = () => {
    for (; read < frames.length; read++) handle(w, frames[read], onEvent);
    return w;
  };
  w.snail = (id) => w.snap?.snails.find((s) => s.id === id);
  w.living = () => (w.snap?.snails ?? []).filter((s) => s.state !== 'dead' && s.health > 0);
  return w;
}

function handle(w, m, onEvent) {
  if (m.type === 'lobbyState') w.players = m.players;
  else if (m.type === 'matchStarted') {
    w.match = m;
    for (const t of m.teams) for (const s of t.snails) w.teamOf.set(s.id, t.id);
  } else if (m.type === 'snapshot') w.snap = decodeSnapshot(m);
  else if (m.type === 'turnStart') {
    // The server repeats it when a client resyncs: one turn per change of snail.
    if (m.snailId !== w.turn?.snailId) w.turns++;
    w.turn = m;
  } else if (m.type === 'aimPreview' && !m.melee) w.launch = m.launch;
  else if (m.type === 'eventBatch')
    for (const e of decodeEventBatch(m)) {
      if (e.type === 'matchEnded' && e.status !== 'playing') w.ended = e;
      onEvent(e, w);
    }
}

/** The starting terrain (craters are ignored: a person does not survey them either). */
export function buildGrid(match) {
  const rng = new RngStreams(match.seed).terrain;
  return generateMatchTerrain(match.terrain, rng, match.settings.demo).grid;
}

const firstWeapon = () => basePack.weapons?.find((x) => x.id === 'base:pebble-toss')?.launch;

/**
 * The elevation and power whose arc lands closest to the target.
 * @returns {{angle: number, power: number, miss: number}}
 */
export function solveAim(world, grid, from, target) {
  const launch = world.launch ?? firstWeapon();
  const facing = bearing(from, target);
  let best = { angle: 0.8, power: 0.6, miss: Infinity };
  if (!launch) return best;
  for (let deg = 20; deg <= 75; deg += 5) {
    for (let power = 0.15; power <= 1.001; power += 0.05) {
      const angle = (deg * Math.PI) / 180;
      const path = predictTrajectory(from, facing, { angle, power }, launch, world.snap.wind, 60);
      const hit = path.findIndex(
        (p, i) => i > 2 && (grid.isSolid(p) || distance(p, target) < 0.8 || p.y < 0),
      );
      const miss = distance(path[hit < 0 ? path.length - 1 : hit], target);
      if (miss < best.miss) best = { angle, power, miss };
    }
  }
  return best;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
