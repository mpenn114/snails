import type { GameSnapshot, SdfGrid, SimEvent } from '@snails/core';
import type { RenderStateSource } from '../render-loop.js';
import type { ScorchRing } from '../terrain/scorch-ring.js';
import type { CameraRig } from './camera-rig.js';
import { ReplayRecorder, type ReplayClip, type ReplayMoment, type ReplayReason } from './replay.js';
import { TerrainRewind } from './terrain-rewind.js';
import { HIT_STOP, KILL_STOP, TimeWarp } from './time-warp.js';

/** Speed replays play at, and the sim's tick rate. */
export const REPLAY_SPEED = 0.45;
const TICK_RATE = 60;
/** Real seconds after a shot lands before its replay starts. */
export const REPLAY_DELAY = 1.3;
/** Longest wait for the director and terrain before the replay is dropped. */
const REPLAY_PATIENCE = 9;

/** What a match's cinema acts on. */
export interface CinemaParts {
  rig: CameraRig;
  grid: SdfGrid;
  scorch: ScorchRing;
  /** True when the terrain meshes are up to date. */
  terrainIdle: () => boolean;
  /** Cosmetic reactions replayed with the clip. */
  effects: (events: readonly SimEvent[]) => void;
  /** Points the view at a state source (the live buffer or a clip). */
  setSource: (source: RenderStateSource) => void;
  live: RenderStateSource;
}

/** Presentation choices. */
export interface CinemaOptions {
  /** Show replays and slow motion (the TV does; phones do not). */
  broadcast: boolean;
  /** Told when a replay starts (with its reason) and when it ends (null). */
  onReplay?: (reason: ReplayReason | null) => void;
}

/**
 * Game feel on the render side: hit-stop, slow motion, FOV punch and the instant replay. It only
 * ever changes what is drawn, never what the server does.
 */
export class Cinema {
  readonly warp = new TimeWarp();
  private readonly recorder = new ReplayRecorder();
  private readonly rewind: TerrainRewind;
  private pending: { moment: ReplayMoment; wait: number } | null = null;
  private playing: { moment: ReplayMoment; clip: ReplayClip; scorch: number[] } | null = null;
  private replayedThisTurn = false;
  private teams = 0;
  /** The match has ended: the victory shot is not to be interrupted by a replay. */
  private over = false;
  private reduced: boolean;

  constructor(
    private readonly parts: CinemaParts,
    private readonly opts: CinemaOptions,
    reducedMotion: boolean,
  ) {
    this.reduced = reducedMotion;
    this.rewind = new TerrainRewind(parts.grid);
  }

  /** Whether a replay is on screen. */
  get replaying(): boolean {
    return this.playing !== null;
  }

