import { isWeaponLocked, peekNextActive } from '@snails/core';
import type { GameState, Snail, WeaponDefinition } from '@snails/core';
import type {
  CrateState,
  DecodedSnapshot,
  Inventory,
  ObjectState,
  ScheduledState,
} from '@snails/protocol';

/** Wire view of the telegraphed scheduled effects. */
export function wireScheduled(list: GameState['scheduled']): ScheduledState[] {
  return list.map((e) => ({
    id: e.id,
    groupId: e.groupId,
    position: e.position,
    radius: e.telegraph.radius,
    turnsLeft: e.turnsLeft,
    style: e.telegraph.style,
  }));
}

/** Wire view of the crates. */
export function wireCrates(list: GameState['crates']): CrateState[] {
  return list.map((c) => ({
    id: c.id,
    defId: c.defId,
    position: c.position,
    grounded: c.grounded,
  }));
}

/** Barrels, mushrooms and mines as wire states. */
export function wireObjects(list: GameState['objects']): ObjectState[] {
  return (list ?? []).map((o) => ({
    id: o.id,
    kind: o.kind,
    position: o.position,
    lit: o.fuse !== undefined,
    armed: (o.armIn ?? 0) === 0,
  }));
}

/** Wire state code of a snail. */
export function snailWireState(n: Snail): 'dead' | 'grounded' | 'airborne' {
  if (!n.alive) return 'dead';
  return n.grounded === false ? 'airborne' : 'grounded';
}

/** King of the Hill zone and per-team scores (roster order) for the snapshot; empty in other modes. */
export function wireHill(s: GameState): { hill?: NonNullable<DecodedSnapshot['hill']> } {
  const h = s.hill;
  if (!h) return {};
  return {
    hill: {
      position: h.position,
      radius: h.radius,
      scores: s.teams.map((t) => h.scores[t.id] ?? 0),
    },
  };
}

/** Every snail of the match, in roster order, with its stance flags. */
export function wireSnails(s: GameState): DecodedSnapshot['snails'] {
  return s.teams.flatMap((t) =>
    t.snails.map((n) => ({
      id: n.id,
      position: n.position,
      velocity: n.velocity,
      facing: n.facing,
      health: n.health,
      state: snailWireState(n),
      aim: n.aim ?? { angle: 0, power: 0 },
      ...(n.shelled ? { shelled: true } : {}),
      ...(n.hatchling ? { hatchling: true } : {}),
    })),
  );
}

/** The snapshot's "next up" snail, when there is one. */
export function nextSnail(s: GameState): { nextSnailId?: string } {
  const next = peekNextActive(s);
  return next ? { nextSnailId: next.snailId } : {};
}

/** Every team's weapon stock and tech locks (the `inventory` wire message). */
export function wireInventory(s: GameState, weapons: readonly WeaponDefinition[]): Inventory {
  return {
    type: 'inventory',
    teams: s.teams.map((t) => ({
      teamId: t.id,
      stock: { ...t.inventory },
      locked: Object.fromEntries(
        weapons.flatMap((w) =>
          w.requiresTech !== undefined && isWeaponLocked(t, w) ? [[w.id, w.requiresTech]] : [],
        ),
      ),
    })),
  };
}
