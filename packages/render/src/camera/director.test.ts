import { describe, expect, it } from 'vitest';
import type { GameSnapshot, SimEvent } from '@snails/core';
import { poseToPosition } from './camera-pose.js';
import { Director, type ViewContext } from './director.js';

const ctx: ViewContext = { lens: { fov: 60, aspect: 16 / 9 }, currentYaw: 0 };

const snail = (id: string, x: number) => ({
  id,
  position: { x, y: 10, z: 20 },
  facing: 0,
  alive: true,
});

function snap(over: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    tick: 0,
    terrain: { waterLevel: 2 },
    teams: [
      { id: 't0', snails: [snail('a', 10)] },
      { id: 't1', snails: [snail('b', 40)] },
    ],
    turn: { activeSnailId: 'a' },
    projectiles: [],
    crates: [],
    ...over,
  } as unknown as GameSnapshot;
}

const run = (d: Director, s: GameSnapshot, seconds: number) => {
  let frame = d.update(0, s, ctx);
  for (let t = 0; t < seconds; t += 0.1) frame = d.update(0.1, s, ctx);
  return frame!;
};

const shell = (x: number) =>
  snap({
    projectiles: [
      {
        id: 'p',
        ownerSnailId: 'a',
        age: 1,
        position: { x, y: 20, z: 20 },
        velocity: { x: 10, y: 0, z: 0 },
      },
    ],
  } as unknown as Partial<GameSnapshot>);

describe('Director', () => {
  it('opens a match wide, then introduces the snail, then follows', () => {
    const d = new Director();
    expect(run(d, snap(), 0).kind).toBe('establish');
    expect(run(d, snap(), 2.6).kind).toBe('intro');
    expect(run(d, snap(), 2.4).kind).toBe('follow');
  });

  it('goes straight to the snail when a later round starts', () => {
    const d = new Director();
    const turn = (activeSnailId: string) => snap({ turn: { activeSnailId } } as never);
    run(d, turn('a'), 6);
    run(d, turn('b'), 4);
    expect(run(d, turn('a'), 0).kind).toBe('intro');
    expect(run(d, turn('a'), 2.4).kind).toBe('follow');
  });

  it('keeps the camera on one side of the line of fire for a whole flight', () => {
    const d = new Director();
    run(d, snap(), 6);
    const sides = [12, 20, 30, 39].map((x) => {
      const pose = run(d, shell(x), 0.1).pose;
      return Math.sign(poseToPosition(pose).z - 20);
    });
    expect(new Set(sides).size).toBe(1);
  });

  it('holds on a blast, then shows the victim', () => {
    const d = new Director();
    run(d, snap(), 6);
    const events = [
      { type: 'explosion', position: { x: 40, y: 10, z: 20 }, radius: 3 },
      { type: 'snailDamaged', snailId: 'b', amount: 30 },
    ] as unknown as SimEvent[];
    d.events(events, snap());
    expect(run(d, snap(), 0.8).kind).toBe('impact');
    expect(d.busy).toBe(true);
    expect(run(d, snap(), 0.8).kind).toBe('reaction');
  });

  it('prefers the drowning shot to a reaction', () => {
    const d = new Director();
    run(d, snap(), 6);
    d.events([{ type: 'snailDrowned', snailId: 'b' }] as SimEvent[], snap());
    expect(run(d, snap(), 0.2).kind).toBe('drown');
  });

  it('frames the aim, a replay and the winners', () => {
    const d = new Director();
    run(d, snap(), 6);
    d.setAim([
      { x: 10, y: 10, z: 20 },
      { x: 25, y: 18, z: 20 },
      { x: 40, y: 10, z: 20 },
    ]);
    expect(run(d, snap(), 0.2).kind).toBe('aim');
    d.startReplay({ origin: { x: 10, y: 10, z: 20 }, impact: { x: 40, y: 10, z: 20 } });
    expect(run(d, snap(), 0.2).kind).toBe('replay');
    d.endReplay();
    d.celebrate(['a']);
    const win = run(d, snap(), 0.2);
    expect(win.kind).toBe('victory');
    expect(win.pose.pitch).toBeLessThan(0.3);
  });
});

describe('chase framing', () => {
  it('keeps the landing ground low in frame and limits the pull-back on a steep lob', () => {
    const lob = snap({
      projectiles: [
        {
          id: 'p',
          ownerSnailId: 'a',
          age: 1,
          position: { x: 14, y: 60, z: 20 },
          velocity: { x: 4, y: 25, z: 0 },
        },
      ],
    } as unknown as Partial<GameSnapshot>);
    const d = new Director();
    run(d, snap(), 6);
    const { pose } = run(d, lob, 0.1);
    expect(pose.distance).toBeLessThanOrEqual(30);
    expect(pose.target.y).toBeLessThan(20);
  });
});

describe('aiming without the aid', () => {
  it('frames the same way wherever the shot would land', () => {
    const poseFor = (x: number, aided: boolean) => {
      const d = new Director();
      run(d, snap(), 6);
      d.setAim(
        [
          { x: 10, y: 10, z: 20 },
          { x, y: 10, z: 20 },
        ],
        aided,
      );
      return run(d, snap(), 0.1).pose;
    };
    expect(poseFor(18, false)).toEqual(poseFor(40, false));
    expect(poseFor(18, true)).not.toEqual(poseFor(40, true));
  });
});

describe('the turn intro on a phone', () => {
  it('lasts about a second and ends the moment a control is touched', () => {
    const d = new Director({ introSeconds: 1 });
    expect(run(d, snap(), 0).kind).toBe('intro');
    expect(run(d, snap(), 1.2).kind).toBe('follow');
    const touched = new Director({ introSeconds: 1 });
    run(touched, snap(), 0.2);
    touched.skipIntro();
    expect(run(touched, snap(), 0).kind).toBe('follow');
  });
});

describe('the victory portrait', () => {
  it('is taken at once and held without moving', () => {
    const d = new Director();
    d.celebrate([snap().teams[0]!.snails[0]!.id]);
    const first = run(d, snap(), 0.1);
    expect(first.kind).toBe('victory');
    expect(run(d, snap(), 4).pose).toEqual(first.pose);
  });
});
