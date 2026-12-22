import { describe, expect, it } from 'vitest';
import type { ControllerClient } from '../net/client';
import { retreatMs, trackRetreat } from './retreat';

function fakeClient(): { client: ControllerClient; emit(type: string, m: unknown): void } {
  const handlers = new Map<string, (m: unknown) => void>();
  const client = {
    on: (type: string, fn: (m: unknown) => void) => {
      handlers.set(type, fn);
      return () => handlers.delete(type);
    },
  } as unknown as ControllerClient;
  return { client, emit: (type, m) => handlers.get(type)?.(m) };
}

const phase = (to: string): unknown => ({
  events: [{ type: 'phaseChanged', from: 'resolve', to }],
});

describe('retreat window', () => {
  it('lasts 3 s, longer with a move-budget tech', () => {
    expect(retreatMs([])).toBe(3000);
    expect(retreatMs(['lubricated-foot'])).toBe(6000);
  });

  it('opens on the retreat phase, counts down and closes on the next phase', () => {
    let t = 1000;
    const { client, emit } = fakeClient();
    const r = trackRetreat(client, () => t);
    emit('eventBatch', phase('retreat'));
    expect(r.active()).toBe(true);
    t += 1200;
    expect(r.remaining()).toBe(1800);
    emit('eventBatch', phase('settle'));
    expect(r.active()).toBe(false);
    expect(r.remaining()).toBe(0);
    r.dispose();
  });
});
