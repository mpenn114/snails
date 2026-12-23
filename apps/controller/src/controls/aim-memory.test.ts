import { describe, expect, it } from 'vitest';
import type { ControllerClient } from '../net/client';
import { mountAimMemory, START_ANGLE, START_POWER } from './aim-memory';
import { createAimStore } from './aim-store';

describe('aim memory', () => {
  it('starts flat at the last power and only marks the last shot', () => {
    const handlers = new Map<string, (m: unknown) => void>();
    const client = {
      on: (t: string, fn: (m: unknown) => void) => {
        handlers.set(t, fn);
        return () => handlers.delete(t);
      },
    } as unknown as ControllerClient;
    const store = createAimStore();
    mountAimMemory(client, store);
    const turn = (snailId: string): void => {
      store.setMyTurn(false);
      handlers.get('turnStart')?.({ snailId });
      store.setMyTurn(true);
    };
    turn('A:0');
    store.setWeapon('rock');
    store.setAimMode(true);
    expect(store.state.aim).toEqual({ angle: START_ANGLE, power: START_POWER });
    store.setAim(0.5, 0.6);
    handlers.get('eventBatch')?.({ events: [{ type: 'projectileFired', snailId: 'A:0' }] });
    turn('A:1');
    expect(store.state.lastPower).toBeNull();
    store.setAimMode(true);
    // Flat again, at the power last used with the weapon.
    expect(store.state.aim).toEqual({ angle: START_ANGLE, power: 0.6 });
    turn('A:0');
    expect(store.state.lastPower).toBe(0.6);
    store.setAimMode(true);
    store.setAim(1, 0.2);
    store.setWeapon('salt');
    store.setAim(1, 0.9);
    store.setWeapon('rock');
    expect(store.state.aim).toEqual({ angle: 1, power: 0.2 });
  });
});
