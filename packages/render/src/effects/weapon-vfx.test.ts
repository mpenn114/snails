import { describe, expect, it } from 'vitest';
import { DEFAULT_VFX, profiledWeapons, registerWeaponVfx, vfx, vfxFor } from './weapon-vfx.js';

describe('weapon vfx profiles', () => {
  it('gives every base weapon its own profile', () => {
    expect(profiledWeapons().length).toBeGreaterThanOrEqual(11);
    expect(vfxFor('base:salt-shaker')).not.toBe(DEFAULT_VFX);
    expect(vfxFor('base:salt-shaker').sparkColour).not.toBe(
      vfxFor('base:slime-grenade').sparkColour,
    );
  });

  it('falls back to the default for unknown weapons', () => {
    expect(vfxFor('mod:unknown')).toBe(DEFAULT_VFX);
  });

  it('lets mods register looks and fills omitted fields from the default', () => {
    registerWeaponVfx('mod:fire', { sparks: 2, sparkColour: 0xff0000 });
    expect(vfxFor('mod:fire').sparkColour).toBe(0xff0000);
    expect(vfxFor('mod:fire').smoke).toBe(DEFAULT_VFX.smoke);
    expect(vfx({}).trail).toBe(DEFAULT_VFX.trail);
  });
});
