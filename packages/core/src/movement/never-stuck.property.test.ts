import { describe, expect, it } from 'vitest';
import { RngStreams } from '../rng-streams.js';
import { createInitialState } from '../state/game-state.js';
import type { Snail, Vec3 } from '../state/types.js';
import { findGround } from '../terrain/collision.js';
import { generateMatchTerrain } from '../terrain/demo-map.js';
import { DEFAULT_TERRAIN_CONFIG, type TerrainGenConfig } from '../terrain/generator.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';
import { FIXED_DT } from '../physics/ballistics.js';
import { movementSystem } from './movement.js';

const STYLES = ['island', 'highlands', 'canyon', 'caverns', 'archipelago'] as const;
const SEEDS = [3, 11];
const SPOTS = 50;
const CRATERS = 60;
/** Metres a snail must be able to get from any spot, within an 8 s move budget. */
const TRAVEL = 3;
const BUDGET_TICKS = 480;

/** Small seeded generator for spot picking. */
function lcg(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** Carves random craters into the middle of the map; returns their centres. */
function bombard(grid: SdfGrid, water: number, r: () => number): Vec3[] {
  const size = grid.worldSize();
  const out: Vec3[] = [];
  for (let tries = 0; out.length < CRATERS && tries < 2000; tries++) {
    const x = size.x * (0.2 + 0.6 * r());
    const z = size.z * (0.2 + 0.6 * r());
    const hit = findGround(grid, { x, y: size.y, z }, size.y);
    if (!hit || hit.point.y < water + 1) continue;
    const radius = 1.2 + 2.5 * r();
    grid.carveSphere({ x, y: hit.point.y - radius * 0.4 * r(), z }, radius);
    out.push({ x, y: hit.point.y, z });
  }
  return out;
}

/** A resting position in a random column, on any floor including those under overhangs. */
function pickSpot(grid: SdfGrid, water: number, near: Vec3 | null, r: () => number): Vec3 | null {
  const size = grid.worldSize();
  const x = near ? near.x + (r() - 0.5) * 1.5 : size.x * (0.1 + 0.8 * r());
  const z = near ? near.z + (r() - 0.5) * 1.5 : size.z * (0.1 + 0.8 * r());
  const floors: number[] = [];
  for (let y = size.y; y > water + 0.3; y -= 0.25) {
    const air = grid.sampleLinear({ x, y, z }) > 0;
    if (air && grid.sampleLinear({ x, y: y - 0.25, z }) <= 0) floors.push(y - 0.25);
  }
  const floor = floors[Math.floor(r() * floors.length)];
  if (floor === undefined) return null;
  const n = grid.normal({ x, y: floor, z });
  const p = { x, y: floor + 0.5 / Math.max(n.y, 0.6) + 0.05, z };
  return grid.sampleLinear(p) < 0.4 ? null : p;
}

/** True when a snail-sized ball can reach {@link TRAVEL} metres away (not a sealed bubble). */
function hasRoom(grid: SdfGrid, p: Vec3): boolean {
  const step = 0.25;
  const seen = new Set(['0,0,0']);
  const queue: [number, number, number][] = [[0, 0, 0]];
  for (const [i, j, k] of queue) {
    if (Math.hypot(i, j, k) * step >= TRAVEL + 0.2) return true;
    for (const next of [
      [i + 1, j, k],
      [i - 1, j, k],
      [i, j + 1, k],
      [i, j - 1, k],
      [i, j, k + 1],
      [i, j, k - 1],
    ] as [number, number, number][]) {
      const key = next.join();
      const w = { x: p.x + next[0] * step, y: p.y + next[1] * step, z: p.z + next[2] * step };
      if (seen.has(key) || grid.sampleLinear(w) < 0.55) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return false;
}

interface Arena {
  grid: SdfGrid;
  water: number;
  snail: Snail;
  step: () => void;
}

function buildArena(style: TerrainGenConfig['style'], seed: number): Arena {
  const { grid, descriptor } = generateMatchTerrain(
    { ...DEFAULT_TERRAIN_CONFIG, style },
    new RngStreams(seed).terrain,
    false,
  );
  const state = createInitialState({
    seed,
    teams: [
      {
        id: 'a',
        name: 'a',
        colour: '#fff',
        snails: [{ id: 's', name: 's', position: { x: 0, y: 0, z: 0 } }],
      },
    ],
    terrain: descriptor,
  });
  state.turn.activeSnailId = null;
  state.turn.phase = 'action';
  const snail = state.teams[0]?.snails[0] as Snail;
  const system = movementSystem();
  const rng = new RngStreams(1);
  const ctx = { state, terrain: grid, dt: FIXED_DT, emit: () => undefined, rng };
  return { grid, water: descriptor.waterLevel, snail, step: () => system(ctx) };
}

function reset({ snail }: Arena, p: Vec3, facing: number): void {
  snail.position = { ...p };
  snail.velocity = { x: 0, y: 0, z: 0 };
  snail.facing = facing;
  snail.grounded = true;
  snail.moveIntent = { direction: 0, jumpRequested: false };
  delete snail.motion;
  delete snail.jumpsUsed;
  delete snail.airborneFromY;
  delete snail.recovery;
  delete snail.flipping;
}

function spotsOf(arena: Arena, r: () => number): Vec3[] {
  const craters = bombard(arena.grid, arena.water, r);
  const spots: Vec3[] = [];
  for (let tries = 0; spots.length < SPOTS && tries < 5000; tries++) {
    const near = spots.length % 2 ? (craters[Math.floor(r() * craters.length)] ?? null) : null;
    const p = pickSpot(arena.grid, arena.water, near, r);
    if (!p) continue;
    reset(arena, p, 0);
    for (let i = 0; i < 90; i++) arena.step();
    const q = arena.snail.position;
    const rests = arena.snail.grounded !== false && arena.grid.sampleLinear(q) >= 0.3;
    if (rests && q.y >= arena.water + 0.6) spots.push({ ...q });
  }
  return spots;
}

interface Run {
  reversals: number;
  flips: number;
  buried: boolean;
  /** Claimed to be on the ground with nothing within reach. */
  floating: boolean;
}

/** Holds forward for four seconds, watching for vibration and clipping. */
function holdForward(arena: Arena, p: Vec3, facing: number): Run {
  reset(arena, p, facing);
  const out: Run = { reversals: 0, flips: 0, buried: false, floating: false };
  let prev = p;
  let last: Vec3 | null = null;
  let grounded = true;
  for (let i = 0; i < 240; i++) {
    arena.snail.moveIntent = { direction: 1, jumpRequested: false };
    arena.step();
    const q = arena.snail.position;
    const d = { x: q.x - prev.x, y: q.y - prev.y, z: q.z - prev.z };
    const m = Math.hypot(d.x, d.y, d.z);
    if (m > 0.003) {
      const dot = last ? d.x * last.x + d.y * last.y + d.z * last.z : 0;
      if (last && dot < -0.3 * m * Math.hypot(last.x, last.y, last.z)) out.reversals++;
      last = d;
    }
    prev = { ...q };
    if ((arena.snail.grounded !== false) !== grounded) out.flips++;
    grounded = arena.snail.grounded !== false;
    out.buried ||= arena.grid.sampleLinear(q) < 0.2;
    out.floating ||= arena.snail.grounded !== false && arena.grid.sampleLinear(q) > 1.2;
    if (q.y < arena.water) break;
  }
  return out;
}

type Mode = 'crawl' | 'jump' | 'backflip';

/** True when holding forward (with hops, per `mode`) on some heading gets {@link TRAVEL} away. */
function getsOut(arena: Arena, p: Vec3): boolean {
  for (const mode of ['crawl', 'jump', 'backflip'] as Mode[]) {
    for (let k = 0; k < 8; k++) {
      reset(arena, p, (k * Math.PI) / 4);
      for (let i = 0; i < BUDGET_TICKS; i++) {
        const intent = arena.snail.moveIntent ?? { direction: 0 as const, jumpRequested: false };
        intent.direction = 1;
        if (i % 30 === 0 && arena.snail.grounded !== false) {
          if (mode === 'jump') intent.jumpRequested = true;
          if (mode === 'backflip') intent.backflipRequested = true;
        }
        arena.step();
        const q = arena.snail.position;
        if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) >= TRAVEL) return true;
        if (q.y < arena.water) break;
      }
    }
  }
  return false;
}

describe('snails are never stuck', () => {
  it.each(STYLES)(
    '%s: every spot on a cratered map can be left, without vibrating',
    (style) => {
      let spots = 0;
      let reversals = 0;
      let flips = 0;
      const stuck: Vec3[] = [];
      for (const seed of SEEDS) {
        const arena = buildArena(style, seed);
        const r = lcg(seed * 7 + 1);
        for (const p of spotsOf(arena, r)) {
          spots++;
          const run = holdForward(arena, p, r() * Math.PI * 2);
          reversals += run.reversals;
          flips += run.flips;
          expect(run.buried, `inside terrain from ${JSON.stringify(p)}`).toBe(false);
          expect(run.floating, `crawling on air from ${JSON.stringify(p)}`).toBe(false);
          if (!getsOut(arena, p) && hasRoom(arena.grid, p)) stuck.push(p);
        }
      }
      expect(spots).toBeGreaterThan(SPOTS);
      expect(stuck).toEqual([]);
      // Per snail-second of constant input.
      expect(reversals / (spots * 4)).toBeLessThan(0.4);
      expect(flips / (spots * 4)).toBeLessThan(0.3);
    },
    60_000,
  );
});
