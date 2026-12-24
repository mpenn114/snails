import type { ControllerClient } from '../net/client';
import { CONTROLS_CSS } from './controls.css';
import { DEFAULT_SCREEN_FACING } from './aim-mapping';
import type { ScreenFacing } from './aim-mapping';
import { wireAimButton } from './aim-button';
import { createAimStore, type AimStore } from './aim-store';
import { bindJoystick } from './gestures';
import { bindAimPad } from './aim-pad';
import { wireDragHint } from './drag-hint';
import { wireEyesOverlay } from './eyes-overlay';
import { AIM_PANEL_HTML, wireAimPanel } from './aim-panel';
import { relayAim } from './aim-sender';
import { loadPrefs } from '../ui/prefs-store';
import { safeStorage } from '../platform/ios';
import type { Gestures } from './gestures';
import { trackInventory } from './inventory-tracker';
import { trackSteering } from './steering';
import { trackTurns } from './turn-tracker';
import type { TurnTracker } from './turn-tracker';
import { formatTimer, isWarning, remainingAt } from './turn-timer';
import { SLOT_TOP } from '../shell/layers';
import {
  buildWeaponTiles,
  defaultWeaponId,
  fireLabel,
  needsCharge,
  resolveSelection,
} from '@snails/protocol';
import type { InventoryView, WeaponLike, WeaponTile } from '@snails/protocol';
import { SHEET_CSS } from './sheet.css';
import { SHEET_HTML, renderCards, wireSheet } from './weapon-sheet';
import { createEndTurn } from './end-turn';
import { buzz } from '../feedback/haptics';
import { wireJumpButton } from './jump-button';
import { trackRetreat } from './retreat';
import type { Retreat } from './retreat';
import { iconSvg } from '@snails/render';
import { aimSource, trackServerAim, wireFireButton } from './fire-button';

/** Options for `mountControls`. */
export interface ControlsOptions {
  /** Own player id from the welcome message. */
  playerId: string | null;
  /** Weapons offered by the picker. */
  weapons: readonly WeaponLike[];
  /** On-screen facing of the active snail (default: side view, facing right). */
  screenFacing?: () => ScreenFacing;
  /** Display name of a technology id (weapon info shows what unlocks a weapon). */
  techName?: (id: string) => string;
  /** Shared aim state: the Aim button, aim drags and weapon picks write it for the 3D aim view. */
  aimStore?: AimStore;
}

const OWN_HTML = `
  <div class="ctl-stick" aria-label="Move joystick">${iconSvg('ui:move')}<div class="ctl-knob"></div></div>
  <div class="ctl-aim" aria-label="Drag to aim"></div>
  <button type="button" class="ctl-btn ctl-jump">${iconSvg('ui:jump')}<span>Jump</span><small aria-hidden="true">${iconSvg('ui:backflip')}hold</small></button>
  <button type="button" class="ctl-btn ctl-flip" aria-label="Backflip">${iconSvg('ui:backflip')}</button>
  <button type="button" class="ctl-btn ctl-wbtn" aria-haspopup="dialog"><span class="ctl-wicon"></span><span class="ctl-badge"></span></button>
  <button type="button" class="ctl-btn ctl-aimbtn">${iconSvg('ui:aim')}<span class="ctl-btn-label">Aim</span></button>
  <div class="ctl-gauge" role="progressbar" aria-label="Shot power" aria-valuemin="0" aria-valuemax="100">
    <div class="ctl-gauge-fill"></div><span class="ctl-gauge-pct">0%</span>
    <span class="ctl-gauge-hint">Hold Fire to charge, release to shoot</span></div>
  <button type="button" class="ctl-btn ctl-fire" aria-label="Fire: hold to charge power, release to shoot">${iconSvg('ui:fire')}<span class="ctl-fire-label">Fire</span></button>
  <button type="button" class="ctl-btn ctl-shell" aria-label="Hide in shell: ends your turn, protected until your next one">${iconSvg('ui:retreat')}<span>Hide in shell</span><b class="ctl-shell-time"></b></button>
  ${AIM_PANEL_HTML}
  ${SHEET_HTML}`;

