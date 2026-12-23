import { decodeSnapshot, type ServerMessage } from '@snails/protocol';

/** Follows the snapshots for the active snail's yaw, which aiming turns from. */
export interface SoloAim {
  handle(m: ServerMessage): void;
  /** Yaw of the active snail as the server has it. */
  facing(): number | undefined;
}

/** A tracker fed with the match's messages. */
export function createSoloAim(): SoloAim {
  let yaw: number | undefined;
  return {
    handle: (m) => {
      if (m.type !== 'snapshot') return;
      const s = decodeSnapshot(m);
      yaw = s.snails.find((n) => n.id === s.turn.activeSnailId)?.facing;
    },
    facing: () => yaw,
  };
}
