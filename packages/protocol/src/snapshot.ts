import { z } from 'zod';

/** Turn phases in wire index order (matches core's `TurnPhase`). */
export const TURN_PHASES = ['intro', 'action', 'fire', 'resolve', 'retreat', 'settle'] as const;
/** Turn phase. */
export type WirePhase = (typeof TURN_PHASES)[number];

/** Snail state codes on the wire (index order). */
export const SNAIL_STATES = ['dead', 'grounded', 'airborne'] as const;
/** Snail state. */
export type SnailWireState = (typeof SNAIL_STATES)[number];

const int = z.number().int();

/**
 * Wire snail: `[id, px,py,pz (mm), vx,vy,vz (mm/s), facing (mrad), hp, state, aimAngle (mrad),
 * aimPower (permille)]`.
 */
export const WireSnail = z.tuple([
  z.string(),
  int,
  int,
  int,
  int,
  int,
  int,
  int,
  z.number(),
  int,
  int,
  int,
]);
/** Wire projectile: `[id, weaponId, px,py,pz (mm), vx,vy,vz (mm/s)]`. */
export const WireProjectile = z.tuple([z.string(), z.string(), int, int, int, int, int, int]);

/** Wire status: `[snailId, statusId, turnsLeft, magnitude (milli)]`. */
export const WireStatus = z.tuple([z.string(), z.string(), int, int]);
/** Wire area: `[id, kind, px,py,pz (mm), radius (mm), turnsLeft]`. */
export const WireArea = z.tuple([z.string(), z.string(), int, int, int, int, int]);

/**
 * Wire scheduled effect: `[id, groupId, px,py,pz (mm), radius (mm), turnsLeft, style, ms]` with
 * style 0 = strike, 1 = arrival.
 */
export const WireScheduled = z.tuple([z.string(), z.string(), int, int, int, int, int, int, int]);
/** Warning styles in wire index order. */
const STYLES = ['strike', 'arrival', 'radish'] as const;
/** Wire crate: `[id, defId, px,py,pz (mm), grounded (0 or 1)]`. */
export const WireCrate = z.tuple([z.string(), z.string(), int, int, int, int]);

/** Map object kinds in wire index order. */
export const OBJECT_KINDS = ['barrel', 'mushroom', 'mine'] as const;
/** Wire map object: `[id, kind, px,py,pz (mm), lit (0 or 1), armed (0 or 1), ms left]`. */
export const WireObject = z.tuple([z.string(), int, int, int, int, int, int, int]);

/** Research presets (mirrors core's `ResearchSetting`). */
export const WireResearchSetting = z.enum(['off', 'on', 'fast']);

/** Private research state of one team (mirrors core's `TeamResearch`). */
export const WireTeamResearch = z.object({
  calcium: z.number(),
  queue: z.array(z.string()),
  active: z.object({ techId: z.string(), turnsLeft: z.number(), paid: z.number() }).nullable(),
  damageCalciumThisTurn: z.number(),
  roundsSinceDamage: z.number(),
  abilityUses: z.record(z.string(), z.number()).optional(),
});
/** Private research state of one team. */
export type WireTeamResearch = z.infer<typeof WireTeamResearch>;

/**
 * Per-team research entry. `researching` is public (opponents show a shimmer); `research` is
 * private: the server strips it for every viewer but the owning team's controllers.
 */
export const WireTeamEntry = z.object({
  id: z.string(),
  researching: z.boolean().optional(),
  /** The tech in progress; the server sends it to the TV only. */
  current: z.object({ techId: z.string(), turnsLeft: z.number() }).optional(),
  /** Completed tech ids (public; absent = none). */
  researched: z.array(z.string()).optional(),
  research: WireTeamResearch.optional(),
  /** Flags set by the team's completed techs (public: techs are revealed on completion). */
  flags: z.array(z.string()).optional(),
});
/** Per-team research entry. */
export type WireTeamEntry = z.infer<typeof WireTeamEntry>;

