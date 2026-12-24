/** What the aim view needs to know about the local player's aiming. */
export interface AimState {
  /** It is the local player's turn (aim mode and its arc only exist then). */
  myTurn: boolean;
  /** The aim view is on: the Aim button was pressed or an aim drag started. */
  aimMode: boolean;
  /** Selected weapon id, or null before a selection. */
  weaponId: string | null;
  /** Local aim elevation (radians) and power (0..1), or null before the first drag this turn. */
  aim: { angle: number; power: number; facing?: number } | null;
  /** Power of the active snail's last shot, the one memory aid. */
  lastPower: number | null;
  /** Camera zoom while aiming (1 is the default, more is closer). */
  zoom: number;
  /** Rock at point blank is in the way: the shot would be refused. */
  blocked: boolean;
  /** Counts presses of "next target"; the 3D view answers each one. */
  targetRequest: number;
}

/** Small observable shared by the controls (writer) and the 3D view (reader). */
export interface AimStore {
  /** Current state (do not mutate). */
  readonly state: Readonly<AimState>;
  /** Subscribes to changes; returns an unsubscribe function. */
  subscribe(fn: (state: Readonly<AimState>) => void): () => void;
  /** Whose turn it is; the end of the local turn also leaves aim mode and forgets the aim. */
  setMyTurn(myTurn: boolean): void;
  /** Turns the aim view on or off (ignored off my turn). */
  setAimMode(on: boolean): void;
  /** Sets the selected weapon. */
  setWeapon(weaponId: string | null): void;
  /** Sets the live local aim; an omitted `facing` keeps the yaw aimed so far. */
  setAim(angle: number, power: number, facing?: number): void;
  /** Marks the power of the active snail's last shot. */
  setLastPower(power: number | null): void;
  /** Marks whether rock right in front blocks the shot. */
  setBlocked(blocked: boolean): void;
  /** Zooms the aim camera by a factor. */
  zoomBy(factor: number): void;
  /** Asks to turn to the next enemy. */
  nextTarget(): void;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.2;

/** Creates an {@link AimStore}. */
export function createAimStore(): AimStore {
  let state: AimState = {
    myTurn: false,
    aimMode: false,
    weaponId: null,
    aim: null,
    zoom: 1,
    lastPower: null,
    blocked: false,
    targetRequest: 0,
  };
  const listeners = new Set<(s: Readonly<AimState>) => void>();
  const update = (patch: Partial<AimState>): void => {
    const next = { ...state, ...patch };
    const changed = (Object.keys(patch) as (keyof AimState)[]).some((k) => next[k] !== state[k]);
    if (!changed) return;
    state = next;
    for (const fn of [...listeners]) fn(state);
  };
  return {
    get state() {
      return state;
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setMyTurn(myTurn) {
      if (myTurn) update({ myTurn });
      else update({ myTurn, aimMode: false, aim: null, blocked: false });
    },
    setAimMode(on) {
      update({ aimMode: on && state.myTurn });
    },
    setLastPower(lastPower) {
      update({ lastPower });
    },
    setWeapon(weaponId) {
      update({ weaponId });
    },
    setAim(angle, power, facing) {
      const yaw = facing ?? state.aim?.facing;
      update({ aim: { angle, power, ...(yaw === undefined ? {} : { facing: yaw }) } });
    },
    setBlocked(blocked) {
      update({ blocked });
    },
    zoomBy(factor) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      update({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, state.zoom * factor)) });
    },
    nextTarget() {
      if (state.myTurn && state.aimMode) update({ targetRequest: state.targetRequest + 1 });
    },
  };
}
