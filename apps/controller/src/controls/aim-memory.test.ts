import { describe, expect, it } from 'vitest';
import type { ControllerClient } from '../net/client';
import { mountAimMemory } from './aim-memory';
import { createAimStore } from './aim-store';

describe('aim memory', () => {
  it('restores the last fired aim for the same snail and weapon only', () => {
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
    store.setAim(0.5, 0.8);
    handlers.get('eventBatch')?.({ events: [{ type: 'projectileFired', snailId: 'A:0' }] });
    turn('A:1');
    expect(store.state.aim).toBeNull();
    turn('A:0');
    expect(store.state.aim).toEqual({ angle: 0.5, power: 0.8 });
    store.setAim(1, 0.2);
    store.setWeapon('salt');
    store.setWeapon('rock');
    expect(store.state.aim).toEqual({ angle: 1, power: 0.2 });
  });
});
