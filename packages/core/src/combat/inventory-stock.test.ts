import { describe, expect, it } from 'vitest';
import { initialInventory } from './inventory.js';

describe('initialInventory with extra stock', () => {
  it('adds uses only to weapons that start with two or more', () => {
    const inv = initialInventory(
      [
        { id: 'many', ammo: 2 },
        { id: 'one', ammo: 1 },
        { id: 'endless', ammo: 'infinite' },
      ],
      {},
      2,
    );
    expect(inv).toEqual({ many: 4, one: 1 });
  });
});
