import { shotBlocked, type GameSnapshot, type SightedWeapon } from '@snails/core';
import { decodeSnapshot, type ServerMessage } from '@snails/protocol';
import {
  collectOccluders,
  CROSSHAIR_AT,
  EyeCamera,
  WireSnapshotMapper,
  type MatchRenderer,
} from '@snails/render';

/** Time the view stays in the eyes after firing, to watch the shot leave (s). */
const WATCH_SECONDS = 0.5;

type Started = Extract<ServerMessage, { type: 'matchStarted' }>;

/** The player's aim while looking out of the snail's eyes. */
export interface SoloAimState {
  angle: number;
  facing: number | undefined;
}

/** Follows the active snail, and takes the TV camera into its eyes while aiming. */
export interface SoloAim {
  handle(m: ServerMessage): void;
  /** Yaw of the active snail as the server has it. */
  facing(): number | undefined;
  /** Looks along this aim; null gives the camera back. */
  look(aim: SoloAimState | null): void;
  /** Whether rock at point blank would stop this shot (the server refuses it). */
  blocked(aim: SoloAimState & { power: number }, weapon: SightedWeapon): boolean;
  dispose(): void;
}

const activeSnail = (s: GameSnapshot | null) =>
  s?.teams.flatMap((t) => t.snails).find((n) => n.id === s.turn.activeSnailId);

const mapperFor = (m: Started): WireSnapshotMapper =>
  new WireSnapshotMapper({
    seed: m.seed,
    teams: m.teams,
    terrain: m.terrain,
    initialMaxHealth: m.settings.startingHealth,
  });

function isBlocked(
  snapshot: GameSnapshot | null,
  renderer: MatchRenderer | undefined,
  aim: SoloAimState & { power: number },
  weapon: SightedWeapon,
): boolean {
  const me = activeSnail(snapshot);
  const grid = renderer?.terrainReplica?.grid;
  if (!me || !grid || !snapshot) return false;
  return shotBlocked(grid, me.position, aim.facing ?? me.facing, aim, weapon, snapshot.wind);
}

/** @param renderer the TV's renderer; without one the camera is left alone */
export function createSoloAim(match: Started, renderer?: MatchRenderer): SoloAim {
  let mapper = mapperFor(match);
  let snapshot: GameSnapshot | null = null;
  const eyes = new EyeCamera();
  let aiming = false;
  // Scenery bounds, gathered once per aim (they only change when terrain does).
  let props: ReturnType<typeof collectOccluders> | null = null;
  document.documentElement.style.setProperty('--lh-cross-y', `${CROSSHAIR_AT.landscape * 100}%`);
  const release = (): void => {
    const fired = (snapshot?.projectiles.length ?? 0) > 0;
    eyes.set(null, {}, fired ? WATCH_SECONDS : 0);
    props = null;
  };
  const remove = renderer?.addLayer({
    name: 'solo-eyes',
    updater: (dt, _state, real) => {
      const view = renderer.view;
      if (!view) return;
      eyes.update(view.camera, real ?? dt);
      // The own snail comes back once the view has mostly left its eyes.
      if (eyes.amount < 0.6 && !aiming) renderer.facing.set(null);
    },
  });
  return {
    handle: (m) => {
      if (m.type === 'matchStarted') {
        mapper = mapperFor(m);
        snapshot = null;
      } else if (m.type === 'snapshot') snapshot = mapper.map(decodeSnapshot(m));
    },
    facing: () => activeSnail(snapshot)?.facing,
    look: (aim) => {
      const me = activeSnail(snapshot);
      aiming = Boolean(aim && me);
      if (!aim || !me) return release();
      const grid = renderer?.terrainReplica?.grid;
      const others = (snapshot?.teams ?? [])
        .flatMap((t) => t.snails)
        .filter((n) => n.id !== me.id && n.alive)
        .map((n) => n.position);
      const facing = aim.facing ?? me.facing;
      renderer?.facing.set({ snailId: me.id, facing, bare: true });
      const entities = renderer?.view?.roots.entities;
      props ??= entities ? collectOccluders(entities) : null;
      eyes.set(
        { position: me.position, facing, angle: aim.angle },
        { others, props: props ?? [], ...(grid ? { isSolid: (p) => grid.isSolid(p) } : {}) },
      );
    },
    blocked: (aim, weapon) => isBlocked(snapshot, renderer, aim, weapon),
    dispose: () => {
      eyes.set(null);
      renderer?.facing.set(null);
      remove?.();
    },
  };
}
