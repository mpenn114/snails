import { describe, expect, it } from 'vitest';
import { RoomManager } from './room-manager.js';
import type { ServerMessage } from '@snails/protocol';

function setup() {
  const rooms = new RoomManager({ runner: { setTimeout: () => 0, clearTimeout: () => {} } });
  const room = rooms.createRoom();
  const inbox: ServerMessage[][] = [];
  const join = (role: 'controller' | 'display') => {
    const got: ServerMessage[] = [];
    inbox.push(got);
    const r = rooms.join(room.code, 'x', role, (m) => got.push(m));
    if (!r.ok) throw new Error(r.code);
    return { member: r.member, got };
  };
  const tv = join('display');
  const a = join('controller');
  const b = join('controller');
  for (const p of [a, b]) room.handleLobbyAction(p.member, { type: 'setReady', ready: true });
  room.handleLobbyAction(a.member, { type: 'startMatch', settings: room.settings });
  return { room, tv, a, b };
}

const starts = (got: ServerMessage[]): number =>
  got.filter((m) => m.type === 'matchStarted').length;

describe('rematch and back to lobby', () => {
  it('lets the host and the TV rematch, with a new seed only for a new map', () => {
    const { room, tv, a } = setup();
    const seed = room.settings.seed;
    room.handleLobbyAction(a.member, { type: 'rematch', newMap: false });
    expect(starts(tv.got)).toBe(2);
    expect(room.settings.seed).toBe(seed);
    room.handleLobbyAction(tv.member, { type: 'rematch', newMap: true });
    expect(starts(tv.got)).toBe(3);
    expect(room.settings.seed).not.toBe(seed);
    expect(room.phase).toBe('playing');
    room.match?.stop();
  });

  it('refuses other players and returns to the lobby on request', () => {
    const { room, a, b } = setup();
    room.handleLobbyAction(b.member, { type: 'toLobby' });
    expect(b.got.at(-1)).toMatchObject({ type: 'error', code: 'not_host' });
    room.handleLobbyAction(a.member, { type: 'toLobby' });
    expect(room.phase).toBe('lobby');
  });

  it('frees a slot at once on leaveRoom', () => {
    const { room, b } = setup();
    room.handleLobbyAction(b.member, { type: 'leaveRoom' });
    expect(room.controllerCount()).toBe(1);
    room.match?.stop();
  });
});
