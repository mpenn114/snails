import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LIGHTING, LOOK, SHADOW_SOFTNESS } from '../style/palette.js';
import { createLighting } from './lighting.js';
import { MOODS } from './mood.js';
import { createSky, defaultSunDirection, skyConfig, sunDirectionFromAngles } from './sky.js';

const bounds = { min: new THREE.Vector3(0, 0, 0), max: new THREE.Vector3(48, 24, 48) };

describe('sun direction', () => {
  it('is a unit vector at the configured elevation', () => {
    const d = defaultSunDirection();
    expect(d.length()).toBeCloseTo(1);
    expect((Math.asin(d.y) * 180) / Math.PI).toBeCloseTo(LIGHTING.sunElevationDeg);
  });
  it('measures azimuth clockwise from +Z towards +X', () => {
    expect(sunDirectionFromAngles(0, 0).z).toBeCloseTo(1);
    expect(sunDirectionFromAngles(0, 90).x).toBeCloseTo(1);
    expect(sunDirectionFromAngles(90, 0).y).toBeCloseTo(1);
  });
});

describe('sky', () => {
  it('gives every tier clouds, at half the texture size on the phone', () => {
    expect(skyConfig('mobile').textureWidth).toBe(skyConfig('high').textureWidth / 2);
    for (const t of ['high', 'medium', 'low', 'mobile'] as const) {
      const sky = createSky({ tier: t });
      expect(sky.group.children).toHaveLength(1);
      sky.dispose();
    }
  });
  it('recolours for a mood', () => {
    const sky = createSky({ tier: 'mobile' });
    sky.setMood(MOODS.dusk);
    const u = sky.material.uniforms;
    expect((u['uHaze']?.value as THREE.Color).getHex()).toBe(MOODS.dusk.haze);
    expect(u['uStars']?.value).toBe(1);
  });
  it('is unaffected by fog and drawn first', () => {
    const sky = createSky({ tier: 'mobile' });
    expect((sky.dome.material as THREE.ShaderMaterial).fog).toBe(false);
    expect(sky.dome.renderOrder).toBeLessThan(0);
  });
  it('drifts clouds only when updated', () => {
    const sky = createSky({ tier: 'mobile' });
    const drift = sky.material.uniforms['uDrift'];
    sky.update(0);
    expect(drift?.value).toBe(0);
    sky.update(10);
    expect(drift?.value).toBeGreaterThan(0);
  });
});

describe('lighting constants', () => {
  it('applies art-direction sun, fill and shadow softness', () => {
    const l = createLighting({ tier: 'high', bounds });
    expect(l.sun.intensity).toBeCloseTo(LIGHTING.sunIntensity * LOOK.sunScale);
    expect(l.hemisphere.intensity).toBeCloseTo(LIGHTING.hemiIntensity * LOOK.hemiScale);
    expect(l.sun.shadow.radius).toBe(SHADOW_SOFTNESS.high.radius);
    expect(l.sun.shadow.mapSize.x).toBe(SHADOW_SOFTNESS.high.mapSize);
    const rel = l.sun.position.clone().sub(l.sun.target.position).normalize();
    expect(rel.distanceTo(defaultSunDirection())).toBeLessThan(1e-6);
  });
  it('fog uses the haze colour', () => {
    const scene = new THREE.Scene();
    createLighting({ tier: 'mobile', bounds }).applyTo(scene);
    expect(scene.fog?.color.getHex()).toBe(LIGHTING.fogColor);
  });
});
