import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createMatch, type GameSnapshot, type SimEvent, type Vec3 } from '@snails/core';
import { CameraRig } from './camera-rig.js';
import { Director } from './director.js';

const match = (seed: number) =>
  createMatch({
    seed,
    teams: [
      { id: 'a', name: 'A', colour: '#f00', snailNames: ['A1', 'A2', 'A3'] },
      { id: 'b', name: 'B', colour: '#00f', snailNames: ['B1', 'B2', 'B3'] },
    ],
    weapons: [],
    terrain: { style: 'highlands' },
    settings: { crates: 'off' },
  });

function world(seed: number) {
  const { sim } = match(seed);
  const sdf = (x: number, y: number, z: number): number => sim.terrain.sampleLinear({ x, y, z });
  const director = new Director();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9);
  const rig = new CameraRig(camera, { director, sdf, occlusion: {} });
  const teams = sim.state.teams;
  const snap = (id: string, shot?: Vec3): GameSnapshot =>
    ({
      tick: 0,
      terrain: sim.state.terrain,
      teams,
      turn: { activeSnailId: id },
      crates: [],
      projectiles: shot
        ? [{ id: 'p', ownerSnailId: id, age: 1, position: shot, velocity: { x: 6, y: 4, z: 0 } }]
        : [],
    }) as unknown as GameSnapshot;
  return { sim, sdf, director, camera, rig, snap, snails: teams.flatMap((t) => t.snails) };
}

describe('camera over a recorded turn sequence', () => {
  it('only moves fast on a cut, through turns, a shot and a blast', () => {
    const w = world(3);
    // Eased movement only: the live correction cuts are measured over whole matches.
    w.rig.watch.enabled = false;
    const [first, second] = [w.snails[0]!, w.snails[3]!];
    const last = new THREE.Vector3();
    const look = new THREE.Vector3();
    const before = new THREE.Vector3();
    let fastest = 0;
    let spin = 0;
    let cuts = 0;
    for (let i = 0; i < 1500; i++) {
      const id = i < 900 ? first.id : second.id;
      const k = (i - 600) / 120;
      const flying = i >= 600 && i < 720;
      const shot = flying
        ? { x: first.position.x + k * 12, y: first.position.y + 8, z: first.position.z }
        : undefined;
      if (i === 720) {
        const events = [{ type: 'explosion', position: second.position, radius: 3 }];
        w.director.events(events as unknown as SimEvent[], w.snap(id));
      }
      w.rig.update(1 / 60, { snapshot: w.snap(id, shot) } as never);
      w.camera.getWorldDirection(look);
      if (i > 1) {
        const step = w.camera.position.distanceTo(last);
        // A jump of this size is a cut; anything smaller must read as a move.
        if (step > 4) cuts++;
        else {
          fastest = Math.max(fastest, step * 60);
          spin = Math.max(spin, look.angleTo(before) * 60);
        }
      }
      last.copy(w.camera.position);
      before.copy(look);
    }
    // The new turn and the blast are cuts; nothing else is.
    expect(cuts).toBeLessThanOrEqual(3);
    expect(fastest).toBeLessThan(110);
    expect(spin).toBeLessThan(4);
  });
});

describe('camera on highlands', () => {
  it('never ends up inside a peak, and keeps the active snail near', () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = world(seed);
      for (const s of w.snails) {
        const rig = new CameraRig(w.camera, { director: new Director(), sdf: w.sdf });
        for (let i = 0; i < 60 * 6; i++) {
          rig.update(1 / 30, { snapshot: w.snap(s.id) } as never);
          if (i < 150 || i % 15 !== 0) continue;
          const p = w.camera.position;
          expect(w.sdf(p.x, p.y, p.z), `seed ${seed} ${s.id}`).toBeGreaterThan(0);
          const d = p.distanceTo(new THREE.Vector3(s.position.x, s.position.y, s.position.z));
          expect(d, `seed ${seed} ${s.id}`).toBeLessThan(14);
        }
      }
    }
  });
});
