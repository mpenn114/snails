import type { GameSnapshot, SimEvent, Vec3 } from '@snails/core';
import type { Moment, Roster, SnailStats } from './tracker-types';
import { ShotJudge } from './shot-judge';

/** Damage in one hit that counts as critical. */
export const CRITICAL_DAMAGE = 40;
/** Movement (m) per snapshot above which a snail was flung rather than crawling. */
const MAX_CRAWL_STEP = 1.5;

const emptyStats = (snailId: string, name: string, teamId: string): SnailStats => ({
  snailId,
  name,
  teamId,
  damageDealt: 0,
  damageTaken: 0,
  selfDamage: 0,
  friendlyDamage: 0,
  kills: 0,
  deaths: 0,
  drowned: 0,
  shots: 0,
  hits: 0,
  bestShot: 0,
  longestHit: 0,
  worstSelfOwn: 0,
  distance: 0,
  crates: 0,
  healed: 0,
});

/**
 * Pure event-stream accountant: keeps match statistics and turns events into presentation
 * moments. Feed `snapshot` for positions and health, `events` for everything else.
 */
export class MatchTracker {
  readonly stats = new Map<string, SnailStats>();
  private readonly positions = new Map<string, Vec3>();
  private readonly lastSource = new Map<string, { id: string; weaponId: string | null }>();
  private readonly teamHealth = new Map<string, number>();
  private readonly lastStanding = new Set<string>();
  private readonly judge: ShotJudge;
  private activeSnail: string | null = null;
  private bloodDrawn = false;
  private drownedNow = new Set<string>();

  constructor(private readonly roster: Roster) {
    for (const s of roster.snails) this.stats.set(s.id, emptyStats(s.id, s.name, s.teamId));
    this.judge = new ShotJudge(this.stats, (id) => this.teamOf(id), this.positions);
  }

  /** Last known position of a snail. */
  position(snailId: string): Vec3 | undefined {
    return this.positions.get(snailId);
  }

  /** Display name of a snail (empty when unknown). */
  nameOf(snailId: string | null): string {
    return (snailId && this.stats.get(snailId)?.name) || '';
  }

  /** Team id of a snail. */
  teamOf(snailId: string | null): string | null {
    return (snailId && this.stats.get(snailId)?.teamId) || null;
  }

  private teamName(teamId: string | null): string {
    return this.roster.teams.find((t) => t.id === teamId)?.name ?? '';
  }

  /** Records positions, crawled distance and team health. */
  snapshot(s: GameSnapshot): void {
    this.activeSnail = s.turn.activeSnailId;
    for (const t of s.teams) {
      let health = 0;
      for (const n of t.snails) {
        if (n.alive) health += Math.max(0, n.health);
        const prev = this.positions.get(n.id);
        if (prev && n.alive && n.grounded !== false && n.id === this.activeSnail) {
          const d = Math.hypot(n.position.x - prev.x, n.position.z - prev.z);
          const st = this.stats.get(n.id);
          if (st && d < MAX_CRAWL_STEP) st.distance += d;
        }
        this.positions.set(n.id, { ...n.position });
      }
      this.teamHealth.set(t.id, health);
    }
  }

  /** Consumes a batch of events and returns what happened worth showing. */
  events(events: readonly SimEvent[]): Moment[] {
    const out: Moment[] = [];
    this.drownedNow = new Set(
      events.flatMap((e) => (e.type === 'snailDrowned' ? [e.snailId] : [])),
    );
    for (const e of events) this.event(e, out);
    return out;
  }

  private event(e: SimEvent, out: Moment[]): void {
    switch (e.type) {
      case 'turnStarted':
        out.push(...this.judge.finish());
        this.activeSnail = e.snailId;
        break;
      case 'turnEnded':
      case 'matchEnded':
        out.push(...this.judge.finish());
        break;
      case 'projectileFired':
      case 'meleeStruck': {
        const fresh = this.judge.fire(e.snailId, e.weaponId);
        if (fresh) out.push({ type: 'fired', snailId: e.snailId, weaponId: e.weaponId });
        break;
      }
      case 'explosion':
      case 'projectileExpired':
        this.judge.impact(e.position);
        break;
      case 'snailDamaged':
        this.damaged(e, out);
        break;
      case 'snailDrowned':
        this.drowned(e.snailId, out);
        break;
      case 'snailDied':
        this.died(e.snailId, e.teamId, e.cause, out);
        break;
      case 'crateCollected':
        this.crate(e, out);
        break;
      case 'suddenDeathStarted':
        out.push({ type: 'announce', situation: 'suddenDeath', snail: '', team: '' });
        break;
      default:
    }
  }

