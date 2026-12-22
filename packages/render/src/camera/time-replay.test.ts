import { describe, expect, it } from 'vitest';
import { SdfGrid } from '@snails/core';
import type { GameSnapshot, SimEvent } from '@snails/core';
import { ReplayRecorder } from './replay.js';
import { TerrainRewind } from './terrain-rewind.js';
import { MAX_LAG, TimeWarp } from './time-warp.js';

describe('TimeWarp', () => {
  it('freezes, then pays the lost time back', () => {
    const w = new TimeWarp();
    w.freeze(0.1);
    expect(w.advance(0.05)).toBe(0);
    expect(w.advance(0.05)).toBe(0);
    let played = 0;
    for (let i = 0; i < 40; i++) played += w.advance(0.05);
    expect(played).toBeCloseTo(2.1);
    expect(w.lag).toBeCloseTo(0);
  });

  it('never falls further behind than the limit', () => {
    const w = new TimeWarp();
    w.slow(0.1, 10);
    for (let i = 0; i < 200; i++) w.advance(0.05);
    expect(w.lag).toBeLessThanOrEqual(MAX_LAG);
  });
});

describe('TerrainRewind', () => {
  it('shows the old ground and puts the new one back', () => {
    const g = new SdfGrid(8, 8, 8, 1, 1, 8);
    const r = new TerrainRewind(g);
    r.capture();
    g.set(2, 2, 2, -0.5);
    expect(r.rewind()).toBe(true);
    expect(g.get(2, 2, 2)).toBe(1);
    r.restore();
    expect(g.get(2, 2, 2)).toBe(-0.5);
  });
});

const snap = (tick: number, x: number): GameSnapshot =>
  ({
    tick,
    teams: [{ id: 't', snails: [{ id: 'a', position: { x, y: 0, z: 0 } }] }],
    projectiles: [],
  }) as unknown as GameSnapshot;

function record(after: SimEvent[], blastX = 5): ReplayRecorder {
  const r = new ReplayRecorder();
  r.snapshot(snap(0, 0));
  r.events([{ type: 'projectileFired', snailId: 'a' }] as unknown as SimEvent[]);
  for (let t = 3; t <= 120; t += 3) r.snapshot(snap(t, 0));
  const blast = { type: 'explosion', position: { x: blastX, y: 0, z: 0 }, radius: 3 };
  r.events([blast, ...after] as unknown as SimEvent[]);
  return r;
}

const hit = (id: string) => ({ type: 'snailDamaged', snailId: id, amount: 10 }) as SimEvent;

describe('ReplayRecorder', () => {
  it('replays kills, drownings, multi-hits and long shots only', () => {
    expect(record([hit('b')]).judge()).toBeNull();
    expect(record([{ type: 'snailDied' } as SimEvent]).judge()?.reason).toBe('kill');
    expect(record([{ type: 'snailDrowned', snailId: 'a' } as SimEvent]).judge()?.reason).toBe(
      'drown',
    );
    expect(record([hit('b'), hit('c')]).judge()?.reason).toBe('multi');
    expect(record([hit('b')], 30).judge()?.reason).toBe('long');
  });

  it('plays the clip back once, delivering its events at the impact', () => {
    const r = record([{ type: 'snailDied' } as SimEvent]);
    const m = r.judge()!;
    const clip = r.clip(m)!;
    expect(clip.advance(10)).toEqual([]);
    expect(clip.advance(1000).map((e) => e.type)).toContain('explosion');
    expect(clip.done).toBe(true);
    expect(clip.getState().snapshot.tick).toBeGreaterThan(0);
  });
});
