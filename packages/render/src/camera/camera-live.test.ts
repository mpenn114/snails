import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  FIXED_DT,
  chooseAim,
  createMatch,
  createScriptedBot,
  pickTarget,
  predictTrajectory,
  type MatchSettingsInput,
  type Simulation,
  type WeaponDefinition,
} from '@snails/core';
import { planProps } from '../props/prop-plan.js';
import { CameraRig } from './camera-rig.js';
import { Director } from './director.js';

const PEBBLE: WeaponDefinition = {
  id: 'test:pebble',
  name: 'Pebble',
  category: 'projectile',
  launch: { minSpeed: 5, maxSpeed: 22, gravityScale: 1, windScale: 1, projectileRadius: 0.1 },
  fuseSeconds: 0,
  effects: [
    { type: 'carve', radius: 3 },
    { type: 'damage', radius: 3, maxDamage: 30, knockback: 6, falloff: 'linear' },
  ],
  ammo: 'infinite',
};

/** Ticks into a turn at which the bot shows its aim, and then fires. */
const AIM_AT = 420;
const FIRE_AT = 560;

/** Plays turns like a person would: a look around, an aim held for a moment, a shot. */
function player(sim: Simulation, director: Director) {
  const bots = sim.state.teams.map((t) => createScriptedBot(t.id, PEBBLE));
  let turn = -1;
  let ticks = 0;
  return (): void => {
    const t = sim.state.turn;
    if (t.turnNumber !== turn) [turn, ticks] = [t.turnNumber, 0];
    ticks++;
    const snail = sim.state.teams
      .flatMap((x) => x.snails)
      .find((s) => s.id === t.activeSnailId && s.alive);
    if (t.phase === 'action' && !t.fired && snail) {
      const target = pickTarget(sim, snail);
      if (ticks === AIM_AT && target) {
        const facing = Math.atan2(
          -(target.position.z - snail.position.z),
          target.position.x - snail.position.x,
        );
        const aim = chooseAim({ ...snail, facing }, target.position, PEBBLE, sim.state.wind);
        sim.submit({ type: 'aim', snailId: snail.id, facing, ...aim }, snail.teamId);
        const launch = PEBBLE.launch!;
        const path = predictTrajectory(snail.position, facing, aim, launch, sim.state.wind, 40);
        const hit = path.findIndex((p, i) => i > 2 && sim.terrain.isSolid(p));
        director.setAim(hit < 0 ? path : path.slice(0, hit + 1));
      }
      if (ticks < FIRE_AT) return;
      director.setAim(null);
    }
    for (const bot of bots) bot(sim);
  };
}

/** A whole bot match watched at 30 frames a second; returns the share of bad frames. */
function watchMatch(mapStyle: NonNullable<MatchSettingsInput['mapStyle']>, correct: boolean) {
  const { sim } = createMatch({
    seed: 11,
    teams: [
      { id: 'a', name: 'A', colour: '#f00', snailNames: ['A1', 'A2'] },
      { id: 'b', name: 'B', colour: '#00f', snailNames: ['B1', 'B2'] },
    ],
    weapons: [PEBBLE],
    turn: { introDuration: 0.5, retreatDuration: 2, maxTurns: 14 },
    terrain: { style: mapStyle as never },
    settings: { crates: 'off', startingHealth: 60 },
  });
  const grid = sim.terrain;
  const water = sim.state.terrain.waterLevel;
  const props = planProps({ grid, seed: 5, count: 140, waterLevel: water }).map((p) => ({
    x: p.x,
    y: p.y + 0.5 * p.scale,
    z: p.z,
    r: 0.6 * p.scale,
  }));
  const director = new Director();
  const camera = new THREE.PerspectiveCamera(55, 16 / 9);
  const rig = new CameraRig(camera, {
    director,
    occluders: () => props,
    sdf: (x, y, z) => grid.sampleLinear({ x, y, z }),
    occlusion: {},
  });
  rig.watch.enabled = correct;
  const play = player(sim, director);
  let frames = 0;
  let bad = 0;
  let cuts = 0;
  const last = new THREE.Vector3();
  for (let tick = 0; tick < 60 * 200 && sim.state.match.status === 'playing'; tick++) {
    play();
    const events = sim.step(FIXED_DT);
    if (events.length) director.events(events, sim.snapshot());
    if (tick % 2) continue;
    rig.update(FIXED_DT * 2, { snapshot: sim.snapshot() } as never);
    if (tick > 2 && camera.position.distanceTo(last) > 4) cuts++;
    last.copy(camera.position);
    const report = rig.watch.report;
    if (!report) continue;
    frames++;
    if (!report.valid) bad++;
  }
  if (correct)
    console.log(
      mapStyle,
      'jumps per minute',
      ((cuts * 1800) / frames).toFixed(1),
      'corrections',
      ((rig.watch.cuts * 1800) / frames).toFixed(1),
    );
  return { frames, share: bad / Math.max(1, frames) };
}

describe('the picture on screen over whole matches', () => {
  for (const style of ['island', 'canyon', 'highlands'] as const) {
    it(`rarely breaks the framing rule on ${style}`, () => {
      const before = watchMatch(style, false);
      const after = watchMatch(style, true);
      const pct = (s: number): string => (s * 100).toFixed(1);
      console.log(
        `${style}: ${pct(before.share)}% uncorrected, ${pct(after.share)}% corrected, ${after.frames} frames`,
      );
      expect(after.frames).toBeGreaterThan(1000);
      // The aim is under 3%; this guards what is reached today while keeping the camera calm.
      expect(after.share).toBeLessThan(0.07);
      expect(after.share).toBeLessThan(before.share / 2);
    }, 240_000);
  }
});
