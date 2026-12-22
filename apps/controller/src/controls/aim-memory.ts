import type { ControllerClient } from '../net/client';
import type { AimStore } from './aim-store';

/** An aim that was fired. */
export interface AimSetting {
  angle: number;
  power: number;
}

/**
 * Remembers each snail's last fired angle and power per weapon, and puts them back when that
 * snail gets a turn with that weapon (never over an aim the player has already set this turn).
 * Call before the other controls subscribe so the active snail is known first.
 */
export function mountAimMemory(client: ControllerClient, store: AimStore): () => void {
  const fired = new Map<string, AimSetting>();
  let snailId: string | null = null;
  let restored: AimStore['state']['aim'] = null;
  const key = (): string => `${snailId}|${store.state.weaponId}`;
  const restore = (): void => {
    const { myTurn, aim } = store.state;
    const memory = fired.get(key());
    if (!myTurn || !memory || (aim !== null && aim !== restored)) return;
    if (aim && aim.angle === memory.angle && aim.power === memory.power) return;
    store.setAim(memory.angle, memory.power);
    restored = store.state.aim;
  };
  const offs = [
    client.on('turnStart', (m) => {
      snailId = m.snailId;
      restored = null;
    }),
    client.on('eventBatch', (m) => {
      for (const e of m.events) {
        const { aim } = store.state;
        if (e.type === 'projectileFired' && e.snailId === snailId && store.state.myTurn && aim) {
          fired.set(key(), { angle: aim.angle, power: aim.power });
        }
      }
    }),
    store.subscribe(restore),
  ];
  return () => offs.forEach((off) => off());
}