function q<T extends HTMLElement>(root: HTMLElement, sel: string): T {
  return root.querySelector<T>(sel) as T;
}

/** Updates the timer ring and the own-turn visibility from the tracker. */
function updateHud(
  root: HTMLElement,
  hud: HTMLElement,
  tracker: TurnTracker,
  total: { last: number; ms: number },
  retreat: Retreat,
): void {
  const v = tracker.view;
  root.classList.toggle('mine', v.myTurn);
  const fleeing = retreat.active();
  const ms = fleeing ? retreat.remaining() : v.timer ? remainingAt(v.timer, Date.now()) : 0;
  const shown = fleeing || v.timer !== null;
  hud.style.display = shown ? '' : 'none';
  const t = q(hud, '.ctl-time');
  t.textContent = shown ? formatTimer(ms) : '--';
  t.classList.toggle('long', t.textContent.length > 2);
  q(root, '.ctl-shell-time').textContent = fleeing ? `${Math.ceil(ms / 1000)}` : '';
  const warn = shown && isWarning(ms);
  t.classList.toggle('warn', warn);
  hud.classList.toggle('warn', warn);
  // A jump upwards is a new turn: it sets the full length of the ring.
  if (!fleeing) {
    total.ms = ms > total.last + 2000 ? ms : Math.max(total.ms, ms);
    total.last = ms;
  }
  const full = fleeing ? retreat.total() : total.ms;
  const ring = hud.querySelector<SVGElement>('.ctl-ring');
  if (ring) ring.style.strokeDashoffset = String(100 - (100 * ms) / Math.max(full, ms, 1));
}

/** In the retreat window the shot is gone: aim and weapons switch off, the shell button shows. */
function paintRetreat(root: HTMLElement, sheet: HTMLElement, on: boolean): void {
  if (on) sheet.classList.remove('open');
  root.classList.toggle('retreat', on);
  q<HTMLButtonElement>(root, '.ctl-aimbtn').disabled = on;
  q<HTMLButtonElement>(root, '.ctl-wbtn').disabled = on;
}

/** Follows the retreat window; `onOpen` lets go of the shot's inputs when it opens. */
function wireRetreat(
  client: ControllerClient,
  root: HTMLElement,
  sheet: HTMLElement,
  paint: () => void,
  onOpen: () => void,
): Retreat {
  const retreat = trackRetreat(client);
  retreat.onChange(() => {
    const on = retreat.active();
    if (on) {
      onOpen();
      if (root.classList.contains('mine')) buzz('retreat');
    }
    paintRetreat(root, sheet, on);
    paint();
  });
  return retreat;
}

/** Wires buttons plus blur/visibility release; returns a disposer that also releases and disposes gestures. */
function wireButtons(
  root: HTMLElement,
  client: ControllerClient,
  sheet: HTMLElement,
  gestures: Gestures[],
): () => void {
  const offJump = wireJumpButton(q(root, '.ctl-jump'), {
    jump: () => client.send({ type: 'jump' }),
    backflip: () => client.send({ type: 'backflip' }),
  });
  q(root, '.ctl-flip').addEventListener('click', () => client.send({ type: 'backflip' }));
  q(root, '.ctl-shell').addEventListener('click', () => client.send({ type: 'shellRetreat' }));
  q(root, '.ctl-wbtn').addEventListener('click', () => sheet.classList.toggle('open'));
  wireSheet(sheet);
  const release = (): void => gestures.forEach((g) => g.release());
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') release();
  };
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    offJump();
    release();
    gestures.forEach((g) => g.dispose());
    window.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** The free screen as aim surface, the power slider, nudges and next target, and the relay. */
