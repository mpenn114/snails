import { describe, expect, it } from 'vitest';
import { MatchSettings } from '@snails/protocol';
import { quickPick } from './lobby-presets';

const button = (dataset: Record<string, string>): HTMLElement =>
  ({ dataset }) as unknown as HTMLElement;

describe('lobby quick picks', () => {
  const base = MatchSettings.parse({ seed: 9 });

  it('applies a preset or a map and ignores other buttons', () => {
    expect(quickPick(button({ preset: 'quick' }), base)?.snailsPerTeam).toBe(2);
    expect(quickPick(button({ map: 'canyon' }), base)).toMatchObject({
      mapStyle: 'canyon',
      seed: 9,
    });
    expect(quickPick(button({}), base)).toBeUndefined();
  });
});
