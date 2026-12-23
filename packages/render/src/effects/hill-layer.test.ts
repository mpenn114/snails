import { describe, expect, it } from 'vitest';
import { HillLayer } from './hill-layer.js';

describe('HillLayer', () => {
  it('is hidden without a zone and follows the zone when present', () => {
    const layer = new HillLayer();
    layer.sync(undefined);
    expect(layer.visible).toBe(false);
    layer.sync({ position: { x: 4, y: 2, z: 6 }, radius: 3, scores: {}, target: 30 });
    expect(layer.visible).toBe(true);
    expect(layer.group.children[0]?.position.x).toBe(4);
    expect(layer.group.children[0]?.scale.x).toBe(3);
    layer.sync({ position: { x: 9, y: 2, z: 6 }, radius: 3, scores: {}, target: 30 });
    expect(layer.group.children[0]?.position.x).toBe(9);
    layer.dispose();
  });
});

describe('HillLayer holder', () => {
  it('takes the colour of the only team inside and stays neutral otherwise', () => {
    const layer = new HillLayer();
    const hill = { position: { x: 4, y: 2, z: 6 }, radius: 3, scores: {}, target: 30 };
    const snail = { alive: true, position: { x: 4, y: 2, z: 6 } };
    const team = { colour: '#e53935', snails: [snail] } as never;
    const colourOf = (): string => {
      const mesh = layer.group.children[0] as unknown as {
        material: { color: { getHexString(): string } };
      };
      return mesh.material.color.getHexString();
    };
    layer.sync(hill, [team]);
    expect(colourOf()).toBe('e53935');
    layer.sync(hill, []);
    expect(colourOf()).toBe('ffd23f');
    layer.dispose();
  });
});
