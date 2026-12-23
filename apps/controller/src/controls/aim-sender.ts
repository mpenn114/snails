import type { ControllerClient } from '../net/client';
import type { AimStore } from './aim-store';
import { createThrottle } from './throttle';

/** Aim is relayed at about 20 Hz. */
const AIM_INTERVAL_MS = 50;

/** Relays every change of the local aim (direction, yaw, power) to the server while aiming. */
export function relayAim(client: ControllerClient, store: AimStore): () => void {
  const throttle = createThrottle<{ angle: number; power: number; facing?: number }>(
    (a) => client.send({ type: 'aim', ...a }),
    AIM_INTERVAL_MS,
    {
      now: () => performance.now(),
      setTimeout: (fn, ms) => setTimeout(fn, ms),
      clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    },
  );
  let sent = store.state.aim;
  const off = store.subscribe(({ myTurn, aimMode, aim }) => {
    if (!myTurn) return throttle.cancel();
    if (!aimMode || !aim || aim === sent) return;
    sent = aim;
    throttle.push({ ...aim });
  });
  return () => {
    off();
    throttle.cancel();
  };
}
