import { describe, expect, it } from 'vitest';
import { createTrialMatch, loadContentPacks, TrialSchema } from '@snails/core';
import { createCpuPlayer } from './create.js';
import { basePack, trials } from '@snails/content-base';

const { registries } = loadContentPacks([basePack]);

describe('CPU shove seeking', () => {
  it('walks up to a snail by the water and sneezes it in', () => {
    const base = trials.find((t) => t.id === 'bless-you')!;
    const def = TrialSchema.parse({ ...base, player: { x: 13, z: 7 } });
    const m = createTrialMatch(def, registries);
    for (let i = 0; i < 30; i++) m.sim.step();
    const cpu = createCpuPlayer({ difficulty: 'veteran', personality: 'aggressive', seed: 3 });
    const plan = cpu.planTurn(m, 'you');
    const commands = plan.commands.map((c) => c.command);
    expect(commands.some((c) => c.type === 'move' && c.direction === 1)).toBe(true);
    expect(commands.at(-1)).toMatchObject({ type: 'fire', weaponId: 'base:pepper-sneeze' });
    let next = 0;
    for (let t = 0; t < 900; t++) {
      while (next < plan.commands.length && plan.commands[next]!.atTick <= t) {
        m.sim.enqueue(plan.commands[next++]!.command);
      }
      m.sim.step();
    }
    expect(m.sim.state.teams[1]!.snails[0]!.alive).toBe(false);
  });
});
