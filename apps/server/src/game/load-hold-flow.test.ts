import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { FastifyInstance } from 'fastify';
import { PROTOCOL_VERSION } from '@snails/protocol';
import { buildServer } from '../app.js';
import { RoomManager } from '../rooms/room-manager.js';

type Msg = Record<string, unknown> & { type: string };

class Client {
  readonly msgs: Msg[] = [];
  private waiters: (() => void)[] = [];
  private constructor(readonly ws: WebSocket) {
    ws.on('message', (d) => {
      this.msgs.push(JSON.parse(String(d)) as Msg);
      this.waiters.splice(0).forEach((w) => w());
    });
  }
  static async open(url: string): Promise<Client> {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => ws.once('open', res).once('error', rej));
    return new Client(ws);
  }
  send(m: object): void {
    this.ws.send(JSON.stringify(m));
  }
  count(type: string): number {
    return this.msgs.filter((m) => m.type === type).length;
  }
  async next(pred: (m: Msg) => boolean): Promise<Msg> {
    for (;;) {
      const hit = this.msgs.find(pred);
      if (hit) return hit;
      await new Promise<void>((r) => this.waiters.push(r));
    }
  }
}

let app: FastifyInstance | undefined;
const clients: Client[] = [];
afterEach(async () => {
  for (const c of clients.splice(0)) c.ws.close();
  await app?.close();
  app = undefined;
});

const hello = (role: string, name: string, roomCode?: string): object => ({
  type: 'hello',
  role,
  name,
  protocolVersion: PROTOCOL_VERSION,
  ...(roomCode ? { roomCode } : {}),
});
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const CAP_MS = 1500;

/** A real server with the load hold on, a TV and two phones. */
async function lobby() {
  const rooms = new RoomManager({ runner: { loadHoldMs: CAP_MS } });
  app = await buildServer({ rooms, staticDir: '/nonexistent', displayDir: '/nonexistent' });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const addr = app.server.address();
  const url = `ws://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}/ws`;
  const join = async (role: string, name: string, code?: string): Promise<Client> => {
    const c = await Client.open(url);
    clients.push(c);
    c.send(hello(role, name, code));
    await c.next((m) => m.type === 'welcome');
    return c;
  };
  const tv = await join('display', 'TV');
  const code = (await tv.next((m) => m.type === 'welcome'))['roomCode'] as string;
  const ann = await join('controller', 'Ann', code);
  const bob = await join('controller', 'Bob', code);
  return { tv, ann, bob };
}

async function start(phones: Client[], host: Client, tv: Client): Promise<void> {
  phones.forEach((p, i) => p.send({ type: 'setTeam', teamId: ['red', 'blue'][i] }));
  phones.forEach((p) => p.send({ type: 'setReady', ready: true }));
  await tv.next(
    (m) =>
      m.type === 'lobbyState' &&
      (m['players'] as { ready: boolean }[]).filter((p) => p.ready).length === phones.length,
  );
  host.send({ type: 'startMatch', settings: { seed: 7, snailsPerTeam: 1 } });
  await tv.next((m) => m.type === 'matchStarted');
}

describe('first turn waits for loading', () => {
  it('starts as soon as the TV and phones report', async () => {
    const { tv, ann, bob } = await lobby();
    await start([ann, bob], ann, tv);
    await sleep(200);
    expect(tv.count('turnStart')).toBe(0);
    const since = Date.now();
    for (const c of [tv, ann, bob]) c.send({ type: 'loaded' });
    await tv.next((m) => m.type === 'turnStart');
    expect(Date.now() - since).toBeLessThan(CAP_MS / 2);
  });

  it('starts at the cap when nobody ever reports', async () => {
    const { tv, ann, bob } = await lobby();
    await start([ann, bob], ann, tv);
    const since = Date.now();
    await ann.next((m) => m.type === 'turnStart');
    expect(Date.now() - since).toBeGreaterThan(CAP_MS / 2);
  });

  it('does not wait for a phone that drops while loading', async () => {
    const { tv, ann, bob } = await lobby();
    await start([ann, bob], ann, tv);
    const since = Date.now();
    tv.send({ type: 'loaded' });
    ann.ws.close();
    bob.ws.close();
    await tv.next((m) => m.type === 'turnStart');
    expect(Date.now() - since).toBeLessThan(CAP_MS / 2);
  });

  it('works for one player against the computer, and waits again on a rematch', async () => {
    const { tv, ann, bob } = await lobby();
    bob.send({ type: 'leaveRoom' });
    ann.send({ type: 'addCpu', difficulty: 'rookie', personality: 'cautious' });
    await start([ann], ann, tv);
    for (const c of [tv, ann]) c.send({ type: 'loaded' });
    await tv.next((m) => m.type === 'turnStart');

    const turns = tv.count('turnStart');
    ann.send({ type: 'rematch', newMap: false });
    while (tv.count('matchStarted') < 2) await sleep(20);
    await sleep(200);
    expect(tv.count('turnStart')).toBe(turns);
    for (const c of [tv, ann]) c.send({ type: 'loaded' });
    while (tv.count('turnStart') === turns) await sleep(20);
  });
});
