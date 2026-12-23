import type { ContentRegistries } from '../content/registries.js';
import { DEFAULT_MOVEMENT_CONFIG } from '../movement/movement-config.js';
import { FIXED_DT } from '../physics/ballistics.js';
import { Rng } from '../rng.js';
import { runTrialSolution } from './run.js';
import { TrialSchema, type TrialAction, type TrialInput } from './schema.js';
import type { DailyTrial } from './daily.js';

const LENGTH = 40;
const MID_Z = 7;
const WALK_PER_TICK = DEFAULT_MOVEMENT_CONFIG.crawlSpeed * FIXED_DT;

/** What every generator gets: the day's common fields and a random source. */
export interface DayDraft {
  input: TrialInput;
  rng: Rng;
  registries: ContentRegistries;
}

/** Returns the day's trial if the scripted solution clears it with three stars. */
export function verified(
  input: TrialInput,
  solution: TrialAction[],
  registries: ContentRegistries,
): DailyTrial | null {
  const trial = TrialSchema.parse(input);
  const run = runTrialSolution(trial, registries, solution);
  return run.result.stars === 3 ? { trial, solution } : null;
}

/** A snail stands by the water; walk over and sneeze it in. */
export function drownDay({ input, rng, registries }: DayDraft): DailyTrial | null {
  const base = 3 + Math.round(rng.next() * 2);
  const edge = 16 + Math.round(rng.next() * 8);
  const target = edge - 0.8;
  const start = +(target - 5 - rng.next() * 4).toFixed(2);
  const ticks = Math.round((target - start - 1.6) / WALK_PER_TICK);
  const weapon = 'base:pepper-sneeze';
  const solution: TrialAction[] = [
    { type: 'move', facing: 0, ticks },
    { type: 'fire', weapon, angle: 0, power: 1, facing: 0 },
  ];
  const profile: [number, number][] = [
    [0, -2.5],
    [2, base],
    [edge, base],
    [edge + 1, -2.5],
    [LENGTH, -2.5],
  ];
  return verified(
    {
      ...input,
      brief: 'Somebody is admiring the sea. Help them get a closer look.',
      hint: 'Crawl up close before you sneeze.',
      arena: { length: LENGTH, profile },
      player: { x: start, z: MID_Z },
      targets: [{ x: target, z: MID_Z, health: 100 }],
      loadout: { [weapon]: 2 },
      wind: [0, 0],
      objective: { type: 'drown' },
      par: { metric: 'shots', three: 1, two: 2 },
    },
    solution,
    registries,
  );
}

/** A marked spot across a hill; crawl and hop to it. */
export function reachDay({ input, rng, registries }: DayDraft): DailyTrial | null {
  const base = 3 + Math.round(rng.next() * 2);
  const step = base + 0.6 + rng.next() * 0.6;
  const ledge = 13 + Math.round(rng.next() * 3);
  const goal = +(ledge + 2 + rng.next() * 3).toFixed(2);
  const player = 7;
  const ticks = Math.round((goal - player) / WALK_PER_TICK);
  const solution: TrialAction[] = [{ type: 'move', facing: 0, ticks, hop: 'jump' }];
  const profile: [number, number][] = [
    [0, -2.5],
    [2, base],
    [ledge, base],
    [ledge + 1.5, step],
    [LENGTH - 2, step],
    [LENGTH, -2.5],
  ];
  return verified(
    {
      ...input,
      brief: 'No enemies today, just a very good lettuce on a ledge. Go and get it.',
      hint: 'A hop at the start saves your legs, such as they are.',
      arena: { length: LENGTH, profile },
      player: { x: player, z: MID_Z },
      targets: [],
      loadout: {},
      wind: [0, 0],
      objective: { type: 'reach', x: goal, z: MID_Z, radius: 1.5 },
      par: { metric: 'turns', three: 1, two: 2 },
      maxTurns: 3,
    },
    solution,
    registries,
  );
}
