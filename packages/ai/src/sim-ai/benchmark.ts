import {
  TERRAIN_STYLES,
  type ContentRegistries,
  type MatchSetup,
  type SimEvent,
  type TerrainStyle,
} from '@snails/core';
import { DIFFICULTIES, PERSONALITIES, type Difficulty } from '../cpu/types.js';
import { runAiMatch } from './run-match.js';
import type { AiTeamSpec } from './types.js';

/** A seat's skill: a CPU level, or the casual human that match length is tuned against. */
type Skill = Difficulty | 'casual';

/** Line-ups the benchmark cycles through; every other match is between two casual humans. */
const MIXES: readonly (readonly [Skill, Skill])[] = [
  ['casual', 'casual'],
  ['rookie', 'regular'],
  ['casual', 'casual'],
  ['regular', 'veteran'],
  ['casual', 'casual'],
  ['veteran', 'mastermind'],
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
  /** Whether both seats were casual humans. */
  casual: boolean;
  /** Per skill: turns with a shot that hurt an enemy, and turns with a shot. */
  hits: Record<string, [number, number]>;
}

/** The line-up of match `index`: difficulty mixes and temperaments rotate and swap seats. */
export function benchTeams(index: number, count: number): AiTeamSpec[] {
  const mix = MIXES[index % MIXES.length]!;
  const swap = Math.floor(index / MIXES.length) % 2;
  return Array.from({ length: count }, (_, seat) => {
    const skill = mix[(seat + swap) % 2]!;
    return {
      difficulty: skill === 'casual' ? 'regular' : skill,
      personality: PERSONALITIES[(index + seat) % PERSONALITIES.length]!,
      ...(skill === 'casual' ? { casual: true } : {}),
    };
  });
}

/** What one match's events add up to. */
interface Tally {
  damage: Record<string, number>;
  hits: Record<string, [number, number]>;
}

/**
 * Follows a match's events: enemy damage is credited to the weapon whose blast or strike came
 * last in the same turn, and each turn with a shot counts as a hit or a miss for its player.
 */
function meter(out: Tally, seats: readonly AiTeamSpec[]): (e: SimEvent, m: MatchSetup) => void {
  let weapon = '';
  let turn = -1;
  let hitTurn = -1;
  let skill = '';
  const health = new Map<string, number>();
  return (e, m) => {
    const { teams, turn: now } = m.sim.state;
    if (e.type === 'projectileFired' || e.type === 'meleeStruck') {
      if (turn === now.turnNumber) return;
      [turn, weapon] = [now.turnNumber, e.weaponId];
      const seat = seats[teams.findIndex((t) => t.id === now.activeTeamId)];
      skill = seat?.casual ? 'casual' : (seat?.difficulty ?? '');
      (out.hits[skill] ??= [0, 0])[1] += 1;
    }
    if (e.type === 'explosion') weapon = e.weaponId;
    if (e.type !== 'snailDamaged' && e.type !== 'snailDrowned') return;
    const team = teams.find((t) => t.snails.some((s) => s.id === e.snailId));
    const left = health.get(e.snailId) ?? 100;
    const amount = e.type === 'snailDamaged' ? e.amount : left;
    health.set(e.snailId, e.type === 'snailDamaged' ? e.remaining : 0);
    if (turn !== now.turnNumber || !team || team.id === now.activeTeamId) return;
    out.damage[weapon] = (out.damage[weapon] ?? 0) + amount;
    if (hitTurn !== turn) out.hits[skill]![0] += 1;
    hitTurn = turn;
  };
}

/** Plays match `index` on a style. Deterministic. */
export function runBenchMatch(
  registries: ContentRegistries,
  style: TerrainStyle,
  index: number,
  teams = 2,
): BenchRow {
  const tally: Tally = { damage: {}, hits: {} };
  const seats = benchTeams(index, teams);
  const seed = 2000 + index * 5 + TERRAIN_STYLES.indexOf(style);
  const record = runAiMatch({
    registries,
    seed,
    style,
    teams: seats,
    snailsPerTeam: 3,
    turnCap: ROUND_CAP * teams,
    onEvent: meter(tally, seats),
  });
  return {
    style,
    seed,
    rounds: Math.ceil(record.turns / teams),
    winner: record.winner,
    idle: record.idleTurns,
    turns: record.turns,
    casual: seats.every((t) => t.casual === true),
    ...tally,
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

const HEADER = 'style        n  median  p90  first-mover  stalemate  idle';

function styleTable(rows: readonly BenchRow[]): string[] {
  const lines = TERRAIN_STYLES.flatMap((style) => {
    const mine = rows.filter((r) => r.style === style);
    return mine.length > 0 ? [styleLine(style, mine)] : [];
  });
  return [...lines, styleLine('all', rows)];
}

/** Table of rounds, first mover, stalemates and idle turns per style, then weapon shares. */
export function formatBench(rows: readonly BenchRow[]): string {
  const lines = [
    'casual humans (length target)',
    HEADER,
    ...styleTable(rows.filter((r) => r.casual)),
  ];
  lines.push('', 'all line-ups', HEADER, ...styleTable(rows), '', 'hit rate per turn with a shot');
  for (const skill of ['casual', ...DIFFICULTIES]) {
    const [hit, shots] = rows.reduce(
      (n, r) => [n[0]! + (r.hits[skill]?.[0] ?? 0), n[1]! + (r.hits[skill]?.[1] ?? 0)],
      [0, 0],
    );
    if (shots) lines.push(`  ${skill.padEnd(18)} ${percent(hit!, shots!)} of ${shots}`);
  }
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
