import { technologies } from '@snails/content-base';
import { TURN_PHASES } from '@snails/protocol';
import type { ControllerClient } from '../net/client';

/** Core's retreat window in seconds before tech bonuses. */
export const RETREAT_SECONDS = 3;

/** Retreat length in ms for a team that completed `researched` (move-budget techs extend it). */
export function retreatMs(researched: readonly string[]): number {
  let seconds = RETREAT_SECONDS;
  for (const t of technologies) {
    if (!researched.includes(t.id)) continue;
    for (const e of t.effects ?? []) {
      if (e.type === 'modifyStat' && e.stat === 'moveBudgetSeconds' && e.op === 'add') {
        seconds += e.value;
      }
    }
  }
  return seconds * 1000;
}

/** The retreat window as this phone sees it: open after a shot, closed by any other phase. */
export interface Retreat {
  active(): boolean;
  /** Milliseconds left of the window (0 when closed). */
  remaining(): number;
  /** Full length of the current window in ms. */
  total(): number;
  /** Calls `fn` when the window opens or closes. */
  onChange(fn: () => void): void;
  dispose(): void;
}

/** Follows `phaseChanged` events (and snapshots, for reconnects) to track the retreat window. */
export function trackRetreat(
  client: ControllerClient,
  now: () => number = () => Date.now(),
): Retreat {
  const researched = new Map<string, readonly string[]>();
  let team: string | null = null;
  let endsAt: number | null = null;
  let total = retreatMs([]);
  let listener = (): void => {};
  const set = (on: boolean): void => {
    if (on === (endsAt !== null)) return;
    total = retreatMs((team && researched.get(team)) || []);
    endsAt = on ? now() + total : null;
    listener();
  };
  const offs = [
    client.on('turnStart', (m) => {
      team = m.teamId;
      set(false);
    }),
    client.on('eventBatch', (m) => {
      for (const e of m.events) if (e.type === 'phaseChanged') set(e.to === 'retreat');
    }),
    client.on('snapshot', (s) => {
      team = s.turn[0];
      for (const t of s.teams ?? []) researched.set(t.id, t.researched ?? []);
      set(TURN_PHASES[s.turn[2]] === 'retreat');
    }),
  ];
  return {
    active: () => endsAt !== null,
    remaining: () => (endsAt === null ? 0 : Math.max(0, endsAt - now())),
    total: () => total,
    onChange: (fn) => {
      listener = fn;
    },
    dispose: () => offs.forEach((off) => off()),
  };
}
