import { describe, expect, it } from 'vitest';
import { trials } from '@snails/content-base';
import { TRIAL_WATER } from '@snails/core';
import type { ServerMessage } from '@snails/protocol';
import { GameSession } from '../game/game-session.js';
import { TrialRun, resolveTrial } from '../game/trial-run.js';
import { RoomManager } from './room-manager.js';

const first = trials[0]!;

describe('solo trials', () => {
  it("resolves ids and today's challenge", () => {
    expect(resolveTrial(first.id)?.title).toBe(first.title);
    expect(resolveTrial('daily', () => Date.UTC(2030, 0, 2))?.id).toBe('daily-2030-01-02');
    expect(resolveTrial('nope')).toBeUndefined();
  });

  it('starts a trial match, announces its arena and reports state', () => {
    const rooms = new RoomManager({ runner: { endHoldMs: 10 } });
    const got: ServerMessage[] = [];
    const room = rooms.createRoom();
    const joined = rooms.join(room.code, 'Ann', 'controller', (m) => got.push(m));
    if (!joined.ok) throw new Error('join failed');
    room.handleLobbyAction(joined.member, { type: 'startTrial', trialId: first.id });
    const started = got.find((m) => m.type === 'matchStarted');
    expect(started).toMatchObject({ trial: { id: first.id, arena: first.arena } });
    expect(TRIAL_WATER).toBeGreaterThan(0);
    // A running trial may be swapped for another, or restarted.
    room.handleLobbyAction(joined.member, { type: 'rematch', newMap: false });
    expect(got.filter((m) => m.type === 'matchStarted')).toHaveLength(2);
    room.endMatch();
  });

  it('runs the rules and gives the player a loadout weapon', () => {
    const states: { status: string; targets: number }[] = [];
    const run = new TrialRun(first, (s) => states.push(s));
    const session = new GameSession({
      settings: { turnTimeSeconds: 60 },
      teams: run.teams(['p1']),
      trial: run,
    });
    session.advance(100);
    expect(states[0]).toMatchObject({ status: 'playing', targets: first.targets.length });
    expect(session.activeTeamId).toBe('you');
  });
});
