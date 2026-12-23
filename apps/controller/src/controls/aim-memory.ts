import type { ControllerClient } from '../net/client';
import type { AimStore } from './aim-store';

/** An aim that was fired. */
export interface AimSetting {
  angle: number;
  power: number;
}

/**
 * Remembers each snail's last fired aim per weapon and the power chosen for each weapon. A fresh
 * turn starts from the snail's last shot; switching weapon keeps the direction and brings back
 * that weapon's power. Call before the other controls subscribe so the active snail is known.
 */
export function mountAimMemory(client: ControllerClient, store: AimStore): () => void {
  const fired = new Map<string, AimSetting>();
  const powers = new Map<string, number>();
  const lastBySnail = new Map<string, number>();
  let snailId: string | null = null;
  let weaponId = store.state.weaponId;
  let restored: AimStore['state']['aim'] = null;
  const remember = (): void => {
    const { myTurn, aim } = store.state;
    const switched = store.state.weaponId !== weaponId;
    weaponId = store.state.weaponId;
    if (!myTurn || !weaponId) return;
    const memory = fired.get(`${snailId}|${weaponId}`);
    const untouched = aim === null || aim === restored;
    if (untouched && memory) {
      if (aim && aim.angle === memory.angle && aim.power === memory.power) return;
      store.setAim(memory.angle, memory.power);
      restored = store.state.aim;
    } else if (aim && switched) {
      const power = powers.get(weaponId) ?? aim.power;
      if (power !== aim.power) store.setAim(aim.angle, power);
    } else if (aim && aim !== restored) powers.set(weaponId, aim.power);
  };
  const offs = [
    client.on('turnStart', (m) => {
      snailId = m.snailId;
      restored = null;
      store.setLastPower(lastBySnail.get(m.snailId) ?? null);
    }),
    client.on('eventBatch', (m) => {
      for (const e of m.events) {
        const { aim } = store.state;
        if (e.type === 'projectileFired' && e.snailId === snailId && store.state.myTurn && aim) {
          if (snailId) lastBySnail.set(snailId, aim.power);
          fired.set(`${snailId}|${store.state.weaponId}`, { angle: aim.angle, power: aim.power });
        }
      }
    }),
    store.subscribe(remember),
  ];
  return () => offs.forEach((off) => off());
}
