import type { GameSnapshot, Snail } from '@snails/core';
import type { SdfSampler } from './camera-occlusion.js';
import { poseToPosition, type CameraPose, type Point3 } from './camera-pose.js';
import type { Lens } from './shot-math.js';

/** Drawn height and reach of a snail, feet to eye tips and centre to nose (m). */
export const HERO_HEIGHT = 1.74;
/** Share of the frame height the winner fills. */
export const HERO_SHARE = 0.39;
/** The winner's middle sits this far below the middle of the frame, under the title. */
const DROP = 0.1;
/** Camera angles off the winner's nose, best first: a front three-quarter on either side. */
const SIDES = [0.65, -0.65, 0.52, -0.52, 0.78, -0.78];
const PITCHES = [0.15, 0.3, 0.45];
/** Share of the way to the winner that must have no ground in the lower part of the picture. */
const NEAR = 0.6;
/** Turns tried (sixteenths of a circle) when the winner itself has to turn round. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8];

/** The victory picture: a still camera, and which way the winner is shown facing. */
export interface HeroShot {
  snailId: string;
  facing: number;
  pose: CameraPose;
}

function heroPose(feet: Point3, yaw: number, pitch: number, lens: Lens): CameraPose {
  const tall = HERO_HEIGHT / HERO_SHARE;
  const distance = tall / (2 * Math.tan((lens.fov * Math.PI) / 360));
  const y = feet.y + HERO_HEIGHT / 2 + DROP * tall;
  return { target: { x: feet.x, y, z: feet.z }, yaw, pitch, distance };
}

/** True when nothing but air lies from `a` to the share `upTo` of the way to `b`. */
function open(a: Point3, b: Point3, upTo: number, sdf: SdfSampler): boolean {
  for (let t = 0; t <= upTo; t += 0.04) {
    const d = sdf(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    if (d < 0.05) return false;
  }
  return true;
}

/** The drawn outline, as metres ahead of the centre and above the ground. */
export const HERO_OUTLINE = [
  [1.1, 0],
  [-1.2, 0],
  [0.7, HERO_HEIGHT],
  [-0.5, 1.5],
] as const;

/** Eyes, shell and flank of a snail shown facing `facing`. */
export function heroPoints(feet: Point3, facing: number): Point3[] {
  const at = (along: number, up: number): Point3 => ({
    x: feet.x + Math.cos(facing) * along,
    y: feet.y + up,
    z: feet.z - Math.sin(facing) * along,
  });
  return [at(0.7, 1.5), at(-0.5, 1.1), at(0, 0.6)];
}

/** Sight to eyes and shell is clear and no bank or cliff stands in the foreground. */
export function cleanView(
  pose: CameraPose,
  feet: Point3,
  facing: number,
  others: readonly Point3[],
  sdf: SdfSampler,
): boolean {
  const eye = poseToPosition(pose);
  if (!heroPoints(feet, facing).every((p) => open(eye, p, 0.92, sdf))) return false;
  const half = (HERO_HEIGHT / HERO_SHARE) * 0.45;
  const side = { x: -Math.sin(pose.yaw) * half, z: Math.cos(pose.yaw) * half };
  const low = pose.target.y - half;
  const foreground = [-1.4, 0, 1.4].every((k) =>
    open(eye, { x: feet.x + side.x * k, y: low, z: feet.z + side.z * k }, NEAR, sdf),
  );
  return foreground && !others.some((o) => blocks(eye, feet, o));
}

/** Another snail standing between the camera and the winner. */
function blocks(eye: Point3, feet: Point3, other: Point3): boolean {
  const dx = feet.x - eye.x;
  const dz = feet.z - eye.z;
  const t = ((other.x - eye.x) * dx + (other.z - eye.z) * dz) / (dx * dx + dz * dz);
  if (t <= 0 || t >= 0.9 || other.y > eye.y + 0.5 || other.y < feet.y - 2) return false;
  return Math.hypot(other.x - eye.x - dx * t, other.z - eye.z - dz * t) < 1.2;
}

/** Where the snail is drawn standing: the ground under its (higher) collision centre. */
export function footing(at: Point3, sdf: SdfSampler | undefined): Point3 {
  for (let down = 0; sdf && down <= 1.5; down += 0.05) {
    if (sdf(at.x, at.y - down, at.z) < 0) return { x: at.x, y: at.y - down, z: at.z };
  }
  return { ...at };
}

/** Picks the winner's portrait: as it stands if either side is clear, else it turns round. */
export function heroShot(
  hero: Snail,
  others: readonly Point3[],
  lens: Lens,
  sdf: SdfSampler | undefined,
): HeroShot {
  const feet = footing(hero.position, sdf);
  const shot = (facing: number, pose: CameraPose): HeroShot => ({ snailId: hero.id, facing, pose });
  for (const turn of TURNS) {
    const facing = hero.facing + (turn * Math.PI) / 8;
    for (const pitch of PITCHES)
      for (const side of SIDES) {
        const pose = heroPose(feet, -facing + side, pitch, lens);
        if (!sdf || cleanView(pose, feet, facing, others, sdf)) return shot(facing, pose);
      }
  }
  // Boxed in on every side: look down on it from above.
  return shot(hero.facing, heroPose(feet, -hero.facing + 0.65, 1, lens));
}

/** The portrait of the first winner found in the snapshot (null when none is there). */
export function portraitOf(
  s: GameSnapshot,
  winners: readonly string[],
  lens: Lens,
  sdf: SdfSampler | undefined,
): HeroShot | null {
  const all = s.teams.flatMap((t) => t.snails);
  const first = winners.flatMap((id) => all.filter((n) => n.id === id))[0];
  if (!first) return null;
  const others = all.filter((n) => n.alive && n !== first).map((n) => n.position);
  return heroShot(first, others, lens, sdf);
}
