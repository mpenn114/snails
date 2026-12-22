import { describe, expect, it } from 'vitest';
import type { SimEvent } from '@snails/core';
import { snailVoices, type VoiceScene } from './snail-voices';

const ev = (e: unknown): SimEvent => e as SimEvent;
const at = (x: number) => ({ x, y: 0, z: 0 });
const scene: VoiceScene = {
  positions: new Map([
    ['a', at(0)],
    ['b', at(2)],
    ['c', at(40)],
  ]),
  activeSnail: 'c',
  rand: () => 0.9,
};

describe('snail voices', () => {
  it('cries, winces, shrieks and gloats, one line per snail', () => {
    const out = snailVoices(
      [
        ev({ type: 'explosion', position: at(0), radius: 2 }),
        ev({ type: 'snailDamaged', snailId: 'a', remaining: 0 }),
        ev({ type: 'snailDied', snailId: 'a' }),
      ],
      scene,
    );
    expect(out.map((c) => [c.snailId, c.mood])).toEqual([
      ['a', 'die'],
      ['b', 'scared'],
      ['c', 'cheer'],
    ]);
  });
  it('speaks on turn start and limits lines per batch', () => {
    expect(snailVoices([ev({ type: 'turnStarted', snailId: 'a' })], scene)[0]).toMatchObject({
      mood: 'select',
    });
    const many = ['a', 'b', 'c', 'd', 'e'].map((snailId) =>
      ev({ type: 'snailDamaged', snailId, remaining: 5 }),
    );
    expect(snailVoices(many, scene)).toHaveLength(3);
  });
});
