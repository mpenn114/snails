import { describe, expect, it } from 'vitest';
import { RngStreams } from '../rng-streams.js';
import { createInitialState } from '../state/game-state.js';
import { SdfGrid } from '../terrain/sdf-grid.js';
import { Simulation } from '../sim/simulation.js';
import type { Snail } from '../state/types.js';
import { moveCommandHandler, movementSystem } from './movement.js';

type Field = (x: number, y: number) => number;

const flat: Field = (_x, y) => y - 5.5;
/** Flat ground at y = 3 meeting a ramp of `degrees` at x = 15. */
function ramp(degrees: number): Field {
  const a = (degrees * Math.PI) / 180;
  return (x, y) => Math.min(y - 3, (y - 3 - Math.tan(a) * (x - 15)) * Math.cos(a));
}
/** Ground at y = 3 with a block of `height` from x = 15. */
const step =
  (height: number): Field =>
  (x, y) =>
    Math.min(y - 3, Math.max(15 - x, y - 3 - height));

function makeSim(field: Field, x: number, y: number): { sim: Simulation; snail: Snail } {
  const grid = new SdfGrid(60, 30, 12, 1);
  for (let k = 0; k < 12; k++)
    for (let j = 0; j < 30; j++)
      for (let i = 0; i < 60; i++) grid.data[grid.index(i, j, k)] = field(i, j);
  const state = createInitialState({
    seed: 1,
    teams: [
      {
        id: 't',
        name: 't',
        colour: '#fff',
        snails: [{ id: 's', name: 's', position: { x, y, z: 6 } }],
      },
    ],
    terrain: { nx: 60, ny: 30, nz: 12, waterLevel: 0 },
  });
  const sim = new Simulation({ state, terrain: grid, rng: new RngStreams(1) });
  sim.registerCommandHandler('move', moveCommandHandler);
  sim.addSystem('movement', movementSystem());
  state.turn.phase = 'action';
  return { sim, snail: state.teams[0]?.snails[0] as Snail };
}

function run(sim: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step();
}

const forward = { type: 'move', snailId: 's', direction: 1 } as const;
const jump = { type: 'move', snailId: 's', direction: 0, jump: true } as const;

