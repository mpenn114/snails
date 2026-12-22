/** A point in the world. */
export interface ShotPoint {
  x: number;
  y: number;
  z: number;
}

/** One flown shot. */
export interface Shot {
  points: ShotPoint[];
  /** Where it ended, once it has. */
  landed: ShotPoint | null;
}

/** An event as far as the recorder cares. */
export interface ShotEvent {
  type: string;
  projectileId?: string;
  snailId?: string | null;
  position?: ShotPoint;
}

/**
 * Records the path of each team's last shot from the authoritative stream: where it left, where
 * the projectile was in every snapshot, and where it came down. Cluster children are ignored.
 */
export class ShotMemory {
  private readonly shots = new Map<string, Shot>();
  private flying: { id: string; shot: Shot } | null = null;
  private fired = false;

  /** A new turn started: the next shot fired replaces its team's record. */
  turnStart(): void {
    this.flying = null;
    this.fired = false;
  }

  /** Feeds events; `teamOf` names the team of a shooting snail. */
  events(events: readonly ShotEvent[], teamOf: (snailId: string) => string | undefined): void {
    for (const e of events) {
      if (e.type === 'projectileFired' && !this.fired && e.snailId && e.position) {
        const team = teamOf(e.snailId);
        if (!team || !e.projectileId) continue;
        const shot: Shot = { points: [e.position], landed: null };
        this.shots.set(team, shot);
        this.flying = { id: e.projectileId, shot };
        this.fired = true;
      } else if (
        (e.type === 'projectileHit' || e.type === 'projectileExpired') &&
        e.projectileId === this.flying?.id &&
        e.position
      ) {
        this.flying?.shot.points.push(e.position);
        if (this.flying) this.flying.shot.landed = e.position;
        this.flying = null;
      }
    }
  }

  /** Samples the flying projectile from a snapshot. */
  sample(projectiles: readonly { id: string; position: ShotPoint }[]): void {
    const p = projectiles.find((x) => x.id === this.flying?.id);
    if (p) this.flying?.shot.points.push({ ...p.position });
  }

  /** The last shot of a team, if it flew far enough to draw. */
  last(teamId: string): Shot | null {
    const shot = this.shots.get(teamId);
    return shot && shot.points.length > 1 ? shot : null;
  }
}
