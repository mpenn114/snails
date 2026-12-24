import { initialInventory } from '../combat/inventory.js';
import { registerCombat } from '../combat/combat.js';
import { buildMatchContent, type MatchContent } from '../content/match-content.js';
import type { ContentRegistry } from '../content/registry.js';
import type {
  AreaDefinition,
  CrateDefinition,
  StatusDefinition,
  TechnologyDefinition,
  WeaponDefinition,
  WindDefinition,
} from '../content/types.js';
import { DEFAULT_CRATE_RULES, type CrateRules } from '../crate/crate-rules.js';
import { emptyTeamResearch } from '../research/calcium.js';
import { registerResearch } from '../research/research-system.js';
import { registerCrates } from '../crate/crate-system.js';
import { moveCommandHandler, movementSystem } from '../movement/movement.js';
import { snailSeparationSystem } from '../movement/snail-collision.js';
import { RngStreams } from '../rng-streams.js';
import { registerObjects } from '../objects/object-system.js';
import { placeHazards } from '../objects/placement.js';
import { registerHazards } from '../rules/hazards.js';
import {
  crateRulesFromSettings,
  hazardConfigFromSettings,
  parseMatchSettings,
  turnConfigFromSettings,
  paceForTeams,
  windConfigFromSettings,
  type MatchSettings,
  type MatchSettingsInput,
} from '../rules/match-settings.js';
import { registerSuddenDeath } from '../rules/sudden-death.js';
import { createInitialState, type TeamConfig } from '../state/game-state.js';
import type { TerrainDescriptor, Vec3 } from '../state/types.js';
import type { SdfGrid } from '../terrain/sdf-grid.js';
import { spawnOn } from '../trials/spawn.js';
import { generateMatchTerrain } from '../terrain/demo-map.js';
import { hasOpenView } from '../terrain/spawn-view.js';
import { DEFAULT_TERRAIN_CONFIG, findSpawnPoints } from '../terrain/generator.js';
import type { TerrainGenConfig } from '../terrain/generator.js';
import {
  DEFAULT_TURN_CONFIG,
  startTurn,
  turnSystem,
  type TurnConfig,
} from '../turn/turn-phases.js';
import { initHill, registerHill } from '../rules/hill.js';
import { registerLingeringEffects } from './lingering.js';
import { Simulation } from './simulation.js';
import { faceEnemies } from './start-facing.js';
import { DEFAULT_WIND_CONFIG, midFlightWindSystem, type WindConfig } from './wind.js';

/** One team in {@link MatchOptions}; snail ids are `<teamId>:<index>`. */
export interface MatchTeamOptions {
  id: string;
  name: string;
  colour: string;
  /** Names of the team's snails; default `<name> 1..n` with `settings.snailsPerTeam` of them. */
  snailNames?: string[];
}

/** Options for {@link createMatch}. */
export interface MatchOptions {
  seed: number;
  teams: MatchTeamOptions[];
  terrain?: Partial<TerrainGenConfig>;
  /** A ready-made arena used instead of generating terrain (solo trials). */
  arena?: ReturnType<typeof generateMatchTerrain>;
  /** Where each snail starts (team order), on the arena ground; needs `arena`. */
  spawns?: readonly { x: number; z: number }[];
  turn?: Partial<TurnConfig>;
  wind?: WindConfig;
  weapons: WeaponDefinition[];
  /** Status definitions effects and areas may refer to. */
  statuses?: StatusDefinition[];
  /** Area definitions `spawn` effects may refer to. */
  areas?: AreaDefinition[];
  /** Technology definitions the research queue may use (none = nothing to research). */
  technologies?: TechnologyDefinition[];
  /** Crate definitions that may drop (none = no crates). */
  crates?: CrateDefinition[];
  /** Drop interval and map cap overrides (default every 3 rounds, up to 2). */
  crateRules?: Partial<CrateRules>;
  /**
   * Starting stock overrides, `weaponId -> count`, applied to every team (replaces the weapon's
   * `ammo`; a finite count also limits an otherwise infinite weapon). Merged over the
   * `startingLoadout` setting.
   */
  loadout?: Record<string, number>;
  /**
   * Host match settings (turn and retreat time, health, wind, crates, sudden death, fall damage,
   * friendly fire, lazy start, snails per team, starting loadout). Omitted fields default to
   * Classic. Explicit `turn`, `wind` and `crateRules` options win over the settings.
   */
  settings?: MatchSettingsInput;
  /** Wind definitions the `wind` setting picks from (`base:<preset>`); without them it is ignored. */
  winds?: readonly WindDefinition[];
  /** Index of the team that takes the first turn (default 0). */
  firstTeam?: number;
}

