import { predictTrajectory, type GameSnapshot, type Vec3 } from '@snails/core';
import type { MatchRenderer } from '@snails/render';
import type { AimPort } from './match-adapter';

/** Idle time after manual camera input before the director takes back over (ms). */
export const MANUAL_IDLE_MS = 4000;

type Aim = Parameters<AimPort['set']>[0];

/** The likely flight path of an aim, cut off where it first meets terrain; null when unknown. */
export function aimPath(
  snapshot: GameSnapshot,
  aim: NonNullable<Aim>,
  isSolid: (p: Vec3) => boolean,
): Vec3[] | null {
  const snail = snapshot.teams.flatMap((t) => t.snails).find((n) => n.id === aim.snailId);
  if (!snail) return null;
  if (!aim.launch) {
    const reach = aim.melee?.reach ?? 3;
    const end = {
      x: snail.position.x + Math.cos(snail.facing) * reach,
      y: snail.position.y,
      z: snail.position.z - Math.sin(snail.facing) * reach,
    };
    return [{ ...snail.position }, end];
  }
  const path = predictTrajectory(
    snail.position,
    snail.facing,
    { angle: aim.angle, power: aim.power },
    aim.launch,
    snapshot.wind,
    40,
  );
  const hit = path.findIndex((p, i) => i > 2 && isSolid(p));
  return hit < 0 ? path : path.slice(0, hit + 1);
}

/** Wraps the aim hint so the camera director also learns where a shot is likely to land. */
export function aimWithCamera(
  hint: AimPort,
  renderer: MatchRenderer,
  snapshot: () => GameSnapshot | null,
): AimPort {
  return {
    set(aim) {
      hint.set(aim);
      const s = snapshot();
      const solid = (p: Vec3): boolean => renderer.terrainReplica?.grid.isSolid(p) ?? false;
      renderer.setAimPath(aim && s ? aimPath(s, aim, solid) : null);
    },
  };
}

/**
 * Mouse and touch camera: drag to orbit, right-drag to pan, wheel to zoom. Input takes over at
 * once; the director eases back after a few idle seconds. Returns a disposer.
 */
export function mountManualCamera(canvas: HTMLElement, renderer: MatchRenderer): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: { x: number; y: number; pan: boolean } | null = null;
  // Playing on this computer, the mouse and wheel aim; only a right-drag moves the camera.
  const solo = (): boolean => document.body.classList.contains('local-play') && !last?.pan;
  const take = (): void => {
    const rig = renderer.cameraRig;
    if (!rig || solo()) return;
    renderer.skipReplay();
    rig.setMode('free');
    clearTimeout(timer);
    timer = setTimeout(() => renderer.cameraRig?.setMode('follow'), MANUAL_IDLE_MS);
  };
  const down = (e: PointerEvent): void => {
    last = { x: e.clientX, y: e.clientY, pan: e.button === 2 };
  };
  const move = (e: PointerEvent): void => {
    if (!last || e.buttons === 0) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last = { ...last, x: e.clientX, y: e.clientY };
    if (Math.hypot(dx, dy) < 1) return;
    take();
    renderer.cameraRig?.applyInput(
      last.pan
        ? { panDelta: { x: -dx * 0.04, y: dy * 0.04 } }
        : { orbitDelta: { x: dx * 0.006, y: dy * 0.004 } },
    );
  };
  const wheel = (e: WheelEvent): void => {
    take();
    renderer.cameraRig?.applyInput({ zoomDelta: e.deltaY * 0.0012 });
  };
  const menu = (e: Event): void => e.preventDefault();
  const up = (): void => void (last = null);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('wheel', wheel, { passive: true });
  canvas.addEventListener('contextmenu', menu);
  return () => {
    clearTimeout(timer);
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('wheel', wheel);
    canvas.removeEventListener('contextmenu', menu);
  };
}
