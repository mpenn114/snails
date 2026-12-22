import type { Vec3 } from '@snails/core';
import type { Moment, SnailStats } from './tracker-types';

/** A blast farther than this (m) from every enemy is a miss worth mocking. */
export const BIG_MISS_METRES = 10;
/** A damaging blast farther than this (m) from the shooter is a long shot. */
export const LONG_SHOT_METRES = 25;
/** Enemy damage in a single turn that counts as a big hit. */
export const BIG_HIT_DAMAGE = 45;

interface Shot {
  snailId: string;
  weaponId: string;
  origin: Vec3 | null;
  enemy: number;
  own: number;
  friends: number;
  impact: Vec3 | null;
  kills: number;
}

/** Follows one turn's firing and judges it when the turn ends (hit, miss, self-own...). */
export class ShotJudge {
  private shot: Shot | null = null;

  constructor(
    private readonly stats: ReadonlyMap<string, SnailStats>,
    private readonly teamOf: (id: string) => string | null,
    private readonly positions: ReadonlyMap<string, Vec3>,
  ) {}

  /** Snail that fired this turn. */
  get shooter(): string | null {
    return this.shot?.snailId ?? null;
  }

  /** Weapon fired this turn. */
  get weaponId(): string | null {
    return this.shot?.weaponId ?? null;
  }

  /** Enemy snails killed by this turn's firing. */
  get turnKills(): number {
    return this.shot?.kills ?? 0;
  }

  /** A weapon was launched; true when it is the first of this turn (worth a callout). */
  fire(snailId: string, weaponId: string): boolean {
    if (this.shot?.snailId === snailId) return this.shot.weaponId !== weaponId;
    const origin = this.positions.get(snailId) ?? null;
    this.shot = {
      snailId,
      weaponId,
      origin: origin ? { ...origin } : null,
      enemy: 0,
      own: 0,
      friends: 0,
      impact: null,
      kills: 0,
    };
    const st = this.stats.get(snailId);
    if (st) st.shots += 1;
    return true;
  }

  /** A projectile exploded or fizzled. */
  impact(at: Vec3): void {
    if (this.shot) this.shot.impact = { ...at };
  }

  /** Attributed damage. */
  damage(sourceId: string, victimId: string, amount: number): void {
    const source = this.stats.get(sourceId);
    if (!source) return;
    const same = this.teamOf(victimId) === source.teamId;
    if (sourceId === victimId) source.selfDamage += amount;
    else if (same) source.friendlyDamage += amount;
    else source.damageDealt += amount;
    if (this.shot?.snailId !== sourceId) return;
    if (sourceId === victimId) this.shot.own += amount;
    else if (same) this.shot.friends += amount;
    else this.shot.enemy += amount;
  }

  /** Credits a kill to this turn's shot. */
  kill(killerId: string): void {
    if (this.shot?.snailId === killerId) this.shot.kills += 1;
  }

  /** Ends the turn: records the shot's statistics and returns its announcements. */
  finish(): Moment[] {
    const shot = this.shot;
    this.shot = null;
    const st = shot && this.stats.get(shot.snailId);
    if (!shot || !st) return [];
    st.bestShot = Math.max(st.bestShot, shot.enemy);
    st.worstSelfOwn = Math.max(st.worstSelfOwn, shot.own);
    const distance =
      shot.origin && shot.impact
        ? Math.hypot(shot.impact.x - shot.origin.x, shot.impact.z - shot.origin.z)
        : 0;
    const say = (situation: Extract<Moment, { type: 'announce' }>['situation']): Moment => ({
      type: 'announce',
      situation,
      snail: st.name,
      team: '',
    });
    if (shot.enemy > 0) {
      st.hits += 1;
      st.longestHit = Math.max(st.longestHit, distance);
      if (distance >= LONG_SHOT_METRES) return [say('longShot')];
      return shot.enemy >= BIG_HIT_DAMAGE ? [say('bigHit')] : [];
    }
    if (shot.own > 0) return [say('selfHit')];
    if (shot.friends > 0) return [say('friendlyFire')];
    return this.miss(shot, say);
  }

  private miss(shot: Shot, say: (s: 'miss' | 'bigMiss') => Moment): Moment[] {
    const impact = shot.impact;
    if (!impact) return [];
    const team = this.teamOf(shot.snailId);
    let nearest = Infinity;
    for (const [id, p] of this.positions) {
      if (this.teamOf(id) === team || (this.stats.get(id)?.deaths ?? 0) > 0) continue;
      nearest = Math.min(nearest, Math.hypot(p.x - impact.x, p.y - impact.y, p.z - impact.z));
    }
    return [
      { type: 'miss', position: impact },
      say(nearest >= BIG_MISS_METRES ? 'bigMiss' : 'miss'),
    ];
  }
}
