import { describe, expect, it } from 'vitest';
import { hideCrowdingSnail } from './snail-clearance';

describe('crowding snail', () => {
  it('hides the active snail only while the camera is inside its space', () => {
    const group = { position: { x: 0, y: 0, z: 0 }, visible: true };
    const layer = { get: (id: string) => (id === 'a' ? { group } : undefined) };
    hideCrowdingSnail(layer, { x: 0.5, y: 1, z: 0 }, 'a');
    expect(group.visible).toBe(false);
    hideCrowdingSnail(layer, { x: 6, y: 3, z: 0 }, 'a');
    expect(group.visible).toBe(true);
  });

  it('leaves a snail hidden by someone else alone', () => {
    const group = { position: { x: 0, y: 0, z: 0 }, visible: false };
    hideCrowdingSnail({ get: () => ({ group }) }, { x: 9, y: 9, z: 9 }, 'a');
    expect(group.visible).toBe(false);
  });
});
