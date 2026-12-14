import * as THREE from 'three';
import { LOOK } from '../style/palette.js';

/** Half extents (m) of the blob: the body footprint plus a little shell overhang. */
export const CONTACT_HALF_LENGTH = 1.05;
export const CONTACT_HALF_WIDTH = 0.68;

/** Blob alpha at normalised radius `r` (0 centre .. 1 edge): dense core, soft long falloff. */
export function contactAlpha(r: number): number {
  if (r >= 1) return 0;
  const k = 1 - r;
  return k * k * (3 - 2 * k) * (0.55 + 0.45 * k);
}

let texture: THREE.DataTexture | null = null;

function contactTexture(): THREE.DataTexture {
  if (texture) return texture;
  const n = 64;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(((x + 0.5) / n) * 2 - 1, ((y + 0.5) / n) * 2 - 1);
      data.set([255, 255, 255, Math.round(contactAlpha(r) * 255)], (y * n + x) * 4);
    }
  }
  texture = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Ground-aligned quad (lies in XZ just above the sole, facing up). */
export function createContactShadowGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(CONTACT_HALF_LENGTH * 2, CONTACT_HALF_WIDTH * 2);
  g.rotateX(-Math.PI / 2);
  g.translate(-0.02, 0.12, 0);
  return g;
}

/** Dark, soft, depth-friendly blob material (no depth write, polygon offset against the terrain). */
export function createContactShadowMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: LOOK.contactColor,
    map: contactTexture(),
    transparent: true,
    opacity: LOOK.contactOpacity,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
}
