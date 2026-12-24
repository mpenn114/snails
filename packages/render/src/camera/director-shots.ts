import type { GameSnapshot, Snail } from '@snails/core';
import type { CameraPose, Point3 } from './camera-pose.js';
import { yawBehindFacing } from './camera-pose.js';
import { centreOf, chooseSide, fitPoints, sideYaw, type Lens } from './shot-math.js';
import type { SdfSampler } from './camera-occlusion.js';
import { clamp } from './damping.js';

/** What the shot builders need to know about the frame. */
export interface ShotContext {
  lens: Lens;
  /** Sea level in metres. */
  water: number;
  currentYaw: number;
  sdf?: SdfSampler | undefined;
}

/** A snail with its team. */
export interface Found {
  snail: Snail;
  teamId: string;
}

/** Looks a snail up by id. */
export function findSnail(s: GameSnapshot, id: string | null | undefined): Found | null {
  if (!id) return null;
  for (const t of s.teams) {
    const snail = t.snails.find((n) => n.id === id);
    if (snail) return { snail, teamId: t.id };
  }
  return null;
}

/** The point to look at on a snail (a bit above it, so the horizon sits high in frame). */
export function headOf(p: Point3, lift = 0.9): Point3 {
  return { x: p.x, y: p.y + lift, z: p.z };
}

/** The living enemy of `teamId` nearest to `at`. */
export function nearestEnemy(s: GameSnapshot, teamId: string, at: Point3): Point3 | null {
  let best: Point3 | null = null;
  let d = Infinity;
  for (const t of s.teams) {
    if (t.id === teamId) continue;
    for (const n of t.snails) {
      if (!n.alive) continue;
      const k = Math.hypot(n.position.x - at.x, n.position.z - at.z);
      if (k < d) [best, d] = [n.position, k];
    }
  }
  return best;
}

/** Close three-quarter view of a snail's face (`turn` radians off dead ahead). */
export function facePose(s: Snail, distance = 3.4, turn = 0.5, pitch = 0.08): CameraPose {
  return {
    target: headOf(s.position, 0.7),
    yaw: -s.facing + turn,
    pitch,
    distance,
  };
}

/** Over-the-shell view: behind and slightly to the side, looking ahead of the snail. */
export function shoulderPose(s: Snail, offset: number): CameraPose {
  const ahead = {
    x: s.position.x + Math.cos(s.facing) * 1.3,
    y: s.position.y + 0.9,
    z: s.position.z - Math.sin(s.facing) * 1.3,
  };
  return { target: ahead, yaw: yawBehindFacing(s.facing) + offset, pitch: 0.3, distance: 5.6 };
}

/** The higher overview that a turn intro swoops down from. */
export function highPose(s: Snail): CameraPose {
  return {
    target: headOf(s.position, 2),
    yaw: -s.facing + 1.4,
    pitch: 0.46,
    distance: 8,
  };
}

/** Frames a set of points from the side of the axis `from` → `to`. */
export function axisPose(
  points: readonly Point3[],
  from: Point3,
  to: Point3,
  side: number,
  ctx: ShotContext,
  limits: { pitch: number; min: number; max: number },
): CameraPose {
  return fitPoints(points, {
    yaw: sideYaw(from, to, side),
    pitch: limits.pitch,
    lens: ctx.lens,
    minDistance: limits.min,
    maxDistance: limits.max,
  });
}

/** Picks the unobstructed side of an axis nearest to the current view. */
export function pickSide(from: Point3, to: Point3, ctx: ShotContext): number {
  const points = [from, to];
  return chooseSide(
    (side) => axisPose(points, from, to, side, ctx, { pitch: 0.26, min: 10, max: 60 }),
    ctx.currentYaw,
    ctx.sdf,
  );
}

/** A landing spot this near can be asked for in the aiming picture as well as the shooter. */
export const AIM_NEAR = 16;

/**
 * The aiming shot: always close behind the shooter, looking along the shot, so the snail is
 * large in the lower part of the frame and the ground it is aimed at lies ahead.
 */
