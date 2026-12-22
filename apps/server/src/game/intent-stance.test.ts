import { describe, expect, it } from 'vitest';
import type { Snail } from '@snails/core';
import { decodeSnapshot, encodeSnapshot, parseClientMessage } from '@snails/protocol';
import { intentToCommand, RETREAT_INTENTS, type TurnIntent } from './intent.js';

const snail = { id: 'a:0' } as Snail;
const control = { direction: 0 as const, turn: 0, weaponId: 'w' };

describe('stance intents', () => {
  it('parse and map to core commands, also allowed during retreat', () => {
    const flip = parseClientMessage({ type: 'backflip' }) as TurnIntent;
    const shell = parseClientMessage({ type: 'shellRetreat' }) as TurnIntent;
    expect(intentToCommand(flip, snail, 'a', { ...control })).toMatchObject({
      type: 'move',
      backflip: true,
    });
    expect(intentToCommand(shell, snail, 'a', { ...control })).toEqual({
      type: 'shell',
      snailId: 'a:0',
    });
    expect(RETREAT_INTENTS.has(flip.type) && RETREAT_INTENTS.has(shell.type)).toBe(true);
  });

  it('carries shelled and hatchling snails through a snapshot', () => {
    const zero = { x: 0, y: 0, z: 0 };
    const state = {
      id: 'a:0',
      position: zero,
      velocity: zero,
      facing: 0,
      health: 20,
      state: 'grounded' as const,
      aim: { angle: 0, power: 0 },
      shelled: true,
      hatchling: true,
    };
    const wire = encodeSnapshot({
      tick: 1,
      wind: { strength: 0, direction: 0 },
      turn: {
        activeTeamId: 'a',
        activeSnailId: 'a:0',
        phase: 'action',
        timeRemaining: 1,
        turnNumber: 1,
      },
      snails: [state],
      projectiles: [],
      statuses: [],
      areas: [],
      scheduled: [],
      crates: [],
    });
    expect(decodeSnapshot(wire).snails[0]).toMatchObject({ shelled: true, hatchling: true });
  });
});
