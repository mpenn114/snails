import type { GameSnapshot } from '@snails/core';
import { iconSvg, teamGlyphForColour } from '@snails/render';
import { inkOn } from '../shell/team-ink';
import { windArrow } from './minimap';
import type { TeamHealth } from './hud';
import { BTN_CLASS, SLOT_LEFT, SLOT_RIGHT, SLOT_TOP } from '../shell/layers';

const SAFE = 'max(8px, env(safe-area-inset-top))';

/** DOM HUD callbacks. */
export interface HudCallbacks {
  onModeButton: () => void;
}

/**
 * Safe-area-aware DOM overlay above the canvas. The root ignores pointer events; only the mode
 * button and the minimap (inserted by the caller) accept them.
 */
export class HudView {
  readonly root: HTMLElement;
  private readonly wind: HTMLElement;
  private readonly bars: HTMLElement;
  private readonly feed: HTMLElement;
  private readonly modeButton: HTMLButtonElement;
  private readonly left: HTMLElement;

  constructor(doc: Document, cb: HudCallbacks) {
    const el = (css: string, tag = 'div'): HTMLElement => {
      const e = doc.createElement(tag);
      e.style.cssText = css;
      return e;
    };
    this.root = el(
      `position:absolute;inset:0;z-index:2;pointer-events:none;color:var(--snl-paper);font:700 var(--snl-text-s) var(--snl-font);` +
        `text-shadow:0 1px 2px rgba(var(--snl-ink-rgb),.8);padding:${SAFE} max(8px, env(safe-area-inset-right)) ` +
        `max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left))`,
    );
    this.left = el(
      `position:absolute;top:${SAFE};left:max(8px, env(safe-area-inset-left));display:flex;flex-direction:column;gap:6px`,
    );
    this.bars = el('display:flex;flex-direction:column;gap:3px;width:112px;max-width:100%');
    this.bars.className = 'hud-bars';
    this.wind = el(
      'width:56px;height:56px;flex:none;order:2;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;' +
        'background:var(--snl-ink);color:var(--snl-paper);font:900 var(--snl-text-xs) var(--snl-font);box-shadow:0 4px 0 rgba(0,0,0,.3),0 6px 14px rgba(0,0,0,.3)',
    );
    this.wind.className = 'hud-wind';
    this.wind.setAttribute('role', 'img');
    // Kill feed sits in the free centre column, below the single top bar.
    this.feed = el(
      `position:absolute;top:calc(${SAFE} + 60px);left:calc(max(8px, env(safe-area-inset-left)) + 120px);` +
        `right:calc(max(8px, env(safe-area-inset-right)) + 112px);text-align:center;font-size:var(--snl-text-s)`,
    );
    this.modeButton = el(
      `position:absolute;top:calc(${SAFE} + 60px);right:max(8px, env(safe-area-inset-right));pointer-events:auto`,
      'button',
    ) as HTMLButtonElement;
    this.modeButton.className = `${BTN_CLASS} hud-mode`;
    this.modeButton.type = 'button';
    this.modeButton.addEventListener('click', cb.onModeButton);
    this.left.append(this.bars);
    const topSlot = doc.getElementById(SLOT_TOP);
    (topSlot ?? this.left).append(this.wind);
    this.root.append(this.feed);
    // The shell's slots (above the view layer) host the columns; without them stay self-contained.
    const doc2 = this.root.ownerDocument;
    const leftSlot = doc2.getElementById(SLOT_LEFT);
    const rightSlot = doc2.getElementById(SLOT_RIGHT);
    if (leftSlot) {
      this.left.style.cssText = 'display:flex;flex-direction:column;gap:6px';
      leftSlot.prepend(this.left);
    } else this.root.append(this.left);
    if (rightSlot) {
      this.modeButton.style.cssText = '';
      rightSlot.prepend(this.modeButton);
    } else this.root.append(this.modeButton);
    // Taps on the minimap and button must not start camera gestures on the container.
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  /** Puts the minimap at the top of the left column. */
  addMinimap(canvas: HTMLElement): void {
    this.left.insertBefore(canvas, this.bars);
  }

  /** Shows the camera mode on the toggle button. */
  setMode(mode: string): void {
    this.modeButton.innerHTML = `${iconSvg('ui:camera')}<span>Camera: ${mode}</span>`;
  }

  /** Redraws title, wind, health bars and feed. */
  update(snapshot: GameSnapshot, health: TeamHealth[], feed: string[]): void {
    this.paintWind(snapshot.wind);
    this.bars.replaceChildren(...health.map((h) => this.bar(h)));
    this.feed.replaceChildren(
      ...feed.map((t) => {
        const d = this.root.ownerDocument.createElement('div');
        d.textContent = t;
        return d;
      }),
    );
  }

  /** Removes the overlay. */
  dispose(): void {
    this.left.remove();
    this.wind.remove();
    this.modeButton.remove();
    this.root.remove();
  }

  /** Wind dial: an arrow pointing where the wind blows (as on the minimap) and its strength. */
  private paintWind(wind: GameSnapshot['wind']): void {
    const w = windArrow(wind);
    const calm = w.length <= 0.02;
    const deg = (Math.atan2(w.dy, w.dx) * 180) / Math.PI + 90;
    const arrow = calm
      ? iconSvg('ui:wind', { size: 22 })
      : `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style="transform:rotate(${deg.toFixed(0)}deg)"><path d="M12 2l8 9h-5v11H9V11H4z" fill="#9ae4ee"/></svg>`;
    this.wind.innerHTML = `${arrow}<span>${wind.strength.toFixed(1)}</span>`;
    this.wind.setAttribute('aria-label', `Wind strength ${wind.strength.toFixed(1)}`);
  }

  /** A team's chip: its glyph, name and health on dark ink, so all colours read alike. */
  private bar(h: TeamHealth): HTMLElement {
    const d = this.root.ownerDocument;
    const make = (tag: string, css: string, text = ''): HTMLElement => {
      const e = d.createElement(tag);
      e.style.cssText = css;
      e.textContent = text;
      return e;
    };
    const row = make(
      'div',
      `background:rgba(var(--snl-ink-rgb),.88);border-radius:999px;height:20px;position:relative;overflow:hidden;display:flex;align-items:center;gap:4px;padding:0 7px 0 2px;box-shadow:0 2px 0 rgba(0,0,0,.3);font-size:var(--snl-text-xs);font-weight:900;line-height:1;white-space:nowrap;${h.active ? 'outline:2px solid var(--snl-paper);' : ''}`,
    );
    const dot = make(
      'span',
      `width:16px;height:16px;flex:none;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;text-shadow:none;border:1px solid rgba(255,255,255,.6);background:${h.colour};color:${inkOn(h.colour)}`,
      teamGlyphForColour(h.colour),
    );
    // Name truncates so long team names never wrap; health stays visible.
    const name = make('span', 'overflow:hidden;text-overflow:ellipsis;flex:1;min-width:0', h.name);
    const fill = make(
      'div',
      `position:absolute;left:0;bottom:0;height:3px;background:${h.colour};box-shadow:0 -1px 0 rgba(255,255,255,.55);width:${(h.fraction * 100).toFixed(1)}%`,
    );
    name.className = 'hud-name';
    row.append(dot, name, make('span', '', String(h.hp)), fill);
    return row;
  }
}