  /** Reduced motion turns off hit-stop, punch and slow motion. */
  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
    if (reduced) this.warp.reset();
  }

  /** Records a live snapshot. */
  snapshot(s: GameSnapshot): void {
    this.teams = s.teams.length;
    if (this.opts.broadcast) this.recorder.snapshot(s);
  }

  /** Call before a live batch touches the scene: ends a replay the match has moved past. */
  before(events: readonly SimEvent[]): void {
    const movedOn =
      ReplayRecorder.isShot(events) ||
      events.some(
        (e) => e.type === 'matchEnded' || e.type === 'terrainCarved' || e.type === 'terrainFilled',
      );
    if (movedOn) this.pending = null;
    // A late collapse must land on the present ground, but does not cancel a queued replay.
    if (movedOn || events.some((e) => e.type === 'terrainCollapsed')) this.stop();
    if (ReplayRecorder.isShot(events)) this.rewind.capture();
  }

  /** Adds impact feel for a live batch and lines up a replay. */
  after(events: readonly SimEvent[]): void {
    this.impact(events);
    if (!this.opts.broadcast) return;
    this.recorder.events(events);
    this.over ||= events.some((e) => e.type === 'matchEnded');
    if (this.over) this.pending = null;
    if (events.some((e) => e.type === 'turnStarted')) this.replayedThisTurn = false;
    const landed = events.some((e) => e.type === 'explosion' || e.type === 'snailDrowned');
    const moment = landed && !this.replayedThisTurn ? this.recorder.judge() : null;
    // With five or more teams only the big moments are worth the others' wait.
    const minor = this.teams >= 5 && moment?.reason === 'long';
    if (moment && !minor && !this.over) this.pending = { moment, wait: 0 };
  }

  private impact(events: readonly SimEvent[]): void {
    if (this.reduced) return;
    let blast = 0;
    let hurt = false;
    let lethal = false;
    for (const e of events) {
      if (e.type === 'explosion') blast = Math.max(blast, e.radius);
      else if (e.type === 'snailDamaged') hurt = e.amount > 0;
      else if (e.type === 'snailDied' || e.type === 'snailDrowned') lethal = true;
    }
    if (hurt || lethal) this.warp.freeze(lethal ? KILL_STOP : HIT_STOP);
    if (lethal && this.opts.broadcast) this.warp.slow(0.35, 0.7);
    if (blast > 0) this.parts.rig.punch(Math.min(5, blast * (hurt ? 1.3 : 0.6)));
  }

  /** Advances by `dt` real seconds (register before the camera updates). */
  update(dt: number): void {
    if (this.playing) this.play(dt);
    else if (this.pending) this.tryStart(dt);
  }

  private tryStart(dt: number): void {
    const p = this.pending!;
    p.wait += dt;
    if (p.wait > REPLAY_PATIENCE) this.pending = null;
    const director = this.parts.rig.director;
    if (p.wait < REPLAY_DELAY || director?.busy || !this.parts.terrainIdle()) return;
    this.pending = null;
    const clip = this.recorder.clip(p.moment);
    if (!clip || !director || this.parts.rig.mode !== 'follow') return;
    this.replayedThisTurn = true;
    this.rewind.rewind();
    const scorch = this.hideScorch(p.moment);
    this.playing = { moment: p.moment, clip, scorch };
    this.warp.reset();
    director.startReplay(p.moment);
    this.parts.rig.snap();
    this.parts.setSource(clip);
    this.opts.onReplay?.(p.moment.reason);
  }

  private play(dt: number): void {
    const { clip, moment } = this.playing!;
    // Hold the first frame until the rewound ground has been meshed.
    if (!this.parts.terrainIdle() && clip.tick < moment.impactTick) return;
    const before = clip.tick;
    const due = clip.advance(dt * TICK_RATE * (this.reduced ? 1 : REPLAY_SPEED));
    if (before < moment.impactTick && clip.tick >= moment.impactTick) {
      this.rewind.restore();
      this.showScorch();
    }
    this.parts.effects(due);
    if (clip.done) this.stop();
  }

  /** Ends the replay and returns to the live match. */
  stop(): void {
    if (!this.playing) return;
    this.rewind.restore();
    this.showScorch();
    this.playing = null;
    this.parts.rig.director?.endReplay();
    this.parts.rig.snap();
    this.parts.setSource(this.parts.live);
    this.opts.onReplay?.(null);
  }

  /** Blanks the scorch marks left by the replayed blast; returns the blanked slots. */
  private hideScorch(m: ReplayMoment): number[] {
    const slots: number[] = [];
    this.parts.scorch.centres.forEach((c, i) => {
      if (c.w > 0 && Math.hypot(c.x - m.impact.x, c.y - m.impact.y, c.z - m.impact.z) < 1) {
        slots.push(i);
        c.w = -c.w;
      }
    });
    return slots;
  }

  private showScorch(): void {
    for (const i of this.playing?.scorch ?? []) {
      const c = this.parts.scorch.centres[i];
      if (c) c.w = Math.abs(c.w);
    }
  }
}

/** The match objects a cinema is wired to. */
export interface CinemaScene {
  view: { setSource: (source: RenderStateSource) => void };
  rig: CameraRig;
  grid: SdfGrid;
  terrain: { readonly idle: boolean };
  material: { scorch: ScorchRing };
  live: RenderStateSource;
}

/** Wires a cinema to a match; `reactors` replay cosmetic reactions with each clip. */
export function createCinema(
  scene: CinemaScene,
  reactors: readonly { handleEvents: (events: readonly SimEvent[]) => void }[],
  options: CinemaOptions = { broadcast: false },
  reducedMotion = false,
): Cinema {
  const parts: CinemaParts = {
    rig: scene.rig,
    grid: scene.grid,
    scorch: scene.material.scorch,
    terrainIdle: () => scene.terrain.idle,
    effects: (events) => {
      for (const r of reactors) r.handleEvents(events);
    },
    setSource: (source) => scene.view.setSource(source),
    live: scene.live,
  };
  return new Cinema(parts, options, reducedMotion);
}
