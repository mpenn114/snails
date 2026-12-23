import type { GameSnapshot, SimEvent } from '@snails/core';
import { interpolateSnapshots } from '../interpolation.js';
import type { RenderState, RenderStateSource } from '../render-loop.js';
import type { Point3 } from './camera-pose.js';

/** Why a shot earns a replay. */
export type ReplayReason = 'kill' | 'drown' | 'multi' | 'long';

/** A shot worth showing again. */
export interface ReplayMoment {
  reason: ReplayReason;
  /** Ticks bounding the clip and the moment of impact. */
  from: number;
  to: number;
  impactTick: number;
  impact: Point3;
  shooterId: string;
  origin: Point3;
}

/** Ticks shown before and after the impact. */
export const LEAD_TICKS = 48;
export const TAIL_TICKS = 27;
/** Horizontal metres from shooter to blast that count as a long shot. */
export const LONG_SHOT = 20;
/** Snapshot history kept, in ticks. */
const HISTORY_TICKS = 600;

interface Stamped {
  tick: number;
  events: readonly SimEvent[];
}

function findSnail(s: GameSnapshot, id: string): Point3 | null {
  for (const t of s.teams) {
    const n = t.snails.find((x) => x.id === id);
    if (n) return { ...n.position };
  }
  return null;
}

/** Records the last seconds of snapshots and events, and judges each shot. */
export class ReplayRecorder {
  private snaps: GameSnapshot[] = [];
  private log: Stamped[] = [];
  private shot: { tick: number; shooterId: string; origin: Point3 } | null = null;

  /** Records one snapshot. */
  snapshot(s: GameSnapshot): void {
    const last = this.snaps[this.snaps.length - 1];
    if (last && s.tick <= last.tick) return;
    this.snaps.push(s);
    while ((this.snaps[0] as GameSnapshot).tick < s.tick - HISTORY_TICKS) this.snaps.shift();
    this.log = this.log.filter((e) => e.tick >= s.tick - HISTORY_TICKS);
  }

  /** Tick of the newest snapshot. */
  get tick(): number {
    return this.snaps[this.snaps.length - 1]?.tick ?? 0;
  }

  /** True when the batch starts a new shot (a projectile or a melee blow). */
  static isShot(events: readonly SimEvent[]): boolean {
    return events.some((e) => e.type === 'projectileFired' || e.type === 'meleeStruck');
  }

  /** Records a live event batch. */
  events(events: readonly SimEvent[]): void {
    this.log.push({ tick: this.tick, events });
    for (const e of events) {
      if (e.type === 'turnStarted') this.shot = null;
      if (e.type !== 'projectileFired' && e.type !== 'meleeStruck') continue;
      const last = this.snaps[this.snaps.length - 1];
      const origin = last && findSnail(last, e.snailId);
      if (origin && !this.shot) this.shot = { tick: this.tick, shooterId: e.snailId, origin };
    }
  }

  /** The replay the current shot deserves once it has landed, or null. */
  judge(): ReplayMoment | null {
    const shot = this.shot;
    if (!shot) return null;
    let impact: { tick: number; at: Point3 } | null = null;
    const hurt = new Set<string>();
    let died = false;
    let drowned = false;
    for (const b of this.log) {
      if (b.tick < shot.tick) continue;
      for (const e of b.events) {
        if (e.type === 'explosion') impact = { tick: b.tick, at: { ...e.position } };
        else if (e.type === 'snailDamaged' && e.amount > 0) hurt.add(e.snailId);
        else if (e.type === 'snailDied') died = true;
        else if (e.type === 'snailDrowned') {
          drowned = true;
          impact ??= { tick: b.tick, at: this.positionAt(e.snailId, b.tick) ?? shot.origin };
        }
      }
    }
    if (!impact) return null;
    const far = Math.hypot(impact.at.x - shot.origin.x, impact.at.z - shot.origin.z) >= LONG_SHOT;
    const reason = drowned ? 'drown' : died ? 'kill' : hurt.size >= 2 ? 'multi' : null;
    const why: ReplayReason | null = reason ?? (far && hurt.size > 0 ? 'long' : null);
    if (!why) return null;
    return {
      reason: why,
      from: Math.max(shot.tick - 12, impact.tick - LEAD_TICKS),
      to: impact.tick + TAIL_TICKS,
      impactTick: impact.tick,
      impact: impact.at,
      shooterId: shot.shooterId,
      origin: shot.origin,
    };
  }

  private positionAt(id: string, tick: number): Point3 | null {
    const s = [...this.snaps].reverse().find((x) => x.tick <= tick);
    return s ? findSnail(s, id) : null;
  }

  /** A player for the moment's clip, or null when the history no longer covers it. */
  clip(m: ReplayMoment): ReplayClip | null {
    const snaps = this.snaps.filter((s) => s.tick >= m.from - 6 && s.tick <= m.to + 6);
    if (snaps.length < 2 || (snaps[0] as GameSnapshot).tick > m.impactTick) return null;
    const log = this.log.filter((e) => e.tick >= m.from && e.tick <= m.to);
    return new ReplayClip(snaps, log, m.from, m.to);
  }

  /** Forgets everything. */
  reset(): void {
    this.snaps = [];
    this.log = [];
    this.shot = null;
  }
}

/** Plays recorded snapshots and events at any speed; the caller advances the clock. */
export class ReplayClip implements RenderStateSource {
  private at: number;
  private nextEvent = 0;

  constructor(
    private readonly snaps: readonly GameSnapshot[],
    private readonly log: readonly Stamped[],
    from: number,
    private readonly to: number,
  ) {
    this.at = Math.max(from, (snaps[0] as GameSnapshot).tick);
  }

  /** Current tick. */
  get tick(): number {
    return this.at;
  }

  /** Whether the clip has played to the end. */
  get done(): boolean {
    return this.at >= this.to;
  }

  /** Advances by `ticks` and returns the events now due. */
  advance(ticks: number): SimEvent[] {
    this.at = Math.min(this.to, this.at + ticks);
    const due: SimEvent[] = [];
    while (
      this.nextEvent < this.log.length &&
      (this.log[this.nextEvent] as Stamped).tick <= this.at
    )
      due.push(...(this.log[this.nextEvent++] as Stamped).events);
    return due;
  }

  /** Interpolated state at the current tick. */
  getState(): RenderState {
    const i = this.snaps.findIndex((s) => s.tick >= this.at);
    const next = this.snaps[i < 0 ? this.snaps.length - 1 : i] as GameSnapshot;
    const prev = this.snaps[Math.max(0, i - 1)] ?? next;
    if (i <= 0 || next.tick === prev.tick) return { snapshot: next, alpha: 1 };
    const alpha = (this.at - prev.tick) / (next.tick - prev.tick);
    return { snapshot: interpolateSnapshots(prev, next, alpha), alpha };
  }
}
