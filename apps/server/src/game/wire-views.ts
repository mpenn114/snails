import { isWeaponLocked, peekNextActive } from '@snails/core';
import type { GameState, MatchSetup, Snail, WeaponDefinition } from '@snails/core';
import type {
  CrateState,
  DecodedSnapshot,
  Inventory,
  ObjectState,
  ScheduledState,
  WirePhase,
} from '@snails/protocol';
import { researchFields } from './privacy.js';

/** Wire view of the telegraphed scheduled effects. */
export function wireScheduled(list: GameState['scheduled']): ScheduledState[] {
  return list.map((e) => ({
    id: e.id,
    groupId: e.groupId,
    position: e.position,
    radius: e.telegraph.radius,
    turnsLeft: e.turnsLeft,
    style: e.telegraph.style,
    ...(e.secondsLeft !== undefined ? { secondsLeft: e.secondsLeft } : {}),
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
    ...(o.fuse === undefined && o.armSeconds === undefined
      ? {}
      : { seconds: o.fuse ?? o.armSeconds }),
    id: o.id,
    kind: o.kind,
    position: o.position,
    lit: o.fuse !== undefined,
    armed: (o.armIn ?? 0) === 0 && o.armSeconds === undefined,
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

/** The full (unfiltered) snapshot of a match, before wire encoding. */
export function wireSnapshot(match: MatchSetup): DecodedSnapshot {
  const s = match.sim.state;
  return {
    tick: s.tick,
    wind: { ...s.wind },
    ...(s.nextWind ? { nextWind: { ...s.nextWind } } : {}),
    turn: {
      activeTeamId: s.turn.activeTeamId,
      activeSnailId: s.turn.activeSnailId,
      phase: s.turn.phase as WirePhase,
      timeRemaining: s.turn.timeRemaining,
      turnNumber: s.turn.turnNumber,
    },
    ...nextSnail(s),
    snails: wireSnails(s),
    ...researchFields(s, match.content.technologies),
    projectiles: s.projectiles.map((p) => ({
      id: p.id,
      weaponId: p.weaponId,
      position: p.position,
      velocity: p.velocity,
    })),
    statuses: s.teams.flatMap((t) =>
      t.snails.flatMap((n) =>
        (n.statuses ?? []).map((st) => ({
          snailId: n.id,
          statusId: st.id,
          turnsLeft: st.turnsLeft,
          magnitude: st.magnitude,
        })),
      ),
    ),
    areas: s.areas.map((a) => ({
      id: a.id,
      kind: a.kind,
      position: a.position,
      radius: a.radius,
      turnsLeft: a.turnsLeft,
    })),
    scheduled: wireScheduled(s.scheduled),
    crates: wireCrates(s.crates),
    objects: wireObjects(s.objects),
    waterLevel: s.terrain.waterLevel,
    ...wireHill(s),
  };
}
