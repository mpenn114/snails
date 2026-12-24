import type { AimStore } from './aim-store';
import {
  COACH_LINES,
  COACH_STEPS,
  COACH_TURNS,
  coachWanted,
  completeStep,
  currentStep,
  loadCoach,
  saveCoach,
  skippedCoach,
  type CoachProgress,
  type CoachStep,
  type CoachStorage,
} from './coach-steps';

/** The real control each step points at (looking around has none: it is the whole screen). */
const TARGETS: Readonly<Record<CoachStep, string | null>> = {
  move: '.ctl-stick',
  aim: '.ctl-aimbtn',
  look: null,
  power: '.ctl-power',
  fire: '.ctl-fire',
};
/** Steps whose arrow comes from the side, so it covers nothing above the control. */
const FROM_LEFT: ReadonlySet<CoachStep> = new Set(['power', 'fire']);
/** How far a finger has to travel to count as a drag (px). */
const DRAG_PX = 20;
/** How often the arrow is moved back onto its control, which animates and rotates. */
const FOLLOW_MS = 250;

const CSS = `.ctl-coach{position:fixed;z-index:7;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);width:max-content;max-width:min(270px,40vw);
  display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 14px 6px;border-radius:16px;background:var(--snl-paper);color:var(--snl-ink);
  border:3px solid var(--snl-ink);box-shadow:0 6px 16px rgba(0,0,0,.4);font-family:var(--snl-font);text-align:center;pointer-events:none}
.ctl-coach[hidden],.ctl-coach-arrow[hidden]{display:none}
.ctl-coach b{font-size:var(--snl-text-l);line-height:1.2}
.ctl-coach button{pointer-events:auto;min-height:48px;padding:0 12px;border:0;background:none;color:inherit;font:700 var(--snl-text-s) var(--snl-font);text-decoration:underline;opacity:.7}
.ctl-coach i{font-style:normal;font-size:34px;line-height:1;animation:ctl-swipe 1.2s ease-in-out infinite}
.ctl-coach-arrow{position:fixed;z-index:7;width:44px;height:44px;margin:-22px;pointer-events:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}
.ctl-coach-arrow svg{width:100%;height:100%;animation:ctl-nod .8s ease-in-out infinite}
.ctl-coach-target{outline:4px solid #ffd23e;outline-offset:4px;animation:ctl-glow 1s ease-in-out infinite alternate}
@keyframes ctl-glow{to{outline-offset:10px;outline-color:#fff1a8}}
@keyframes ctl-nod{50%{transform:translateY(-8px)}}
@keyframes ctl-swipe{0%,100%{transform:translateX(-26px)}50%{transform:translateX(26px)}}
@media (orientation:portrait){.ctl-coach{left:10px;transform:none;bottom:calc(304px + env(safe-area-inset-bottom));max-width:min(260px,100vw - 110px)}}
@media (orientation:portrait) and (max-height:700px){.ctl-coach{bottom:calc(266px + env(safe-area-inset-bottom));padding:6px 10px 2px;gap:0}.ctl-coach b{font-size:var(--snl-text-m)}.ctl-coach i{display:none}}
@media (max-height:480px){.ctl-coach{max-width:210px;padding:6px 10px 0;gap:0}.ctl-coach b{font-size:var(--snl-text-m)}.ctl-coach i{display:none}}`;

const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8v10h5l-9 10-9-10h5z" fill="#ffd23e" stroke="#2b2438" stroke-width="2" stroke-linejoin="round"/></svg>`;

interface Nodes {
  bubble: HTMLElement;
  line: HTMLElement;
  swipe: HTMLElement;
  arrow: HTMLElement;
  style: HTMLStyleElement;
}

function build(root: HTMLElement): Nodes {
  const doc = root.ownerDocument;
  const bubble = Object.assign(doc.createElement('div'), { className: 'ctl-coach', hidden: true });
  bubble.setAttribute('role', 'status');
  bubble.innerHTML = `<i aria-hidden="true">&#128070;</i><b></b><button type="button">Skip tips</button>`;
  const arrow = Object.assign(doc.createElement('div'), {
    className: 'ctl-coach-arrow',
    hidden: true,
    innerHTML: ARROW,
  });
  const style = Object.assign(doc.createElement('style'), { textContent: CSS });
  root.append(style, bubble, arrow);
  const q = (s: string): HTMLElement => bubble.querySelector<HTMLElement>(s) as HTMLElement;
  return { bubble, line: q('b'), swipe: q('i'), arrow, style };
}

