import type { ControllerClient } from '../net/client';
import { CONTROLS_CSS } from './controls.css';
import { DEFAULT_SCREEN_FACING } from './aim-mapping';
import type { ScreenFacing } from './aim-mapping';
import { wireAimButton } from './aim-button';
import type { AimStore } from './aim-store';
import { bindAim, bindJoystick } from './gestures';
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
} from './weapon-list';
import type { InventoryView, WeaponLike, WeaponTile } from './weapon-list';
import { SHEET_CSS } from './sheet.css';
import { SHEET_HTML, renderCards, wireSheet } from './weapon-sheet';
import { createEndTurn } from './end-turn';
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
  /** Called with true when an aim drag starts and false when it ends or is released. */
  onAimingChange?: (aiming: boolean) => void;
  /** Display name of a technology id (weapon info shows what unlocks a weapon). */
  techName?: (id: string) => string;
  /** Shared aim state: the Aim button, aim drags and weapon picks write it for the 3D aim view. */
  aimStore?: AimStore;
}

const OWN_HTML = `
  <div class="ctl-stick" aria-label="Move joystick">${iconSvg('ui:move')}<div class="ctl-knob"></div></div>
  <div class="ctl-aim"><div class="ctl-aimvis"></div></div>
  <button type="button" class="ctl-btn ctl-jump">${iconSvg('ui:jump')}<span>Jump</span></button>
  <button type="button" class="ctl-btn ctl-wbtn" aria-haspopup="dialog"><span class="ctl-wicon"></span><span class="ctl-badge"></span></button>
  <button type="button" class="ctl-btn ctl-aimbtn">${iconSvg('ui:aim')}<span class="ctl-btn-label">Aim</span></button>
  <div class="ctl-gauge" role="progressbar" aria-label="Shot power" aria-valuemin="0" aria-valuemax="100">
    <div class="ctl-gauge-fill"></div><span class="ctl-gauge-pct">0%</span>
    <span class="ctl-gauge-hint">Hold Fire to charge, release to shoot</span></div>
  <button type="button" class="ctl-btn ctl-fire" aria-label="Fire: hold to charge power, release to shoot">${iconSvg('ui:fire')}<span class="ctl-fire-label">Fire</span></button>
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
): void {
  const v = tracker.view;
  root.classList.toggle('mine', v.myTurn);
  const ms = v.timer ? remainingAt(v.timer, Date.now()) : 0;
  hud.style.display = v.timer ? '' : 'none';
  const t = q(hud, '.ctl-time');
  t.textContent = v.timer ? formatTimer(ms) : '--';
  const warn = v.timer !== null && isWarning(ms);
  t.classList.toggle('warn', warn);
  hud.classList.toggle('warn', warn);
  // A jump upwards is a new turn: it sets the full length of the ring.
  total.ms = ms > total.last + 2000 ? ms : Math.max(total.ms, ms);
  total.last = ms;
  const ring = hud.querySelector<SVGElement>('.ctl-ring');
  if (ring) ring.style.strokeDashoffset = String(100 - (100 * ms) / Math.max(total.ms, ms, 1));
}

/** Wires buttons plus blur/visibility release; returns a disposer that also releases and disposes gestures. */
function wireButtons(
  root: HTMLElement,
  client: ControllerClient,
  sheet: HTMLElement,
  gestures: Gestures[],
): () => void {
  q(root, '.ctl-jump').addEventListener('click', () => client.send({ type: 'jump' }));
  q(root, '.ctl-wbtn').addEventListener('click', () => sheet.classList.toggle('open'));
  wireSheet(sheet);
  const release = (): void => gestures.forEach((g) => g.release());
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') release();
  };
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    release();
    gestures.forEach((g) => g.dispose());
    window.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** Binds the joystick (move, or steer while a guided missile flies) and the aim zone. */
function bindGestures(
  root: HTMLElement,
  client: ControllerClient,
  opts: ControlsOptions,
  facing: () => ScreenFacing,
  isSteering: () => boolean,
  power: () => number,
): Gestures[] {
  const stick = bindJoystick(
    q(root, '.ctl-stick'),
    q(root, '.ctl-knob'),
    client,
    facing,
    isSteering,
  );
  const store = opts.aimStore;
  const aim = bindAim(
    q(root, '.ctl-aim'),
    q(root, '.ctl-aimvis'),
    client,
    facing,
    (aiming) => {
      // Starting an aim drag opens the aim view; it stays after release until the Aim button.
      if (aiming) store?.setAimMode(true);
      opts.onAimingChange?.(aiming);
    },
    (a) => store?.setAim(a.angle, a.power),
    power,
  );
  return [stick, aim];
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

/** Binds the joystick and aim drag plus the press-and-hold Fire button with its power gauge. */
function wireAimAndFire(
  root: HTMLElement,
  client: ControllerClient,
  opts: ControlsOptions,
  facing: () => ScreenFacing,
  isSteering: () => boolean,
  needsPower: () => boolean,
): { gestures: Gestures[]; fire: { cancel(): void }; dispose(): void } {
  const serverAim = trackServerAim(client);
  const aim = aimSource(opts.aimStore, serverAim);
  const gestures = bindGestures(root, client, opts, facing, isSteering, aim.power);
  const fire = wireFireButton({
    button: q(root, '.ctl-fire'),
    gauge: q(root, '.ctl-gauge'),
    client,
    aim,
    store: opts.aimStore,
    needsCharge: needsPower,
  });
  return {
    gestures,
    fire,
    dispose: () => {
      fire.dispose();
      serverAim.dispose();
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
  const picker = createPicker(root, client, opts, tracker, inventory, sheet);
  const rebuild = picker.rebuild;
  inventory.onChange(rebuild);

  const facing = opts.screenFacing ?? (() => DEFAULT_SCREEN_FACING);
  const steering = trackSteering(client, opts.weapons);
  const aimWiring = wireAimAndFire(root, client, opts, facing, steering.active, () =>
    needsCharge(opts.weapons.find((w) => w.id === picker.selected())),
  );
  const { gestures } = aimWiring;
  const release = (): void => {
    gestures.forEach((g) => g.release());
    aimWiring.fire.cancel();
  };
  const wired = wireButtons(root, client, sheet, gestures);

  const endTurn = createEndTurn(q(root, '.ctl-own'), client);
  const total = { last: 0, ms: 0 };
  const offAimButton = opts.aimStore ? wireAimButton(q(root, '.ctl-aimbtn'), opts.aimStore) : null;
  const tick = setInterval(() => updateHud(root, hud, tracker, total), 250);
  const off = tracker.onChange(() => {
    opts.aimStore?.setMyTurn(tracker.view.myTurn);
    if (!tracker.view.myTurn) {
      release();
      sheet.classList.remove('open');
      endTurn.reset();
    }
    updateHud(root, hud, tracker, total);
    rebuild();
  });
  opts.aimStore?.setMyTurn(tracker.view.myTurn);
  updateHud(root, hud, tracker, total);
  rebuild();

  return () => {
    offAimButton?.();
    endTurn.dispose();
    clearInterval(tick);
    steering.dispose();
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
