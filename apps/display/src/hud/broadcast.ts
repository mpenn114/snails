import type { MatchRenderer } from '@snails/render';
import { Presentation } from './presentation';
import { injectHudStyles } from './styles';

/**
 * Builds the presentation on top of a renderer: styles, camera celebration and the per-frame
 * layer that pins floating text to the scene and turns the wind arrow with the camera.
 */
export function createBroadcast(
  renderer: MatchRenderer,
  root: HTMLElement,
  random: () => number = Math.random,
): Presentation {
  injectHudStyles(document);
  const presentation = new Presentation(
    root,
    {
      celebrate: (ids) => renderer.celebrate(ids),
    },
    random,
  );
  renderer.addLayer({
    name: 'broadcast-hud',
    updater: (dt) => {
      const camera = renderer.view?.camera;
      if (!camera) return;
      camera.updateMatrixWorld();
      const m = camera.matrixWorld.elements;
      const forward = { x: -(m[8] ?? 0), z: -(m[10] ?? 1) };
      const probe = camera.position.clone();
      presentation.frame(
        dt,
        (p) => {
          probe.set(p.x, p.y, p.z).project(camera);
          if (probe.z > 1) return null;
          return {
            x: ((probe.x + 1) / 2) * window.innerWidth,
            y: ((1 - probe.y) / 2) * window.innerHeight,
          };
        },
        forward,
      );
    },
  });
  return presentation;
}
