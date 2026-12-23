import type { TrialDefinition } from '@snails/core';
import type { ServerMessage, TrialState } from '@snails/protocol';
import type { MatchRenderer } from '@snails/render';
import { moveFocus } from '../local/overlays';
import { bindPads } from '../local/input';
import type { SoloSession } from '../local/session';
import { resultHtml, trackerHtml } from './views';

/** What the player chose on the result panel. */
export type ResultAction = 'next' | 'retry' | 'list' | 'title';

/** What a running trial's overlay needs. */
export interface TrialPlayDeps {
  root: HTMLElement;
  renderer: MatchRenderer;
  session: SoloSession;
  def: TrialDefinition;
  hasNext: boolean;
  /** Called once when the trial is decided. */
  onResult(state: TrialState): void;
  onChoose(action: ResultAction): void;
}

/** Objective tracker, reach marker and result panel of one trial. */
export class TrialPlay {
  private readonly track = document.createElement('div');
  private readonly over = document.createElement('div');
  private readonly mark = document.createElement('div');
  private readonly offs: (() => void)[] = [];
  private decided = false;

  constructor(private readonly deps: TrialPlayDeps) {
    this.track.className = 't-track';
    this.over.className = 't-over';
    this.mark.className = 't-mark';
    this.over.hidden = true;
    this.mark.hidden = true;
    this.track.innerHTML = trackerHtml(deps.def, null);
    deps.root.append(this.track, this.over, this.mark);
    this.over.style.display = 'none';
    document.body.classList.add('in-trial');
    const host = deps.session.players[0];
    if (host) this.offs.push(host.listen((m) => this.handle(m)));
    this.offs.push(this.watchSpot(), () => document.body.classList.remove('in-trial'));
    this.over.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset['act'];
      if (act) deps.onChoose(act as ResultAction);
    });
  }

  private handle(m: ServerMessage): void {
    if (m.type === 'matchStarted') {
      // A restart: clear the last verdict.
      this.decided = false;
      document.body.classList.remove('trial-over');
      this.over.style.display = 'none';
      this.track.innerHTML = trackerHtml(this.deps.def, null);
    }
    if (m.type !== 'trialState' || m.trialId !== this.deps.def.id) return;
    this.track.innerHTML = trackerHtml(this.deps.def, m);
    if (m.status === 'playing' || this.decided) return;
    this.decided = true;
    this.deps.onResult(m);
    this.show(m);
  }

  /** Shows the verdict a moment after it lands, so the last blast is seen. */
  private show(state: TrialState): void {
    const timer = window.setTimeout(() => {
      this.over.innerHTML = resultHtml(this.deps.def, state, this.deps.hasNext);
      this.over.hidden = false;
      this.over.style.display = '';
      document.body.classList.add('trial-over');
      this.over.querySelector<HTMLElement>('button')?.focus();
      const stop = bindPads({
        press: (a) => {
          if (a === 'aimDown' || a === 'powerDown' || a === 'turnRight' || a === 'back')
            moveFocus(this.over, 1);
          else if (a === 'aimUp' || a === 'powerUp' || a === 'turnLeft' || a === 'forward')
            moveFocus(this.over, -1);
          else if (a === 'jump') (document.activeElement as HTMLElement | null)?.click();
        },
        release: () => {},
        drag: () => {},
        power: () => {},
      });
      this.offs.push(stop);
    }, 1400);
    this.offs.push(() => window.clearTimeout(timer));
  }

  /** Pins a marker over the spot of a `reach` objective. */
  private watchSpot(): () => void {
    const o = this.deps.def.objective;
    if (o.type !== 'reach') return () => {};
    let frame = 0;
    const tick = (): void => {
      frame = requestAnimationFrame(tick);
      const { renderer } = this.deps;
      const camera = renderer.view?.camera;
      const grid = renderer.terrainReplica?.grid;
      this.mark.hidden = !camera || !grid;
      if (!camera || !grid) return;
      let y = grid.worldSize().y;
      while (y > 0 && !grid.isSolid({ x: o.x, y, z: o.z })) y -= 0.25;
      const p = camera.position
        .clone()
        .set(o.x, y + 0.6, o.z)
        .project(camera);
      this.mark.hidden = p.z > 1;
      this.mark.style.left = `${((p.x + 1) / 2) * window.innerWidth}px`;
      this.mark.style.top = `${((1 - p.y) / 2) * window.innerHeight}px`;
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }

  destroy(): void {
    this.offs.forEach((off) => off());
    document.body.classList.remove('trial-over');
    this.track.remove();
    this.over.remove();
    this.mark.remove();
  }
}