/** Compact authoritative snapshot (sent to display and controllers alike, ADR-0008). */
export const Snapshot = z.object({
  type: z.literal('snapshot'),
  tick: int.nonnegative(),
  /** `[strength (milli m/s^2), direction (mrad)]`. */
  wind: z.tuple([int, int]),
  /** Next turn's wind, same format; only sent to viewers with the Weather Vane (or Oracle). */
  nextWind: z.tuple([int, int]).optional(),
  /** `[activeTeamId, activeSnailId, phaseIndex, timeRemainingMs, turnNumber]`. */
  turn: z.tuple([z.string().nullable(), z.string().nullable(), int.nonnegative(), int, int]),
  /** Id of the snail due to act after this turn (absent = unknown). */
  next: z.string().optional(),
  snails: z.array(WireSnail),
  projectiles: z.array(WireProjectile),
  /** Active snail statuses (absent from older servers = none). */
  statuses: z.array(WireStatus).optional(),
  /** Snails in a special state: `[id, bits]`, 1 = shelled, 2 = hatchling (absent = none). */
  stances: z.array(z.tuple([z.string(), int])).optional(),
  /** Lingering areas (absent from older servers = none). */
  areas: z.array(WireArea).optional(),
  /** Telegraphed delayed effects (absent from older servers = none). */
  scheduled: z.array(WireScheduled).optional(),
  /** Crates on the map (absent from older servers = none). */
  crates: z.array(WireCrate).optional(),
  /** Barrels, mushrooms and mines (absent = none). */
  objects: z.array(WireObject).optional(),
  /** Water surface height in mm; absent = the level announced in `matchStarted` (sudden death raises it). */
  water: int.optional(),
  /** King of the Hill zone `[x, y, z, radius]` (mm) then each team's score in roster order. */
  hill: z.array(int).optional(),
  /** Research preset; absent = off. */
  research: WireResearchSetting.optional(),
  /** Per-team research entries; absent = research off. */
  teams: z.array(WireTeamEntry).optional(),
});
/** Compact snapshot message. */
export type Snapshot = z.infer<typeof Snapshot>;

/** Vector in metres. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Decoded snail state. */
export interface SnailState {
  id: string;
  position: Vec3;
  velocity: Vec3;
  facing: number;
  health: number;
  state: SnailWireState;
  aim: { angle: number; power: number };
  /** Drawn into its shell. */
  shelled?: boolean;
  /** Respawned King of the Hill hatchling. */
  hatchling?: boolean;
}

/** Decoded projectile state. */
export interface ProjectileState {
  id: string;
  weaponId: string;
  position: Vec3;
  velocity: Vec3;
}

/** Decoded snail status. */
export interface StatusState {
  snailId: string;
  statusId: string;
  turnsLeft: number;
  magnitude: number;
}

/** Decoded lingering area. */
export interface AreaState {
  id: string;
  kind: string;
  position: Vec3;
  radius: number;
  turnsLeft: number;
}

/** Decoded scheduled effect (a telegraphed strike or arrival). */
export interface ScheduledState {
  id: string;
  groupId: string;
  position: Vec3;
  radius: number;
  turnsLeft: number;
  style: (typeof STYLES)[number];
  /** Seconds to go for a same-turn effect. */
  secondsLeft?: number;
}

/** Decoded crate. */
export interface CrateState {
  id: string;
  defId: string;
  position: Vec3;
  /** True once resting on terrain; false while parachuting. */
  grounded: boolean;
}

/** Decoded map object. */
export interface ObjectState {
  id: string;
  kind: (typeof OBJECT_KINDS)[number];
  position: Vec3;
  /** Counting down to detonation. */
  lit: boolean;
  /** Armed (mines start unarmed; barrels and mushrooms are always armed). */
  armed: boolean;
  /** Seconds until it arms or detonates, when counting. */
  seconds?: number;
}

/** Decoded snapshot (metres, seconds, radians). */
export interface DecodedSnapshot {
  tick: number;
  wind: { strength: number; direction: number };
  /** Next turn's wind (research on only). */
  nextWind?: { strength: number; direction: number };
  turn: {
    activeTeamId: string | null;
    activeSnailId: string | null;
    phase: WirePhase;
    timeRemaining: number;
    turnNumber: number;
  };
  /** Snail due to act after this turn. */
  nextSnailId?: string;
  snails: SnailState[];
  projectiles: ProjectileState[];
  statuses: StatusState[];
  areas: AreaState[];
  scheduled: ScheduledState[];
  crates: CrateState[];
  /** Map objects; absent = none. */
  objects?: ObjectState[];
  /** Water surface height in metres; absent = unchanged from the terrain parameters. */
  waterLevel?: number;
  /** King of the Hill zone centre, radius and per-team scores (roster order); absent = other mode. */
  hill?: { position: Vec3; radius: number; scores: number[] };
  /** Research preset; absent = off. */
  research?: z.infer<typeof WireResearchSetting>;
  /** Per-team research entries (private `research` only where the viewer may see it). */
  teams?: WireTeamEntry[];
}

