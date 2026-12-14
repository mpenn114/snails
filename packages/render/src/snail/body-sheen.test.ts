import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applySkinFinish, skinFinishForTier, speckleMask } from './body-sheen.js';
import {
  CONTACT_HALF_LENGTH,
  contactAlpha,
  createContactShadowGeometry,
  createContactShadowMaterial,
} from './contact-shadow.js';
import { createToonMaterial } from '../style/materials.js';
import { SnailAssets } from '../snail-assets.js';
import { SnailMesh } from '../snail-mesh.js';

describe('skin finish', () => {
  it('gets cheaper down the tiers', () => {
    expect(skinFinishForTier('high')).toMatchObject({ sheen: true, speckle: true });
    expect(skinFinishForTier('medium')).toMatchObject({ sheen: true, speckle: false });
    expect(skinFinishForTier('low').sheen).toBe(false);
    expect(skinFinishForTier('mobile').sheen).toBe(false);
  });
  it('speckle mask stays in 0..1 and is sparse', () => {
    let on = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const m = speckleMask(i * 0.0137, (i % 7) * 0.05, i * 0.0071);
      expect(m).toBeGreaterThanOrEqual(0);
      expect(m).toBeLessThanOrEqual(1);
      if (m > 0) on++;
    }
    expect(on / n).toBeLessThan(0.3);
  });
  it('patches the shader with sheen, chained after the rim patch', () => {
    const m = createToonMaterial({ color: 0xffffff, rim: 0.35, soft: true });
    applySkinFinish(m, skinFinishForTier('high'));
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <opaque_fragment>',
    };
    m.onBeforeCompile(shader as never, {} as never);
    expect(shader.uniforms.uRim).toBeDefined();
    expect(shader.uniforms.uSheen).toBeDefined();
    expect(shader.fragmentShader).toContain('SKIN_SPECKLE');
    expect(shader.vertexShader).toContain('vSkinPos = position');
    expect(m.customProgramCacheKey()).toContain('skin-sp');
  });
  it('leaves low-tier bodies untouched', () => {
    const m = createToonMaterial({ color: 0xffffff });
    const key = m.customProgramCacheKey();
    applySkinFinish(m, skinFinishForTier('low'));
    expect(m.customProgramCacheKey()).toBe(key);
  });
});

describe('contact shadow', () => {
  it('alpha falls from dense core to zero at the edge', () => {
    expect(contactAlpha(0)).toBeGreaterThan(0.9);
    expect(contactAlpha(0.5)).toBeLessThan(contactAlpha(0.2));
    expect(contactAlpha(1)).toBe(0);
  });
  it('is a flat, transparent, depth-write-free quad over the footprint', () => {
    const g = createContactShadowGeometry();
    g.computeBoundingBox();
    const b = g.boundingBox as THREE.Box3;
    expect(b.max.y).toBeCloseTo(b.min.y);
    expect(b.max.x - b.min.x).toBeCloseTo(CONTACT_HALF_LENGTH * 2);
    const m = createContactShadowMaterial();
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
  });
  it('each snail carries one, hidden when airborne or dead', () => {
    const mesh = new SnailMesh(0xc98b4a, new SnailAssets(), () => new THREE.Texture());
    expect(mesh.tiltGroup.children).toContain(mesh.contactShadow);
    const view = {
      position: { x: 0, y: 0, z: 0 },
      facing: 1.2,
      alive: true,
      grounded: true,
      health: 100,
      maxHealth: 100,
      colour: 0xc98b4a,
      teamIndex: 0,
      teamId: 't',
      name: 'a',
      isActive: false,
    } as never;
    mesh.apply(view);
    expect(mesh.contactShadow.visible).toBe(true);
    expect(mesh.contactShadow.rotation.y).toBeCloseTo(1.2);
    mesh.apply({ ...(view as object), grounded: false } as never);
    expect(mesh.contactShadow.visible).toBe(false);
  });
});
