import { describe, expect, it } from 'vitest';
import { MatchSettings } from '@snails/protocol';
import { MAX_SEATS, initialSetup, reduceSetup, setupBlocker, toConfig } from './setup-model';

const random = (): number => 0.3;
const start = () => initialSetup(MatchSettings.parse({}), random);

describe('solo setup', () => {
  it('starts with one person against one CPU, ready to play', () => {
    const s = start();
    expect([s.humans.length, s.cpus.length]).toEqual([1, 1]);
    expect(setupBlocker(s)).toBeUndefined();
  });

  it('needs two teams and never exceeds the seats', () => {
    let s = reduceSetup(start(), { act: 'clearCpus' }, random);
    expect(setupBlocker(s)).toBeDefined();
    for (let i = 0; i < 20; i++) s = reduceSetup(s, { act: 'addCpu', value: 'cautious' }, random);
    s = reduceSetup(s, { act: 'addHuman' }, random);
    expect(s.humans.length + s.cpus.length).toBe(MAX_SEATS);
  });

  it('applies presets, maps and difficulty', () => {
    let s = reduceSetup(start(), { act: 'preset', value: 'quick' }, random);
    s = reduceSetup(s, { act: 'map', value: 'canyon' }, random);
    s = reduceSetup(s, { act: 'difficulty', value: 'veteran' }, random);
    expect(toConfig(s).settings).toMatchObject({ snailsPerTeam: 2, mapStyle: 'canyon' });
    expect(s.cpus[0]?.difficulty).toBe('veteran');
  });
});