const q = (v: number): number => Math.round(v * 1000);
const dq = (v: number): number => v / 1000;
const dv = (a: number, b: number, c: number): Vec3 => ({ x: dq(a), y: dq(b), z: dq(c) });

/** Quantises a snapshot into its compact wire message (positions to mm, angles to mrad). */
export function encodeSnapshot(s: DecodedSnapshot): Snapshot {
  return {
    type: 'snapshot',
    tick: s.tick,
    wind: [q(s.wind.strength), q(s.wind.direction)],
    ...(s.nextWind
      ? { nextWind: [q(s.nextWind.strength), q(s.nextWind.direction)] as [number, number] }
      : {}),
    turn: [
      s.turn.activeTeamId,
      s.turn.activeSnailId,
      Math.max(0, TURN_PHASES.indexOf(s.turn.phase)),
      q(s.turn.timeRemaining),
      s.turn.turnNumber,
    ],
    ...(s.nextSnailId === undefined ? {} : { next: s.nextSnailId }),
    snails: s.snails.map((n) => [
      n.id,
      q(n.position.x),
      q(n.position.y),
      q(n.position.z),
      q(n.velocity.x),
      q(n.velocity.y),
      q(n.velocity.z),
      q(n.facing),
      n.health,
      Math.max(0, SNAIL_STATES.indexOf(n.state)),
      q(n.aim.angle),
      q(n.aim.power),
    ]),
    projectiles: s.projectiles.map((p) => [
      p.id,
      p.weaponId,
      q(p.position.x),
      q(p.position.y),
      q(p.position.z),
      q(p.velocity.x),
      q(p.velocity.y),
      q(p.velocity.z),
    ]),
    ...encodeStances(s.snails),
    statuses: s.statuses.map((t) => [t.snailId, t.statusId, t.turnsLeft, q(t.magnitude)]),
    areas: s.areas.map((a) => [
      a.id,
      a.kind,
      q(a.position.x),
      q(a.position.y),
      q(a.position.z),
      q(a.radius),
      a.turnsLeft,
    ]),
    scheduled: s.scheduled.map(encodeScheduled),
    crates: s.crates.map(encodeCrate),
    ...(s.objects?.length ? { objects: s.objects.map(encodeObject) } : {}),
    ...(s.waterLevel === undefined ? {} : { water: q(s.waterLevel) }),
    ...(s.hill === undefined ? {} : { hill: encodeHill(s.hill) }),
    ...(s.research === undefined ? {} : { research: s.research }),
    ...(s.teams === undefined ? {} : { teams: s.teams }),
  };
}

function encodeStances(snails: SnailState[]): { stances?: [string, number][] } {
  const list = snails
    .filter((n) => n.shelled || n.hatchling)
    .map((n): [string, number] => [n.id, (n.shelled ? 1 : 0) + (n.hatchling ? 2 : 0)]);
  return list.length ? { stances: list } : {};
}

function stanceOf(m: Snapshot, id: string): Pick<SnailState, 'shelled' | 'hatchling'> {
  const bits = m.stances?.find(([snail]) => snail === id)?.[1] ?? 0;
  return { ...(bits & 1 ? { shelled: true } : {}), ...(bits & 2 ? { hatchling: true } : {}) };
}

function encodeHill(h: NonNullable<DecodedSnapshot['hill']>): number[] {
  return [q(h.position.x), q(h.position.y), q(h.position.z), q(h.radius), ...h.scores];
}

function decodeAreas(list: Snapshot['areas']): AreaState[] {
  return (list ?? []).map(([id, kind, px, py, pz, radius, turnsLeft]) => ({
    id,
    kind,
    position: dv(px, py, pz),
    radius: dq(radius),
    turnsLeft,
  }));
}

function decodeHill(m: number[] | undefined): { hill?: NonNullable<DecodedSnapshot['hill']> } {
  if (m === undefined || m.length < 4) return {};
  const [x = 0, y = 0, z = 0, r = 0] = m;
  return { hill: { position: dv(x, y, z), radius: dq(r), scores: m.slice(4) } };
}

