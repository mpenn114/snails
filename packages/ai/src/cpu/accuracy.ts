import { distance, type Rng, type Vec3 } from '@snails/core';
import type { SolverAim } from '../solver/index.js';

/** Chance of a good shot against range: `[metres, chance]` knots, nearest first. */
export type AccuracyCurve = readonly (readonly [number, number])[];

/** What a CPU remembers between turns: how often it has already shot at each enemy. */
export type AimMemory = Map<string, { tries: number; side: 1 | -1; hit?: boolean }>;

/** How far (m) a first miss lands from the target; later ones close in. */
const FIRST_MISS = 7;
/** A miss stays outside splash range, so it reads as a miss. */
const LEAST_MISS = 4.5;
const CLOSING = 0.75;
/** Each earlier try at the same enemy adds this much to the chance of getting it right. */
const PRACTICE = 0.04;
const PRACTICE_TRIES = 2;

/** Chance of a good shot at `range` metres, linear between the knots and flat beyond them. */
export function chanceAt(curve: AccuracyCurve, range: number): number {
  let prev = curve[0]!;
  if (range <= prev[0]) return prev[1];
  for (const knot of curve.slice(1)) {
    if (range <= knot[0]) {
      return prev[1] + ((range - prev[0]) / (knot[0] - prev[0])) * (knot[1] - prev[1]);
    }
    prev = knot;
  }
  return prev[1];
}

/**
 * Turns a solved aim into what this player would actually do: either the good shot, or a
 * believable miss that goes long then short of the target, closing in turn by turn.
 * A miss that would fly into the sea or off the map is taken on the other side instead, or
 * halved, so there is always a blast to learn from. Updates `memory`; consumes two draws of `rng`.
 */
export function humanAim(
  aim: SolverAim,
  from: Vec3,
  target: { id: string; position: Vec3 },
  curve: AccuracyCurve,
  memory: AimMemory,
  rng: Rng,
  lands: (aim: SolverAim) => boolean = () => true,
): SolverAim {
  const roll = rng.next();
  const coin = rng.next() < 0.5 ? 1 : -1;
  const range = Math.max(3, distance(from, target.position));
  const seen = memory.get(target.id) ?? { tries: 0, side: coin };
  memory.set(target.id, { tries: seen.tries + 1, side: seen.side === 1 ? -1 : 1 });
  if (roll < chanceAt(curve, range) + PRACTICE * Math.min(PRACTICE_TRIES, seen.tries)) return aim;
  const miss = Math.max(LEAST_MISS, FIRST_MISS * CLOSING ** seen.tries);
  // Range grows with the square of power, so a relative range error is half as much in power.
  const off = (metres: number): SolverAim => {
    let factor = 1 + metres / (2 * range);
    if (aim.power * factor > 1) factor = 1 - Math.abs(metres) / (2 * range);
    return { ...aim, power: Math.max(0.05, aim.power * factor) };
  };
  const side = seen.side * miss;
  return [off(side), off(-side), off(side / 2), off(-side / 2)].find(lands) ?? aim;
}
