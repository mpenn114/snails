import { describe, expect, it } from 'vitest';
import { buildTeams } from '../game/match-runner.js';
import type { Member } from './room.js';
import { Room } from './room.js';

const member = (): Member => ({
  id: 'p1',
  token: 't1',
  name: 'Ann',
  role: 'controller',
  teamId: 'A',
  teamIds: ['A'],
  colour: null,
  ready: false,
  connected: true,
  send: () => {},
});

describe('team hats', () => {
  it('stores, shows and clears the chosen hat', () => {
    const room = new Room('ABCD');
    const m = member();
    room.add(m);
    room.handleLobbyAction(m, { type: 'setHat', hat: 'crown' });
    expect(room.lobbyState()).toMatchObject({ players: [{ hat: 'crown' }] });
    expect(buildTeams([m])[0]?.hat).toBe('crown');
    room.handleLobbyAction(m, { type: 'setHat', hat: null });
    expect(buildTeams([m])[0]?.hat).toBeUndefined();
  });

  it('gives each CPU character its own hat', () => {
    const room = new Room('ABCD');
    const m = member();
    room.add(m);
    room.handleLobbyAction(m, { type: 'addCpu', difficulty: 'rookie', personality: 'aggressive' });
    const cpu = buildTeams([m], room.cpuTeams).find((t) => t.id.startsWith('cpu'));
    expect(cpu?.hat).toBe('viking');
  });
});
