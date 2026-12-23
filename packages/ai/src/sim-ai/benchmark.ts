import {
  TERRAIN_STYLES,
  type ContentRegistries,
  type MatchSetup,
  type SimEvent,
  type TerrainStyle,
} from '@snails/core';
import { PERSONALITIES, type Difficulty } from '../cpu/types.js';
import { runAiMatch } from './run-match.js';
import type { AiTeamSpec } from './types.js';

/** Difficulty mixes the benchmark cycles through (the levels people actually play against). */
const MIXES: readonly (readonly [Difficulty, Difficulty])[] = [
  ['regular', 'regular'],
  ['rookie', 'regular'],
  ['veteran', 'veteran'],
  ['regular', 'veteran'],
];
const ROUND_CAP = 40;

/** One benchmark match. */
export interface BenchRow {
  style: TerrainStyle;
  seed: number;
  rounds: number;
  /** Winning seat (0 moves first); null for a stalemate. */
  winner: number | null;
  /** Turns that ended without a shot, and turns in total. */
  idle: number;
  turns: number;
  /** Damage dealt to other teams, by weapon id (drownings count the health lost). */
  damage: Record<string, number>;
}

/** The line-up of match `index`: difficulty mixes and temperaments rotate and swap seats. */
export function benchTeams(index: number, count: number): AiTeamSpec[] {
  const mix = MIXES[index % MIXES.length]!;
  const swap = Math.floor(index / MIXES.length) % 2;
  return Array.from({ length: count }, (_, seat) => ({
    difficulty: mix[(seat + swap) % 2]!,
    personality: PERSONALITIES[(index + seat) % PERSONALITIES.length]!,
  }));
}

/** Credits enemy damage to the weapon whose blast or strike came last in the same turn. */
function damageMeter(out: Record<string, number>): (e: SimEvent, m: MatchSetup) => void {
  let weapon = '';
  let turn = -1;
  const health = new Map<string, number>();
  return (e, m) => {
    const now = m.sim.state.turn.turnNumber;
    if (e.type === 'explosion' || e.type === 'meleeStruck') [weapon, turn] = [e.weaponId, now];
    if (e.type !== 'snailDamaged' && e.type !== 'snailDrowned') return;
    const team = m.sim.state.teams.find((t) => t.snails.some((s) => s.id === e.snailId));
    const left = health.get(e.snailId) ?? 100;
    const amount = e.type === 'snailDamaged' ? e.amount : left;
    health.set(e.snailId, e.type === 'snailDamaged' ? e.remaining : 0);
    if (turn === now && team && team.id !== m.sim.state.turn.activeTeamId) {
      out[weapon] = (out[weapon] ?? 0) + amount;
    }
  };
}

/** Plays match `index` on a style. Deterministic. */
export function runBenchMatch(
  registries: ContentRegistries,
  style: TerrainStyle,
  index: number,
  teams = 2,
): BenchRow {
  const damage: Record<string, number> = {};
  const seed = 2000 + index * 5 + TERRAIN_STYLES.indexOf(style);
  const record = runAiMatch({
    registries,
    seed,
    style,
    teams: benchTeams(index, teams),
    snailsPerTeam: 3,
    turnCap: ROUND_CAP * teams,
    onEvent: damageMeter(damage),
  });
  return {
    style,
    seed,
    rounds: Math.ceil(record.turns / teams),
    winner: record.winner,
    idle: record.idleTurns,
    turns: record.turns,
    damage,
  };
}

function quantile(sorted: readonly number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

const percent = (n: number, of: number): string => `${of ? Math.round((100 * n) / of) : 0}%`;

function styleLine(label: string, rows: readonly BenchRow[]): string {
  const rounds = rows.map((r) => r.rounds).sort((a, b) => a - b);
  const decided = rows.filter((r) => r.winner !== null);
  const sum = (f: (r: BenchRow) => number): number => rows.reduce((n, r) => n + f(r), 0);
  return [
    label.padEnd(11),
    String(rows.length).padStart(3),
    String(quantile(rounds, 0.5)).padStart(7),
    String(quantile(rounds, 0.9)).padStart(4),
    percent(decided.filter((r) => r.winner === 0).length, decided.length).padStart(12),
    percent(rows.length - decided.length, rows.length).padStart(10),
    percent(
      sum((r) => r.idle),
      sum((r) => r.turns),
    ).padStart(5),
  ].join(' ');
}

/** Table of rounds, first mover, stalemates and idle turns per style, then weapon shares. */
export function formatBench(rows: readonly BenchRow[]): string {
  const lines = ['style        n  median  p90  first-mover  stalemate  idle'];
  for (const style of TERRAIN_STYLES) {
    const mine = rows.filter((r) => r.style === style);
    if (mine.length > 0) lines.push(styleLine(style, mine));
  }
  lines.push(styleLine('all', rows));
  const total: Record<string, number> = {};
  for (const r of rows) {
    for (const [id, d] of Object.entries(r.damage)) total[id] = (total[id] ?? 0) + d;
  }
  const sum = Object.values(total).reduce((a, b) => a + b, 0);
  lines.push('', 'weapon damage share');
  for (const [id, d] of Object.entries(total).sort((a, b) => b[1] - a[1])) {
    lines.push(`  ${id.replace('base:', '').padEnd(18)} ${percent(d, sum)}`);
  }
  return lines.join('\n');
}