/** Puts the arrow just outside the control, pointing at it. */
function placeArrow(arrow: HTMLElement, target: Element | null, fromLeft: boolean): void {
  const r = target?.getBoundingClientRect();
  arrow.hidden = !r || r.width === 0;
  if (!r || arrow.hidden) return;
  arrow.style.left = `${fromLeft ? r.left - 30 : r.left + r.width / 2}px`;
  arrow.style.top = `${fromLeft ? r.top + r.height / 2 : r.top - 30}px`;
  arrow.style.transform = fromLeft ? 'rotate(-90deg)' : '';
}

/** Calls `done` when the player actually does a step. Returns a remover. */
function watchSteps(root: HTMLElement, store: AimStore, done: (s: CoachStep) => void): () => void {
  let from: { x: number; y: number; on: Element } | null = null;
  const at = (e: Event): Element | null => e.target as Element | null;
  const down = (e: PointerEvent): void => {
    const on = at(e)?.closest('.ctl-stick,.ctl-aim');
    from = on ? { x: e.clientX, y: e.clientY, on } : null;
    // Read before the button's own handler: the first tap on Fire only brings up the aim.
    const fire = at(e)?.closest('.ctl-fire');
    if (fire && store.state.aimMode && !store.state.blocked) done('fire');
    if (at(e)?.closest('.ctl-nudge')) done('look');
  };
  const move = (e: PointerEvent): void => {
    if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
    done(from.on.classList.contains('ctl-stick') ? 'move' : 'look');
    from = null;
  };
  const up = (e: PointerEvent): void => {
    from = null;
    if (at(e)?.closest('.ctl-power')) done('power');
  };
  root.addEventListener('pointerdown', down, true);
  root.addEventListener('pointermove', move, true);
  root.addEventListener('pointerup', up, true);
  return () => {
    root.removeEventListener('pointerdown', down, true);
    root.removeEventListener('pointermove', move, true);
    root.removeEventListener('pointerup', up, true);
  };
}

/**
 * Coaches a player's first two turns: one short line at a time with an arrow and glow on the real
 * control, moving on when they do it. Never takes a touch except on "Skip tips". Returns a
 * disposer.
 */
export function wireCoach(
  root: HTMLElement,
  store: AimStore,
  storage: CoachStorage | null,
): () => void {
  const view = root.ownerDocument.defaultView;
  if (!view || !coachWanted(view.location.search, view.navigator.webdriver)) return () => undefined;
  const nodes = build(root);
  let progress: CoachProgress | null = null;
  let glowing: Element | null = null;
  let step: CoachStep | null = null;
  const paint = (): void => {
    const off = !progress || root.classList.contains('retreat');
    step = off ? null : currentStep(progress as CoachProgress, store.state.aimMode);
    nodes.bubble.hidden = step === null;
    const selector = step ? TARGETS[step] : null;
    const target = selector ? root.querySelector(selector) : null;
    if (target !== glowing) glowing?.classList.remove('ctl-coach-target');
    target?.classList.add('ctl-coach-target');
    glowing = target;
    nodes.swipe.hidden = step !== 'look';
    if (step) nodes.line.textContent = COACH_LINES[step];
    placeArrow(nodes.arrow, target, step !== null && FROM_LEFT.has(step));
  };
  const finish = (p: CoachProgress): void => {
    progress = p;
    saveCoach(storage, p);
    paint();
  };
  const unwatch = watchSteps(root, store, (s) => {
    if (progress && COACH_STEPS.includes(s)) finish(completeStep(progress, s));
  });
  let mine = false;
  const off = store.subscribe((state) => {
    if (state.myTurn !== mine) {
      mine = state.myTurn;
      const saved = loadCoach(storage);
      progress = mine && saved.turns < COACH_TURNS ? { ...saved, turns: saved.turns + 1 } : null;
      if (progress) saveCoach(storage, progress);
    }
    if (progress && state.aimMode) progress = completeStep(progress, 'aim');
    paint();
  });
  nodes.bubble.querySelector('button')?.addEventListener('click', () => finish(skippedCoach()));
  const follow = setInterval(() => step && paint(), FOLLOW_MS);
  return () => {
    clearInterval(follow);
    off();
    unwatch();
    glowing?.classList.remove('ctl-coach-target');
    nodes.bubble.remove();
    nodes.arrow.remove();
    nodes.style.remove();
  };
}
