import { describe, expect, it } from 'vitest';
import type { Snail } from '@snails/core';
import { ClientMessage } from '@snails/protocol';
import { intentToCommand } from './intent.js';

const snail = { id: 's1' } as Snail;
const control = { direction: 0 as const, turn: 0, weaponId: 'w' };

describe('aim facing', () => {
  it('is accepted on the wire and reaches the aim command', () => {
    const msg = ClientMessage.parse({ type: 'aim', angle: 0.2, power: 0.5, facing: -1.5 });
    expect(msg).toMatchObject({ facing: -1.5 });
    if (msg.type !== 'aim') throw new Error('not an aim');
    expect(intentToCommand(msg, snail, 't', { ...control })).toMatchObject({ facing: -1.5 });
  });

  it('is optional: without it the command keeps the facing', () => {
    const cmd = intentToCommand({ type: 'aim', angle: 0, power: 1 }, snail, 't', { ...control });
    expect(cmd).not.toHaveProperty('facing');
  });

  it('rejects a yaw that is not a finite turn', () => {
    const bad = { type: 'aim', angle: 0, power: 1, facing: 99 };
    expect(ClientMessage.safeParse(bad).success).toBe(false);
  });
});
