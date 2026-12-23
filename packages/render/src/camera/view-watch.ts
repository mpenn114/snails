import * as THREE from 'three';
import type { CameraPose, Point3 } from './camera-pose.js';
import { judgeCamera, judgeView, type ViewQuery, type ViewReport } from './viewpoint.js';

/** Bad frames in a row before the camera hurries to the verified view. */
const PATIENCE = 2;
/** How long one hurry lasts, in seconds. */
const HURRY = 0.35;
/** Bad for this long despite hurrying, the camera cuts instead. */
const GIVE_UP = 0.25;
/** Least time between two correcting cuts, in seconds. */
const COOLDOWN = 1;

/**
 * Watches the picture actually on screen. Eased moves, bounds and lagging springs can put the
 * lens somewhere the solver never checked; when that breaks the rules for a couple of frames,
 * a cut to the verified view is asked for.
 */
export class ViewWatch {
  private goal: CameraPose | null = null;
  private query: ViewQuery | null = null;
  private bad = 0;
  private since = 0;
  private rush = 0;
  private badFor = 0;
  private cut = false;
  /** Correcting cuts made so far. */
  cuts = 0;
  /** Verdict on the last checked frame (null outside directed shots). */
  report: ViewReport | null = null;
  /** Set false to measure without corrections. */
  enabled = true;

  /** The verified pose and what it has to show. */
  aim(goal: CameraPose, query: ViewQuery): void {
    this.goal = goal;
    this.query = query;
  }

  /** Whether the next frame should cut to the goal (reads once). */
  get wantsCut(): boolean {
    const cut = this.cut;
    this.cut = false;
    return cut;
  }

  /** Whether the camera should be moving at its quickest to mend a bad picture. */
  get hurrying(): boolean {
    return this.enabled && this.rush > 0;
  }

  /** Judges this frame's lens position and look-at point. */
  check(eye: Point3, target: Point3, live: boolean, dt: number): void {
    this.since += dt;
    this.rush -= dt;
    if (!live || !this.goal || !this.query) {
      this.report = null;
      this.bad = 0;
      this.badFor = 0;
      return;
    }
    this.report = judgeCamera(eye, target, this.query);
    this.bad = this.report.valid ? 0 : this.bad + 1;
    this.badFor = this.report.valid ? 0 : this.badFor + dt;
    if (!this.enabled || this.bad < PATIENCE) return;
    // Only move in haste when it helps: a goal that is no better would just fidget.
    const goal = judgeView(this.goal, this.query);
    if (!goal.valid && goal.score < this.report.score + 3) return;
    this.rush = HURRY;
    if (this.badFor < GIVE_UP || this.since < COOLDOWN) return;
    this.cut = true;
    this.cuts++;
    this.badFor = 0;
    this.since = 0;
  }
}

/** A standalone lens for headless camera checks, for packages that do not depend on three. */
export function createCheckCamera(): THREE.PerspectiveCamera {
  return new THREE.PerspectiveCamera(55, 16 / 9);
}