export function aimPose(shooter: Point3, path: readonly Point3[], side: number): CameraPose {
  const landing = path[path.length - 1] ?? shooter;
  const dx = landing.x - shooter.x;
  const dz = landing.z - shooter.z;
  const far = Math.hypot(dx, dz);
  const ahead = Math.min(far * 0.35, 4);
  const k = far > 0.01 ? ahead / far : 0;
  return {
    target: { x: shooter.x + dx * k, y: shooter.y + 1.3, z: shooter.z + dz * k },
    yaw: Math.atan2(-dz, -dx) + side * 0.3,
    pitch: 0.32,
    distance: clamp(6.5 + far * 0.12, 7, 11),
  };
}

/** Where a shell in flight is likely to come down (gravity only; wind is ignored). */
export function predictLanding(
  from: Point3,
  velocity: Point3,
  water: number,
  sdf?: SdfSampler,
): Point3 {
  const p = { ...from };
  let vy = velocity.y;
  for (let i = 0; i < 60; i++) {
    vy -= 9.81 * 0.1;
    p.x += velocity.x * 0.1;
    p.y += vy * 0.1;
    p.z += velocity.z * 0.1;
    if (p.y <= water) return { ...p, y: water };
    if (vy < 0 && sdf && sdf(p.x, p.y, p.z) < 0) break;
  }
  return p;
}

/** Furthest the chase pulls back, in metres. */
const CHASE_MAX = 22;

/**
 * Keeps the shell, where it will land and the nearest target framed. A steep lob may not pull the
 * camera away: the view is weighted to the ground, so land stays in the lower middle.
 */
export function chasePose(
  shot: Point3,
  landing: Point3,
  target: Point3 | null,
  axis: { from: Point3; to: Point3 },
  side: number,
  ctx: ShotContext,
  falling = true,
): CameraPose {
  // A target far from the landing spot is a miss in the making and not worth zooming out for.
  const near = target && Math.hypot(target.x - landing.x, target.z - landing.z) < 14;
  const ground = near ? headOf(target, 0) : landing;
  // Rising, look a little way ahead of the shell rather than all the way to the landing.
  const ahead = {
    x: shot.x + (ground.x - shot.x) * 0.3,
    y: shot.y + (ground.y - shot.y) * 0.3,
    z: shot.z + (ground.z - shot.z) * 0.3,
  };
  const points = falling ? [shot, headOf(landing, 0.4), headOf(ground, 0.4)] : [shot, ahead];
  // A shell bound for the sea keeps the shooter's shore in frame: open water alone is dull.
  const wet = !near && landing.y <= ctx.water + 0.1;
  if (wet) points.push(headOf(axis.from, 0.4));
  const pose = axisPose(points, axis.from, axis.to, side, ctx, {
    pitch: wet ? 0.26 : 0.36,
    min: falling ? 8 : 9,
    max: falling ? CHASE_MAX : 16,
  });
  // At the limit the shell may brush the top of the frame, but the ground must not leave it.
  const tall = 2 * Math.tan((ctx.lens.fov * Math.PI) / 360) * pose.distance;
  pose.target.y = Math.min(pose.target.y, (wet ? axis.from.y : ground.y) + tall * 0.18);
  if (pose.distance >= CHASE_MAX) {
    pose.target.x = ground.x + (shot.x - ground.x) * 0.4;
    pose.target.z = ground.z + (shot.z - ground.z) * 0.4;
  }
  return pose;
}

/** Eases a wide view towards a snail as `k` runs from 0 to 1. */
export function pushIn(wide: CameraPose, at: Point3, k: number): CameraPose {
  const t = clamp(k, 0, 1);
  const e = t * t * (3 - 2 * t);
  const to = headOf(at, 1);
  return {
    target: {
      x: wide.target.x + (to.x - wide.target.x) * e,
      y: wide.target.y + (to.y - wide.target.y) * e,
      z: wide.target.z + (to.z - wide.target.z) * e,
    },
    yaw: wide.yaw,
    pitch: wide.pitch,
    distance: wide.distance + (14 - wide.distance) * e,
  };
}