describe('movement feel', () => {
  it.each(['fire', 'resolve', 'settle'] as const)('stops crawling and turning in %s', (phase) => {
    const { sim, snail } = makeSim(flat, 10, 6);
    sim.enqueue({ ...forward, turn: 1 });
    run(sim, 30);
    sim.state.turn.phase = phase;
    run(sim, 30);
    const at = { ...snail.position };
    const facing = snail.facing;
    run(sim, 60);
    expect(snail.facing).toBe(facing);
    expect(snail.position).toEqual(at);
    expect(snail.moveIntent).toMatchObject({ direction: 0, turn: 0 });
  });

  it('ignores a snail that is not the active one', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    sim.state.turn.activeSnailId = 'someone-else';
    sim.enqueue({ ...forward, turn: 1 });
    run(sim, 30);
    expect(snail.position.x).toBe(10);
    expect(snail.facing).toBe(0);
  });

  it('crawls slower at half stick', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    sim.enqueue({ ...forward, magnitude: 0.5 });
    run(sim, 120);
    expect(snail.position.x - 10).toBeGreaterThan(1.3);
    expect(snail.position.x - 10).toBeLessThan(1.6);
  });

  it('crawls up a 70 degree bank', () => {
    const { sim, snail } = makeSim(ramp(70), 13, 3.5);
    sim.enqueue(forward);
    run(sim, 360);
    expect(snail.position.y).toBeGreaterThan(6);
    expect(snail.grounded).toBe(true);
  });

  it('tops out of a steep bank onto the flat without climbing on into the air', () => {
    const a = (68 * Math.PI) / 180;
    const bank: Field = (x, y) =>
      Math.min(y - 3, Math.max((y - 3 - Math.tan(a) * (x - 15)) * Math.cos(a), y - 10));
    const { sim, snail } = makeSim(bank, 12, 3.5);
    sim.enqueue(forward);
    let highest = 0;
    for (let i = 0; i < 720; i++) {
      sim.step();
      highest = Math.max(highest, snail.position.y);
    }
    expect(highest).toBeLessThan(11.2);
    expect(snail.position.x).toBeGreaterThan(20);
    expect(snail.position.y).toBeCloseTo(10.5, 1);
  });

  it('slides back down a face too steep to cling to', () => {
    const { sim, snail } = makeSim(ramp(86), 16, 22);
    snail.grounded = false;
    run(sim, 300);
    // It comes to rest on the rounded foot of the face (this grid is coarse: 1 m cells).
    expect(snail.position.y).toBeLessThan(5);
    expect(snail.grounded).toBe(true);
  });

  it('crawls over a ledge about half a snail high', () => {
    const { sim, snail } = makeSim(step(0.6), 12, 3.5);
    sim.enqueue(forward);
    run(sim, 300);
    expect(snail.position.x).toBeGreaterThan(16);
    expect(snail.position.y).toBeCloseTo(4.1, 1);
  });

  it('jumps about 2.2 m high and 3.5 m far', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    sim.enqueue(jump);
    let peak = 6;
    for (let i = 0; i < 120; i++) {
      sim.step();
      peak = Math.max(peak, snail.position.y);
    }
    // Semi-implicit integration loses a few centimetres of the nominal apex.
    expect(peak - 6).toBeGreaterThan(2.1);
    expect(peak - 6).toBeLessThanOrEqual(2.2);
    expect(snail.position.x - 10).toBeCloseTo(3.5, 0);
  });

  it('jumps onto a wall it starts against', () => {
    const { sim, snail } = makeSim(step(1.8), 14.5, 3.5);
    sim.enqueue(jump);
    run(sim, 150);
    expect(snail.position.x).toBeGreaterThan(15);
    expect(snail.position.y).toBeGreaterThan(5);
  });

  it('remembers a jump pressed just before touchdown', () => {
    const { sim } = makeSim(flat, 10, 6);
    sim.enqueue(jump);
    const jumps = (ticks: number): number => {
      let n = 0;
      for (let i = 0; i < ticks; i++)
        n += sim.step().filter((e) => e.type === 'snailJumped').length;
      return n;
    };
    expect(jumps(75)).toBe(1);
    sim.enqueue(jump);
    expect(jumps(20)).toBe(1);
  });

  it('holds at a deadly drop until the player keeps pushing', () => {
    const cliff: Field = (x, y) => Math.min(y - 3, Math.max(x - 20, y - 12));
    const { sim, snail } = makeSim(cliff, 19, 12.5);
    sim.enqueue(forward);
    run(sim, 60);
    expect(snail.position.x).toBeLessThan(20);
    expect(snail.grounded).toBe(true);
    run(sim, 240);
    expect(snail.position.y).toBeLessThan(5);
  });

  it('barely slides after a weak hit', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    snail.grounded = false;
    snail.velocity = { x: 3, y: 1.5, z: 0 };
    run(sim, 90);
    expect(snail.velocity).toEqual({ x: 0, y: 0, z: 0 });
    expect(snail.position.x - 10).toBeLessThan(1.5);
  });

  it('slides only about a metre after landing from a hard hit', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    snail.grounded = false;
    snail.velocity = { x: 17, y: 4, z: 0 };
    let touchdown = 0;
    for (let i = 0; i < 180; i++) {
      const landed = sim.step().some((e) => e.type === 'snailLanded');
      if (landed) touchdown = snail.position.x;
    }
    expect(touchdown).toBeGreaterThan(10);
    expect(snail.position.x - touchdown).toBeLessThan(1.2);
    expect(snail.velocity).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('skids to a stop after being knocked, without jitter', () => {
    const { sim, snail } = makeSim(flat, 10, 6);
    snail.grounded = false;
    snail.velocity = { x: 6, y: 3, z: 0 };
    let previous = 10;
    for (let i = 0; i < 180; i++) {
      sim.step();
      expect(snail.position.x).toBeGreaterThanOrEqual(previous - 1e-6);
      previous = snail.position.x;
    }
    expect(snail.velocity).toEqual({ x: 0, y: 0, z: 0 });
    expect(snail.position.y).toBeCloseTo(6, 1);
  });
});
