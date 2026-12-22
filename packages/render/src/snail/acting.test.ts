import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SnailLayer } from '../snail-layer.js';
import type { SnailView } from '../snail-view.js';
import { markerAlpha } from './active-marker.js';
import { HAT_IDS } from './hats/index.js';
import { FIDGETS, IDLE_REST, IdleLife, fidgetPose } from './idle-life.js';
import { composeMood, type MoodInput } from './mood.js';
import { ShotTracker } from './shot-tracker.js';
import { REST_FACE } from './snail-expression.js';
import { nearestThreat } from './threat.js';

const mood = (over: Partial<MoodInput> = {}): ReturnType<typeof composeMood> =>
  composeMood({
    time: 0,
    health: 1,
    aiming: false,
    aimAngle: 0,
    effort: 0,
    face: { ...REST_FACE },
    strength: () => 0,
    idle: IDLE_REST,
    threat: null,
    ...over,
  });

describe('mood', () => {
  it('picks a mouth for each feeling', () => {
    expect(mood().mouth).toBe('smile');
    expect(mood({ health: 0.1 }).mouth).toBe('wavy');
    expect(mood({ effort: 0.8 }).mouth).toBe('grit');
    expect(mood({ strength: (k) => (k === 'cheer' ? 1 : 0) }).mouth).toBe('grin');
    expect(mood({ strength: (k) => (k === 'sad' ? 1 : 0) }).mouth).toBe('frown');
    expect(mood({ threat: { yaw: 0, pitch: 0, fear: 0.8 } }).mouth).toBe('open');
  });
  it('cowers at low health and looks up the aim', () => {
    expect(mood({ health: 0.05 }).headX).toBeLessThan(-0.05);
    expect(mood({ aiming: true, aimAngle: 1 }).gazePitch).toBeGreaterThan(0.3);
  });
});

describe('threats', () => {
  const at = { x: 0, y: 0, z: 0 };
  it('fears only incoming projectiles and turns towards them', () => {
    const p = { x: 3, y: 0.8, z: 0 };
    const incoming = nearestThreat(at, 0, [{ position: p, velocity: { x: -5, y: 0, z: 0 } }]);
    const leaving = nearestThreat(at, 0, [{ position: p, velocity: { x: 5, y: 0, z: 0 } }]);
    expect(incoming!.fear).toBeGreaterThan(0.5);
    expect(leaving!.fear).toBe(0);
    expect(incoming!.yaw).toBeCloseTo(0);
    const far = { position: { x: 99, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 } };
    expect(nearestThreat(at, 0, [far])).toBeNull();
  });
});

describe('shots', () => {
  const zero = { x: 0, y: 0, z: 0 };
  const fire = {
    type: 'projectileFired' as const,
    projectileId: 'p',
    weaponId: 'w',
    snailId: 'a',
    position: zero,
    velocity: zero,
  };
  const end = { type: 'turnEnded' as const, teamId: 't', turnNumber: 1 };
  it('sulks on a miss and cheers on a hit', () => {
    const miss = new ShotTracker();
    miss.feed(fire);
    expect(miss.feed(end)).toEqual([{ snailId: 'a', kind: 'sad', strength: 0.9 }]);
    const hit = new ShotTracker();
    hit.feed(fire);
    const out = hit.feed({
      type: 'snailDamaged',
      snailId: 'b',
      amount: 40,
      remaining: 5,
      sourceSnailId: 'a',
      cause: 'explosion',
    });
    expect(out.map((r) => r.kind)).toEqual(['dizzy', 'cheer']);
    expect(hit.feed(end)).toEqual([]);
  });
});

describe('idle life and marker', () => {
  it('fidgets now and then and stops when busy', () => {
    const life = new IdleLife(3);
    let moved = false;
    for (let i = 0; i < 60 * 20; i++) moved ||= life.update(1 / 60, false) !== IDLE_REST;
    expect(moved).toBe(true);
    expect(life.update(1 / 60, true)).toBe(IDLE_REST);
    for (const f of FIDGETS) expect(Math.abs(fidgetPose(f, 1).yaw)).toBeLessThan(1e-6);
  });
  it('draws a ring that fades out at the centre and edge', () => {
    expect(markerAlpha(0, 0)).toBe(0);
    expect(markerAlpha(0.78, 0.2)).toBeGreaterThan(0.9);
    expect(markerAlpha(1.05, 0)).toBe(0);
  });
});

describe('labels and hats in the layer', () => {
  const view: SnailView = {
    id: 'a',
    teamId: 't',
    teamIndex: 0,
    colour: 0xff0000,
    position: { x: 0, y: 0, z: 0 },
    facing: 0,
    health: 100,
    maxHealth: 100,
    alive: true,
    name: 'a',
    isActive: false,
  };
  const layer = (): SnailLayer =>
    new SnailLayer({ labelFactory: () => new THREE.Texture(), reducedMotion: true });

  it('drains a white chunk after a hit', () => {
    const l = layer();
    l.sync([view], 0.1);
    l.sync([{ ...view, health: 40 }], 0.1);
    const mesh = l.get('a')!;
    const chunk = (): number => mesh.barGroup.children[3]!.scale.x;
    expect(chunk()).toBeCloseTo(1);
    for (let i = 0; i < 30; i++) l.sync([{ ...view, health: 40 }], 0.1);
    expect(chunk()).toBeCloseTo(0.4);
    expect(mesh.healthFraction).toBeCloseTo(0.4);
  });

  it('wears the chosen hat, else a stable default', () => {
    const l = layer();
    l.sync([view]);
    const rig = l.get('a')!.rig;
    const first = rig.hatId;
    expect(HAT_IDS).toContain(first);
    l.setHatOf(() => 'crown');
    l.sync([view]);
    expect(rig.hatId).toBe('crown');
    l.setHatOf(null);
    l.sync([view]);
    expect(rig.hatId).toBe(first);
    l.dispose();
  });
});