  private damaged(e: Extract<SimEvent, { type: 'snailDamaged' }>, out: Moment[]): void {
    const amount = Math.round(e.amount);
    const position = this.positions.get(e.snailId);
    const victim = this.stats.get(e.snailId);
    if (!victim || amount <= 0) return;
    victim.damageTaken += amount;
    if (e.sourceSnailId) {
      this.lastSource.set(e.snailId, { id: e.sourceSnailId, weaponId: this.judge.weaponId });
      this.judge.damage(e.sourceSnailId, e.snailId, amount);
    }
    if (position) {
      const critical = amount >= CRITICAL_DAMAGE;
      out.push({ type: 'damage', snailId: e.snailId, amount, position, critical });
    }
  }

  private drowned(snailId: string, out: Moment[]): void {
    const st = this.stats.get(snailId);
    const position = this.positions.get(snailId);
    if (!st) return;
    st.drowned += 1;
    if (position) out.push({ type: 'splash', snailId, position });
    out.push(this.announce('drowned', snailId));
  }

  private announce(
    situation: Extract<Moment, { type: 'announce' }>['situation'],
    snailId: string | null,
  ): Moment {
    return {
      type: 'announce',
      situation,
      snail: this.nameOf(snailId),
      team: this.teamName(this.teamOf(snailId)),
    };
  }

  private died(victimId: string, teamId: string, cause: string, out: Moment[]): void {
    const victim = this.stats.get(victimId);
    if (!victim) return;
    victim.deaths += 1;
    const source = this.lastSource.get(victimId);
    const fallen = cause === 'drown' || cause === 'void' || cause === 'fall';
    const killerId =
      source?.id ?? (fallen || this.drownedNow.has(victimId) ? this.judge.shooter : null);
    out.push({
      type: 'kill',
      victimId,
      killerId,
      weaponId: source?.weaponId ?? this.judge.weaponId,
      cause,
    });
    const killer = killerId ? this.stats.get(killerId) : undefined;
    if (killer && killer.teamId !== teamId) {
      killer.kills += 1;
      this.judge.kill(killerId as string);
      if (!this.bloodDrawn) {
        this.bloodDrawn = true;
        out.push(this.announce('firstBlood', killerId));
      } else if (this.judge.turnKills >= 2) out.push(this.announce('multiKill', killerId));
      else if (this.behind(killer.teamId)) out.push(this.announce('comeback', killerId));
      else out.push(this.announce('kill', killerId));
    }
    this.checkLastStanding(teamId, out);
  }

  /** Whether a team's total health is clearly below the healthiest team's. */
  private behind(teamId: string): boolean {
    const own = this.teamHealth.get(teamId) ?? 0;
    const best = Math.max(0, ...this.teamHealth.values());
    return best > 0 && own < best * 0.6;
  }

  private checkLastStanding(teamId: string, out: Moment[]): void {
    const alive = [...this.stats.values()].filter((s) => s.teamId === teamId && s.deaths === 0);
    if (alive.length !== 1 || this.lastStanding.has(teamId)) return;
    this.lastStanding.add(teamId);
    out.push(this.announce('lastSnail', alive[0]!.snailId));
  }

  private crate(e: Extract<SimEvent, { type: 'crateCollected' }>, out: Moment[]): void {
    const st = this.stats.get(e.snailId);
    if (!st) return;
    st.crates += 1;
    st.healed += e.healed;
    out.push({ type: 'crate', snailId: e.snailId, position: e.position, text: e.text });
    if (e.healed > 0) {
      out.push({ type: 'heal', snailId: e.snailId, amount: e.healed, position: e.position });
    }
    out.push(this.announce('crate', e.snailId));
  }
}
