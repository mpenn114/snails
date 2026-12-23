import type { EffectOf } from '../content/effects/effect-schemas.js';
import { runEffects, type EffectSource } from '../content/effects/handlers.js';
import { withContent, type EffectContext, type MatchContent } from '../content/match-content.js';
import { livingSnails } from '../entities/snail.js';
import { distance } from '../math/vec3.js';
import type { SimContext } from '../sim/types.js';
import type { Simulation } from '../sim/simulation.js';
import type { ScheduledEffect, Vec3 } from '../state/types.js';
import { findGround } from '../terrain/collision.js';
import { skipTurnIfActiveDead } from '../turn/turn-hooks.js';

/** Metres above the target the ground probe starts, and how far down it looks. */
const SNAP_UP = 25;
const SNAP_DOWN = 60;
/** Distance within which a sticky effect catches a snail. */
const STICK_REACH = 1.1;

/** Points of a barrage line: `count` evenly spaced over `length` m along x, centred on `at`. */
function linePoints(at: Vec3, count: number, length: number): Vec3[] {
  return Array.from({ length: count }, (_, i) => ({
    x: at.x + (i / (count - 1) - 0.5) * length,
    y: at.y,
    z: at.z,
  }));
}

/** Drops a point onto the terrain surface below it (unchanged if there is none). */
function snapToGround(ctx: SimContext, p: Vec3): Vec3 {
  const hit = findGround(ctx.terrain, { x: p.x, y: p.y + SNAP_UP, z: p.z }, SNAP_UP + SNAP_DOWN);
  return hit ? { x: p.x, y: hit.point.y, z: p.z } : p;
}

/**
 * Handler body of the `schedule` effect: queues the effects (one entry, or one per shell with
 * `line`) in `GameState.scheduled`, emitting `scheduledCreated` for each so clients can
 * telegraph the target. Entries of one call share a `groupId`.
 */
export function scheduleEffect(
  ctx: SimContext,
  e: EffectOf<'schedule'>,
  at: Vec3,
  source: EffectSource,
): void {
  const state = ctx.state;
  const groupId = `g${state.nextScheduledId}`;
  const points = e.line
    ? linePoints(at, e.line.count, e.line.length).map((p) => snapToGround(ctx, p))
    : [{ ...at }];
  const stuckTo = e.stick
    ? livingSnails(state).find((s) => distance(s.position, at) <= STICK_REACH)
    : undefined;
  for (const point of points) {
    const position = stuckTo ? { ...stuckTo.position } : point;
    const entry: ScheduledEffect = {
      id: `s${state.nextScheduledId}`,
      groupId,
      weaponId: source.weaponId,
      ownerSnailId: source.ownerSnailId,
      position,
      turnsLeft: e.turns,
      ...(e.turns === 0 ? { secondsLeft: e.seconds ?? 1 } : {}),
      ...(stuckTo ? { stickSnailId: stuckTo.id } : {}),
      effects: e.effects.map((x) => ({ ...x })),
      telegraph: { radius: e.telegraph.radius, style: e.telegraph.style ?? 'strike' },
    };
    state.nextScheduledId += 1;
    state.scheduled.push(entry);
    ctx.emit({
      type: 'scheduledCreated',
      scheduledId: entry.id,
      groupId,
      weaponId: entry.weaponId,
      position: { ...position },
      turnsLeft: entry.turnsLeft,
      radius: entry.telegraph.radius,
      style: entry.telegraph.style,
    });
  }
}

/** Removes `due` from the queue and runs their effects, announcing each. */
function fire(ctx: EffectContext, due: ScheduledEffect[]): void {
  if (due.length === 0) return;
  ctx.state.scheduled = ctx.state.scheduled.filter((s) => !due.includes(s));
  for (const s of due) {
    ctx.emit({
      type: 'scheduledFired',
      scheduledId: s.id,
      groupId: s.groupId,
      position: { ...s.position },
    });
    runEffects(ctx, s.effects, s.position, { weaponId: s.weaponId, ownerSnailId: s.ownerSnailId });
  }
  skipTurnIfActiveDead(ctx);
}

/**
 * Turn-start hook body: every effect waiting on turns spends one; those reaching 0 are removed
 * and their effects run at their position, in creation order (`scheduledFired` first). If the
 * active snail dies, its turn is skipped.
 */
export function processScheduledAtTurnStart(ctx: EffectContext): void {
  const due: ScheduledEffect[] = [];
  for (const s of ctx.state.scheduled) {
    if (s.secondsLeft !== undefined) continue;
    s.turnsLeft -= 1;
    if (s.turnsLeft <= 0) due.push(s);
  }
  fire(ctx, due);
}

/** Per-tick body: counts down the same-turn effects and runs those whose time is up. */
export function processScheduledTick(ctx: EffectContext): void {
  const due: ScheduledEffect[] = [];
  for (const s of ctx.state.scheduled ?? []) {
    if (s.secondsLeft === undefined) continue;
    s.secondsLeft -= ctx.dt;
    if (s.secondsLeft <= 0) due.push(s);
  }
  fire(ctx, due);
}

/** Registers the delayed-effect system and turn-start hook for `content`. */
export function registerScheduledHook(sim: Simulation, content: MatchContent): void {
  sim.addSystem('scheduled', (ctx) => processScheduledTick(withContent(ctx, content)));
  sim.registerTurnStartHook('scheduled', (ctx) =>
    processScheduledAtTurnStart(withContent(ctx, content)),
  );
}
