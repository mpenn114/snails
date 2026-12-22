/**
 * Turns a snail's view (and what flies around it) into a posed frame: body animation, event
 * reactions, idle fidgets and the acting mood. Cosmetic only.
 */
import type { Threat } from '../snail-mesh.js';
import type { SnailView } from '../snail-view.js';
import { IdleLife } from './idle-life.js';
import { composeMood } from './mood.js';
import type { RigFrame } from './pose-rig.js';
import { hashShellSeed } from './shell-geometry.js';
import { SnailAnimator } from './snail-anim.js';
import { SnailExpression } from './snail-expression.js';
import { nearestThreat } from './threat.js';

/** Where the snail is and what it can see this frame. */
export interface Surroundings {
  position: { x: number; y: number; z: number };
  threats: readonly Threat[];
  calm: boolean;
}

/** Per-snail acting state. */
export class Performer {
  readonly animator: SnailAnimator;
  readonly expression: SnailExpression;
  private readonly idle: IdleLife;
  private last: { x: number; y: number; z: number } | null = null;
  private speed = 0;
  private vy = 0;
  private time = 0;
  private power: number | null = null;
  private effortLeft = 0;
  private effort = 0;

  constructor(seed: number) {
    const phase = (hashShellSeed(seed, 'anim') % 1000) / 1000;
    this.animator = new SnailAnimator(phase);
    this.expression = new SnailExpression(hashShellSeed(seed, 'blink') | 1);
    this.idle = new IdleLife(hashShellSeed(seed, 'idle'));
    this.time = phase * 7;
  }

  private measure(dt: number, here: Surroundings['position']): void {
    if (dt > 0 && this.last) {
      const ease = 1 - Math.exp(-14 * dt);
      const sp = Math.min(6, Math.hypot(here.x - this.last.x, here.z - this.last.z) / dt);
      this.speed += (sp - this.speed) * ease;
      const vy = Math.max(-20, Math.min(20, (here.y - this.last.y) / dt));
      this.vy += (vy - this.vy) * ease;
    }
    this.last = { x: here.x, y: here.y, z: here.z };
  }

  /** Straining builds while the aim power is being changed. */
  private strain(dt: number, v: SnailView): number {
    const p = v.aiming ? (v.aimPower ?? null) : null;
    if (p !== null && this.power !== null && Math.abs(p - this.power) > 1e-3) this.effortLeft = 0.5;
    this.power = p;
    this.effortLeft = Math.max(0, this.effortLeft - dt);
    const target = this.effortLeft > 0 ? 0.4 + 0.6 * (p ?? 0) : 0;
    this.effort += (target - this.effort) * (1 - Math.exp(-9 * dt));
    return this.effort;
  }

  /** Advances by `dt` seconds. */
  perform(dt: number, v: SnailView, s: Surroundings): RigFrame {
    this.measure(dt, s.position);
    this.time += dt;
    const health = v.maxHealth > 0 ? v.health / v.maxHealth : 1;
    const pose = this.animator.update(dt, {
      speed: this.speed,
      vy: this.vy,
      grounded: v.grounded !== false,
      aiming: v.aiming === true,
      aimAngle: v.aimAngle ?? 0,
      retreating: v.retreating === true,
    });
    const worry = Math.max(0, 1 - health / 0.3);
    const face = this.expression.update(dt, v.alive ? worry : 0);
    const effort = this.strain(dt, v);
    const busy =
      s.calm || this.expression.busy || v.aiming === true || this.speed > 0.2 || health < 0.3;
    const idle = this.idle.update(dt, busy);
    const threat = nearestThreat(s.position, v.facing, s.threats);
    const mood = composeMood({
      time: this.time,
      health,
      aiming: v.aiming === true,
      aimAngle: v.aimAngle ?? 0,
      effort,
      face,
      strength: (k) => this.expression.strengthOf(k),
      idle,
      threat,
    });
    return { time: this.time, pose, face, mood, roll: idle.roll, wave: this.animator.wave };
  }
}
