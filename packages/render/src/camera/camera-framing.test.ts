import { describe, expect, it } from 'vitest';
import { createMatch, type MatchSettingsInput, type Snail, type Vec3 } from '@snails/core';
import * as shots from './director-shots.js';
import { judgeView, offsetPose, pickOffset, type ViewQuery } from './viewpoint.js';

const STYLES = ['island', 'highlands', 'canyon', 'caverns', 'archipelago'] as const;
const SEEDS = [1, 2, 3];
const lens = { fov: 55, aspect: 16 / 9 };

function world(seed: number, mapStyle: NonNullable<MatchSettingsInput['mapStyle']>) {
  const { sim } = createMatch({
    seed,
    teams: [
      { id: 'a', name: 'A', colour: '#f00', snailNames: ['A1', 'A2', 'A3'] },
      { id: 'b', name: 'B', colour: '#00f', snailNames: ['B1', 'B2', 'B3'] },
    ],
    weapons: [],
    terrain: { style: mapStyle as never },
    settings: { crates: 'off' },
  });
  const sdf = (x: number, y: number, z: number): number => sim.terrain.sampleLinear({ x, y, z });
  const snails = sim.state.teams.flatMap((t) => t.snails);
  return { sdf, snails, water: sim.state.terrain.waterLevel };
}

const body = (p: Vec3): Vec3[] => [shots.headOf(p, 0.35), shots.headOf(p, 0.9)];

/** The authored pose and subjects of each shot kind for a shooter and a target. */
function kinds(a: Snail, b: Snail, ctx: shots.ShotContext) {
  const from = a.position;
  const to = b.position;
  const mid = { x: (from.x + to.x) / 2, y: Math.max(from.y, to.y) + 5, z: (from.z + to.z) / 2 };
  const axis = { from, to };
  return {
    intro: [shots.facePose(a), body(from)],
    follow: [shots.shoulderPose(a, 0.5), body(from)],
    reaction: [shots.facePose(b, 3.6), body(to)],
    aim: [shots.aimPose(from, [from, mid, to], 1), body(from)],
    chase: [shots.chasePose(mid, to, to, axis, 1, ctx), [mid, shots.headOf(to, 0.5)]],
    impact: [shots.impactPose(to, 3, [to], 0, ctx), [shots.headOf(to, 0.8)]],
    victory: [shots.victoryPose([a], 0, ctx), body(from)],
  } as const;
}

describe('camera framing rules on every map style', () => {
  for (const style of STYLES) {
    it(`finds a clear view for every shot on ${style}`, () => {
      const failures: string[] = [];
      let total = 0;
      for (const seed of SEEDS) {
        const { sdf, snails, water } = world(seed, style);
        const ctx = { lens, currentYaw: 0, sdf, water };
        snails.forEach((a, i) => {
          const b = snails[(i + 3) % snails.length]!;
          for (const [kind, [pose, subjects]] of Object.entries(kinds(a, b, ctx))) {
            const q: ViewQuery = { subjects, sdf, occluders: [], lens };
            const view = offsetPose(pose, pickOffset(pose, q, 1.4, null));
            const r = judgeView(view, q);
            total++;
            if (!r.valid) failures.push(`${seed} ${a.id} ${kind} v=${r.visible} w=${r.wall}`);
          }
        });
      }
      // A few long chases have no viewpoint that shows both the shell and its landing.
      expect(failures.length, failures.join('; ')).toBeLessThanOrEqual(total * 0.02);
    });
  }
});
