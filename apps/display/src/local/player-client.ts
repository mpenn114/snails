import { PROTOCOL_VERSION, parseServerMessage } from '@snails/protocol';
import type { ClientMessage, ServerMessage } from '@snails/protocol';

/** A second, `controller` role connection the TV opens for a person playing on this computer. */
export interface LocalPlayer {
  readonly id: string;
  send(m: ClientMessage): void;
  /** Observes server messages; returns an unsubscribe function. */
  listen(fn: (m: ServerMessage) => void): () => void;
  /** Resolves with the next message passing `test` (rejects after a few seconds or on error). */
  next<T extends ServerMessage['type']>(
    type: T,
    test?: (m: Extract<ServerMessage, { type: T }>) => boolean,
  ): Promise<Extract<ServerMessage, { type: T }>>;
  /** Leaves the room (freeing the seat at once) and closes the socket. */
  leave(): void;
}

const TIMEOUT_MS = 8000;

/** Latest lobby state per socket, so `next` also sees what already arrived. */
function makePlayer(ws: WebSocket, id: string, listeners: Set<(m: ServerMessage) => void>) {
  let lobby: ServerMessage | null = null;
  listeners.add((m) => {
    if (m.type === 'lobbyState') lobby = m;
  });
  // Solo players have no screen of their own to load.
  listeners.add((m) => {
    if (m.type === 'matchStarted' && ws.readyState === 1)
      ws.send(JSON.stringify({ type: 'loaded' }));
  });
  const listen = (fn: (m: ServerMessage) => void): (() => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };
  const player: LocalPlayer = {
    id,
    listen,
    send: (m) => {
      if (ws.readyState === 1) ws.send(JSON.stringify(m));
    },
    next: (type, test = () => true) =>
      new Promise((resolve, reject) => {
        type M = Extract<ServerMessage, { type: typeof type }>;
        const hit = (m: ServerMessage | null): m is M => m?.type === type && test(m as M);
        if (hit(lobby)) return resolve(lobby);
        const timer = window.setTimeout(
          () => done(new Error('The server did not answer')),
          TIMEOUT_MS,
        );
        const off = listen((m) => {
          if (m.type === 'error') done(new Error(m.message));
          else if (hit(m)) done(undefined, m);
        });
        const done = (err?: Error, m?: M): void => {
          window.clearTimeout(timer);
          off();
          if (err) reject(err);
          else resolve(m as M);
        };
      }),
    leave: () => {
      player.send({ type: 'leaveRoom' });
      ws.close();
    },
  };
  return player;
}

/**
 * Joins `roomCode` as a controller.
 * @param url websocket URL
 * @param roomCode room to join
 * @param name player name
 */
export function joinLocalPlayer(url: string, roomCode: string, name: string): Promise<LocalPlayer> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const listeners = new Set<(m: ServerMessage) => void>();
    let player: LocalPlayer | null = null;
    ws.addEventListener('open', () =>
      ws.send(
        JSON.stringify({
          type: 'hello',
          role: 'controller',
          name,
          roomCode,
          protocolVersion: PROTOCOL_VERSION,
        }),
      ),
    );
    ws.addEventListener('message', (e) => {
      let m: ServerMessage;
      try {
        m = parseServerMessage(JSON.parse(String(e.data)));
      } catch {
        return;
      }
      if (m.type === 'welcome') {
        player = makePlayer(ws, m.playerId, listeners);
        resolve(player);
      } else if (m.type === 'error' && !player) reject(new Error(m.message));
      for (const fn of [...listeners]) fn(m);
    });
    ws.addEventListener('error', () => reject(new Error('Could not reach the server')));
    ws.addEventListener('close', () => reject(new Error('Connection closed')));
  });
}
