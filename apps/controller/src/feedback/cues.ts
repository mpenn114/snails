import { decodeEventBatch, decodeSnapshot } from '@snails/protocol';
import type { ServerMessage } from '@snails/protocol';

/** A feedback cue. `own` marks cues that concern this player (haptics fire only for those). */
export interface Cue {
  kind:
    | 'turnStart'
    | 'fire'
    | 'damage'
    | 'explosion'
    | 'tick'
    | 'select'
    | 'click'
    | 'crate'
    | 'research'
    | 'victory'
    | 'defeat';
  /** Seconds left, for countdown ticks. */
  seconds?: number;
  own: boolean;
}

/** Tunables for the planner. */
export interface CuePlannerOptions {
  /** Explosions closer than this (metres) to one of my snails count as "near me". */
  nearRadius?: number;
  /** Turn clock ticks start below this many ms remaining. */
  tickBelowMs?: number;
}

/** Stateful, pure mapper from server messages to cues. */
export interface CuePlanner {
  /** Returns the cues that `msg` triggers (possibly none). */
  plan(msg: ServerMessage): Cue[];
}

interface Pos {
  x: number;
  y: number;
  z: number;
}

/** What the event mapping needs to know about this player. */
interface Mine {
  myTeam: string | null;
  mySnails: ReadonlySet<string>;
  nearMe: (p: Pos, radius: number) => boolean;
}

/** Cues for one simulation event. */
function eventCues(e: ReturnType<typeof decodeEventBatch>[number], me: Mine): Cue[] {
  switch (e.type) {
    case 'projectileFired':
      return [{ kind: 'fire', own: me.mySnails.has(e.snailId) }];
    case 'explosion':
      return [{ kind: 'explosion', own: me.nearMe(e.position, e.radius) }];
    case 'snailDamaged':
      return me.mySnails.has(e.snailId) ? [{ kind: 'damage', own: true }] : [];
    case 'crateCollected':
      return me.mySnails.has(e.snailId) ? [{ kind: 'crate', own: true }] : [];
    case 'researchCompleted':
      return e.teamId === me.myTeam ? [{ kind: 'research', own: true }] : [];
    case 'matchEnded':
      if (e.status !== 'won' || me.myTeam === null) return [];
      return [{ kind: e.winnerTeamId === me.myTeam ? 'victory' : 'defeat', own: true }];
    default:
      return [];
  }
}

/** Creates a planner for `playerId` (needs lobbyState for my team and matchStarted for my snails). */
export function createCuePlanner(
  playerId: string | null,
  opts: CuePlannerOptions = {},
): CuePlanner {
  const near = opts.nearRadius ?? 6;
  const tickBelow = opts.tickBelowMs ?? 5000;
  let myTeam: string | null = null;
  let activeTeam: string | null = null;
  let mySnails = new Set<string>();
  let positions = new Map<string, Pos>();
  let lastTickSec = Infinity;

  const nearMe = (p: Pos, radius: number): boolean =>
    [...mySnails].some((id) => {
      const s = positions.get(id);
      return s !== undefined && Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) <= near + radius;
    });

  const plan = (msg: ServerMessage): Cue[] => {
    switch (msg.type) {
      case 'lobbyState':
        myTeam = msg.players.find((p) => p.id === playerId)?.teamId ?? null;
        return [];
      case 'matchStarted': {
        const t = msg.teams.find((x) => x.id === myTeam);
        mySnails = new Set(t?.snails.map((s) => s.id));
        return [];
      }
      case 'snapshot':
        positions = new Map(decodeSnapshot(msg).snails.map((s) => [s.id, s.position]));
        return [];
      case 'turnStart':
        activeTeam = msg.teamId;
        lastTickSec = Infinity;
        return msg.teamId === myTeam ? [{ kind: 'turnStart', own: true }] : [];
      case 'turnTimer': {
        if (msg.remainingMs >= tickBelow || msg.remainingMs <= 0) return [];
        const sec = Math.ceil(msg.remainingMs / 1000);
        if (sec >= lastTickSec) return [];
        lastTickSec = sec;
        const own = activeTeam !== null && activeTeam === myTeam;
        return [{ kind: 'tick', own, seconds: sec }];
      }
      case 'eventBatch':
        return decodeEventBatch(msg).flatMap((e) => eventCues(e, { myTeam, mySnails, nearMe }));
      default:
        return [];
    }
  };
  return { plan };
}
