import { writeFileSync } from 'node:fs';
import { loadContentPacks, TERRAIN_STYLES } from '@snails/core';
import { basePack } from '@snails/content-base';
import { runBalance, timingOf, type BalanceOptions } from './match-runner.js';
import { aggregate, formatDashboard } from './stats.js';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/**
 * Headless balance runner: `pnpm sim:balance [--matches 40] [--first-seed 1] [--mode researchRace]
 * [--snails 2] [--turns 60] [--style island|...] [--out file.json]`. Dashboard goes to stderr, JSON to stdout or
 * `--out`.
 */
const style = TERRAIN_STYLES.find((t) => t === arg('style'));
if (arg('style') !== undefined && style === undefined) {
  throw new Error(`unknown --style (use ${TERRAIN_STYLES.join(', ')})`);
}
const options: BalanceOptions = {
  registries: loadContentPacks([basePack]).registries,
  matches: Number(arg('matches') ?? 40),
  firstSeed: Number(arg('first-seed') ?? 1),
  mode: arg('mode') === 'researchRace' ? 'researchRace' : 'elimination',
  snailsPerTeam: Number(arg('snails') ?? 2),
  turnCap: Number(arg('turns') ?? 60),
  ...(style === undefined ? {} : { style }),
};
const report = aggregate(runBalance(options), timingOf(options));
const out = arg('out');
if (out) writeFileSync(out, JSON.stringify(report, null, 2));
else console.log(JSON.stringify(report));
console.error(formatDashboard(report));
console.error(
  'Note: match length here is not real. This bot never moves and ignores terrain when aiming;\n' +
    'use `pnpm sim:bench` for turns, rounds and weapon shares.',
);
