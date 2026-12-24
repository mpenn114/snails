import type { TerrainStyle } from '@snails/core';
import type { MoodName } from '@snails/render';
import { createMatch, FIXED_DT, type GameSnapshot } from '@snails/core';
import type { MatchRenderer } from '@snails/render';
import { harnessMatchOptions } from './fake-server';
import { hudFromSnapshot, suddenDeathNotice, type HudModel } from '../match/hud-model';
import { demoHistory, demoTurn, demoWounds } from './hud-demo-script';
import type { Presentation } from '../hud/presentation';

/** What the demo drives. */
export interface DemoDeps {
  renderer: MatchRenderer;
  broadcast: Presentation;
  root: HTMLElement;
  hideLobby: () => void;
}

interface Scene {
  s: GameSnapshot;
  model: (extra?: Partial<HudModel>) => HudModel;
}

/** Stops long timers so a banner stays up for the screenshot. */
function holdTimers(): void {
  const real = window.setTimeout.bind(window);
  window.setTimeout = ((fn: () => void, ms?: number) =>
    (ms ?? 0) > 500 ? 0 : real(fn, ms)) as unknown as typeof window.setTimeout;
}

function build(d: DemoDeps): Scene {
  const teams = Number(new URLSearchParams(location.search).get('teams') ?? 4);
  const query = new URLSearchParams(location.search);
  const style = (query.get('style') ?? 'island') as TerrainStyle;
  const mood = (query.get('mood') ?? undefined) as MoodName | undefined;
  const options = harnessMatchOptions({ seed: 7, teams, style });
  const sim = createMatch(options).sim;
  for (let i = 0; i < 150; i++) sim.step(FIXED_DT);
  const s = sim.snapshot();
  s.wind = { strength: 6.2, direction: 0.6 };
  s.turn = {
    ...s.turn,
    activeTeamId: 't0',
    activeSnailId: s.teams[0]?.snails[0]?.id ?? null,
    turnNumber: 9,
    timeRemaining: 23,
  };
  d.renderer.init({
    grid: sim.terrain,
    waterLevel: s.terrain.waterLevel,
    mapStyle: style,
    ...(mood ? { mood } : {}),
  });
  d.broadcast.start({
    suddenDeathRound: 4,
    roster: {
      teams: s.teams.map((t) => ({ id: t.id, name: t.name, colour: t.colour })),
      snails: s.teams.flatMap((t) =>
        t.snails.map((n) => ({ id: n.id, name: n.name, teamId: t.id })),
      ),
    },
  });
  d.broadcast.setVisible(true);
  d.broadcast.snapshot(s);
  d.renderer.pushSnapshot(s);
  const names = [
    ...['Slime Lords', 'Shell Shockers', 'The Gastropods', 'Salt Dodgers'],
    ...['Lettuce Loose', 'Spiral Force'],
  ];
  s.teams.forEach((t, i) => (t.name = names[i] ?? t.name));
  const model = (extra: Partial<HudModel> = {}): HudModel => ({
    ...hudFromSnapshot(s, null, null, null, {
      turnMs: 45000,
      research: [{ id: 't1', researching: true, researched: ['x', 'y'] }],
    }),
    ...extra,
  });
  return { s, model };
}

function combat(d: DemoDeps, { s, model }: Scene): void {
  const [a, b] = [s.teams[0]?.snails ?? [], s.teams[1]?.snails ?? []];
  d.broadcast.update(model());
  const target = a[1] ?? a[0]!;
  d.renderer.cameraRig?.setTarget(a[0]!.position);
  const near = (dx: number, dz: number) => ({
    ...a[0]!.position,
    x: a[0]!.position.x + dx,
    z: a[0]!.position.z + dz,
  });
  for (const [i, n] of [target, b[0]!].entries()) n.position = near(i ? 2.5 : -2.5, i ? -1 : 1);
  d.broadcast.snapshot(s);
  d.broadcast.events(
    demoTurn(
      s,
      a[0]!.id,
      'base:radula-missile',
      [
        { id: target.id, amount: 52 },
        { id: b[0]!.id, amount: 100, lethal: true },
      ],
      near(0, 0),
    ),
  );
}

function victory(d: DemoDeps, { s, model }: Scene, awards: boolean): void {
  demoWounds(s);
  // `?winner=n` picks the winning team, to check its colour in the victory shot.
  const won = s.teams[Number(new URLSearchParams(location.search).get('winner') ?? 0)]!;
  const mate = won.snails[1];
  if (mate) Object.assign(mate, { alive: false, health: 0 });
  d.renderer.pushSnapshot(s);
  d.broadcast.update(model());
  d.broadcast.events(demoHistory(s));
  d.broadcast.update(model({ winner: { name: won.name, colour: won.colour } }));
  d.renderer.celebrate(won.snails.filter((n) => n.alive).map((n) => n.id));
  if (awards) d.broadcast.skip();
}

/** Plays one scripted state: turn, combat, sudden, victory, awards or pause. */
export function runDemo(state: string, d: DemoDeps): void {
  holdTimers();
  d.hideLobby();
  const scene = build(d);
  if (state !== 'victory' && state !== 'awards') demoWounds(scene.s);
  const { model } = scene;
  if (state === 'turn') d.broadcast.update(model());
  else if (state === 'combat') combat(d, scene);
  else if (state === 'sudden') {
    d.broadcast.update(model({ timerSeconds: 4 }));
    d.broadcast.update(model({ timerSeconds: 4, notice: suddenDeathNotice('both') }));
  } else if (state === 'victory' || state === 'awards') victory(d, scene, state === 'awards');
  else {
    d.broadcast.update(model({ timerSeconds: state === 'urgent' ? 4 : 23 }));
    if (state === 'pause') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  }
  d.broadcast.freeze();
  // Pause every CSS animation at its readable moment so slow captures still see it.
  setTimeout(() => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = state === 'awards' ? 4000 : 1300;
    }
    (window as unknown as { __hudReady: boolean }).__hudReady = true;
  }, 400);
}
