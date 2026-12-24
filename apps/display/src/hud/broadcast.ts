import type { MatchRenderer } from '@snails/render';
import { Presentation } from './presentation';
import { injectHudStyles } from './styles';

/** Share of the screen height from the bottom that the team cards reach. */
function cardShare(root: HTMLElement): number {
  let top = window.innerHeight;
  for (const card of root.querySelectorAll('.board .card')) {
    const r = card.getBoundingClientRect();
    if (r.height > 0) top = Math.min(top, r.top);
  }
  return Math.min(0.3, 1 - top / window.innerHeight);
}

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
  let covered = 0;
  let age = 1;
  renderer.addLayer({
    name: 'broadcast-hud',
    updater: (dt) => {
      const camera = renderer.view?.camera;
      if (!camera) return;
      camera.updateMatrixWorld();
      // Solo play keeps a weapon bar along the bottom; compose the picture above it.
      age += dt;
      if (age > 0.25) {
        age = 0;
        covered = cardShare(root);
        root.style.setProperty('--cards', `${(covered * 100).toFixed(1)}vh`);
      }
      // The picture is composed above the team cards as they really are.
      renderer.setBottomInset(document.body.classList.contains('local-play') ? 0.14 : covered / 2);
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