function wireAiming(
  root: HTMLElement,
  client: ControllerClient,
  store: AimStore,
  aim: ReturnType<typeof aimSource>,
): { release(): void; dispose(): void } {
  const direction = (): { angle: number; facing: number } | null =>
    store.state.myTurn ? { angle: aim.angle(), facing: aim.facing() } : null;
  const turn = (d: { angle: number; facing: number }): void =>
    store.setAim(d.angle, aim.power(), d.facing);
  const pad = bindAimPad(q(root, '.ctl-aim'), {
    read: direction,
    write: turn,
    zoom: (f) => store.zoomBy(f),
    start: () => store.setAimMode(true),
  });
  const panel = wireAimPanel(root, {
    power: aim.power,
    lastPower: () => store.state.lastPower,
    setPower: (p) => {
      store.setAimMode(true);
      store.setAim(aim.angle(), p, aim.facing());
    },
    direction,
    setDirection: turn,
    nextTarget: () => store.nextTarget(),
  });
  const show = (): void => {
    const { aimMode, blocked } = store.state;
    root.classList.toggle('aiming', aimMode);
    root.classList.toggle('blocked', aimMode && blocked);
    panel.paint();
  };
  const off = store.subscribe(show);
  const offRelay = relayAim(client, store);
  show();
  return {
    release: () => pad.release(),
    dispose() {
      off();
      offRelay();
      pad.dispose();
      panel.dispose();
    },
  };
}

/**
 * Resolves the selected weapon against the inventory. When stock hit zero (or a lock applies)
 * the selection falls back to the default weapon and, on my turn, the server is told.
 */
function syncSelection(
  client: ControllerClient,
  weapons: readonly WeaponLike[],
  selected: string | null,
  inv: InventoryView | null,
  myTurn: boolean,
): string | null {
  const resolved = resolveSelection(weapons, selected, inv);
  if (resolved !== selected && selected !== null && myTurn && resolved !== null) {
    client.send({ type: 'selectWeapon', weaponId: resolved });
  }
  return resolved;
}

/** Creates the stylesheet and control tree; the countdown joins the top bar slot when present. */
function buildRoot(parent: HTMLElement): {
  style: HTMLStyleElement;
  root: HTMLElement;
  hud: HTMLElement;
} {
  const style = document.createElement('style');
  style.textContent = CONTROLS_CSS + SHEET_CSS;
  const root = document.createElement('div');
  root.className = 'ctl';
  root.innerHTML = `<div class="ctl-hud" role="timer" aria-label="Turn time left"><svg viewBox="0 0 36 36" aria-hidden="true">
      <circle class="ctl-ring-bg" cx="18" cy="18" r="15.9"/><circle class="ctl-ring" cx="18" cy="18" r="15.9" pathLength="100"/></svg>
      <span class="ctl-time">--</span></div>
    <div class="ctl-own">${OWN_HTML}</div>`;
  parent.append(style, root);
  const hud = q(root, '.ctl-hud');
  document.getElementById(SLOT_TOP)?.append(hud);
  return { style, root, hud };
}

/** Shows the chosen weapon on the weapon button and the fire button. */
function paintSelected(
  root: HTMLElement,
  weapon: WeaponLike | undefined,
  tile: WeaponTile | undefined,
): void {
  q(root, '.ctl-fire-label').textContent = fireLabel(weapon);
  q(root, '.ctl-wicon').innerHTML = weapon ? iconSvg(weapon.id) : '';
  q(root, '.ctl-wicon').style.cssText = 'display:contents';
  const badge = q(root, '.ctl-badge');
  badge.textContent = tile?.ammoLabel ?? '';
  q(root, '.ctl-wbtn').setAttribute(
    'aria-label',
    weapon ? `Weapons: ${weapon.name}, ${tile?.ammoLabel ?? ''} left` : 'Weapons',
  );
}

/** The weapon picker: selection state plus the rebuild that syncs cards, buttons and store. */
function createPicker(
  root: HTMLElement,
  client: ControllerClient,
  opts: ControlsOptions,
  tracker: TurnTracker,
  inventory: ReturnType<typeof trackInventory>,
  sheet: HTMLElement,
): { rebuild(): void; selected(): string | null } {
  let selected: string | null = defaultWeaponId(opts.weapons, null);
  const rebuild = (): void => {
    const inv = inventory.of(tracker.view.myTeamId);
    selected = syncSelection(client, opts.weapons, selected, inv, tracker.view.myTurn);
    opts.aimStore?.setWeapon(selected);
    const tiles = buildWeaponTiles(opts.weapons, selected, tracker.view.myTurn, inv);
    paintSelected(
      root,
      opts.weapons.find((w) => w.id === selected),
      tiles.find((t) => t.id === selected),
    );
    const unlockName = (t: WeaponTile): string => {
      const id = inv?.locked[t.id] ?? '';
      return opts.techName?.(id) ?? id;
    };
    renderCards(sheet, tiles, opts.weapons, unlockName, (id) => {
      selected = id;
      client.send({ type: 'selectWeapon', weaponId: id });
      sheet.classList.remove('open');
      rebuild();
    });
  };
  return { rebuild, selected: () => selected };
}

