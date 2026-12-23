import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadContentPacks, TERRAIN_STYLES, type TerrainStyle } from '@snails/core';
import { basePack } from '@snails/content-base';
import { formatKnockback } from './knockback.js';
import { formatBench, runBenchMatch, type BenchRow } from './benchmark.js';

/**
 * The balance benchmark: `pnpm sim:bench [--matches 12] [--teams 2] [--styles canyon,island]`.
 * Matches are per style, played by the real CPU brain with mixed difficulties, one process per
 * style (at most one per core).
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const matches = Number(arg('matches') ?? 12);
const teams = Number(arg('teams') ?? 2);

/** Child process: plays one style and prints a JSON row per match. */
function playStyle(style: TerrainStyle): void {
  const registries = loadContentPacks([basePack]).registries;
  for (let i = 0; i < matches; i++) {
    console.log(JSON.stringify(runBenchMatch(registries, style, i, teams)));
  }
}

function runChild(style: TerrainStyle): Promise<BenchRow[]> {
  const argv = [fileURLToPath(import.meta.url), '--child', style];
  const child = spawn(
    process.execPath,
    [...argv, '--matches', String(matches), '--teams', String(teams)],
    {
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  let out = '';
  child.stdout.on('data', (d: Buffer) => (out += d.toString()));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(`benchmark ${style} exited with ${code}`));
      else
        resolve(
          out
            .trim()
            .split('\n')
            .map((l) => JSON.parse(l) as BenchRow),
        );
    });
  });
}

async function runAll(): Promise<void> {
  const names = arg('styles')?.split(',') ?? TERRAIN_STYLES;
  const queue = TERRAIN_STYLES.filter((s) => names.includes(s));
  const rows: BenchRow[] = [];
  const worker = async (): Promise<void> => {
    for (let style = queue.shift(); style; style = queue.shift()) {
      rows.push(...(await runChild(style)));
    }
  };
  await Promise.all(Array.from({ length: availableParallelism() }, worker));
  console.log(formatBench(rows));
  console.log(`\n${formatKnockback(loadContentPacks([basePack]).registries)}`);
}

const child = TERRAIN_STYLES.find((s) => s === arg('child'));
if (child) playStyle(child);
else await runAll();
