import * as THREE from 'three';
import type { Vec3 } from '@snails/core';
import { PALETTE } from '../style/palette.js';

/** One number to float over something about to go off. */
export interface Countdown {
  id: string;
  position: Vec3;
  /** Whole seconds or turns left. */
  value: number;
}

/** Height of the label as a share of the view height (it does not shrink with distance). */
const SCREEN_SIZE = 0.11;
/** Metres above the object the label floats. */
const RAISE = 2.4;
const PIXELS = 128;

function css(colour: number): string {
  return `#${colour.toString(16).padStart(6, '0')}`;
}

/** Draws a big outlined number on a canvas; null where there is no DOM (tests). */
function digitTexture(value: number): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const g = canvas.getContext('2d');
  if (!g) return null;
  const c = PIXELS / 2;
  g.fillStyle = css(PALETTE.uiInk);
  g.beginPath();
  g.arc(c, c, c - 4, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = css(PALETTE.uiAccent);
  g.stroke();
  g.fillStyle = css(PALETTE.uiPaper);
  g.font = `bold ${PIXELS * 0.66}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(value), c, c + 5);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Floating countdown numbers, readable from across a room: constant size on screen, drawn over
 * everything. Pure view; the caller says what to count.
 */
export class CountdownLabels {
  readonly group = new THREE.Group();
  private readonly sprites = new Map<string, THREE.Sprite>();
  private readonly materials = new Map<number, THREE.SpriteMaterial>();

  /** Number of labels on screen. */
  get size(): number {
    return this.sprites.size;
  }

  private material(value: number): THREE.SpriteMaterial {
    let m = this.materials.get(value);
    if (!m) {
      const map = digitTexture(value);
      m = new THREE.SpriteMaterial({
        ...(map ? { map } : {}),
        sizeAttenuation: false,
        depthTest: false,
        transparent: true,
      });
      m.userData.value = value;
      this.materials.set(value, m);
    }
    return m;
  }

  /** Shows exactly the given countdowns. `clock` drives a tick pulse. */
  sync(list: readonly Countdown[], clock: number): void {
    const seen = new Set<string>();
    for (const c of list) {
      seen.add(c.id);
      let sprite = this.sprites.get(c.id);
      if (!sprite) {
        sprite = new THREE.Sprite(this.material(c.value));
        sprite.renderOrder = 20;
        this.sprites.set(c.id, sprite);
        this.group.add(sprite);
      }
      sprite.material = this.material(c.value);
      const pulse = c.value <= 2 ? 1 + 0.15 * Math.abs(Math.sin(clock * 9)) : 1;
      sprite.scale.setScalar(SCREEN_SIZE * pulse);
      sprite.position.set(c.position.x, c.position.y + RAISE, c.position.z);
    }
    for (const [id, sprite] of this.sprites) {
      if (seen.has(id)) continue;
      sprite.removeFromParent();
      this.sprites.delete(id);
    }
  }

  /** Frees textures and materials. */
  dispose(): void {
    this.sync([], 0);
    for (const m of this.materials.values()) {
      m.map?.dispose();
      m.dispose();
    }
    this.materials.clear();
    this.group.removeFromParent();
  }
}
