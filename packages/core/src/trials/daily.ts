import type { ContentRegistries } from '../content/registries.js';
import { Rng } from '../rng.js';
import { playTrialAction, runTrialSolution, startTrialRun } from './run.js';
import { TrialSchema, type TrialAction, type TrialDefinition, type TrialInput } from './schema.js';

/** A generated daily challenge and the shots that clear it with three stars. */
export interface DailyTrial {
  trial: TrialDefinition;
  solution: TrialAction[];
}

const ATTEMPTS = 40;
const LENGTH = 40;
const PLAYER_X = 7;
const MID_Z = 7;

const TITLES = ['Morning Dew', 'Lettuce Alone', 'Slow News Day', 'Shell Shock', 'Garden Party'];
const WEAPONS = [
  { id: 'base:pebble-toss', hint: 'A plain rock, and your plain good judgement.' },
  { id: 'base:pebble-roller', hint: 'The boulder bounces. Let it.' },
  { id: 'base:slime-grenade', hint: 'Mind the fuse.' },
] as const;

/** 32-bit hash of a date string, the day's seed. */
function seedOf(date: string): number {
  return [...`daily:${date}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7);
}

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.floor(rng.next() * list.length)] as T;
}

/** A surface with a plateau, a random hill and a random far ledge. */
function profile(rng: Rng): [number, number][] {
  const base = 3 + Math.round(rng.next() * 2);
  const hill = base + 1 + Math.round(rng.next() * 3);
  const far = 2 + Math.round(rng.next() * 4);
  const mid = 12 + Math.round(rng.next() * 4);
  return [
    [0, -2.5],
    [2, base],
    [mid, base],
    [mid + 3, hill],
    [mid + 6, far],
    [LENGTH - 2, far],
    [LENGTH, -2.5],
  ];
}

interface Draft {
  input: TrialInput;
  action: TrialAction & { type: 'fire' };
}

function draft(date: string, rng: Rng): Draft {
  const weapon = pick(rng, WEAPONS);
  const wind = Math.round(rng.next() * 3);
  const action = {
    type: 'fire' as const,
    weapon: weapon.id,
    angle: +(0.55 + rng.next() * 0.55).toFixed(3),
    power: +(0.45 + rng.next() * 0.35).toFixed(3),
    facing: 0,
  };
  const input: TrialInput = {
    id: `daily-${date}`,
    chapter: 1,
    title: pick(rng, TITLES),
    brief: `Today's target, ${date}. One shot is enough, if it is the right one.`,
    hint: weapon.hint,
    seed: seedOf(date),
    arena: { length: LENGTH, profile: profile(rng) },
    player: { x: PLAYER_X, z: MID_Z },
    targets: [{ x: LENGTH - 3, z: MID_Z, health: 8 }],
    loadout: { [weapon.id]: 3 },
    wind: [wind, rng.next() < 0.5 ? 0 : 3.1416],
    objective: { type: 'destroy' },
    par: { metric: 'shots', three: 1, two: 2 },
    maxTurns: 4,
  };
  return { input, action };
}

/** Where the draft's shot lands with the target out of the way, or null. */
function landing(
  d: Draft,
  registries: ContentRegistries,
): { x: number; y: number; z: number } | null {
  const def = TrialSchema.parse(d.input);
  const run = startTrialRun(def, registries);
  let hit: { x: number; y: number; z: number } | null = null;
  run.match.sim.registerEventObserver('dailyLanding', (_ctx, e) => {
    if (e.type === 'explosion') hit ??= { ...e.position };
  });
  playTrialAction(def, run, d.action);
  return hit;
}

/** Moves the target to where the shot lands and checks that the shot then clears the trial. */
function solvable(d: Draft, registries: ContentRegistries): DailyTrial | null {
  const hit = landing(d, registries);
  if (!hit || hit.x < PLAYER_X + 9 || hit.x > LENGTH - 4 || hit.y < 5) return null;
  const x = +hit.x.toFixed(2);
  const z = +hit.z.toFixed(2);
  const trial = TrialSchema.parse({ ...d.input, targets: [{ x, z, health: 8 }] });
  const run = runTrialSolution(trial, registries, [d.action]);
  return run.result.stars === 3 ? { trial, solution: [d.action] } : null;
}

/**
 * The challenge of a day (`YYYY-MM-DD`): a random arena, weapon and wind, with the target placed
 * where a known shot lands, so it is always clearable with three stars. Deterministic: the same
 * date and content give the same trial. Takes a few dozen milliseconds.
 * @throws Error for a malformed date, or if no attempt produced a solvable arena.
 */
export function dailyTrial(date: string, registries: ContentRegistries): DailyTrial {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`dailyTrial: bad date '${date}'`);
  const rng = new Rng(seedOf(date));
  for (let i = 0; i < ATTEMPTS; i++) {
    const found = solvable(draft(date, rng), registries);
    if (found) return found;
  }
  throw new Error(`dailyTrial: no solvable challenge for ${date}`);
}
