import { weapons } from '@snails/content-base';
import { computeLanding, type GameSnapshot } from '@snails/core';
import { decodeSnapshot, type ServerMessage } from '@snails/protocol';
import {
  LandingView,
  WireSnapshotMapper,
  type InsetCamera,
  type InsetRenderer,
  type MatchRenderer,
} from '@snails/render';

/** The TV's picture, as the landing cam needs it. */
export interface SoloView {
  renderer: MatchRenderer;
  gl(): InsetRenderer | null;
}

/** What the player is aiming. */
export interface SoloAimState {
  weaponId: string;
  angle: number;
  power: number;
  facing: number | undefined;
}

/** Time between two live renders of the landing cam (ms). */
const RENDER_EVERY_MS = 140;

/** Follows the snapshots for the active snail's yaw, and shows the landing cam while aiming. */
export interface SoloAim {
  handle(m: ServerMessage): void;
  /** Yaw of the active snail as the server has it. */
  facing(): number | undefined;
  /** Shows where this aim lands; null hides the cam. */
  show(aim: SoloAimState | null): void;
  dispose(): void;
}

const activeSnail = (s: GameSnapshot | null) =>
  s?.teams.flatMap((t) => t.snails).find((n) => n.id === s.turn.activeSnailId);

/** @param view the TV renderer; without one there is no landing cam */
export function createSoloAim(
  root: HTMLElement,
  match: Extract<ServerMessage, { type: 'matchStarted' }>,
  view: SoloView | undefined,
): SoloAim {
  let mapper = mapperFor(match);
  let snapshot: GameSnapshot | null = null;
  let inset: InsetCamera | null = null;
  const box = document.createElement('div');
  box.className = 'lh-cam';
  root.appendChild(box);
  const cam = new LandingView(box);
  const draw = (): void => {
    const game = view?.renderer.view;
    const gl = view?.gl();
    const me = activeSnail(snapshot);
    if (!game || !gl || !me || !snapshot) return;
    inset ??= game.camera.clone() as unknown as InsetCamera;
    cam.render(performance.now(), RENDER_EVERY_MS, {
      renderer: gl,
      scene: game.scene,
      camera: inset,
      from: me.position,
      positions: new Map(
        snapshot.teams.flatMap((t) => t.snails.map((n) => [n.id, n.position] as const)),
      ),
    });
  };
  const removeLayer = view?.renderer.addLayer({ name: 'solo-landing', updater: draw });
  return {
    handle: (m) => {
      if (m.type === 'matchStarted') {
        mapper = mapperFor(m);
        snapshot = null;
        inset = null;
      } else if (m.type === 'snapshot') snapshot = mapper.map(decodeSnapshot(m));
    },
    facing: () => activeSnail(snapshot)?.facing,
    show: (aim) => {
      const grid = view?.renderer.terrainReplica?.grid;
      const def = aim && weapons.find((w) => w.id === aim.weaponId);
      if (!aim || !def || !grid || !snapshot) return cam.set(null);
      const { angle, power, facing } = aim;
      cam.set(
        computeLanding(snapshot, grid, def, {
          angle,
          power,
          ...(facing === undefined ? {} : { facing }),
        }),
      );
    },
    dispose: () => {
      removeLayer?.();
      cam.dispose();
      box.remove();
    },
  };
}

function mapperFor(m: Extract<ServerMessage, { type: 'matchStarted' }>): WireSnapshotMapper {
  return new WireSnapshotMapper({
    seed: m.seed,
    teams: m.teams,
    terrain: m.terrain,
    initialMaxHealth: m.settings.startingHealth,
  });
}
