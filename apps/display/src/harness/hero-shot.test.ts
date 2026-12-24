import { createMatch, FIXED_DT, type GameSnapshot, type TerrainStyle } from '@snails/core';
import { describe, expect, it } from 'vitest';
import { harnessMatchOptions } from './fake-server';
import { cleanView, footing, HERO_OUTLINE, heroShot, poseToPosition } from '@snails/render';

const LENS = { fov: 50, aspect: 16 / 9 };

describe.each<TerrainStyle>(['canyon', 'island', 'highlands'])(
  'the winner portrait on %s',
  (style) => {
    const sim = createMatch(harnessMatchOptions({ seed: 7, style, snailsPerTeam: 4 })).sim;
    for (let i = 0; i < 150; i++) sim.step(FIXED_DT);
    const s: GameSnapshot = sim.snapshot();
    const all = s.teams.flatMap((t) => t.snails).filter((n) => n.alive);
    const sdf = (x: number, y: number, z: number): number => sim.terrain.sampleLinear({ x, y, z });

    it('is a clear, close, front three-quarter view from every spawn', () => {
      expect(all.length).toBeGreaterThanOrEqual(12);
      for (const hero of all) {
        const others = all.filter((n) => n !== hero).map((n) => n.position);
        const shot = heroShot(hero, others, LENS, sdf);
        const feet = footing(hero.position, sdf);
        const eye = poseToPosition(shot.pose);
        const toEye = Math.atan2(-(eye.z - hero.position.z), eye.x - hero.position.x);
        const off = Math.abs(
          Math.atan2(Math.sin(toEye - shot.facing), Math.cos(toEye - shot.facing)),
        );
        expect((off * 180) / Math.PI).toBeGreaterThanOrEqual(25);
        expect((off * 180) / Math.PI).toBeLessThanOrEqual(50);
        // Unit vectors of the camera: forward to the target, and up in the picture.
        const t = shot.pose.target;
        const d = shot.pose.distance;
        const f = { x: (t.x - eye.x) / d, y: (t.y - eye.y) / d, z: (t.z - eye.z) / d };
        const flat = Math.hypot(f.x, f.z);
        const up = { x: (-f.x * f.y) / flat, y: flat, z: (-f.z * f.y) / flat };
        const dot = (a: typeof f, b: typeof f): number => a.x * b.x + a.y * b.y + a.z * b.z;
        const half = Math.tan((LENS.fov * Math.PI) / 360);
        // Height on screen of the drawn outline, -1 bottom to 1 top.
        const ys = HERO_OUTLINE.map(([along, lift]) => {
          const p = {
            x: feet.x + Math.cos(shot.facing) * along - eye.x,
            y: feet.y + lift - eye.y,
            z: feet.z - Math.sin(shot.facing) * along - eye.z,
          };
          return dot(p, up) / dot(p, f) / half;
        });
        const share = (Math.max(...ys) - Math.min(...ys)) / 2;
        expect(share).toBeGreaterThanOrEqual(0.4);
        expect(share).toBeLessThanOrEqual(0.55);
        // Below the title (top third) and clear of the bottom edge.
        expect(Math.max(...ys)).toBeLessThan(0.4);
        expect(Math.min(...ys)).toBeGreaterThan(-0.9);
        expect(cleanView(shot.pose, feet, shot.facing, others, sdf)).toBe(true);
      }
    });
  },
);
