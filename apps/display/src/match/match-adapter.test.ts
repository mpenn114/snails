import { describe, expect, it, vi } from 'vitest';
import { encodeEventBatch, encodeSnapshot } from '@snails/protocol';
import type { DecodedSnapshot, ServerMessage } from '@snails/protocol';
import { MatchAdapter } from './match-adapter';
import type { MatchStarted } from './match-adapter';
import type { HudModel } from './hud-model';

const terrain = {
  nx: 4,
  ny: 4,
  nz: 4,
  cellSize: 1,
  baseHeight: 1,
  hillAmplitude: 1,
  hillFrequency: 1,
  octaves: 1,
  caveDensity: 0,
  caveFrequency: 1,
  waterLevel: 0.5,
  islandFalloff: false,
};
const started = {
  type: 'matchStarted',
  seed: 5,
  terrain,
  settings: {},
  teams: [
    { id: 'a', name: 'Reds', colour: '#f00', snails: [{ id: 's1', name: 'Sid' }] },
    { id: 'b', name: 'Blues', colour: '#00f', snails: [{ id: 's2', name: 'Sal' }] },
  ],
} as unknown as MatchStarted;

const snap: DecodedSnapshot = {
  tick: 7,
  wind: { strength: 0, direction: 0 },
  turn: {
    activeTeamId: 'a',
    activeSnailId: 's1',
    phase: 'action',
    timeRemaining: 12.3,
    turnNumber: 2,
  },
  snails: ['s1', 's2'].map((id, i) => ({
    id,
    position: { x: i, y: 1, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    facing: 0,
    health: id === 's2' ? 50 : 100,
    state: 'grounded' as const,
    aim: { angle: 0, power: 0 },
  })),
  projectiles: [],
  statuses: [],
  areas: [],
  scheduled: [],
  crates: [],
};

function setup() {
  const renderer = {
    init: vi.fn(),
    pushSnapshot: vi.fn(),
    handleEvents: vi.fn(),
    applyTerrainHistory: vi.fn(),
    setResearchTeams: vi.fn(),
  };
  const reveals: unknown[] = [];
  const aim = { set: vi.fn() };
  const huds: HudModel[] = [];
  const visible: boolean[] = [];
  const a = new MatchAdapter({
    renderer,
    aim,
    buildInit: () => ({ grid: {} as never, waterLevel: 0.5 }),
    onHud: (h) => huds.push(h),
    onMatchVisible: (v) => visible.push(v),
    onResearchRevealed: (r) => reveals.push(r),
  });
  return { a, renderer, aim, huds, visible, reveals };
}

describe('MatchAdapter', () => {
  it('ignores snapshots before matchStarted', () => {
    const t = setup();
    t.a.handle(encodeSnapshot(snap));
    expect(t.renderer.pushSnapshot).not.toHaveBeenCalled();
  });

  it('inits on matchStarted and supports late join snapshots', () => {
    const t = setup();
    t.a.handle(started);
    t.a.handle(encodeSnapshot(snap));
    expect(t.renderer.init).toHaveBeenCalledTimes(1);
    expect(t.visible).toEqual([true]);
    const pushed = t.renderer.pushSnapshot.mock.calls[0]![0];
    expect(pushed.teams[0].snails[0].name).toBe('Sid');
    const hud = t.huds.at(-1)!;
    expect(hud.turnTeam).toBe('Reds');
    expect(hud.turnSnail).toBe('Sid');
    expect(hud.timerSeconds).toBe(13);
    expect(hud.bars[1]!.fraction).toBe(0.5);
  });

  it('feeds research state from snapshots (late join) and reveals only on live events', () => {
    const t = setup();
    t.a.handle(started);
    const teams = [{ id: 'a', researching: true, researched: ['iron-plating'] }];
    t.a.handle(encodeSnapshot({ ...snap, teams }));
    expect(t.renderer.setResearchTeams).toHaveBeenLastCalledWith(teams);
    expect(t.reveals).toEqual([]);
    const batch = encodeEventBatch(9, [
      { type: 'researchCompleted', teamId: 'a', techId: 'iron-plating' },
    ] as never);
    t.a.handle(batch);
    expect(t.reveals).toHaveLength(1);
  });

  it('applies terrain history silently (not as live events)', () => {
    const t = setup();
    t.a.handle(started);
    const carve = {
      type: 'terrainCarved',
      centre: { x: 1, y: 2, z: 3 },
      radius: 2,
      chunks: [1, 4],
    };
    const batch = encodeEventBatch(8, [carve] as never);
    t.a.handle({ type: 'terrainHistory', tick: 8, events: batch.events });
    expect(t.renderer.applyTerrainHistory).toHaveBeenCalledWith([carve]);
    expect(t.renderer.handleEvents).not.toHaveBeenCalled();
  });

  it('timer, aim and events', () => {
    const t = setup();
    t.a.handle(started);
    t.a.handle(encodeSnapshot(snap));
    t.a.handle({ type: 'turnTimer', remainingMs: 4000 });
    expect(t.huds.at(-1)!.timerSeconds).toBe(4);
    const preview = {
      type: 'aimPreview' as const,
      snailId: 's1',
      weaponId: 'w',
      launch: { minSpeed: 1, maxSpeed: 2, gravityScale: 1, windScale: 1, projectileRadius: 0.2 },
      angle: 0.5,
      power: 0.4,
    };
    t.a.handle(preview);
    // Without the tech nobody, the TV included, is shown where a shot goes.
    expect(t.aim.set).toHaveBeenLastCalledWith(null);
    const optics = [{ id: 'a', researched: ['eye-stalk-optics'] }];
    t.a.handle(encodeSnapshot({ ...snap, teams: optics }));
    t.a.handle({ ...preview, power: 0.4 });
    expect(t.aim.set).toHaveBeenLastCalledWith(
      expect.objectContaining({ power: 0.4, maxLength: 12 }),
    );
    const ev = { type: 'windChanged', strength: 1, direction: 2 } as const;
    t.a.handle(encodeEventBatch(8, [ev]));
    expect(t.renderer.handleEvents).toHaveBeenCalledWith([ev]);
  });

  it('announces sudden death on the HUD until the match ends', () => {
    const t = setup();
    t.a.handle(started);
    t.a.handle(encodeSnapshot(snap));
    expect(t.huds.at(-1)!.notice).toBeNull();
    t.a.handle(encodeEventBatch(5, [{ type: 'suddenDeathStarted', round: 20, kind: 'both' }]));
    expect(t.huds.at(-1)!.notice).toMatch(/Sudden death.*water.*health/);
    t.a.handle(encodeSnapshot(snap));
    expect(t.huds.at(-1)!.notice).toMatch(/Sudden death/);
    t.a.handle({ type: 'lobbyState', phase: 'lobby' } as ServerMessage);
    t.a.handle(started);
    t.a.handle(encodeSnapshot(snap));
    expect(t.huds.at(-1)!.notice).toBeNull();
  });

  it('shows the winner then returns to lobby', () => {
    const t = setup();
    t.a.handle(started);
    t.a.handle(encodeSnapshot(snap));
    t.a.handle(encodeEventBatch(9, [{ type: 'matchEnded', status: 'won', winnerTeamId: 'b' }]));
    expect(t.huds.at(-1)!.winner).toEqual({ name: 'Blues', colour: '#00f' });
    t.a.handle({ type: 'lobbyState', phase: 'match' } as ServerMessage);
    expect(t.visible).toEqual([true]);
    expect(t.a.active).toBe(true);
    t.a.handle({ type: 'lobbyState', phase: 'lobby' } as ServerMessage);
    expect(t.visible).toEqual([true, false]);
    expect(t.a.active).toBe(false);
    t.a.handle(encodeSnapshot(snap));
    expect(t.renderer.pushSnapshot).toHaveBeenCalledTimes(1);
  });
});
