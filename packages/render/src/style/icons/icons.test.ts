import { describe, expect, it } from 'vitest';
import { hasIcon, iconDataUrl, iconSvg } from './index.js';

describe('iconSvg', () => {
  it('draws weapons, techs and ui actions, told apart by prefix', () => {
    for (const id of ['base:pebble-toss', 'tech:burrow', 'ui:jump']) expect(hasIcon(id)).toBe(true);
    expect(hasIcon('tech:pebble-toss')).toBe(false);
    expect(hasIcon('base:burrow')).toBe(false);
    expect(hasIcon('burrow')).toBe(true);
  });

  it('falls back to a question mark for unknown ids', () => {
    expect(hasIcon('nope')).toBe(false);
    expect(iconSvg('nope')).toContain('<svg');
    expect(iconSvg('toString')).toBe(iconSvg('nope'));
  });

  it('is hidden from assistive tech unless titled, and escapes the title', () => {
    expect(iconSvg('ui:jump')).toContain('aria-hidden="true"');
    expect(iconSvg('ui:jump', { title: 'a"<b', size: 24 })).toContain('aria-label="a&quot;&lt;b"');
  });

  it('makes a data URL without currentColor', () => {
    expect(decodeURIComponent(iconDataUrl('ui:sound', 'red'))).not.toContain('currentColor');
  });
});
