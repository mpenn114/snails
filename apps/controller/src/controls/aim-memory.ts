import type { ControllerClient } from '../net/client';
import type { AimStore } from './aim-store';

/** Aim mode starts this flat (8 degrees): people throw hard at what they see. */
export const START_ANGLE = (8 * Math.PI) / 180;
/** Power before a weapon has ever been set. */
export const START_POWER = 0.8;

/**
 * Entering aim mode starts {@link START_ANGLE} up at the power last used with that weapon (switching
 * weapon keeps the direction). Each snail's last shot power is kept for the meter's tick, the one
 * memory aid. Call before the other controls subscribe so the active snail is known.
 */
export function mountAimMemory(client: ControllerClient, store: AimStore): () => void {
  const powers = new Map<string, number>();
  const lastBySnail = new Map<string, number>();
  let snailId: string | null = null;
  let lastUsed = START_POWER;
  let weaponId = store.state.weaponId;
  const remember = (): void => {
    const { myTurn, aimMode, aim } = store.state;
    const switched = store.state.weaponId !== weaponId;
    weaponId = store.state.weaponId;
    if (!myTurn || !weaponId) return;
    const saved = powers.get(weaponId);
    if (aim === null) {
      if (aimMode) store.setAim(START_ANGLE, saved ?? lastUsed);
    } else if (switched) {
      if (saved !== undefined && saved !== aim.power) store.setAim(aim.angle, saved);
    } else {
      powers.set(weaponId, aim.power);
      lastUsed = aim.power;
    }
  };
  const offs = [
    client.on('turnStart', (m) => {
      snailId = m.snailId;
      store.setLastPower(lastBySnail.get(m.snailId) ?? null);
    }),
    client.on('eventBatch', (m) => {
      for (const e of m.events) {
        const { aim, myTurn } = store.state;
        if (e.type === 'projectileFired' && e.snailId === snailId && myTurn && aim && snailId) {
          lastBySnail.set(snailId, aim.power);
        }
      }
    }),
    store.subscribe(remember),
  ];
  return () => offs.forEach((off) => off());
}
