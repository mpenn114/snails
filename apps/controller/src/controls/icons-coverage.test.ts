import { describe, expect, it } from 'vitest';
import { crates, subMunitions, technologies, weapons } from '@snails/content-base';
import { OBJECT_KINDS } from '@snails/protocol';
import { hasIcon } from '@snails/render';

describe('icon coverage', () => {
  it('draws every base weapon, sub-munitions included', () => {
    const all = [...weapons, ...subMunitions];
    expect(all.filter((w) => !hasIcon(w.id)).map((w) => w.id)).toEqual([]);
  });

  it('draws every base technology', () => {
    expect(technologies.filter((t) => !hasIcon(`tech:${t.id}`)).map((t) => t.id)).toEqual([]);
  });

  it('draws every crate and map object', () => {
    const ids = [...crates.map((c) => c.id.replace('base:', '')), ...OBJECT_KINDS];
    expect(ids.filter((id) => !hasIcon(`item:${id}`))).toEqual([]);
  });
});