/** Result of {@link createMatch}. */
export interface MatchSetup {
  sim: Simulation;
  weapons: ContentRegistry<WeaponDefinition>;
  /** All frozen match registries (weapons, statuses, areas). */
  content: MatchContent;
  turnConfig: TurnConfig;
}

/** More than two teams means more turns each: the stocked weapons get extra uses. */
const bigGameStock = (teams: number): number => (teams > 2 ? 2 : 0);

/** Bounds (m) of the horizontal spacing asked for between spawn points; crowding shrinks it. */
const SPAWN_SPACING = { min: 4, max: 12 };

/** Spread snails out over the map, so that nobody starts next to an enemy. */
function spawnSpacing(grid: SdfGrid, total: number): number {
  const width = Math.sqrt(grid.nx * grid.nz) * grid.cellSize;
  return Math.min(SPAWN_SPACING.max, Math.max(SPAWN_SPACING.min, (0.8 * width) / Math.sqrt(total)));
}
/** Uses of every weapon in the Weapons demo. */
const DEMO_STOCK = 99;

function namesOf(t: MatchTeamOptions, s: MatchSettings): string[] {
  return t.snailNames ?? Array.from({ length: s.snailsPerTeam }, (_, i) => `${t.name} ${i + 1}`);
}

function buildTeams(teams: MatchTeamOptions[], points: Vec3[], s: MatchSettings): TeamConfig[] {
  let next = 0;
  return teams.map((t) => ({
    id: t.id,
    name: t.name,
    colour: t.colour,
    snails: namesOf(t, s).map((name, i) => {
      const position = points[next++] as Vec3;
      return { id: `${t.id}:${i}`, name, position, maxHealth: s.startingHealth };
    }),
  }));
}

/** Weapons demo stock: 99 of every weapon, overridden by the `startingLoadout` setting. */
function demoLoadout(
  weapons: readonly WeaponDefinition[],
  s: MatchSettings,
): Record<string, number> {
  const offered = weapons.filter((w) => !w.hidden);
  const all = s.demo ? Object.fromEntries(offered.map((w) => [w.id, DEMO_STOCK])) : {};
  return { ...all, ...s.startingLoadout };
}

/** Every technology id some weapon requires (what the demo researches for each team). */
function gatedTechs(weapons: readonly WeaponDefinition[]): string[] {
  return [...new Set(weapons.flatMap((w) => (w.requiresTech ? [w.requiresTech] : [])))].sort();
}

/** Registers crates (per settings) and sudden death, in that order, after lingering effects. */
function registerMatchRules(
  sim: Simulation,
  content: MatchContent,
  settings: MatchSettings,
  override: Partial<CrateRules> | undefined,
): void {
  const wanted =
    settings.demo && settings.crates === 'off'
      ? { ...settings, crates: 'normal' as const }
      : settings;
  const crates = override
    ? { ...DEFAULT_CRATE_RULES, ...override }
    : crateRulesFromSettings(wanted);
  if (crates) registerCrates(sim, content, crates);
  if (settings.suddenDeathRound !== null) {
    registerSuddenDeath(sim, {
      startRound: settings.suddenDeathRound,
      kind: settings.suddenDeathType,
      waterRisePerRound: settings.suddenDeathWaterRise,
      drainRounds: settings.suddenDeathDrainRounds,
    });
  }
}

/** Which spawn spots are liked best: open views, and on caverns up off the shore shelf too. */
function spawnPreference(style: string | undefined, grid: SdfGrid, water: number) {
  if (style !== 'caverns') return (p: Vec3) => hasOpenView(grid, p);
  return (p: Vec3) => p.y >= water + 3 && hasOpenView(grid, p);
}

