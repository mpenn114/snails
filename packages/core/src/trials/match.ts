import { addObject, OBJECT_RADIUS } from '../objects/object-rules.js';
import { createMatch, type MatchSetup } from '../sim/match.js';
import type { ContentRegistries } from '../content/registries.js';
import type { Vec3 } from '../state/types.js';
import { findGround } from '../terrain/collision.js';
import { facingToward } from '../entities/snail.js';
import { generateArenaTerrain } from './arena.js';
import type { TrialDefinition } from './schema.js';

/** Team id of the human player in a trial. */
export const TRIAL_PLAYER = 'you';
/** Team id of the targets; their turns are skipped with {@link trialAutoCommand}. */
export const TRIAL_TARGETS = 'targets';

/** Lists the weapon stock of a trial: listed weapons get their count, everything else none. */
function loadoutOf(def: TrialDefinition, weapons: readonly { id: string }[]) {
  return Object.fromEntries(weapons.map((w) => [w.id, def.loadout[w.id] ?? 0]));
}

/**
 * Builds the match of a trial from content registries: fixed arena, spawns, targets, hazards,
 * loadout and constant wind; no crates or research. Deterministic. The player is team
 * {@link TRIAL_PLAYER}, snail `you:0`.
 */
export function createTrialMatch(def: TrialDefinition, registries: ContentRegistries): MatchSetup {
  const weapons = registries.weapons.list();
  const survive = def.objective.type === 'survive' ? def.objective : null;
  const targets = def.targets.map((_, i) => `Target ${i + 1}`);
  const m = createMatch({
    seed: def.seed,
    teams: [
      { id: TRIAL_PLAYER, name: 'You', colour: '#f2b632', snailNames: ['You'] },
      { id: TRIAL_TARGETS, name: 'Targets', colour: '#8a5bd1', snailNames: targets },
    ],
    arena: generateArenaTerrain(def.arena),
    spawns: [def.player, ...def.targets].map((s) => ({ x: s.x, z: s.z })),
    weapons,
    statuses: registries.statuses.list(),
    areas: registries.areas.list(),
    loadout: loadoutOf(def, weapons),
    // Drift by nothing: the wind set below stays for the whole trial.
    wind: { mode: 'drift', maxStrength: def.wind[0], maxChangePerTurn: 0 },
    turn: { introDuration: 0.2, actionDuration: 60 },
    settings: {
      research: 'off',
      crates: 'off',
      hazards: 'off',
      suddenDeathRound: survive ? 1 : null,
      suddenDeathType: 'water',
      ...(survive ? { suddenDeathWaterRise: survive.waterRise } : {}),
    },
  });
  decorate(def, m);
  return m;
}

function groundAt(m: MatchSetup, x: number, z: number, radius: number): Vec3 {
  const top = m.sim.terrain.worldSize().y;
  const hit = findGround(m.sim.terrain, { x, y: top, z }, top);
  return { x, y: (hit?.point.y ?? 0) + radius, z };
}

function decorate(def: TrialDefinition, m: MatchSetup): void {
  const { state } = m.sim;
  const [player, targets] = state.teams;
  targets?.snails.forEach((s, i) => {
    const health = def.targets[i]?.health ?? 100;
    s.health = health;
    s.maxHealth = health;
  });
  const first = def.targets[0];
  const me = player?.snails[0];
  if (me && first) me.facing = facingToward(me.position, { x: first.x, y: 0, z: first.z });
  state.wind = { strength: def.wind[0], direction: def.wind[1] };
  for (const o of def.objects) {
    const position = groundAt(m, o.x, o.z, OBJECT_RADIUS[o.kind]);
    addObject(state, {
      kind: o.kind,
      position,
      velocityY: 0,
      ownerSnailId: '',
      weaponId: `hazard:${o.kind}`,
    });
  }
}
