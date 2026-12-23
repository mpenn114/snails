import type { ServerMessage } from '@snails/protocol';
import type { AimStore } from '../controls/aim-store';
import type { ControllerClient } from '../net/client';
import type { PhoneQuality } from './phone-quality';
import { closeLoadGate, openLoadGate } from './load-gate';

/** What the loader needs from the lazily loaded phone view. */
export interface PhoneViewLike {
  mount(container: HTMLElement): void;
  onMessage(msg: ServerMessage): void;
  dispose(): void;
  /** Resolves when the current match is on screen (null if there is none). */
  loading?(): Promise<void> | null;
  setBatterySaver?(on: boolean): void;
  setQuality?(quality: PhoneQuality): void;
  setOverlay?(on: boolean): void;
  setAiming?(aiming: boolean): void;
  /** Current camera yaw of the render rig (radians), if a rig exists. */
  cameraYaw?(): number | null;
  /** Shared aim state driving the aim camera and the 3D aim view (set before `mount`). */
  setAimStore?(store: AimStore): void;
  /** Whose phone this is (for the ghost of my own last shot). */
  setPlayer?(playerId: string): void;
}

/** Loads the view module; the default is a dynamic import so three.js stays out of the entry chunk. */
export type PhoneViewFactory = () => Promise<PhoneViewLike>;

/** Handle returned by {@link attachPhoneView}. */
export interface PhoneViewHandle {
  /** Toggles the battery saver once the view has loaded (remembered until then). */
  setBatterySaver(on: boolean): void;
  setQuality(quality: PhoneQuality): void;
  setOverlay(on: boolean): void;
  /** Tells the camera the local player is (not) aiming: aim mode while true (remembered until loaded). */
  setAiming(aiming: boolean): void;
  /**
   * Camera yaw of the render rig in radians (offset `(cos yaw, sin yaw)` from the target), or
   * PI/2 (side-on view) until the view and rig exist. Feed to `cameraRightYaw` in aim-mapping.
   */
  cameraYaw(): number;
  /** Unsubscribes and disposes the view (also if it is still loading). */
  dispose(): void;
}

const VIEW_TYPES = [
  'matchStarted',
  'terrainHistory',
  'snapshot',
  'eventBatch',
  'turnStart',
  'aimPreview',
  'emoteShown',
  'lobbyState',
] as const;

const loadPhoneView: PhoneViewFactory = async () => {
  const mod = await import('./phone-view');
  return new mod.PhoneView();
};

/** Tells the server once the match is on screen, unless another has started meanwhile. */
function reportLoaded(client: ControllerClient, v: PhoneViewLike, gone: () => boolean): void {
  const task = v.loading?.();
  if (!task) return openLoadGate();
  void task.then(() => {
    if (gone() || v.loading?.() !== task) return;
    client.send({ type: 'loaded' });
    openLoadGate();
  });
}

/** What the player chose in the menu, kept for a view that is still loading. */
interface ViewSettings {
  saver?: boolean;
  quality?: PhoneQuality;
  overlay?: boolean;
}

/** Hands the choices to the view; each of its setters may be given the same value again. */
function applySettings(view: PhoneViewLike | null, s: ViewSettings): void {
  if (s.saver !== undefined) view?.setBatterySaver?.(s.saver);
  if (s.quality !== undefined) view?.setQuality?.(s.quality);
  if (s.overlay !== undefined) view?.setOverlay?.(s.overlay);
}

/**
 * Wires a ControllerClient to a lazily loaded PhoneView. Messages that arrive while the chunk is
 * still loading are queued (only the latest snapshot is kept) and replayed in order.
 */
export function attachPhoneView(
  client: ControllerClient,
  container: HTMLElement,
  factory: PhoneViewFactory = loadPhoneView,
  aimStore?: AimStore,
  playerId?: string,
): PhoneViewHandle {
  let view: PhoneViewLike | null = null;
  let disposed = false;
  const chosen: ViewSettings = {};
  let aiming = false;
  let queue: ServerMessage[] = [];
  const show = (v: PhoneViewLike, m: ServerMessage): void => {
    v.onMessage(m);
    if (m.type === 'matchStarted') reportLoaded(client, v, () => disposed);
  };
  const deliver = (m: ServerMessage): void => {
    if (m.type === 'matchStarted') closeLoadGate();
    if (view) show(view, m);
    else if (m.type === 'snapshot') {
      queue = queue.filter((q) => q.type !== 'snapshot');
      queue.push(m);
    } else queue.push(m);
  };
  const offs = VIEW_TYPES.map((t) => client.on(t, deliver));
  void factory().then((v) => {
    if (disposed) {
      v.dispose();
      return;
    }
    if (aimStore) v.setAimStore?.(aimStore);
    if (playerId) v.setPlayer?.(playerId);
    v.mount(container);
    applySettings(v, chosen);
    view = v;
    if (aiming) v.setAiming?.(true);
    for (const m of queue) show(v, m);
    queue = [];
  });
  return {
    setBatterySaver: (saver) => applySettings(view, Object.assign(chosen, { saver })),
    setQuality: (quality) => applySettings(view, Object.assign(chosen, { quality })),
    setOverlay: (overlay) => applySettings(view, Object.assign(chosen, { overlay })),
    setAiming(a) {
      aiming = a;
      view?.setAiming?.(a);
    },
    cameraYaw: () => view?.cameraYaw?.() ?? Math.PI / 2,
    dispose() {
      disposed = true;
      openLoadGate();
      for (const off of offs) off();
      view?.dispose();
      view = null;
    },
  };
}
