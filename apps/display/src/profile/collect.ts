import { decodeEventBatch, decodeSnapshot, type ServerMessage } from '@snails/protocol';
import type { SimEvent } from '@snails/core';
import { WireSnapshotMapper } from '@snails/render';
import { MatchTracker } from '../hud/tracker';
import { emptyTally, type MatchTally } from './model';

/** The match being watched. */
interface Watch {
  mapper: WireSnapshotMapper;
  tracker: MatchTracker;
  humans: ReadonlySet<string>;
  /** Snail id to team id. */
  team: ReadonlyMap<string, string>;
  weapons: Record<string, number>;
  drownings: number;
  ownDrownings: number;
  won: boolean;
  ended: boolean;
}

/** Turns the TV's server messages into a tally of what the people playing have done. */
export class Collector {
  private watch: Watch | null = null;
  private cpus = new Set<string>();

  /**
   * Feeds one message.
   * @returns the running tally when it may have changed
   */
  handle(m: ServerMessage): MatchTally | null {
    if (m.type === 'lobbyState') {
      this.cpus = new Set(m.players.filter((p) => p.cpu).flatMap((p) => p.teamIds));
      for (const p of m.players) if (p.cpu && p.teamId) this.cpus.add(p.teamId);
      if (m.phase === 'lobby') this.watch = null;
    } else if (m.type === 'matchStarted') this.start(m);
    else if (this.watch && m.type === 'snapshot') {
      this.watch.tracker.snapshot(this.watch.mapper.map(decodeSnapshot(m)));
    } else if (this.watch && !this.watch.ended && m.type === 'eventBatch') {
      this.events(this.watch, decodeEventBatch(m) as unknown as SimEvent[]);
      return this.tally(this.watch);
    }
    return null;
  }

  private start(m: Extract<ServerMessage, { type: 'matchStarted' }>): void {
    // Trials are scored by their stars, not as matches.
    if (m.trial) return void (this.watch = null);
    const teams = m.teams.map((t) => ({ id: t.id, name: t.name, colour: t.colour }));
    const snails = m.teams.flatMap((t) => t.snails.map((s) => ({ ...s, teamId: t.id })));
    this.watch = {
      mapper: new WireSnapshotMapper({
        seed: m.seed,
        teams: m.teams,
        terrain: m.terrain,
        initialMaxHealth: m.settings.startingHealth,
      }),
      tracker: new MatchTracker({ teams, snails }),
      humans: new Set(m.teams.map((t) => t.id).filter((id) => !this.cpus.has(id))),
      team: new Map(snails.map((s) => [s.id, s.teamId])),
      weapons: {},
      drownings: 0,
      ownDrownings: 0,
      won: false,
      ended: false,
    };
  }

  private events(w: Watch, events: SimEvent[]): void {
    w.tracker.events(events);
    const human = (snail: string): boolean => w.humans.has(w.team.get(snail) ?? '');
    let shooter: string | null = null;
    for (const e of events) {
      if (e.type === 'projectileFired' || e.type === 'meleeStruck') {
        shooter = e.snailId;
        if (human(e.snailId)) w.weapons[e.weaponId] = (w.weapons[e.weaponId] ?? 0) + 1;
      } else if (e.type === 'snailDrowned') {
        if (human(e.snailId)) w.ownDrownings++;
        else if (shooter === null || human(shooter)) w.drownings++;
      } else if (e.type === 'matchEnded' && e.status !== 'playing') {
        w.ended = true;
        w.won = e.status === 'won' && w.humans.has(e.winnerTeamId ?? '');
      }
    }
  }

  private tally(w: Watch): MatchTally {
    const t = { ...emptyTally(), won: w.won, ended: w.ended, weapons: w.weapons };
    for (const s of w.tracker.stats.values()) {
      if (!w.humans.has(s.teamId)) continue;
      t.damage += s.damageDealt;
      t.selfDamage += s.selfDamage;
      t.friendlyDamage += s.friendlyDamage;
      t.kills += s.kills;
      t.crates += s.crates;
      t.shots += s.shots;
      t.hits += s.hits;
      t.distance += s.distance;
      t.bestShot = Math.max(t.bestShot, s.bestShot);
      t.longestShot = Math.max(t.longestShot, s.longestHit);
    }
    t.drownings = w.drownings;
    t.ownDrownings = w.ownDrownings;
    return t;
  }
}