function encodeScheduled(e: ScheduledState): z.infer<typeof WireScheduled> {
  return [
    e.id,
    e.groupId,
    q(e.position.x),
    q(e.position.y),
    q(e.position.z),
    q(e.radius),
    e.turnsLeft,
    STYLES.indexOf(e.style),
    q(e.secondsLeft ?? 0),
  ];
}

/** Wire tuples back to scheduled effects. */
function decodeScheduled(list: z.infer<typeof WireScheduled>[] | undefined): ScheduledState[] {
  return (list ?? []).map(([id, groupId, px, py, pz, radius, turnsLeft, style, secs]) => ({
    id,
    groupId,
    position: dv(px, py, pz),
    radius: dq(radius),
    turnsLeft,
    style: STYLES[style] ?? 'strike',
    ...(secs > 0 ? { secondsLeft: dq(secs) } : {}),
  }));
}

function encodeCrate(c: CrateState): z.infer<typeof WireCrate> {
  return [c.id, c.defId, q(c.position.x), q(c.position.y), q(c.position.z), c.grounded ? 1 : 0];
}

function encodeObject(o: ObjectState): z.infer<typeof WireObject> {
  return [
    o.id,
    OBJECT_KINDS.indexOf(o.kind),
    q(o.position.x),
    q(o.position.y),
    q(o.position.z),
    o.lit ? 1 : 0,
    o.armed ? 1 : 0,
    q(o.seconds ?? 0),
  ];
}

function decodeObjects(list: Snapshot['objects']): { objects?: ObjectState[] } {
  if (!list) return {};
  return {
    objects: list.map(([id, kind, px, py, pz, lit, armed, ms]) => ({
      id,
      kind: OBJECT_KINDS[kind] ?? 'barrel',
      position: dv(px, py, pz),
      lit: lit === 1,
      armed: armed === 1,
      ...(ms > 0 ? { seconds: dq(ms) } : {}),
    })),
  };
}

function decodeNextWind(m: Snapshot): Pick<DecodedSnapshot, 'nextWind'> {
  if (!m.nextWind) return {};
  return { nextWind: { strength: dq(m.nextWind[0]), direction: dq(m.nextWind[1]) } };
}

/** Expands a compact snapshot; unknown phase/state codes fall back to `intro`/`dead`. */
export function decodeSnapshot(m: Snapshot): DecodedSnapshot {
  const [team, snail, phase, time, turnNumber] = m.turn;
  return {
    tick: m.tick,
    wind: { strength: dq(m.wind[0]), direction: dq(m.wind[1]) },
    ...decodeNextWind(m),
    ...(m.next === undefined ? {} : { nextSnailId: m.next }),
    turn: {
      activeTeamId: team,
      activeSnailId: snail,
      phase: TURN_PHASES[phase] ?? 'intro',
      timeRemaining: dq(time),
      turnNumber,
    },
    snails: m.snails.map(([id, px, py, pz, vx, vy, vz, facing, health, state, angle, power]) => ({
      id,
      position: dv(px, py, pz),
      velocity: dv(vx, vy, vz),
      facing: dq(facing),
      health,
      state: SNAIL_STATES[state] ?? 'dead',
      aim: { angle: dq(angle), power: dq(power) },
      ...stanceOf(m, id),
    })),
    projectiles: m.projectiles.map(([id, weaponId, px, py, pz, vx, vy, vz]) => ({
      id,
      weaponId,
      position: dv(px, py, pz),
      velocity: dv(vx, vy, vz),
    })),
    statuses: (m.statuses ?? []).map(([snailId, statusId, turnsLeft, magnitude]) => ({
      snailId,
      statusId,
      turnsLeft,
      magnitude: dq(magnitude),
    })),
    areas: decodeAreas(m.areas),
    scheduled: decodeScheduled(m.scheduled),
    crates: (m.crates ?? []).map(([id, defId, px, py, pz, grounded]) => ({
      id,
      defId,
      position: dv(px, py, pz),
      grounded: grounded === 1,
    })),
    ...(m.water === undefined ? {} : { waterLevel: dq(m.water) }),
    ...decodeObjects(m.objects),
    ...decodeHill(m.hill),
    ...(m.research === undefined ? {} : { research: m.research }),
    ...(m.teams === undefined ? {} : { teams: m.teams }),
  };
}
