import type { GameSnapshot, SimEvent, Vec3 } from '@snails/core';

/** Pure builders of the scripted events the demo harness plays. */
const at = (s: GameSnapshot, id: string): Vec3 =>
  s.teams.flatMap((t) => t.snails).find((n) => n.id === id)?.position ?? { x: 0, y: 0, z: 0 };

/** Snail ids in a team. */
const ids = (s: GameSnapshot, team: number): string[] =>
  s.teams[team]?.snails.map((n) => n.id) ?? [];

/** One turn: `shooter` fires and damages each victim; lethal victims die. */
export function demoTurn(
  s: GameSnapshot,
  shooter: string,
  weaponId: string,
  hits: readonly { id: string; amount: number; lethal?: boolean; drown?: boolean }[],
  impact: Vec3,
): SimEvent[] {
  const events: SimEvent[] = [
    { type: 'turnStarted', teamId: null, snailId: shooter, turnNumber: 1 },
    {
      type: 'projectileFired',
      projectileId: 'p',
      weaponId,
      snailId: shooter,
      position: at(s, shooter),
      velocity: { x: 0, y: 0, z: 0 },
    },
    { type: 'explosion', position: impact, radius: 3, weaponId },
  ];
  for (const h of hits) {
    events.push({
      type: 'snailDamaged',
      snailId: h.id,
      amount: h.amount,
      remaining: h.lethal ? 0 : 40,
      sourceSnailId: shooter,
      cause: 'explosion',
    });
    if (h.drown) events.push({ type: 'snailDrowned', snailId: h.id });
    if (h.lethal || h.drown) {
      const teamId = s.teams.find((t) => t.snails.some((n) => n.id === h.id))?.id ?? '';
      events.push({
        type: 'snailDied',
        snailId: h.id,
        teamId,
        cause: h.drown ? 'drown' : 'explosion',
      });
    }
  }
  return events;
}

/** A short highlight reel that fills the statistics for the victory and awards screens. */
export function demoHistory(s: GameSnapshot): SimEvent[] {
  const [a, b, c, d] = [ids(s, 0), ids(s, 1), ids(s, 2), ids(s, 3)];
  const [a0, a1] = [a[0] ?? '', a[1] ?? ''];
  const turn = (who: string, w: string, hits: Parameters<typeof demoTurn>[3]): SimEvent[] => [
    ...demoTurn(s, who, w, hits, at(s, hits[0]?.id ?? who)),
    { type: 'turnEnded', teamId: null, turnNumber: 1 },
  ];
  return [
    ...turn(a0, 'base:radula-missile', [
      { id: b[0] ?? '', amount: 55 },
      { id: b[1] ?? '', amount: 62, lethal: true },
    ]),
    ...turn(b[2] ?? '', 'base:slime-grenade', [{ id: b[2] ?? '', amount: 31 }]),
    ...turn(a1, 'base:pebble-toss', [{ id: c[0] ?? '', amount: 100, drown: true }]),
    ...turn(a0, 'base:salt-shaker', [{ id: d[0] ?? '', amount: 70, lethal: true }]),
    ...turn(c[1] ?? '', 'base:pebble-roller', [{ id: a1, amount: 28 }]),
    {
      type: 'crateCollected',
      crateId: 'c',
      defId: 'x',
      snailId: d[1] ?? '',
      position: at(s, d[1] ?? ''),
      healed: 25,
      damage: 0,
      weapons: [],
      teamId: '',
      text: '+25 HP',
    },
  ];
}

/** Snapshot with some damage and losses, so the scoreboard shows a match in progress. */
export function demoWounds(s: GameSnapshot): GameSnapshot {
  const hp = [
    [88, 61, 100, 45],
    [32, 0, 70, 100],
    [0, 55, 100, 0],
    [100, 76, 14, 90],
  ];
  s.teams.forEach((t, i) =>
    t.snails.forEach((n, j) => {
      n.health = hp[i]?.[j] ?? 100;
      n.alive = n.health > 0;
    }),
  );
  return s;
}
