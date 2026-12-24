import type { GameSnapshot, SimEvent } from '@snails/core';
import type { CameraPose, Point3 } from './camera-pose.js';
import * as shots from './director-shots.js';
import type { ShotContext } from './director-shots.js';
import { keepAboveWater, sideYaw } from './shot-math.js';

/** The kind of shot on screen. */
export type ShotKind =
  | 'follow'
  | 'establish'
  | 'intro'
  | 'aim'
  | 'chase'
  | 'impact'
  | 'reaction'
  | 'drown'
  | 'crate'
  | 'sudden'
  | 'replay'
  | 'victory';

/** The caller's view of the frame; the director adds the sea level from the snapshot. */
export type ViewContext = Omit<ShotContext, 'water'>;

const gap = (a: Point3, b: Point3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** What the director wants the camera to do this frame. */
export interface DirectorFrame {
  kind: ShotKind;
  pose: CameraPose;
  /** Jump straight there instead of easing. */
  cut: boolean;
  /** Smoothing time in seconds. */
  smooth: number;
  /** Points that must be in view, and how far the viewpoint may swing to show them. */
  subjects: Point3[];
  turn: number;
  /** Fraction of the frame height to look above the subject (room for a title). */
  headroom: number;
}

/** Director tuning. */
export interface DirectorOptions {
  /** No swoops: intros cut straight to the snail. */
  reducedMotion?: boolean;
  /** Phones: a short turn intro of this many seconds and no establishing shot. */
  introSeconds?: number;
}

/** Seconds each held shot lasts. */
export const IMPACT_HOLD = 1.2;
/** Turn intro with four or more teams (s). */
const CROWD_INTRO = 1.4;
const DURATIONS = { establish: 2.4, intro: 2.2, reaction: 1.5, drown: 2.2, sudden: 3 } as const;

interface Held {
  kind: 'establish' | 'intro' | 'impact' | 'reaction' | 'drown' | 'sudden';
  t: number;
  dur: number;
  at?: Point3;
  radius?: number;
  victims?: string[];
  snailId?: string;
}

/** How far each shot may swing its yaw to find a clear view (chase and aim keep their side). */
const TURN: Partial<Record<ShotKind, number>> = {
  aim: 0.4,
  chase: 0.4,
  follow: 0.8,
  replay: 0.8,
  impact: 0.8,
  intro: Math.PI,
  reaction: Math.PI,
  drown: Math.PI,
  crate: Math.PI,
  victory: Math.PI,
};

const SMOOTH: Record<ShotKind, number> = {
  follow: 0.5,
  establish: 0.8,
  intro: 0.55,
  aim: 0.6,
  chase: 0.14,
  impact: 0.35,
  reaction: 0.5,
  drown: 0.45,
  crate: 0.4,
  sudden: 0.9,
  replay: 0.3,
  victory: 0.9,
};

/** Television-style director: picks a shot and its pose; never moves the camera itself. */
export class Director {
  private held: Held | null = null;
  private queue: Held[] = [];
  private aimPath: readonly Point3[] | null = null;
  private winners: string[] | null = null;
  private side = 1;
  private axis: { from: Point3; to: Point3 } | null = null;
  private activeId: string | null = null;
  private turnStart: Point3 | null = null;
  private clock = 0;
  private fired = false;
  /** Whether the aiming team may see where its shot lands. */
  private aided = false;
  private newTurn = false;
  private sdf: ShotContext['sdf'];
  private lastYaw = 0;
  private lastKind: ShotKind = 'follow';
  private turns = 0;
  private replay: { origin: Point3; impact: Point3; t: number } | null = null;

  private still: boolean;
  private readonly brief: number | undefined;

  constructor(opts: DirectorOptions = {}) {
    this.still = opts.reducedMotion === true;
    this.brief = opts.introSeconds;
  }

  /** Turns swoops and swaying off (or back on). */
  setReducedMotion(reduced: boolean): void {
    this.still = reduced;
  }

  /** The current shot kind. */
  get kind(): ShotKind {
    return this.lastKind;
  }

  /** True while a blast or a drowning is still being shown (a replay waits for these). */
  get busy(): boolean {
    const holds = (x: string | undefined): boolean => x === 'impact' || x === 'drown';
    return holds(this.held?.kind) || this.queue.some((q) => holds(q.kind));
  }

  /** The likely flight path of the current aim (null when nobody is aiming). */
  setAim(path: readonly Point3[] | null, aided = false): void {
    this.aided = aided;
    // Once the shot is away the aim is history, whatever the controller still sends.
    this.aimPath = !this.fired && path && path.length > 1 ? path : null;
  }

  /** Switches to the heroic victory shot of these snails. */
  celebrate(snailIds: readonly string[]): void {
    this.winners = [...snailIds];
    this.held = null;
    this.queue = [];
  }

  /** Shows a replayed shot from a second, low angle until {@link endReplay}. */
  startReplay(m: { origin: Point3; impact: Point3 }): void {
    this.replay = { origin: { ...m.origin }, impact: { ...m.impact }, t: 0 };
    this.held = null;
    this.queue = [];
    this.lastKind = 'replay';
  }

  /** Returns to the live match. */
  endReplay(): void {
    this.replay = null;
  }

  /** Whether this turn's shot has left the barrel. */
  get hasFired(): boolean {
    return this.fired;
  }

  /** Forgets the match. */
  reset(): void {
    this.held = null;
    this.queue = [];
    this.aimPath = this.winners = this.axis = null;
    this.replay = null;
    this.activeId = null;
    this.turns = 0;
  }

  /** Reacts to a live event batch. */
  events(events: readonly SimEvent[], snapshot: GameSnapshot | null): void {
    const hurt = new Map<string, number>();
    for (const e of events) if (e.type === 'snailDamaged') hurt.set(e.snailId, e.amount);
    const worst = [...hurt].sort((a, b) => b[1] - a[1])[0]?.[0];
    let drowned: string | null = null;
    let blast: { at: Point3; radius: number } | null = null;
    for (const e of events) {
      if (e.type === 'explosion') blast = { at: { ...e.position }, radius: e.radius };
      else if (e.type === 'terrainFilled') blast ??= { at: { ...e.centre }, radius: e.width / 2 };
      else if (e.type === 'snailDrowned') drowned = e.snailId;
      else if (e.type === 'suddenDeathStarted') this.interrupt('sudden', {});
    }
    if (blast) {
      this.interrupt('impact', { at: blast.at, radius: blast.radius, victims: [...hurt.keys()] });
      this.held!.dur = IMPACT_HOLD;
    }
    if (worst && !drowned) this.queue.push(this.make('reaction', { snailId: worst }));
    if (drowned && snapshot) {
      const at = shots.findSnail(snapshot, drowned)?.snail.position;
      if (at) this.queue.push(this.make('drown', { at: { ...at }, snailId: drowned }));
    }
  }

  private make(kind: Held['kind'], data: Partial<Held>): Held {
    const dur = kind === 'impact' ? IMPACT_HOLD : DURATIONS[kind];
    return { kind, t: 0, dur, ...data };
  }

  private interrupt(kind: Held['kind'], data: Partial<Held>): void {
    this.held = this.make(kind, data);
    this.queue = this.queue.filter((q) => q.kind === 'drown');
  }

  /** Advances by `dt` seconds and returns the shot, or null when there is nothing to frame. */
  update(dt: number, s: GameSnapshot | null, view: ViewContext): DirectorFrame | null {
    if (!s) return null;
    const ctx: ShotContext = { ...view, water: s.terrain?.waterLevel ?? 0 };
    this.clock += dt;
    this.sdf = ctx.sdf;
    this.turnChange(s);
    if (s.projectiles.length > 0) {
      this.fired = true;
      this.aimPath = null;
    }
    this.tickHeld(dt, s);
    const prev = this.lastKind;
    const shot = this.choose(s, ctx);
    if (!shot) return null;
    const [kind, pose] = shot;
    keepAboveWater(pose, ctx.water);
    this.lastKind = kind;
    this.lastYaw = pose.yaw;
    const still = this.still;
    // Winners get a hard cut: easing there would drag the lens through the scenery.
    const opening = this.newTurn && (kind === 'intro' || kind === 'establish');
    if (opening) this.newTurn = false;
    const cut =
      opening ||
      (kind !== prev &&
        (kind === 'reaction' ||
          kind === 'victory' ||
          kind === 'impact' ||
          kind === 'drown' ||
          // Back from a close-up: easing across the map would show the snail as a dot.
          (kind === 'follow' && (prev === 'reaction' || prev === 'impact' || prev === 'drown')) ||
          (still && kind !== 'follow')));
    const subjects = this.subjects(kind, s);
    const headroom = kind === 'victory' ? 0.14 : 0;
    const turn = TURN[kind] ?? 0;
    return { kind, pose, cut, smooth: SMOOTH[kind], subjects, turn, headroom };
  }

  private replayShot(
    r: NonNullable<Director['replay']>,
    s: GameSnapshot,
    ctx: ShotContext,
  ): CameraPose {
    return shots.replayPose(r.origin, r.impact, s.projectiles[0]?.position, this.side, ctx);
  }

  /** A spot on the ground raised clear of the soil, so that it can be seen at all. */
  private surface(p: Point3, lift: number): Point3 {
    let y = p.y;
    for (let i = 0; this.sdf && i < 16 && this.sdf(p.x, y, p.z) < 0.2; i++) y += 0.25;
    return { x: p.x, y: y + lift, z: p.z };
  }

  /** The path the aim shot may frame: straight ahead unless aided, so it gives nothing away. */
  private shownPath(from: Point3, s: GameSnapshot): readonly Point3[] {
    if (this.aided && this.aimPath) return this.aimPath;
    const facing = shots.findSnail(s, this.activeId)?.snail.facing ?? 0;
    const to = { x: from.x + Math.cos(facing) * 9, y: from.y, z: from.z - Math.sin(facing) * 9 };
    return [from, to];
  }

  /** The things a shot is about. */
  private subjects(kind: ShotKind, s: GameSnapshot): Point3[] {
    const snail = (id: string | null | undefined): Point3[] => {
      const p = shots.findSnail(s, id)?.snail.position;
      return p ? [shots.headOf(p, 0.35), shots.headOf(p, 1)] : [];
    };
    const h = this.held;
    if (kind === 'victory') return (this.winners ?? []).slice(0, 2).flatMap(snail);
    if (kind === 'reaction') return snail(h?.snailId);
    if (kind === 'intro' || kind === 'follow') return snail(this.activeId);
    if (kind === 'aim') {
      const end = this.aided ? this.aimPath?.[this.aimPath.length - 1] : undefined;
      const from = shots.findSnail(s, this.activeId)?.snail.position;
      const dry = end && end.y > (s.terrain?.waterLevel ?? 0) + 0.1;
      const near = end && from && Math.hypot(end.x - from.x, end.z - from.z) < shots.AIM_NEAR;
      return [...snail(this.activeId), ...(dry && near ? [this.surface(end, 0.6)] : [])];
    }
    if (kind === 'impact' && h?.at) {
      const at = h.at;
      // Only victims still beside the blast; one thrown across the map has its own shot.
      const near = (h.victims ?? []).flatMap(snail).filter((p) => gap(p, at) < 8);
      const by = near.length ? null : this.bystander(s, at);
      return [this.surface(at, 0.8), ...near.slice(0, 2), ...(by ? [shots.headOf(by, 0.5)] : [])];
    }
    if (kind === 'chase') return this.chaseSubjects(s);
    if (kind === 'drown' && h?.at) {
      const splash = { ...h.at, y: (s.terrain?.waterLevel ?? h.at.y) + 0.5 };
      const shore = shots.nearestSnail(s, h.at, h.snailId);
      return shore && gap(shore, h.at) < 18 ? [splash, shots.headOf(shore, 0.4)] : [splash];
    }
    if (kind === 'replay' && this.replay) return [shots.headOf(this.replay.impact, 0.8)];
    const crate = s.crates?.find((c) => !c.grounded);
    return kind === 'crate' && crate ? [{ ...crate.position }] : [];
  }

  /** The snail that gives a blast which caught nobody its scale. */
  private bystander(s: GameSnapshot, at: Point3): Point3 | null {
    const p = shots.nearestSnail(s, at);
    return p && gap(p, at) < 22 ? p : null;
  }

  /** The shell and where it is heading (the shooter's shore when that is open sea). */
  private chaseSubjects(s: GameSnapshot): Point3[] {
    const p = s.projectiles[0];
    if (!p) return [];
    const water = s.terrain?.waterLevel ?? 0;
    const end = shots.predictLanding(p.position, p.velocity, water, this.sdf);
    const wet = end.y <= water + 0.1 && this.axis;
    // Climbing, the shell is the story; its landing joins the picture once it is past the top.
    if (p.velocity.y >= 0) return [{ ...p.position }];
    if (gap(end, p.position) > 14) return [{ ...p.position }];
    return [{ ...p.position }, this.surface(wet ? this.axis!.from : end, 0.5)];
  }

  private turnChange(s: GameSnapshot): void {
    const id = s.turn.activeSnailId;
    if (id === this.activeId) return;
    this.activeId = id;
    this.fired = false;
    this.newTurn = true;
    this.aimPath = null;
    this.axis = null;
    // The next player is up: last turn's reaction would only be dead time under their banner.
    this.queue = this.queue.filter((q) => q.kind !== 'reaction');
    if (this.held?.kind === 'reaction') this.held = null;
    const found = shots.findSnail(s, id);
    this.turnStart = found ? { ...found.snail.position } : null;
    if (!found) return;
    // Only the match opens on the whole garden: later on the player's clock is already running.
    const crowd = s.teams.length >= 4;
    const brief = this.brief;
    if (this.turns === 0 && !brief) this.queue.push(this.make('establish', {}));
    const intro = this.make('intro', { snailId: found.snail.id });
    if (crowd) intro.dur = CROWD_INTRO;
    if (brief) intro.dur = brief;
    this.queue.push(intro);
    this.turns += 1;
  }

  /** The player has touched a control: drop the opening shots at once. */
  skipIntro(): void {
    const opening = (h: Held): boolean => h.kind === 'intro' || h.kind === 'establish';
    this.queue = this.queue.filter((h) => !opening(h));
    if (this.held && opening(this.held)) this.held = null;
  }

  private tickHeld(dt: number, s: GameSnapshot): void {
    const h = this.held;
    if (h) {
      h.t += dt;
      const flying = s.projectiles.length > 0;
      const opening = h.kind === 'intro' || h.kind === 'establish';
      // The player getting on with it (moving, aiming, firing) ends the opening shots.
      if (h.t >= h.dur || (opening && (flying || this.aimPath !== null || this.hasMoved(s))))
        this.held = null;
    }
    if (!this.held) this.held = this.queue.shift() ?? null;
  }

  private hasMoved(s: GameSnapshot): boolean {
    const p = shots.findSnail(s, this.activeId)?.snail.position;
    const o = this.turnStart;
    return !!p && !!o && Math.hypot(p.x - o.x, p.z - o.z) > 0.7;
  }

  private choose(s: GameSnapshot, ctx: ShotContext): [ShotKind, CameraPose] | null {
    const victory = this.victory(s, ctx);
    if (victory) return ['victory', victory];
    if (this.replay) return ['replay', this.replayShot(this.replay, s, ctx)];
    const h = this.held;
    if (h?.kind === 'drown' || h?.kind === 'sudden') return [h.kind, this.heldPose(h, s, ctx)];
    if (s.projectiles.length > 0) return ['chase', this.chase(s, ctx)];
    if (h && h.kind !== 'intro' && h.kind !== 'establish')
      return [h.kind, this.heldPose(h, s, ctx)];
    const crate = s.crates?.find((c) => !c.grounded);
    if (crate && !this.aimPath) {
      const p = shots.headOf(crate.position, 0);
      return ['crate', { target: p, yaw: this.lastYaw, pitch: 0.12, distance: 8 }];
    }
    if (h) return [h.kind, this.heldPose(h, s, ctx)];
    const active = shots.findSnail(s, this.activeId)?.snail;
    if (!active) return ['establish', shots.widePose(s, this.clock * 0.06, ctx, 0.4)];
    if (this.aimPath) return ['aim', this.aim(active.position, s, ctx)];
    return ['follow', shots.shoulderPose(active, 0.6 + Math.sin(this.clock * 0.12) * 0.25)];
  }

  private aim(shooter: Point3, s: GameSnapshot, ctx: ShotContext): CameraPose {
    const path = this.shownPath(shooter, s);
    const end = path[path.length - 1] as Point3;
    if (this.lastKind !== 'aim') this.side = shots.pickSide(shooter, end, ctx);
    this.axis = { from: { ...shooter }, to: { ...end } };
    return shots.aimPose(shooter, path, this.side);
  }

  private chase(s: GameSnapshot, ctx: ShotContext): CameraPose {
    let p = s.projectiles[0]!;
    for (const q of s.projectiles) if (q.age > p.age) p = q;
    const owner = shots.findSnail(s, p.ownerSnailId);
    const ahead = {
      x: p.position.x + p.velocity.x * 0.45,
      y: Math.max(p.position.y + p.velocity.y * 0.45, s.terrain?.waterLevel ?? 0),
      z: p.position.z + p.velocity.z * 0.45,
    };
    const target = owner ? shots.nearestEnemy(s, owner.teamId, ahead) : null;
    if (this.lastKind !== 'chase') {
      const from = owner ? { ...owner.snail.position } : { ...p.position };
      const known = this.axis && Math.hypot(ahead.x - from.x, ahead.z - from.z) > 1;
      const to = known ? this.axis!.to : (target ?? ahead);
      // Keep the side the aim shot used so the line of fire is never crossed.
      if (this.lastKind !== 'aim') this.side = shots.pickSide(from, to, ctx);
      this.axis = { from, to: { ...to } };
    }
    const axis = this.axis ?? { from: p.position, to: ahead };
    const landing = shots.predictLanding(p.position, p.velocity, ctx.water, ctx.sdf);
    const falling = p.velocity.y < 0;
    return shots.chasePose(p.position, landing, target, axis, this.side, ctx, falling);
  }

  private heldPose(h: Held, s: GameSnapshot, ctx: ShotContext): CameraPose {
    const at = h.at ?? { x: 0, y: 0, z: 0 };
    const snail = shots.findSnail(s, h.snailId)?.snail;
    switch (h.kind) {
      case 'impact': {
        const victims = (h.victims ?? []).flatMap((id) => {
          const p = shots.findSnail(s, id)?.snail.position;
          return p && Math.hypot(p.x - at.x, p.z - at.z) < 14 ? [p] : [];
        });
        const yaw = this.axis ? sideYaw(this.axis.from, this.axis.to, this.side) : this.lastYaw;
        const near = victims.length ? null : this.bystander(s, at);
        if (near) victims.push(near);
        return shots.impactPose(at, h.radius ?? 3, victims, yaw, ctx, !!near || !victims.length);
      }
      case 'reaction':
        return snail
          ? shots.facePose(snail, 5.5, 0.55, 0.18)
          : shots.impactPose(at, 2, [], this.lastYaw, ctx);
      case 'drown': {
        const level = s.terrain?.waterLevel ?? at.y;
        const target = { x: at.x, y: level + 0.5, z: at.z };
        // Across the water towards dry land with a snail on it, never straight down at sea.
        const shore = shots.nearestSnail(s, at, h.snailId);
        if (!shore) return { target, yaw: this.lastYaw, pitch: 0.2, distance: 10 - h.t };
        return shots.shorePose(target, shore, ctx);
      }
      case 'intro':
        return this.introPose(h, snail ?? null, s, ctx);
      case 'sudden':
        return shots.widePose(s, this.lastYaw + h.t * 0.03, ctx, 0.22);
      default: {
        const wide = shots.widePose(s, this.clock * 0.08, ctx, 0.38);
        const next = shots.findSnail(s, this.activeId)?.snail.position;
        // The establishing shot pushes in, so the turn's snail is never just a speck.
        return next && !this.still ? shots.pushIn(wide, next, h.t / h.dur) : wide;
      }
    }
  }

  private introPose(
    h: Held,
    snail: GameSnapshot['teams'][number]['snails'][number] | null,
    s: GameSnapshot,
    ctx: ShotContext,
  ): CameraPose {
    if (!snail) return shots.widePose(s, this.clock * 0.08, ctx, 0.38);
    // A brief intro starts where the player will steer from, with nothing to swing round.
    if (this.brief) return shots.shoulderPose(snail, 0.35);
    const still = this.still;
    return !still && h.t < 0.7 ? shots.highPose(snail) : shots.facePose(snail);
  }

  private victory(s: GameSnapshot, ctx: ShotContext): CameraPose | null {
    if (!this.winners) return null;
    const winners = this.winners.flatMap((id) => {
      const f = shots.findSnail(s, id);
      // The ids are the living winners; a lagging snapshot's flags do not overrule them.
      return f ? [f.snail] : [];
    });
    if (winners.length === 0) return shots.widePose(s, this.clock * 0.1, ctx, 0.3);
    const swing = this.still ? 0 : Math.sin(this.clock * 0.25) * 0.35;
    return shots.victoryPose(winners, swing, ctx);
  }
}