/** Holds on a blast with the snails it hurt, so the damage numbers can be read. */
export function impactPose(
  blast: Point3,
  radius: number,
  victims: readonly Point3[],
  yaw: number,
  ctx: ShotContext,
  lonely = false,
): CameraPose {
  const r = Math.max(2, radius);
  const points = [
    headOf(blast, 0),
    { x: blast.x - r, y: blast.y + r, z: blast.z },
    { x: blast.x + r, y: blast.y, z: blast.z },
    ...victims.map((v) => headOf(v, 1.8)),
  ];
  // A splash is watched low over the water, with the shore behind it.
  const splash = blast.y <= ctx.water + 0.5;
  // With nobody caught in it, look down enough to say where it landed.
  const pitch = lonely ? 0.65 : splash ? 0.14 : 0.3;
  return fitPoints(points, { yaw, pitch, lens: ctx.lens, minDistance: 8, maxDistance: 26 });
}

/** The replay's second angle: low and from beyond the target, looking back up the line of fire. */
export function replayPose(
  origin: Point3,
  impact: Point3,
  flying: Point3 | undefined,
  side: number,
  ctx: ShotContext,
): CameraPose {
  const points = [headOf(impact, 0.6), headOf(flying ?? impact, 0.4)];
  if (flying) points.push(headOf(impact, 3));
  const yaw = sideYaw(origin, impact, -side, 1.15);
  const limits = { minDistance: 9, maxDistance: 30 };
  return fitPoints(points, { yaw, pitch: 0.3, lens: ctx.lens, ...limits });
}

/** A wide shot of everything alive, turning slowly. */
export function widePose(
  s: GameSnapshot,
  yaw: number,
  ctx: ShotContext,
  pitch: number,
): CameraPose {
  const points = s.teams.flatMap((t) => t.snails.filter((n) => n.alive).map((n) => n.position));
  const fit = fitPoints(points.length ? points : [{ x: 0, y: 0, z: 0 }], {
    yaw,
    pitch,
    lens: ctx.lens,
    minDistance: 30,
    maxDistance: 90,
    margin: 0.8,
  });
  fit.target = { ...centreOf(points), y: centreOf(points).y + 2 };
  fit.distance *= 1.1;
  return fit;
}

/** Low heroic view of the winners from in front of the hero, with sky above for the title card. */
export function victoryPose(
  winners: readonly Snail[],
  swing: number,
  ctx: ShotContext,
): CameraPose {
  const hero = winners[0] as Snail;
  const near = winners.filter(
    (w) => Math.hypot(w.position.x - hero.position.x, w.position.z - hero.position.z) < 9,
  );
  const points = near.flatMap((w) => [headOf(w.position, 1.4), headOf(w.position, 0)]);
  const pose = fitPoints(points, {
    // Three quarters on: from dead ahead the head hides the shell, and with it the team.
    yaw: -hero.facing + 0.9 + swing,
    pitch: 0.1,
    lens: ctx.lens,
    minDistance: 7.5,
    maxDistance: 13,
    margin: 0.55,
  });
  return pose;
}

/** The closest living snail to a spot, other than `except`. */
export function nearestSnail(s: GameSnapshot, at: Point3, except?: string): Point3 | null {
  const gap = (p: Point3): number => Math.hypot(p.x - at.x, p.z - at.z);
  const rest = s.teams.flatMap((t) => t.snails).filter((n) => n.alive && n.id !== except);
  return rest.map((n) => n.position).sort((a, b) => gap(a) - gap(b))[0] ?? null;
}

/** A splash seen over the water with the shore behind it. */
export function shorePose(splash: Point3, shore: Point3, ctx: ShotContext): CameraPose {
  return fitPoints([splash, headOf(shore, 0.6)], {
    yaw: Math.atan2(splash.z - shore.z, splash.x - shore.x) + 0.35,
    pitch: 0.18,
    lens: ctx.lens,
    minDistance: 9,
    maxDistance: 30,
  });
}
