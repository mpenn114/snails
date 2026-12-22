import { describe, expect, it } from 'vitest';
import { technologies, weapons } from '@snails/content-base';
import { hasIcon } from '@snails/render';

describe('icon coverage', () => {
  it('draws every base weapon', () => {
    expect(weapons.filter((w) => !hasIcon(w.id)).map((w) => w.id)).toEqual([]);
  });

  it('draws every base technology', () => {
    expect(technologies.filter((t) => !hasIcon(`tech:${t.id}`)).map((t) => t.id)).toEqual([]);
  });
});