/** Where the snails start: the arena spots given, else spawn points found on the terrain. */
function spawnPoints(
  options: MatchOptions,
  grid: SdfGrid,
  descriptor: TerrainDescriptor,
  total: number,
  rng: RngStreams,
  demo: boolean,
): Vec3[] {
  const points = options.spawns
    ? options.spawns.map((s) => spawnOn(grid, s))
    : findSpawnPoints(
        grid,
        descriptor,
        total,
        rng.terrain,
        // The demo arena is for trying weapons out: targets stay close.
        demo ? SPAWN_SPACING.min : spawnSpacing(grid, total),
        // Open sky and room behind, for the player's eye and the camera; dropped if too few.
        spawnPreference(options.terrain?.style, grid, descriptor.waterLevel),
      );
  if (points.length < total) throw new Error(`only ${points.length}/${total} spawn points found`);
  return points;
}

/** Gives every team an empty research state (Research Race needs one even with research off). */
function openResearch(state: MatchSetup['sim']['state'], settings: MatchSettings): void {
  state.research = settings.research === 'off' ? 'on' : settings.research;
  for (const team of state.teams) team.research = emptyTeamResearch();
}

/**
 * Builds a ready-to-run match: generates terrain from the `terrain` RNG stream, places snails
 * on spawn points (facing the enemy centroid), registers handlers and systems in order
 * (commands, movement, projectiles/combat, hazards, turns), freezes the weapon registry and
 * starts the first turn with a rolled wind.
 * @throws Error if the terrain has too few spawn points for all snails.
 */
export function createMatch(options: MatchOptions): MatchSetup {
  const rng = new RngStreams(options.seed);
  const config: TerrainGenConfig = { ...DEFAULT_TERRAIN_CONFIG, ...options.terrain };
  const settings = paceForTeams(parseMatchSettings(options.settings), options.teams.length);
  const { grid, descriptor } =
    options.arena ?? generateMatchTerrain(config, rng.terrain, settings.demo);
  const total = options.teams.reduce((n, t) => n + namesOf(t, settings).length, 0);
  const points = spawnPoints(options, grid, descriptor, total, rng, settings.demo);
  const state = createInitialState({
    seed: options.seed,
    firstTeam: options.firstTeam ?? 0,
    teams: buildTeams(options.teams, points, settings),
    terrain: descriptor,
  });
  const loadout = { ...demoLoadout(options.weapons, settings), ...options.loadout };
  for (const team of state.teams)
    team.inventory = initialInventory(options.weapons, loadout, bigGameStock(state.teams.length));
  const race = settings.mode === 'researchRace';
  if (settings.research !== 'off' || race) openResearch(state, settings);
  if (settings.demo) for (const team of state.teams) team.researched = gatedTechs(options.weapons);
  const content = buildMatchContent(options);
  if (race)
    state.raceCapstones = content.technologies
      .list()
      .filter((t) => t.capstone)
      .map((t) => t.id);
  const weapons = content.weapons;
  const sim = new Simulation({
    state,
    terrain: grid,
    rng,
    weapons,
    technologies: content.technologies,
  });
  const turnConfig = {
    ...turnConfigFromSettings(settings, DEFAULT_TURN_CONFIG),
    ...options.turn,
  };
  const windConfig =
    options.wind ?? windConfigFromSettings(settings, options.winds ?? []) ?? DEFAULT_WIND_CONFIG;
  if (settings.mode === 'kingOfTheHill') initHill(state, grid, rng.terrain);
  if (!settings.friendlyFire) state.rules = { friendlyFire: false };
  sim.registerCommandHandler('move', moveCommandHandler);
  sim.addSystem('movement', movementSystem(undefined, content.statuses));
  sim.addSystem('snailSeparation', snailSeparationSystem());
  registerCombat(sim, content);
  registerObjects(sim, content);
  registerHazards(sim, hazardConfigFromSettings(settings));
  sim.addSystem('turns', turnSystem(turnConfig, windConfig));
  if (windConfig.changesMidFlight === true) sim.addSystem('wind', midFlightWindSystem(windConfig));
  registerLingeringEffects(sim, content);
  registerMatchRules(sim, content, settings, options.crateRules);
  registerResearch(sim, content);
  if (settings.mode === 'kingOfTheHill') registerHill(sim);
  if (settings.hazards === 'on') placeHazards(state, grid, settings.demo);
  faceEnemies(state.teams, grid);
  startTurn(state, turnConfig, () => undefined, { rng: rng.wind, config: windConfig });
  return { sim, weapons, content, turnConfig };
}
