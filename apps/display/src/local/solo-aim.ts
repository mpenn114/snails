import type { GameSnapshot } from '@snails/core';
import { decodeSnapshot, type ServerMessage } from '@snails/protocol';
import { EyeCamera, WireSnapshotMapper, type MatchRenderer } from '@snails/render';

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

/** @param renderer the TV's renderer; without one the camera is left alone */
export function createSoloAim(match: Started, renderer?: MatchRenderer): SoloAim {
  let mapper = mapperFor(match);
  let snapshot: GameSnapshot | null = null;
  const eyes = new EyeCamera();
  const remove = renderer?.addLayer({
    name: 'solo-eyes',
    updater: (dt, _state, real) => {
      const view = renderer.view;
      if (view) eyes.update(view.camera, real ?? dt);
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
      if (!aim || !me) return eyes.set(null);
      const grid = renderer?.terrainReplica?.grid;
      const others = (snapshot?.teams ?? [])
        .flatMap((t) => t.snails)
        .filter((n) => n.id !== me.id && n.alive)
        .map((n) => n.position);
      eyes.set(
        { position: me.position, facing: aim.facing ?? me.facing, angle: aim.angle },
        { others, ...(grid ? { isSolid: (p) => grid.isSolid(p) } : {}) },
      );
    },
    dispose: () => {
      eyes.set(null);
      remove?.();
    },
  };
}
