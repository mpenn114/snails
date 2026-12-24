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
  teamCount: () => number = () => 0,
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
      // Solo play keeps a weapon bar along the bottom; compose the picture above it.
      // A full table's team cards reach further up the picture.
      const cards = teamCount() >= 4 ? 0.1 : 0;
      renderer.setBottomInset(document.body.classList.contains('local-play') ? 0.14 : cards);
      const m = camera.matrixWorld.elements;
      const forward = { x: -(m[8] ?? 0), z: -(m[10] ?? 1) };
      const probe = camera.position.clone();
      presentation.frame(
        dt,
        (p) => {
          probe.set(p.x, p.y, p.z).project(camera);
          // Behind the camera or off screen: no label stuck to the edge.
          if (probe.z > 1 || Math.abs(probe.x) > 0.95 || Math.abs(probe.y) > 0.9) return null;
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
