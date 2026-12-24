import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '@snails/protocol';
import { RematchWatch } from './rematch-watch';

const at = (type: string, tick: number, events: { type: string }[] = []): ServerMessage =>
  ({ type, tick, events }) as unknown as ServerMessage;

describe('RematchWatch', () => {
  it('keeps the scene through play and a reconnect', () => {
    const w = new RematchWatch();
    const seen = [at('snapshot', 500), at('eventBatch', 498), at('terrainHistory', 900)];
    expect(seen.map((m) => w.isStale(m))).toEqual([false, false, false]);
    expect(w.isStale({ type: 'matchStarted' } as ServerMessage)).toBe(false);
  });

  it('notices a new match on a phone that slept through the end, once', () => {
    const w = new RematchWatch();
    w.isStale(at('snapshot', 9000));
    expect(w.isStale(at('terrainHistory', 3))).toBe(true);
    expect(w.isStale(at('snapshot', 6))).toBe(false);
  });

  it('does not rebuild a scene that was already built for the new match', () => {
    const w = new RematchWatch();
    w.isStale(at('snapshot', 9000));
    w.reset();
    expect(w.isStale(at('snapshot', 0))).toBe(false);
  });

  it('knows the message that ends a match', () => {
    const w = new RematchWatch();
    expect(w.ends(at('eventBatch', 5, [{ type: 'tick' }]))).toBe(false);
    expect(w.ends(at('eventBatch', 5, [{ type: 'matchEnded' }]))).toBe(true);
  });
});
