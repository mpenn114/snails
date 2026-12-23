import {
  MATCH_PRESETS,
  MAX_SNAIL_NAMES,
  MatchSettings,
  TEAM_NAME_POOL,
  applyPreset,
  pickNames,
  type CpuDifficulty,
} from '@snails/protocol';
import { CPU_CHARACTERS, HAT_CHOICES } from '@snails/render';
import type { CpuChoice, SoloConfig } from './session';

/** Most teams in one match (one per team colour). */
export const MAX_SEATS = 8;
/** Most people sharing one computer. */
export const MAX_HUMANS = 4;
export const DIFFICULTIES: readonly CpuDifficulty[] = [
  'rookie',
  'regular',
  'veteran',
  'mastermind',
];

/** The setup screen's state. */
export interface SetupState {
  humans: string[];
  /** Hat per person (same order); null is a mix. */
  hats: (string | null)[];
  cpus: CpuChoice[];
  difficulty: CpuDifficulty;
  settings: MatchSettings;
}

/** A change the setup screen can make. */
export type SetupAction =
  | { act: 'addHuman' | 'removeHuman' | 'clearCpus' }
  | { act: 'addCpu' | 'preset' | 'map' | 'difficulty'; value: string }
  | { act: 'removeCpu'; value: string }
  | { act: 'reroll' | 'hat'; value: string };

const freshName = (taken: readonly string[], random: () => number): string =>
  pickNames(TEAM_NAME_POOL, 1, new Set(taken), random)[0] ?? `Team ${taken.length + 1}`;

/**
 * Starting state: one person against one CPU with the room's current rules.
 * @param settings the lobby settings
 * @param random name randomness
 */
export function initialSetup(settings: MatchSettings, random: () => number): SetupState {
  return {
    humans: [freshName([], random)],
    hats: [null],
    cpus: [{ personality: 'aggressive', difficulty: 'regular' }],
    difficulty: 'regular',
    settings: MatchSettings.parse(settings),
  };
}

function seats(s: SetupState): number {
  return s.humans.length + s.cpus.length;
}

/** The next hat in the cycle that this computer has earned. */
const nextHat = (hat: string | null, open: (id: string) => boolean): string | null => {
  const choices = HAT_CHOICES.filter((c) => c.id === null || open(c.id));
  const at = choices.findIndex((c) => c.id === hat);
  return choices[(at + 1) % choices.length]?.id ?? null;
};

/** Applies one action; impossible ones leave the state as it was. */
export function reduceSetup(
  s: SetupState,
  a: SetupAction,
  random: () => number,
  hatOpen: (id: string) => boolean = () => true,
): SetupState {
  switch (a.act) {
    case 'addHuman':
      return s.humans.length >= MAX_HUMANS || seats(s) >= MAX_SEATS
        ? s
        : { ...s, humans: [...s.humans, freshName(s.humans, random)], hats: [...s.hats, null] };
    case 'removeHuman':
      return s.humans.length <= 1
        ? s
        : { ...s, humans: s.humans.slice(0, -1), hats: s.hats.slice(0, -1) };
    case 'hat':
      return {
        ...s,
        hats: s.hats.map((h, i) => (i === Number(a.value) ? nextHat(h, hatOpen) : h)),
      };
    case 'reroll':
      return {
        ...s,
        humans: s.humans.map((n, i) => (i === Number(a.value) ? freshName(s.humans, random) : n)),
      };
    case 'addCpu': {
      const c = CPU_CHARACTERS.find((x) => x.id === a.value);
      if (!c || seats(s) >= MAX_SEATS) return s;
      return { ...s, cpus: [...s.cpus, { personality: c.id, difficulty: s.difficulty }] };
    }
    case 'removeCpu':
      return { ...s, cpus: s.cpus.filter((_, i) => i !== Number(a.value)) };
    case 'clearCpus':
      return { ...s, cpus: [] };
    case 'difficulty': {
      const d = DIFFICULTIES.find((x) => x === a.value);
      return d ? { ...s, difficulty: d, cpus: s.cpus.map((c) => ({ ...c, difficulty: d })) } : s;
    }
    case 'preset': {
      const p = MATCH_PRESETS.find((x) => x.id === a.value);
      return p ? { ...s, settings: applyPreset(s.settings, p) } : s;
    }
    case 'map':
      return {
        ...s,
        settings: MatchSettings.parse({ ...s.settings, mapStyle: a.value, demo: false }),
      };
  }
}

/** Why the match cannot start, or undefined. */
export function setupBlocker(s: SetupState): string | undefined {
  return seats(s) < 2 ? 'Add an opponent: a CPU or a second player.' : undefined;
}

/** The session configuration of a state, with names trimmed to what the protocol keeps. */
export function toConfig(s: SetupState): SoloConfig {
  return {
    humans: s.humans.map((n, i) => n.trim().slice(0, MAX_SNAIL_NAMES * 2) || `Player ${i + 1}`),
    hats: s.hats,
    cpus: s.cpus,
    settings: s.settings,
  };
}
