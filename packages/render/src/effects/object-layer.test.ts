import { describe, expect, it } from 'vitest';
import type { MapObject } from '@snails/core';
import { GadgetFx } from './gadget-fx.js';
import { ObjectLayer } from './object-layer.js';
import { OBJECT_MODELS } from './object-models.js';

const obj = (id: string, kind: MapObject['kind']): MapObject => ({
  id,
  kind,
  position: { x: 1, y: 2, z: 3 },
  velocityY: 0,
  ownerSnailId: '',
  weaponId: '',
});

describe('object layer', () => {
  it('builds a coloured, low-poly model for every kind', () => {
    for (const build of Object.values(OBJECT_MODELS)) {
      const geo = build();
      expect(geo.getAttribute('color').count).toBe(geo.getAttribute('position').count);
      expect(geo.getAttribute('position').count / 3).toBeLessThan(600);
    }
  });

  it('adds, places and removes views by id', () => {
    const layer = new ObjectLayer();
    layer.sync([obj('o1', 'barrel'), obj('o2', 'mine'), obj('o3', 'mushroom')]);
    expect(layer.size).toBe(3);
    layer.sync([obj('o2', 'mine')], 0.1);
    expect(layer.size).toBe(1);
    layer.dispose();
  });
});

describe('gadget fx', () => {
  it('plays and then clears flourishes for fill and pull events', () => {
    const fx = new GadgetFx();
    fx.handleEvents([{ type: 'snailsPulled', position: { x: 0, y: 0, z: 0 }, radius: 5 }]);
    expect(fx.size).toBe(1);
    for (let i = 0; i < 60; i++) fx.updater(0.05, null as never);
    expect(fx.size).toBe(0);
    fx.dispose();
  });
});
