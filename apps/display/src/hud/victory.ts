import type { Award } from './awards';
import { drawConfetti, seedConfetti, stepConfetti, type Scrap } from './confetti';
import type { SnailStats } from './tracker-types';
import { awardsHtml, titleHtml, type ColourOf, type RollSnail, type Winner } from './victory-html';

/** How long the title card holds, then the awards, before the lobby is revealed (ms). */
export const TITLE_MS = 6500;
export const AWARDS_MS = 16000;

/** Everything the end sequence shows. */
export interface VictoryData {
  winner: Winner;
  roll: RollSnail[];
  mvp: SnailStats | null;
  awards: Award[];
  colourOf: ColourOf;
}

/** Which part of the sequence to show at `ms`. */
export function stageAt(ms: number): 'title' | 'awards' | 'done' {
  if (ms < TITLE_MS) return 'title';
  return ms < TITLE_MS + AWARDS_MS ? 'awards' : 'done';
}

function paintConfetti(canvas: HTMLCanvasElement, scraps: Scrap[], dimmed: boolean): void {
  if (canvas.width !== window.innerWidth) canvas.width = window.innerWidth;
  if (canvas.height !== window.innerHeight) canvas.height = window.innerHeight;
  const g = canvas.getContext('2d');
  if (!g) return;
  if (!document.body.classList.contains('reduced-motion')) stepConfetti(scraps, 0.033);
  drawConfetti(g, scraps, canvas.width, canvas.height);
  canvas.style.opacity = dimmed ? '0.45' : '1';
}

/** The end-of-match sequence: title card with confetti, then awards, then gone. */
export class VictoryScreen {
  private readonly el = document.createElement('div');
  private readonly stage: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private data: VictoryData | null = null;
  private scraps: Scrap[] = [];
  private ms = 0;
  private last = 0;
  private shown = '';
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(
    root: HTMLElement,
    private readonly random: () => number = Math.random,
  ) {
    this.el.className = 'victory';
    this.el.hidden = true;
    this.el.innerHTML = '<div class="stage"></div><canvas></canvas>';
    root.appendChild(this.el);
    this.stage = this.el.querySelector('.stage') as HTMLElement;
    this.canvas = this.el.querySelector('canvas') as HTMLCanvasElement;
  }

  /** Whether the sequence is running. */
  get active(): boolean {
    return this.data !== null;
  }

  /** Starts the sequence from the title card. */
  start(d: VictoryData): void {
    this.stop();
    this.data = d;
    this.ms = 0;
    this.last = performance.now();
    const colours = d.winner.colour ? [d.winner.colour] : ['#ff8a3d', '#8fe4ff', '#8df09a'];
    this.scraps = seedConfetti(colours, d.winner.name ? 220 : 60, this.random);
    this.el.hidden = false;
    this.el.style.setProperty('--tc', d.winner.colour ?? '#fff6e4');
    this.tick();
    this.timer = setInterval(() => this.tick(), 33);
  }

  /** Dims what is behind the sequence once the lobby has returned underneath it. */
  overLobby(behind: boolean): void {
    this.el.classList.toggle('over-lobby', behind);
  }

  /** Skips to the next stage. */
  next(): void {
    if (!this.data) return;
    this.ms = this.ms < TITLE_MS ? TITLE_MS : TITLE_MS + AWARDS_MS;
    this.render();
  }

  /** Removes the overlay. */
  stop(): void {
    clearInterval(this.timer);
    this.data = null;
    this.shown = '';
    this.el.hidden = true;
    this.stage.innerHTML = '';
  }

  private render(): void {
    const data = this.data;
    if (!data) return;
    const next = stageAt(this.ms);
    if (next === 'done') return this.stop();
    if (next === this.shown) return;
    this.shown = next;
    this.stage.innerHTML =
      next === 'title'
        ? titleHtml(data.winner, data.roll)
        : awardsHtml(data.mvp, data.awards, data.colourOf);
  }

  private tick(): void {
    // Real elapsed time: a busy GPU delays timers, and the show must not outstay the lobby.
    const now = performance.now();
    this.ms += now - this.last;
    this.last = now;
    this.render();
    if (this.data) paintConfetti(this.canvas, this.scraps, this.shown === 'awards');
  }
}
