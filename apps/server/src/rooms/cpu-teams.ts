import type { CpuInfo, LobbyPlayer } from '@snails/protocol';
import { TEAM_COLOUR_PALETTE } from '../game/palette.js';

/** Most teams (human and CPU together) a match can hold: one per palette colour. */
export const MAX_TEAMS = TEAM_COLOUR_PALETTE.length;

/** Team ids handed out to phones in join order (one per palette colour). */
export const TEAM_SLOTS: readonly string[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

/** First human team slot not in `taken`, or `undefined` when all are used. */
export function freeTeamSlot(taken: ReadonlySet<string>): string | undefined {
  return TEAM_SLOTS.find((t) => !taken.has(t));
}

/** A CPU team in a lobby: no phone, always ready. */
export interface CpuTeam extends CpuInfo {
  /** Team id (also the lobby entry id). */
  id: string;
  /** Display name, e.g. "Blaze (CPU)". */
  name: string;
  /** Team colour (CSS hex), unique within the room. */
  colour: string;
}

/** Character names of the CPU play styles (the lobby shows their portraits). */
const CPU_NAMES = { aggressive: 'Blaze', cautious: 'Mabel', opportunist: 'Slick' } as const;

/** The hat that goes with each CPU character. */
export const CPU_HATS = {
  aggressive: 'viking',
  cautious: 'flower',
  opportunist: 'tophat',
} as const;

/** "Blaze (CPU)" style name; repeated personalities get a numeric suffix. */
export function cpuName(info: CpuInfo, existing: readonly CpuTeam[]): string {
  const base = `${CPU_NAMES[info.personality]} (CPU)`;
  const same = existing.filter((c) => c.personality === info.personality).length;
  return same === 0 ? base : `${CPU_NAMES[info.personality]} ${same + 1} (CPU)`;
}

/** First `cpu-N` id not used by a human team or another CPU. */
export function nextCpuId(taken: ReadonlySet<string>): string {
  let n = 1;
  while (taken.has(`cpu-${n}`)) n++;
  return `cpu-${n}`;
}

/** First palette colour nobody (phones or CPUs) has claimed. */
export function freeColour(claimed: ReadonlySet<string>, fallbackIndex: number): string {
  return (
    TEAM_COLOUR_PALETTE.find((c) => !claimed.has(c.toLowerCase())) ??
    TEAM_COLOUR_PALETTE[fallbackIndex % TEAM_COLOUR_PALETTE.length] ??
    '#888888'
  );
}

/** The lobby roster entry for a CPU team. */
export function cpuLobbyPlayer(cpu: CpuTeam): LobbyPlayer {
  return {
    id: cpu.id,
    name: cpu.name,
    role: 'controller',
    teamId: cpu.id,
    teamIds: [cpu.id],
    colour: cpu.colour,
    hat: CPU_HATS[cpu.personality],
    ready: true,
    connected: true,
    cpu: { difficulty: cpu.difficulty, personality: cpu.personality },
  };
}