/** Binds the joystick, the aiming surface and the Fire button. */
function wireAimAndFire(
  root: HTMLElement,
  client: ControllerClient,
  opts: ControlsOptions,
  facing: () => ScreenFacing,
  isSteering: () => boolean,
  needsPower: () => boolean,
): { gestures: Gestures[]; fire: { cancel(): void }; dispose(): void } {
  const serverAim = trackServerAim(client);
  const store = opts.aimStore ?? createAimStore();
  const aim = aimSource(store, serverAim);
  const stick = bindJoystick(
    q(root, '.ctl-stick'),
    q(root, '.ctl-knob'),
    client,
    facing,
    isSteering,
  );
  const aiming = wireAiming(root, client, store, aim);
  const offHint = wireDragHint(root, store, safeStorage() ?? null);
  const offEyes = wireEyesOverlay(root, store);
  const fire = wireFireButton({
    button: q(root, '.ctl-fire'),
    gauge: q(root, '.ctl-gauge'),
    client,
    aim,
    store,
    needsCharge: needsPower,
    classic: () => loadPrefs(safeStorage() ?? undefined).classicCharge,
  });
  const pad: Gestures = { release: aiming.release, dispose: aiming.dispose };
  return {
    gestures: [stick, pad],
    fire,
    dispose: () => {
      fire.dispose();
      serverAim.dispose();
      offHint();
      offEyes();
    },
  };
}

/**
 * Mounts the in-match controls (HUD timer for everyone; joystick, aim, jump, fire and weapon
 * picker on my turn only). Returns a disposer.
 */
export function mountControls(
  parent: HTMLElement,
  client: ControllerClient,
  opts: ControlsOptions,
): () => void {
  const { style, root, hud } = buildRoot(parent);
  const tracker = trackTurns(client, opts.playerId);
  const sheet = q(root, '.ctl-sheet');
  const inventory = trackInventory(client);
  const { rebuild, selected } = createPicker(root, client, opts, tracker, inventory, sheet);
  inventory.onChange(rebuild);

  const facing = opts.screenFacing ?? (() => DEFAULT_SCREEN_FACING);
  const steering = trackSteering(client, opts.weapons);
  const aimWiring = wireAimAndFire(root, client, opts, facing, steering.active, () =>
    needsCharge(opts.weapons.find((w) => w.id === selected())),
  );
  const release = (): void => {
    aimWiring.gestures.forEach((g) => g.release());
    aimWiring.fire.cancel();
  };
  const wired = wireButtons(root, client, sheet, aimWiring.gestures);

  const endTurn = createEndTurn(q(root, '.ctl-own'), client);
  const total = { last: 0, ms: 0 };
  const paint = (): void => updateHud(root, hud, tracker, total, retreat);
  const retreat = wireRetreat(client, root, sheet, paint, () => {
    release();
    opts.aimStore?.setAimMode(false);
    endTurn.reset();
  });
  const offAimButton = opts.aimStore ? wireAimButton(q(root, '.ctl-aimbtn'), opts.aimStore) : null;
  const tick = setInterval(paint, 250);
  const off = tracker.onChange(() => {
    opts.aimStore?.setMyTurn(tracker.view.myTurn);
    if (!tracker.view.myTurn) {
      release();
      sheet.classList.remove('open');
      endTurn.reset();
    }
    paint();
    rebuild();
  });
  opts.aimStore?.setMyTurn(tracker.view.myTurn);
  paint();
  rebuild();

  return () => {
    offAimButton?.();
    endTurn.dispose();
    clearInterval(tick);
    steering.dispose();
    retreat.dispose();
    aimWiring.dispose();
    inventory.dispose();
    off();
    tracker.dispose();
    wired();
    hud.remove();
    root.remove();
    style.remove();
  };
}
